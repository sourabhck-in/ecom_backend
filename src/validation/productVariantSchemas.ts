// apps/backend/src/validation/productVariantSchemas.ts

import Joi from 'joi';

// Pricing validation (with business rules)
const wholesalePriceSchema = Joi.number()
  .min(0.01)
  .max(10000)
  .precision(2)
  .required()
  .messages({
    'number.min': 'Wholesale price must be at least $0.01',
    'number.max': 'Wholesale price cannot exceed $10,000',
    'number.precision': 'Price can have at most 2 decimal places',
    'any.required': 'Wholesale price is required',
  });

const customerPriceSchema = Joi.number()
  .min(0.01)
  .max(20000)
  .precision(2)
  .optional()
  .messages({
    'number.min': 'Customer price must be at least $0.01',
    'number.max': 'Customer price cannot exceed $20,000',
    'number.precision': 'Price can have at most 2 decimal places',
  });

// Discount validation (mutually exclusive with sale)
const discountPctSchema = Joi.number()
  .min(0)
  .max(100)
  .precision(2)
  .default(0)
  .messages({
    'number.min': 'Discount percentage must be non-negative',
    'number.max': 'Discount percentage cannot exceed 100%',
    'number.precision': 'Discount can have at most 2 decimal places',
  });

const salePctSchema = Joi.number()
  .min(0)
  .max(100)
  .precision(2)
  .default(0)
  .messages({
    'number.min': 'Sale percentage must be non-negative',
    'number.max': 'Sale percentage cannot exceed 100%',
    'number.precision': 'Sale can have at most 2 decimal places',
  });

// Stock validation
const stockQuantitySchema = Joi.number()
  .integer()
  .min(0)
  .max(1000000)
  .default(0)
  .messages({
    'number.integer': 'Stock quantity must be a whole number',
    'number.min': 'Stock quantity cannot be negative',
    'number.max': 'Stock quantity cannot exceed 1,000,000',
  });

const lowStockThresholdSchema = Joi.number()
  .integer()
  .min(0)
  .max(1000)
  .default(10)
  .messages({
    'number.integer': 'Low stock threshold must be a whole number',
    'number.min': 'Low stock threshold cannot be negative',
    'number.max': 'Low stock threshold cannot exceed 1,000',
  });

// SKU validation
const skuSchema = Joi.string()
  .max(50)
  .pattern(/^[A-Z0-9\-_]+$/)
  .optional()
  .messages({
    'string.max': 'SKU cannot exceed 50 characters',
    'string.pattern.base':
      'SKU can only contain uppercase letters, numbers, hyphens, and underscores',
  });

// Weight validation
const weightGramsSchema = Joi.number()
  .min(0)
  .max(50000)
  .precision(2)
  .optional()
  .messages({
    'number.min': 'Weight must be non-negative',
    'number.max': 'Weight cannot exceed 50,000 grams (50kg)',
    'number.precision': 'Weight can have at most 2 decimal places',
  });

// Active status validation
const isActiveSchema = Joi.boolean().default(true).messages({
  'boolean.base': 'Active status must be true or false',
});

// Product and Color ID validation
const productIdSchema = Joi.number().integer().positive().required().messages({
  'number.base': 'Product ID must be a number',
  'number.integer': 'Product ID must be an integer',
  'number.positive': 'Product ID must be positive',
  'any.required': 'Product ID is required',
});

const colorIdSchema = Joi.number().integer().positive().required().messages({
  'number.base': 'Color ID must be a number',
  'number.integer': 'Color ID must be an integer',
  'number.positive': 'Color ID must be positive',
  'any.required': 'Color ID is required',
});

/**
 * Create Product Variant Schema
 */
export const createProductVariantSchema = Joi.object({
  product_id: productIdSchema,
  color_id: colorIdSchema,
  wholesale_price: wholesalePriceSchema,
  stock_quantity: stockQuantitySchema,
  discount_pct: discountPctSchema,
  sale_pct: salePctSchema,
  low_stock_threshold: lowStockThresholdSchema,
  sku: skuSchema,
  weight_grams: weightGramsSchema,
}).custom((value, helpers) => {
  // Business rule: Discounts and sales are mutually exclusive
  if (value.discount_pct > 0 && value.sale_pct > 0) {
    return helpers.message({
      custom:
        'Cannot have both discount and sale percentages. Choose one or the other.',
    });
  }

  // Business rule: Customer price is auto-calculated as 2x wholesale
  // So we don't allow manual customer price in creation
  return value;
});

/**
 * Update Product Variant Schema
 */
export const updateProductVariantSchema = Joi.object({
  wholesale_price: wholesalePriceSchema.optional(),
  discount_pct: discountPctSchema,
  sale_pct: salePctSchema,
  stock_quantity: stockQuantitySchema,
  low_stock_threshold: lowStockThresholdSchema,
  sku: skuSchema,
  weight_grams: weightGramsSchema,
  is_active: isActiveSchema,
})
  .min(1)
  .custom((value, helpers) => {
    // Business rule: Discounts and sales are mutually exclusive
    if (value.discount_pct > 0 && value.sale_pct > 0) {
      return helpers.message({
        custom:
          'Cannot have both discount and sale percentages. Choose one or the other.',
      });
    }
    return value;
  })
  .messages({
    'object.min': 'At least one field must be provided for update',
  });

/**
 * Product Variant Query Parameters Schema
 */
export const productVariantQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  product_id: Joi.number().integer().positive().optional(),
  color_id: Joi.number().integer().positive().optional(),
  is_active: Joi.boolean().optional(),
  low_stock: Joi.boolean().optional(),
  in_stock_only: Joi.boolean().default(false),
  has_discounts: Joi.boolean().optional(),
  has_sales: Joi.boolean().optional(),
  min_price: Joi.number().min(0).optional(),
  max_price: Joi.number().min(0).optional(),
  sortBy: Joi.string()
    .valid(
      'wholesale_price',
      'customer_price',
      'stock_quantity',
      'created_at',
      'sku'
    )
    .default('created_at'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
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
 * Bulk Update Product Variants Schema
 */
export const bulkUpdateVariantsSchema = Joi.object({
  variant_ids: Joi.array()
    .items(Joi.number().integer().positive())
    .min(1)
    .max(1000)
    .unique()
    .required()
    .messages({
      'array.min': 'At least one variant ID is required',
      'array.max': 'Cannot update more than 1,000 variants at once',
      'array.unique': 'Variant IDs must be unique',
    }),
  updates: Joi.object({
    wholesale_price: wholesalePriceSchema.optional(),
    discount_pct: discountPctSchema,
    sale_pct: salePctSchema,
    stock_quantity: stockQuantitySchema,
    low_stock_threshold: lowStockThresholdSchema,
    is_active: isActiveSchema,
  })
    .min(1)
    .custom((value, helpers) => {
      // Business rule: Discounts and sales are mutually exclusive
      if (value.discount_pct > 0 && value.sale_pct > 0) {
        return helpers.message({
          custom:
            'Cannot have both discount and sale percentages. Choose one or the other.',
        });
      }
      return value;
    })
    .required()
    .messages({
      'object.min': 'At least one update field is required',
    }),
});

/**
 * Bulk Stock Update Schema
 */
export const bulkStockUpdateSchema = Joi.object({
  updates: Joi.array()
    .items(
      Joi.object({
        variant_id: Joi.number().integer().positive().required(),
        stock_quantity: Joi.number().integer().min(0).max(1000000).required(),
        operation: Joi.string().valid('set', 'add', 'subtract').required(),
      })
    )
    .min(1)
    .max(1000)
    .required()
    .messages({
      'array.min': 'At least one stock update is required',
      'array.max': 'Cannot update stock for more than 1,000 variants at once',
    }),
});

/**
 * Product Variant Search Schema (Advanced)
 */
export const productVariantSearchSchema = Joi.object({
  searchTerm: Joi.string().max(100).optional(),
  designId: Joi.number().integer().positive().optional(),
  baseProductId: Joi.number().integer().positive().optional(),
  colorId: Joi.number().integer().positive().optional(),
  minPrice: Joi.number().min(0).optional(),
  maxPrice: Joi.number().min(0).optional(),
  inStockOnly: Joi.boolean().default(false),
  userRole: Joi.string().valid('customer', 'wholesale').default('customer'),
  limit: Joi.number().integer().min(1).max(100).default(20),
  offset: Joi.number().integer().min(0).default(0),
}).custom((value, helpers) => {
  // Validate price range
  if (value.minPrice && value.maxPrice && value.minPrice > value.maxPrice) {
    return helpers.message({
      custom: 'Minimum price cannot be greater than maximum price',
    });
  }
  return value;
});

/**
 * Low Stock Alert Schema
 */
export const lowStockAlertSchema = Joi.object({
  threshold: Joi.number().integer().min(0).max(1000).default(10),
  include_inactive: Joi.boolean().default(false),
  base_product_id: Joi.number().integer().positive().optional(),
  design_id: Joi.number().integer().positive().optional(),
  color_id: Joi.number().integer().positive().optional(),
});

/**
 * Inventory Reserve Schema
 */
export const inventoryReserveSchema = Joi.object({
  variant_id: Joi.number().integer().positive().required(),
  quantity: Joi.number().integer().min(1).max(1000).required(),
  order_reference: Joi.string().max(100).optional(),
});

/**
 * Inventory Release Schema
 */
export const inventoryReleaseSchema = Joi.object({
  variant_id: Joi.number().integer().positive().required(),
  quantity: Joi.number().integer().min(1).max(1000).required(),
  reason: Joi.string()
    .valid('order_cancelled', 'order_failed', 'manual_release')
    .required(),
});

/**
 * Product Variant Statistics Schema
 */
export const variantStatsQuerySchema = Joi.object({
  period: Joi.string().valid('7d', '30d', '90d', '1y', 'all').default('30d'),
  include_revenue: Joi.boolean().default(false),
  include_costs: Joi.boolean().default(false),
  group_by: Joi.string()
    .valid('product', 'design', 'base_product', 'color', 'none')
    .default('none'),
  top_n: Joi.number().integer().min(1).max(100).default(10),
});

/**
 * Price Update Schema (Special for price adjustments)
 */
export const priceUpdateSchema = Joi.object({
  variant_ids: Joi.array()
    .items(Joi.number().integer().positive())
    .min(1)
    .max(1000)
    .unique()
    .required(),
  price_adjustment: Joi.object({
    type: Joi.string().valid('percentage', 'fixed_amount').required(),
    value: Joi.number().required(),
    apply_to: Joi.string().valid('wholesale', 'both').default('wholesale'),
  }).required(),
  reason: Joi.string().max(500).optional(),
});

/**
 * SKU Generation Schema
 */
export const skuGenerationSchema = Joi.object({
  variant_ids: Joi.array()
    .items(Joi.number().integer().positive())
    .min(1)
    .max(100)
    .unique()
    .required(),
  format: Joi.string()
    .valid('design-base-color', 'product-color', 'custom')
    .default('design-base-color'),
  prefix: Joi.string().max(10).optional(),
  suffix: Joi.string().max(10).optional(),
});

// Export all schemas for easy importing
export const productVariantValidationSchemas = {
  create: createProductVariantSchema,
  update: updateProductVariantSchema,
  query: productVariantQuerySchema,
  bulkUpdate: bulkUpdateVariantsSchema,
  bulkStock: bulkStockUpdateSchema,
  search: productVariantSearchSchema,
  lowStock: lowStockAlertSchema,
  reserveInventory: inventoryReserveSchema,
  releaseInventory: inventoryReleaseSchema,
  stats: variantStatsQuerySchema,
  priceUpdate: priceUpdateSchema,
  skuGeneration: skuGenerationSchema,
};
