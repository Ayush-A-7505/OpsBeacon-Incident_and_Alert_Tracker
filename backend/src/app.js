import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import alertRoutes from "./routes/alertRoutes.js";
import incidentRoutes from "./routes/incidentRoutes.js";
import statsRoutes from "./routes/statsRoutes.js";

const app = express();

// Basic security headers
app.use(helmet());

// Allow requests from the configured React client origin
const allowedOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
app.use(
  cors({
    origin: allowedOrigin,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-Webhook-Secret"],
  })
);

// Parse JSON request bodies with a sensible payload limit
app.use(express.json({ limit: "1mb" }));

// Health check endpoint (reports server & MongoDB connection state)
app.get("/api/health", (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    status: dbReady ? "ok" : "degraded",
    service: "opsbeacon-api",
    database: dbReady ? "connected" : "disconnected",
    timestamp: new Date().toISOString(),
  });
});

// Feature routes
app.use("/api/incidents", incidentRoutes);
app.use("/api/alerts", alertRoutes);
app.use("/api/stats", statsRoutes);

// 404 & centralized error handler
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
