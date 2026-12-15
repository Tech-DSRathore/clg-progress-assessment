import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import authRoutes from "./routes/auth.js";
import adminRoutes from "./routes/admin.js";
import departmentRoutes from "./routes/departments.js";
import hodApplicationRoutes from "./routes/hodApplications.js";
import classRoutes from "./routes/classes.js";
import subjectRoutes from "./routes/subjects.js";
import teachingRoutes from "./routes/teaching.js";
import taskRoutes from "./routes/tasks.js";
import assessmentRoutes from "./routes/assessments.js";
import attendanceRoutes from "./routes/attendance.js";
import noteRoutes from "./routes/notes.js";
import assignmentRoutes from "./routes/assignments.js";
import noticeRoutes from "./routes/notices.js";
import requestRoutes from "./routes/requests.js";
import committeeRoutes from "./routes/committees.js";
import dashboardRoutes from "./routes/dashboard.js";

const app = express();

app.use(cors({ origin: "http://localhost:3000" }));
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/hod-applications", hodApplicationRoutes);
app.use("/api/classes", classRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/teaching", teachingRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/assessments", assessmentRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/notes", noteRoutes);
app.use("/api/assignments", assignmentRoutes);
app.use("/api/notices", noticeRoutes);
app.use("/api/requests", requestRoutes);
app.use("/api/committees", committeeRoutes);
app.use("/api/dashboard", dashboardRoutes);

app.get("/api/health", (req, res) => {
  res.json({
    server: "running",
    database: mongoose.connection.readyState === 1 ? "connected" : "not connected",
  });
});

// Error handler (must be last, after all routes)
app.use((err, req, res, next) => {
  // Upload errors (file too big, too many files)
  if (err.name === "MulterError") {
    const msg = err.code === "LIMIT_FILE_SIZE" ? "File is too large (max 10 MB)" : err.message;
    return res.status(400).json({ message: msg });
  }
  // Our own errors with a status (e.g. file type not allowed)
  if (err.statusCode) return res.status(err.statusCode).json({ message: err.message });

  if (err.code === 11000) return res.status(400).json({ message: "This already exists" });
  if (err.name === "CastError") return res.status(400).json({ message: "Invalid ID" });
  if (err.name === "ValidationError") return res.status(400).json({ message: err.message });

  console.error(err);
  res.status(500).json({
    message: process.env.NODE_ENV === "production" ? "Something went wrong on the server" : err.message,
  });
});

const PORT = process.env.PORT || 5000;

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB connected");
    app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error("MongoDB connection failed:", err.message);
    process.exit(1);
  });