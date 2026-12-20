import { Router } from "express";
import {
  createComment,
  createIncident,
  deleteIncident,
  getIncidentById,
  listIncidents,
  updateIncident,
  updateIncidentStatus,
} from "../controllers/incidentController.js";
import { validate } from "../middleware/validate.js";
import { validateObjectId } from "../middleware/validateObjectId.js";
import {
  commentSchema,
  createIncidentSchema,
  listQuerySchema,
  statusTransitionSchema,
  updateIncidentSchema,
} from "../validators/incidentValidator.js";

const router = Router();

router.get("/", validate(listQuerySchema, "query"), listIncidents);
router.post("/", validate(createIncidentSchema), createIncident);

router.get("/:id", validateObjectId, getIncidentById);
router.patch("/:id", validateObjectId, validate(updateIncidentSchema), updateIncident);
router.patch(
  "/:id/status",
  validateObjectId,
  validate(statusTransitionSchema),
  updateIncidentStatus
);
router.post("/:id/comments", validateObjectId, validate(commentSchema), createComment);
router.delete("/:id", validateObjectId, deleteIncident);

export default router;
