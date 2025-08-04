import { Router } from 'express';
import {
  getDesigns,
  getDesign,
  getDesignProducts,
  getDesignTags,
  getPopularDesigns,
  searchDesigns,
} from '../controllers/designController';
import { optionalAuth } from '../middlewares/auth';

const router = Router();

/**
 * Public Design Browsing Routes
 * These routes are accessible to all users (customers, wholesale, etc.)
 * Admin management routes are in /admin/designs
 * Clean routes with no validation - services handle all validation
 */

// =============================================================================
// DESIGN BROWSING ROUTES
// =============================================================================

/**
 * GET /designs - Get all active designs with pagination and filtering
 */
router.get('/', optionalAuth, getDesigns);

/**
 * GET /designs/popular - Get popular/trending designs
 */
router.get('/popular', optionalAuth, getPopularDesigns);

/**
 * GET /designs/tags - Get all available design tags
 */
router.get('/tags', getDesignTags);

/**
 * GET /designs/search - Search designs (alternative endpoint)
 */
router.get('/search', optionalAuth, searchDesigns);

/**
 * GET /designs/:id - Get single design with details
 */
router.get('/:id', optionalAuth, getDesign);

/**
 * GET /designs/:id/products - Get all products using this design
 */
router.get('/:id/products', optionalAuth, getDesignProducts);

export default router;
