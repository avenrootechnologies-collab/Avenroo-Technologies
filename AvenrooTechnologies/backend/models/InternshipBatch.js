import mongoose from "mongoose";

const internSchema = new mongoose.Schema({
  id: { type: String, required: true },
  recipientName: { type: String, required: true },
  program: { type: String, required: true },
  startDate: { type: String, required: true },
  endDate: { type: String, required: true },
  duration: { type: String, default: "" },
}, { _id: false });

const internshipBatchSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  name: { type: String, required: true },
  interns: { type: [internSchema], default: [] },
  revision: { type: Number, default: 0 },
  createdAt: { type: Date, required: true },
});

export default mongoose.model("InternshipBatch", internshipBatchSchema);
