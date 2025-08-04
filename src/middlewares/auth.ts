// apps/backend/src/middlewares/auth.ts

import { Request, Response, NextFunction } from 'express';
import { verifyToken, JwtPayload } from '../config/jwt';
import { getUserById, UserWithRole } from '../services/userService';

// Extend Express Request interface to include user
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        email: string;
        first_name: string | null;
        last_name: string | null;
        role_id: number;
        role_name: string;
        email_verified: boolean;
        is_active: boolean;
      };
    }
  }
}

/**
 * Extract token from Authorization header
 */
const extractToken = (req: Request): string | null => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return null;
  }

  // Support both "Bearer TOKEN" and "TOKEN" formats
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }

  return authHeader;
};

/**
 * Middleware to authenticate JWT tokens
 * Sets req.user if token is valid, but doesn't require authentication
 */
export const authenticateToken = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = extractToken(req);

    if (!token) {
      // No token provided, continue without setting req.user
      return next();
    }

    // Verify the JWT token
    const decoded: JwtPayload = verifyToken(token);

    if (!decoded) {
      // Invalid token, continue without setting req.user
      return next();
    }

    // Get user details from database to ensure user still exists and is active
    const user: UserWithRole | null = await getUserById(decoded.id);

    if (!user) {
      // User not found, continue without setting req.user
      return next();
    }

    // Set user in request object
    req.user = {
      id: user.id,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      role_id: user.role_id,
      role_name: user.role.name,
      email_verified: user.email_verified,
      is_active: user.is_active,
    };

    next();
  } catch (error) {
    // Token verification failed, continue without setting req.user
    console.error('Token authentication error:', error);
    next();
  }
};

/**
 * Middleware to require authentication
 * Returns 401 if no valid token is provided
 */
export const requireAuth = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = extractToken(req);

    if (!token) {
      res.status(401).json({
        success: false,
        message: 'Access token required',
        code: 'TOKEN_MISSING',
      });
      return;
    }

    // Verify the JWT token
    const decoded: JwtPayload = verifyToken(token);

    if (!decoded) {
      res.status(401).json({
        success: false,
        message: 'Invalid or expired token',
        code: 'INVALID_TOKEN',
      });
      return;
    }

    // Get user details from database
    const user: UserWithRole | null = await getUserById(decoded.id);

    if (!user) {
      res.status(401).json({
        success: false,
        message: 'User not found',
        code: 'USER_NOT_FOUND',
      });
      return;
    }

    // Check if user account is active
    if (!user.is_active) {
      res.status(401).json({
        success: false,
        message: 'Account has been deactivated',
        code: 'ACCOUNT_DEACTIVATED',
      });
      return;
    }

    // Set user in request object
    req.user = {
      id: user.id,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      role_id: user.role_id,
      role_name: user.role.name,
      email_verified: user.email_verified,
      is_active: user.is_active,
    };

    next();
  } catch (error) {
    console.error('Authentication error:', error);

    if (error instanceof Error) {
      if (error.message === 'Token has expired') {
        res.status(401).json({
          success: false,
          message: 'Token has expired',
          code: 'TOKEN_EXPIRED',
        });
        return;
      }

      if (error.message === 'Invalid token') {
        res.status(401).json({
          success: false,
          message: 'Invalid token',
          code: 'INVALID_TOKEN',
        });
        return;
      }
    }

    res.status(500).json({
      success: false,
      message: 'Authentication failed',
      code: 'AUTH_ERROR',
    });
  }
};

/**
 * Middleware for optional authentication
 * Same as authenticateToken but with explicit naming
 */
export const optionalAuth = authenticateToken;

/**
 * Middleware to require email verification
 */
export const requireEmailVerification = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  if (!req.user.email_verified) {
    res.status(403).json({
      success: false,
      message: 'Email verification required',
      code: 'EMAIL_NOT_VERIFIED',
    });
    return;
  }

  next();
};

/**
 * Middleware to check if user is authenticated (for conditional logic)
 */
export const isAuthenticated = (req: Request): boolean => {
  return !!req.user;
};

/**
 * Get current user from request
 */
export const getCurrentUser = (req: Request) => {
  return req.user || null;
};

/**
 * Middleware to require specific user by ID (for profile operations)
 */
export const requireSelfOrAdmin = (userIdParam: string = 'id') => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const targetUserId = parseInt(req.params[userIdParam]);
    const currentUserId = req.user.id;
    const isAdmin = req.user.role_name === 'admin';

    // Allow if user is accessing their own data or if user is admin
    if (targetUserId === currentUserId || isAdmin) {
      return next();
    }

    res.status(403).json({
      success: false,
      message: 'Access denied - can only access your own data',
      code: 'ACCESS_DENIED',
    });
  };
};

/**
 * Middleware to refresh user data from database
 * Useful after operations that might change user state
 */
export const refreshUserData = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!req.user) {
    return next();
  }

  try {
    const user: UserWithRole | null = await getUserById(req.user.id);

    if (!user) {
      // User was deleted, clear user from request
      req.user = undefined;
      return next();
    }

    // Update user data in request
    req.user = {
      id: user.id,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      role_id: user.role_id,
      role_name: user.role.name,
      email_verified: user.email_verified,
      is_active: user.is_active,
    };

    next();
  } catch (error) {
    console.error('Error refreshing user data:', error);
    next();
  }
};

/**
 * Middleware to require specific roles
 */
export const requireRole = (allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role_name)) {
      res.status(403).json({
        success: false,
        message: 'Insufficient permissions',
        code: 'INSUFFICIENT_PERMISSIONS',
        required: allowedRoles,
        current: req.user.role_name,
      });
      return;
    }

    next();
  };
};