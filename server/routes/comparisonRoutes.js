import express from "express";
import {
  compareProductOnline,
  compareInternalProducts,
} from "../controllers/comparisonController.js";

const router = express.Router();

router.post("/internal", compareInternalProducts);
router.get("/:productId", compareProductOnline);

export default router;