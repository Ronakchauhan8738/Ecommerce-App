const mongoose = require('mongoose');
module.exports = mongoose.model('WebhookEvent', new mongoose.Schema({
  _id: String,
  processedAt: { type: Date, default: Date.now },
}));
