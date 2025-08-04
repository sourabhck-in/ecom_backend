// apps/backend/src/validation/cartSchemas.ts
// UPDATED: Changed product_id to product_variant_id for new variant system

import Joi from 'joi';

/**
 * Schema for adding an item to cart
 * UPDATED: product_id → product_variant_id
 */
export const addToCartSchema = Joi.object({
  product_variant_id: Joi.number().integer().min(1).required().messages({
    'number.base': 'Product variant ID must be a number',
    'number.integer': 'Product variant ID must be an integer',
    'number.min': 'Product variant ID must be positive',
    'any.required': 'Product variant ID is required',
  }),
  quantity: Joi.number().integer().min(1).max(10000).required().messages({
    'number.base': 'Quantity must be a number',
    'number.integer': 'Quantity must be an integer',
    'number.min': 'Quantity must be at least 1',
    'number.max': 'Quantity cannot exceed 10,000',
    'any.required': 'Quantity is required',
  }),
});

/**
 * Schema for updating cart item quantity
 * NO CHANGE: Only updates quantity, not product reference
 */
export const updateCartItemSchema = Joi.object({
  quantity: Joi.number().integer().min(1).max(10000).required().messages({
    'number.base': 'Quantity must be a number',
    'number.integer': 'Quantity must be an integer',
    'number.min': 'Quantity must be at least 1',
    'number.max': 'Quantity cannot exceed 10,000',
    'any.required': 'Quantity is required',
  }),
});

/**
 * Schema for cart item ID parameter validation
 * NO CHANGE: References cart_item.id, not product
 */
export const cartItemIdParamSchema = Joi.object({
  id: Joi.number().integer().min(1).required().messages({
    'number.base': 'Cart item ID must be a number',
    'number.integer': 'Cart item ID must be an integer',
    'number.min': 'Cart item ID must be positive',
    'any.required': 'Cart item ID is required',
  }),
});

/**
 * Schema for bulk adding items to cart
 * UPDATED: product_id → product_variant_id
 */
export const addBulkItemsToCartSchema = Joi.object({
  items: Joi.array()
    .items(
      Joi.object({
        product_variant_id: Joi.number().integer().min(1).required().messages({
          'number.base': 'Product variant ID must be a number',
          'number.integer': 'Product variant ID must be an integer',
          'number.min': 'Product variant ID must be positive',
          'any.required': 'Product variant ID is required',
        }),
        quantity: Joi.number().integer().min(1).max(10000).required().messages({
          'number.base': 'Quantity must be a number',
          'number.integer': 'Quantity must be an integer',
          'number.min': 'Quantity must be at least 1',
          'number.max': 'Quantity cannot exceed 10,000',
          'any.required': 'Quantity is required',
        }),
      })
    )
    .min(1)
    .max(50)
    .required()
    .messages({
      'array.min': 'At least one item is required',
      'array.max': 'Cannot add more than 50 items at once',
      'any.required': 'Items array is required',
    }),
});

/**
 * Schema for cart query parameters
 * NO CHANGE: Query parameters for cart display options
 */
export const cartQuerySchema = Joi.object({
  include_images: Joi.string().valid('true', 'false').default('true'),
  include_pricing: Joi.string().valid('true', 'false').default('true'),
  include_inventory: Joi.string().valid('true', 'false').default('true'),
  currency: Joi.string().valid('AUD', 'USD').default('AUD'),
});

/**
 * Schema for cart validation request
 * NO CHANGE: Cart-level validation options
 */
export const cartValidationSchema = Joi.object({
  check_stock: Joi.boolean().default(true),
  check_pricing: Joi.boolean().default(true),
  check_moq: Joi.boolean().default(true),
  check_product_status: Joi.boolean().default(true),
});

/**
 * Schema for cart checkout preparation
 * NO CHANGE: Checkout-level data, not product-specific
 */
export const cartCheckoutPrepSchema = Joi.object({
  shipping_address_id: Joi.number().integer().min(1).optional().messages({
    'number.base': 'Shipping address ID must be a number',
    'number.integer': 'Shipping address ID must be an integer',
    'number.min': 'Shipping address ID must be positive',
  }),
  billing_address_id: Joi.number().integer().min(1).optional().messages({
    'number.base': 'Billing address ID must be a number',
    'number.integer': 'Billing address ID must be an integer',
    'number.min': 'Billing address ID must be positive',
  }),
  validate_addresses: Joi.boolean().default(true),
  calculate_shipping: Joi.boolean().default(true),
  calculate_tax: Joi.boolean().default(true),
});

/**
 * Schema for cart item notes/customization
 * NO CHANGE: Cart item customization options
 */
export const cartItemCustomizationSchema = Joi.object({
  notes: Joi.string().trim().max(500).optional().allow('', null).messages({
    'string.max': 'Notes cannot exceed 500 characters',
  }),
  custom_options: Joi.object()
    .pattern(
      Joi.string().max(50),
      Joi.alternatives().try(Joi.string().max(200), Joi.number(), Joi.boolean())
    )
    .optional(),
  gift_wrap: Joi.boolean().default(false),
  gift_message: Joi.string()
    .trim()
    .max(200)
    .optional()
    .allow('', null)
    .when('gift_wrap', {
      is: true,
      then: Joi.string().max(200),
      otherwise: Joi.optional(),
    })
    .messages({
      'string.max': 'Gift message cannot exceed 200 characters',
    }),
});

/**
 * Schema for cart sharing/saving
 * NO CHANGE: Cart-level metadata
 */
export const cartSaveSchema = Joi.object({
  name: Joi.string().trim().min(1).max(100).optional().messages({
    'string.min': 'Cart name must be at least 1 character',
    'string.max': 'Cart name cannot exceed 100 characters',
  }),
  description: Joi.string()
    .trim()
    .max(500)
    .optional()
    .allow('', null)
    .messages({
      'string.max': 'Description cannot exceed 500 characters',
    }),
  is_public: Joi.boolean().default(false),
  expires_at: Joi.date().iso().min('now').optional().messages({
    'date.min': 'Expiration date must be in the future',
  }),
});

/**
 * Schema for cart merging (when user logs in)
 * NO CHANGE: Cart-level merge operations
 */
export const cartMergeSchema = Joi.object({
  guest_cart_id: Joi.string().uuid().optional().messages({
    'string.uuid': 'Guest cart ID must be a valid UUID',
  }),
  merge_strategy: Joi.string()
    .valid('combine', 'replace', 'keep_largest')
    .default('combine')
    .messages({
      'any.only':
        'Merge strategy must be one of: combine, replace, keep_largest',
    }),
  handle_duplicates: Joi.string()
    .valid('sum_quantities', 'keep_existing', 'use_latest')
    .default('sum_quantities')
    .messages({
      'any.only':
        'Duplicate handling must be one of: sum_quantities, keep_existing, use_latest',
    }),
});

/**
 * Schema for cart export/download
 * NO CHANGE: Export options, not product-specific
 */
export const cartExportSchema = Joi.object({
  format: Joi.string().valid('json', 'csv', 'pdf').default('json').messages({
    'any.only': 'Export format must be one of: json, csv, pdf',
  }),
  include_images: Joi.boolean().default(false),
  include_pricing: Joi.boolean().default(true),
  include_descriptions: Joi.boolean().default(true),
});

/**
 * Schema for cart analytics/tracking
 * UPDATED: product_id → product_variant_id
 */
export const cartAnalyticsSchema = Joi.object({
  event_type: Joi.string()
    .valid(
      'item_added',
      'item_removed',
      'item_updated',
      'cart_viewed',
      'checkout_started',
      'cart_abandoned'
    )
    .required()
    .messages({
      'any.only': 'Event type must be a valid cart event',
      'any.required': 'Event type is required',
    }),
  product_variant_id: Joi.number().integer().min(1).optional().messages({
    'number.base': 'Product variant ID must be a number',
    'number.integer': 'Product variant ID must be an integer',
    'number.min': 'Product variant ID must be positive',
  }),
  quantity: Joi.number().integer().min(0).optional(),
  value: Joi.number().positive().optional(),
  metadata: Joi.object().optional(),
});

/**
 * Schema for cart recommendations
 * NO CHANGE: Recommendation logic, not product-specific references
 */
export const cartRecommendationsSchema = Joi.object({
  recommendation_type: Joi.string()
    .valid(
      'frequently_bought_together',
      'similar_products',
      'price_tier_upgrades',
      'complementary_items'
    )
    .default('frequently_bought_together')
    .messages({
      'any.only': 'Recommendation type must be valid',
    }),
  limit: Joi.number().integer().min(1).max(20).default(5).messages({
    'number.min': 'Limit must be at least 1',
    'number.max': 'Limit cannot exceed 20',
  }),
  exclude_current_items: Joi.boolean().default(true),
  price_range_factor: Joi.number().positive().max(5).default(2).messages({
    'number.positive': 'Price range factor must be positive',
    'number.max': 'Price range factor cannot exceed 5',
  }),
});

/**
 * Schema for cart summary options
 * NO CHANGE: Summary calculation options
 */
export const cartSummaryOptionsSchema = Joi.object({
  include_tax: Joi.boolean().default(true),
  include_shipping: Joi.boolean().default(false),
  shipping_address_id: Joi.number().integer().min(1).optional(),
  coupon_code: Joi.string().trim().max(50).optional().messages({
    'string.max': 'Coupon code cannot exceed 50 characters',
  }),
  currency: Joi.string().valid('AUD', 'USD').default('AUD'),
});

/**
 * Schema for cart item comparison
 * UPDATED: product_ids → product_variant_ids (for comparing specific variants)
 */
export const cartComparisonSchema = Joi.object({
  product_variant_ids: Joi.array()
    .items(Joi.number().integer().min(1))
    .min(2)
    .max(10)
    .unique()
    .required()
    .messages({
      'array.min': 'At least 2 product variants are required for comparison',
      'array.max': 'Cannot compare more than 10 product variants at once',
      'array.unique': 'Product variant IDs must be unique',
      'any.required': 'Product variant IDs array is required',
    }),
  comparison_fields: Joi.array()
    .items(
      Joi.string().valid(
        'price',
        'features',
        'reviews',
        'availability',
        'shipping',
        'color',
        'design'
      )
    )
    .default(['price', 'availability']),
  user_role_context: Joi.boolean().default(true),
});

/**
 * Custom validation for cart business rules
 * NO CHANGE: Business rule validation functions
 */
export const validateCartBusinessRules = {
  /**
   * Validate minimum order quantity
   */
  validateMOQ: (quantity: number, minOrderQty: number): boolean => {
    return quantity >= minOrderQty;
  },

  /**
   * Validate stock availability
   */
  validateStock: (requestedQty: number, availableStock: number): boolean => {
    return requestedQty <= availableStock;
  },

  /**
   * Validate maximum cart items
   */
  validateMaxCartItems: (
    currentItems: number,
    maxItems: number = 100
  ): boolean => {
    return currentItems < maxItems;
  },

  /**
   * Validate cart value limits
   */
  validateCartValue: (
    cartValue: number,
    maxValue: number = 100000
  ): boolean => {
    return cartValue <= maxValue;
  },
};

/**
 * Common error messages for cart validation
 * UPDATED: Updated error messages for variant system
 */
export const cartErrorMessages = {
  INVALID_PRODUCT_VARIANT_ID: 'Invalid product variant ID provided',
  INVALID_QUANTITY: 'Quantity must be a positive integer',
  QUANTITY_TOO_HIGH: 'Quantity exceeds maximum allowed',
  CART_ITEM_NOT_FOUND: 'Cart item not found',
  PRODUCT_VARIANT_NOT_FOUND: 'Product variant not found or unavailable',
  INSUFFICIENT_STOCK: 'Insufficient stock available',
  MOQ_NOT_MET: 'Minimum order quantity not met',
  CART_EMPTY: 'Cart is empty',
  CART_TOO_LARGE: 'Cart has too many items',
  CART_VALUE_TOO_HIGH: 'Cart value exceeds maximum allowed',
  INVALID_BULK_OPERATION: 'Invalid bulk operation',
  MERGE_FAILED: 'Cart merge operation failed',
  VALIDATION_FAILED: 'Cart validation failed',

  // Legacy support (for backwards compatibility)
  INVALID_PRODUCT_ID: 'Invalid product variant ID provided',
  PRODUCT_NOT_FOUND: 'Product variant not found or unavailable',
};
