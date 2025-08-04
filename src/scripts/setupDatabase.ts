// apps/backend/src/scripts/setupDatabase.ts

import { testConnection } from '../config/database';
import { MigrationRunner } from '../database/migrationRunner';
import { SeedData } from '../database/seedData';
import pool from '../config/database'; // Import the pool to close it

const setupDatabase = async () => {
  try {
    console.log('🏗️  Setting up database...');

    // Test connection
    console.log('🔍 Testing database connection...');
    const connected = await testConnection();
    if (!connected) {
      console.error('❌ Database connection failed');
      process.exit(1);
    }

    // Run migrations
    console.log('📊 Running database migrations...');
    const migrationRunner = new MigrationRunner();
    await migrationRunner.runMigrations();

    // Seed data
    console.log('🌱 Seeding database...');
    const seedData = new SeedData();
    await seedData.runAllSeeds();

    console.log('✅ Database setup completed successfully!');
    console.log('\n📋 Summary:');
    console.log('   - Database connected');
    console.log('   - Migrations executed');
    console.log('   - Seed data inserted');
    console.log('   - Admin user created');
    console.log('\n🔑 Default admin credentials:');
    console.log('   Email: admin@austourismsouvenirs.com');
    console.log('   Password: (change the hash in seedData.ts)');
    console.log(
      '\n⚠️  Remember to change the admin password before production!'
    );
  } catch (error) {
    console.error('❌ Database setup failed:', error);
    process.exit(1);
  } finally {
    // Close the database connection pool
    console.log('🔄 Closing database connections...');
    await pool.end();
    console.log('👋 Database setup complete. Exiting...');
    process.exit(0);
  }
};

// Run setup if called directly
if (require.main === module) {
  setupDatabase();
}

export { setupDatabase };
