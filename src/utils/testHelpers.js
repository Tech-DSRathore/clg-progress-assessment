export const TYPE_LABEL = {
  mini_test: "Mini test",
  unit_test: "Unit test",
  practical: "Practical",
};

// Date → "2026-12-20" (the format <input type="date"> needs)
export function toDateInput(d = new Date()) {
  const date = new Date(d);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}