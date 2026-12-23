const crypto = require('crypto');
const Order = require('../models/order');
const Event = require('../models/webhookEvent');
const { provider, settlePayment } = require('../services/paymentService');

module.exports = async function paymentWebhook(req, res, next) {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) return res.status(503).json({ error: 'Webhook unavailable' });
    const signature = req.get('x-razorpay-signature');
    if (!Buffer.isBuffer(req.body) || typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature)) {
      return res.status(400).json({ error: 'Invalid webhook signature' });
    }
    const expected = crypto.createHmac('sha256', secret).update(req.body).digest('hex');
    if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) {
      return res.status(400).json({ error: 'Invalid webhook signature' });
    }
    const eventId = req.get('x-razorpay-event-id');
    if (!eventId || eventId.length > 200) return res.status(400).json({ error: 'Event identifier required' });
    if (await Event.exists({ _id: eventId })) return res.json({ received: true });
    let event;
    try { event = JSON.parse(req.body.toString('utf8')); }
    catch { return res.status(400).json({ error: 'Invalid JSON' }); }
    if (['payment.captured', 'order.paid'].includes(event.event)) {
      const paymentId = event.payload?.payment?.entity?.id;
      if (typeof paymentId !== 'string') return res.status(400).json({ error: 'Payment identifier required' });
      const payment = await provider().payments.fetch(paymentId);
      const order = await Order.findOne({ razorpayOrderId: payment.order_id });
      if (!order) return res.status(409).json({ error: 'Order is not available yet' });
      await settlePayment(order, payment);
    }
    // Settlement is independently idempotent if the process stops before this insert.
    await Event.updateOne({ _id: eventId }, { $setOnInsert: { processedAt: new Date() } }, { upsert: true });
    res.json({ received: true });
  } catch (error) {
    next(error);
  }
};
