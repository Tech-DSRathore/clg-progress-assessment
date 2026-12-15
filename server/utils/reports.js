import User from "../models/User.js";
import Subject from "../models/Subject.js";
import Assessment from "../models/Assessment.js";
import Mark from "../models/Mark.js";
import AttendanceSession from "../models/AttendanceSession.js";

export const LIMITS = { attendance: 75, pass: 40 }; // below these = "at risk"

const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : null);

// ---------------------------------------------------------------------
// PURE FUNCTION (no database): turn raw rows into one report per student.
// Every list is walked ONCE, using hash maps for O(1) lookups.
// ---------------------------------------------------------------------
export function buildReports({ students, sessions, tests, marks, subjects }) {
  const subjectMap = new Map(subjects.map((s) => [String(s._id), s]));
  const testMap = new Map(tests.map((t) => [String(t._id), t]));

  // studentId → { att: Map(subjectId → {total, attended}), marks: Map(subjectId → {scored, max, tests}) }
  const acc = new Map(students.map((s) => [String(s._id), { att: new Map(), marks: new Map() }]));

  // Attendance: one pass over every record of every lecture
  for (const session of sessions) {
    const subjectId = String(session.subject);
    for (const r of session.records) {
      const a = acc.get(String(r.student));
      if (!a) continue; // student left the class
      const row = a.att.get(subjectId) || { total: 0, attended: 0 };
      row.total++;
      if (r.present) row.attended++;
      a.att.set(subjectId, row);
    }
  }

  // Marks: one pass over every mark of published tests (final = marks + grace)
  for (const m of marks) {
    const a = acc.get(String(m.student));
    const test = testMap.get(String(m.assessment));
    if (!a || !test || m.absent || m.marks === null || m.marks === undefined) continue;
    const subjectId = String(test.subject);
    const row = a.marks.get(subjectId) || { scored: 0, max: 0, tests: 0 };
    row.scored += m.marks + (m.grace || 0);
    row.max += test.maxMarks;
    row.tests++;
    a.marks.set(subjectId, row);
  }

  return students.map((student) => {
    const { att, marks: mk } = acc.get(String(student._id));
    const ids = new Set([...att.keys(), ...mk.keys()]);

    let totalLectures = 0, attended = 0, scored = 0, max = 0;
    const subjectsOut = [...ids].map((id) => {
      const a = att.get(id) || { total: 0, attended: 0 };
      const m = mk.get(id) || { scored: 0, max: 0, tests: 0 };
      totalLectures += a.total; attended += a.attended; scored += m.scored; max += m.max;
      return {
        subject: subjectMap.get(id) || { _id: id, code: "?", name: "Unknown" },
        attendance: pct(a.attended, a.total),
        attended: a.attended,
        lectures: a.total,
        marksPercent: pct(m.scored, m.max),
        tests: m.tests,
      };
    }).sort((x, y) => String(x.subject.code).localeCompare(String(y.subject.code)));

    const attendance = pct(attended, totalLectures);
    const marksPercent = pct(scored, max);

    const risks = [];
    if (attendance !== null && attendance < LIMITS.attendance) risks.push(`Attendance ${attendance}%`);
    if (marksPercent !== null && marksPercent < LIMITS.pass) risks.push(`Marks ${marksPercent}%`);
    subjectsOut.forEach((s) => {
      if (s.attendance !== null && s.attendance < LIMITS.attendance && !(attendance < LIMITS.attendance)) {
        risks.push(`${s.subject.code} attendance ${s.attendance}%`);
      }
      if (s.marksPercent !== null && s.marksPercent < LIMITS.pass && !(marksPercent < LIMITS.pass)) {
        risks.push(`${s.subject.code} marks ${s.marksPercent}%`);
      }
    });

    return {
      student: { _id: student._id, name: student.name, loginId: student.loginId, classRoom: student.classRoom },
      attendance,
      attended,
      totalLectures,
      marksPercent,
      subjects: subjectsOut,
      risks,
      atRisk: risks.length > 0,
    };
  });
}

// ---------------------------------------------------------------------
// Load everything for some classes (a fixed number of queries, however
// many students) and build their reports.
// ---------------------------------------------------------------------
export async function classReports(classIds, onlyStudentId = null) {
  const studentFilter = { role: "student", classRoom: { $in: classIds } };
  if (onlyStudentId) studentFilter._id = onlyStudentId;

  const [students, sessions, tests] = await Promise.all([
    User.find(studentFilter).select("name loginId classRoom").sort({ loginId: 1 }).lean(),
    AttendanceSession.find({ classRoom: { $in: classIds } }).select("classRoom subject records").lean(),
    Assessment.find({ classRoom: { $in: classIds }, published: true }).select("classRoom subject maxMarks").lean(),
  ]);

  const markFilter = { assessment: { $in: tests.map((t) => t._id) } };
  if (onlyStudentId) markFilter.student = onlyStudentId;

  const subjectIds = [...new Set([...sessions, ...tests].map((x) => String(x.subject)))];
  const [marks, subjects] = await Promise.all([
    Mark.find(markFilter).select("assessment student marks absent grace").lean(),
    Subject.find({ _id: { $in: subjectIds } }).select("code name").lean(),
  ]);

  return buildReports({ students, sessions, tests, marks, subjects });
}

// Average of a field, ignoring nulls
export const avg = (rows, key) => {
  const vals = rows.map((r) => r[key]).filter((v) => v !== null && v !== undefined);
  return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
};
