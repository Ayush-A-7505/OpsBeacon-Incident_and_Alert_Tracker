import { Router } from "express";
import { getStatsSummary } from "../controllers/statsController.js";

const router = Router();

router.get("/summary", getStatsSummary);

export default router;
