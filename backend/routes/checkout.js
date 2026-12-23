const express = require('express');
const router = express.Router();

router.post('/create-order', (req, res) => {
  res.status(410).json({ error: 'Use hosted Razorpay checkout.' });
});

module.exports = router;
