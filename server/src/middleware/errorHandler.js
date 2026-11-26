export const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';

  // Handle Multer upload errors and prohibited file extensions
  if (
    err.name === 'MulterError' ||
    (err.message &&
      (err.message.includes('permitted') ||
        err.message.includes('prohibited') ||
        err.message.includes('limit')))
  ) {
    statusCode = 400;
  }
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ID format for ${err.path}`;
  }

  // Handle Mongoose duplicate key error (E11000)
  if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    message = `Duplicate value entered for ${field}. It must be unique.`;
  }

  // Handle Mongoose ValidationError
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = Object.values(err.errors).map((val) => val.message).join(', ');
  }

  // Handle JWT errors
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token';
  }

  // Log safe summary without leaking environment credentials or request secrets
  if (process.env.NODE_ENV === 'production') {
    console.error(`[API Error] ${statusCode} ${req.method} ${req.originalUrl}: ${err.message}`);
    if (statusCode >= 500 && !err.statusCode) {
      message = 'Internal server error.';
    }
  } else {
    console.error(`[API Error] ${statusCode} ${req.method} ${req.originalUrl}:`, err.message);
  }

  res.status(statusCode).json({
    success: false,
    ...(err.code && typeof err.code === 'string' && { code: err.code }),
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};
