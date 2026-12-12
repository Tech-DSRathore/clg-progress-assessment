export const STATUS_LABEL = { pending: "Pending", in_progress: "In progress", done: "Done" };
export const PRIORITY_LABEL = { high: "High", medium: "Medium", low: "Low" };

// Overdue = has a due date before today AND is not done
export function isOverdue(task) {
  if (!task.dueDate || task.status === "done") return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(task.dueDate) < today;
}

export function formatDate(d) {
  return d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "-";
}