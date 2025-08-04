// apps/backend/src/controllers/authController.ts

import { Request, Response } from 'express';
import {
  createUser,
  getUserByEmailForAuth,
  getUserById,
  updateUser,
  updateUserPassword,
  verifyUserPassword,
  markEmailAsVerified,
  userExistsByEmail,
  UserWithRole,
} from '../services/userService';
import { getRoleByName } from '../services/roleService';
import { generateTokenPair, verifyToken, JwtPayload } from '../config/jwt';
import { comparePassword } from '../utils/password';
import {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendWelcomeEmail,
} from '../services/emailService';

/**
 * User Registration
 * POST /auth/register
 */
export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      first_name,
      last_name,
      email,
      password,
      phone,
      role = 'customer',
      acceptTerms,
      marketingConsent = false,
    } = req.body;

    // Check if user already exists
    const existingUser = await userExistsByEmail(email);
    if (existingUser) {
      res.status(400).json({
        success: false,
        message: 'User with this email already exists',
        code: 'EMAIL_EXISTS',
      });
      return;
    }

    // Get role ID
    const roleData = await getRoleByName(role);
    if (!roleData) {
      res.status(400).json({
        success: false,
        message: 'Invalid role specified',
        code: 'INVALID_ROLE',
      });
      return;
    }

    // Create user
    const newUser = await createUser({
      email,
      password,
      first_name,
      last_name,
      phone,
      role_id: roleData.id,
    });

    // Generate tokens
    const tokens = generateTokenPair(
      { id: newUser.id, email: newUser.email, role_id: newUser.role_id },
      roleData.name
    );

    // Send verification email
    try {
      await sendVerificationEmail(
        newUser.email,
        newUser.id,
        newUser.first_name || undefined
      );
    } catch (emailError) {
      console.error('Failed to send verification email:', emailError);
      // Don't fail registration if email fails
    }

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        user: {
          id: newUser.id,
          email: newUser.email,
          first_name: newUser.first_name,
          last_name: newUser.last_name,
          phone: newUser.phone,
          role: roleData.name,
          email_verified: newUser.email_verified,
          is_active: newUser.is_active,
          created_at: newUser.created_at,
        },
        tokens,
      },
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Registration failed',
      code: 'REGISTRATION_ERROR',
    });
  }
};

/**
 * User Login
 * POST /auth/login
 */
export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password, rememberMe = false } = req.body;

    // Get user with password hash
    const user = await getUserByEmailForAuth(email);
    if (!user) {
      res.status(401).json({
        success: false,
        message: 'Invalid email or password',
        code: 'INVALID_CREDENTIALS',
      });
      return;
    }

    // Check if account is active
    if (!user.is_active) {
      res.status(401).json({
        success: false,
        message: 'Account has been deactivated',
        code: 'ACCOUNT_DEACTIVATED',
      });
      return;
    }

    // Verify password
    const isValidPassword = await comparePassword(
      password,
      user.password_hash!
    );
    if (!isValidPassword) {
      res.status(401).json({
        success: false,
        message: 'Invalid email or password',
        code: 'INVALID_CREDENTIALS',
      });
      return;
    }

    // Get user with role information
    const userWithRole = await getUserById(user.id);
    if (!userWithRole) {
      res.status(500).json({
        success: false,
        message: 'User data error',
        code: 'USER_DATA_ERROR',
      });
      return;
    }

    // Generate tokens
    const tokens = generateTokenPair(
      { id: user.id, email: user.email, role_id: user.role_id },
      userWithRole.role.name
    );

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: userWithRole.id,
          email: userWithRole.email,
          first_name: userWithRole.first_name,
          last_name: userWithRole.last_name,
          phone: userWithRole.phone,
          role: userWithRole.role.name,
          email_verified: userWithRole.email_verified,
          is_active: userWithRole.is_active,
          created_at: userWithRole.created_at,
        },
        tokens,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Login failed',
      code: 'LOGIN_ERROR',
    });
  }
};

/**
 * User Logout
 * POST /auth/logout
 */
export const logout = async (req: Request, res: Response): Promise<void> => {
  try {
    // In a production app, you'd add the token to a blacklist
    // For now, we'll just return success
    // The client should remove the token from storage

    res.status(200).json({
      success: true,
      message: 'Logout successful',
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      success: false,
      message: 'Logout failed',
      code: 'LOGOUT_ERROR',
    });
  }
};

/**
 * Refresh Token
 * POST /auth/refresh
 */
export const refreshToken = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      res.status(400).json({
        success: false,
        message: 'Refresh token required',
        code: 'REFRESH_TOKEN_REQUIRED',
      });
      return;
    }

    // Verify refresh token
    const decoded = verifyToken(refreshToken);
    if (!decoded) {
      res.status(401).json({
        success: false,
        message: 'Invalid refresh token',
        code: 'INVALID_REFRESH_TOKEN',
      });
      return;
    }

    // Get current user data
    const user = await getUserById(decoded.id);
    if (!user || !user.is_active) {
      res.status(401).json({
        success: false,
        message: 'User not found or inactive',
        code: 'USER_INACTIVE',
      });
      return;
    }

    // Generate new tokens
    const tokens = generateTokenPair(
      { id: user.id, email: user.email, role_id: user.role_id },
      user.role.name
    );

    res.status(200).json({
      success: true,
      message: 'Token refreshed successfully',
      data: {
        tokens,
      },
    });
  } catch (error) {
    console.error('Token refresh error:', error);
    res.status(401).json({
      success: false,
      message: 'Token refresh failed',
      code: 'TOKEN_REFRESH_ERROR',
    });
  }
};

/**
 * Get Current User Profile
 * GET /auth/profile
 */
export const getProfile = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    // Get fresh user data from database
    const user = await getUserById(req.user.id);
    if (!user) {
      res.status(404).json({
        success: false,
        message: 'User not found',
        code: 'USER_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          first_name: user.first_name,
          last_name: user.last_name,
          phone: user.phone,
          role: user.role.name,
          email_verified: user.email_verified,
          is_active: user.is_active,
          created_at: user.created_at,
          updated_at: user.updated_at,
        },
      },
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get profile',
      code: 'GET_PROFILE_ERROR',
    });
  }
};

/**
 * Update User Profile
 * PUT /auth/profile
 */
export const updateProfile = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const { first_name, last_name, phone, marketingConsent } = req.body;

    // Update user
    const updatedUser = await updateUser(req.user.id, {
      first_name,
      last_name,
      phone,
    });

    if (!updatedUser) {
      res.status(404).json({
        success: false,
        message: 'User not found',
        code: 'USER_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: {
        user: {
          id: updatedUser.id,
          email: updatedUser.email,
          first_name: updatedUser.first_name,
          last_name: updatedUser.last_name,
          phone: updatedUser.phone,
          role: updatedUser.role.name,
          email_verified: updatedUser.email_verified,
          is_active: updatedUser.is_active,
          created_at: updatedUser.created_at,
          updated_at: updatedUser.updated_at,
        },
      },
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update profile',
      code: 'UPDATE_PROFILE_ERROR',
    });
  }
};

/**
 * Change Password
 * PUT /auth/change-password
 */
export const changePassword = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const { currentPassword, newPassword } = req.body;

    // Verify current password
    const isCurrentPasswordValid = await verifyUserPassword(
      req.user.id,
      currentPassword
    );
    if (!isCurrentPasswordValid) {
      res.status(400).json({
        success: false,
        message: 'Current password is incorrect',
        code: 'INVALID_CURRENT_PASSWORD',
      });
      return;
    }

    // Update password
    const success = await updateUserPassword(req.user.id, newPassword);
    if (!success) {
      res.status(500).json({
        success: false,
        message: 'Failed to update password',
        code: 'PASSWORD_UPDATE_ERROR',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Password changed successfully',
    });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to change password',
      code: 'CHANGE_PASSWORD_ERROR',
    });
  }
};

/**
 * Request Password Reset
 * POST /auth/forgot-password
 */
export const requestPasswordReset = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { email } = req.body;

    // Check if user exists
    const user = await getUserByEmailForAuth(email);
    if (!user) {
      // Don't reveal that user doesn't exist
      res.status(200).json({
        success: true,
        message:
          'If an account with this email exists, a password reset link has been sent',
      });
      return;
    }

    // Check if account is active
    if (!user.is_active) {
      res.status(400).json({
        success: false,
        message: 'Account is deactivated',
        code: 'ACCOUNT_DEACTIVATED',
      });
      return;
    }

    // Send password reset email
    try {
      await sendPasswordResetEmail(
        user.email,
        user.id,
        user.first_name || undefined
      );
    } catch (emailError) {
      console.error('Failed to send password reset email:', emailError);
      res.status(500).json({
        success: false,
        message: 'Failed to send password reset email',
        code: 'EMAIL_SEND_ERROR',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Password reset link has been sent to your email',
    });
  } catch (error) {
    console.error('Password reset request error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to process password reset request',
      code: 'PASSWORD_RESET_REQUEST_ERROR',
    });
  }
};

/**
 * Reset Password
 * POST /auth/reset-password
 */
export const resetPassword = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { token, password } = req.body;

    // Verify reset token
    const decoded = verifyToken(token);
    if (!decoded) {
      res.status(400).json({
        success: false,
        message: 'Invalid or expired reset token',
        code: 'INVALID_RESET_TOKEN',
      });
      return;
    }

    // Get user
    const user = await getUserById(decoded.id);
    if (!user || !user.is_active) {
      res.status(400).json({
        success: false,
        message: 'User not found or inactive',
        code: 'USER_INACTIVE',
      });
      return;
    }

    // Update password
    const success = await updateUserPassword(decoded.id, password);
    if (!success) {
      res.status(500).json({
        success: false,
        message: 'Failed to reset password',
        code: 'PASSWORD_RESET_ERROR',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Password reset successfully',
    });
  } catch (error) {
    console.error('Password reset error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to reset password',
      code: 'PASSWORD_RESET_ERROR',
    });
  }
};

/**
 * Verify Email
 * POST /auth/verify-email
 */
export const verifyEmail = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { token } = req.body;

    // Verify token
    const decoded = verifyToken(token);
    if (!decoded) {
      res.status(400).json({
        success: false,
        message: 'Invalid or expired verification token',
        code: 'INVALID_VERIFICATION_TOKEN',
      });
      return;
    }

    // Get user
    const user = await getUserById(decoded.id);
    if (!user) {
      res.status(400).json({
        success: false,
        message: 'User not found',
        code: 'USER_NOT_FOUND',
      });
      return;
    }

    // Check if already verified
    if (user.email_verified) {
      res.status(200).json({
        success: true,
        message: 'Email already verified',
      });
      return;
    }

    // Mark email as verified
    const success = await markEmailAsVerified(decoded.id);
    if (!success) {
      res.status(500).json({
        success: false,
        message: 'Failed to verify email',
        code: 'EMAIL_VERIFICATION_ERROR',
      });
      return;
    }

    // Send welcome email
    try {
      await sendWelcomeEmail(user.email, user.first_name || undefined);
    } catch (emailError) {
      console.error('Failed to send welcome email:', emailError);
      // Don't fail verification if welcome email fails
    }

    res.status(200).json({
      success: true,
      message: 'Email verified successfully',
    });
  } catch (error) {
    console.error('Email verification error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to verify email',
      code: 'EMAIL_VERIFICATION_ERROR',
    });
  }
};

/**
 * Resend Verification Email
 * POST /auth/resend-verification
 */
export const resendVerification = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { email } = req.body;

    // Get user
    const user = await getUserByEmailForAuth(email);
    if (!user) {
      // Don't reveal that user doesn't exist
      res.status(200).json({
        success: true,
        message:
          'If an account with this email exists, a verification email has been sent',
      });
      return;
    }

    // Check if already verified
    if (user.email_verified) {
      res.status(400).json({
        success: false,
        message: 'Email is already verified',
        code: 'EMAIL_ALREADY_VERIFIED',
      });
      return;
    }

    // Send verification email
    try {
      await sendVerificationEmail(
        user.email,
        user.id,
        user.first_name || undefined
      );
    } catch (emailError) {
      console.error('Failed to send verification email:', emailError);
      res.status(500).json({
        success: false,
        message: 'Failed to send verification email',
        code: 'EMAIL_SEND_ERROR',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Verification email has been sent',
    });
  } catch (error) {
    console.error('Resend verification error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to resend verification email',
      code: 'RESEND_VERIFICATION_ERROR',
    });
  }
};
