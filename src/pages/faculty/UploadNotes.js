import { useCallback, useEffect, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";
import ClassSubjectPicker from "../../components/ClassSubjectPicker";
import { ACCEPT, MAX_FILE_BYTES, downloadFile, fileErrorMessage, formatSize, fmtDate } from "../../utils/files";

const errMsg = (err) => err.response?.data?.message || "Something went wrong";
const EMPTY = { title: "", module: "", description: "" };

export default function UploadNotes() {
  const dialog = useDialog();
  const [current, setCurrent] = useState(null);
  const [notes, setNotes] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0); // changing it clears the <input type="file">
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!current) return setNotes([]);
    try {
      const res = await api.get("/notes", {
        params: { classRoom: current.classRoom._id, subject: current.subject._id },
      });
      setNotes(res.data);
      setError("");
    } catch (err) {
      setError(errMsg(err));
    }
  }, [current]);

  useEffect(() => { load(); }, [load]);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const upload = async (e) => {
    e.preventDefault();
    if (!file) return dialog.alert({ type: "warning", title: "No file", message: "Choose a file to upload." });
    if (file.size > MAX_FILE_BYTES) {
      return dialog.alert({ type: "warning", title: "File too large", message: "Maximum size is 10 MB." });
    }

    // Text fields first, file last
    const fd = new FormData();
    fd.append("classRoom", current.classRoom._id);
    fd.append("subject", current.subject._id);
    fd.append("title", form.title);
    fd.append("module", form.module);
    fd.append("description", form.description);
    fd.append("file", file);

    setBusy(true);
    try {
      const res = await api.post("/notes", fd);
      setForm(EMPTY);
      setFile(null);
      setFileKey((k) => k + 1);
      await dialog.alert({ type: "success", title: "Uploaded", message: res.data.message });
      load();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Upload failed", message: errMsg(err) });
    } finally {
      setBusy(false);
    }
  };

  const download = async (n) => {
    try {
      await downloadFile(`/notes/${n._id}/file`, n.file.name);
    } catch (err) {
      dialog.alert({ type: "danger", title: "Download failed", message: await fileErrorMessage(err) });
    }
  };

  const remove = async (n) => {
    const ok = await dialog.confirm({
      type: "danger",
      title: "Delete notes?",
      message: `"${n.title}" will be removed for all students.`,
      confirmText: "Delete",
    });
    if (!ok) return;
    try {
      const res = await api.delete(`/notes/${n._id}`);
      await dialog.alert({ type: "success", title: "Deleted", message: res.data.message });
      load();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Could not delete", message: errMsg(err) });
    }
  };

  const modules = current?.subject?.modules || [];

  return (
    <div>
      <h2>Upload Notes</h2>
      <ClassSubjectPicker onChange={setCurrent} />
      {error && <p className="error">{error}</p>}

      {current && (
        <>
          <form className="card file-form" onSubmit={upload}>
            <h3>New notes</h3>
            <label>
              Title *
              <input name="title" value={form.title} onChange={change} maxLength={150} required />
            </label>
            <label>
              Module
              {modules.length > 0 ? (
                <select name="module" value={form.module} onChange={change}>
                  <option value="">-- general --</option>
                  {modules.map((m) => (
                    <option key={m.number} value={`Module ${m.number} - ${m.title}`}>
                      Module {m.number} - {m.title}
                    </option>
                  ))}
                </select>
              ) : (
                <input name="module" value={form.module} onChange={change} placeholder="e.g. Module 2" />
              )}
            </label>
            <label className="full">
              Description
              <textarea name="description" value={form.description} onChange={change} rows={2} maxLength={1000} />
            </label>
            <label className="full">
              File * <span className="muted">(PDF, Word, PPT, Excel, ZIP, image, TXT, max 10 MB)</span>
              <input key={fileKey} type="file" accept={ACCEPT} onChange={(e) => setFile(e.target.files[0] || null)} />
            </label>
            {file && <p className="muted full">Selected: {file.name} ({formatSize(file.size)})</p>}
            <div className="full">
              <button type="submit" disabled={busy}>{busy ? "Uploading..." : "Upload notes"}</button>
            </div>
          </form>

          <div className="card">
            <h3>Uploaded ({notes.length})</h3>
            {notes.length === 0 ? (
              <p>No notes uploaded for this class yet.</p>
            ) : (
              <table className="marks-table">
                <thead>
                  <tr><th>Title</th><th>File</th><th>By</th><th>Date</th><th></th></tr>
                </thead>
                <tbody>
                  {notes.map((n) => (
                    <tr key={n._id}>
                      <td>
                        <b>{n.title}</b>
                        {n.module && <div className="muted">{n.module}</div>}
                        {n.description && <div className="muted">{n.description}</div>}
                      </td>
                      <td>{n.file.name}<div className="muted">{formatSize(n.file.size)}</div></td>
                      <td>{n.uploadedBy?.name}</td>
                      <td>{fmtDate(n.createdAt)}</td>
                      <td className="att-actions">
                        <button onClick={() => download(n)}>Download</button>
                        <button className="danger" onClick={() => remove(n)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}