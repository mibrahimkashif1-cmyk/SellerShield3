const { generateEmbedding, cosineSimilarity, PLAYBOOKS } = require('./_store');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const q = req.query.q || 'COD cancellation prevention margin';
  const qVec = generateEmbedding(q);
  const results = PLAYBOOKS.map(doc => ({
    id: doc.id,
    category: doc.category,
    title: doc.title,
    content: doc.content,
    similarity: cosineSimilarity(qVec, doc.embedding),
    embedding_preview: doc.embedding.slice(0, 6)
  })).sort((a, b) => b.similarity - a.similarity);

  return res.status(200).json({ query: q, results });
};
