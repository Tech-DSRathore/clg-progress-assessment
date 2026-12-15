import { useCallback, useEffect, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";
import RequestInfo from "../../components/RequestInfo";

const errMsg = (err) => err.response?.data?.message || "Something went wrong";

export default function GraceRequests() {
  const [list, setList] = useState(null);
  const [tab, setTab] = useState("grace"); // grace | reeval
  const [showDecided, setShowDecided] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get("/requests/hod");
      setList(res.data);
    } catch (err) {
      setError(errMsg(err));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (error) return <p className="error">{error}</p>;
  if (!list) return <p>Loading...</p>;

  const grace = list.filter((r) => r.type === "grace");
  const reeval = list.filter((r) => r.type === "reeval");
  const pendingGrace = grace.filter((r) => r.status === "pending").length;
  const pendingReeval = reeval.filter((r) => r.status === "pending").length;

  const current = tab === "grace" ? grace : reeval;
  const shown = showDecided ? current : current.filter((r) => r.status === "pending");

  return (
    <div>
      <h2>Grace Requests</h2>
      <p className="muted">Grace is decided by you. Re-evaluations are decided by the subject teacher; you can follow them here.</p>

      <div className="att-tabs">
        <button className={tab === "grace" ? "active" : ""} onClick={() => setTab("grace")}>
          Grace {pendingGrace > 0 && <span className="att-badge">{pendingGrace}</span>}
        </button>
        <button className={tab === "reeval" ? "active" : ""} onClick={() => setTab("reeval")}>
          Re-evaluations in department ({pendingReeval} pending)
        </button>
      </div>

      <label className="check-inline" style={{ marginBottom: 12, display: "flex" }}>
        <input type="checkbox" checked={showDecided} onChange={(e) => setShowDecided(e.target.checked)} />
        Show decided requests too
      </label>

      {shown.length === 0 ? (
        <div className="card"><p>No {showDecided ? "" : "pending "}requests.</p></div>
      ) : (
        shown.map((r) =>
          tab === "grace"
            ? <GraceCard key={r._id} r={r} onDone={load} />
            : <div key={r._id} className="card req-card"><RequestInfo r={r} /></div>
        )
      )}
    </div>
  );
}

function GraceCard({ r, onDone }) {
  const dialog = useDialog();
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);

  const decide = async (action) => {
    if (action === "reject" && !remark.trim()) {
      return dialog.alert({ type: "warning", title: "Reason needed", message: "Write a remark explaining why you are rejecting." });
    }
    const ok = await dialog.confirm({
      type: action === "approve" ? "warning" : "danger",
      title: action === "approve" ? `Give +${r.requestedGrace} grace?` : "Reject grace?",
      message: action === "approve"
        ? `${r.student?.name}'s final marks become ${r.marksAtRequest + r.requestedGrace} / ${r.assessment?.maxMarks}. Original marks are kept for records.`
        : "The student can't apply for grace on this test again.",
      confirmText: action === "approve" ? "Approve" : "Reject",
    });
    if (!ok) return;

    setBusy(true);
    try {
      const res = await api.patch(`/requests/${r._id}/grace`, { action, remark });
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
          <label className="req-remark">
            Remark (required to reject)
            <input value={remark} onChange={(e) => setRemark(e.target.value)} maxLength={1000}
              placeholder="e.g. Approved as per grace rules" />
          </label>
          <div className="att-actions">
            <button disabled={busy} onClick={() => decide("approve")}>Approve +{r.requestedGrace}</button>
            <button className="danger" disabled={busy} onClick={() => decide("reject")}>Reject</button>
          </div>
        </div>
      )}
    </div>
  );
}