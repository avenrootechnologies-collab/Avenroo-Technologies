import express from "express";
import {
  createContact,
  deleteContact,
  getContacts,
  updateContactStatus,
} from "../controllers/contactController.js";
import { requireAdminAccess } from "../middleware/adminAuth.js";
import { adminApiLimiter, contactSubmissionLimiter } from "../middleware/rateLimiters.js";
import { requireTrustedOrigin } from "../middleware/requireTrustedOrigin.js";

const router = express.Router();

router.post("/", contactSubmissionLimiter, createContact);
router.get("/", adminApiLimiter, requireAdminAccess, getContacts);
router.patch("/:id/status", requireTrustedOrigin, adminApiLimiter, requireAdminAccess, updateContactStatus);
router.delete("/:id", requireTrustedOrigin, adminApiLimiter, requireAdminAccess, deleteContact);

export default router;
