import express from "express";
import ClassRoom from "../models/ClassRoom.js";
import User from "../models/User.js";
import { protect, allowRoles } from "../middleware/auth.js";

const router = express.Router();
router.use(protect); // every route needs login

// Students a HOD may place: not in any class yet, and either no department or this department
const unassignedFilter = (departmentId) => ({
  role: "student",
  classRoom: null,
  $or: [{ department: null }, { department: departmentId }],
});

// Loads a class and checks it belongs to the HOD's department
async function findMyClass(req, res) {
  const cls = await ClassRoom.findById(req.params.id);
  if (!cls) {
    res.status(404).json({ message: "Class not found" });
    return null;
  }
  if (req.user.role !== "admin" && !cls.department.equals(req.user.department)) {
    res.status(403).json({ message: "This class is not in your department" });
    return null;
  }
  return cls;
}

// GET /api/classes  — HOD/faculty see their department's classes, admin sees all
router.get("/", allowRoles("hod", "faculty", "admin"), async (req, res) => {
  const filter = req.user.role === "admin" ? {} : { department: req.user.department };
  const classes = await ClassRoom.find(filter)
    .populate("department", "code name")
    .sort({ academicYear: -1, semester: 1, division: 1 })
    .lean();

  // Count students per class in ONE database query...
  const counts = await User.aggregate([
    { $match: { role: "student", classRoom: { $in: classes.map((c) => c._id) } } },
    { $group: { _id: "$classRoom", count: { $sum: 1 } } },
  ]);
  // ...then put them in a HASH MAP so each class finds its count in O(1)
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

  res.json(classes.map((c) => ({ ...c, studentCount: countMap.get(String(c._id)) || 0 })));
});

// POST /api/classes  — HOD creates a class in their own department
router.post("/", allowRoles("hod"), async (req, res) => {
  if (!req.user.department) {
    return res.status(400).json({ message: "You are not linked to a department yet" });
  }
  const { semester, division, academicYear, capacity } = req.body;
  if (!semester || !division || !academicYear || !capacity) {
    return res.status(400).json({ message: "Semester, division, academic year and capacity are required" });
  }
  const cls = await ClassRoom.create({
    department: req.user.department,
    semester: Number(semester),
    division,
    academicYear,
    capacity: Number(capacity),
  });
  res.status(201).json(cls);
});

// GET /api/classes/unassigned-students  — the waiting queue, oldest sign-up first
// (must be ABOVE the "/:id" routes, or Express would treat the words as an id)
router.get("/unassigned-students", allowRoles("hod"), async (req, res) => {
  const students = await User.find(unassignedFilter(req.user.department))
    .select("name loginId email createdAt")
    .sort({ createdAt: 1 }); // first come, first served
  res.json(students);
});

// PATCH /api/classes/:id  — HOD changes the capacity
router.patch("/:id", allowRoles("hod"), async (req, res) => {
  const cls = await findMyClass(req, res);
  if (!cls) return;

  const capacity = Number(req.body.capacity);
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 200) {
    return res.status(400).json({ message: "Capacity must be between 1 and 200" });
  }
  const count = await User.countDocuments({ classRoom: cls._id });
  if (capacity < count) {
    return res.status(400).json({ message: `Capacity can't be less than the ${count} students already in the class` });
  }

  cls.capacity = capacity;
  await cls.save();
  res.json(cls);
});

// DELETE /api/classes/:id  — only if the class is empty
router.delete("/:id", allowRoles("hod"), async (req, res) => {
  const cls = await findMyClass(req, res);
  if (!cls) return;

  const count = await User.countDocuments({ classRoom: cls._id });
  if (count > 0) {
    return res.status(400).json({ message: `Remove the ${count} student(s) first` });
  }
  await cls.deleteOne();
  res.json({ message: "Class deleted" });
});

// GET /api/classes/:id/students  — students in a class
router.get("/:id/students", allowRoles("hod", "admin"), async (req, res) => {
  const cls = await findMyClass(req, res);
  if (!cls) return;

  const students = await User.find({ classRoom: cls._id })
    .select("name loginId email phone")
    .sort({ loginId: 1 });
  res.json(students);
});

// POST /api/classes/:id/students   body: { studentIds: [...] }  — add chosen students
router.post("/:id/students", allowRoles("hod"), async (req, res) => {
  const cls = await findMyClass(req, res);
  if (!cls) return;

  const ids = [...new Set(req.body.studentIds || [])];
  if (ids.length === 0) {
    return res.status(400).json({ message: "Select at least one student" });
  }

  const count = await User.countDocuments({ classRoom: cls._id });
  const free = cls.capacity - count;
  if (ids.length > free) {
    return res.status(400).json({ message: `Only ${free} seat(s) left in this class` });
  }

  const result = await User.updateMany(
    { _id: { $in: ids }, ...unassignedFilter(cls.department) },
    { classRoom: cls._id, department: cls.department }
  );
  res.json({ message: `${result.modifiedCount} student(s) added to the class` });
});

// POST /api/classes/:id/autofill  — fill empty seats from the FRONT of the queue (FCFS)
router.post("/:id/autofill", allowRoles("hod"), async (req, res) => {
  const cls = await findMyClass(req, res);
  if (!cls) return;

  const count = await User.countDocuments({ classRoom: cls._id });
  const free = cls.capacity - count;
  if (free <= 0) {
    return res.status(400).json({ message: "This class is already full" });
  }

  // Take the `free` earliest sign-ups — like dequeuing from a FIFO queue
  const queue = await User.find(unassignedFilter(cls.department))
    .sort({ createdAt: 1 })
    .limit(free)
    .select("_id");
  if (queue.length === 0) {
    return res.status(400).json({ message: "No unassigned students are waiting" });
  }

  await User.updateMany(
    { _id: { $in: queue.map((s) => s._id) } },
    { classRoom: cls._id, department: cls.department }
  );
  res.json({ message: `${queue.length} student(s) added in sign-up order` });
});

// DELETE /api/classes/:id/students/:studentId  — remove a student from the class
router.delete("/:id/students/:studentId", allowRoles("hod"), async (req, res) => {
  const cls = await findMyClass(req, res);
  if (!cls) return;

  const result = await User.updateOne(
    { _id: req.params.studentId, classRoom: cls._id },
    { classRoom: null }
  );
  if (result.matchedCount === 0) {
    return res.status(404).json({ message: "Student is not in this class" });
  }
  res.json({ message: "Student removed from the class" });
});

export default router;