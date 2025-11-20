import express from "express";
import User from "../models/User.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomBytes } from "crypto";
import axios from "axios";
import speakeasy from "speakeasy";
import QRCode from "qrcode";
import svgCaptcha from "svg-captcha";
const { createCaptcha } = svgCaptcha; 


const router = express.Router();

/* ---------- PASSWORD RESET ---------- */

router.post("/reset-password/:token", async (req, res) => {
  const { token } = req.params;
  const { newPassword } = req.body;

  try {
    const user = await User.findOne({
      resetToken: token,
      resetTokenExpires: { $gt: Date.now() },
    });

    if (!user) return res.status(400).json({ message: "Invalid or expired reset token." });

    user.password = newPassword;
    user.resetToken = undefined;
    user.resetTokenExpires = undefined;
    await user.save();

    res.json({ message: "Password successfully reset." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/forgot-password", async (req, res) => {
  const { email } = req.body;
  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });

    const token = randomBytes(32).toString("hex");
    user.resetToken = token;
    user.resetTokenExpires = Date.now() + 15 * 60 * 1000; // 15 min
    await user.save();

    const resetLink = `http://localhost:3000/reset-password/${token}`;
    await axios.post("http://localhost:4001/send", {
      to: email,
      subject: "Reset your password",
      text: `Click this link to reset your password: ${resetLink}`,
    });

    res.json({ message: "Password reset link sent to your email." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});



/* ---------- REGISTER ---------- */

router.post("/register", async (req, res) => {
  try {
    const { username, email, password, captcha } = req.body;

    // -------------------------------
    // VERIFY CAPTCHA (canvas-based)
    // -------------------------------
    if (!captcha) {
      return res.status(400).json({ message: "CAPTCHA missing" });
    }

    // Compare user input to session value (case-insensitive)
    if (!req.session.captcha || captcha.toUpperCase() !== req.session.captcha.toUpperCase()) {
      return res.status(400).json({ message: "CAPTCHA failed" });
    }

    // Clear CAPTCHA from session so it can't be reused
    req.session.captcha = null;

    // -------------------------------
    // Continue registration
    // -------------------------------
    const verificationToken = randomBytes(20).toString("hex");

    // Just assign raw password, pre-save hook will hash it automatically
    const user = new User({
      username,
      email,
      password, // raw password
      verificationToken,
      isVerified: false,
      mfaEnabled: false,
      mfaSecret: null,
    });

    await user.save();

    // Send verification email
    await axios.post("http://localhost:4001/send", {
      to: email,
      subject: "Verify your email",
      text: `Click this link to verify your account: http://localhost:3000/verify-email/${verificationToken}`,
    });

    res.status(201).json({
      message: "Registration successful. Please check your email to verify your account.",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});


/* ---------- EMAIL VERIFICATION ---------- */

router.get("/verify-email/:token", async (req, res) => {
  try {
    const { token } = req.params;
    const user = await User.findOne({ verificationToken: token });
    if (!user) return res.status(400).send("Invalid or expired verification token.");

    user.isVerified = true;
    user.verificationToken = undefined;
    await user.save();

    res.json({ message: "Email verified! You can now log in." });
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

/* ---------- MFA SETUP ---------- */

router.post("/mfa/setup", async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });

    const secret = speakeasy.generateSecret({ name: `MyNews (${user.email})`, issuer: "MyNewsApp" });
     console.log("OTPAuth URL:", secret.otpauth_url);
    user.mfaSecret = secret.base32;
    await user.save();

    const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url);
    res.json({ qrCodeUrl, secret: secret.base32 });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/mfa/verify", async (req, res) => {
  const { email, token } = req.body;
  const user = await User.findOne({ email });
  if (!user || !user.mfaSecret) return res.status(400).json({ message: "MFA not set up" });

  const verified = speakeasy.totp.verify({
    secret: user.mfaSecret,
    encoding: "base32",
    token,
    window: 1,
  });

  if (!verified) return res.status(400).json({ message: "Invalid MFA code" });

  if (!user.mfaEnabled) {
    user.mfaEnabled = true;
    await user.save();
  }

  res.json({ message: "MFA verified successfully" });
});

/* ---------- LOGIN ---------- */

const verifyCaptcha = async (token) => {
  const secret = process.env.RECAPTCHA_SECRET_KEY;
  const url = `https://www.google.com/recaptcha/api/siteverify?secret=${secret}&response=${token}`;
  try {
    const response = await axios.post(url);
    return response.data.success; // true or false
  } catch (err) {
    console.error("Captcha verification failed:", err);
    return false;
  }
};

router.post("/login", async (req, res) => {
  try {
    const { email, password, captchaToken, mfaToken } = req.body;

    if (!captchaToken) return res.status(400).json({ message: "CAPTCHA missing" });

    const captchaValid = await verifyCaptcha(captchaToken);
    if (!captchaValid) return res.status(400).json({ message: "CAPTCHA failed" });

    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "Invalid credentials" });
    if (!user.isVerified) return res.status(403).json({ message: "Please verify your email" });

    const isMatch = await bcrypt.compare(password.trim(), user.password);
    if (!isMatch) return res.status(400).json({ message: "Invalid credentials" });

    // Handle MFA
    if (user.mfaEnabled) {
      if (!mfaToken) {
        // MFA is enabled but no token provided → frontend should ask for MFA code
        return res.status(200).json({ mfaRequired: true, mfaEnabled: true, message: "MFA token required" });
      }

      const verified = speakeasy.totp.verify({
        secret: user.mfaSecret,
        encoding: "base32",
        token: mfaToken,
        window: 1,
      });

      if (!verified) return res.status(400).json({ message: "Invalid MFA token" });
    }

    // If MFA is not enabled or MFA verification passed, issue JWT
    const jwtToken = jwt.sign(
      { id: user._id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    res.json({
      token: jwtToken,
      mfaEnabled: user.mfaEnabled,
      message: "Login successful"
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ message: "Server error" });
  }
});



export default router;
