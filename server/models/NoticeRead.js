import mongoose from "mongoose";

const noticeReadSchema = new mongoose.Schema({
  notice: { type: mongoose.Schema.Types.ObjectId, ref: "Notice", required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  readAt: { type: Date, default: Date.now },
});

// A user reads a notice only once
noticeReadSchema.index({ notice: 1, user: 1 }, { unique: true });
noticeReadSchema.index({ user: 1 });

export default mongoose.model("NoticeRead", noticeReadSchema);