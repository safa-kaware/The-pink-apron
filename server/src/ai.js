const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
export const CATEGORIES = ["Breakfast", "Lunch", "Dinner", "Dessert", "Snack", "Drink", "Other"];

export const RECIPE_SHAPE = `Return ONLY a JSON object with exactly this shape:
{"title": string, "description": string (1-2 sentences), "category": one of "Breakfast","Lunch","Dinner","Dessert","Snack","Drink","Other", "servings": number, "prepTime": number (minutes), "cookTime": number (minutes), "ingredients": [{"name": string, "quantity": number or null, "unit": string}], "steps": [string], "tags": [string]}
Rules: quantities must be plain decimal numbers (write 0.5, never 1/2). Put the unit (g, ml, cup, tbsp, tsp, etc.) in "unit" and use "" for countable items like eggs. Keep ingredient names clean (for example "chopped onion"). Steps must be short, clear, in order, and without numbering.`;

export async function askGroqJSON(system, user) {
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is missing in server/.env");
  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`AI service error ${res.status}: ${t.slice(0, 200)}`);
  }
  const data = await res.json();
  return JSON.parse(data.choices[0].message.content);
}

export function normalizeRecipe(raw = {}) {
  raw = raw || {};
  const num = (v, d = 0) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : d;
  };
  const ingredients = (Array.isArray(raw.ingredients) ? raw.ingredients : [])
    .map((i) => {
      if (typeof i === "string") return { name: i.trim(), quantity: null, unit: "" };
      const q = i.quantity === null || i.quantity === undefined || i.quantity === "" ? null : Number(i.quantity);
      return {
        name: String(i.name || "").trim(),
        quantity: Number.isFinite(q) ? q : null,
        unit: String(i.unit || "").trim(),
      };
    })
    .filter((i) => i.name);
  const steps = (Array.isArray(raw.steps) ? raw.steps : []).map((s) => String(s).trim()).filter(Boolean);
  const tags = (Array.isArray(raw.tags) ? raw.tags : [])
    .map((t) => String(t).replace(/^#/, "").trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 8);
  return {
    title: String(raw.title || "").trim(),
    description: String(raw.description || "").trim(),
    category: CATEGORIES.includes(raw.category) ? raw.category : "Other",
    servings: Math.max(1, Math.round(num(raw.servings, 4))),
    prepTime: Math.round(num(raw.prepTime)),
    cookTime: Math.round(num(raw.cookTime)),
    ingredients,
    steps,
    tags,
  };
}