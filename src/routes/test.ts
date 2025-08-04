// apps/backend/src/routes/test.ts
import { Router, Request, Response, NextFunction } from 'express';
import {
  testEmailConfig,
  sendTestEmail,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendWelcomeEmail,
} from '../services/emailService';
import {
  generateVerificationToken,
  generateResetToken,
  verifyVerificationToken,
  verifyResetToken,
  TokenType,
} from '../config/jwt';

const router = Router();

/**
 * Test Routes for Email Service and JWT Configuration
 *
 * PURPOSE: Verify email service and JWT tokens work correctly
 * USAGE: Only for development/testing - should be disabled in production
 * SECURITY: No authentication required (for testing convenience)
 */

// Middleware to disable test routes in production
router.use((req: Request, res: Response, next: NextFunction): void => {
  if (process.env.NODE_ENV === 'production') {
    res.status(404).json({
      success: false,
      message: 'Test routes are disabled in production',
    });
    return;
  }
  next();
});

/**
 * GET /test/email/config
 * Test email server connection
 */
router.get('/email/config', async (req, res): Promise<void> => {
  try {
    console.log('🔍 Testing email configuration...');

    const isConfigValid = await testEmailConfig();

    if (isConfigValid) {
      res.status(200).json({
        success: true,
        message: '✅ Email service is configured correctly',
        config: {
          host: process.env.EMAIL_HOST,
          port: process.env.EMAIL_PORT,
          user: process.env.EMAIL_USER,
          from: process.env.EMAIL_FROM,
          hasPassword: !!process.env.EMAIL_PASSWORD,
        },
      });
    } else {
      res.status(500).json({
        success: false,
        message: '❌ Email service configuration failed',
        hint: 'Check your EMAIL_* environment variables',
      });
    }
  } catch (error: any) {
    console.error('Email config test error:', error);
    res.status(500).json({
      success: false,
      message: 'Email configuration test failed',
      error: error.message,
    });
  }
});

/**
 * POST /test/email/send
 * Send a basic test email
 */
router.post('/email/send', async (req, res): Promise<void> => {
  try {
    const { email } = req.body;
    const testEmail = email || 'sourabhck.in@gmail.com';

    console.log(`📧 Sending test email to: ${testEmail}`);

    await sendTestEmail(testEmail);

    res.status(200).json({
      success: true,
      message: `✅ Test email sent successfully to ${testEmail}`,
      sentTo: testEmail,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Test email send error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to send test email',
      error: error.message,
      hint: 'Check your Gmail app password and EMAIL_* environment variables',
    });
  }
});

/**
 * POST /test/email/verification
 * Send a test verification email
 */
router.post('/email/verification', async (req, res): Promise<void> => {
  try {
    const { email, firstName } = req.body;
    const testEmail = email || 'sourabhck.in@gmail.com';
    const testFirstName = firstName || 'Test User';

    console.log(`📧 Sending verification email test to: ${testEmail}`);

    // Use mock user data for testing
    const mockUserId = 999;

    await sendVerificationEmail(testEmail, mockUserId, testFirstName);

    res.status(200).json({
      success: true,
      message: `✅ Verification email sent successfully to ${testEmail}`,
      sentTo: testEmail,
      firstName: testFirstName,
      timestamp: new Date().toISOString(),
      note: 'This was a test email with mock user ID 999',
    });
  } catch (error: any) {
    console.error('Verification email test error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to send verification email',
      error: error.message,
    });
  }
});

/**
 * POST /test/email/reset
 * Send a test password reset email
 */
router.post('/email/reset', async (req, res): Promise<void> => {
  try {
    const { email, firstName } = req.body;
    const testEmail = email || 'sourabhck.in@gmail.com';
    const testFirstName = firstName || 'Test User';

    console.log(`📧 Sending password reset email test to: ${testEmail}`);

    // Use mock user data for testing
    const mockUserId = 999;

    await sendPasswordResetEmail(testEmail, mockUserId, testFirstName);

    res.status(200).json({
      success: true,
      message: `✅ Password reset email sent successfully to ${testEmail}`,
      sentTo: testEmail,
      firstName: testFirstName,
      timestamp: new Date().toISOString(),
      note: 'This was a test email with mock user ID 999',
    });
  } catch (error: any) {
    console.error('Password reset email test error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to send password reset email',
      error: error.message,
    });
  }
});

/**
 * POST /test/email/welcome
 * Send a test welcome email
 */
router.post('/email/welcome', async (req, res): Promise<void> => {
  try {
    const { email, firstName } = req.body;
    const testEmail = email || 'sourabhck.in@gmail.com';
    const testFirstName = firstName || 'Test User';

    console.log(`📧 Sending welcome email test to: ${testEmail}`);

    await sendWelcomeEmail(testEmail, testFirstName);

    res.status(200).json({
      success: true,
      message: `✅ Welcome email sent successfully to ${testEmail}`,
      sentTo: testEmail,
      firstName: testFirstName,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Welcome email test error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to send welcome email',
      error: error.message,
    });
  }
});

/**
 * GET /test/jwt/generate
 * Test JWT token generation for different types
 */
router.get('/jwt/generate', async (req, res): Promise<void> => {
  try {
    const mockUser = {
      id: 999,
      email: 'test@example.com',
      role_id: 1,
    };

    // Generate different token types
    const verificationToken = generateVerificationToken(mockUser);
    const resetToken = generateResetToken(mockUser);

    res.status(200).json({
      success: true,
      message: '✅ JWT tokens generated successfully',
      tokens: {
        verification: {
          token: verificationToken,
          type: TokenType.EMAIL_VERIFICATION,
          expiresIn: '7d',
        },
        reset: {
          token: resetToken,
          type: TokenType.PASSWORD_RESET,
          expiresIn: '1h',
        },
      },
      mockUser,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('JWT generation test error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate test tokens',
      error: error.message,
    });
  }
});

/**
 * POST /test/jwt/verify
 * Test JWT token verification
 */
router.post('/jwt/verify', async (req, res): Promise<void> => {
  try {
    const { token, expectedType } = req.body;

    if (!token) {
      res.status(400).json({
        success: false,
        message: 'Token is required',
      });
      return;
    }

    let verificationResult;

    if (expectedType === 'email_verification') {
      verificationResult = verifyVerificationToken(token);
    } else if (expectedType === 'password_reset') {
      verificationResult = verifyResetToken(token);
    } else {
      // Generic verification
      verificationResult = verifyVerificationToken(token);
    }

    res.status(200).json({
      success: true,
      message: '✅ Token verified successfully',
      payload: verificationResult,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('JWT verification test error:', error);
    res.status(400).json({
      success: false,
      message: 'Token verification failed',
      error: error.message,
    });
  }
});

/**
 * GET /test/status
 * Overall system status check
 */
router.get('/status', async (req, res): Promise<void> => {
  try {
    // Test email config
    const emailConfigValid = await testEmailConfig();

    // Test environment variables
    const envCheck = {
      hasJwtSecret: !!process.env.JWT_SECRET,
      hasEmailUser: !!process.env.EMAIL_USER,
      hasEmailPassword: !!process.env.EMAIL_PASSWORD,
      hasEmailFrom: !!process.env.EMAIL_FROM,
      hasFrontendUrl: !!process.env.FRONTEND_URL,
    };

    res.status(200).json({
      success: true,
      message: '🔍 System status check complete',
      checks: {
        emailService: emailConfigValid ? '✅ Connected' : '❌ Failed',
        environment: envCheck,
        jwtConfig: '✅ JWT functions loaded',
        nodeEnv: process.env.NODE_ENV || 'development',
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Status check error:', error);
    res.status(500).json({
      success: false,
      message: 'System status check failed',
      error: error.message,
    });
  }
});

export default router;
