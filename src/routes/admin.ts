// apps/backend/src/routes/admin.ts
import { Router } from 'express';
import { requireAuth } from '../middlewares/auth';
import { requireAdmin } from '../middlewares/rbac';
import {
  validateParams,
  validateQuery,
  validateBody,
} from '../middlewares/validation';

// Import ONLY the controllers that actually exist
import {
  getAllUsersAdmin,
  createUserAdmin,
  updateUserRoleAdmin,
  getAllDesignsAdmin,
  createDesignAdmin,
  updateDesignAdmin,
  deleteDesignAdmin,
  getDesignProductsAdmin,
  getDesignStatsAdmin,
  getAllBaseProductsAdmin,
  createBaseProductAdmin,
  updateBaseProductAdmin,
  getBaseProductStatsAdmin,
  getAllColorsAdmin,
  createColorAdmin,
  updateColorAdmin,
  deleteColorAdmin,
  getAdminOverviewAdmin,
  getProductAnalyticsAdmin,
  getDesignAnalyticsAdmin,
  getColorAnalyticsAdmin,
} from '../controllers/adminController';

const router = Router();

// Apply middleware to all admin routes
router.use(requireAuth);
router.use(requireAdmin);

// ============================================================================
// USER MANAGEMENT
// ============================================================================

router.get('/users', getAllUsersAdmin);
router.post('/users', createUserAdmin);
router.patch('/users/:id/role', updateUserRoleAdmin);

// ============================================================================
// DESIGN MANAGEMENT
// ============================================================================

router.get('/designs', getAllDesignsAdmin);
router.post('/designs', createDesignAdmin);
router.put('/designs/:id', updateDesignAdmin);
router.delete('/designs/:id', deleteDesignAdmin);
router.get('/designs/:id/stats', getDesignStatsAdmin);
router.get('/designs/:id/products', getDesignProductsAdmin);

// ============================================================================
// BASE PRODUCT MANAGEMENT
// ============================================================================

router.get('/base-products', getAllBaseProductsAdmin);
router.post('/base-products', createBaseProductAdmin);
router.put('/base-products/:id', updateBaseProductAdmin);
router.get('/base-products/:id/stats', getBaseProductStatsAdmin);

// ============================================================================
// COLOR MANAGEMENT
// ============================================================================

router.get('/colors', getAllColorsAdmin);
router.post('/colors', createColorAdmin);
router.put('/colors/:id', updateColorAdmin);
router.delete('/colors/:id', deleteColorAdmin);

// ============================================================================
// ANALYTICS
// ============================================================================

router.get('/analytics/overview', getAdminOverviewAdmin);
router.get('/analytics/products', getProductAnalyticsAdmin);
router.get('/analytics/designs', getDesignAnalyticsAdmin);
router.get('/analytics/colors', getColorAnalyticsAdmin);

export default router;
