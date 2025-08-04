// apps/backend/src/routes/products.ts
// FIXED: Database-first approach + Enhanced role-based pricing
// ✅ CORRECTED: Only import methods that actually exist in productController.ts

import { Router } from 'express';
import {
  getProducts,
  getProduct,
  searchProducts,
  getProductsByDesign,
  getRelatedProducts,
  getFeaturedProducts,
  getPopularProducts,
  getRecentProducts,
  searchProductsByTags,
  getProductPricing,
  getProductAvailability,
  quickProductSearch,
} from '../controllers/productController';
import { optionalAuth } from '../middlewares/auth';

const router = Router();

/**
 * Public Product Routes (Customer-facing)
 * Clean routes with no validation - services handle all validation
 */

// =============================================================================
// MAIN PRODUCT BROWSING ROUTES
// =============================================================================

/**
 * GET /products - Get all active products with filtering and pagination
 */
router.get('/', optionalAuth, getProducts);

/**
 * GET /products/search - Search products with text and filters
 */
router.get('/search', optionalAuth, searchProducts);

/**
 * GET /products/quick-search - Quick search for autocomplete/suggestions
 */
router.get('/quick-search', optionalAuth, quickProductSearch);

/**
 * GET /products/advanced-search - Advanced search with multiple filters
 */
router.get('/advanced-search', optionalAuth, searchProducts);

// =============================================================================
// CURATED PRODUCT COLLECTIONS
// =============================================================================

/**
 * GET /products/featured - Get featured products
 */
router.get('/featured', optionalAuth, getFeaturedProducts);

/**
 * GET /products/popular - Get popular products
 */
router.get('/popular', optionalAuth, getPopularProducts);

/**
 * GET /products/recent - Get recently added products
 */
router.get('/recent', optionalAuth, getRecentProducts);

// =============================================================================
// FILTERED PRODUCT ROUTES
// =============================================================================

/**
 * GET /products/design/:designId - Get all products using a specific design
 */
router.get('/design/:designId', optionalAuth, getProductsByDesign);

/**
 * GET /products/tags/:tags - Search products by tags
 */
router.get('/tags/:tags', optionalAuth, searchProductsByTags);

// =============================================================================
// INDIVIDUAL PRODUCT ROUTES
// =============================================================================

/**
 * GET /products/:id - Get single product with all variants
 */
router.get('/:id', optionalAuth, getProduct);

/**
 * GET /products/:id/related - Get related products
 */
router.get('/:id/related', optionalAuth, getRelatedProducts);

/**
 * GET /products/:id/pricing - Get product pricing for user
 */
router.get('/:id/pricing', optionalAuth, getProductPricing);

/**
 * GET /products/:id/availability - Get product availability/stock
 */
router.get('/:id/availability', optionalAuth, getProductAvailability);

export default router;
