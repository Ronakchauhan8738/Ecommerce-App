jest.mock('../models/order', () => ({ findOneAndUpdate: jest.fn(), findOne: jest.fn() }));
const Order = require('../models/order');
const { validatePayment, settlePayment } = require('../services/paymentService');
const order = { _id: 'internal', razorpayOrderId: 'order_provider', amountPaise: 10000 };
const payment = { id: 'pay_provider', order_id: 'order_provider', status: 'captured', currency: 'INR', amount: 10000 };
test.each([
  { amount: 1 }, { currency: 'USD' }, { status: 'authorized' }, { order_id: 'another_order' },
])('rejects mismatched provider facts', change => {
  expect(() => validatePayment(order, { ...payment, ...change })).toThrow();
});
test('commits a verified payment', async () => {
  Order.findOneAndUpdate.mockResolvedValue({ ...order, paymentStatus: 'paid' });
  expect((await settlePayment(order, payment)).paymentStatus).toBe('paid');
});
test('repeated verification accepts an already shipped paid order', async () => {
  Order.findOneAndUpdate.mockResolvedValue(null);
  Order.findOne.mockResolvedValue({ ...order, status: 'SHIPPED', paymentStatus: 'paid' });
  expect((await settlePayment(order, payment)).status).toBe('SHIPPED');
});
