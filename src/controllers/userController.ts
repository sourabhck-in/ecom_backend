// apps/backend/src/controllers/userController.ts

import { Request, Response } from 'express';
import {
  getUserById,
  updateUser,
  updateUserPassword,
  verifyUserPassword,
  UserWithRole,
} from '../services/userService';
import { getAllRoles } from '../services/roleService';

/**
 * Get User by ID
 * GET /users/:id
 */
export const getUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = parseInt(req.params.id);

    const user = await getUserById(userId);
    if (!user) {
      res.status(404).json({
        success: false,
        message: 'User not found',
        code: 'USER_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          first_name: user.first_name,
          last_name: user.last_name,
          phone: user.phone,
          role: user.role.name,
          email_verified: user.email_verified,
          is_active: user.is_active,
          created_at: user.created_at,
          updated_at: user.updated_at,
        },
      },
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get user',
      code: 'GET_USER_ERROR',
    });
  }
};

/**
 * Update User
 * PUT /users/:id
 */
export const updateUserProfile = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = parseInt(req.params.id);
    const { first_name, last_name, phone } = req.body;

    const updatedUser = await updateUser(userId, {
      first_name,
      last_name,
      phone,
    });

    if (!updatedUser) {
      res.status(404).json({
        success: false,
        message: 'User not found',
        code: 'USER_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'User updated successfully',
      data: {
        user: {
          id: updatedUser.id,
          email: updatedUser.email,
          first_name: updatedUser.first_name,
          last_name: updatedUser.last_name,
          phone: updatedUser.phone,
          role: updatedUser.role.name,
          email_verified: updatedUser.email_verified,
          is_active: updatedUser.is_active,
          created_at: updatedUser.created_at,
          updated_at: updatedUser.updated_at,
        },
      },
    });
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update user',
      code: 'UPDATE_USER_ERROR',
    });
  }
};

/**
 * Change User Password
 * PUT /users/:id/password
 */
export const changeUserPassword = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = parseInt(req.params.id);
    const { currentPassword, newPassword } = req.body;

    // Verify current password
    const isCurrentPasswordValid = await verifyUserPassword(
      userId,
      currentPassword
    );
    if (!isCurrentPasswordValid) {
      res.status(400).json({
        success: false,
        message: 'Current password is incorrect',
        code: 'INVALID_CURRENT_PASSWORD',
      });
      return;
    }

    // Update password
    const success = await updateUserPassword(userId, newPassword);
    if (!success) {
      res.status(500).json({
        success: false,
        message: 'Failed to update password',
        code: 'PASSWORD_UPDATE_ERROR',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Password changed successfully',
    });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to change password',
      code: 'CHANGE_PASSWORD_ERROR',
    });
  }
};

/**
 * Get Available Roles
 * GET /users/roles
 */
export const getRoles = async (req: Request, res: Response): Promise<void> => {
  try {
    const roles = await getAllRoles();

    res.status(200).json({
      success: true,
      data: {
        roles,
      },
    });
  } catch (error) {
    console.error('Get roles error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get roles',
      code: 'GET_ROLES_ERROR',
    });
  }
};
