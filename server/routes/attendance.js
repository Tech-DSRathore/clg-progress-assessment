import express from "express";
import AttendanceSession from "../models/AttendanceSession.js";
import TeachingAssignment from "../models/TeachingAssignment.js";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";

const router = express.Router();
router.use(protect);

const TEACHERS = ["faculty", "hod"];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Today as "YYYY-MM-DD" in local time
function todayString() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// Students of a class, sorted by PID
const classStudents = (classRoom) =>
  User.find({ role: "student", classRoom }).select("name loginId").sort({ loginId: 1 }).lean();

// Only the teacher assigned to this class + subject may continue
async function checkTeaches(req, res, classRoom, subject) {
  if (!classRoom || !subject) {
    res.status(400).json({ message: "Choose a class and subject" });
    return false;
  }
  const ok = await TeachingAssignment.exists({ classRoom, subject, faculty: req.user._id });
  if (!ok) {
    res.status(403).json({ message: "You don't teach this subject to this class" });
    return false;
  }
  return true;
}

// ================= STUDENT =================

// GET /api/attendance/student  — my attendance per subject + recent absences
router.get("/student", allowRoles("student"), async (req, res) => {
  if (!req.user.classRoom) return res.json({ subjects: [], recentAbsences: [] });

  const sessions = await AttendanceSession.find({ classRoom: req.user.classRoom })
    .populate("subject", "code name")
    .sort({ date: -1, lecture: -1 }) // newest first
    .lean();

  const me = String(req.user._id);
  const bySubject = new Map(); // HASH MAP: subjectId → { subject, total, attended }
  const recentAbsences = [];

  for (const s of sessions) {
    const rec = s.records.find((r) => String(r.student) === me);
    if (!rec) continue; // I joined the class after this lecture

    const key = String(s.subject?._id);
    if (!bySubject.has(key)) bySubject.set(key, { subject: s.subject, total: 0, attended: 0 });
    const entry = bySubject.get(key);

    entry.total++;
    if (rec.present) entry.attended++;
    else if (recentAbsences.length < 10) {
      recentAbsences.push({ date: s.date, lecture: s.lecture, subject: s.subject });
    }
  }

  res.json({ subjects: [...bySubject.values()], recentAbsences });
});

// ================= TEACHER =================

// GET /api/attendance/sheet?classRoom=&subject=&date=&lecture=
// The class list for one lecture (with saved values if it was already taken)
router.get("/sheet", allowRoles(...TEACHERS), async (req, res) => {
  const { classRoom, subject, date, lecture } = req.query;
  if (!(await checkTeaches(req, res, classRoom, subject))) return;
  if (!DATE_RE.test(date || "") || !lecture) {
    return res.status(400).json({ message: "Choose a date and lecture" });
  }

  const students = await classStudents(classRoom);
  const session = await AttendanceSession.findOne({
    classRoom, subject, date, lecture: Number(lecture),
  }).lean();

  // HASH MAP: studentId → present (true/false)
  const saved = new Map((session?.records || []).map((r) => [String(r.student), r.present]));

  res.json({
    exists: !!session, // already taken before?
    rows: students.map((s) => ({
      student: s,
      present: saved.has(String(s._id)) ? saved.get(String(s._id)) : true, // default: present
    })),
  });
});

// PUT /api/attendance/sheet   body: { classRoom, subject, date, lecture, records: [{ student, present }] }
router.put("/sheet", allowRoles(...TEACHERS), async (req, res) => {
  const { classRoom, subject, date, lecture, records } = req.body;
  if (!(await checkTeaches(req, res, classRoom, subject))) return;

  if (!DATE_RE.test(date || "")) {
    return res.status(400).json({ message: "Invalid date" });
  }
  if (date > todayString()) {
    return res.status(400).json({ message: "You can't take attendance for a future date" });
  }
  const lec = Number(lecture);
  if (!Number.isInteger(lec) || lec < 1 || lec > 8) {
    return res.status(400).json({ message: "Lecture must be between 1 and 8" });
  }

  const students = await classStudents(classRoom);
  const inClass = new Set(students.map((s) => String(s._id))); // HASH SET

  // What the teacher sent, only for students really in the class
  const given = new Map(
    (Array.isArray(records) ? records : [])
      .filter((r) => inClass.has(String(r.student)))
      .map((r) => [String(r.student), !!r.present])
  );

  // Every student of the class gets a record
  const clean = students.map((s) => ({
    student: s._id,
    present: given.has(String(s._id)) ? given.get(String(s._id)) : true,
  }));

  // Create the lecture, or update it if it was already taken
  await AttendanceSession.findOneAndUpdate(
    { classRoom, subject, date, lecture: lec },
    { $set: { records: clean, takenBy: req.user._id } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  const present = clean.filter((r) => r.present).length;
  res.json({ message: `Attendance saved: ${present} present, ${clean.length - present} absent` });
});

// GET /api/attendance/sessions?classRoom=&subject=  — history of lectures
router.get("/sessions", allowRoles(...TEACHERS), async (req, res) => {
  const { classRoom, subject } = req.query;
  if (!(await checkTeaches(req, res, classRoom, subject))) return;

  const sessions = await AttendanceSession.find({ classRoom, subject })
    .sort({ date: -1, lecture: -1 })
    .lean();

  res.json(
    sessions.map((s) => ({
      _id: s._id,
      date: s.date,
      lecture: s.lecture,
      total: s.records.length,
      present: s.records.filter((r) => r.present).length,
    }))
  );
});

// GET /api/attendance/report?classRoom=&subject=  — attendance % of every student
router.get("/report", allowRoles(...TEACHERS), async (req, res) => {
  const { classRoom, subject } = req.query;
  if (!(await checkTeaches(req, res, classRoom, subject))) return;

  const [students, sessions] = await Promise.all([
    classStudents(classRoom),
    AttendanceSession.find({ classRoom, subject }).lean(),
  ]);

  // HASH MAP: studentId → { total, attended }, filled in ONE pass over all lectures
  const stats = new Map(students.map((s) => [String(s._id), { total: 0, attended: 0 }]));
  for (const session of sessions) {
    for (const r of session.records) {
      const st = stats.get(String(r.student)); // O(1)
      if (!st) continue; // student who left the class
      st.total++;
      if (r.present) st.attended++;
    }
  }

  res.json({
    totalLectures: sessions.length,
    rows: students.map((s) => {
      const st = stats.get(String(s._id));
      return {
        student: s,
        total: st.total,
        attended: st.attended,
        percent: st.total ? Math.round((st.attended / st.total) * 100) : null,
      };
    }),
  });
});

// DELETE /api/attendance/sessions/:id  — remove a wrongly taken lecture
router.delete("/sessions/:id", allowRoles(...TEACHERS), async (req, res) => {
  const session = await AttendanceSession.findById(req.params.id);
  if (!session) return res.status(404).json({ message: "Lecture not found" });

  const teaches = await TeachingAssignment.exists({
    classRoom: session.classRoom,
    subject: session.subject,
    faculty: req.user._id,
  });
  if (!teaches) return res.status(403).json({ message: "This is not your class" });

  await session.deleteOne();
  res.json({ message: "Attendance for this lecture deleted" });
});

export default router;