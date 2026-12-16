const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { store } = require('../db/store');
const { AppError, asyncHandler } = require('./errorHandler');

function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

const authenticate = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) {
    throw new AppError('Authentication required. Provide a Bearer JWT token.', 401, 'UNAUTHORIZED');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch (err) {
    throw new AppError('Invalid or expired authentication token', 401, 'INVALID_TOKEN');
  }

  const user = await store.getUserById(payload.sub || payload.id);
  if (!user) {
    throw new AppError('Authenticated user no longer exists', 401, 'USER_NOT_FOUND');
  }

  req.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
  next();
});

const authorize = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new AppError(
        `Access denied. Requires ${allowedRoles.join(' or ')} role.`,
        403,
        'FORBIDDEN'
      )
    );
  }
  return next();
};

module.exports = {
  authenticate,
  authorize,
};
