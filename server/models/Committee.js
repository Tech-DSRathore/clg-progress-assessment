import mongoose from "mongoose";

const committeeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    coordinator: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, // teacher in charge
    maxMembers: { type: Number, default: 30, min: 5, max: 200 },
    open: { type: Boolean, default: true }, // accepting applications?

    // HOD approval
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
    hodRemark: { type: String, default: "", maxlength: 1000 },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Same name can't be used twice in one department
committeeSchema.index({ department: 1, name: 1 }, { unique: true, collation: { locale: "en", strength: 2 } });

export default mongoose.model("Committee", committeeSchema);