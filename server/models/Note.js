import mongoose from "mongoose";
import fileSchema from "./fileSchema.js";

const noteSchema = new mongoose.Schema(
  {
    classRoom: { type: mongoose.Schema.Types.ObjectId, ref: "ClassRoom", required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
    module: { type: String, default: "" },          // e.g. "Module 2" (optional)
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, default: "", maxlength: 1000 },
    file: { type: fileSchema, required: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

noteSchema.index({ classRoom: 1, subject: 1, createdAt: -1 });

export default mongoose.model("Note", noteSchema);