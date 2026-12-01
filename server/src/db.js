import pg from "pg";

// Return real numbers (not strings) for COUNT() and AVG()
pg.types.setTypeParser(20, (v) => parseInt(v, 10));
pg.types.setTypeParser(1700, (v) => parseFloat(v));

export const KITCHEN_EMAIL = "kitchen@pinkapron.local";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing. Add it to server/.env (or the Vercel environment variables).");
}

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: process.env.VERCEL ? 2 : 5,
});

export async function query(text, params = []) {
  const res = await pool.query(text, params);
  return res.rows;
}

export async function one(text, params = []) {
  return (await query(text, params))[0] ?? null;
}

export default pool;