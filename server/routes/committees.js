import express from "express";
import mongoose from "mongoose";
import Committee from "../models/Committee.js";
import CommitteeMember, { MEMBER_ROLES } from "../models/CommitteeMember.js";
import ClassRoom from "../models/ClassRoom.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { TEACHERS } from "../utils/access.js";

const router = express.Router();
router.use(protect);

const MAX_PER_STUDENT = 3; // pending + accepted at the same time

// A student's department comes from their class
async function studentDepartment(user) {
  if (user.department) return user.department;
  if (!user.classRoom) return null;
  const cls = await ClassRoom.findById(user.classRoom).select("department").lean();
  return cls?.department || null;
}

// Member counts for many committees in ONE query → HASH MAP id → { accepted, pending }
async function countMap(committeeIds) {
  const rows = await CommitteeMember.aggregate([
    { $match: { committee: { $in: committeeIds.map((id) => new mongoose.Types.ObjectId(String(id))) } } },
    { $group: { _id: { c: "$committee", s: "$status" }, n: { $sum: 1 } } },
  ]);
  const map = new Map();
  rows.forEach(({ _id, n }) => {
    const key = String(_id.c);
    if (!map.has(key)) map.set(key, { accepted: 0, pending: 0, rejected: 0 });
    map.get(key)[_id.s] = n;
  });
  return map;
}

const withCounts = (committees, map) =>
  committees.map((c) => ({ ...c, counts: map.get(String(c._id)) || { accepted: 0, pending: 0, rejected: 0 } }));

// Is this user allowed to manage this committee? (its coordinator, or the HOD of its department)
const canManage = (user, committee) =>
  String(committee.coordinator?._id || committee.coordinator) === String(user._id) ||
  (user.role === "hod" && String(committee.department) === String(user.department));

const populateCommittee = (q) =>
  q.populate("coordinator", "name loginId").populate("decidedBy", "name").populate("department", "code name");

// ================= STUDENT =================

// GET /api/committees/student  → approved committees of my department + my applications
router.get("/student", allowRoles("student"), async (req, res) => {
  const dept = await studentDepartment(req.user);
  if (!dept) return res.json({ committees: [], mine: [], maxPerStudent: MAX_PER_STUDENT });

  const [committees, mine] = await Promise.all([
    Committee.find({ department: dept, status: "approved" })
      .populate("coordinator", "name")
      .sort({ name: 1 })
      .lean(),
    CommitteeMember.find({ student: req.user._id })
      .populate({ path: "committee", select: "name coordinator", populate: { path: "coordinator", select: "name" } })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const map = await countMap(committees.map((c) => c._id));
  const myMap = new Map(mine.map((m) => [String(m.committee?._id), m])); // HASH MAP committee → my application

  res.json({
    maxPerStudent: MAX_PER_STUDENT,
    committees: withCounts(committees, map).map((c) => ({
      ...c,
      myApplication: myMap.get(String(c._id)) || null,
    })),
    mine: mine.filter((m) => m.committee), // skip deleted committees
  });
});

// POST /api/committees/:id/apply   body: { statement }
router.post("/:id/apply", allowRoles("student"), async (req, res) => {
  const statement = (req.body.statement || "").trim();
  if (statement.length < 20) {
    return res.status(400).json({ message: "Tell the coordinator why you want to join (at least 20 characters)" });
  }

  const dept = await studentDepartment(req.user);
  const committee = await Committee.findOne({ _id: req.params.id, status: "approved", department: dept }).lean();
  if (!committee) return res.status(404).json({ message: "Committee not found in your department" });
  if (!committee.open) return res.status(400).json({ message: "This committee is not accepting applications right now" });

  const [existing, active, accepted] = await Promise.all([
    CommitteeMember.findOne({ committee: committee._id, student: req.user._id }).lean(),
    CommitteeMember.countDocuments({ student: req.user._id, status: { $in: ["pending", "accepted"] } }),
    CommitteeMember.countDocuments({ committee: committee._id, status: "accepted" }),
  ]);

  if (existing) return res.status(400).json({ message: `You have already applied (${existing.status})` });
  if (active >= MAX_PER_STUDENT) {
    return res.status(400).json({ message: `You can be in at most ${MAX_PER_STUDENT} committees at a time` });
  }
  if (accepted >= committee.maxMembers) return res.status(400).json({ message: "This committee is full" });

  await CommitteeMember.create({ committee: committee._id, student: req.user._id, statement });
  res.status(201).json({ message: `Applied to ${committee.name}. The coordinator will review it.` });
});

// DELETE /api/committees/:id/apply  → withdraw my pending application
router.delete("/:id/apply", allowRoles("student"), async (req, res) => {
  const app = await CommitteeMember.findOne({ committee: req.params.id, student: req.user._id });
  if (!app) return res.status(404).json({ message: "Application not found" });
  if (app.status !== "pending") return res.status(400).json({ message: "Only pending applications can be withdrawn" });
  await app.deleteOne();
  res.json({ message: "Application withdrawn" });
});

// ================= TEACHER / HOD =================

// GET /api/committees/mine  → committees I coordinate (any status)
router.get("/mine", allowRoles(...TEACHERS), async (req, res) => {
  const list = await populateCommittee(Committee.find({ coordinator: req.user._id }).sort({ createdAt: -1 })).lean();
  res.json(withCounts(list, await countMap(list.map((c) => c._id))));
});

// GET /api/committees/department  → HOD: every committee in my department
router.get("/department", allowRoles("hod"), async (req, res) => {
  if (!req.user.department) return res.json([]);
  const list = await populateCommittee(Committee.find({ department: req.user.department }).sort({ createdAt: -1 })).lean();
  const sorted = [...list].sort((a, b) => (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1));
  res.json(withCounts(sorted, await countMap(list.map((c) => c._id))));
});

// POST /api/committees   body: { name, description, maxMembers }
router.post("/", allowRoles(...TEACHERS), async (req, res) => {
  if (!req.user.department) {
    return res.status(400).json({ message: "You must belong to a department to create a committee" });
  }
  const name = (req.body.name || "").trim();
  const description = (req.body.description || "").trim();
  const maxMembers = Number(req.body.maxMembers) || 30;

  if (name.length < 3) return res.status(400).json({ message: "Committee name must be at least 3 characters" });
  if (description.length < 20) return res.status(400).json({ message: "Describe the committee (at least 20 characters)" });
  if (!Number.isInteger(maxMembers) || maxMembers < 5 || maxMembers > 200) {
    return res.status(400).json({ message: "Max members must be between 5 and 200" });
  }

  const isHod = req.user.role === "hod";
  await Committee.create({
    name,
    description,
    maxMembers,
    department: req.user.department,
    coordinator: req.user._id,
    // HOD's own committee doesn't need approval
    status: isHod ? "approved" : "pending",
    decidedBy: isHod ? req.user._id : null,
    decidedAt: isHod ? new Date() : null,
  });

  res.status(201).json({
    message: isHod ? `Committee "${name}" created and approved` : `Committee "${name}" sent to your HOD for approval`,
  });
});

// PATCH /api/committees/:id   body: { description?, maxMembers?, open? }  (coordinator / HOD)
router.patch("/:id", allowRoles(...TEACHERS), async (req, res) => {
  const committee = await Committee.findById(req.params.id);
  if (!committee) return res.status(404).json({ message: "Committee not found" });
  if (!canManage(req.user, committee)) return res.status(403).json({ message: "You don't manage this committee" });

  if (req.body.description !== undefined) {
    const d = String(req.body.description).trim();
    if (d.length < 20) return res.status(400).json({ message: "Description must be at least 20 characters" });
    committee.description = d;
  }
  if (req.body.maxMembers !== undefined) {
    const max = Number(req.body.maxMembers);
    const accepted = await CommitteeMember.countDocuments({ committee: committee._id, status: "accepted" });
    if (!Number.isInteger(max) || max < 5 || max > 200) {
      return res.status(400).json({ message: "Max members must be between 5 and 200" });
    }
    if (max < accepted) return res.status(400).json({ message: `Already ${accepted} members; max can't be lower` });
    committee.maxMembers = max;
  }
  if (req.body.open !== undefined) committee.open = !!req.body.open;

  await committee.save();
  res.json({ message: "Committee updated" });
});

// PATCH /api/committees/:id/decision   body: { action: "approve" | "reject", remark }  (HOD)
router.patch("/:id/decision", allowRoles("hod"), async (req, res) => {
  const committee = await Committee.findById(req.params.id);
  if (!committee) return res.status(404).json({ message: "Committee not found" });
  if (String(committee.department) !== String(req.user.department)) {
    return res.status(403).json({ message: "This committee is not in your department" });
  }
  if (committee.status !== "pending") return res.status(400).json({ message: "Already decided" });

  const { action } = req.body;
  const remark = (req.body.remark || "").trim();
  if (!["approve", "reject"].includes(action)) return res.status(400).json({ message: "Action must be approve or reject" });
  if (action === "reject" && !remark) return res.status(400).json({ message: "Give a reason for rejecting" });

  committee.status = action === "approve" ? "approved" : "rejected";
  committee.hodRemark = remark;
  committee.decidedBy = req.user._id;
  committee.decidedAt = new Date();
  await committee.save();

  res.json({ message: `Committee "${committee.name}" ${committee.status}` });
});

// GET /api/committees/:id/members  → all applications (coordinator / HOD)
router.get("/:id/members", allowRoles(...TEACHERS), async (req, res) => {
  const committee = await populateCommittee(Committee.findById(req.params.id)).lean();
  if (!committee) return res.status(404).json({ message: "Committee not found" });
  if (!canManage(req.user, { ...committee, department: committee.department?._id })) {
    return res.status(403).json({ message: "You don't manage this committee" });
  }

  const members = await CommitteeMember.find({ committee: committee._id })
    .populate({ path: "student", select: "name loginId email classRoom", populate: { path: "classRoom", select: "semester division" } })
    .sort({ createdAt: 1 }) // first come, first shown
    .lean();

  res.json({ committee, members, roles: MEMBER_ROLES });
});

// PATCH /api/committees/:id/members/:memberId   body: { action: "accept"|"reject"|"remove"|"role", role, remark }
router.patch("/:id/members/:memberId", allowRoles(...TEACHERS), async (req, res) => {
  const committee = await Committee.findById(req.params.id);
  if (!committee) return res.status(404).json({ message: "Committee not found" });
  if (!canManage(req.user, committee)) return res.status(403).json({ message: "You don't manage this committee" });

  const member = await CommitteeMember.findOne({ _id: req.params.memberId, committee: committee._id });
  if (!member) return res.status(404).json({ message: "Application not found" });

  const { action } = req.body;
  const remark = (req.body.remark || "").trim();

  if (action === "accept") {
    if (member.status !== "pending") return res.status(400).json({ message: "Only pending applications can be accepted" });
    // Count NOW so the committee can't be overfilled
    const accepted = await CommitteeMember.countDocuments({ committee: committee._id, status: "accepted" });
    if (accepted >= committee.maxMembers) return res.status(400).json({ message: "Committee is full" });

    member.status = "accepted";
    member.role = MEMBER_ROLES.includes(req.body.role) ? req.body.role : "Member";
  } else if (action === "reject") {
    if (member.status !== "pending") return res.status(400).json({ message: "Only pending applications can be rejected" });
    if (!remark) return res.status(400).json({ message: "Give a reason for rejecting" });
    member.status = "rejected";
  } else if (action === "role") {
    if (member.status !== "accepted") return res.status(400).json({ message: "Only members can get a role" });
    if (!MEMBER_ROLES.includes(req.body.role)) return res.status(400).json({ message: "Unknown role" });
    member.role = req.body.role;
  } else if (action === "remove") {
    if (member.status !== "accepted") return res.status(400).json({ message: "Only members can be removed" });
    await member.deleteOne();
    return res.json({ message: "Member removed" });
  } else {
    return res.status(400).json({ message: "Unknown action" });
  }

  member.remark = remark || member.remark;
  member.decidedAt = new Date();
  await member.save();

  const msg = { accept: `Accepted as ${member.role}`, reject: "Application rejected", role: `Role changed to ${member.role}` };
  res.json({ message: msg[action] });
});

// DELETE /api/committees/:id  → coordinator (while not approved) or HOD; removes all applications too
router.delete("/:id", allowRoles(...TEACHERS), async (req, res) => {
  const committee = await Committee.findById(req.params.id);
  if (!committee) return res.status(404).json({ message: "Committee not found" });

  const isHodOfDept = req.user.role === "hod" && String(committee.department) === String(req.user.department);
  const isCoordinator = String(committee.coordinator) === String(req.user._id);
  if (!isHodOfDept && !(isCoordinator && committee.status !== "approved")) {
    return res.status(403).json({ message: "Only the HOD can delete an approved committee" });
  }

  const { deletedCount } = await CommitteeMember.deleteMany({ committee: committee._id });
  await committee.deleteOne();
  res.json({ message: `Committee deleted (with ${deletedCount} application${deletedCount === 1 ? "" : "s"})` });
});

export default router;