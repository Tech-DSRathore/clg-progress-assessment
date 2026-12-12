import express from "express";
import User from "../models/User.js";
import Department from "../models/Department.js";
import { protect, allowRoles } from "../middleware/auth.js";

const router = express.Router();
const ROLES = ["admin", "hod", "faculty", "student"];

// Every route in this file: must be logged in AND be admin
router.use(protect, allowRoles("admin"));

// GET /api/admin/users?role=faculty&search=dhruv
router.get("/users", async (req, res) => {
  const { role, search } = req.query;
  const filter = {};
  if (role) filter.role = role;
  if (search) {
    const safe = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); // treat as plain text
    filter.$or = [
      { name: { $regex: safe, $options: "i" } },
      { email: { $regex: safe, $options: "i" } },
    ];
  }
  const users = await User.find(filter).populate("department", "name code").sort({ createdAt: -1 });
  res.json(users);
});

// PATCH /api/admin/users/:id   body: { role, department }
router.patch("/users/:id", async (req, res) => {
  const { role, department } = req.body;

  if (role && !ROLES.includes(role)) {
    return res.status(400).json({ message: "Invalid role" });
  }

  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: "User not found" });

  if (user._id.equals(req.user._id) && role && role !== "admin") {
    return res.status(400).json({ message: "You cannot remove your own admin role" });
  }

  const newRole = role || user.role;
  const newDept = department === undefined ? user.department : department || null;

  // HOD rules: must have a department; one HOD per department
  let dept = null;
  if (newRole === "hod") {
    if (!newDept) {
      return res.status(400).json({ message: "A HOD must belong to a department" });
    }
    dept = await Department.findById(newDept);
    if (!dept) return res.status(400).json({ message: "Department not found" });
  }

  // If this user was HOD of some department and no longer is, free that seat
  await Department.updateMany(
    { hod: user._id, _id: { $ne: newRole === "hod" ? dept._id : null } },
    { hod: null }
  );

  if (dept) {
    // The previous HOD of this department becomes faculty
    if (dept.hod && !dept.hod.equals(user._id)) {
      await User.findByIdAndUpdate(dept.hod, { role: "faculty" });
    }
    dept.hod = user._id;
    await dept.save();
  }

  user.role = newRole;
  user.department = newDept;
  await user.save();

  const updated = await User.findById(user._id).populate("department", "name code");
  res.json(updated);
});

export default router;