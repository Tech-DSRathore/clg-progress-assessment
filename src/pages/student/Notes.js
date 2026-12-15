import { useEffect, useMemo, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";
import { downloadFile, fileErrorMessage, formatSize, fmtDate } from "../../utils/files";

export default function Notes() {
  const dialog = useDialog();
  const [notes, setNotes] = useState(null);
  const [subject, setSubject] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/notes/student")
      .then((res) => setNotes(res.data))
      .catch((err) => setError(err.response?.data?.message || "Could not load notes"));
  }, []);

  // HASH MAP: unique subjects for the filter
  const subjects = useMemo(() => {
    const map = new Map();
    (notes || []).forEach((n) => n.subject && map.set(n.subject._id, n.subject));
    return [...map.values()];
  }, [notes]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (notes || []).filter(
      (n) =>
        (!subject || n.subject?._id === subject) &&
        (!q || n.title.toLowerCase().includes(q) || n.module.toLowerCase().includes(q))
    );
  }, [notes, subject, search]);

  const download = async (n) => {
    try {
      await downloadFile(`/notes/${n._id}/file`, n.file.name);
    } catch (err) {
      dialog.alert({ type: "danger", title: "Download failed", message: await fileErrorMessage(err) });
    }
  };

  if (error) return <p className="error">{error}</p>;
  if (!notes) return <p>Loading...</p>;

  return (
    <div>
      <h2>Notes</h2>
      <div className="card att-controls">
        <label>
          Subject
          <select value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="">All subjects</option>
            {subjects.map((s) => <option key={s._id} value={s._id}>{s.code} {s.name}</option>)}
          </select>
        </label>
        <label>
          Search
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Title or module" />
        </label>
      </div>

      {shown.length === 0 ? (
        <div className="card"><p>No notes yet.</p></div>
      ) : (
        <div className="note-grid">
          {shown.map((n) => (
            <div key={n._id} className="card note-card">
              <div className="muted">{n.subject?.code} · {n.module || "General"}</div>
              <h3>{n.title}</h3>
              {n.description && <p>{n.description}</p>}
              <div className="muted">
                {n.file.name} · {formatSize(n.file.size)}<br />
                {n.uploadedBy?.name} · {fmtDate(n.createdAt)}
              </div>
              <button onClick={() => download(n)}>Download</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}