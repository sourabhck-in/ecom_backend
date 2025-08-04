// apps/backend/src/validation/colorSchemas.ts

import Joi from 'joi';

// Color name validation
const colorNameSchema = Joi.string().min(2).max(50).trim().required().messages({
  'string.min': 'Color name must be at least 2 characters long',
  'string.max': 'Color name cannot exceed 50 characters',
  'any.required': 'Color name is required',
});

// Hex code validation
const hexCodeSchema = Joi.string()
  .pattern(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/)
  .optional()
  .messages({
    'string.pattern.base': 'Hex code must be a valid format (#FFFFFF or #FFF)',
  });

// Display order validation
const displayOrderSchema = Joi.number()
  .integer()
  .min(0)
  .max(1000)
  .optional()
  .messages({
    'number.integer': 'Display order must be an integer',
    'number.min': 'Display order must be non-negative',
    'number.max': 'Display order cannot exceed 1000',
  });

// Active status validation
const isActiveSchema = Joi.boolean().optional().messages({
  'boolean.base': 'Active status must be true or false',
});

/**
 * Create Color Schema
 */
export const createColorSchema = Joi.object({
  name: colorNameSchema,
  hex_code: hexCodeSchema,
  display_order: displayOrderSchema,
});

/**
 * Update Color Schema
 */
export const updateColorSchema = Joi.object({
  name: colorNameSchema.optional(),
  hex_code: hexCodeSchema,
  display_order: displayOrderSchema,
  is_active: isActiveSchema,
})
  .min(1)
  .messages({
    'object.min': 'At least one field must be provided for update',
  });

/**
 * Color Query Parameters Schema (for filtering/search)
 */
export const colorQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  is_active: Joi.boolean().optional(),
  search: Joi.string().max(100).optional(),
  sortBy: Joi.string()
    .valid('name', 'display_order', 'created_at')
    .default('display_order'),
  sortOrder: Joi.string().valid('asc', 'desc').default('asc'),
});

/**
 * Color Search Schema (for advanced search)
 */
export const colorSearchSchema = Joi.object({
  q: Joi.string().max(100).optional(), // General search term
  is_active: Joi.boolean().optional(),
  has_variants: Joi.boolean().optional(), // Filter colors that have product variants
  hex_pattern: Joi.string().max(7).optional(), // Partial hex code search
  limit: Joi.number().integer().min(1).max(50).default(20),
});

/**
 * Color Reorder Schema
 */
export const reorderColorsSchema = Joi.object({
  color_orders: Joi.array()
    .items(
      Joi.object({
        color_id: Joi.number().integer().positive().required(),
        display_order: Joi.number().integer().min(0).required(),
      })
    )
    .min(1)
    .max(100)
    .required()
    .messages({
      'array.min': 'At least one color order is required',
      'array.max': 'Cannot reorder more than 100 colors at once',
      'any.required': 'Color orders array is required',
    }),
});

/**
 * Bulk Update Colors Schema
 */
export const bulkUpdateColorsSchema = Joi.object({
  color_ids: Joi.array()
    .items(Joi.number().integer().positive())
    .min(1)
    .max(100)
    .unique()
    .required()
    .messages({
      'array.min': 'At least one color ID is required',
      'array.max': 'Cannot update more than 100 colors at once',
      'array.unique': 'Color IDs must be unique',
    }),
  updates: Joi.object({
    is_active: isActiveSchema,
    hex_code: hexCodeSchema,
  })
    .min(1)
    .required()
    .messages({
      'object.min': 'At least one update field is required',
    }),
});

/**
 * Color Statistics Query Schema
 */
export const colorStatsQuerySchema = Joi.object({
  period: Joi.string()
    .valid('7d', '30d', '90d', '1y', 'all')
    .default('30d')
    .messages({
      'any.only': 'Period must be one of: 7d, 30d, 90d, 1y, all',
    }),
  include_revenue: Joi.boolean().default(false),
  include_usage: Joi.boolean().default(true),
});

/**
 * Colors for Base Product Query Schema
 */
export const baseProductColorsQuerySchema = Joi.object({
  is_active: Joi.boolean().default(true),
  has_stock: Joi.boolean().optional(), // Filter colors with available stock
  limit: Joi.number().integer().min(1).max(100).default(50),
});

/**
 * Colors for Design Query Schema
 */
export const designColorsQuerySchema = Joi.object({
  is_active: Joi.boolean().default(true),
  has_variants: Joi.boolean().default(true), // Filter colors that have variants for this design
  limit: Joi.number().integer().min(1).max(100).default(50),
});

/**
 * Color Usage Analytics Schema
 */
export const colorUsageAnalyticsSchema = Joi.object({
  period: Joi.string().valid('7d', '30d', '90d', '1y', 'all').default('30d'),
  design_id: Joi.number().integer().positive().optional(),
  base_product_id: Joi.number().integer().positive().optional(),
  top_n: Joi.number().integer().min(1).max(50).default(10),
});

/**
 * Color Validation for Product Variant Creation
 * (Used when creating product variants that reference colors)
 */
export const colorReferenceSchema = Joi.number()
  .integer()
  .positive()
  .required()
  .messages({
    'number.base': 'Color ID must be a number',
    'number.integer': 'Color ID must be an integer',
    'number.positive': 'Color ID must be positive',
    'any.required': 'Color ID is required',
  });

// Export all schemas for easy importing
export const colorValidationSchemas = {
  create: createColorSchema,
  update: updateColorSchema,
  query: colorQuerySchema,
  search: colorSearchSchema,
  reorder: reorderColorsSchema,
  bulkUpdate: bulkUpdateColorsSchema,
  stats: colorStatsQuerySchema,
  baseProductColors: baseProductColorsQuerySchema,
  designColors: designColorsQuerySchema,
  usageAnalytics: colorUsageAnalyticsSchema,
  reference: colorReferenceSchema,
};
