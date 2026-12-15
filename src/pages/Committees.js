import { useCallback, useEffect, useState } from "react";
import api from "../api";
import { useAuth } from "../context/AuthContext";
import { useDialog } from "../context/DialogContext";

const errMsg = (err) => err.response?.data?.message || "Something went wrong";

const STATUS = {
  pending: { label: "Pending", cls: "st-orange" },
  approved: { label: "Approved", cls: "st-green" },
  accepted: { label: "Member", cls: "st-green" },
  rejected: { label: "Rejected", cls: "st-red" },
};

// One page for everyone: what you see depends on your role
export default function Committees() {
  const { user } = useAuth();
  return user.role === "student" ? <StudentCommittees /> : <StaffCommittees />;
}

// =====================================================================
// STUDENT: browse + apply + my committees
// =====================================================================
function StudentCommittees() {
  const dialog = useDialog();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("browse");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get("/committees/student");
      setData(res.data);
    } catch (err) {
      setError(errMsg(err));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const apply = async (c) => {
    const statement = await dialog.prompt({
      title: `Apply to ${c.name}`,
      message: "Why do you want to join, and what can you contribute? (at least 20 characters)",
      placeholder: "e.g. I design posters in Figma and want to help with event promotion…",
      confirmText: "Apply",
      required: true,
    });
    if (statement === null || statement === undefined) return;
    if (statement.trim().length < 20) {
      return dialog.alert({ type: "warning", title: "Too short", message: "Please write at least 20 characters." });
    }
    try {
      const res = await api.post(`/committees/${c._id}/apply`, { statement });
      await dialog.alert({ type: "success", title: "Applied", message: res.data.message });
      load();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Could not apply", message: errMsg(err) });
    }
  };

  const withdraw = async (committeeId, name) => {
    const ok = await dialog.confirm({
      type: "warning",
      title: "Withdraw application?",
      message: `Your application to ${name} will be removed.`,
      confirmText: "Withdraw",
    });
    if (!ok) return;
    try {
      const res = await api.delete(`/committees/${committeeId}/apply`);
      await dialog.alert({ type: "success", title: "Withdrawn", message: res.data.message });
      load();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Error", message: errMsg(err) });
    }
  };

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p>Loading...</p>;

  const active = data.mine.filter((m) => m.status !== "rejected").length;

  return (
    <div>
      <h2>Committees</h2>
      <p className="muted">
        You are in {active} of max {data.maxPerStudent} committees (pending applications count too).
      </p>

      <div className="att-tabs">
        <button className={tab === "browse" ? "active" : ""} onClick={() => setTab("browse")}>
          All committees ({data.committees.length})
        </button>
        <button className={tab === "mine" ? "active" : ""} onClick={() => setTab("mine")}>
          My committees ({data.mine.length})
        </button>
      </div>

      {tab === "browse" &&
        (data.committees.length === 0 ? (
          <div className="card"><p>No committees in your department yet.</p></div>
        ) : (
          <div className="committee-grid">
            {data.committees.map((c) => {
              const mine = c.myApplication;
              const full = c.counts.accepted >= c.maxMembers;
              return (
                <div key={c._id} className="card committee-card">
                  <div className="committee-head">
                    <h3>{c.name}</h3>
                    {mine && <span className={`st-badge ${STATUS[mine.status].cls}`}>
                      {mine.status === "accepted" ? mine.role : STATUS[mine.status].label}
                    </span>}
                  </div>
                  <p className="committee-desc">{c.description}</p>
                  <div className="muted">Coordinator: {c.coordinator?.name}</div>
                  <CapacityBar accepted={c.counts.accepted} max={c.maxMembers} />

                  <div className="att-actions">
                    {!mine && c.open && !full && active < data.maxPerStudent && (
                      <button onClick={() => apply(c)}>Apply</button>
                    )}
                    {!mine && !c.open && <span className="muted">Applications closed</span>}
                    {!mine && c.open && full && <span className="muted">Committee full</span>}
                    {!mine && c.open && !full && active >= data.maxPerStudent && (
                      <span className="muted">You've reached the limit</span>
                    )}
                    {mine?.status === "pending" && (
                      <button className="danger" onClick={() => withdraw(c._id, c.name)}>Withdraw</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}

      {tab === "mine" && (
        <div className="card">
          {data.mine.length === 0 ? (
            <p>You haven't applied to any committee yet.</p>
          ) : (
            <table className="marks-table">
              <thead>
                <tr><th>Committee</th><th>Coordinator</th><th>Status</th><th>Role</th><th>Remark</th><th></th></tr>
              </thead>
              <tbody>
                {data.mine.map((m) => (
                  <tr key={m._id}>
                    <td><b>{m.committee.name}</b></td>
                    <td>{m.committee.coordinator?.name}</td>
                    <td><span className={`st-badge ${STATUS[m.status].cls}`}>{STATUS[m.status].label}</span></td>
                    <td>{m.status === "accepted" ? m.role : "-"}</td>
                    <td>{m.remark || <span className="muted">-</span>}</td>
                    <td>
                      {m.status === "pending" && (
                        <button className="danger" onClick={() => withdraw(m.committee._id, m.committee.name)}>Withdraw</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

function CapacityBar({ accepted, max }) {
  const p = Math.min(100, Math.round((accepted / max) * 100));
  return (
    <div className="committee-cap">
      <div className="att-track"><div className={`att-fill ${p >= 100 ? "is-low" : ""}`} style={{ width: `${p}%` }} /></div>
      <span className="muted">{accepted} / {max} members</span>
    </div>
  );
}

// =====================================================================
// TEACHER / HOD
// =====================================================================
function StaffCommittees() {
  const { user } = useAuth();
  const isHod = user.role === "hod";
  const [tab, setTab] = useState(isHod ? "department" : "mine");
  const [openId, setOpenId] = useState(null); // committee being managed

  if (openId) return <ManageCommittee id={openId} onBack={() => setOpenId(null)} />;

  return (
    <div>
      <h2>Committees</h2>
      <div className="att-tabs">
        {isHod && (
          <button className={tab === "department" ? "active" : ""} onClick={() => setTab("department")}>
            Department committees
          </button>
        )}
        <button className={tab === "mine" ? "active" : ""} onClick={() => setTab("mine")}>
          I coordinate
        </button>
        <button className={tab === "new" ? "active" : ""} onClick={() => setTab("new")}>
          + New committee
        </button>
      </div>

      {tab === "department" && <CommitteeList source="department" onOpen={setOpenId} />}
      {tab === "mine" && <CommitteeList source="mine" onOpen={setOpenId} />}
      {tab === "new" && <NewCommittee isHod={isHod} onCreated={() => setTab("mine")} />}
    </div>
  );
}

function CommitteeList({ source, onOpen }) {
  const dialog = useDialog();
  const [list, setList] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/committees/${source}`);
      setList(res.data);
    } catch (err) {
      setError(errMsg(err));
    }
  }, [source]);

  useEffect(() => { load(); }, [load]);

  const decide = async (c, action) => {
    let remark = "";
    if (action === "reject") {
      remark = await dialog.prompt({
        type: "danger",
        title: `Reject "${c.name}"?`,
        message: "Tell the coordinator why.",
        confirmText: "Reject",
        required: true,
      });
      if (remark === null || remark === undefined) return;
    } else {
      const ok = await dialog.confirm({
        type: "warning",
        title: `Approve "${c.name}"?`,
        message: "Students of your department will be able to see it and apply.",
        confirmText: "Approve",
      });
      if (!ok) return;
    }
    try {
      const res = await api.patch(`/committees/${c._id}/decision`, { action, remark });
      await dialog.alert({ type: "success", title: "Done", message: res.data.message });
      load();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Error", message: errMsg(err) });
    }
  };

  if (error) return <p className="error">{error}</p>;
  if (!list) return <p>Loading...</p>;
  if (list.length === 0) {
    return <div className="card"><p>{source === "mine" ? "You don't coordinate any committee yet." : "No committees in your department yet."}</p></div>;
  }

  return (
    <div className="card">
      <table className="marks-table">
        <thead>
          <tr><th>Committee</th><th>Coordinator</th><th>Status</th><th>Members</th><th>Pending</th><th></th></tr>
        </thead>
        <tbody>
          {list.map((c) => (
            <tr key={c._id}>
              <td>
                <b>{c.name}</b>
                {!c.open && c.status === "approved" && <div className="muted">Applications closed</div>}
                {c.status === "rejected" && c.hodRemark && <div className="att-red">HOD: {c.hodRemark}</div>}
              </td>
              <td>{c.coordinator?.name}</td>
              <td><span className={`st-badge ${STATUS[c.status].cls}`}>{STATUS[c.status].label}</span></td>
              <td>{c.counts.accepted} / {c.maxMembers}</td>
              <td>{c.counts.pending > 0 ? <span className="att-badge">{c.counts.pending}</span> : "-"}</td>
              <td className="att-actions">
                {source === "department" && c.status === "pending" ? (
                  <>
                    <button onClick={() => decide(c, "approve")}>Approve</button>
                    <button className="danger" onClick={() => decide(c, "reject")}>Reject</button>
                  </>
                ) : (
                  <button onClick={() => onOpen(c._id)}>Manage</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NewCommittee({ isHod, onCreated }) {
  const dialog = useDialog();
  const [form, setForm] = useState({ name: "", description: "", maxMembers: 30 });
  const [busy, setBusy] = useState(false);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post("/committees", { ...form, maxMembers: Number(form.maxMembers) });
      await dialog.alert({ type: "success", title: "Created", message: res.data.message });
      onCreated();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Could not create", message: errMsg(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card file-form" onSubmit={submit}>
      <h3>New committee</h3>
      <p className="full muted">
        {isHod ? "As HOD, your committee is approved immediately." : "Your HOD must approve it before students can see it."}
      </p>
      <label className="full">
        Name *
        <input name="name" value={form.name} onChange={change} minLength={3} maxLength={100} required
          placeholder="e.g. Coding Club, Cultural Committee" />
      </label>
      <label className="full">
        About the committee *
        <textarea name="description" value={form.description} onChange={change} rows={4} minLength={20} maxLength={2000} required
          placeholder="What does this committee do? Who should join?" />
      </label>
      <label>
        Max members *
        <input type="number" name="maxMembers" value={form.maxMembers} onChange={change} min={5} max={200} required />
      </label>
      <div className="full">
        <button type="submit" disabled={busy}>{busy ? "Creating..." : "Create committee"}</button>
      </div>
    </form>
  );
}

// ---------- Manage one committee: settings, applications, members ----------
function ManageCommittee({ id, onBack }) {
  const { user } = useAuth();
  const dialog = useDialog();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/committees/${id}/members`);
      setData(res.data);
    } catch (err) {
      setError(errMsg(err));
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const act = async (member, action, extra = {}) => {
    let remark = "";
    if (action === "reject") {
      remark = await dialog.prompt({
        type: "danger",
        title: `Reject ${member.student?.name}?`,
        message: "Give a short reason (the student will see it).",
        confirmText: "Reject",
        required: true,
      });
      if (remark === null || remark === undefined) return;
    }
    if (action === "remove") {
      const ok = await dialog.confirm({
        type: "danger",
        title: `Remove ${member.student?.name}?`,
        message: "They will no longer be a member of this committee.",
        confirmText: "Remove",
      });
      if (!ok) return;
    }
    try {
      const res = await api.patch(`/committees/${id}/members/${member._id}`, { action, remark, ...extra });
      if (action !== "role") await dialog.alert({ type: "success", title: "Done", message: res.data.message });
      load();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Error", message: errMsg(err) });
    }
  };

  const update = async (body) => {
    try {
      await api.patch(`/committees/${id}`, body);
      load();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Error", message: errMsg(err) });
    }
  };

  const editMax = async () => {
    const value = await dialog.prompt({
      title: "Change max members",
      message: "Between 5 and 200 (not lower than current members).",
      defaultValue: String(data.committee.maxMembers),
      confirmText: "Save",
      required: true,
    });
    if (value === null || value === undefined) return;
    update({ maxMembers: Number(value) });
  };

  const remove = async () => {
    const ok = await dialog.confirm({
      type: "danger",
      title: `Delete "${data.committee.name}"?`,
      message: "All applications and members will be removed permanently.",
      confirmText: "Delete",
    });
    if (!ok) return;
    try {
      const res = await api.delete(`/committees/${id}`);
      await dialog.alert({ type: "success", title: "Deleted", message: res.data.message });
      onBack();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Error", message: errMsg(err) });
    }
  };

  if (error) return (<div><button onClick={onBack}>← Back</button><p className="error">{error}</p></div>);
  if (!data) return <p>Loading...</p>;

  const { committee: c, members, roles } = data;
  const pending = members.filter((m) => m.status === "pending");
  const accepted = members.filter((m) => m.status === "accepted");
  const rejected = members.filter((m) => m.status === "rejected");
  const canDelete = user.role === "hod" || c.status !== "approved";

  return (
    <div>
      <button onClick={onBack}>← Back to committees</button>
      <h2>{c.name}</h2>
      <p className="muted">
        Coordinator: {c.coordinator?.name} · <span className={`st-badge ${STATUS[c.status].cls}`}>{STATUS[c.status].label}</span>
      </p>
      <div className="card"><p className="committee-desc">{c.description}</p></div>

      {/* Settings */}
      <div className="card att-bar-row">
        <CapacityBar accepted={accepted.length} max={c.maxMembers} />
        <span className="att-count" />
        {c.status === "approved" && (
          <button onClick={() => update({ open: !c.open })}>
            {c.open ? "Close applications" : "Open applications"}
          </button>
        )}
        <button onClick={editMax}>Change max members</button>
        {canDelete && <button className="danger" onClick={remove}>Delete committee</button>}
      </div>

      {c.status !== "approved" && (
        <p className="att-note">Students can't see this committee until the HOD approves it.</p>
      )}

      {/* Applications */}
      <div className="card">
        <h3>Applications ({pending.length})</h3>
        {pending.length === 0 ? <p className="muted">No pending applications.</p> : (
          <table className="marks-table">
            <thead><tr><th>Student</th><th>Class</th><th>Why they want to join</th><th>Accept as</th><th></th></tr></thead>
            <tbody>
              {pending.map((m) => (
                <PendingRow key={m._id} m={m} roles={roles} onAct={act} />
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Members */}
      <div className="card">
        <h3>Members ({accepted.length})</h3>
        {accepted.length === 0 ? <p className="muted">No members yet.</p> : (
          <table className="marks-table">
            <thead><tr><th>PID</th><th>Name</th><th>Class</th><th>Role</th><th></th></tr></thead>
            <tbody>
              {accepted.map((m) => (
                <tr key={m._id}>
                  <td>{m.student?.loginId}</td>
                  <td>{m.student?.name}</td>
                  <td>{m.student?.classRoom ? `Sem ${m.student.classRoom.semester}-${m.student.classRoom.division}` : "-"}</td>
                  <td>
                    <select value={m.role} onChange={(e) => act(m, "role", { role: e.target.value })}>
                      {roles.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </td>
                  <td><button className="danger" onClick={() => act(m, "remove")}>Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {rejected.length > 0 && (
        <div className="card">
          <h3>Rejected ({rejected.length})</h3>
          <table className="marks-table">
            <tbody>
              {rejected.map((m) => (
                <tr key={m._id} className="row-absent">
                  <td>{m.student?.loginId}</td><td>{m.student?.name}</td><td>{m.remark}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function PendingRow({ m, roles, onAct }) {
  const [role, setRole] = useState("Member");
  return (
    <tr>
      <td><b>{m.student?.name}</b><div className="muted">{m.student?.loginId}</div></td>
      <td>{m.student?.classRoom ? `Sem ${m.student.classRoom.semester}-${m.student.classRoom.division}` : "-"}</td>
      <td className="committee-statement">{m.statement}</td>
      <td>
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          {roles.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </td>
      <td className="att-actions">
        <button onClick={() => onAct(m, "accept", { role })}>Accept</button>
        <button className="danger" onClick={() => onAct(m, "reject")}>Reject</button>
      </td>
    </tr>
  );
}
