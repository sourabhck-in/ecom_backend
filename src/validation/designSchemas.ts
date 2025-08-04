// apps/backend/src/validation/designSchemas.ts

import Joi from 'joi';

// Design name validation
const designNameSchema = Joi.string()
  .min(2)
  .max(100)
  .trim()
  .required()
  .messages({
    'string.min': 'Design name must be at least 2 characters long',
    'string.max': 'Design name cannot exceed 100 characters',
    'any.required': 'Design name is required',
  });

// Design description validation
const designDescriptionSchema = Joi.string()
  .max(1000)
  .trim()
  .optional()
  .allow('')
  .messages({
    'string.max': 'Design description cannot exceed 1000 characters',
  });

// Image URL validation
const imageUrlSchema = Joi.string().uri().optional().messages({
  'string.uri': 'Please provide a valid image URL',
});

// Tags validation
const tagsSchema = Joi.array()
  .items(
    Joi.string()
      .min(1)
      .max(50)
      .trim()
      .pattern(/^[a-zA-Z0-9\s\-_]+$/)
      .messages({
        'string.min': 'Each tag must be at least 1 character long',
        'string.max': 'Each tag cannot exceed 50 characters',
        'string.pattern.base':
          'Tags can only contain letters, numbers, spaces, hyphens, and underscores',
      })
  )
  .max(20)
  .unique()
  .optional()
  .messages({
    'array.max': 'Cannot have more than 20 tags',
    'array.unique': 'Tags must be unique',
  });

// Active status validation
const isActiveSchema = Joi.boolean().optional().messages({
  'boolean.base': 'Active status must be true or false',
});

/**
 * Create Design Schema
 */
export const createDesignSchema = Joi.object({
  name: designNameSchema,
  description: designDescriptionSchema,
  image_url: imageUrlSchema,
  tags: tagsSchema,
});

/**
 * Update Design Schema
 */
export const updateDesignSchema = Joi.object({
  name: designNameSchema.optional(),
  description: designDescriptionSchema,
  image_url: imageUrlSchema,
  tags: tagsSchema,
  is_active: isActiveSchema,
})
  .min(1)
  .messages({
    'object.min': 'At least one field must be provided for update',
  });

/**
 * Design Query Parameters Schema (for filtering/search)
 */
export const designQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  is_active: Joi.boolean().optional(),
  search: Joi.string().max(100).optional(),
  tags: Joi.alternatives()
    .try(
      Joi.string().max(100), // Single tag as string
      Joi.array().items(Joi.string().max(50)).max(10) // Multiple tags as array
    )
    .optional(),
  sortBy: Joi.string()
    .valid('name', 'created_at', 'updated_at')
    .default('name'),
  sortOrder: Joi.string().valid('asc', 'desc').default('asc'),
});

/**
 * Bulk Update Designs Schema
 */
export const bulkUpdateDesignsSchema = Joi.object({
  design_ids: Joi.array()
    .items(Joi.number().integer().positive())
    .min(1)
    .max(100)
    .unique()
    .required()
    .messages({
      'array.min': 'At least one design ID is required',
      'array.max': 'Cannot update more than 100 designs at once',
      'array.unique': 'Design IDs must be unique',
    }),
  updates: Joi.object({
    is_active: isActiveSchema,
    tags: tagsSchema,
  })
    .min(1)
    .required()
    .messages({
      'object.min': 'At least one update field is required',
    }),
});

/**
 * Design Search Schema (for advanced search)
 */
export const designSearchSchema = Joi.object({
  q: Joi.string().max(100).optional(), // General search term
  tags: Joi.alternatives()
    .try(Joi.string().max(100), Joi.array().items(Joi.string().max(50)).max(10))
    .optional(),
  is_active: Joi.boolean().optional(),
  has_products: Joi.boolean().optional(), // Filter designs that have products
  created_after: Joi.date().iso().optional(),
  created_before: Joi.date().iso().optional(),
  limit: Joi.number().integer().min(1).max(50).default(20),
});

/**
 * Design Statistics Query Schema
 */
export const designStatsQuerySchema = Joi.object({
  period: Joi.string()
    .valid('7d', '30d', '90d', '1y', 'all')
    .default('30d')
    .messages({
      'any.only': 'Period must be one of: 7d, 30d, 90d, 1y, all',
    }),
  include_revenue: Joi.boolean().default(false),
  include_variants: Joi.boolean().default(true),
});

// Export all schemas for easy importing
export const designValidationSchemas = {
  create: createDesignSchema,
  update: updateDesignSchema,
  query: designQuerySchema,
  bulkUpdate: bulkUpdateDesignsSchema,
  search: designSearchSchema,
  stats: designStatsQuerySchema,
};
