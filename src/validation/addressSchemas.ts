// apps/backend/src/validation/addressSchemas.ts

import Joi from 'joi';

/**
 * Schema for address ID parameter validation
 */
export const addressIdParamSchema = Joi.object({
  id: Joi.number().integer().min(1).required().messages({
    'number.base': 'Address ID must be a number',
    'number.integer': 'Address ID must be an integer',
    'number.min': 'Address ID must be positive',
    'any.required': 'Address ID is required',
  }),
});

/**
 * Schema for address type parameter validation
 */
export const addressTypeParamSchema = Joi.object({
  type: Joi.string().valid('shipping', 'billing').required().messages({
    'any.only': 'Address type must be either "shipping" or "billing"',
    'any.required': 'Address type is required',
  }),
});

/**
 * Schema for creating a new address
 */
export const createAddressSchema = Joi.object({
  type: Joi.string().valid('shipping', 'billing').default('shipping').messages({
    'any.only': 'Address type must be either "shipping" or "billing"',
  }),
  first_name: Joi.string().trim().max(100).optional().allow('', null).messages({
    'string.max': 'First name cannot exceed 100 characters',
  }),
  last_name: Joi.string().trim().max(100).optional().allow('', null).messages({
    'string.max': 'Last name cannot exceed 100 characters',
  }),
  company: Joi.string().trim().max(255).optional().allow('', null).messages({
    'string.max': 'Company name cannot exceed 255 characters',
  }),
  line1: Joi.string().trim().min(1).max(255).required().messages({
    'string.empty': 'Address line 1 is required',
    'string.min': 'Address line 1 must be at least 1 character',
    'string.max': 'Address line 1 cannot exceed 255 characters',
    'any.required': 'Address line 1 is required',
  }),
  line2: Joi.string().trim().max(255).optional().allow('', null).messages({
    'string.max': 'Address line 2 cannot exceed 255 characters',
  }),
  city: Joi.string().trim().min(1).max(100).required().messages({
    'string.empty': 'City is required',
    'string.min': 'City must be at least 1 character',
    'string.max': 'City cannot exceed 100 characters',
    'any.required': 'City is required',
  }),
  state: Joi.string().trim().min(1).max(100).required().messages({
    'string.empty': 'State is required',
    'string.min': 'State must be at least 1 character',
    'string.max': 'State cannot exceed 100 characters',
    'any.required': 'State is required',
  }),
  postal_code: Joi.string()
    .trim()
    .min(1)
    .max(20)
    .required()
    .custom((value, helpers) => {
      const country = helpers.state.ancestors[0].country || 'Australia';

      if (country === 'Australia') {
        // Australian postcode validation (4 digits)
        if (!/^\d{4}$/.test(value)) {
          return helpers.message({
            custom: 'Australian postal code must be 4 digits',
          });
        }
      } else if (country === 'United States' || country === 'USA') {
        // US ZIP code validation (5 digits or 5+4 format)
        if (!/^\d{5}(-\d{4})?$/.test(value)) {
          return helpers.message({
            custom: 'US ZIP code must be 5 digits or 5+4 format',
          });
        }
      } else if (country === 'Canada') {
        // Canadian postal code validation (A1A 1A1 format)
        if (!/^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/.test(value)) {
          return helpers.message({
            custom: 'Canadian postal code must be in A1A 1A1 format',
          });
        }
      }

      return value.toUpperCase(); // Normalize to uppercase
    })
    .messages({
      'string.empty': 'Postal code is required',
      'string.min': 'Postal code must be at least 1 character',
      'string.max': 'Postal code cannot exceed 20 characters',
      'any.required': 'Postal code is required',
    }),
  country: Joi.string().trim().min(2).max(100).default('Australia').messages({
    'string.min': 'Country must be at least 2 characters',
    'string.max': 'Country cannot exceed 100 characters',
  }),
  is_default: Joi.boolean().default(false),
});

/**
 * Schema for updating an existing address
 */
export const updateAddressSchema = Joi.object({
  type: Joi.string().valid('shipping', 'billing').optional().messages({
    'any.only': 'Address type must be either "shipping" or "billing"',
  }),
  first_name: Joi.string().trim().max(100).optional().allow('', null).messages({
    'string.max': 'First name cannot exceed 100 characters',
  }),
  last_name: Joi.string().trim().max(100).optional().allow('', null).messages({
    'string.max': 'Last name cannot exceed 100 characters',
  }),
  company: Joi.string().trim().max(255).optional().allow('', null).messages({
    'string.max': 'Company name cannot exceed 255 characters',
  }),
  line1: Joi.string().trim().min(1).max(255).optional().messages({
    'string.empty': 'Address line 1 cannot be empty',
    'string.min': 'Address line 1 must be at least 1 character',
    'string.max': 'Address line 1 cannot exceed 255 characters',
  }),
  line2: Joi.string().trim().max(255).optional().allow('', null).messages({
    'string.max': 'Address line 2 cannot exceed 255 characters',
  }),
  city: Joi.string().trim().min(1).max(100).optional().messages({
    'string.empty': 'City cannot be empty',
    'string.min': 'City must be at least 1 character',
    'string.max': 'City cannot exceed 100 characters',
  }),
  state: Joi.string().trim().min(1).max(100).optional().messages({
    'string.empty': 'State cannot be empty',
    'string.min': 'State must be at least 1 character',
    'string.max': 'State cannot exceed 100 characters',
  }),
  postal_code: Joi.string()
    .trim()
    .min(1)
    .max(20)
    .optional()
    .custom((value, helpers) => {
      const country = helpers.state.ancestors[0].country || 'Australia';

      if (country === 'Australia') {
        if (!/^\d{4}$/.test(value)) {
          return helpers.message({
            custom: 'Australian postal code must be 4 digits',
          });
        }
      } else if (country === 'United States' || country === 'USA') {
        if (!/^\d{5}(-\d{4})?$/.test(value)) {
          return helpers.message({
            custom: 'US ZIP code must be 5 digits or 5+4 format',
          });
        }
      } else if (country === 'Canada') {
        if (!/^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/.test(value)) {
          return helpers.message({
            custom: 'Canadian postal code must be in A1A 1A1 format',
          });
        }
      }

      return value.toUpperCase();
    })
    .messages({
      'string.empty': 'Postal code cannot be empty',
      'string.min': 'Postal code must be at least 1 character',
      'string.max': 'Postal code cannot exceed 20 characters',
    }),
  country: Joi.string().trim().min(2).max(100).optional().messages({
    'string.min': 'Country must be at least 2 characters',
    'string.max': 'Country cannot exceed 100 characters',
  }),
  is_default: Joi.boolean().optional(),
})
  .min(1)
  .messages({
    'object.min': 'At least one field must be provided for update',
  });

/**
 * Schema for address listing query parameters
 */
export const addressListQuerySchema = Joi.object({
  type: Joi.string().valid('shipping', 'billing').optional().messages({
    'any.only': 'Address type filter must be either "shipping" or "billing"',
  }),
  is_default: Joi.string().valid('true', 'false').optional(),
  country: Joi.string().trim().max(100).optional(),
  state: Joi.string().trim().max(100).optional(),
});

/**
 * Schema for quick address creation (checkout flow)
 */
export const quickAddAddressSchema = Joi.object({
  // All fields from createAddressSchema
  type: Joi.string().valid('shipping', 'billing').default('shipping'),
  first_name: Joi.string().trim().max(100).optional().allow('', null),
  last_name: Joi.string().trim().max(100).optional().allow('', null),
  company: Joi.string().trim().max(255).optional().allow('', null),
  line1: Joi.string().trim().min(1).max(255).required(),
  line2: Joi.string().trim().max(255).optional().allow('', null),
  city: Joi.string().trim().min(1).max(100).required(),
  state: Joi.string().trim().min(1).max(100).required(),
  postal_code: Joi.string().trim().min(1).max(20).required(),
  country: Joi.string().trim().min(2).max(100).default('Australia'),
  is_default: Joi.boolean().default(false),

  // Additional quick options
  use_for_both: Joi.boolean().default(false).messages({
    'boolean.base': 'Use for both must be a boolean',
  }),
  copy_from_profile: Joi.boolean().default(true).messages({
    'boolean.base': 'Copy from profile must be a boolean',
  }),
});

/**
 * Schema for address validation without saving
 */
export const validateAddressSchema = createAddressSchema;

/**
 * Schema for address search and filtering
 */
export const addressSearchSchema = Joi.object({
  q: Joi.string().trim().min(1).max(100).optional().messages({
    'string.min': 'Search query must be at least 1 character',
    'string.max': 'Search query must not exceed 100 characters',
  }),
  type: Joi.string().valid('shipping', 'billing').optional(),
  country: Joi.string().trim().max(100).optional(),
  state: Joi.string().trim().max(100).optional(),
  city: Joi.string().trim().max(100).optional(),
  postal_code: Joi.string().trim().max(20).optional(),
});

/**
 * Schema for bulk address operations
 */
export const bulkAddressActionSchema = Joi.object({
  address_ids: Joi.array()
    .items(Joi.number().integer().min(1))
    .min(1)
    .max(20)
    .unique()
    .required()
    .messages({
      'array.min': 'At least one address ID is required',
      'array.max': 'Cannot process more than 20 addresses at once',
      'array.unique': 'Address IDs must be unique',
      'any.required': 'Address IDs array is required',
    }),
  action: Joi.string()
    .valid('delete', 'set_default', 'change_type', 'export')
    .required()
    .messages({
      'any.only':
        'Action must be one of: delete, set_default, change_type, export',
      'any.required': 'Action is required',
    }),
  action_data: Joi.object({
    new_type: Joi.string().valid('shipping', 'billing').when('..action', {
      is: 'change_type',
      then: Joi.required(),
      otherwise: Joi.optional(),
    }),
  }).optional(),
});

/**
 * Schema for address export
 */
export const addressExportSchema = Joi.object({
  format: Joi.string().valid('csv', 'json', 'xlsx').default('csv').messages({
    'any.only': 'Export format must be one of: csv, json, xlsx',
  }),
  type_filter: Joi.string().valid('shipping', 'billing').optional(),
  include_inactive: Joi.boolean().default(false),
  include_coordinates: Joi.boolean().default(false),
});

/**
 * Schema for address distance calculation
 */
export const addressDistanceSchema = Joi.object({
  from_address_id: Joi.number().integer().min(1).required().messages({
    'number.base': 'From address ID must be a number',
    'number.integer': 'From address ID must be an integer',
    'number.min': 'From address ID must be positive',
    'any.required': 'From address ID is required',
  }),
  to_address_id: Joi.number().integer().min(1).required().messages({
    'number.base': 'To address ID must be a number',
    'number.integer': 'To address ID must be an integer',
    'number.min': 'To address ID must be positive',
    'any.required': 'To address ID is required',
  }),
  unit: Joi.string().valid('km', 'miles').default('km').messages({
    'any.only': 'Distance unit must be either "km" or "miles"',
  }),
});

/**
 * Custom validation functions for address business rules
 */
export const addressValidationRules = {
  /**
   * Validate Australian state abbreviations
   */
  validateAustralianState: (state: string): boolean => {
    const validStates = [
      'NSW',
      'VIC',
      'QLD',
      'WA',
      'SA',
      'TAS',
      'NT',
      'ACT',
      'New South Wales',
      'Victoria',
      'Queensland',
      'Western Australia',
      'South Australia',
      'Tasmania',
      'Northern Territory',
      'Australian Capital Territory',
    ];
    return validStates.includes(state.trim());
  },

  /**
   * Validate Australian postcode by state
   */
  validateAustralianPostcodeByState: (
    postcode: string,
    state: string
  ): boolean => {
    const postcodeRanges: { [key: string]: RegExp[] } = {
      NSW: [/^1\d{3}$/, /^2\d{3}$/],
      ACT: [/^02\d{2}$/, /^26\d{2}$/, /^29\d{2}$/],
      VIC: [/^3\d{3}$/, /^8\d{3}$/],
      QLD: [/^4\d{3}$/, /^9\d{3}$/],
      SA: [/^5\d{3}$/],
      WA: [/^6\d{3}$/],
      TAS: [/^7\d{3}$/],
      NT: [/^08\d{2}$/, /^09\d{2}$/],
    };

    const ranges = postcodeRanges[state.toUpperCase()];
    return ranges ? ranges.some(range => range.test(postcode)) : true;
  },

  /**
   * Check if address is deliverable (placeholder for external service)
   */
  checkDeliverable: async (address: any): Promise<boolean> => {
    // This would integrate with Australia Post or other delivery validation service
    return true; // Placeholder implementation
  },

  /**
   * Normalize address format
   */
  normalizeAddress: (address: any): any => {
    return {
      ...address,
      line1: address.line1?.trim().replace(/\s+/g, ' '),
      line2: address.line2?.trim().replace(/\s+/g, ' ') || null,
      city: address.city?.trim().replace(/\s+/g, ' '),
      state: address.state?.trim().toUpperCase(),
      postal_code: address.postal_code?.trim().toUpperCase(),
      country: address.country?.trim() || 'Australia',
    };
  },
};

/**
 * Helper functions for address formatting
 */
export const addressFormatHelpers = {
  /**
   * Format address for display
   */
  formatForDisplay: (address: any): string => {
    const parts: string[] = [];

    if (address.first_name || address.last_name) {
      parts.push(
        [address.first_name, address.last_name].filter(Boolean).join(' ')
      );
    }

    if (address.company) {
      parts.push(address.company);
    }

    parts.push(address.line1);

    if (address.line2) {
      parts.push(address.line2);
    }

    parts.push(`${address.city}, ${address.state} ${address.postal_code}`);

    if (address.country && address.country !== 'Australia') {
      parts.push(address.country);
    }

    return parts.join('\n');
  },

  /**
   * Format address for single line
   */
  formatSingleLine: (address: any): string => {
    const parts: string[] = [
      address.line1,
      address.line2,
      address.city,
      address.state,
      address.postal_code,
    ].filter(Boolean);

    return parts.join(', ');
  },

  /**
   * Generate address hash for duplicate detection
   */
  generateAddressHash: (address: any): string => {
    const normalized = addressValidationRules.normalizeAddress(address);
    const hashString = [
      normalized.line1,
      normalized.line2 || '',
      normalized.city,
      normalized.state,
      normalized.postal_code,
      normalized.country,
    ]
      .join('|')
      .toLowerCase();

    // Simple hash implementation (in production, use crypto.createHash)
    return Buffer.from(hashString).toString('base64');
  },
};

/**
 * Australian state and territory mappings
 */
export const australianStates = {
  abbreviations: {
    NSW: 'New South Wales',
    VIC: 'Victoria',
    QLD: 'Queensland',
    WA: 'Western Australia',
    SA: 'South Australia',
    TAS: 'Tasmania',
    NT: 'Northern Territory',
    ACT: 'Australian Capital Territory',
  },
  postcodeRanges: {
    NSW: [
      { min: 1000, max: 1999 },
      { min: 2000, max: 2999 },
    ],
    ACT: [
      { min: 200, max: 299 },
      { min: 2600, max: 2699 },
      { min: 2900, max: 2999 },
    ],
    VIC: [
      { min: 3000, max: 3999 },
      { min: 8000, max: 8999 },
    ],
    QLD: [
      { min: 4000, max: 4999 },
      { min: 9000, max: 9999 },
    ],
    SA: [{ min: 5000, max: 5999 }],
    WA: [{ min: 6000, max: 6999 }],
    TAS: [{ min: 7000, max: 7999 }],
    NT: [
      { min: 800, max: 899 },
      { min: 900, max: 999 },
    ],
  },
};

// Add this schema to your existing addressSchemas.ts file:

/**
 * Schema for setting default address
 */
export const setDefaultAddressSchema = Joi.object({
  type: Joi.string().valid('shipping', 'billing').optional().messages({
    'any.only': 'Address type must be either "shipping" or "billing"',
  }),
});

/**
 * Common error messages for address validation
 */
export const addressErrorMessages = {
  INVALID_ADDRESS_ID: 'Invalid address ID provided',
  ADDRESS_LINE1_REQUIRED: 'Address line 1 is required',
  CITY_REQUIRED: 'City is required',
  STATE_REQUIRED: 'State is required',
  POSTAL_CODE_REQUIRED: 'Postal code is required',
  INVALID_POSTAL_CODE: 'Invalid postal code format',
  INVALID_STATE: 'Invalid state for the selected country',
  POSTAL_CODE_STATE_MISMATCH: 'Postal code does not match the selected state',
  ADDRESS_NOT_FOUND: 'Address not found',
  ADDRESS_IN_USE: 'Address is being used in orders and cannot be deleted',
  DEFAULT_ADDRESS_REQUIRED: 'At least one default address is required',
  DUPLICATE_ADDRESS: 'Address already exists',
  ADDRESS_NOT_DELIVERABLE: 'Address is not deliverable',
  GEOCODING_FAILED: 'Unable to geocode address',
  BULK_OPERATION_FAILED: 'Bulk address operation failed',
  IMPORT_VALIDATION_FAILED: 'Address import validation failed',
};
