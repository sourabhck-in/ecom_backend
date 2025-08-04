// apps/backend/src/middlewares/rbac.ts

import { Request, Response, NextFunction } from 'express';
import { USER_ROLES } from '@aus-tourism/shared';
import { getUserById, UserWithRole } from '../services/userService';

// Use the shared constants for user roles
export const UserRole = USER_ROLES;

// Define permissions for fine-grained access control
export enum Permission {
  // User management
  VIEW_ALL_USERS = 'view_all_users',
  EDIT_USERS = 'edit_users',
  DELETE_USERS = 'delete_users',
  ASSIGN_ROLES = 'assign_roles',

  // Product management
  VIEW_ALL_PRODUCTS = 'view_all_products',
  CREATE_PRODUCTS = 'create_products',
  EDIT_PRODUCTS = 'edit_products',
  DELETE_PRODUCTS = 'delete_products',
  UPLOAD_PRODUCTS_CSV = 'upload_products_csv',

  // Order management
  VIEW_ALL_ORDERS = 'view_all_orders',
  EDIT_ORDERS = 'edit_orders',
  CANCEL_ORDERS = 'cancel_orders',

  // Inventory management
  VIEW_INVENTORY = 'view_inventory',
  EDIT_INVENTORY = 'edit_inventory',

  // Analytics and reports
  VIEW_ANALYTICS = 'view_analytics',
  EXPORT_DATA = 'export_data',

  // File uploads
  UPLOAD_FILES = 'upload_files',

  // Price management
  VIEW_ALL_PRICES = 'view_all_prices',
  EDIT_PRICES = 'edit_prices',
}

// Role hierarchy - higher number = more permissions
const ROLE_HIERARCHY: Record<string, number> = {
  [UserRole.CUSTOMER]: 1,
  [UserRole.VENDOR]: 2,
  [UserRole.WHOLESALE]: 2,
  [UserRole.ADMIN]: 10,
};

// Role-based permissions mapping
const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  [UserRole.CUSTOMER]: [
    // Customers can only view products and manage their own orders
  ],

  [UserRole.VENDOR]: [Permission.VIEW_ALL_PRODUCTS, Permission.VIEW_INVENTORY],

  [UserRole.WHOLESALE]: [
    Permission.VIEW_ALL_PRODUCTS,
    Permission.VIEW_INVENTORY,
    Permission.VIEW_ALL_PRICES,
  ],

  [UserRole.ADMIN]: [
    // Admins have all permissions
    ...Object.values(Permission),
  ],
};

/**
 * Check if a role has a specific permission
 */
export const roleHasPermission = (
  role: string,
  permission: Permission
): boolean => {
  const permissions = ROLE_PERMISSIONS[role] || [];
  return permissions.includes(permission);
};

/**
 * Check if a role has higher or equal hierarchy level than required
 */
export const roleHasHierarchyLevel = (
  userRole: string,
  requiredRole: string
): boolean => {
  const userLevel = ROLE_HIERARCHY[userRole] || 0;
  const requiredLevel = ROLE_HIERARCHY[requiredRole] || 0;
  return userLevel >= requiredLevel;
};

/**
 * Middleware to require specific role(s)
 * @param roles - Single role or array of allowed roles
 */
export const requireRole = (roles: string | string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const allowedRoles = Array.isArray(roles) ? roles : [roles];
    const userRole = req.user.role_name;

    if (!allowedRoles.includes(userRole)) {
      res.status(403).json({
        success: false,
        message: 'Insufficient permissions - role not authorized',
        code: 'ROLE_NOT_AUTHORIZED',
        required: allowedRoles,
        current: userRole,
      });
      return;
    }

    next();
  };
};

/**
 * Middleware to require specific permission
 * @param permission - Required permission
 */
export const requirePermission = (permission: Permission) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const userRole = req.user.role_name;

    if (!roleHasPermission(userRole, permission)) {
      res.status(403).json({
        success: false,
        message: 'Insufficient permissions',
        code: 'PERMISSION_DENIED',
        required: permission,
        role: userRole,
      });
      return;
    }

    next();
  };
};

/**
 * Middleware to require minimum role hierarchy level
 * @param minimumRole - Minimum required role level
 */
export const requireMinimumRole = (minimumRole: string) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const userRole = req.user.role_name;

    if (!roleHasHierarchyLevel(userRole, minimumRole)) {
      res.status(403).json({
        success: false,
        message: 'Insufficient role level',
        code: 'ROLE_LEVEL_INSUFFICIENT',
        required: minimumRole,
        current: userRole,
      });
      return;
    }

    next();
  };
};

/**
 * Middleware for admin-only routes
 */
export const requireAdmin = requireRole('admin');

/**
 * Middleware for B2B users (vendor or wholesale)
 */
export const requireB2B = requireRole(['vendor', 'wholesale']);

/**
 * Middleware to check if user can access resource based on ownership
 * For routes like /users/:id where users should only access their own data
 */
export const requireOwnershipOrAdmin = (resourceUserIdParam: string = 'id') => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const userRole = req.user.role_name;
    const resourceUserId = parseInt(req.params[resourceUserIdParam]);
    const currentUserId = req.user.id;

    // Admins can access any resource
    if (userRole === 'admin') {
      return next();
    }

    // Users can only access their own resources
    if (resourceUserId === currentUserId) {
      return next();
    }

    res.status(403).json({
      success: false,
      message: 'Access denied - can only access your own resources',
      code: 'OWNERSHIP_REQUIRED',
    });
  };
};

/**
 * Middleware to check if user can perform action on specific order
 * Orders can be viewed by: owner, admin, or vendor (if vendor order)
 */
export const requireOrderAccess = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      message: 'Authentication required',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  const userRole = req.user.role_name;
  const orderId = parseInt(req.params.id);
  const currentUserId = req.user.id;

  // Admins can access any order
  if (userRole === 'admin') {
    return next();
  }

  try {
    // TODO: Implement order access logic in Step 4.5 when orderService is created
    // For now, we'll implement basic ownership check

    // This will be replaced with:
    // const order = await getOrderById(orderId);
    // if (!order) {
    //   return res.status(404).json({
    //     success: false,
    //     message: 'Order not found',
    //     code: 'ORDER_NOT_FOUND'
    //   });
    // }

    // if (order.user_id === currentUserId) {
    //   return next();
    // }

    // For vendors, check if order contains products from their supplier
    // if (userRole === 'vendor') {
    //   const hasVendorProducts = await checkOrderHasVendorProducts(orderId, currentUserId);
    //   if (hasVendorProducts) {
    //     return next();
    //   }
    // }

    // Temporary: allow access (will be properly implemented with orderService)
    next();
  } catch (error) {
    console.error('Order access check error:', error);
    res.status(500).json({
      success: false,
      message: 'Error checking order access',
      code: 'ORDER_ACCESS_ERROR',
    });
  }
};

/**
 * Dynamic role checking with database refresh
 * Use this when user roles might have changed during the session
 */
export const requireRoleWithRefresh = (roles: string | string[]) => {
  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    try {
      // Refresh user data from database to get current role
      const user: UserWithRole | null = await getUserById(req.user.id);

      if (!user || !user.is_active) {
        res.status(401).json({
          success: false,
          message: 'User not found or inactive',
          code: 'USER_INACTIVE',
        });
        return;
      }

      const allowedRoles = Array.isArray(roles) ? roles : [roles];
      const currentRole = user.role.name;

      if (!allowedRoles.includes(currentRole)) {
        res.status(403).json({
          success: false,
          message: 'Insufficient permissions - role not authorized',
          code: 'ROLE_NOT_AUTHORIZED',
          required: allowedRoles,
          current: currentRole,
        });
        return;
      }

      // Update user in request with fresh data
      req.user = {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        role_id: user.role_id,
        role_name: user.role.name,
        email_verified: user.email_verified,
        is_active: user.is_active,
      };

      next();
    } catch (error) {
      console.error('Role refresh error:', error);
      res.status(500).json({
        success: false,
        message: 'Error checking permissions',
        code: 'PERMISSION_CHECK_ERROR',
      });
    }
  };
};

/**
 * Helper function to check if user has role
 */
export const hasRole = (req: Request, role: string): boolean => {
  return req.user?.role_name === role;
};

/**
 * Helper function to check if user has any of the specified roles
 */
export const hasAnyRole = (req: Request, roles: string[]): boolean => {
  if (!req.user) return false;
  return roles.includes(req.user.role_name);
};

/**
 * Helper function to check if user has permission
 */
export const hasPermission = (
  req: Request,
  permission: Permission
): boolean => {
  if (!req.user) return false;
  const userRole = req.user.role_name;
  return roleHasPermission(userRole, permission);
};

/**
 * Helper function to get user's permissions
 */
export const getUserPermissions = (req: Request): Permission[] => {
  if (!req.user) return [];
  const userRole = req.user.role_name;
  return ROLE_PERMISSIONS[userRole] || [];
};

/**
 * Helper function to check if user is admin
 */
export const isAdmin = (req: Request): boolean => {
  return req.user?.role_name === 'admin';
};

/**
 * Helper function to check if user is B2B (vendor or wholesale)
 */
export const isB2B = (req: Request): boolean => {
  if (!req.user) return false;
  return ['vendor', 'wholesale'].includes(req.user.role_name);
};
