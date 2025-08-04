// apps/backend/src/controllers/productVariantController.ts

import { Request, Response } from 'express';
import { productVariantService } from '../services/productVariantService';
import {
  CreateProductVariantRequest,
  UpdateProductVariantRequest,
  BulkUpdateVariantsRequest,
  BulkStockUpdateRequest,
} from '@aus-tourism/shared/src/types/productVariant';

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
 * Get variant by ID with full details
 * GET /api/variants/:id
 */
export const getVariant = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const variantId = parseInt(id);

    if (isNaN(variantId) || variantId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid variant ID',
        code: 'INVALID_VARIANT_ID',
      });
      return;
    }

    const variant = await productVariantService.getVariantById(variantId);

    if (!variant) {
      res.status(404).json({
        success: false,
        message: 'Product variant not found',
        code: 'VARIANT_NOT_FOUND',
      });
      return;
    }

    res.json({
      success: true,
      data: variant,
    });
  } catch (error) {
    console.error('Error fetching variant:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch product variant',
      code: 'VARIANT_FETCH_ERROR',
    });
  }
};

/**
 * Get all variants for a product
 * GET /api/products/:id/variants
 */
export const getProductVariants = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const productId = parseInt(id);

    if (isNaN(productId) || productId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid product ID',
        code: 'INVALID_PRODUCT_ID',
      });
      return;
    }

    const variants = await productVariantService.getVariantsByProduct(
      productId
    );

    res.json({
      success: true,
      data: variants,
      total: variants.length,
      meta: {
        product_id: productId,
      },
    });
  } catch (error) {
    console.error('Error fetching product variants:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch product variants',
      code: 'PRODUCT_VARIANTS_ERROR',
    });
  }
};

/**
 * Calculate user-specific price for a variant
 * GET /api/variants/:id/price
 */
export const getVariantPrice = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const variantId = parseInt(id);

    if (isNaN(variantId) || variantId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid variant ID',
        code: 'INVALID_VARIANT_ID',
      });
      return;
    }

    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required to view pricing',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const userRole =
      req.user.role_name === 'wholesale' ? 'wholesale' : 'customer';
    const userPrice = await productVariantService.calculateUserPrice(
      variantId,
      userRole
    );

    res.json({
      success: true,
      data: {
        variant_id: variantId,
        user_price: userPrice,
        user_role: req.user.role_name,
        pricing_tier: userRole,
        currency: 'AUD',
      },
    });
  } catch (error) {
    console.error('Error calculating variant price:', error);

    if (error instanceof Error && error.message.includes('Variant not found')) {
      res.status(404).json({
        success: false,
        message: 'Product variant not found',
        code: 'VARIANT_NOT_FOUND',
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to calculate variant price',
      code: 'VARIANT_PRICE_ERROR',
    });
  }
};

/**
 * Get variants by price range
 * GET /api/variants/price-range
 */
export const getVariantsByPriceRange = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { min_price, max_price, limit = '20' } = req.query;

    const minPrice = min_price ? parseFloat(min_price as string) : 0;
    const maxPrice = max_price ? parseFloat(max_price as string) : 1000000;
    const limitNum = Math.min(parseInt(limit as string), 100);

    if (isNaN(minPrice) || minPrice < 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid minimum price',
        code: 'INVALID_MIN_PRICE',
      });
      return;
    }

    if (isNaN(maxPrice) || maxPrice < 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid maximum price',
        code: 'INVALID_MAX_PRICE',
      });
      return;
    }

    if (minPrice > maxPrice) {
      res.status(400).json({
        success: false,
        message: 'Minimum price cannot be greater than maximum price',
        code: 'INVALID_PRICE_RANGE',
      });
      return;
    }

    if (isNaN(limitNum) || limitNum <= 0) {
      res.status(400).json({
        success: false,
        message: 'Limit must be a positive integer',
        code: 'INVALID_LIMIT',
      });
      return;
    }

    const userRole =
      req.user?.role_name === 'wholesale' ? 'wholesale' : 'customer';
    const variants = await productVariantService.getVariantsByPriceRange(
      minPrice,
      maxPrice,
      userRole
    );

    // Apply limit
    const limitedVariants = variants.slice(0, limitNum);

    res.json({
      success: true,
      data: limitedVariants,
      total: limitedVariants.length,
      meta: {
        price_range: { min: minPrice, max: maxPrice },
        user_role: req.user?.role_name || 'guest',
        pricing_tier: userRole,
        total_available: variants.length,
      },
    });
  } catch (error) {
    console.error('Error fetching variants by price range:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch variants by price range',
      code: 'PRICE_RANGE_ERROR',
    });
  }
};

/**
 * Search variants with filters
 * GET /api/variants/search
 */
export const searchVariants = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const {
      q,
      design_id,
      base_product_id,
      color_id,
      min_price,
      max_price,
      in_stock_only = 'false',
      limit = '20',
      offset = '0',
    } = req.query;

    const filters = {
      searchTerm: q as string | undefined,
      designId: design_id ? parseInt(design_id as string) : undefined,
      baseProductId: base_product_id
        ? parseInt(base_product_id as string)
        : undefined,
      colorId: color_id ? parseInt(color_id as string) : undefined,
      minPrice: min_price ? parseFloat(min_price as string) : undefined,
      maxPrice: max_price ? parseFloat(max_price as string) : undefined,
      inStockOnly: in_stock_only === 'true',
      userRole:
        req.user?.role_name === 'wholesale'
          ? ('wholesale' as const)
          : ('customer' as const),
      limit: Math.min(parseInt(limit as string), 100),
      offset: parseInt(offset as string),
    };

    // Validate numeric parameters
    if (filters.limit && (isNaN(filters.limit) || filters.limit <= 0)) {
      res.status(400).json({
        success: false,
        message: 'Limit must be a positive integer',
        code: 'INVALID_LIMIT',
      });
      return;
    }

    if (filters.offset && (isNaN(filters.offset) || filters.offset < 0)) {
      res.status(400).json({
        success: false,
        message: 'Offset must be a non-negative integer',
        code: 'INVALID_OFFSET',
      });
      return;
    }

    const result = await productVariantService.searchVariants(filters);

    res.json({
      success: true,
      data: result,
      meta: {
        search_filters: filters,
        user_role: req.user?.role_name || 'guest',
        pricing_tier: filters.userRole,
      },
    });
  } catch (error) {
    console.error('Error searching variants:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search variants',
      code: 'VARIANT_SEARCH_ERROR',
    });
  }
};

// =============================================================================
// ADMIN ENDPOINTS (require admin role)
// =============================================================================

/**
 * Create new product variant
 * POST /api/products/:id/variants
 */
export const createVariant = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user || req.user.role_name !== 'admin') {
      res.status(403).json({
        success: false,
        message: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
      });
      return;
    }

    const { id } = req.params;
    const productId = parseInt(id);

    if (isNaN(productId) || productId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid product ID',
        code: 'INVALID_PRODUCT_ID',
      });
      return;
    }

    const variantData: CreateProductVariantRequest = {
      ...req.body,
      product_id: productId,
    };

    // Validate required fields
    if (
      !variantData.color_id ||
      !Number.isInteger(variantData.color_id) ||
      variantData.color_id <= 0
    ) {
      res.status(400).json({
        success: false,
        message: 'Valid color ID is required',
        code: 'INVALID_COLOR_ID',
      });
      return;
    }

    if (!variantData.wholesale_price || variantData.wholesale_price <= 0) {
      res.status(400).json({
        success: false,
        message: 'Valid wholesale price is required',
        code: 'INVALID_WHOLESALE_PRICE',
      });
      return;
    }

    const variant = await productVariantService.createVariant(variantData);

    res.status(201).json({
      success: true,
      message: 'Product variant created successfully',
      data: variant,
      meta: {
        created_by: req.user.email,
        product_id: productId,
      },
    });
  } catch (error) {
    console.error('Error creating variant:', error);

    if (error instanceof Error && error.message.includes('already exists')) {
      res.status(400).json({
        success: false,
        message:
          'Variant already exists for this product and color combination',
        code: 'VARIANT_ALREADY_EXISTS',
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to create product variant',
      code: 'VARIANT_CREATE_ERROR',
    });
  }
};

/**
 * Update existing variant
 * PUT /api/variants/:id
 */
export const updateVariant = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user || req.user.role_name !== 'admin') {
      res.status(403).json({
        success: false,
        message: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
      });
      return;
    }

    const { id } = req.params;
    const variantId = parseInt(id);
    const updateData: UpdateProductVariantRequest = req.body;

    if (isNaN(variantId) || variantId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid variant ID',
        code: 'INVALID_VARIANT_ID',
      });
      return;
    }

    // Validate wholesale price if provided
    if (
      updateData.wholesale_price !== undefined &&
      updateData.wholesale_price <= 0
    ) {
      res.status(400).json({
        success: false,
        message: 'Wholesale price must be greater than 0',
        code: 'INVALID_WHOLESALE_PRICE',
      });
      return;
    }

    // Validate stock quantity if provided
    if (
      updateData.stock_quantity !== undefined &&
      updateData.stock_quantity < 0
    ) {
      res.status(400).json({
        success: false,
        message: 'Stock quantity cannot be negative',
        code: 'INVALID_STOCK_QUANTITY',
      });
      return;
    }

    const variant = await productVariantService.updateVariant(
      variantId,
      updateData
    );

    if (!variant) {
      res.status(404).json({
        success: false,
        message: 'Product variant not found',
        code: 'VARIANT_NOT_FOUND',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Product variant updated successfully',
      data: variant,
      meta: {
        updated_by: req.user.email,
      },
    });
  } catch (error) {
    console.error('Error updating variant:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update product variant',
      code: 'VARIANT_UPDATE_ERROR',
    });
  }
};

/**
 * Delete variant
 * DELETE /api/variants/:id
 */
export const deleteVariant = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user || req.user.role_name !== 'admin') {
      res.status(403).json({
        success: false,
        message: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
      });
      return;
    }

    const { id } = req.params;
    const variantId = parseInt(id);

    if (isNaN(variantId) || variantId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid variant ID',
        code: 'INVALID_VARIANT_ID',
      });
      return;
    }

    const success = await productVariantService.deleteVariant(variantId);

    if (!success) {
      res.status(404).json({
        success: false,
        message: 'Product variant not found',
        code: 'VARIANT_NOT_FOUND',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Product variant deleted successfully',
      meta: {
        deleted_by: req.user.email,
      },
    });
  } catch (error) {
    console.error('Error deleting variant:', error);

    if (
      error instanceof Error &&
      error.message.includes('in carts or orders')
    ) {
      res.status(400).json({
        success: false,
        message:
          'Cannot delete variant that is in carts or orders. Deactivate instead.',
        code: 'VARIANT_IN_USE',
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to delete product variant',
      code: 'VARIANT_DELETE_ERROR',
    });
  }
};

/**
 * Deactivate variant (soft delete)
 * PATCH /api/variants/:id/deactivate
 */
export const deactivateVariant = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user || req.user.role_name !== 'admin') {
      res.status(403).json({
        success: false,
        message: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
      });
      return;
    }

    const { id } = req.params;
    const variantId = parseInt(id);

    if (isNaN(variantId) || variantId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid variant ID',
        code: 'INVALID_VARIANT_ID',
      });
      return;
    }

    const variant = await productVariantService.deactivateVariant(variantId);

    if (!variant) {
      res.status(404).json({
        success: false,
        message: 'Product variant not found',
        code: 'VARIANT_NOT_FOUND',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Product variant deactivated successfully',
      data: variant,
      meta: {
        deactivated_by: req.user.email,
      },
    });
  } catch (error) {
    console.error('Error deactivating variant:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to deactivate product variant',
      code: 'VARIANT_DEACTIVATE_ERROR',
    });
  }
};

/**
 * Update stock for single variant
 * POST /api/variants/:id/stock
 */
export const updateVariantStock = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user || req.user.role_name !== 'admin') {
      res.status(403).json({
        success: false,
        message: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
      });
      return;
    }

    const { id } = req.params;
    const { quantity, operation = 'set' } = req.body;

    const variantId = parseInt(id);
    if (isNaN(variantId) || variantId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid variant ID',
        code: 'INVALID_VARIANT_ID',
      });
      return;
    }

    if (!Number.isInteger(quantity) || quantity < 0) {
      res.status(400).json({
        success: false,
        message: 'Valid quantity is required (non-negative integer)',
        code: 'INVALID_QUANTITY',
      });
      return;
    }

    const validOperations = ['set', 'add', 'subtract'];
    if (!validOperations.includes(operation)) {
      res.status(400).json({
        success: false,
        message: `Invalid operation. Valid operations are: ${validOperations.join(
          ', '
        )}`,
        code: 'INVALID_OPERATION',
      });
      return;
    }

    await productVariantService.updateStock(variantId, quantity, operation);

    res.json({
      success: true,
      message: `Stock ${operation} operation completed successfully`,
      meta: {
        updated_by: req.user.email,
        operation,
        quantity,
      },
    });
  } catch (error) {
    console.error('Error updating variant stock:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update variant stock',
      code: 'STOCK_UPDATE_ERROR',
    });
  }
};

/**
 * Bulk update variants
 * PATCH /api/variants/bulk
 */
export const bulkUpdateVariants = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user || req.user.role_name !== 'admin') {
      res.status(403).json({
        success: false,
        message: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
      });
      return;
    }

    const bulkData: BulkUpdateVariantsRequest = req.body;

    if (
      !Array.isArray(bulkData.variant_ids) ||
      bulkData.variant_ids.length === 0
    ) {
      res.status(400).json({
        success: false,
        message: 'variant_ids must be a non-empty array',
        code: 'INVALID_VARIANT_IDS',
      });
      return;
    }

    if (!bulkData.updates || Object.keys(bulkData.updates).length === 0) {
      res.status(400).json({
        success: false,
        message: 'updates object is required',
        code: 'UPDATES_REQUIRED',
      });
      return;
    }

    await productVariantService.bulkUpdateVariants(bulkData);

    res.json({
      success: true,
      message: `Successfully updated ${bulkData.variant_ids.length} variants`,
      meta: {
        updated_by: req.user.email,
        updated_count: bulkData.variant_ids.length,
      },
    });
  } catch (error) {
    console.error('Error bulk updating variants:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to bulk update variants',
      code: 'VARIANT_BULK_UPDATE_ERROR',
    });
  }
};

/**
 * Bulk stock updates
 * PATCH /api/variants/stock/bulk
 */
export const bulkUpdateStock = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user || req.user.role_name !== 'admin') {
      res.status(403).json({
        success: false,
        message: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
      });
      return;
    }

    const stockUpdates: BulkStockUpdateRequest = req.body;

    if (
      !Array.isArray(stockUpdates.updates) ||
      stockUpdates.updates.length === 0
    ) {
      res.status(400).json({
        success: false,
        message: 'updates array is required and cannot be empty',
        code: 'INVALID_UPDATES_ARRAY',
      });
      return;
    }

    // Validate each update
    for (const update of stockUpdates.updates) {
      if (!Number.isInteger(update.variant_id) || update.variant_id <= 0) {
        res.status(400).json({
          success: false,
          message: 'All variant IDs must be valid positive integers',
          code: 'INVALID_VARIANT_ID',
        });
        return;
      }

      if (
        !Number.isInteger(update.stock_quantity) ||
        update.stock_quantity < 0
      ) {
        res.status(400).json({
          success: false,
          message: 'All stock quantities must be non-negative integers',
          code: 'INVALID_STOCK_QUANTITY',
        });
        return;
      }

      const validOperations = ['set', 'add', 'subtract'];
      if (!validOperations.includes(update.operation)) {
        res.status(400).json({
          success: false,
          message: `All operations must be one of: ${validOperations.join(
            ', '
          )}`,
          code: 'INVALID_OPERATION',
        });
        return;
      }
    }

    await productVariantService.bulkUpdateStock(stockUpdates);

    res.json({
      success: true,
      message: `Successfully updated stock for ${stockUpdates.updates.length} variants`,
      meta: {
        updated_by: req.user.email,
        updated_count: stockUpdates.updates.length,
      },
    });
  } catch (error) {
    console.error('Error bulk updating stock:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to bulk update stock',
      code: 'STOCK_BULK_UPDATE_ERROR',
    });
  }
};

/**
 * Get low stock variants
 * GET /api/variants/admin/low-stock
 */
export const getLowStockVariants = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user || req.user.role_name !== 'admin') {
      res.status(403).json({
        success: false,
        message: 'Admin access required',
        code: 'ADMIN_ACCESS_REQUIRED',
      });
      return;
    }

    const lowStockVariants = await productVariantService.getLowStockVariants();

    res.json({
      success: true,
      data: lowStockVariants,
      total: lowStockVariants.length,
      meta: {
        admin_user: req.user.email,
        alert_level: 'low_stock',
        requires_attention: lowStockVariants.length > 0,
      },
    });
  } catch (error) {
    console.error('Error fetching low stock variants:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch low stock variants',
      code: 'LOW_STOCK_VARIANTS_ERROR',
    });
  }
};
