// Usage (inside the server folder):
//   node scripts/createAdmin.js "Your Name" your@email.com yourpassword
import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { generateLoginId } from "../utils/generateLoginId.js";

const [name, email, password] = process.argv.slice(2);

if (!name || !email || !password) {
  console.log('Usage: node scripts/createAdmin.js "Name" email password');
  process.exit(1);
}

await mongoose.connect(process.env.MONGO_URI);

const existing = await User.findOne({ email: email.toLowerCase() });
const loginId = existing?.loginId || (await generateLoginId("admin"));

const user = await User.findOneAndUpdate(
  { email: email.toLowerCase() },
  {
    name,
    email: email.toLowerCase(),
    loginId,
    password: await bcrypt.hash(password, 10),
    role: "admin",
  },
  { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
);

console.log(`Admin ready: ${user.name} — PID: ${user.loginId}`);
await mongoose.disconnect();