const express = require('express');
const request = require('supertest');
jest.mock('../models/product');
jest.mock('../pineconeClient', () => ({ queryById: jest.fn(), queryByVector: jest.fn(), fetchVectors: jest.fn() }));
jest.mock('../services/pineconeSync', () => ({ ensureProductSyncedWithPinecone: jest.fn() }));
const Product = require('../models/product');
const vector = require('../pineconeClient');
const app = express();
app.use(express.json());
app.use('/api/products', require('../routes/products'));
const base = { _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', name: 'Apple laptop', category: 'computers', brand: 'Apple', price: 1000 };
const candidates = Array.from({ length: 5 }, (_, i) => ({ _id: String(i + 1).repeat(24), name: 'Laptop ' + i, category: 'computers', brand: 'Apple', price: 1100 }));
const originalKey = process.env.PINECONE_API_KEY;
const originalHost = process.env.PINECONE_HOST;
beforeEach(() => {
  jest.resetAllMocks();
  delete process.env.PINECONE_API_KEY;
  delete process.env.PINECONE_HOST;
  Product.findById.mockReturnValue({ lean: async () => base });
  Product.find.mockImplementation(filter => ({
    limit() { return this; },
    lean: async () => filter?._id?.$in ? [base] : candidates,
  }));
});
afterAll(() => {
  if (originalKey === undefined) delete process.env.PINECONE_API_KEY; else process.env.PINECONE_API_KEY = originalKey;
  if (originalHost === undefined) delete process.env.PINECONE_HOST; else process.env.PINECONE_HOST = originalHost;
});
it('returns similar products without a configured vector database', async () => {
  const res = await request(app).get(`/api/products/${base._id}/similar`);
  expect(res.status).toBe(200);
  expect(res.body).toHaveLength(5);
  expect(res.body.every(p => p.id !== base._id)).toBe(true);
  expect(vector.queryById).not.toHaveBeenCalled();
});
it('returns personalized products without a configured vector database', async () => {
  const res = await request(app).post('/api/products/recommendations').send({ ids: [base._id] });
  expect(res.status).toBe(200);
  expect(res.body).toHaveLength(5);
  expect(vector.fetchVectors).not.toHaveBeenCalled();
});
it('uses the catalog fallback if the configured vector service fails', async () => {
  process.env.PINECONE_API_KEY = 'test';
  process.env.PINECONE_HOST = 'https://example.invalid';
  vector.queryById.mockRejectedValue(new Error('unavailable'));
  const res = await request(app).get(`/api/products/${base._id}/similar`);
  expect(res.status).toBe(200);
  expect(res.body).toHaveLength(5);
  expect(vector.queryById).toHaveBeenCalled();
});
