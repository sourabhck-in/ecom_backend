// apps/backend/src/validation/authSchemas.ts

import Joi from 'joi';

// Password validation rules
const passwordSchema = Joi.string()
  .min(8)
  .max(128)
  .pattern(
    new RegExp(
      '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]'
    )
  )
  .required()
  .messages({
    'string.min': 'Password must be at least 8 characters long',
    'string.max': 'Password cannot exceed 128 characters',
    'string.pattern.base':
      'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character (@$!%*?&)',
    'any.required': 'Password is required',
  });

// Email validation
const emailSchema = Joi.string()
  .email({
    minDomainSegments: 2,
    tlds: {
      allow: ['com', 'net', 'org', 'edu', 'gov', 'mil', 'au', 'uk', 'ca'],
    },
  })
  .lowercase()
  .required()
  .messages({
    'string.email': 'Please provide a valid email address',
    'any.required': 'Email is required',
  });

// Name validation
const nameSchema = Joi.string()
  .min(2)
  .max(100)
  .pattern(new RegExp("^[a-zA-Z\\s\\-']+$"))
  .trim()
  .required()
  .messages({
    'string.min': 'Name must be at least 2 characters long',
    'string.max': 'Name cannot exceed 100 characters',
    'string.pattern.base':
      'Name can only contain letters, spaces, hyphens, and apostrophes',
    'any.required': 'Name is required',
  });

// Phone validation (Australian format)
const phoneSchema = Joi.string()
  .pattern(new RegExp('^(\\+61|0)[2-9]\\d{8}$'))
  .optional()
  .messages({
    'string.pattern.base': 'Please provide a valid Australian phone number',
  });

// Role validation
const roleSchema = Joi.string()
  .valid('admin', 'customer', 'wholesale')
  .default('customer')
  .messages({
    'any.only': 'Role must be one of: admin, customer, vendor, wholesale',
  });

/**
 * User Registration Schema
 */
export const registerSchema = Joi.object({
  first_name: nameSchema,
  last_name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  confirmPassword: Joi.string().valid(Joi.ref('password')).required().messages({
    'any.only': 'Passwords do not match',
    'any.required': 'Password confirmation is required',
  }),
  phone: phoneSchema,
  role: roleSchema,
  // Terms acceptance
  acceptTerms: Joi.boolean().valid(true).required().messages({
    'any.only': 'You must accept the terms and conditions',
    'any.required': 'Terms acceptance is required',
  }),
  // Marketing consent (optional)
  marketingConsent: Joi.boolean().default(false),
}).options({
  // Remove confirmPassword from the result
  stripUnknown: true,
});

/**
 * User Login Schema
 */
export const loginSchema = Joi.object({
  email: emailSchema,
  password: Joi.string().required().messages({
    'any.required': 'Password is required',
  }),
  rememberMe: Joi.boolean().default(false),
});

/**
 * Update Profile Schema
 */
export const updateProfileSchema = Joi.object({
  first_name: nameSchema.optional(),
  last_name: nameSchema.optional(),
  phone: phoneSchema,
  // Email updates require verification, so handled separately
  marketingConsent: Joi.boolean().optional(),
})
  .min(1)
  .messages({
    'object.min': 'At least one field must be provided for update',
  });

/**
 * Change Password Schema
 */
export const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required().messages({
    'any.required': 'Current password is required',
  }),
  newPassword: passwordSchema,
  confirmNewPassword: Joi.string()
    .valid(Joi.ref('newPassword'))
    .required()
    .messages({
      'any.only': 'New passwords do not match',
      'any.required': 'New password confirmation is required',
    }),
});

/**
 * Password Reset Request Schema
 */
export const forgotPasswordSchema = Joi.object({
  email: emailSchema,
});

/**
 * Password Reset Schema
 */
export const resetPasswordSchema = Joi.object({
  token: Joi.string().required().messages({
    'any.required': 'Reset token is required',
  }),
  password: passwordSchema,
  confirmPassword: Joi.string().valid(Joi.ref('password')).required().messages({
    'any.only': 'Passwords do not match',
    'any.required': 'Password confirmation is required',
  }),
});

/**
 * Email Verification Schema
 */
export const verifyEmailSchema = Joi.object({
  token: Joi.string().required().messages({
    'any.required': 'Verification token is required',
  }),
});

/**
 * Resend Verification Email Schema
 */
export const resendVerificationSchema = Joi.object({
  email: emailSchema,
});

/**
 * Update Email Schema
 */
export const updateEmailSchema = Joi.object({
  newEmail: emailSchema,
  password: Joi.string().required().messages({
    'any.required': 'Password is required to change email',
  }),
});

/**
 * Refresh Token Schema
 */
export const refreshTokenSchema = Joi.object({
  refreshToken: Joi.string().required().messages({
    'any.required': 'Refresh token is required',
  }),
});

/**
 * Admin: Create User Schema
 */
export const adminCreateUserSchema = Joi.object({
  first_name: nameSchema,
  last_name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  phone: phoneSchema,
  role: roleSchema,
  isEmailVerified: Joi.boolean().default(false),
  isActive: Joi.boolean().default(true),
  // Skip password confirmation for admin-created users
  sendWelcomeEmail: Joi.boolean().default(true),
});

/**
 * Admin: Update User Schema
 */
export const adminUpdateUserSchema = Joi.object({
  first_name: nameSchema.optional(),
  last_name: nameSchema.optional(),
  email: emailSchema.optional(),
  phone: phoneSchema,
  role: roleSchema.optional(),
  isEmailVerified: Joi.boolean().optional(),
  isActive: Joi.boolean().optional(),
})
  .min(1)
  .messages({
    'object.min': 'At least one field must be provided for update',
  });

/**
 * Admin: Update User Role Schema
 */
export const updateUserRoleSchema = Joi.object({
  role: roleSchema.required(),
  reason: Joi.string().min(10).max(500).optional().messages({
    'string.min': 'Reason must be at least 10 characters if provided',
    'string.max': 'Reason cannot exceed 500 characters',
  }),
});

/**
 * Admin: Update User Status Schema
 */
export const updateUserStatusSchema = Joi.object({
  isActive: Joi.boolean().required(),
  reason: Joi.string()
    .min(10)
    .max(500)
    .when('isActive', {
      is: false,
      then: Joi.required(),
      otherwise: Joi.optional(),
    })
    .messages({
      'string.min':
        'Reason is required and must be at least 10 characters when deactivating user',
      'string.max': 'Reason cannot exceed 500 characters',
      'any.required': 'Reason is required when deactivating a user',
    }),
});

/**
 * Query Parameters Schema for User Lists
 */
export const userListQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  role: Joi.string().valid('admin', 'customer', 'wholesale').optional(),
  isActive: Joi.boolean().optional(),
  isEmailVerified: Joi.boolean().optional(),
  search: Joi.string().max(100).optional(),
  sortBy: Joi.string()
    .valid('first_name', 'last_name', 'email', 'created_at', 'updated_at')
    .default('created_at'),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc'),
});

/**
 * Address Schema (for user addresses)
 */
export const addressSchema = Joi.object({
  type: Joi.string().valid('shipping', 'billing', 'both').required(),
  first_name: nameSchema.optional(),
  last_name: nameSchema.optional(),
  company: Joi.string().max(255).optional().allow(''),
  line1: Joi.string().min(5).max(100).required(),
  line2: Joi.string().max(100).optional().allow(''),
  city: Joi.string().min(2).max(50).required(),
  state: Joi.string().min(2).max(50).required(),
  postal_code: Joi.string()
    .pattern(new RegExp('^\\d{4}$'))
    .required()
    .messages({
      'string.pattern.base':
        'Please provide a valid 4-digit Australian postal code',
    }),
  country: Joi.string().valid('Australia', 'AU').default('Australia'),
  is_default: Joi.boolean().default(false),
});

/**
 * Update Address Schema
 */
export const updateAddressSchema = Joi.object({
  first_name: nameSchema.optional(),
  last_name: nameSchema.optional(),
  company: Joi.string().max(255).optional().allow(''),
  line1: Joi.string().min(5).max(100).optional(),
  line2: Joi.string().max(100).optional().allow(''),
  city: Joi.string().min(2).max(50).optional(),
  state: Joi.string().min(2).max(50).optional(),
  postal_code: Joi.string()
    .pattern(new RegExp('^\\d{4}$'))
    .optional()
    .messages({
      'string.pattern.base':
        'Please provide a valid 4-digit Australian postal code',
    }),
  is_default: Joi.boolean().optional(),
})
  .min(1)
  .messages({
    'object.min': 'At least one field must be provided for update',
  });

// Export all schemas for easy importing
export const authValidationSchemas = {
  register: registerSchema,
  login: loginSchema,
  updateProfile: updateProfileSchema,
  changePassword: changePasswordSchema,
  forgotPassword: forgotPasswordSchema,
  resetPassword: resetPasswordSchema,
  verifyEmail: verifyEmailSchema,
  resendVerification: resendVerificationSchema,
  updateEmail: updateEmailSchema,
  refreshToken: refreshTokenSchema,
  adminCreateUser: adminCreateUserSchema,
  adminUpdateUser: adminUpdateUserSchema,
  updateUserRole: updateUserRoleSchema,
  updateUserStatus: updateUserStatusSchema,
  userListQuery: userListQuerySchema,
  address: addressSchema,
  updateAddress: updateAddressSchema,
};
