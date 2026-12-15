import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";
import {
  ACCEPT, MAX_FILE_BYTES, downloadFile, fileErrorMessage, formatSize, fmtDate, daysUntil,
} from "../../utils/files";

const errMsg = (err) => err.response?.data?.message || "Something went wrong";

const STATUS = {
  pending:   { label: "To do",           cls: "st-grey" },
  overdue:   { label: "Overdue",         cls: "st-orange" },
  missed:    { label: "Missed",          cls: "st-red" },
  submitted: { label: "Submitted",       cls: "st-green" },
  late:      { label: "Submitted late",  cls: "st-orange" },
  graded:    { label: "Graded",          cls: "st-blue" },
};

const TABS = [
  { key: "todo", label: "To do", match: ["pending", "overdue"] },
  { key: "done", label: "Submitted", match: ["submitted", "late"] },
  { key: "graded", label: "Graded", match: ["graded"] },
  { key: "missed", label: "Missed", match: ["missed"] },
];

function dueText(d) {
  const n = daysUntil(d);
  if (n > 1) return `${n} days left`;
  if (n === 1) return "due tomorrow";
  if (n === 0) return "due today";
  return `${-n} day${n === -1 ? "" : "s"} ago`;
}

export default function SubmitWork() {
  const [list, setList] = useState(null);
  const [tab, setTab] = useState("todo");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get("/assignments/student");
      setList(res.data);
    } catch (err) {
      setError(errMsg(err));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const counts = useMemo(() => {
    const c = {};
    TABS.forEach((t) => (c[t.key] = (list || []).filter((a) => t.match.includes(a.status)).length));
    return c;
  }, [list]);

  if (error) return <p className="error">{error}</p>;
  if (!list) return <p>Loading...</p>;

  const current = TABS.find((t) => t.key === tab);
  const shown = list.filter((a) => current.match.includes(a.status));

  return (
    <div>
      <h2>Submit Work</h2>
      <div className="att-tabs">
        {TABS.map((t) => (
          <button key={t.key} className={tab === t.key ? "active" : ""} onClick={() => setTab(t.key)}>
            {t.label} ({counts[t.key]})
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="card"><p>Nothing here.</p></div>
      ) : (
        shown.map((a) => <AssignmentCard key={a._id} a={a} onDone={load} />)
      )}
    </div>
  );
}

function AssignmentCard({ a, onDone }) {
  const dialog = useDialog();
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [comment, setComment] = useState(a.submission?.comment || "");
  const [busy, setBusy] = useState(false);

  const sub = a.submission;
  const st = STATUS[a.status];
  const canSubmit = a.status !== "graded" && a.status !== "missed";

  const download = async (url, name) => {
    try {
      await downloadFile(url, name);
    } catch (err) {
      dialog.alert({ type: "danger", title: "Download failed", message: await fileErrorMessage(err) });
    }
  };

  const submit = async () => {
    if (!file) return dialog.alert({ type: "warning", title: "No file", message: "Choose a file first." });
    if (file.size > MAX_FILE_BYTES) {
      return dialog.alert({ type: "warning", title: "File too large", message: "Maximum size is 10 MB." });
    }
    if (sub) {
      const ok = await dialog.confirm({
        type: "warning",
        title: "Replace your submission?",
        message: `Your old file "${sub.file.name}" will be replaced.`,
        confirmText: "Replace",
      });
      if (!ok) return;
    }

    const fd = new FormData();
    fd.append("comment", comment);
    fd.append("file", file);

    setBusy(true);
    try {
      const res = await api.post(`/assignments/${a._id}/submit`, fd);
      setFile(null);
      setFileKey((k) => k + 1);
      await dialog.alert({ type: "success", title: "Done", message: res.data.message });
      onDone();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Could not submit", message: errMsg(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card assign-card">
      <div className="assign-head">
        <div>
          <div className="muted">{a.subject?.code} {a.subject?.name} · {a.createdBy?.name}</div>
          <h3>{a.title}</h3>
        </div>
        <span className={`st-badge ${st.cls}`}>{st.label}</span>
      </div>

      <p className={daysUntil(a.dueDate) < 0 && !sub ? "att-red" : "muted"}>
        Due {fmtDate(a.dueDate)} ({dueText(a.dueDate)}) · Max {a.maxMarks} marks
        {!a.allowLate && " · No late submissions"}
      </p>
      {a.description && <p>{a.description}</p>}
      {a.file && (
        <button onClick={() => download(`/assignments/${a._id}/file`, a.file.name)}>
          Download question ({formatSize(a.file.size)})
        </button>
      )}

      {/* My submission */}
      {sub && (
        <div className="assign-sub">
          <b>Your submission:</b> {sub.file.name} ({formatSize(sub.file.size)}) ·{" "}
          {new Date(sub.submittedAt).toLocaleString("en-IN")}
          {sub.late && <span className="att-red"> · late</span>}
          {" "}
          <button onClick={() => download(`/assignments/submissions/${sub._id}/file`, sub.file.name)}>
            View
          </button>
        </div>
      )}

      {/* Result */}
      {a.status === "graded" && (
        <div className="assign-result">
          <div className="att-big">{sub.marks} / {a.maxMarks}</div>
          {sub.feedback && <div><b>Feedback:</b> {sub.feedback}</div>}
        </div>
      )}

      {/* Submit / resubmit */}
      {canSubmit && (
        <div className="assign-upload">
          <input key={fileKey} type="file" accept={ACCEPT} onChange={(e) => setFile(e.target.files[0] || null)} />
          <input
            value={comment} onChange={(e) => setComment(e.target.value)}
            placeholder="Comment for teacher (optional)" maxLength={500}
          />
          <button onClick={submit} disabled={busy}>
            {busy ? "Uploading..." : sub ? "Resubmit" : a.status === "overdue" ? "Submit late" : "Submit"}
          </button>
        </div>
      )}
      {a.status === "missed" && <p className="att-red">The due date passed and late submissions are closed.</p>}
    </div>
  );
}