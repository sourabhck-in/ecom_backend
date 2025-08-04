// apps/backend/src/services/productVariantService.ts
// FIXED: Database-first approach + proper Color interface + RBAC integration

import { query, transaction } from '../config/database';
import {
  ProductVariant,
  ProductVariantWithColor,
  ProductVariantWithDetails,
  ProductVariantForUser,
  ProductVariantComplete,
  CreateProductVariantRequest,
  UpdateProductVariantRequest,
  BulkUpdateVariantsRequest,
  BulkStockUpdateRequest,
  VariantSearchRequest,
  VariantSearchResponse,
  LowStockVariant,
} from '@aus-tourism/shared/src/types/productVariant';
import { Color } from '@aus-tourism/shared/src/types/color';

export class ProductVariantService {
  /**
   * Get variant by ID with full details - RBAC INTEGRATED
   */
  async getVariantById(id: number): Promise<ProductVariantComplete | null> {
    const result = await query(
      `
      SELECT 
        pv.id,
        pv.product_id,
        pv.color_id,
        pv.wholesale_price,
        pv.customer_price,
        pv.discount_pct,
        pv.sale_pct,
        pv.stock_quantity,
        pv.low_stock_threshold,
        pv.inventory_reserved,
        pv.sku,
        pv.weight_grams,
        pv.is_active,
        pv.created_at,
        pv.updated_at,
        
        -- Full Color object (matches Color interface exactly)
        json_build_object(
          'id', c.id,
          'name', c.name,
          'hex_code', c.hex_code,
          'display_order', c.display_order,
          'is_active', c.is_active,
          'created_at', c.created_at
        ) as color,
        
        -- Product details
        json_build_object(
          'id', p.id,
          'name', p.name,
          'description', p.description,
          'is_standalone_product', p.is_standalone_product,
          'design_id', p.design_id,
          'base_product_id', p.base_product_id,
          'tags', p.tags
        ) as product,
        
        -- Design details (if applicable)
        CASE 
          WHEN d.id IS NOT NULL THEN json_build_object(
            'id', d.id,
            'name', d.name,
            'image_url', d.image_url
          )
          ELSE NULL
        END as design,
        
        -- Base product details
        json_build_object(
          'id', bp.id,
          'name', bp.name,
          'category', bp.category,
          'material', bp.material,
          'dimensions', bp.dimensions
        ) as base_product
        
      FROM product_variants pv
      JOIN colors c ON pv.color_id = c.id
      JOIN products p ON pv.product_id = p.id
      JOIN base_products bp ON p.base_product_id = bp.id
      LEFT JOIN designs d ON p.design_id = d.id
      WHERE pv.id = $1
    `,
      [id]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];

    return {
      id: row.id,
      product_id: row.product_id,
      color_id: row.color_id,
      wholesale_price: parseFloat(row.wholesale_price),
      customer_price: parseFloat(row.customer_price),
      discount_pct: parseFloat(row.discount_pct),
      sale_pct: parseFloat(row.sale_pct),
      stock_quantity: row.stock_quantity,
      low_stock_threshold: row.low_stock_threshold,
      inventory_reserved: row.inventory_reserved,
      sku: row.sku,
      weight_grams: row.weight_grams,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
      color: row.color as Color,
      product: row.product,
      design: row.design,
      base_product: row.base_product,
    };
  }

  /**
   * Get all variants for a product - FIXED: Returns proper Color interface
   */
  async getVariantsByProduct(
    productId: number
  ): Promise<ProductVariantWithColor[]> {
    const result = await query(
      `
      SELECT 
        pv.id,
        pv.product_id,
        pv.color_id,
        pv.wholesale_price,
        pv.customer_price,
        pv.discount_pct,
        pv.sale_pct,
        pv.stock_quantity,
        pv.low_stock_threshold,
        pv.inventory_reserved,
        pv.sku,
        pv.weight_grams,
        pv.is_active,
        pv.created_at,
        pv.updated_at,
        
        -- FIXED: Full Color object instead of flattened fields
        json_build_object(
          'id', c.id,
          'name', c.name,
          'hex_code', c.hex_code,
          'display_order', c.display_order,
          'is_active', c.is_active,
          'created_at', c.created_at
        ) as color
        
      FROM product_variants pv
      JOIN colors c ON pv.color_id = c.id
      WHERE pv.product_id = $1 AND pv.is_active = true
      ORDER BY c.display_order ASC, c.name ASC
    `,
      [productId]
    );

    return result.rows.map(row => ({
      id: row.id,
      product_id: row.product_id,
      color_id: row.color_id,
      wholesale_price: parseFloat(row.wholesale_price),
      customer_price: parseFloat(row.customer_price),
      discount_pct: parseFloat(row.discount_pct),
      sale_pct: parseFloat(row.sale_pct),
      stock_quantity: row.stock_quantity,
      low_stock_threshold: row.low_stock_threshold,
      inventory_reserved: row.inventory_reserved,
      sku: row.sku,
      weight_grams: row.weight_grams,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
      color: row.color as Color, // Properly typed Color object
    }));
  }

  /**
   * Get variants for user with role-based pricing - NEW: RBAC INTEGRATED
   */
  async getVariantsForUser(
    productId: number,
    userRole: 'customer' | 'wholesale' = 'customer'
  ): Promise<ProductVariantForUser[]> {
    const variants = await this.getVariantsByProduct(productId);

    // Get product info to check if standalone (for discount eligibility)
    const productResult = await query(
      'SELECT is_standalone_product FROM products WHERE id = $1',
      [productId]
    );

    if (productResult.rows.length === 0) {
      throw new Error('Product not found');
    }

    const isStandalone = productResult.rows[0].is_standalone_product;

    return variants.map(variant => {
      // Calculate user price based on role
      let userPrice =
        userRole === 'wholesale'
          ? variant.wholesale_price
          : variant.customer_price;

      const originalPrice = userPrice;
      let discountApplied = 0;

      // Apply discounts only for standalone products
      if (isStandalone) {
        if (variant.sale_pct > 0) {
          discountApplied = variant.sale_pct;
          userPrice = userPrice * (1 - variant.sale_pct / 100);
        } else if (variant.discount_pct > 0) {
          discountApplied = variant.discount_pct;
          userPrice = userPrice * (1 - variant.discount_pct / 100);
        }
      }

      return {
        ...variant,
        user_price: parseFloat(userPrice.toFixed(2)),
        original_price: parseFloat(originalPrice.toFixed(2)),
        discount_applied: discountApplied,
        is_available: variant.stock_quantity > 0,
      };
    });
  }

  /**
   * Create new product variant - ENHANCED with business rule validation
   */
  async createVariant(
    variantData: CreateProductVariantRequest
  ): Promise<ProductVariantWithColor> {
    const {
      product_id,
      color_id,
      wholesale_price,
      stock_quantity = 0,
      discount_pct = 0,
      sale_pct = 0,
      low_stock_threshold = 10,
    } = variantData;

    // Business rule validation
    if (discount_pct > 0 && sale_pct > 0) {
      throw new Error('Cannot have both discount and sale percentages');
    }

    // Validate product exists and get standalone status
    const productResult = await query(
      'SELECT is_standalone_product FROM products WHERE id = $1 AND is_active = true',
      [product_id]
    );

    if (productResult.rows.length === 0) {
      throw new Error('Product not found or inactive');
    }

    const isStandalone = productResult.rows[0].is_standalone_product;

    // Business rule: Only standalone products can have discounts
    if (!isStandalone && (discount_pct > 0 || sale_pct > 0)) {
      throw new Error('Only standalone products can have discounts');
    }

    // Validate color exists
    const colorResult = await query(
      'SELECT id FROM colors WHERE id = $1 AND is_active = true',
      [color_id]
    );

    if (colorResult.rows.length === 0) {
      throw new Error('Color not found or inactive');
    }

    // Enforce 2x customer pricing (database constraint will also catch this)
    const customer_price = wholesale_price * 2;

    // Check if variant already exists for this product+color
    const existing = await query(
      'SELECT id FROM product_variants WHERE product_id = $1 AND color_id = $2',
      [product_id, color_id]
    );

    if (existing.rows.length > 0) {
      throw new Error(
        'Variant already exists for this product and color combination'
      );
    }

    // Auto-generate SKU
    const sku = await this.generateSKU(product_id, color_id);

    const result = await query(
      `
      INSERT INTO product_variants (
        product_id, color_id, wholesale_price, customer_price, 
        discount_pct, sale_pct, stock_quantity, low_stock_threshold, sku
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING 
        id, product_id, color_id, wholesale_price, customer_price,
        discount_pct, sale_pct, stock_quantity, low_stock_threshold,
        inventory_reserved, sku, weight_grams, is_active, created_at, updated_at
    `,
      [
        product_id,
        color_id,
        wholesale_price,
        customer_price,
        discount_pct,
        sale_pct,
        stock_quantity,
        low_stock_threshold,
        sku,
      ]
    );

    const variant = result.rows[0];

    // Get color info to return complete object
    const colorInfo = await query(
      `
      SELECT 
        json_build_object(
          'id', id,
          'name', name,
          'hex_code', hex_code,
          'display_order', display_order,
          'is_active', is_active,
          'created_at', created_at
        ) as color
      FROM colors WHERE id = $1
    `,
      [color_id]
    );

    return {
      id: variant.id,
      product_id: variant.product_id,
      color_id: variant.color_id,
      wholesale_price: parseFloat(variant.wholesale_price),
      customer_price: parseFloat(variant.customer_price),
      discount_pct: parseFloat(variant.discount_pct),
      sale_pct: parseFloat(variant.sale_pct),
      stock_quantity: variant.stock_quantity,
      low_stock_threshold: variant.low_stock_threshold,
      inventory_reserved: variant.inventory_reserved,
      sku: variant.sku,
      weight_grams: variant.weight_grams,
      is_active: variant.is_active,
      created_at: variant.created_at,
      updated_at: variant.updated_at,
      color: colorInfo.rows[0].color as Color,
    };
  }

  /**
   * Update existing variant - ENHANCED with business rule validation
   */
  async updateVariant(
    id: number,
    updateData: UpdateProductVariantRequest
  ): Promise<ProductVariantWithColor | null> {
    // Get current variant and product info for validation
    const currentVariant = await query(
      `
      SELECT pv.*, p.is_standalone_product
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      WHERE pv.id = $1
    `,
      [id]
    );

    if (currentVariant.rows.length === 0) {
      return null;
    }

    const current = currentVariant.rows[0];
    const isStandalone = current.is_standalone_product;

    // Business rule validation
    if (updateData.discount_pct && updateData.sale_pct) {
      if (updateData.discount_pct > 0 && updateData.sale_pct > 0) {
        throw new Error('Cannot have both discount and sale percentages');
      }
    }

    // Check if trying to add discounts to non-standalone product
    if (!isStandalone) {
      if (
        (updateData.discount_pct && updateData.discount_pct > 0) ||
        (updateData.sale_pct && updateData.sale_pct > 0)
      ) {
        throw new Error('Only standalone products can have discounts');
      }
    }

    const fields: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    Object.entries(updateData).forEach(([key, value]) => {
      if (value !== undefined) {
        if (key === 'wholesale_price') {
          // Auto-update customer price when wholesale price changes
          fields.push(`wholesale_price = $${paramCount}`);
          fields.push(`customer_price = $${paramCount} * 2`);
          values.push(value);
          paramCount++;
        } else {
          fields.push(`${key} = $${paramCount}`);
          values.push(value);
          paramCount++;
        }
      }
    });

    if (fields.length === 0) {
      return this.getVariantWithColor(id);
    }

    values.push(id);

    const result = await query(
      `
      UPDATE product_variants 
      SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${paramCount}
      RETURNING 
        id, product_id, color_id, wholesale_price, customer_price,
        discount_pct, sale_pct, stock_quantity, low_stock_threshold,
        inventory_reserved, sku, weight_grams, is_active, created_at, updated_at
    `,
      values
    );

    if (result.rows.length === 0) return null;

    return this.getVariantWithColor(id);
  }

  /**
   * Helper method to get variant with color info
   */
  private async getVariantWithColor(
    id: number
  ): Promise<ProductVariantWithColor | null> {
    const result = await query(
      `
      SELECT 
        pv.*,
        json_build_object(
          'id', c.id,
          'name', c.name,
          'hex_code', c.hex_code,
          'display_order', c.display_order,
          'is_active', c.is_active,
          'created_at', c.created_at
        ) as color
      FROM product_variants pv
      JOIN colors c ON pv.color_id = c.id
      WHERE pv.id = $1
    `,
      [id]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      product_id: row.product_id,
      color_id: row.color_id,
      wholesale_price: parseFloat(row.wholesale_price),
      customer_price: parseFloat(row.customer_price),
      discount_pct: parseFloat(row.discount_pct),
      sale_pct: parseFloat(row.sale_pct),
      stock_quantity: row.stock_quantity,
      low_stock_threshold: row.low_stock_threshold,
      inventory_reserved: row.inventory_reserved,
      sku: row.sku,
      weight_grams: row.weight_grams,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
      color: row.color as Color,
    };
  }

  /**
   * Delete variant with safety checks
   */
  async deleteVariant(id: number): Promise<boolean> {
    // Check if variant is referenced in cart items or order items
    const usageCheck = await query(
      `
      SELECT 
        (SELECT COUNT(*) FROM cart_items WHERE product_variant_id = $1) as cart_count,
        (SELECT COUNT(*) FROM order_items WHERE product_variant_id = $1) as order_count
    `,
      [id]
    );

    const { cart_count, order_count } = usageCheck.rows[0];

    if (parseInt(cart_count) > 0 || parseInt(order_count) > 0) {
      throw new Error(
        'Cannot delete variant that is in carts or orders. Deactivate instead.'
      );
    }

    const result = await query('DELETE FROM product_variants WHERE id = $1', [
      id,
    ]);
    return (result.rowCount || 0) > 0;
  }

  /**
   * Soft delete variant (set is_active = false)
   */
  async deactivateVariant(id: number): Promise<ProductVariantWithColor | null> {
    return this.updateVariant(id, { is_active: false });
  }

  /**
   * Calculate user-specific price with role-based logic - NEW: RBAC INTEGRATED
   */
  async calculateUserPrice(
    variantId: number,
    userRole: 'customer' | 'wholesale' = 'customer'
  ): Promise<{
    user_price: number;
    original_price: number;
    discount_applied: number;
    pricing_tier: 'customer' | 'wholesale';
  }> {
    const result = await query(
      `
      SELECT 
        pv.wholesale_price,
        pv.customer_price,
        pv.discount_pct,
        pv.sale_pct,
        p.is_standalone_product
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      WHERE pv.id = $1 AND pv.is_active = true
    `,
      [variantId]
    );

    if (result.rows.length === 0) {
      throw new Error('Variant not found or inactive');
    }

    const variant = result.rows[0];
    let basePrice =
      userRole === 'wholesale'
        ? parseFloat(variant.wholesale_price)
        : parseFloat(variant.customer_price);

    const originalPrice = basePrice;
    let discountApplied = 0;

    // Apply discounts only for standalone products
    if (variant.is_standalone_product) {
      if (variant.sale_pct > 0) {
        discountApplied = parseFloat(variant.sale_pct);
        basePrice = basePrice * (1 - discountApplied / 100);
      } else if (variant.discount_pct > 0) {
        discountApplied = parseFloat(variant.discount_pct);
        basePrice = basePrice * (1 - discountApplied / 100);
      }
    }

    return {
      user_price: parseFloat(basePrice.toFixed(2)),
      original_price: parseFloat(originalPrice.toFixed(2)),
      discount_applied: discountApplied,
      pricing_tier: userRole,
    };
  }

  /**
   * Bulk update variants - ENHANCED with business rule validation
   */
  async bulkUpdateVariants(bulkData: BulkUpdateVariantsRequest): Promise<void> {
    await transaction(async client => {
      for (const variantId of bulkData.variant_ids) {
        // Get current variant info for validation
        const variantInfo = await client.query(
          `
          SELECT pv.*, p.is_standalone_product
          FROM product_variants pv
          JOIN products p ON pv.product_id = p.id
          WHERE pv.id = $1
        `,
          [variantId]
        );

        if (variantInfo.rows.length === 0) continue;

        const variant = variantInfo.rows[0];
        const isStandalone = variant.is_standalone_product;

        // Validate business rules
        if (!isStandalone) {
          if (
            (bulkData.updates.discount_pct &&
              bulkData.updates.discount_pct > 0) ||
            (bulkData.updates.sale_pct && bulkData.updates.sale_pct > 0)
          ) {
            throw new Error(
              `Variant ${variantId}: Only standalone products can have discounts`
            );
          }
        }

        if (bulkData.updates.discount_pct && bulkData.updates.sale_pct) {
          if (
            bulkData.updates.discount_pct > 0 &&
            bulkData.updates.sale_pct > 0
          ) {
            throw new Error(
              `Variant ${variantId}: Cannot have both discount and sale percentages`
            );
          }
        }

        const fields: string[] = [];
        const values: any[] = [];
        let paramCount = 1;

        Object.entries(bulkData.updates).forEach(([key, value]) => {
          if (value !== undefined) {
            if (key === 'wholesale_price') {
              fields.push(`wholesale_price = $${paramCount}`);
              fields.push(`customer_price = $${paramCount} * 2`);
              values.push(value);
              paramCount++;
            } else {
              fields.push(`${key} = $${paramCount}`);
              values.push(value);
              paramCount++;
            }
          }
        });

        if (fields.length > 0) {
          values.push(variantId);
          await client.query(
            `
            UPDATE product_variants 
            SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
            WHERE id = $${paramCount}
          `,
            values
          );
        }
      }
    });
  }

  /**
   * Stock management methods
   */
  async updateStock(
    variantId: number,
    quantity: number,
    operation: 'set' | 'add' | 'subtract'
  ): Promise<void> {
    let sql: string = '';

    switch (operation) {
      case 'set':
        sql =
          'UPDATE product_variants SET stock_quantity = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2';
        break;
      case 'add':
        sql =
          'UPDATE product_variants SET stock_quantity = stock_quantity + $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2';
        break;
      case 'subtract':
        sql =
          'UPDATE product_variants SET stock_quantity = GREATEST(0, stock_quantity - $1), updated_at = CURRENT_TIMESTAMP WHERE id = $2';
        break;
    }

    await query(sql, [quantity, variantId]);
  }

  async bulkUpdateStock(stockUpdates: BulkStockUpdateRequest): Promise<void> {
    await transaction(async client => {
      for (const update of stockUpdates.updates) {
        let sql: string = '';

        switch (update.operation) {
          case 'set':
            sql =
              'UPDATE product_variants SET stock_quantity = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2';
            break;
          case 'add':
            sql =
              'UPDATE product_variants SET stock_quantity = stock_quantity + $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2';
            break;
          case 'subtract':
            sql =
              'UPDATE product_variants SET stock_quantity = GREATEST(0, stock_quantity - $1), updated_at = CURRENT_TIMESTAMP WHERE id = $2';
            break;
        }

        await client.query(sql, [update.stock_quantity, update.variant_id]);
      }
    });
  }

  /**
   * Inventory reservation for orders
   */
  async reserveInventory(
    variantId: number,
    quantity: number
  ): Promise<boolean> {
    const result = await query(
      `
      UPDATE product_variants 
      SET inventory_reserved = inventory_reserved + $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2 AND stock_quantity >= inventory_reserved + $1
      RETURNING id
    `,
      [quantity, variantId]
    );

    return (result.rowCount || 0) > 0;
  }

  async releaseInventory(variantId: number, quantity: number): Promise<void> {
    await query(
      `
      UPDATE product_variants 
      SET inventory_reserved = GREATEST(0, inventory_reserved - $1), updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
    `,
      [quantity, variantId]
    );
  }

  /**
   * Get low stock variants - ENHANCED with better formatting
   */
  async getLowStockVariants(): Promise<LowStockVariant[]> {
    const result = await query(`
      SELECT 
        pv.id as variant_id,
        p.name as product_name,
        c.name as color_name,
        bp.name as base_product_name,
        d.name as design_name,
        pv.stock_quantity as current_stock,
        pv.low_stock_threshold as threshold,
        pv.sku
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      JOIN colors c ON pv.color_id = c.id
      JOIN base_products bp ON p.base_product_id = bp.id
      LEFT JOIN designs d ON p.design_id = d.id
      WHERE 
        pv.is_active = true 
        AND p.is_active = true 
        AND pv.stock_quantity <= pv.low_stock_threshold
        AND pv.stock_quantity >= 0
      ORDER BY pv.stock_quantity ASC, p.name ASC
    `);

    return result.rows.map(row => ({
      variant_id: row.variant_id,
      product_name: row.product_name,
      color_name: row.color_name,
      base_product_name: row.base_product_name,
      design_name: row.design_name,
      current_stock: row.current_stock,
      threshold: row.threshold,
      sku: row.sku,
    }));
  }

  /**
   * Auto-generate SKU - IMPROVED algorithm
   */
  private async generateSKU(
    productId: number,
    colorId: number
  ): Promise<string> {
    const result = await query(
      `
      SELECT 
        COALESCE(d.name, p.name) as design_or_product,
        bp.name as base_product,
        c.name as color
      FROM products p
      LEFT JOIN designs d ON p.design_id = d.id
      JOIN base_products bp ON p.base_product_id = bp.id
      JOIN colors c ON c.id = $2
      WHERE p.id = $1
    `,
      [productId, colorId]
    );

    if (result.rows.length === 0) {
      throw new Error('Product or color not found for SKU generation');
    }

    const { design_or_product, base_product, color } = result.rows[0];

    // Create SKU: DESIGN-BASE-COLOR (truncated and uppercase)
    const designCode = design_or_product
      .replace(/[^a-zA-Z0-9]/g, '')
      .substring(0, 6)
      .toUpperCase();
    const baseCode = base_product
      .replace(/[^a-zA-Z0-9]/g, '')
      .substring(0, 3)
      .toUpperCase();
    const colorCode = color
      .replace(/[^a-zA-Z0-9]/g, '')
      .substring(0, 3)
      .toUpperCase();

    let sku = `${designCode}-${baseCode}-${colorCode}`;

    // Ensure uniqueness by adding suffix if needed
    let counter = 1;
    let finalSku = sku;

    while (true) {
      const existingResult = await query(
        'SELECT id FROM product_variants WHERE sku = $1',
        [finalSku]
      );

      if (existingResult.rows.length === 0) break;

      finalSku = `${sku}-${counter}`;
      counter++;
    }

    return finalSku;
  }

  /**
   * Advanced search with role-based pricing - NEW: RBAC INTEGRATED
   */
  async searchVariants(
    filters: VariantSearchRequest
  ): Promise<VariantSearchResponse> {
    const {
      search_term,
      design_id,
      base_product_id,
      color_id,
      min_price,
      max_price,
      in_stock_only = false,
      user_role = 'customer',
      sort_by = 'name',
      sort_order = 'asc',
      page = 1,
      limit = 20,
    } = filters;

    const conditions: string[] = ['pv.is_active = true', 'p.is_active = true'];
    const params: any[] = [];
    let paramCount = 1;

    // Build WHERE conditions
    if (search_term) {
      conditions.push(
        `(p.name ILIKE $${paramCount} OR bp.name ILIKE $${paramCount} OR d.name ILIKE $${paramCount} OR c.name ILIKE $${paramCount})`
      );
      params.push(`%${search_term}%`);
      paramCount++;
    }

    if (design_id) {
      conditions.push(`p.design_id = $${paramCount}`);
      params.push(design_id);
      paramCount++;
    }

    if (base_product_id) {
      conditions.push(`p.base_product_id = ${paramCount}`);
      params.push(base_product_id);
      paramCount++;
    }

    if (color_id) {
      conditions.push(`pv.color_id = ${paramCount}`);
      params.push(color_id);
      paramCount++;
    }

    // Role-based price filtering
    const priceColumn =
      user_role === 'wholesale' ? 'pv.wholesale_price' : 'pv.customer_price';

    if (min_price !== undefined) {
      conditions.push(`${priceColumn} >= ${paramCount}`);
      params.push(min_price);
      paramCount++;
    }

    if (max_price !== undefined) {
      conditions.push(`${priceColumn} <= ${paramCount}`);
      params.push(max_price);
      paramCount++;
    }

    if (in_stock_only) {
      conditions.push('pv.stock_quantity > 0');
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    // Get total count
    const countResult = await query(
      `
      SELECT COUNT(*) as total
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      JOIN base_products bp ON p.base_product_id = bp.id
      JOIN colors c ON pv.color_id = c.id
      LEFT JOIN designs d ON p.design_id = d.id
      ${whereClause}
    `,
      params
    );

    const total = parseInt(countResult.rows[0].total);
    const total_pages = Math.ceil(total / limit);

    // Build ORDER BY clause
    let orderByClause = '';
    switch (sort_by) {
      case 'name':
        orderByClause = `ORDER BY p.name ${sort_order}, c.name ASC`;
        break;
      case 'price':
        orderByClause = `ORDER BY ${priceColumn} ${sort_order}, p.name ASC`;
        break;
      case 'stock':
        orderByClause = `ORDER BY pv.stock_quantity ${sort_order}, p.name ASC`;
        break;
      case 'created_at':
        orderByClause = `ORDER BY pv.created_at ${sort_order}, p.name ASC`;
        break;
      default:
        orderByClause = `ORDER BY p.name ASC, c.display_order ASC`;
    }

    // Get paginated variants
    const offset = (page - 1) * limit;
    params.push(limit, offset);

    const variantsResult = await query(
      `
      SELECT 
        pv.id,
        pv.product_id,
        pv.color_id,
        pv.wholesale_price,
        pv.customer_price,
        pv.discount_pct,
        pv.sale_pct,
        pv.stock_quantity,
        pv.low_stock_threshold,
        pv.inventory_reserved,
        pv.sku,
        pv.weight_grams,
        pv.is_active,
        pv.created_at,
        pv.updated_at,
        
        -- Full Color object
        json_build_object(
          'id', c.id,
          'name', c.name,
          'hex_code', c.hex_code,
          'display_order', c.display_order,
          'is_active', c.is_active,
          'created_at', c.created_at
        ) as color,
        
        -- Additional fields for display
        p.name as product_name,
        p.is_standalone_product,
        ${priceColumn} as user_price
        
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      JOIN base_products bp ON p.base_product_id = bp.id
      JOIN colors c ON pv.color_id = c.id
      LEFT JOIN designs d ON p.design_id = d.id
      ${whereClause}
      ${orderByClause}
      LIMIT ${paramCount} OFFSET ${paramCount + 1}
    `,
      params
    );

    // Convert to ProductVariantForUser format
    const variants: ProductVariantForUser[] = variantsResult.rows.map(row => {
      let userPrice = parseFloat(row.user_price);
      const originalPrice = userPrice;
      let discountApplied = 0;

      // Apply discounts for standalone products
      if (row.is_standalone_product) {
        if (row.sale_pct > 0) {
          discountApplied = parseFloat(row.sale_pct);
          userPrice = userPrice * (1 - discountApplied / 100);
        } else if (row.discount_pct > 0) {
          discountApplied = parseFloat(row.discount_pct);
          userPrice = userPrice * (1 - discountApplied / 100);
        }
      }

      return {
        id: row.id,
        product_id: row.product_id,
        color_id: row.color_id,
        wholesale_price: parseFloat(row.wholesale_price),
        customer_price: parseFloat(row.customer_price),
        discount_pct: parseFloat(row.discount_pct),
        sale_pct: parseFloat(row.sale_pct),
        stock_quantity: row.stock_quantity,
        low_stock_threshold: row.low_stock_threshold,
        inventory_reserved: row.inventory_reserved,
        sku: row.sku,
        weight_grams: row.weight_grams,
        is_active: row.is_active,
        created_at: row.created_at,
        updated_at: row.updated_at,
        color: row.color as Color,
        user_price: parseFloat(userPrice.toFixed(2)),
        original_price: parseFloat(originalPrice.toFixed(2)),
        discount_applied: discountApplied,
        is_available: row.stock_quantity > 0,
      };
    });

    return {
      variants,
      total,
      page,
      limit,
      total_pages,
    };
  }

  /**
   * Get variants by price range with role-based pricing
   */
  async getVariantsByPriceRange(
    minPrice: number,
    maxPrice: number,
    userRole: 'customer' | 'wholesale' = 'customer'
  ): Promise<ProductVariantForUser[]> {
    const priceColumn =
      userRole === 'wholesale' ? 'wholesale_price' : 'customer_price';

    const result = await query(
      `
      SELECT 
        pv.*,
        json_build_object(
          'id', c.id,
          'name', c.name,
          'hex_code', c.hex_code,
          'display_order', c.display_order,
          'is_active', c.is_active,
          'created_at', c.created_at
        ) as color,
        p.is_standalone_product
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      JOIN colors c ON pv.color_id = c.id
      WHERE 
        pv.is_active = true 
        AND p.is_active = true 
        AND ${priceColumn} BETWEEN $1 AND $2
      ORDER BY ${priceColumn} ASC, p.name ASC
    `,
      [minPrice, maxPrice]
    );

    return result.rows.map(row => {
      let userPrice =
        userRole === 'wholesale'
          ? parseFloat(row.wholesale_price)
          : parseFloat(row.customer_price);

      const originalPrice = userPrice;
      let discountApplied = 0;

      // Apply discounts for standalone products
      if (row.is_standalone_product) {
        if (row.sale_pct > 0) {
          discountApplied = parseFloat(row.sale_pct);
          userPrice = userPrice * (1 - discountApplied / 100);
        } else if (row.discount_pct > 0) {
          discountApplied = parseFloat(row.discount_pct);
          userPrice = userPrice * (1 - discountApplied / 100);
        }
      }

      return {
        id: row.id,
        product_id: row.product_id,
        color_id: row.color_id,
        wholesale_price: parseFloat(row.wholesale_price),
        customer_price: parseFloat(row.customer_price),
        discount_pct: parseFloat(row.discount_pct),
        sale_pct: parseFloat(row.sale_pct),
        stock_quantity: row.stock_quantity,
        low_stock_threshold: row.low_stock_threshold,
        inventory_reserved: row.inventory_reserved,
        sku: row.sku,
        weight_grams: row.weight_grams,
        is_active: row.is_active,
        created_at: row.created_at,
        updated_at: row.updated_at,
        color: row.color as Color,
        user_price: parseFloat(userPrice.toFixed(2)),
        original_price: parseFloat(originalPrice.toFixed(2)),
        discount_applied: discountApplied,
        is_available: row.stock_quantity > 0,
      };
    });
  }

  /**
   * Get variant statistics for admin
   */
  async getVariantStats(): Promise<{
    total_variants: number;
    active_variants: number;
    out_of_stock: number;
    low_stock: number;
    avg_stock_level: number;
    total_inventory_value: number;
    popular_colors: Array<{
      color_name: string;
      variant_count: number;
      total_stock: number;
    }>;
  }> {
    const statsResult = await query(`
      SELECT 
        COUNT(*) as total_variants,
        COUNT(CASE WHEN pv.is_active THEN 1 END) as active_variants,
        COUNT(CASE WHEN pv.stock_quantity = 0 THEN 1 END) as out_of_stock,
        COUNT(CASE WHEN pv.stock_quantity <= pv.low_stock_threshold AND pv.stock_quantity > 0 THEN 1 END) as low_stock,
        COALESCE(AVG(pv.stock_quantity), 0) as avg_stock_level,
        COALESCE(SUM(pv.stock_quantity * pv.wholesale_price), 0) as total_inventory_value
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      WHERE p.is_active = true
    `);

    const colorsResult = await query(`
      SELECT 
        c.name as color_name,
        COUNT(pv.id) as variant_count,
        COALESCE(SUM(pv.stock_quantity), 0) as total_stock
      FROM colors c
      JOIN product_variants pv ON c.id = pv.color_id
      JOIN products p ON pv.product_id = p.id
      WHERE pv.is_active = true AND p.is_active = true
      GROUP BY c.id, c.name
      ORDER BY variant_count DESC
      LIMIT 10
    `);

    const stats = statsResult.rows[0];

    return {
      total_variants: parseInt(stats.total_variants),
      active_variants: parseInt(stats.active_variants),
      out_of_stock: parseInt(stats.out_of_stock),
      low_stock: parseInt(stats.low_stock),
      avg_stock_level: parseFloat(stats.avg_stock_level),
      total_inventory_value: parseFloat(stats.total_inventory_value),
      popular_colors: colorsResult.rows.map(row => ({
        color_name: row.color_name,
        variant_count: parseInt(row.variant_count),
        total_stock: parseInt(row.total_stock),
      })),
    };
  }

  /**
   * Validate variant data before creation/update
   */
  async validateVariantData(
    variantData: Partial<CreateProductVariantRequest>,
    productId?: number
  ): Promise<{
    isValid: boolean;
    errors: string[];
  }> {
    const errors: string[] = [];

    // Validate wholesale price
    if (variantData.wholesale_price !== undefined) {
      if (variantData.wholesale_price <= 0) {
        errors.push('Wholesale price must be greater than 0');
      }
    }

    // Validate stock quantity
    if (variantData.stock_quantity !== undefined) {
      if (variantData.stock_quantity < 0) {
        errors.push('Stock quantity cannot be negative');
      }
    }

    // Validate discount percentages
    if (variantData.discount_pct !== undefined) {
      if (variantData.discount_pct < 0 || variantData.discount_pct > 100) {
        errors.push('Discount percentage must be between 0 and 100');
      }
    }

    if (variantData.sale_pct !== undefined) {
      if (variantData.sale_pct < 0 || variantData.sale_pct > 100) {
        errors.push('Sale percentage must be between 0 and 100');
      }
    }

    // Check mutual exclusivity of discounts
    if (variantData.discount_pct && variantData.sale_pct) {
      if (variantData.discount_pct > 0 && variantData.sale_pct > 0) {
        errors.push('Cannot have both discount and sale percentages');
      }
    }

    // Validate product-specific rules
    if (productId || variantData.product_id) {
      const checkProductId = productId || variantData.product_id!;
      const productResult = await query(
        'SELECT is_standalone_product FROM products WHERE id = $1',
        [checkProductId]
      );

      if (productResult.rows.length === 0) {
        errors.push('Product not found');
      } else {
        const isStandalone = productResult.rows[0].is_standalone_product;

        // Check discount rules for non-standalone products
        if (!isStandalone) {
          if (
            (variantData.discount_pct && variantData.discount_pct > 0) ||
            (variantData.sale_pct && variantData.sale_pct > 0)
          ) {
            errors.push('Only standalone products can have discounts');
          }
        }
      }
    }

    // Validate color exists
    if (variantData.color_id) {
      const colorResult = await query(
        'SELECT id FROM colors WHERE id = $1 AND is_active = true',
        [variantData.color_id]
      );

      if (colorResult.rows.length === 0) {
        errors.push('Color not found or inactive');
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }
}

// Export singleton instance
export const productVariantService = new ProductVariantService();
