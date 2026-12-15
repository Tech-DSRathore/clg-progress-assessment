import express from "express";
import Assessment from "../models/Assessment.js";
import Mark from "../models/Mark.js";
import TeachingAssignment from "../models/TeachingAssignment.js";
import Subject from "../models/Subject.js";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";

const router = express.Router();
router.use(protect);

const TYPES = ["mini_test", "unit_test", "practical"];
const TEACHERS = ["faculty", "hod"]; // HODs teach too

// "Has marks or is marked absent"
const ENTERED = { $or: [{ marks: { $ne: null } }, { absent: true }] };

// Loads a test and checks the logged-in teacher created it
async function findMyTest(req, res) {
  const test = await Assessment.findById(req.params.id);
  if (!test) {
    res.status(404).json({ message: "Test not found" });
    return null;
  }
  if (!test.createdBy.equals(req.user._id)) {
    res.status(403).json({ message: "You can only manage tests you created" });
    return null;
  }
  return test;
}

// ================= STUDENT =================

// GET /api/assessments/student  — tests of my class; marks only if published
router.get("/student", allowRoles("student"), async (req, res) => {
  if (!req.user.classRoom) return res.json([]); // not in a class yet

  const tests = await Assessment.find({ classRoom: req.user.classRoom })
    .populate("subject", "code name")
    .sort({ date: -1 })
    .lean();

  const publishedIds = tests.filter((t) => t.published).map((t) => t._id);
  const myMarks = await Mark.find({ student: req.user._id, assessment: { $in: publishedIds } }).lean();

  // HASH MAP: testId → my mark (O(1) lookup per test)
  const markMap = new Map(myMarks.map((m) => [String(m.assessment), m]));

  res.json(
    tests.map((t) => {
      const m = t.published ? markMap.get(String(t._id)) : null;
      return {
        _id: t._id,
        title: t.title,
        type: t.type,
        module: t.module,
        date: t.date,
        maxMarks: t.maxMarks,
        subject: t.subject,
        published: t.published,
     // marks = final marks (original + grace), so My Tests and its Pass/Fail use the final score
        result: m? { marks: m.marks === null ? null : m.marks + (m.grace || 0), grace: m.grace || 0, absent: m.absent, remarks: m.remarks }: null,
      };
    })
  );
});

// ================= TEACHER =================

// GET /api/assessments/teaching  — the classes + subjects I teach (for the create form)
router.get("/teaching", allowRoles(...TEACHERS), async (req, res) => {
  const list = await TeachingAssignment.find({ faculty: req.user._id })
    .populate("classRoom", "semester division academicYear")
    .populate("subject", "code name semester modules");
  res.json(list.filter((a) => a.classRoom && a.subject)); // skip deleted ones
});

// GET /api/assessments  — tests I created, with "marks entered" count
router.get("/", allowRoles(...TEACHERS), async (req, res) => {
  const tests = await Assessment.find({ createdBy: req.user._id })
    .populate("classRoom", "semester division academicYear")
    .populate("subject", "code name")
    .sort({ date: -1 })
    .lean();

  // Count entered marks for ALL tests in one grouped query
  const counts = await Mark.aggregate([
    { $match: { assessment: { $in: tests.map((t) => t._id) }, ...ENTERED } },
    { $group: { _id: "$assessment", entered: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.entered])); // HASH MAP

  res.json(tests.map((t) => ({ ...t, entered: countMap.get(String(t._id)) || 0 })));
});

// POST /api/assessments  — create a test
router.post("/", allowRoles(...TEACHERS), async (req, res) => {
  const { classRoom, subject, type, title, date, maxMarks, module } = req.body;

  if (!classRoom || !subject || !type || !title?.trim() || !date || !maxMarks) {
    return res.status(400).json({ message: "Class, subject, type, title, date and max marks are required" });
  }
  if (!TYPES.includes(type)) {
    return res.status(400).json({ message: "Invalid test type" });
  }

  // Only for a class + subject the HOD assigned to me
  const teaches = await TeachingAssignment.exists({ classRoom, subject, faculty: req.user._id });
  if (!teaches) {
    return res.status(403).json({ message: "You don't teach this subject to this class" });
  }

  if (module) {
    const sub = await Subject.findById(subject);
    if (!sub?.modules.some((m) => m.title === module)) {
      return res.status(400).json({ message: "Module not found in this subject" });
    }
  }

  const test = await Assessment.create({
    classRoom,
    subject,
    type,
    title,
    date,
    maxMarks: Number(maxMarks),
    module: module || "",
    createdBy: req.user._id,
  });
  res.status(201).json(test);
});

// PATCH /api/assessments/:id  — edit (only while not published)
router.patch("/:id", allowRoles(...TEACHERS), async (req, res) => {
  const test = await findMyTest(req, res);
  if (!test) return;
  if (test.published) {
    return res.status(400).json({ message: "Unpublish the results before editing this test" });
  }

  const { title, date, maxMarks, type, module } = req.body;

  if (maxMarks !== undefined) {
    const highest = await Mark.findOne({ assessment: test._id, marks: { $ne: null } }).sort({ marks: -1 });
    if (highest && Number(maxMarks) < highest.marks) {
      return res.status(400).json({
        message: `Max marks can't be lower than the highest mark already entered (${highest.marks})`,
      });
    }
    test.maxMarks = Number(maxMarks);
  }
  if (title?.trim()) test.title = title;
  if (date) test.date = date;
  if (type && TYPES.includes(type)) test.type = type;
  if (module !== undefined) test.module = module;

  await test.save();
  res.json(test);
});

// DELETE /api/assessments/:id  — deletes the test AND its marks
router.delete("/:id", allowRoles(...TEACHERS), async (req, res) => {
  const test = await findMyTest(req, res);
  if (!test) return;
  await Mark.deleteMany({ assessment: test._id });
  await test.deleteOne();
  res.json({ message: "Test and its marks deleted" });
});

// GET /api/assessments/:id/marks  — every student of the class + their mark
router.get("/:id/marks", allowRoles(...TEACHERS), async (req, res) => {
  const test = await findMyTest(req, res);
  if (!test) return;
  await test.populate([
    { path: "classRoom", select: "semester division academicYear" },
    { path: "subject", select: "code name" },
  ]);

  const students = await User.find({ role: "student", classRoom: test.classRoom._id })
    .select("name loginId")
    .sort({ loginId: 1 })
    .lean();
  const marks = await Mark.find({ assessment: test._id }).lean();

  // HASH MAP: studentId → mark, so each student finds their mark in O(1)
  const markMap = new Map(marks.map((m) => [String(m.student), m]));

  const rows = students.map((s) => {
    const m = markMap.get(String(s._id));
    return { student: s, marks: m?.marks ?? null, absent: m?.absent ?? false, remarks: m?.remarks ?? "" };
  });

  res.json({ test, rows });
});

// PUT /api/assessments/:id/marks   body: { marks: [{ student, marks, absent, remarks }] }
router.put("/:id/marks", allowRoles(...TEACHERS), async (req, res) => {
  const test = await findMyTest(req, res);
  if (!test) return;
  if (test.published) {
    return res.status(400).json({ message: "Results are published. Unpublish to edit marks." });
  }

  const entries = Array.isArray(req.body.marks) ? req.body.marks : [];

  // HASH SET of student ids in this class → O(1) "is this student in the class?"
  const inClass = new Set(
    (await User.find({ role: "student", classRoom: test.classRoom }).select("_id")).map((s) => String(s._id))
  );

  const ops = [];
  for (const e of entries) {
    if (!inClass.has(String(e.student))) continue; // ignore anyone not in the class

    const absent = !!e.absent;
    let marks = e.marks === "" || e.marks === null || e.marks === undefined ? null : Number(e.marks);
    if (absent) marks = null;

    if (marks !== null && (Number.isNaN(marks) || marks < 0 || marks > test.maxMarks)) {
      return res.status(400).json({ message: `Marks must be between 0 and ${test.maxMarks}` });
    }

    ops.push({
      updateOne: {
        filter: { assessment: test._id, student: e.student },
        update: { $set: { marks, absent, remarks: e.remarks || "" } },
        upsert: true, // create if missing, update if it exists
      },
    });
  } // ← closes the "for (const e of entries)" loop

  // BULK WRITE: all marks saved in ONE database call
  if (ops.length) await Mark.bulkWrite(ops);
  res.json({ message: `Marks saved for ${ops.length} student(s)` });
});

// PATCH /api/assessments/:id/publish   body: { published: true | false }
router.patch("/:id/publish", allowRoles(...TEACHERS), async (req, res) => {
  const test = await findMyTest(req, res);
  if (!test) return;

  const publish = !!req.body.published;
  if (publish) {
    const total = await User.countDocuments({ role: "student", classRoom: test.classRoom });
    const entered = await Mark.countDocuments({ assessment: test._id, ...ENTERED });
    if (entered < total) {
      return res.status(400).json({
        message: `${total - entered} student(s) still have no marks. Enter marks or mark them absent first.`,
      });
    }
  }

  test.published = publish;
  test.publishedAt = publish ? new Date() : null;
  await test.save();
  res.json({
    message: publish ? "Results published — students can now see their marks" : "Results unpublished",
  });
});

export default router;