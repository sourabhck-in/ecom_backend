// apps/backend/src/tests/database.test.ts
import { testConnection, query } from '../config/database';

describe('Database Connection', () => {
  test('should connect to database successfully', async () => {
    const isConnected = await testConnection();
    expect(isConnected).toBe(true);
  });

  test('should execute simple query', async () => {
    const result = await query('SELECT 1 as test_value');
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].test_value).toBe(1);
  });

  test('should have migrations table', async () => {
    const result = await query(`
      SELECT table_name FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_name = 'migrations'
    `);
    expect(result.rows).toHaveLength(1);
  });

  test('should have all required tables', async () => {
    const expectedTables = [
      'roles',
      'users',
      'categories',
      'suppliers',
      'locations',
      'products',
      'price_tiers',
      'product_images',
      'inventory',
      'addresses',
      'orders',
      'order_items',
      'payments',
    ];

    for (const tableName of expectedTables) {
      const result = await query(
        `
        SELECT table_name FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = $1
      `,
        [tableName]
      );
      expect(result.rows).toHaveLength(1);
    }
  });
});
