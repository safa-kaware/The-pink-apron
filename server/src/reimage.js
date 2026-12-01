import "dotenv/config";
import pool, { query, KITCHEN_EMAIL } from "./db.js";
import { saveRecipeImage } from "./images.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const everything = process.argv[2] === "all";

const rows = await query(
  `SELECT r.id, r.title, r.category, r.ingredients FROM recipes r
   JOIN users u ON u.id = r.user_id
   WHERE u.email = $1 AND ($2::boolean OR r.image_url = '')`,
  [KITCHEN_EMAIL, everything]
);

for (let i = 0; i < rows.length; i++) {
  const r = rows[i];
  console.log(`[${i + 1}/${rows.length}] ${r.title}`);
  const url = await saveRecipeImage({ title: r.title, category: r.category, ingredients: r.ingredients });
  if (url) await query("UPDATE recipes SET image_url = $1 WHERE id = $2", [url, r.id]);
  await sleep(500);
}
console.log("Done.");
await pool.end();