import { Router } from "express";
import bcrypt from "bcryptjs";
import { one, KITCHEN_EMAIL } from "../db.js";
import { signToken, requireAuth } from "../auth.js";

const r = Router();

r.post("/register", async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
    return res.status(400).json({ error: "Name, email and a password of 6+ characters are required" });
  }
  const mail = email.trim().toLowerCase();
  if (mail === KITCHEN_EMAIL) return res.status(400).json({ error: "That email can't be used" });
  if (await one("SELECT id FROM users WHERE email = $1", [mail])) {
    return res.status(409).json({ error: "That email is already registered" });
  }
  const hash = bcrypt.hashSync(password, 10);
  const row = await one("INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id", [
    name.trim(),
    mail,
    hash,
  ]);
  const user = { id: row.id, name: name.trim() };
  res.status(201).json({ token: signToken(user), user });
});

r.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  const row = await one("SELECT * FROM users WHERE email = $1", [String(email || "").trim().toLowerCase()]);
  if (!row || !bcrypt.compareSync(String(password || ""), row.password_hash)) {
    return res.status(401).json({ error: "Wrong email or password" });
  }
  const user = { id: row.id, name: row.name };
  res.json({ token: signToken(user), user });
});

r.get("/me", requireAuth, (req, res) => {
  res.json({ user: { id: req.user.id, name: req.user.name } });
});

export default r;