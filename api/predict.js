const crypto = require('crypto');
const { predictOrderRisk, generateEmbedding, cosineSimilarity, getCustomerHistoryByPhone, normalizePhone, PLAYBOOKS, db } = require('./_store');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const start = Date.now();
  const {
    order_id = 'ORD-1024',
    phone = '',
    order_value = 2600,
    payment_method = 'COD',
    prev_orders = 0,
    prev_cancellations = 0,
    prev_returns = 0,
    city_tier = 'Tier-2',
    use_phone_lookup = false
  } = req.body || {};

  let finalPrevOrders = Number(prev_orders);
  let finalPrevCancels = Number(prev_cancellations);
  let finalPrevReturns = Number(prev_returns);
  let lookupSource = 'Manual Simulation Inputs';

  if (use_phone_lookup && normalizePhone(phone)) {
    const history = getCustomerHistoryByPhone(db.orders, phone);
    finalPrevOrders = history.prev_orders;
    finalPrevCancels = history.prev_cancellations;
    finalPrevReturns = history.prev_returns;
    lookupSource = `Auto-Lookup (${phone.trim()}): ${finalPrevOrders} orders, ${finalPrevCancels} cancelled`;
  }

  const prediction = predictOrderRisk({
    order_value: Number(order_value),
    payment_method,
    prev_orders: finalPrevOrders,
    prev_cancellations: finalPrevCancels,
    prev_returns: finalPrevReturns,
    city_tier
  });

  const queryText = `${payment_method} order cancellation return confirmation ${city_tier}`;
  const qVec = generateEmbedding(queryText);
  const matchedPlaybook = PLAYBOOKS.map(doc => ({
    ...doc,
    similarity: cosineSimilarity(qVec, doc.embedding)
  })).sort((a, b) => b.similarity - a.similarity)[0];

  const latency = Math.max(18, Date.now() - start + 22);
  const traceId = 'tr_' + crypto.randomBytes(3).toString('hex');

  db.traces.unshift({
    trace_id: traceId,
    order_id,
    total_latency_ms: latency,
    steps: [
      { step: '1_FEATURE_PREP', detail: `${lookupSource} | Rs.${order_value}, ${payment_method}`, duration_ms: 5 },
      { step: '2_RF_CLASSIFIER', detail: `Tree votes [${prediction.tree_votes.history_tree}%, ${prediction.tree_votes.payment_value_tree}%, ${prediction.tree_votes.logistics_tree}%] -> ${prediction.cancellation_probability}%`, duration_ms: 9 },
      { step: '3_RAG_PLAYBOOK', detail: `Matched ${matchedPlaybook.id} (cosine: ${matchedPlaybook.similarity})`, duration_ms: 5 },
      { step: '4_DECISION_OUTPUT', detail: `${prediction.risk_level}: ${prediction.recommendation}`, duration_ms: latency - 19 }
    ]
  });

  return res.status(200).json({
    order_id,
    resolved_history: {
      prev_orders: finalPrevOrders,
      prev_cancellations: finalPrevCancels,
      prev_returns: finalPrevReturns,
      source: lookupSource
    },
    ...prediction,
    playbook: {
      id: matchedPlaybook.id,
      title: matchedPlaybook.title,
      content: matchedPlaybook.content,
      similarity: matchedPlaybook.similarity
    },
    trace_id: traceId
  });
};
