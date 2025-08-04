// apps/backend/src/database/migrationRunner.ts

import fs from 'fs/promises';
import path from 'path';
import { query } from '../config/database';

export class MigrationRunner {
  private migrationsPath: string;

  constructor() {
    this.migrationsPath = path.join(__dirname, 'migrations');
  }

  // Create migrations table if it doesn't exist
  async createMigrationsTable(): Promise<void> {
    const createTableSQL = `
      CREATE TABLE IF NOT EXISTS migrations (
        id SERIAL PRIMARY KEY,
        filename VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;
    await query(createTableSQL);
    console.log('✅ Migrations table ready');
  }

  // Get executed migrations from database
  async getExecutedMigrations(): Promise<string[]> {
    const result = await query('SELECT filename FROM migrations ORDER BY id');
    return result.rows.map(row => row.filename);
  }

  // Get migration files from filesystem
  async getMigrationFiles(): Promise<string[]> {
    try {
      const files = await fs.readdir(this.migrationsPath);
      return files.filter(file => file.endsWith('.sql')).sort(); // Ensure chronological order
    } catch (error) {
      console.log('📁 Creating migrations directory...');
      await fs.mkdir(this.migrationsPath, { recursive: true });
      return [];
    }
  }

  // Run pending migrations
  async runMigrations(): Promise<void> {
    try {
      await this.createMigrationsTable();

      const executedMigrations = await this.getExecutedMigrations();
      const migrationFiles = await this.getMigrationFiles();

      const pendingMigrations = migrationFiles.filter(
        file => !executedMigrations.includes(file)
      );

      if (pendingMigrations.length === 0) {
        console.log('✅ No pending migrations');
        return;
      }

      console.log(
        `🔄 Running ${pendingMigrations.length} pending migrations...`
      );

      for (const filename of pendingMigrations) {
        await this.runSingleMigration(filename);
      }

      console.log('✅ All migrations completed successfully');
    } catch (error) {
      console.error('❌ Migration failed:', error);
      throw error;
    }
  }

  // Run a single migration
  private async runSingleMigration(filename: string): Promise<void> {
    const filepath = path.join(this.migrationsPath, filename);

    try {
      const sql = await fs.readFile(filepath, 'utf-8');

      // Execute the migration SQL
      await query(sql);

      // Record the migration as executed
      await query('INSERT INTO migrations (filename) VALUES ($1)', [filename]);

      console.log(`✅ Executed migration: ${filename}`);
    } catch (error) {
      console.error(`❌ Failed to execute migration ${filename}:`, error);
      throw error;
    }
  }

  // Create a new migration file
  async createMigration(name: string): Promise<string> {
    const timestamp = new Date()
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\..+/, '')
      .replace('T', '_');

    const filename = `${timestamp}_${name}.sql`;
    const filepath = path.join(this.migrationsPath, filename);

    const template = `-- Migration: ${name}
-- Created: ${new Date().toISOString()}

-- Add your SQL here
-- Example:
-- CREATE TABLE example (
--   id SERIAL PRIMARY KEY,
--   name VARCHAR(255) NOT NULL,
--   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
-- );
`;

    await fs.writeFile(filepath, template);
    console.log(`✅ Created migration: ${filename}`);
    return filename;
  }
}
