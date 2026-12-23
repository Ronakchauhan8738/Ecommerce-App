# Product search

The navigation search uses `/api/search?q=...`.

Without external credentials, it searches name, description, brand, and category using literal keywords. Common filler words are ignored, so `a laptop for gaming` matches products containing both `laptop` and `gaming`. This fallback is keyword search, not an AI model.

To enable the existing Gemini/Pinecone integration, set these server-side variables in `backend/.env`:

```dotenv
MONGO_URI=mongodb://127.0.0.1:27017/Ecommerce-Products
GOOGLE_AI_API_KEY=
PINECONE_API_KEY=
PINECONE_HOST=
PINECONE_INDEX=
PINECONE_NAMESPACE=
```

Fill the credentials and index host using your own provider accounts. Do not put them in React environment variables or commit them. The existing embedding service emits 768-dimensional vectors; the Pinecone index must match. Use the same namespace for indexing and searching.

Restart the backend to run its existing catalog sync. Check the server logs for successful sync before expecting semantic results. The search route embeds queries with RETRIEVAL_QUERY and returns existing MongoDB products in Pinecone ranking order. Missing credentials, failed requests, an empty index, or no surviving catalog IDs fall back to keyword search. AI lookup has a six-second response deadline; underlying provider requests may finish later.

Regression tests (mocked external services):

```bash
./node_modules/.bin/jest backend/__tests__/search.spec.js --runInBand --env=node --transform='{}' --silent
```

Live provider calls require real credentials and are not covered by these tests.
