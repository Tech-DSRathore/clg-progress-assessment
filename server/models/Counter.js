import mongoose from "mongoose";

// Keeps a running number for each PID series:
// "staff" → 3, "parent" → 1, "student-24" → 17
const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

export default mongoose.model("Counter", counterSchema);