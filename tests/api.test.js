const assert = require('assert');
const { predictOrderRisk, generateEmbedding, cosineSimilarity, PLAYBOOKS } = require('../api/_store');

console.log('Running SellerShield Profit & ML Risk Prediction Tests...');

// 1. Test Random Forest ensemble prediction on high-risk COD order (#1024 scenario)
const highRisk = predictOrderRisk({
  order_value: 2600,
  payment_method: 'COD',
  prev_orders: 2,
  prev_cancellations: 2,
  prev_returns: 1,
  city_tier: 'Tier-2'
});
assert(highRisk.cancellation_probability >= 65, 'Expected elevated cancellation probability');
assert.strictEqual(highRisk.risk_level, 'Elevated Risk');

// 2. Test repeat online-paid customer
const lowRisk = predictOrderRisk({
  order_value: 1200,
  payment_method: 'Online Transfer',
  prev_orders: 4,
  prev_cancellations: 0,
  prev_returns: 0,
  city_tier: 'Tier-1 Metro'
});
assert(lowRisk.cancellation_probability < 30, 'Expected low cancellation probability');

// 3. Test RAG playbook cosine retrieval
const qVec = generateEmbedding('COD cancellation WhatsApp confirmation');
const top = PLAYBOOKS.map(d => ({ id: d.id, sim: cosineSimilarity(qVec, d.embedding) }))
  .sort((a, b) => b.sim - a.sim)[0];
assert.strictEqual(top.id, 'PB-01', 'Expected PB-01 for COD confirmation query');

console.log('All tests passed!', { highRiskProb: highRisk.cancellation_probability, lowRiskProb: lowRisk.cancellation_probability, topPlaybook: top });
