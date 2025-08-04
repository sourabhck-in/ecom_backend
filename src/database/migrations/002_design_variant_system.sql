-- Migration: Design + Variant System (CLEAN SCHEMA ONLY)
-- Created: 2025-07-18
-- Purpose: Complete database wipe and rebuild with design+variant architecture
-- NOTE: This migration ONLY creates schema - NO sample data

-- ==============================================
-- STEP 1: NUCLEAR OPTION - WIPE EVERYTHING
-- ==============================================

-- Drop all triggers first
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
DROP TRIGGER IF EXISTS update_designs_updated_at ON designs;
DROP TRIGGER IF EXISTS update_base_products_updated_at ON base_products;
DROP TRIGGER IF EXISTS update_products_updated_at ON products;
DROP TRIGGER IF EXISTS update_variants_updated_at ON product_variants;
DROP TRIGGER IF EXISTS update_carts_updated_at ON carts;
DROP TRIGGER IF EXISTS update_cart_items_updated_at ON cart_items;
DROP TRIGGER IF EXISTS update_orders_updated_at ON orders;

-- Drop all functions
DROP FUNCTION IF EXISTS update_updated_at_column();

-- Drop all tables in dependency order (most dependent first)
DROP TABLE IF EXISTS payments CASCADE;
DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS cart_items CASCADE;
DROP TABLE IF EXISTS carts CASCADE;
DROP TABLE IF EXISTS product_variants CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS addresses CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS colors CASCADE;
DROP TABLE IF EXISTS base_products CASCADE;
DROP TABLE IF EXISTS designs CASCADE;
DROP TABLE IF EXISTS roles CASCADE;

-- Drop any remaining legacy tables
DROP TABLE IF EXISTS inventory CASCADE;
DROP TABLE IF EXISTS product_images CASCADE;
DROP TABLE IF EXISTS price_tiers CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS suppliers CASCADE;
DROP TABLE IF EXISTS locations CASCADE;

-- Drop all indexes (in case any persist)
DROP INDEX IF EXISTS idx_users_email;
DROP INDEX IF EXISTS idx_users_role_id;
DROP INDEX IF EXISTS idx_designs_is_active;
DROP INDEX IF EXISTS idx_designs_tags;
DROP INDEX IF EXISTS idx_base_products_category;
DROP INDEX IF EXISTS idx_base_products_is_active;
DROP INDEX IF EXISTS idx_colors_is_active;
DROP INDEX IF EXISTS idx_colors_display_order;
DROP INDEX IF EXISTS idx_products_design_id;
DROP INDEX IF EXISTS idx_products_base_product_id;
DROP INDEX IF EXISTS idx_products_is_standalone;
DROP INDEX IF EXISTS idx_products_is_active;
DROP INDEX IF EXISTS idx_products_is_featured;
DROP INDEX IF EXISTS idx_products_tags;
DROP INDEX IF EXISTS idx_variants_product_id;
DROP INDEX IF EXISTS idx_variants_color_id;
DROP INDEX IF EXISTS idx_variants_stock;
DROP INDEX IF EXISTS idx_variants_price;
DROP INDEX IF EXISTS idx_variants_is_active;
DROP INDEX IF EXISTS idx_carts_user_id;
DROP INDEX IF EXISTS idx_cart_items_cart_id;
DROP INDEX IF EXISTS idx_cart_items_product_variant_id;
DROP INDEX IF EXISTS idx_orders_user_id;
DROP INDEX IF EXISTS idx_orders_status;
DROP INDEX IF EXISTS idx_order_items_order_id;
DROP INDEX IF EXISTS idx_order_items_product_variant_id;
DROP INDEX IF EXISTS idx_addresses_user_id;

-- Drop search indexes
DROP INDEX IF EXISTS idx_designs_name_search;
DROP INDEX IF EXISTS idx_designs_description_search;
DROP INDEX IF EXISTS idx_products_name_search;
DROP INDEX IF EXISTS idx_products_description_search;

-- Drop composite indexes
DROP INDEX IF EXISTS idx_products_active_standalone;
DROP INDEX IF EXISTS idx_products_design_active;
DROP INDEX IF EXISTS idx_variants_active_stock;
DROP INDEX IF EXISTS idx_orders_user_status;

-- Clear any remaining sequences
DROP SEQUENCE IF EXISTS roles_id_seq CASCADE;
DROP SEQUENCE IF EXISTS users_id_seq CASCADE;
DROP SEQUENCE IF EXISTS designs_id_seq CASCADE;
DROP SEQUENCE IF EXISTS base_products_id_seq CASCADE;
DROP SEQUENCE IF EXISTS colors_id_seq CASCADE;
DROP SEQUENCE IF EXISTS products_id_seq CASCADE;
DROP SEQUENCE IF EXISTS product_variants_id_seq CASCADE;
DROP SEQUENCE IF EXISTS addresses_id_seq CASCADE;
DROP SEQUENCE IF EXISTS carts_id_seq CASCADE;
DROP SEQUENCE IF EXISTS cart_items_id_seq CASCADE;
DROP SEQUENCE IF EXISTS orders_id_seq CASCADE;
DROP SEQUENCE IF EXISTS order_items_id_seq CASCADE;
DROP SEQUENCE IF EXISTS payments_id_seq CASCADE;

SELECT 'Database completely wiped - starting fresh!' AS cleanup_status;

-- ==============================================
-- STEP 2: CREATE ROLE SYSTEM (NO VENDOR)
-- ==============================================

CREATE TABLE roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ==============================================
-- STEP 3: CREATE DESIGN SYSTEM TABLES
-- ==============================================

-- Design templates (reusable artwork)
CREATE TABLE designs (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE,
  description TEXT,
  image_url VARCHAR(500),
  tags TEXT[] DEFAULT ARRAY[]::TEXT[],
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Physical product types (Button, Medal, Koala Plushie, etc.)
CREATE TABLE base_products (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  category VARCHAR(100),
  material VARCHAR(100),
  dimensions VARCHAR(100),
  weight_grams INTEGER,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Available colors
CREATE TABLE colors (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  hex_code VARCHAR(7),
  display_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Products (design + base product combinations OR standalone)
CREATE TABLE products (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE,
  description TEXT,
  sku VARCHAR(100) UNIQUE,
  
  -- Design system relationships
  design_id INTEGER REFERENCES designs(id) ON DELETE SET NULL,
  base_product_id INTEGER NOT NULL REFERENCES base_products(id) ON DELETE CASCADE,
  is_standalone_product BOOLEAN NOT NULL DEFAULT FALSE,
  
  -- Search & categorization
  tags TEXT[] DEFAULT ARRAY[]::TEXT[],
  search_keywords TEXT,
  
  -- Status & metadata
  is_active BOOLEAN DEFAULT TRUE,
  is_featured BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  -- Business logic constraints
  CONSTRAINT products_standalone_logic
    CHECK ((is_standalone_product = TRUE AND design_id IS NULL) OR (is_standalone_product = FALSE AND design_id IS NOT NULL))
);

-- Product variants (replaces price_tiers + inventory)
CREATE TABLE product_variants (
  id SERIAL PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  color_id INTEGER NOT NULL REFERENCES colors(id) ON DELETE RESTRICT,
  
  -- Pricing (enforced 2x relationship)
  wholesale_price DECIMAL(10,2) NOT NULL,
  customer_price DECIMAL(10,2) NOT NULL,
  
  -- Discounts (mutually exclusive, only for standalone products)
  discount_pct DECIMAL(5,2) DEFAULT 0 CHECK (discount_pct >= 0 AND discount_pct <= 100),
  sale_pct DECIMAL(5,2) DEFAULT 0 CHECK (sale_pct >= 0 AND sale_pct <= 100),
  
  -- Inventory (optional - can be managed externally)
  stock_quantity INTEGER DEFAULT 0 CHECK (stock_quantity >= 0),
  low_stock_threshold INTEGER DEFAULT 10,
  inventory_reserved INTEGER DEFAULT 0 CHECK (inventory_reserved >= 0),
  
  -- Metadata
  sku VARCHAR(100) UNIQUE,
  weight_grams INTEGER,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  -- Business rule constraints
  CONSTRAINT variants_discount_sale_exclusive
    CHECK (NOT (discount_pct > 0 AND sale_pct > 0)),
    
  CONSTRAINT variants_pricing_logic
    CHECK (customer_price = wholesale_price * 2),
    
  -- Unique constraint: one variant per product+color combination
  UNIQUE(product_id, color_id)
);

-- ==============================================
-- STEP 4: CREATE USER SYSTEM
-- ==============================================

CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    phone VARCHAR(20),
    role_id INTEGER REFERENCES roles(id) DEFAULT 1,
    email_verified BOOLEAN DEFAULT FALSE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ==============================================
-- STEP 5: CREATE CORE ECOMMERCE TABLES
-- ==============================================

-- Addresses
CREATE TABLE addresses (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(20) DEFAULT 'shipping',
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    company VARCHAR(255),
    line1 VARCHAR(255) NOT NULL,
    line2 VARCHAR(255),
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    postal_code VARCHAR(20) NOT NULL,
    country VARCHAR(100) DEFAULT 'Australia',
    is_default BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Carts
CREATE TABLE carts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id)
);

-- Cart items (now references product_variants)
CREATE TABLE cart_items (
    id SERIAL PRIMARY KEY,
    cart_id INTEGER REFERENCES carts(id) ON DELETE CASCADE,
    product_variant_id INTEGER REFERENCES product_variants(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(cart_id, product_variant_id),
    CHECK (quantity > 0)
);

-- Orders
CREATE TABLE orders (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id),
    order_number VARCHAR(50) UNIQUE NOT NULL,
    status VARCHAR(50) DEFAULT 'pending',
    shipping_address_id INTEGER REFERENCES addresses(id),
    billing_address_id INTEGER REFERENCES addresses(id),
    subtotal DECIMAL(10,2) NOT NULL,
    shipping_cost DECIMAL(10,2) DEFAULT 0,
    tax_amount DECIMAL(10,2) DEFAULT 0,
    total_amount DECIMAL(10,2) NOT NULL,
    payment_status VARCHAR(50) DEFAULT 'pending',
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Order items (now references product_variants)
CREATE TABLE order_items (
    id SERIAL PRIMARY KEY,
    order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE,
    product_variant_id INTEGER REFERENCES product_variants(id),
    quantity INTEGER NOT NULL,
    unit_price DECIMAL(10,2) NOT NULL,
    total_price DECIMAL(10,2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Payments
CREATE TABLE payments (
    id SERIAL PRIMARY KEY,
    order_id INTEGER REFERENCES orders(id),
    stripe_payment_intent_id VARCHAR(255),
    amount DECIMAL(10,2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'AUD',
    status VARCHAR(50) DEFAULT 'pending',
    payment_method VARCHAR(50),
    processed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ==============================================
-- STEP 6: CREATE INDEXES FOR PERFORMANCE
-- ==============================================

-- User indexes
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role_id ON users(role_id);

-- Design indexes
CREATE INDEX idx_designs_is_active ON designs(is_active);
CREATE INDEX idx_designs_tags ON designs USING GIN(tags);

-- Base product indexes
CREATE INDEX idx_base_products_category ON base_products(category);
CREATE INDEX idx_base_products_is_active ON base_products(is_active);

-- Color indexes
CREATE INDEX idx_colors_is_active ON colors(is_active);
CREATE INDEX idx_colors_display_order ON colors(display_order);

-- Product indexes
CREATE INDEX idx_products_design_id ON products(design_id);
CREATE INDEX idx_products_base_product_id ON products(base_product_id);
CREATE INDEX idx_products_is_standalone ON products(is_standalone_product);
CREATE INDEX idx_products_is_active ON products(is_active);
CREATE INDEX idx_products_is_featured ON products(is_featured);
CREATE INDEX idx_products_tags ON products USING GIN(tags);

-- Product variant indexes
CREATE INDEX idx_variants_product_id ON product_variants(product_id);
CREATE INDEX idx_variants_color_id ON product_variants(color_id);
CREATE INDEX idx_variants_stock ON product_variants(stock_quantity);
CREATE INDEX idx_variants_price ON product_variants(customer_price);
CREATE INDEX idx_variants_is_active ON product_variants(is_active);

-- Cart/Order indexes
CREATE INDEX idx_carts_user_id ON carts(user_id);
CREATE INDEX idx_cart_items_cart_id ON cart_items(cart_id);
CREATE INDEX idx_cart_items_product_variant_id ON cart_items(product_variant_id);
CREATE INDEX idx_orders_user_id ON orders(user_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_order_items_order_id ON order_items(order_id);
CREATE INDEX idx_order_items_product_variant_id ON order_items(product_variant_id);
CREATE INDEX idx_addresses_user_id ON addresses(user_id);

-- Full-text search indexes
CREATE INDEX idx_designs_name_search ON designs USING gin(to_tsvector('english', name));
CREATE INDEX idx_designs_description_search ON designs USING gin(to_tsvector('english', description));
CREATE INDEX idx_products_name_search ON products USING gin(to_tsvector('english', name));
CREATE INDEX idx_products_description_search ON products USING gin(to_tsvector('english', description));

-- Composite indexes
CREATE INDEX idx_products_active_standalone ON products(is_active, is_standalone_product);
CREATE INDEX idx_products_design_active ON products(design_id, is_active) WHERE design_id IS NOT NULL;
CREATE INDEX idx_variants_active_stock ON product_variants(is_active, stock_quantity);
CREATE INDEX idx_orders_user_status ON orders(user_id, status);

-- ==============================================
-- STEP 7: ADD CONSTRAINTS
-- ==============================================

ALTER TABLE addresses ADD CONSTRAINT check_address_type CHECK (type IN ('shipping', 'billing'));
ALTER TABLE orders ADD CONSTRAINT check_order_status CHECK (status IN ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'));
ALTER TABLE payments ADD CONSTRAINT check_payment_status CHECK (status IN ('pending', 'processing', 'succeeded', 'failed', 'cancelled', 'refunded'));

-- ==============================================
-- STEP 8: CREATE TRIGGERS
-- ==============================================

-- Updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Add triggers for updated_at columns
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_designs_updated_at BEFORE UPDATE ON designs FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_base_products_updated_at BEFORE UPDATE ON base_products FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_variants_updated_at BEFORE UPDATE ON product_variants FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_carts_updated_at BEFORE UPDATE ON carts FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_cart_items_updated_at BEFORE UPDATE ON cart_items FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ==============================================
-- STEP 9: ADD COMMENTS
-- ==============================================

COMMENT ON TABLE designs IS 'Reusable artwork templates that can be applied to base products';
COMMENT ON TABLE base_products IS 'Physical product types (Button, Medal, Plushie, etc.)';
COMMENT ON TABLE colors IS 'Available colors for product variants';
COMMENT ON TABLE products IS 'Product combinations (design + base product) or standalone products';
COMMENT ON TABLE product_variants IS 'Sellable variants with pricing, inventory, and color options';

COMMENT ON COLUMN products.design_id IS 'NULL for standalone products, NOT NULL for design combinations';
COMMENT ON COLUMN products.is_standalone_product IS 'TRUE for products like "Koala Plushie", FALSE for "Australian Flag Button"';
COMMENT ON COLUMN product_variants.customer_price IS 'Always 2x wholesale_price (enforced by constraint)';
COMMENT ON COLUMN product_variants.discount_pct IS 'Only available for standalone products (design products cannot have discounts)';
COMMENT ON COLUMN product_variants.stock_quantity IS 'Optional inventory tracking - can be managed externally if preferred';

-- Success message
SELECT 'CLEAN migration completed successfully!' AS result;
SELECT 'Schema-only migration: NO sample data included' AS approach;
SELECT 'New architecture: designs, base_products, colors, products, product_variants' AS new_tables;
SELECT 'Role system: customer(1), wholesale(2), admin(3) - vendor removed' AS roles;
SELECT 'Cart/Orders now reference product_variants instead of products' AS system_update;
SELECT 'ALL sample data will come from seedData.ts' AS data_source;