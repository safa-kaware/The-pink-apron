import "dotenv/config";
import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.js";
import recipeRoutes from "./routes/recipes.js";
import aiRoutes from "./routes/ai.js";
import { runKitchenIfDue, startLocalScheduler } from "./kitchen.js";

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRoutes);
app.use("/api/recipes", recipeRoutes);
app.use("/api/ai", aiRoutes);

// Called every hour by GitHub Actions: adds one new AI recipe if one is due
app.get("/api/cron/kitchen", async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "unauthorized" });
  }
  try {
    res.json(await runKitchenIfDue());
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// JSON errors (for example: upload too large, database trouble)
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.name === "MulterError" ? 400 : 500).json({ error: err.message || "Something went wrong" });
});

// Vercel runs the exported app. Locally we start our own server.
if (!process.env.VERCEL) {
  const port = process.env.PORT || 4000;
  app.listen(port, () => {
    console.log(`Pink Apron API running on http://localhost:${port}`);
    startLocalScheduler();
  });
}

export default app;