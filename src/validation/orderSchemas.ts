// apps/backend/src/validation/orderSchemas.ts
// UPDATED: Added product_variant validation for new design+variant system

/*
 * INVENTORY/STOCK MANAGEMENT DECISION:
 *
 * This validation schema intentionally IGNORES stock/inventory management.
 * Stock validation has been excluded from the order flow for the following reasons:
 *
 * 1. Business Model: Products may be made-to-order, digital, or drop-shipped
 * 2. Database-Level Handling: Stock constraints should be handled at DB level if needed
 * 3. Simplification: Removes complex application-level inventory management
 *
 * If stock management needs to be re-introduced later:
 * - Add stock validation schemas here
 * - Update order creation flow to check availability
 * - Implement reservation/release mechanisms
 *
 * Current approach: Orders are validated for business rules and relationships,
 * but can proceed regardless of stock levels.
 */

import Joi from 'joi';

/**
 * Schema for validating product variant in order context (NEW)
 * Ensures complete relationship chain: variant → product → design/base_product/color
 */
export const orderItemVariantSchema = Joi.object({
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
  // Price validation for order history (stored at time of order)
  unit_price: Joi.number().positive().precision(2).required().messages({
    'number.positive': 'Unit price must be positive',
    'number.precision': 'Price can have at most 2 decimal places',
    'any.required': 'Unit price is required for order item',
  }),
  // Optional customization
  notes: Joi.string().trim().max(500).optional().allow('', null).messages({
    'string.max': 'Item notes cannot exceed 500 characters',
  }),
});

/**
 * Schema for validating cart items before order creation (NEW)
 * Validates cart contains valid product variants for checkout
 */
export const cartToOrderValidationSchema = Joi.object({
  validate_variants: Joi.boolean().default(true),
  validate_pricing: Joi.boolean().default(true),
  validate_business_rules: Joi.boolean().default(true),
  user_role: Joi.string()
    .valid('customer', 'wholesale', 'admin')
    .required()
    .messages({
      'any.only': 'User role must be one of: customer, wholesale, admin',
      'any.required': 'User role is required for pricing validation',
    }),
});

/**
 * Schema for order item creation with full variant context (NEW)
 */
export const createOrderItemSchema = Joi.object({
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
  // Historical pricing (captured at order time)
  unit_price: Joi.number().positive().precision(2).required().messages({
    'number.positive': 'Unit price must be positive',
    'number.precision': 'Price can have at most 2 decimal places',
    'any.required': 'Unit price is required',
  }),
  total_price: Joi.number().positive().precision(2).required().messages({
    'number.positive': 'Total price must be positive',
    'number.precision': 'Price can have at most 2 decimal places',
    'any.required': 'Total price is required',
  }),
}).custom((value, helpers) => {
  // Validate that total_price = unit_price * quantity
  const expectedTotal = (value.unit_price * value.quantity).toFixed(2);
  const actualTotal = value.total_price.toFixed(2);

  if (expectedTotal !== actualTotal) {
    return helpers.message({
      custom: `Total price (${actualTotal}) must equal unit price (${value.unit_price}) × quantity (${value.quantity}) = ${expectedTotal}`,
    });
  }

  return value;
});

/**
 * Schema for validating product variant relationships (NEW)
 * Ensures variant has valid product → design/base_product → color chain
 */
export const variantRelationshipValidationSchema = Joi.object({
  product_variant_id: Joi.number().integer().min(1).required(),

  // Expected relationship data (for validation)
  expected_product_id: Joi.number().integer().min(1).optional(),
  expected_design_id: Joi.number().integer().min(1).optional().allow(null),
  expected_base_product_id: Joi.number().integer().min(1).optional(),
  expected_color_id: Joi.number().integer().min(1).optional(),

  // Validation flags
  validate_active_status: Joi.boolean().default(true),
  validate_product_active: Joi.boolean().default(true),
  validate_design_active: Joi.boolean().default(true),
  validate_base_product_active: Joi.boolean().default(true),
  validate_color_active: Joi.boolean().default(true),
});

/**
 * Schema for role-based pricing validation (NEW)
 * Ensures pricing matches user role (customer = 2x wholesale)
 */
export const rolePricingValidationSchema = Joi.object({
  user_role: Joi.string().valid('customer', 'wholesale', 'admin').required(),
  product_variant_id: Joi.number().integer().min(1).required(),
  expected_price: Joi.number().positive().precision(2).required(),

  // Pricing context
  wholesale_price: Joi.number().positive().precision(2).required(),
  customer_price: Joi.number().positive().precision(2).required(),
  discount_pct: Joi.number().min(0).max(100).precision(2).default(0),
  sale_pct: Joi.number().min(0).max(100).precision(2).default(0),

  // Validation flags
  strict_pricing: Joi.boolean().default(true),
  allow_admin_override: Joi.boolean().default(true),
}).custom((value, helpers) => {
  // Business rule: Customer price = Wholesale price × 2
  const expectedCustomerPrice = (value.wholesale_price * 2).toFixed(2);
  const actualCustomerPrice = value.customer_price.toFixed(2);

  if (expectedCustomerPrice !== actualCustomerPrice) {
    return helpers.message({
      custom: `Customer price (${actualCustomerPrice}) must be exactly 2x wholesale price (${value.wholesale_price}) = ${expectedCustomerPrice}`,
    });
  }

  // Business rule: Discounts and sales are mutually exclusive
  if (value.discount_pct > 0 && value.sale_pct > 0) {
    return helpers.message({
      custom: 'Cannot have both discount and sale percentages applied',
    });
  }

  // Role-based pricing validation
  let expectedPrice = value.customer_price; // Default to customer price

  if (value.user_role === 'wholesale') {
    expectedPrice = value.wholesale_price;
  } else if (value.user_role === 'admin' && value.allow_admin_override) {
    // Admin can see any price, skip validation
    return value;
  }

  // Apply discounts/sales to expected price
  if (value.discount_pct > 0) {
    expectedPrice = expectedPrice * (1 - value.discount_pct / 100);
  } else if (value.sale_pct > 0) {
    expectedPrice = expectedPrice * (1 - value.sale_pct / 100);
  }

  const expectedPriceRounded = parseFloat(expectedPrice.toFixed(2));
  const actualPriceRounded = parseFloat(value.expected_price.toFixed(2));

  if (value.strict_pricing && expectedPriceRounded !== actualPriceRounded) {
    return helpers.message({
      custom: `Expected price (${value.expected_price}) does not match calculated price (${expectedPriceRounded}) for role: ${value.user_role}`,
    });
  }

  return value;
});

/**
 * Schema for business rules validation (NEW)
 * Validates design+variant business rules
 */
export const businessRulesValidationSchema = Joi.object({
  product_variant_id: Joi.number().integer().min(1).required(),

  // Product context
  is_standalone_product: Joi.boolean().required(),
  has_design: Joi.boolean().required(),
  discount_pct: Joi.number().min(0).max(100).precision(2).default(0),
  sale_pct: Joi.number().min(0).max(100).precision(2).default(0),

  // Validation settings
  enforce_discount_rules: Joi.boolean().default(true),
  enforce_design_rules: Joi.boolean().default(true),
}).custom((value, helpers) => {
  // Business rule: Only standalone products can have discounts/sales
  if (value.enforce_discount_rules && !value.is_standalone_product) {
    if (value.discount_pct > 0 || value.sale_pct > 0) {
      return helpers.message({
        custom: 'Only standalone products can have discounts or sales applied',
      });
    }
  }

  // Business rule: Non-standalone products must have design
  if (
    value.enforce_design_rules &&
    !value.is_standalone_product &&
    !value.has_design
  ) {
    return helpers.message({
      custom: 'Non-standalone products must have an associated design',
    });
  }

  // Business rule: Standalone products should not have design
  if (
    value.enforce_design_rules &&
    value.is_standalone_product &&
    value.has_design
  ) {
    return helpers.message({
      custom: 'Standalone products should not have an associated design',
    });
  }

  return value;
});

/**
 * Enhanced create order schema with variant validation (UPDATED)
 */
export const createOrderWithVariantsSchema = Joi.object({
  shipping_address_id: Joi.number().integer().min(1).required().messages({
    'number.base': 'Shipping address ID must be a number',
    'number.integer': 'Shipping address ID must be an integer',
    'number.min': 'Shipping address ID must be positive',
    'any.required': 'Shipping address ID is required',
  }),
  billing_address_id: Joi.number().integer().min(1).optional().messages({
    'number.base': 'Billing address ID must be a number',
    'number.integer': 'Billing address ID must be an integer',
    'number.min': 'Billing address ID must be positive',
  }),
  notes: Joi.string().trim().max(1000).optional().allow('', null).messages({
    'string.max': 'Order notes cannot exceed 1000 characters',
  }),
  payment_method: Joi.string()
    .valid('stripe', 'paypal', 'bank_transfer', 'cash_on_delivery')
    .default('stripe')
    .messages({
      'any.only':
        'Payment method must be one of: stripe, paypal, bank_transfer, cash_on_delivery',
    }),
  coupon_code: Joi.string().trim().max(50).optional().messages({
    'string.max': 'Coupon code cannot exceed 50 characters',
  }),
  special_instructions: Joi.string()
    .trim()
    .max(500)
    .optional()
    .allow('', null)
    .messages({
      'string.max': 'Special instructions cannot exceed 500 characters',
    }),

  // NEW: Variant validation options
  validate_cart_variants: Joi.boolean().default(true),
  validate_pricing: Joi.boolean().default(true),
  validate_business_rules: Joi.boolean().default(true),
  user_role_context: Joi.string()
    .valid('customer', 'wholesale', 'admin')
    .required(),
});

/**
 * Schema for order analytics with variant breakdown (NEW)
 */
export const orderAnalyticsWithVariantsSchema = Joi.object({
  period: Joi.string()
    .valid('day', 'week', 'month', 'quarter', 'year')
    .default('month'),
  date_from: Joi.date().iso().optional(),
  date_to: Joi.date().iso().min(Joi.ref('date_from')).optional(),

  // NEW: Variant-specific analytics
  group_by: Joi.string()
    .valid(
      'status',
      'payment_method',
      'user_role',
      'design',
      'base_product',
      'color',
      'product_variant'
    )
    .optional(),

  // Filter options
  design_id: Joi.number().integer().min(1).optional(),
  base_product_id: Joi.number().integer().min(1).optional(),
  color_id: Joi.number().integer().min(1).optional(),
  is_standalone_only: Joi.boolean().optional(),

  include_cancelled: Joi.boolean().default(false),
  currency: Joi.string().valid('AUD', 'USD').default('AUD'),
});

// Update the original createOrderSchema to include reference
export const createOrderSchema = createOrderWithVariantsSchema;

/**
 * Schema for order ID parameter validation
 */
export const orderIdParamSchema = Joi.object({
  id: Joi.number().integer().min(1).required().messages({
    'number.base': 'Order ID must be a number',
    'number.integer': 'Order ID must be an integer',
    'number.min': 'Order ID must be positive',
    'any.required': 'Order ID is required',
  }),
});

/**
 * Schema for order listing query parameters
 */
export const orderListQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).max(1000).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  status: Joi.string()
    .valid(
      'pending',
      'confirmed',
      'processing',
      'shipped',
      'delivered',
      'cancelled',
      'refunded'
    )
    .optional()
    .messages({
      'any.only':
        'Status must be one of: pending, confirmed, processing, shipped, delivered, cancelled, refunded',
    }),
  payment_status: Joi.string()
    .valid(
      'pending',
      'processing',
      'succeeded',
      'failed',
      'cancelled',
      'refunded'
    )
    .optional()
    .messages({
      'any.only':
        'Payment status must be one of: pending, processing, succeeded, failed, cancelled, refunded',
    }),
  sort_by: Joi.string()
    .valid('created_at', 'total_amount', 'order_number', 'status')
    .default('created_at'),
  sort_order: Joi.string().valid('asc', 'desc').default('desc'),
  date_from: Joi.date().iso().optional(),
  date_to: Joi.date().iso().min(Joi.ref('date_from')).optional().messages({
    'date.min': 'End date must be after start date',
  }),
  user_id: Joi.number().integer().min(1).optional(), // Admin only
  min_amount: Joi.number().positive().optional(),
  max_amount: Joi.number()
    .positive()
    .min(Joi.ref('min_amount'))
    .optional()
    .messages({
      'number.min': 'Maximum amount must be greater than minimum amount',
    }),
});

/**
 * Schema for updating order status (Admin only)
 */
export const updateOrderStatusSchema = Joi.object({
  status: Joi.string()
    .valid(
      'pending',
      'confirmed',
      'processing',
      'shipped',
      'delivered',
      'cancelled',
      'refunded'
    )
    .required()
    .messages({
      'any.only':
        'Status must be one of: pending, confirmed, processing, shipped, delivered, cancelled, refunded',
      'any.required': 'Status is required',
    }),
  notes: Joi.string().trim().max(500).optional().allow('', null).messages({
    'string.max': 'Status update notes cannot exceed 500 characters',
  }),
  tracking_number: Joi.string()
    .trim()
    .max(100)
    .optional()
    .when('status', {
      is: 'shipped',
      then: Joi.string().required().messages({
        'any.required': 'Tracking number is required when status is shipped',
      }),
      otherwise: Joi.optional(),
    })
    .messages({
      'string.max': 'Tracking number cannot exceed 100 characters',
    }),
  carrier: Joi.string()
    .trim()
    .max(100)
    .optional()
    .when('status', {
      is: 'shipped',
      then: Joi.string().required().messages({
        'any.required': 'Carrier is required when status is shipped',
      }),
      otherwise: Joi.optional(),
    })
    .messages({
      'string.max': 'Carrier name cannot exceed 100 characters',
    }),
  estimated_delivery: Joi.date()
    .iso()
    .min('now')
    .optional()
    .when('status', {
      is: 'shipped',
      then: Joi.date().optional(),
      otherwise: Joi.optional(),
    })
    .messages({
      'date.min': 'Estimated delivery must be in the future',
    }),
});

/**
 * Schema for cancelling an order
 */
export const cancelOrderSchema = Joi.object({
  reason: Joi.string()
    .valid(
      'customer_request',
      'payment_failed',
      'inventory_unavailable',
      'shipping_issues',
      'quality_concerns',
      'duplicate_order',
      'other'
    )
    .required()
    .messages({
      'any.only': 'Cancellation reason must be one of the valid options',
      'any.required': 'Cancellation reason is required',
    }),
  details: Joi.string().trim().max(500).optional().allow('', null).messages({
    'string.max': 'Cancellation details cannot exceed 500 characters',
  }),
  refund_amount: Joi.number().positive().optional().messages({
    'number.positive': 'Refund amount must be positive',
  }),
  notify_customer: Joi.boolean().default(true),
});

/**
 * Schema for order search and filtering
 */
export const orderSearchSchema = Joi.object({
  q: Joi.string().trim().min(1).max(100).optional().messages({
    'string.min': 'Search query must be at least 1 character',
    'string.max': 'Search query must not exceed 100 characters',
  }),
  order_number: Joi.string().trim().max(50).optional(),
  customer_email: Joi.string().email().optional(),
  customer_name: Joi.string().trim().max(100).optional(),
  product_name: Joi.string().trim().max(100).optional(),
  sku: Joi.string().trim().max(50).optional(),
});

/**
 * Schema for order statistics query (Admin only)
 */
export const orderStatsQuerySchema = orderAnalyticsWithVariantsSchema;

/**
 * Schema for order invoice generation
 */
export const orderInvoiceSchema = Joi.object({
  format: Joi.string().valid('pdf', 'html', 'json').default('pdf'),
  include_tax_breakdown: Joi.boolean().default(true),
  include_shipping_details: Joi.boolean().default(true),
  include_payment_details: Joi.boolean().default(true),
  template: Joi.string()
    .valid('standard', 'detailed', 'minimal')
    .default('standard'),
  send_email: Joi.boolean().default(false),
  email_subject: Joi.string().trim().max(200).optional().when('send_email', {
    is: true,
    then: Joi.string().required(),
    otherwise: Joi.optional(),
  }),
});

/**
 * Schema for order export (Admin only)
 */
export const orderExportSchema = Joi.object({
  format: Joi.string().valid('csv', 'xlsx', 'json', 'pdf').default('csv'),
  date_from: Joi.date().iso().required().messages({
    'any.required': 'Start date is required for export',
  }),
  date_to: Joi.date().iso().min(Joi.ref('date_from')).required().messages({
    'date.min': 'End date must be after start date',
    'any.required': 'End date is required for export',
  }),
  status_filter: Joi.array()
    .items(
      Joi.string().valid(
        'pending',
        'confirmed',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
        'refunded'
      )
    )
    .optional(),
  include_customer_details: Joi.boolean().default(true),
  include_product_details: Joi.boolean().default(true),
  include_financial_details: Joi.boolean().default(true),
  max_records: Joi.number().integer().min(1).max(50000).default(10000),
});

/**
 * Schema for order refund processing
 */
export const orderRefundSchema = Joi.object({
  refund_type: Joi.string()
    .valid('full', 'partial', 'shipping_only')
    .required()
    .messages({
      'any.only': 'Refund type must be one of: full, partial, shipping_only',
      'any.required': 'Refund type is required',
    }),
  refund_amount: Joi.number()
    .positive()
    .when('refund_type', {
      is: 'partial',
      then: Joi.number().required().messages({
        'any.required': 'Refund amount is required for partial refunds',
      }),
      otherwise: Joi.optional(),
    })
    .messages({
      'number.positive': 'Refund amount must be positive',
    }),
  reason: Joi.string()
    .valid(
      'customer_request',
      'product_defect',
      'wrong_item_sent',
      'damaged_in_shipping',
      'quality_issues',
      'late_delivery',
      'other'
    )
    .required()
    .messages({
      'any.only': 'Refund reason must be one of the valid options',
      'any.required': 'Refund reason is required',
    }),
  notes: Joi.string().trim().max(500).optional().allow('', null).messages({
    'string.max': 'Refund notes cannot exceed 500 characters',
  }),
  notify_customer: Joi.boolean().default(true),
  process_immediately: Joi.boolean().default(false),
});

/**
 * Schema for order tracking information
 */
export const orderTrackingSchema = Joi.object({
  tracking_number: Joi.string().trim().min(1).max(100).required().messages({
    'string.empty': 'Tracking number is required',
    'string.max': 'Tracking number cannot exceed 100 characters',
    'any.required': 'Tracking number is required',
  }),
  carrier: Joi.string().trim().min(1).max(100).required().messages({
    'string.empty': 'Carrier is required',
    'string.max': 'Carrier name cannot exceed 100 characters',
    'any.required': 'Carrier is required',
  }),
  tracking_url: Joi.string().uri().max(500).optional().messages({
    'string.uri': 'Tracking URL must be a valid URL',
    'string.max': 'Tracking URL cannot exceed 500 characters',
  }),
  shipped_date: Joi.date().iso().max('now').default('now').messages({
    'date.max': 'Shipped date cannot be in the future',
  }),
  estimated_delivery: Joi.date().iso().min('now').optional().messages({
    'date.min': 'Estimated delivery must be in the future',
  }),
});

/**
 * Schema for order notes/comments
 */
export const orderNoteSchema = Joi.object({
  note: Joi.string().trim().min(1).max(1000).required().messages({
    'string.empty': 'Note content is required',
    'string.min': 'Note must be at least 1 character',
    'string.max': 'Note cannot exceed 1000 characters',
    'any.required': 'Note content is required',
  }),
  note_type: Joi.string()
    .valid('internal', 'customer', 'system')
    .default('internal')
    .messages({
      'any.only': 'Note type must be one of: internal, customer, system',
    }),
  is_important: Joi.boolean().default(false),
  notify_customer: Joi.boolean()
    .default(false)
    .when('note_type', {
      is: 'customer',
      then: Joi.boolean().default(true),
      otherwise: Joi.boolean().default(false),
    }),
});

/**
 * Schema for order bulk operations (Admin only)
 */
export const orderBulkActionSchema = Joi.object({
  order_ids: Joi.array()
    .items(Joi.number().integer().min(1))
    .min(1)
    .max(100)
    .unique()
    .required()
    .messages({
      'array.min': 'At least one order ID is required',
      'array.max': 'Cannot process more than 100 orders at once',
      'array.unique': 'Order IDs must be unique',
      'any.required': 'Order IDs array is required',
    }),
  action: Joi.string()
    .valid(
      'confirm',
      'cancel',
      'mark_shipped',
      'mark_delivered',
      'export',
      'send_notification'
    )
    .required()
    .messages({
      'any.only': 'Action must be one of the valid bulk actions',
      'any.required': 'Action is required',
    }),
  action_data: Joi.object().optional(), // Flexible data based on action type
  reason: Joi.string().trim().max(255).optional().messages({
    'string.max': 'Reason cannot exceed 255 characters',
  }),
  notify_customers: Joi.boolean().default(true),
});

/**
 * Custom validation functions for order business rules
 */
export const orderValidationRules = {
  /**
   * Validate order status transitions
   */
  validateStatusTransition: (
    currentStatus: string,
    newStatus: string
  ): boolean => {
    const validTransitions: { [key: string]: string[] } = {
      pending: ['confirmed', 'cancelled'],
      confirmed: ['processing', 'cancelled'],
      processing: ['shipped', 'cancelled'],
      shipped: ['delivered'],
      delivered: ['refunded'],
      cancelled: [],
      refunded: [],
    };
    return validTransitions[currentStatus]?.includes(newStatus) || false;
  },

  /**
   * Validate refund amount against order total
   */
  validateRefundAmount: (refundAmount: number, orderTotal: number): boolean => {
    return refundAmount > 0 && refundAmount <= orderTotal;
  },

  /**
   * Validate order timing constraints
   */
  validateOrderTiming: (
    orderDate: Date,
    maxDaysForCancellation: number = 30
  ): boolean => {
    const daysDiff = (Date.now() - orderDate.getTime()) / (1000 * 60 * 60 * 24);
    return daysDiff <= maxDaysForCancellation;
  },

  /**
   * NEW: Validate product variant relationship
   */
  validateVariantRelationship: (
    variantId: number,
    expectedProductId?: number,
    expectedDesignId?: number,
    expectedBaseProductId?: number,
    expectedColorId?: number
  ): boolean => {
    // This would typically query the database to validate relationships
    // Implementation depends on database access patterns
    return true; // Placeholder - actual implementation would check DB
  },

  /**
   * NEW: Validate role-based pricing
   */
  validateRoleBasedPricing: (
    userRole: string,
    wholesalePrice: number,
    customerPrice: number,
    expectedPrice: number,
    discountPct: number = 0,
    salePct: number = 0
  ): boolean => {
    // Validate 2x pricing rule
    if (customerPrice !== wholesalePrice * 2) {
      return false;
    }

    // Calculate expected price based on role
    let calculatedPrice =
      userRole === 'wholesale' ? wholesalePrice : customerPrice;

    // Apply discounts/sales
    if (discountPct > 0) {
      calculatedPrice = calculatedPrice * (1 - discountPct / 100);
    } else if (salePct > 0) {
      calculatedPrice = calculatedPrice * (1 - salePct / 100);
    }

    // Allow for small floating point differences
    return Math.abs(calculatedPrice - expectedPrice) < 0.01;
  },

  /**
   * NEW: Validate business rules for variants
   */
  validateVariantBusinessRules: (
    isStandaloneProduct: boolean,
    hasDesign: boolean,
    discountPct: number = 0,
    salePct: number = 0
  ): boolean => {
    // Only standalone products can have discounts/sales
    if (!isStandaloneProduct && (discountPct > 0 || salePct > 0)) {
      return false;
    }

    // Discounts and sales are mutually exclusive
    if (discountPct > 0 && salePct > 0) {
      return false;
    }

    // Non-standalone products must have design
    if (!isStandaloneProduct && !hasDesign) {
      return false;
    }

    // Standalone products should not have design
    if (isStandaloneProduct && hasDesign) {
      return false;
    }

    return true;
  },
};

/**
 * Common error messages for order validation (UPDATED)
 */
export const orderErrorMessages = {
  INVALID_ORDER_ID: 'Invalid order ID provided',
  SHIPPING_ADDRESS_REQUIRED: 'Shipping address is required',
  INVALID_ADDRESS: 'Invalid address provided',
  INVALID_PAYMENT_METHOD: 'Invalid payment method',
  INVALID_STATUS: 'Invalid order status',
  INVALID_STATUS_TRANSITION: 'Invalid status transition',
  ORDER_NOT_FOUND: 'Order not found',
  ORDER_ALREADY_CANCELLED: 'Order is already cancelled',
  ORDER_CANNOT_BE_CANCELLED: 'Order cannot be cancelled in current status',
  INVALID_REFUND_AMOUNT: 'Invalid refund amount',
  TRACKING_REQUIRED: 'Tracking information required for shipped orders',
  BULK_OPERATION_FAILED: 'Bulk operation failed',
  EXPORT_DATE_RANGE_TOO_LARGE: 'Export date range is too large',

  // NEW: Product variant validation errors
  INVALID_PRODUCT_VARIANT_ID: 'Invalid product variant ID provided',
  PRODUCT_VARIANT_NOT_FOUND: 'Product variant not found or inactive',
  PRODUCT_VARIANT_INACTIVE: 'Product variant is not active',
  INVALID_VARIANT_RELATIONSHIP: 'Product variant relationship chain is invalid',
  INVALID_PRICING_FOR_ROLE: 'Pricing does not match user role',
  CUSTOMER_PRICE_NOT_2X_WHOLESALE:
    'Customer price must be exactly 2x wholesale price',
  DISCOUNT_AND_SALE_EXCLUSIVE: 'Cannot have both discount and sale applied',
  DISCOUNTS_ONLY_FOR_STANDALONE:
    'Only standalone products can have discounts or sales',
  DESIGN_REQUIRED_FOR_NON_STANDALONE:
    'Non-standalone products must have an associated design',
  NO_DESIGN_FOR_STANDALONE:
    'Standalone products should not have an associated design',
  PRODUCT_NOT_ACTIVE: 'Associated product is not active',
  DESIGN_NOT_ACTIVE: 'Associated design is not active',
  BASE_PRODUCT_NOT_ACTIVE: 'Associated base product is not active',
  COLOR_NOT_ACTIVE: 'Associated color is not active',
  PRICE_CALCULATION_MISMATCH: 'Order item price calculation is incorrect',
  CART_VALIDATION_FAILED: 'Cart validation failed before order creation',
  VARIANT_BUSINESS_RULES_VIOLATED: 'Product variant violates business rules',

  // Legacy support (for backwards compatibility)
  INVALID_PRODUCT_ID: 'Invalid product variant ID provided',
  PRODUCT_NOT_FOUND: 'Product variant not found or inactive',
  INSUFFICIENT_STOCK:
    'This validation has been disabled - stock is not tracked',
};

/**
 * Export grouped schemas for easy importing
 */
export const orderValidationSchemas = {
  // Core order operations
  createOrder: createOrderSchema,
  createOrderWithVariants: createOrderWithVariantsSchema,
  updateOrderStatus: updateOrderStatusSchema,
  cancelOrder: cancelOrderSchema,
  orderRefund: orderRefundSchema,

  // Order items and variants (NEW)
  orderItemVariant: orderItemVariantSchema,
  createOrderItem: createOrderItemSchema,
  cartToOrderValidation: cartToOrderValidationSchema,
  variantRelationshipValidation: variantRelationshipValidationSchema,
  rolePricingValidation: rolePricingValidationSchema,
  businessRulesValidation: businessRulesValidationSchema,

  // Query and search
  orderList: orderListQuerySchema,
  orderSearch: orderSearchSchema,
  orderStats: orderStatsQuerySchema,
  orderAnalyticsWithVariants: orderAnalyticsWithVariantsSchema,

  // Administrative
  orderInvoice: orderInvoiceSchema,
  orderExport: orderExportSchema,
  orderTracking: orderTrackingSchema,
  orderNote: orderNoteSchema,
  orderBulkAction: orderBulkActionSchema,

  // Parameters
  orderIdParam: orderIdParamSchema,
};
