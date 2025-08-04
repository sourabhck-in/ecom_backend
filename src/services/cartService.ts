// apps/backend/src/services/cartService.ts
// COMPLETE REWRITE: V3 Database-First Consistency + Role-Based Pricing Integration

import { query, transaction } from '../config/database';
import {
  Cart,
  CartItem,
  CartItemRequest,
  CartDisplay,
  CartSummary,
} from '@aus-tourism/shared/src/types/order';
import { Color } from '@aus-tourism/shared/src/types/color';
import { productVariantService } from './productVariantService';

export class CartService {
  /**
   * Get or create cart for user
   */
  async getOrCreateCart(userId: number): Promise<Cart> {
    // Try to get existing cart
    let result = await query(
      `SELECT id, user_id, created_at, updated_at FROM carts WHERE user_id = $1`,
      [userId]
    );

    if (result.rows.length > 0) {
      return {
        id: result.rows[0].id,
        user_id: result.rows[0].user_id,
        created_at: result.rows[0].created_at,
        updated_at: result.rows[0].updated_at,
      };
    }

    // Create new cart
    result = await query(
      `
      INSERT INTO carts (user_id)
      VALUES ($1)
      RETURNING id, user_id, created_at, updated_at
    `,
      [userId]
    );

    return {
      id: result.rows[0].id,
      user_id: result.rows[0].user_id,
      created_at: result.rows[0].created_at,
      updated_at: result.rows[0].updated_at,
    };
  }

  /**
   * Get cart with role-based pricing (V3 COMPLIANT)
   * Uses database-first approach with proper Color interface
   */
  async getCartForUser(
    userId: number,
    userRole: 'customer' | 'wholesale' = 'customer'
  ): Promise<CartDisplay> {
    const cart = await this.getOrCreateCart(userId);

    // DATABASE-FIRST QUERY: Using json_build_object for nested Color
    const result = await query(
      `
      SELECT 
        ci.id as cart_item_id,
        ci.quantity,
        ci.created_at as item_created_at,
        ci.updated_at as item_updated_at,
        
        -- Product Variant Info
        pv.id as variant_id,
        pv.wholesale_price,
        pv.customer_price,
        pv.discount_pct,
        pv.sale_pct,
        pv.stock_quantity,
        pv.sku,
        pv.weight_grams,
        
        -- FIXED: Complete Color object using json_build_object (V3 STANDARD)
        json_build_object(
          'id', c.id,
          'name', c.name,
          'hex_code', c.hex_code,
          'display_order', c.display_order,
          'is_active', c.is_active,
          'created_at', c.created_at
        ) as color,
        
        -- Product Info
        p.id as product_id,
        p.name as product_name,
        p.is_standalone_product,
        p.description as product_description,
        
        -- Base Product Info
        bp.id as base_product_id,
        bp.name as base_product_name,
        bp.category as base_product_category,
        bp.material as base_product_material,
        bp.dimensions as base_product_dimensions,
        
        -- Design Info (nullable for standalone products)
        d.id as design_id,
        d.name as design_name,
        d.image_url as design_image_url
        
      FROM cart_items ci
      JOIN product_variants pv ON ci.product_variant_id = pv.id
      JOIN colors c ON pv.color_id = c.id
      JOIN products p ON pv.product_id = p.id
      JOIN base_products bp ON p.base_product_id = bp.id
      LEFT JOIN designs d ON p.design_id = d.id
      WHERE ci.cart_id = $1 AND pv.is_active = true
      ORDER BY ci.created_at ASC
    `,
      [cart.id]
    );

    // Process cart items with V3 compliant structure
    let subtotal = 0;
    let totalItems = 0;
    let totalQuantity = 0;
    let hasUnavailableItems = false;

    const items: Array<{
      id: number;
      quantity: number;
      product_name: string;
      product_type: 'standalone' | 'design_combo';
      variant: {
        id: number;
        color: Color;
        sku: string | null;
        stock_quantity: number;
      };
      design?: {
        name: string;
        image_url: string | null;
      };
      base_product: {
        name: string;
        category: string | null;
      };
      unit_price: number;
      original_price: number;
      discount_applied: number;
      line_total: number;
      is_available: boolean;
      stock_warning?: string;
    }> = result.rows.map(row => {
      // ROLE-BASED PRICING CALCULATION (V3 STANDARD)
      let basePrice =
        userRole === 'wholesale'
          ? parseFloat(row.wholesale_price)
          : parseFloat(row.customer_price);

      let finalPrice = basePrice;
      let discountApplied = 0;

      // Apply discounts only for standalone products (V3 BUSINESS RULE)
      if (row.is_standalone_product) {
        if (parseFloat(row.sale_pct) > 0) {
          discountApplied = parseFloat(row.sale_pct);
          finalPrice = basePrice * (1 - parseFloat(row.sale_pct) / 100);
        } else if (parseFloat(row.discount_pct) > 0) {
          discountApplied = parseFloat(row.discount_pct);
          finalPrice = basePrice * (1 - parseFloat(row.discount_pct) / 100);
        }
      }

      const isAvailable = parseInt(row.stock_quantity) > 0;
      const lineTotal = parseFloat(
        (finalPrice * parseInt(row.quantity)).toFixed(2)
      );

      // Count totals
      totalItems++;
      totalQuantity += parseInt(row.quantity);
      if (isAvailable) {
        subtotal += lineTotal;
      } else {
        hasUnavailableItems = true;
      }

      // V3 COMPLIANT ITEM STRUCTURE - WITH PROPER TYPE CONVERSION
      return {
        id: parseInt(row.cart_item_id),
        quantity: parseInt(row.quantity),
        product_name: row.product_name as string,
        product_type: (row.is_standalone_product
          ? 'standalone'
          : 'design_combo') as 'standalone' | 'design_combo',

        // V3 COMPLIANT VARIANT STRUCTURE
        variant: {
          id: parseInt(row.variant_id),
          color: row.color as Color, // Full Color interface from database
          sku: row.sku as string | null,
          stock_quantity: parseInt(row.stock_quantity),
        },

        // Design info (null for standalone products)
        design: row.design_id
          ? {
              name: row.design_name as string,
              image_url: row.design_image_url as string | null,
            }
          : undefined,

        // Base product info
        base_product: {
          name: row.base_product_name as string,
          category: row.base_product_category as string | null,
        },

        // Pricing (V3 STANDARD)
        unit_price: parseFloat(finalPrice.toFixed(2)),
        original_price: parseFloat(basePrice.toFixed(2)),
        discount_applied: discountApplied,
        line_total: lineTotal,

        // Availability
        is_available: isAvailable,
        stock_warning:
          parseInt(row.stock_quantity) <= 5 && parseInt(row.stock_quantity) > 0
            ? `Only ${row.stock_quantity} left in stock`
            : undefined,
      };
    });

    // Calculate totals
    const estimatedShipping = this.calculateShipping(subtotal, items);
    const estimatedTax = parseFloat((subtotal * 0.1).toFixed(2)); // 10% tax
    const estimatedTotal = parseFloat(
      (subtotal + estimatedShipping + estimatedTax).toFixed(2)
    );

    return {
      id: cart.id,
      user_id: cart.user_id,
      items: items,
      subtotal: parseFloat(subtotal.toFixed(2)),
      estimated_shipping: estimatedShipping,
      estimated_tax: estimatedTax,
      estimated_total: estimatedTotal,
      total_items: totalItems,
      total_quantity: totalQuantity,
      has_unavailable_items: hasUnavailableItems,
      unavailable_items: items.filter(item => !item.is_available).length,
      pricing_tier: userRole,
    };
  }

  /**
   * Add item to cart with validation
   */
  async addToCart(userId: number, itemData: CartItemRequest): Promise<void> {
    // Validate product variant exists and is active
    const variant = await productVariantService.getVariantById(
      itemData.product_variant_id
    );
    if (!variant || !variant.is_active) {
      throw new Error('Product variant not found or inactive');
    }

    // Validate quantity
    if (itemData.quantity <= 0) {
      throw new Error('Quantity must be greater than 0');
    }

    if (itemData.quantity > variant.stock_quantity) {
      throw new Error(
        `Only ${variant.stock_quantity} items available in stock`
      );
    }

    await transaction(async client => {
      // Get or create cart
      const cart = await this.getOrCreateCart(userId);

      // Check if item already exists in cart
      const existingResult = await client.query(
        `SELECT id, quantity FROM cart_items 
         WHERE cart_id = $1 AND product_variant_id = $2`,
        [cart.id, itemData.product_variant_id]
      );

      if (existingResult.rows.length > 0) {
        // Update existing item
        const existingItem = existingResult.rows[0];
        const newQuantity = existingItem.quantity + itemData.quantity;

        if (newQuantity > variant.stock_quantity) {
          throw new Error(
            `Cannot add ${itemData.quantity} more. Only ${variant.stock_quantity} total available.`
          );
        }

        await client.query(
          `UPDATE cart_items 
           SET quantity = $1, updated_at = CURRENT_TIMESTAMP 
           WHERE id = $2`,
          [newQuantity, existingItem.id]
        );
      } else {
        // Add new item
        await client.query(
          `INSERT INTO cart_items (cart_id, product_variant_id, quantity)
           VALUES ($1, $2, $3)`,
          [cart.id, itemData.product_variant_id, itemData.quantity]
        );
      }

      // Update cart timestamp
      await client.query(
        `UPDATE carts SET updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
        [cart.id]
      );
    });
  }

  /**
   * Update cart item quantity
   */
  async updateCartItem(
    userId: number,
    cartItemId: number,
    quantity: number
  ): Promise<void> {
    if (quantity <= 0) {
      throw new Error('Quantity must be greater than 0');
    }

    await transaction(async client => {
      // Verify cart item belongs to user
      const result = await client.query(
        `SELECT ci.id, ci.product_variant_id, c.user_id, pv.stock_quantity
         FROM cart_items ci
         JOIN carts c ON ci.cart_id = c.id
         JOIN product_variants pv ON ci.product_variant_id = pv.id
         WHERE ci.id = $1`,
        [cartItemId]
      );

      if (result.rows.length === 0) {
        throw new Error('Cart item not found');
      }

      const item = result.rows[0];
      if (item.user_id !== userId) {
        throw new Error('Unauthorized to update this cart item');
      }

      if (quantity > item.stock_quantity) {
        throw new Error(`Only ${item.stock_quantity} items available in stock`);
      }

      // Update quantity
      await client.query(
        `UPDATE cart_items 
         SET quantity = $1, updated_at = CURRENT_TIMESTAMP 
         WHERE id = $2`,
        [quantity, cartItemId]
      );

      // Update cart timestamp
      await client.query(
        `UPDATE carts 
         SET updated_at = CURRENT_TIMESTAMP 
         WHERE user_id = $1`,
        [userId]
      );
    });
  }

  /**
   * Remove item from cart
   */
  async removeCartItem(userId: number, cartItemId: number): Promise<void> {
    await transaction(async client => {
      // Verify cart item belongs to user
      const result = await client.query(
        `SELECT ci.id, c.user_id
         FROM cart_items ci
         JOIN carts c ON ci.cart_id = c.id
         WHERE ci.id = $1`,
        [cartItemId]
      );

      if (result.rows.length === 0) {
        throw new Error('Cart item not found');
      }

      if (result.rows[0].user_id !== userId) {
        throw new Error('Unauthorized to remove this cart item');
      }

      // Remove item
      await client.query(`DELETE FROM cart_items WHERE id = $1`, [cartItemId]);

      // Update cart timestamp
      await client.query(
        `UPDATE carts 
         SET updated_at = CURRENT_TIMESTAMP 
         WHERE user_id = $1`,
        [userId]
      );
    });
  }

  /**
   * Clear entire cart
   */
  async clearCart(userId: number): Promise<void> {
    await transaction(async client => {
      const cart = await this.getOrCreateCart(userId);

      await client.query(`DELETE FROM cart_items WHERE cart_id = $1`, [
        cart.id,
      ]);

      await client.query(
        `UPDATE carts 
         SET updated_at = CURRENT_TIMESTAMP 
         WHERE id = $1`,
        [cart.id]
      );
    });
  }

  /**
   * Get cart item count for user (for badges/headers)
   */
  async getCartItemCount(userId: number): Promise<number> {
    const cart = await this.getOrCreateCart(userId);

    const result = await query(
      `SELECT COALESCE(SUM(quantity), 0) as total_quantity
       FROM cart_items ci
       JOIN product_variants pv ON ci.product_variant_id = pv.id
       WHERE ci.cart_id = $1 AND pv.is_active = true`,
      [cart.id]
    );

    return parseInt(result.rows[0].total_quantity);
  }

  /**
   * Get cart summary for checkout
   */
  async getCartSummary(
    userId: number,
    userRole: 'customer' | 'wholesale' = 'customer'
  ): Promise<CartSummary> {
    const cartDisplay = await this.getCartForUser(userId, userRole);

    const availableItems = cartDisplay.items.filter(item => item.is_available);

    return {
      total_items: availableItems.length,
      total_quantity: availableItems.reduce(
        (sum, item) => sum + item.quantity,
        0
      ),
      subtotal: cartDisplay.subtotal,
      discounts_total: availableItems.reduce((sum, item) => {
        return sum + (item.original_price - item.unit_price) * item.quantity;
      }, 0),
      estimated_shipping: cartDisplay.estimated_shipping,
      estimated_tax: cartDisplay.estimated_tax,
      estimated_total: cartDisplay.estimated_total,
      pricing_tier: userRole,
      has_unavailable_items: cartDisplay.has_unavailable_items,
      lowest_stock_quantity: Math.min(
        ...cartDisplay.items.map(item => item.variant.stock_quantity)
      ),
    };
  }

  /**
   * Validate cart before checkout
   */
  async validateCart(userId: number): Promise<{
    isValid: boolean;
    errors: string[];
    warnings: string[];
  }> {
    const errors: string[] = [];
    const warnings: string[] = [];

    try {
      const cartDisplay = await this.getCartForUser(userId, 'customer');

      if (cartDisplay.items.length === 0) {
        errors.push('Cart is empty');
        return { isValid: false, errors, warnings };
      }

      // Check each item
      for (const item of cartDisplay.items) {
        if (!item.is_available) {
          errors.push(
            `${item.product_name} (${item.variant.color.name}) is out of stock`
          );
        }

        if (
          item.variant.stock_quantity <= 5 &&
          item.variant.stock_quantity > 0
        ) {
          warnings.push(
            `Low stock: Only ${item.variant.stock_quantity} ${item.product_name} (${item.variant.color.name}) remaining`
          );
        }

        if (item.quantity > item.variant.stock_quantity) {
          errors.push(
            `Requested quantity (${item.quantity}) exceeds available stock (${item.variant.stock_quantity}) for ${item.product_name} (${item.variant.color.name})`
          );
        }
      }

      return {
        isValid: errors.length === 0,
        errors,
        warnings,
      };
    } catch (error) {
      errors.push('Failed to validate cart');
      return { isValid: false, errors, warnings };
    }
  }

  /**
   * Calculate shipping cost based on cart contents
   */
  private calculateShipping(subtotal: number, items: any[]): number {
    // Free shipping over $100
    if (subtotal >= 100) {
      return 0;
    }

    // Calculate based on weight if available
    const totalWeight = items.reduce((sum, item) => {
      const weight = item.variant?.weight_grams || 100; // Default 100g
      return sum + weight * item.quantity;
    }, 0);

    // $5 base + $0.01 per gram
    const shippingCost = 5 + totalWeight * 0.01;

    return parseFloat(Math.min(shippingCost, 25).toFixed(2)); // Cap at $25
  }

  /**
   * Get recently added items to cart
   */
  async getRecentlyAddedItems(
    userId: number,
    limit: number = 5
  ): Promise<any[]> {
    const result = await query(
      `
    SELECT 
      ci.id as cart_item_id,
      ci.quantity,
      ci.created_at as added_at,
      pv.id as variant_id,
      pv.size,
      pv.customer_price,
      pv.wholesale_price,
      p.name as product_name,
      p.description as product_description,
      bp.name as base_product_name,
      bp.category,
      d.name as design_name,
      d.image_url as design_image,
      c.name as color_name,
      c.hex_code as color_hex
    FROM cart_items ci
    JOIN product_variants pv ON ci.product_variant_id = pv.id
    JOIN products p ON pv.product_id = p.id
    JOIN base_products bp ON p.base_product_id = bp.id
    JOIN designs d ON p.design_id = d.id
    JOIN colors c ON pv.color_id = c.id
    WHERE ci.user_id = $1 
      AND ci.is_active = true 
      AND pv.is_active = true 
      AND p.is_active = true
    ORDER BY ci.created_at DESC
    LIMIT $2
    `,
      [userId, limit]
    );

    return result.rows.map(row => ({
      cart_item_id: row.cart_item_id,
      quantity: row.quantity,
      added_at: row.added_at,
      variant: {
        id: row.variant_id,
        size: row.size,
        customer_price: parseFloat(row.customer_price),
        wholesale_price: parseFloat(row.wholesale_price),
        color: {
          name: row.color_name,
          hex_code: row.color_hex,
        },
      },
      product: {
        name: row.product_name,
        description: row.product_description,
        base_product_name: row.base_product_name,
        category: row.category,
        design: {
          name: row.design_name,
          image_url: row.design_image,
        },
      },
    }));
  }
}

// Export singleton instance (V3 STANDARD)
export const cartService = new CartService();
