import mongoose from "mongoose";

const certificateSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    recipientName: { type: String, required: true },
    program: { type: String, required: true },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    issueDate: { type: String, required: true },
    duration: { type: String, default: "" },
    internId: String,
    status: { type: String, enum: ["issued", "revoked"], default: "issued" },
    revokedAt: Date,
    revokedBy: String,
  },
  { _id: false },
);

const certificateBatchSchema = new mongoose.Schema({
  fingerprint: { type: String, required: true, unique: true },
  requestIds: { type: [String], required: true },
  certificates: { type: [certificateSchema], required: true },
  issuedAt: { type: Date, required: true },
  issuedBy: { type: String, required: true },
  internshipBatchId: String,
  rosterInternIds: { type: [String], default: undefined },
  rosterName: String,
});

certificateBatchSchema.index({ requestIds: 1 }, { unique: true });
certificateBatchSchema.index({ "certificates.id": 1 }, { unique: true });
certificateBatchSchema.index({ internshipBatchId: 1 });
certificateBatchSchema.index({ rosterInternIds: 1 }, { unique: true, sparse: true });

export default mongoose.model("CertificateBatch", certificateBatchSchema);
