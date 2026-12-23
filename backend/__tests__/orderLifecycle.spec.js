jest.mock('../models/order', () => ({}));
jest.mock('../models/adminActivity', () => ({}));
const { validateTransition } = require('../services/orderLifecycle');
test.each([
  ['PAID', 'PROCESSING'],
  ['PROCESSING', 'SHIPPED'],
  ['SHIPPED', 'DELIVERED'],
])('allows %s to %s for a verified payment', (from, to) => {
  expect(() => validateTransition(from, to, 'paid')).not.toThrow();
});
test.each([
  ['PENDING_PAYMENT', 'PAID', 'pending'],
  ['PAID', 'DELIVERED', 'paid'],
  ['DELIVERED', 'PROCESSING', 'paid'],
  ['PROCESSING', 'SHIPPED', 'pending'],
  ['PAID', 'PROCESSING', 'failed'],
])('rejects %s to %s when payment is %s', (from, to, payment) => {
  expect(() => validateTransition(from, to, payment)).toThrow('Invalid fulfillment transition');
});
