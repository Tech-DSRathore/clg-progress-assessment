import express from "express";
import TeachingAssignment from "../models/TeachingAssignment.js";
import ClassRoom from "../models/ClassRoom.js";
import Subject from "../models/Subject.js";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";

const router = express.Router();
router.use(protect);

// GET /api/teaching/teachers  — teachers the HOD can assign
// (teachers of this department + new teachers who don't have a department yet)
router.get("/teachers", allowRoles("hod"), async (req, res) => {
  const teachers = await User.find({
    role: { $in: ["faculty", "hod"] },
    $or: [{ department: req.user.department }, { department: null }],
  })
    .select("name loginId email role department")
    .sort({ name: 1 });
  res.json(teachers);
});

// GET /api/teaching  — HOD: whole department · teacher: only their own classes
router.get("/", allowRoles("hod", "faculty", "admin"), async (req, res) => {
  let filter = {};
  if (req.user.role === "hod") filter = { department: req.user.department };
  if (req.user.role === "faculty") filter = { faculty: req.user._id };

  const list = await TeachingAssignment.find(filter)
    .populate("classRoom", "semester division academicYear")
    .populate("subject", "code name semester")
    .populate("faculty", "name loginId")
    .lean();

  // Sort by semester → division → subject code
  list.sort(
    (a, b) =>
      (a.classRoom?.semester || 0) - (b.classRoom?.semester || 0) ||
      String(a.classRoom?.division).localeCompare(String(b.classRoom?.division)) ||
      String(a.subject?.code).localeCompare(String(b.subject?.code))
  );
  res.json(list);
});

// POST /api/teaching   body: { classRoom, subject, faculty }
// Creates the assignment, or REPLACES the teacher if this subject+class already has one
router.post("/", allowRoles("hod"), async (req, res) => {
  const { classRoom, subject, faculty } = req.body;
  if (!classRoom || !subject || !faculty) {
    return res.status(400).json({ message: "Choose a class, a subject and a teacher" });
  }

  const dept = req.user.department;
  const [cls, sub, teacher] = await Promise.all([
    ClassRoom.findById(classRoom),
    Subject.findById(subject),
    User.findById(faculty),
  ]);

  if (!cls || !cls.department.equals(dept)) {
    return res.status(400).json({ message: "Class not found in your department" });
  }
  if (!sub || !sub.department.equals(dept)) {
    return res.status(400).json({ message: "Subject not found in your department" });
  }
  if (sub.semester !== cls.semester) {
    return res.status(400).json({
      message: `${sub.code} is a Semester ${sub.semester} subject, but this class is Semester ${cls.semester}`,
    });
  }
  if (!teacher || !["faculty", "hod"].includes(teacher.role)) {
    return res.status(400).json({ message: "Teacher not found" });
  }
  if (teacher.department && !teacher.department.equals(dept)) {
    return res.status(400).json({ message: "This teacher belongs to another department" });
  }

  // A new teacher without a department joins this one
  if (!teacher.department) {
    teacher.department = dept;
    await teacher.save();
  }

  // upsert = update if it exists, create if it doesn't
  await TeachingAssignment.findOneAndUpdate(
    { classRoom: cls._id, subject: sub._id },
    { department: dept, faculty: teacher._id },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  res.status(201).json({
    message: `${teacher.name} will teach ${sub.code} to Sem ${cls.semester} - ${cls.division}`,
  });
});

// DELETE /api/teaching/:id
router.delete("/:id", allowRoles("hod"), async (req, res) => {
  const a = await TeachingAssignment.findById(req.params.id);
  if (!a) return res.status(404).json({ message: "Assignment not found" });
  if (!a.department.equals(req.user.department)) {
    return res.status(403).json({ message: "Not your department" });
  }
  await a.deleteOne();
  res.json({ message: "Assignment removed" });
});

export default router;