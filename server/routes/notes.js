import express from "express";
import Note from "../models/Note.js";
import { protect, allowRoles } from "../middleware/auth.js";
import { upload, saveFile, deleteFile, sendFile } from "../utils/fileStore.js";
import { TEACHERS, teaches, inClass } from "../utils/access.js";

const router = express.Router();
router.use(protect);

// GET /api/notes/student?subject=  — notes for my class
router.get("/student", allowRoles("student"), async (req, res) => {
  if (!req.user.classRoom) return res.json([]);
  const filter = { classRoom: req.user.classRoom };
  if (req.query.subject) filter.subject = req.query.subject;

  const notes = await Note.find(filter)
    .populate("subject", "code name")
    .populate("uploadedBy", "name")
    .sort({ createdAt: -1 })
    .lean();
  res.json(notes);
});

// GET /api/notes?classRoom=&subject=  — teacher: notes I/others uploaded for this class + subject
router.get("/", allowRoles(...TEACHERS), async (req, res) => {
  const { classRoom, subject } = req.query;
  if (!classRoom || !subject) return res.status(400).json({ message: "Choose a class and subject" });
  if (!(await teaches(req.user._id, classRoom, subject))) {
    return res.status(403).json({ message: "You don't teach this subject to this class" });
  }
  const notes = await Note.find({ classRoom, subject })
    .populate("uploadedBy", "name")
    .sort({ createdAt: -1 })
    .lean();
  res.json(notes);
});

// POST /api/notes   (multipart form: classRoom, subject, title, description, module, file)
router.post("/", allowRoles(...TEACHERS), upload.single("file"), async (req, res) => {
  const { classRoom, subject, title, description, module } = req.body;

  // 1. Check everything BEFORE saving the file
  if (!classRoom || !subject) return res.status(400).json({ message: "Choose a class and subject" });
  if (!title?.trim()) return res.status(400).json({ message: "Title is required" });
  if (!req.file) return res.status(400).json({ message: "Choose a file to upload" });
  if (!(await teaches(req.user._id, classRoom, subject))) {
    return res.status(403).json({ message: "You don't teach this subject to this class" });
  }

  // 2. Save file, then the note (if the note fails, remove the file again)
  const file = await saveFile(req.file, req.user._id);
  try {
    await Note.create({
      classRoom, subject, file,
      title: title.trim(),
      description: (description || "").trim(),
      module: (module || "").trim(),
      uploadedBy: req.user._id,
    });
  } catch (err) {
    await deleteFile(file.fileId);
    throw err;
  }
  res.status(201).json({ message: "Notes uploaded" });
});

// GET /api/notes/:id/file  — download
router.get("/:id/file", async (req, res) => {
  const note = await Note.findById(req.params.id).lean();
  if (!note) return res.status(404).json({ message: "Notes not found" });

  const allowed =
    (req.user.role === "student" && inClass(req.user, note.classRoom)) ||
    (TEACHERS.includes(req.user.role) && (await teaches(req.user._id, note.classRoom, note.subject)));
  if (!allowed) return res.status(403).json({ message: "You can't open this file" });

  sendFile(res, note.file);
});

// DELETE /api/notes/:id
router.delete("/:id", allowRoles(...TEACHERS), async (req, res) => {
  const note = await Note.findById(req.params.id);
  if (!note) return res.status(404).json({ message: "Notes not found" });
  if (!(await teaches(req.user._id, note.classRoom, note.subject))) {
    return res.status(403).json({ message: "This is not your class" });
  }
  await deleteFile(note.file.fileId);
  await note.deleteOne();
  res.json({ message: "Notes deleted" });
});

export default router;