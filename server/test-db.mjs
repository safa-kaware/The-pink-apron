import "dotenv/config";
import pg from "pg";

const url = process.env.DATABASE_URL || "";
try {
  const u = new URL(url);
  console.log(
    "host:", u.hostname,
    "| port:", u.port,
    "| user:", decodeURIComponent(u.username),
    "| password length:", decodeURIComponent(u.password).length
  );
} catch {
  console.log("DATABASE_URL is not a valid URL. A symbol in the password probably needs encoding.");
}

const pool = new pg.Pool({ connectionString: url, ssl: { rejectUnauthorized: false } });
try {
  const r = await pool.query("select now()");
  console.log("connected:", r.rows[0]);
} catch (e) {
  console.log("failed:", e.message);
}
await pool.end();