import mongoose from "mongoose";

const classRoomSchema = new mongoose.Schema(
  {
    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    semester: { type: Number, required: true, min: 1, max: 8 },
    division: { type: String, required: true, uppercase: true, trim: true }, // A, B, C...
    academicYear: { type: String, required: true, trim: true },              // e.g. 2026-27
    capacity: { type: Number, required: true, min: 1, max: 200 },
  },
  { timestamps: true }
);

// The same department can't have two "Sem 5 Div A 2026-27" classes
classRoomSchema.index({ department: 1, semester: 1, division: 1, academicYear: 1 }, { unique: true });

export default mongoose.model("ClassRoom", classRoomSchema);