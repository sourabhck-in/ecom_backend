// apps/backend/src/services/roleService.ts

import { query } from '../config/database';
import { Role } from '@aus-tourism/shared';

/**
 * Get all roles
 */
export const getAllRoles = async (): Promise<Role[]> => {
  try {
    const result = await query(
      'SELECT id, name, description, created_at FROM roles ORDER BY name',
      []
    );

    return result.rows;
  } catch (error: any) {
    throw new Error(`Failed to get roles: ${error.message}`);
  }
};

/**
 * Get role by ID
 */
export const getRoleById = async (id: number): Promise<Role | null> => {
  try {
    const result = await query(
      'SELECT id, name, description, created_at FROM roles WHERE id = $1',
      [id]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0];
  } catch (error: any) {
    throw new Error(`Failed to get role: ${error.message}`);
  }
};

/**
 * Get role by name
 */
export const getRoleByName = async (name: string): Promise<Role | null> => {
  try {
    const result = await query(
      'SELECT id, name, description, created_at FROM roles WHERE name = $1',
      [name.toLowerCase()]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0];
  } catch (error: any) {
    throw new Error(`Failed to get role by name: ${error.message}`);
  }
};

/**
 * Create a new role
 */
export const createRole = async (
  name: string,
  description?: string
): Promise<Role> => {
  try {
    const result = await query(
      `INSERT INTO roles (name, description, created_at)
       VALUES ($1, $2, NOW())
       RETURNING id, name, description, created_at`,
      [name.toLowerCase(), description || null]
    );

    return result.rows[0];
  } catch (error: any) {
    if (error.code === '23505') {
      // Unique constraint violation
      throw new Error('Role name already exists');
    }
    throw new Error(`Failed to create role: ${error.message}`);
  }
};

/**
 * Update role
 */
export const updateRole = async (
  id: number,
  name?: string,
  description?: string
): Promise<Role | null> => {
  try {
    // Build dynamic update query
    const updates: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    if (name !== undefined) {
      updates.push(`name = $${paramCount++}`);
      values.push(name.toLowerCase());
    }

    if (description !== undefined) {
      updates.push(`description = $${paramCount++}`);
      values.push(description);
    }

    if (updates.length === 0) {
      throw new Error('No fields to update');
    }

    values.push(id);

    const result = await query(
      `UPDATE roles 
       SET ${updates.join(', ')}
       WHERE id = $${paramCount}
       RETURNING id, name, description, created_at`,
      values
    );

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0];
  } catch (error: any) {
    if (error.code === '23505') {
      // Unique constraint violation
      throw new Error('Role name already exists');
    }
    throw new Error(`Failed to update role: ${error.message}`);
  }
};

/**
 * Delete role (only if no users are assigned to it)
 */
export const deleteRole = async (id: number): Promise<boolean> => {
  try {
    // Check if any users have this role
    const userCheck = await query(
      'SELECT COUNT(*) as count FROM users WHERE role_id = $1',
      [id]
    );

    if (parseInt(userCheck.rows[0].count) > 0) {
      throw new Error('Cannot delete role that is assigned to users');
    }

    const result = await query('DELETE FROM roles WHERE id = $1', [id]);

    return result.rowCount! > 0;
  } catch (error: any) {
    throw new Error(`Failed to delete role: ${error.message}`);
  }
};

/**
 * Check if role exists by name
 */
export const roleExistsByName = async (name: string): Promise<boolean> => {
  try {
    const result = await query('SELECT 1 FROM roles WHERE name = $1', [
      name.toLowerCase(),
    ]);

    return result.rows.length > 0;
  } catch (error: any) {
    throw new Error(`Failed to check if role exists: ${error.message}`);
  }
};

/**
 * Get role statistics
 */
export const getRoleStatistics = async (): Promise<
  Array<{ role_name: string; user_count: number }>
> => {
  try {
    const result = await query(
      `SELECT 
         r.name as role_name,
         COUNT(u.id) as user_count
       FROM roles r
       LEFT JOIN users u ON r.id = u.role_id
       GROUP BY r.id, r.name
       ORDER BY r.name`,
      []
    );

    return result.rows.map(row => ({
      role_name: row.role_name,
      user_count: parseInt(row.user_count),
    }));
  } catch (error: any) {
    throw new Error(`Failed to get role statistics: ${error.message}`);
  }
};
