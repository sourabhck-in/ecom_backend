import { Router } from 'express';
import {
  createOrder,
  getOrder,
  getUserOrders,
  cancelOrder,
  getOrderSummary,
} from '../controllers/orderController';
import { requireAuth } from '../middlewares/auth';

const router = Router();

/**
 * Order Routes (User-specific)
 * All routes require authentication
 * Orders now work with product_variant_id in order_items
 * Admin order management routes are in /admin/orders
 * Clean routes with no validation - services handle all validation
 */

// All order routes require authentication
router.use(requireAuth);

// =============================================================================
// ORDER BROWSING ROUTES
// =============================================================================

/**
 * GET /orders/my-orders - Get current user's orders with pagination
 */
router.get('/my-orders', getUserOrders);

/**
 * GET /orders/search - Search user's own orders
 */
router.get('/search', getUserOrders); // Reuse with search parameters

/**
 * GET /orders/summary - Get order summary for current user
 */
router.get('/summary', getOrderSummary);

/**
 * GET /orders/:id - Get single order details (own orders only)
 */
router.get('/:id', getOrder);

/**
 * GET /orders/:id/invoice - Generate order invoice
 */
router.get('/:id/invoice', getOrder); // Enhanced to return invoice format

/**
 * GET /orders/:id/tracking - Get order tracking information
 */
router.get('/:id/tracking', getOrder); // Enhanced to return tracking info

// =============================================================================
// ORDER MODIFICATION ROUTES
// =============================================================================

/**
 * POST /orders - Create new order from cart (with variant validation)
 */
router.post('/', createOrder);

/**
 * PATCH /orders/:id/cancel - Cancel order (customer can cancel own orders)
 */
router.patch('/:id/cancel', cancelOrder);

/**
 * POST /orders/:id/notes - Add customer note to order
 */
router.post('/:id/notes', getOrder); // Enhanced to handle note addition

export default router;
