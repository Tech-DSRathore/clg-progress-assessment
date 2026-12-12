import User from "../models/User.js";

// student1@local.com  →  student1@test.com
// If that's taken:    →  student1.2@test.com, student1.3@test.com ...
export async function makeCollegeEmail(personalEmail) {
  const domain = process.env.COLLEGE_DOMAIN || "test.com";

  // Part before "@", keeping only safe characters
  const base =
    personalEmail.split("@")[0].toLowerCase().replace(/[^a-z0-9._-]/g, "") || "user";

  let candidate = `${base}@${domain}`;
  let n = 2;
  while (await User.exists({ email: candidate })) {
    candidate = `${base}.${n}@${domain}`;
    n++;
  }
  return candidate;
}