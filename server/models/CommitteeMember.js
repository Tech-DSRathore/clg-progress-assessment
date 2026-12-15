import mongoose from "mongoose";

export const MEMBER_ROLES = ["President", "Vice-President", "Secretary", "Treasurer", "Head", "Joint-Head", "Member", "Volunteer"];

// A student's application to / membership in a committee
const committeeMemberSchema = new mongoose.Schema(
  {
    committee: { type: mongoose.Schema.Types.ObjectId, ref: "Committee", required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    statement: { type: String, required: true, trim: true, maxlength: 1000 }, // why I want to join
    status: { type: String, enum: ["pending", "accepted", "rejected"], default: "pending" },
    role: { type: String, enum: MEMBER_ROLES, default: "Member" },
    remark: { type: String, default: "", maxlength: 500 },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

committeeMemberSchema.index({ committee: 1, student: 1 }, { unique: true });
committeeMemberSchema.index({ student: 1, status: 1 });

export default mongoose.model("CommitteeMember", committeeMemberSchema);