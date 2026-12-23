const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const Product = require('../models/product');
const Order = require('../models/order');
const User = require('../models/user');
const Activity = require('../models/adminActivity');
const router = express.Router();
router.use(auth, admin);

const handle = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const models = { products: Product, inventory: Product, orders: Order, payments: Order, customers: User, activity: Activity };
router.post('/orders/:id/fulfill', handle(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id) || typeof req.body.status !== 'string') {
    return res.status(400).json({ error: 'Valid order and status required' });
  }
  const shipment = req.body.shipment;
  if (shipment && (!['carrier', 'trackingNumber'].every(key =>
    typeof shipment[key] === 'string' && shipment[key].trim().length > 0 && shipment[key].length <= 200))) {
    return res.status(400).json({ error: 'Invalid shipment information' });
  }
  const result = await require('../services/orderLifecycle').fulfillOrder(
    req.params.id, req.body.status, req.user.id,
    shipment && { carrier: shipment.carrier.trim(), trackingNumber: shipment.trackingNumber.trim() }
  );
  res.json(result);
}));

async function saveProduct(req, res) {
  const input = require('../services/adminProduct').productInput(req.body);
  if (req.params.id && !mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid product identifier' });
  }
  const session = await mongoose.startSession();
  let product;
  try {
    await session.withTransaction(async () => {
      product = req.params.id ? await Product.findById(req.params.id).session(session) : new Product({ stock: 0 });
      if (!product) throw Object.assign(new Error('Product not found'), { status: 404 });
      const previousPrice = product.price;
      Object.assign(product, input);
      product.$locals.deferVectorSync = true;
      await product.save({ session });
      await Activity.create([{ admin: req.user.id, action: req.params.id ? 'product.update' : 'product.create',
        resource: product._id, metadata: { previousPrice, price: product.price } }], { session });
    });
    require('../services/pineconeSync').ensureProductSyncedWithPinecone(product)
      .catch(() => console.error('Product vector synchronization failed'));
    res.status(req.params.id ? 200 : 201).json(product);
  } catch (error) {
    if (error.code === 11000) throw Object.assign(new Error('Product name already exists'), { status: 409 });
    throw error;
  } finally {
    await session.endSession();
  }
}
router.post('/products', handle(saveProduct));
router.put('/products/:id', handle(saveProduct));
router.put('/customers/:id/status', handle(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id) || typeof req.body.disabled !== 'boolean') {
    return res.status(400).json({ error: 'Valid customer and account status required' });
  }
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const user = await User.findOneAndUpdate(
        { _id: req.params.id, role: { $ne: 'ADMIN' } },
        { $set: { disabled: req.body.disabled }, $inc: { sessionVersion: 1 } }, { session }
      );
      if (!user) throw Object.assign(new Error('Customer not found'), { status: 404 });
      await Activity.create([{ admin: req.user.id, action: 'customer.status', resource: user._id,
        metadata: { disabled: req.body.disabled } }], { session });
    });
    res.json({ disabled: req.body.disabled });
  } finally {
    await session.endSession();
  }
}));
router.get('/customers/:id/orders', handle(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid customer' });
  const orders = await Order.find({ user: req.params.id }).select('orderNumber status paymentStatus total createdAt items')
    .sort({ createdAt: -1 }).limit(100).lean();
  res.json({ items: orders });
}));
router.get('/overview', handle(async (req, res) => {
  const [products, customers, orders, revenue, recentOrders, lowStock] = await Promise.all([
    Product.countDocuments(), User.countDocuments({ role: { $ne: 'ADMIN' } }),
    Order.countDocuments(),
    Order.aggregate([{ $match: { paymentStatus: 'paid', amountPaise: { $type: 'number' } } },
      { $group: { _id: null, amountPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } }]),
    Order.find().select('orderNumber paymentStatus total createdAt').sort({ createdAt: -1 }).limit(10).lean(),
    Product.find({ stock: { $lte: 5 } }).select('name stock').limit(20).lean(),
  ]);
  res.json({ products, customers, orders, verifiedRevenuePaise: revenue[0]?.amountPaise || 0, recentOrders, lowStock });
}));
router.get('/analytics', handle(async (req, res) => {
  res.json(await require('../services/analyticsService').salesAnalytics(req.query));
}));
router.get('/:collection', handle(async (req, res) => {
  const Model = models[req.params.collection];
  if (!Model) return res.status(404).json({ error: 'Unknown resource' });
  const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
  const limit = 25;
  let query = {};
  if (req.params.collection === 'customers') query = { role: { $ne: 'ADMIN' } };
  if (typeof req.query.q === 'string' && req.query.q.trim()) {
    const text = Array.from(req.query.q.trim().slice(0, 100), char => /[a-zA-Z0-9 ]/.test(char) ? char : '\\' + char).join('');
    const fields = Model === User ? ['name', 'email'] : Model === Product ? ['name', 'category'] : ['orderNumber'];
    query.$or = fields.map(field => ({ [field]: { $regex: text, $options: 'i' } }));
  }
  const projection = Model === User ? 'name email date disabled' : '-razorpaySignature';
  const [items, total] = await Promise.all([
    Model.find(query).select(projection).sort({ _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Model.countDocuments(query),
  ]);
  res.json({ items, total, page, limit });
}));
router.post('/inventory/:id/adjust', handle(async (req, res) => {
  const { delta } = req.body;
  if (!mongoose.isValidObjectId(req.params.id) || !Number.isSafeInteger(delta) || !delta || Math.abs(delta) > 100000) {
    return res.status(400).json({ error: 'Valid product and integer stock adjustment required' });
  }
  const session = await mongoose.startSession();
  let product;
  try {
    await session.withTransaction(async () => {
      product = await Product.findOneAndUpdate(
        { _id: req.params.id, stock: { $gte: Math.max(0, -delta) } },
        { $inc: { stock: delta } }, { new: true, session }
      );
      if (!product) throw Object.assign(new Error('Product unavailable or insufficient stock'), { status: 409 });
      await Activity.create([{ admin: req.user.id, action: 'inventory.adjust', resource: product._id, metadata: { delta } }], { session });
    });
    res.json(product);
  } finally {
    await session.endSession();
  }
}));
module.exports = router;
