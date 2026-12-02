import { useState } from "react";
import { toast } from "sonner";
import { FileText, ImagePlus, Link2, Loader2, Plus, Sparkles, Trash2, X } from "lucide-react";
import { api } from "../api";
import { CATEGORIES, inputCls } from "../utils";
import RecipeImage from "./RecipeImage";

const blankIng = { name: "", quantity: "", unit: "", group: "" };

function toForm(r) {
  return {
    title: r?.title || "",
    description: r?.description || "",
    category: r?.category || "Dinner",
    servings: r?.servings || 4,
    prepTime: r?.prepTime || 0,
    cookTime: r?.cookTime || 0,
    ingredients: r?.ingredients?.length
      ? r.ingredients.map((i) => ({
          name: i.name,
          quantity: i.quantity ?? "",
          unit: i.unit || "",
          group: i.group || "",
        }))
      : [{ ...blankIng }],
    steps: r?.steps?.length ? [...r.steps] : [""],
    tags: (r?.tags || []).join(", "),
    imageUrl: r?.imageUrl || "",
    sourceUrl: r?.sourceUrl || "",
    isPublic: r ? r.isPublic : true,
    isAi: r?.isAi || false,
  };
}

const MODES = [
  {
    id: "url",
    label: "From URL",
    icon: Link2,
    placeholder: "https://www.example.com/recipe or a YouTube link",
    hint: "Paste a recipe page or a YouTube cooking video link.",
  },
  {
    id: "text",
    label: "Paste text",
    icon: FileText,
    placeholder: "Paste the ingredients and method here...",
    hint: "Paste notes, a message, or text copied from anywhere.",
  },
  {
    id: "chef",
    label: "AI Chef",
    icon: Sparkles,
    placeholder: "e.g. a spicy vegetarian dinner for 4 using paneer",
    hint: "Describe what you feel like eating. The recipe is saved to My Recipes automatically.",
  },
];

const label = "mb-1.5 block text-xs font-medium text-stone-600";
const sectionTitle = "text-xs font-semibold uppercase tracking-widest text-pink-500";
const ingGrid = "grid grid-cols-[4.5rem_5.5rem_minmax(0,1fr)_2rem] items-start gap-2";
const iconBtn =
  "flex h-8 w-8 items-center justify-center rounded-full text-stone-400 hover:bg-pink-50 hover:text-pink-600";
const smallInput =
  "w-full rounded-xl border border-pink-200 bg-white px-3 py-1 text-xs focus:border-pink-400 focus:ring-2 focus:ring-pink-200 focus:outline-none";

export default function RecipeForm({ initial, onClose, onSaved }) {
  const [f, setF] = useState(() => toForm(initial));
  const [mode, setMode] = useState("url");
  const [aiInput, setAiInput] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState(null); // id of an AI Chef recipe already stored in the database
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const editing = !!initial;
  const activeMode = MODES.find((m) => m.id === mode);

  const updateIng = (i, patch) =>
    set("ingredients", f.ingredients.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const updateStep = (i, value) => set("steps", f.steps.map((x, j) => (j === i ? value : x)));

  async function runAi() {
    if (!aiInput.trim()) return toast.error("Type or paste something first");
    setAiBusy(true);
    try {
      const call = { url: api.aiImportUrl, text: api.aiParseText, chef: api.aiGenerate }[mode];
      const { recipe } = await call(aiInput.trim());
      if (mode === "chef" && recipe.id) setSavedId(recipe.id);
      setF((p) => ({
        ...toForm(recipe),
        imageUrl: p.imageUrl,
        isPublic: p.isPublic,
        isAi: mode === "chef",
        sourceUrl: recipe.sourceUrl || "",
      }));
      toast.success(
        mode === "chef"
          ? "Recipe created and saved to My Recipes. Review it and publish!"
          : "Recipe filled in. Check it and save!"
      );
    } catch (e) {
      toast.error(e.message);
    } finally {
      setAiBusy(false);
    }
  }

  async function onFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { url } = await api.upload(file);
      set("imageUrl", url);
      toast.success("Photo uploaded");
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function submit(e) {
    e.preventDefault();
    const payload = {
      ...f,
      servings: Number(f.servings) || 1,
      prepTime: Number(f.prepTime) || 0,
      cookTime: Number(f.cookTime) || 0,
      ingredients: f.ingredients
        .filter((i) => i.name.trim())
        .map((i) => ({
          name: i.name.trim(),
          quantity: i.quantity === "" ? null : Number(i.quantity),
          unit: i.unit.trim(),
          group: (i.group || "").trim(),
        })),
      steps: f.steps.map((s) => s.trim()).filter(Boolean),
      tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean),
    };
    if (!payload.title.trim()) return toast.error("Please add a title");
    if (!payload.ingredients.length) return toast.error("Add at least one ingredient");
    if (!payload.steps.length) return toast.error("Add at least one step");

    setSaving(true);
    try {
      const targetId = editing ? initial.id : savedId;
      const saved = targetId ? await api.updateRecipe(targetId, payload) : await api.createRecipe(payload);
      onSaved(saved);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  const onAiKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      runAi();
    }
  };

  const generateBtn = (
    <button
      type="button"
      onClick={runAi}
      disabled={aiBusy}
      className="flex shrink-0 items-center justify-center gap-2 rounded-full bg-pink-500 px-5 py-2.5 text-sm font-medium text-white hover:bg-pink-600 disabled:opacity-60"
    >
      {aiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
      {aiBusy ? "Working..." : "Generate"}
    </button>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-stone-900/40 sm:items-center sm:p-4">
      <div className="flex max-h-[95vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* header */}
        <div className="flex items-center justify-between border-b border-pink-100 px-4 py-4 sm:px-6">
          <h2 className="font-serif text-2xl font-bold text-pink-600">{editing ? "Edit recipe" : "Add a recipe"}</h2>
          <button onClick={onClose} className="rounded-full p-2 text-stone-500 hover:bg-pink-50" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* scrollable body */}
        <div className="overflow-y-auto px-4 pt-5 sm:px-6">
          {/* AI helper */}
          <div className="rounded-2xl border border-pink-100 bg-pink-50 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-pink-700">
              <Sparkles className="h-4 w-4" /> Let AI fill it in for you
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {MODES.map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                      mode === m.id ? "bg-pink-500 text-white shadow-sm" : "bg-white text-pink-600 hover:bg-pink-100"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {m.label}
                  </button>
                );
              })}
            </div>

            {mode === "text" ? (
              <>
                <textarea
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  rows={4}
                  placeholder={activeMode.placeholder}
                  className={`${inputCls} mt-3`}
                />
                <div className="mt-3 flex">{generateBtn}</div>
              </>
            ) : (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  onKeyDown={onAiKey}
                  placeholder={activeMode.placeholder}
                  className={inputCls}
                />
                {generateBtn}
              </div>
            )}
            <p className="mt-2 text-xs text-pink-700/70">{activeMode.hint}</p>
          </div>

          <form onSubmit={submit} className="mt-6">
            <div className="space-y-7">
              {/* basics */}
              <section className="space-y-4">
                <h3 className={sectionTitle}>Basics</h3>
                <div>
                  <label className={label}>Title</label>
                  <input value={f.title} onChange={(e) => set("title", e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={label}>Description</label>
                  <textarea
                    value={f.description}
                    onChange={(e) => set("description", e.target.value)}
                    rows={2}
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <div>
                    <label className={label}>Category</label>
                    <select value={f.category} onChange={(e) => set("category", e.target.value)} className={inputCls}>
                      {CATEGORIES.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={label}>Servings</label>
                    <input type="number" min="1" value={f.servings} onChange={(e) => set("servings", e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className={label}>Prep (min)</label>
                    <input type="number" min="0" value={f.prepTime} onChange={(e) => set("prepTime", e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className={label}>Cook (min)</label>
                    <input type="number" min="0" value={f.cookTime} onChange={(e) => set("cookTime", e.target.value)} className={inputCls} />
                  </div>
                </div>
              </section>

              {/* ingredients */}
              <section>
                <h3 className={sectionTitle}>Ingredients</h3>
                <div className={`${ingGrid} mb-1 mt-3 px-1 text-[11px] font-medium text-stone-400`}>
                  <span>Qty</span>
                  <span>Unit</span>
                  <span>Ingredient and section</span>
                  <span />
                </div>
                <div className="space-y-2">
                  {f.ingredients.map((ing, i) => (
                    <div key={i} className={ingGrid}>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="Qty"
                        value={ing.quantity}
                        onChange={(e) => updateIng(i, { quantity: e.target.value })}
                        className={inputCls}
                      />
                      <input
                        placeholder="Unit"
                        value={ing.unit}
                        onChange={(e) => updateIng(i, { unit: e.target.value })}
                        className={inputCls}
                      />
                      <div className="space-y-1">
                        <input
                          placeholder="Ingredient"
                          value={ing.name}
                          onChange={(e) => updateIng(i, { name: e.target.value })}
                          className={inputCls}
                        />
                        <input
                          placeholder="Section (optional), e.g. For the coleslaw"
                          value={ing.group || ""}
                          onChange={(e) => updateIng(i, { group: e.target.value })}
                          className={smallInput}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => set("ingredients", f.ingredients.filter((_, j) => j !== i))}
                        className={`${iconBtn} mt-1`}
                        aria-label="Remove ingredient"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const lastGroup = f.ingredients[f.ingredients.length - 1]?.group || "";
                    set("ingredients", [...f.ingredients, { ...blankIng, group: lastGroup }]);
                  }}
                  className="mt-3 flex items-center gap-1 text-sm font-medium text-pink-600 hover:text-pink-700"
                >
                  <Plus className="h-4 w-4" /> Add ingredient
                </button>
              </section>

              {/* steps */}
              <section>
                <h3 className={sectionTitle}>Steps</h3>
                <div className="mt-3 space-y-2">
                  {f.steps.map((s, i) => (
                    <div key={i} className="grid grid-cols-[1.75rem_minmax(0,1fr)_2rem] items-start gap-2">
                      <span className="mt-2 flex h-7 w-7 items-center justify-center rounded-full bg-pink-100 text-xs font-semibold text-pink-600">
                        {i + 1}
                      </span>
                      <textarea rows={2} value={s} onChange={(e) => updateStep(i, e.target.value)} className={inputCls} />
                      <button
                        type="button"
                        onClick={() => set("steps", f.steps.filter((_, j) => j !== i))}
                        className={`${iconBtn} mt-1`}
                        aria-label="Remove step"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => set("steps", [...f.steps, ""])}
                  className="mt-3 flex items-center gap-1 text-sm font-medium text-pink-600 hover:text-pink-700"
                >
                  <Plus className="h-4 w-4" /> Add step
                </button>
              </section>

              {/* photo and sharing */}
              <section className="space-y-4">
                <h3 className={sectionTitle}>Photo and sharing</h3>
                <div>
                  <label className={label}>Tags (comma separated)</label>
                  <input
                    value={f.tags}
                    onChange={(e) => set("tags", e.target.value)}
                    placeholder="vegetarian, quick, spicy"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={label}>Photo (leave empty and one is generated for you)</label>
                  <div className="flex items-center gap-3">
                    {f.imageUrl && <RecipeImage src={f.imageUrl} alt="Preview" className="h-14 w-20 shrink-0 rounded-xl" />}
                    <input
                      value={f.imageUrl}
                      onChange={(e) => set("imageUrl", e.target.value)}
                      placeholder="Image URL (optional)"
                      className={inputCls}
                    />
                    <label className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-pink-200 px-3 py-2 text-sm text-pink-600 hover:bg-pink-50">
                      <ImagePlus className="h-4 w-4" /> Upload
                      <input type="file" accept="image/*" onChange={onFile} className="hidden" />
                    </label>
                  </div>
                </div>
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-pink-100 bg-pink-50/60 p-4">
                  <input
                    type="checkbox"
                    checked={f.isPublic}
                    onChange={(e) => set("isPublic", e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-pink-500"
                  />
                  <span className="text-sm text-stone-700">
                    <span className="font-medium">Public</span>
                    <span className="block text-xs text-stone-500">Visible to everyone in the Community feed. Untick to keep it private.</span>
                  </span>
                </label>
              </section>
            </div>

            {/* sticky footer */}
            <div className="sticky bottom-0 -mx-4 mt-6 flex gap-3 border-t border-pink-100 bg-white px-4 py-4 sm:-mx-6 sm:px-6">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-pink-200 px-6 py-3 text-sm font-medium text-pink-600 hover:bg-pink-50"
              >
                Cancel
              </button>
              <button
                disabled={saving}
                className="flex-1 rounded-full bg-pink-500 py-3 text-sm font-semibold text-white shadow-md shadow-pink-200 hover:bg-pink-600 disabled:opacity-60"
              >
                {saving ? "Saving..." : editing ? "Save changes" : savedId ? "Save and publish" : "Publish recipe"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}