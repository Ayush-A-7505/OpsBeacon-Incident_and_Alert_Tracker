// Wraps async Express route handlers and forwards rejected promises to errorHandler
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
