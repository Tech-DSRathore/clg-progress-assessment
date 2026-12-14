import mongoose from "mongoose";

// One student's status in one lecture (stored inside the session)
const recordSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    present: { type: Boolean, default: true },
  },
  { _id: false }
);

// One lecture's attendance for one class + subject
const attendanceSessionSchema = new mongoose.Schema(
  {
    classRoom: { type: mongoose.Schema.Types.ObjectId, ref: "ClassRoom", required: true },
    subject: { type: mongoose.Schema.Types.ObjectId, ref: "Subject", required: true },
    takenBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // "2026-12-14"
    lecture: { type: Number, required: true, min: 1, max: 8 },            // 1st..8th lecture of the day
    records: [recordSchema],
  },
  { timestamps: true }
);

// Same class + subject + date + lecture can exist only once
attendanceSessionSchema.index({ classRoom: 1, subject: 1, date: 1, lecture: 1 }, { unique: true });

export default mongoose.model("AttendanceSession", attendanceSessionSchema);