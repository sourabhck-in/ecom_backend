// apps/backend/src/controllers/baseProductController.ts - Part 1 (CORRECTED)
// FIXED: Using actual service methods and shared types

import { Request, Response } from 'express';
import { baseProductService } from '../services/baseProductService';
import {
  BaseProduct,
  CreateBaseProductRequest,
  UpdateBaseProductRequest,
  BaseProductFilter,
} from '@aus-tourism/shared/src/types/baseProduct';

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
    can_manage_base_products: userRole === 'admin',
    can_view_analytics: userRole === 'wholesale' || userRole === 'admin',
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
 * Helper function to build BaseProductFilter from query parameters
 */
const buildFilterFromQuery = (query: any): BaseProductFilter => {
  return {
    category: query.category || undefined,
    material: query.material || undefined,
    is_active: parseBoolean(query.is_active),
    has_products: parseBoolean(query.has_products),
  };
};
// apps/backend/src/controllers/baseProductController.ts - Part 2 (CORRECTED)
// PUBLIC BROWSING ENDPOINTS using actual service methods

/**
 * Get all base products with filtering
 * GET /base-products
 * Public endpoint with optional authentication
 */
export const getAllBaseProducts = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { search } = req.query;
    let baseProducts: BaseProduct[];

    if (search && typeof search === 'string') {
      // Use actual search method from service
      baseProducts = await baseProductService.searchBaseProducts(search, true);
    } else {
      // Use actual getAllBaseProducts method with filter
      const filter = buildFilterFromQuery(req.query);
      baseProducts = await baseProductService.getAllBaseProducts(filter);
    }

    res.status(200).json({
      success: true,
      data: {
        base_products: baseProducts,
        count: baseProducts.length,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get all base products error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get base products',
      code: 'GET_BASE_PRODUCTS_ERROR',
    });
  }
};

/**
 * Get single base product by ID
 * GET /base-products/:id
 * Public endpoint with optional authentication
 */
export const getBaseProduct = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const baseProductId = parseInt(req.params.id);

    if (isNaN(baseProductId) || baseProductId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid base product ID',
        code: 'INVALID_BASE_PRODUCT_ID',
      });
      return;
    }

    const baseProduct = await baseProductService.getBaseProductById(
      baseProductId
    );

    if (!baseProduct) {
      res.status(404).json({
        success: false,
        message: 'Base product not found',
        code: 'BASE_PRODUCT_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        base_product: baseProduct,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get base product error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get base product',
      code: 'GET_BASE_PRODUCT_ERROR',
    });
  }
};

/**
 * Get base products by category
 * GET /base-products/category/:category
 * Public endpoint
 */
export const getBaseProductsByCategory = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { category } = req.params;
    const { is_active } = req.query;

    const isActiveFilter = parseBoolean(is_active as string) ?? true;

    const baseProducts =
      await baseProductService.getBaseProductsBySpecificCategory(
        category,
        isActiveFilter
      );

    res.status(200).json({
      success: true,
      data: {
        base_products: baseProducts,
        category: category,
        count: baseProducts.length,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get base products by category error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get base products by category',
      code: 'GET_BASE_PRODUCTS_BY_CATEGORY_ERROR',
    });
  }
};

/**
 * Get all unique categories
 * GET /base-products/categories
 * Public endpoint for category browsing
 */
export const getBaseProductCategories = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const categories = await baseProductService.getAllCategories();

    res.status(200).json({
      success: true,
      data: {
        categories,
        total_categories: categories.length,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get base product categories error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get categories',
      code: 'GET_CATEGORIES_ERROR',
    });
  }
};

/**
 * Get all unique materials
 * GET /base-products/materials
 * Public endpoint for material filtering
 */
export const getBaseProductMaterials = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const materials = await baseProductService.getAllMaterials();

    res.status(200).json({
      success: true,
      data: {
        materials,
        total_materials: materials.length,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get base product materials error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get materials',
      code: 'GET_MATERIALS_ERROR',
    });
  }
};
// apps/backend/src/controllers/baseProductController.ts - Part 3 (CORRECTED)
// ADMIN MANAGEMENT ENDPOINTS using actual service methods

/**
 * Create new base product (Admin only)
 * POST /admin/base-products
 */
export const createBaseProduct = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const baseProductData: CreateBaseProductRequest = req.body;

    // Validate required fields
    if (!baseProductData.name?.trim()) {
      res.status(400).json({
        success: false,
        message: 'Base product name is required',
        code: 'NAME_REQUIRED',
      });
      return;
    }

    // Check if base product with same name already exists using actual service method
    const nameExists = await baseProductService.baseProductNameExists(
      baseProductData.name.trim()
    );

    if (nameExists) {
      res.status(409).json({
        success: false,
        message: 'Base product with this name already exists',
        code: 'BASE_PRODUCT_NAME_EXISTS',
      });
      return;
    }

    const newBaseProduct = await baseProductService.createBaseProduct(
      baseProductData
    );

    res.status(201).json({
      success: true,
      message: 'Base product created successfully',
      data: {
        base_product: newBaseProduct,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Create base product error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create base product',
      code: 'CREATE_BASE_PRODUCT_ERROR',
    });
  }
};

/**
 * Update existing base product (Admin only)
 * PUT /admin/base-products/:id
 */
export const updateBaseProduct = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const baseProductId = parseInt(req.params.id);
    const updateData: UpdateBaseProductRequest = req.body;

    if (isNaN(baseProductId) || baseProductId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid base product ID',
        code: 'INVALID_BASE_PRODUCT_ID',
      });
      return;
    }

    // Check if base product exists
    const existingBaseProduct = await baseProductService.getBaseProductById(
      baseProductId
    );
    if (!existingBaseProduct) {
      res.status(404).json({
        success: false,
        message: 'Base product not found',
        code: 'BASE_PRODUCT_NOT_FOUND',
      });
      return;
    }

    // If updating name, check for conflicts using actual service method
    if (
      updateData.name &&
      updateData.name.trim() !== existingBaseProduct.name
    ) {
      const nameExists = await baseProductService.baseProductNameExists(
        updateData.name.trim(),
        baseProductId
      );

      if (nameExists) {
        res.status(409).json({
          success: false,
          message: 'Base product with this name already exists',
          code: 'BASE_PRODUCT_NAME_EXISTS',
        });
        return;
      }
    }

    const updatedBaseProduct = await baseProductService.updateBaseProduct(
      baseProductId,
      updateData
    );

    if (!updatedBaseProduct) {
      res.status(500).json({
        success: false,
        message: 'Failed to update base product',
        code: 'UPDATE_FAILED',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Base product updated successfully',
      data: {
        base_product: updatedBaseProduct,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Update base product error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update base product',
      code: 'UPDATE_BASE_PRODUCT_ERROR',
    });
  }
};

/**
 * Delete base product (Admin only)
 * DELETE /admin/base-products/:id
 */
export const deleteBaseProduct = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const baseProductId = parseInt(req.params.id);

    if (isNaN(baseProductId) || baseProductId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid base product ID',
        code: 'INVALID_BASE_PRODUCT_ID',
      });
      return;
    }

    // Check if base product exists
    const existingBaseProduct = await baseProductService.getBaseProductById(
      baseProductId
    );
    if (!existingBaseProduct) {
      res.status(404).json({
        success: false,
        message: 'Base product not found',
        code: 'BASE_PRODUCT_NOT_FOUND',
      });
      return;
    }

    // Use actual service method for deletion
    const deleted = await baseProductService.deleteBaseProduct(baseProductId);

    if (!deleted) {
      res.status(500).json({
        success: false,
        message: 'Failed to delete base product',
        code: 'DELETE_FAILED',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Base product deleted successfully',
      data: {
        deleted_id: baseProductId,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Delete base product error:', error);

    // Handle potential foreign key constraint errors
    if (error instanceof Error && error.message.includes('foreign key')) {
      res.status(409).json({
        success: false,
        message:
          'Cannot delete base product - it is being used by existing products',
        code: 'BASE_PRODUCT_IN_USE',
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to delete base product',
      code: 'DELETE_BASE_PRODUCT_ERROR',
    });
  }
};

/**
 * Deactivate base product (Admin only) - Using actual service method
 * PATCH /admin/base-products/:id/deactivate
 */
export const deactivateBaseProduct = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const baseProductId = parseInt(req.params.id);

    if (isNaN(baseProductId) || baseProductId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid base product ID',
        code: 'INVALID_BASE_PRODUCT_ID',
      });
      return;
    }

    const existingBaseProduct = await baseProductService.getBaseProductById(
      baseProductId
    );
    if (!existingBaseProduct) {
      res.status(404).json({
        success: false,
        message: 'Base product not found',
        code: 'BASE_PRODUCT_NOT_FOUND',
      });
      return;
    }

    // Use actual service method for deactivation
    const deactivatedBaseProduct =
      await baseProductService.deactivateBaseProduct(baseProductId);

    if (!deactivatedBaseProduct) {
      res.status(500).json({
        success: false,
        message: 'Failed to deactivate base product',
        code: 'DEACTIVATION_FAILED',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Base product deactivated successfully',
      data: {
        base_product: deactivatedBaseProduct,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Deactivate base product error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to deactivate base product',
      code: 'DEACTIVATE_BASE_PRODUCT_ERROR',
    });
  }
};
// apps/backend/src/controllers/baseProductController.ts - Part 4 (CORRECTED)
// ADMIN ANALYTICS & ENHANCED FEATURES using actual service methods

/**
 * Get specific base product statistics (Admin)
 * GET /admin/base-products/:id/stats
 */
export const getSpecificBaseProductStats = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const baseProductId = parseInt(req.params.id);

    if (isNaN(baseProductId) || baseProductId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid base product ID',
        code: 'INVALID_BASE_PRODUCT_ID',
      });
      return;
    }

    // Check if base product exists
    const baseProduct = await baseProductService.getBaseProductById(
      baseProductId
    );
    if (!baseProduct) {
      res.status(404).json({
        success: false,
        message: 'Base product not found',
        code: 'BASE_PRODUCT_NOT_FOUND',
      });
      return;
    }

    // Get detailed stats for this specific base product
    const stats = await baseProductService.getBaseProductStats(baseProductId);
    const withStats = await baseProductService.getBaseProductWithStats(
      baseProductId
    );

    res.status(200).json({
      success: true,
      data: {
        base_product: baseProduct,
        stats: stats,
        detailed_stats: withStats
          ? {
              popular_colors: withStats.popular_colors,
            }
          : null,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get specific base product stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get base product statistics',
      code: 'GET_SPECIFIC_BASE_PRODUCT_STATS_ERROR',
    });
  }
};

/**
 * Get system-wide base product statistics (Admin/Wholesale)
 * GET /admin/base-products/stats
 */
export const getBaseProductStats = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    // Use actual service method for system-wide stats
    const systemStats = await baseProductService.getSystemStats();

    // Get category breakdown using actual service method
    const categorizedBaseProducts =
      await baseProductService.getBaseProductsByCategory();
    const categoryStats = Object.entries(categorizedBaseProducts).map(
      ([category, products]) => ({
        category,
        count: products.length,
        percentage:
          systemStats.total_base_products > 0
            ? (products.length / systemStats.total_base_products) * 100
            : 0,
      })
    );

    // Get all categories and materials for additional stats
    const allCategories = await baseProductService.getAllCategories();
    const allMaterials = await baseProductService.getAllMaterials();

    res.status(200).json({
      success: true,
      data: {
        overview: systemStats,
        category_distribution: categoryStats,
        available_categories: allCategories,
        available_materials: allMaterials,
        stats_generated_at: new Date().toISOString(),
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get base product stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get base product statistics',
      code: 'GET_STATS_ERROR',
    });
  }
};

/**
 * Get base products grouped by category (Admin/Wholesale)
 * GET /admin/base-products/by-category
 */
export const getBaseProductsGroupedByCategory = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    // Use actual service method
    const groupedBaseProducts =
      await baseProductService.getBaseProductsByCategory();

    res.status(200).json({
      success: true,
      data: {
        grouped_base_products: groupedBaseProducts,
        total_categories: Object.keys(groupedBaseProducts).length,
        total_base_products: Object.values(groupedBaseProducts).reduce(
          (sum, products) => sum + products.length,
          0
        ),
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get grouped base products error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get base products grouped by category',
      code: 'GET_GROUPED_BASE_PRODUCTS_ERROR',
    });
  }
};

/**
 * Get products that use a specific base product (Admin)
 * GET /admin/base-products/:id/products
 */
export const getBaseProductProducts = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const baseProductId = parseInt(req.params.id);

    if (isNaN(baseProductId) || baseProductId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid base product ID',
        code: 'INVALID_BASE_PRODUCT_ID',
      });
      return;
    }

    // Check if base product exists
    const baseProduct = await baseProductService.getBaseProductById(
      baseProductId
    );
    if (!baseProduct) {
      res.status(404).json({
        success: false,
        message: 'Base product not found',
        code: 'BASE_PRODUCT_NOT_FOUND',
      });
      return;
    }

    // Use actual service method to get products using this base product
    const products = await baseProductService.getBaseProductProducts(
      baseProductId
    );

    res.status(200).json({
      success: true,
      data: {
        base_product: baseProduct,
        products: products,
        total_products: products.length,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Get base product products error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get base product products',
      code: 'GET_BASE_PRODUCT_PRODUCTS_ERROR',
    });
  }
};

/**
 * Search base products (Public/Admin)
 * GET /base-products/search OR GET /admin/base-products/search
 */
export const searchBaseProducts = async (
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

    // Use actual service method for search
    const baseProducts = await baseProductService.searchBaseProducts(
      q.trim(),
      isActiveFilter
    );

    res.status(200).json({
      success: true,
      data: {
        base_products: baseProducts,
        search_query: q.trim(),
        count: baseProducts.length,
      },
      meta: getUserContext(req),
    });
  } catch (error) {
    console.error('Search base products error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search base products',
      code: 'SEARCH_BASE_PRODUCTS_ERROR',
    });
  }
};

/**
 * Export base products data (Admin only)
 * GET /admin/base-products/export
 */
export const exportBaseProducts = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { format = 'json', is_active } = req.query;

    if (format !== 'csv' && format !== 'json') {
      res.status(400).json({
        success: false,
        message: 'Format must be csv or json',
        code: 'INVALID_FORMAT',
      });
      return;
    }

    const isActiveFilter = parseBoolean(is_active as string);
    const filter: BaseProductFilter = { is_active: isActiveFilter };

    const baseProducts = await baseProductService.getAllBaseProducts(filter);

    if (format === 'json') {
      res.status(200).json({
        success: true,
        data: {
          base_products: baseProducts,
          exported_at: new Date().toISOString(),
          count: baseProducts.length,
          filter_applied: filter,
        },
        meta: getUserContext(req),
      });
      return;
    }

    // CSV format
    const csvHeaders = [
      'ID',
      'Name',
      'Description',
      'Category',
      'Material',
      'Dimensions',
      'Weight (grams)',
      'Active',
      'Created At',
      'Updated At',
    ];

    const csvRows = baseProducts.map(bp => [
      bp.id,
      bp.name,
      bp.description || '',
      bp.category || '',
      bp.material || '',
      bp.dimensions || '',
      bp.weight_grams || '',
      bp.is_active ? 'Yes' : 'No',
      new Date(bp.created_at).toISOString(),
      new Date(bp.updated_at).toISOString(),
    ]);

    const csvContent = [csvHeaders, ...csvRows]
      .map(row =>
        row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="base-products-${
        new Date().toISOString().split('T')[0]
      }.csv"`
    );
    res.status(200).send(csvContent);
  } catch (error) {
    console.error('Export base products error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to export base products',
      code: 'EXPORT_ERROR',
    });
  }
};
