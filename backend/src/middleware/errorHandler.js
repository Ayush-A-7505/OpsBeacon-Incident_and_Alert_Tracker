import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";

export function notFoundHandler(req, _res, next) {
  next(
    new ApiError(404, "NOT_FOUND", `Route ${req.method} ${req.originalUrl} not found.`)
  );
}

// Centralized Express error handler — returns a consistent JSON error envelope
export function errorHandler(err, _req, res, _next) {
  let statusCode = err.statusCode || 500;
  let code = err.code || "INTERNAL_ERROR";
  let message = err.message || "Something went wrong on the server.";
  let details = err.details || null;

  if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    code = "INVALID_ID";
    message = `Invalid value for '${err.path}'.`;
  } else if (err.code === 11000) {
    statusCode = 409;
    code = "DUPLICATE_CONFLICT";
    message = "A conflicting active incident with the same fingerprint already exists.";
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    code = "VALIDATION_ERROR";
    message = "Database validation failed.";
    details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  } else if (err.type === "entity.parse.failed") {
    statusCode = 400;
    code = "INVALID_JSON";
    message = "Request body contains invalid JSON.";
  }

  if (statusCode === 500 && process.env.NODE_ENV !== "test") {
    console.error("[Server Error]", err);
  }

  if (statusCode === 500 && process.env.NODE_ENV === "production") {
    message = "An unexpected server error occurred.";
  }

  const payload = {
    error: { code, message },
  };
  if (details) {
    payload.error.details = details;
  }

  res.status(statusCode).json(payload);
}
