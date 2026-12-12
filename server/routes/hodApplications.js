import express from "express";
import HodApplication from "../models/HodApplication.js";
import Department from "../models/Department.js";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { assignHod } from "../utils/assignHod.js";

const router = express.Router();
router.use(protect); // every route here needs login

// POST /api/hod-applications  — a teacher applies
router.post("/", allowRoles("faculty"), async (req, res) => {
  const { department, experienceYears, statement } = req.body;

  if (!department || experienceYears === undefined || experienceYears === "" || !statement?.trim()) {
    return res.status(400).json({ message: "Department, experience and statement are required" });
  }
  if (Number(experienceYears) < 0) {
    return res.status(400).json({ message: "Experience can't be negative" });
  }
  if (!(await Department.findById(department))) {
    return res.status(400).json({ message: "Department not found" });
  }
  const pending = await HodApplication.findOne({ applicant: req.user._id, status: "pending" });
  if (pending) {
    return res.status(400).json({ message: "You already have a pending application" });
  }

  const application = await HodApplication.create({
    applicant: req.user._id,
    department,
    experienceYears: Number(experienceYears),
    statement,
  });
  res.status(201).json(application);
});

// GET /api/hod-applications/mine  — a teacher sees their own applications
router.get("/mine", allowRoles("faculty", "hod"), async (req, res) => {
  const apps = await HodApplication.find({ applicant: req.user._id })
    .populate("department", "name code")
    .sort({ createdAt: -1 });
  res.json(apps);
});

// GET /api/hod-applications?status=pending  — admin sees all
router.get("/", allowRoles("admin"), async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const apps = await HodApplication.find(filter)
    .populate("applicant", "name email loginId role")
    .populate({ path: "department", select: "name code hod", populate: { path: "hod", select: "name" } })
    .sort({ createdAt: 1 }); // oldest first
  res.json(apps);
});

// PATCH /api/hod-applications/:id/decision   body: { approve: true | false, remark }
router.patch("/:id/decision", allowRoles("admin"), async (req, res) => {
  const { approve, remark } = req.body;

  const app = await HodApplication.findById(req.params.id);
  if (!app) return res.status(404).json({ message: "Application not found" });
  if (app.status !== "pending") {
    return res.status(400).json({ message: "This application was already decided" });
  }

  if (approve) {
    const user = await User.findById(app.applicant);
    const dept = await Department.findById(app.department);
    if (!user || !dept) {
      return res.status(400).json({ message: "Applicant or department no longer exists" });
    }
    if (!["faculty", "hod"].includes(user.role)) {
      return res.status(400).json({ message: "Applicant is no longer a teacher" });
    }

    await assignHod(user, dept);

    // Close the other pending applications for this department
    await HodApplication.updateMany(
      { _id: { $ne: app._id }, department: app.department, status: "pending" },
      { status: "rejected", adminRemark: "Another applicant was appointed HOD", decidedAt: new Date() }
    );
  }

  app.status = approve ? "approved" : "rejected";
  app.adminRemark = remark || "";
  app.decidedAt = new Date();
  await app.save();

  res.json({ message: approve ? "Approved — the teacher is now HOD" : "Application rejected" });
});

export default router;