const mockGet = jest.fn();
jest.mock('axios', () => ({ create: jest.fn(() => ({ get: mockGet })) }));
const { fetchVectors } = require('../pineconeClient');
it('fetches vectors using GET with repeated ID query parameters', async () => {
  const oldKey = process.env.PINECONE_API_KEY, oldHost = process.env.PINECONE_HOST;
  process.env.PINECONE_API_KEY = 'test';
  process.env.PINECONE_HOST = 'https://example.invalid';
  try {
    mockGet.mockResolvedValue({ data: { vectors: { a: { values: [1] } } } });
    expect(await fetchVectors(['a', 'b'], 'products')).toEqual({ a: { values: [1] } });
    const [path, { params }] = mockGet.mock.calls[0];
    expect(path).toBe('/vectors/fetch');
    expect(params.getAll('ids')).toEqual(['a', 'b']);
    expect(params.get('namespace')).toBe('products');
  } finally {
    if (oldKey === undefined) delete process.env.PINECONE_API_KEY; else process.env.PINECONE_API_KEY = oldKey;
    if (oldHost === undefined) delete process.env.PINECONE_HOST; else process.env.PINECONE_HOST = oldHost;
  }
});
