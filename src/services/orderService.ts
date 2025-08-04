// apps/backend/src/services/orderService.ts
// COMPLETE REWRITE: V3 Database-First Consistency + RBAC Integration + Proper Type Alignment

import { query, transaction } from '../config/database';
import {
  Order,
  OrderItem,
  CreateOrderRequest,
  OrderDisplay,
  OrderAnalytics,
  OrderSummary,
  CartItemRequest,
  OrderStatus,
  PaymentStatus,
  OrderFilters,
  OrderSearchResponse,
} from '@aus-tourism/shared/src/types/order';
import { Color } from '@aus-tourism/shared/src/types/color';
import { cartService } from './cartService';
import { productVariantService } from './productVariantService';
import { sendWelcomeEmail } from './emailService';

export class OrderService {
  /**
   * Create order from user's cart with V3 RBAC integration
   */
  async createOrderFromCart(
    userId: number,
    orderData: CreateOrderRequest,
    userRole: 'customer' | 'wholesale' = 'customer'
  ): Promise<Order> {
    return await transaction(async client => {
      // Get cart with role-based pricing using existing cartService method
      const cartDisplay = await cartService.getCartForUser(userId, userRole);

      if (cartDisplay.items.length === 0) {
        throw new Error('Cart is empty');
      }

      // Validate cart before creating order
      const validation = await cartService.validateCart(userId);
      if (!validation.isValid) {
        throw new Error(
          `Cart validation failed: ${validation.errors.join(', ')}`
        );
      }

      // Check for unavailable items
      if (cartDisplay.has_unavailable_items) {
        throw new Error(
          'Some items in your cart are no longer available. Please remove them before placing the order.'
        );
      }

      // Generate unique order number
      const orderNumber = await this.generateOrderNumber();

      // Create order with proper RBAC pricing
      const orderResult = await client.query(
        `
        INSERT INTO orders (
          user_id, order_number, shipping_address_id, billing_address_id,
          subtotal, shipping_cost, tax_amount, total_amount, status, payment_status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING *
      `,
        [
          userId,
          orderNumber,
          orderData.shipping_address_id,
          orderData.billing_address_id || orderData.shipping_address_id,
          cartDisplay.subtotal,
          cartDisplay.estimated_shipping,
          cartDisplay.estimated_tax,
          cartDisplay.estimated_total,
          'pending',
          'pending',
        ]
      );

      const order = orderResult.rows[0];

      // Create order items with historical pricing (V3 STANDARD)
      for (const cartItem of cartDisplay.items) {
        await client.query(
          `
          INSERT INTO order_items (
            order_id, product_variant_id, quantity, unit_price, total_price
          )
          VALUES ($1, $2, $3, $4, $5)
        `,
          [
            order.id,
            cartItem.variant.id,
            cartItem.quantity,
            cartItem.unit_price, // Historical price for this user's role
            cartItem.line_total,
          ]
        );

        // Reserve inventory for each variant
        const reserveSuccess = await productVariantService.reserveInventory(
          cartItem.variant.id,
          cartItem.quantity
        );

        if (!reserveSuccess) {
          throw new Error(
            `Insufficient inventory for ${cartItem.product_name} (${cartItem.variant.color.name})`
          );
        }
      }

      // Clear user's cart after successful order creation
      await cartService.clearCart(userId);

      // Send order confirmation email (non-blocking)
      this.sendOrderConfirmationEmail(order.id, userRole).catch(error =>
        console.error('Failed to send order confirmation email:', error)
      );

      return order;
    });
  }

  /**
   * Get order by ID with V3 compliant structure and full Color interface
   */
  async getOrderById(orderId: number): Promise<OrderDisplay | null> {
    // V3 COMPLIANT: Single optimized query with json_build_object for nested Color
    const orderResult = await query(
      `
      SELECT 
        o.id,
        o.order_number,
        o.status,
        o.payment_status,
        o.subtotal,
        o.shipping_cost,
        o.tax_amount,
        o.total_amount,
        o.notes,
        o.created_at,
        o.updated_at,
        
        -- User info
        json_build_object(
          'id', u.id,
          'email', u.email,
          'first_name', u.first_name,
          'last_name', u.last_name
        ) as user_info,
        
        -- Shipping address
        json_build_object(
          'id', sa.id,
          'user_id', sa.user_id,
          'type', sa.type,
          'first_name', sa.first_name,
          'last_name', sa.last_name,
          'company', sa.company,
          'line1', sa.line1,
          'line2', sa.line2,
          'city', sa.city,
          'state', sa.state,
          'postal_code', sa.postal_code,
          'country', sa.country,
          'is_default', sa.is_default,
          'created_at', sa.created_at
        ) as shipping_address,
        
        -- Billing address (if different)
        CASE 
          WHEN ba.id IS NOT NULL THEN json_build_object(
            'id', ba.id,
            'user_id', ba.user_id,
            'type', ba.type,
            'first_name', ba.first_name,
            'last_name', ba.last_name,
            'company', ba.company,
            'line1', ba.line1,
            'line2', ba.line2,
            'city', ba.city,
            'state', ba.state,
            'postal_code', ba.postal_code,
            'country', ba.country,
            'is_default', ba.is_default,
            'created_at', ba.created_at
          )
          ELSE NULL
        END as billing_address
        
      FROM orders o
      JOIN users u ON o.user_id = u.id
      LEFT JOIN addresses sa ON o.shipping_address_id = sa.id
      LEFT JOIN addresses ba ON o.billing_address_id = ba.id AND ba.id != sa.id
      WHERE o.id = $1
    `,
      [orderId]
    );

    if (orderResult.rows.length === 0) {
      return null;
    }

    const order = orderResult.rows[0];

    // V3 COMPLIANT: Get order items with proper Color interface
    const itemsResult = await query(
      `
      SELECT 
        oi.id,
        oi.quantity,
        oi.unit_price,
        oi.total_price,
        
        -- Product variant info
        pv.sku,
        pv.wholesale_price,
        pv.customer_price,
        
        -- FIXED: Complete Color object using json_build_object (V3 STANDARD)
        json_build_object(
          'id', c.id,
          'name', c.name,
          'hex_code', c.hex_code,
          'display_order', c.display_order,
          'is_active', c.is_active,
          'created_at', c.created_at
        ) as color,
        
        -- Product info
        p.name as product_name,
        p.is_standalone_product,
        p.description as product_description,
        
        -- Base product info
        bp.name as base_product_name,
        bp.category as base_product_category,
        
        -- Design info (nullable for standalone products)
        d.name as design_name,
        d.image_url as design_image_url
        
      FROM order_items oi
      JOIN product_variants pv ON oi.product_variant_id = pv.id
      JOIN colors c ON pv.color_id = c.id
      JOIN products p ON pv.product_id = p.id
      JOIN base_products bp ON p.base_product_id = bp.id
      LEFT JOIN designs d ON p.design_id = d.id
      WHERE oi.order_id = $1
      ORDER BY oi.id ASC
    `,
      [orderId]
    );

    // V3 COMPLIANT: Process items with proper Color interface
    const items = itemsResult.rows.map(item => ({
      product_name: item.product_name as string,
      variant_details: `${item.color.name} ${item.base_product_name}`,
      design_name: item.design_name as string | undefined,
      quantity: parseInt(item.quantity),
      unit_price: parseFloat(item.unit_price),
      total_price: parseFloat(item.total_price),
      sku: item.sku as string | null,
      color: item.color as Color, // Full Color interface from database
    }));

    return {
      id: order.id,
      order_number: order.order_number,
      status: order.status as OrderStatus,
      payment_status: order.payment_status as PaymentStatus,
      total_amount: parseFloat(order.total_amount),
      created_at: order.created_at,
      items,
      shipping_address: order.shipping_address,
      billing_address: order.billing_address || undefined,
    };
  }

  /**
   * Get orders for user with RBAC context
   */
  async getUserOrders(
    userId: number,
    filters: {
      status?: OrderStatus;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<{ orders: OrderDisplay[]; total: number }> {
    const { status, page = 1, limit = 10 } = filters;

    // Build WHERE conditions
    const conditions = ['o.user_id = $1'];
    const params: any[] = [userId];
    let paramCount = 2;

    if (status) {
      conditions.push(`o.status = $${paramCount}`);
      params.push(status);
      paramCount++;
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    // Get total count
    const countResult = await query(
      `SELECT COUNT(*) as total FROM orders o ${whereClause}`,
      params
    );

    const total = parseInt(countResult.rows[0].total);

    // Get orders with pagination
    const offset = (page - 1) * limit;
    params.push(limit, offset);

    const ordersResult = await query(
      `
      SELECT 
        o.id,
        o.order_number,
        o.status,
        o.payment_status,
        o.total_amount,
        o.created_at,
        COUNT(oi.id) as items_count
      FROM orders o
      LEFT JOIN order_items oi ON o.id = oi.order_id
      ${whereClause}
      GROUP BY o.id, o.order_number, o.status, o.payment_status, o.total_amount, o.created_at
      ORDER BY o.created_at DESC
      LIMIT $${paramCount} OFFSET $${paramCount + 1}
    `,
      params
    );

    // Get full order details for each order
    const orders: OrderDisplay[] = [];
    for (const orderRow of ordersResult.rows) {
      const fullOrder = await this.getOrderById(orderRow.id);
      if (fullOrder) {
        orders.push(fullOrder);
      }
    }

    return { orders, total };
  }

  /**
   * Update order status with business rule validation
   */
  async updateOrderStatus(
    orderId: number,
    status: OrderStatus
  ): Promise<Order | null> {
    const validStatuses: OrderStatus[] = [
      'pending',
      'confirmed',
      'processing',
      'shipped',
      'delivered',
      'cancelled',
      'refunded',
    ];

    if (!validStatuses.includes(status)) {
      throw new Error('Invalid order status');
    }

    // Get current order to validate state transition
    const currentOrderResult = await query(
      'SELECT status, payment_status FROM orders WHERE id = $1',
      [orderId]
    );

    if (currentOrderResult.rows.length === 0) {
      throw new Error('Order not found');
    }

    const currentOrder = currentOrderResult.rows[0];

    // Business rule validation for status transitions
    if (
      currentOrder.status === 'cancelled' ||
      currentOrder.status === 'refunded'
    ) {
      throw new Error('Cannot change status of cancelled or refunded orders');
    }

    if (status === 'confirmed' && currentOrder.payment_status !== 'succeeded') {
      throw new Error('Cannot confirm order without successful payment');
    }

    const result = await query(
      `
      UPDATE orders 
      SET status = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *
    `,
      [status, orderId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const order = result.rows[0];

    // Send status update email (non-blocking)
    this.sendOrderStatusUpdateEmail(orderId, status).catch(error =>
      console.error('Failed to send order status update email:', error)
    );

    return order;
  }

  /**
   * Update payment status with inventory management
   */
  async updatePaymentStatus(
    orderId: number,
    paymentStatus: PaymentStatus
  ): Promise<Order | null> {
    const validStatuses: PaymentStatus[] = [
      'pending',
      'processing',
      'succeeded',
      'failed',
      'cancelled',
      'refunded',
    ];

    if (!validStatuses.includes(paymentStatus)) {
      throw new Error('Invalid payment status');
    }

    return await transaction(async client => {
      const result = await client.query(
        `
        UPDATE orders 
        SET payment_status = $1, updated_at = CURRENT_TIMESTAMP
        WHERE id = $2
        RETURNING *
      `,
        [paymentStatus, orderId]
      );

      if (result.rows.length === 0) {
        return null;
      }

      const order = result.rows[0];

      // Handle payment status changes
      if (paymentStatus === 'succeeded' && order.status === 'pending') {
        // Auto-confirm order when payment succeeds
        await client.query(
          `
          UPDATE orders 
          SET status = 'confirmed', updated_at = CURRENT_TIMESTAMP
          WHERE id = $1
        `,
          [orderId]
        );
        order.status = 'confirmed';
      }

      if (paymentStatus === 'failed' || paymentStatus === 'cancelled') {
        // Release reserved inventory when payment fails
        await this.releaseOrderInventory(orderId);
      }

      return order;
    });
  }

  /**
   * Cancel order with inventory release
   */
  async cancelOrder(orderId: number, reason?: string): Promise<Order | null> {
    return await transaction(async client => {
      const orderResult = await client.query(
        'SELECT * FROM orders WHERE id = $1',
        [orderId]
      );

      if (orderResult.rows.length === 0) {
        return null;
      }

      const order = orderResult.rows[0];

      // Check if order can be cancelled
      if (
        ['shipped', 'delivered', 'cancelled', 'refunded'].includes(order.status)
      ) {
        throw new Error('Order cannot be cancelled in current status');
      }

      // Update order status
      const result = await client.query(
        `
        UPDATE orders 
        SET status = 'cancelled', notes = $1, updated_at = CURRENT_TIMESTAMP
        WHERE id = $2
        RETURNING *
      `,
        [reason || 'Order cancelled', orderId]
      );

      // Release reserved inventory
      await this.releaseOrderInventory(orderId);

      return result.rows[0];
    });
  }

  /**
   * Calculate order summary from cart with RBAC pricing
   */
  async calculateOrderSummary(
    userId: number,
    userRole: 'customer' | 'wholesale' = 'customer'
  ): Promise<OrderSummary> {
    const cartDisplay = await cartService.getCartForUser(userId, userRole);

    // Calculate role-based discount
    let roleDiscount = 0;
    if (userRole === 'wholesale') {
      roleDiscount = cartDisplay.subtotal * 0.1; // 10% wholesale discount
    }

    return {
      subtotal: cartDisplay.subtotal,
      shipping_cost: cartDisplay.estimated_shipping,
      tax_amount: cartDisplay.estimated_tax,
      total_amount: cartDisplay.estimated_total - roleDiscount,
      items_count: cartDisplay.total_items,
      role_discount: roleDiscount > 0 ? roleDiscount : undefined,
      pricing_tier: userRole,
    };
  }

  /**
   * Get comprehensive order analytics for admin (RBAC INTEGRATED)
   */
  async getOrderAnalytics(
    filters: {
      startDate?: Date;
      endDate?: Date;
      status?: OrderStatus;
      userRole?: 'customer' | 'wholesale' | 'admin';
    } = {}
  ): Promise<OrderAnalytics> {
    const { startDate, endDate, status, userRole } = filters;

    const conditions: string[] = [];
    const params: any[] = [];
    let paramCount = 1;

    // Build dynamic WHERE clause
    if (startDate) {
      conditions.push(`o.created_at >= $${paramCount}`);
      params.push(startDate);
      paramCount++;
    }

    if (endDate) {
      conditions.push(`o.created_at <= $${paramCount}`);
      params.push(endDate);
      paramCount++;
    }

    if (status) {
      conditions.push(`o.status = $${paramCount}`);
      params.push(status);
      paramCount++;
    }

    if (userRole) {
      conditions.push(`r.name = $${paramCount}`);
      params.push(userRole);
      paramCount++;
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Get basic order statistics
    const statsResult = await query(
      `
      SELECT 
        COUNT(*) as total_orders,
        COALESCE(SUM(o.total_amount), 0) as total_revenue,
        COALESCE(AVG(o.total_amount), 0) as average_order_value
      FROM orders o
      JOIN users u ON o.user_id = u.id
      JOIN roles r ON u.role_id = r.id
      ${whereClause}
    `,
      params
    );

    const stats = statsResult.rows[0];

    // Get top selling products with V3 compliant Color interface
    const topProductsResult = await query(
      `
      SELECT 
        p.id as product_id,
        p.name as product_name,
        CONCAT(c.name, ' ', bp.name) as variant_details,
        SUM(oi.quantity) as total_sold,
        SUM(oi.total_price) as revenue
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      JOIN users u ON o.user_id = u.id
      JOIN roles r ON u.role_id = r.id
      JOIN product_variants pv ON oi.product_variant_id = pv.id
      JOIN colors c ON pv.color_id = c.id
      JOIN products p ON pv.product_id = p.id
      JOIN base_products bp ON p.base_product_id = bp.id
      ${whereClause}
      GROUP BY p.id, p.name, c.name, bp.name
      ORDER BY total_sold DESC
      LIMIT 10
    `,
      params
    );

    // Get top selling designs
    const topDesignsResult = await query(
      `
      SELECT 
        d.id as design_id,
        d.name as design_name,
        SUM(oi.quantity) as total_sold,
        SUM(oi.total_price) as revenue
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      JOIN users u ON o.user_id = u.id
      JOIN roles r ON u.role_id = r.id
      JOIN product_variants pv ON oi.product_variant_id = pv.id
      JOIN products p ON pv.product_id = p.id
      JOIN designs d ON p.design_id = d.id
      ${whereClause}
      GROUP BY d.id, d.name
      ORDER BY total_sold DESC
      LIMIT 10
    `,
      params
    );

    // Get popular colors with percentages
    const popularColorsResult = await query(
      `
      SELECT 
        c.id as color_id,
        c.name as color_name,
        SUM(oi.quantity) as total_sold,
        (SUM(oi.quantity) * 100.0 / (
          SELECT SUM(oi2.quantity) 
          FROM order_items oi2 
          JOIN orders o2 ON oi2.order_id = o2.id 
          JOIN users u2 ON o2.user_id = u2.id
          JOIN roles r2 ON u2.role_id = r2.id
          ${whereClause
            .replace(/\bo\./g, 'o2.')
            .replace(/\bu\./g, 'u2.')
            .replace(/\br\./g, 'r2.')}
        )) as percentage
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      JOIN users u ON o.user_id = u.id
      JOIN roles r ON u.role_id = r.id
      JOIN product_variants pv ON oi.product_variant_id = pv.id
      JOIN colors c ON pv.color_id = c.id
      ${whereClause}
      GROUP BY c.id, c.name
      ORDER BY total_sold DESC
      LIMIT 10
    `,
      params
    );

    // Get popular base products
    const popularBaseProductsResult = await query(
      `
      SELECT 
        bp.id as base_product_id,
        bp.name as base_product_name,
        SUM(oi.quantity) as total_sold,
        (SUM(oi.quantity) * 100.0 / (
          SELECT SUM(oi2.quantity) 
          FROM order_items oi2 
          JOIN orders o2 ON oi2.order_id = o2.id 
          JOIN users u2 ON o2.user_id = u2.id
          JOIN roles r2 ON u2.role_id = r2.id
          ${whereClause
            .replace(/\bo\./g, 'o2.')
            .replace(/\bu\./g, 'u2.')
            .replace(/\br\./g, 'r2.')}
        )) as percentage
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      JOIN users u ON o.user_id = u.id
      JOIN roles r ON u.role_id = r.id
      JOIN product_variants pv ON oi.product_variant_id = pv.id
      JOIN products p ON pv.product_id = p.id
      JOIN base_products bp ON p.base_product_id = bp.id
      ${whereClause}
      GROUP BY bp.id, bp.name
      ORDER BY total_sold DESC
      LIMIT 10
    `,
      params
    );

    // Get role-based analytics
    const roleStatsResult = await query(
      `
      SELECT 
        COUNT(CASE WHEN r.name = 'customer' THEN 1 END) as customer_orders,
        COUNT(CASE WHEN r.name = 'wholesale' THEN 1 END) as wholesale_orders,
        SUM(CASE WHEN r.name = 'customer' THEN o.total_amount ELSE 0 END) as customer_revenue,
        SUM(CASE WHEN r.name = 'wholesale' THEN o.total_amount ELSE 0 END) as wholesale_revenue,
        AVG(CASE WHEN r.name = 'customer' THEN o.total_amount END) as avg_customer_order_value,
        AVG(CASE WHEN r.name = 'wholesale' THEN o.total_amount END) as avg_wholesale_order_value
      FROM orders o
      JOIN users u ON o.user_id = u.id
      JOIN roles r ON u.role_id = r.id
      ${whereClause}
    `,
      params
    );

    const roleStats = roleStatsResult.rows[0];

    return {
      total_orders: parseInt(stats.total_orders),
      total_revenue: parseFloat(stats.total_revenue),
      average_order_value: parseFloat(stats.average_order_value),

      top_selling_products: topProductsResult.rows.map(row => ({
        product_id: row.product_id,
        product_name: row.product_name,
        variant_details: row.variant_details,
        total_sold: parseInt(row.total_sold),
        revenue: parseFloat(row.revenue),
      })),

      top_selling_designs: topDesignsResult.rows.map(row => ({
        design_id: row.design_id,
        design_name: row.design_name,
        total_sold: parseInt(row.total_sold),
        revenue: parseFloat(row.revenue),
      })),

      popular_colors: popularColorsResult.rows.map(row => ({
        color_id: row.color_id,
        color_name: row.color_name,
        total_sold: parseInt(row.total_sold),
        percentage: parseFloat(row.percentage),
      })),

      popular_base_products: popularBaseProductsResult.rows.map(row => ({
        base_product_id: row.base_product_id,
        base_product_name: row.base_product_name,
        total_sold: parseInt(row.total_sold),
        percentage: parseFloat(row.percentage),
      })),

      // RBAC Analytics
      customer_orders: parseInt(roleStats.customer_orders || 0),
      wholesale_orders: parseInt(roleStats.wholesale_orders || 0),
      customer_revenue: parseFloat(roleStats.customer_revenue || 0),
      wholesale_revenue: parseFloat(roleStats.wholesale_revenue || 0),
      avg_customer_order_value: parseFloat(
        roleStats.avg_customer_order_value || 0
      ),
      avg_wholesale_order_value: parseFloat(
        roleStats.avg_wholesale_order_value || 0
      ),
    };
  }

  /**
   * Advanced order search with filters (RBAC INTEGRATED)
   */
  async searchOrders(
    filters: OrderFilters,
    page: number = 1,
    limit: number = 20
  ): Promise<OrderSearchResponse> {
    const {
      status,
      payment_status,
      user_role,
      date_from,
      date_to,
      min_amount,
      max_amount,
      search_term,
    } = filters;

    const conditions: string[] = [];
    const params: any[] = [];
    let paramCount = 1;

    // Build WHERE conditions
    if (status && status.length > 0) {
      conditions.push(`o.status = ANY($${paramCount})`);
      params.push(status);
      paramCount++;
    }

    if (payment_status && payment_status.length > 0) {
      conditions.push(`o.payment_status = ANY($${paramCount})`);
      params.push(payment_status);
      paramCount++;
    }

    if (user_role) {
      conditions.push(`r.name = $${paramCount}`);
      params.push(user_role);
      paramCount++;
    }

    if (date_from) {
      conditions.push(`o.created_at >= $${paramCount}`);
      params.push(date_from);
      paramCount++;
    }

    if (date_to) {
      conditions.push(`o.created_at <= $${paramCount}`);
      params.push(date_to);
      paramCount++;
    }

    if (min_amount !== undefined) {
      conditions.push(`o.total_amount >= $${paramCount}`);
      params.push(min_amount);
      paramCount++;
    }

    if (max_amount !== undefined) {
      conditions.push(`o.total_amount <= $${paramCount}`);
      params.push(max_amount);
      paramCount++;
    }

    if (search_term) {
      conditions.push(
        `(o.order_number ILIKE $${paramCount} OR u.email ILIKE $${paramCount} OR CONCAT(u.first_name, ' ', u.last_name) ILIKE $${paramCount})`
      );
      params.push(`%${search_term}%`);
      paramCount++;
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Get total count
    const countResult = await query(
      `
      SELECT COUNT(*) as total
      FROM orders o
      JOIN users u ON o.user_id = u.id
      JOIN roles r ON u.role_id = r.id
      ${whereClause}
    `,
      params
    );

    const total = parseInt(countResult.rows[0].total);
    const total_pages = Math.ceil(total / limit);

    // Get summary statistics
    const summaryResult = await query(
      `
      SELECT 
        COALESCE(SUM(o.total_amount), 0) as total_revenue,
        COALESCE(AVG(o.total_amount), 0) as avg_order_value,
        COUNT(CASE WHEN r.name = 'customer' THEN 1 END) as customer_orders,
        COUNT(CASE WHEN r.name = 'wholesale' THEN 1 END) as wholesale_orders
      FROM orders o
      JOIN users u ON o.user_id = u.id
      JOIN roles r ON u.role_id = r.id
      ${whereClause}
    `,
      params
    );

    const summary = summaryResult.rows[0];

    // Get paginated orders
    const offset = (page - 1) * limit;
    params.push(limit, offset);

    const ordersResult = await query(
      `
      SELECT o.id
      FROM orders o
      JOIN users u ON o.user_id = u.id
      JOIN roles r ON u.role_id = r.id
      ${whereClause}
      ORDER BY o.created_at DESC
      LIMIT $${paramCount} OFFSET $${paramCount + 1}
    `,
      params
    );

    // Get full order details
    const orders: OrderDisplay[] = [];
    for (const orderRow of ordersResult.rows) {
      const fullOrder = await this.getOrderById(orderRow.id);
      if (fullOrder) {
        orders.push(fullOrder);
      }
    }

    return {
      orders,
      total,
      page,
      limit,
      total_pages,
      filters_applied: filters,
      summary: {
        total_revenue: parseFloat(summary.total_revenue),
        avg_order_value: parseFloat(summary.avg_order_value),
        customer_orders: parseInt(summary.customer_orders),
        wholesale_orders: parseInt(summary.wholesale_orders),
      },
    };
  }

  /**
   * Get orders by status with RBAC context
   */
  async getOrdersByStatus(
    status: OrderStatus,
    userRole?: 'customer' | 'wholesale' | 'admin'
  ): Promise<OrderDisplay[]> {
    const conditions = ['o.status = $1'];
    const params: any[] = [status];
    let paramCount = 2;

    if (userRole) {
      conditions.push(`r.name = ${paramCount}`);
      params.push(userRole);
      paramCount++;
    }

    const result = await query(
      `
      SELECT o.id
      FROM orders o
      JOIN users u ON o.user_id = u.id
      JOIN roles r ON u.role_id = r.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY o.created_at DESC
      LIMIT 50
    `,
      params
    );

    const orders: OrderDisplay[] = [];
    for (const row of result.rows) {
      const order = await this.getOrderById(row.id);
      if (order) {
        orders.push(order);
      }
    }

    return orders;
  }

  /**
   * Get recent orders for dashboard
   */
  async getRecentOrders(limit: number = 10): Promise<OrderDisplay[]> {
    const result = await query(
      `
      SELECT id
      FROM orders
      ORDER BY created_at DESC
      LIMIT $1
    `,
      [limit]
    );

    const orders: OrderDisplay[] = [];
    for (const row of result.rows) {
      const order = await this.getOrderById(row.id);
      if (order) {
        orders.push(order);
      }
    }

    return orders;
  }

  /**
   * Get order statistics by date range
   */
  async getOrderStatsByDateRange(
    startDate: Date,
    endDate: Date,
    groupBy: 'day' | 'week' | 'month' = 'day'
  ): Promise<
    Array<{
      period: string;
      order_count: number;
      total_revenue: number;
      avg_order_value: number;
      customer_orders: number;
      wholesale_orders: number;
    }>
  > {
    let dateFormat: string;
    switch (groupBy) {
      case 'week':
        dateFormat = 'YYYY-"W"WW';
        break;
      case 'month':
        dateFormat = 'YYYY-MM';
        break;
      default:
        dateFormat = 'YYYY-MM-DD';
    }

    const result = await query(
      `
      SELECT 
        TO_CHAR(o.created_at, $1) as period,
        COUNT(*) as order_count,
        SUM(o.total_amount) as total_revenue,
        AVG(o.total_amount) as avg_order_value,
        COUNT(CASE WHEN r.name = 'customer' THEN 1 END) as customer_orders,
        COUNT(CASE WHEN r.name = 'wholesale' THEN 1 END) as wholesale_orders
      FROM orders o
      JOIN users u ON o.user_id = u.id
      JOIN roles r ON u.role_id = r.id
      WHERE o.created_at >= $2 AND o.created_at <= $3
      GROUP BY TO_CHAR(o.created_at, $1)
      ORDER BY period ASC
    `,
      [dateFormat, startDate, endDate]
    );

    return result.rows.map(row => ({
      period: row.period,
      order_count: parseInt(row.order_count),
      total_revenue: parseFloat(row.total_revenue),
      avg_order_value: parseFloat(row.avg_order_value),
      customer_orders: parseInt(row.customer_orders),
      wholesale_orders: parseInt(row.wholesale_orders),
    }));
  }

  /**
   * Get low inventory alerts from orders
   */
  async getLowInventoryFromOrders(): Promise<
    Array<{
      variant_id: number;
      product_name: string;
      color_name: string;
      current_stock: number;
      reserved_quantity: number;
      available_quantity: number;
      recent_order_velocity: number;
    }>
  > {
    const result = await query(`
      SELECT 
        pv.id as variant_id,
        p.name as product_name,
        c.name as color_name,
        pv.stock_quantity as current_stock,
        pv.inventory_reserved as reserved_quantity,
        (pv.stock_quantity - pv.inventory_reserved) as available_quantity,
        COALESCE(recent_orders.velocity, 0) as recent_order_velocity
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      JOIN colors c ON pv.color_id = c.id
      LEFT JOIN (
        SELECT 
          oi.product_variant_id,
          SUM(oi.quantity) / 7.0 as velocity
        FROM order_items oi
        JOIN orders o ON oi.order_id = o.id
        WHERE o.created_at >= NOW() - INTERVAL '7 days'
          AND o.status NOT IN ('cancelled', 'refunded')
        GROUP BY oi.product_variant_id
      ) recent_orders ON pv.id = recent_orders.product_variant_id
      WHERE 
        pv.is_active = true 
        AND p.is_active = true
        AND (pv.stock_quantity - pv.inventory_reserved) <= pv.low_stock_threshold
      ORDER BY available_quantity ASC, recent_order_velocity DESC
    `);

    return result.rows.map(row => ({
      variant_id: row.variant_id,
      product_name: row.product_name,
      color_name: row.color_name,
      current_stock: row.current_stock,
      reserved_quantity: row.reserved_quantity,
      available_quantity: row.available_quantity,
      recent_order_velocity: parseFloat(row.recent_order_velocity),
    }));
  }

  /**
   * PRIVATE HELPER METHODS
   */

  /**
   * Generate unique order number
   */
  private async generateOrderNumber(): Promise<string> {
    const timestamp = Date.now().toString();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    const orderNumber = `ATS-${timestamp.slice(-8)}-${random}`;

    // Ensure uniqueness
    const existing = await query(
      'SELECT id FROM orders WHERE order_number = $1',
      [orderNumber]
    );

    if (existing.rows.length > 0) {
      // Recursive call if collision (very unlikely)
      return this.generateOrderNumber();
    }

    return orderNumber;
  }

  /**
   * Release reserved inventory for an order
   */
  private async releaseOrderInventory(orderId: number): Promise<void> {
    const itemsResult = await query(
      `
      SELECT oi.product_variant_id, oi.quantity
      FROM order_items oi
      WHERE oi.order_id = $1
    `,
      [orderId]
    );

    for (const item of itemsResult.rows) {
      await productVariantService.releaseInventory(
        item.product_variant_id,
        item.quantity
      );
    }
  }

  /**
   * Send order confirmation email (enhanced)
   */
  private async sendOrderConfirmationEmail(
    orderId: number,
    userRole: 'customer' | 'wholesale'
  ): Promise<void> {
    try {
      const orderDisplay = await this.getOrderById(orderId);
      if (!orderDisplay) {
        throw new Error('Order not found');
      }

      // Get user details
      const userResult = await query(
        `
        SELECT u.email, u.first_name, u.last_name
        FROM users u
        JOIN orders o ON u.id = o.user_id
        WHERE o.id = $1
      `,
        [orderId]
      );

      if (userResult.rows.length > 0) {
        const user = userResult.rows[0];

        // For now, send welcome email as placeholder
        // TODO: Implement proper order confirmation email template
        await sendWelcomeEmail(user.email, user.first_name);

        console.log(
          `Order confirmation sent for order ${orderDisplay.order_number} to ${user.email} (${userRole} pricing)`
        );
      }
    } catch (error) {
      console.error('Failed to send order confirmation email:', error);
      // Don't throw - email failure shouldn't break order creation
    }
  }

  /**
   * Send order status update email
   */
  private async sendOrderStatusUpdateEmail(
    orderId: number,
    status: OrderStatus
  ): Promise<void> {
    try {
      const orderDisplay = await this.getOrderById(orderId);
      if (!orderDisplay) {
        throw new Error('Order not found');
      }

      // Get user details
      const userResult = await query(
        `
        SELECT u.email, u.first_name, u.last_name
        FROM users u
        JOIN orders o ON u.id = o.user_id
        WHERE o.id = $1
      `,
        [orderId]
      );

      if (userResult.rows.length > 0) {
        const user = userResult.rows[0];

        // For now, send welcome email as placeholder
        // TODO: Implement proper status update email template
        await sendWelcomeEmail(user.email, user.first_name);

        console.log(
          `Status update sent for order ${orderDisplay.order_number} to ${user.email} - Status: ${status}`
        );
      }
    } catch (error) {
      console.error('Failed to send order status update email:', error);
      // Don't throw - email failure shouldn't break status update
    }
  }

  /**
   * Validate order data before creation
   */
  async validateOrderData(
    userId: number,
    orderData: CreateOrderRequest,
    userRole: 'customer' | 'wholesale'
  ): Promise<{
    isValid: boolean;
    errors: string[];
    warnings: string[];
  }> {
    const errors: string[] = [];
    const warnings: string[] = [];

    try {
      // Validate cart
      const cartValidation = await cartService.validateCart(userId);
      if (!cartValidation.isValid) {
        errors.push(...cartValidation.errors);
      }
      warnings.push(...(cartValidation.warnings || []));

      // Validate addresses exist
      const addressResult = await query(
        'SELECT id FROM addresses WHERE id = $1 AND user_id = $2',
        [orderData.shipping_address_id, userId]
      );

      if (addressResult.rows.length === 0) {
        errors.push('Shipping address not found or access denied');
      }

      if (orderData.billing_address_id) {
        const billingResult = await query(
          'SELECT id FROM addresses WHERE id = $1 AND user_id = $2',
          [orderData.billing_address_id, userId]
        );

        if (billingResult.rows.length === 0) {
          errors.push('Billing address not found or access denied');
        }
      }

      // Check cart is not empty
      const cartDisplay = await cartService.getCartForUser(userId, userRole);
      if (cartDisplay.items.length === 0) {
        errors.push('Cart is empty');
      }

      // Check for unavailable items
      if (cartDisplay.has_unavailable_items) {
        errors.push('Some items in cart are no longer available');
      }

      // Validate payment method if provided
      if (orderData.payment_method_id) {
        // TODO: Validate with Stripe
        // For now, just check it's not empty
        if (!orderData.payment_method_id.trim()) {
          errors.push('Invalid payment method');
        }
      }
    } catch (error) {
      errors.push('Failed to validate order data');
      console.error('Order validation error:', error);
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Get order summary for admin dashboard
   */
  async getOrderSummaryStats(): Promise<{
    total_orders: number;
    pending_orders: number;
    processing_orders: number;
    shipped_orders: number;
    completed_orders: number;
    cancelled_orders: number;
    total_revenue: number;
    monthly_revenue: number;
    avg_order_value: number;
    top_customer_segment: 'customer' | 'wholesale';
  }> {
    const result = await query(`
      SELECT 
        COUNT(*) as total_orders,
        COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_orders,
        COUNT(CASE WHEN status = 'processing' THEN 1 END) as processing_orders,
        COUNT(CASE WHEN status = 'shipped' THEN 1 END) as shipped_orders,
        COUNT(CASE WHEN status = 'delivered' THEN 1 END) as completed_orders,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_orders,
        COALESCE(SUM(total_amount), 0) as total_revenue,
        COALESCE(SUM(CASE WHEN created_at >= DATE_TRUNC('month', CURRENT_DATE) THEN total_amount ELSE 0 END), 0) as monthly_revenue,
        COALESCE(AVG(total_amount), 0) as avg_order_value,
        CASE 
          WHEN SUM(CASE WHEN r.name = 'wholesale' THEN total_amount ELSE 0 END) > 
               SUM(CASE WHEN r.name = 'customer' THEN total_amount ELSE 0 END) 
          THEN 'wholesale'::text 
          ELSE 'customer'::text 
        END as top_customer_segment
      FROM orders o
      JOIN users u ON o.user_id = u.id
      JOIN roles r ON u.role_id = r.id
      WHERE o.status != 'cancelled'
    `);

    const stats = result.rows[0];

    return {
      total_orders: parseInt(stats.total_orders),
      pending_orders: parseInt(stats.pending_orders),
      processing_orders: parseInt(stats.processing_orders),
      shipped_orders: parseInt(stats.shipped_orders),
      completed_orders: parseInt(stats.completed_orders),
      cancelled_orders: parseInt(stats.cancelled_orders),
      total_revenue: parseFloat(stats.total_revenue),
      monthly_revenue: parseFloat(stats.monthly_revenue),
      avg_order_value: parseFloat(stats.avg_order_value),
      top_customer_segment: stats.top_customer_segment as
        | 'customer'
        | 'wholesale',
    };
  }
}

// Export singleton instance (V3 STANDARD)
export const orderService = new OrderService();
