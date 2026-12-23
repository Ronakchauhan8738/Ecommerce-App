jest.mock('../models/product', () => ({ updateOne: jest.fn() }));
jest.mock('../models/order', () => jest.fn());
const mongoose = require('mongoose');
const Product = require('../models/product');
const Order = require('../models/order');
const { reserveOrder } = require('../services/inventoryService');

let session;
beforeEach(() => {
  jest.clearAllMocks();
  session = { withTransaction: jest.fn(fn => fn()), endSession: jest.fn() };
  jest.spyOn(mongoose, 'startSession').mockResolvedValue(session);
});

afterEach(() => jest.restoreAllMocks());

test('insufficient stock aborts order creation and closes the session', async () => {
  Product.updateOne.mockResolvedValue({ modifiedCount: 0 });
  await expect(reserveOrder({ items: [{ productId: 'product', price: 10, quantity: 2 }] }))
    .rejects.toMatchObject({ status: 409 });
  expect(Order).not.toHaveBeenCalled();
  expect(session.endSession).toHaveBeenCalledTimes(1);
});

test('stock decrements and order save share the transaction session', async () => {
  Product.updateOne.mockResolvedValue({ modifiedCount: 1 });
  const save = jest.fn();
  Order.mockImplementation(() => ({ ensureInitialStatus: jest.fn(), save }));
  await reserveOrder({ items: [{ productId: 'product', price: 10, quantity: 2 }] });
  expect(Product.updateOne).toHaveBeenCalledWith(
    { _id: 'product', price: 10, stock: { $gte: 2 } },
    { $inc: { stock: -2 } }, { session }
  );
  expect(save).toHaveBeenCalledWith({ session });
  expect(session.endSession).toHaveBeenCalledTimes(1);
});
