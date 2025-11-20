import express from "express";
import AuditLog from "../models/AuditLog.js";
import { authenticateToken } from "../middleware/auth.js";

const router = express.Router();

// Get audit logs for the current user
router.get("/", authenticateToken, async (req, res) => {
  try {
    const { studentId, limit = 100, skip = 0 } = req.query;
    
    const query = { userId: req.user.id };
    if (studentId) {
      query.studentId = studentId;
    }

    const logs = await AuditLog.find(query)
      .sort({ timestamp: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip));

    const total = await AuditLog.countDocuments(query);

    res.json({
      logs,
      total,
      limit: parseInt(limit),
      skip: parseInt(skip)
    });
  } catch (err) {
    console.error("Error fetching audit logs:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

export default router;

