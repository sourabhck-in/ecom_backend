import { Router } from 'express';
import {
  getAllBaseProducts,
  getBaseProduct,
  getBaseProductsByCategory,
  getBaseProductCategories,
  getBaseProductMaterials,
  searchBaseProducts,
} from '../controllers/baseProductController';
import { optionalAuth } from '../middlewares/auth';

const router = Router();

/**
 * Public Base Product Browsing Routes
 * These routes are accessible to all users for product browsing
 * Admin management routes are in /admin/base-products
 * Clean routes with no validation - services handle all validation
 */

// =============================================================================
// MAIN BASE PRODUCT BROWSING ROUTES
// =============================================================================

/**
 * GET /base-products - Get all active base products with pagination and filtering
 */
router.get('/', optionalAuth, getAllBaseProducts);

/**
 * GET /base-products/categories - Get all unique categories
 */
router.get('/categories', getBaseProductCategories);

/**
 * GET /base-products/materials - Get all unique materials
 */
router.get('/materials', getBaseProductMaterials);

/**
 * GET /base-products/search - Search base products
 */
router.get('/search', optionalAuth, searchBaseProducts);

/**
 * GET /base-products/category/:category - Get base products by category
 */
router.get('/category/:category', optionalAuth, getBaseProductsByCategory);
// router.get('/category/:category', getBaseProductsByCategory);

/**
 * GET /base-products/:id - Get single base product with details
 */
router.get('/:id', optionalAuth, getBaseProduct);

export default router;
