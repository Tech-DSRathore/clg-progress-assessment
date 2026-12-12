import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

const makeToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });

const publicUser = (u) => ({
  id: u._id,
  loginId: u.loginId,
  name: u.name,
  email: u.email,
  role: u.role,
  department: u.department,
  admissionYear: u.admissionYear,
  children: u.children,
});

// Which roles can log in under each tab
const TYPE_ROLES = {
  student: ["student"],
  teacher: ["faculty", "hod", "admin"],
  parent: ["parent"],
};

// POST /api/auth/login   body: { userType, method: "id" | "email", identifier, password }
router.post("/login", async (req, res) => {
  const { userType, method, identifier, password } = req.body;

  const allowedRoles = TYPE_ROLES[userType];
  if (!allowedRoles) {
    return res.status(400).json({ message: "Choose Student, Teacher or Parent" });
  }
  if (!identifier || !password) {
    return res.status(400).json({ message: "Please enter your PID/email and password" });
  }

  const query =
    method === "email"
      ? { email: identifier.trim().toLowerCase() }
      : { loginId: identifier.trim() };

  const user = await User.findOne(query).select("+password");
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({
      message: method === "email" ? "Wrong email or password" : "Wrong PID or password",
    });
  }

  if (!allowedRoles.includes(user.role)) {
    return res.status(403).json({
      message: `This is not a ${userType} account. Please choose the correct login type.`,
    });
  }

  res.json({ token: makeToken(user._id), user: publicUser(user) });
});

// GET /api/auth/me  — full profile of the logged-in user
router.get("/me", protect, async (req, res) => {
  const user = await User.findById(req.user._id)
    .populate("department", "name code")
    .populate("children", "name loginId");
  res.json({ user: publicUser(user) });
});

export default router;