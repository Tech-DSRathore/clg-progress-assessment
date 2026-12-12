import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import SignupCode, { CODE_RANGES } from "../models/SignupCode.js";
import { protect } from "../middleware/auth.js";
import { generateLoginId } from "../utils/generateLoginId.js";
import { makeCollegeEmail } from "../utils/makeCollegeEmail.js";

const router = express.Router();

const makeToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });

const publicUser = (u) => ({
  id: u._id,
  loginId: u.loginId,
  name: u.name,
  email: u.email, // college email
  role: u.role,
  department: u.department,
  admissionYear: u.admissionYear,
  children: u.children,
  fatherName: u.fatherName,
  motherName: u.motherName,
  phone: u.phone,
  personalEmail: u.personalEmail,
  pidSeen: u.pidSeen,
});

// Which roles can log in under each tab
const TYPE_ROLES = {
  student: ["student"],
  teacher: ["faculty", "hod", "admin"],
  parent: ["parent"],
};

// POST /api/auth/register  — sign up with a secret code (students and teachers)
router.post("/register", async (req, res) => {
  const { fullName, fatherName, motherName, phone, personalEmail, password, secretCode } = req.body;

  // 1. All fields filled and valid?
  const fields = [fullName, fatherName, motherName, phone, personalEmail, password, secretCode];
  if (!fields.every((v) => String(v ?? "").trim())) {
    return res.status(400).json({ message: "Please fill in all fields" });
  }
  if (!/^\d{10}$/.test(String(phone).trim())) {
    return res.status(400).json({ message: "Phone number must be 10 digits" });
  }
  if (!/^\S+@\S+\.\S+$/.test(personalEmail.trim())) {
    return res.status(400).json({ message: "Enter a valid email address" });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: "Password must be at least 6 characters" });
  }

  const cleanEmail = personalEmail.trim().toLowerCase();
  if (await User.exists({ personalEmail: cleanEmail })) {
    return res.status(400).json({ message: "An account with this email already exists" });
  }

  // 2. The code's RANGE decides the role: 1–500 = teacher, 1000–9999 = student
  const code = Number(String(secretCode).trim());
  const role = Object.keys(CODE_RANGES).find(
    (r) => code >= CODE_RANGES[r][0] && code <= CODE_RANGES[r][1]
  );
  if (!Number.isInteger(code) || !role) {
    return res.status(400).json({
      message: "Invalid secret code (students: 4 digits 1000–9999, teachers: 1–500)",
    });
  }

  // 3. Claim the code — each number works only ONCE
  //    a) Admin-generated code that's still unused?
  let codeDoc = await SignupCode.findOneAndUpdate(
    { code, used: false },
    { used: true, usedAt: new Date() },
    { new: true }
  );

  //    b) Otherwise, if open mode is on, accept any unused number in the range
  if (!codeDoc) {
    if (process.env.ALLOW_ANY_CODE !== "true") {
      return res.status(400).json({ message: "Invalid or already used secret code" });
    }
    try {
      // The unique index on "code" makes the DATABASE refuse a second use
      codeDoc = await SignupCode.create({ code, role, used: true, usedAt: new Date() });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(400).json({ message: "This secret code has already been used" });
      }
      throw err;
    }
  }

  // 4. Create the account
  try {
    const year = new Date().getFullYear();

    const user = await User.create({
      name: fullName.trim(),
      fatherName: fatherName.trim(),
      motherName: motherName.trim(),
      phone: String(phone).trim(),
      personalEmail: cleanEmail,
      email: await makeCollegeEmail(cleanEmail),  // student1@test.com
      loginId: await generateLoginId(role, year), // next PID, first come first served
      password: await bcrypt.hash(password, 10),
      role,
      admissionYear: role === "student" ? year : null,
      selfRegistered: true,
    });

    codeDoc.usedBy = user._id;
    await codeDoc.save();

    // Log them in straight away
    res.status(201).json({ token: makeToken(user._id), user: publicUser(user) });
  } catch (err) {
    // Something failed: free the code again so it isn't wasted
    await SignupCode.updateOne({ _id: codeDoc._id }, { used: false, usedAt: null, usedBy: null });
    throw err;
  }
});

// POST /api/auth/login   body: { userType, method: "id" | "email", identifier, password }
router.post("/login", async (req, res) => {
  const { userType, method, identifier, password } = req.body;

  const allowedRoles = TYPE_ROLES[userType];
  if (!allowedRoles) {
    return res.status(400).json({ message: "Choose Student, Teacher or Parent" });
  }
  if (!identifier || !password) {
    return res.status(400).json({ message: "Please enter your PID/college email and password" });
  }

  // Email login uses the COLLEGE email only
  const query =
    method === "email"
      ? { email: identifier.trim().toLowerCase() }
      : { loginId: identifier.trim() };

  const user = await User.findOne(query).select("+password");
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({
      message: method === "email" ? "Wrong college email or password" : "Wrong PID or password",
    });
  }

  if (!allowedRoles.includes(user.role)) {
    return res.status(403).json({
      message: `This is not a ${userType} account. Please choose the correct login type.`,
    });
  }

  await user.populate([
    { path: "department", select: "name code" },
    { path: "children", select: "name loginId" },
  ]);

  res.json({ token: makeToken(user._id), user: publicUser(user) });
});

// GET /api/auth/me  — full profile of the logged-in user
router.get("/me", protect, async (req, res) => {
  const user = await User.findById(req.user._id)
    .populate("department", "name code")
    .populate("children", "name loginId");
  res.json({ user: publicUser(user) });
});

// PATCH /api/auth/pid-seen  — user closed the welcome popup
router.patch("/pid-seen", protect, async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { pidSeen: true });
  res.json({ message: "OK" });
});

// PATCH /api/auth/change-password   body: { currentPassword, newPassword }
router.patch("/change-password", protect, async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ message: "Enter your current and new password" });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ message: "New password must be at least 6 characters" });
  }
  if (currentPassword === newPassword) {
    return res.status(400).json({ message: "New password must be different from the current one" });
  }

  // Load the user WITH the password (it's hidden by default)
  const user = await User.findById(req.user._id).select("+password");
  if (!(await bcrypt.compare(currentPassword, user.password))) {
    return res.status(400).json({ message: "Current password is wrong" });
  }

  user.password = await bcrypt.hash(newPassword, 10);
  await user.save();
  res.json({ message: "Password changed successfully" });
});

export default router;