import express from "express";
import {
  addInternBatch,
  editInternRoster,
  getInternBatch,
  listInternBatches,
  renameInternBatch,
  requireInternBatchStorage,
} from "../controllers/internBatchController.js";

const router = express.Router();
router.use(requireInternBatchStorage);
router.get("/", listInternBatches);
router.post("/", addInternBatch);
router.get("/:id", getInternBatch);
router.patch("/:id", renameInternBatch);
router.post("/:id/interns", editInternRoster("add"));
router.patch("/:id/interns/:internId", editInternRoster("edit"));
router.delete("/:id/interns/:internId", editInternRoster("remove"));

export default router;
