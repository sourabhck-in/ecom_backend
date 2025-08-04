// apps/backend/src/controllers/productController.ts - Part 1
// COMPLETE: Enhanced role-based pricing + database-first consistency

import { Request, Response } from 'express';
import { productService } from '../services/productService';
import { productVariantService } from '../services/productVariantService';
import {
  ProductSearchRequest,
  CreateProductRequest,
} from '@aus-tourism/shared/src/types/product';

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

// Helper function to determine user pricing context
const getUserPricingContext = (req: AuthenticatedRequest) => {
  const userRole = req.user?.role_name;
  const isAuthenticated = !!req.user;

  // Determine pricing tier
  let pricingTier: 'customer' | 'wholesale' = 'customer';
  if (userRole === 'wholesale' || userRole === 'admin') {
    pricingTier = 'wholesale';
  }

  return {
    user_authenticated: isAuthenticated,
    user_role: userRole || 'guest',
    pricing_tier: pricingTier,
    can_view_wholesale: userRole === 'wholesale' || userRole === 'admin',
    can_manage_products: userRole === 'admin',
  };
};

// Helper function to validate numeric parameters
const validateNumericParam = (
  value: string | undefined,
  paramName: string,
  min: number = 0
): { isValid: boolean; error?: string; value?: number } => {
  if (!value) return { isValid: true };

  const num = parseFloat(value);
  if (isNaN(num) || num < min) {
    return {
      isValid: false,
      error: `${paramName} must be a number >= ${min}`,
    };
  }

  return { isValid: true, value: num };
};

// Helper function to build search parameters with validation
const buildSearchParams = (
  query: any
): { params?: ProductSearchRequest; error?: string } => {
  // Validate page
  const pageValidation = validateNumericParam(query.page, 'Page', 1);
  if (!pageValidation.isValid) {
    return { error: pageValidation.error };
  }

  // Validate limit
  const limitValidation = validateNumericParam(query.limit, 'Limit', 1);
  if (!limitValidation.isValid) {
    return { error: limitValidation.error };
  }

  // Validate price range
  const minPriceValidation = validateNumericParam(
    query.min_price,
    'Minimum price'
  );
  if (!minPriceValidation.isValid) {
    return { error: minPriceValidation.error };
  }

  const maxPriceValidation = validateNumericParam(
    query.max_price,
    'Maximum price'
  );
  if (!maxPriceValidation.isValid) {
    return { error: maxPriceValidation.error };
  }

  // Check price range logic
  if (
    minPriceValidation.value &&
    maxPriceValidation.value &&
    minPriceValidation.value > maxPriceValidation.value
  ) {
    return { error: 'Minimum price cannot be greater than maximum price' };
  }

  const searchParams: ProductSearchRequest = {
    q: query.q as string | undefined,
    design_id: query.design_id
      ? parseInt(query.design_id as string)
      : undefined,
    base_product_id: query.base_product_id
      ? parseInt(query.base_product_id as string)
      : undefined,
    color_id: query.color_id ? parseInt(query.color_id as string) : undefined,
    is_standalone: query.is_standalone
      ? query.is_standalone === 'true'
      : undefined,
    is_featured: query.is_featured ? query.is_featured === 'true' : undefined,
    tags: query.tags
      ? Array.isArray(query.tags)
        ? (query.tags as string[])
        : [query.tags as string]
      : undefined,
    min_price: minPriceValidation.value,
    max_price: maxPriceValidation.value,
    in_stock_only: query.in_stock_only === 'true',
    page: pageValidation.value || 1,
    limit: limitValidation.value ? Math.min(limitValidation.value, 100) : 20,
    sort_by:
      (query.sort_by as 'name' | 'created_at' | 'price' | 'popularity') ||
      'name',
    sort_order: (query.sort_order as 'asc' | 'desc') || 'asc',
  };

  return { params: searchParams };
};

// Helper function to apply consistent role-based pricing to products
const applyRolePricingToProducts = async (
  products: any[],
  pricingTier: 'customer' | 'wholesale'
) => {
  return Promise.all(
    products.map(async product => {
      const variantsForUser = await productVariantService.getVariantsForUser(
        product.id,
        pricingTier
      );

      return {
        ...product,
        variants: variantsForUser.map(variant => ({
          id: variant.id,
          color: variant.color, // Full Color interface
          user_price: variant.user_price,
          original_price: variant.original_price,
          discount_applied: variant.discount_applied,
          discount_pct: variant.discount_pct,
          sale_pct: variant.sale_pct,
          stock_quantity: variant.stock_quantity,
          is_available: variant.is_available,
          sku: variant.sku,
        })),
      };
    })
  );
};
// apps/backend/src/controllers/productController.ts - Part 2: Public Endpoints

/**
 * Search products with advanced filtering + ENHANCED role-based pricing
 * GET /api/products/search
 */
export const searchProducts = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    // Build and validate search parameters
    const { params: searchParams, error } = buildSearchParams(req.query);

    if (error) {
      res.status(400).json({
        success: false,
        message: error,
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    // Get user pricing context
    const pricingContext = getUserPricingContext(req);

    // Get results with role-based pricing
    const result = await productService.getProductsForUser(
      searchParams!,
      pricingContext.pricing_tier
    );

    res.json({
      success: true,
      data: result,
      meta: {
        ...pricingContext,
        search_params: searchParams,
        total_results: result.total,
        page_info: {
          current_page: result.page,
          total_pages: result.total_pages,
          per_page: result.limit,
        },
      },
    });
  } catch (error) {
    console.error('Error in searchProducts:', error);
    res.status(500).json({
      success: false,
      message: 'Product search failed',
      code: 'PRODUCT_SEARCH_ERROR',
    });
  }
};

/**
 * Get all products with basic filtering + ENHANCED meta response
 * GET /api/products
 */
export const getProducts = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const {
      page = '1',
      limit = '20',
      is_active = 'true',
      is_featured,
      is_standalone,
      sort_by = 'name',
      sort_order = 'asc',
    } = req.query;

    // Build search parameters
    const searchParams: ProductSearchRequest = {
      page: parseInt(page as string),
      limit: Math.min(parseInt(limit as string), 100),
      is_featured: is_featured ? is_featured === 'true' : undefined,
      is_standalone: is_standalone ? is_standalone === 'true' : undefined,
      sort_by:
        (sort_by as 'name' | 'created_at' | 'price' | 'popularity') || 'name',
      sort_order: (sort_order as 'asc' | 'desc') || 'asc',
    };

    // Get user pricing context
    const pricingContext = getUserPricingContext(req);

    // Get results with role-based pricing
    const result = await productService.getProductsForUser(
      searchParams,
      pricingContext.pricing_tier
    );

    res.json({
      success: true,
      data: result,
      meta: {
        ...pricingContext,
        total_results: result.total,
        page_info: {
          current_page: result.page,
          total_pages: result.total_pages,
          per_page: result.limit,
        },
      },
    });
  } catch (error) {
    console.error('Error in getProducts:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch products',
      code: 'PRODUCTS_FETCH_ERROR',
    });
  }
};

/**
 * Get single product with full details + ENHANCED role-based pricing
 * GET /api/products/:id
 */
export const getProduct = async (
  req: AuthenticatedRequest,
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

    const productWithVariants = await productService.getProductWithVariants(
      productId
    );

    if (!productWithVariants) {
      res.status(404).json({
        success: false,
        message: 'Product not found',
        code: 'PRODUCT_NOT_FOUND',
      });
      return;
    }

    // Get user pricing context
    const pricingContext = getUserPricingContext(req);

    // ENHANCED: Use productVariantService for proper role-based pricing
    const variantsForUser = await productVariantService.getVariantsForUser(
      productId,
      pricingContext.pricing_tier
    );

    // Build response with enhanced variant data
    const enhancedVariants = variantsForUser.map(variant => ({
      id: variant.id,
      color: variant.color, // Full Color interface from productVariantService
      user_price: variant.user_price,
      original_price: variant.original_price,
      discount_applied: variant.discount_applied,
      discount_pct: variant.discount_pct,
      sale_pct: variant.sale_pct,
      stock_quantity: variant.stock_quantity,
      is_available: variant.is_available,
      sku: variant.sku,
      // Include wholesale pricing for transparency (if user can view it)
      ...(pricingContext.can_view_wholesale && {
        wholesale_price: variant.wholesale_price,
        customer_price: variant.customer_price,
      }),
    }));

    const response = {
      ...productWithVariants,
      variants: enhancedVariants,
    };

    res.json({
      success: true,
      data: response,
      meta: {
        ...pricingContext,
        variants_count: enhancedVariants.length,
        has_stock: enhancedVariants.some(v => v.is_available),
        price_range:
          enhancedVariants.length > 0
            ? {
                min: Math.min(...enhancedVariants.map(v => v.user_price)),
                max: Math.max(...enhancedVariants.map(v => v.user_price)),
              }
            : { min: 0, max: 0 },
        discounts_available: enhancedVariants.some(v => v.discount_applied > 0),
      },
    });
  } catch (error) {
    console.error('Error in getProduct:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch product',
      code: 'PRODUCT_FETCH_ERROR',
    });
  }
};

/**
 * Get featured products + ENHANCED role-based pricing
 * GET /api/products/featured
 */
export const getFeaturedProducts = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { limit = '12' } = req.query;
    const limitNum = Math.min(parseInt(limit as string), 50);

    if (isNaN(limitNum) || limitNum <= 0) {
      res.status(400).json({
        success: false,
        message: 'Limit must be a positive integer',
        code: 'INVALID_LIMIT',
      });
      return;
    }

    // Get user pricing context
    const pricingContext = getUserPricingContext(req);

    // Use the enhanced search method for consistency
    const result = await productService.getProductsForUser(
      {
        is_featured: true,
        limit: limitNum,
        sort_by: 'created_at',
        sort_order: 'desc',
      },
      pricingContext.pricing_tier
    );

    res.json({
      success: true,
      data: result.products,
      total: result.products.length,
      meta: {
        ...pricingContext,
        endpoint: 'featured_products',
        selection_criteria: 'is_featured=true',
      },
    });
  } catch (error) {
    console.error('Error in getFeaturedProducts:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch featured products',
      code: 'FEATURED_PRODUCTS_ERROR',
    });
  }
};

/**
 * Get products by category (base product category) + ENHANCED
 * GET /api/products/category/:category
 */
export const getProductsByCategory = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { category } = req.params;
    const { limit = '20' } = req.query;
    const limitNum = Math.min(parseInt(limit as string), 100);

    if (!category || typeof category !== 'string') {
      res.status(400).json({
        success: false,
        message: 'Category is required',
        code: 'CATEGORY_REQUIRED',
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

    // Get user pricing context
    const pricingContext = getUserPricingContext(req);

    const products = await productService.getProductsByCategory(
      category,
      limitNum
    );

    // Apply role-based pricing using productVariantService for consistency
    const productsWithRolePricing = await applyRolePricingToProducts(
      products,
      pricingContext.pricing_tier
    );

    res.json({
      success: true,
      data: productsWithRolePricing,
      total: productsWithRolePricing.length,
      meta: {
        ...pricingContext,
        category,
        endpoint: 'category_products',
      },
    });
  } catch (error) {
    console.error('Error in getProductsByCategory:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch products by category',
      code: 'CATEGORY_PRODUCTS_ERROR',
    });
  }
};

/**
 * Get products by design + ENHANCED
 * GET /api/products/design/:designId
 */
export const getProductsByDesign = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { designId } = req.params;
    const { limit = '20' } = req.query;
    const designIdNum = parseInt(designId);
    const limitNum = Math.min(parseInt(limit as string), 100);

    if (isNaN(designIdNum) || designIdNum <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid design ID',
        code: 'INVALID_DESIGN_ID',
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

    // Get user pricing context
    const pricingContext = getUserPricingContext(req);

    // Use search method for consistency
    const result = await productService.getProductsForUser(
      {
        design_id: designIdNum,
        limit: limitNum,
        sort_by: 'name',
        sort_order: 'asc',
      },
      pricingContext.pricing_tier
    );

    res.json({
      success: true,
      data: result.products,
      total: result.products.length,
      meta: {
        ...pricingContext,
        design_id: designIdNum,
        endpoint: 'design_products',
      },
    });
  } catch (error) {
    console.error('Error in getProductsByDesign:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch products by design',
      code: 'DESIGN_PRODUCTS_ERROR',
    });
  }
};
// apps/backend/src/controllers/productController.ts - Part 3: More Public Endpoints

/**
 * Get related products + ENHANCED
 * GET /api/products/:id/related
 */
export const getRelatedProducts = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const { limit = '8' } = req.query;
    const productId = parseInt(id);
    const limitNum = Math.min(parseInt(limit as string), 20);

    if (isNaN(productId) || productId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid product ID',
        code: 'INVALID_PRODUCT_ID',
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

    // Get user pricing context
    const pricingContext = getUserPricingContext(req);

    const relatedProducts = await productService.getRelatedProducts(
      productId,
      limitNum
    );

    // Apply role-based pricing using productVariantService for consistency
    const relatedWithRolePricing = await applyRolePricingToProducts(
      relatedProducts,
      pricingContext.pricing_tier
    );

    res.json({
      success: true,
      data: relatedWithRolePricing,
      total: relatedWithRolePricing.length,
      meta: {
        ...pricingContext,
        source_product_id: productId,
        endpoint: 'related_products',
        relationship: 'same_design_or_base_product',
      },
    });
  } catch (error) {
    console.error('Error in getRelatedProducts:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch related products',
      code: 'RELATED_PRODUCTS_ERROR',
    });
  }
};

/**
 * Get popular products + ENHANCED
 * GET /api/products/popular
 */
export const getPopularProducts = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { limit = '10' } = req.query;
    const limitNum = Math.min(parseInt(limit as string), 50);

    if (isNaN(limitNum) || limitNum <= 0) {
      res.status(400).json({
        success: false,
        message: 'Limit must be a positive integer',
        code: 'INVALID_LIMIT',
      });
      return;
    }

    // Get user pricing context
    const pricingContext = getUserPricingContext(req);

    const products = await productService.getPopularProducts(limitNum);

    // Apply role-based pricing using productVariantService for consistency
    const productsWithRolePricing = await applyRolePricingToProducts(
      products,
      pricingContext.pricing_tier
    );

    res.json({
      success: true,
      data: productsWithRolePricing,
      total: productsWithRolePricing.length,
      meta: {
        ...pricingContext,
        endpoint: 'popular_products',
        based_on: 'order_history_and_stock_movement',
      },
    });
  } catch (error) {
    console.error('Error in getPopularProducts:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch popular products',
      code: 'POPULAR_PRODUCTS_ERROR',
    });
  }
};

/**
 * Get recent products + ENHANCED
 * GET /api/products/recent
 */
export const getRecentProducts = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { limit = '12' } = req.query;
    const limitNum = Math.min(parseInt(limit as string), 50);

    if (isNaN(limitNum) || limitNum <= 0) {
      res.status(400).json({
        success: false,
        message: 'Limit must be a positive integer',
        code: 'INVALID_LIMIT',
      });
      return;
    }

    // Get user pricing context
    const pricingContext = getUserPricingContext(req);

    // Use search method for consistency
    const result = await productService.getProductsForUser(
      {
        limit: limitNum,
        sort_by: 'created_at',
        sort_order: 'desc',
      },
      pricingContext.pricing_tier
    );

    res.json({
      success: true,
      data: result.products,
      total: result.products.length,
      meta: {
        ...pricingContext,
        endpoint: 'recent_products',
        sorted_by: 'created_at_desc',
      },
    });
  } catch (error) {
    console.error('Error in getRecentProducts:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch recent products',
      code: 'RECENT_PRODUCTS_ERROR',
    });
  }
};

/**
 * Search products by tags + ENHANCED
 * GET /api/products/tags/:tags
 */
export const searchProductsByTags = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { tags } = req.params;
    const { limit = '20' } = req.query;
    const limitNum = Math.min(parseInt(limit as string), 100);

    if (!tags || typeof tags !== 'string') {
      res.status(400).json({
        success: false,
        message: 'Tags parameter is required',
        code: 'TAGS_REQUIRED',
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

    // Parse comma-separated tags
    const tagArray = tags
      .split(',')
      .map(tag => tag.trim())
      .filter(tag => tag.length > 0);

    if (tagArray.length === 0) {
      res.status(400).json({
        success: false,
        message: 'At least one valid tag is required',
        code: 'NO_VALID_TAGS',
      });
      return;
    }

    // Get user pricing context
    const pricingContext = getUserPricingContext(req);

    // Use search method for consistency
    const result = await productService.getProductsForUser(
      {
        tags: tagArray,
        limit: limitNum,
        sort_by: 'name',
        sort_order: 'asc',
      },
      pricingContext.pricing_tier
    );

    res.json({
      success: true,
      data: result.products,
      total: result.products.length,
      meta: {
        ...pricingContext,
        tags: tagArray,
        endpoint: 'tag_search',
      },
    });
  } catch (error) {
    console.error('Error in searchProductsByTags:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search products by tags',
      code: 'TAG_SEARCH_ERROR',
    });
  }
};

/**
 * Get product variant pricing for user (specific endpoint for pricing calculations)
 * GET /api/products/:id/pricing
 */
export const getProductPricing = async (
  req: AuthenticatedRequest,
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

    // Get user pricing context
    const pricingContext = getUserPricingContext(req);

    // Get variants with user-specific pricing
    const variantsForUser = await productVariantService.getVariantsForUser(
      productId,
      pricingContext.pricing_tier
    );

    if (variantsForUser.length === 0) {
      res.status(404).json({
        success: false,
        message: 'Product not found or has no variants',
        code: 'PRODUCT_NOT_FOUND',
      });
      return;
    }

    // Calculate pricing summary
    const pricingSummary = {
      user_price_range: {
        min: Math.min(...variantsForUser.map(v => v.user_price)),
        max: Math.max(...variantsForUser.map(v => v.user_price)),
      },
      original_price_range: {
        min: Math.min(...variantsForUser.map(v => v.original_price)),
        max: Math.max(...variantsForUser.map(v => v.original_price)),
      },
      discounts_available: variantsForUser.some(v => v.discount_applied > 0),
      max_discount: Math.max(...variantsForUser.map(v => v.discount_applied)),
      variants_count: variantsForUser.length,
      in_stock_variants: variantsForUser.filter(v => v.is_available).length,
    };

    const response = {
      product_id: productId,
      pricing_summary: pricingSummary,
      variants: variantsForUser.map(variant => ({
        id: variant.id,
        color: variant.color,
        user_price: variant.user_price,
        original_price: variant.original_price,
        discount_applied: variant.discount_applied,
        is_available: variant.is_available,
        stock_quantity: variant.stock_quantity,
        sku: variant.sku,
        // Include wholesale pricing for transparency (if user can view it)
        ...(pricingContext.can_view_wholesale && {
          wholesale_price: variant.wholesale_price,
          customer_price: variant.customer_price,
        }),
      })),
    };

    res.json({
      success: true,
      data: response,
      meta: {
        ...pricingContext,
        endpoint: 'product_pricing',
        calculated_at: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Error in getProductPricing:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch product pricing',
      code: 'PRODUCT_PRICING_ERROR',
    });
  }
};

/**
 * Get product availability (stock levels across variants)
 * GET /api/products/:id/availability
 */
export const getProductAvailability = async (
  req: AuthenticatedRequest,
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

    // Get variants with color info
    const variants = await productVariantService.getVariantsByProduct(
      productId
    );

    if (variants.length === 0) {
      res.status(404).json({
        success: false,
        message: 'Product not found or has no variants',
        code: 'PRODUCT_NOT_FOUND',
      });
      return;
    }

    // Calculate availability summary
    const availabilitySummary = {
      total_variants: variants.length,
      in_stock_variants: variants.filter(v => v.stock_quantity > 0).length,
      out_of_stock_variants: variants.filter(v => v.stock_quantity === 0)
        .length,
      low_stock_variants: variants.filter(
        v => v.stock_quantity > 0 && v.stock_quantity <= v.low_stock_threshold
      ).length,
      total_stock: variants.reduce((sum, v) => sum + v.stock_quantity, 0),
      is_available: variants.some(v => v.stock_quantity > 0),
    };

    const response = {
      product_id: productId,
      availability_summary: availabilitySummary,
      variants: variants.map(variant => ({
        id: variant.id,
        color: variant.color,
        stock_quantity: variant.stock_quantity,
        low_stock_threshold: variant.low_stock_threshold,
        is_available: variant.stock_quantity > 0,
        is_low_stock:
          variant.stock_quantity > 0 &&
          variant.stock_quantity <= variant.low_stock_threshold,
        inventory_reserved: variant.inventory_reserved,
        available_for_purchase: Math.max(
          0,
          variant.stock_quantity - variant.inventory_reserved
        ),
        sku: variant.sku,
      })),
    };

    res.json({
      success: true,
      data: response,
      meta: {
        user_authenticated: !!req.user,
        user_role: req.user?.role_name || 'guest',
        endpoint: 'product_availability',
        checked_at: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Error in getProductAvailability:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch product availability',
      code: 'PRODUCT_AVAILABILITY_ERROR',
    });
  }
};

/**
 * Quick product lookup (minimal data for autocomplete/search suggestions)
 * GET /api/products/quick-search
 */
export const quickProductSearch = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const { q, limit = '10' } = req.query;
    const limitNum = Math.min(parseInt(limit as string), 20);

    if (!q || typeof q !== 'string' || q.trim().length < 2) {
      res.status(400).json({
        success: false,
        message: 'Search query must be at least 2 characters',
        code: 'INVALID_SEARCH_QUERY',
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

    // Use basic search for quick results
    const result = await productService.searchProducts({
      q: q.trim(),
      limit: limitNum,
      sort_by: 'name',
      sort_order: 'asc',
    });

    // Return minimal data for quick lookup
    const quickResults = result.products.map(product => ({
      id: product.id,
      name: product.name,
      is_standalone_product: product.is_standalone_product,
      design: product.design?.name || null,
      base_product: product.base_product?.name || 'Unknown',
      variants_count: product.variants?.length || 0,
      min_price:
        product.variants && product.variants.length > 0
          ? Math.min(...product.variants.map(v => v.user_price))
          : 0,
      is_featured: product.is_featured,
      tags: product.tags?.slice(0, 3) || [], // Limit tags for quick response
    }));

    res.json({
      success: true,
      data: quickResults,
      total: result.total,
      meta: {
        user_authenticated: !!req.user,
        user_role: req.user?.role_name || 'guest',
        endpoint: 'quick_search',
        query: q.trim(),
        response_type: 'minimal',
      },
    });
  } catch (error) {
    console.error('Error in quickProductSearch:', error);
    res.status(500).json({
      success: false,
      message: 'Quick search failed',
      code: 'QUICK_SEARCH_ERROR',
    });
  }
};

// apps/backend/src/controllers/productController.ts - Part 4: Admin Endpoints

// =============================================================================
// ADMIN ENDPOINTS (require admin role) - ENHANCED with better validation
// =============================================================================

/**
 * Create new product + ENHANCED validation
 * POST /api/products
 */
export const createProduct = async (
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

    const productData: CreateProductRequest = req.body;

    // Enhanced validation
    const validation = await productService.validateProductData(productData);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        message: 'Product validation failed',
        code: 'PRODUCT_VALIDATION_ERROR',
        errors: validation.errors,
      });
      return;
    }

    const product = await productService.createProduct(productData);

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: product,
      meta: {
        created_by: req.user.email,
        variants_created: productData.variants.length,
        product_type: productData.is_standalone_product
          ? 'standalone'
          : 'design_combo',
        admin_action: 'create_product',
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Error in createProduct:', error);

    if (error instanceof Error) {
      // Handle specific business rule errors
      if (
        error.message.includes('Design not found') ||
        error.message.includes('Base product not found') ||
        (error.message.includes('Color') && error.message.includes('not found'))
      ) {
        res.status(400).json({
          success: false,
          message: error.message,
          code: 'VALIDATION_ERROR',
        });
        return;
      }
    }

    res.status(500).json({
      success: false,
      message: 'Failed to create product',
      code: 'PRODUCT_CREATE_ERROR',
    });
  }
};

/**
 * Update product + ENHANCED validation
 * PUT /api/products/:id
 */
export const updateProduct = async (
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
    const updateData = req.body;

    if (isNaN(productId) || productId <= 0) {
      res.status(400).json({
        success: false,
        message: 'Invalid product ID',
        code: 'INVALID_PRODUCT_ID',
      });
      return;
    }

    const product = await productService.updateProduct(productId, updateData);

    if (!product) {
      res.status(404).json({
        success: false,
        message: 'Product not found',
        code: 'PRODUCT_NOT_FOUND',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Product updated successfully',
      data: product,
      meta: {
        updated_by: req.user.email,
        updated_fields: Object.keys(updateData),
        admin_action: 'update_product',
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Error in updateProduct:', error);

    if (error instanceof Error) {
      // Handle specific business rule errors
      if (
        error.message.includes('Standalone products cannot have a design') ||
        error.message.includes('Non-standalone products must have a design')
      ) {
        res.status(400).json({
          success: false,
          message: error.message,
          code: 'BUSINESS_RULE_VIOLATION',
        });
        return;
      }
    }

    res.status(500).json({
      success: false,
      message: 'Failed to update product',
      code: 'PRODUCT_UPDATE_ERROR',
    });
  }
};

/**
 * Delete product + ENHANCED safety checks
 * DELETE /api/products/:id
 */
export const deleteProduct = async (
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

    const success = await productService.deleteProduct(productId);

    if (!success) {
      res.status(404).json({
        success: false,
        message: 'Product not found',
        code: 'PRODUCT_NOT_FOUND',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Product deleted successfully',
      meta: {
        deleted_by: req.user.email,
        product_id: productId,
        admin_action: 'delete_product',
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Error in deleteProduct:', error);

    if (
      error instanceof Error &&
      error.message.includes('variants in carts or orders')
    ) {
      res.status(400).json({
        success: false,
        message:
          'Cannot delete product with variants in carts or orders. Deactivate instead.',
        code: 'PRODUCT_HAS_ORDERS',
        suggestion: 'Use PATCH /api/products/:id with is_active: false instead',
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to delete product',
      code: 'PRODUCT_DELETE_ERROR',
    });
  }
};

/**
 * Get product statistics + ENHANCED admin analytics
 * GET /api/products/admin/stats
 */
export const getProductStats = async (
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

    const stats = await productService.getProductStats();

    res.json({
      success: true,
      data: stats,
      meta: {
        admin_user: req.user.email,
        generated_at: new Date().toISOString(),
        data_type: 'product_statistics',
        includes: [
          'product_counts',
          'variant_counts',
          'stock_levels',
          'pricing_analytics',
        ],
      },
    });
  } catch (error) {
    console.error('Error in getProductStats:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch product statistics',
      code: 'PRODUCT_STATS_ERROR',
    });
  }
};

/**
 * Get low stock products + ENHANCED alerts
 * GET /api/products/admin/low-stock
 */
export const getLowStockProducts = async (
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

    const lowStockProducts = await productService.getLowStockProducts();

    // Enhanced alert levels
    const criticalStock = lowStockProducts.filter(p => p.stock_quantity === 0);
    const lowStock = lowStockProducts.filter(
      p => p.stock_quantity > 0 && p.stock_quantity <= 5
    );
    const warningStock = lowStockProducts.filter(p => p.stock_quantity > 5);

    res.json({
      success: true,
      data: lowStockProducts,
      total: lowStockProducts.length,
      meta: {
        admin_user: req.user.email,
        alert_level: 'low_stock_monitoring',
        requires_immediate_attention: criticalStock.length > 0,
        summary: {
          critical: criticalStock.length,
          low: lowStock.length,
          warning: warningStock.length,
        },
        recommendations: {
          reorder_now: criticalStock.length,
          reorder_soon: lowStock.length,
          monitor: warningStock.length,
        },
        generated_at: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Error in getLowStockProducts:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch low stock products',
      code: 'LOW_STOCK_ERROR',
    });
  }
};

/**
 * Bulk update products + ENHANCED validation
 * PATCH /api/products/bulk
 */
export const bulkUpdateProducts = async (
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

    const { product_ids, updates } = req.body;

    if (!Array.isArray(product_ids) || product_ids.length === 0) {
      res.status(400).json({
        success: false,
        message: 'product_ids must be a non-empty array',
        code: 'INVALID_PRODUCT_IDS',
      });
      return;
    }

    if (!updates || Object.keys(updates).length === 0) {
      res.status(400).json({
        success: false,
        message: 'updates object is required',
        code: 'UPDATES_REQUIRED',
      });
      return;
    }

    // Validate product IDs
    const invalidIds = product_ids.filter(
      id => !Number.isInteger(id) || id <= 0
    );
    if (invalidIds.length > 0) {
      res.status(400).json({
        success: false,
        message: 'All product IDs must be positive integers',
        code: 'INVALID_PRODUCT_IDS',
        invalid_ids: invalidIds,
      });
      return;
    }

    // Limit bulk operations for safety
    if (product_ids.length > 100) {
      res.status(400).json({
        success: false,
        message: 'Maximum 100 products can be updated at once',
        code: 'BULK_LIMIT_EXCEEDED',
      });
      return;
    }

    await productService.bulkUpdateProducts(product_ids, updates);

    res.json({
      success: true,
      message: `Successfully updated ${product_ids.length} products`,
      meta: {
        updated_by: req.user.email,
        updated_count: product_ids.length,
        updated_fields: Object.keys(updates),
        admin_action: 'bulk_update_products',
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Error in bulkUpdateProducts:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to bulk update products',
      code: 'PRODUCT_BULK_UPDATE_ERROR',
    });
  }
};

/**
 * Get detailed product analytics for admin dashboard
 * GET /api/products/admin/analytics
 */
export const getProductAnalytics = async (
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

    const { period = '30d' } = req.query;

    // Get comprehensive analytics
    const [stats, lowStockProducts] = await Promise.all([
      productService.getProductStats(),
      productService.getLowStockProducts(),
    ]);

    // Generate recommendations first
    const recommendations: string[] = [];

    if (lowStockProducts.length > 0) {
      recommendations.push(
        `${lowStockProducts.length} products need inventory attention`
      );
    }

    if (stats.featured_products < 10) {
      recommendations.push(
        'Consider featuring more products to boost visibility'
      );
    }

    if (stats.out_of_stock_variants > stats.total_variants * 0.1) {
      recommendations.push(
        'High out-of-stock rate detected - review inventory management'
      );
    }

    // Enhanced analytics response with properly typed recommendations
    const analytics = {
      overview: stats,
      inventory_alerts: {
        low_stock_count: lowStockProducts.length,
        critical_stock_count: lowStockProducts.filter(
          p => p.stock_quantity === 0
        ).length,
        total_stock_value: stats.total_stock_value,
        avg_stock_level: stats.avg_price,
      },
      performance_metrics: {
        products_needing_attention: lowStockProducts.length,
        inventory_turnover_estimate:
          stats.total_variants > 0
            ? stats.total_stock_value / stats.total_variants
            : 0,
        product_diversity_score: {
          standalone_ratio:
            stats.total_products > 0
              ? stats.standalone_products / stats.total_products
              : 0,
          design_ratio:
            stats.total_products > 0
              ? stats.design_products / stats.total_products
              : 0,
          featured_ratio:
            stats.total_products > 0
              ? stats.featured_products / stats.total_products
              : 0,
        },
      },
      recommendations,
    };

    res.json({
      success: true,
      data: analytics,
      meta: {
        admin_user: req.user.email,
        period,
        generated_at: new Date().toISOString(),
        data_type: 'comprehensive_analytics',
        cache_duration: '5_minutes',
      },
    });
  } catch (error) {
    console.error('Error in getProductAnalytics:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch product analytics',
      code: 'PRODUCT_ANALYTICS_ERROR',
    });
  }
};

/**
 * Validate product data (utility endpoint for admin forms)
 * POST /api/products/admin/validate
 */
export const validateProductData = async (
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

    const productData = req.body;
    const validation = await productService.validateProductData(productData);

    res.json({
      success: true,
      data: {
        is_valid: validation.isValid,
        errors: validation.errors,
        warnings: [], // Could add warnings for non-blocking issues
      },
      meta: {
        admin_user: req.user.email,
        validated_at: new Date().toISOString(),
        validation_type: 'product_data',
      },
    });
  } catch (error) {
    console.error('Error in validateProductData:', error);
    res.status(500).json({
      success: false,
      message: 'Validation failed',
      code: 'VALIDATION_ERROR',
    });
  }
};
