import express from "express";
import Assessment from "../models/Assessment.js";
import Mark from "../models/Mark.js";
import ClassRoom from "../models/ClassRoom.js";
import TeachingAssignment from "../models/TeachingAssignment.js";
import ReviewRequest from "../models/ReviewRequest.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { TEACHERS, teaches } from "../utils/access.js";

const router = express.Router();
router.use(protect);

// ---------------- RULES ----------------
export const RULES = { passPercent: 40, reevalDays: 7, gracePercent: 10 };

const passMark = (max) => Math.ceil((max * RULES.passPercent) / 100);
const graceLimit = (max) => Math.max(1, Math.floor((max * RULES.gracePercent) / 100));
const round2 = (n) => Math.round(n * 100) / 100;

// Can this student ask for re-evaluation of this test?
function reevalCheck(test, mark, reevalReq, graceReq) {
  const publishedAt = new Date(test.publishedAt || test.updatedAt);
  const deadline = new Date(publishedAt.getTime() + RULES.reevalDays * 24 * 60 * 60 * 1000);

  if (reevalReq) return { allowed: false, why: `Already requested (${reevalReq.status})`, deadline };
  if (!mark || mark.absent) return { allowed: false, why: "You were absent", deadline };
  if (mark.marks === null) return { allowed: false, why: "Marks not entered", deadline };
  if (graceReq && graceReq.status === "approved") return { allowed: false, why: "Grace already given", deadline };
  if (graceReq && graceReq.status === "pending") return { allowed: false, why: "Grace request pending", deadline };
  if (Date.now() > deadline.getTime()) return { allowed: false, why: "7-day window closed", deadline };
  return { allowed: true, deadline };
}

// Can this student apply for grace? How many marks would they get?
function graceCheck(test, mark, reevalReq, graceReq) {
  if (graceReq) return { allowed: false, why: `Already requested (${graceReq.status})` };
  if (!mark || mark.absent || mark.marks === null) return { allowed: false, why: "No marks" };
  if (reevalReq && reevalReq.status === "pending") return { allowed: false, why: "Wait for re-evaluation result" };

  const needed = round2(passMark(test.maxMarks) - mark.marks);
  if (needed <= 0) return { allowed: false, why: "Already passed" };

  const limit = graceLimit(test.maxMarks);
  if (needed > limit) return { allowed: false, why: `Short by ${needed}, limit is ${limit}`, needed, limit };
  return { allowed: true, needed, limit };
}

// Load one published test of MY class + my mark + my existing requests
async function loadForStudent(req, assessmentId) {
  const test = await Assessment.findOne({
    _id: assessmentId,
    classRoom: req.user.classRoom,
    published: true,
  }).lean();
  if (!test) return null;

  const [mark, reqs] = await Promise.all([
    Mark.findOne({ assessment: test._id, student: req.user._id }).lean(),
    ReviewRequest.find({ assessment: test._id, student: req.user._id }).lean(),
  ]);
  return {
    test,
    mark,
    reevalReq: reqs.find((r) => r.type === "reeval") || null,
    graceReq: reqs.find((r) => r.type === "grace") || null,
  };
}

// ================= STUDENT =================

// GET /api/requests/student  → my published results (with what I can ask) + my requests
router.get("/student", allowRoles("student"), async (req, res) => {
  if (!req.user.classRoom) return res.json({ rules: RULES, results: [], requests: [] });

  const tests = await Assessment.find({ classRoom: req.user.classRoom, published: true })
    .populate("subject", "code name")
    .sort({ date: -1 })
    .lean();
  const ids = tests.map((t) => t._id);

  const [marks, requests] = await Promise.all([
    Mark.find({ student: req.user._id, assessment: { $in: ids } }).lean(),
    ReviewRequest.find({ student: req.user._id })
      .populate({ path: "assessment", select: "title type maxMarks subject", populate: { path: "subject", select: "code name" } })
      .populate("decidedBy", "name role")
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  // HASH MAPS for O(1) joins
  const markMap = new Map(marks.map((m) => [String(m.assessment), m]));
  const reqMap = new Map(requests.map((r) => [`${r.assessment?._id}:${r.type}`, r]));

  const results = tests.map((t) => {
    const mark = markMap.get(String(t._id)) || null;
    const reevalReq = reqMap.get(`${t._id}:reeval`) || null;
    const graceReq = reqMap.get(`${t._id}:grace`) || null;
    return {
      assessment: t,
      marks: mark?.marks ?? null,
      absent: !!mark?.absent,
      grace: mark?.grace || 0,
      passMark: passMark(t.maxMarks),
      reeval: reevalCheck(t, mark, reevalReq, graceReq),
      graceInfo: graceCheck(t, mark, reevalReq, graceReq),
    };
  });

  res.json({ rules: RULES, results, requests });
});

// POST /api/requests/reeval   body: { assessment, reason }
router.post("/reeval", allowRoles("student"), async (req, res) => {
  const reason = (req.body.reason || "").trim();
  if (reason.length < 10) return res.status(400).json({ message: "Please explain the reason (at least 10 characters)" });

  const data = await loadForStudent(req, req.body.assessment);
  if (!data) return res.status(404).json({ message: "Published test not found in your class" });

  const check = reevalCheck(data.test, data.mark, data.reevalReq, data.graceReq);
  if (!check.allowed) return res.status(400).json({ message: `Re-evaluation not allowed: ${check.why}` });

  const cls = await ClassRoom.findById(data.test.classRoom).select("department").lean();
  await ReviewRequest.create({
    type: "reeval",
    assessment: data.test._id,
    student: req.user._id,
    classRoom: data.test.classRoom,
    department: cls.department,
    reason,
    marksAtRequest: data.mark.marks,
  });
  res.status(201).json({ message: "Re-evaluation requested. Your teacher will review it." });
});

// POST /api/requests/grace   body: { assessment, reason }
router.post("/grace", allowRoles("student"), async (req, res) => {
  const reason = (req.body.reason || "").trim();
  if (reason.length < 10) return res.status(400).json({ message: "Please explain the reason (at least 10 characters)" });

  const data = await loadForStudent(req, req.body.assessment);
  if (!data) return res.status(404).json({ message: "Published test not found in your class" });

  const check = graceCheck(data.test, data.mark, data.reevalReq, data.graceReq);
  if (!check.allowed) return res.status(400).json({ message: `Grace not allowed: ${check.why}` });

  const cls = await ClassRoom.findById(data.test.classRoom).select("department").lean();
  await ReviewRequest.create({
    type: "grace",
    assessment: data.test._id,
    student: req.user._id,
    classRoom: data.test.classRoom,
    department: cls.department,
    reason,
    marksAtRequest: data.mark.marks,
    requestedGrace: check.needed,
  });
  res.status(201).json({ message: `Grace of ${check.needed} mark(s) requested. Your HOD will review it.` });
});

// DELETE /api/requests/:id  → withdraw my pending request
router.delete("/:id", allowRoles("student"), async (req, res) => {
  const r = await ReviewRequest.findOne({ _id: req.params.id, student: req.user._id });
  if (!r) return res.status(404).json({ message: "Request not found" });
  if (r.status !== "pending") return res.status(400).json({ message: "Only pending requests can be withdrawn" });
  await r.deleteOne();
  res.json({ message: "Request withdrawn" });
});

// ================= TEACHER: re-evaluation =================

const populateRequest = (q) =>
  q.populate("student", "name loginId")
    .populate({
      path: "assessment",
      select: "title type maxMarks date subject classRoom",
      populate: [
        { path: "subject", select: "code name" },
        { path: "classRoom", select: "semester division" },
      ],
    })
    .populate("decidedBy", "name role");

const pendingFirst = (list) =>
  [...list].sort((a, b) => (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1));

// GET /api/requests/teacher  → re-evaluation requests for classes + subjects I teach
router.get("/teacher", allowRoles(...TEACHERS), async (req, res) => {
  const pairs = await TeachingAssignment.find({ faculty: req.user._id }).select("classRoom subject").lean();
  if (!pairs.length) return res.json([]);

  const testIds = await Assessment.find({
    $or: pairs.map((p) => ({ classRoom: p.classRoom, subject: p.subject })),
  }).distinct("_id");

  const list = await populateRequest(
    ReviewRequest.find({ type: "reeval", assessment: { $in: testIds } }).sort({ createdAt: -1 })
  ).lean();

  res.json(pendingFirst(list));
});

// PATCH /api/requests/:id/reeval   body: { action: "approve" | "reject", newMarks, remark }
router.patch("/:id/reeval", allowRoles(...TEACHERS), async (req, res) => {
  const r = await ReviewRequest.findOne({ _id: req.params.id, type: "reeval" }).populate("assessment");
  if (!r) return res.status(404).json({ message: "Request not found" });
  if (r.status !== "pending") return res.status(400).json({ message: "Already decided" });

  const test = r.assessment;
  if (!(await teaches(req.user._id, test.classRoom, test.subject))) {
    return res.status(403).json({ message: "You don't teach this subject to this class" });
  }

  const { action } = req.body;
  const remark = (req.body.remark || "").trim();

  if (action === "reject") {
    if (!remark) return res.status(400).json({ message: "Give a reason for rejecting" });
    r.status = "rejected";
  } else if (action === "approve") {
    const newMarks = Number(req.body.newMarks);
    if (req.body.newMarks === "" || !Number.isFinite(newMarks) || newMarks < 0 || newMarks > test.maxMarks) {
      return res.status(400).json({ message: `New marks must be between 0 and ${test.maxMarks}` });
    }
    const mark = await Mark.findOne({ assessment: test._id, student: r.student });
    if (!mark) return res.status(404).json({ message: "Mark not found" });

    mark.marks = newMarks;
    await mark.save();

    r.status = "approved";
    r.newMarks = newMarks;
  } else {
    return res.status(400).json({ message: "Action must be approve or reject" });
  }

  r.remark = remark;
  r.decidedBy = req.user._id;
  r.decidedAt = new Date();
  await r.save();

  res.json({
    message:
      r.status === "approved"
        ? `Marks updated: ${r.marksAtRequest} → ${r.newMarks}`
        : "Re-evaluation rejected",
  });
});

// ================= HOD: grace (and a view of all requests) =================

// GET /api/requests/hod?type=grace|reeval  → requests in my department
router.get("/hod", allowRoles("hod"), async (req, res) => {
  if (!req.user.department) return res.json([]);
  const filter = { department: req.user.department };
  if (["grace", "reeval"].includes(req.query.type)) filter.type = req.query.type;

  const list = await populateRequest(ReviewRequest.find(filter).sort({ createdAt: -1 })).lean();
  res.json(pendingFirst(list));
});

// PATCH /api/requests/:id/grace   body: { action: "approve" | "reject", remark }
router.patch("/:id/grace", allowRoles("hod"), async (req, res) => {
  const r = await ReviewRequest.findOne({ _id: req.params.id, type: "grace" }).populate("assessment");
  if (!r) return res.status(404).json({ message: "Request not found" });
  if (r.status !== "pending") return res.status(400).json({ message: "Already decided" });
  if (String(r.department) !== String(req.user.department)) {
    return res.status(403).json({ message: "This request is not from your department" });
  }

  const { action } = req.body;
  const remark = (req.body.remark || "").trim();

  if (action === "reject") {
    if (!remark) return res.status(400).json({ message: "Give a reason for rejecting" });
    r.status = "rejected";
  } else if (action === "approve") {
    // Re-check with the CURRENT marks (they may have changed since the request)
    const mark = await Mark.findOne({ assessment: r.assessment._id, student: r.student });
    const check = graceCheck(r.assessment, mark, null, null);
    if (!check.allowed) {
      return res.status(400).json({ message: `Can't approve now: ${check.why}` });
    }
    mark.grace = check.needed;
    await mark.save();

    r.status = "approved";
    r.graceGiven = check.needed;
  } else {
    return res.status(400).json({ message: "Action must be approve or reject" });
  }

  r.remark = remark;
  r.decidedBy = req.user._id;
  r.decidedAt = new Date();
  await r.save();

  res.json({
    message: r.status === "approved" ? `Grace of ${r.graceGiven} mark(s) given` : "Grace rejected",
  });
});

export default router;