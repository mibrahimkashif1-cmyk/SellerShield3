const { db } = require('./_store');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'POST') {
    const { name, category = 'Hijabs', cost_price, selling_price, packaging_cost = 50, courier_cost = 180, ad_cost = 100, stock = 20 } = req.body || {};
    if (!name || !cost_price || !selling_price) {
      return res.status(400).json({ error: 'Product name, purchase cost, and selling price are required.' });
    }
    const newSku = {
      id: 'SKU-' + (101 + db.products.length),
      name,
      category,
      cost_price: Number(cost_price),
      selling_price: Number(selling_price),
      packaging_cost: Number(packaging_cost),
      courier_cost: Number(courier_cost),
      ad_cost: Number(ad_cost),
      stock: Number(stock),
      sold: 0,
      returned: 0
    };
    db.products.unshift(newSku);
    return res.status(201).json({ product: newSku });
  }

  return res.status(200).json({ products: db.products });
};
