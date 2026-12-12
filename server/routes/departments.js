import express from "express";
import Department from "../models/Department.js";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";

const router = express.Router();

// GET /api/departments  — any logged-in user can see the list
router.get("/", protect, async (req, res) => {
  const departments = await Department.find().populate("hod", "name email").sort("name");
  res.json(departments);
});

// POST /api/departments  — admin adds a department
router.post("/", protect, allowRoles("admin"), async (req, res) => {
  const { name, code } = req.body;
  if (!name || !code) {
    return res.status(400).json({ message: "Name and code are required" });
  }
  const department = await Department.create({ name, code });
  res.status(201).json(department);
});

// DELETE /api/departments/:id  — admin deletes (only if nobody is in it)
router.delete("/:id", protect, allowRoles("admin"), async (req, res) => {
  const count = await User.countDocuments({ department: req.params.id });
  if (count > 0) {
    return res.status(400).json({ message: `Cannot delete: ${count} user(s) are in this department` });
  }
  const department = await Department.findByIdAndDelete(req.params.id);
  if (!department) return res.status(404).json({ message: "Department not found" });
  res.json({ message: "Department deleted" });
});

export default router;