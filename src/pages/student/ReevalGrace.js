import { useCallback, useEffect, useState } from "react";
import api from "../../api";
import { useDialog } from "../../context/DialogContext";
import { TYPE_LABEL } from "../../utils/testHelpers";
import { STATUS, fmtDateTime } from "../../components/RequestInfo";

const errMsg = (err) => err.response?.data?.message || "Something went wrong";
const daysLeft = (deadline) => Math.ceil((new Date(deadline) - Date.now()) / 86400000);

export default function ReevalGrace() {
  const dialog = useDialog();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("results");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.get("/requests/student");
      setData(res.data);
    } catch (err) {
      setError(errMsg(err));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const ask = async (type, row) => {
    const t = row.assessment;
    const isGrace = type === "grace";

    const reason = await dialog.prompt({
      type: "info",
      title: isGrace ? `Apply for grace (+${row.graceInfo.needed})` : "Ask for re-evaluation",
      message: isGrace
        ? `${t.subject?.code} · ${t.title}: you scored ${row.marks}/${t.maxMarks} and the pass mark is ${row.passMark}. Explain why you should get grace.`
        : `${t.subject?.code} · ${t.title}: you scored ${row.marks}/${t.maxMarks}. Which answer do you think was checked wrongly, and why?`,
      placeholder: "At least 10 characters",
      confirmText: isGrace ? "Apply" : "Send request",
    });
    if (reason === null || reason === undefined) return; // cancelled

    if (reason.trim().length < 10) {
      return dialog.alert({ type: "warning", title: "Too short", message: "Please write at least 10 characters." });
    }

    try {
      const res = await api.post(`/requests/${type}`, { assessment: t._id, reason });
      await dialog.alert({ type: "success", title: "Request sent", message: res.data.message });
      await load();
      setTab("mine");
    } catch (err) {
      dialog.alert({ type: "danger", title: "Not sent", message: errMsg(err) });
    }
  };

  const withdraw = async (r) => {
    const ok = await dialog.confirm({
      type: "warning",
      title: "Withdraw request?",
      message: "You can't send this type of request for this test again.",
      confirmText: "Withdraw",
    });
    if (!ok) return;
    try {
      const res = await api.delete(`/requests/${r._id}`);
      await dialog.alert({ type: "success", title: "Withdrawn", message: res.data.message });
      load();
    } catch (err) {
      dialog.alert({ type: "danger", title: "Error", message: errMsg(err) });
    }
  };

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p>Loading...</p>;

  const { rules, results, requests } = data;
  const pending = requests.filter((r) => r.status === "pending").length;

  return (
    <div>
      <h2>Re-evaluation &amp; Grace</h2>

      <div className="card req-rules">
        <b>Rules:</b> Re-evaluation within <b>{rules.reevalDays} days</b> of the result ·
        Grace only if you fail by <b>≤ {rules.gracePercent}%</b> of max marks · Pass mark{" "}
        <b>{rules.passPercent}%</b> · One request of each type per test
      </div>

      <div className="att-tabs">
        <button className={tab === "results" ? "active" : ""} onClick={() => setTab("results")}>
          My results ({results.length})
        </button>
        <button className={tab === "mine" ? "active" : ""} onClick={() => setTab("mine")}>
          My requests {pending > 0 && <span className="att-badge">{pending}</span>}
        </button>
      </div>

      {/* ---------- RESULTS ---------- */}
      {tab === "results" && (
        <div className="card">
          {results.length === 0 ? (
            <p>No published results yet.</p>
          ) : (
            <table className="marks-table">
              <thead>
                <tr><th>Test</th><th>Marks</th><th>Result</th><th>Re-evaluation</th><th>Grace</th></tr>
              </thead>
              <tbody>
                {results.map((row) => {
                  const t = row.assessment;
                  const final = row.marks === null ? null : row.marks + row.grace;
                  const passed = final !== null && final >= row.passMark;
                  const left = daysLeft(row.reeval.deadline);

                  return (
                    <tr key={t._id}>
                      <td>
                        <b>{t.subject?.code}</b> {t.title}
                        <div className="muted">{TYPE_LABEL[t.type] || t.type} · pass {row.passMark}/{t.maxMarks}</div>
                      </td>
                      <td>
                        {row.absent ? "Absent" : row.marks === null ? "-" : (
                          <>
                            <b>{final}</b> / {t.maxMarks}
                            {row.grace > 0 && <div className="muted">incl. +{row.grace} grace</div>}
                          </>
                        )}
                      </td>
                      <td>
                        {row.absent || row.marks === null ? "-" : (
                          <span className={`st-badge ${passed ? "st-green" : "st-red"}`}>{passed ? "Pass" : "Fail"}</span>
                        )}
                      </td>
                      <td>
                        {row.reeval.allowed ? (
                          <>
                            <button onClick={() => ask("reeval", row)}>Ask re-evaluation</button>
                            <div className="muted">{left} day{left === 1 ? "" : "s"} left</div>
                          </>
                        ) : (
                          <span className="muted">{row.reeval.why}</span>
                        )}
                      </td>
                      <td>
                        {row.graceInfo.allowed ? (
                          <button onClick={() => ask("grace", row)}>Apply for +{row.graceInfo.needed}</button>
                        ) : (
                          <span className="muted">{row.graceInfo.why}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* ---------- MY REQUESTS ---------- */}
      {tab === "mine" && (
        <div className="card">
          {requests.length === 0 ? (
            <p>You haven't sent any requests.</p>
          ) : (
            <table className="marks-table">
              <thead>
                <tr><th>Type</th><th>Test</th><th>Marks</th><th>Status</th><th>Teacher / HOD remark</th><th></th></tr>
              </thead>
              <tbody>
                {requests.map((r) => {
                  const t = r.assessment || {};
                  const st = STATUS[r.status];
                  return (
                    <tr key={r._id}>
                      <td>
                        <span className={`st-badge ${r.type === "grace" ? "st-blue" : "st-grey"}`}>
                          {r.type === "grace" ? "Grace" : "Re-evaluation"}
                        </span>
                        <div className="muted">{fmtDateTime(r.createdAt)}</div>
                      </td>
                      <td><b>{t.subject?.code}</b> {t.title}</td>
                      <td>
                        {r.marksAtRequest} / {t.maxMarks}
                        {r.status === "approved" && r.type === "reeval" && <> → <b className="att-green">{r.newMarks}</b></>}
                        {r.status === "approved" && r.type === "grace" && <> <b className="att-green">+{r.graceGiven}</b></>}
                        {r.status === "pending" && r.type === "grace" && <span className="muted"> (asked +{r.requestedGrace})</span>}
                      </td>
                      <td><span className={`st-badge ${st.cls}`}>{st.label}</span></td>
                      <td>
                        {r.remark || <span className="muted">-</span>}
                        {r.decidedBy && <div className="muted">{r.decidedBy.name}</div>}
                      </td>
                      <td>
                        {r.status === "pending" && (
                          <button className="danger" onClick={() => withdraw(r)}>Withdraw</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}