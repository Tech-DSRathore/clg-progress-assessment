import TeachingAssignment from "../models/TeachingAssignment.js";

export const TEACHERS = ["faculty", "hod"];

// Today as "YYYY-MM-DD" in India time (works the same on your laptop and on a UTC server)
export const todayString = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

// Does this teacher teach this subject to this class?
export const teaches = (userId, classRoom, subject) =>
  TeachingAssignment.exists({ classRoom, subject, faculty: userId });

// Is this student in this class?
export const inClass = (user, classRoom) =>
  !!user.classRoom && String(user.classRoom) === String(classRoom);