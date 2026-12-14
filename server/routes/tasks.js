import express from "express";
import FacultyTask from "../models/FacultyTask.js";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";

const router = express.Router();
router.use(protect);

const STATUSES = ["pending", "in_progress", "done"];
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };
const LAST = Number.MAX_SAFE_INTEGER;

// Priority-queue order: unfinished first → high priority first → earliest due date first
function sortTasks(tasks) {
  return tasks.sort((a, b) => {
    const doneA = a.status === "done" ? 1 : 0;
    const doneB = b.status === "done" ? 1 : 0;
    if (doneA !== doneB) return doneA - doneB;

    const pr = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (pr !== 0) return pr;

    const dueA = a.dueDate ? new Date(a.dueDate).getTime() : LAST; // no due date → last
    const dueB = b.dueDate ? new Date(b.dueDate).getTime() : LAST;
    return dueA - dueB;
  });
}

// GET /api/tasks  — HOD: all tasks in the department · teacher: tasks given to them
router.get("/", allowRoles("hod", "faculty"), async (req, res) => {
  const filter =
    req.user.role === "hod" ? { department: req.user.department } : { assignedTo: req.user._id };

  const tasks = await FacultyTask.find(filter)
    .populate("assignedTo", "name loginId")
    .populate("assignedBy", "name")
    .lean();
  res.json(sortTasks(tasks));
});

// POST /api/tasks  — HOD gives a task to a teacher of their department
router.post("/", allowRoles("hod"), async (req, res) => {
  const { title, description, dueDate, priority, assignedTo } = req.body;
  if (!title?.trim() || !assignedTo) {
    return res.status(400).json({ message: "Task title and teacher are required" });
  }

  const teacher = await User.findById(assignedTo);
  if (
    !teacher ||
    !["faculty", "hod"].includes(teacher.role) ||
    !teacher.department?.equals(req.user.department)
  ) {
    return res.status(400).json({ message: "Choose a teacher from your department" });
  }

  // A HOD can't give a task to themselves
  if (teacher._id.equals(req.user._id)) {
    return res.status(400).json({ message: "You can't give a task to yourself" });
  }

  const task = await FacultyTask.create({
    department: req.user.department,
    title,
    description,
    dueDate: dueDate || null,
    priority: priority || "medium",
    assignedTo,
    assignedBy: req.user._id,
  });
  res.status(201).json(task);
});

// PATCH /api/tasks/:id/status   body: { status }  — the teacher (or their HOD) updates it
router.patch("/:id/status", async (req, res) => {
  const { status } = req.body;
  if (!STATUSES.includes(status)) {
    return res.status(400).json({ message: "Invalid status" });
  }

  const task = await FacultyTask.findById(req.params.id);
  if (!task) return res.status(404).json({ message: "Task not found" });

  const isAssignee = task.assignedTo.equals(req.user._id);
  const isHod = req.user.role === "hod" && task.department.equals(req.user.department);
  if (!isAssignee && !isHod) {
    return res.status(403).json({ message: "This is not your task" });
  }

  task.status = status;
  task.completedAt = status === "done" ? new Date() : null;
  await task.save();
  res.json({ message: "Status updated" });
});

// DELETE /api/tasks/:id  — HOD removes a task
router.delete("/:id", allowRoles("hod"), async (req, res) => {
  const task = await FacultyTask.findById(req.params.id);
  if (!task) return res.status(404).json({ message: "Task not found" });
  if (!task.department.equals(req.user.department)) {
    return res.status(403).json({ message: "Not your department" });
  }
  await task.deleteOne();
  res.json({ message: "Task deleted" });
});

export default router;