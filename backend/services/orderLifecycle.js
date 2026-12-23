const mongoose = require('mongoose');
const Order = require('../models/order');
const Activity = require('../models/adminActivity');

const transitions = Object.freeze({
  PAID: ['PROCESSING'],
  PROCESSING: ['SHIPPED'],
  SHIPPED: ['DELIVERED'],
});
const tracking = {
  PROCESSING: { code: 'PICKING_ITEMS', label: 'Processing', description: 'Your order is being prepared.' },
  SHIPPED: { code: 'IN_TRANSIT', label: 'Shipped', description: 'Your order has been shipped.' },
  DELIVERED: { code: 'DELIVERED', label: 'Delivered', description: 'Delivery has been confirmed.' },
};

function validateTransition(current, target, paymentStatus) {
  if (paymentStatus !== 'paid' || !transitions[current]?.includes(target)) {
    throw Object.assign(new Error('Invalid fulfillment transition'), { status: 409 });
  }
}

async function fulfillOrder(id, target, admin, shipment) {
  const session = await mongoose.startSession();
  let updated;
  try {
    await session.withTransaction(async () => {
      const order = await Order.findById(id).session(session);
      if (!order) throw Object.assign(new Error('Order not found'), { status: 404 });
      const current = order.status || (order.paymentStatus === 'paid' ? 'PAID' : 'PENDING_PAYMENT');
      validateTransition(current, target, order.paymentStatus);
      if (target === 'SHIPPED' && (!shipment?.carrier || !shipment?.trackingNumber)) {
        throw Object.assign(new Error('Carrier and tracking number are required'), { status: 400 });
      }
      order.status = target;
      if (target === 'SHIPPED') order.shipment = shipment;
      order.statusHistory.push({ ...tracking[target], enteredAt: new Date() });
      updated = await order.save({ session });
      await Activity.create([{
        admin, action: 'order.fulfill', resource: order._id, metadata: { from: current, to: target },
      }], { session });
    });
    return updated;
  } finally {
    await session.endSession();
  }
}
module.exports = { fulfillOrder, validateTransition };
