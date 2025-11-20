import express from "express";
import mongoose from "mongoose";
import dotenv from "dotenv";
import cors from "cors";
import authRoutes from "./routes/authRoutes.js";
import session from "express-session"; 
import captchaRoutes from "./routes/captchaRoutes.js";
import mfaRoutes from "./routes/mfaRoutes.js";

dotenv.config();
const app = express();
app.use(cors({
  origin: "http://localhost:3000", // your frontend
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api/auth/mfa", mfaRoutes);

app.use(
  session({
    secret: process.env.SESSION_SECRET || "secret123",
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false }, 
  })
);






// Routes
app.use("/api/auth", authRoutes);
app.use("/api/auth", captchaRoutes);

const PORT = process.env.PORT || 4000;
const MONGODB_URI = process.env.MONGODB_URI;

mongoose
  .connect(MONGODB_URI)
  .then(() => console.log("✅ Connected to MongoDB"))
  .catch((err) => console.error("❌ MongoDB connection error:", err));

app.listen(PORT, () => console.log(`Auth Service running on port ${PORT}`));
