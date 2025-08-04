// apps/backend/src/config/jwt.ts
import * as jwt from 'jsonwebtoken';
import { User } from '@aus-tourism/shared';

// JWT Configuration from environment variables
const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-key';
const JWT_ACCESS_EXPIRES_IN = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';
const JWT_VERIFICATION_EXPIRES_IN =
  process.env.JWT_VERIFICATION_EXPIRES_IN || '7d';
const JWT_RESET_EXPIRES_IN = process.env.JWT_RESET_EXPIRES_IN || '1h';
const JWT_ISSUER = 'aus-tourism-backend';
const JWT_AUDIENCE = 'aus-tourism-frontend';

// Token Types
export enum TokenType {
  ACCESS = 'access',
  REFRESH = 'refresh',
  EMAIL_VERIFICATION = 'email_verification',
  PASSWORD_RESET = 'password_reset',
}

// Base JWT Payload Interface
export interface JwtPayload {
  id: number;
  email: string;
  role_id: number;
  role_name?: string;
  type: TokenType;
  iat?: number;
  exp?: number;
  iss?: string;
  aud?: string;
}

// Specific payload types for type safety
export interface AccessTokenPayload extends JwtPayload {
  type: TokenType.ACCESS;
  role_name: string;
}

export interface RefreshTokenPayload extends JwtPayload {
  type: TokenType.REFRESH;
}

export interface VerificationTokenPayload extends JwtPayload {
  type: TokenType.EMAIL_VERIFICATION;
}

export interface ResetTokenPayload extends JwtPayload {
  type: TokenType.PASSWORD_RESET;
}

// Token Pair Interface
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

// Token Generation Options
interface TokenOptions {
  expiresIn?: string;
  type: TokenType;
}

/**
 * Generate a token with specific type and expiry
 */
const generateTokenWithType = (
  user: Pick<User, 'id' | 'email' | 'role_id'>,
  options: TokenOptions,
  roleName?: string
): string => {
  const payload: Partial<JwtPayload> = {
    id: user.id,
    email: user.email,
    role_id: user.role_id,
    type: options.type,
  };

  // Add role name for access tokens
  if (options.type === TokenType.ACCESS && roleName) {
    payload.role_name = roleName;
  }

  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: options.expiresIn,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
};

/**
 * Generate an access token (short-lived, for API authentication)
 */
export const generateAccessToken = (
  user: Pick<User, 'id' | 'email' | 'role_id'>,
  roleName: string
): string => {
  return generateTokenWithType(
    user,
    {
      type: TokenType.ACCESS,
      expiresIn: JWT_ACCESS_EXPIRES_IN,
    },
    roleName
  );
};

/**
 * Generate a refresh token (long-lived, for getting new access tokens)
 */
export const generateRefreshToken = (
  user: Pick<User, 'id' | 'email' | 'role_id'>
): string => {
  return generateTokenWithType(user, {
    type: TokenType.REFRESH,
    expiresIn: JWT_REFRESH_EXPIRES_IN,
  });
};

/**
 * Generate email verification token (7 days for user convenience)
 */
export const generateVerificationToken = (
  user: Pick<User, 'id' | 'email' | 'role_id'>
): string => {
  return generateTokenWithType(user, {
    type: TokenType.EMAIL_VERIFICATION,
    expiresIn: JWT_VERIFICATION_EXPIRES_IN,
  });
};

/**
 * Generate password reset token (1 hour for security)
 */
export const generateResetToken = (
  user: Pick<User, 'id' | 'email' | 'role_id'>
): string => {
  return generateTokenWithType(user, {
    type: TokenType.PASSWORD_RESET,
    expiresIn: JWT_RESET_EXPIRES_IN,
  });
};

/**
 * Generate both access and refresh tokens (for login/registration)
 */
export const generateTokenPair = (
  user: Pick<User, 'id' | 'email' | 'role_id'>,
  roleName: string
): TokenPair => {
  return {
    accessToken: generateAccessToken(user, roleName),
    refreshToken: generateRefreshToken(user),
  };
};

/**
 * Generic token generation (backward compatibility)
 * Defaults to access token behavior
 */
export const generateToken = (
  user: Pick<User, 'id' | 'email' | 'role_id'>,
  roleName?: string
): string => {
  if (!roleName) {
    // For verification/reset tokens that don't need role
    return generateVerificationToken(user);
  }
  return generateAccessToken(user, roleName);
};

/**
 * Verify and decode a JWT token with type validation
 */
export const verifyToken = (
  token: string,
  expectedType?: TokenType
): JwtPayload => {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    }) as JwtPayload;

    // Validate token type if specified
    if (expectedType && decoded.type !== expectedType) {
      throw new Error(
        `Invalid token type. Expected: ${expectedType}, Got: ${decoded.type}`
      );
    }

    return decoded;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new Error('Token has expired');
    } else if (error instanceof jwt.JsonWebTokenError) {
      throw new Error('Invalid token');
    } else if (
      error instanceof Error &&
      error.message.includes('Invalid token type')
    ) {
      throw error;
    } else {
      throw new Error('Token verification failed');
    }
  }
};

/**
 * Verify access token specifically
 */
export const verifyAccessToken = (token: string): AccessTokenPayload => {
  return verifyToken(token, TokenType.ACCESS) as AccessTokenPayload;
};

/**
 * Verify refresh token specifically
 */
export const verifyRefreshToken = (token: string): RefreshTokenPayload => {
  return verifyToken(token, TokenType.REFRESH) as RefreshTokenPayload;
};

/**
 * Verify email verification token specifically
 */
export const verifyVerificationToken = (
  token: string
): VerificationTokenPayload => {
  return verifyToken(
    token,
    TokenType.EMAIL_VERIFICATION
  ) as VerificationTokenPayload;
};

/**
 * Verify password reset token specifically
 */
export const verifyResetToken = (token: string): ResetTokenPayload => {
  return verifyToken(token, TokenType.PASSWORD_RESET) as ResetTokenPayload;
};

/**
 * Extract token from Authorization header
 */
export const extractTokenFromHeader = (
  authHeader: string | undefined
): string | null => {
  if (!authHeader) {
    return null;
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return null;
  }

  return parts[1];
};

/**
 * Get token expiration time in seconds based on type
 */
export const getTokenExpirationTime = (tokenType: TokenType): number => {
  let expiresIn: string;

  switch (tokenType) {
    case TokenType.ACCESS:
      expiresIn = JWT_ACCESS_EXPIRES_IN;
      break;
    case TokenType.REFRESH:
      expiresIn = JWT_REFRESH_EXPIRES_IN;
      break;
    case TokenType.EMAIL_VERIFICATION:
      expiresIn = JWT_VERIFICATION_EXPIRES_IN;
      break;
    case TokenType.PASSWORD_RESET:
      expiresIn = JWT_RESET_EXPIRES_IN;
      break;
    default:
      return 900; // 15 minutes default
  }

  if (typeof expiresIn === 'string') {
    const unit = expiresIn.slice(-1);
    const value = parseInt(expiresIn.slice(0, -1));

    switch (unit) {
      case 's':
        return value;
      case 'm':
        return value * 60;
      case 'h':
        return value * 60 * 60;
      case 'd':
        return value * 60 * 60 * 24;
      default:
        return 900; // 15 minutes default
    }
  }

  return 900; // 15 minutes default
};

/**
 * Decode token without verification (for debugging)
 */
export const decodeTokenUnsafe = (token: string): any => {
  return jwt.decode(token);
};

/**
 * Check if token is expired without verification
 */
export const isTokenExpired = (token: string): boolean => {
  try {
    const decoded: any = jwt.decode(token);
    if (!decoded || !decoded.exp) {
      return true;
    }

    const currentTime = Math.floor(Date.now() / 1000);
    return decoded.exp < currentTime;
  } catch {
    return true;
  }
};

/**
 * Get remaining time until token expires (in seconds)
 */
export const getTokenRemainingTime = (token: string): number => {
  try {
    const decoded: any = jwt.decode(token);
    if (!decoded || !decoded.exp) {
      return 0;
    }

    const currentTime = Math.floor(Date.now() / 1000);
    const remainingTime = decoded.exp - currentTime;
    return Math.max(0, remainingTime);
  } catch {
    return 0;
  }
};

/**
 * Get token type from token (without verification)
 */
export const getTokenType = (token: string): TokenType | null => {
  try {
    const decoded: any = jwt.decode(token);
    return decoded?.type || null;
  } catch {
    return null;
  }
};

/**
 * Validate token structure (without verifying signature)
 */
export const validateTokenStructure = (token: string): boolean => {
  try {
    const decoded: any = jwt.decode(token);
    return !!(
      decoded &&
      decoded.id &&
      decoded.email &&
      decoded.role_id &&
      decoded.type &&
      Object.values(TokenType).includes(decoded.type)
    );
  } catch {
    return false;
  }
};
