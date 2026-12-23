const Order = require('../models/order');

function dateRange(query) {
  const end = query.to ? new Date(query.to) : new Date();
  const start = query.from ? new Date(query.from) : new Date(end.getTime() - 30 * 86400000);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) ||
      start >= end || end - start > 366 * 86400000) {
    throw Object.assign(new Error('Provide a valid date range of at most 366 days'), { status: 400 });
  }
  return { start, end };
}

async function salesAnalytics(query) {
  const { start, end } = dateRange(query);
  const paid = { paymentStatus: 'paid', amountPaise: { $type: 'number' }, paidAt: { $gte: start, $lt: end } };
  const [daily, summary, statuses] = await Promise.all([
    Order.aggregate([
      { $match: paid },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt', timezone: 'UTC' } },
        revenuePaise: { $sum: '$amountPaise' }, orders: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate([
      { $match: paid },
      { $group: { _id: null, revenuePaise: { $sum: '$amountPaise' },
        averageOrderPaise: { $avg: '$amountPaise' }, orders: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: { createdAt: { $gte: start, $lt: end } } },
      { $group: { _id: { $ifNull: ['$status', '$paymentStatus'] }, orders: { $sum: 1 } } },
    ]),
  ]);
  return { from: start, to: end, timezone: 'UTC', daily,
    summary: summary[0] || { revenuePaise: 0, averageOrderPaise: 0, orders: 0 }, statuses };
}

module.exports = { dateRange, salesAnalytics };
