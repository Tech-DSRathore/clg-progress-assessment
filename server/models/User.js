import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    loginId: { type: String, required: true, unique: true, trim: true }, // PID, e.g. 240001
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ["admin", "hod", "faculty", "student", "parent"],
      default: "student",
    },
    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null },
    admissionYear: { type: Number, default: null }, // students only
    children: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }], // parents only
    pidSeen: { type: Boolean, default: false }, // has the user seen the welcome popup?
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);