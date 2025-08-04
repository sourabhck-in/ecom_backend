// apps/backend/src/controllers/colorController.ts - Part 1
// COMPLETE: Database-first consistency + RBAC integration

import { Request, Response } from 'express';
import { colorService } from '../services/colorService';
import {
  Color,
  CreateColorRequest,
  UpdateColorRequest,
  ColorWithStats,
  ColorReorderRequest,
  BulkUpdateColorsRequest,
} from '@aus-tourism/shared/src/types/color';

/**
 * Extended request interface with user context from auth middleware
 */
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
 * Helper function to get user context for API responses
 */
const getUserContext = (req: AuthenticatedRequest) => {
  const userRole = req.user?.role_name;
  const isAuthenticated = !!req.user;

  return {
    user_authenticated: isAuthenticated,
    user_role: userRole || 'guest',
    can_view_wholesale: userRole === 'wholesale' || userRole === 'admin',
    can_manage_colors: userRole === 'admin',
    can_view_analytics: userRole === 'wholesale' || userRole === 'admin',
    can_reorder_colors: userRole === 'admin',
  };
};

/**
 * Helper function to parse boolean query parameters
 */
const parseBoolean = (value: string | undefined): boolean | undefined => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
};

/**
 * Helper function to validate color ID parameter
 */
const validateColorId = (
  id: string
): { isValid: boolean; colorId?: number; error?: string } => {
  const colorId = parseInt(id);

  if (isNaN(colorId) || colorId <= 0) {
    return {
      isValid: false,
      error: 'Invalid color ID',
    };
  }

  return {
    isValid: true,
    colorId,
  };
};

/**
 * Helper function to validate hex code format
 */
const validateHexCode = (hexCode: string): boolean => {
  if (!hexCode) return true; // Optional field

  // Allow #RRGGBB or #RGB format
  const hexRegex = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;
  return hexRegex.test(hexCode);
};

/**
 * Helper function to validate display order
 */
const validateDisplayOrder = (displayOrder: number): boolean => {
  return Number.isInteger(displayOrder) && displayOrder >= 0;
};
// apps/backend/src/controllers/colorController.ts - Part 2
// PUBLIC BROWSING ENDPOINTS using actual service methods

/**
 * Get all colors with optional filtering and search
 * GET /colors
 * Public endpoint with optional authentication for enhanced features
 */
export const getAllColors = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { search, is_active } = req.query;
    let colors: Color[];

    // Parse parameters
    const isActiveFilter = parseBoolean(is_active as string);

    // Use appropriate service method based on query parameters
    if (search && typeof search === 'string') {
      colors = await colorService.searchColors(
        search.trim(),
        isActiveFilter ?? true // Default to active for public search
      );
    } else {
      colors = await colorService.getAllColors(isActiveFilter);
    }

    res.status(200).json({
      success: true,
      data: {
        colors,
        count: colors.length,
        filters_applied: {
          search: (search as string) || null,
          is_active: isActiveFilter,
        },
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get all colors error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get colors',
      code: 'GET_COLORS_ERROR',
    });
  }
};

/**
 * Get single color by ID
 * GET /colors/:id
 * Public endpoint with optional authentication
 */
export const getColor = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const validation = validateColorId(req.params.id);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: validation.error,
        code: 'INVALID_COLOR_ID',
      });
      return;
    }

    const color = await colorService.getColorById(validation.colorId!);

    if (!color) {
      res.status(404).json({
        success: false,
        message: 'Color not found',
        code: 'COLOR_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        color,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get color error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get color',
      code: 'GET_COLOR_ERROR',
    });
  }
};

/**
 * Get color by name
 * GET /colors/name/:name
 * Public endpoint for color lookup by name
 */
export const getColorByName = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { name } = req.params;

    if (!name || name.trim().length === 0) {
      res.status(400).json({
        success: false,
        message: 'Color name is required',
        code: 'COLOR_NAME_REQUIRED',
      });
      return;
    }

    const color = await colorService.getColorByName(name.trim());

    if (!color) {
      res.status(404).json({
        success: false,
        message: 'Color not found',
        code: 'COLOR_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        color,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get color by name error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get color by name',
      code: 'GET_COLOR_BY_NAME_ERROR',
    });
  }
};

/**
 * Get colors available for a specific base product
 * GET /colors/base-product/:baseProductId
 * Public endpoint for product configuration
 */
export const getColorsForBaseProduct = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const baseProductId = parseInt(req.params.baseProductId);

    if (isNaN(baseProductId) || baseProductId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid base product ID',
        code: 'INVALID_BASE_PRODUCT_ID',
      });
      return;
    }

    const colors = await colorService.getColorsForBaseProduct(baseProductId);

    res.status(200).json({
      success: true,
      data: {
        colors,
        base_product_id: baseProductId,
        count: colors.length,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get colors for base product error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get colors for base product',
      code: 'GET_COLORS_FOR_BASE_PRODUCT_ERROR',
    });
  }
};

/**
 * Get colors available for a specific design
 * GET /colors/design/:designId
 * Public endpoint for product configuration
 */
export const getColorsForDesign = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const designId = parseInt(req.params.designId);

    if (isNaN(designId) || designId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid design ID',
        code: 'INVALID_DESIGN_ID',
      });
      return;
    }

    const colors = await colorService.getColorsForDesign(designId);

    res.status(200).json({
      success: true,
      data: {
        colors,
        design_id: designId,
        count: colors.length,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get colors for design error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get colors for design',
      code: 'GET_COLORS_FOR_DESIGN_ERROR',
    });
  }
};

/**
 * Search colors (alternative endpoint)
 * GET /colors/search
 * Public endpoint for color search
 */
export const searchColors = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { q, is_active } = req.query;

    if (!q || typeof q !== 'string' || q.trim().length === 0) {
      res.status(400).json({
        success: false,
        message: 'Search query (q) is required',
        code: 'SEARCH_QUERY_REQUIRED',
      });
      return;
    }

    const isActiveFilter = parseBoolean(is_active as string) ?? true;
    const colors = await colorService.searchColors(q.trim(), isActiveFilter);

    res.status(200).json({
      success: true,
      data: {
        colors,
        search_query: q.trim(),
        count: colors.length,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Search colors error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search colors',
      code: 'SEARCH_COLORS_ERROR',
    });
  }
};
// apps/backend/src/controllers/colorController.ts - Part 3
// ADMIN MANAGEMENT ENDPOINTS (requireAuth + requireAdmin)

/**
 * Create new color (Admin only)
 * POST /admin/colors
 */
export const createColor = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const colorData: CreateColorRequest = req.body;

    // Validate required fields
    if (!colorData.name?.trim()) {
      res.status(400).json({
        success: false,
        message: 'Color name is required',
        code: 'NAME_REQUIRED',
      });
      return;
    }

    // Validate hex code format if provided
    if (colorData.hex_code && !validateHexCode(colorData.hex_code)) {
      res.status(400).json({
        success: false,
        message: 'Invalid hex code format. Use #RRGGBB or #RGB format',
        code: 'INVALID_HEX_CODE',
      });
      return;
    }

    // Validate display order if provided
    if (
      colorData.display_order !== undefined &&
      !validateDisplayOrder(colorData.display_order)
    ) {
      res.status(400).json({
        success: false,
        message: 'Display order must be a non-negative integer',
        code: 'INVALID_DISPLAY_ORDER',
      });
      return;
    }

    // Check if color name already exists
    const nameExists = await colorService.colorNameExists(
      colorData.name.trim()
    );
    if (nameExists) {
      res.status(409).json({
        success: false,
        message: 'Color with this name already exists',
        code: 'COLOR_NAME_EXISTS',
      });
      return;
    }

    // Set default display order if not provided
    if (colorData.display_order === undefined) {
      colorData.display_order = await colorService.getNextDisplayOrder();
    }

    const newColor = await colorService.createColor(colorData);

    res.status(201).json({
      success: true,
      message: 'Color created successfully',
      data: {
        color: newColor,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Create color error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create color',
      code: 'CREATE_COLOR_ERROR',
    });
  }
};

/**
 * Update existing color (Admin only)
 * PUT /admin/colors/:id
 */
export const updateColor = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const validation = validateColorId(req.params.id);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: validation.error,
        code: 'INVALID_COLOR_ID',
      });
      return;
    }

    const updateData: UpdateColorRequest = req.body;

    // Check if color exists
    const existingColor = await colorService.getColorById(validation.colorId!);
    if (!existingColor) {
      res.status(404).json({
        success: false,
        message: 'Color not found',
        code: 'COLOR_NOT_FOUND',
      });
      return;
    }

    // Validate hex code format if provided
    if (updateData.hex_code && !validateHexCode(updateData.hex_code)) {
      res.status(400).json({
        success: false,
        message: 'Invalid hex code format. Use #RRGGBB or #RGB format',
        code: 'INVALID_HEX_CODE',
      });
      return;
    }

    // Validate display order if provided
    if (
      updateData.display_order !== undefined &&
      !validateDisplayOrder(updateData.display_order)
    ) {
      res.status(400).json({
        success: false,
        message: 'Display order must be a non-negative integer',
        code: 'INVALID_DISPLAY_ORDER',
      });
      return;
    }

    // Check for name conflicts if name is being updated
    if (updateData.name && updateData.name.trim() !== existingColor.name) {
      const nameExists = await colorService.colorNameExists(
        updateData.name.trim(),
        validation.colorId
      );

      if (nameExists) {
        res.status(409).json({
          success: false,
          message: 'Color with this name already exists',
          code: 'COLOR_NAME_EXISTS',
        });
        return;
      }
    }

    const updatedColor = await colorService.updateColor(
      validation.colorId!,
      updateData
    );

    if (!updatedColor) {
      res.status(500).json({
        success: false,
        message: 'Failed to update color',
        code: 'UPDATE_FAILED',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Color updated successfully',
      data: {
        color: updatedColor,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Update color error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update color',
      code: 'UPDATE_COLOR_ERROR',
    });
  }
};

/**
 * Delete color (Admin only)
 * DELETE /admin/colors/:id
 */
export const deleteColor = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const validation = validateColorId(req.params.id);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: validation.error,
        code: 'INVALID_COLOR_ID',
      });
      return;
    }

    // Check if color exists
    const existingColor = await colorService.getColorById(validation.colorId!);
    if (!existingColor) {
      res.status(404).json({
        success: false,
        message: 'Color not found',
        code: 'COLOR_NOT_FOUND',
      });
      return;
    }

    const deleted = await colorService.deleteColor(validation.colorId!);

    if (!deleted) {
      res.status(500).json({
        success: false,
        message: 'Failed to delete color',
        code: 'DELETE_FAILED',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Color deleted successfully',
      data: {
        deleted_id: validation.colorId,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Delete color error:', error);

    // Handle specific business rule errors
    if (
      error instanceof Error &&
      error.message.includes('associated product variants')
    ) {
      res.status(409).json({
        success: false,
        message:
          'Cannot delete color - it is being used by existing product variants. Deactivate instead.',
        code: 'COLOR_IN_USE',
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to delete color',
      code: 'DELETE_COLOR_ERROR',
    });
  }
};

/**
 * Deactivate color (Admin only)
 * PATCH /admin/colors/:id/deactivate
 */
export const deactivateColor = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const validation = validateColorId(req.params.id);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: validation.error,
        code: 'INVALID_COLOR_ID',
      });
      return;
    }

    const existingColor = await colorService.getColorById(validation.colorId!);
    if (!existingColor) {
      res.status(404).json({
        success: false,
        message: 'Color not found',
        code: 'COLOR_NOT_FOUND',
      });
      return;
    }

    const deactivatedColor = await colorService.deactivateColor(
      validation.colorId!
    );

    if (!deactivatedColor) {
      res.status(500).json({
        success: false,
        message: 'Failed to deactivate color',
        code: 'DEACTIVATION_FAILED',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Color deactivated successfully',
      data: {
        color: deactivatedColor,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Deactivate color error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to deactivate color',
      code: 'DEACTIVATE_COLOR_ERROR',
    });
  }
};

/**
 * Reactivate color (Admin only)
 * PATCH /admin/colors/:id/activate
 */
export const activateColor = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const validation = validateColorId(req.params.id);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: validation.error,
        code: 'INVALID_COLOR_ID',
      });
      return;
    }

    const existingColor = await colorService.getColorById(validation.colorId!);
    if (!existingColor) {
      res.status(404).json({
        success: false,
        message: 'Color not found',
        code: 'COLOR_NOT_FOUND',
      });
      return;
    }

    const activatedColor = await colorService.updateColor(validation.colorId!, {
      is_active: true,
    });

    if (!activatedColor) {
      res.status(500).json({
        success: false,
        message: 'Failed to activate color',
        code: 'ACTIVATION_FAILED',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Color activated successfully',
      data: {
        color: activatedColor,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Activate color error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to activate color',
      code: 'ACTIVATE_COLOR_ERROR',
    });
  }
};
// apps/backend/src/controllers/colorController.ts - Part 4
// ADMIN ANALYTICS & COLOR MANAGEMENT using actual service methods

/**
 * Get color statistics (Admin/Wholesale)
 * GET /admin/colors/:id/stats
 */
export const getColorStats = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const validation = validateColorId(req.params.id);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: validation.error,
        code: 'INVALID_COLOR_ID',
      });
      return;
    }

    const colorStats = await colorService.getColorStats(validation.colorId!);

    res.status(200).json({
      success: true,
      data: {
        color_stats: colorStats,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get color stats error:', error);

    if (error instanceof Error && error.message === 'Color not found') {
      res.status(404).json({
        success: false,
        message: 'Color not found',
        code: 'COLOR_NOT_FOUND',
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to get color statistics',
      code: 'GET_COLOR_STATS_ERROR',
    });
  }
};

/**
 * Reorder colors (Admin only)
 * PUT /admin/colors/reorder
 */
export const reorderColors = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { color_orders }: ColorReorderRequest = req.body;

    if (!Array.isArray(color_orders) || color_orders.length === 0) {
      res.status(400).json({
        success: false,
        message: 'color_orders must be a non-empty array',
        code: 'INVALID_COLOR_ORDERS',
      });
      return;
    }

    // Validate each color order object
    for (const order of color_orders) {
      if (
        !order.id ||
        !Number.isInteger(order.id) ||
        order.id <= 0 ||
        order.display_order === undefined ||
        !validateDisplayOrder(order.display_order)
      ) {
        res.status(400).json({
          success: false,
          message: 'Each color order must have valid id and display_order',
          code: 'INVALID_COLOR_ORDER_FORMAT',
        });
        return;
      }
    }

    // Verify all colors exist before reordering
    for (const order of color_orders) {
      const color = await colorService.getColorById(order.id);
      if (!color) {
        res.status(404).json({
          success: false,
          message: `Color with ID ${order.id} not found`,
          code: 'COLOR_NOT_FOUND',
        });
        return;
      }
    }

    await colorService.reorderColors(color_orders);

    res.status(200).json({
      success: true,
      message: `Successfully reordered ${color_orders.length} colors`,
      data: {
        reordered_count: color_orders.length,
        color_orders,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Reorder colors error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to reorder colors',
      code: 'REORDER_COLORS_ERROR',
    });
  }
};

/**
 * Bulk update colors (Admin only)
 * PUT /admin/colors/bulk-update
 */
export const bulkUpdateColors = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { color_ids, updates }: BulkUpdateColorsRequest = req.body;

    if (!Array.isArray(color_ids) || color_ids.length === 0) {
      res.status(400).json({
        success: false,
        message: 'color_ids array is required',
        code: 'INVALID_COLOR_IDS',
      });
      return;
    }

    if (!updates || typeof updates !== 'object') {
      res.status(400).json({
        success: false,
        message: 'updates object is required',
        code: 'INVALID_UPDATES',
      });
      return;
    }

    // Validate all IDs are numbers
    const invalidIds = color_ids.filter(
      id => typeof id !== 'number' || id <= 0
    );
    if (invalidIds.length > 0) {
      res.status(400).json({
        success: false,
        message: 'All color IDs must be positive numbers',
        code: 'INVALID_ID_FORMAT',
      });
      return;
    }

    // Validate display_order if provided
    if (
      updates.display_order !== undefined &&
      !validateDisplayOrder(updates.display_order)
    ) {
      res.status(400).json({
        success: false,
        message: 'Display order must be a non-negative integer',
        code: 'INVALID_DISPLAY_ORDER',
      });
      return;
    }

    // Verify all colors exist before bulk update
    const results = [];
    const errors = [];

    for (const colorId of color_ids) {
      try {
        const existingColor = await colorService.getColorById(colorId);

        if (!existingColor) {
          errors.push({
            id: colorId,
            error: 'Color not found',
          });
          continue;
        }

        const updatedColor = await colorService.updateColor(colorId, updates);

        if (updatedColor) {
          results.push({
            id: colorId,
            success: true,
            color: updatedColor,
          });
        } else {
          errors.push({
            id: colorId,
            error: 'Update failed',
          });
        }
      } catch (error) {
        errors.push({
          id: colorId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    res.status(200).json({
      success: true,
      message: `Bulk update completed. ${results.length} successful, ${errors.length} failed`,
      data: {
        successful_updates: results,
        failed_updates: errors,
        summary: {
          total_requested: color_ids.length,
          successful: results.length,
          failed: errors.length,
        },
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Bulk update colors error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to perform bulk update',
      code: 'BULK_UPDATE_ERROR',
    });
  }
};

/**
 * Export colors data (Admin only)
 * GET /admin/colors/export
 */
export const exportColors = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { format = 'json', is_active, include_stats } = req.query;

    if (format !== 'csv' && format !== 'json') {
      res.status(400).json({
        success: false,
        message: 'Format must be csv or json',
        code: 'INVALID_FORMAT',
      });
      return;
    }

    const isActiveFilter = parseBoolean(is_active as string);
    const includeStats = parseBoolean(include_stats as string) ?? false;

    let colors;
    if (includeStats) {
      // Get all colors and add stats to each
      const allColors = await colorService.getAllColors(isActiveFilter);
      colors = await Promise.all(
        allColors.map(async color => {
          try {
            const stats = await colorService.getColorStats(color.id);
            return stats; // ColorWithStats includes all Color fields plus stats
          } catch (error) {
            // If stats fail, return color with zero stats
            return {
              ...color,
              usage_count: 0,
              total_stock: 0,
              revenue: 0,
            };
          }
        })
      );
    } else {
      colors = await colorService.getAllColors(isActiveFilter);
    }

    if (format === 'json') {
      res.status(200).json({
        success: true,
        data: {
          colors,
          exported_at: new Date().toISOString(),
          count: colors.length,
          includes_stats: includeStats,
        },
        meta: getUserContext(req),
      });
      return;
    }

    // CSV format
    let csvHeaders: string[];
    let csvRows: any[][];

    if (includeStats) {
      csvHeaders = [
        'ID',
        'Name',
        'Hex Code',
        'Display Order',
        'Active',
        'Usage Count',
        'Total Stock',
        'Revenue',
        'Created At',
      ];

      csvRows = colors.map(color => [
        color.id,
        color.name,
        color.hex_code || '',
        color.display_order,
        color.is_active ? 'Yes' : 'No',
        (color as any).usage_count || 0,
        (color as any).total_stock || 0,
        (color as any).revenue || 0,
        new Date(color.created_at).toISOString(),
      ]);
    } else {
      csvHeaders = [
        'ID',
        'Name',
        'Hex Code',
        'Display Order',
        'Active',
        'Created At',
      ];

      csvRows = colors.map(color => [
        color.id,
        color.name,
        color.hex_code || '',
        color.display_order,
        color.is_active ? 'Yes' : 'No',
        new Date(color.created_at).toISOString(),
      ]);
    }

    const csvContent = [csvHeaders, ...csvRows]
      .map(row =>
        row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="colors-${
        new Date().toISOString().split('T')[0]
      }.csv"`
    );
    res.status(200).send(csvContent);
  } catch (error) {
    console.error('Export colors error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export colors',
      code: 'EXPORT_ERROR',
    });
  }
};

/**
 * Get color analytics overview (Admin/Wholesale)
 * GET /admin/colors/analytics
 */
export const getColorAnalytics = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    // Get all colors with stats for comprehensive analytics
    const allActiveColors = await colorService.getAllColors(true);
    const allInactiveColors = await colorService.getAllColors(false);

    // Get stats for all active colors
    const activeColorsWithStats = await Promise.all(
      allActiveColors.map(async color => {
        try {
          return await colorService.getColorStats(color.id);
        } catch (error) {
          return {
            ...color,
            usage_count: 0,
            total_stock: 0,
            revenue: 0,
          };
        }
      })
    );

    // Calculate analytics
    const totalColors = allActiveColors.length + allInactiveColors.length;
    const totalActiveColors = allActiveColors.length;
    const totalInactiveColors = allInactiveColors.length;

    const totalUsage = activeColorsWithStats.reduce(
      (sum, c) => sum + c.usage_count,
      0
    );
    const totalStock = activeColorsWithStats.reduce(
      (sum, c) => sum + c.total_stock,
      0
    );
    const totalRevenue = activeColorsWithStats.reduce(
      (sum, c) => sum + c.revenue,
      0
    );

    // Top colors by different metrics
    const topByUsage = [...activeColorsWithStats]
      .sort((a, b) => b.usage_count - a.usage_count)
      .slice(0, 5);

    const topByRevenue = [...activeColorsWithStats]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    const topByStock = [...activeColorsWithStats]
      .sort((a, b) => b.total_stock - a.total_stock)
      .slice(0, 5);

    // Least used colors (might need attention)
    const leastUsed = [...activeColorsWithStats]
      .sort((a, b) => a.usage_count - b.usage_count)
      .slice(0, 3);

    res.status(200).json({
      success: true,
      data: {
        overview: {
          total_colors: totalColors,
          active_colors: totalActiveColors,
          inactive_colors: totalInactiveColors,
          activation_rate:
            totalColors > 0 ? (totalActiveColors / totalColors) * 100 : 0,
          total_usage: totalUsage,
          total_stock: totalStock,
          total_revenue: totalRevenue,
          avg_usage_per_color:
            totalActiveColors > 0 ? totalUsage / totalActiveColors : 0,
        },
        top_performers: {
          by_usage: topByUsage.map(c => ({
            id: c.id,
            name: c.name,
            hex_code: c.hex_code,
            usage_count: c.usage_count,
          })),
          by_revenue: topByRevenue.map(c => ({
            id: c.id,
            name: c.name,
            hex_code: c.hex_code,
            revenue: c.revenue,
          })),
          by_stock: topByStock.map(c => ({
            id: c.id,
            name: c.name,
            hex_code: c.hex_code,
            total_stock: c.total_stock,
          })),
        },
        insights: {
          least_used: leastUsed.map(c => ({
            id: c.id,
            name: c.name,
            hex_code: c.hex_code,
            usage_count: c.usage_count,
          })),
          unused_colors: activeColorsWithStats.filter(c => c.usage_count === 0)
            .length,
        },
        analytics_generated_at: new Date().toISOString(),
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get color analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get color analytics',
      code: 'GET_COLOR_ANALYTICS_ERROR',
    });
  }
};
