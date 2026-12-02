const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
export const CATEGORIES = ["Breakfast", "Lunch", "Dinner", "Dessert", "Snack", "Drink", "Other"];

export const RECIPE_SHAPE = `Return ONLY a JSON object with exactly this shape:
{"title": string, "description": string (1-2 sentences), "category": one of "Breakfast","Lunch","Dinner","Dessert","Snack","Drink","Other", "servings": number, "prepTime": number (minutes), "cookTime": number (minutes), "ingredients": [{"group": string, "name": string, "quantity": number or null, "unit": string}], "steps": [string], "tags": [string]}
Rules:
- List EVERY individual ingredient with its exact quantity and unit. Never summarize a component as one item: never write "sauce", "slaw", "marinade", "coating" or "dressing" as an ingredient. List what goes into each one.
- Use "group" for the part of the dish an ingredient belongs to, for example "For the chicken", "For the marinade", "For the coating", "For the coleslaw", "For the sauce", "To serve". Use "" only when the recipe has a single component.
- Quantities are plain decimal numbers (write 0.5, never 1/2). Put the unit (g, ml, cup, tbsp, tsp, etc.) in "unit" and use "" for countable items like eggs. Keep names clean, for example "chopped onion". Include salt, pepper, oil and spices with their amounts, or use a null quantity with unit "to taste".
- Steps must be complete and detailed: keep temperatures, times, amounts and techniques, and say which component each step is about. One clear action per step, in order, no numbering, and no one-line summaries.`;

export async function askGroqJSON(system, user) {
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is missing in server/.env");
  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
      temperature: 0.3,
      max_completion_tokens: 8000,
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
      if (typeof i === "string") return { group: "", name: i.trim(), quantity: null, unit: "" };
      const q = i.quantity === null || i.quantity === undefined || i.quantity === "" ? null : Number(i.quantity);
      return {
        group: String(i.group || "").trim(),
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