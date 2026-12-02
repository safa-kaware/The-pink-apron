import { Router } from "express";
import * as cheerio from "cheerio";
import { requireAuth } from "../auth.js";
import { askGroqJSON, normalizeRecipe, RECIPE_SHAPE } from "../ai.js";
import { insertRecipe, getRecipe } from "./recipes.js";

const r = Router();
r.use(requireAuth); // only signed-in users can spend AI calls

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const EXTRACT_SYSTEM = `You extract a COMPLETE cooking recipe from text. The text may contain structured recipe data, a recipe card, the page text, pasted notes, or a YouTube video's title, description and transcript. Several parts may describe the same recipe: combine them and use the most detailed information from each.
Recipes often have several components (for example chicken marinade, coating, coleslaw, sauce and buns). Extract EVERY ingredient of EVERY component with its exact quantity and unit, and put it under the right "group". Extract ALL steps with their full detail (temperatures, times, amounts). Never summarize or shorten, and never invent anything that is not in the text. If a quantity is missing, use null. Convert ISO 8601 durations like PT30M or PT1H15M into minutes. ${RECIPE_SHAPE}`;

const CHEF_SYSTEM = `You are a creative home-cooking chef. Create one original, realistic, detailed recipe that matches the request. ${RECIPE_SHAPE}`;

function checkUrl(raw) {
  let u;
  try {
    u = new URL(String(raw || "").trim());
  } catch {
    throw new Error("That doesn't look like a valid URL");
  }
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("Only http and https links are allowed");
  const h = u.hostname;
  if (h === "localhost" || h === "[::1]" || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) {
    throw new Error("That address is not allowed");
  }
  return u;
}

const isYouTube = (u) => /(^|\.)youtube\.com$/.test(u.hostname) || u.hostname === "youtu.be";

async function fetchHtml(url, extraHeaders = {}) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": BROWSER_UA,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      ...extraHeaders,
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`could not open that page (${res.status})`);
  return res.text();
}

// ---------- recipe data embedded in the page (JSON-LD) ----------
function findRecipeNode(data) {
  const stack = Array.isArray(data) ? [...data] : [data];
  while (stack.length) {
    const n = stack.pop();
    if (!n || typeof n !== "object") continue;
    if (Array.isArray(n)) {
      stack.push(...n);
      continue;
    }
    const t = n["@type"];
    if ((Array.isArray(t) ? t : [t]).includes("Recipe")) return n;
    if (n["@graph"]) stack.push(...[].concat(n["@graph"]));
  }
  return null;
}

function flattenSteps(x) {
  if (!x) return [];
  if (typeof x === "string") return [x];
  if (Array.isArray(x)) return x.flatMap(flattenSteps);
  if (x.itemListElement) {
    const inner = flattenSteps(x.itemListElement);
    return x.name ? [`[SECTION: ${x.name}]`, ...inner] : inner;
  }
  return x.text ? [x.text] : x.name ? [x.name] : [];
}

function recipeNodeToText(n) {
  const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
  return [
    `TITLE: ${n.name || ""}`,
    `DESCRIPTION: ${String(n.description || "").slice(0, 500)}`,
    `YIELD: ${list(n.recipeYield).join(", ")}`,
    `PREP TIME: ${n.prepTime || ""}   COOK TIME: ${n.cookTime || ""}`,
    `INGREDIENTS:\n${list(n.recipeIngredient).join("\n")}`,
    `STEPS:\n${flattenSteps(n.recipeInstructions).join("\n")}`,
  ].join("\n");
}

// Long stories come before the recipe on most blogs: start reading at the real ingredient list
function focusOnRecipe(text, limit) {
  for (const m of text.matchAll(/ingredients/gi)) {
    if (/\d/.test(text.slice(m.index, m.index + 200))) {
      const start = Math.max(0, m.index - 150);
      return text.slice(start, start + limit);
    }
  }
  return text.slice(0, limit);
}

async function fetchPageText(u) {
  const html = await fetchHtml(u);
  const $ = cheerio.load(html);
  const parts = [];

  // 1) Structured recipe data, if the site provides it
  let structured = null;
  $('script[type="application/ld+json"]').each((_, el) => {
    if (structured) return;
    try {
      const node = findRecipeNode(JSON.parse($(el).contents().text()));
      if (node) structured = node;
    } catch {
      /* ignore bad JSON */
    }
  });
  if (structured) parts.push(`STRUCTURED RECIPE DATA:\n${recipeNodeToText(structured).slice(0, 5000)}`);

  // 2) The recipe card used by popular recipe plugins
  $("script, style, nav, footer, header, aside, form, noscript, svg, iframe").remove();
  const cardSel = [
    ".wprm-recipe-container",
    ".tasty-recipes",
    ".mv-create-card",
    ".recipe-card",
    "[class*='recipe-card']",
    "[itemtype*='schema.org/Recipe']",
  ].join(",");
  const cardText = $(cardSel).first().text().replace(/\s+/g, " ").trim();
  if (cardText.length > 200) parts.push(`RECIPE CARD TEXT:\n${cardText.slice(0, 6000)}`);

  // 3) The page text itself, starting at the ingredient list
  $("[class*='comment'], [id*='comment'], [class*='advert'], [class*='cookie']").remove();
  let text = ($("article").length ? $("article") : $("main").length ? $("main") : $("body")).text();
  text = text.replace(/\s+/g, " ").trim();
  if (text.length < 800) text = $("body").text().replace(/\s+/g, " ").trim();
  if (text.length >= 300) parts.push(`PAGE TEXT:\n${focusOnRecipe(text, parts.length ? 4000 : 10000)}`);

  if (!parts.length) {
    throw new Error("the page had almost no readable text (it may block servers or need JavaScript)");
  }
  return parts.join("\n\n");
}

// ---------- YouTube: the recipe lives in the description and/or captions ----------
const unquote = (s) => {
  try {
    return JSON.parse(`"${s}"`);
  } catch {
    return "";
  }
};

async function fetchYouTubeText(u) {
  const html = await fetchHtml(u, { Cookie: "CONSENT=YES+1; SOCS=CAI" });
  const $ = cheerio.load(html);

  const title = $('meta[property="og:title"]').attr("content") || $("title").text() || "";
  const descMatch = html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/);
  const description = descMatch ? unquote(descMatch[1]) : $('meta[name="description"]').attr("content") || "";

  let transcript = "";
  const capMatch = html.match(/"captionTracks":\[\{"baseUrl":"((?:[^"\\]|\\.)*)"/);
  if (capMatch) {
    try {
      const xml = await fetch(unquote(capMatch[1]), {
        headers: { "User-Agent": BROWSER_UA },
        signal: AbortSignal.timeout(15000),
      }).then((x) => x.text());
      const $c = cheerio.load(xml, { xmlMode: true });
      transcript = $c("text")
        .map((_, el) => $c(el).text())
        .get()
        .join(" ")
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, " ")
        .trim();
    } catch {
      /* captions are optional */
    }
  }

  if (description.trim().length < 20 && !transcript) {
    throw new Error("no readable description or captions for this video");
  }
  return (
    `VIDEO TITLE: ${title}\n\nVIDEO DESCRIPTION:\n${description.slice(0, 5000)}` +
    (transcript ? `\n\nVIDEO TRANSCRIPT (spoken, may be auto-generated):\n${transcript.slice(0, 9000)}` : "")
  );
}

// ---------- fallback: a free "reader" service that fetches the page for us ----------
async function fetchViaReader(u) {
  const res = await fetch(`https://r.jina.ai/${u.toString()}`, {
    headers: { Accept: "text/plain", "User-Agent": BROWSER_UA },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`the reader service returned ${res.status}`);
  const text = (await res.text()).replace(/[ \t]+/g, " ").trim();
  if (text.length < 300) throw new Error("the reader service returned too little text");
  return `PAGE TEXT (via reader):\n${focusOnRecipe(text, 12000)}`;
}

// Higher = more complete recipe
const score = (x) => x.ingredients.length * 3 + Math.min(x.steps.join(" ").length / 100, 20);

r.post("/import-url", async (req, res) => {
  let u;
  try {
    u = checkUrl(req.body?.url);
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }

  const video = isYouTube(u);
  const sources = [() => (video ? fetchYouTubeText(u.toString()) : fetchPageText(u.toString())), () => fetchViaReader(u)];
  const problems = [];
  let best = null;

  for (const getText of sources) {
    try {
      const text = await getText();
      const recipe = normalizeRecipe(await askGroqJSON(EXTRACT_SYSTEM, `Source URL: ${u}\n\n${text}`));
      if (recipe.title && recipe.ingredients.length) {
        if (!best || score(recipe) > score(best)) best = recipe;
        if (recipe.ingredients.length >= 6 && recipe.steps.length >= 3) break; // good enough
      } else {
        problems.push("no recipe found in the text");
      }
    } catch (e) {
      problems.push(e.message.slice(0, 140));
    }
  }

  if (best) return res.json({ recipe: { ...best, sourceUrl: u.toString() } });

  res.status(422).json({
    error: `Couldn't extract a recipe from that link (${problems.join("; ")}). Try another link, or copy the recipe text and use Paste text.`,
  });
});

r.post("/parse-text", async (req, res) => {
  try {
    const text = String(req.body?.text || "").trim();
    if (text.length < 20) return res.status(400).json({ error: "Paste a bit more text" });
    const recipe = normalizeRecipe(await askGroqJSON(EXTRACT_SYSTEM, text.slice(0, 12000)));
    if (!recipe.title || !recipe.ingredients.length) {
      return res.status(422).json({ error: "Couldn't find a recipe in that text" });
    }
    res.json({ recipe });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

r.post("/generate", async (req, res) => {
  try {
    const prompt = String(req.body?.prompt || "").trim();
    if (!prompt) return res.status(400).json({ error: "Tell the AI chef what you feel like eating" });
    const recipe = normalizeRecipe(await askGroqJSON(CHEF_SYSTEM, prompt.slice(0, 500)));
    if (!recipe.title || !recipe.ingredients.length) {
      return res.status(422).json({ error: "The AI didn't return a full recipe, please try again" });
    }
    // Save it right away (private) so every AI recipe lives in the database
    const id = await insertRecipe(req.user.id, recipe, { imageUrl: "", sourceUrl: "", isPublic: false, isAi: true });
    res.json({ recipe: await getRecipe(id, req.user.id) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default r;