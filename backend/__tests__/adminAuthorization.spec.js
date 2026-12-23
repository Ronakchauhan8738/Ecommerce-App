jest.mock('../models/user', () => ({ findById: jest.fn() }));
const User = require('../models/user');
const admin = require('../middleware/admin');

test.each([null, { role: 'CUSTOMER' }, { role: 'ADMIN', disabled: true }])(
  'rejects missing, customer or disabled accounts', async user => {
    User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue(user) });
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const next = jest.fn();
    await admin({ user: { id: 'account' } }, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  }
);
test('uses the current database role to authorize an administrator', async () => {
  User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue({ role: 'ADMIN', disabled: false }) });
  const next = jest.fn();
  await admin({ user: { id: 'account', role: 'CUSTOMER' } }, {}, next);
  expect(next).toHaveBeenCalledWith();
});
