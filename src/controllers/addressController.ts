// apps/backend/src/controllers/addressController.ts

import { Request, Response } from 'express';
import { AddressService } from '../services/addressService';

const addressService = new AddressService();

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

/**
 * GET /addresses
 * Get all addresses for the authenticated user
 */
export const getAddresses = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const { type } = req.query;

    let addresses;
    if (type && (type === 'shipping' || type === 'billing')) {
      addresses = await addressService.getUserAddressesByType(
        req.user.id,
        type
      );
    } else {
      addresses = await addressService.getUserAddresses(req.user.id);
    }

    const addressCounts = await addressService.getAddressCounts(req.user.id);

    res.status(200).json({
      success: true,
      data: {
        addresses,
        count: addresses.length,
      },
      meta: {
        user_role: req.user.role_name,
        address_counts: addressCounts,
        filter_applied: type || 'all',
      },
    });
  } catch (error: any) {
    console.error('Error in getAddresses:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch addresses',
      code: 'ADDRESSES_FETCH_ERROR',
    });
  }
};

/**
 * GET /addresses/:id
 * Get single address by ID
 */
export const getAddress = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const { id } = req.params;
    const addressId = parseInt(id);

    if (isNaN(addressId)) {
      res.status(400).json({
        success: false,
        message: 'Invalid address ID',
        code: 'INVALID_ADDRESS_ID',
      });
      return;
    }

    const address = await addressService.getAddressById(addressId, req.user.id);

    if (!address) {
      res.status(404).json({
        success: false,
        message: 'Address not found or access denied',
        code: 'ADDRESS_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: address,
      meta: {
        user_role: req.user.role_name,
        formatted_display: addressService.formatAddressDisplay(address),
      },
    });
  } catch (error: any) {
    console.error('Error in getAddress:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch address',
      code: 'ADDRESS_FETCH_ERROR',
    });
  }
};

/**
 * GET /addresses/default/:type
 * Get default address by type (shipping or billing)
 */
export const getDefaultAddress = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const { type } = req.params;

    if (type !== 'shipping' && type !== 'billing') {
      res.status(400).json({
        success: false,
        message: 'Address type must be either "shipping" or "billing"',
        code: 'INVALID_ADDRESS_TYPE',
      });
      return;
    }

    const defaultAddress = await addressService.getDefaultAddress(
      req.user.id,
      type
    );

    if (!defaultAddress) {
      res.status(404).json({
        success: false,
        message: `No default ${type} address found`,
        code: 'DEFAULT_ADDRESS_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: defaultAddress,
      meta: {
        user_role: req.user.role_name,
        address_type: type,
        formatted_display: addressService.formatAddressDisplay(defaultAddress),
      },
    });
  } catch (error: any) {
    console.error('Error in getDefaultAddress:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch default address',
      code: 'DEFAULT_ADDRESS_FETCH_ERROR',
    });
  }
};

/**
 * POST /addresses
 * Create new address
 */
export const createAddress = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const addressData = req.body;

    // Validate required fields
    const validationErrors = addressService.validateAddress(addressData);
    if (validationErrors.length > 0) {
      res.status(400).json({
        success: false,
        message: 'Address validation failed',
        code: 'VALIDATION_FAILED',
        errors: validationErrors,
      });
      return;
    }

    const newAddress = await addressService.createAddress(
      req.user.id,
      addressData
    );

    res.status(201).json({
      success: true,
      data: newAddress,
      meta: {
        message: 'Address created successfully',
        user_role: req.user.role_name,
        is_default: newAddress.is_default,
        formatted_display: addressService.formatAddressDisplay(newAddress),
      },
    });
  } catch (error: any) {
    console.error('Error in createAddress:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create address',
      code: 'ADDRESS_CREATE_ERROR',
    });
  }
};

/**
 * PUT /addresses/:id
 * Update existing address
 */
export const updateAddress = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const { id } = req.params;
    const addressId = parseInt(id);

    if (isNaN(addressId)) {
      res.status(400).json({
        success: false,
        message: 'Invalid address ID',
        code: 'INVALID_ADDRESS_ID',
      });
      return;
    }

    const updateData = req.body;

    // Validate update data
    const validationErrors = addressService.validateAddress(updateData);
    if (validationErrors.length > 0) {
      res.status(400).json({
        success: false,
        message: 'Address validation failed',
        code: 'VALIDATION_FAILED',
        errors: validationErrors,
      });
      return;
    }

    const updatedAddress = await addressService.updateAddress(
      addressId,
      req.user.id,
      updateData
    );

    if (!updatedAddress) {
      res.status(404).json({
        success: false,
        message: 'Address not found or access denied',
        code: 'ADDRESS_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: updatedAddress,
      meta: {
        message: 'Address updated successfully',
        user_role: req.user.role_name,
        formatted_display: addressService.formatAddressDisplay(updatedAddress),
      },
    });
  } catch (error: any) {
    console.error('Error in updateAddress:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update address',
      code: 'ADDRESS_UPDATE_ERROR',
    });
  }
};

/**
 * DELETE /addresses/:id
 * Delete address
 */
export const deleteAddress = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const { id } = req.params;
    const addressId = parseInt(id);

    if (isNaN(addressId)) {
      res.status(400).json({
        success: false,
        message: 'Invalid address ID',
        code: 'INVALID_ADDRESS_ID',
      });
      return;
    }

    const success = await addressService.deleteAddress(addressId, req.user.id);

    if (!success) {
      res.status(404).json({
        success: false,
        message: 'Address not found or access denied',
        code: 'ADDRESS_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Address deleted successfully',
      meta: {
        user_role: req.user.role_name,
      },
    });
  } catch (error: any) {
    console.error('Error in deleteAddress:', error);

    if (
      error.message.includes(
        'Cannot delete address that has been used in orders'
      )
    ) {
      res.status(409).json({
        success: false,
        message: 'Cannot delete address that has been used in orders',
        code: 'ADDRESS_IN_USE',
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: 'Failed to delete address',
      code: 'ADDRESS_DELETE_ERROR',
    });
  }
};

/**
 * PUT /addresses/:id/default
 * Set address as default for its type
 */
export const setDefaultAddress = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const { id } = req.params;
    const addressId = parseInt(id);

    if (isNaN(addressId)) {
      res.status(400).json({
        success: false,
        message: 'Invalid address ID',
        code: 'INVALID_ADDRESS_ID',
      });
      return;
    }

    const defaultAddress = await addressService.setDefaultAddress(
      addressId,
      req.user.id
    );

    if (!defaultAddress) {
      res.status(404).json({
        success: false,
        message: 'Address not found or access denied',
        code: 'ADDRESS_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: defaultAddress,
      meta: {
        message: `Address set as default ${defaultAddress.type} address`,
        user_role: req.user.role_name,
      },
    });
  } catch (error: any) {
    console.error('Error in setDefaultAddress:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to set default address',
      code: 'SET_DEFAULT_ERROR',
    });
  }
};

/**
 * GET /addresses/validate
 * Validate address data without saving
 */
export const validateAddressData = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const addressData = req.body;
    const validationErrors = addressService.validateAddress(addressData);

    res.status(200).json({
      success: true,
      data: {
        valid: validationErrors.length === 0,
        errors: validationErrors,
        formatted_preview:
          validationErrors.length === 0
            ? addressService.formatAddressDisplay({
                ...addressData,
                id: 0,
                user_id: req.user.id,
                is_default: false,
                created_at: new Date(),
              })
            : null,
      },
      meta: {
        user_role: req.user.role_name,
      },
    });
  } catch (error: any) {
    console.error('Error in validateAddressData:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to validate address data',
      code: 'ADDRESS_VALIDATION_ERROR',
    });
  }
};

/**
 * GET /addresses/summary
 * Get address summary for user (counts, has defaults, etc.)
 */
export const getAddressSummary = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const addressCounts = await addressService.getAddressCounts(req.user.id);
    const hasAddresses = await addressService.userHasAddresses(req.user.id);

    const defaultShipping = await addressService.getDefaultAddress(
      req.user.id,
      'shipping'
    );
    const defaultBilling = await addressService.getDefaultAddress(
      req.user.id,
      'billing'
    );

    res.status(200).json({
      success: true,
      data: {
        has_addresses: hasAddresses,
        counts: addressCounts,
        has_default_shipping: !!defaultShipping,
        has_default_billing: !!defaultBilling,
        checkout_ready: !!defaultShipping, // At minimum need shipping address
      },
      meta: {
        user_role: req.user.role_name,
      },
    });
  } catch (error: any) {
    console.error('Error in getAddressSummary:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch address summary',
      code: 'ADDRESS_SUMMARY_ERROR',
    });
  }
};

/**
 * POST /addresses/quick-add
 * Quick add address with smart defaults (for checkout flow)
 */
export const quickAddAddress = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const { use_for_both = false, ...addressData } = req.body;

    // Validate required fields
    const validationErrors = addressService.validateAddress(addressData);
    if (validationErrors.length > 0) {
      res.status(400).json({
        success: false,
        message: 'Address validation failed',
        code: 'VALIDATION_FAILED',
        errors: validationErrors,
      });
      return;
    }

    // Auto-fill name from user profile if not provided
    const enrichedAddressData = {
      ...addressData,
      first_name: addressData.first_name || req.user.first_name,
      last_name: addressData.last_name || req.user.last_name,
      type: addressData.type || 'shipping',
      is_default: true, // Make it default for quick add
    };

    const newAddress = await addressService.createAddress(
      req.user.id,
      enrichedAddressData
    );

    // If use_for_both is true, create a billing address copy
    let billingAddress = null;
    if (use_for_both && addressData.type !== 'billing') {
      try {
        billingAddress = await addressService.createAddress(req.user.id, {
          ...enrichedAddressData,
          type: 'billing',
          is_default: true,
        });
      } catch (error) {
        // Don't fail the whole request if billing address creation fails
        console.error('Failed to create billing address copy:', error);
      }
    }

    res.status(201).json({
      success: true,
      data: {
        shipping_address: newAddress,
        billing_address: billingAddress,
        use_for_both: !!billingAddress,
      },
      meta: {
        message: billingAddress
          ? 'Address created and set as default for both shipping and billing'
          : 'Address created and set as default',
        user_role: req.user.role_name,
        checkout_ready: true,
      },
    });
  } catch (error: any) {
    console.error('Error in quickAddAddress:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create address',
      code: 'QUICK_ADD_ERROR',
    });
  }
};
