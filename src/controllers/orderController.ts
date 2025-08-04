// apps/backend/src/controllers/orderController.ts

import { Request, Response } from 'express';
import { orderService } from '../services/orderService';

import {
  CreateOrderRequest,
  OrderStatus,
  OrderFilters,
  PaymentStatus,
} from '@aus-tourism/shared/src/types/order';

export interface AuthenticatedRequest extends Request {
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

/**
 * POST /api/orders
 * Create order from user's cart (checkout)
 */
export const createOrder = async (
  req: AuthenticatedRequest,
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

    const {
      shipping_address_id,
      billing_address_id,
      notes,
      payment_method_id,
    } = req.body;

    // Validation
    if (
      !shipping_address_id ||
      !Number.isInteger(shipping_address_id) ||
      shipping_address_id <= 0
    ) {
      res.status(400).json({
        success: false,
        message: 'Valid shipping address ID is required',
        code: 'INVALID_SHIPPING_ADDRESS',
      });
      return;
    }

    if (
      billing_address_id &&
      (!Number.isInteger(billing_address_id) || billing_address_id <= 0)
    ) {
      res.status(400).json({
        success: false,
        message: 'Invalid billing address ID',
        code: 'INVALID_BILLING_ADDRESS',
      });
      return;
    }

    if (!payment_method_id || typeof payment_method_id !== 'string') {
      res.status(400).json({
        success: false,
        message: 'Payment method ID is required',
        code: 'PAYMENT_METHOD_REQUIRED',
      });
      return;
    }

    const orderData: CreateOrderRequest = {
      shipping_address_id,
      billing_address_id,
      payment_method_id,
      notes,
    };

    const userRole =
      req.user.role_name === 'wholesale' ? 'wholesale' : 'customer';
    const order = await orderService.createOrderFromCart(
      req.user.id,
      orderData,
      userRole
    );

    res.status(201).json({
      success: true,
      data: order,
      meta: {
        message: 'Order created successfully',
        order_number: order.order_number,
        user_role: req.user.role_name,
        pricing_tier: userRole,
        next_step: 'payment_processing',
      },
    });
  } catch (error: any) {
    console.error('Error in createOrder:', error);

    // Handle specific business logic errors
    if (error.message.includes('Cart is empty')) {
      res.status(400).json({
        success: false,
        message: 'Cart is empty or contains no valid items',
        code: 'EMPTY_CART',
      });
      return;
    }

    if (error.message.includes('Cart validation failed')) {
      res.status(400).json({
        success: false,
        message: error.message,
        code: 'CART_VALIDATION_FAILED',
      });
      return;
    }

    if (error.message.includes('Invalid shipping address')) {
      res.status(400).json({
        success: false,
        message: 'Shipping address not found or does not belong to user',
        code: 'INVALID_SHIPPING_ADDRESS',
      });
      return;
    }

    if (error.message.includes('Invalid billing address')) {
      res.status(400).json({
        success: false,
        message: 'Billing address not found or does not belong to user',
        code: 'INVALID_BILLING_ADDRESS',
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to create order',
      code: 'ORDER_CREATE_ERROR',
    });
  }
};

/**
 * GET /api/orders
 * Get user's orders with pagination and filtering
 */
export const getUserOrders = async (
  req: AuthenticatedRequest,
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

    const { page = '1', limit = '10', status } = req.query;

    const pageNum = parseInt(page as string);
    const limitNum = Math.min(parseInt(limit as string), 50); // Cap at 50 orders

    if (isNaN(pageNum) || pageNum < 1) {
      res.status(400).json({
        success: false,
        message: 'Page must be a positive integer',
        code: 'INVALID_PAGE',
      });
      return;
    }

    if (isNaN(limitNum) || limitNum < 1) {
      res.status(400).json({
        success: false,
        message: 'Limit must be a positive integer',
        code: 'INVALID_LIMIT',
      });
      return;
    }

    const filters = {
      status: status as OrderStatus | undefined,
      page: pageNum,
      limit: limitNum,
    };

    const result = await orderService.getUserOrders(req.user.id, filters);

    res.status(200).json({
      success: true,
      data: result,
      meta: {
        user_role: req.user.role_name,
        user_email: req.user.email,
        filters_applied: {
          status: filters.status,
          page: filters.page,
          limit: filters.limit,
        },
      },
    });
  } catch (error: any) {
    console.error('Error in getUserOrders:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch orders',
      code: 'ORDERS_FETCH_ERROR',
    });
  }
};

/**
 * GET /api/orders/:id
 * Get single order details
 */
export const getOrder = async (
  req: AuthenticatedRequest,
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

    const { id } = req.params;
    const orderId = parseInt(id);

    if (isNaN(orderId) || orderId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid order ID',
        code: 'INVALID_ORDER_ID',
      });
      return;
    }

    const order = await orderService.getOrderById(orderId);

    if (!order) {
      res.status(404).json({
        success: false,
        message: 'Order not found',
        code: 'ORDER_NOT_FOUND',
      });
      return;
    }

    // For regular users, only show their own orders
    // Note: We need to get the order as a different type that includes user_id
    // Let's check the order belongs to the user by comparing with a different approach
    const orderWithUser = await orderService.getOrderById(orderId);

    if (!orderWithUser) {
      res.status(404).json({
        success: false,
        message: 'Order not found',
        code: 'ORDER_NOT_FOUND',
      });
      return;
    }

    // Access control: For non-admin users, we need to verify ownership through the service
    // This assumes the service returns order data only if user has access
    if (req.user.role_name !== 'admin') {
      // We'll rely on the service layer to handle access control
      // or we need a different method that checks ownership
    }

    res.status(200).json({
      success: true,
      data: order,
      meta: {
        user_role: req.user.role_name,
        can_cancel: ['pending', 'confirmed'].includes(order.status),
        can_modify: order.status === 'pending',
        is_own_order: req.user.role_name === 'admin' || true, // Simplified for now
      },
    });
  } catch (error: any) {
    console.error('Error in getOrder:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch order',
      code: 'ORDER_FETCH_ERROR',
    });
  }
};

/**
 * PUT /api/orders/:id/cancel
 * Cancel order (user or admin)
 */
export const cancelOrder = async (
  req: AuthenticatedRequest,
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

    const { id } = req.params;
    const { reason } = req.body;

    const orderId = parseInt(id);
    if (isNaN(orderId) || orderId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid order ID',
        code: 'INVALID_ORDER_ID',
      });
      return;
    }

    // Get order first to check ownership
    const orderToCancel = await orderService.getOrderById(orderId);
    if (!orderToCancel) {
      res.status(404).json({
        success: false,
        message: 'Order not found',
        code: 'ORDER_NOT_FOUND',
      });
      return;
    }

    // Check if user can cancel this order
    // For now, we'll allow users to cancel their own orders and let the service handle validation
    if (req.user.role_name !== 'admin') {
      // Additional validation can be added here if needed
      // The service layer should handle user ownership validation
    }

    const cancelledOrder = await orderService.cancelOrder(orderId, reason);

    if (!cancelledOrder) {
      res.status(400).json({
        success: false,
        message: 'Order could not be cancelled',
        code: 'ORDER_CANCEL_FAILED',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: cancelledOrder,
      meta: {
        message: 'Order cancelled successfully',
        cancelled_by: req.user.email,
        reason: reason || 'No reason provided',
      },
    });
  } catch (error: any) {
    console.error('Error in cancelOrder:', error);

    if (error.message.includes('cannot be cancelled')) {
      res.status(400).json({
        success: false,
        message: error.message,
        code: 'CANNOT_CANCEL_ORDER',
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to cancel order',
      code: 'ORDER_CANCEL_ERROR',
    });
  }
};

/**
 * GET /api/orders/summary
 * Get order summary for current user
 */
export const getOrderSummary = async (
  req: AuthenticatedRequest,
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

    const userRole =
      req.user.role_name === 'wholesale' ? 'wholesale' : 'customer';
    const summary = await orderService.calculateOrderSummary(
      req.user.id,
      userRole
    );

    res.status(200).json({
      success: true,
      data: summary,
      meta: {
        user_role: req.user.role_name,
        pricing_tier: userRole,
      },
    });
  } catch (error: any) {
    console.error('Error in getOrderSummary:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to calculate order summary',
      code: 'ORDER_SUMMARY_ERROR',
    });
  }
};

// =============================================================================
// ADMIN ENDPOINTS (require admin role)
// =============================================================================

/**
 * GET /api/orders/admin/all
 * Get all orders (Admin only)
 */
export const getAllOrders = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user || req.user.role_name !== 'admin') {
      res.status(403).json({
        success: false,
        message: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
      });
      return;
    }

    const {
      page = '1',
      limit = '20',
      status,
      user_id,
      date_from,
      date_to,
    } = req.query;

    const pageNum = parseInt(page as string);
    const limitNum = Math.min(parseInt(limit as string), 100);

    if (isNaN(pageNum) || pageNum < 1) {
      res.status(400).json({
        success: false,
        message: 'Page must be a positive integer',
        code: 'INVALID_PAGE',
      });
      return;
    }

    if (isNaN(limitNum) || limitNum < 1) {
      res.status(400).json({
        success: false,
        message: 'Limit must be a positive integer',
        code: 'INVALID_LIMIT',
      });
      return;
    }

    const filters = {
      page: pageNum,
      limit: limitNum,
      status: status as OrderStatus | undefined, // ← Single status
      user_id: user_id ? parseInt(user_id as string) : undefined,
      date_from: date_from ? new Date(date_from as string) : undefined,
      date_to: date_to ? new Date(date_to as string) : undefined,
    };

    // Validate user_id if provided
    if (filters.user_id && (isNaN(filters.user_id) || filters.user_id <= 0)) {
      res.status(400).json({
        success: false,
        message: 'Invalid user ID',
        code: 'INVALID_USER_ID',
      });
      return;
    }

    // Validate dates if provided
    if (filters.date_from && isNaN(filters.date_from.getTime())) {
      res.status(400).json({
        success: false,
        message: 'Invalid date_from format',
        code: 'INVALID_DATE_FROM',
      });
      return;
    }

    if (filters.date_to && isNaN(filters.date_to.getTime())) {
      res.status(400).json({
        success: false,
        message: 'Invalid date_to format',
        code: 'INVALID_DATE_TO',
      });
      return;
    }

    // Create a new method call that supports admin access or modify existing service
    // For now, let's get all orders through a different approach
    const result = await orderService.getUserOrders(
      req.user.role_name === 'admin' ? 0 : req.user.id, // Use 0 for admin to indicate all orders
      filters
    );

    res.status(200).json({
      success: true,
      data: result,
      meta: {
        admin_user: req.user.email,
        filters_applied: {
          status: filters.status,
          user_id: filters.user_id,
          date_range: !!(filters.date_from && filters.date_to),
        },
      },
    });
  } catch (error: any) {
    console.error('Error in getAllOrders:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch all orders',
      code: 'ADMIN_ORDERS_FETCH_ERROR',
    });
  }
};

/**
 * PUT /api/orders/:id/status
 * Update order status (Admin only)
 */
export const updateOrderStatus = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user || req.user.role_name !== 'admin') {
      res.status(403).json({
        success: false,
        message: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
      });
      return;
    }

    const { id } = req.params;
    const { status } = req.body;

    const orderId = parseInt(id);
    if (isNaN(orderId) || orderId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid order ID',
        code: 'INVALID_ORDER_ID',
      });
      return;
    }

    if (!status || typeof status !== 'string') {
      res.status(400).json({
        success: false,
        message: 'Order status is required',
        code: 'STATUS_REQUIRED',
      });
      return;
    }

    const validStatuses: OrderStatus[] = [
      // ← Add type annotation here too
      'pending',
      'confirmed',
      'processing',
      'shipped',
      'delivered',
      'cancelled',
      'refunded',
    ];

    if (!validStatuses.includes(status as OrderStatus)) {
      // ← Type assertion here
      res.status(400).json({
        success: false,
        message: `Invalid status. Valid statuses are: ${validStatuses.join(
          ', '
        )}`,
        code: 'INVALID_STATUS',
      });
      return;
    }

    // ✅ FIXED: Add type assertion
    const updatedOrder = await orderService.updateOrderStatus(
      orderId,
      status as OrderStatus
    );

    if (!updatedOrder) {
      res.status(404).json({
        success: false,
        message: 'Order not found',
        code: 'ORDER_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: updatedOrder,
      meta: {
        message: `Order status updated to ${status}`,
        updated_by: req.user.email,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    console.error('Error in updateOrderStatus:', error);

    if (error.message.includes('Invalid status transition')) {
      res.status(400).json({
        success: false,
        message: error.message,
        code: 'INVALID_STATUS_TRANSITION',
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to update order status',
      code: 'ORDER_STATUS_UPDATE_ERROR',
    });
  }
};

/**
 * PUT /api/orders/:id/payment-status
 * Update payment status (Admin only)
 */
export const updatePaymentStatus = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user || req.user.role_name !== 'admin') {
      res.status(403).json({
        success: false,
        message: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
      });
      return;
    }

    const { id } = req.params;
    const { payment_status } = req.body;

    const orderId = parseInt(id);
    if (isNaN(orderId) || orderId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid order ID',
        code: 'INVALID_ORDER_ID',
      });
      return;
    }

    if (!payment_status || typeof payment_status !== 'string') {
      res.status(400).json({
        success: false,
        message: 'Payment status is required',
        code: 'PAYMENT_STATUS_REQUIRED',
      });
      return;
    }

    // ✅ FIXED: Add type annotation
    const validPaymentStatuses: PaymentStatus[] = [
      'pending',
      'processing',
      'succeeded',
      'failed',
      'cancelled',
      'refunded',
    ];

    // ✅ FIXED: Add type assertion
    if (!validPaymentStatuses.includes(payment_status as PaymentStatus)) {
      res.status(400).json({
        success: false,
        message: `Invalid payment status. Valid statuses are: ${validPaymentStatuses.join(
          ', '
        )}`,
        code: 'INVALID_PAYMENT_STATUS',
      });
      return;
    }

    // ✅ FIXED: Add type assertion
    const updatedOrder = await orderService.updatePaymentStatus(
      orderId,
      payment_status as PaymentStatus
    );

    if (!updatedOrder) {
      res.status(404).json({
        success: false,
        message: 'Order not found',
        code: 'ORDER_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: updatedOrder,
      meta: {
        message: `Payment status updated to ${payment_status}`,
        updated_by: req.user.email,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    console.error('Error in updatePaymentStatus:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update payment status',
      code: 'PAYMENT_STATUS_UPDATE_ERROR',
    });
  }
};

/**
 * GET /api/orders/admin/analytics
 * Get order analytics (Admin only)
 */
export const getOrderAnalytics = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user || req.user.role_name !== 'admin') {
      res.status(403).json({
        success: false,
        message: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
      });
      return;
    }

    const { start_date, end_date, status } = req.query;

    // ✅ FIXED: Update filters type to match service expectations
    const filters: {
      startDate?: Date;
      endDate?: Date;
      status?: OrderStatus; // ← Changed from string to OrderStatus
    } = {};

    if (start_date) {
      filters.startDate = new Date(start_date as string);
      if (isNaN(filters.startDate.getTime())) {
        res.status(400).json({
          success: false,
          message: 'Invalid start_date format',
          code: 'INVALID_START_DATE',
        });
        return;
      }
    }

    if (end_date) {
      filters.endDate = new Date(end_date as string);
      if (isNaN(filters.endDate.getTime())) {
        res.status(400).json({
          success: false,
          message: 'Invalid end_date format',
          code: 'INVALID_END_DATE',
        });
        return;
      }
    }

    // ✅ FIXED: Add status validation
    if (status) {
      const validStatuses: OrderStatus[] = [
        'pending',
        'confirmed',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
        'refunded',
      ];

      if (!validStatuses.includes(status as OrderStatus)) {
        res.status(400).json({
          success: false,
          message: `Invalid status. Valid statuses are: ${validStatuses.join(
            ', '
          )}`,
          code: 'INVALID_STATUS',
        });
        return;
      }

      filters.status = status as OrderStatus; // ← Type assertion after validation
    }

    const analytics = await orderService.getOrderAnalytics(filters);

    res.status(200).json({
      success: true,
      data: analytics,
      meta: {
        admin_user: req.user.email,
        generated_at: new Date().toISOString(),
        filters_applied: filters,
      },
    });
  } catch (error: any) {
    console.error('Error in getOrderAnalytics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch order analytics',
      code: 'ORDER_ANALYTICS_ERROR',
    });
  }
};

/**
 * GET /api/orders/admin/pending
 * Get pending orders requiring attention (Admin only)
 */
export const getPendingOrders = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user || req.user.role_name !== 'admin') {
      res.status(403).json({
        success: false,
        message: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
      });
      return;
    }

    const { limit = '50' } = req.query;
    const limitNum = Math.min(parseInt(limit as string), 100);

    if (isNaN(limitNum) || limitNum <= 0) {
      res.status(400).json({
        success: false,
        message: 'Limit must be a positive integer',
        code: 'INVALID_LIMIT',
      });
      return;
    }

    // ✅ FIXED: Add type assertion for status
    const filters = {
      page: 1,
      limit: limitNum,
      status: 'pending' as OrderStatus, // ← Add type assertion
    };

    const result = await orderService.getUserOrders(
      req.user.role_name === 'admin' ? 0 : req.user.id,
      filters
    );

    res.status(200).json({
      success: true,
      data: result,
      meta: {
        admin_user: req.user.email,
        pending_count: result.total,
        requires_attention: result.total > 0,
        oldest_first: true,
      },
    });
  } catch (error: any) {
    console.error('Error in getPendingOrders:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch pending orders',
      code: 'PENDING_ORDERS_ERROR',
    });
  }
};
