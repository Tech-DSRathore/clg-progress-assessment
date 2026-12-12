import { useEffect, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";
import { STATUS_LABEL, PRIORITY_LABEL, isOverdue, formatDate } from "../../utils/taskHelpers";

export default function MyTasks() {
  const dialog = useDialog();
  const [tasks, setTasks] = useState([]);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    api
      .get("/tasks")
      .then((res) => setTasks(res.data)) // already in priority-queue order
      .catch((err) => setError(err.response?.data?.message || err.message));
  }, [reload]);

  async function changeStatus(t, status) {
    // Marking as done asks first
    if (status === "done") {
      const ok = await dialog.confirm({
        type: "warning",
        title: "Mark as done?",
        message: `"${t.title}" will be marked as completed and your HOD will see it.`,
        confirmText: "Mark done",
      });
      if (!ok) return;
    }

    setError("");
    try {
      await api.patch(`/tasks/${t._id}/status`, { status });
      setReload((n) => n + 1); // re-sort: done tasks move to the bottom
      if (status === "done") {
        await dialog.alert({ type: "success", message: "Task marked as done 🎉" });
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    }
  }

  const open = tasks.filter((t) => t.status !== "done").length;

  return (
    <div>
      <h1>My Tasks</h1>
      <p className="muted">{open} open task(s). Sorted by priority, then due date.</p>
      {error && <p className="error">{error}</p>}

      {tasks.length === 0 && <div className="card muted">No tasks from your HOD yet. 🎉</div>}

      {tasks.map((t) => (
        <div key={t._id} className={`card task-card section-gap ${t.status === "done" ? "done" : ""}`}>
          <div className="task-head">
            <div>
              <span className={`priority ${t.priority}`}>{PRIORITY_LABEL[t.priority]}</span>{" "}
              <b>{t.title}</b>
            </div>
            <select value={t.status} onChange={(e) => changeStatus(t, e.target.value)}>
              <option value="pending">{STATUS_LABEL.pending}</option>
              <option value="in_progress">{STATUS_LABEL.in_progress}</option>
              <option value="done">{STATUS_LABEL.done}</option>
            </select>
          </div>
          {t.description && <p className="statement">{t.description}</p>}
          <p className="muted note">
            From {t.assignedBy?.name} · Due{" "}
            <span className={isOverdue(t) ? "overdue" : ""}>
              {formatDate(t.dueDate)}{isOverdue(t) && " (overdue)"}
            </span>
            {t.completedAt && <> · Completed {formatDate(t.completedAt)}</>}
          </p>
        </div>
      ))}
    </div>
  );
}