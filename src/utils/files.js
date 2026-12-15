import api from "../api";

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // must match the server (10 MB)
export const ACCEPT = ".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.jpg,.jpeg,.png,.txt";

// Download a protected file (axios sends the token)
export async function downloadFile(url, filename) {
  const res = await api.get(url, { responseType: "blob" });
  const href = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

// With responseType "blob", error messages also arrive as a Blob, so read it as text
export async function fileErrorMessage(err) {
  const data = err.response?.data;
  if (data instanceof Blob) {
    try {
      return JSON.parse(await data.text()).message;
    } catch {
      /* not JSON */
    }
  }
  return data?.message || "Could not download the file";
}

// 1536000 → "1.5 MB"
export function formatSize(bytes) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Today "YYYY-MM-DD" (local)
export function todayString() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export const fmtDate = (d) =>
  new Date(String(d).slice(0, 10) + "T00:00:00").toLocaleDateString("en-IN", {
    day: "2-digit", month: "short", year: "numeric",
  });

// Whole days from today to a "YYYY-MM-DD" date (negative = past)
export const daysUntil = (d) =>
  Math.round((new Date(d + "T00:00:00") - new Date(todayString() + "T00:00:00")) / 86400000);