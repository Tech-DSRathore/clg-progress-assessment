import mongoose from "mongoose";

// One test / exam for one class + subject
const assessmentSchema = new mongoose.Schema(
  {
    classRoom: { type: mongoose.Schema.Types.ObjectId, ref: "ClassRoom", required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
    module: { type: String, default: "", trim: true }, // module title (optional)
    type: { type: String, enum: ["mini_test", "unit_test", "practical"], required: true },
    title: { type: String, required: true, trim: true },
    date: { type: Date, required: true },
    maxMarks: { type: Number, required: true, min: 1, max: 200 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    published: { type: Boolean, default: false }, // students see marks only when true
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("Assessment", assessmentSchema);