import { Router } from 'express';
import {
  getUser,
  updateUserProfile,
  changeUserPassword,
  getRoles,
} from '../controllers/userController';
import { requireAuth, requireSelfOrAdmin } from '../middlewares/auth';

const router = Router();

/**
 * Protected User Routes
 * All routes require authentication
 * Clean routes with no validation - services handle all validation
 */

// =============================================================================
// USER PROFILE ROUTES
// =============================================================================

/**
 * GET /users/roles - Get available roles
 */
router.get('/roles', requireAuth, getRoles);

/**
 * GET /users/:id - Get user by ID (self or admin only)
 */
router.get('/:id', requireAuth, requireSelfOrAdmin('id'), getUser);

/**
 * PUT /users/:id - Update user profile (self or admin only)
 */
router.put('/:id', requireAuth, requireSelfOrAdmin('id'), updateUserProfile);

/**
 * PUT /users/:id/password - Change user password (self or admin only)
 */
router.put(
  '/:id/password',
  requireAuth,
  requireSelfOrAdmin('id'),
  changeUserPassword
);

export default router;
