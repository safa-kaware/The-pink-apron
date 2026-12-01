import { Router } from "express";
import * as cheerio from "cheerio";
import { requireAuth } from "../auth.js";
import { askGroqJSON, normalizeRecipe, RECIPE_SHAPE } from "../ai.js";
import { insertRecipe, getRecipe } from "./recipes.js";

const r = Router();
r.use(requireAuth); // only signed-in users can spend AI calls

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const EXTRACT_SYSTEM = `You extract a cooking recipe from text. The text may come from a web page, pasted notes, or a YouTube video (its title, description and spoken transcript). Use only information that is present; never invent ingredients or steps. If a quantity is not stated, set it to null. ${RECIPE_SHAPE}`;
const CHEF_SYSTEM = `You are a creative home-cooking chef. Create one original, realistic recipe that matches the request. ${RECIPE_SHAPE}`;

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
    headers: { "User-Agent": BROWSER_UA, "Accept-Language": "en-US,en;q=0.9", ...extraHeaders },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Could not open that page (${res.status})`);
  return res.text();
}

async function fetchPageText(url) {
  const html = await fetchHtml(url);
  const $ = cheerio.load(html);

  // Many recipe sites embed clean structured data; grab it first.
  let ld = "";
  $('script[type="application/ld+json"]').each((_, el) => {
    const t = $(el).contents().text();
    if (t.includes("Recipe")) ld += t + "\n";
  });

  $("script, style, nav, footer, header, noscript, svg, iframe").remove();
  const body = $("body").text().replace(/\s+/g, " ").trim();
  return (ld ? `STRUCTURED DATA:\n${ld.slice(0, 8000)}\n\n` : "") + `PAGE TEXT:\n${body.slice(0, 8000)}`;
}

// Turns a JSON string body (as it appears inside the page) back into normal text
const unquote = (s) => {
  try {
    return JSON.parse(`"${s}"`);
  } catch {
    return "";
  }
};

// YouTube: the recipe lives in the description and/or the captions, not in the page body
async function fetchYouTubeText(url) {
  const html = await fetchHtml(url, { Cookie: "CONSENT=YES+1; SOCS=CAI" });
  const $ = cheerio.load(html);

  const title = $('meta[property="og:title"]').attr("content") || $("title").text() || "";
  const descMatch = html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/);
  const description = descMatch ? unquote(descMatch[1]) : $('meta[name="description"]').attr("content") || "";

  let transcript = "";
  const capMatch = html.match(/"captionTracks":\[\{"baseUrl":"((?:[^"\\]|\\.)*)"/);
  if (capMatch) {
    try {
      const capUrl = unquote(capMatch[1]);
      const xml = await fetch(capUrl, { headers: { "User-Agent": BROWSER_UA }, signal: AbortSignal.timeout(15000) }).then((x) => x.text());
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
    throw new Error(
      "I couldn't read a description or captions for this video. Copy the recipe from the video and use the Paste text option."
    );
  }
  return (
    `VIDEO TITLE: ${title}\n\nVIDEO DESCRIPTION:\n${description.slice(0, 5000)}` +
    (transcript ? `\n\nVIDEO TRANSCRIPT (spoken, may be auto-generated):\n${transcript.slice(0, 9000)}` : "")
  );
}

r.post("/import-url", async (req, res) => {
  try {
    const u = checkUrl(req.body?.url);
    const video = isYouTube(u);
    const text = video ? await fetchYouTubeText(u.toString()) : await fetchPageText(u.toString());
    const recipe = normalizeRecipe(await askGroqJSON(EXTRACT_SYSTEM, `Source URL: ${u}\n\n${text}`));
    if (!recipe.title || !recipe.ingredients.length) {
      return res.status(422).json({
        error: video
          ? "I couldn't find a full recipe in that video's description or captions. Copy the ingredients and steps from the video and use Paste text."
          : "Couldn't find a recipe on that page. Try the Paste text option instead.",
      });
    }
    res.json({ recipe: { ...recipe, sourceUrl: u.toString() } });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

r.post("/parse-text", async (req, res) => {
  try {
    const text = String(req.body?.text || "").trim();
    if (text.length < 20) return res.status(400).json({ error: "Paste a bit more text" });
    const recipe = normalizeRecipe(await askGroqJSON(EXTRACT_SYSTEM, text.slice(0, 10000)));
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