// apps/backend/src/controllers/designController.ts - Part 1
// COMPLETE: Database-first consistency + RBAC integration

import { Request, Response } from 'express';
import { designService } from '../services/designService';
import {
  Design,
  CreateDesignRequest,
  UpdateDesignRequest,
  DesignWithStats,
} from '@aus-tourism/shared/src/types/design';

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
    can_manage_designs: userRole === 'admin',
    can_view_analytics: userRole === 'wholesale' || userRole === 'admin',
    can_create_products: userRole === 'admin',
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
 * Helper function to parse tags from query parameter
 */
const parseTags = (
  tags: string | string[] | undefined
): string[] | undefined => {
  if (!tags) return undefined;

  if (Array.isArray(tags)) {
    return tags.filter(tag => typeof tag === 'string' && tag.trim().length > 0);
  }

  if (typeof tags === 'string') {
    // Handle comma-separated tags
    return tags
      .split(',')
      .map(tag => tag.trim())
      .filter(tag => tag.length > 0);
  }

  return undefined;
};

/**
 * Helper function to validate design ID parameter
 */
const validateDesignId = (
  id: string
): { isValid: boolean; designId?: number; error?: string } => {
  const designId = parseInt(id);

  if (isNaN(designId) || designId <= 0) {
    return {
      isValid: false,
      error: 'Invalid design ID',
    };
  }

  return {
    isValid: true,
    designId,
  };
};
// apps/backend/src/controllers/designController.ts - Part 2
// PUBLIC BROWSING ENDPOINTS using actual service methods

/**
 * Get all designs with filtering and search
 * GET /designs
 * Public endpoint with optional authentication for enhanced features
 */
export const getDesigns = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { search, tags, is_active } = req.query;
    let designs: Design[];

    // Parse parameters
    const isActiveFilter = parseBoolean(is_active as string);
    const tagArray = parseTags(tags as string | string[]);

    // Use appropriate service method based on query parameters
    if (search && typeof search === 'string') {
      designs = await designService.searchDesigns(
        search.trim(),
        isActiveFilter ?? true // Default to active for public search
      );
    } else if (tagArray && tagArray.length > 0) {
      designs = await designService.getDesignsByTags(
        tagArray,
        isActiveFilter ?? true // Default to active for public browsing
      );
    } else {
      designs = await designService.getAllDesigns(isActiveFilter);
    }

    res.status(200).json({
      success: true,
      data: {
        designs,
        count: designs.length,
        filters_applied: {
          search: (search as string) || null,
          tags: tagArray || null,
          is_active: isActiveFilter,
        },
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get designs error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get designs',
      code: 'GET_DESIGNS_ERROR',
    });
  }
};

/**
 * Get single design by ID
 * GET /designs/:id
 * Public endpoint with optional authentication
 */
export const getDesign = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const validation = validateDesignId(req.params.id);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: validation.error,
        code: 'INVALID_DESIGN_ID',
      });
      return;
    }

    const design = await designService.getDesignById(validation.designId!);

    if (!design) {
      res.status(404).json({
        success: false,
        message: 'Design not found',
        code: 'DESIGN_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        design,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get design error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get design',
      code: 'GET_DESIGN_ERROR',
    });
  }
};

/**
 * Get products using a specific design
 * GET /designs/:id/products
 * Public endpoint with optional authentication
 */
export const getDesignProducts = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const validation = validateDesignId(req.params.id);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: validation.error,
        code: 'INVALID_DESIGN_ID',
      });
      return;
    }

    // Verify design exists
    const design = await designService.getDesignById(validation.designId!);
    if (!design) {
      res.status(404).json({
        success: false,
        message: 'Design not found',
        code: 'DESIGN_NOT_FOUND',
      });
      return;
    }

    const products = await designService.getDesignProducts(
      validation.designId!
    );

    res.status(200).json({
      success: true,
      data: {
        design,
        products,
        total_products: products.length,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get design products error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get design products',
      code: 'GET_DESIGN_PRODUCTS_ERROR',
    });
  }
};

/**
 * Get all available design tags
 * GET /designs/tags
 * Public endpoint for tag browsing
 */
export const getDesignTags = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const tags = await designService.getAllDesignTags();

    res.status(200).json({
      success: true,
      data: {
        tags,
        total_tags: tags.length,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get design tags error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get design tags',
      code: 'GET_DESIGN_TAGS_ERROR',
    });
  }
};

/**
 * Get popular designs (with product statistics)
 * GET /designs/popular
 * Public endpoint showing designs by usage
 */
export const getPopularDesigns = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { limit } = req.query;
    const limitNum = limit ? Math.min(parseInt(limit as string) || 10, 50) : 10;

    // Get all active designs and calculate popularity
    const allDesigns = await designService.getAllDesigns(true);

    // Get design stats for each design and sort by popularity
    const designsWithStats = await Promise.all(
      allDesigns.map(async design => {
        const stats = await designService.getDesignStats(design.id);
        return {
          ...design,
          product_count: stats.product_count,
          total_variants: stats.total_variants,
          total_stock: stats.total_stock,
          revenue: stats.revenue,
        };
      })
    );

    // Sort by product count and limit
    const topDesigns = designsWithStats
      .sort((a, b) => b.product_count - a.product_count)
      .slice(0, limitNum);

    res.status(200).json({
      success: true,
      data: {
        popular_designs: topDesigns,
        count: topDesigns.length,
        limit_applied: limitNum,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get popular designs error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get popular designs',
      code: 'GET_POPULAR_DESIGNS_ERROR',
    });
  }
};

/**
 * Search designs (alternative endpoint)
 * GET /designs/search
 * Public endpoint for design search
 */
export const searchDesigns = async (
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
    const designs = await designService.searchDesigns(q.trim(), isActiveFilter);

    res.status(200).json({
      success: true,
      data: {
        designs,
        search_query: q.trim(),
        count: designs.length,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Search designs error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search designs',
      code: 'SEARCH_DESIGNS_ERROR',
    });
  }
};
// apps/backend/src/controllers/designController.ts - Part 3
// ADMIN MANAGEMENT ENDPOINTS (requireAuth + requireAdmin)

/**
 * Create new design (Admin only)
 * POST /admin/designs
 */
export const createDesign = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const designData: CreateDesignRequest = req.body;

    // Validate required fields
    if (!designData.name?.trim()) {
      res.status(400).json({
        success: false,
        message: 'Design name is required',
        code: 'NAME_REQUIRED',
      });
      return;
    }

    // Use service validation method for comprehensive checks
    const validation = await designService.validateDesignData(designData);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        code: 'VALIDATION_ERROR',
        errors: validation.errors,
      });
      return;
    }

    const newDesign = await designService.createDesign(designData);

    res.status(201).json({
      success: true,
      message: 'Design created successfully',
      data: {
        design: newDesign,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Create design error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create design',
      code: 'CREATE_DESIGN_ERROR',
    });
  }
};

/**
 * Update existing design (Admin only)
 * PUT /admin/designs/:id
 */
export const updateDesign = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const validation = validateDesignId(req.params.id);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: validation.error,
        code: 'INVALID_DESIGN_ID',
      });
      return;
    }

    const updateData: UpdateDesignRequest = req.body;

    // Check if design exists
    const existingDesign = await designService.getDesignById(
      validation.designId!
    );
    if (!existingDesign) {
      res.status(404).json({
        success: false,
        message: 'Design not found',
        code: 'DESIGN_NOT_FOUND',
      });
      return;
    }

    // Use service validation method for comprehensive checks
    const validationResult = await designService.validateDesignData(
      updateData,
      validation.designId
    );
    if (!validationResult.isValid) {
      res.status(400).json({
        success: false,
        message: 'Validation failed',
        code: 'VALIDATION_ERROR',
        errors: validationResult.errors,
      });
      return;
    }

    const updatedDesign = await designService.updateDesign(
      validation.designId!,
      updateData
    );

    if (!updatedDesign) {
      res.status(500).json({
        success: false,
        message: 'Failed to update design',
        code: 'UPDATE_FAILED',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Design updated successfully',
      data: {
        design: updatedDesign,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Update design error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update design',
      code: 'UPDATE_DESIGN_ERROR',
    });
  }
};

/**
 * Delete design (Admin only)
 * DELETE /admin/designs/:id
 */
export const deleteDesign = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const validation = validateDesignId(req.params.id);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: validation.error,
        code: 'INVALID_DESIGN_ID',
      });
      return;
    }

    // Check if design exists
    const existingDesign = await designService.getDesignById(
      validation.designId!
    );
    if (!existingDesign) {
      res.status(404).json({
        success: false,
        message: 'Design not found',
        code: 'DESIGN_NOT_FOUND',
      });
      return;
    }

    const deleted = await designService.deleteDesign(validation.designId!);

    if (!deleted) {
      res.status(500).json({
        success: false,
        message: 'Failed to delete design',
        code: 'DELETE_FAILED',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Design deleted successfully',
      data: {
        deleted_id: validation.designId,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Delete design error:', error);

    // Handle specific business rule errors
    if (
      error instanceof Error &&
      error.message.includes('associated products')
    ) {
      res.status(409).json({
        success: false,
        message:
          'Cannot delete design - it is being used by existing products. Deactivate instead.',
        code: 'DESIGN_IN_USE',
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to delete design',
      code: 'DELETE_DESIGN_ERROR',
    });
  }
};

/**
 * Deactivate design (Admin only)
 * PATCH /admin/designs/:id/deactivate
 */
export const deactivateDesign = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const validation = validateDesignId(req.params.id);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: validation.error,
        code: 'INVALID_DESIGN_ID',
      });
      return;
    }

    const existingDesign = await designService.getDesignById(
      validation.designId!
    );
    if (!existingDesign) {
      res.status(404).json({
        success: false,
        message: 'Design not found',
        code: 'DESIGN_NOT_FOUND',
      });
      return;
    }

    const deactivatedDesign = await designService.deactivateDesign(
      validation.designId!
    );

    if (!deactivatedDesign) {
      res.status(500).json({
        success: false,
        message: 'Failed to deactivate design',
        code: 'DEACTIVATION_FAILED',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Design deactivated successfully',
      data: {
        design: deactivatedDesign,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Deactivate design error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to deactivate design',
      code: 'DEACTIVATE_DESIGN_ERROR',
    });
  }
};

/**
 * Reactivate design (Admin only)
 * PATCH /admin/designs/:id/activate
 */
export const activateDesign = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const validation = validateDesignId(req.params.id);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: validation.error,
        code: 'INVALID_DESIGN_ID',
      });
      return;
    }

    const existingDesign = await designService.getDesignById(
      validation.designId!
    );
    if (!existingDesign) {
      res.status(404).json({
        success: false,
        message: 'Design not found',
        code: 'DESIGN_NOT_FOUND',
      });
      return;
    }

    const activatedDesign = await designService.updateDesign(
      validation.designId!,
      { is_active: true }
    );

    if (!activatedDesign) {
      res.status(500).json({
        success: false,
        message: 'Failed to activate design',
        code: 'ACTIVATION_FAILED',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Design activated successfully',
      data: {
        design: activatedDesign,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Activate design error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to activate design',
      code: 'ACTIVATE_DESIGN_ERROR',
    });
  }
};
// apps/backend/src/controllers/designController.ts - Part 4
// ADMIN ANALYTICS & ADVANCED FEATURES using actual service methods

/**
 * Get specific design statistics (Admin/Wholesale)
 * GET /admin/designs/:id/stats
 */
export const getDesignStats = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const validation = validateDesignId(req.params.id);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: validation.error,
        code: 'INVALID_DESIGN_ID',
      });
      return;
    }

    // Check if design exists
    const design = await designService.getDesignById(validation.designId!);
    if (!design) {
      res.status(404).json({
        success: false,
        message: 'Design not found',
        code: 'DESIGN_NOT_FOUND',
      });
      return;
    }

    // Get comprehensive stats using actual service methods
    const basicStats = await designService.getDesignStats(validation.designId!);
    const detailedStats = await designService.getDesignWithStats(
      validation.designId!
    );
    const designColors = await designService.getDesignColors(
      validation.designId!
    );

    res.status(200).json({
      success: true,
      data: {
        design,
        basic_stats: basicStats,
        detailed_stats: detailedStats
          ? {
              popular_base_products: detailedStats.popular_base_products,
              popular_colors: detailedStats.popular_colors,
            }
          : null,
        color_usage: designColors,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get design stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get design statistics',
      code: 'GET_DESIGN_STATS_ERROR',
    });
  }
};

/**
 * Get colors used with a specific design (Admin/Wholesale)
 * GET /admin/designs/:id/colors
 */
export const getDesignColors = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const validation = validateDesignId(req.params.id);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: validation.error,
        code: 'INVALID_DESIGN_ID',
      });
      return;
    }

    // Check if design exists
    const design = await designService.getDesignById(validation.designId!);
    if (!design) {
      res.status(404).json({
        success: false,
        message: 'Design not found',
        code: 'DESIGN_NOT_FOUND',
      });
      return;
    }

    const colors = await designService.getDesignColors(validation.designId!);

    res.status(200).json({
      success: true,
      data: {
        design,
        colors,
        total_colors: colors.length,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get design colors error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get design colors',
      code: 'GET_DESIGN_COLORS_ERROR',
    });
  }
};

/**
 * Get all designs with enhanced statistics (Admin)
 * GET /admin/designs/with-stats
 */
export const getDesignsWithStats = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { is_active, sort_by, sort_order } = req.query;

    const isActiveFilter = parseBoolean(is_active as string);
    const allDesigns = await designService.getAllDesigns(isActiveFilter);

    // Get stats for each design
    const designsWithStats = await Promise.all(
      allDesigns.map(async design => {
        const stats = await designService.getDesignStats(design.id);
        return {
          ...design,
          product_count: stats.product_count,
          total_variants: stats.total_variants,
          total_stock: stats.total_stock,
          revenue: stats.revenue,
        };
      })
    );

    // Apply sorting
    let sortedDesigns = [...designsWithStats];
    const sortField = (sort_by as string) || 'product_count';
    const sortDirection = (sort_order as string) || 'desc';

    sortedDesigns.sort((a, b) => {
      let aValue: number;
      let bValue: number;

      switch (sortField) {
        case 'product_count':
          aValue = a.product_count;
          bValue = b.product_count;
          break;
        case 'total_variants':
          aValue = a.total_variants;
          bValue = b.total_variants;
          break;
        case 'total_stock':
          aValue = a.total_stock;
          bValue = b.total_stock;
          break;
        case 'revenue':
          aValue = a.revenue;
          bValue = b.revenue;
          break;
        case 'name':
          return sortDirection === 'asc'
            ? a.name.localeCompare(b.name)
            : b.name.localeCompare(a.name);
        default:
          aValue = a.product_count;
          bValue = b.product_count;
      }

      return sortDirection === 'asc' ? aValue - bValue : bValue - aValue;
    });

    res.status(200).json({
      success: true,
      data: {
        designs: sortedDesigns,
        count: sortedDesigns.length,
        sorting: {
          sort_by: sortField,
          sort_order: sortDirection,
        },
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get designs with stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get designs with statistics',
      code: 'GET_DESIGNS_WITH_STATS_ERROR',
    });
  }
};

/**
 * Export designs data (Admin only)
 * GET /admin/designs/export
 */
export const exportDesigns = async (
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

    let designs;
    if (includeStats) {
      // Get all designs and add stats to each
      const allDesigns = await designService.getAllDesigns(isActiveFilter);
      designs = await Promise.all(
        allDesigns.map(async design => {
          const stats = await designService.getDesignStats(design.id);
          return {
            ...design,
            product_count: stats.product_count,
            total_variants: stats.total_variants,
            total_stock: stats.total_stock,
            revenue: stats.revenue,
          };
        })
      );
    } else {
      designs = await designService.getAllDesigns(isActiveFilter);
    }

    if (format === 'json') {
      res.status(200).json({
        success: true,
        data: {
          designs,
          exported_at: new Date().toISOString(),
          count: designs.length,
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
        'Description',
        'Image URL',
        'Tags',
        'Active',
        'Product Count',
        'Total Variants',
        'Total Stock',
        'Revenue',
        'Created At',
        'Updated At',
      ];

      csvRows = designs.map(design => [
        design.id,
        design.name,
        design.description || '',
        design.image_url || '',
        (design.tags || []).join('; '),
        design.is_active ? 'Yes' : 'No',
        (design as any).product_count || 0,
        (design as any).total_variants || 0,
        (design as any).total_stock || 0,
        (design as any).revenue || 0,
        new Date(design.created_at).toISOString(),
        new Date(design.updated_at).toISOString(),
      ]);
    } else {
      csvHeaders = [
        'ID',
        'Name',
        'Description',
        'Image URL',
        'Tags',
        'Active',
        'Created At',
        'Updated At',
      ];

      csvRows = designs.map(design => [
        design.id,
        design.name,
        design.description || '',
        design.image_url || '',
        (design.tags || []).join('; '),
        design.is_active ? 'Yes' : 'No',
        new Date(design.created_at).toISOString(),
        new Date(design.updated_at).toISOString(),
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
      `attachment; filename="designs-${
        new Date().toISOString().split('T')[0]
      }.csv"`
    );
    res.status(200).send(csvContent);
  } catch (error) {
    console.error('Export designs error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export designs',
      code: 'EXPORT_ERROR',
    });
  }
};

/**
 * Get design analytics overview (Admin/Wholesale)
 * GET /admin/designs/analytics
 */
export const getDesignAnalytics = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    // Get all designs with stats for comprehensive analytics
    const allActiveDesigns = await designService.getAllDesigns(true);
    const allInactiveDesigns = await designService.getAllDesigns(false);

    // Get stats for all designs
    const activeDesignsWithStats = await Promise.all(
      allActiveDesigns.map(async design => {
        const stats = await designService.getDesignStats(design.id);
        return { ...design, ...stats };
      })
    );

    const inactiveDesignsWithStats = await Promise.all(
      allInactiveDesigns.map(async design => {
        const stats = await designService.getDesignStats(design.id);
        return { ...design, ...stats };
      })
    );

    const allDesignsWithStats = [
      ...activeDesignsWithStats,
      ...inactiveDesignsWithStats,
    ];

    // Calculate analytics
    const totalDesigns = allDesignsWithStats.length;
    const totalActiveDesigns = activeDesignsWithStats.length;
    const totalInactiveDesigns = inactiveDesignsWithStats.length;

    const totalProducts = allDesignsWithStats.reduce(
      (sum, d) => sum + d.product_count,
      0
    );
    const totalVariants = allDesignsWithStats.reduce(
      (sum, d) => sum + d.total_variants,
      0
    );
    const totalStock = allDesignsWithStats.reduce(
      (sum, d) => sum + d.total_stock,
      0
    );
    const totalRevenue = allDesignsWithStats.reduce(
      (sum, d) => sum + d.revenue,
      0
    );

    // Top designs by different metrics
    const topByProducts = [...activeDesignsWithStats]
      .sort((a, b) => b.product_count - a.product_count)
      .slice(0, 5);

    const topByRevenue = [...activeDesignsWithStats]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    const topByStock = [...activeDesignsWithStats]
      .sort((a, b) => b.total_stock - a.total_stock)
      .slice(0, 5);

    // Get all tags for tag analytics
    const allTags = await designService.getAllDesignTags();

    res.status(200).json({
      success: true,
      data: {
        overview: {
          total_designs: totalDesigns,
          active_designs: totalActiveDesigns,
          inactive_designs: totalInactiveDesigns,
          activation_rate:
            totalDesigns > 0 ? (totalActiveDesigns / totalDesigns) * 100 : 0,
          total_products: totalProducts,
          total_variants: totalVariants,
          total_stock: totalStock,
          total_revenue: totalRevenue,
          avg_products_per_design:
            totalActiveDesigns > 0 ? totalProducts / totalActiveDesigns : 0,
        },
        top_performers: {
          by_products: topByProducts.map(d => ({
            id: d.id,
            name: d.name,
            product_count: d.product_count,
          })),
          by_revenue: topByRevenue.map(d => ({
            id: d.id,
            name: d.name,
            revenue: d.revenue,
          })),
          by_stock: topByStock.map(d => ({
            id: d.id,
            name: d.name,
            total_stock: d.total_stock,
          })),
        },
        tag_analytics: {
          total_unique_tags: allTags.length,
          popular_tags: allTags.slice(0, 10), // Top 10 tags
        },
        analytics_generated_at: new Date().toISOString(),
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get design analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get design analytics',
      code: 'GET_DESIGN_ANALYTICS_ERROR',
    });
  }
};
