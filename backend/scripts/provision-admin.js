require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/user');

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !process.env.MONGO_URI) throw new Error('Usage: node scripts/provision-admin.js existing-account-email with MONGO_URI configured');
  await mongoose.connect(process.env.MONGO_URI);
  const user = await User.findOneAndUpdate({ email, emailVerified: true, disabled: false }, { role: 'ADMIN' }, { new: true });
  if (!user) throw new Error('An enabled, verified existing account is required');
  console.log('Administrator role granted.');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
