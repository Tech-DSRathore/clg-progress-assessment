import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

const DialogContext = createContext(null);

// ---------- small inline icons (no extra library needed) ----------
const Icon = ({ type }) => {
  const common = {
    width: 26, height: 26, viewBox: "0 0 24 24", fill: "none",
    stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round",
  };
  if (type === "success")
    return (<svg {...common}><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.5 2.5L16 9.5" /></svg>);
  if (type === "danger")
    return (<svg {...common}><path d="M12 3.5l9 16H3z" /><path d="M12 10v4" /><path d="M12 17h.01" /></svg>);
  if (type === "warning")
    return (<svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5" /><path d="M12 16.5h.01" /></svg>);
  return (<svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 7.5h.01" /></svg>); // info
};

const CloseIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
);

const DEFAULT_TITLE = { success: "Success", danger: "Are you sure?", warning: "Please confirm", info: "Information" };

// ---------- the popup box ----------
function Dialog({ dialog, onClose }) {
  const [value, setValue] = useState(dialog.defaultValue || "");
  const { kind, type } = dialog;
  const title = dialog.title || DEFAULT_TITLE[type];

  // Esc = cancel
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && cancel();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  function cancel() {
    onClose(kind === "confirm" ? false : kind === "prompt" ? null : undefined);
  }

  function submit(e) {
    e.preventDefault();
    if (kind === "prompt") {
      if (dialog.required && !value.trim()) return; // must type something
      onClose(value);
    } else {
      onClose(kind === "confirm" ? true : undefined);
    }
  }

  return (
    <div className="dlg-overlay" onMouseDown={(e) => e.target === e.currentTarget && cancel()}>
      <form className={`dlg dlg-${type}`} onSubmit={submit} role="dialog" aria-modal="true">
        <div className="dlg-header">
          <span className="dlg-header-icon"><Icon type={type} /></span>
          <h2>{title}</h2>
          <button type="button" className="dlg-close" onClick={cancel} aria-label="Close">
            <CloseIcon />
          </button>
        </div>

        <div className="dlg-body">
          <span className="dlg-body-icon"><Icon type={type} /></span>
          <div className="dlg-text">
            <p>{dialog.message}</p>
            {kind === "prompt" && (
              <textarea
                autoFocus
                rows={3}
                value={value}
                placeholder={dialog.placeholder || ""}
                onChange={(e) => setValue(e.target.value)}
              />
            )}
          </div>
        </div>

        <div className="dlg-footer">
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

// ---------- provider: lets any page open a dialog and WAIT for the answer ----------
export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const resolver = useRef(null);

  // Opens a dialog and returns a Promise that resolves when the user answers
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
      // await dialog.alert({ type: "success", message })          → undefined
      alert: (opts) => open({ kind: "alert", type: "success", ...opts }),
      // await dialog.confirm({ title, message, confirmText })      → true / false
      confirm: (opts) => open({ kind: "confirm", type: "danger", ...opts }),
      // await dialog.prompt({ title, message, required })          → text / null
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