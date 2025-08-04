// apps/backend/src/services/userService.ts

import { query, transaction } from '../config/database';
import { User, Role } from '@aus-tourism/shared';
import { hashPassword, comparePassword } from '../utils/password';

export interface CreateUserData {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  phone?: string;
  role_id?: number;
}

export interface UpdateUserData {
  first_name?: string;
  last_name?: string;
  phone?: string;
  email_verified?: boolean;
  is_active?: boolean;
}

export interface UserWithRole extends Omit<User, 'password_hash'> {
  role: Role;
}

/**
 * Create a new user
 */
export const createUser = async (userData: CreateUserData): Promise<User> => {
  try {
    // Hash the password
    const hashedPassword = await hashPassword(userData.password);

    const result = await query(
      `INSERT INTO users (email, password_hash, first_name, last_name, phone, role_id, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
       RETURNING id, email, first_name, last_name, phone, role_id, email_verified, is_active, created_at, updated_at`,
      [
        userData.email.toLowerCase(),
        hashedPassword,
        userData.first_name,
        userData.last_name,
        userData.phone || null,
        userData.role_id || 1, // Default to customer role
      ]
    );

    return result.rows[0];
  } catch (error: any) {
    if (error.code === '23505') {
      // Unique constraint violation
      throw new Error('Email already exists');
    }
    throw new Error(`Failed to create user: ${error.message}`);
  }
};

/**
 * Get user by ID with role information
 */
export const getUserById = async (id: number): Promise<UserWithRole | null> => {
  try {
    const result = await query(
      `SELECT 
         u.id, u.email, u.first_name, u.last_name, u.phone, u.role_id, 
         u.email_verified, u.is_active, u.created_at, u.updated_at,
         r.id as role_id, r.name as role_name, r.description as role_description, r.created_at as role_created_at
       FROM users u
       LEFT JOIN roles r ON u.role_id = r.id
       WHERE u.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      email: row.email,
      first_name: row.first_name,
      last_name: row.last_name,
      phone: row.phone,
      role_id: row.role_id,
      email_verified: row.email_verified,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
      role: {
        id: row.role_id,
        name: row.role_name,
        description: row.role_description,
        created_at: row.role_created_at,
      },
    };
  } catch (error: any) {
    throw new Error(`Failed to get user: ${error.message}`);
  }
};

/**
 * Get user by email with role information
 */
export const getUserByEmail = async (
  email: string
): Promise<UserWithRole | null> => {
  try {
    const result = await query(
      `SELECT 
         u.id, u.email, u.first_name, u.last_name, u.phone, u.role_id, 
         u.email_verified, u.is_active, u.created_at, u.updated_at,
         r.id as role_id, r.name as role_name, r.description as role_description, r.created_at as role_created_at
       FROM users u
       LEFT JOIN roles r ON u.role_id = r.id
       WHERE u.email = $1`,
      [email.toLowerCase()]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      email: row.email,
      first_name: row.first_name,
      last_name: row.last_name,
      phone: row.phone,
      role_id: row.role_id,
      email_verified: row.email_verified,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
      role: {
        id: row.role_id,
        name: row.role_name,
        description: row.role_description,
        created_at: row.role_created_at,
      },
    };
  } catch (error: any) {
    throw new Error(`Failed to get user by email: ${error.message}`);
  }
};

/**
 * Get user by email for authentication (includes password hash)
 */
export const getUserByEmailForAuth = async (
  email: string
): Promise<User | null> => {
  try {
    const result = await query(
      `SELECT id, email, password_hash, first_name, last_name, phone, role_id, 
              email_verified, is_active, created_at, updated_at
       FROM users 
       WHERE email = $1`,
      [email.toLowerCase()]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0];
  } catch (error: any) {
    throw new Error(`Failed to get user for authentication: ${error.message}`);
  }
};

/**
 * Update user information
 */
export const updateUser = async (
  id: number,
  userData: UpdateUserData
): Promise<UserWithRole | null> => {
  try {
    // Build dynamic update query
    const updates: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    if (userData.first_name !== undefined) {
      updates.push(`first_name = $${paramCount++}`);
      values.push(userData.first_name);
    }
    if (userData.last_name !== undefined) {
      updates.push(`last_name = $${paramCount++}`);
      values.push(userData.last_name);
    }
    if (userData.phone !== undefined) {
      updates.push(`phone = $${paramCount++}`);
      values.push(userData.phone);
    }
    if (userData.email_verified !== undefined) {
      updates.push(`email_verified = $${paramCount++}`);
      values.push(userData.email_verified);
    }
    if (userData.is_active !== undefined) {
      updates.push(`is_active = $${paramCount++}`);
      values.push(userData.is_active);
    }

    if (updates.length === 0) {
      throw new Error('No fields to update');
    }

    updates.push(`updated_at = NOW()`);
    values.push(id);

    const result = await query(
      `UPDATE users 
       SET ${updates.join(', ')}
       WHERE id = $${paramCount}
       RETURNING id, email, first_name, last_name, phone, role_id, email_verified, is_active, created_at, updated_at`,
      values
    );

    if (result.rows.length === 0) {
      return null;
    }

    // Get updated user with role
    return await getUserById(id);
  } catch (error: any) {
    throw new Error(`Failed to update user: ${error.message}`);
  }
};

/**
 * Update user password
 */
export const updateUserPassword = async (
  id: number,
  newPassword: string
): Promise<boolean> => {
  try {
    const hashedPassword = await hashPassword(newPassword);

    const result = await query(
      `UPDATE users 
       SET password_hash = $1, updated_at = NOW()
       WHERE id = $2`,
      [hashedPassword, id]
    );

    return result.rowCount! > 0;
  } catch (error: any) {
    throw new Error(`Failed to update password: ${error.message}`);
  }
};

/**
 * Verify user password
 */
export const verifyUserPassword = async (
  id: number,
  password: string
): Promise<boolean> => {
  try {
    const result = await query(
      'SELECT password_hash FROM users WHERE id = $1',
      [id]
    );

    if (result.rows.length === 0) {
      return false;
    }

    return await comparePassword(password, result.rows[0].password_hash);
  } catch (error: any) {
    throw new Error(`Failed to verify password: ${error.message}`);
  }
};

/**
 * Mark email as verified
 */
export const markEmailAsVerified = async (id: number): Promise<boolean> => {
  try {
    const result = await query(
      `UPDATE users 
       SET email_verified = true, updated_at = NOW()
       WHERE id = $1`,
      [id]
    );

    return result.rowCount! > 0;
  } catch (error: any) {
    throw new Error(`Failed to verify email: ${error.message}`);
  }
};

/**
 * Deactivate user account
 */
export const deactivateUser = async (id: number): Promise<boolean> => {
  try {
    const result = await query(
      `UPDATE users 
       SET is_active = false, updated_at = NOW()
       WHERE id = $1`,
      [id]
    );

    return result.rowCount! > 0;
  } catch (error: any) {
    throw new Error(`Failed to deactivate user: ${error.message}`);
  }
};

/**
 * Activate user account
 */
export const activateUser = async (id: number): Promise<boolean> => {
  try {
    const result = await query(
      `UPDATE users 
       SET is_active = true, updated_at = NOW()
       WHERE id = $1`,
      [id]
    );

    return result.rowCount! > 0;
  } catch (error: any) {
    throw new Error(`Failed to activate user: ${error.message}`);
  }
};

/**
 * Get all users with pagination and filtering
 */
export const getAllUsers = async (options: {
  page?: number;
  limit?: number;
  role?: string;
  isActive?: boolean;
  isEmailVerified?: boolean;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}): Promise<{
  users: UserWithRole[];
  total: number;
  page: number;
  limit: number;
}> => {
  try {
    const {
      page = 1,
      limit = 20,
      role,
      isActive,
      isEmailVerified,
      search,
      sortBy = 'created_at',
      sortOrder = 'desc',
    } = options;

    // Build WHERE conditions
    const conditions: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    if (role) {
      conditions.push(`r.name = $${paramCount++}`);
      values.push(role);
    }

    if (isActive !== undefined) {
      conditions.push(`u.is_active = $${paramCount++}`);
      values.push(isActive);
    }

    if (isEmailVerified !== undefined) {
      conditions.push(`u.email_verified = $${paramCount++}`);
      values.push(isEmailVerified);
    }

    if (search) {
      conditions.push(
        `(u.first_name ILIKE $${paramCount} OR u.last_name ILIKE $${paramCount} OR u.email ILIKE $${paramCount})`
      );
      values.push(`%${search}%`);
      paramCount++;
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Get total count
    const countResult = await query(
      `SELECT COUNT(*) as total
       FROM users u
       LEFT JOIN roles r ON u.role_id = r.id
       ${whereClause}`,
      values
    );

    const total = parseInt(countResult.rows[0].total);

    // Get users with pagination
    const offset = (page - 1) * limit;
    const validSortBy = [
      'first_name',
      'last_name',
      'email',
      'created_at',
      'updated_at',
    ].includes(sortBy)
      ? sortBy
      : 'created_at';
    const validSortOrder = sortOrder === 'asc' ? 'ASC' : 'DESC';

    values.push(limit, offset);

    const result = await query(
      `SELECT 
         u.id, u.email, u.first_name, u.last_name, u.phone, u.role_id, 
         u.email_verified, u.is_active, u.created_at, u.updated_at,
         r.id as role_id, r.name as role_name, r.description as role_description, r.created_at as role_created_at
       FROM users u
       LEFT JOIN roles r ON u.role_id = r.id
       ${whereClause}
       ORDER BY u.${validSortBy} ${validSortOrder}
       LIMIT $${paramCount++} OFFSET $${paramCount}`,
      values
    );

    const users = result.rows.map(row => ({
      id: row.id,
      email: row.email,
      first_name: row.first_name,
      last_name: row.last_name,
      phone: row.phone,
      role_id: row.role_id,
      email_verified: row.email_verified,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at,
      role: {
        id: row.role_id,
        name: row.role_name,
        description: row.role_description,
        created_at: row.role_created_at,
      },
    }));

    return {
      users,
      total,
      page,
      limit,
    };
  } catch (error: any) {
    throw new Error(`Failed to get users: ${error.message}`);
  }
};

/**
 * Update user role
 */
export const updateUserRole = async (
  id: number,
  roleId: number
): Promise<UserWithRole | null> => {
  try {
    const result = await query(
      `UPDATE users 
       SET role_id = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id`,
      [roleId, id]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return await getUserById(id);
  } catch (error: any) {
    throw new Error(`Failed to update user role: ${error.message}`);
  }
};

/**
 * Check if user exists by email
 */
export const userExistsByEmail = async (email: string): Promise<boolean> => {
  try {
    const result = await query('SELECT 1 FROM users WHERE email = $1', [
      email.toLowerCase(),
    ]);

    return result.rows.length > 0;
  } catch (error: any) {
    throw new Error(`Failed to check if user exists: ${error.message}`);
  }
};

/**
 * Get user count by role
 */
export const getUserCountByRole = async (roleName: string): Promise<number> => {
  try {
    const result = await query(
      `SELECT COUNT(*) as count
       FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE r.name = $1`,
      [roleName]
    );

    return parseInt(result.rows[0].count);
  } catch (error: any) {
    throw new Error(`Failed to get user count by role: ${error.message}`);
  }
};
