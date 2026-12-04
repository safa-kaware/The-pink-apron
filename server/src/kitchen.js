import crypto from "crypto";
import bcrypt from "bcryptjs";
import { query, one, KITCHEN_EMAIL } from "./db.js";
import { askGroqJSON, normalizeRecipe, RECIPE_SHAPE, CATEGORIES } from "./ai.js";
import { saveRecipeImage } from "./images.js";

const CATS = CATEGORIES.filter((c) => c !== "Other");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const IDEA_SYSTEM = `You plan the homepage of a recipe-sharing app. Suggest ONE appealing, specific, real dish for the requested category, from any world cuisine. Return ONLY a JSON object: {"title": string}.`;
const CHEF_SYSTEM = `You are a creative home-cooking chef writing recipes for a recipe-sharing app. ${RECIPE_SHAPE}`;

export async function getKitchenId() {
  let row = await one("SELECT id FROM users WHERE email = $1", [KITCHEN_EMAIL]);
  if (!row) {
    const hash = bcrypt.hashSync(crypto.randomBytes(24).toString("hex"), 10);
    row = await one(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email RETURNING id`,
      ["Pink Apron Kitchen", KITCHEN_EMAIL, hash]
    );
  }
  return row.id;
}

async function withRetry(fn) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt === 3) throw e;
      await sleep(e.message.includes("429") ? 20000 : 3000);
    }
  }
}

// Pick the category with the fewest recipes so the page stays balanced
async function pickCategory(kitchenId) {
  const rows = await query(
    "SELECT category, COUNT(*)::int AS n FROM recipes WHERE user_id = $1 GROUP BY category",
    [kitchenId]
  );
  const counts = Object.fromEntries(CATS.map((c) => [c, 0]));
  for (const r of rows) if (r.category in counts) counts[r.category] = r.n;
  const min = Math.min(...Object.values(counts));
  const pool = CATS.filter((c) => counts[c] === min);
  return pool[Math.floor(Math.random() * pool.length)];
}

async function pickDish(kitchenId, category) {
  const titles = (await query("SELECT title FROM recipes WHERE user_id = $1 ORDER BY id DESC LIMIT 80", [kitchenId])).map(
    (r) => r.title
  );
  const out = await askGroqJSON(
    IDEA_SYSTEM,
    `Category: ${category}\nAlready on the site (do not repeat or closely copy any of these):\n${titles.join("\n") || "(none yet)"}`
  );
  return String(out.title || "").trim();
}

export async function addKitchenRecipe() {
  const kid = await getKitchenId();
  const category = await pickCategory(kid);
  const title = await withRetry(() => pickDish(kid, category));
  if (!title) throw new Error("the AI returned no dish name");
  if (await one("SELECT 1 AS x FROM recipes WHERE user_id = $1 AND lower(title) = lower($2)", [kid, title])) {
    throw new Error(`"${title}" is already on the site`);
  }

  const r = await withRetry(async () => {
    const x = normalizeRecipe(
      await askGroqJSON(CHEF_SYSTEM, `Create a complete, realistic recipe for "${title}" (category: ${category}). Use exactly this title.`)
    );
    if (!x.ingredients.length || !x.steps.length) throw new Error("incomplete recipe from the AI");
    return x;
  });
  r.title = title;
  r.category = category;

  const image = await saveRecipeImage(r);
  await query(
    `INSERT INTO recipes (user_id, title, description, category, servings, prep_time, cook_time,
       ingredients, steps, tags, image_url, is_public, is_ai)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11, true, true)`,
    [
      kid, r.title, r.description, r.category, r.servings, r.prepTime, r.cookTime,
      JSON.stringify(r.ingredients), JSON.stringify(r.steps), JSON.stringify(r.tags), image,
    ]
  );
  return { title: r.title, category: r.category };
}

// Adds a new recipe if one is due. The hourly job calls this.
// minGapMin: shortest time allowed since the last recipe (blocks accidental double runs).
export async function runKitchenIfDue({ minGapMin, catchUp = true } = {}) {
  const everyMin = Math.max(5, Number(process.env.AUTO_RECIPE_EVERY_MIN) || 60);
  const max = Number(process.env.KITCHEN_MAX) || 1000;
  const gapMin = minGapMin ?? Math.max(10, Math.round(everyMin * 0.4)); // about 24 min for a 60 min interval
  const kid = await getKitchenId();
  const row = await one(
    `SELECT COUNT(*)::int AS n, EXTRACT(EPOCH FROM (now() - MAX(created_at)))::int AS age
     FROM recipes WHERE user_id = $1`,
    [kid]
  );

  if (row.n >= max) {
    return { skipped: `recipe limit reached (${row.n}/${max}). Raise KITCHEN_MAX to keep adding` };
  }
  const ageMinutes = row.n > 0 ? Math.round(row.age / 60) : null;
  if (row.n > 0 && row.age < gapMin * 60) {
    return { skipped: `last recipe was ${ageMinutes} min ago`, ageMinutes };
  }

  // If runs were missed (GitHub can delay or skip them), catch up with up to 2 recipes
  const missed = row.n > 0 && catchUp ? Math.floor(row.age / (everyMin * 60)) : 1;
  const want = Math.min(2, Math.max(1, missed));

  const added = [];
  for (let i = 0; i < want; i++) {
    try {
      added.push(await addKitchenRecipe());
    } catch (e) {
      if (!added.length) throw e; // nothing added at all: report the error
      break; // keep what we already added
    }
  }
  return { added, ageMinutes };
}

// Local development only: check once a minute, strictly once per interval
export function startLocalScheduler() {
  if (String(process.env.AUTO_RECIPES).toLowerCase() === "off") return;
  const everyMin = Math.max(5, Number(process.env.AUTO_RECIPE_EVERY_MIN) || 60);
  let running = false;
  let pauseUntil = 0;
  const tick = async () => {
    if (running || Date.now() < pauseUntil) return;
    running = true;
    try {
      const r = await runKitchenIfDue({ minGapMin: everyMin, catchUp: false });
      for (const a of r.added || []) console.log(`[kitchen] added "${a.title}" (${a.category})`);
    } catch (e) {
      pauseUntil = Date.now() + 10 * 60 * 1000;
      console.log("[kitchen] skipped, will retry later:", e.message.slice(0, 160));
    } finally {
      running = false;
    }
  };
  setTimeout(tick, 15_000);
  setInterval(tick, 60_000);
  console.log("Auto recipes: local scheduler on");
}