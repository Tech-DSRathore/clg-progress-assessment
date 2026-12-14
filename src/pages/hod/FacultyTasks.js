import { useEffect, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";
import { STATUS_LABEL, PRIORITY_LABEL, isOverdue, formatDate } from "../../utils/taskHelpers";
import { useAuth } from "../../context/AuthContext";

const EMPTY = { assignedTo: "", title: "", priority: "medium", dueDate: "", description: "" };

export default function FacultyTasks() {
  const { user } = useAuth();
  const dialog = useDialog();
  const [teachers, setTeachers] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [statusFilter, setStatusFilter] = useState("");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  // Teachers of this department, EXCEPT me (the HOD)
  useEffect(() => {
    api
      .get("/teaching/teachers")
      .then((res) => setTeachers(res.data.filter((t) => t.department && t._id !== user.id)))
      .catch(() => {});
  }, [user.id]);

  useEffect(() => {
    api
      .get("/tasks")
      .then((res) => setTasks(res.data))
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, [reload]);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function giveTask(e) {
    e.preventDefault();
    setError("");
    try {
      await api.post("/tasks", form);
      const title = form.title;
      setForm({ ...EMPTY, assignedTo: form.assignedTo });
      setReload((n) => n + 1);
      await dialog.alert({ type: "success", message: `Task "${title}" given successfully` });
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  }

  async function remove(t) {
    const ok = await dialog.confirm({
      title: "Delete task?",
      message: `"${t.title}" given to ${t.assignedTo?.name} will be deleted.`,
      confirmText: "Delete",
    });
    if (!ok) return;

    try {
      await api.delete(`/tasks/${t._id}`);
      setReload((n) => n + 1);
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  }

  const shown = statusFilter ? tasks.filter((t) => t.status === statusFilter) : tasks;
  const overdueCount = tasks.filter(isOverdue).length;

  return (
    <div>
      <h1>Faculty Tasks</h1>

      <form className="card form" onSubmit={giveTask}>
        <div className="two-col">
          <div>
            <label>Teacher</label>
            <select value={form.assignedTo} onChange={update("assignedTo")} required>
              <option value="">-- choose --</option>
              {teachers.map((t) => (
                <option key={t._id} value={t._id}>{t.name} ({t.loginId})</option>
              ))}
            </select>
          </div>
          <div>
            <label>Priority</label>
            <select value={form.priority} onChange={update("priority")}>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>
        <label>Task</label>
        <input placeholder="e.g. Exam duty – Block A" value={form.title} onChange={update("title")} required />
        <label>Due date (optional)</label>
        <input type="date" value={form.dueDate} onChange={update("dueDate")} />
        <label>Details (optional)</label>
        <textarea rows="2" value={form.description} onChange={update("description")} />
        <button>Give task</button>
      </form>

      {teachers.length === 0 && (
        <p className="muted">No teachers in your department yet. Assign a teacher on <b>Assign Faculty</b> first.</p>
      )}
      {error && <p className="error">{error}</p>}

      <div className="form-row section-gap">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All tasks</option>
          <option value="pending">Pending</option>
          <option value="in_progress">In progress</option>
          <option value="done">Done</option>
        </select>
        <span className="muted">
          {tasks.length} task(s){overdueCount > 0 && <> · <span className="overdue">{overdueCount} overdue</span></>}
        </span>
      </div>

      <table>
        <thead>
          <tr><th>Task</th><th>Teacher</th><th>Priority</th><th>Due</th><th>Status</th><th></th></tr>
        </thead>
        <tbody>
          {shown.map((t) => (
            <tr key={t._id}>
              <td>
                <b>{t.title}</b>
                {t.description && <div className="muted note">{t.description}</div>}
              </td>
              <td>{t.assignedTo?.name}</td>
              <td><span className={`priority ${t.priority}`}>{PRIORITY_LABEL[t.priority]}</span></td>
              <td className={isOverdue(t) ? "overdue" : ""}>
                {formatDate(t.dueDate)}{isOverdue(t) && " (overdue)"}
              </td>
              <td><span className={`status ${t.status}`}>{STATUS_LABEL[t.status]}</span></td>
              <td><button className="small danger" onClick={() => remove(t)}>Delete</button></td>
            </tr>
          ))}
          {shown.length === 0 && (
            <tr><td colSpan="6" className="muted">No tasks</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}