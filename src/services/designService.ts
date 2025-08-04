// apps/backend/src/services/designService.ts
// FIXED: Database-first approach + proper Design interface + consistent structure

import { query, transaction } from '../config/database';
import {
  Design,
  CreateDesignRequest,
  UpdateDesignRequest,
  DesignWithProducts,
  DesignWithStats,
  BulkUpdateDesignsRequest,
} from '@aus-tourism/shared/src/types/design';

export class DesignService {
  /**
   * Get all designs with optional filtering - FIXED: Returns proper Design interface
   */
  async getAllDesigns(isActive?: boolean): Promise<Design[]> {
    const whereClause = isActive !== undefined ? 'WHERE is_active = $1' : '';
    const params = isActive !== undefined ? [isActive] : [];

    const result = await query(
      `
      SELECT 
        id,
        name,
        description,
        image_url,
        tags,
        is_active,
        created_at,
        updated_at
      FROM designs 
      ${whereClause}
      ORDER BY name ASC
    `,
      params
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      image_url: row.image_url,
      tags: row.tags || [],
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  }

  /**
   * Get active designs only (for public API) - FIXED: Proper typing
   */
  async getActiveDesigns(): Promise<Design[]> {
    return this.getAllDesigns(true);
  }

  /**
   * Get design by ID - FIXED: Returns proper Design interface
   */
  async getDesignById(id: number): Promise<Design | null> {
    const result = await query(
      `
      SELECT 
        id,
        name,
        description,
        image_url,
        tags,
        is_active,
        created_at,
        updated_at
      FROM designs 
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
      image_url: row.image_url,
      tags: row.tags || [],
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  /**
   * Create new design - FIXED: Returns proper Design interface
   */
  async createDesign(designData: CreateDesignRequest): Promise<Design> {
    const { name, description, image_url, tags = [] } = designData;

    const result = await query(
      `
      INSERT INTO designs (name, description, image_url, tags)
      VALUES ($1, $2, $3, $4)
      RETURNING 
        id,
        name,
        description,
        image_url,
        tags,
        is_active,
        created_at,
        updated_at
    `,
      [name, description, image_url, tags]
    );

    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      image_url: row.image_url,
      tags: row.tags || [],
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  /**
   * Update existing design - FIXED: Database-first with proper typing
   */
  async updateDesign(
    id: number,
    updateData: UpdateDesignRequest
  ): Promise<Design | null> {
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
      return this.getDesignById(id);
    }

    values.push(id);

    const result = await query(
      `
      UPDATE designs 
      SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${paramCount}
      RETURNING 
        id,
        name,
        description,
        image_url,
        tags,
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
      image_url: row.image_url,
      tags: row.tags || [],
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  /**
   * Delete design with safety checks
   */
  async deleteDesign(id: number): Promise<boolean> {
    // Check if design has associated products
    const productCheck = await query(
      'SELECT COUNT(*) as count FROM products WHERE design_id = $1',
      [id]
    );

    if (parseInt(productCheck.rows[0].count) > 0) {
      throw new Error(
        'Cannot delete design with associated products. Deactivate instead.'
      );
    }

    const result = await query('DELETE FROM designs WHERE id = $1', [id]);
    return (result.rowCount || 0) > 0;
  }

  /**
   * Soft delete design (set is_active = false)
   */
  async deactivateDesign(id: number): Promise<Design | null> {
    return this.updateDesign(id, { is_active: false });
  }

  /**
   * Get all products that use this design - ENHANCED with proper structure
   */
  async getDesignProducts(designId: number): Promise<any[]> {
    const result = await query(
      `
      SELECT 
        p.id,
        p.name,
        p.description,
        p.is_active,
        bp.name as base_product_name,
        bp.category as base_product_category,
        COUNT(pv.id) as variant_count,
        SUM(pv.stock_quantity) as total_stock,
        MIN(pv.customer_price) as min_price,
        MAX(pv.customer_price) as max_price
      FROM products p
      JOIN base_products bp ON p.base_product_id = bp.id
      LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = true
      WHERE p.design_id = $1
      GROUP BY p.id, p.name, p.description, p.is_active, bp.name, bp.category
      ORDER BY p.name
    `,
      [designId]
    );

    return result.rows;
  }

  /**
   * Get design with enhanced statistics - NEW: Enhanced version
   */
  async getDesignWithStats(designId: number): Promise<DesignWithStats | null> {
    const design = await this.getDesignById(designId);
    if (!design) return null;

    const statsResult = await query(
      `
      SELECT 
        COUNT(DISTINCT p.id) as product_count,
        COUNT(pv.id) as total_variants,
        COALESCE(SUM(pv.stock_quantity), 0) as total_stock,
        COALESCE(SUM(pv.stock_quantity * pv.customer_price), 0) as revenue
      FROM products p
      LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = true
      WHERE p.design_id = $1 AND p.is_active = true
    `,
      [designId]
    );

    const baseProductsResult = await query(
      `
      SELECT 
        bp.name as base_product_name,
        COUNT(DISTINCT p.id) as product_count
      FROM products p
      JOIN base_products bp ON p.base_product_id = bp.id
      WHERE p.design_id = $1 AND p.is_active = true
      GROUP BY bp.id, bp.name
      ORDER BY product_count DESC
      LIMIT 5
    `,
      [designId]
    );

    const colorsResult = await query(
      `
      SELECT 
        c.name as color_name,
        COUNT(pv.id) as variant_count
      FROM product_variants pv
      JOIN colors c ON pv.color_id = c.id
      JOIN products p ON pv.product_id = p.id
      WHERE p.design_id = $1 AND pv.is_active = true AND p.is_active = true
      GROUP BY c.id, c.name
      ORDER BY variant_count DESC
      LIMIT 5
    `,
      [designId]
    );

    const stats = statsResult.rows[0];

    return {
      ...design,
      product_count: parseInt(stats.product_count) || 0,
      total_variants: parseInt(stats.total_variants) || 0,
      total_stock: parseInt(stats.total_stock) || 0,
      revenue: parseFloat(stats.revenue) || 0,
      popular_base_products: baseProductsResult.rows.map(row => ({
        base_product_name: row.base_product_name,
        product_count: parseInt(row.product_count),
      })),
      popular_colors: colorsResult.rows.map(row => ({
        color_name: row.color_name,
        variant_count: parseInt(row.variant_count),
      })),
    };
  }

  /**
   * Get design statistics - FIXED: Proper calculation
   */
  async getDesignStats(designId: number): Promise<{
    product_count: number;
    total_variants: number;
    total_stock: number;
    revenue: number;
  }> {
    const result = await query(
      `
      SELECT 
        COUNT(DISTINCT p.id) as product_count,
        COUNT(pv.id) as total_variants,
        COALESCE(SUM(pv.stock_quantity), 0) as total_stock,
        COALESCE(SUM(pv.stock_quantity * pv.customer_price), 0) as revenue
      FROM products p
      LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = true
      WHERE p.design_id = $1 AND p.is_active = true
    `,
      [designId]
    );

    const stats = result.rows[0];
    return {
      product_count: parseInt(stats.product_count) || 0,
      total_variants: parseInt(stats.total_variants) || 0,
      total_stock: parseInt(stats.total_stock) || 0,
      revenue: parseFloat(stats.revenue) || 0,
    };
  }

  /**
   * Search designs by name or tags - FIXED: Returns Design[]
   */
  async searchDesigns(
    searchTerm: string,
    isActive: boolean = true
  ): Promise<Design[]> {
    const result = await query(
      `
      SELECT 
        id,
        name,
        description,
        image_url,
        tags,
        is_active,
        created_at,
        updated_at
      FROM designs
      WHERE 
        is_active = $1 AND (
          name ILIKE $2 OR 
          description ILIKE $2 OR
          $3 = ANY(tags)
        )
      ORDER BY 
        CASE 
          WHEN name ILIKE $2 THEN 1
          WHEN description ILIKE $2 THEN 2
          ELSE 3
        END,
        name ASC
    `,
      [isActive, `%${searchTerm}%`, searchTerm]
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      image_url: row.image_url,
      tags: row.tags || [],
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  }

  /**
   * Get designs by tags - FIXED: Returns Design[]
   */
  async getDesignsByTags(
    tags: string[],
    isActive: boolean = true
  ): Promise<Design[]> {
    const result = await query(
      `
      SELECT 
        id,
        name,
        description,
        image_url,
        tags,
        is_active,
        created_at,
        updated_at
      FROM designs
      WHERE is_active = $1 AND tags && $2
      ORDER BY name ASC
    `,
      [isActive, tags]
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      image_url: row.image_url,
      tags: row.tags || [],
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  }

  /**
   * Get all unique tags from designs
   */
  async getAllDesignTags(): Promise<string[]> {
    const result = await query(`
      SELECT DISTINCT unnest(tags) as tag
      FROM designs
      WHERE is_active = true AND tags IS NOT NULL
      ORDER BY tag ASC
    `);

    return result.rows.map(row => row.tag);
  }

  /**
   * Check if design name exists (for validation)
   */
  async designNameExists(name: string, excludeId?: number): Promise<boolean> {
    const excludeClause = excludeId ? 'AND id != $2' : '';
    const params = excludeId ? [name, excludeId] : [name];

    const result = await query(
      `
      SELECT COUNT(*) as count 
      FROM designs 
      WHERE LOWER(name) = LOWER($1) ${excludeClause}
    `,
      params
    );

    return parseInt(result.rows[0].count) > 0;
  }

  /**
   * Bulk operations for admin - FIXED: Proper typing
   */
  async bulkUpdateDesigns(bulkData: BulkUpdateDesignsRequest): Promise<void> {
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

      values.push(bulkData.design_ids);

      await client.query(
        `
        UPDATE designs 
        SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
        WHERE id = ANY(${paramCount})
      `,
        values
      );
    });
  }

  /**
   * Get popular designs (based on product variants sold) - FIXED: Returns Design[]
   */
  async getPopularDesigns(limit: number = 10): Promise<Design[]> {
    const result = await query(
      `
      SELECT 
        d.id,
        d.name,
        d.description,
        d.image_url,
        d.tags,
        d.is_active,
        d.created_at,
        d.updated_at,
        COUNT(pv.id) as variant_count,
        SUM(pv.stock_quantity) as total_stock
      FROM designs d
      JOIN products p ON d.id = p.design_id
      JOIN product_variants pv ON p.id = pv.product_id
      WHERE d.is_active = true AND p.is_active = true AND pv.is_active = true
      GROUP BY d.id, d.name, d.description, d.image_url, d.tags, d.is_active, d.created_at, d.updated_at
      ORDER BY variant_count DESC, total_stock DESC
      LIMIT $1
    `,
      [limit]
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      image_url: row.image_url,
      tags: row.tags || [],
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  }

  /**
   * Get designs with product count - ENHANCED
   */
  async getDesignsWithProductCount(
    isActive: boolean = true
  ): Promise<DesignWithProducts[]> {
    const result = await query(
      `
      SELECT 
        d.id,
        d.name,
        d.description,
        d.image_url,
        d.tags,
        d.is_active,
        d.created_at,
        d.updated_at,
        COUNT(DISTINCT p.id) as product_count,
        COUNT(pv.id) as total_variants,
        COALESCE(SUM(pv.stock_quantity), 0) as total_stock,
        COALESCE(SUM(pv.stock_quantity * pv.customer_price), 0) as revenue
      FROM designs d
      LEFT JOIN products p ON d.id = p.design_id AND p.is_active = true
      LEFT JOIN product_variants pv ON p.id = pv.product_id AND pv.is_active = true
      WHERE d.is_active = $1
      GROUP BY d.id, d.name, d.description, d.image_url, d.tags, d.is_active, d.created_at, d.updated_at
      ORDER BY product_count DESC, d.name ASC
    `,
      [isActive]
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      image_url: row.image_url,
      tags: row.tags || [],
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
      product_count: parseInt(row.product_count) || 0,
      total_variants: parseInt(row.total_variants) || 0,
      total_stock: parseInt(row.total_stock) || 0,
      revenue: parseFloat(row.revenue) || 0,
    }));
  }

  /**
   * Get colors used with this design
   */
  async getDesignColors(designId: number): Promise<any[]> {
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
      WHERE p.design_id = $1 AND p.is_active = true AND pv.is_active = true
      GROUP BY c.id, c.name, c.hex_code, c.display_order
      ORDER BY c.display_order ASC, usage_count DESC
    `,
      [designId]
    );

    return result.rows;
  }

  /**
   * Validate design data before creation/update
   */
  async validateDesignData(
    designData: Partial<CreateDesignRequest>,
    excludeId?: number
  ): Promise<{
    isValid: boolean;
    errors: string[];
  }> {
    const errors: string[] = [];

    // Check if name is provided
    if (designData.name !== undefined) {
      if (!designData.name || designData.name.trim().length === 0) {
        errors.push('Design name is required');
      } else if (designData.name.length > 255) {
        errors.push('Design name must be less than 255 characters');
      } else {
        // Check for duplicate names
        const nameExists = await this.designNameExists(
          designData.name,
          excludeId
        );
        if (nameExists) {
          errors.push('Design name already exists');
        }
      }
    }

    // Validate description length
    if (designData.description !== undefined && designData.description) {
      if (designData.description.length > 1000) {
        errors.push('Description must be less than 1000 characters');
      }
    }

    // Validate image URL
    if (designData.image_url !== undefined && designData.image_url) {
      if (designData.image_url.length > 500) {
        errors.push('Image URL must be less than 500 characters');
      }
      // Basic URL validation
      try {
        new URL(designData.image_url);
      } catch {
        errors.push('Image URL must be a valid URL');
      }
    }

    // Validate tags
    if (designData.tags !== undefined) {
      if (!Array.isArray(designData.tags)) {
        errors.push('Tags must be an array');
      } else {
        if (designData.tags.length > 20) {
          errors.push('Maximum 20 tags allowed');
        }

        for (const tag of designData.tags) {
          if (typeof tag !== 'string') {
            errors.push('All tags must be strings');
            break;
          }
          if (tag.length > 50) {
            errors.push('Each tag must be less than 50 characters');
            break;
          }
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
export const designService = new DesignService();
