import { ApiError } from "../utils/ApiError.js";

// Optional shared-secret guard for POST /api/alerts/webhook.
// If WEBHOOK_SECRET is unset in .env, the webhook stays open for easy local demos.
export function webhookAuth(req, _res, next) {
  const configuredSecret = process.env.WEBHOOK_SECRET;
  if (!configuredSecret) {
    return next();
  }

  const provided = req.get("X-Webhook-Secret");
  if (provided !== configuredSecret) {
    return next(
      new ApiError(401, "UNAUTHORIZED_WEBHOOK", "Invalid or missing X-Webhook-Secret header.")
    );
  }

  return next();
}
