import mongoose from "mongoose";

const studentSchema = new mongoose.Schema({
  studentId: { type: String, required: true, unique: true },
  firstName: String,
  lastName: String,
  email: String,
  contactNumber: String,
  address: String,
  gender: String,
  birthdate: String,
  course: String,
  yearLevel: String,
  section: String,
  guardianName: String,
  guardianContact: String,
  bloodType: String,
  allergies: String,
  medicalCondition: String,
  height: Number,
  weight: Number,
  bmi: Number,
  gpa: Number,
  scholarship: String,
  attendance: Number,
  behaviorRating: Number,
  graduationStatus: String,
  remarks: String
});

export default mongoose.model("Student", studentSchema);
