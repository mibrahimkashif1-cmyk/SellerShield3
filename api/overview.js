const { db } = require('./_store');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');

  const products = db.products.map(p => {
    const unit_profit = p.selling_price - p.cost_price - p.packaging_cost - p.courier_cost - p.ad_cost;
    const return_loss = p.returned * (p.packaging_cost + p.courier_cost);
    const total_net_profit = (p.sold * unit_profit) - return_loss;
    const margin_pct = Number(((unit_profit / p.selling_price) * 100).toFixed(1));
    return { ...p, unit_profit, return_loss, total_net_profit, margin_pct };
  });

  const lowStock = products.filter(p => p.stock <= 8);
  const topProfitable = [...products].sort((a, b) => b.total_net_profit - a.total_net_profit)[0];
  const highReturn = [...products].sort((a, b) => (b.returned / Math.max(1, b.sold)) - (a.returned / Math.max(1, a.sold)))[0];

  const smart_alerts = [
    {
      type: 'warning',
      title: 'Return rate increased to 8.2% this month',
      detail: `${highReturn.name} (${highReturn.id}) recorded ${highReturn.returned} returns, costing Rs. ${highReturn.return_loss.toLocaleString()} in unrecovered courier & packaging fees.`
    },
    {
      type: 'positive',
      title: `${topProfitable.name} is your #1 profit driver`,
      detail: `Generates Rs. ${topProfitable.unit_profit} true net profit per unit (${topProfitable.margin_pct}% net margin) after all ad & shipping deductions.`
    },
    {
      type: 'danger',
      title: `${lowStock.length} products have critically low stock`,
      detail: `Restock needed for: ${lowStock.map(p => `${p.name} (${p.stock} left)`).join(', ')}.`
    }
  ];

  return res.status(200).json({
    kpis: {
      total_revenue: 85400,
      net_profit: 24650,
      total_orders: 124 + (db.orders.length - 5),
      return_rate: 8.2
    },
    monthly_series: db.monthly_series,
    products,
    orders: db.orders,
    smart_alerts
  });
};
