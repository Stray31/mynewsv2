// TAKE NOTE IBA TO DUN SA IMAGE SELECTION HA, INDEPENDENT TO

import express from "express";
import { createCanvas } from "canvas";

const router = express.Router();

// GET /api/auth/captcha
router.get("/captcha", (req, res) => {
  const canvas = createCanvas(120, 40);
  const ctx = canvas.getContext("2d");

  // Generate random 5-character string
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let captchaText = "";
  for (let i = 0; i < 5; i++) {
    captchaText += chars.charAt(Math.floor(Math.random() * chars.length));
  }

  // Store CAPTCHA in memory (or session)
  req.session = req.session || {};
  req.session.captcha = captchaText;

  // Draw background
  ctx.fillStyle = "#f0f0f0";
  ctx.fillRect(0, 0, 120, 40);

  // Draw text
  ctx.font = "25px Arial";
  ctx.fillStyle = "#000";
  ctx.fillText(captchaText, 15, 30);

  res.set("Content-Type", "image/png");
  canvas.pngStream().pipe(res);
});

export default router;
