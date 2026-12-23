const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Product = require('../models/product');
const Order = require('../models/order');
const { reserveOrder } = require('../services/inventoryService');

async function main() {
  const uri = process.env.TEST_MONGO_URI;
  if (!uri) throw new Error('TEST_MONGO_URI must point to a disposable replica set');
  await mongoose.connect(uri);
  const suffix = new mongoose.Types.ObjectId().toString();
  const ids = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()];
  const orderNumbers = ['A', 'B', 'C'].map(value => 'TEST-' + suffix + value);
  try {
    // Collection insertion avoids external vector indexing in this isolated test.
    await Product.collection.insertMany(ids.map((_id, index) => ({
      _id, name: suffix + index, description: 'test', category: 'test',
      image: 'https://example.com/test.png', price: 10, stock: index === 0 ? 1 : 0,
    })));
    const payload = {
      email: 'test@example.com', name: 'Test', shippingAddress: 'Test address', total: 10,
      items: [{ productId: ids[0], name: 'Test', price: 10, quantity: 1 }],
    };
    const results = await Promise.allSettled(orderNumbers.slice(0, 2).map(orderNumber =>
      reserveOrder({ ...payload, orderNumber })));
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(await Order.countDocuments({ orderNumber: { $in: orderNumbers } }), 1);
    assert.equal((await Product.findById(ids[0])).stock, 0);
    await Product.updateOne({ _id: ids[0] }, { $set: { stock: 1 } });
    await assert.rejects(reserveOrder({
      ...payload, orderNumber: orderNumbers[2],
      items: [...payload.items, { productId: ids[1], name: 'Unavailable', price: 10, quantity: 1 }],
    }));
    assert.equal((await Product.findById(ids[0])).stock, 1);
    assert.equal(await Order.countDocuments({ orderNumber: orderNumbers[2] }), 0);
    console.log('PASS last-unit concurrency and multi-product rollback');
  } finally {
    await Order.deleteMany({ orderNumber: { $in: orderNumbers } });
    await Product.collection.deleteMany({ _id: { $in: ids } });
    await mongoose.disconnect();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
