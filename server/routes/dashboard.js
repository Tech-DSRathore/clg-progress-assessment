import express from "express";
import User from "../models/User.js";
import ClassRoom from "../models/ClassRoom.js";
import Department from "../models/Department.js";
import Assessment from "../models/Assessment.js";
import Mark from "../models/Mark.js";
import Assignment from "../models/Assignment.js";
import Submission from "../models/Submission.js";
import TeachingAssignment from "../models/TeachingAssignment.js";
import FacultyTask from "../models/FacultyTask.js";
import HodApplication from "../models/HodApplication.js";
import ReviewRequest from "../models/ReviewRequest.js";
import Committee from "../models/Committee.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { classReports, avg, LIMITS } from "../utils/reports.js";
import { todayString } from "../utils/access.js";

const router = express.Router();
router.use(protect);

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

// ---------- Everything one student's dashboard needs (also used for parents) ----------
async function studentDashboard(student) {
  if (!student.classRoom) {
    return { student: { _id: student._id, name: student.name, loginId: student.loginId }, noClass: true };
  }
  const classRoom = student.classRoom._id || student.classRoom;

  const [[report], cls, upcoming, recentTests, assignments] = await Promise.all([
    classReports([classRoom], student._id),
    ClassRoom.findById(classRoom).select("semester division academicYear").lean(),
    Assessment.find({ classRoom, date: { $gte: startOfToday() } })
      .populate("subject", "code name").sort({ date: 1 }).limit(5).lean(),
    Assessment.find({ classRoom, published: true })
      .populate("subject", "code name").sort({ publishedAt: -1 }).limit(5).lean(),
    Assignment.find({ classRoom, dueDate: { $gte: todayString() } })
      .populate("subject", "code name").sort({ dueDate: 1 }).lean(),
  ]);

  // Recent results with my final marks
  const myMarks = await Mark.find({ student: student._id, assessment: { $in: recentTests.map((t) => t._id) } }).lean();
  const markMap = new Map(myMarks.map((m) => [String(m.assessment), m]));
  const recentResults = recentTests.map((t) => {
    const m = markMap.get(String(t._id));
    return {
      _id: t._id, title: t.title, subject: t.subject, maxMarks: t.maxMarks,
      marks: m && !m.absent && m.marks !== null ? m.marks + (m.grace || 0) : null,
      absent: !!m?.absent,
    };
  });

  // Assignments still to submit
  const submitted = new Set(
    (await Submission.find({ student: student._id, assignment: { $in: assignments.map((a) => a._id) } })
      .select("assignment").lean()).map((s) => String(s.assignment))
  );
  const pendingWork = assignments
    .filter((a) => !submitted.has(String(a._id)))
    .map((a) => ({ _id: a._id, title: a.title, subject: a.subject, dueDate: a.dueDate }));

  return {
    student: { _id: student._id, name: student.name, loginId: student.loginId },
    classRoom: cls,
    limits: LIMITS,
    report: report || null,
    upcomingTests: upcoming.map((t) => ({ _id: t._id, title: t.title, type: t.type, date: t.date, subject: t.subject, maxMarks: t.maxMarks })),
    recentResults,
    pendingWork,
  };
}

// GET /api/dashboard/student
router.get("/student", allowRoles("student"), async (req, res) => {
  res.json(await studentDashboard(req.user));
});

// GET /api/dashboard/parent  → one dashboard per linked child
router.get("/parent", allowRoles("parent"), async (req, res) => {
  const children = await User.find({ _id: { $in: req.user.children || [] }, role: "student" })
    .select("name loginId classRoom").lean();
  const dashboards = await Promise.all(children.map(studentDashboard));
  res.json({ children: dashboards });
});

// GET /api/dashboard/faculty  → stats for every class + subject I teach
router.get("/faculty", allowRoles("faculty", "hod"), async (req, res) => {
  const teaching = await TeachingAssignment.find({ faculty: req.user._id })
    .populate("classRoom", "semester division academicYear")
    .populate("subject", "code name")
    .lean();
  const pairs = teaching.filter((t) => t.classRoom && t.subject);

  // Not teaching anything yet → nothing to count ($or can't be empty in MongoDB)
  if (!pairs.length) {
    const tasks = await FacultyTask.find({ assignedTo: req.user._id, status: { $ne: "done" } }).sort({ dueDate: 1 }).limit(5).lean();
    return res.json({ limits: LIMITS, classes: [], pending: { reeval: 0, toGrade: 0, unpublished: 0, tasks: tasks.length }, tasks });
  }

  const classIds = [...new Set(pairs.map((p) => String(p.classRoom._id)))];

  const testIds = await Assessment.find({
    $or: pairs.map((p) => ({ classRoom: p.classRoom._id, subject: p.subject._id })),
  }).distinct("_id");
  const assignmentIds = await Assignment.find({
    $or: pairs.map((p) => ({ classRoom: p.classRoom._id, subject: p.subject._id })),
  }).distinct("_id");

  const [reports, tasks, pendingReeval, toGrade, unpublished] = await Promise.all([
    classReports(classIds),
    FacultyTask.find({ assignedTo: req.user._id, status: { $ne: "done" } }).sort({ dueDate: 1 }).limit(5).lean(),
    ReviewRequest.countDocuments({ type: "reeval", status: "pending", assessment: { $in: testIds } }),
    Submission.countDocuments({ assignment: { $in: assignmentIds }, status: "submitted" }),
    Assessment.countDocuments({ _id: { $in: testIds }, published: false }),
  ]);

  // Per class + subject: average of that subject only
  const classes = pairs.map((p) => {
    const inClass = reports.filter((r) => String(r.student.classRoom) === String(p.classRoom._id));
    const rows = inClass.map((r) => r.subjects.find((s) => String(s.subject._id) === String(p.subject._id)) || {});
    const lowAttendance = rows.filter((s) => s.attendance !== null && s.attendance !== undefined && s.attendance < LIMITS.attendance).length;
    return {
      _id: p._id,
      classRoom: p.classRoom,
      subject: p.subject,
      students: inClass.length,
      attendance: avg(rows, "attendance"),
      marksPercent: avg(rows, "marksPercent"),
      lowAttendance,
    };
  });

  res.json({
    limits: LIMITS,
    classes,
    pending: { reeval: pendingReeval, toGrade, unpublished, tasks: tasks.length },
    tasks,
  });
});

// GET /api/dashboard/hod  → department overview + batch performance + at-risk students
router.get("/hod", allowRoles("hod"), async (req, res) => {
  const dept = req.user.department;
  if (!dept) return res.json({ noDepartment: true });

  const classes = await ClassRoom.find({ department: dept }).sort({ semester: 1, division: 1 }).lean();
  const classIds = classes.map((c) => c._id);

  const [reports, teachers, pendingGrace, pendingCommittees, openTasks, overdueTasks] = await Promise.all([
    classReports(classIds),
    User.countDocuments({ department: dept, role: { $in: ["faculty", "hod"] } }),
    ReviewRequest.countDocuments({ department: dept, type: "grace", status: "pending" }),
    Committee.countDocuments({ department: dept, status: "pending" }),
    FacultyTask.countDocuments({ department: dept, status: { $ne: "done" } }),
    FacultyTask.countDocuments({ department: dept, status: { $ne: "done" }, dueDate: { $lt: startOfToday() } }),
  ]);

  // Class comparison
  const classStats = classes.map((c) => {
    const rows = reports.filter((r) => String(r.student.classRoom) === String(c._id));
    const withMarks = rows.filter((r) => r.marksPercent !== null);
    return {
      _id: c._id,
      label: `Sem ${c.semester}-${c.division}`,
      academicYear: c.academicYear,
      capacity: c.capacity,
      students: rows.length,
      attendance: avg(rows, "attendance"),
      marksPercent: avg(rows, "marksPercent"),
      passRate: withMarks.length
        ? Math.round((withMarks.filter((r) => r.marksPercent >= LIMITS.pass).length / withMarks.length) * 100)
        : null,
      atRisk: rows.filter((r) => r.atRisk).length,
    };
  });

  // Subject averages across the department: HASH MAP subjectId → rows
  const bySubject = new Map();
  reports.forEach((r) =>
    r.subjects.forEach((s) => {
      const key = String(s.subject._id);
      if (!bySubject.has(key)) bySubject.set(key, { subject: s.subject, rows: [] });
      bySubject.get(key).rows.push(s);
    })
  );
  const subjectStats = [...bySubject.values()]
    .map(({ subject, rows }) => ({
      subject,
      attendance: avg(rows, "attendance"),
      marksPercent: avg(rows, "marksPercent"),
    }))
    .sort((a, b) => String(a.subject.code).localeCompare(String(b.subject.code)));

  // At-risk list: worst first (lowest of attendance / marks)
  const classLabel = new Map(classes.map((c) => [String(c._id), `Sem ${c.semester}-${c.division}`]));
  const atRisk = reports
    .filter((r) => r.atRisk)
    .map((r) => ({ ...r, classLabel: classLabel.get(String(r.student.classRoom)) }))
    .sort((a, b) => Math.min(a.attendance ?? 100, a.marksPercent ?? 100) - Math.min(b.attendance ?? 100, b.marksPercent ?? 100));

  res.json({
    limits: LIMITS,
    totals: {
      classes: classes.length,
      students: reports.length,
      teachers,
      attendance: avg(reports, "attendance"),
      marksPercent: avg(reports, "marksPercent"),
      atRisk: atRisk.length,
    },
    pending: { grace: pendingGrace, committees: pendingCommittees, openTasks, overdueTasks },
    classStats,
    subjectStats,
    atRisk,
  });
});

// GET /api/dashboard/admin  → college-wide counts
router.get("/admin", allowRoles("admin"), async (req, res) => {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [byRole, departments, classes, pendingHod, newThisWeek, unassignedStudents, deptCounts] = await Promise.all([
    User.aggregate([{ $group: { _id: "$role", n: { $sum: 1 } } }]),
    Department.find().populate("hod", "name").sort({ code: 1 }).lean(),
    ClassRoom.countDocuments(),
    HodApplication.countDocuments({ status: "pending" }),
    User.countDocuments({ selfRegistered: true, createdAt: { $gte: weekAgo } }),
    User.countDocuments({ role: "student", classRoom: null }),
    // Students per department (through their class)
    User.aggregate([
      { $match: { role: "student", classRoom: { $ne: null } } },
      { $lookup: { from: "classrooms", localField: "classRoom", foreignField: "_id", as: "cls" } },
      { $unwind: "$cls" },
      { $group: { _id: "$cls.department", n: { $sum: 1 } } },
    ]),
  ]);

  const roles = Object.fromEntries(byRole.map((r) => [r._id, r.n]));
  const deptMap = new Map(deptCounts.map((d) => [String(d._id), d.n]));

  res.json({
    roles: {
      admin: roles.admin || 0,
      hod: roles.hod || 0,
      faculty: roles.faculty || 0,
      student: roles.student || 0,
      parent: roles.parent || 0,
    },
    classes,
    pending: { hodApplications: pendingHod, unassignedStudents },
    newThisWeek,
    departments: departments.map((d) => ({
      _id: d._id,
      code: d.code,
      name: d.name,
      hod: d.hod?.name || null,
      students: deptMap.get(String(d._id)) || 0,
    })),
  });
});

export default router;
