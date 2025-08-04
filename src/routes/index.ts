import { Router } from 'express';

// Core route modules
import authRoutes from './auth';
import userRoutes from './users';
import adminRoutes from './admin';

// Design+Variant System Routes
import designRoutes from './designs';
import colorRoutes from './colors';
import baseProductRoutes from './baseProducts';
import productRoutes from './products';

// E-commerce Routes
import cartRoutes from './cart';
import orderRoutes from './orders';
import addressRoutes from './addresses';

// Test routes for development
import testRoutes from './test';

const router = Router();

// =============================================================================
// API HEALTH & DOCUMENTATION
// =============================================================================

/**
 * GET /health - API Health Check
 */
router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'AUS Tourism Souvenirs API is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    version: '3.0.0',
    services: {
      database: 'connected',
      authentication: 'active',
      ecommerce: 'operational',
      'design-variant-system': 'active',
    },
  });
});

/**
 * GET /docs - API Documentation
 */
router.get('/docs', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'AUS Tourism Souvenirs E-Commerce API',
    version: '3.0.0',
    architecture: 'Clean Architecture with Role-Based Pricing',

    endpoints: {
      // 🔐 Authentication & User Management
      authentication: {
        base: '/api/auth',
        routes: [
          'POST /register - Register new user',
          'POST /login - User login',
          'POST /logout - User logout',
          'POST /refresh - Refresh access token',
          'POST /forgot-password - Request password reset',
          'POST /reset-password - Reset password with token',
          'POST /verify-email - Verify email address',
          'POST /resend-verification - Resend verification email',
          'GET /profile - Get current user profile',
          'PUT /profile - Update user profile',
          'PUT /change-password - Change password',
        ],
      },

      users: {
        base: '/api/users',
        routes: [
          'GET /roles - Get available roles',
          'GET /:id - Get user profile (self or admin)',
          'PUT /:id - Update user profile (self or admin)',
          'PUT /:id/password - Change user password (self or admin)',
        ],
      },

      // 🛠️ Admin Management
      admin: {
        base: '/api/admin',
        routes: [
          'GET /users - Get all users',
          'POST /users - Create user',
          'PATCH /users/:id/role - Update user role',
          'GET /designs - Get all designs',
          'POST /designs - Create design',
          'PUT /designs/:id - Update design',
          'DELETE /designs/:id - Delete design',
          'GET /base-products - Get all base products',
          'POST /base-products - Create base product',
          'PUT /base-products/:id - Update base product',
          'GET /colors - Get all colors',
          'POST /colors - Create color',
          'PUT /colors/:id - Update color',
          'DELETE /colors/:id - Delete color',
          'GET /analytics/overview - Admin overview',
          'GET /analytics/products - Product analytics',
          'GET /analytics/designs - Design analytics',
          'GET /analytics/colors - Color analytics',
        ],
      },

      // 🎨 Product Browsing
      designs: {
        base: '/api/designs',
        routes: [
          'GET / - Browse all active designs',
          'GET /popular - Get popular designs',
          'GET /tags - Get design tags',
          'GET /search - Search designs',
          'GET /:id - Get single design',
          'GET /:id/products - Get products using design',
        ],
      },

      colors: {
        base: '/api/colors',
        routes: [
          'GET / - Get all available colors',
          'GET /search - Search colors',
          'GET /name/:name - Get color by name',
          'GET /base-product/:baseProductId - Get colors for base product',
          'GET /design/:designId - Get colors for design',
          'GET /:id - Get single color details',
        ],
      },

      'base-products': {
        base: '/api/base-products',
        routes: [
          'GET / - Browse base products',
          'GET /categories - Get all categories',
          'GET /materials - Get all materials',
          'GET /search - Search base products',
          'GET /category/:category - Get products by category',
          'GET /:id - Get single base product',
        ],
      },

      products: {
        base: '/api/products',
        routes: [
          'GET / - Get all products with role-based pricing',
          'GET /search - Search products',
          'GET /quick-search - Quick search for autocomplete',
          'GET /advanced-search - Advanced product search',
          'GET /featured - Get featured products',
          'GET /popular - Get popular products',
          'GET /recent - Get recently added products',
          'GET /design/:designId - Get products by design',
          'GET /tags/:tags - Search products by tags',
          'GET /:id - Get single product with variants',
          'GET /:id/related - Get related products',
          'GET /:id/pricing - Get product pricing',
          'GET /:id/availability - Get product availability',
        ],
      },

      // 🛒 E-commerce
      cart: {
        base: '/api/cart',
        routes: [
          'GET / - Get user cart with variant details',
          'GET /summary - Get cart summary with role-based pricing',
          'GET /recent - Get recently added items',
          'GET /checkout-ready - Check if cart is ready for checkout',
          'POST /items - Add item to cart (using product_variant_id)',
          'POST /items/bulk - Add multiple items to cart',
          'PUT /items/:itemId - Update cart item quantity',
          'DELETE /items/:itemId - Remove item from cart',
          'DELETE / - Clear entire cart',
          'POST /validate - Validate cart before checkout',
        ],
      },

      orders: {
        base: '/api/orders',
        routes: [
          'GET /my-orders - Get current user orders',
          'GET /summary - Get order summary',
          'GET /:id - Get single order details',
          'POST / - Create new order from cart',
          'PATCH /:id/cancel - Cancel order',
        ],
      },

      addresses: {
        base: '/api/addresses',
        routes: [
          'GET / - Get user addresses',
          'GET /summary - Get address summary',
          'POST /validate - Validate address data',
          'POST /quick-add - Quick add address',
          'GET /default/:type - Get default address by type',
          'POST / - Create new address',
          'GET /:id - Get single address',
          'PUT /:id - Update address',
          'DELETE /:id - Delete address',
          'PATCH /:id/default - Set address as default',
        ],
      },
    },

    // 🎯 Customer Journey Flow
    flow: {
      'typical-customer-journey': [
        '1. Browse designs (/api/designs)',
        '2. Select base product (/api/base-products)',
        '3. Choose color (/api/colors)',
        '4. View product with variants (/api/products/:id)',
        '5. Add specific variant to cart (/api/cart/items)',
        '6. Checkout with variant details (/api/orders)',
      ],
      'role-based-pricing': {
        guest: 'Customer prices (no auth required)',
        customer: 'Customer prices (customer_price)',
        wholesale: 'Wholesale prices (wholesale_price)',
        admin: 'Wholesale prices + full management access',
      },
    },

    base_url: process.env.API_BASE_URL || 'http://localhost:5000/api',
    documentation:
      'Clean Architecture - Validation in Services, Authentication in Middleware',
  });
});

// =============================================================================
// ROUTE MOUNTING
// =============================================================================

// 🔐 Authentication & User Management
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/admin', adminRoutes);

// 🎨 Product Browsing System
router.use('/designs', designRoutes);
router.use('/colors', colorRoutes);
router.use('/base-products', baseProductRoutes);
router.use('/products', productRoutes);

// 🛒 E-commerce System
router.use('/cart', cartRoutes);
router.use('/orders', orderRoutes);
router.use('/addresses', addressRoutes);

// Testing Routes (Development Only)
if (process.env.NODE_ENV !== 'production') {
  router.use('/test', testRoutes);
}

export default router;
