function productInput(body) {
  const result = {};
  for (const field of ['name', 'description', 'category', 'image', 'brand']) {
    if (typeof body[field] !== 'string' || body[field].length > (field === 'description' ? 10000 : 2000)) {
      throw Object.assign(new Error('Invalid product ' + field), { status: 400 });
    }
    result[field] = body[field].trim();
  }
  if (!result.name || !result.description || !result.category || !/^https:\/\//i.test(result.image)) {
    throw Object.assign(new Error('Name, description, category and HTTPS image URL are required'), { status: 400 });
  }
  if (typeof body.price !== 'number' || !Number.isFinite(body.price) || body.price < 0 || body.price > 1000000) {
    throw Object.assign(new Error('Invalid product price'), { status: 400 });
  }
  result.price = body.price;
  return result;
}
module.exports = { productInput };
