const jwt = require('jsonwebtoken');
const User = require('../models/user');

module.exports = async function auth(req, res, next) {
  const token = req.header('x-auth-token');
  if (!token) return res.status(401).json({ msg: 'No token, authorization denied' });
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!decoded.user?.id) throw new Error('Missing user');
  } catch (error) {
    return res.status(401).json({ msg: 'Token is not valid' });
  }
  try {
    const user = await User.findById(decoded.user.id).select('disabled sessionVersion');
    if (!user || user.disabled || (decoded.user.sessionVersion || 0) !== (user.sessionVersion || 0)) {
      return res.status(401).json({ msg: 'Session has expired. Please sign in again.' });
    }
    req.user = { id: decoded.user.id };
    next();
  } catch (error) {
    next(error);
  }
};
