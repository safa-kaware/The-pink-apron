import { useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { inputCls } from "../utils";

export default function GroceryList({ items, addItems, toggle, remove, clearDone, clearAll }) {
  const [text, setText] = useState("");

  const groups = items.reduce((acc, i) => {
    const key = i.recipe || "Other items";
    (acc[key] ||= []).push(i);
    return acc;
  }, {});

  function submit(e) {
    e.preventDefault();
    if (!text.trim()) return;
    addItems([text]);
    setText("");
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h2 className="font-serif text-3xl font-bold text-pink-600">Grocery List</h2>

      <form onSubmit={submit} className="mt-5 flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add something you're missing..." className={inputCls} />
        <button className="flex items-center gap-1 rounded-full bg-pink-500 px-5 text-sm font-medium text-white hover:bg-pink-600">
          <Plus className="h-4 w-4" /> Add
        </button>
      </form>

      {items.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-pink-200 bg-white p-10 text-center text-stone-500">
          Your list is empty. Add ingredients from any recipe with the + button.
        </div>
      ) : (
        <>
          <div className="mt-6 space-y-5">
            {Object.entries(groups).map(([name, list]) => (
              <section key={name} className="rounded-3xl border border-pink-100 bg-white p-5">
                <h3 className="font-serif text-lg font-semibold text-stone-900">{name}</h3>
                <ul className="mt-2 divide-y divide-pink-50">
                  {list.map((i) => (
                    <li key={i.id} className="flex items-center gap-3 py-2">
                      <button
                        onClick={() => toggle(i.id)}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                          i.done ? "border-pink-500 bg-pink-500 text-white" : "border-pink-300"
                        }`}
                        aria-label="Toggle done"
                      >
                        {i.done && <Check className="h-4 w-4" />}
                      </button>
                      <span className={`flex-1 ${i.done ? "text-stone-400 line-through" : ""}`}>{i.name}</span>
                      <button onClick={() => remove(i.id)} className="text-stone-300 hover:text-pink-600" aria-label="Remove">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <div className="mt-5 flex gap-3">
            <button onClick={clearDone} className="rounded-full border border-pink-300 px-5 py-2 text-sm text-pink-600 hover:bg-pink-50">
              Clear done
            </button>
            <button onClick={clearAll} className="rounded-full border border-stone-200 px-5 py-2 text-sm text-stone-500 hover:bg-stone-50">
              Clear all
            </button>
          </div>
        </>
      )}
    </div>
  );
}