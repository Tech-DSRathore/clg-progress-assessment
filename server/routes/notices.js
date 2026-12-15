import express from "express";
import Notice, { CATEGORIES, AUDIENCES } from "../models/Notice.js";
import NoticeRead from "../models/NoticeRead.js";
import ClassRoom from "../models/ClassRoom.js";
import TeachingAssignment from "../models/TeachingAssignment.js";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { upload, saveFile, deleteFile, sendFile } from "../utils/fileStore.js";
import { todayString } from "../utils/access.js";

const router = express.Router();
router.use(protect);

const POSTERS = ["admin", "hod", "faculty"];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CATEGORY_SET = new Set(CATEGORIES);
const AUDIENCE_SET = new Set(AUDIENCES);

// ---------- Which notices can this user see? (one MongoDB filter) ----------
async function visibleFilter(user) {
  const today = todayString();
  const notExpired = { $or: [{ expiresOn: null }, { expiresOn: { $gte: today } }] };

  // Admin sees everything
  if (user.role === "admin") return notExpired;

  const or = [];

  if (user.role === "faculty" || user.role === "hod") {
    const aud = { $in: ["everyone", "staff"] };
    or.push({ scope: "college", audience: aud });
    if (user.department) {
      or.push({ scope: "department", department: user.department, audience: aud });
    }
    if (user.role === "hod" && user.department) {
      or.push({ scope: "class", department: user.department }); // HOD sees all class notices of the dept
    } else {
      const classIds = await TeachingAssignment.distinct("classRoom", { faculty: user._id });
      or.push({ scope: "class", classRoom: { $in: classIds } });
    }
    or.push({ createdBy: user._id }); // always see what I posted
  } else {
    // Student → own class.  Parent → children's classes.
    let classIds = [];
    if (user.role === "student") {
      classIds = user.classRoom ? [user.classRoom] : [];
    } else {
      const kids = await User.find({ _id: { $in: user.children || [] } }).select("classRoom").lean();
      classIds = kids.map((k) => k.classRoom).filter(Boolean);
    }
    const classes = await ClassRoom.find({ _id: { $in: classIds } }).select("department").lean();
    const deptIds = [...new Set(classes.map((c) => String(c.department)))]; // unique departments

    const aud = { $in: ["everyone", "students"] };
    or.push({ scope: "college", audience: aud });
    if (deptIds.length) or.push({ scope: "department", department: { $in: deptIds }, audience: aud });
    if (classIds.length) or.push({ scope: "class", classRoom: { $in: classIds } });
  }

  return { $and: [notExpired, { $or: or }] };
}

// GET /api/notices  — my notices, pinned first, newest first, with read flag
router.get("/", async (req, res) => {
  const filter = await visibleFilter(req.user);
  const notices = await Notice.find(filter)
    .populate("createdBy", "name role")
    .populate("classRoom", "semester division")
    .populate("department", "code name")
    .sort({ pinned: -1, createdAt: -1 })
    .limit(200)
    .lean();

  const reads = await NoticeRead.find({
    user: req.user._id,
    notice: { $in: notices.map((n) => n._id) },
  }).select("notice").lean();

  const readSet = new Set(reads.map((r) => String(r.notice))); // HASH SET → O(1) per notice
  res.json(notices.map((n) => ({ ...n, read: readSet.has(String(n._id)) })));
});

// GET /api/notices/unread-count  — for the sidebar badge
router.get("/unread-count", async (req, res) => {
  const filter = await visibleFilter(req.user);
  const ids = (await Notice.find(filter).select("_id").lean()).map((n) => n._id);
  const readCount = await NoticeRead.countDocuments({ user: req.user._id, notice: { $in: ids } });
  res.json({ count: ids.length - readCount });
});

// POST /api/notices/read-all
router.post("/read-all", async (req, res) => {
  const filter = await visibleFilter(req.user);
  const ids = (await Notice.find(filter).select("_id").lean()).map((n) => n._id);
  if (ids.length) {
    await NoticeRead.bulkWrite(
      ids.map((id) => ({
        updateOne: {
          filter: { notice: id, user: req.user._id },
          update: { $setOnInsert: { readAt: new Date() } },
          upsert: true,
        },
      }))
    );
  }
  res.json({ message: "All notices marked as read" });
});

// GET /api/notices/targets  — classes I may post class notices to
router.get("/targets", allowRoles("hod", "faculty"), async (req, res) => {
  let classes = [];
  if (req.user.role === "hod") {
    if (req.user.department) {
      classes = await ClassRoom.find({ department: req.user.department })
        .sort({ semester: 1, division: 1 }).lean();
    }
  } else {
    const ids = await TeachingAssignment.distinct("classRoom", { faculty: req.user._id });
    classes = await ClassRoom.find({ _id: { $in: ids } }).sort({ semester: 1, division: 1 }).lean();
  }
  res.json({
    canDepartment: req.user.role === "hod" && !!req.user.department,
    classes,
  });
});

// GET /api/notices/mine  — notices I posted + how many people read each
router.get("/mine", allowRoles(...POSTERS), async (req, res) => {
  const notices = await Notice.find({ createdBy: req.user._id })
    .populate("classRoom", "semester division")
    .populate("department", "code name")
    .sort({ createdAt: -1 })
    .lean();

  const counts = await NoticeRead.aggregate([
    { $match: { notice: { $in: notices.map((n) => n._id) } } },
    { $group: { _id: "$notice", seen: { $sum: 1 } } },
  ]);
  const seenMap = new Map(counts.map((c) => [String(c._id), c.seen])); // HASH MAP

  res.json(notices.map((n) => ({ ...n, seenBy: seenMap.get(String(n._id)) || 0 })));
});

// POST /api/notices   (multipart: title, body, category, scope, audience, classRoom, pinned, expiresOn, file?)
router.post("/", allowRoles(...POSTERS), upload.single("file"), async (req, res) => {
  const { title, body, scope, classRoom, expiresOn } = req.body;
  const category = CATEGORY_SET.has(req.body.category) ? req.body.category : "general";
  const audience = AUDIENCE_SET.has(req.body.audience) ? req.body.audience : "everyone";
  const role = req.user.role;

  if (!title?.trim()) return res.status(400).json({ message: "Title is required" });
  if (!body?.trim()) return res.status(400).json({ message: "Notice text is required" });
  if (expiresOn) {
    if (!DATE_RE.test(expiresOn)) return res.status(400).json({ message: "Invalid 'show until' date" });
    if (expiresOn < todayString()) return res.status(400).json({ message: "'Show until' can't be in the past" });
  }

  const doc = {
    title: title.trim(),
    body: body.trim(),
    category,
    pinned: req.body.pinned === "true",
    expiresOn: expiresOn || null,
    createdBy: req.user._id,
  };

  // Who can post where (the server decides, not the form)
  if (role === "admin") {
    doc.scope = "college";
    doc.audience = audience;
  } else if (role === "hod" && scope === "department") {
    if (!req.user.department) return res.status(400).json({ message: "You have no department" });
    doc.scope = "department";
    doc.department = req.user.department;
    doc.audience = audience;
  } else {
    // Class notice (HOD or faculty)
    if (!classRoom) return res.status(400).json({ message: "Choose a class" });
    const cls = await ClassRoom.findById(classRoom).lean();
    if (!cls) return res.status(404).json({ message: "Class not found" });

    if (role === "hod" && String(cls.department) !== String(req.user.department)) {
      return res.status(403).json({ message: "This class is not in your department" });
    }
    if (role === "faculty" && !(await TeachingAssignment.exists({ classRoom: cls._id, faculty: req.user._id }))) {
      return res.status(403).json({ message: "You don't teach this class" });
    }
    doc.scope = "class";
    doc.classRoom = cls._id;
    doc.department = cls.department;
    doc.audience = "students";
  }

  const file = req.file ? await saveFile(req.file, req.user._id) : null;
  try {
    await Notice.create({ ...doc, file });
  } catch (err) {
    if (file) await deleteFile(file.fileId);
    throw err;
  }
  res.status(201).json({ message: "Notice posted" });
});

// POST /api/notices/:id/read
router.post("/:id/read", async (req, res) => {
  const filter = await visibleFilter(req.user);
  const ok = await Notice.exists({ $and: [{ _id: req.params.id }, filter] });
  if (!ok) return res.status(404).json({ message: "Notice not found" });

  await NoticeRead.updateOne(
    { notice: req.params.id, user: req.user._id },
    { $setOnInsert: { readAt: new Date() } },
    { upsert: true }
  );
  res.json({ ok: true });
});

// GET /api/notices/:id/file  — attachment (only if I can see the notice)
router.get("/:id/file", async (req, res) => {
  const filter = await visibleFilter(req.user);
  const notice = await Notice.findOne({ $and: [{ _id: req.params.id }, filter] }).lean();
  if (!notice || !notice.file) return res.status(404).json({ message: "File not found" });
  sendFile(res, notice.file);
});

// DELETE /api/notices/:id  — the person who posted it, or admin
router.delete("/:id", allowRoles(...POSTERS), async (req, res) => {
  const notice = await Notice.findById(req.params.id);
  if (!notice) return res.status(404).json({ message: "Notice not found" });

  const isOwner = String(notice.createdBy) === String(req.user._id);
  if (!isOwner && req.user.role !== "admin") {
    return res.status(403).json({ message: "You can only delete your own notices" });
  }

  if (notice.file) await deleteFile(notice.file.fileId);
  await NoticeRead.deleteMany({ notice: notice._id });
  await notice.deleteOne();
  res.json({ message: "Notice deleted" });
});

export default router;