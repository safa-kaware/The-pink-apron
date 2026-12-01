import "dotenv/config";
import pool from "./db.js";
import { addKitchenRecipe } from "./kitchen.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const count = Number(process.argv[2]) || 18;
let added = 0;

for (let i = 0; i < count; i++) {
  try {
    console.log(`[${i + 1}/${count}] generating...`);
    const r = await addKitchenRecipe();
    console.log(`  added: ${r.title} (${r.category})`);
    added++;
  } catch (e) {
    console.log(`  failed: ${e.message}`);
  }
  await sleep(2500);
}
console.log(`Done. Added ${added} recipes.`);
await pool.end();