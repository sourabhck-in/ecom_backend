// apps/backend/src/services/addressService.ts

import { query, transaction } from '../config/database';

export interface Address {
  id: number;
  user_id: number;
  type: 'shipping' | 'billing';
  first_name: string | null;
  last_name: string | null;
  company: string | null;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  is_default: boolean;
  created_at: Date;
}

export interface CreateAddressRequest {
  type?: 'shipping' | 'billing';
  first_name?: string;
  last_name?: string;
  company?: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postal_code: string;
  country?: string;
  is_default?: boolean;
}

export interface UpdateAddressRequest {
  type?: 'shipping' | 'billing';
  first_name?: string;
  last_name?: string;
  company?: string;
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  country?: string;
  is_default?: boolean;
}

export class AddressService {
  /**
   * Get all addresses for a user
   */
  async getUserAddresses(userId: number): Promise<Address[]> {
    const addressQuery = `
      SELECT * FROM addresses 
      WHERE user_id = $1 
      ORDER BY is_default DESC, type, created_at DESC
    `;

    try {
      const result = await query(addressQuery, [userId]);
      return result.rows;
    } catch (error: any) {
      console.error('Error fetching user addresses:', error);
      throw new Error('Failed to fetch addresses');
    }
  }

  /**
   * Get addresses by type (shipping or billing)
   */
  async getUserAddressesByType(
    userId: number,
    type: 'shipping' | 'billing'
  ): Promise<Address[]> {
    const addressQuery = `
      SELECT * FROM addresses 
      WHERE user_id = $1 AND type = $2 
      ORDER BY is_default DESC, created_at DESC
    `;

    try {
      const result = await query(addressQuery, [userId, type]);
      return result.rows;
    } catch (error: any) {
      console.error('Error fetching user addresses by type:', error);
      throw new Error('Failed to fetch addresses');
    }
  }

  /**
   * Get address by ID (with user ownership verification)
   */
  async getAddressById(
    addressId: number,
    userId: number
  ): Promise<Address | null> {
    const addressQuery = `
      SELECT * FROM addresses 
      WHERE id = $1 AND user_id = $2
    `;

    try {
      const result = await query(addressQuery, [addressId, userId]);
      return result.rows.length > 0 ? result.rows[0] : null;
    } catch (error: any) {
      console.error('Error fetching address by ID:', error);
      throw new Error('Failed to fetch address');
    }
  }

  /**
   * Get default address for user by type
   */
  async getDefaultAddress(
    userId: number,
    type: 'shipping' | 'billing'
  ): Promise<Address | null> {
    const addressQuery = `
      SELECT * FROM addresses 
      WHERE user_id = $1 AND type = $2 AND is_default = true
      LIMIT 1
    `;

    try {
      const result = await query(addressQuery, [userId, type]);
      return result.rows.length > 0 ? result.rows[0] : null;
    } catch (error: any) {
      console.error('Error fetching default address:', error);
      throw new Error('Failed to fetch default address');
    }
  }

  /**
   * Create new address
   */
  async createAddress(
    userId: number,
    addressData: CreateAddressRequest
  ): Promise<Address> {
    return transaction(async client => {
      const {
        type = 'shipping',
        first_name,
        last_name,
        company,
        line1,
        line2,
        city,
        state,
        postal_code,
        country = 'Australia',
        is_default = false,
      } = addressData;

      // If this is being set as default, unset other defaults of the same type
      if (is_default) {
        await this.unsetDefaultAddresses(client, userId, type);
      }

      // If this is the user's first address of this type, make it default
      const existingAddressesQuery = `
        SELECT COUNT(*) as count FROM addresses 
        WHERE user_id = $1 AND type = $2
      `;
      const existingResult = await client.query(existingAddressesQuery, [
        userId,
        type,
      ]);
      const hasExistingAddresses = parseInt(existingResult.rows[0].count) > 0;
      const shouldBeDefault = is_default || !hasExistingAddresses;

      const createAddressQuery = `
        INSERT INTO addresses (
          user_id, type, first_name, last_name, company, 
          line1, line2, city, state, postal_code, country, is_default
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING *
      `;

      const result = await client.query(createAddressQuery, [
        userId,
        type,
        first_name || null,
        last_name || null,
        company || null,
        line1,
        line2 || null,
        city,
        state,
        postal_code,
        country,
        shouldBeDefault,
      ]);

      return result.rows[0];
    });
  }

  /**
   * Update existing address
   */
  async updateAddress(
    addressId: number,
    userId: number,
    updateData: UpdateAddressRequest
  ): Promise<Address | null> {
    return transaction(async client => {
      // First verify the address belongs to the user
      const verifyQuery =
        'SELECT * FROM addresses WHERE id = $1 AND user_id = $2';
      const verifyResult = await client.query(verifyQuery, [addressId, userId]);

      if (verifyResult.rows.length === 0) {
        throw new Error('Address not found or access denied');
      }

      const currentAddress = verifyResult.rows[0];

      // If setting as default, unset other defaults of the same type
      if (updateData.is_default === true) {
        const addressType = updateData.type || currentAddress.type;
        await this.unsetDefaultAddresses(client, userId, addressType);
      }

      // Build update query dynamically
      const fields: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      Object.entries(updateData).forEach(([key, value]) => {
        if (value !== undefined) {
          fields.push(`${key} = $${paramIndex}`);
          values.push(value);
          paramIndex++;
        }
      });

      if (fields.length === 0) {
        return currentAddress; // No changes to make
      }

      values.push(addressId, userId);
      const updateQuery = `
        UPDATE addresses 
        SET ${fields.join(', ')}
        WHERE id = $${paramIndex} AND user_id = $${paramIndex + 1}
        RETURNING *
      `;

      const result = await client.query(updateQuery, values);
      return result.rows.length > 0 ? result.rows[0] : null;
    });
  }

  /**
   * Delete address
   */
  async deleteAddress(addressId: number, userId: number): Promise<boolean> {
    return transaction(async client => {
      // First verify the address belongs to the user and get its details
      const verifyQuery =
        'SELECT * FROM addresses WHERE id = $1 AND user_id = $2';
      const verifyResult = await client.query(verifyQuery, [addressId, userId]);

      if (verifyResult.rows.length === 0) {
        throw new Error('Address not found or access denied');
      }

      const addressToDelete = verifyResult.rows[0];

      // Check if this address is being used in any orders
      const orderUsageQuery = `
        SELECT COUNT(*) as count FROM orders 
        WHERE shipping_address_id = $1 OR billing_address_id = $1
      `;
      const usageResult = await client.query(orderUsageQuery, [addressId]);
      const isUsedInOrders = parseInt(usageResult.rows[0].count) > 0;

      if (isUsedInOrders) {
        throw new Error('Cannot delete address that has been used in orders');
      }

      // Delete the address
      const deleteQuery =
        'DELETE FROM addresses WHERE id = $1 AND user_id = $2';
      const deleteResult = await client.query(deleteQuery, [addressId, userId]);

      // If we deleted the default address, set another address as default
      if (addressToDelete.is_default && deleteResult.rowCount > 0) {
        await this.setNewDefaultAddress(client, userId, addressToDelete.type);
      }

      return (deleteResult.rowCount || 0) > 0;
    });
  }

  /**
   * Set address as default (unsets other defaults of same type)
   */
  async setDefaultAddress(
    addressId: number,
    userId: number
  ): Promise<Address | null> {
    return transaction(async client => {
      // First verify the address belongs to the user
      const verifyQuery =
        'SELECT * FROM addresses WHERE id = $1 AND user_id = $2';
      const verifyResult = await client.query(verifyQuery, [addressId, userId]);

      if (verifyResult.rows.length === 0) {
        throw new Error('Address not found or access denied');
      }

      const address = verifyResult.rows[0];

      // Unset other defaults of the same type
      await this.unsetDefaultAddresses(client, userId, address.type);

      // Set this address as default
      const updateQuery = `
        UPDATE addresses 
        SET is_default = true 
        WHERE id = $1 AND user_id = $2
        RETURNING *
      `;

      const result = await client.query(updateQuery, [addressId, userId]);
      return result.rows.length > 0 ? result.rows[0] : null;
    });
  }

  /**
   * Validate address format (basic validation)
   */
  validateAddress(
    addressData: CreateAddressRequest | UpdateAddressRequest
  ): string[] {
    const errors: string[] = [];

    // Required fields for create
    if ('line1' in addressData && addressData.line1 !== undefined) {
      if (!addressData.line1?.trim()) {
        errors.push('Address line 1 is required');
      }
    }

    if ('city' in addressData && addressData.city !== undefined) {
      if (!addressData.city?.trim()) {
        errors.push('City is required');
      }
    }

    if ('state' in addressData && addressData.state !== undefined) {
      if (!addressData.state?.trim()) {
        errors.push('State is required');
      }
    }

    if ('postal_code' in addressData && addressData.postal_code !== undefined) {
      if (!addressData.postal_code?.trim()) {
        errors.push('Postal code is required');
      }
      // Basic Australian postcode validation
      else if (
        addressData.country === 'Australia' &&
        !/^\d{4}$/.test(addressData.postal_code)
      ) {
        errors.push('Australian postal code must be 4 digits');
      }
    }

    // Validate address type
    if ('type' in addressData && addressData.type !== undefined) {
      if (!['shipping', 'billing'].includes(addressData.type)) {
        errors.push('Address type must be either "shipping" or "billing"');
      }
    }

    // Validate name fields if provided
    if ('first_name' in addressData && addressData.first_name !== undefined) {
      if (addressData.first_name && addressData.first_name.length > 100) {
        errors.push('First name must be less than 100 characters');
      }
    }

    if ('last_name' in addressData && addressData.last_name !== undefined) {
      if (addressData.last_name && addressData.last_name.length > 100) {
        errors.push('Last name must be less than 100 characters');
      }
    }

    return errors;
  }

  /**
   * Get address summary for display
   */
  formatAddressDisplay(address: Address): string {
    const parts: string[] = [];

    if (address.first_name || address.last_name) {
      const name = [address.first_name, address.last_name]
        .filter(Boolean)
        .join(' ');
      parts.push(name);
    }

    if (address.company) {
      parts.push(address.company);
    }

    parts.push(address.line1);

    if (address.line2) {
      parts.push(address.line2);
    }

    parts.push(`${address.city}, ${address.state} ${address.postal_code}`);

    if (address.country !== 'Australia') {
      parts.push(address.country);
    }

    return parts.join('\n');
  }

  /**
   * Check if user has any addresses
   */
  async userHasAddresses(userId: number): Promise<boolean> {
    const countQuery =
      'SELECT COUNT(*) as count FROM addresses WHERE user_id = $1';

    try {
      const result = await query(countQuery, [userId]);
      return parseInt(result.rows[0].count) > 0;
    } catch (error: any) {
      console.error('Error checking user addresses:', error);
      return false;
    }
  }

  /**
   * Get address counts by type
   */
  async getAddressCounts(
    userId: number
  ): Promise<{ shipping: number; billing: number; total: number }> {
    const countQuery = `
      SELECT 
        type,
        COUNT(*) as count
      FROM addresses 
      WHERE user_id = $1 
      GROUP BY type
    `;

    try {
      const result = await query(countQuery, [userId]);
      const counts = { shipping: 0, billing: 0, total: 0 };

      result.rows.forEach(row => {
        counts[row.type as 'shipping' | 'billing'] = parseInt(row.count);
        counts.total += parseInt(row.count);
      });

      return counts;
    } catch (error: any) {
      console.error('Error getting address counts:', error);
      return { shipping: 0, billing: 0, total: 0 };
    }
  }

  /**
   * Private helper: Unset default addresses of a specific type
   */
  private async unsetDefaultAddresses(
    client: any,
    userId: number,
    type: 'shipping' | 'billing'
  ): Promise<void> {
    const unsetQuery = `
      UPDATE addresses 
      SET is_default = false 
      WHERE user_id = $1 AND type = $2 AND is_default = true
    `;

    await client.query(unsetQuery, [userId, type]);
  }

  /**
   * Private helper: Set a new default address when the current default is deleted
   */
  private async setNewDefaultAddress(
    client: any,
    userId: number,
    type: 'shipping' | 'billing'
  ): Promise<void> {
    const setNewDefaultQuery = `
      UPDATE addresses 
      SET is_default = true 
      WHERE id = (
        SELECT id FROM addresses 
        WHERE user_id = $1 AND type = $2 
        ORDER BY created_at DESC 
        LIMIT 1
      )
    `;

    await client.query(setNewDefaultQuery, [userId, type]);
  }
}
