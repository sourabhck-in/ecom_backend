import { Router } from 'express';
import {
  getCart,
  addItemToCart,
  updateCartItem,
  removeCartItem,
  clearCart,
  getCartSummary,
  validateCart,
  addBulkItemsToCart,
  checkCartCheckoutReady,
  getRecentlyAddedItems,
} from '../controllers/cartController';
import { requireAuth } from '../middlewares/auth';

const router = Router();

/**
 * Cart Routes (User-specific)
 * All routes require authentication
 * Clean routes with no validation - services handle all validation
 * Cart now works with product_variant_id instead of product_id
 */

// All cart routes require authentication
router.use(requireAuth);

// =============================================================================
// CART BROWSING ROUTES
// =============================================================================

/**
 * GET /cart - Get user's cart with all items and variant details
 */
router.get('/', getCart);

/**
 * GET /cart/summary - Get cart summary with totals and role-based pricing
 */
router.get('/summary', getCartSummary);

/**
 * GET /cart/recent - Get recently added items to cart
 */
router.get('/recent', getRecentlyAddedItems);

/**
 * GET /cart/checkout-ready - Check if cart is ready for checkout
 */
router.get('/checkout-ready', checkCartCheckoutReady);

// =============================================================================
// CART MODIFICATION ROUTES
// =============================================================================

/**
 * POST /cart/items - Add single item to cart (using product_variant_id)
 */
router.post('/items', addItemToCart);

/**
 * POST /cart/items/bulk - Add multiple items to cart at once
 */
router.post('/items/bulk', addBulkItemsToCart);

/**
 * PUT /cart/items/:itemId - Update cart item quantity
 */
router.put('/items/:itemId', updateCartItem);

/**
 * DELETE /cart/items/:itemId - Remove specific item from cart
 */
router.delete('/items/:itemId', removeCartItem);

/**
 * DELETE /cart - Clear entire cart
 */
router.delete('/', clearCart);

// =============================================================================
// CART VALIDATION ROUTES
// =============================================================================

/**
 * POST /cart/validate - Validate cart before checkout
 */
router.post('/validate', validateCart);

export default router;
