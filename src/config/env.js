const path = require('path');

if (process.env.NODE_ENV !== 'production') {
  try {
    require('dotenv').config();
  } catch (_) {
    // dotenv is optional if env vars are already injected
  }
}

const isVercel = Boolean(process.env.VERCEL);

module.exports = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isVercel,
  jwtSecret: process.env.JWT_SECRET || 'copper-dev-jwt-secret-key-2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  databaseUrl: process.env.DATABASE_URL || '',
  dataFilePath:
    process.env.DATA_FILE_PATH ||
    (isVercel
      ? path.join('/tmp', 'copper-ecommerce-db.json')
      : path.join(__dirname, '../../data/db.json')),
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 10,
};
