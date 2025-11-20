import express from "express";
import mongoose from "mongoose";
import dotenv from "dotenv";
import cors from "cors";
import studentRoutes from "./routes/studentRoutes.js";
import templateRoutes from "./routes/templateRoutes.js";
import auditRoutes from "./routes/auditRoutes.js";

dotenv.config();

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB connected"))
  .catch(err => console.error("MongoDB connection error:", err));

app.use("/api/students", studentRoutes);
app.use("/api/templates", templateRoutes);
app.use("/api/audit", auditRoutes);

// Health check route
app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "fileupload-service" });
});

const PORT = process.env.PORT || 4004;
app.listen(PORT, () => {
  console.log(`🚀 Student service running on port ${PORT}`);
  console.log(`📋 Routes registered:`);
  console.log(`   - GET/POST /api/templates`);
  console.log(`   - GET /api/audit`);
  console.log(`   - POST /api/students/validate`);
  console.log(`   - POST /api/students/upload`);
  console.log(`   - GET /api/students/extract`);
});
