import mongoose from "mongoose";

// Which numbers belong to which role
// Teacher codes: 1–500   |   Student codes: 1000–9999
export const CODE_RANGES = {
  faculty: [1, 500],
  student: [1000, 9999],
};

const signupCodeSchema = new mongoose.Schema(
  {
    code: { type: Number, required: true, unique: true },
    role: { type: String, enum: ["student", "faculty"], required: true },
    used: { type: Boolean, default: false },
    usedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("SignupCode", signupCodeSchema);