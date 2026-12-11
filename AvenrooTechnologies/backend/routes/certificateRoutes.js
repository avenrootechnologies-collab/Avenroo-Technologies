import express from "express";
import { getPublicCertificate, verifyCertificateName } from "../controllers/certificateController.js";
import { certificateVerificationLimiter } from "../middleware/rateLimiters.js";

const router = express.Router();
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("X-Robots-Tag", "noindex, nofollow");
  next();
});
router.get("/:id", getPublicCertificate);
router.post("/:id/verify", certificateVerificationLimiter, verifyCertificateName);

export default router;
