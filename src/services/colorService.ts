// apps/backend/src/services/colorService.ts
// FIXED: Database-first approach + proper Color interface + consistent structure

import { query, transaction } from '../config/database';
import {
  Color,
  CreateColorRequest,
  UpdateColorRequest,
  ColorWithStats,
  BulkUpdateColorsRequest,
  ColorReorderRequest,
} from '@aus-tourism/shared/src/types/color';

export class ColorService {
  /**
   * Get all colors with optional filtering - FIXED: Returns proper Color interface
   */
  async getAllColors(isActive?: boolean): Promise<Color[]> {
    const whereClause = isActive !== undefined ? 'WHERE is_active = $1' : '';
    const params = isActive !== undefined ? [isActive] : [];

    const result = await query(
      `
      SELECT 
        id,
        name,
        hex_code,
        display_order,
        is_active,
        created_at
      FROM colors 
      ${whereClause}
      ORDER BY display_order ASC, name ASC
    `,
      params
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      hex_code: row.hex_code,
      display_order: row.display_order,
      is_active: row.is_active,
      created_at: row.created_at,
    }));
  }

  /**
   * Get active colors only (for public API) - FIXED: Proper typing
   */
  async getActiveColors(): Promise<Color[]> {
    return this.getAllColors(true);
  }

  /**
   * Get color by ID - FIXED: Returns proper Color interface
   */
  async getColorById(id: number): Promise<Color | null> {
    const result = await query(
      `
      SELECT 
        id,
        name,
        hex_code,
        display_order,
        is_active,
        created_at
      FROM colors 
      WHERE id = $1
    `,
      [id]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      hex_code: row.hex_code,
      display_order: row.display_order,
      is_active: row.is_active,
      created_at: row.created_at,
    };
  }

  /**
   * Get color by name - FIXED: Returns proper Color interface
   */
  async getColorByName(name: string): Promise<Color | null> {
    const result = await query(
      `
      SELECT 
        id,
        name,
        hex_code,
        display_order,
        is_active,
        created_at
      FROM colors 
      WHERE LOWER(name) = LOWER($1)
    `,
      [name]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      hex_code: row.hex_code,
      display_order: row.display_order,
      is_active: row.is_active,
      created_at: row.created_at,
    };
  }

  /**
   * Create new color - FIXED: Returns proper Color interface
   */
  async createColor(colorData: CreateColorRequest): Promise<Color> {
    const { name, hex_code, display_order = 0 } = colorData;

    // Check if color name already exists
    const existingColor = await this.getColorByName(name);
    if (existingColor) {
      throw new Error('Color name already exists');
    }

    const result = await query(
      `
      INSERT INTO colors (name, hex_code, display_order)
      VALUES ($1, $2, $3)
      RETURNING 
        id,
        name,
        hex_code,
        display_order,
        is_active,
        created_at
    `,
      [name, hex_code, display_order]
    );

    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      hex_code: row.hex_code,
      display_order: row.display_order,
      is_active: row.is_active,
      created_at: row.created_at,
    };
  }

  /**
   * Update existing color - FIXED: Database-first validation
   */
  async updateColor(
    id: number,
    updateData: UpdateColorRequest
  ): Promise<Color | null> {
    // Check for name conflicts if name is being updated
    if (updateData.name) {
      const existingColor = await query(
        'SELECT id FROM colors WHERE LOWER(name) = LOWER($1) AND id != $2',
        [updateData.name, id]
      );
      if (existingColor.rows.length > 0) {
        throw new Error('Color name already exists');
      }
    }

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
      return this.getColorById(id);
    }

    values.push(id);

    const result = await query(
      `
      UPDATE colors 
      SET ${fields.join(', ')}
      WHERE id = $${paramCount}
      RETURNING 
        id,
        name,
        hex_code,
        display_order,
        is_active,
        created_at
    `,
      values
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      hex_code: row.hex_code,
      display_order: row.display_order,
      is_active: row.is_active,
      created_at: row.created_at,
    };
  }

  /**
   * Delete color with safety checks
   */
  async deleteColor(id: number): Promise<boolean> {
    // Check if color has associated variants
    const variantCheck = await query(
      'SELECT COUNT(*) as count FROM product_variants WHERE color_id = $1',
      [id]
    );

    if (parseInt(variantCheck.rows[0].count) > 0) {
      throw new Error('Cannot delete color with associated product variants');
    }

    const result = await query('DELETE FROM colors WHERE id = $1', [id]);
    return (result.rowCount || 0) > 0;
  }

  /**
   * Soft delete color (set is_active = false)
   */
  async deactivateColor(id: number): Promise<Color | null> {
    return this.updateColor(id, { is_active: false });
  }

  /**
   * Reorder colors (update display_order for multiple colors)
   */
  async reorderColors(
    colorOrders: ColorReorderRequest['color_orders']
  ): Promise<void> {
    await transaction(async client => {
      for (const { id, display_order } of colorOrders) {
        await client.query(
          'UPDATE colors SET display_order = $1 WHERE id = $2',
          [display_order, id]
        );
      }
    });
  }

  /**
   * Get color usage statistics - ENHANCED
   */
  async getColorStats(colorId: number): Promise<ColorWithStats> {
    const colorResult = await query(
      `
      SELECT 
        id,
        name,
        hex_code,
        display_order,
        is_active,
        created_at
      FROM colors 
      WHERE id = $1
    `,
      [colorId]
    );

    if (colorResult.rows.length === 0) {
      throw new Error('Color not found');
    }

    const color = colorResult.rows[0];

    const statsResult = await query(
      `
      SELECT 
        COUNT(pv.id) as usage_count,
        COALESCE(SUM(pv.stock_quantity), 0) as total_stock,
        COALESCE(SUM(pv.stock_quantity * pv.customer_price), 0) as revenue
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      WHERE pv.color_id = $1 AND pv.is_active = true AND p.is_active = true
    `,
      [colorId]
    );

    const stats = statsResult.rows[0];

    return {
      id: color.id,
      name: color.name,
      hex_code: color.hex_code,
      display_order: color.display_order,
      is_active: color.is_active,
      created_at: color.created_at,
      usage_count: parseInt(stats.usage_count) || 0,
      total_stock: parseInt(stats.total_stock) || 0,
      revenue: parseFloat(stats.revenue) || 0,
    };
  }

  /**
   * Get all product variants using this color - FIXED: Proper structure
   */
  async getColorVariants(colorId: number): Promise<any[]> {
    const result = await query(
      `
      SELECT 
        pv.id as variant_id,
        pv.wholesale_price,
        pv.customer_price,
        pv.stock_quantity,
        pv.sku,
        p.id as product_id,
        p.name as product_name,
        p.is_standalone_product,
        bp.name as base_product_name,
        bp.category as base_product_category,
        d.name as design_name,
        d.id as design_id
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      JOIN base_products bp ON p.base_product_id = bp.id
      LEFT JOIN designs d ON p.design_id = d.id
      WHERE pv.color_id = $1 AND pv.is_active = true AND p.is_active = true
      ORDER BY p.is_standalone_product DESC, p.name ASC
    `,
      [colorId]
    );

    return result.rows;
  }

  /**
   * Get popular colors (most used in variants) - FIXED: Returns Color[]
   */
  async getPopularColors(limit: number = 10): Promise<Color[]> {
    const result = await query(
      `
      SELECT 
        c.id,
        c.name,
        c.hex_code,
        c.display_order,
        c.is_active,
        c.created_at,
        COUNT(pv.id) as variant_count,
        SUM(pv.stock_quantity) as total_stock
      FROM colors c
      LEFT JOIN product_variants pv ON c.id = pv.color_id AND pv.is_active = true
      WHERE c.is_active = true
      GROUP BY c.id, c.name, c.hex_code, c.display_order, c.is_active, c.created_at
      ORDER BY variant_count DESC, total_stock DESC
      LIMIT $1
    `,
      [limit]
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      hex_code: row.hex_code,
      display_order: row.display_order,
      is_active: row.is_active,
      created_at: row.created_at,
    }));
  }

  /**
   * Get colors available for a specific base product - FIXED: Returns Color[]
   */
  async getColorsForBaseProduct(baseProductId: number): Promise<Color[]> {
    const result = await query(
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
      JOIN products p ON pv.product_id = p.id
      WHERE p.base_product_id = $1 
        AND c.is_active = true 
        AND pv.is_active = true 
        AND p.is_active = true
      ORDER BY c.display_order ASC, c.name ASC
    `,
      [baseProductId]
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      hex_code: row.hex_code,
      display_order: row.display_order,
      is_active: row.is_active,
      created_at: row.created_at,
    }));
  }

  /**
   * Get colors available for a specific design - FIXED: Returns Color[]
   */
  async getColorsForDesign(designId: number): Promise<Color[]> {
    const result = await query(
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
      JOIN products p ON pv.product_id = p.id
      WHERE p.design_id = $1 
        AND c.is_active = true 
        AND pv.is_active = true 
        AND p.is_active = true
      ORDER BY c.display_order ASC, c.name ASC
    `,
      [designId]
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      hex_code: row.hex_code,
      display_order: row.display_order,
      is_active: row.is_active,
      created_at: row.created_at,
    }));
  }

  /**
   * Check if color name exists (for validation)
   */
  async colorNameExists(name: string, excludeId?: number): Promise<boolean> {
    const excludeClause = excludeId ? 'AND id != $2' : '';
    const params = excludeId ? [name, excludeId] : [name];

    const result = await query(
      `
      SELECT COUNT(*) as count 
      FROM colors 
      WHERE LOWER(name) = LOWER($1) ${excludeClause}
    `,
      params
    );

    return parseInt(result.rows[0].count) > 0;
  }

  /**
   * Get next available display order
   */
  async getNextDisplayOrder(): Promise<number> {
    const result = await query(`
      SELECT COALESCE(MAX(display_order), 0) + 1 as next_order
      FROM colors
    `);

    return result.rows[0].next_order;
  }

  /**
   * Bulk operations for admin - FIXED: Proper typing
   */
  async bulkUpdateColors(bulkData: BulkUpdateColorsRequest): Promise<void> {
    await transaction(async client => {
      const fields: string[] = [];
      const values: any[] = [];
      let paramCount = 1;

      Object.entries(bulkData.updates).forEach(([key, value]) => {
        if (value !== undefined && key !== 'id') {
          fields.push(`${key} = $${paramCount}`);
          values.push(value);
          paramCount++;
        }
      });

      if (fields.length === 0) return;

      values.push(bulkData.color_ids);

      await client.query(
        `
        UPDATE colors 
        SET ${fields.join(', ')}
        WHERE id = ANY($${paramCount})
      `,
        values
      );
    });
  }

  /**
   * Search colors by name or hex code - FIXED: Returns Color[]
   */
  async searchColors(
    searchTerm: string,
    isActive: boolean = true
  ): Promise<Color[]> {
    const result = await query(
      `
      SELECT 
        id,
        name,
        hex_code,
        display_order,
        is_active,
        created_at
      FROM colors
      WHERE 
        is_active = $1 AND (
          name ILIKE $2 OR 
          hex_code ILIKE $2
        )
      ORDER BY 
        CASE 
          WHEN name ILIKE $2 THEN 1
          ELSE 2
        END,
        display_order ASC, name ASC
    `,
      [isActive, `%${searchTerm}%`]
    );

    return result.rows.map(row => ({
      id: row.id,
      name: row.name,
      hex_code: row.hex_code,
      display_order: row.display_order,
      is_active: row.is_active,
      created_at: row.created_at,
    }));
  }
}

// Export singleton instance
export const colorService = new ColorService();
