import express from "express";
import User from "../models/User.js";
import speakeasy from "speakeasy";
import QRCode from "qrcode";
import jwt from "jsonwebtoken";

const router = express.Router();

// 1️⃣ Start MFA setup - generate QR & temp secret
router.post("/setup", async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });

    const secret = speakeasy.generateSecret({
      name: `MyNewsApp:${user.email}`,
      issuer: "MyNewsApp",
      length: 20,
    });

    user.mfaTempSecret = secret.base32; // only temporary
    await user.save();
    console.log("MFA setup complete. MFAEnabled:", user.mfaEnabled, "MFASecret:", user.mfaSecret);

    const qrDataURL = await QRCode.toDataURL(secret.otpauth_url);
    res.json({ qrDataURL, secret: secret.base32 });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// 2️⃣ Verify MFA setup - move temp -> permanent secret
router.post("/verify-setup", async (req, res) => {
  try {
    console.log("MFA verify-setup request received:", req.body);
    const { email, token } = req.body;
    const user = await User.findOne({ email });
    console.log("Found user:", user.email);
console.log("Temp secret:", user.mfaTempSecret);
    if (!user || !user.mfaTempSecret)
      return res.status(400).json({ message: "MFA setup not initiated." });

    const verified = speakeasy.totp.verify({
      secret: user.mfaTempSecret,
      encoding: "base32",
      token,
      window: 1,
    });

    if (!verified) return res.status(400).json({ message: "Invalid MFA token." });

    // Move temp secret -> permanent secret
    user.mfaSecret = user.mfaTempSecret;
    user.mfaEnabled = true;
    user.mfaTempSecret = undefined;
    await user.save();

    // Return JWT immediately
    const jwtToken = jwt.sign({ id: user._id, email: user.email }, process.env.JWT_SECRET, { expiresIn: "1h" });
    res.json({ message: "MFA enabled successfully!", token: jwtToken, mfaEnabled: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// 3️⃣ Verify MFA login - for users with MFA enabled
router.post("/verify-login", async (req, res) => {
  try {
    const { email, token } = req.body;
    const user = await User.findOne({ email });
    if (!user || !user.mfaSecret) return res.status(400).json({ message: "MFA not set up" });

    const verified = speakeasy.totp.verify({
      secret: user.mfaSecret,
      encoding: "base32",
      token,
      window: 1,
    });
    console.log("TOTP verified?", verified); 
    if (!verified) return res.status(400).json({ message: "Invalid MFA token" });

    const jwtToken = jwt.sign({ id: user._id, email: user.email }, process.env.JWT_SECRET, { expiresIn: "1h" });
    res.json({ token: jwtToken });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;
