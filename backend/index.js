require('dotenv').config();

const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const seedDB = require('./seed/productSeeds');
const syncPinecone = require('./sync/syncPinecone');
const productRoutes = require('./routes/products');
const checkoutRoutes = require('./routes/checkout');
const orderRoutes = require('./routes/orders');
const authRoutes = require('./routes/auth');
const { swaggerUi, swaggerSpec, setupSwaggerUi, setupSwaggerJson } = require('./docs/swagger');

// Create Express App
const app = express();
const PORT = process.env.PORT || 8000;

// Database Connection + Seed + Vector Sync + Server Start
const connectDB = async () => {
  const primaryUri = process.env.MONGO_URI;
  const localUri = process.env.LOCAL_MONGO_URI || 'mongodb://localhost:27017/Ecommerce-Products';

  try {
    console.log('Connecting to primary MongoDB...');
    await mongoose.connect(primaryUri, { serverSelectionTimeoutMS: 5000 });
    console.log('✅ Connected to MongoDB (Primary)');
  } catch (primaryErr) {
    console.warn(`⚠️ Primary MongoDB connection failed (${primaryErr.message}). Trying local fallback...`);
    try {
      await mongoose.connect(localUri, { serverSelectionTimeoutMS: 5000 });
      console.log('✅ Connected to MongoDB (Local Fallback)');
    } catch (localErr) {
      console.error('❌ Local MongoDB connection failed too:', localErr.message);
      console.error('⚠️ Server starting without database connection. Product requests will fail until MongoDB is active.');
    }
  }

  // 1. Seed database if connected and empty
  if (mongoose.connection.readyState === 1) {
    const skipSeed = process.env.SKIP_SEED_ON_START === 'true';
    if (!skipSeed) {
      try {
        const forceSeed = process.env.FORCE_SEED_ON_START === 'true';
        const result = await seedDB({ force: forceSeed, skipIfExists: !forceSeed });
        if (result?.seeded) {
          console.log('🪴 Database seeded');
        } else if (result?.skipped) {
          console.log('🌱 Seed skipped (existing products retained)');
        }
      } catch (err) {
        console.error('❌ Seeding error:', err);
      }
    } else {
      console.log('🌱 SKIP_SEED_ON_START enabled. Existing products preserved.');
    }

    // 2. Sync with Pinecone (in background so startup is not delayed)
    syncPinecone()
      .then(() => console.log('✅ Pinecone synced'))
      .catch(err => console.warn('⚠️ Pinecone sync skipped:', err.message || err));
  }

  // 3. Start Express server
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server ready on port ${PORT}.`);
  });
};

connectDB();

// Middleware
app.use(cors());
app.post('/api/razorpay/webhook', express.raw({ type: 'application/json', limit: '256kb' }), require('./routes/paymentWebhook'));
app.use(express.json({ limit: '256kb' }));
app.use(express.urlencoded({ extended: true }));

// Redirect root to /api-docs
app.get('/', (req, res) => {
  res.redirect('/api-docs');
});

// Setup Swagger UI with customized title
setupSwaggerJson(app); // serves /api-docs/swagger.json
setupSwaggerUi(app);

app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.get('/ready', (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ ready });
});
app.use('/api/admin', require('./routes/admin'));

// Routes
app.use('/api/products', productRoutes);
app.use('/api/checkout', checkoutRoutes);
app.use('/api/razorpay', require('./routes/razorpay'));
app.use('/api/orders', orderRoutes);
app.use('/api/search', require('./routes/search'));
app.use('/api/auth', authRoutes);
app.use('/api/user', authRoutes);
app.use('/api/address', require('./routes/address'));
app.use('/api/cart', require('./routes/cart'));
app.use('/api/wishlist', require('./routes/wishlist'));

module.exports = app;

app.use((error, req, res, next) => {
  res.status(error.status || 500).json({ error: error.status ? error.message : 'Request failed' });
});
