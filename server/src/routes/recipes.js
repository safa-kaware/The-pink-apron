import { Router } from "express";
import multer from "multer";
import { waitUntil } from "@vercel/functions";
import { query, one, KITCHEN_EMAIL } from "../db.js";
import { requireAuth, optionalAuth } from "../auth.js";
import { normalizeRecipe } from "../ai.js";
import { saveRecipeImage } from "../images.js";
import { uploadImage } from "../storage.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(png|jpe?g|webp|gif)$/.test(file.mimetype)),
});

// $1 is always the current user's id (0 when signed out)
const BASE_SQL = `
SELECT r.*, u.name AS author_name,
  (SELECT COUNT(*)::int FROM likes l WHERE l.recipe_id = r.id) AS like_count,
  (SELECT COUNT(*)::int FROM comments c WHERE c.recipe_id = r.id) AS comment_count,
  (SELECT ROUND(AVG(x.value), 1)::float8 FROM ratings x WHERE x.recipe_id = r.id) AS avg_rating,
  (SELECT COUNT(*)::int FROM ratings x WHERE x.recipe_id = r.id) AS rating_count,
  EXISTS(SELECT 1 FROM likes l WHERE l.recipe_id = r.id AND l.user_id = $1) AS liked,
  EXISTS(SELECT 1 FROM favorites f WHERE f.recipe_id = r.id AND f.user_id = $1) AS favorited,
  (SELECT x.value FROM ratings x WHERE x.recipe_id = r.id AND x.user_id = $1) AS my_rating
FROM recipes r JOIN users u ON u.id = r.user_id`;

function format(row) {
  return {
    id: row.id,
    userId: row.user_id,
    authorName: row.author_name,
    title: row.title,
    description: row.description,
    category: row.category,
    servings: row.servings,
    prepTime: row.prep_time,
    cookTime: row.cook_time,
    ingredients: row.ingredients,
    steps: row.steps,
    tags: row.tags,
    imageUrl: row.image_url,
    sourceUrl: row.source_url,
    isPublic: !!row.is_public,
    isAi: !!row.is_ai,
    createdAt: row.created_at,
    likeCount: row.like_count,
    commentCount: row.comment_count,
    avgRating: row.avg_rating,
    ratingCount: row.rating_count,
    liked: !!row.liked,
    favorited: !!row.favorited,
    myRating: row.my_rating,
  };
}

export async function getRecipe(id, uid) {
  if (!Number.isInteger(id)) return null;
  const row = await one(`${BASE_SQL} WHERE r.id = $2`, [uid, id]);
  return row ? format(row) : null;
}
const canView = (rec, uid) => !!rec && (rec.isPublic || rec.userId === uid);

export async function insertRecipe(uid, d, { imageUrl, sourceUrl, isPublic, isAi }) {
  const row = await one(
    `INSERT INTO recipes (user_id, title, description, category, servings, prep_time, cook_time,
       ingredients, steps, tags, image_url, source_url, is_public, is_ai)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11, $12, $13, $14)
     RETURNING id`,
    [
      uid, d.title, d.description, d.category, d.servings, d.prepTime, d.cookTime,
      JSON.stringify(d.ingredients), JSON.stringify(d.steps), JSON.stringify(d.tags),
      imageUrl || "", sourceUrl || "", !!isPublic, !!isAi,
    ]
  );
  const id = row.id;

  if (!imageUrl) {
    // No photo yet: generate one in the background and attach it
    const job = saveRecipeImage(d)
      .then((url) => url && query("UPDATE recipes SET image_url = $1 WHERE id = $2 AND image_url = ''", [url, id]))
      .catch(() => {});
    try {
      waitUntil(job); // keeps the serverless function alive until the image is saved
    } catch {
      /* not running on Vercel: the promise just continues in the background */
    }
  }
  return id;
}

const r = Router();

// ---------- image upload ----------
r.post("/upload", requireAuth, upload.single("image"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Please choose a PNG, JPG, WEBP or GIF image (max 4 MB)" });
  const ext = { "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" }[req.file.mimetype] || ".jpg";
  const url = await uploadImage(req.file.buffer, req.file.mimetype, ext);
  res.json({ url });
});

// ---------- list ----------
r.get("/", optionalAuth, async (req, res) => {
  const uid = req.user?.id ?? 0;
  const scope = req.query.scope || "discover";
  const q = String(req.query.q || "").trim();
  const category = req.query.category || "All";
  const limit = Math.min(Number(req.query.limit) || 12, 50);
  const offset = Number(req.query.offset) || 0;

  if ((scope === "mine" || scope === "favorites") && !uid) {
    return res.status(401).json({ error: "Please sign in first" });
  }

  const params = [uid];
  const add = (v) => {
    params.push(v);
    return `$${params.length}`;
  };
  const where = [];

  if (scope === "mine") where.push("r.user_id = $1");
  else if (scope === "favorites")
    where.push("r.id IN (SELECT recipe_id FROM favorites WHERE user_id = $1) AND (r.is_public OR r.user_id = $1)");
  else if (scope === "discover") where.push(`r.is_public AND u.email = ${add(KITCHEN_EMAIL)}`);
  else where.push(`r.is_public AND u.email <> ${add(KITCHEN_EMAIL)}`);

  if (q) {
    const p = add(`%${q}%`);
    where.push(`(r.title ILIKE ${p} OR r.ingredients::text ILIKE ${p} OR r.tags::text ILIKE ${p})`);
  }
  if (category !== "All") where.push(`r.category = ${add(category)}`);

  const whereSql = where.join(" AND ");
  const total = (
    await one(
      `SELECT COUNT(*)::int AS n FROM recipes r JOIN users u ON u.id = r.user_id WHERE ${whereSql} AND $1::bigint >= 0`,
      params
    )
  ).n;

  const n = params.length;
  const rows = await query(
    `${BASE_SQL} WHERE ${whereSql} ORDER BY r.created_at DESC, r.id DESC LIMIT $${n + 1} OFFSET $${n + 2}`,
    [...params, limit + 1, offset]
  );
  res.json({ recipes: rows.slice(0, limit).map(format), hasMore: rows.length > limit, total });
});

// ---------- create ----------
r.post("/", requireAuth, async (req, res) => {
  const body = req.body || {};
  const d = normalizeRecipe(body);
  if (!d.title || !d.ingredients.length || !d.steps.length) {
    return res.status(400).json({ error: "A title, at least one ingredient and one step are required" });
  }
  const id = await insertRecipe(req.user.id, d, {
    imageUrl: String(body.imageUrl || "").trim(),
    sourceUrl: String(body.sourceUrl || "").trim(),
    isPublic: body.isPublic !== false,
    isAi: !!body.isAi,
  });
  res.status(201).json(await getRecipe(id, req.user.id));
});

// ---------- read one ----------
r.get("/:id", optionalAuth, async (req, res) => {
  const uid = req.user?.id ?? 0;
  const rec = await getRecipe(Number(req.params.id), uid);
  if (!canView(rec, uid)) return res.status(404).json({ error: "Recipe not found" });
  res.json(rec);
});

// ---------- update ----------
r.put("/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const uid = req.user.id;
  const existing = await getRecipe(id, uid);
  if (!existing) return res.status(404).json({ error: "Recipe not found" });
  if (existing.userId !== uid) return res.status(403).json({ error: "You can only edit your own recipes" });

  const body = req.body || {};
  const d = normalizeRecipe(body);
  if (!d.title || !d.ingredients.length || !d.steps.length) {
    return res.status(400).json({ error: "A title, at least one ingredient and one step are required" });
  }
  await query(
    `UPDATE recipes SET title = $1, description = $2, category = $3, servings = $4, prep_time = $5,
       cook_time = $6, ingredients = $7::jsonb, steps = $8::jsonb, tags = $9::jsonb,
       image_url = $10, source_url = $11, is_public = $12
     WHERE id = $13`,
    [
      d.title, d.description, d.category, d.servings, d.prepTime, d.cookTime,
      JSON.stringify(d.ingredients), JSON.stringify(d.steps), JSON.stringify(d.tags),
      String(body.imageUrl || "").trim() || existing.imageUrl,
      String(body.sourceUrl || "").trim(),
      body.isPublic !== false,
      id,
    ]
  );
  res.json(await getRecipe(id, uid));
});

// ---------- delete ----------
r.delete("/:id", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const existing = await getRecipe(id, req.user.id);
  if (!existing) return res.status(404).json({ error: "Recipe not found" });
  if (existing.userId !== req.user.id) return res.status(403).json({ error: "You can only delete your own recipes" });
  await query("DELETE FROM recipes WHERE id = $1", [id]);
  res.json({ ok: true });
});

// ---------- like / favorite toggles ----------
function toggle(table) {
  return async (req, res) => {
    const id = Number(req.params.id);
    const uid = req.user.id;
    if (!canView(await getRecipe(id, uid), uid)) return res.status(404).json({ error: "Recipe not found" });
    const has = await one(`SELECT 1 AS x FROM ${table} WHERE user_id = $1 AND recipe_id = $2`, [uid, id]);
    if (has) await query(`DELETE FROM ${table} WHERE user_id = $1 AND recipe_id = $2`, [uid, id]);
    else await query(`INSERT INTO ${table} (user_id, recipe_id) VALUES ($1, $2)`, [uid, id]);
    res.json(await getRecipe(id, uid));
  };
}
r.post("/:id/like", requireAuth, toggle("likes"));
r.post("/:id/favorite", requireAuth, toggle("favorites"));

// ---------- rating ----------
r.post("/:id/rate", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const uid = req.user.id;
  const value = Number(req.body?.value);
  if (!Number.isInteger(value) || value < 1 || value > 5) return res.status(400).json({ error: "Rating must be 1 to 5" });
  if (!canView(await getRecipe(id, uid), uid)) return res.status(404).json({ error: "Recipe not found" });
  await query(
    `INSERT INTO ratings (user_id, recipe_id, value) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, recipe_id) DO UPDATE SET value = EXCLUDED.value`,
    [uid, id, value]
  );
  res.json(await getRecipe(id, uid));
});

// ---------- comments ----------
const listComments = (id) =>
  query(
    `SELECT c.id, c.text, c.created_at AS "createdAt", c.user_id AS "userId", u.name AS "authorName"
     FROM comments c JOIN users u ON u.id = c.user_id WHERE c.recipe_id = $1 ORDER BY c.id ASC`,
    [id]
  );

r.get("/:id/comments", optionalAuth, async (req, res) => {
  const id = Number(req.params.id);
  const uid = req.user?.id ?? 0;
  if (!canView(await getRecipe(id, uid), uid)) return res.status(404).json({ error: "Recipe not found" });
  res.json({ comments: await listComments(id) });
});

r.post("/:id/comments", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const uid = req.user.id;
  const text = String(req.body?.text || "").trim();
  if (!text || text.length > 500) return res.status(400).json({ error: "Comment must be 1 to 500 characters" });
  if (!canView(await getRecipe(id, uid), uid)) return res.status(404).json({ error: "Recipe not found" });
  await query("INSERT INTO comments (recipe_id, user_id, text) VALUES ($1, $2, $3)", [id, uid, text]);
  res.status(201).json({ comments: await listComments(id) });
});

// ---------- import (clone into my collection) ----------
r.post("/:id/import", requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const uid = req.user.id;
  const src = await getRecipe(id, uid);
  if (!canView(src, uid)) return res.status(404).json({ error: "Recipe not found" });
  if (src.userId === uid) return res.status(400).json({ error: "That recipe is already yours" });
  const newId = await insertRecipe(uid, src, {
    imageUrl: src.imageUrl,
    sourceUrl: src.sourceUrl,
    isPublic: false,
    isAi: src.isAi,
  });
  res.status(201).json(await getRecipe(newId, uid));
});

export default r;