const Razorpay = require('razorpay');
const Order = require('../models/order');

function provider() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw new Error('Payment provider is not configured');
  }
  return new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
}
function validatePayment(order, payment) {
  const amount = order.amountPaise ?? Math.round(order.total * 9000);
  if (payment.order_id !== order.razorpayOrderId || payment.status !== 'captured' ||
      payment.currency !== 'INR' || !Number.isSafeInteger(payment.amount) || payment.amount !== amount) {
    throw Object.assign(new Error('Provider payment does not match this order'), { status: 409 });
  }
}
async function settlePayment(order, payment) {
  validatePayment(order, payment);
  const key = { _id: order._id, razorpayOrderId: payment.order_id };
  const updated = await Order.findOneAndUpdate({ ...key, paymentStatus: 'pending' }, {
    $set: { status: 'PAID', paymentStatus: 'paid', razorpayPaymentId: payment.id, paidAt: new Date() },
    $push: { statusHistory: { code: 'PAYMENT_VERIFIED', label: 'Payment verified',
      description: 'Payment captured by the provider.', enteredAt: new Date() } },
  }, { new: true });
  if (updated) return updated;
  const existing = await Order.findOne({ ...key, paymentStatus: 'paid', razorpayPaymentId: payment.id });
  if (!existing) throw Object.assign(new Error('Payment conflict'), { status: 409 });
  return existing;
}
module.exports = { provider, validatePayment, settlePayment };
