import express from "express";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Department from "../models/Department.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { generateLoginId } from "../utils/generateLoginId.js";

const router = express.Router();
const ROLES = ["admin", "hod", "faculty", "student", "parent"];
const CREATABLE = ["student", "faculty", "parent", "admin"]; // HOD is set later

// Every route in this file: logged in AND admin
router.use(protect, allowRoles("admin"));

// GET /api/admin/users?role=faculty&search=dhruv
router.get("/users", async (req, res) => {
  const { role, search } = req.query;
  const filter = {};
  if (role) filter.role = role;
  if (search) {
    const safe = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: safe, $options: "i" } },
      { email: { $regex: safe, $options: "i" } },
      { loginId: { $regex: safe, $options: "i" } },
    ];
  }
  const users = await User.find(filter).populate("department", "name code").sort({ createdAt: -1 });
  res.json(users);
});

// POST /api/admin/users  — admin creates an account; PID is generated automatically
router.post("/users", async (req, res) => {
  const { name, email, password, role, department, childIds, admissionYear } = req.body;

  if (!name || !email || !password || !role) {
    return res.status(400).json({ message: "Name, email, password and role are required" });
  }
  if (!CREATABLE.includes(role)) {
    return res.status(400).json({ message: "Create the account as faculty first, then make them HOD" });
  }
  if (role === "student" && !department) {
    return res.status(400).json({ message: "Select a department for the student" });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: "Password must be at least 6 characters" });
  }

  const year = Number(admissionYear) || new Date().getFullYear();
  if (role === "student" && (year < 2000 || year > new Date().getFullYear() + 1)) {
    return res.status(400).json({ message: "Enter a valid admission year" });
  }

  if (await User.findOne({ email: email.trim().toLowerCase() })) {
    return res.status(400).json({ message: "This email is already in use" });
  }

  // Parents: link to children by their student PID
  let children = [];
  if (role === "parent") {
    const ids = [...new Set((childIds || []).map((s) => s.trim()).filter(Boolean))];
    if (ids.length === 0) {
      return res.status(400).json({ message: "Enter at least one child's PID" });
    }
    const kids = await User.find({ loginId: { $in: ids }, role: "student" });
    if (kids.length !== ids.length) {
      const found = kids.map((k) => k.loginId);
      const missing = ids.filter((id) => !found.includes(id));
      return res.status(400).json({ message: `Student not found: ${missing.join(", ")}` });
    }
    children = kids.map((k) => k._id);
  }

  const user = await User.create({
    name,
    email,
    loginId: await generateLoginId(role, year),
    password: await bcrypt.hash(password, 10),
    role,
    department: department || null,
    admissionYear: role === "student" ? year : null,
    children,
  });

  res.status(201).json({ message: `${role} account created`, loginId: user.loginId });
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

  let dept = null;
  if (newRole === "hod") {
    if (!newDept) {
      return res.status(400).json({ message: "A HOD must belong to a department" });
    }
    dept = await Department.findById(newDept);
    if (!dept) return res.status(400).json({ message: "Department not found" });
  }

  await Department.updateMany(
    { hod: user._id, _id: { $ne: newRole === "hod" ? dept._id : null } },
    { hod: null }
  );

  if (dept) {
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