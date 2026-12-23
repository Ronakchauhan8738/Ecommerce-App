const express = require('express');
const request = require('supertest');
const checkoutRouter = require('../routes/checkout');

test('retired card checkout rejects requests without creating an order', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/checkout', checkoutRouter);
  const response = await request(app).post('/api/checkout/create-order').send({});
  expect(response.status).toBe(410);
  expect(response.body.error).toBe('Use hosted Razorpay checkout.');
});
