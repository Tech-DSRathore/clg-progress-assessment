import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../api";
import { useAuth } from "../context/AuthContext";
import { useDialog } from "../context/DialogContext";
import { announceNoticesChanged } from "../components/NoticeBadge";
import {
  ACCEPT, MAX_FILE_BYTES, downloadFile, fileErrorMessage, formatSize, fmtDate, todayString,
} from "../utils/files";

const errMsg = (err) => err.response?.data?.message || "Something went wrong";

const CATEGORY = {
  general: { label: "General", cls: "st-grey" },
  exam:    { label: "Exam",    cls: "st-blue" },
  event:   { label: "Event",   cls: "st-green" },
  holiday: { label: "Holiday", cls: "st-orange" },
  urgent:  { label: "Urgent",  cls: "st-red" },
};

const AUDIENCE_LABEL = { everyone: "Everyone", students: "Students & parents", staff: "Staff only" };

function scopeLabel(n) {
  if (n.scope === "college") {
    return n.audience === "everyone" ? "College" : `College · ${AUDIENCE_LABEL[n.audience]}`;
  }
  if (n.scope === "department") {
    const d = `Dept ${n.department?.code || ""}`;
    return n.audience === "everyone" ? d : `${d} · ${AUDIENCE_LABEL[n.audience]}`;
  }
  return `Class Sem ${n.classRoom?.semester}-${n.classRoom?.division}`;
}

async function downloadAttachment(n, dialog) {
  try {
    await downloadFile(`/notices/${n._id}/file`, n.file.name);
  } catch (err) {
    dialog.alert({ type: "danger", title: "Download failed", message: await fileErrorMessage(err) });
  }
}

// =====================================================================
export default function Notices() {
  const { user } = useAuth();
  const canPost = ["admin", "hod", "faculty"].includes(user.role);
  const [tab, setTab] = useState("inbox");

  return (
    <div>
      <h2>{user.role === "admin" ? "College Notices" : user.role === "faculty" ? "Class Notices" : "Notices"}</h2>

      {canPost && (
        <div className="att-tabs">
          <button className={tab === "inbox" ? "active" : ""} onClick={() => setTab("inbox")}>Notices</button>
          <button className={tab === "post" ? "active" : ""} onClick={() => setTab("post")}>Post notice</button>
          <button className={tab === "mine" ? "active" : ""} onClick={() => setTab("mine")}>My posts</button>
        </div>
      )}

      {tab === "inbox" && <Inbox />}
      {tab === "post" && <PostNotice onPosted={() => setTab("mine")} />}
      {tab === "mine" && <MyPosts />}
    </div>
  );
}

// =================== INBOX ===================
function Inbox() {
  const dialog = useDialog();
  const [list, setList] = useState(null);
  const [category, setCategory] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get("/notices");
      setList(res.data);
    } catch (err) {
      setError(errMsg(err));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const markRead = async (n) => {
    if (n.read) return;
    try {
      await api.post(`/notices/${n._id}/read`);
      setList((prev) => prev.map((x) => (x._id === n._id ? { ...x, read: true } : x)));
      announceNoticesChanged();
    } catch {
      /* not important enough to show a popup */
    }
  };

  const readAll = async () => {
    try {
      const res = await api.post("/notices/read-all");
      setList((prev) => prev.map((x) => ({ ...x, read: true })));
      announceNoticesChanged();
      dialog.alert({ type: "success", title: "Done", message: res.data.message });
    } catch (err) {
      dialog.alert({ type: "danger", title: "Error", message: errMsg(err) });
    }
  };

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (list || []).filter(
      (n) =>
        (!category || n.category === category) &&
        (!unreadOnly || !n.read) &&
        (!q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q))
    );
  }, [list, category, unreadOnly, search]);

  if (error) return <p className="error">{error}</p>;
  if (!list) return <p>Loading...</p>;

  const unread = list.filter((n) => !n.read).length;

  return (
    <>
      <div className="card att-controls">
        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All</option>
            {Object.entries(CATEGORY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
        <label>
          Search
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Title or text" />
        </label>
        <label className="check-inline">
          <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
          Unread only ({unread})
        </label>
        {unread > 0 && <button onClick={readAll}>Mark all as read</button>}
      </div>

      {shown.length === 0 ? (
        <div className="card"><p>No notices.</p></div>
      ) : (
        shown.map((n) => <NoticeCard key={n._id} n={n} onRead={markRead} />)
      )}
    </>
  );
}

function NoticeCard({ n, onRead }) {
  const dialog = useDialog();
  const [open, setOpen] = useState(false);
  const long = n.body.length > 220;
  const cat = CATEGORY[n.category] || CATEGORY.general;

  const toggle = () => {
    setOpen(!open);
    onRead(n); // opening = read
  };

  return (
    <div className={`card notice-card ${n.read ? "" : "is-unread"} ${n.category === "urgent" ? "is-urgent" : ""}`}>
      <div className="notice-top">
        <div className="notice-tags">
          {n.pinned && <span title="Pinned">📌</span>}
          <span className={`st-badge ${cat.cls}`}>{cat.label}</span>
          <span className="muted">{scopeLabel(n)}</span>
          {!n.read && <span className="new-tag">NEW</span>}
        </div>
        <span className="muted">{fmtDate(n.createdAt)}</span>
      </div>

      <h3 className="notice-title" onClick={toggle}>{n.title}</h3>

      <p className="notice-body">
        {long && !open ? `${n.body.slice(0, 220)}…` : n.body}
      </p>

      <div className="notice-foot">
        <span className="muted">
          By {n.createdBy?.name} ({n.createdBy?.role})
          {n.expiresOn && ` · Shown until ${fmtDate(n.expiresOn)}`}
        </span>
        <div className="att-actions">
          {n.file && (
            <button onClick={() => { onRead(n); downloadAttachment(n, dialog); }}>
              📎 {n.file.name} ({formatSize(n.file.size)})
            </button>
          )}
          {long && <button onClick={toggle}>{open ? "Show less" : "Read more"}</button>}
          {!long && !n.read && <button onClick={() => onRead(n)}>Mark as read</button>}
        </div>
      </div>
    </div>
  );
}

// =================== POST ===================
const EMPTY = {
  title: "", body: "", category: "general", audience: "everyone",
  scope: "", classRoom: "", pinned: false, expiresOn: "",
};

function PostNotice({ onPosted }) {
  const { user } = useAuth();
  const dialog = useDialog();
  const role = user.role;

  const [form, setForm] = useState({ ...EMPTY, scope: role === "hod" ? "department" : role === "admin" ? "college" : "class" });
  const [targets, setTargets] = useState({ canDepartment: false, classes: [] });
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (role === "admin") return;
    api.get("/notices/targets").then((res) => setTargets(res.data)).catch(() => {});
  }, [role]);

  const change = (e) => {
    const { name, value, type, checked } = e.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
  };

  const showAudience = role === "admin" || (role === "hod" && form.scope === "department");
  const showClass = form.scope === "class";

  const submit = async (e) => {
    e.preventDefault();
    if (showClass && !form.classRoom) {
      return dialog.alert({ type: "warning", title: "Choose a class", message: "Select which class gets this notice." });
    }
    if (file && file.size > MAX_FILE_BYTES) {
      return dialog.alert({ type: "warning", title: "File too large", message: "Maximum size is 10 MB." });
    }

    const where =
      form.scope === "college" ? "the whole college"
      : form.scope === "department" ? "your department"
      : "the selected class";
    const ok = await dialog.confirm({
      type: form.category === "urgent" ? "warning" : "info",
      title: "Post this notice?",
      message: `"${form.title}" will be sent to ${where}.`,
      confirmText: "Post",
    });
    if (!ok) return;

    const fd = new FormData();
    fd.append("title", form.title);
    fd.append("body", form.body);
    fd.append("category", form.category);
    fd.append("scope", form.scope);
    fd.append("audience", form.audience);
    if (showClass) fd.append("classRoom", form.classRoom);
    fd.append("pinned", String(form.pinned));
    if (form.expiresOn) fd.append("expiresOn", form.expiresOn);
    if (file) fd.append("file", file);

    setBusy(true);
    try {
      const res = await api.post("/notices", fd);
      announceNoticesChanged();
      await dialog.alert({ type: "success", title: "Posted", message: res.data.message });
      onPosted();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Could not post", message: errMsg(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card file-form" onSubmit={submit}>
      <h3>New notice</h3>

      {/* Where */}
      {role === "hod" && (
        <label>
          Send to
          <select name="scope" value={form.scope} onChange={change}>
            {targets.canDepartment && <option value="department">Whole department</option>}
            <option value="class">One class</option>
          </select>
        </label>
      )}
      {role === "admin" && <p className="full muted">This notice goes to the whole college.</p>}

      {showClass && (
        <label>
          Class
          <select name="classRoom" value={form.classRoom} onChange={change}>
            <option value="">-- choose --</option>
            {targets.classes.map((c) => (
              <option key={c._id} value={c._id}>
                Sem {c.semester}-{c.division} ({c.academicYear})
              </option>
            ))}
          </select>
          {targets.classes.length === 0 && <span className="muted">No classes available.</span>}
        </label>
      )}

      {showAudience && (
        <label>
          Who can see it
          <select name="audience" value={form.audience} onChange={change}>
            <option value="everyone">Everyone</option>
            <option value="students">Students &amp; parents only</option>
            <option value="staff">Staff only</option>
          </select>
        </label>
      )}

      {/* What */}
      <label className="full">
        Title *
        <input name="title" value={form.title} onChange={change} maxLength={150} required />
      </label>
      <label className="full">
        Notice *
        <textarea name="body" value={form.body} onChange={change} rows={6} maxLength={5000} required />
        <span className="muted">{form.body.length} / 5000</span>
      </label>

      <label>
        Category
        <select name="category" value={form.category} onChange={change}>
          {Object.entries(CATEGORY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </label>
      <label>
        Show until <span className="muted">(optional)</span>
        <input type="date" name="expiresOn" value={form.expiresOn} min={todayString()} onChange={change} />
      </label>
      <label className="check">
        <input type="checkbox" name="pinned" checked={form.pinned} onChange={change} />
        📌 Pin to top
      </label>
      <label className="full">
        Attachment <span className="muted">(optional, max 10 MB)</span>
        <input type="file" accept={ACCEPT} onChange={(e) => setFile(e.target.files[0] || null)} />
      </label>

      <div className="full">
        <button type="submit" disabled={busy}>{busy ? "Posting..." : "Post notice"}</button>
      </div>
    </form>
  );
}

// =================== MY POSTS ===================
function MyPosts() {
  const dialog = useDialog();
  const [list, setList] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get("/notices/mine");
      setList(res.data);
    } catch (err) {
      setError(errMsg(err));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const remove = async (n) => {
    const ok = await dialog.confirm({
      type: "danger",
      title: "Delete notice?",
      message: `"${n.title}" will be removed for everyone.`,
      confirmText: "Delete",
    });
    if (!ok) return;
    try {
      const res = await api.delete(`/notices/${n._id}`);
      announceNoticesChanged();
      await dialog.alert({ type: "success", title: "Deleted", message: res.data.message });
      load();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Could not delete", message: errMsg(err) });
    }
  };

  if (error) return <p className="error">{error}</p>;
  if (!list) return <p>Loading...</p>;

  return (
    <div className="card">
      {list.length === 0 ? (
        <p>You haven't posted any notices yet.</p>
      ) : (
        <table className="marks-table">
          <thead>
            <tr><th>Title</th><th>Sent to</th><th>Posted</th><th>Seen by</th><th></th></tr>
          </thead>
          <tbody>
            {list.map((n) => {
              const expired = n.expiresOn && n.expiresOn < todayString();
              return (
                <tr key={n._id} className={expired ? "row-absent" : ""}>
                  <td>
                    {n.pinned && "📌 "}<b>{n.title}</b>
                    <div>
                      <span className={`st-badge ${(CATEGORY[n.category] || CATEGORY.general).cls}`}>
                        {(CATEGORY[n.category] || CATEGORY.general).label}
                      </span>
                      {expired && <span className="muted"> · expired</span>}
                    </div>
                  </td>
                  <td>{scopeLabel(n)}</td>
                  <td>{fmtDate(n.createdAt)}</td>
                  <td>{n.seenBy}</td>
                  <td><button className="danger" onClick={() => remove(n)}>Delete</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}