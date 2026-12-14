import mongoose from "mongoose";

// One student's result in one test
const markSchema = new mongoose.Schema(
  {
    assessment: { type: mongoose.Schema.Types.ObjectId, ref: "Assessment", required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    marks: { type: Number, default: null, min: 0 }, // null = not entered yet
    absent: { type: Boolean, default: false },
    remarks: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

// One mark per student per test
markSchema.index({ assessment: 1, student: 1 }, { unique: true });

export default mongoose.model("Mark", markSchema);