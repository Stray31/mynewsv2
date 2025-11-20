import express from "express";
import Student from "../models/student.js";
import Template from "../models/Template.js";
import AuditLog from "../models/AuditLog.js";
import { authenticateToken } from "../middleware/auth.js";

const router = express.Router();

// Field mapping from display names to database fields
const fieldMap = {
  "Student ID": "studentId",
  "First Name": "firstName",
  "Last Name": "lastName",
  "Email": "email",
  "Contact Number": "contactNumber",
  "Address": "address",
  "Gender": "gender",
  "Birthdate": "birthdate",
  "Course": "course",
  "Year Level": "yearLevel",
  "Section": "section",
  "Guardian Name": "guardianName",
  "Guardian Contact": "guardianContact",
  "Blood Type": "bloodType",
  "Allergies": "allergies",
  "Medical Condition": "medicalCondition",
  "Height (cm)": "height",
  "Weight (kg)": "weight",
  "BMI": "bmi",
  "GPA": "gpa",
  "Scholarship": "scholarship",
  "Attendance %": "attendance",
  "Behavior Rating": "behaviorRating",
  "Graduation Status": "graduationStatus",
  "Remarks": "remarks"
};

// Helper function to map CSV values to student object based on template
const mapToStudent = (values, columnOrder) => {
  const student = {};
  columnOrder.forEach((fieldName, index) => {
    const dbField = fieldMap[fieldName];
    if (dbField) {
      const value = values[index]?.trim() || "";
      
      // Convert numeric fields
      if (["height", "weight", "bmi", "gpa", "attendance", "behaviorRating"].includes(dbField)) {
        student[dbField] = value ? Number(value) || 0 : 0;
      } else {
        student[dbField] = value;
      }
    }
  });
  return student;
};

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const numericDbFields = new Set(["height", "weight", "bmi", "gpa", "attendance", "behaviorRating"]);

// Validate file against template
router.post("/validate", authenticateToken, async (req, res) => {
  try {
    const { rows } = req.body; // Array of arrays representing CSV rows

    if (!rows || !Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ message: "No data provided" });
    }

    // Get user's template
    const template = await Template.findOne({ userId: req.user.id });
    if (!template) {
      return res.status(400).json({ 
        message: "Template not configured. Please configure your template first." 
      });
    }

    const { columnOrder } = template;
    const errors = [];
    const validRows = [];
    
    rows.forEach((row, index) => {
      const rowErrors = [];
      // Initialize fieldErrors as an array matching columnOrder length
      const fieldErrors = Array(columnOrder.length).fill(null).map(() => []);
    
      columnOrder.forEach((fieldName, colIndex) => {
        const rawValue = row[colIndex];
        const value = rawValue?.trim?.() || "";
        const dbField = fieldMap[fieldName];
    
        const pushFieldError = (message) => {
          rowErrors.push(message);
          fieldErrors[colIndex].push(message);
        };
    
        // Required value check
        if (!value) {
          pushFieldError(`${fieldName} is required`);
          return; // Skip other checks if empty
        }
    
        // Email validation
        if (dbField === "email" && !emailRegex.test(value)) {
          pushFieldError("Invalid email format");
        }
    
        // Contact number validation
        if (dbField === "contactNumber" && !/^[0-9+\-\s()]*$/.test(value)) {
          pushFieldError("Contact number must be numeric");
        }
    
        // Numeric fields validation
        if (numericDbFields.has(dbField) && isNaN(Number(value))) {
          pushFieldError(`${fieldName} must be a number`);
        }
      });
    
      if (rowErrors.length > 0) {
        errors.push({
          row: index + 1,
          errors: rowErrors,      // all errors in this row
          fieldErrors,            // array of arrays per column
          values: row
        });
      } else {
        validRows.push({
          row: index + 1,
          values: row,
          student: mapToStudent(row, columnOrder)
        });
      }
    });
    

    res.json({
      valid: validRows,
      errors,
      template: columnOrder
    });
  } catch (err) {
    console.error("Validation error:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// Upload validated students
router.post("/upload", authenticateToken, async (req, res) => {
  console.log("📥 Received upload request");

  try {
    const { students } = req.body;

    if (!students || students.length === 0) {
      return res.status(400).json({ message: "No student data provided." });
    }

    try {
      console.log("🧩 Attempting bulk insert...");
      const inserted = await Student.insertMany(students, { ordered: false });
      console.log(`✅ Inserted ${inserted.length} records`);

      res.status(200).json({
        message: "Upload completed.",
        insertedCount: inserted.length,
      });
    } catch (err) {
      console.error("⚠️ Bulk insert error:", err);
      const insertedCount = err.result?.nInserted || 0;
      const writeErrors = err.writeErrors || [];

      res.status(207).json({
        message: "Upload partially completed.",
        insertedCount,
        errors: writeErrors.map(e => ({
          index: e.index,
          studentId: students[e.index]?.studentId,
          error: e.errmsg,
        })),
      });
    }
  } catch (err) {
    console.error("❌ Upload error:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// Extract students (get all students for the user)
router.get("/extract", authenticateToken, async (req, res) => {
  try {
    const { limit = 1000, skip = 0 } = req.query;
    
    const students = await Student.find()
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ studentId: 1 });

    const total = await Student.countDocuments();

    res.json({
      students,
      total,
      limit: parseInt(limit),
      skip: parseInt(skip)
    });
  } catch (err) {
    console.error("Extract error:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// Get single student by ID
router.get("/:studentId", authenticateToken, async (req, res) => {
  try {
    const student = await Student.findOne({ studentId: req.params.studentId });
    
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    res.json(student);
  } catch (err) {
    console.error("Get student error:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// Edit student with audit logging
router.put("/:studentId", authenticateToken, async (req, res) => {
  try {
    const { studentId } = req.params;
    const updates = req.body;

    // Get current student data
    const currentStudent = await Student.findOne({ studentId });
    if (!currentStudent) {
      return res.status(404).json({ message: "Student not found" });
    }

    // Create audit logs for changed fields (exclude _id and __v)
    const auditLogs = [];
    const changes = {};
    const excludedFields = ["_id", "__v"];

    Object.keys(updates).forEach(field => {
      // Skip MongoDB internal fields
      if (excludedFields.includes(field)) return;
      
      const oldValue = currentStudent[field];
      const newValue = updates[field];

      if (oldValue !== newValue) {
        changes[field] = { old: oldValue, new: newValue };
        auditLogs.push({
          userId: req.user.id,
          studentId: studentId,
          action: "edit",
          field: field,
          oldValue: oldValue,
          newValue: newValue,
          timestamp: new Date()
        });
      }
    });

    if (auditLogs.length === 0) {
      return res.json({ message: "No changes detected", student: currentStudent });
    }

    // Update student
    Object.assign(currentStudent, updates);
    const updatedStudent = await currentStudent.save();

    // Save audit logs
    await AuditLog.insertMany(auditLogs);

    res.json({
      message: "Student updated successfully",
      student: updatedStudent,
      changes: Object.keys(changes).length
    });
  } catch (err) {
    console.error("Edit student error:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

export default router;
