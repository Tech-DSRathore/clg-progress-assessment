import express from "express";
import Assignment from "../models/Assignment.js";
import Submission from "../models/Submission.js";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { upload, saveFile, deleteFile, sendFile } from "../utils/fileStore.js";
import { TEACHERS, teaches, inClass, todayString } from "../utils/access.js";

const router = express.Router();
router.use(protect);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Status of one assignment for one student
function studentStatus(a, sub, today) {
  if (sub?.status === "graded") return "graded";
  if (sub) return sub.late ? "late" : "submitted";
  if (today > a.dueDate) return a.allowLate ? "overdue" : "missed";
  return "pending";
}

// ================= STUDENT =================

// GET /api/assignments/student  — my class's assignments + my submission for each
router.get("/student", allowRoles("student"), async (req, res) => {
  if (!req.user.classRoom) return res.json([]);

  const [assignments, mySubs] = await Promise.all([
    Assignment.find({ classRoom: req.user.classRoom })
      .populate("subject", "code name")
      .populate("createdBy", "name")
      .sort({ dueDate: 1 })
      .lean(),
    Submission.find({ student: req.user._id }).lean(),
  ]);

  // HASH MAP: assignmentId → my submission
  const subMap = new Map(mySubs.map((s) => [String(s.assignment), s]));
  const today = todayString();

  res.json(
    assignments.map((a) => {
      const sub = subMap.get(String(a._id)) || null;
      return { ...a, submission: sub, status: studentStatus(a, sub, today) };
    })
  );
});

// POST /api/assignments/:id/submit   (multipart: file, comment)
router.post("/:id/submit", allowRoles("student"), upload.single("file"), async (req, res) => {
  const a = await Assignment.findById(req.params.id).lean();
  if (!a) return res.status(404).json({ message: "Assignment not found" });
  if (!inClass(req.user, a.classRoom)) return res.status(403).json({ message: "This is not your class" });
  if (!req.file) return res.status(400).json({ message: "Choose a file to submit" });

  const late = todayString() > a.dueDate;
  if (late && !a.allowLate) {
    return res.status(400).json({ message: "The due date has passed and late submissions are closed" });
  }

  const existing = await Submission.findOne({ assignment: a._id, student: req.user._id });
  if (existing?.status === "graded") {
    return res.status(400).json({ message: "This is already graded. You can't resubmit." });
  }

  const file = await saveFile(req.file, req.user._id);
  const comment = (req.body.comment || "").trim();
  try {
    if (existing) {
      const oldFileId = existing.file.fileId;
      existing.file = file;
      existing.comment = comment;
      existing.late = late;
      existing.submittedAt = new Date();
      await existing.save();
      await deleteFile(oldFileId); // old file replaced
    } else {
      await Submission.create({ assignment: a._id, student: req.user._id, file, comment, late });
    }
  } catch (err) {
    await deleteFile(file.fileId);
    throw err;
  }

  res.json({
    message: existing ? "Resubmitted successfully" : late ? "Submitted (marked late)" : "Submitted successfully",
  });
});

// ================= TEACHER =================

// GET /api/assignments?classRoom=&subject=  — list with counts
router.get("/", allowRoles(...TEACHERS), async (req, res) => {
  const { classRoom, subject } = req.query;
  if (!classRoom || !subject) return res.status(400).json({ message: "Choose a class and subject" });
  if (!(await teaches(req.user._id, classRoom, subject))) {
    return res.status(403).json({ message: "You don't teach this subject to this class" });
  }

  const assignments = await Assignment.find({ classRoom, subject }).sort({ dueDate: -1 }).lean();
  const ids = assignments.map((a) => a._id);

  const [studentCount, counts] = await Promise.all([
    User.countDocuments({ role: "student", classRoom }),
    Submission.aggregate([
      { $match: { assignment: { $in: ids } } },
      {
        $group: {
          _id: "$assignment",
          submitted: { $sum: 1 },
          graded: { $sum: { $cond: [{ $eq: ["$status", "graded"] }, 1, 0] } },
        },
      },
    ]),
  ]);

  // HASH MAP: assignmentId → counts
  const countMap = new Map(counts.map((c) => [String(c._id), c]));

  res.json(
    assignments.map((a) => ({
      ...a,
      studentCount,
      submitted: countMap.get(String(a._id))?.submitted || 0,
      graded: countMap.get(String(a._id))?.graded || 0,
    }))
  );
});

// POST /api/assignments   (multipart: classRoom, subject, title, description, dueDate, maxMarks, allowLate, file?)
router.post("/", allowRoles(...TEACHERS), upload.single("file"), async (req, res) => {
  const { classRoom, subject, title, description, dueDate } = req.body;
  const maxMarks = Number(req.body.maxMarks);

  if (!classRoom || !subject) return res.status(400).json({ message: "Choose a class and subject" });
  if (!title?.trim()) return res.status(400).json({ message: "Title is required" });
  if (!DATE_RE.test(dueDate || "")) return res.status(400).json({ message: "Choose a due date" });
  if (dueDate < todayString()) return res.status(400).json({ message: "Due date can't be in the past" });
  if (!Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 100) {
    return res.status(400).json({ message: "Max marks must be a whole number from 1 to 100" });
  }
  if (!(await teaches(req.user._id, classRoom, subject))) {
    return res.status(403).json({ message: "You don't teach this subject to this class" });
  }

  const file = req.file ? await saveFile(req.file, req.user._id) : null;
  try {
    await Assignment.create({
      classRoom, subject, dueDate, maxMarks, file,
      title: title.trim(),
      description: (description || "").trim(),
      allowLate: req.body.allowLate !== "false", // form data sends text
      createdBy: req.user._id,
    });
  } catch (err) {
    if (file) await deleteFile(file.fileId);
    throw err;
  }
  res.status(201).json({ message: "Assignment created" });
});

// GET /api/assignments/:id/file  — the question file (teacher or student of the class)
router.get("/:id/file", async (req, res) => {
  const a = await Assignment.findById(req.params.id).lean();
  if (!a || !a.file) return res.status(404).json({ message: "No file attached" });

  const allowed =
    (req.user.role === "student" && inClass(req.user, a.classRoom)) ||
    (TEACHERS.includes(req.user.role) && (await teaches(req.user._id, a.classRoom, a.subject)));
  if (!allowed) return res.status(403).json({ message: "You can't open this file" });

  sendFile(res, a.file);
});

// GET /api/assignments/:id/submissions  — every student of the class + their submission (or null)
router.get("/:id/submissions", allowRoles(...TEACHERS), async (req, res) => {
  const a = await Assignment.findById(req.params.id).populate("subject", "code name").lean();
  if (!a) return res.status(404).json({ message: "Assignment not found" });
  if (!(await teaches(req.user._id, a.classRoom, a.subject._id))) {
    return res.status(403).json({ message: "This is not your class" });
  }

  const [students, subs] = await Promise.all([
    User.find({ role: "student", classRoom: a.classRoom }).select("name loginId").sort({ loginId: 1 }).lean(),
    Submission.find({ assignment: a._id }).lean(),
  ]);

  // HASH MAP: studentId → submission  (students with no entry = not submitted)
  const subMap = new Map(subs.map((s) => [String(s.student), s]));

  res.json({
    assignment: a,
    rows: students.map((s) => ({ student: s, submission: subMap.get(String(s._id)) || null })),
  });
});

// PATCH /api/assignments/submissions/:subId/grade   body: { marks, feedback }
router.patch("/submissions/:subId/grade", allowRoles(...TEACHERS), async (req, res) => {
  const sub = await Submission.findById(req.params.subId).populate("assignment");
  if (!sub) return res.status(404).json({ message: "Submission not found" });

  const a = sub.assignment;
  if (!(await teaches(req.user._id, a.classRoom, a.subject))) {
    return res.status(403).json({ message: "This is not your class" });
  }

  const marks = Number(req.body.marks);
  if (req.body.marks === "" || !Number.isFinite(marks) || marks < 0 || marks > a.maxMarks) {
    return res.status(400).json({ message: `Marks must be between 0 and ${a.maxMarks}` });
  }

  sub.marks = marks;
  sub.feedback = (req.body.feedback || "").trim();
  sub.status = "graded";
  sub.gradedAt = new Date();
  await sub.save();
  res.json({ message: "Graded" });
});

// GET /api/assignments/submissions/:subId/file  — teacher of the class, or the student who submitted
router.get("/submissions/:subId/file", async (req, res) => {
  const sub = await Submission.findById(req.params.subId).populate("assignment").lean();
  if (!sub) return res.status(404).json({ message: "Submission not found" });

  const isOwner = String(sub.student) === String(req.user._id);
  const isTeacher =
    TEACHERS.includes(req.user.role) &&
    (await teaches(req.user._id, sub.assignment.classRoom, sub.assignment.subject));
  if (!isOwner && !isTeacher) return res.status(403).json({ message: "You can't open this file" });

  sendFile(res, sub.file);
});

// DELETE /api/assignments/:id  — removes the assignment, all submissions and all their files
router.delete("/:id", allowRoles(...TEACHERS), async (req, res) => {
  const a = await Assignment.findById(req.params.id);
  if (!a) return res.status(404).json({ message: "Assignment not found" });
  if (!(await teaches(req.user._id, a.classRoom, a.subject))) {
    return res.status(403).json({ message: "This is not your class" });
  }

  const subs = await Submission.find({ assignment: a._id }).select("file").lean();
  await Promise.all(subs.map((s) => deleteFile(s.file.fileId)));
  await Submission.deleteMany({ assignment: a._id });
  if (a.file) await deleteFile(a.file.fileId);
  await a.deleteOne();

  res.json({ message: `Assignment deleted (with ${subs.length} submission${subs.length === 1 ? "" : "s"})` });
});

export default router;