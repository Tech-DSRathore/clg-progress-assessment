import mongoose from "mongoose";

// A student's re-evaluation or grace request for one published test
const reviewRequestSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["reeval", "grace"], required: true },
    assessment: { type: mongoose.Schema.Types.ObjectId, ref: "Assessment", required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    classRoom: { type: mongoose.Schema.Types.ObjectId, ref: "ClassRoom", required: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    reason: { type: String, required: true, trim: true, maxlength: 1000 },

    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
    marksAtRequest: { type: Number, required: true }, // snapshot when student asked
    requestedGrace: { type: Number, default: 0 },      // grace only

    // Decision
    newMarks: { type: Number, default: null },  // re-eval only
    graceGiven: { type: Number, default: 0 },   // grace only
    remark: { type: String, default: "", maxlength: 1000 },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// One request of each type per student per test
reviewRequestSchema.index({ assessment: 1, student: 1, type: 1 }, { unique: true });
reviewRequestSchema.index({ department: 1, type: 1, status: 1 });

export default mongoose.model("ReviewRequest", reviewRequestSchema);