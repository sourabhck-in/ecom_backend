// apps/backend/src/validation/baseProductSchemas.ts

import Joi from 'joi';

// Base product name validation
const baseProductNameSchema = Joi.string()
  .min(2)
  .max(100)
  .trim()
  .required()
  .messages({
    'string.min': 'Base product name must be at least 2 characters long',
    'string.max': 'Base product name cannot exceed 100 characters',
    'any.required': 'Base product name is required',
  });

// Description validation
const descriptionSchema = Joi.string()
  .max(1000)
  .trim()
  .optional()
  .allow('')
  .messages({
    'string.max': 'Description cannot exceed 1000 characters',
  });

// Category validation
const categorySchema = Joi.string().min(2).max(50).trim().optional().messages({
  'string.min': 'Category must be at least 2 characters long',
  'string.max': 'Category cannot exceed 50 characters',
});

// Material validation
const materialSchema = Joi.string().min(2).max(50).trim().optional().messages({
  'string.min': 'Material must be at least 2 characters long',
  'string.max': 'Material cannot exceed 50 characters',
});

// Dimensions validation (flexible format: "20mm", "150mm x 100mm", etc.)
const dimensionsSchema = Joi.string()
  .max(100)
  .trim()
  .pattern(/^[\d\s\.\-xX×mm cmininchft'"]+$/)
  .optional()
  .messages({
    'string.max': 'Dimensions cannot exceed 100 characters',
    'string.pattern.base':
      'Dimensions must contain only numbers, spaces, and dimension units (mm, cm, in, x, ×, -, .)',
  });

// Weight validation (in grams)
const weightGramsSchema = Joi.number()
  .min(0)
  .max(50000) // Max 50kg
  .precision(2)
  .optional()
  .messages({
    'number.min': 'Weight must be non-negative',
    'number.max': 'Weight cannot exceed 50,000 grams (50kg)',
    'number.precision': 'Weight can have at most 2 decimal places',
  });

// Active status validation
const isActiveSchema = Joi.boolean().optional().messages({
  'boolean.base': 'Active status must be true or false',
});

/**
 * Create Base Product Schema
 */
export const createBaseProductSchema = Joi.object({
  name: baseProductNameSchema,
  description: descriptionSchema,
  category: categorySchema,
  material: materialSchema,
  dimensions: dimensionsSchema,
  weight_grams: weightGramsSchema,
});

/**
 * Update Base Product Schema
 */
export const updateBaseProductSchema = Joi.object({
  name: baseProductNameSchema.optional(),
  description: descriptionSchema,
  category: categorySchema,
  material: materialSchema,
  dimensions: dimensionsSchema,
  weight_grams: weightGramsSchema,
  is_active: isActiveSchema,
})
  .min(1)
  .messages({
    'object.min': 'At least one field must be provided for update',
  });

/**
 * Base Product Query Parameters Schema (for filtering/search)
 */
export const baseProductQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  is_active: Joi.boolean().optional(),
  category: Joi.string().max(50).optional(),
  material: Joi.string().max(50).optional(),
  search: Joi.string().max(100).optional(),
  sortBy: Joi.string()
    .valid('name', 'category', 'material', 'created_at', 'updated_at')
    .default('name'),
  sortOrder: Joi.string().valid('asc', 'desc').default('asc'),
});

/**
 * Base Product Search Schema (for advanced search)
 */
export const baseProductSearchSchema = Joi.object({
  q: Joi.string().max(100).optional(), // General search term
  category: Joi.string().max(50).optional(),
  material: Joi.string().max(50).optional(),
  is_active: Joi.boolean().optional(),
  has_products: Joi.boolean().optional(), // Filter base products that have products
  weight_min: Joi.number().min(0).optional(),
  weight_max: Joi.number().min(0).optional(),
  created_after: Joi.date().iso().optional(),
  created_before: Joi.date().iso().optional(),
  limit: Joi.number().integer().min(1).max(50).default(20),
}).custom((value, helpers) => {
  // Validate weight range
  if (
    value.weight_min &&
    value.weight_max &&
    value.weight_min > value.weight_max
  ) {
    return helpers.message({
      custom: 'Minimum weight cannot be greater than maximum weight',
    });
  }
  return value;
});

/**
 * Bulk Update Base Products Schema
 */
export const bulkUpdateBaseProductsSchema = Joi.object({
  base_product_ids: Joi.array()
    .items(Joi.number().integer().positive())
    .min(1)
    .max(100)
    .unique()
    .required()
    .messages({
      'array.min': 'At least one base product ID is required',
      'array.max': 'Cannot update more than 100 base products at once',
      'array.unique': 'Base product IDs must be unique',
    }),
  updates: Joi.object({
    category: categorySchema,
    material: materialSchema,
    is_active: isActiveSchema,
    weight_grams: weightGramsSchema,
  })
    .min(1)
    .required()
    .messages({
      'object.min': 'At least one update field is required',
    }),
});

/**
 * Base Product Statistics Query Schema
 */
export const baseProductStatsQuerySchema = Joi.object({
  period: Joi.string()
    .valid('7d', '30d', '90d', '1y', 'all')
    .default('30d')
    .messages({
      'any.only': 'Period must be one of: 7d, 30d, 90d, 1y, all',
    }),
  include_revenue: Joi.boolean().default(false),
  include_variants: Joi.boolean().default(true),
  include_colors: Joi.boolean().default(false),
});

/**
 * Base Product Category Management Schema
 */
export const categoryManagementSchema = Joi.object({
  categories: Joi.array()
    .items(
      Joi.object({
        name: Joi.string().min(2).max(50).required(),
        description: Joi.string().max(200).optional(),
        display_order: Joi.number().integer().min(0).optional(),
      })
    )
    .min(1)
    .max(50)
    .required(),
});

/**
 * Base Product Material Management Schema
 */
export const materialManagementSchema = Joi.object({
  materials: Joi.array()
    .items(
      Joi.object({
        name: Joi.string().min(2).max(50).required(),
        description: Joi.string().max(200).optional(),
        density: Joi.number().min(0).optional(), // For weight calculations
      })
    )
    .min(1)
    .max(50)
    .required(),
});

/**
 * Base Product Validation for Product Creation
 * (Used when creating products that reference base products)
 */
export const baseProductReferenceSchema = Joi.number()
  .integer()
  .positive()
  .required()
  .messages({
    'number.base': 'Base product ID must be a number',
    'number.integer': 'Base product ID must be an integer',
    'number.positive': 'Base product ID must be positive',
    'any.required': 'Base product ID is required',
  });

// Export all schemas for easy importing
export const baseProductValidationSchemas = {
  create: createBaseProductSchema,
  update: updateBaseProductSchema,
  query: baseProductQuerySchema,
  search: baseProductSearchSchema,
  bulkUpdate: bulkUpdateBaseProductsSchema,
  stats: baseProductStatsQuerySchema,
  categoryManagement: categoryManagementSchema,
  materialManagement: materialManagementSchema,
  reference: baseProductReferenceSchema,
};
