const express = require('express');
const request = require('supertest');
jest.mock('../models/product');
jest.mock('../services/embeddingService', () => ({ embedText: jest.fn(), EMBEDDING_TASK_TYPES: { RETRIEVAL_QUERY: 'RETRIEVAL_QUERY' } }));
jest.mock('../pineconeClient', () => ({ queryByVector: jest.fn() }));
const Product = require('../models/product');
const { embedText } = require('../services/embeddingService');
const { queryByVector } = require('../pineconeClient');
const app = express();
app.use('/api/search', require('../routes/search'));
const keys = ['GOOGLE_AI_API_KEY', 'PINECONE_API_KEY', 'PINECONE_HOST'];
const original = keys.map(key => process.env[key]);
beforeEach(() => { jest.resetAllMocks(); keys.forEach(key => delete process.env[key]); });
afterAll(() => keys.forEach((key, i) => { if (original[i] === undefined) delete process.env[key]; else process.env[key] = original[i]; }));

it('uses all meaningful words without requiring an exact phrase', async () => {
  Product.find.mockResolvedValue([{ name: 'Gaming Laptop' }]);
  const res = await request(app).get('/api/search').query({ q: 'a laptop for gaming' });
  expect(res.status).toBe(200);
  const filter = Product.find.mock.calls[0][0];
  expect(filter.$and.map(clause => clause.$or[0].name.$regex)).toEqual(['laptop', 'gaming']);
  expect(embedText).not.toHaveBeenCalled();
});
it('escapes regex characters', async () => {
  Product.find.mockResolvedValue([]);
  await request(app).get('/api/search').query({ q: '[' });
  expect(Product.find.mock.calls[0][0].$and[0].$or[0].name.$regex).toBe('\\[');
});
it('handles empty search', async () => {
  Product.find.mockResolvedValue([]);
  expect((await request(app).get('/api/search')).status).toBe(200);
  expect(Product.find).toHaveBeenCalledWith({});
});
it('rejects malformed and oversized queries', async () => {
  expect((await request(app).get('/api/search?q[x]=foo')).status).toBe(400);
  expect((await request(app).get('/api/search').query({ q: 'x'.repeat(301) })).status).toBe(400);
  expect(Product.find).not.toHaveBeenCalled();
});
it('preserves semantic ranking and drops invalid vector IDs', async () => {
  keys.forEach(key => process.env[key] = 'test');
  const a = 'aaaaaaaaaaaaaaaaaaaaaaaa', b = 'bbbbbbbbbbbbbbbbbbbbbbbb';
  embedText.mockResolvedValue([1, 0]);
  queryByVector.mockResolvedValue({ matches: [{ id: b }, { id: 'bad' }, { id: a }, { id: b }] });
  Product.find.mockResolvedValue([{ _id: a }, { _id: b }]);
  const res = await request(app).get('/api/search?q=gaming');
  expect(res.body.map(p => p._id)).toEqual([b, a]);
  expect(embedText).toHaveBeenCalledWith('gaming', { taskType: 'RETRIEVAL_QUERY' });
});
it.each(['error', 'empty'])('falls back when AI returns %s', async mode => {
  keys.forEach(key => process.env[key] = 'test');
  if (mode === 'error') embedText.mockRejectedValue(new Error('offline'));
  else { embedText.mockResolvedValue([1]); queryByVector.mockResolvedValue({ matches: [] }); }
  Product.find.mockResolvedValue([{ name: 'Laptop' }]);
  const res = await request(app).get('/api/search?q=laptop');
  expect(res.status).toBe(200);
  expect(res.body).toEqual([{ name: 'Laptop' }]);
});
it('returns a controlled database error', async () => {
  Product.find.mockRejectedValue(new Error('offline'));
  expect((await request(app).get('/api/search?q=laptop')).status).toBe(500);
});
