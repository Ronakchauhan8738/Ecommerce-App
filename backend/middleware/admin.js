const User = require('../models/user');

module.exports = async function admin(req, res, next) {
  try {
    const user = await User.findById(req.user.id).select('role disabled');
    if (!user || user.disabled || user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Administrator access required' });
    }
    next();
  } catch (error) {
    next(error);
  }
};
