import mongoose from "mongoose";

// "This teacher teaches this subject to this class"
const teachingAssignmentSchema = new mongoose.Schema(
  {
    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    classRoom: { type: mongoose.Schema.Types.ObjectId, ref: "ClassRoom", required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
    faculty: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

// Only ONE teacher per subject per class
teachingAssignmentSchema.index({ classRoom: 1, subject: 1 }, { unique: true });

export default mongoose.model("TeachingAssignment", teachingAssignmentSchema);