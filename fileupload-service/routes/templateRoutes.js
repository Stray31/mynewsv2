import express from "express";
import Template from "../models/Template.js";
import { authenticateToken } from "../middleware/auth.js";

const router = express.Router();

// Get user's template configuration
router.get("/", authenticateToken, async (req, res) => {
  try {
    const userId = String(req.user.id); // Ensure userId is a string
    const template = await Template.findOne({ userId: userId });
    
    if (!template) {
      return res.status(404).json({ message: "Template not found. Please configure your template first." });
    }

    res.json(template);
  } catch (err) {
    console.error("Error fetching template:", err);
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

// Save/Update user's template configuration
router.post("/", authenticateToken, async (req, res) => {
  try {
    const userId = String(req.user.id); // Ensure userId is a string
    console.log("Template save request from user:", userId);
    const { columnOrder } = req.body;

    if (!columnOrder || !Array.isArray(columnOrder) || columnOrder.length === 0) {
      return res.status(400).json({ message: "Column order is required and must be a non-empty array" });
    }

    console.log("Saving template with column order:", columnOrder.length, "columns");

    const template = await Template.findOneAndUpdate(
      { userId: userId },
      { 
        userId: userId,
        columnOrder,
        updatedAt: Date.now()
      },
      { upsert: true, new: true, runValidators: true }
    );

    console.log("Template saved successfully:", template._id);

    res.json({
      message: "Template saved successfully",
      template
    });
  } catch (err) {
    console.error("Error saving template:", err);
    console.error("Error details:", err.message, err.stack);
    res.status(500).json({ 
      message: "Server error", 
      error: err.message,
      details: process.env.NODE_ENV === "development" ? err.stack : undefined
    });
  }
});

export default router;

