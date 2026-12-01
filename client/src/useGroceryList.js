import { useEffect, useState } from "react";

const KEY = "pink-apron-grocery-list";

export function useGroceryList() {
  const [items, setItems] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(items));
  }, [items]);

  const addItems = (names, recipe = "") =>
    setItems((prev) => {
      const seen = new Set(prev.map((i) => i.name.toLowerCase()));
      const fresh = [];
      for (const n of names) {
        const name = n.trim();
        if (!name || seen.has(name.toLowerCase())) continue;
        seen.add(name.toLowerCase());
        fresh.push({ id: crypto.randomUUID(), name, recipe, done: false });
      }
      return [...prev, ...fresh];
    });

  const toggle = (id) => setItems((p) => p.map((i) => (i.id === id ? { ...i, done: !i.done } : i)));
  const remove = (id) => setItems((p) => p.filter((i) => i.id !== id));
  const clearDone = () => setItems((p) => p.filter((i) => !i.done));
  const clearAll = () => setItems([]);

  return { items, addItems, toggle, remove, clearDone, clearAll };
}