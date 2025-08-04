// apps/backend/src/services/emailService.ts
import nodemailer from 'nodemailer';
import { generateVerificationToken, generateResetToken } from '../config/jwt';

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.EMAIL_PORT || '465'),
  secure: parseInt(process.env.EMAIL_PORT || '465') === 465, // true for 465, false for 587
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD,
  },
});

/**
 * Send email verification email
 * UPDATED: Now uses generateVerificationToken (7-day expiry)
 */
export const sendVerificationEmail = async (
  email: string,
  userId: number,
  firstName?: string
): Promise<void> => {
  try {
    // Generate verification token (7-day expiry)
    const verificationToken = generateVerificationToken({
      id: userId,
      email,
      role_id: 1, // Will be overwritten with actual role_id when called
    });
    const verificationUrl = `${process.env.FRONTEND_URL}/verify-email?token=${verificationToken}`;

    const mailOptions = {
      from:
        process.env.EMAIL_FROM ||
        'AUS Tourism Souvenirs <sourabhck.in@gmail.com>',
      to: email,
      subject: 'Verify Your Email - AUS Tourism Souvenirs',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
          <!-- Header -->
          <div style="background: linear-gradient(135deg, #0066cc 0%, #ff6b35 100%); padding: 30px; text-align: center;">
            <h1 style="color: white; margin: 0; font-size: 28px; font-weight: bold;">
              🇦🇺 AUS Tourism Souvenirs
            </h1>
            <p style="color: #e3f2fd; margin: 10px 0 0 0; font-size: 16px;">
              Premium Australian Products
            </p>
          </div>

          <!-- Content -->
          <div style="padding: 40px 30px;">
            <h2 style="color: #1a202c; margin: 0 0 20px 0; font-size: 24px;">
              Welcome to AUS Tourism Souvenirs${
                firstName ? `, ${firstName}` : ''
              }! 🎉
            </h2>
            
            <p style="color: #4a5568; line-height: 1.6; margin: 0 0 20px 0; font-size: 16px;">
              Thank you for creating an account with us. To complete your registration and start exploring our collection of authentic Australian souvenirs, please verify your email address.
            </p>
            
            <!-- Call to Action Button -->
            <div style="text-align: center; margin: 40px 0;">
              <a href="${verificationUrl}" 
                 style="background: linear-gradient(135deg, #0066cc 0%, #1e40af 100%); 
                        color: white; 
                        padding: 16px 32px; 
                        text-decoration: none; 
                        border-radius: 8px; 
                        display: inline-block; 
                        font-weight: bold; 
                        font-size: 16px;
                        box-shadow: 0 4px 15px rgba(0, 102, 204, 0.3);">
                ✅ Verify Email Address
              </a>
            </div>
            
            <!-- Alternative Link -->
            <div style="background-color: #f7fafc; padding: 20px; border-radius: 8px; margin: 30px 0;">
              <p style="color: #2d3748; margin: 0 0 10px 0; font-size: 14px; font-weight: bold;">
                Button not working? Copy and paste this link:
              </p>
              <p style="word-break: break-all; color: #0066cc; font-size: 14px; margin: 0; padding: 10px; background-color: #ffffff; border-radius: 4px; border: 1px solid #e2e8f0;">
                ${verificationUrl}
              </p>
            </div>

            <!-- What's Next -->
            <div style="border-left: 4px solid #ff6b35; padding-left: 20px; margin: 30px 0;">
              <h3 style="color: #1a202c; margin: 0 0 15px 0; font-size: 18px;">What happens next?</h3>
              <ul style="color: #4a5568; line-height: 1.6; margin: 0; padding-left: 20px;">
                <li>Click the verification button above</li>
                <li>You'll be redirected to our website</li>
                <li>Start browsing and shopping immediately</li>
                <li>Enjoy authentic Australian souvenirs! 🇦🇺</li>
              </ul>
            </div>
            
            <!-- Security Notice -->
            <p style="color: #718096; font-size: 14px; margin: 30px 0 0 0; line-height: 1.5;">
              🔒 <strong>Security Notice:</strong> This verification link will expire in 7 days for your security. 
              If you didn't create an account with AUS Tourism Souvenirs, please ignore this email.
            </p>
          </div>

          <!-- Footer -->
          <div style="background-color: #f7fafc; padding: 30px; text-align: center; border-top: 1px solid #e2e8f0;">
            <p style="color: #718096; font-size: 12px; margin: 0 0 10px 0;">
              © 2024 AUS Tourism Souvenirs - Premium Australian Products
            </p>
            <p style="color: #a0aec0; font-size: 11px; margin: 0;">
              Need help? Contact us at support@austourismsouvenirs.com
            </p>
          </div>
        </div>
      `,
    };

    await transporter.sendMail(mailOptions);
    console.log(`✅ Verification email sent to ${email}`);
  } catch (error) {
    console.error('❌ Failed to send verification email:', error);
    throw new Error('Failed to send verification email');
  }
};

/**
 * Send password reset email
 * UPDATED: Now uses generateResetToken (1-hour expiry)
 */
export const sendPasswordResetEmail = async (
  email: string,
  userId: number,
  firstName?: string
): Promise<void> => {
  try {
    // Generate reset token (1-hour expiry for security)
    const resetToken = generateResetToken({
      id: userId,
      email,
      role_id: 1, // Will be overwritten with actual role_id when called
    });
    const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`;

    const mailOptions = {
      from:
        process.env.EMAIL_FROM ||
        'AUS Tourism Souvenirs <sourabhck.in@gmail.com>',
      to: email,
      subject: 'Password Reset - AUS Tourism Souvenirs',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
          <!-- Header -->
          <div style="background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%); padding: 30px; text-align: center;">
            <h1 style="color: white; margin: 0; font-size: 28px; font-weight: bold;">
              🔐 Password Reset Request
            </h1>
            <p style="color: #fecaca; margin: 10px 0 0 0; font-size: 16px;">
              AUS Tourism Souvenirs
            </p>
          </div>

          <!-- Content -->
          <div style="padding: 40px 30px;">
            <h2 style="color: #1a202c; margin: 0 0 20px 0; font-size: 24px;">
              Hello${firstName ? ` ${firstName}` : ''}! 👋
            </h2>
            
            <p style="color: #4a5568; line-height: 1.6; margin: 0 0 20px 0; font-size: 16px;">
              We received a request to reset your password for your AUS Tourism Souvenirs account. 
              If you made this request, click the button below to reset your password.
            </p>
            
            <!-- Call to Action Button -->
            <div style="text-align: center; margin: 40px 0;">
              <a href="${resetUrl}" 
                 style="background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%); 
                        color: white; 
                        padding: 16px 32px; 
                        text-decoration: none; 
                        border-radius: 8px; 
                        display: inline-block; 
                        font-weight: bold; 
                        font-size: 16px;
                        box-shadow: 0 4px 15px rgba(220, 38, 38, 0.3);">
                🔑 Reset My Password
              </a>
            </div>
            
            <!-- Alternative Link -->
            <div style="background-color: #fef2f2; padding: 20px; border-radius: 8px; margin: 30px 0; border: 1px solid #fecaca;">
              <p style="color: #991b1b; margin: 0 0 10px 0; font-size: 14px; font-weight: bold;">
                Button not working? Copy and paste this link:
              </p>
              <p style="word-break: break-all; color: #dc2626; font-size: 14px; margin: 0; padding: 10px; background-color: #ffffff; border-radius: 4px; border: 1px solid #f5c6cb;">
                ${resetUrl}
              </p>
            </div>

            <!-- Security Warning -->
            <div style="background-color: #fff7ed; padding: 20px; border-radius: 8px; border-left: 4px solid #ff6b35;">
              <p style="color: #9a3412; margin: 0; font-size: 14px; line-height: 1.5;">
                ⚠️ <strong>Important:</strong> This password reset link will expire in 1 hour for security reasons. 
                If you didn't request this reset, please ignore this email and your password will remain unchanged.
              </p>
            </div>
          </div>

          <!-- Footer -->
          <div style="background-color: #f7fafc; padding: 30px; text-align: center; border-top: 1px solid #e2e8f0;">
            <p style="color: #718096; font-size: 12px; margin: 0 0 10px 0;">
              © 2024 AUS Tourism Souvenirs - Secure Account Management
            </p>
            <p style="color: #a0aec0; font-size: 11px; margin: 0;">
              Need help? Contact us at support@austourismsouvenirs.com
            </p>
          </div>
        </div>
      `,
    };

    await transporter.sendMail(mailOptions);
    console.log(`✅ Password reset email sent to ${email}`);
  } catch (error) {
    console.error('❌ Failed to send password reset email:', error);
    throw new Error('Failed to send password reset email');
  }
};

/**
 * Send welcome email after successful email verification
 * UPDATED: Enhanced with Australian tourism branding
 */
export const sendWelcomeEmail = async (
  email: string,
  firstName?: string
): Promise<void> => {
  try {
    const mailOptions = {
      from:
        process.env.EMAIL_FROM ||
        'AUS Tourism Souvenirs <sourabhck.in@gmail.com>',
      to: email,
      subject: 'Welcome to AUS Tourism Souvenirs! 🇦🇺',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff;">
          <!-- Header -->
          <div style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 30px; text-align: center;">
            <h1 style="color: white; margin: 0; font-size: 28px; font-weight: bold;">
              🎉 Welcome to AUS Tourism Souvenirs!
            </h1>
            <p style="color: #d1fae5; margin: 10px 0 0 0; font-size: 16px;">
              Your email has been verified successfully
            </p>
          </div>

          <!-- Content -->
          <div style="padding: 40px 30px;">
            <h2 style="color: #1a202c; margin: 0 0 20px 0; font-size: 24px;">
              G'day${firstName ? ` ${firstName}` : ''}! 🇦🇺
            </h2>
            
            <p style="color: #4a5568; line-height: 1.6; margin: 0 0 30px 0; font-size: 16px;">
              Your account has been successfully verified and you're all set to explore our amazing collection 
              of authentic Australian souvenirs and gifts!
            </p>

            <!-- What You Can Do Now -->
            <div style="background-color: #f0f9ff; padding: 25px; border-radius: 8px; margin: 30px 0; border: 1px solid #bae6fd;">
              <h3 style="color: #0c4a6e; margin: 0 0 15px 0; font-size: 18px;">🎁 What you can do now:</h3>
              <ul style="color: #0369a1; margin: 0; padding-left: 20px; line-height: 1.8;">
                <li>Browse our extensive collection of Australian souvenirs</li>
                <li>Place orders with confidence and secure checkout</li>
                <li>Track your orders and manage your account</li>
                <li>Enjoy role-based pricing based on your account type</li>
                <li>Save your favorite products for later</li>
              </ul>
            </div>
            
            <!-- Call to Action -->
            <div style="text-align: center; margin: 40px 0;">
              <a href="${process.env.FRONTEND_URL}" 
                 style="background: linear-gradient(135deg, #0066cc 0%, #1e40af 100%); 
                        color: white; 
                        padding: 16px 32px; 
                        text-decoration: none; 
                        border-radius: 8px; 
                        display: inline-block; 
                        font-weight: bold; 
                        font-size: 16px;
                        box-shadow: 0 4px 15px rgba(0, 102, 204, 0.3);">
                🛍️ Start Shopping Now
              </a>
            </div>

            <!-- Featured Categories -->
            <div style="margin: 40px 0;">
              <h3 style="color: #1a202c; margin: 0 0 20px 0; font-size: 18px;">🏝️ Popular Categories:</h3>
              <div style="display: flex; flex-wrap: wrap; gap: 10px;">
                <span style="background-color: #eff6ff; color: #1e40af; padding: 8px 16px; border-radius: 20px; font-size: 14px; border: 1px solid #bfdbfe;">
                  🪃 Traditional Boomerangs
                </span>
                <span style="background-color: #fff7ed; color: #c2410c; padding: 8px 16px; border-radius: 20px; font-size: 14px; border: 1px solid #fed7aa;">
                  🧸 Koala Plushies
                </span>
                <span style="background-color: #fffbeb; color: #d97706; padding: 8px 16px; border-radius: 20px; font-size: 14px; border: 1px solid #fde68a;">
                  🏅 Custom Medals
                </span>
                <span style="background-color: #f0fdf4; color: #166534; padding: 8px 16px; border-radius: 20px; font-size: 14px; border: 1px solid #bbf7d0;">
                  📌 Collectible Pins
                </span>
              </div>
            </div>

            <!-- Support Info -->
            <div style="background-color: #fafafa; padding: 20px; border-radius: 8px; margin: 30px 0;">
              <h3 style="color: #374151; margin: 0 0 10px 0; font-size: 16px;">Need Help Getting Started?</h3>
              <p style="color: #6b7280; margin: 0; font-size: 14px; line-height: 1.5;">
                Our friendly support team is here to help! Contact us at 
                <a href="mailto:support@austourismsouvenirs.com" style="color: #0066cc; text-decoration: none;">
                  support@austourismsouvenirs.com
                </a> 
                for any questions about our products or ordering process.
              </p>
            </div>
          </div>

          <!-- Footer -->
          <div style="background-color: #f7fafc; padding: 30px; text-align: center; border-top: 1px solid #e2e8f0;">
            <p style="color: #718096; font-size: 12px; margin: 0 0 10px 0;">
              © 2024 AUS Tourism Souvenirs - Proudly Australian Owned & Operated
            </p>
            <p style="color: #a0aec0; font-size: 11px; margin: 0;">
              Premium Australian products delivered worldwide 🌏
            </p>
          </div>
        </div>
      `,
    };

    await transporter.sendMail(mailOptions);
    console.log(`✅ Welcome email sent to ${email}`);
  } catch (error) {
    console.error('❌ Failed to send welcome email:', error);
    // Don't throw error for welcome email - it's not critical
    console.log('ℹ️ Welcome email failed but registration continues');
  }
};

/**
 * Send test email to verify configuration
 * ADDED: Test function to verify email setup works
 */
export const sendTestEmail = async (
  email: string = 'sourabhck.in@gmail.com'
): Promise<void> => {
  try {
    const mailOptions = {
      from:
        process.env.EMAIL_FROM ||
        'AUS Tourism Souvenirs <sourabhck.in@gmail.com>',
      to: email,
      subject: '🧪 Email Service Test - AUS Tourism Souvenirs',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 40px; background-color: #ffffff;">
          <div style="text-align: center; padding: 30px; background: linear-gradient(135deg, #0066cc 0%, #ff6b35 100%); border-radius: 12px; margin-bottom: 30px;">
            <h1 style="color: white; margin: 0; font-size: 28px;">✅ Email Service Test</h1>
            <p style="color: #e3f2fd; margin: 10px 0 0 0;">AUS Tourism Souvenirs Backend</p>
          </div>
          
          <div style="text-align: center;">
            <h2 style="color: #1a202c; margin: 0 0 20px 0;">🎉 Success!</h2>
            <p style="color: #4a5568; font-size: 16px; line-height: 1.6;">
              Your email service is configured correctly and ready to send verification emails!
            </p>
            <p style="color: #718096; font-size: 14px; margin-top: 30px;">
              Test sent at: ${new Date().toLocaleString()}
            </p>
          </div>
        </div>
      `,
    };

    await transporter.sendMail(mailOptions);
    console.log(`✅ Test email sent successfully to ${email}`);
  } catch (error) {
    console.error('❌ Test email failed:', error);
    throw new Error(`Test email failed: ${error}`);
  }
};

/**
 * Test email configuration
 * ENHANCED: Better error reporting
 */
export const testEmailConfig = async (): Promise<boolean> => {
  try {
    console.log('🔍 Testing email server connection...');
    await transporter.verify();
    console.log('✅ Email server connection verified successfully');
    return true;
  } catch (error) {
    console.error('❌ Email server connection failed:', error);
    console.error('📧 Check your EMAIL_* environment variables in .env file');
    console.log('📧 Email config:', {
      host: process.env.EMAIL_HOST,
      port: process.env.EMAIL_PORT,
      user: process.env.EMAIL_USER,
      password: process.env.EMAIL_PASSWORD ? '***SET***' : 'NOT SET',
    });
    return false;
  }
};
