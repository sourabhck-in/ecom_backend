// apps/backend/src/database/seedData.ts
// REBUILT: Design+Variant System - Seeds designs, base_products, colors, products, variants

import { query } from '../config/database';
import { hashPassword } from '../utils/password';

export class SeedData {
  async seedRoles(): Promise<void> {
    console.log('🌱 Seeding roles...');

    const roles = [
      { name: 'customer', description: 'Regular retail customer' },
      { name: 'wholesale', description: 'Wholesale buyer with bulk pricing' },
      { name: 'admin', description: 'Administrator with full access' },
    ];

    for (const role of roles) {
      await query(
        `
        INSERT INTO roles (name, description) 
        VALUES ($1, $2) 
        ON CONFLICT (name) DO NOTHING
      `,
        [role.name, role.description]
      );
    }

    console.log('✅ Roles seeded (customer, wholesale, admin)');
  }

  async seedColors(): Promise<void> {
    console.log('🌱 Seeding colors...');

    const colors = [
      // Metals
      { name: 'Gold', hex_code: '#FFD700', display_order: 1 },
      { name: 'Silver', hex_code: '#C0C0C0', display_order: 2 },
      { name: 'Bronze', hex_code: '#CD7F32', display_order: 3 },

      // Primary Colors
      { name: 'Red', hex_code: '#FF0000', display_order: 4 },
      { name: 'Blue', hex_code: '#0000FF', display_order: 5 },
      { name: 'Green', hex_code: '#00FF00', display_order: 6 },

      // Pastels
      { name: 'Pink', hex_code: '#FFC0CB', display_order: 7 },
      { name: 'Light Blue', hex_code: '#ADD8E6', display_order: 8 },
      { name: 'Mint Green', hex_code: '#98FB98', display_order: 9 },

      // Earth Tones
      { name: 'Brown', hex_code: '#8B4513', display_order: 10 },
      { name: 'Tan', hex_code: '#D2B48C', display_order: 11 },
      { name: 'Natural Wood', hex_code: '#DEB887', display_order: 12 },

      // Classic
      { name: 'Black', hex_code: '#000000', display_order: 13 },
      { name: 'White', hex_code: '#FFFFFF', display_order: 14 },
    ];

    for (const color of colors) {
      try {
        await query(
          `
          INSERT INTO colors (name, hex_code, display_order) 
          VALUES ($1, $2, $3) 
          ON CONFLICT (name) DO UPDATE SET
            hex_code = EXCLUDED.hex_code,
            display_order = EXCLUDED.display_order
        `,
          [color.name, color.hex_code, color.display_order]
        );
      } catch (error) {
        console.log(`⚠️  Color ${color.name} already exists, skipping...`);
      }
    }

    console.log('✅ Colors seeded');
  }

  async seedBaseProducts(): Promise<void> {
    console.log('🌱 Seeding base products...');

    // Check existing base products first
    const existingBaseProducts = await query('SELECT name FROM base_products');
    const existingNames = existingBaseProducts.rows.map(row => row.name);

    const baseProducts = [
      // Drinkware
      {
        name: 'Mug',
        description: 'Ceramic coffee mug',
        category: 'Drinkware',
        material: 'Ceramic',
        dimensions: '10x8x9 cm',
        weight_grams: 340,
      },
      {
        name: 'Water Bottle',
        description: 'Insulated water bottle',
        category: 'Drinkware',
        material: 'Stainless Steel',
        dimensions: '25x7x7 cm',
        weight_grams: 450,
      },

      // Badges & Pins - Note: 'Button' might already exist from migration
      {
        name: 'Button',
        description: 'Round pin button',
        category: 'Badges',
        material: 'Metal',
        dimensions: '5x5x1 cm',
        weight_grams: 25,
      },
      {
        name: 'Medal',
        description: 'Award medal with ribbon',
        category: 'Badges',
        material: 'Metal',
        dimensions: '8x6x1 cm',
        weight_grams: 85,
      },
      {
        name: 'Pin',
        description: 'Enamel pin badge',
        category: 'Badges',
        material: 'Metal',
        dimensions: '3x3x0.5 cm',
        weight_grams: 15,
      },

      // Accessories
      {
        name: 'Keychain',
        description: 'Metal keychain',
        category: 'Accessories',
        material: 'Metal',
        dimensions: '5x3x1 cm',
        weight_grams: 35,
      },
      {
        name: 'Key Ring',
        description: 'Key ring attachment',
        category: 'Accessories',
        material: 'Metal',
        dimensions: '30mm diameter',
        weight_grams: 35,
      },
      {
        name: 'Magnet',
        description: 'Fridge magnet',
        category: 'Accessories',
        material: 'Ceramic',
        dimensions: '8x5x0.5 cm',
        weight_grams: 25,
      },
      {
        name: 'Bottle Opener',
        description: 'Functional bottle opener',
        category: 'Accessories',
        material: 'Metal',
        dimensions: '12x3x1 cm',
        weight_grams: 65,
      },
      {
        name: 'Zip Tag',
        description: 'Zip tag attachment',
        category: 'Accessories',
        material: 'Metal',
        dimensions: '25mm x 15mm',
        weight_grams: 20,
      },

      // Home Decor
      {
        name: 'Coaster',
        description: 'Ceramic drink coaster',
        category: 'Home Decor',
        material: 'Ceramic',
        dimensions: '10x10x1 cm',
        weight_grams: 85,
      },
      {
        name: 'Placemat',
        description: 'Decorative placemat',
        category: 'Home Decor',
        material: 'Fabric',
        dimensions: '45x30x0.5 cm',
        weight_grams: 150,
      },

      // Toys - Note: 'Koala Plushie' might already exist from migration
      {
        name: 'Plushie',
        description: 'Soft toy plushie',
        category: 'Toys',
        material: 'Fabric',
        dimensions: '20x15x10 cm',
        weight_grams: 200,
      },
      {
        name: 'Koala Plushie',
        description: 'Soft plush koala toy',
        category: 'Toys',
        material: 'Fabric',
        dimensions: '150mm x 100mm',
        weight_grams: 200,
      },
      {
        name: 'Stuffed Animal',
        description: 'Large stuffed animal',
        category: 'Toys',
        material: 'Fabric',
        dimensions: '35x25x15 cm',
        weight_grams: 400,
      },
      {
        name: 'Puzzle',
        description: 'Jigsaw puzzle',
        category: 'Toys',
        material: 'Cardboard',
        dimensions: '30x20x5 cm',
        weight_grams: 500,
      },

      // Instruments
      {
        name: 'Boomerang',
        description: 'Traditional boomerang',
        category: 'Instruments',
        material: 'Wood',
        dimensions: '45x8x2 cm',
        weight_grams: 180,
      },
      {
        name: 'Didgeridoo',
        description: 'Traditional didgeridoo',
        category: 'Instruments',
        material: 'Wood',
        dimensions: '120x8x8 cm',
        weight_grams: 1200,
      },
    ];

    for (const baseProduct of baseProducts) {
      if (existingNames.includes(baseProduct.name)) {
        console.log(
          `⚠️  Base product ${baseProduct.name} already exists, skipping...`
        );
        continue;
      }

      try {
        await query(
          `
          INSERT INTO base_products (name, description, category, material, dimensions, weight_grams) 
          VALUES ($1, $2, $3, $4, $5, $6)
        `,
          [
            baseProduct.name,
            baseProduct.description,
            baseProduct.category,
            baseProduct.material,
            baseProduct.dimensions,
            baseProduct.weight_grams,
          ]
        );
        console.log(`✅ Added base product: ${baseProduct.name}`);
      } catch (error) {
        console.log(
          `⚠️  Failed to add base product ${baseProduct.name}:`,
          error
        );
      }
    }

    console.log('✅ Base products seeded');
  }

  async seedDesigns(): Promise<void> {
    console.log('🌱 Seeding designs...');

    // Check existing designs first
    const existingDesigns = await query('SELECT name FROM designs');
    const existingNames = existingDesigns.rows.map(row => row.name);

    const designs = [
      {
        name: 'Australian Flag',
        description:
          'Classic Australian flag design with Union Jack and Southern Cross',
        image_url: '/designs/australian-flag.jpg',
        tags: ['australia', 'flag', 'patriotic', 'national'],
      },
      {
        name: 'Sydney Opera House',
        description: 'Iconic Sydney Opera House silhouette',
        image_url: '/designs/sydney-opera-house.jpg',
        tags: ['sydney', 'landmark', 'architecture', 'australia'],
      },
      {
        name: 'Uluru Ayers Rock',
        description: 'Sacred Uluru rock formation in the Red Centre',
        image_url: '/designs/uluru-ayers-rock.jpg',
        tags: ['uluru', 'ayers rock', 'outback', 'sacred', 'red centre'],
      },
      {
        name: 'Great Barrier Reef',
        description: 'Colorful coral reef with tropical fish',
        image_url: '/designs/great-barrier-reef.jpg',
        tags: ['reef', 'coral', 'marine', 'queensland', 'diving'],
      },
      {
        name: 'Melbourne Laneways',
        description: "Street art inspired by Melbourne's famous laneways",
        image_url: '/designs/melbourne-laneways.jpg',
        tags: ['melbourne', 'street art', 'urban', 'culture', 'laneways'],
      },
      {
        name: 'Kangaroo Silhouette',
        description: 'Classic Australian kangaroo in jumping pose',
        image_url: '/designs/kangaroo-silhouette.jpg',
        tags: ['kangaroo', 'animal', 'australia', 'native', 'wildlife'],
      },
      {
        name: 'Koala on Eucalyptus',
        description: 'Cute koala bear sitting on eucalyptus branch',
        image_url: '/designs/koala-eucalyptus.jpg',
        tags: ['koala', 'eucalyptus', 'animal', 'cute', 'native'],
      },
      {
        name: 'Harbour Bridge',
        description: 'Sydney Harbour Bridge iconic arch design',
        image_url: '/designs/harbour-bridge.jpg',
        tags: ['sydney', 'bridge', 'harbour', 'landmark', 'architecture'],
      },
    ];

    for (const design of designs) {
      if (existingNames.includes(design.name)) {
        console.log(`⚠️  Design ${design.name} already exists, skipping...`);
        continue;
      }

      try {
        await query(
          `
          INSERT INTO designs (name, description, image_url, tags) 
          VALUES ($1, $2, $3, $4)
        `,
          [design.name, design.description, design.image_url, design.tags]
        );
        console.log(`✅ Added design: ${design.name}`);
      } catch (error) {
        console.log(`⚠️  Failed to add design ${design.name}:`, error);
      }
    }

    console.log('✅ Designs seeded');
  }

  async seedProducts(): Promise<void> {
    console.log('🌱 Seeding products...');

    // Get IDs for reference
    const designIds = await this.getDesignIds();
    const baseProductIds = await this.getBaseProductIds();

    // Check existing products first
    const existingProducts = await query('SELECT name FROM products');
    const existingNames = existingProducts.rows.map(row => row.name);

    // Design-based products (design + base_product combinations)
    const designProducts = [
      // Australian Flag products
      {
        name: 'Australian Flag Button',
        design_name: 'Australian Flag',
        base_product_name: 'Button',
        is_standalone: false,
      },
      {
        name: 'Australian Flag Mug',
        design_name: 'Australian Flag',
        base_product_name: 'Mug',
        is_standalone: false,
      },
      {
        name: 'Australian Flag Keychain',
        design_name: 'Australian Flag',
        base_product_name: 'Keychain',
        is_standalone: false,
      },
      {
        name: 'Australian Flag Magnet',
        design_name: 'Australian Flag',
        base_product_name: 'Magnet',
        is_standalone: false,
      },

      // Sydney Opera House products
      {
        name: 'Sydney Opera House Mug',
        design_name: 'Sydney Opera House',
        base_product_name: 'Mug',
        is_standalone: false,
      },
      {
        name: 'Sydney Opera House Coaster',
        design_name: 'Sydney Opera House',
        base_product_name: 'Coaster',
        is_standalone: false,
      },
      {
        name: 'Sydney Opera House Keychain',
        design_name: 'Sydney Opera House',
        base_product_name: 'Keychain',
        is_standalone: false,
      },

      // Uluru products
      {
        name: 'Uluru Water Bottle',
        design_name: 'Uluru Ayers Rock',
        base_product_name: 'Water Bottle',
        is_standalone: false,
      },
      {
        name: 'Uluru Coaster',
        design_name: 'Uluru Ayers Rock',
        base_product_name: 'Coaster',
        is_standalone: false,
      },

      // Great Barrier Reef products
      {
        name: 'Reef Mug',
        design_name: 'Great Barrier Reef',
        base_product_name: 'Mug',
        is_standalone: false,
      },
      {
        name: 'Reef Coaster Set',
        design_name: 'Great Barrier Reef',
        base_product_name: 'Coaster',
        is_standalone: false,
      },

      // Melbourne Laneways products
      {
        name: 'Melbourne Street Art Mug',
        design_name: 'Melbourne Laneways',
        base_product_name: 'Mug',
        is_standalone: false,
      },
      {
        name: 'Melbourne Laneways Magnet',
        design_name: 'Melbourne Laneways',
        base_product_name: 'Magnet',
        is_standalone: false,
      },
    ];

    // Standalone products (no design, just base_product + colors)
    const standaloneProducts = [
      {
        name: 'Koala Plushie',
        base_product_name: 'Koala Plushie',
        is_standalone: true,
      },
      {
        name: 'Kangaroo Stuffed Animal',
        base_product_name: 'Stuffed Animal',
        is_standalone: true,
      },
      {
        name: 'Traditional Boomerang',
        base_product_name: 'Boomerang',
        is_standalone: true,
      },
      {
        name: 'Authentic Didgeridoo',
        base_product_name: 'Didgeridoo',
        is_standalone: true,
      },
      {
        name: 'Australia Map Puzzle',
        base_product_name: 'Puzzle',
        is_standalone: true,
      },
      {
        name: 'Soft Plushie Toy',
        base_product_name: 'Plushie',
        is_standalone: true,
      },
    ];

    // Insert design-based products
    for (const product of designProducts) {
      if (existingNames.includes(product.name)) {
        console.log(`⚠️  Product ${product.name} already exists, skipping...`);
        continue;
      }

      const designId = designIds[product.design_name];
      const baseProductId = baseProductIds[product.base_product_name];

      if (!designId) {
        console.log(
          `⚠️  Design '${product.design_name}' not found, skipping product ${product.name}`
        );
        continue;
      }

      if (!baseProductId) {
        console.log(
          `⚠️  Base product '${product.base_product_name}' not found, skipping product ${product.name}`
        );
        continue;
      }

      try {
        await query(
          `
          INSERT INTO products (name, design_id, base_product_id, is_standalone_product) 
          VALUES ($1, $2, $3, $4)
        `,
          [product.name, designId, baseProductId, product.is_standalone]
        );
        console.log(`✅ Added design product: ${product.name}`);
      } catch (error) {
        console.log(`⚠️  Failed to add product ${product.name}:`, error);
      }
    }

    // Insert standalone products
    for (const product of standaloneProducts) {
      if (existingNames.includes(product.name)) {
        console.log(`⚠️  Product ${product.name} already exists, skipping...`);
        continue;
      }

      const baseProductId = baseProductIds[product.base_product_name];

      if (!baseProductId) {
        console.log(
          `⚠️  Base product '${product.base_product_name}' not found, skipping product ${product.name}`
        );
        continue;
      }

      try {
        await query(
          `
          INSERT INTO products (name, design_id, base_product_id, is_standalone_product) 
          VALUES ($1, NULL, $2, $3)
        `,
          [product.name, baseProductId, product.is_standalone]
        );
        console.log(`✅ Added standalone product: ${product.name}`);
      } catch (error) {
        console.log(`⚠️  Failed to add product ${product.name}:`, error);
      }
    }

    console.log('✅ Products seeded (design-based + standalone)');
  }

  async seedProductVariants(): Promise<void> {
    console.log('🌱 Seeding product variants...');

    const colorIds = await this.getColorIds();
    const products = await query(
      'SELECT id, name, is_standalone_product FROM products'
    );

    for (const product of products.rows) {
      const productId = product.id;
      const productName = product.name;
      const isStandalone = product.is_standalone_product;

      // Define color combinations and pricing based on product type
      let colorCombinations: string[] = [];
      let wholesalePrice = 10.0;

      if (productName.includes('Button') || productName.includes('Pin')) {
        colorCombinations = ['Gold', 'Silver', 'Bronze'];
        wholesalePrice = 5.0;
      } else if (productName.includes('Mug')) {
        colorCombinations = ['White', 'Black', 'Blue', 'Red'];
        wholesalePrice = 8.0;
      } else if (productName.includes('Keychain')) {
        colorCombinations = ['Gold', 'Silver', 'Black'];
        wholesalePrice = 6.0;
      } else if (productName.includes('Coaster')) {
        colorCombinations = ['Natural Wood', 'White', 'Brown'];
        wholesalePrice = 4.0;
      } else if (productName.includes('Plushie')) {
        colorCombinations = ['Pink', 'Light Blue', 'Mint Green'];
        wholesalePrice = 12.0;
      } else if (productName.includes('Stuffed Animal')) {
        colorCombinations = ['Brown', 'Tan', 'Natural Wood'];
        wholesalePrice = 18.0;
      } else if (productName.includes('Boomerang')) {
        colorCombinations = ['Natural Wood', 'Brown', 'Tan'];
        wholesalePrice = 15.0;
      } else if (productName.includes('Didgeridoo')) {
        colorCombinations = ['Natural Wood', 'Brown'];
        wholesalePrice = 45.0;
      } else if (productName.includes('Puzzle')) {
        colorCombinations = ['White', 'Black'];
        wholesalePrice = 20.0;
      } else {
        // Default combinations
        colorCombinations = ['Gold', 'Silver', 'Black', 'White'];
        wholesalePrice = 10.0;
      }

      // Create variants for each color
      for (const colorName of colorCombinations) {
        const colorId = colorIds[colorName];
        if (!colorId) continue;

        const customerPrice = wholesalePrice * 2; // Business rule: 2x wholesale
        const stockQuantity = Math.floor(Math.random() * 80) + 20; // Random stock 20-100
        const sku = this.generateSKU(productName, colorName);

        // Only standalone products can have discounts
        const discountPct =
          isStandalone && Math.random() < 0.3
            ? Math.floor(Math.random() * 20) + 5
            : 0;
        const salePct =
          isStandalone && !discountPct && Math.random() < 0.2
            ? Math.floor(Math.random() * 15) + 5
            : 0;

        await query(
          `
          INSERT INTO product_variants 
          (product_id, color_id, wholesale_price, customer_price, discount_pct, sale_pct, stock_quantity, sku) 
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
          ON CONFLICT (product_id, color_id) DO NOTHING
        `,
          [
            productId,
            colorId,
            wholesalePrice,
            customerPrice,
            discountPct,
            salePct,
            stockQuantity,
            sku,
          ]
        );
      }
    }

    console.log('✅ Product variants seeded with pricing and stock');
  }

  async seedAdminUser(): Promise<void> {
    console.log('🌱 Creating admin user...');

    const roleResult = await query('SELECT id FROM roles WHERE name = $1', [
      'admin',
    ]);
    if (roleResult.rows.length === 0) {
      console.log('⚠️  Admin role not found, skipping admin user creation');
      return;
    }

    const adminRoleId = roleResult.rows[0].id;
    const hashedPassword = await hashPassword('Admin123!');

    await query(
      `
      INSERT INTO users (email, password_hash, first_name, last_name, role_id, email_verified) 
      VALUES ($1, $2, $3, $4, $5, TRUE) 
      ON CONFLICT (email) DO NOTHING
    `,
      [
        'admin@austourismsouvenirs.com',
        hashedPassword,
        'Admin',
        'User',
        adminRoleId,
      ]
    );

    console.log('✅ Admin user created (email: admin@austourismsouvenirs.com)');
    console.log('🔑 Password: Admin123!');
  }

  async seedTestUsers(): Promise<void> {
    console.log('🌱 Creating test users...');

    const testUsers = [
      {
        email: 'customer@test.com',
        password: 'Customer123!',
        first_name: 'Test',
        last_name: 'Customer',
        role: 'customer',
      },
      {
        email: 'wholesale@test.com',
        password: 'Wholesale123!',
        first_name: 'Test',
        last_name: 'Wholesale',
        role: 'wholesale',
      },
    ];

    for (const user of testUsers) {
      const roleResult = await query('SELECT id FROM roles WHERE name = $1', [
        user.role,
      ]);
      if (roleResult.rows.length === 0) continue;

      const hashedPassword = await hashPassword(user.password);

      await query(
        `
        INSERT INTO users (email, password_hash, first_name, last_name, role_id, email_verified) 
        VALUES ($1, $2, $3, $4, $5, TRUE) 
        ON CONFLICT (email) DO NOTHING
      `,
        [
          user.email,
          hashedPassword,
          user.first_name,
          user.last_name,
          roleResult.rows[0].id,
        ]
      );

      console.log(`✅ Created test user: ${user.email} (${user.role})`);
    }
  }

  // Helper methods
  private async getDesignIds(): Promise<{ [key: string]: number }> {
    const result = await query('SELECT id, name FROM designs');
    const designIds: { [key: string]: number } = {};
    result.rows.forEach(row => {
      designIds[row.name] = row.id;
    });
    return designIds;
  }

  private async getBaseProductIds(): Promise<{ [key: string]: number }> {
    const result = await query('SELECT id, name FROM base_products');
    const baseProductIds: { [key: string]: number } = {};
    result.rows.forEach(row => {
      baseProductIds[row.name] = row.id;
    });
    return baseProductIds;
  }

  private async getColorIds(): Promise<{ [key: string]: number }> {
    const result = await query('SELECT id, name FROM colors');
    const colorIds: { [key: string]: number } = {};
    result.rows.forEach(row => {
      colorIds[row.name] = row.id;
    });
    return colorIds;
  }

  private generateSKU(productName: string, colorName: string): string {
    // Generate SKU like: AUSFLAG-BTN-GOLD, KOALA-PLUSH-PINK
    const productPart = productName
      .substring(0, 8)
      .toUpperCase()
      .replace(/[^A-Z]/g, '');
    const colorPart = colorName
      .substring(0, 4)
      .toUpperCase()
      .replace(/[^A-Z]/g, '');
    return `${productPart}-${colorPart}`;
  }

  async runAllSeeds(): Promise<void> {
    console.log('🌱 Starting Design+Variant System seeding...');

    try {
      await this.seedRoles();
      await this.seedColors();
      await this.seedBaseProducts();
      await this.seedDesigns();
      await this.seedProducts();
      await this.seedProductVariants();
      await this.seedAdminUser();
      await this.seedTestUsers();

      console.log('✅ All seed data completed successfully!');
      console.log('');
      console.log('🎯 Test accounts created:');
      console.log('  Admin: admin@austourismsouvenirs.com / Admin123!');
      console.log('  Customer: customer@test.com / Customer123!');
      console.log('  Wholesale: wholesale@test.com / Wholesale123!');
      console.log('');
      console.log('🎨 Sample data created:');
      console.log(
        '  • 8 reusable designs (Australian Flag, Sydney Opera House, etc.)'
      );
      console.log('  • 15 base products (Mugs, Buttons, Plushies, etc.)');
      console.log('  • 14 colors (Gold, Silver, Pink, etc.)');
      console.log('  • 18 products (13 design-based + 5 standalone)');
      console.log('  • ~60 product variants with pricing and stock');
    } catch (error) {
      console.error('❌ Seeding failed:', error);
      throw error;
    }
  }
}

// Execution block for direct script running
async function runSeeds() {
  const seeder = new SeedData();
  await seeder.runAllSeeds();
  process.exit(0);
}

// Only run if this file is executed directly
if (require.main === module) {
  runSeeds().catch(error => {
    console.error('Seeding failed:', error);
    process.exit(1);
  });
}
