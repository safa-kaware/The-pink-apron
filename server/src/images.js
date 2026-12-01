import { uploadImage } from "./storage.js";

const HEADERS = { "User-Agent": "PinkApron/1.0 (student project)" };

const STYLE =
  "vibrant saturated colors, high contrast, sharp focus, shallow depth of field, bright studio lighting, fresh and appetizing, clean minimal background, close-up hero shot, professional editorial food photography, no people, no hands, no text, no watermark";

const SERVING = {
  Drink: "served in a tall glass with ice and a fresh garnish",
  Dessert: "elegant dessert plating on a ceramic plate",
  Breakfast: "bright breakfast presentation",
  Snack: "served on a small plate, ready to eat",
};

function buildImagePrompt(recipe) {
  const title = typeof recipe === "string" ? recipe : recipe.title;
  const main = (recipe.ingredients || [])
    .slice(0, 5)
    .map((i) => i.name)
    .join(", ");
  const serving = SERVING[recipe.category] || "beautifully plated on a ceramic plate";
  return `${title}${main ? `, made with ${main}` : ""}, ${serving}, ${STYLE}`;
}

async function download(url) {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(60000) });
  const type = (res.headers.get("content-type") || "").split(";")[0].trim();
  if (!res.ok || !type.startsWith("image/")) throw new Error(`download returned ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 5000) throw new Error("image came back too small");
  if (buf.length > 8 * 1024 * 1024) throw new Error("image is too large");
  const ext = type.includes("png") ? ".png" : type.includes("webp") ? ".webp" : type.includes("svg") ? ".svg" : ".jpg";
  return uploadImage(buf, type, ext);
}

// Source 1: AI-generated image with Cloudflare Workers AI (FLUX.1 schnell)
async function generateWithCloudflare(recipe) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !token) return null;

  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: buildImagePrompt(recipe) }),
      signal: AbortSignal.timeout(90000),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.result?.image) {
    throw new Error(`Cloudflare returned ${res.status} ${data.errors?.[0]?.message || ""}`.trim());
  }
  return uploadImage(Buffer.from(data.result.image, "base64"), "image/jpeg", ".jpg");
}

// Source 2: TheMealDB (free, no key)
async function mealDbUrl(title) {
  const res = await fetch(`https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(title)}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.meals?.[0]?.strMealThumb || null;
}

// Source 3: Wikipedia page image for well-known dishes
async function wikipediaUrl(title) {
  const res = await fetch(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`,
    { headers: HEADERS, signal: AbortSignal.timeout(15000) }
  );
  if (!res.ok) return null;
  const d = await res.json();
  if (d.type === "disambiguation") return null;
  return d.originalimage?.source || d.thumbnail?.source || null;
}

// Returns the public image URL, or "" if nothing worked
export async function saveRecipeImage(recipe) {
  const title = typeof recipe === "string" ? recipe : recipe.title;
  const fullRecipe = typeof recipe === "string" ? { title } : recipe;

  try {
    const saved = await generateWithCloudflare(fullRecipe);
    if (saved) {
      console.log(`  AI image for "${title}" (Cloudflare)`);
      return saved;
    }
  } catch (e) {
    console.log(`  Cloudflare failed for "${title}": ${e.message}`);
  }

  for (const [name, find] of [["TheMealDB", mealDbUrl], ["Wikipedia", wikipediaUrl]]) {
    try {
      const url = await find(title);
      if (!url) continue;
      const saved = await download(url);
      console.log(`  photo for "${title}" from ${name}`);
      return saved;
    } catch (e) {
      console.log(`  ${name} failed for "${title}": ${e.message}`);
    }
  }
  console.log(`  no image found for "${title}"`);
  return "";
}