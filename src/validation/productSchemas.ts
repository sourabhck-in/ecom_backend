// apps/backend/src/validation/productSchemas.ts
// COMPLETELY REBUILT: New design+variant system schemas

import Joi from 'joi';

// =============================================================================
// PRODUCT QUERY & SEARCH SCHEMAS (NEW DESIGN+VARIANT SYSTEM)
// =============================================================================

/**
 * Schema for product listing query parameters (NEW)
 */
export const productListQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).max(1000).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),

  // NEW: Design+Variant filtering
  design_id: Joi.number().integer().min(1).optional(),
  base_product_id: Joi.number().integer().min(1).optional(),
  color_id: Joi.number().integer().min(1).optional(),
  is_standalone: Joi.boolean().optional(),
  is_featured: Joi.boolean().optional(),
  tags: Joi.alternatives()
    .try(
      Joi.string().max(100), // Single tag
      Joi.array().items(Joi.string().max(50)).max(10) // Multiple tags
    )
    .optional(),

  // Price filtering (role-aware)
  min_price: Joi.number().min(0).optional(),
  max_price: Joi.number().min(0).optional(),
  in_stock_only: Joi.boolean().default(false),

  // Sorting
  sort_by: Joi.string()
    .valid('name', 'price', 'created_at', 'popularity')
    .default('name'),
  sort_order: Joi.string().valid('asc', 'desc').default('asc'),
  is_active: Joi.boolean().default(true),
}).custom((value, helpers) => {
  // Validate price range
  if (value.min_price && value.max_price && value.min_price > value.max_price) {
    return helpers.message({
      custom: 'Minimum price cannot be greater than maximum price',
    });
  }
  return value;
});

/**
 * Schema for product search query parameters (NEW)
 */
export const productSearchQuerySchema = Joi.object({
  q: Joi.string().trim().min(1).max(255).required().messages({
    'string.empty': 'Search query is required',
    'string.min': 'Search query must be at least 1 character',
    'string.max': 'Search query must not exceed 255 characters',
    'any.required': 'Search query is required',
  }),

  // NEW: Advanced filtering
  design_id: Joi.number().integer().min(1).optional(),
  base_product_id: Joi.number().integer().min(1).optional(),
  color_id: Joi.number().integer().min(1).optional(),
  is_standalone: Joi.boolean().optional(),
  is_featured: Joi.boolean().optional(),
  tags: Joi.alternatives()
    .try(Joi.string().max(100), Joi.array().items(Joi.string().max(50)).max(10))
    .optional(),

  min_price: Joi.number().min(0).optional(),
  max_price: Joi.number().min(0).optional(),
  in_stock_only: Joi.boolean().default(false),

  page: Joi.number().integer().min(1).max(1000).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  sort_by: Joi.string()
    .valid('name', 'price', 'created_at', 'popularity')
    .default('name'),
  sort_order: Joi.string().valid('asc', 'desc').default('asc'),
});

/**
 * Schema for getting products by base product category (NEW)
 */
export const productByCategoryQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).max(1000).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  sort_by: Joi.string()
    .valid('name', 'price', 'created_at', 'popularity')
    .default('name'),
  sort_order: Joi.string().valid('asc', 'desc').default('asc'),
  in_stock_only: Joi.boolean().default(false),
});

/**
 * Schema for product ID parameter validation
 */
export const productIdParamSchema = Joi.object({
  id: Joi.number().integer().min(1).required().messages({
    'number.base': 'Product ID must be a number',
    'number.integer': 'Product ID must be an integer',
    'number.min': 'Product ID must be positive',
    'any.required': 'Product ID is required',
  }),
});

// =============================================================================
// PRODUCT CREATION SCHEMAS (NEW DESIGN+VARIANT SYSTEM)
// =============================================================================

/**
 * Schema for creating a new product (NEW SYSTEM)
 */
export const createProductSchema = Joi.object({
  name: Joi.string().trim().min(1).max(255).required().messages({
    'string.empty': 'Product name is required',
    'string.min': 'Product name must be at least 1 character',
    'string.max': 'Product name must not exceed 255 characters',
    'any.required': 'Product name is required',
  }),
  description: Joi.string().trim().max(2000).optional().allow('', null),

  // NEW: Design+Base Product system
  design_id: Joi.number().integer().min(1).optional().messages({
    'number.base': 'Design ID must be a number',
    'number.integer': 'Design ID must be an integer',
    'number.min': 'Design ID must be positive',
  }),
  base_product_id: Joi.number().integer().min(1).required().messages({
    'number.base': 'Base product ID must be a number',
    'number.integer': 'Base product ID must be an integer',
    'number.min': 'Base product ID must be positive',
    'any.required': 'Base product ID is required',
  }),
  is_standalone_product: Joi.boolean().required().messages({
    'any.required': 'Must specify if product is standalone or design-based',
  }),

  // NEW: Tags for search
  tags: Joi.array()
    .items(Joi.string().min(1).max(50).trim())
    .max(20)
    .unique()
    .optional()
    .messages({
      'array.max': 'Cannot have more than 20 tags',
      'array.unique': 'Tags must be unique',
    }),

  // NEW: Required variants for creation
  variants: Joi.array()
    .items(
      Joi.object({
        color_id: Joi.number().integer().min(1).required(),
        wholesale_price: Joi.number()
          .min(0.01)
          .max(10000)
          .precision(2)
          .required(),
        stock_quantity: Joi.number().integer().min(0).default(0),
        discount_pct: Joi.number().min(0).max(100).precision(2).default(0),
        sale_pct: Joi.number().min(0).max(100).precision(2).default(0),
        low_stock_threshold: Joi.number().integer().min(0).default(10),
      }).custom((value, helpers) => {
        // Business rule: Discounts and sales are mutually exclusive
        if (value.discount_pct > 0 && value.sale_pct > 0) {
          return helpers.message({
            custom:
              'Cannot have both discount and sale percentages for a variant',
          });
        }
        return value;
      })
    )
    .min(1)
    .max(50)
    .required()
    .messages({
      'array.min': 'At least one product variant is required',
      'array.max': 'Cannot create more than 50 variants at once',
      'any.required': 'Product variants are required',
    }),

  is_active: Joi.boolean().default(true),
  is_featured: Joi.boolean().default(false),
}).custom((value, helpers) => {
  // Business rule: Standalone products can't have design_id
  if (value.is_standalone_product && value.design_id) {
    return helpers.message({
      custom: 'Standalone products cannot have a design ID',
    });
  }

  // Business rule: Design products must have design_id
  if (!value.is_standalone_product && !value.design_id) {
    return helpers.message({
      custom: 'Design-based products must have a design ID',
    });
  }

  // Business rule: Only standalone products can have discounts/sales
  if (!value.is_standalone_product) {
    const hasDiscounts = value.variants.some(
      (v: any) => v.discount_pct > 0 || v.sale_pct > 0
    );
    if (hasDiscounts) {
      return helpers.message({
        custom: 'Only standalone products can have discounts or sales',
      });
    }
  }

  return value;
});

/**
 * Schema for updating a product (NEW SYSTEM)
 */
export const updateProductSchema = Joi.object({
  name: Joi.string().trim().min(1).max(255).optional().messages({
    'string.empty': 'Product name cannot be empty',
    'string.min': 'Product name must be at least 1 character',
    'string.max': 'Product name must not exceed 255 characters',
  }),
  description: Joi.string().trim().max(2000).optional().allow('', null),

  // Cannot change core structure after creation
  // design_id, base_product_id, is_standalone_product are immutable

  tags: Joi.array()
    .items(Joi.string().min(1).max(50).trim())
    .max(20)
    .unique()
    .optional(),

  is_active: Joi.boolean().optional(),
  is_featured: Joi.boolean().optional(),
})
  .min(1)
  .messages({
    'object.min': 'At least one field must be provided for update',
  });

// =============================================================================
// LEGACY SUPPORT SCHEMAS (For migration period)
// =============================================================================

/**
 * Schema for checking product stock (LEGACY SUPPORT)
 */
export const productStockQuerySchema = Joi.object({
  quantity: Joi.number().integer().min(1).max(10000).default(1).messages({
    'number.base': 'Quantity must be a number',
    'number.integer': 'Quantity must be an integer',
    'number.min': 'Quantity must be at least 1',
    'number.max': 'Quantity cannot exceed 10,000',
  }),
  // NEW: Variant-specific stock check
  color_id: Joi.number().integer().min(1).optional().messages({
    'number.base': 'Color ID must be a number',
    'number.integer': 'Color ID must be an integer',
    'number.min': 'Color ID must be positive',
  }),
});

// =============================================================================
// BULK OPERATIONS SCHEMAS (NEW)
// =============================================================================

/**
 * Schema for bulk product operations (NEW)
 */
export const bulkProductActionSchema = Joi.object({
  product_ids: Joi.array()
    .items(Joi.number().integer().min(1))
    .min(1)
    .max(100)
    .unique()
    .required()
    .messages({
      'array.min': 'At least one product ID is required',
      'array.max': 'Cannot process more than 100 products at once',
      'array.unique': 'Product IDs must be unique',
      'any.required': 'Product IDs array is required',
    }),
  action: Joi.string()
    .valid('activate', 'deactivate', 'feature', 'unfeature', 'delete')
    .required()
    .messages({
      'any.only':
        'Action must be one of: activate, deactivate, feature, unfeature, delete',
      'any.required': 'Action is required',
    }),
  reason: Joi.string().trim().max(255).optional().messages({
    'string.max': 'Reason cannot exceed 255 characters',
  }),
});

/**
 * Schema for bulk tag updates (NEW)
 */
export const bulkTagUpdateSchema = Joi.object({
  product_ids: Joi.array()
    .items(Joi.number().integer().min(1))
    .min(1)
    .max(100)
    .unique()
    .required(),
  operation: Joi.string().valid('add', 'remove', 'replace').required(),
  tags: Joi.array()
    .items(Joi.string().min(1).max(50).trim())
    .min(1)
    .max(20)
    .required()
    .messages({
      'array.min': 'At least one tag is required',
      'array.max': 'Cannot process more than 20 tags at once',
    }),
});

// =============================================================================
// ADVANCED SEARCH SCHEMAS (NEW)
// =============================================================================

/**
 * Schema for advanced product search (NEW)
 */
export const advancedProductSearchSchema = Joi.object({
  // Text search
  q: Joi.string().trim().max(255).optional(),

  // Design system filters
  design_ids: Joi.array()
    .items(Joi.number().integer().min(1))
    .max(10)
    .optional(),
  base_product_ids: Joi.array()
    .items(Joi.number().integer().min(1))
    .max(10)
    .optional(),
  color_ids: Joi.array()
    .items(Joi.number().integer().min(1))
    .max(10)
    .optional(),

  // Product type filters
  is_standalone: Joi.boolean().optional(),
  is_featured: Joi.boolean().optional(),
  is_active: Joi.boolean().default(true),

  // Tag filters
  tags: Joi.array().items(Joi.string().max(50)).max(20).optional(),
  tag_match: Joi.string().valid('any', 'all').default('any'),

  // Price filters (role-aware)
  min_price: Joi.number().min(0).optional(),
  max_price: Joi.number().min(0).optional(),

  // Stock filters
  in_stock_only: Joi.boolean().default(false),
  min_stock: Joi.number().integer().min(0).optional(),

  // Date filters
  created_after: Joi.date().iso().optional(),
  created_before: Joi.date().iso().optional(),

  // Pagination
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),

  // Sorting
  sort_by: Joi.string()
    .valid('name', 'price', 'created_at', 'popularity', 'stock')
    .default('name'),
  sort_order: Joi.string().valid('asc', 'desc').default('asc'),
}).custom((value, helpers) => {
  // Validate price range
  if (value.min_price && value.max_price && value.min_price > value.max_price) {
    return helpers.message({
      custom: 'Minimum price cannot be greater than maximum price',
    });
  }

  // Validate date range
  if (
    value.created_after &&
    value.created_before &&
    value.created_after > value.created_before
  ) {
    return helpers.message({
      custom: 'Start date cannot be after end date',
    });
  }

  return value;
});

// =============================================================================
// ANALYTICS & STATISTICS SCHEMAS (NEW)
// =============================================================================

/**
 * Schema for product analytics query (NEW)
 */
export const productAnalyticsSchema = Joi.object({
  period: Joi.string().valid('7d', '30d', '90d', '1y', 'all').default('30d'),
  group_by: Joi.string()
    .valid('product', 'design', 'base_product', 'color', 'none')
    .default('product'),
  include_revenue: Joi.boolean().default(false),
  include_variants: Joi.boolean().default(true),
  top_n: Joi.number().integer().min(1).max(100).default(10),
  filter_active_only: Joi.boolean().default(true),
});

// =============================================================================
// RECOMMENDATION SCHEMAS (NEW)
// =============================================================================

/**
 * Schema for product recommendations (NEW)
 */
export const productRecommendationSchema = Joi.object({
  product_id: Joi.number().integer().min(1).required(),
  recommendation_type: Joi.string()
    .valid(
      'similar_design',
      'same_base_product',
      'color_variants',
      'related_products',
      'frequently_bought_together'
    )
    .default('related_products'),
  limit: Joi.number().integer().min(1).max(50).default(10),
  exclude_out_of_stock: Joi.boolean().default(false),
  user_role: Joi.string().valid('customer', 'wholesale').default('customer'),
});

// =============================================================================
// HELPER VALIDATION FUNCTIONS (NEW)
// =============================================================================

/**
 * Validate if a string contains Australian location keywords (UPDATED)
 */
export const validateLocationKeywords = (value: string): boolean => {
  const locationKeywords = [
    'sydney',
    'melbourne',
    'brisbane',
    'perth',
    'adelaide',
    'hobart',
    'darwin',
    'canberra',
    'gold coast',
    'cairns',
    'uluru',
    'ayers rock',
    'blue mountains',
    'great barrier reef',
    'opera house',
    'harbour bridge',
    'bondi',
    'surfers paradise',
    'australia',
    'australian',
    'aussie',
    'oz',
  ];

  const lowerValue = value.toLowerCase();
  return locationKeywords.some(keyword => lowerValue.includes(keyword));
};

/**
 * Schema for location-based product search (UPDATED)
 */
export const locationBasedSearchSchema = Joi.object({
  q: Joi.string()
    .trim()
    .min(1)
    .max(255)
    .required()
    .custom((value, helpers) => {
      if (!validateLocationKeywords(value)) {
        return helpers.message({
          custom:
            'Search query should include Australian location keywords for better results',
        });
      }
      return value;
    }),

  // NEW: Design system filters for location-based search
  base_product_id: Joi.number().integer().min(1).optional(),
  design_id: Joi.number().integer().min(1).optional(),

  page: Joi.number().integer().min(1).max(1000).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  sort_by: Joi.string()
    .valid('name', 'price', 'created_at', 'relevance')
    .default('relevance'),
  sort_order: Joi.string().valid('asc', 'desc').default('asc'),
  strict_location: Joi.boolean().default(false),
});

// =============================================================================
// ERROR MESSAGES (UPDATED)
// =============================================================================

/**
 * Common error messages for product validation (UPDATED)
 */
export const productErrorMessages = {
  INVALID_PRODUCT_ID: 'Invalid product ID provided',
  PRODUCT_NAME_REQUIRED: 'Product name is required',
  PRODUCT_NAME_TOO_LONG: 'Product name is too long',

  // NEW: Design+Variant system errors
  INVALID_DESIGN_ID: 'Invalid design ID provided',
  INVALID_BASE_PRODUCT_ID: 'Invalid base product ID provided',
  INVALID_COLOR_ID: 'Invalid color ID provided',
  DESIGN_REQUIRED_FOR_NON_STANDALONE:
    'Design ID is required for non-standalone products',
  NO_DESIGN_FOR_STANDALONE: 'Standalone products cannot have a design ID',
  VARIANTS_REQUIRED: 'At least one product variant is required',
  TOO_MANY_VARIANTS: 'Cannot create more than 50 variants at once',
  DISCOUNTS_ONLY_FOR_STANDALONE:
    'Only standalone products can have discounts or sales',
  DISCOUNT_AND_SALE_EXCLUSIVE: 'Cannot have both discount and sale percentages',

  // Pricing errors
  INVALID_WHOLESALE_PRICE: 'Wholesale price must be between $0.01 and $10,000',
  PRICE_RANGE_INVALID: 'Minimum price cannot be greater than maximum price',

  // Stock errors
  INSUFFICIENT_STOCK: 'Insufficient stock available',
  INVALID_STOCK_QUANTITY: 'Stock quantity must be a non-negative integer',

  // Tag errors
  TOO_MANY_TAGS: 'Cannot have more than 20 tags',
  DUPLICATE_TAGS: 'Tags must be unique',
  TAG_TOO_LONG: 'Each tag cannot exceed 50 characters',

  // Search errors
  SEARCH_QUERY_REQUIRED: 'Search query is required',
  SEARCH_QUERY_TOO_LONG: 'Search query cannot exceed 255 characters',
  DATE_RANGE_INVALID: 'Start date cannot be after end date',

  // Legacy errors (for backwards compatibility)
  SKU_INVALID_FORMAT: 'SKU format is invalid',
  CATEGORY_NOT_FOUND: 'Category does not exist',
  WEIGHT_INVALID: 'Weight must be a positive number',
  DIMENSIONS_INVALID: 'Dimensions format is invalid',
  PRICE_INVALID: 'Price must be a positive number',
  INVENTORY_NEGATIVE: 'Inventory cannot be negative',
  MOQ_TOO_HIGH: 'Minimum order quantity is too high',
  DUPLICATE_SKU: 'SKU already exists',
};
