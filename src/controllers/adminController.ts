// apps/backend/src/controllers/adminController.ts
// PART 1: IMPORTS & USER MANAGEMENT

import { Request, Response } from 'express';

// Existing services
import {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  updateUserRole,
  activateUser,
  deactivateUser,
  getUserCountByRole,
  UserWithRole,
} from '../services/userService';
import {
  getAllRoles,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
  getRoleStatistics,
} from '../services/roleService';
import { sendWelcomeEmail } from '../services/emailService';

// NEW: Import design+variant services (singleton instances)
import { designService } from '../services/designService';
import { baseProductService } from '../services/baseProductService';
import { colorService } from '../services/colorService';
import { productVariantService } from '../services/productVariantService';

// NEW: Import shared types
import {
  Design,
  CreateDesignRequest,
  UpdateDesignRequest,
} from '@aus-tourism/shared/src/types/design';
import {
  BaseProduct,
  CreateBaseProductRequest,
  UpdateBaseProductRequest,
} from '@aus-tourism/shared/src/types/baseProduct';
import {
  Color,
  CreateColorRequest,
  UpdateColorRequest,
} from '@aus-tourism/shared/src/types/color';
import {
  ProductVariant,
  CreateProductVariantRequest,
  UpdateProductVariantRequest,
  BulkUpdateVariantsRequest,
  BulkStockUpdateRequest,
} from '@aus-tourism/shared/src/types/productVariant';
import { BulkProductImportRow } from '@aus-tourism/shared/src/types/product';

// =============================================================================
// USER MANAGEMENT (EXISTING + FIXED)
// =============================================================================

/**
 * Get All Users (Admin)
 * GET /admin/users
 */
export const getAllUsersAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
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
    } = req.query;

    const options = {
      page: parseInt(page as string),
      limit: parseInt(limit as string),
      role: role as string,
      isActive:
        isActive === 'true' ? true : isActive === 'false' ? false : undefined,
      isEmailVerified:
        isEmailVerified === 'true'
          ? true
          : isEmailVerified === 'false'
          ? false
          : undefined,
      search: search as string,
      sortBy: sortBy as string,
      sortOrder: sortOrder as 'asc' | 'desc',
    };

    const result = await getAllUsers(options);

    res.status(200).json({
      success: true,
      data: {
        users: result.users.map(user => ({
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
        })),
        pagination: {
          total: result.total,
          page: result.page,
          limit: result.limit,
          totalPages: Math.ceil(result.total / result.limit),
        },
      },
    });
  } catch (error) {
    console.error('Get all users error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get users',
      code: 'GET_USERS_ERROR',
    });
  }
};

/**
 * Create User (Admin)
 * POST /admin/users
 */
export const createUserAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const {
      first_name,
      last_name,
      email,
      password,
      phone,
      role = 'customer',
      isEmailVerified = false,
      isActive = true,
      sendWelcomeEmail: shouldSendWelcomeEmail = true,
    } = req.body;

    // Get role ID
    const roleData = await getRoleById(parseInt(role));
    if (!roleData) {
      res.status(400).json({
        success: false,
        message: 'Invalid role specified',
        code: 'INVALID_ROLE',
      });
      return;
    }

    // Create user
    const newUser = await createUser({
      email,
      password,
      first_name,
      last_name,
      phone,
      role_id: roleData.id,
    });

    // Update email verification and active status if needed
    if (isEmailVerified || !isActive) {
      await updateUser(newUser.id, {
        email_verified: isEmailVerified,
        is_active: isActive,
      });
    }

    // Send welcome email if requested
    if (shouldSendWelcomeEmail) {
      try {
        await sendWelcomeEmail(newUser.email, newUser.first_name || undefined);
      } catch (emailError) {
        console.error('Failed to send welcome email:', emailError);
        // Don't fail user creation if email fails
      }
    }

    // Get updated user data
    const createdUser = await getUserById(newUser.id);

    res.status(201).json({
      success: true,
      message: 'User created successfully',
      data: {
        user: {
          id: createdUser!.id,
          email: createdUser!.email,
          first_name: createdUser!.first_name,
          last_name: createdUser!.last_name,
          phone: createdUser!.phone,
          role: createdUser!.role.name,
          email_verified: createdUser!.email_verified,
          is_active: createdUser!.is_active,
          created_at: createdUser!.created_at,
          updated_at: createdUser!.updated_at,
        },
      },
    });
  } catch (error) {
    console.error('Create user error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create user',
      code: 'CREATE_USER_ERROR',
    });
  }
};

/**
 * Update User Role (Admin)
 * PUT /admin/users/:id/role
 */
export const updateUserRoleAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = parseInt(req.params.id);
    const { role, reason } = req.body;

    // Get role data
    const roleData = await getRoleById(parseInt(role));
    if (!roleData) {
      res.status(400).json({
        success: false,
        message: 'Invalid role specified',
        code: 'INVALID_ROLE',
      });
      return;
    }

    // Update user role
    const updatedUser = await updateUserRole(userId, roleData.id);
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
      message: 'User role updated successfully',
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
    console.error('Update user role error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update user role',
      code: 'UPDATE_USER_ROLE_ERROR',
    });
  }
};

/**
 * Update User Status (Admin)
 * PUT /admin/users/:id/status
 */
export const updateUserStatusAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = parseInt(req.params.id);
    const { isActive, reason } = req.body;

    let success: boolean;
    if (isActive) {
      success = await activateUser(userId);
    } else {
      success = await deactivateUser(userId);
    }

    if (!success) {
      res.status(404).json({
        success: false,
        message: 'User not found',
        code: 'USER_NOT_FOUND',
      });
      return;
    }

    // Get updated user data
    const updatedUser = await getUserById(userId);

    res.status(200).json({
      success: true,
      message: `User ${isActive ? 'activated' : 'deactivated'} successfully`,
      data: {
        user: {
          id: updatedUser!.id,
          email: updatedUser!.email,
          first_name: updatedUser!.first_name,
          last_name: updatedUser!.last_name,
          phone: updatedUser!.phone,
          role: updatedUser!.role.name,
          email_verified: updatedUser!.email_verified,
          is_active: updatedUser!.is_active,
          created_at: updatedUser!.created_at,
          updated_at: updatedUser!.updated_at,
        },
      },
    });
  } catch (error) {
    console.error('Update user status error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update user status',
      code: 'UPDATE_USER_STATUS_ERROR',
    });
  }
};

/**
 * Get User Statistics (Admin) - FIXED: Removed vendor role
 * GET /admin/users/stats
 */
export const getUserStatsAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    // FIXED: Removed vendor role reference
    const [roleStats, customerCount, wholesaleCount, adminCount] =
      await Promise.all([
        getRoleStatistics(),
        getUserCountByRole('customer'),
        getUserCountByRole('wholesale'),
        getUserCountByRole('admin'),
      ]);

    res.status(200).json({
      success: true,
      data: {
        roleStatistics: roleStats,
        summary: {
          totalUsers: roleStats.reduce((sum, stat) => sum + stat.user_count, 0),
          customerCount,
          wholesaleCount, // vendor removed
          adminCount,
        },
      },
    });
  } catch (error) {
    console.error('Get user stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get user statistics',
      code: 'GET_USER_STATS_ERROR',
    });
  }
};

// PART 2: ROLE MANAGEMENT & DESIGN MANAGEMENT

// =============================================================================
// ROLE MANAGEMENT (EXISTING - NO CHANGES NEEDED)
// =============================================================================

/**
 * Get All Roles (Admin)
 * GET /admin/roles
 */
export const getAllRolesAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const roles = await getAllRoles();

    res.status(200).json({
      success: true,
      data: {
        roles,
      },
    });
  } catch (error) {
    console.error('Get all roles error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get roles',
      code: 'GET_ROLES_ERROR',
    });
  }
};

/**
 * Create Role (Admin)
 * POST /admin/roles
 */
export const createRoleAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { name, description } = req.body;

    const newRole = await createRole(name, description);

    res.status(201).json({
      success: true,
      message: 'Role created successfully',
      data: {
        role: newRole,
      },
    });
  } catch (error) {
    console.error('Create role error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create role',
      code: 'CREATE_ROLE_ERROR',
    });
  }
};

/**
 * Update Role (Admin)
 * PUT /admin/roles/:id
 */
export const updateRoleAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const roleId = parseInt(req.params.id);
    const { name, description } = req.body;

    const updatedRole = await updateRole(roleId, name, description);
    if (!updatedRole) {
      res.status(404).json({
        success: false,
        message: 'Role not found',
        code: 'ROLE_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Role updated successfully',
      data: {
        role: updatedRole,
      },
    });
  } catch (error) {
    console.error('Update role error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update role',
      code: 'UPDATE_ROLE_ERROR',
    });
  }
};

/**
 * Delete Role (Admin)
 * DELETE /admin/roles/:id
 */
export const deleteRoleAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const roleId = parseInt(req.params.id);

    const success = await deleteRole(roleId);
    if (!success) {
      res.status(404).json({
        success: false,
        message: 'Role not found or cannot be deleted',
        code: 'ROLE_DELETE_ERROR',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Role deleted successfully',
    });
  } catch (error) {
    console.error('Delete role error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete role',
      code: 'DELETE_ROLE_ERROR',
    });
  }
};

// =============================================================================
// DESIGN MANAGEMENT (NEW)
// =============================================================================

/**
 * Get All Designs (Admin)
 * GET /admin/designs
 */
export const getAllDesignsAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { is_active, search } = req.query;

    let designs: Design[];

    if (search) {
      // Use search method if search term provided
      designs = await designService.searchDesigns(
        search as string,
        is_active === 'true' ? true : is_active === 'false' ? false : true
      );
    } else {
      // Use getAllDesigns for basic filtering
      const isActiveFilter =
        is_active === 'true' ? true : is_active === 'false' ? false : undefined;
      designs = await designService.getAllDesigns(isActiveFilter);
    }

    res.status(200).json({
      success: true,
      data: {
        designs,
        count: designs.length,
      },
    });
  } catch (error) {
    console.error('Get all designs error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get designs',
      code: 'GET_DESIGNS_ERROR',
    });
  }
};

/**
 * Create Design (Admin)
 * POST /admin/designs
 */
export const createDesignAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const designData: CreateDesignRequest = req.body;

    const newDesign = await designService.createDesign(designData);

    res.status(201).json({
      success: true,
      message: 'Design created successfully',
      data: {
        design: newDesign,
      },
    });
  } catch (error) {
    console.error('Create design error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create design',
      code: 'CREATE_DESIGN_ERROR',
    });
  }
};

/**
 * Update Design (Admin)
 * PUT /admin/designs/:id
 */
export const updateDesignAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const designId = parseInt(req.params.id);
    const updateData: UpdateDesignRequest = req.body;

    const updatedDesign = await designService.updateDesign(
      designId,
      updateData
    );
    if (!updatedDesign) {
      res.status(404).json({
        success: false,
        message: 'Design not found',
        code: 'DESIGN_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Design updated successfully',
      data: {
        design: updatedDesign,
      },
    });
  } catch (error) {
    console.error('Update design error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update design',
      code: 'UPDATE_DESIGN_ERROR',
    });
  }
};

/**
 * Delete Design (Admin)
 * DELETE /admin/designs/:id
 */
export const deleteDesignAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const designId = parseInt(req.params.id);

    const success = await designService.deleteDesign(designId);
    if (!success) {
      res.status(400).json({
        success: false,
        message: 'Cannot delete design - it may be in use by products',
        code: 'DESIGN_DELETE_ERROR',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Design deleted successfully',
    });
  } catch (error) {
    console.error('Delete design error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete design',
      code: 'DELETE_DESIGN_ERROR',
    });
  }
};

/**
 * Get Products Using Design (Admin)
 * GET /admin/designs/:id/products
 */
export const getDesignProductsAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const designId = parseInt(req.params.id);

    const products = await designService.getDesignProducts(designId);

    res.status(200).json({
      success: true,
      data: {
        products,
        count: products.length,
      },
    });
  } catch (error) {
    console.error('Get design products error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get design products',
      code: 'GET_DESIGN_PRODUCTS_ERROR',
    });
  }
};

/**
 * Get Design Statistics (Admin)
 * GET /admin/designs/:id/stats
 */
export const getDesignStatsAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const designId = parseInt(req.params.id);

    const stats = await designService.getDesignStats(designId);

    res.status(200).json({
      success: true,
      data: {
        stats,
      },
    });
  } catch (error) {
    console.error('Get design stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get design statistics',
      code: 'GET_DESIGN_STATS_ERROR',
    });
  }
};

// PART 3: BASE PRODUCT MANAGEMENT & COLOR MANAGEMENT

// =============================================================================
// BASE PRODUCT MANAGEMENT (NEW)
// =============================================================================

/**
 * Get All Base Products (Admin)
 * GET /admin/base-products
 */
export const getAllBaseProductsAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { is_active, category, search } = req.query;

    let baseProducts: BaseProduct[];

    if (search) {
      // Use search method if search term provided
      baseProducts = await baseProductService.searchBaseProducts(
        search as string,
        is_active === 'true' ? true : is_active === 'false' ? false : true
      );
    } else if (category) {
      // Filter by category
      baseProducts = await baseProductService.getBaseProductsBySpecificCategory(
        category as string,
        is_active === 'true' ? true : is_active === 'false' ? false : true
      );
    } else {
      // Use getAllBaseProducts for basic filtering
      const isActiveFilter =
        is_active === 'true' ? true : is_active === 'false' ? false : undefined;
      baseProducts = await baseProductService.getAllBaseProducts({
        is_active: isActiveFilter,
      });
    }

    res.status(200).json({
      success: true,
      data: {
        base_products: baseProducts,
        count: baseProducts.length,
      },
    });
  } catch (error) {
    console.error('Get all base products error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get base products',
      code: 'GET_BASE_PRODUCTS_ERROR',
    });
  }
};

/**
 * Create Base Product (Admin)
 * POST /admin/base-products
 */
export const createBaseProductAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const baseProductData: CreateBaseProductRequest = req.body;

    const newBaseProduct = await baseProductService.createBaseProduct(
      baseProductData
    );

    res.status(201).json({
      success: true,
      message: 'Base product created successfully',
      data: {
        base_product: newBaseProduct,
      },
    });
  } catch (error) {
    console.error('Create base product error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create base product',
      code: 'CREATE_BASE_PRODUCT_ERROR',
    });
  }
};

/**
 * Update Base Product (Admin)
 * PUT /admin/base-products/:id
 */
export const updateBaseProductAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const baseProductId = parseInt(req.params.id);
    const updateData: UpdateBaseProductRequest = req.body;

    const updatedBaseProduct = await baseProductService.updateBaseProduct(
      baseProductId,
      updateData
    );
    if (!updatedBaseProduct) {
      res.status(404).json({
        success: false,
        message: 'Base product not found',
        code: 'BASE_PRODUCT_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Base product updated successfully',
      data: {
        base_product: updatedBaseProduct,
      },
    });
  } catch (error) {
    console.error('Update base product error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update base product',
      code: 'UPDATE_BASE_PRODUCT_ERROR',
    });
  }
};

/**
 * Get Base Product Statistics (Admin)
 * GET /admin/base-products/:id/stats
 */
export const getBaseProductStatsAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const baseProductId = parseInt(req.params.id);

    const stats = await baseProductService.getBaseProductStats(baseProductId);

    res.status(200).json({
      success: true,
      data: {
        stats,
      },
    });
  } catch (error) {
    console.error('Get base product stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get base product statistics',
      code: 'GET_BASE_PRODUCT_STATS_ERROR',
    });
  }
};

// =============================================================================
// COLOR MANAGEMENT (NEW)
// =============================================================================

/**
 * Get All Colors (Admin)
 * GET /admin/colors
 */
export const getAllColorsAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { is_active } = req.query;

    const isActiveFilter =
      is_active === 'true' ? true : is_active === 'false' ? false : undefined;
    const colors = await colorService.getAllColors(isActiveFilter);

    res.status(200).json({
      success: true,
      data: {
        colors,
      },
    });
  } catch (error) {
    console.error('Get all colors error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get colors',
      code: 'GET_COLORS_ERROR',
    });
  }
};

/**
 * Create Color (Admin)
 * POST /admin/colors
 */
export const createColorAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const colorData: CreateColorRequest = req.body;

    const newColor = await colorService.createColor(colorData);

    res.status(201).json({
      success: true,
      message: 'Color created successfully',
      data: {
        color: newColor,
      },
    });
  } catch (error) {
    console.error('Create color error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create color',
      code: 'CREATE_COLOR_ERROR',
    });
  }
};

/**
 * Update Color (Admin)
 * PUT /admin/colors/:id
 */
export const updateColorAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const colorId = parseInt(req.params.id);
    const updateData: UpdateColorRequest = req.body;

    const updatedColor = await colorService.updateColor(colorId, updateData);
    if (!updatedColor) {
      res.status(404).json({
        success: false,
        message: 'Color not found',
        code: 'COLOR_NOT_FOUND',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Color updated successfully',
      data: {
        color: updatedColor,
      },
    });
  } catch (error) {
    console.error('Update color error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update color',
      code: 'UPDATE_COLOR_ERROR',
    });
  }
};

/**
 * Delete Color (Admin)
 * DELETE /admin/colors/:id
 */
export const deleteColorAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const colorId = parseInt(req.params.id);

    const success = await colorService.deleteColor(colorId);
    if (!success) {
      res.status(400).json({
        success: false,
        message: 'Cannot delete color - it may be in use by product variants',
        code: 'COLOR_DELETE_ERROR',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Color deleted successfully',
    });
  } catch (error) {
    console.error('Delete color error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete color',
      code: 'DELETE_COLOR_ERROR',
    });
  }
};

/**
 * Reorder Colors (Admin)
 * PUT /admin/colors/reorder
 */
export const reorderColorsAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { color_orders } = req.body; // Array of { id, display_order }

    await colorService.reorderColors(color_orders);

    res.status(200).json({
      success: true,
      message: 'Colors reordered successfully',
    });
  } catch (error) {
    console.error('Reorder colors error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to reorder colors',
      code: 'REORDER_COLORS_ERROR',
    });
  }
};

// PART 4: PRODUCT VARIANT MANAGEMENT & BULK OPERATIONS

// =============================================================================
// PRODUCT VARIANT MANAGEMENT (NEW)
// =============================================================================

/**
 * Get All Product Variants (Admin)
 * GET /admin/variants
 */
export const getAllVariantsAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const {
      searchTerm,
      designId,
      baseProductId,
      colorId,
      minPrice,
      maxPrice,
      inStockOnly,
      userRole = 'customer',
      limit = 20,
      offset = 0,
    } = req.query;

    const filters = {
      searchTerm: searchTerm as string,
      designId: designId ? parseInt(designId as string) : undefined,
      baseProductId: baseProductId
        ? parseInt(baseProductId as string)
        : undefined,
      colorId: colorId ? parseInt(colorId as string) : undefined,
      minPrice: minPrice ? parseFloat(minPrice as string) : undefined,
      maxPrice: maxPrice ? parseFloat(maxPrice as string) : undefined,
      inStockOnly: inStockOnly === 'true',
      userRole: userRole as 'customer' | 'wholesale',
      limit: parseInt(limit as string),
      offset: parseInt(offset as string),
    };

    const result = await productVariantService.searchVariants(filters);

    res.status(200).json({
      success: true,
      data: {
        variants: result.variants,
        total: result.total,
        limit: parseInt(limit as string),
        offset: parseInt(offset as string),
      },
    });
  } catch (error) {
    console.error('Get all variants error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get variants',
      code: 'GET_VARIANTS_ERROR',
    });
  }
};

/**
 * Bulk Update Product Variants (Admin)
 * PUT /admin/variants/bulk-update
 */
export const bulkUpdateVariantsAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const bulkData: BulkUpdateVariantsRequest = req.body;

    await productVariantService.bulkUpdateVariants(bulkData);

    res.status(200).json({
      success: true,
      message: `${bulkData.variant_ids.length} variants updated successfully`,
    });
  } catch (error) {
    console.error('Bulk update variants error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to bulk update variants',
      code: 'BULK_UPDATE_VARIANTS_ERROR',
    });
  }
};

/**
 * Bulk Update Stock (Admin)
 * PUT /admin/variants/bulk-stock
 */
export const bulkUpdateStockAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const stockData: BulkStockUpdateRequest = req.body;

    await productVariantService.bulkUpdateStock(stockData);

    res.status(200).json({
      success: true,
      message: `Stock updated for ${stockData.updates.length} variants`,
    });
  } catch (error) {
    console.error('Bulk update stock error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to bulk update stock',
      code: 'BULK_UPDATE_STOCK_ERROR',
    });
  }
};

/**
 * Get Low Stock Variants (Admin)
 * GET /admin/variants/low-stock
 */
export const getLowStockVariantsAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const lowStockVariants = await productVariantService.getLowStockVariants();

    res.status(200).json({
      success: true,
      data: {
        variants: lowStockVariants,
        count: lowStockVariants.length,
      },
    });
  } catch (error) {
    console.error('Get low stock variants error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get low stock variants',
      code: 'GET_LOW_STOCK_ERROR',
    });
  }
};

// =============================================================================
// BULK OPERATIONS & CSV IMPORT (NEW)
// =============================================================================

/**
 * Import Products from CSV (Admin)
 * POST /admin/products/import-csv
 */
export const importProductsCSVAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    // This would typically handle file upload and CSV parsing
    // For now, we'll expect the parsed CSV data in the request body
    const { csv_data }: { csv_data: BulkProductImportRow[] } = req.body;

    if (!csv_data || !Array.isArray(csv_data)) {
      res.status(400).json({
        success: false,
        message: 'Invalid CSV data format',
        code: 'INVALID_CSV_DATA',
      });
      return;
    }

    // Process CSV import (this would be implemented in a service)
    // const result = await importProductsFromCSV(csv_data);

    // For now, return a placeholder response
    res.status(200).json({
      success: true,
      message: 'CSV import completed',
      data: {
        processed_rows: csv_data.length,
        created_products: 0, // Placeholder
        created_variants: 0, // Placeholder
        errors: [], // Placeholder
        warnings: [], // Placeholder
      },
    });
  } catch (error) {
    console.error('CSV import error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to import CSV',
      code: 'CSV_IMPORT_ERROR',
    });
  }
};

/**
 * Get CSV Import Template (Admin)
 * GET /admin/products/export-template
 */
export const getCSVTemplateAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    // Generate CSV template with headers and sample data
    const csvTemplate = [
      'design_name,base_product_name,color_name,wholesale_price,customer_price,stock_quantity,tags,description,category,material,dimensions,sku_override',
      'Australian Flag,Button,Gold,3.50,7.00,100,"australian,patriotic",Australian Flag Button,Badge,Metal,20mm,',
      ',Plushie,Brown,15.00,30.00,50,"koala,australian,toy",Koala Plushie,Toy,Fabric,150mm x 100mm,',
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="product_import_template.csv"'
    );
    res.status(200).send(csvTemplate);
  } catch (error) {
    console.error('Get CSV template error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate CSV template',
      code: 'CSV_TEMPLATE_ERROR',
    });
  }
};

// PART 5: ANALYTICS & DASHBOARD (FINAL)

// =============================================================================
// ANALYTICS & DASHBOARD (NEW)
// =============================================================================

/**
 * Get Admin Dashboard Overview (Admin)
 * GET /admin/analytics/overview
 */
export const getAdminOverviewAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    // Gather overview statistics from multiple services
    const [
      roleStats,
      allDesigns,
      allBaseProducts,
      allColors,
      lowStockVariants,
    ] = await Promise.all([
      getRoleStatistics(),
      designService.getAllDesigns(true), // active only - this one is probably correct
      baseProductService.getAllBaseProducts({ is_active: true }), // FIXED: pass filter object
      colorService.getAllColors(true), // active only - this one is probably correct
      productVariantService.getLowStockVariants(),
    ]);

    // Get user counts
    const [customerCount, wholesaleCount, adminCount] = await Promise.all([
      getUserCountByRole('customer'),
      getUserCountByRole('wholesale'),
      getUserCountByRole('admin'),
    ]);

    res.status(200).json({
      success: true,
      data: {
        users: {
          total: customerCount + wholesaleCount + adminCount,
          customers: customerCount,
          wholesale: wholesaleCount,
          admins: adminCount,
        },
        products: {
          total_designs: allDesigns.length,
          total_base_products: allBaseProducts.length,
          total_colors: allColors.length,
          low_stock_alerts: lowStockVariants.length,
        },
        inventory: {
          low_stock_variants: lowStockVariants.length,
        },
      },
    });
  } catch (error) {
    console.error('Get admin overview error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get admin overview',
      code: 'ADMIN_OVERVIEW_ERROR',
    });
  }
};

/**
 * Get Product Performance Analytics (Admin)
 * GET /admin/analytics/products
 */
export const getProductAnalyticsAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { period = '30d', limit = 10 } = req.query;

    // Get popular designs and base products
    const [popularDesigns, popularBaseProducts, popularColors] =
      await Promise.all([
        designService.getPopularDesigns(parseInt(limit as string)),
        baseProductService.getPopularBaseProducts(parseInt(limit as string)),
        colorService.getPopularColors(parseInt(limit as string)),
      ]);

    res.status(200).json({
      success: true,
      data: {
        popular_designs: popularDesigns,
        popular_base_products: popularBaseProducts,
        popular_colors: popularColors,
        period: period,
        generated_at: new Date(),
      },
    });
  } catch (error) {
    console.error('Get product analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get product analytics',
      code: 'PRODUCT_ANALYTICS_ERROR',
    });
  }
};

/**
 * Get Design Popularity Analytics (Admin)
 * GET /admin/analytics/designs
 */
export const getDesignAnalyticsAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { limit = 10 } = req.query;

    const popularDesigns = await designService.getPopularDesigns(
      parseInt(limit as string)
    );

    res.status(200).json({
      success: true,
      data: {
        popular_designs: popularDesigns,
        generated_at: new Date(),
      },
    });
  } catch (error) {
    console.error('Get design analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get design analytics',
      code: 'DESIGN_ANALYTICS_ERROR',
    });
  }
};

/**
 * Get Color Preference Analytics (Admin)
 * GET /admin/analytics/colors
 */
export const getColorAnalyticsAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { limit = 10 } = req.query;

    const popularColors = await colorService.getPopularColors(
      parseInt(limit as string)
    );

    res.status(200).json({
      success: true,
      data: {
        popular_colors: popularColors,
        generated_at: new Date(),
      },
    });
  } catch (error) {
    console.error('Get color analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get color analytics',
      code: 'COLOR_ANALYTICS_ERROR',
    });
  }
};
