const crypto = require('crypto');
const { db, predictOrderRisk, getCustomerHistoryByPhone, normalizePhone } = require('./_store');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  // Optional query lookup: GET /api/orders?phone=0300-4412890
  if (req.method === 'GET' && req.query && req.query.phone) {
    const history = getCustomerHistoryByPhone(db.orders, req.query.phone);
    return res.status(200).json({
      phone: req.query.phone,
      ...history
    });
  }

  if (req.method === 'POST') {
    const {
      customer = 'Walk-in Online Buyer',
      phone = '',
      sku_id = 'SKU-101',
      payment_method = 'COD',
      city_tier = 'Tier-1 Metro'
    } = req.body || {};

    if (!normalizePhone(phone)) {
      return res.status(400).json({ error: 'Customer phone number is required for order history lookup.' });
    }

    const product = db.products.find(p => p.id === sku_id) || db.products[0];

    // Automatically count previous orders, cancellations, and returns by phone number
    const history = getCustomerHistoryByPhone(db.orders, phone);

    const risk = predictOrderRisk({
      order_value: product.selling_price,
      payment_method,
      prev_orders: history.prev_orders,
      prev_cancellations: history.prev_cancellations,
      prev_returns: history.prev_returns,
      city_tier
    });

    const net_profit = product.selling_price - product.cost_price - product.packaging_cost - product.courier_cost - product.ad_cost;
    const order = {
      order_id: 'ORD-' + (1020 + db.orders.length),
      customer,
      phone: phone.trim(),
      sku_id: product.id,
      product_name: product.name,
      amount: product.selling_price,
      payment_method,
      status: risk.cancellation_probability >= 65 ? 'Pending Confirmation' : 'Confirmed',
      prev_orders: history.prev_orders,
      prev_cancellations: history.prev_cancellations,
      risk_score: risk.cancellation_probability,
      net_profit,
      created_at: new Date().toISOString()
    };

    if (product.stock > 0) product.stock -= 1;
    product.sold += 1;
    db.orders.unshift(order);

    // Log execution trace showing the automatic phone lookup
    db.traces.unshift({
      trace_id: 'tr_' + crypto.randomBytes(3).toString('hex'),
      order_id: order.order_id,
      total_latency_ms: 28,
      steps: [
        { step: '1_PHONE_DB_LOOKUP', detail: `Queried phone ${order.phone} -> ${history.prev_orders} prior order(s), ${history.prev_cancellations} cancelled, ${history.prev_returns} returned`, duration_ms: 7 },
        { step: '2_RANDOM_FOREST_VOTE', detail: `Tree votes [${risk.tree_votes.history_tree}%, ${risk.tree_votes.payment_value_tree}%, ${risk.tree_votes.logistics_tree}%] -> ${risk.cancellation_probability}%`, duration_ms: 12 },
        { step: '3_ORDER_SAVED', detail: `Assigned status "${order.status}" (${risk.risk_level})`, duration_ms: 9 }
      ]
    });

    return res.status(201).json({ order, history, risk });
  }

  if (req.method === 'PATCH') {
    const { order_id, status } = req.body || {};
    const order = db.orders.find(o => o.order_id === order_id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    order.status = status;
    const product = db.products.find(p => p.id === order.sku_id);
    if (status === 'Returned' && product) {
      order.net_profit = -(product.packaging_cost + product.courier_cost);
    } else if (status === 'Cancelled') {
      order.net_profit = 0;
    } else if (product) {
      order.net_profit = product.selling_price - product.cost_price - product.packaging_cost - product.courier_cost - product.ad_cost;
    }
    return res.status(200).json({ order });
  }

  return res.status(200).json({ orders: db.orders });
};
