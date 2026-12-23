jest.mock('../models/user', () => ({ findById: jest.fn() }));
const jwt = require('jsonwebtoken');
const User = require('../models/user');
const auth = require('../middleware/auth');

beforeEach(() => { process.env.JWT_SECRET = 'test-only-secret'; });
test.each([
  [null, 0, 401],
  [{ disabled: true }, 0, 401],
  [{ sessionVersion: 2 }, 1, 401],
  [{ sessionVersion: 2 }, 2, 200],
  [{}, 0, 200],
])('validates current account and session version', async (user, version, status) => {
  User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue(user) });
  const token = jwt.sign({ user: { id: 'account', sessionVersion: version } }, process.env.JWT_SECRET);
  const req = { header: () => token };
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  const next = jest.fn();
  await auth(req, res, next);
  if (status === 200) expect(next).toHaveBeenCalledWith();
  else expect(res.status).toHaveBeenCalledWith(status);
});
