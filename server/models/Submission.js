import mongoose from "mongoose";
import fileSchema from "./fileSchema.js";

const submissionSchema = new mongoose.Schema(
  {
    assignment: { type: mongoose.Schema.Types.ObjectId, ref: "Assignment", required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    file: { type: fileSchema, required: true },
    comment: { type: String, default: "", maxlength: 500 },  // student's note to teacher
    submittedAt: { type: Date, default: Date.now },
    late: { type: Boolean, default: false },
    status: { type: String, enum: ["submitted", "graded"], default: "submitted" },
    marks: { type: Number, default: null },
    feedback: { type: String, default: "", maxlength: 1000 },
    gradedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// One submission per student per assignment (resubmit = replace)
submissionSchema.index({ assignment: 1, student: 1 }, { unique: true });

export default mongoose.model("Submission", submissionSchema);