// apps/backend/src/utils/apiDocs.ts

import { Router } from 'express';

const router = Router();

/**
 * Generate API documentation
 */
router.get('/', (req, res) => {
  const apiDocs = {
    title: 'AUS Tourism Souvenirs API',
    version: '1.0.0',
    description: 'E-commerce API for Australian tourism souvenirs',
    baseUrl: `${req.protocol}://${req.get('host')}/api/v1`,

    endpoints: {
      authentication: {
        baseUrl: '/auth',
        endpoints: {
          'POST /register': 'User registration',
          'POST /login': 'User login',
          'POST /logout': 'User logout',
          'POST /refresh': 'Refresh access token',
          'GET /profile': 'Get user profile',
          'PUT /profile': 'Update user profile',
          'PUT /change-password': 'Change password',
          'POST /forgot-password': 'Request password reset',
          'POST /reset-password': 'Reset password',
          'POST /verify-email': 'Verify email address',
          'POST /resend-verification': 'Resend verification email',
        },
      },

      users: {
        baseUrl: '/users',
        endpoints: {
          'GET /roles': 'Get available roles',
          'GET /:id': 'Get user by ID (self or admin)',
          'PUT /:id': 'Update user (self or admin)',
          'PUT /:id/password': 'Change user password (self or admin)',
        },
      },

      admin: {
        baseUrl: '/admin',
        endpoints: {
          'GET /users': 'List all users (admin only)',
          'GET /users/stats': 'Get user statistics (admin only)',
          'POST /users': 'Create new user (admin only)',
          'PUT /users/:id/role': 'Update user role (admin only)',
          'PUT /users/:id/status': 'Update user status (admin only)',
          'GET /roles': 'List all roles (admin only)',
          'POST /roles': 'Create new role (admin only)',
          'PUT /roles/:id': 'Update role (admin only)',
          'DELETE /roles/:id': 'Delete role (admin only)',
        },
      },
    },

    authentication: {
      type: 'Bearer Token',
      header: 'Authorization: Bearer <token>',
      description: 'Include JWT token in Authorization header',
    },

    errorCodes: {
      400: 'Bad Request - Invalid input',
      401: 'Unauthorized - Authentication required',
      403: 'Forbidden - Insufficient permissions',
      404: 'Not Found - Resource not found',
      429: 'Too Many Requests - Rate limit exceeded',
      500: 'Internal Server Error - Server error',
    },

    examples: {
      registration: {
        url: 'POST /api/v1/auth/register',
        body: {
          first_name: 'John',
          last_name: 'Doe',
          email: 'john@example.com',
          password: 'SecurePass123!',
          phone: '+61412345678',
          role: 'customer',
          acceptTerms: true,
        },
      },

      login: {
        url: 'POST /api/v1/auth/login',
        body: {
          email: 'john@example.com',
          password: 'SecurePass123!',
        },
      },
    },
  };

  res.status(200).json(apiDocs);
});

export default router;
