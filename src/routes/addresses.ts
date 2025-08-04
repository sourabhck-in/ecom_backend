import { Router } from 'express';
import {
  getAddresses,
  getAddress,
  getDefaultAddress,
  createAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
  validateAddressData,
  getAddressSummary,
  quickAddAddress,
} from '../controllers/addressController';
import { requireAuth } from '../middlewares/auth';

const router = Router();

/**
 * Address Routes (User-specific)
 * All routes require authentication
 * Clean routes with no validation - services handle all validation
 */

// All address routes require authentication
router.use(requireAuth);

// =============================================================================
// ADDRESS CRUD OPERATIONS
// =============================================================================

/**
 * GET /addresses - Get all addresses for authenticated user
 */
router.get('/', getAddresses);

/**
 * GET /addresses/summary - Get address summary (counts, defaults, etc.)
 */
router.get('/summary', getAddressSummary);

/**
 * POST /addresses/validate - Validate address data without saving
 */
router.post('/validate', validateAddressData);

/**
 * POST /addresses/quick-add - Quick add address with smart defaults
 */
router.post('/quick-add', quickAddAddress);

/**
 * GET /addresses/default/:type - Get default address by type (shipping/billing)
 */
router.get('/default/:type', getDefaultAddress);

/**
 * POST /addresses - Create new address
 */
router.post('/', createAddress);

/**
 * GET /addresses/:id - Get single address by ID
 */
router.get('/:id', getAddress);

/**
 * PUT /addresses/:id - Update existing address
 */
router.put('/:id', updateAddress);

/**
 * DELETE /addresses/:id - Delete address
 */
router.delete('/:id', deleteAddress);

/**
 * PATCH /addresses/:id/default - Set address as default for its type
 */
router.patch('/:id/default', setDefaultAddress);

export default router;
