const mongoose = require('mongoose');
module.exports = mongoose.model('AdminActivity', new mongoose.Schema({
  admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  action: { type: String, required: true },
  resource: { type: mongoose.Schema.Types.ObjectId, required: true },
  metadata: mongoose.Schema.Types.Mixed,
}, { timestamps: true }));
