const express = require('express');
const router = express.Router();
const Product = require('../models/product');
const { embedText, EMBEDDING_TASK_TYPES } = require('../services/embeddingService');
const { queryByVector } = require('../pineconeClient');
const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const stopWords = new Set(['a', 'an', 'the', 'for', 'with', 'and', 'of', 'to', 'i', 'want', 'need', 'me', 'show']);
const semanticMatches = async query => {
  let timer;
  try {
    return await Promise.race([
      (async () => {
        const vector = await embedText(query, { taskType: EMBEDDING_TASK_TYPES.RETRIEVAL_QUERY });
        return queryByVector(vector, 20);
      })(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('AI search timed out')), 6000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};

router.get('/', async (req, res) => {
  if (req.query.q !== undefined && typeof req.query.q !== 'string') {
    return res.status(400).json({ error: 'Search query must be text.' });
  }
  const query = (req.query.q || '').trim();
  if (query.length > 300) return res.status(400).json({ error: 'Search query must be at most 300 characters.' });
  try {
    if (query && process.env.GOOGLE_AI_API_KEY && process.env.PINECONE_API_KEY && process.env.PINECONE_HOST) {
      try {
        const { matches = [] } = await semanticMatches(query);
        const ids = [...new Set(matches.map(match => match.metadata?.mongoId || match.id))]
          .filter(id => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id));
        if (ids.length) {
          const products = await Product.find({ _id: { $in: ids } });
          const byId = new Map(products.map(product => [String(product._id), product]));
          const ordered = ids.map(id => byId.get(id)).filter(Boolean);
          if (ordered.length) return res.json(ordered);
        }
      } catch (error) {
        console.warn('AI search unavailable; using keyword search.');
      }
    }
    const terms = query.split(/\s+/).filter(term => !stopWords.has(term.toLowerCase()));
    const filter = query ? {
      $and: (terms.length ? terms : [query]).map(term => ({
        $or: ['name', 'description', 'brand', 'category'].map(field => ({
          [field]: { $regex: escapeRegex(term), $options: 'i' },
        })),
      })),
    } : {};
    res.json(await Product.find(filter));
  } catch (error) {
    console.error('Error searching products:', error);
    res.status(500).json({ error: 'An error occurred during the search.' });
  }
});
module.exports = router;
