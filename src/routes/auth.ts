import { Router } from 'express';
import {
  register,
  login,
  logout,
  refreshToken,
  getProfile,
  updateProfile,
  changePassword,
  requestPasswordReset,
  resetPassword,
  verifyEmail,
  resendVerification,
} from '../controllers/authController';
import { requireAuth } from '../middlewares/auth';

const router = Router();

/**
 * Authentication Routes
 * Clean routes with no validation - services handle all validation
 */

// =============================================================================
// PUBLIC AUTHENTICATION ROUTES
// =============================================================================

/**
 * POST /auth/register - Register new user account
 */
router.post('/register', register);

/**
 * POST /auth/login - Login with email and password
 */
router.post('/login', login);

/**
 * POST /auth/refresh - Refresh access token
 */
router.post('/refresh', refreshToken);

/**
 * POST /auth/forgot-password - Request password reset
 */
router.post('/forgot-password', requestPasswordReset);

/**
 * POST /auth/reset-password - Reset password with token
 */
router.post('/reset-password', resetPassword);

/**
 * POST /auth/verify-email - Verify email with token
 */
router.post('/verify-email', verifyEmail);

/**
 * POST /auth/resend-verification - Resend email verification
 */
router.post('/resend-verification', resendVerification);

// =============================================================================
// PROTECTED AUTHENTICATION ROUTES
// =============================================================================

/**
 * POST /auth/logout - Logout current user
 */
router.post('/logout', requireAuth, logout);

/**
 * GET /auth/profile - Get current user profile
 */
router.get('/profile', requireAuth, getProfile);

/**
 * PUT /auth/profile - Update user profile
 */
router.put('/profile', requireAuth, updateProfile);

/**
 * PUT /auth/change-password - Change user password
 */
router.put('/change-password', requireAuth, changePassword);

export default router;
