import { TYPE_LABEL } from "../utils/testHelpers";

export const STATUS = {
  pending: { label: "Pending", cls: "st-orange" },
  approved: { label: "Approved", cls: "st-green" },
  rejected: { label: "Rejected", cls: "st-red" },
};

export const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "";

// Who asked, for which test, why, and the decision (if any)
export default function RequestInfo({ r }) {
  const t = r.assessment || {};
  const st = STATUS[r.status];

  return (
    <div className="req-info">
      <div className="req-top">
        <div>
          <b>{r.student?.name}</b> <span className="muted">({r.student?.loginId})</span>
          <div className="muted">
            Sem {t.classRoom?.semester}-{t.classRoom?.division} · {t.subject?.code} {t.subject?.name} ·{" "}
            {TYPE_LABEL[t.type] || t.type} "{t.title}"
          </div>
        </div>
        <div className="req-badges">
          <span className={`st-badge ${r.type === "grace" ? "st-blue" : "st-grey"}`}>
            {r.type === "grace" ? "Grace" : "Re-evaluation"}
          </span>
          <span className={`st-badge ${st.cls}`}>{st.label}</span>
        </div>
      </div>

      <div className="req-marks">
        Marks when asked: <b>{r.marksAtRequest} / {t.maxMarks}</b>
        {r.type === "grace" && <> · Grace asked: <b>+{r.requestedGrace}</b></>}
        {r.status === "approved" && r.type === "reeval" && <> · New marks: <b className="att-green">{r.newMarks}</b></>}
        {r.status === "approved" && r.type === "grace" && <> · Grace given: <b className="att-green">+{r.graceGiven}</b></>}
      </div>

      <div className="req-reason"><b>Student's reason:</b> {r.reason}</div>

      {r.status !== "pending" && (
        <div className="muted">
          Decided by {r.decidedBy?.name} on {fmtDateTime(r.decidedAt)}
          {r.remark && <> · “{r.remark}”</>}
        </div>
      )}
    </div>
  );
}