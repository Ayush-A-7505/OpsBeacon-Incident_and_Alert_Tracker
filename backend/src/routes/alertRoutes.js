import { Router } from "express";
import { receiveWebhookAlert } from "../controllers/incidentController.js";
import { validate } from "../middleware/validate.js";
import { webhookAuth } from "../middleware/webhookAuth.js";
import { webhookAlertSchema } from "../validators/incidentValidator.js";

const router = Router();

router.post("/webhook", webhookAuth, validate(webhookAlertSchema), receiveWebhookAlert);

export default router;
