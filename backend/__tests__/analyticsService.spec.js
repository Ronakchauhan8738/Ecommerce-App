jest.mock('../models/order', () => ({ aggregate: jest.fn() }));
const Order = require('../models/order');
const { dateRange, salesAnalytics } = require('../services/analyticsService');

test.each([
  { from: 'invalid' },
  { from: '2026-05-01', to: '2026-04-01' },
  { from: '2020-01-01', to: '2026-01-01' },
])('rejects invalid or excessively large ranges', query => {
  expect(() => dateRange(query)).toThrow();
});

test('empty database returns zero totals', async () => {
  Order.aggregate.mockResolvedValue([]);
  const result = await salesAnalytics({ from: '2026-01-01', to: '2026-02-01' });
  expect(result.summary).toEqual({ revenuePaise: 0, averageOrderPaise: 0, orders: 0 });
  expect(Order.aggregate.mock.calls[0][0][0].$match).toMatchObject({
    paymentStatus: 'paid', amountPaise: { $type: 'number' },
  });
});
