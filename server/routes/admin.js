import express from "express";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Department from "../models/Department.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { generateLoginId } from "../utils/generateLoginId.js";
import SignupCode, { CODE_RANGES } from "../models/SignupCode.js";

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

// ---------------- SELF REGISTRATIONS ----------------

// GET /api/admin/registrations
// Everyone who signed up with a code, in ARRIVAL ORDER (first come, first served)
router.get("/registrations", async (req, res) => {
  const list = await User.find({ selfRegistered: true })
    .sort({ createdAt: 1 }) // oldest first = the front of the queue
    .select("name fatherName motherName phone personalEmail email loginId role createdAt");
  res.json(list);
});

// ---------------- SECRET CODES ----------------

// GET /api/admin/codes?role=student
router.get("/codes", async (req, res) => {
  const filter = {};
  if (req.query.role) filter.role = req.query.role;
  const codes = await SignupCode.find(filter)
    .populate("usedBy", "name loginId")
    .sort({ used: 1, code: 1 }); // unused first, then by number
  res.json(codes);
});

// POST /api/admin/codes   body: { role: "student" | "faculty", count: 20 }
// Creates `count` NEW random codes inside the role's range
router.post("/codes", async (req, res) => {
  const { role, count } = req.body;
  const range = CODE_RANGES[role];
  if (!range) {
    return res.status(400).json({ message: "Role must be student or faculty" });
  }

  const n = Number(count);
  if (!Number.isInteger(n) || n < 1 || n > 200) {
    return res.status(400).json({ message: "Count must be between 1 and 200" });
  }

  const [min, max] = range;

  // HASH SET of codes that already exist in this range → O(1) "is it taken?" checks
  const existing = new Set(
    (await SignupCode.find({ code: { $gte: min, $lte: max } }).select("code")).map((c) => c.code)
  );

  const available = max - min + 1 - existing.size;
  if (n > available) {
    return res.status(400).json({ message: `Only ${available} codes left in this range` });
  }

  // Pick random numbers until we have n new ones (a Set ignores duplicates automatically)
  const fresh = new Set();
  while (fresh.size < n) {
    const c = min + Math.floor(Math.random() * (max - min + 1));
    if (!existing.has(c)) fresh.add(c);
  }

  await SignupCode.insertMany([...fresh].map((code) => ({ code, role })));
  res.status(201).json({
    message: `${n} ${role === "faculty" ? "teacher" : "student"} codes created`,
    codes: [...fresh].sort((a, b) => a - b),
  });
});

// DELETE /api/admin/codes/:id  — cancel an UNUSED code
router.delete("/codes/:id", async (req, res) => {
  const code = await SignupCode.findById(req.params.id);
  if (!code) return res.status(404).json({ message: "Code not found" });
  if (code.used) {
    return res.status(400).json({ message: "This code was already used and can't be deleted" });
  }
  await code.deleteOne();
  res.json({ message: "Code deleted" });
});

export default router;