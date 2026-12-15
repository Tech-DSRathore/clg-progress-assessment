import mongoose from "mongoose";
import fileSchema from "./fileSchema.js";

export const CATEGORIES = ["general", "exam", "event", "holiday", "urgent"];
export const AUDIENCES = ["everyone", "students", "staff"];

const noticeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    body: { type: String, required: true, trim: true, maxlength: 5000 },
    category: { type: String, enum: CATEGORIES, default: "general" },
    scope: { type: String, enum: ["college", "department", "class"], required: true },
    audience: { type: String, enum: AUDIENCES, default: "everyone" },
    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null }, // department + class notices
    classRoom: { type: mongoose.Schema.Types.ObjectId, ref: "ClassRoom", default: null },   // class notices
    pinned: { type: Boolean, default: false },
    expiresOn: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ }, // hide after this day
    file: { type: fileSchema, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

noticeSchema.index({ scope: 1, department: 1, classRoom: 1, createdAt: -1 });

export default mongoose.model("Notice", noticeSchema);