import mongoose from "mongoose";
import fileSchema from "./fileSchema.js";

const assignmentSchema = new mongoose.Schema(
  {
    classRoom: { type: mongoose.Schema.Types.ObjectId, ref: "ClassRoom", required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, default: "", maxlength: 2000 },
    dueDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // last day to submit
    maxMarks: { type: Number, required: true, min: 1, max: 100 },
    allowLate: { type: Boolean, default: true },
    file: { type: fileSchema, default: null },    // optional question paper
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

assignmentSchema.index({ classRoom: 1, subject: 1, dueDate: -1 });

export default mongoose.model("Assignment", assignmentSchema);