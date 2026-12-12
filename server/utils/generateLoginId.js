import Counter from "../models/Counter.js";
import User from "../models/User.js";

// Adds 1 to a counter inside the database in one safe step
async function nextNumber(key) {
  const counter = await Counter.findByIdAndUpdate(
    key,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return counter.seq;
}

// Student:               YY + 4 digits  → 240001 (admission year 2024)
// Faculty / HOD / Admin: 6 digits       → 000001 (one shared series)
// Parent:                9 + 5 digits   → 900001
export async function generateLoginId(role, admissionYear) {
  for (let attempt = 0; attempt < 5; attempt++) {
    let id;

    if (role === "student") {
      const yy = String(admissionYear || new Date().getFullYear()).slice(-2);
      const n = await nextNumber(`student-${yy}`);
      if (n > 9999) throw new Error(`Student ID limit reached for batch 20${yy}`);
      id = yy + String(n).padStart(4, "0");
    } else if (role === "parent") {
      const n = await nextNumber("parent");
      if (n > 99999) throw new Error("Parent ID limit reached");
      id = "9" + String(n).padStart(5, "0");
    } else {
      const n = await nextNumber("staff");
      id = String(n).padStart(6, "0");
    }

    if (!(await User.exists({ loginId: id }))) return id;
  }
  throw new Error("Could not generate a unique ID, please try again");
}