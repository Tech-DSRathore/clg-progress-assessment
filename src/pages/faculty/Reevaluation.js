import { useCallback, useEffect, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";
import RequestInfo from "../../components/RequestInfo";

const errMsg = (err) => err.response?.data?.message || "Something went wrong";

export default function Reevaluation() {
  const [list, setList] = useState(null);
  const [tab, setTab] = useState("pending");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get("/requests/teacher");
      setList(res.data);
    } catch (err) {
      setError(errMsg(err));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (error) return <p className="error">{error}</p>;
  if (!list) return <p>Loading...</p>;

  const pending = list.filter((r) => r.status === "pending");
  const decided = list.filter((r) => r.status !== "pending");
  const shown = tab === "pending" ? pending : decided;

  return (
    <div>
      <h2>Re-evaluation Requests</h2>
      <p className="muted">Requests from students in the classes and subjects you teach.</p>

      <div className="att-tabs">
        <button className={tab === "pending" ? "active" : ""} onClick={() => setTab("pending")}>
          Pending {pending.length > 0 && <span className="att-badge">{pending.length}</span>}
        </button>
        <button className={tab === "decided" ? "active" : ""} onClick={() => setTab("decided")}>
          Decided ({decided.length})
        </button>
      </div>

      {shown.length === 0 ? (
        <div className="card"><p>{tab === "pending" ? "No pending requests 🎉" : "Nothing decided yet."}</p></div>
      ) : (
        shown.map((r) => <ReevalCard key={r._id} r={r} onDone={load} />)
      )}
    </div>
  );
}

function ReevalCard({ r, onDone }) {
  const dialog = useDialog();
  const [newMarks, setNewMarks] = useState(String(r.marksAtRequest));
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);
  const max = r.assessment?.maxMarks;

  const decide = async (action) => {
    if (action === "reject" && !remark.trim()) {
      return dialog.alert({ type: "warning", title: "Reason needed", message: "Write a remark explaining why you are rejecting." });
    }

    if (action === "approve") {
      const unchanged = Number(newMarks) === r.marksAtRequest;
      const ok = await dialog.confirm({
        type: "warning",
        title: unchanged ? "Marks are unchanged" : "Update marks?",
        message: unchanged
          ? "You're approving without changing the marks. If the original checking was correct, Reject with a remark instead."
          : `${r.student?.name}: ${r.marksAtRequest} → ${newMarks} / ${max}. The student's result changes immediately.`,
        confirmText: "Approve",
      });
      if (!ok) return;
    }

    setBusy(true);
    try {
      const res = await api.patch(`/requests/${r._id}/reeval`, { action, newMarks, remark });
      await dialog.alert({ type: "success", title: "Done", message: res.data.message });
      onDone();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Error", message: errMsg(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card req-card">
      <RequestInfo r={r} />

      {r.status === "pending" && (
        <div className="req-actions">
          <label>
            New marks
            <span>
              <input
                type="number" className="marks-input" min={0} max={max} step="0.5"
                value={newMarks} onChange={(e) => setNewMarks(e.target.value)}
              /> / {max}
            </span>
          </label>
          <label className="req-remark">
            Remark for student
            <input value={remark} onChange={(e) => setRemark(e.target.value)} maxLength={1000}
              placeholder="e.g. Q3 was checked again, 3 marks added" />
          </label>
          <div className="att-actions">
            <button disabled={busy || newMarks === ""} onClick={() => decide("approve")}>Approve</button>
            <button className="danger" disabled={busy} onClick={() => decide("reject")}>Reject</button>
          </div>
        </div>
      )}
    </div>
  );
}