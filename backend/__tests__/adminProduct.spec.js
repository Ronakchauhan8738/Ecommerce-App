const { productInput } = require('../services/adminProduct');
const valid = { name: 'Phone', description: 'A phone', category: 'electronics', image: 'https://example.com/phone.jpg', brand: '', price: 20 };
test('accepts product fields and excludes privilege and inventory inputs', () => {
  expect(productInput({ ...valid, role: 'ADMIN', stock: -10 })).toEqual(valid);
});
test.each([
  { price: -1 }, { price: '20' }, { price: Infinity }, { image: 'javascript:alert(1)' }, { name: '' }, { category: {} },
])('rejects invalid product fields', change => {
  expect(() => productInput({ ...valid, ...change })).toThrow();
});
