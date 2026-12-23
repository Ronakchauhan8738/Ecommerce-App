const mongoose = require('mongoose');
const Product = require('../models/product');
const Order = require('../models/order');

// Saving the order and decrementing every product must commit together.
async function reserveOrder(payload) {
  const session = await mongoose.startSession();
  let order;
  try {
    await session.withTransaction(async () => {
      for (const item of payload.items) {
        const result = await Product.updateOne(
          { _id: item.productId, price: item.price, stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity } },
          { session }
        );
        if (result.modifiedCount !== 1) {
          const error = new Error('Stock or price changed. Refresh your cart.');
          error.status = 409;
          throw error;
        }
      }
      order = new Order({ ...payload, status: 'PENDING_PAYMENT', inventoryReserved: true });
      order.ensureInitialStatus();
      await order.save({ session });
    });
    return order;
  } finally {
    await session.endSession();
  }
}

module.exports = { reserveOrder };
