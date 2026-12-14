const crypto = require('crypto');

function generateEmbedding(text) {
  const vec = new Array(16).fill(0);
  const tokens = String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    const hash = crypto.createHash('sha256').update(token).digest();
    for (let i = 0; i < 16; i++) {
      vec[i] += (hash[i] - 128) / 128;
    }
  }
  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0)) || 1;
  return vec.map(v => Number((v / norm).toFixed(4)));
}

function cosineSimilarity(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return Math.max(0, Math.min(1, Number(((dot + 1) / 2).toFixed(4))));
}

function normalizePhone(phone) {
  return String(phone || '').replace(/[^0-9+]/g, '').trim();
}

function getCustomerHistoryByPhone(orders, phone) {
  const clean = normalizePhone(phone);
  if (!clean) return { prev_orders: 0, prev_cancellations: 0, prev_returns: 0 };
  const matching = orders.filter(o => normalizePhone(o.phone) === clean);
  return {
    prev_orders: matching.length,
    prev_cancellations: matching.filter(o => o.status === 'Cancelled').length,
    prev_returns: matching.filter(o => o.status === 'Returned').length
  };
}

function predictOrderRisk({ order_value, payment_method, prev_orders, prev_cancellations, prev_returns, city_tier }) {
  let t1 = 0.15;
  if (prev_orders === 0) t1 = 0.48;
  else {
    const cancelRate = prev_cancellations / prev_orders;
    const returnRate = prev_returns / prev_orders;
    t1 = Math.min(0.95, 0.12 + cancelRate * 0.65 + returnRate * 0.45);
  }

  let t2 = 0.20;
  if (payment_method === 'COD') {
    t2 = order_value >= 3000 ? 0.76 : order_value >= 1500 ? 0.54 : 0.36;
  } else {
    t2 = order_value >= 4000 ? 0.22 : 0.10;
  }

  let t3 = 0.25;
  if (city_tier === 'Tier-3 / Remote' && payment_method === 'COD') t3 = 0.78;
  else if (city_tier === 'Tier-2' && prev_cancellations > 0) t3 = 0.68;
  else if (prev_orders >= 3 && prev_cancellations === 0) t3 = 0.08;

  const probability = Math.round(((t1 * 0.45) + (t2 * 0.30) + (t3 * 0.25)) * 100);
  const clamped = Math.max(5, Math.min(96, probability));

  const factors = [];
  if (payment_method === 'COD') factors.push('Cash on Delivery (COD) payment mode');
  if (prev_cancellations > 0) factors.push(`${prev_cancellations} prior cancelled order(s) found on phone history`);
  if (prev_returns > 0) factors.push(`${prev_returns} prior returned parcel(s) found on phone history`);
  if (prev_orders === 0) factors.push('First-time phone number with no verified delivery history');
  if (order_value >= 2500) factors.push(`High order value (Rs. ${order_value.toLocaleString()})`);
  if (city_tier !== 'Tier-1 Metro') factors.push(`${city_tier} transit corridor`);
  if (factors.length === 0) factors.push('Repeat phone number with clean delivery track record');

  let risk_level = 'Low Risk';
  let recommendation = 'Safe to dispatch via standard courier workflow.';
  if (clamped >= 65) {
    risk_level = 'Elevated Risk';
    recommendation = 'Confirm order via WhatsApp/phone call or request partial advance before dispatching.';
  } else if (clamped >= 38) {
    risk_level = 'Moderate Risk';
    recommendation = 'Send automated WhatsApp address & size confirmation prior to packing.';
  }

  return {
    cancellation_probability: clamped,
    risk_level,
    recommendation,
    factors,
    tree_votes: {
      history_tree: Math.round(t1 * 100),
      payment_value_tree: Math.round(t2 * 100),
      logistics_tree: Math.round(t3 * 100)
    }
  };
}

const PLAYBOOKS = [
  {
    id: 'PB-01',
    category: 'COD Cancellation Prevention',
    title: 'Pre-Dispatch WhatsApp Confirmation Protocol for High-Risk COD Orders',
    content: 'Orders with >65% predicted cancellation probability (especially first-time COD buyers or phone numbers with prior cancellations) see a 42% drop in RTO (Return-to-Origin) losses when confirmed via WhatsApp message before courier handover.'
  },
  {
    id: 'PB-02',
    category: 'True Margin & Expense Accounting',
    title: 'Hidden Logistics & Ad Spend Erosion in Apparel SKUs',
    content: 'Small clothing sellers often calculate gross margin (Selling Price minus Fabric/Purchase Cost) and overlook Rs. 50 packaging, Rs. 180 courier, and Rs. 100+ Meta/Instagram ad cost per order—plus Rs. 230 sunk shipping loss on every returned COD parcel.'
  },
  {
    id: 'PB-03',
    category: 'Return Rate Reduction',
    title: 'Size Chart & Fabric Drape Verification for Hijab & Abaya Orders',
    content: 'High return rates in modest fashion stem from fabric opacity and length expectations. Attaching exact cm dimensions and indoor/outdoor lighting photos reduces size/fit returns by 28%.'
  },
  {
    id: 'PB-04',
    category: 'Inventory & Ad Allocation',
    title: 'Pausing Ad Spend on High-Return / Low-Margin SKUs',
    content: 'When a SKU return rate exceeds 15% and net margin falls below 18%, reallocating Meta ad budget toward high-margin signature hijab sets protects monthly net profit.'
  }
].map(doc => ({
  ...doc,
  embedding: generateEmbedding(`${doc.title} ${doc.category} ${doc.content}`)
}));

if (!global.__SELLERSHIELD_V3__) {
  global.__SELLERSHIELD_V3__ = {
    products: [
      { id: 'SKU-101', name: 'Premium Georgette Hijab Set', category: 'Hijabs', cost_price: 450, selling_price: 1200, packaging_cost: 50, courier_cost: 180, ad_cost: 100, stock: 42, sold: 68, returned: 3 },
      { id: 'SKU-102', name: 'Silk Chiffon Occasion Scarf', category: 'Hijabs', cost_price: 520, selling_price: 1450, packaging_cost: 50, courier_cost: 180, ad_cost: 110, stock: 7, sold: 34, returned: 2 },
      { id: 'SKU-103', name: 'Everyday Cotton Jersey Wrap', category: 'Hijabs', cost_price: 320, selling_price: 850, packaging_cost: 40, courier_cost: 180, ad_cost: 95, stock: 5, sold: 51, returned: 4 },
      { id: 'SKU-104', name: 'Embroidered Medina Niqab Layer', category: 'Niqab', cost_price: 280, selling_price: 750, packaging_cost: 40, courier_cost: 180, ad_cost: 140, stock: 19, sold: 29, returned: 6 },
      { id: 'SKU-105', name: 'Pleated Maxi Kimono Abaya', category: 'Clothing', cost_price: 1650, selling_price: 2600, packaging_cost: 70, courier_cost: 220, ad_cost: 380, stock: 4, sold: 18, returned: 5 }
    ],
    orders: [
      { order_id: 'ORD-1024', customer: 'Ayesha K. (Lahore)', phone: '0300-4412890', sku_id: 'SKU-105', product_name: 'Pleated Maxi Kimono Abaya', amount: 2600, payment_method: 'COD', status: 'Pending Confirmation', prev_orders: 2, prev_cancellations: 1, risk_score: 78, net_profit: 280, created_at: new Date(Date.now() - 3600000).toISOString() },
      { order_id: 'ORD-1023', customer: 'Fatima R. (Islamabad)', phone: '0321-8890123', sku_id: 'SKU-101', product_name: 'Premium Georgette Hijab Set', amount: 1200, payment_method: 'Online Transfer', status: 'Delivered', prev_orders: 3, prev_cancellations: 0, risk_score: 14, net_profit: 420, created_at: new Date(Date.now() - 14400000).toISOString() },
      { order_id: 'ORD-1022', customer: 'Zainab M. (Karachi)', phone: '0333-5567120', sku_id: 'SKU-102', product_name: 'Silk Chiffon Occasion Scarf', amount: 1450, payment_method: 'COD', status: 'Delivered', prev_orders: 1, prev_cancellations: 0, risk_score: 26, net_profit: 590, created_at: new Date(Date.now() - 28800000).toISOString() },
      { order_id: 'ORD-1021', customer: 'Hira T. (Multan)', phone: '0301-7723410', sku_id: 'SKU-104', product_name: 'Embroidered Medina Niqab Layer', amount: 750, payment_method: 'COD', status: 'Returned', prev_orders: 1, prev_cancellations: 0, risk_score: 71, net_profit: -220, created_at: new Date(Date.now() - 54000000).toISOString() },
      { order_id: 'ORD-1020', customer: 'Ayesha K. (Lahore)', phone: '0300-4412890', sku_id: 'SKU-103', product_name: 'Everyday Cotton Jersey Wrap', amount: 850, payment_method: 'COD', status: 'Cancelled', prev_orders: 0, prev_cancellations: 0, risk_score: 69, net_profit: 0, created_at: new Date(Date.now() - 86400000).toISOString() }
    ],
    monthly_series: [
      { month: 'Jul', revenue: 54200, profit: 14800 },
      { month: 'Aug', revenue: 61500, profit: 17200 },
      { month: 'Sep', revenue: 58900, profit: 15100 },
      { month: 'Oct', revenue: 72400, profit: 21300 },
      { month: 'Nov', revenue: 79800, profit: 22900 },
      { month: 'Dec', revenue: 85400, profit: 24650 }
    ],
    traces: [
      {
        trace_id: 'tr_rf_1024',
        order_id: 'ORD-1024',
        total_latency_ms: 42,
        steps: [
          { step: '1_PHONE_HISTORY_LOOKUP', detail: 'Matched phone 0300-4412890 -> 2 prior orders, 1 Cancelled (ORD-1020)', duration_ms: 6 },
          { step: '2_RANDOM_FOREST_INFERENCE', detail: '3 decision trees voted [82%, 76%, 74%] -> 78% Elevated Risk', duration_ms: 14 },
          { step: '3_RAG_PLAYBOOK_MATCH', detail: 'Retrieved PB-01 (cosine similarity: 0.924)', duration_ms: 11 },
          { step: '4_ACTION_RECOMMENDATION', detail: 'Flagged order for pre-dispatch WhatsApp confirmation', duration_ms: 11 }
        ]
      }
    ]
  };
}

module.exports = {
  generateEmbedding,
  cosineSimilarity,
  normalizePhone,
  getCustomerHistoryByPhone,
  predictOrderRisk,
  PLAYBOOKS,
  db: global.__SELLERSHIELD_V3__
};
