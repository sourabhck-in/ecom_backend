// apps/backend/src/routes/colors.ts
// FIXED: Public routes for browsing colors (customer-facing)

import { Router } from 'express';
import {
  getAllColors,
  getColor,
  getColorByName,
  getColorsForBaseProduct,
  getColorsForDesign,
  searchColors,
} from '../controllers/colorController';
import { optionalAuth } from '../middlewares/auth';

const router = Router();

/**
 * Public Color Browsing Routes
 * These routes are accessible to all users for product selection
 * Admin management routes are in /admin/colors
 * Clean routes with no validation - services handle all validation
 */

// =============================================================================
// COLOR BROWSING ROUTES
// =============================================================================

/**
 * GET /colors - Get all active colors ordered by display_order
 */
router.get('/', optionalAuth, getAllColors);

/**
 * GET /colors/search - Search colors
 */
router.get('/search', optionalAuth, searchColors);

/**
 * GET /colors/name/:name - Get color by name
 */
router.get('/name/:name', optionalAuth, getColorByName);

/**
 * GET /colors/base-product/:baseProductId - Get colors available for a base product
 */
router.get(
  '/base-product/:baseProductId',
  optionalAuth,
  getColorsForBaseProduct
);

/**
 * GET /colors/design/:designId - Get colors available for a design
 */
router.get('/design/:designId', optionalAuth, getColorsForDesign);

/**
 * GET /colors/:id - Get single color details
 */
router.get('/:id', optionalAuth, getColor);

export default router;
