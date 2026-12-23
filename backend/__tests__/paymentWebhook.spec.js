const crypto = require('crypto');
jest.mock('../models/order', () => ({ findOne: jest.fn() }));
jest.mock('../models/webhookEvent', () => ({ exists: jest.fn(), updateOne: jest.fn() }));
jest.mock('../services/paymentService', () => ({ provider: jest.fn(), settlePayment: jest.fn() }));
const Event = require('../models/webhookEvent');
const Order = require('../models/order');
const service = require('../services/paymentService');
const webhook = require('../routes/paymentWebhook');

function request(body, signature) {
  const raw = Buffer.from(JSON.stringify(body));
  const signed = signature || crypto.createHmac('sha256', 'webhook-test').update(raw).digest('hex');
  return { body: raw, get: name => name === 'x-razorpay-signature' ? signed : 'event_1' };
}
function response() {
  return { status: jest.fn().mockReturnThis(), json: jest.fn() };
}
beforeEach(() => {
  jest.clearAllMocks();
  process.env.RAZORPAY_WEBHOOK_SECRET = 'webhook-test';
  Event.exists.mockResolvedValue(false);
});
test('invalid signature never queries or changes payment state', async () => {
  const res = response();
  await webhook(request({}, '0'.repeat(64)), res, jest.fn());
  expect(res.status).toHaveBeenCalledWith(400);
  expect(Event.exists).not.toHaveBeenCalled();
});
test('duplicate event acknowledges without repeating processing', async () => {
  Event.exists.mockResolvedValue(true);
  const res = response();
  await webhook(request({ event: 'payment.captured' }), res, jest.fn());
  expect(res.json).toHaveBeenCalledWith({ received: true });
  expect(service.provider).not.toHaveBeenCalled();
});
test('captured event fetches provider facts and settles before recording completion', async () => {
  const payment = { id: 'pay_1', order_id: 'order_1' };
  const fetch = jest.fn().mockResolvedValue(payment);
  service.provider.mockReturnValue({ payments: { fetch } });
  Order.findOne.mockResolvedValue({ _id: 'internal' });
  const res = response();
  await webhook(request({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1' } } } }), res, jest.fn());
  expect(fetch).toHaveBeenCalledWith('pay_1');
  expect(service.settlePayment).toHaveBeenCalledWith({ _id: 'internal' }, payment);
  expect(Event.updateOne).toHaveBeenCalled();
  expect(service.settlePayment.mock.invocationCallOrder[0]).toBeLessThan(Event.updateOne.mock.invocationCallOrder[0]);
});
