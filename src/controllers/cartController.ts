// apps/backend/src/controllers/cartController.ts

import { Request, Response } from 'express';
import { cartService } from '../services/cartService';
import { CartItemRequest } from '@aus-tourism/shared/src/types/order';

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
 * GET /api/cart
 * Get user's cart with items, products, and pricing
 */
export const getCart = async (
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
    const cartDisplay = await cartService.getCartForUser(req.user.id, userRole);

    res.status(200).json({
      success: true,
      data: cartDisplay,
      meta: {
        user_role: req.user.role_name,
        pricing_tier: userRole,
        items_count: cartDisplay.total_items,
        total_quantity: cartDisplay.total_quantity,
        has_issues: cartDisplay.has_unavailable_items,
      },
    });
  } catch (error: any) {
    console.error('Error in getCart:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch cart',
      code: 'CART_FETCH_ERROR',
    });
  }
};

/**
 * GET /api/cart/summary
 * Get cart summary (quick overview for badges/headers)
 */
export const getCartSummary = async (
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

    const itemCount = await cartService.getCartItemCount(req.user.id);
    const userRole =
      req.user.role_name === 'wholesale' ? 'wholesale' : 'customer';

    res.status(200).json({
      success: true,
      data: {
        items_count: itemCount,
        user_role: req.user.role_name,
        pricing_tier: userRole,
      },
    });
  } catch (error: any) {
    console.error('Error in getCartSummary:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch cart summary',
      code: 'CART_SUMMARY_ERROR',
    });
  }
};

/**
 * POST /api/cart/items
 * Add item to cart (using product variant)
 */
export const addItemToCart = async (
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

    const { product_variant_id, quantity } = req.body;

    // Validation
    if (
      !product_variant_id ||
      !Number.isInteger(product_variant_id) ||
      product_variant_id <= 0
    ) {
      res.status(400).json({
        success: false,
        message: 'Valid product variant ID is required',
        code: 'INVALID_PRODUCT_VARIANT_ID',
      });
      return;
    }

    if (!quantity || !Number.isInteger(quantity) || quantity <= 0) {
      res.status(400).json({
        success: false,
        message: 'Valid quantity is required (must be positive integer)',
        code: 'INVALID_QUANTITY',
      });
      return;
    }

    if (quantity > 100) {
      res.status(400).json({
        success: false,
        message: 'Quantity cannot exceed 100 items',
        code: 'QUANTITY_TOO_HIGH',
      });
      return;
    }

    const itemData: CartItemRequest = {
      product_variant_id,
      quantity,
    };

    const cartItem = await cartService.addToCart(req.user.id, itemData);

    // Get updated cart summary
    const itemCount = await cartService.getCartItemCount(req.user.id);

    res.status(201).json({
      success: true,
      data: cartItem,
      meta: {
        message: 'Item added to cart successfully',
        cart_items_count: itemCount,
        user_role: req.user.role_name,
        pricing_tier:
          req.user.role_name === 'wholesale' ? 'wholesale' : 'customer',
      },
    });
  } catch (error: any) {
    console.error('Error in addItemToCart:', error);

    // Handle specific business logic errors
    if (error.message.includes('Variant not found')) {
      res.status(404).json({
        success: false,
        message: 'Product variant not found or no longer available',
        code: 'VARIANT_NOT_FOUND',
      });
      return;
    }

    if (error.message.includes('not available')) {
      res.status(400).json({
        success: false,
        message: 'Product variant is not available',
        code: 'VARIANT_NOT_AVAILABLE',
      });
      return;
    }

    if (error.message.includes('items available in stock')) {
      res.status(400).json({
        success: false,
        message: error.message,
        code: 'INSUFFICIENT_STOCK',
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to add item to cart',
      code: 'CART_ADD_ERROR',
    });
  }
};

/**
 * PUT /api/cart/items/:id
 * Update cart item quantity
 */
export const updateCartItem = async (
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
    const { quantity } = req.body;

    const cartItemId = parseInt(id);
    if (isNaN(cartItemId) || cartItemId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid cart item ID',
        code: 'INVALID_CART_ITEM_ID',
      });
      return;
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      res.status(400).json({
        success: false,
        message: 'Valid quantity is required (must be positive integer)',
        code: 'INVALID_QUANTITY',
      });
      return;
    }

    if (quantity > 100) {
      res.status(400).json({
        success: false,
        message: 'Quantity cannot exceed 100 items',
        code: 'QUANTITY_TOO_HIGH',
      });
      return;
    }

    // ✅ FIXED: Handle void return from service
    try {
      await cartService.updateCartItem(req.user.id, cartItemId, quantity);
    } catch (error: any) {
      // Handle specific service errors
      if (error.message.includes('Cart item not found')) {
        res.status(404).json({
          success: false,
          message: 'Cart item not found or access denied',
          code: 'CART_ITEM_NOT_FOUND',
        });
        return;
      }

      if (error.message.includes('items available in stock')) {
        res.status(400).json({
          success: false,
          message: error.message,
          code: 'INSUFFICIENT_STOCK',
        });
        return;
      }

      throw error; // Re-throw for the outer catch block
    }

    // Get updated cart summary
    const itemCount = await cartService.getCartItemCount(req.user.id);

    res.status(200).json({
      success: true,
      data: {
        cart_item_id: cartItemId,
        new_quantity: quantity,
        message: 'Cart item updated successfully',
      },
      meta: {
        cart_items_count: itemCount,
        user_role: req.user.role_name,
      },
    });
  } catch (error: any) {
    console.error('Error in updateCartItem:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update cart item',
      code: 'CART_UPDATE_ERROR',
    });
  }
};

/**
 * DELETE /api/cart/items/:id
 * Remove item from cart
 */
export const removeCartItem = async (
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
    const cartItemId = parseInt(id);

    if (isNaN(cartItemId) || cartItemId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid cart item ID',
        code: 'INVALID_CART_ITEM_ID',
      });
      return;
    }

    // ✅ FIXED: Use correct method name
    try {
      await cartService.removeCartItem(req.user.id, cartItemId);
    } catch (error: any) {
      // Handle specific service errors
      if (error.message.includes('Cart item not found')) {
        res.status(404).json({
          success: false,
          message: 'Cart item not found or access denied',
          code: 'CART_ITEM_NOT_FOUND',
        });
        return;
      }

      throw error; // Re-throw for the outer catch block
    }

    // Get updated cart summary
    const itemCount = await cartService.getCartItemCount(req.user.id);

    res.status(200).json({
      success: true,
      message: 'Item removed from cart successfully',
      meta: {
        cart_items_count: itemCount,
        user_role: req.user.role_name,
      },
    });
  } catch (error: any) {
    console.error('Error in removeCartItem:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to remove item from cart',
      code: 'CART_REMOVE_ERROR',
    });
  }
};

/**
 * DELETE /api/cart
 * Clear entire cart
 */
export const clearCart = async (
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

    await cartService.clearCart(req.user.id);

    res.status(200).json({
      success: true,
      message: 'Cart cleared successfully',
      meta: {
        cart_items_count: 0,
        user_role: req.user.role_name,
      },
    });
  } catch (error: any) {
    console.error('Error in clearCart:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to clear cart',
      code: 'CART_CLEAR_ERROR',
    });
  }
};

/**
 * GET /api/cart/validate
 * Validate entire cart (check stock, pricing, availability)
 */
export const validateCart = async (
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

    const validation = await cartService.validateCart(req.user.id);

    res.status(200).json({
      success: true,
      data: {
        is_valid: validation.isValid,
        errors: validation.errors,
        warnings: validation.warnings,
      },
      meta: {
        user_role: req.user.role_name,
        ready_for_checkout: validation.isValid,
      },
    });
  } catch (error: any) {
    console.error('Error in validateCart:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to validate cart',
      code: 'CART_VALIDATION_ERROR',
    });
  }
};

/**
 * POST /api/cart/items/bulk
 * Add multiple items to cart in one request
 */
export const addBulkItemsToCart = async (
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

    const { items } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({
        success: false,
        message: 'Items array is required and cannot be empty',
        code: 'INVALID_ITEMS_ARRAY',
      });
      return;
    }

    if (items.length > 50) {
      res.status(400).json({
        success: false,
        message: 'Cannot add more than 50 items at once',
        code: 'TOO_MANY_ITEMS',
      });
      return;
    }

    // Validate each item
    for (const item of items) {
      if (
        !item.product_variant_id ||
        !Number.isInteger(item.product_variant_id) ||
        item.product_variant_id <= 0
      ) {
        res.status(400).json({
          success: false,
          message: 'All items must have valid product variant IDs',
          code: 'INVALID_PRODUCT_VARIANT_ID',
        });
        return;
      }

      if (
        !item.quantity ||
        !Number.isInteger(item.quantity) ||
        item.quantity <= 0 ||
        item.quantity > 100
      ) {
        res.status(400).json({
          success: false,
          message: 'All items must have valid quantities (1-100)',
          code: 'INVALID_QUANTITY',
        });
        return;
      }
    }

    const results: {
      success: boolean;
      product_variant_id: number;
      error?: string;
    }[] = [];
    let successCount = 0;

    // Add items one by one (could be optimized with batch operations)
    for (const item of items) {
      try {
        const itemData: CartItemRequest = {
          product_variant_id: item.product_variant_id,
          quantity: item.quantity,
        };

        await cartService.addToCart(req.user.id, itemData);
        results.push({
          success: true,
          product_variant_id: item.product_variant_id,
        });
        successCount++;
      } catch (error: any) {
        results.push({
          success: false,
          product_variant_id: item.product_variant_id,
          error: error.message,
        });
      }
    }

    // Get updated cart summary
    const itemCount = await cartService.getCartItemCount(req.user.id);

    const statusCode =
      successCount > 0 ? (successCount === items.length ? 201 : 207) : 400;

    res.status(statusCode).json({
      success: successCount > 0,
      data: {
        results,
        total_items: items.length,
        successful_adds: successCount,
        failed_adds: items.length - successCount,
      },
      meta: {
        message: `${successCount} of ${items.length} items added successfully`,
        cart_items_count: itemCount,
        user_role: req.user.role_name,
      },
    });
  } catch (error: any) {
    console.error('Error in addBulkItemsToCart:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add bulk items to cart',
      code: 'BULK_ADD_ERROR',
    });
  }
};

/**
 * GET /api/cart/checkout-ready
 * Check if cart is ready for checkout
 */
export const checkCartCheckoutReady = async (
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

    const validation = await cartService.validateCart(req.user.id);
    const userRole =
      req.user.role_name === 'wholesale' ? 'wholesale' : 'customer';
    const cartDisplay = await cartService.getCartForUser(req.user.id, userRole);

    const isReady =
      validation.isValid &&
      cartDisplay.items.length > 0 &&
      cartDisplay.subtotal > 0 &&
      !cartDisplay.has_unavailable_items;

    res.status(200).json({
      success: true,
      data: {
        checkout_ready: isReady,
        items_count: cartDisplay.total_items,
        subtotal: cartDisplay.subtotal,
        has_issues: !validation.isValid || cartDisplay.has_unavailable_items,
        errors: validation.errors,
        warnings: validation.warnings,
      },
      meta: {
        user_role: req.user.role_name,
        pricing_tier: userRole,
        next_step: isReady ? 'proceed to checkout' : 'resolve cart issues',
      },
    });
  } catch (error: any) {
    console.error('Error in checkCartCheckoutReady:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to check checkout readiness',
      code: 'CHECKOUT_READY_ERROR',
    });
  }
};

/**
 * GET /api/cart/recent
 * Get recently added items to cart
 */
export const getRecentlyAddedItems = async (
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

    const { limit = '5' } = req.query;
    const limitNum = Math.min(parseInt(limit as string), 20);

    if (isNaN(limitNum) || limitNum <= 0) {
      res.status(400).json({
        success: false,
        message: 'Limit must be a positive integer',
        code: 'INVALID_LIMIT',
      });
      return;
    }

    const recentItems = await cartService.getRecentlyAddedItems(
      req.user.id,
      limitNum
    );

    res.status(200).json({
      success: true,
      data: recentItems,
      total: recentItems.length,
      meta: {
        user_role: req.user.role_name,
        limit: limitNum,
      },
    });
  } catch (error: any) {
    console.error('Error in getRecentlyAddedItems:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch recently added items',
      code: 'RECENT_ITEMS_ERROR',
    });
  }
};
