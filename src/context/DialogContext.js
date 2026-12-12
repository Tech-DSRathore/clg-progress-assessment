import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

const DialogContext = createContext(null);

// ---------- icons ----------
const Icon = ({ type }) => {
  const p = {
    width: 34, height: 34, viewBox: "0 0 24 24", fill: "none",
    stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round",
  };
  if (type === "success") return (<svg {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>);
  if (type === "danger")  return (<svg {...p}><path d="M12 7v6" /><path d="M12 17h.01" /></svg>);
  if (type === "warning") return (<svg {...p}><path d="M12 7v6" /><path d="M12 17h.01" /></svg>);
  return (<svg {...p}><path d="M12 11v6" /><path d="M12 7h.01" /></svg>); // info
};

const CloseIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
);

const DEFAULT_TITLE = { success: "Success", danger: "Are you sure?", warning: "Please confirm", info: "Information" };

// ---------- the centred box ----------
function Dialog({ dialog, onClose }) {
  const [value, setValue] = useState(dialog.defaultValue || "");
  const { kind, type } = dialog;
  const title = dialog.title || DEFAULT_TITLE[type];

  // Lock page scrolling while the box is open + Esc = cancel
  useEffect(() => {
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && cancel();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown", onKey);
    };
  });

  function cancel() {
    onClose(kind === "confirm" ? false : kind === "prompt" ? null : undefined);
  }

  function submit(e) {
    e.preventDefault();
    if (kind === "prompt") {
      if (dialog.required && !value.trim()) return;
      onClose(value);
    } else {
      onClose(kind === "confirm" ? true : undefined);
    }
  }

  return (
    <div className="dlg-overlay" onMouseDown={(e) => e.target === e.currentTarget && cancel()}>
      <form className={`dlg dlg-${type}`} onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <button type="button" className="dlg-close" onClick={cancel} aria-label="Close">
          <CloseIcon />
        </button>

        <div className="dlg-icon"><Icon type={type} /></div>
        <h2 id="dlg-title" className="dlg-title">{title}</h2>
        {dialog.message && <p className="dlg-message">{dialog.message}</p>}

        {kind === "prompt" && (
          <textarea
            className="dlg-input"
            autoFocus
            rows={3}
            value={value}
            placeholder={dialog.placeholder || ""}
            onChange={(e) => setValue(e.target.value)}
          />
        )}

        <div className="dlg-actions">
          {kind !== "alert" && (
            <button type="button" className="dlg-btn dlg-cancel" onClick={cancel}>
              {dialog.cancelText || "Cancel"}
            </button>
          )}
          <button
            type="submit"
            className="dlg-btn dlg-ok"
            autoFocus={kind !== "prompt"}
            disabled={kind === "prompt" && dialog.required && !value.trim()}
          >
            {dialog.confirmText || (kind === "alert" ? "OK" : kind === "prompt" ? "Submit" : "Yes, continue")}
          </button>
        </div>
      </form>
    </div>
  );
}

// ---------- provider ----------
export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const resolver = useRef(null);

  const open = useCallback(
    (options) =>
      new Promise((resolve) => {
        resolver.current = resolve;
        setDialog(options);
      }),
    []
  );

  function close(result) {
    resolver.current?.(result);
    resolver.current = null;
    setDialog(null);
  }

  const api = useMemo(
    () => ({
      alert: (opts) => open({ kind: "alert", type: "success", ...opts }),
      confirm: (opts) => open({ kind: "confirm", type: "danger", ...opts }),
      prompt: (opts) => open({ kind: "prompt", type: "info", ...opts }),
    }),
    [open]
  );

  return (
    <DialogContext.Provider value={api}>
      {children}
      {dialog && <Dialog key={Date.now()} dialog={dialog} onClose={close} />}
    </DialogContext.Provider>
  );
}

export function useDialog() {
  return useContext(DialogContext);
}