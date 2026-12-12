import mongoose from "mongoose";

const hodApplicationSchema = new mongoose.Schema(
  {
    applicant: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    experienceYears: { type: Number, required: true, min: 0 },
    statement: { type: String, required: true, trim: true }, // work done, why they fit
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
    adminRemark: { type: String, default: "" },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("HodApplication", hodApplicationSchema);