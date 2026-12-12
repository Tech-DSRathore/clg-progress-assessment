import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    loginId: { type: String, required: true, unique: true, trim: true }, // PID
    email: { type: String, required: true, unique: true, lowercase: true, trim: true }, // college email (@test.com)
    password: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ["admin", "hod", "faculty", "student", "parent"],
      default: "student",
    },
    classRoom: { type: mongoose.Schema.Types.ObjectId, ref: "ClassRoom", default: null }, // students only
    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null },
    admissionYear: { type: Number, default: null }, // students only
    children: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }], // parents only

    // Details the user typed at sign up
    fatherName: { type: String, trim: true },
    motherName: { type: String, trim: true },
    phone: { type: String, trim: true },
    personalEmail: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
    selfRegistered: { type: Boolean, default: false }, // true = signed up with a secret code

    pidSeen: { type: Boolean, default: false }, // has the user seen the welcome popup?
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);