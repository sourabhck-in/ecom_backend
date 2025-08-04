// apps/backend/src/services/baseProductService.ts
// FIXED: Database-first approach + proper BaseProduct interface + consistent structure

import { query, transaction } from '../config/database';
import {
  BaseProduct,
  CreateBaseProductRequest,
  UpdateBaseProductRequest,
  BaseProductWithStats,
  BaseProductWithAnalytics,
  BaseProductFilter,
  BulkUpdateBaseProductsRequest,
} from '@aus-tourism/shared/src/types/baseProduct';

export class BaseProductService {
  /**
   * Get all base products with optional filtering - FIXED: Returns proper BaseProduct interface
   */
  async getAllBaseProducts(
    filters?: BaseProductFilter
  ): Promise<BaseProduct[]> {
    const conditions: string[] = [];
    const params: any[] = [];
    let paramCount = 1;

    if (filters?.category) {
      conditions.push(`category = $${paramCount}`);
      params.push(filters.category);
      paramCount++;
    }

    if (filters?.material) {
      conditions.push(`material = $${paramCount}`);
      params.push(filters.material);
      paramCount++;
    }

    if (filters?.is_active !== undefined) {
      conditions.push(`is_active = $${paramCount}`);
      params.push(filters.is_active);
      paramCount++;
    }

    if (filters?.has_products) {
      conditions.push(
        `EXISTS (SELECT 1 FROM products WHERE base_product_id = base_products.id AND is_active = true)`
      );
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await query(
      `
      SELECT 
        id,
        name,
        description,
        category,
        material,
        dimensions,
        weight_grams,
        is_active,
        created_at,
        updated_at
      FROM base_products 
      ${whereClause}
      ORDER BY category ASC, name ASC
    `,
      params
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      material: row.material,
      dimensions: row.dimensions,
      weight_grams: row.weight_grams,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  }

  /**
   * Get active base products only (for public API) - FIXED: Proper typing
   */
  async getActiveBaseProducts(): Promise<BaseProduct[]> {
    return this.getAllBaseProducts({ is_active: true });
  }

  /**
   * Get base product by ID - FIXED: Returns proper BaseProduct interface
   */
  async getBaseProductById(id: number): Promise<BaseProduct | null> {
    const result = await query(
      `
      SELECT 
        id,
        name,
        description,
        category,
        material,
        dimensions,
        weight_grams,
        is_active,
        created_at,
        updated_at
      FROM base_products 
      WHERE id = $1
    `,
      [id]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      material: row.material,
      dimensions: row.dimensions,
      weight_grams: row.weight_grams,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  /**
   * Create new base product - FIXED: Returns proper BaseProduct interface
   */
  async createBaseProduct(
    productData: CreateBaseProductRequest
  ): Promise<BaseProduct> {
    const { name, description, category, material, dimensions, weight_grams } =
      productData;

    const result = await query(
      `
      INSERT INTO base_products (name, description, category, material, dimensions, weight_grams)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING 
        id,
        name,
        description,
        category,
        material,
        dimensions,
        weight_grams,
        is_active,
        created_at,
        updated_at
    `,
      [name, description, category, material, dimensions, weight_grams]
    );

    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      material: row.material,
      dimensions: row.dimensions,
      weight_grams: row.weight_grams,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  /**
   * Update existing base product - FIXED: Database-first with proper typing
   */
  async updateBaseProduct(
    id: number,
    updateData: UpdateBaseProductRequest
  ): Promise<BaseProduct | null> {
    const fields: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    // Build dynamic update query
    Object.entries(updateData).forEach(([key, value]) => {
      if (value !== undefined) {
        fields.push(`${key} = $${paramCount}`);
        values.push(value);
        paramCount++;
      }
    });

    if (fields.length === 0) {
      return this.getBaseProductById(id);
    }

    values.push(id);

    const result = await query(
      `
      UPDATE base_products 
      SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${paramCount}
      RETURNING 
        id,
        name,
        description,
        category,
        material,
        dimensions,
        weight_grams,
        is_active,
        created_at,
        updated_at
    `,
      values
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      material: row.material,
      dimensions: row.dimensions,
      weight_grams: row.weight_grams,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  /**
   * Delete base product with safety checks
   */
  async deleteBaseProduct(id: number): Promise<boolean> {
    // Check if base product has associated products
    const productCheck = await query(
      'SELECT COUNT(*) as count FROM products WHERE base_product_id = $1',
      [id]
    );

    if (parseInt(productCheck.rows[0].count) > 0) {
      throw new Error(
        'Cannot delete base product with associated products. Deactivate instead.'
      );
    }

    const result = await query('DELETE FROM base_products WHERE id = $1', [id]);
    return (result.rowCount || 0) > 0;
  }

  /**
   * Soft delete base product (set is_active = false)
   */
  async deactivateBaseProduct(id: number): Promise<BaseProduct | null> {
    return this.updateBaseProduct(id, { is_active: false });
  }

  /**
   * Get base products grouped by category - ENHANCED
   */
  async getBaseProductsByCategory(): Promise<Record<string, BaseProduct[]>> {
    const result = await query(`
      SELECT 
        id,
        name,
        description,
        category,
        material,
        dimensions,
        weight_grams,
        is_active,
        created_at,
        updated_at
      FROM base_products 
      WHERE is_active = true 
      ORDER BY category ASC, name ASC
    `);

    const grouped: Record<string, BaseProduct[]> = {};
    result.rows.forEach((row: any) => {
      const baseProduct: BaseProduct = {
        id: row.id,
        name: row.name,
        description: row.description,
        category: row.category,
        material: row.material,
        dimensions: row.dimensions,
        weight_grams: row.weight_grams,
        is_active: row.is_active,
        created_at: row.created_at,
        updated_at: row.updated_at,
      };

      const category = baseProduct.category || 'Uncategorized';
      if (!grouped[category]) {
        grouped[category] = [];
      }
      grouped[category].push(baseProduct);
    });

    return grouped;
  }

  /**
   * Get all products that use this base product - ENHANCED
   */
  async getBaseProductProducts(baseProductId: number): Promise<any[]> {
    const result = await query(
      `
      SELECT 
        p.id,
        p.name,
        p.description,
        p.is_standalone_product,
        p.is_active,
        d.name as design_name,
        d.id as design_id,
        COUNT(pv.id) as variant_count,
        SUM(pv.stock_quantity) as total_stock,
        MIN(pv.customer_price) as min_price,
        MAX(pv.customer_price) as max_price
      FROM products p
      LEFT JOIN designs d ON p.design_id = d.id
      LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = true
      WHERE p.base_product_id = $1
      GROUP BY p.id, p.name, p.description, p.is_standalone_product, p.is_active, d.name, d.id
      ORDER BY p.is_standalone_product DESC, p.name ASC
    `,
      [baseProductId]
    );

    return result.rows;
  }

  /**
   * Get base product with statistics - ENHANCED
   */
  async getBaseProductWithStats(
    baseProductId: number
  ): Promise<BaseProductWithStats | null> {
    const baseProduct = await this.getBaseProductById(baseProductId);
    if (!baseProduct) return null;

    const statsResult = await query(
      `
      SELECT 
        COUNT(DISTINCT p.id) as product_count,
        COUNT(pv.id) as total_variants,
        COALESCE(SUM(pv.stock_quantity), 0) as total_stock
      FROM products p
      LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = true
      WHERE p.base_product_id = $1 AND p.is_active = true
    `,
      [baseProductId]
    );

    const colorsResult = await query(
      `
      SELECT 
        c.name as color_name,
        COUNT(pv.id) as count
      FROM product_variants pv
      JOIN colors c ON pv.color_id = c.id
      JOIN products p ON pv.product_id = p.id
      WHERE p.base_product_id = $1 AND pv.is_active = true AND p.is_active = true
      GROUP BY c.id, c.name
      ORDER BY count DESC
      LIMIT 5
    `,
      [baseProductId]
    );

    const stats = statsResult.rows[0];

    return {
      ...baseProduct,
      product_count: parseInt(stats.product_count) || 0,
      total_variants: parseInt(stats.total_variants) || 0,
      total_stock: parseInt(stats.total_stock) || 0,
      popular_colors: colorsResult.rows.map(row => ({
        color_name: row.color_name,
        count: parseInt(row.count),
      })),
    };
  }

  /**
   * Get base product with analytics - NEW: Enhanced analytics version
   */
  async getBaseProductWithAnalytics(
    baseProductId: number
  ): Promise<BaseProductWithAnalytics | null> {
    const baseProductWithStats = await this.getBaseProductWithStats(
      baseProductId
    );
    if (!baseProductWithStats) return null;

    const analyticsResult = await query(
      `
      SELECT 
        COALESCE(SUM(pv.stock_quantity * pv.customer_price), 0) as revenue,
        COALESCE(AVG(pv.customer_price), 0) as avg_price,
        COALESCE(SUM(pv.stock_quantity * pv.wholesale_price), 0) as stock_value
      FROM products p
      LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = true
      WHERE p.base_product_id = $1 AND p.is_active = true
    `,
      [baseProductId]
    );

    const designsResult = await query(
      `
      SELECT 
        d.name as design_name,
        COUNT(DISTINCT p.id) as product_count
      FROM products p
      JOIN designs d ON p.design_id = d.id
      WHERE p.base_product_id = $1 AND p.is_active = true
      GROUP BY d.id, d.name
      ORDER BY product_count DESC
      LIMIT 5
    `,
      [baseProductId]
    );

    const analytics = analyticsResult.rows[0];

    return {
      ...baseProductWithStats,
      revenue: parseFloat(analytics.revenue) || 0,
      avg_price: parseFloat(analytics.avg_price) || 0,
      stock_value: parseFloat(analytics.stock_value) || 0,
      popular_designs: designsResult.rows.map(row => ({
        design_name: row.design_name,
        product_count: parseInt(row.product_count),
      })),
    };
  }

  /**
   * Get base product statistics - FIXED: Proper calculation
   */
  async getBaseProductStats(baseProductId: number): Promise<{
    product_count: number;
    standalone_count: number;
    design_count: number;
    total_variants: number;
    total_stock: number;
  }> {
    const result = await query(
      `
      SELECT 
        COUNT(DISTINCT p.id) as product_count,
        COUNT(DISTINCT CASE WHEN p.is_standalone_product THEN p.id END) as standalone_count,
        COUNT(DISTINCT CASE WHEN NOT p.is_standalone_product THEN p.id END) as design_count,
        COUNT(pv.id) as total_variants,
        COALESCE(SUM(pv.stock_quantity), 0) as total_stock
      FROM products p
      LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = true
      WHERE p.base_product_id = $1 AND p.is_active = true
    `,
      [baseProductId]
    );

    const stats = result.rows[0];
    return {
      product_count: parseInt(stats.product_count) || 0,
      standalone_count: parseInt(stats.standalone_count) || 0,
      design_count: parseInt(stats.design_count) || 0,
      total_variants: parseInt(stats.total_variants) || 0,
      total_stock: parseInt(stats.total_stock) || 0,
    };
  }

  /**
   * Get unique categories - ENHANCED
   */
  async getAllCategories(): Promise<string[]> {
    const result = await query(`
      SELECT DISTINCT category
      FROM base_products
      WHERE is_active = true AND category IS NOT NULL
      ORDER BY category ASC
    `);

    return result.rows.map(row => row.category);
  }

  /**
   * Get unique materials - ENHANCED
   */
  async getAllMaterials(): Promise<string[]> {
    const result = await query(`
      SELECT DISTINCT material
      FROM base_products
      WHERE is_active = true AND material IS NOT NULL
      ORDER BY material ASC
    `);

    return result.rows.map(row => row.material);
  }

  /**
   * Search base products by name, category, or material - FIXED: Returns BaseProduct[]
   */
  async searchBaseProducts(
    searchTerm: string,
    isActive: boolean = true
  ): Promise<BaseProduct[]> {
    const result = await query(
      `
      SELECT 
        id,
        name,
        description,
        category,
        material,
        dimensions,
        weight_grams,
        is_active,
        created_at,
        updated_at
      FROM base_products
      WHERE 
        is_active = $1 AND (
          name ILIKE $2 OR 
          description ILIKE $2 OR
          category ILIKE $2 OR
          material ILIKE $2
        )
      ORDER BY 
        CASE 
          WHEN name ILIKE $2 THEN 1
          WHEN category ILIKE $2 THEN 2
          WHEN material ILIKE $2 THEN 3
          ELSE 4
        END,
        name ASC
    `,
      [isActive, `%${searchTerm}%`]
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      material: row.material,
      dimensions: row.dimensions,
      weight_grams: row.weight_grams,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  }

  /**
   * Get base products by category - FIXED: Returns BaseProduct[]
   */
  async getBaseProductsBySpecificCategory(
    category: string,
    isActive: boolean = true
  ): Promise<BaseProduct[]> {
    const result = await query(
      `
      SELECT 
        id,
        name,
        description,
        category,
        material,
        dimensions,
        weight_grams,
        is_active,
        created_at,
        updated_at
      FROM base_products
      WHERE is_active = $1 AND LOWER(category) = LOWER($2)
      ORDER BY name ASC
    `,
      [isActive, category]
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      material: row.material,
      dimensions: row.dimensions,
      weight_grams: row.weight_grams,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  }

  /**
   * Get base products by material - FIXED: Returns BaseProduct[]
   */
  async getBaseProductsByMaterial(
    material: string,
    isActive: boolean = true
  ): Promise<BaseProduct[]> {
    const result = await query(
      `
      SELECT 
        id,
        name,
        description,
        category,
        material,
        dimensions,
        weight_grams,
        is_active,
        created_at,
        updated_at
      FROM base_products
      WHERE is_active = $1 AND LOWER(material) = LOWER($2)
      ORDER BY name ASC
    `,
      [isActive, material]
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      material: row.material,
      dimensions: row.dimensions,
      weight_grams: row.weight_grams,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  }

  /**
   * Check if base product name exists (for validation)
   */
  async baseProductNameExists(
    name: string,
    excludeId?: number
  ): Promise<boolean> {
    const excludeClause = excludeId ? 'AND id != $2' : '';
    const params = excludeId ? [name, excludeId] : [name];

    const result = await query(
      `
      SELECT COUNT(*) as count 
      FROM base_products 
      WHERE LOWER(name) = LOWER($1) ${excludeClause}
    `,
      params
    );

    return parseInt(result.rows[0].count) > 0;
  }

  /**
   * Get popular base products (most used in products) - FIXED: Returns BaseProduct[]
   */
  async getPopularBaseProducts(limit: number = 10): Promise<BaseProduct[]> {
    const result = await query(
      `
      SELECT 
        bp.id,
        bp.name,
        bp.description,
        bp.category,
        bp.material,
        bp.dimensions,
        bp.weight_grams,
        bp.is_active,
        bp.created_at,
        bp.updated_at,
        COUNT(p.id) as product_count,
        COUNT(pv.id) as variant_count,
        SUM(pv.stock_quantity) as total_stock
      FROM base_products bp
      LEFT JOIN products p ON bp.id = p.base_product_id AND p.is_active = true
      LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = true
      WHERE bp.is_active = true
      GROUP BY bp.id, bp.name, bp.description, bp.category, bp.material, bp.dimensions, bp.weight_grams, bp.is_active, bp.created_at, bp.updated_at
      ORDER BY product_count DESC, variant_count DESC
      LIMIT $1
    `,
      [limit]
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      material: row.material,
      dimensions: row.dimensions,
      weight_grams: row.weight_grams,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  }

  /**
   * Get colors used with this base product
   */
  async getBaseProductColors(baseProductId: number): Promise<any[]> {
    const result = await query(
      `
      SELECT DISTINCT 
        c.id,
        c.name,
        c.hex_code,
        c.display_order,
        COUNT(pv.id) as usage_count
      FROM colors c
      JOIN product_variants pv ON c.id = pv.color_id
      JOIN products p ON pv.product_id = p.id
      WHERE p.base_product_id = $1 AND p.is_active = true AND pv.is_active = true
      GROUP BY c.id, c.name, c.hex_code, c.display_order
      ORDER BY c.display_order ASC, usage_count DESC
    `,
      [baseProductId]
    );

    return result.rows;
  }

  /**
   * Bulk operations for admin - FIXED: Proper typing
   */
  async bulkUpdateBaseProducts(
    bulkData: BulkUpdateBaseProductsRequest
  ): Promise<void> {
    await transaction(async client => {
      const fields: string[] = [];
      const values: any[] = [];
      let paramCount = 1;

      Object.entries(bulkData.updates).forEach(([key, value]) => {
        if (value !== undefined && key !== 'id') {
          fields.push(`${key} = ${paramCount}`);
          values.push(value);
          paramCount++;
        }
      });

      if (fields.length === 0) return;

      values.push(bulkData.base_product_ids);

      await client.query(
        `
        UPDATE base_products 
        SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
        WHERE id = ANY(${paramCount})
      `,
        values
      );
    });
  }

  /**
   * Get base products with product counts - ENHANCED
   */
  async getBaseProductsWithCounts(
    isActive: boolean = true
  ): Promise<BaseProductWithStats[]> {
    const result = await query(
      `
      SELECT 
        bp.id,
        bp.name,
        bp.description,
        bp.category,
        bp.material,
        bp.dimensions,
        bp.weight_grams,
        bp.is_active,
        bp.created_at,
        bp.updated_at,
        COUNT(DISTINCT p.id) as product_count,
        COUNT(pv.id) as total_variants,
        COALESCE(SUM(pv.stock_quantity), 0) as total_stock
      FROM base_products bp
      LEFT JOIN products p ON bp.id = p.base_product_id AND p.is_active = true
      LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = true
      WHERE bp.is_active = $1
      GROUP BY bp.id, bp.name, bp.description, bp.category, bp.material, bp.dimensions, bp.weight_grams, bp.is_active, bp.created_at, bp.updated_at
      ORDER BY product_count DESC, bp.name ASC
    `,
      [isActive]
    );

    return await Promise.all(
      result.rows.map(async row => {
        // Get popular colors for each base product
        const colorsResult = await query(
          `
          SELECT 
            c.name as color_name,
            COUNT(pv.id) as count
          FROM product_variants pv
          JOIN colors c ON pv.color_id = c.id
          JOIN products p ON pv.product_id = p.id
          WHERE p.base_product_id = $1 AND pv.is_active = true AND p.is_active = true
          GROUP BY c.id, c.name
          ORDER BY count DESC
          LIMIT 3
        `,
          [row.id]
        );

        return {
          id: row.id,
          name: row.name,
          description: row.description,
          category: row.category,
          material: row.material,
          dimensions: row.dimensions,
          weight_grams: row.weight_grams,
          is_active: row.is_active,
          created_at: row.created_at,
          updated_at: row.updated_at,
          product_count: parseInt(row.product_count) || 0,
          total_variants: parseInt(row.total_variants) || 0,
          total_stock: parseInt(row.total_stock) || 0,
          popular_colors: colorsResult.rows.map(colorRow => ({
            color_name: colorRow.color_name,
            count: parseInt(colorRow.count),
          })),
        };
      })
    );
  }

  /**
   * Validate base product data before creation/update
   */
  async validateBaseProductData(
    baseProductData: Partial<CreateBaseProductRequest>,
    excludeId?: number
  ): Promise<{
    isValid: boolean;
    errors: string[];
  }> {
    const errors: string[] = [];

    // Check if name is provided and valid
    if (baseProductData.name !== undefined) {
      if (!baseProductData.name || baseProductData.name.trim().length === 0) {
        errors.push('Base product name is required');
      } else if (baseProductData.name.length > 100) {
        errors.push('Base product name must be less than 100 characters');
      } else {
        // Check for duplicate names
        const nameExists = await this.baseProductNameExists(
          baseProductData.name,
          excludeId
        );
        if (nameExists) {
          errors.push('Base product name already exists');
        }
      }
    }

    // Validate description length
    if (
      baseProductData.description !== undefined &&
      baseProductData.description
    ) {
      if (baseProductData.description.length > 1000) {
        errors.push('Description must be less than 1000 characters');
      }
    }

    // Validate category length
    if (baseProductData.category !== undefined && baseProductData.category) {
      if (baseProductData.category.length > 100) {
        errors.push('Category must be less than 100 characters');
      }
    }

    // Validate material length
    if (baseProductData.material !== undefined && baseProductData.material) {
      if (baseProductData.material.length > 100) {
        errors.push('Material must be less than 100 characters');
      }
    }

    // Validate dimensions length
    if (
      baseProductData.dimensions !== undefined &&
      baseProductData.dimensions
    ) {
      if (baseProductData.dimensions.length > 100) {
        errors.push('Dimensions must be less than 100 characters');
      }
    }

    // Validate weight
    if (baseProductData.weight_grams !== undefined) {
      if (baseProductData.weight_grams < 0) {
        errors.push('Weight cannot be negative');
      }
      if (baseProductData.weight_grams > 50000) {
        errors.push('Weight must be less than 50kg (50000 grams)');
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  /**
   * Get base product categories with counts
   */
  async getCategoriesWithCounts(): Promise<
    Array<{
      category: string;
      count: number;
      active_count: number;
    }>
  > {
    const result = await query(`
      SELECT 
        COALESCE(category, 'Uncategorized') as category,
        COUNT(*) as count,
        COUNT(CASE WHEN is_active THEN 1 END) as active_count
      FROM base_products
      GROUP BY category
      ORDER BY active_count DESC, category ASC
    `);

    return result.rows.map(row => ({
      category: row.category,
      count: parseInt(row.count),
      active_count: parseInt(row.active_count),
    }));
  }

  /**
   * Get base product materials with counts
   */
  async getMaterialsWithCounts(): Promise<
    Array<{
      material: string;
      count: number;
      active_count: number;
    }>
  > {
    const result = await query(`
      SELECT 
        COALESCE(material, 'Unspecified') as material,
        COUNT(*) as count,
        COUNT(CASE WHEN is_active THEN 1 END) as active_count
      FROM base_products
      WHERE material IS NOT NULL
      GROUP BY material
      ORDER BY active_count DESC, material ASC
    `);

    return result.rows.map(row => ({
      material: row.material,
      count: parseInt(row.count),
      active_count: parseInt(row.active_count),
    }));
  }

  /**
   * Get system-wide base product statistics
   */
  async getSystemStats(): Promise<{
    total_base_products: number;
    active_base_products: number;
    total_categories: number;
    total_materials: number;
    most_popular_category: string;
    most_popular_material: string;
  }> {
    const statsResult = await query(`
      SELECT 
        COUNT(*) as total_base_products,
        COUNT(CASE WHEN is_active THEN 1 END) as active_base_products,
        COUNT(DISTINCT category) as total_categories,
        COUNT(DISTINCT material) as total_materials
      FROM base_products
    `);

    const categoryResult = await query(`
      SELECT category, COUNT(*) as count
      FROM base_products
      WHERE is_active = true AND category IS NOT NULL
      GROUP BY category
      ORDER BY count DESC
      LIMIT 1
    `);

    const materialResult = await query(`
      SELECT material, COUNT(*) as count
      FROM base_products
      WHERE is_active = true AND material IS NOT NULL
      GROUP BY material
      ORDER BY count DESC
      LIMIT 1
    `);

    const stats = statsResult.rows[0];
    const topCategory = categoryResult.rows[0]?.category || 'None';
    const topMaterial = materialResult.rows[0]?.material || 'None';

    return {
      total_base_products: parseInt(stats.total_base_products),
      active_base_products: parseInt(stats.active_base_products),
      total_categories: parseInt(stats.total_categories),
      total_materials: parseInt(stats.total_materials),
      most_popular_category: topCategory,
      most_popular_material: topMaterial,
    };
  }
}

// Export singleton instance
export const baseProductService = new BaseProductService();
