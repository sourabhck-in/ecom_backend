// apps/backend/test-jwt.js
const { generateToken, verifyToken, generateTokenPair } = require('./dist/config/jwt');

// Test data
const testUser = {
  id: 1,
  email: 'test@example.com',
  role_id: 1
};

console.log('🧪 Testing JWT functions...\n');

try {
  // Test token generation
  console.log('1. Testing token generation...');
  const token = generateToken(testUser, 'customer');
  console.log('✅ Token generated:', token.substring(0, 50) + '...');

  // Test token verification
  console.log('\n2. Testing token verification...');
  const decoded = verifyToken(token);
  console.log('✅ Token verified:', decoded);

  // Test token pair generation
  console.log('\n3. Testing token pair generation...');
  const tokenPair = generateTokenPair(testUser, 'customer');
  console.log('✅ Access token:', tokenPair.accessToken.substring(0, 30) + '...');
  console.log('✅ Refresh token:', tokenPair.refreshToken.substring(0, 30) + '...');

  console.log('\n🎉 All JWT functions working correctly!');

} catch (error) {
  console.error('❌ JWT test failed:', error.message);
}