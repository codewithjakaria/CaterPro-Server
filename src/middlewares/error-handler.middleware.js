export function errorHandlerMiddleware(error, _req, res, _next) {
  const status = Number.isInteger(error.status) ? error.status : 500;

  if (status >= 500) {
    console.error('Server error:', error.message);
  }

  res.status(status).json({
    message: status >= 500 ? 'Something went wrong on the server.' : error.message,
  });
}
