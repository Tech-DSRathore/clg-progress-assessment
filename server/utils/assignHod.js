import User from "../models/User.js";
import Department from "../models/Department.js";

// Makes `user` the HOD of `dept` and keeps the rules consistent:
//  - one HOD per department (the old HOD goes back to faculty)
//  - a person is HOD of only one department
export async function assignHod(user, dept) {
  // If this user was HOD somewhere else, free that seat
  await Department.updateMany({ hod: user._id, _id: { $ne: dept._id } }, { hod: null });

  // The previous HOD of this department steps down to faculty
  if (dept.hod && !dept.hod.equals(user._id)) {
    await User.findByIdAndUpdate(dept.hod, { role: "faculty" });
  }

  dept.hod = user._id;
  await dept.save();

  user.role = "hod";
  user.department = dept._id;
  await user.save();
}