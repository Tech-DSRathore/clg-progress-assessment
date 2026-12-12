import mongoose from "mongoose";

// A module lives INSIDE its subject (embedded list)
const moduleSchema = new mongoose.Schema({
  number: { type: Number, required: true },              // 1, 2, 3...
  title: { type: String, required: true, trim: true },
  description: { type: String, default: "", trim: true },
});

const subjectSchema = new mongoose.Schema(
  {
    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    semester: { type: Number, required: true, min: 1, max: 8 },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true }, // CSC501
    name: { type: String, required: true, trim: true },
    credits: { type: Number, default: 3, min: 0, max: 10 },
    modules: [moduleSchema],
  },
  { timestamps: true }
);

export default mongoose.model("Subject", subjectSchema);