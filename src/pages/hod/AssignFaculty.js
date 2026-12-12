import { useEffect, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";

const EMPTY = { classRoom: "", subject: "", faculty: "" };

export default function AssignFaculty() {
  const dialog = useDialog();
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [list, setList] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  // Dropdown data (once)
  useEffect(() => {
    Promise.all([api.get("/classes"), api.get("/subjects"), api.get("/teaching/teachers")])
      .then(([c, s, t]) => {
        setClasses(c.data);
        setSubjects(s.data);
        setTeachers(t.data);
      })
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, []);

  // Current assignments
  useEffect(() => {
    api
      .get("/teaching")
      .then((res) => setList(res.data))
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, [reload]);

  const cls = classes.find((c) => c._id === form.classRoom);
  // Only subjects of the SAME semester as the chosen class
  const subjectOptions = cls ? subjects.filter((s) => s.semester === cls.semester) : [];

  // HASH MAP: "classId|subjectId" → current teacher's name (O(1) lookup)
  const assignedMap = new Map(
    list.map((a) => [`${a.classRoom?._id}|${a.subject?._id}`, a.faculty?.name])
  );

  async function assign(e) {
    e.preventDefault();
    setError("");

    // Replacing an existing teacher? Ask first.
    const current = assignedMap.get(`${form.classRoom}|${form.subject}`);
    if (current) {
      const ok = await dialog.confirm({
        type: "warning",
        title: "Replace teacher?",
        message: `${current} already teaches this subject to this class. Replace them?`,
        confirmText: "Replace",
      });
      if (!ok) return;
    }

    try {
      const res = await api.post("/teaching", form);
      setForm({ ...form, subject: "", faculty: "" }); // keep the class selected
      setReload((n) => n + 1);
      await dialog.alert({ type: "success", message: res.data.message });
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  }

  async function remove(a) {
    const ok = await dialog.confirm({
      title: "Remove teacher?",
      message: `${a.faculty?.name} will no longer teach ${a.subject?.code} to Sem ${a.classRoom?.semester} - ${a.classRoom?.division}.`,
      confirmText: "Remove",
    });
    if (!ok) return;

    setError("");
    try {
      await api.delete(`/teaching/${a._id}`);
      setReload((n) => n + 1);
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  }

  return (
    <div>
      <h1>Assign Faculty</h1>
      <p className="muted">Choose who teaches each subject to each class. Assigning again replaces the teacher.</p>

      <form className="card form-row" onSubmit={assign}>
        <select value={form.classRoom} required
                onChange={(e) => setForm({ classRoom: e.target.value, subject: "", faculty: form.faculty })}>
          <option value="">-- class --</option>
          {classes.map((c) => (
            <option key={c._id} value={c._id}>Sem {c.semester} - {c.division} ({c.academicYear})</option>
          ))}
        </select>

        <select value={form.subject} required disabled={!cls}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}>
          <option value="">{cls ? "-- subject --" : "Pick a class first"}</option>
          {subjectOptions.map((s) => {
            const current = assignedMap.get(`${form.classRoom}|${s._id}`);
            return (
              <option key={s._id} value={s._id}>
                {s.code} - {s.name} {current ? `(now: ${current})` : ""}
              </option>
            );
          })}
        </select>

        <select value={form.faculty} required
                onChange={(e) => setForm({ ...form, faculty: e.target.value })}>
          <option value="">-- teacher --</option>
          {teachers.map((t) => (
            <option key={t._id} value={t._id}>
              {t.name} ({t.loginId}){t.department ? "" : " · new"}
            </option>
          ))}
        </select>

        <button className="small">Assign</button>
      </form>

      {cls && subjectOptions.length === 0 && (
        <p className="muted">No Semester {cls.semester} subjects yet. Add them on <b>Subjects & Modules</b>.</p>
      )}
      {error && <p className="error">{error}</p>}

      <table>
        <thead>
          <tr><th>Class</th><th>Subject</th><th>Teacher</th><th></th></tr>
        </thead>
        <tbody>
          {list.map((a) => (
            <tr key={a._id}>
              <td>
                {a.classRoom
                  ? `Sem ${a.classRoom.semester} - ${a.classRoom.division} (${a.classRoom.academicYear})`
                  : <span className="muted">deleted class</span>}
              </td>
              <td>
                {a.subject ? <><b className="mono">{a.subject.code}</b> {a.subject.name}</> : <span className="muted">deleted subject</span>}
              </td>
              <td>{a.faculty ? `${a.faculty.name} (${a.faculty.loginId})` : "-"}</td>
              <td><button className="small danger" onClick={() => remove(a)}>Remove</button></td>
            </tr>
          ))}
          {list.length === 0 && (
            <tr><td colSpan="4" className="muted">No assignments yet.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}