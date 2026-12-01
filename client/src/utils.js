export const CATEGORIES = ["Breakfast", "Lunch", "Dinner", "Dessert", "Snack", "Drink", "Other"];

export const inputCls =
  "w-full rounded-xl border border-pink-200 bg-white px-3 py-2 text-sm focus:border-pink-400 focus:ring-2 focus:ring-pink-200 focus:outline-none";

const FRACTIONS = { 0.25: "¼", 0.33: "⅓", 0.5: "½", 0.67: "⅔", 0.75: "¾" };

export function formatQty(q) {
  if (q === null || q === undefined || q === "") return "";
  const rounded = Math.round(q * 100) / 100;
  const whole = Math.floor(rounded);
  const frac = Math.round((rounded - whole) * 100) / 100;
  if (frac === 0) return String(whole);
  if (FRACTIONS[frac]) return (whole ? `${whole} ` : "") + FRACTIONS[frac];
  return String(rounded);
}

export function ingredientLine(ing, scale = 1) {
  const q = ing.quantity === null || ing.quantity === undefined ? null : ing.quantity * scale;
  return [formatQty(q), ing.unit, ing.name].filter(Boolean).join(" ");
}