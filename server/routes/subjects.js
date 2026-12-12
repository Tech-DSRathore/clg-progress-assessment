import express from "express";
import Subject from "../models/Subject.js";
import { protect, allowRoles } from "../middleware/auth.js";

const router = express.Router();
router.use(protect);

// Loads a subject and checks it belongs to the HOD's department
async function findMySubject(req, res) {
  const subject = await Subject.findById(req.params.id);
  if (!subject) {
    res.status(404).json({ message: "Subject not found" });
    return null;
  }
  if (req.user.role !== "admin" && !subject.department.equals(req.user.department)) {
    res.status(403).json({ message: "This subject is not in your department" });
    return null;
  }
  return subject;
}

// GET /api/subjects?semester=5  — subjects of my department (admin: all)
router.get("/", async (req, res) => {
  const filter = {};
  if (req.user.role !== "admin") filter.department = req.user.department;
  if (req.query.semester) filter.semester = Number(req.query.semester);
  const subjects = await Subject.find(filter).sort({ semester: 1, code: 1 });
  res.json(subjects);
});

// POST /api/subjects  — HOD adds a subject
router.post("/", allowRoles("hod"), async (req, res) => {
  if (!req.user.department) {
    return res.status(400).json({ message: "You are not linked to a department yet" });
  }
  const { semester, code, name, credits } = req.body;
  if (!semester || !code?.trim() || !name?.trim()) {
    return res.status(400).json({ message: "Semester, code and name are required" });
  }
  const subject = await Subject.create({
    department: req.user.department,
    semester: Number(semester),
    code,
    name,
    credits: credits === "" || credits === undefined ? 3 : Number(credits),
  });
  res.status(201).json(subject);
});

// PATCH /api/subjects/:id  — edit name / credits
router.patch("/:id", allowRoles("hod"), async (req, res) => {
  const subject = await findMySubject(req, res);
  if (!subject) return;
  if (req.body.name?.trim()) subject.name = req.body.name;
  if (req.body.credits !== undefined) subject.credits = Number(req.body.credits);
  await subject.save();
  res.json(subject);
});

// DELETE /api/subjects/:id
router.delete("/:id", allowRoles("hod"), async (req, res) => {
  const subject = await findMySubject(req, res);
  if (!subject) return;
  await subject.deleteOne();
  res.json({ message: "Subject deleted" });
});

// ---------- MODULES (inside a subject) ----------

// POST /api/subjects/:id/modules   body: { title, description }
router.post("/:id/modules", allowRoles("hod"), async (req, res) => {
  const subject = await findMySubject(req, res);
  if (!subject) return;
  const { title, description } = req.body;
  if (!title?.trim()) {
    return res.status(400).json({ message: "Module title is required" });
  }
  if (subject.modules.length >= 12) {
    return res.status(400).json({ message: "A subject can have at most 12 modules" });
  }
  subject.modules.push({ number: subject.modules.length + 1, title, description });
  await subject.save();
  res.status(201).json(subject);
});

// PATCH /api/subjects/:id/modules/:moduleId   body: { title, description }
router.patch("/:id/modules/:moduleId", allowRoles("hod"), async (req, res) => {
  const subject = await findMySubject(req, res);
  if (!subject) return;
  const mod = subject.modules.id(req.params.moduleId); // find a module by its id
  if (!mod) return res.status(404).json({ message: "Module not found" });
  if (req.body.title?.trim()) mod.title = req.body.title;
  if (req.body.description !== undefined) mod.description = req.body.description;
  await subject.save();
  res.json(subject);
});

// DELETE /api/subjects/:id/modules/:moduleId  — then renumber 1, 2, 3...
router.delete("/:id/modules/:moduleId", allowRoles("hod"), async (req, res) => {
  const subject = await findMySubject(req, res);
  if (!subject) return;
  const mod = subject.modules.id(req.params.moduleId);
  if (!mod) return res.status(404).json({ message: "Module not found" });
  mod.deleteOne();
  subject.modules.forEach((m, i) => { m.number = i + 1; }); // keep numbers in order
  await subject.save();
  res.json(subject);
});

export default router;