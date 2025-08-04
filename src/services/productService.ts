// apps/backend/src/services/productService.ts - Part 1: FIXED
// FIXED: Database-first consistency - removing flattened color fields, fixing runtime errors

import { query, transaction } from '../config/database';
import {
  Product,
  ProductWithVariants,
  ProductDisplay,
  CreateProductRequest,
  ProductSearchRequest,
  ProductSearchResponse,
} from '@aus-tourism/shared/src/types/product';
import { Color } from '@aus-tourism/shared/src/types/color'; // ADDED: Import Color interface
import { designService } from './designService';
import { baseProductService } from './baseProductService';
import { colorService } from './colorService';
import { productVariantService } from './productVariantService';

// Internal types for query optimization
interface ProductQueryRow {
  id: number;
  name: string;
  description: string | null;
  design_id: number | null;
  base_product_id: number;
  is_standalone_product: boolean;
  tags: string[];
  is_active: boolean;
  is_featured: boolean;
  created_at: Date;
  updated_at: Date;
  design_name?: string;
  design_image?: string;
  base_product_name?: string;
  base_product_category?: string;
  base_product_material?: string;
  base_product_dimensions?: string;
  min_price?: number;
  max_price?: number;
  total_stock?: number;
  variant_count?: number;
}

export class ProductService {
  // Cache for expensive operations (in production, use Redis)
  private cache = new Map<string, { data: any; timestamp: number }>();
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  /**
   * Get cached result or execute query
   */
  private getCached<T>(key: string, queryFn: () => Promise<T>): Promise<T> {
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
      return Promise.resolve(cached.data);
    }

    return queryFn().then(result => {
      this.cache.set(key, { data: result, timestamp: Date.now() });
      return result;
    });
  }

  /**
   * Clear cache for specific keys or all
   */
  private clearCache(pattern?: string): void {
    if (!pattern) {
      this.cache.clear();
      return;
    }

    for (const key of this.cache.keys()) {
      if (key.includes(pattern)) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Build optimized WHERE clause for product queries
   */
  private buildProductFilters(filters: {
    isActive?: boolean;
    isStandalone?: boolean;
    isFeatured?: boolean;
    designId?: number;
    baseProductId?: number;
    hasStock?: boolean;
  }): { conditions: string[]; params: any[]; paramCount: number } {
    const conditions: string[] = [];
    const params: any[] = [];
    let paramCount = 1;

    if (filters.isActive !== undefined) {
      conditions.push(`p.is_active = $${paramCount}`);
      params.push(filters.isActive);
      paramCount++;
    }

    if (filters.isStandalone !== undefined) {
      conditions.push(`p.is_standalone_product = $${paramCount}`);
      params.push(filters.isStandalone);
      paramCount++;
    }

    if (filters.isFeatured !== undefined) {
      conditions.push(`p.is_featured = $${paramCount}`);
      params.push(filters.isFeatured);
      paramCount++;
    }

    if (filters.designId !== undefined) {
      conditions.push(`p.design_id = $${paramCount}`);
      params.push(filters.designId);
      paramCount++;
    }

    if (filters.baseProductId !== undefined) {
      conditions.push(`p.base_product_id = $${paramCount}`);
      params.push(filters.baseProductId);
      paramCount++;
    }

    if (filters.hasStock) {
      conditions.push(`EXISTS (
        SELECT 1 FROM product_variants pv 
        WHERE pv.product_id = p.id AND pv.is_active = true AND pv.stock_quantity > 0
      )`);
    }

    return { conditions, params, paramCount };
  }

  /**
   * Get all products with optimized filtering
   */
  async getAllProducts(
    filters: {
      isActive?: boolean;
      isStandalone?: boolean;
      isFeatured?: boolean;
      designId?: number;
      baseProductId?: number;
      hasStock?: boolean;
      includeVariants?: boolean;
      limit?: number;
      offset?: number;
    } = {}
  ): Promise<Product[]> {
    const { conditions, params, paramCount } =
      this.buildProductFilters(filters);

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Add pagination if specified
    let limitClause = '';
    if (filters.limit) {
      params.push(filters.limit);
      limitClause = `LIMIT $${paramCount}`;
      if (filters.offset) {
        params.push(filters.offset);
        limitClause += ` OFFSET $${paramCount + 1}`;
      }
    }

    const result = await query(
      `
      SELECT 
        p.*,
        d.name as design_name,
        d.image_url as design_image,
        bp.name as base_product_name,
        bp.category as base_product_category,
        bp.material as base_product_material,
        bp.dimensions as base_product_dimensions
      FROM products p
      LEFT JOIN designs d ON p.design_id = d.id
      JOIN base_products bp ON p.base_product_id = bp.id
      ${whereClause}
      ORDER BY p.is_featured DESC, p.name ASC
      ${limitClause}
    `,
      params
    );

    return result.rows;
  }

  /**
   * Get product by ID with optimized single query
   */
  async getProductById(id: number): Promise<Product | null> {
    const result = await query(
      `
      SELECT 
        p.*,
        d.name as design_name,
        d.image_url as design_image,
        bp.name as base_product_name,
        bp.category as base_product_category,
        bp.material as base_product_material,
        bp.dimensions as base_product_dimensions
      FROM products p
      LEFT JOIN designs d ON p.design_id = d.id
      JOIN base_products bp ON p.base_product_id = bp.id
      WHERE p.id = $1
    `,
      [id]
    );

    return result.rows[0] || null;
  }

  /**
   * Get product with all variants - FIXED: Proper Color objects instead of flattened fields
   */
  async getProductWithVariants(
    id: number
  ): Promise<ProductWithVariants | null> {
    const cacheKey = `product_with_variants:${id}`;

    return this.getCached(cacheKey, async () => {
      // Single query to get product with all related data
      const productResult = await query(
        `
        SELECT 
          p.*,
          d.name as design_name,
          d.description as design_description,
          d.image_url as design_image,
          d.tags as design_tags,
          d.is_active as design_active,
          d.created_at as design_created,
          d.updated_at as design_updated,
          bp.name as base_product_name,
          bp.description as base_product_description,
          bp.category as base_product_category,
          bp.material as base_product_material,
          bp.dimensions as base_product_dimensions,
          bp.weight_grams as base_product_weight,
          bp.is_active as base_product_active,
          bp.created_at as base_product_created,
          bp.updated_at as base_product_updated
        FROM products p
        LEFT JOIN designs d ON p.design_id = d.id
        JOIN base_products bp ON p.base_product_id = bp.id
        WHERE p.id = $1
      `,
        [id]
      );

      if (productResult.rows.length === 0) return null;

      const productRow = productResult.rows[0];

      // FIXED: Single query to get all variants with proper Color objects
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
          -- FIXED: Proper Color object instead of flattened fields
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
        [id]
      );

      // Single query to get available colors
      const colorsResult = await query(
        `
        SELECT DISTINCT 
          c.id,
          c.name,
          c.hex_code,
          c.display_order,
          c.is_active,
          c.created_at
        FROM colors c
        JOIN product_variants pv ON c.id = pv.color_id
        WHERE pv.product_id = $1 AND pv.is_active = true AND c.is_active = true
        ORDER BY c.display_order ASC
      `,
        [id]
      );

      // Build response object
      const design = productRow.design_name
        ? {
            id: productRow.design_id,
            name: productRow.design_name,
            description: productRow.design_description,
            image_url: productRow.design_image,
            tags: productRow.design_tags || [],
            is_active: productRow.design_active,
            created_at: productRow.design_created,
            updated_at: productRow.design_updated,
          }
        : null;

      const baseProduct = {
        id: productRow.base_product_id,
        name: productRow.base_product_name,
        description: productRow.base_product_description,
        category: productRow.base_product_category,
        material: productRow.base_product_material,
        dimensions: productRow.base_product_dimensions,
        weight_grams: productRow.base_product_weight,
        is_active: productRow.base_product_active,
        created_at: productRow.base_product_created,
        updated_at: productRow.base_product_updated,
      };

      // FIXED: Process variants with proper Color objects
      const variants = variantsResult.rows.map(row => ({
        id: row.id,
        product_id: row.product_id,
        color_id: row.color_id,
        wholesale_price: parseFloat(row.wholesale_price), // FIXED: Ensure numbers
        customer_price: parseFloat(row.customer_price), // FIXED: Ensure numbers
        discount_pct: parseFloat(row.discount_pct), // FIXED: Ensure numbers
        sale_pct: parseFloat(row.sale_pct), // FIXED: Ensure numbers
        stock_quantity: row.stock_quantity,
        low_stock_threshold: row.low_stock_threshold,
        inventory_reserved: row.inventory_reserved,
        sku: row.sku,
        weight_grams: row.weight_grams,
        is_active: row.is_active,
        created_at: row.created_at,
        updated_at: row.updated_at,
        color: row.color as Color, // FIXED: Proper Color object
      }));

      // Calculate price range efficiently - FIXED: Ensure numbers
      const priceRange = variants.reduce(
        (range, variant) => ({
          min_wholesale: Math.min(range.min_wholesale, variant.wholesale_price),
          max_wholesale: Math.max(range.max_wholesale, variant.wholesale_price),
          min_customer: Math.min(range.min_customer, variant.customer_price),
          max_customer: Math.max(range.max_customer, variant.customer_price),
        }),
        {
          min_wholesale: variants[0]?.wholesale_price || 0,
          max_wholesale: variants[0]?.wholesale_price || 0,
          min_customer: variants[0]?.customer_price || 0,
          max_customer: variants[0]?.customer_price || 0,
        }
      );

      const totalStock = variants.reduce(
        (total, variant) => total + variant.stock_quantity,
        0
      );

      return {
        id: productRow.id,
        name: productRow.name,
        description: productRow.description,
        sku: productRow.sku,
        design_id: productRow.design_id,
        base_product_id: productRow.base_product_id,
        is_standalone_product: productRow.is_standalone_product,
        tags: productRow.tags || [],
        search_keywords: productRow.search_keywords,
        is_active: productRow.is_active,
        is_featured: productRow.is_featured,
        created_at: productRow.created_at,
        updated_at: productRow.updated_at,
        design,
        base_product: baseProduct,
        variants,
        available_colors: colorsResult.rows.map(row => ({
          id: row.id,
          name: row.name,
          hex_code: row.hex_code,
          display_order: row.display_order,
          is_active: row.is_active,
          created_at: row.created_at,
        })),
        price_range: priceRange,
        total_stock: totalStock,
      };
    });
  }

  // apps/backend/src/services/productService.ts - Part 2: Create & Update Methods

  /**
   * Create new product with optimized transaction
   */
  async createProduct(productData: CreateProductRequest): Promise<Product> {
    return await transaction(async client => {
      // Validate design exists if provided
      if (productData.design_id) {
        const design = await designService.getDesignById(productData.design_id);
        if (!design || !design.is_active) {
          throw new Error('Design not found or inactive');
        }
      }

      // Validate base product exists
      const baseProduct = await baseProductService.getBaseProductById(
        productData.base_product_id
      );
      if (!baseProduct || !baseProduct.is_active) {
        throw new Error('Base product not found or inactive');
      }

      // Validate colors exist for variants
      const colorIds = productData.variants.map(v => v.color_id);
      const colors = await colorService.getAllColors(true);
      const validColorIds = colors.map(c => c.id);

      for (const colorId of colorIds) {
        if (!validColorIds.includes(colorId)) {
          throw new Error(`Color with ID ${colorId} not found or inactive`);
        }
      }

      // Business rule validation
      if (productData.is_standalone_product && productData.design_id) {
        throw new Error('Standalone products cannot have a design');
      }

      if (!productData.is_standalone_product && !productData.design_id) {
        throw new Error('Non-standalone products must have a design');
      }

      // Create the product
      const productResult = await client.query(
        `
        INSERT INTO products (name, description, design_id, base_product_id, is_standalone_product, tags)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
      `,
        [
          productData.name,
          productData.description,
          productData.design_id,
          productData.base_product_id,
          productData.is_standalone_product,
          productData.tags || [],
        ]
      );

      const product = productResult.rows[0];

      // Create variants in batch
      if (productData.variants.length > 0) {
        const variantValues = productData.variants
          .map((variant, index) => {
            const baseIndex = index * 8;
            return `($${baseIndex + 1}, $${baseIndex + 2}, $${
              baseIndex + 3
            }, $${baseIndex + 4}, $${baseIndex + 5}, $${baseIndex + 6}, $${
              baseIndex + 7
            }, $${baseIndex + 8})`;
          })
          .join(', ');

        const variantParams = productData.variants.flatMap(variant => [
          product.id,
          variant.color_id,
          variant.wholesale_price,
          variant.wholesale_price * 2, // customer_price = 2x wholesale
          variant.stock_quantity || 0,
          variant.discount_pct || 0,
          variant.sale_pct || 0,
          10, // default low_stock_threshold
        ]);

        await client.query(
          `
          INSERT INTO product_variants (
            product_id, color_id, wholesale_price, customer_price, 
            stock_quantity, discount_pct, sale_pct, low_stock_threshold
          )
          VALUES ${variantValues}
        `,
          variantParams
        );
      }

      // Clear relevant caches
      this.clearCache('product');
      this.clearCache('search');

      return product;
    });
  }

  /**
   * Update product with cache invalidation
   */
  async updateProduct(
    id: number,
    updateData: Partial<Product>
  ): Promise<Product | null> {
    const fields: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    // Business rule validation
    if (
      updateData.is_standalone_product !== undefined &&
      updateData.design_id !== undefined
    ) {
      if (updateData.is_standalone_product && updateData.design_id) {
        throw new Error('Standalone products cannot have a design');
      }
      if (!updateData.is_standalone_product && !updateData.design_id) {
        throw new Error('Non-standalone products must have a design');
      }
    }

    Object.entries(updateData).forEach(([key, value]) => {
      if (value !== undefined && key !== 'id') {
        fields.push(`${key} = $${paramCount}`);
        values.push(value);
        paramCount++;
      }
    });

    if (fields.length === 0) {
      return this.getProductById(id);
    }

    values.push(id);

    const result = await query(
      `
      UPDATE products 
      SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${paramCount}
      RETURNING *
    `,
      values
    );

    // Clear caches
    this.clearCache(`product:${id}`);
    this.clearCache('search');

    return result.rows[0] || null;
  }

  /**
   * Delete product with comprehensive checks
   */
  async deleteProduct(id: number): Promise<boolean> {
    // Check if product has variants in cart or orders
    const usageCheck = await query(
      `
      SELECT 
        (SELECT COUNT(*) FROM cart_items ci 
         JOIN product_variants pv ON ci.product_variant_id = pv.id 
         WHERE pv.product_id = $1) as cart_count,
        (SELECT COUNT(*) FROM order_items oi 
         JOIN product_variants pv ON oi.product_variant_id = pv.id 
         WHERE pv.product_id = $1) as order_count,
        (SELECT COUNT(*) FROM product_variants pv 
         WHERE pv.product_id = $1) as variant_count
    `,
      [id]
    );

    const { cart_count, order_count, variant_count } = usageCheck.rows[0];

    if (parseInt(cart_count) > 0 || parseInt(order_count) > 0) {
      throw new Error(
        'Cannot delete product with variants in carts or orders. Deactivate instead.'
      );
    }

    return await transaction(async client => {
      // Delete variants first
      if (parseInt(variant_count) > 0) {
        await client.query(
          'DELETE FROM product_variants WHERE product_id = $1',
          [id]
        );
      }

      // Delete product
      const result = await client.query('DELETE FROM products WHERE id = $1', [
        id,
      ]);

      // Clear caches
      this.clearCache(`product:${id}`);
      this.clearCache('search');

      return (result.rowCount || 0) > 0;
    });
  }

  // apps/backend/src/services/productService.ts - Part 3: Search & Display Methods

  /**
   * OPTIMIZED SEARCH - FIXED: Proper Color objects in variant data
   */
  async searchProducts(
    searchParams: ProductSearchRequest
  ): Promise<ProductSearchResponse> {
    const {
      q,
      design_id,
      base_product_id,
      color_id,
      is_standalone,
      is_featured,
      tags,
      min_price,
      max_price,
      in_stock_only = false,
      page = 1,
      limit = 20,
      sort_by = 'name',
      sort_order = 'asc',
    } = searchParams;

    // Build search conditions
    const conditions: string[] = ['p.is_active = true'];
    const params: any[] = [];
    let paramCount = 1;

    // Full-text search with ranking
    if (q) {
      conditions.push(`(
        to_tsvector('english', COALESCE(p.name, '') || ' ' || COALESCE(p.description, '') || ' ' || COALESCE(d.name, '') || ' ' || COALESCE(bp.name, '')) 
        @@ plainto_tsquery('english', $${paramCount})
        OR p.name ILIKE $${paramCount + 1}
        OR bp.name ILIKE $${paramCount + 1}
        OR d.name ILIKE $${paramCount + 1}
        OR $${paramCount + 2} = ANY(p.tags)
        OR $${paramCount + 2} = ANY(d.tags)
      )`);
      params.push(q, `%${q}%`, q);
      paramCount += 3;
    }

    // Filters
    if (design_id !== undefined) {
      conditions.push(`p.design_id = $${paramCount}`);
      params.push(design_id);
      paramCount++;
    }

    if (base_product_id !== undefined) {
      conditions.push(`p.base_product_id = $${paramCount}`);
      params.push(base_product_id);
      paramCount++;
    }

    if (color_id !== undefined) {
      conditions.push(`EXISTS (
        SELECT 1 FROM product_variants pv 
        WHERE pv.product_id = p.id AND pv.color_id = $${paramCount} AND pv.is_active = true
      )`);
      params.push(color_id);
      paramCount++;
    }

    if (is_standalone !== undefined) {
      conditions.push(`p.is_standalone_product = $${paramCount}`);
      params.push(is_standalone);
      paramCount++;
    }

    if (is_featured !== undefined) {
      conditions.push(`p.is_featured = $${paramCount}`);
      params.push(is_featured);
      paramCount++;
    }

    if (tags && tags.length > 0) {
      conditions.push(`(p.tags && $${paramCount} OR d.tags && $${paramCount})`);
      params.push(tags);
      paramCount++;
    }

    // Price range filtering
    if (min_price !== undefined || max_price !== undefined) {
      let priceCondition =
        'EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = true';

      if (min_price !== undefined) {
        priceCondition += ` AND pv.customer_price >= $${paramCount}`;
        params.push(min_price);
        paramCount++;
      }

      if (max_price !== undefined) {
        priceCondition += ` AND pv.customer_price <= $${paramCount}`;
        params.push(max_price);
        paramCount++;
      }

      priceCondition += ')';
      conditions.push(priceCondition);
    }

    // Stock filtering
    if (in_stock_only) {
      conditions.push(`EXISTS (
        SELECT 1 FROM product_variants pv 
        WHERE pv.product_id = p.id AND pv.is_active = true AND pv.stock_quantity > 0
      )`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    // Get total count efficiently
    const countResult = await query(
      `
      SELECT COUNT(DISTINCT p.id) as total
      FROM products p
      LEFT JOIN designs d ON p.design_id = d.id
      JOIN base_products bp ON p.base_product_id = bp.id
      ${whereClause}
    `,
      params
    );

    const total = parseInt(countResult.rows[0].total);
    const total_pages = Math.ceil(total / limit);

    // Get paginated results with all data in single query
    const offset = (page - 1) * limit;
    const orderBy = this.buildOrderBy(sort_by, sort_order);

    const searchParams_copy = [...params];
    searchParams_copy.push(limit, offset);

    const productsResult = await query(
      `
      SELECT DISTINCT 
        p.*,
        d.name as design_name,
        d.image_url as design_image,
        bp.name as base_product_name,
        bp.category as base_product_category,
        bp.material as base_product_material,
        bp.dimensions as base_product_dimensions,
        (
          SELECT MIN(pv.customer_price) 
          FROM product_variants pv 
          WHERE pv.product_id = p.id AND pv.is_active = true
        ) as min_price,
        (
          SELECT MAX(pv.customer_price) 
          FROM product_variants pv 
          WHERE pv.product_id = p.id AND pv.is_active = true
        ) as max_price,
        (
          SELECT SUM(pv.stock_quantity) 
          FROM product_variants pv 
          WHERE pv.product_id = p.id AND pv.is_active = true
        ) as total_stock,
        (
          SELECT COUNT(*) 
          FROM product_variants pv 
          WHERE pv.product_id = p.id AND pv.is_active = true
        ) as variant_count
      FROM products p
      LEFT JOIN designs d ON p.design_id = d.id
      JOIN base_products bp ON p.base_product_id = bp.id
      ${whereClause}
      ${orderBy}
      LIMIT $${paramCount} OFFSET $${paramCount + 1}
    `,
      searchParams_copy
    );

    // FIXED: Convert to ProductDisplay format with proper Color objects
    const products: ProductDisplay[] = await Promise.all(
      productsResult.rows.map(async (row: ProductQueryRow) => {
        // Get variants for this product using the fixed productVariantService
        const variants = await productVariantService.getVariantsByProduct(
          row.id
        );

        return {
          id: row.id,
          name: row.name,
          description: row.description,
          design: row.design_name
            ? {
                id: row.design_id!,
                name: row.design_name,
                image_url: row.design_image || null,
              }
            : undefined,
          base_product: {
            id: row.base_product_id,
            name: row.base_product_name!,
            category: row.base_product_category ?? null,
            material: row.base_product_material ?? null,
            dimensions: row.base_product_dimensions ?? null,
          },
          // FIXED: Use proper Color objects from productVariantService
          variants: variants.map(variant => ({
            id: variant.id,
            color: variant.color, // Already a proper Color object from productVariantService
            user_price: parseFloat(variant.customer_price.toFixed(2)), // FIXED: Ensure number
            original_price: parseFloat(variant.customer_price.toFixed(2)),
            discount_pct: variant.discount_pct,
            sale_pct: variant.sale_pct,
            stock_quantity: variant.stock_quantity,
            is_available: variant.stock_quantity > 0,
            sku: variant.sku,
          })),
          tags: row.tags || [],
          is_featured: row.is_featured,
          is_standalone_product: row.is_standalone_product,
        };
      })
    );

    // Get REAL filter aggregations
    const filters = await this.getSearchFiltersAggregations(searchParams);

    return {
      products,
      total,
      page,
      limit,
      total_pages,
      filters,
    };
  }

  /**
   * Get products for user with role-based pricing - FIXED: Proper price calculations
   */
  async getProductsForUser(
    searchParams: ProductSearchRequest,
    userRole: 'customer' | 'wholesale' = 'customer'
  ): Promise<ProductSearchResponse> {
    const result = await this.searchProducts(searchParams);

    // FIXED: Use productVariantService for consistent role-based pricing
    for (const product of result.products) {
      const variantsForUser = await productVariantService.getVariantsForUser(
        product.id,
        userRole
      );

      // Update variants with proper role-based pricing
      product.variants = variantsForUser.map(variant => ({
        id: variant.id,
        color: variant.color, // Already proper Color object
        user_price: parseFloat(variant.user_price.toFixed(2)), // FIXED: Ensure number
        original_price: parseFloat(variant.original_price.toFixed(2)),
        discount_pct: variant.discount_pct,
        sale_pct: variant.sale_pct,
        stock_quantity: variant.stock_quantity,
        is_available: variant.is_available,
        sku: variant.sku,
      }));
    }

    return result;
  }

  /**
   * Get featured products with caching - FIXED: Proper Color objects
   */
  async getFeaturedProducts(limit: number = 12): Promise<ProductDisplay[]> {
    const cacheKey = `featured_products:${limit}`;

    return this.getCached(cacheKey, async () => {
      const result = await this.searchProducts({
        is_featured: true,
        limit,
        sort_by: 'created_at',
        sort_order: 'desc',
      });
      return result.products;
    });
  }

  /**
   * Get products by category - FIXED: Proper Color objects
   */
  async getProductsByCategory(
    category: string,
    limit: number = 20
  ): Promise<ProductDisplay[]> {
    const cacheKey = `products_by_category:${category}:${limit}`;

    return this.getCached(cacheKey, async () => {
      // Get base products for this category
      const baseProducts =
        await baseProductService.getBaseProductsBySpecificCategory(category);

      if (baseProducts.length === 0) {
        return [];
      }

      const baseProductIds = baseProducts.map(bp => bp.id);

      // Single optimized query to get products for all base products in this category
      const result = await query(
        `
        SELECT DISTINCT 
          p.*,
          d.name as design_name,
          d.image_url as design_image,
          bp.name as base_product_name,
          bp.category as base_product_category,
          bp.material as base_product_material,
          bp.dimensions as base_product_dimensions,
          (
            SELECT MIN(pv.customer_price) 
            FROM product_variants pv 
            WHERE pv.product_id = p.id AND pv.is_active = true
          ) as min_price,
          (
            SELECT COUNT(*) 
            FROM product_variants pv 
            WHERE pv.product_id = p.id AND pv.is_active = true AND pv.stock_quantity > 0
          ) as available_variants
        FROM products p
        LEFT JOIN designs d ON p.design_id = d.id
        JOIN base_products bp ON p.base_product_id = bp.id
        WHERE p.base_product_id = ANY($1) AND p.is_active = true
        ORDER BY p.is_featured DESC, p.name ASC
        LIMIT $2
      `,
        [baseProductIds, limit]
      );

      // FIXED: Convert to ProductDisplay format with proper Color objects
      const products: ProductDisplay[] = [];

      for (const row of result.rows) {
        const variants = await productVariantService.getVariantsByProduct(
          row.id
        );

        products.push({
          id: row.id,
          name: row.name,
          description: row.description,
          design: row.design_name
            ? {
                id: row.design_id,
                name: row.design_name,
                image_url: row.design_image,
              }
            : undefined,
          base_product: {
            id: row.base_product_id,
            name: row.base_product_name,
            category: row.base_product_category,
            material: row.base_product_material,
            dimensions: row.base_product_dimensions,
          },
          // FIXED: Use proper Color objects from productVariantService
          variants: variants.map(variant => ({
            id: variant.id,
            color: variant.color, // Already proper Color object
            user_price: parseFloat(variant.customer_price.toFixed(2)), // FIXED: Ensure number
            original_price: parseFloat(variant.customer_price.toFixed(2)),
            discount_pct: variant.discount_pct,
            sale_pct: variant.sale_pct,
            stock_quantity: variant.stock_quantity,
            is_available: variant.stock_quantity > 0,
            sku: variant.sku,
          })),
          tags: row.tags || [],
          is_featured: row.is_featured,
          is_standalone_product: row.is_standalone_product,
        });
      }

      return products;
    });
  }

  /**
   * Get popular products based on order history - FIXED: Proper Color objects
   */
  async getPopularProducts(limit: number = 10): Promise<ProductDisplay[]> {
    const cacheKey = `popular_products:${limit}`;

    return this.getCached(cacheKey, async () => {
      const result = await query(
        `
        SELECT 
          p.*,
          d.name as design_name,
          d.image_url as design_image,
          bp.name as base_product_name,
          bp.category as base_product_category,
          COALESCE(SUM(oi.quantity), 0) as total_sold,
          COUNT(DISTINCT o.id) as order_count,
          AVG(oi.unit_price) as avg_price
        FROM products p
        LEFT JOIN designs d ON p.design_id = d.id
        JOIN base_products bp ON p.base_product_id = bp.id
        LEFT JOIN product_variants pv ON p.id = pv.product_id
        LEFT JOIN order_items oi ON pv.id = oi.product_variant_id
        LEFT JOIN orders o ON oi.order_id = o.id AND o.status NOT IN ('cancelled', 'refunded')
        WHERE p.is_active = true
        GROUP BY p.id, d.name, d.image_url, bp.name, bp.category
        ORDER BY total_sold DESC, order_count DESC, p.is_featured DESC
        LIMIT $1
      `,
        [limit]
      );

      const products: ProductDisplay[] = [];

      for (const row of result.rows) {
        const variants = await productVariantService.getVariantsByProduct(
          row.id
        );

        products.push({
          id: row.id,
          name: row.name,
          description: row.description,
          design: row.design_name
            ? {
                id: row.design_id,
                name: row.design_name,
                image_url: row.design_image,
              }
            : undefined,
          base_product: {
            id: row.base_product_id,
            name: row.base_product_name,
            category: row.base_product_category,
            material: null,
            dimensions: null,
          },
          // FIXED: Use proper Color objects from productVariantService
          variants: variants.map(variant => ({
            id: variant.id,
            color: variant.color, // Already proper Color object
            user_price: parseFloat(variant.customer_price.toFixed(2)), // FIXED: Ensure number
            original_price: parseFloat(variant.customer_price.toFixed(2)),
            discount_pct: variant.discount_pct,
            sale_pct: variant.sale_pct,
            stock_quantity: variant.stock_quantity,
            is_available: variant.stock_quantity > 0,
            sku: variant.sku,
          })),
          tags: row.tags || [],
          is_featured: row.is_featured,
          is_standalone_product: row.is_standalone_product,
        });
      }

      return products;
    });
  }

  // apps/backend/src/services/productService.ts - Part 4: Utility & Helper Methods

  /**
   * Get recent products - FIXED: Proper Color objects
   */
  async getRecentProducts(limit: number = 12): Promise<ProductDisplay[]> {
    const result = await this.getAllProducts({
      isActive: true,
      limit,
    });

    // FIXED: Convert to ProductDisplay format with proper Color objects
    const products: ProductDisplay[] = [];

    for (const product of result) {
      const withVariants = await this.getProductWithVariants(product.id);
      if (withVariants) {
        products.push({
          id: product.id,
          name: product.name,
          description: product.description,
          design: withVariants.design
            ? {
                id: withVariants.design.id,
                name: withVariants.design.name,
                image_url: withVariants.design.image_url,
              }
            : undefined,
          base_product: {
            id: withVariants.base_product.id,
            name: withVariants.base_product.name,
            category: withVariants.base_product.category,
            material: withVariants.base_product.material,
            dimensions: withVariants.base_product.dimensions,
          },
          // FIXED: variants already have proper Color objects from getProductWithVariants
          variants: withVariants.variants.map(variant => ({
            id: variant.id,
            color: variant.color, // Already proper Color object
            user_price: parseFloat(variant.customer_price.toFixed(2)), // FIXED: Ensure number
            original_price: parseFloat(variant.customer_price.toFixed(2)),
            discount_pct: variant.discount_pct,
            sale_pct: variant.sale_pct,
            stock_quantity: variant.stock_quantity,
            is_available: variant.stock_quantity > 0,
            sku: variant.sku,
          })),
          tags: product.tags || [],
          is_featured: product.is_featured,
          is_standalone_product: product.is_standalone_product,
        });
      }
    }

    return products;
  }

  /**
   * Get products by design ID
   */
  async getProductsByDesign(
    designId: number,
    limit: number = 20
  ): Promise<ProductDisplay[]> {
    const result = await this.searchProducts({
      design_id: designId,
      limit,
      sort_by: 'name',
      sort_order: 'asc',
    });

    return result.products;
  }

  /**
   * Get related products (same design or same base product) - FIXED: Proper Color objects
   */
  async getRelatedProducts(
    productId: number,
    limit: number = 8
  ): Promise<ProductDisplay[]> {
    const product = await this.getProductById(productId);
    if (!product) return [];

    // Find related products by design or base product
    const conditions: string[] = ['p.id != $1', 'p.is_active = true'];
    const params: any[] = [productId];
    let paramCount = 2;

    if (product.design_id) {
      conditions.push(
        `(p.design_id = $${paramCount} OR p.base_product_id = $${
          paramCount + 1
        })`
      );
      params.push(product.design_id, product.base_product_id);
      paramCount += 2;
    } else {
      conditions.push(`p.base_product_id = $${paramCount}`);
      params.push(product.base_product_id);
      paramCount++;
    }

    const result = await query(
      `
      SELECT 
        p.*,
        d.name as design_name,
        d.image_url as design_image,
        bp.name as base_product_name,
        bp.category as base_product_category,
        (
          SELECT MIN(pv.customer_price) 
          FROM product_variants pv 
          WHERE pv.product_id = p.id AND pv.is_active = true
        ) as min_price
      FROM products p
      LEFT JOIN designs d ON p.design_id = d.id
      JOIN base_products bp ON p.base_product_id = bp.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY 
        CASE WHEN p.design_id = $2 THEN 1 ELSE 2 END,
        p.is_featured DESC,
        p.name ASC
      LIMIT $${paramCount}
    `,
      [...params, limit]
    );

    const products: ProductDisplay[] = [];

    for (const row of result.rows) {
      const variants = await productVariantService.getVariantsByProduct(row.id);

      products.push({
        id: row.id,
        name: row.name,
        description: row.description,
        design: row.design_name
          ? {
              id: row.design_id,
              name: row.design_name,
              image_url: row.design_image,
            }
          : undefined,
        base_product: {
          id: row.base_product_id,
          name: row.base_product_name,
          category: row.base_product_category,
          material: null,
          dimensions: null,
        },
        // FIXED: Use proper Color objects from productVariantService
        variants: variants.map(variant => ({
          id: variant.id,
          color: variant.color, // Already proper Color object
          user_price: parseFloat(variant.customer_price.toFixed(2)), // FIXED: Ensure number
          original_price: parseFloat(variant.customer_price.toFixed(2)),
          discount_pct: variant.discount_pct,
          sale_pct: variant.sale_pct,
          stock_quantity: variant.stock_quantity,
          is_available: variant.stock_quantity > 0,
          sku: variant.sku,
        })),
        tags: row.tags || [],
        is_featured: row.is_featured,
        is_standalone_product: row.is_standalone_product,
      });
    }

    return products;
  }

  /**
   * Get product statistics for admin dashboard
   */
  async getProductStats(): Promise<{
    total_products: number;
    active_products: number;
    standalone_products: number;
    design_products: number;
    featured_products: number;
    total_variants: number;
    out_of_stock_variants: number;
    low_stock_variants: number;
    total_stock_value: number;
    avg_price: number;
  }> {
    const cacheKey = 'product_stats';

    return this.getCached(cacheKey, async () => {
      const result = await query(`
        SELECT 
          COUNT(DISTINCT p.id) as total_products,
          COUNT(DISTINCT CASE WHEN p.is_active THEN p.id END) as active_products,
          COUNT(DISTINCT CASE WHEN p.is_standalone_product THEN p.id END) as standalone_products,
          COUNT(DISTINCT CASE WHEN NOT p.is_standalone_product THEN p.id END) as design_products,
          COUNT(DISTINCT CASE WHEN p.is_featured THEN p.id END) as featured_products,
          COUNT(pv.id) as total_variants,
          COUNT(CASE WHEN pv.stock_quantity = 0 THEN 1 END) as out_of_stock_variants,
          COUNT(CASE WHEN pv.stock_quantity <= pv.low_stock_threshold AND pv.stock_quantity > 0 THEN 1 END) as low_stock_variants,
          COALESCE(SUM(pv.stock_quantity * pv.wholesale_price), 0) as total_stock_value,
          COALESCE(AVG(pv.customer_price), 0) as avg_price
        FROM products p
        LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = true
      `);

      const stats = result.rows[0];
      return {
        total_products: parseInt(stats.total_products),
        active_products: parseInt(stats.active_products),
        standalone_products: parseInt(stats.standalone_products),
        design_products: parseInt(stats.design_products),
        featured_products: parseInt(stats.featured_products),
        total_variants: parseInt(stats.total_variants),
        out_of_stock_variants: parseInt(stats.out_of_stock_variants),
        low_stock_variants: parseInt(stats.low_stock_variants),
        total_stock_value: parseFloat(stats.total_stock_value),
        avg_price: parseFloat(stats.avg_price),
      };
    });
  }

  /**
   * Bulk update products
   */
  async bulkUpdateProducts(
    productIds: number[],
    updates: {
      is_active?: boolean;
      is_featured?: boolean;
      tags?: string[];
    }
  ): Promise<void> {
    await transaction(async client => {
      const fields: string[] = [];
      const values: any[] = [];
      let paramCount = 1;

      Object.entries(updates).forEach(([key, value]) => {
        if (value !== undefined) {
          fields.push(`${key} = $${paramCount}`);
          values.push(value);
          paramCount++;
        }
      });

      if (fields.length === 0) return;

      values.push(productIds);

      await client.query(
        `
        UPDATE products 
        SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
        WHERE id = ANY($${paramCount})
      `,
        values
      );
    });

    // Clear caches
    this.clearCache('product');
    this.clearCache('search');
  }

  /**
   * Build ORDER BY clause for search with ranking
   */
  private buildOrderBy(sortBy: string, sortOrder: string): string {
    const validSortFields = ['name', 'created_at', 'min_price', 'max_price'];
    const validSortOrders = ['asc', 'desc'];

    const field = validSortFields.includes(sortBy) ? sortBy : 'name';
    const order = validSortOrders.includes(sortOrder) ? sortOrder : 'asc';

    if (field === 'min_price' || field === 'max_price') {
      return `ORDER BY ${field} ${order}, p.name ASC`;
    }

    return `ORDER BY p.is_featured DESC, p.${field} ${order}`;
  }

  /**
   * Get REAL search filter aggregations with counts
   */
  private async getSearchFiltersAggregations(
    searchParams: ProductSearchRequest
  ): Promise<any> {
    const cacheKey = `search_filters:${JSON.stringify(searchParams)}`;

    return this.getCached(cacheKey, async () => {
      // Get available designs with product counts
      const designsResult = await query(`
        SELECT 
          d.id, 
          d.name,
          COUNT(DISTINCT p.id) as count
        FROM designs d
        JOIN products p ON d.id = p.design_id
        WHERE d.is_active = true AND p.is_active = true
        GROUP BY d.id, d.name
        HAVING COUNT(DISTINCT p.id) > 0
        ORDER BY count DESC, d.name ASC
      `);

      // Get available base products with product counts
      const baseProductsResult = await query(`
        SELECT 
          bp.id, 
          bp.name,
          bp.category,
          COUNT(DISTINCT p.id) as count
        FROM base_products bp
        JOIN products p ON bp.id = p.base_product_id
        WHERE bp.is_active = true AND p.is_active = true
        GROUP BY bp.id, bp.name, bp.category
        HAVING COUNT(DISTINCT p.id) > 0
        ORDER BY count DESC, bp.name ASC
      `);

      // Get available colors with variant counts
      const colorsResult = await query(`
        SELECT 
          c.id, 
          c.name,
          c.hex_code,
          COUNT(DISTINCT pv.id) as count
        FROM colors c
        JOIN product_variants pv ON c.id = pv.color_id
        JOIN products p ON pv.product_id = p.id
        WHERE c.is_active = true AND pv.is_active = true AND p.is_active = true
        GROUP BY c.id, c.name, c.hex_code
        HAVING COUNT(DISTINCT pv.id) > 0
        ORDER BY count DESC, c.display_order ASC, c.name ASC
      `);

      // Get price range from actual data
      const priceRangeResult = await query(`
        SELECT 
          MIN(pv.customer_price) as min_price,
          MAX(pv.customer_price) as max_price
        FROM product_variants pv
        JOIN products p ON pv.product_id = p.id
        WHERE pv.is_active = true AND p.is_active = true
      `);

      // Get category aggregation
      const categoriesResult = await query(`
        SELECT 
          bp.category,
          COUNT(DISTINCT p.id) as count
        FROM base_products bp
        JOIN products p ON bp.id = p.base_product_id
        WHERE bp.is_active = true AND p.is_active = true AND bp.category IS NOT NULL
        GROUP BY bp.category
        ORDER BY count DESC, bp.category ASC
      `);

      const priceRange = priceRangeResult.rows[0] || {
        min_price: 0,
        max_price: 100,
      };

      return {
        available_designs: designsResult.rows,
        available_base_products: baseProductsResult.rows,
        available_colors: colorsResult.rows,
        available_categories: categoriesResult.rows,
        price_range: {
          min: parseFloat(priceRange.min_price) || 0,
          max: parseFloat(priceRange.max_price) || 100,
        },
        stock_status: {
          in_stock: await this.getProductCountByStock(true),
          out_of_stock: await this.getProductCountByStock(false),
        },
        product_types: {
          standalone: await this.getProductCountByType(true),
          design_combo: await this.getProductCountByType(false),
        },
      };
    });
  }

  /**
   * Get product count by stock status
   */
  private async getProductCountByStock(inStock: boolean): Promise<number> {
    const condition = inStock
      ? 'EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = true AND pv.stock_quantity > 0)'
      : 'NOT EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = p.id AND pv.is_active = true AND pv.stock_quantity > 0)';

    const result = await query(
      `SELECT COUNT(*) as count FROM products p WHERE p.is_active = true AND ${condition}`
    );

    return parseInt(result.rows[0].count);
  }

  /**
   * Get product count by type (standalone vs design combo)
   */
  private async getProductCountByType(isStandalone: boolean): Promise<number> {
    const result = await query(
      'SELECT COUNT(*) as count FROM products WHERE is_active = true AND is_standalone_product = $1',
      [isStandalone]
    );

    return parseInt(result.rows[0].count);
  }

  /**
   * Search products by tags
   */
  async searchProductsByTags(
    tags: string[],
    limit: number = 20
  ): Promise<ProductDisplay[]> {
    const result = await this.searchProducts({
      tags,
      limit,
      sort_by: 'name',
      sort_order: 'asc',
    });

    return result.products;
  }

  /**
   * Get low stock products for admin alerts
   */
  async getLowStockProducts(): Promise<any[]> {
    const result = await query(`
      SELECT 
        p.id,
        p.name as product_name,
        pv.id as variant_id,
        c.name as color_name,
        bp.name as base_product_name,
        d.name as design_name,
        pv.stock_quantity,
        pv.low_stock_threshold,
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

    return result.rows;
  }

  /**
   * Validate product data before creation/update
   */
  async validateProductData(
    productData: Partial<CreateProductRequest>
  ): Promise<{
    isValid: boolean;
    errors: string[];
  }> {
    const errors: string[] = [];

    // Check if design exists and is active
    if (productData.design_id) {
      const design = await designService.getDesignById(productData.design_id);
      if (!design || !design.is_active) {
        errors.push('Design not found or inactive');
      }
    }

    // Check if base product exists and is active
    if (productData.base_product_id) {
      const baseProduct = await baseProductService.getBaseProductById(
        productData.base_product_id
      );
      if (!baseProduct || !baseProduct.is_active) {
        errors.push('Base product not found or inactive');
      }
    }

    // Business rule validation
    if (productData.is_standalone_product && productData.design_id) {
      errors.push('Standalone products cannot have a design');
    }

    if (productData.is_standalone_product === false && !productData.design_id) {
      errors.push('Non-standalone products must have a design');
    }

    // Validate variants if provided
    if (productData.variants && productData.variants.length > 0) {
      const colorIds = productData.variants.map(v => v.color_id);
      const uniqueColorIds = [...new Set(colorIds)];

      if (colorIds.length !== uniqueColorIds.length) {
        errors.push('Duplicate colors in variants');
      }

      for (const variant of productData.variants) {
        if (variant.wholesale_price <= 0) {
          errors.push('Wholesale price must be greater than 0');
        }

        if (variant.stock_quantity < 0) {
          errors.push('Stock quantity cannot be negative');
        }

        if (
          (variant.discount_pct ?? 0) < 0 ||
          (variant.discount_pct ?? 0) > 100
        ) {
          errors.push('Discount percentage must be between 0 and 100');
        }

        if ((variant.sale_pct ?? 0) < 0 || (variant.sale_pct ?? 0) > 100) {
          errors.push('Sale percentage must be between 0 and 100');
        }
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }
}

// Export singleton instance
export const productService = new ProductService();
