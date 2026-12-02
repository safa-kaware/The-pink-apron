import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Bookmark, Check, Clock, Download, Heart, Link2, Minus, Pencil, Plus, Printer, Send, Sparkles, Star, Trash2, Users, X,
} from "lucide-react";
import { api } from "../api";
import { ingredientLine, inputCls } from "../utils";
import RecipeImage from "./RecipeImage";

export default function RecipeDetail({
  id, user, grocery, requireLogin, onClose, onChange, onEdit, onDeleted, onImported,
}) {
  const [recipe, setRecipe] = useState(null);
  const [servings, setServings] = useState(4);
  const [comments, setComments] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    api
      .getRecipe(id)
      .then((r) => {
        if (!alive) return;
        setRecipe(r);
        setServings(r.servings);
      })
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [id]);

  // "Live" comments: refresh every 10 seconds
  useEffect(() => {
    let alive = true;
    const load = () =>
      api
        .comments(id)
        .then((d) => alive && setComments(d.comments))
        .catch(() => {});
    load();
    const t = setInterval(load, 10000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [id]);

  const apply = (r) => {
    setRecipe(r);
    onChange(r);
  };

  const run = (fn) => async (...args) => {
    if (!requireLogin()) return;
    try {
      apply(await fn(...args));
    } catch (e) {
      toast.error(e.message);
    }
  };
  const like = run(() => api.toggleLike(id));
  const favorite = run(() => api.toggleFavorite(id));
  const rate = run((v) => api.rate(id, v));

  async function postComment(e) {
    e.preventDefault();
    if (!requireLogin() || !text.trim()) return;
    try {
      const d = await api.addComment(id, text.trim());
      setComments(d.comments);
      setRecipe((r) => ({ ...r, commentCount: d.comments.length }));
      setText("");
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function importCopy() {
    if (!requireLogin()) return;
    try {
      await api.importRecipe(id);
      toast.success("Saved to My Recipes (private copy)");
      onImported();
    } catch (e) {
      toast.error(e.message);
    }
  }

  async function remove() {
    if (!window.confirm("Delete this recipe for good?")) return;
    try {
      await api.deleteRecipe(id);
      toast.success("Recipe deleted");
      onDeleted();
    } catch (e) {
      toast.error(e.message);
    }
  }

  function share() {
    navigator.clipboard
      .writeText(`${window.location.origin}/?recipe=${id}`)
      .then(() => toast.success("Link copied"))
      .catch(() => toast.error("Couldn't copy the link"));
  }

  const isOwner = user && recipe && recipe.userId === user.id;
  const scale = recipe ? servings / recipe.servings : 1;

  const addAll = () => {
    grocery.addItems(recipe.ingredients.map((i) => ingredientLine(i, scale)), recipe.title);
    toast.success("Added to your grocery list");
  };

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-stone-900/40 p-4" onClick={onClose}>
      <div
        className="print-area relative mx-auto my-6 max-w-3xl overflow-hidden rounded-3xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="no-print absolute right-4 top-4 z-10 rounded-full bg-white/90 p-2 text-stone-600 shadow hover:bg-pink-50"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        {error && <p className="p-10 text-center text-stone-600">{error}</p>}
        {!recipe && !error && <p className="p-10 text-center text-pink-500">Loading...</p>}

        {recipe && (
          <>
            <RecipeImage src={recipe.imageUrl} alt={recipe.title} className="h-64 w-full md:h-80" />
            <div className="p-6 md:p-8">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-pink-100 px-3 py-1 font-medium text-pink-600">{recipe.category}</span>
                {recipe.isAi && (
                  <span className="flex items-center gap-1 rounded-full bg-pink-500 px-3 py-1 text-white">
                    <Sparkles className="h-3 w-3" /> AI recipe
                  </span>
                )}
              </div>
              <h2 className="mt-3 font-serif text-3xl font-bold text-stone-900">{recipe.title}</h2>
              <p className="mt-1 text-sm text-stone-500">by {recipe.authorName}</p>
              {recipe.description && <p className="mt-3 text-stone-700">{recipe.description}</p>}

              <div className="mt-4 flex flex-wrap gap-4 text-sm text-stone-600">
                <span className="flex items-center gap-1">
                  <Clock className="h-4 w-4 text-pink-500" /> Prep {recipe.prepTime} min
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="h-4 w-4 text-pink-500" /> Cook {recipe.cookTime} min
                </span>
                <span className="flex items-center gap-1">
                  <Users className="h-4 w-4 text-pink-500" /> Original serves {recipe.servings}
                </span>
              </div>

              {recipe.tags.length > 0 && (
                <p className="mt-3 text-sm text-pink-500">{recipe.tags.map((t) => `#${t}`).join(" ")}</p>
              )}

              {/* actions */}
              <div className="no-print mt-5 flex flex-wrap items-center gap-2">
                <button
                  onClick={like}
                  className={`flex items-center gap-1 rounded-full border px-4 py-2 text-sm ${
                    recipe.liked ? "border-pink-500 bg-pink-500 text-white" : "border-pink-200 text-pink-600 hover:bg-pink-50"
                  }`}
                >
                  <Heart className={`h-4 w-4 ${recipe.liked ? "fill-current" : ""}`} /> {recipe.likeCount}
                </button>
                <button
                  onClick={favorite}
                  className={`flex items-center gap-1 rounded-full border px-4 py-2 text-sm ${
                    recipe.favorited ? "border-pink-500 bg-pink-500 text-white" : "border-pink-200 text-pink-600 hover:bg-pink-50"
                  }`}
                >
                  <Bookmark className={`h-4 w-4 ${recipe.favorited ? "fill-current" : ""}`} /> Favorite
                </button>
                <button onClick={share} className="flex items-center gap-1 rounded-full border border-pink-200 px-4 py-2 text-sm text-pink-600 hover:bg-pink-50">
                  <Link2 className="h-4 w-4" /> Share
                </button>
                <button onClick={() => window.print()} className="flex items-center gap-1 rounded-full border border-pink-200 px-4 py-2 text-sm text-pink-600 hover:bg-pink-50">
                  <Printer className="h-4 w-4" /> Print
                </button>
                {!isOwner && (
                  <button onClick={importCopy} className="flex items-center gap-1 rounded-full border border-pink-200 px-4 py-2 text-sm text-pink-600 hover:bg-pink-50">
                    <Download className="h-4 w-4" /> Import
                  </button>
                )}
                {isOwner && (
                  <>
                    <button onClick={() => onEdit(recipe)} className="flex items-center gap-1 rounded-full border border-pink-200 px-4 py-2 text-sm text-pink-600 hover:bg-pink-50">
                      <Pencil className="h-4 w-4" /> Edit
                    </button>
                    <button onClick={remove} className="flex items-center gap-1 rounded-full border border-red-200 px-4 py-2 text-sm text-red-500 hover:bg-red-50">
                      <Trash2 className="h-4 w-4" /> Delete
                    </button>
                  </>
                )}
              </div>

              {/* rating */}
              <div className="no-print mt-5 flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} onClick={() => rate(n)} aria-label={`Rate ${n}`}>
                    <Star className={`h-6 w-6 ${n <= (recipe.myRating || 0) ? "fill-amber-400 text-amber-400" : "text-stone-300"}`} />
                  </button>
                ))}
                <span className="text-sm text-stone-500">
                  {recipe.avgRating ? `${recipe.avgRating} average (${recipe.ratingCount})` : "Be the first to rate"}
                </span>
              </div>

              {/* ingredients */}
              <section className="mt-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-serif text-2xl font-semibold text-pink-600">Ingredients</h3>
                  <div className="no-print flex items-center gap-3 rounded-full border border-pink-200 px-2 py-1">
                    <button onClick={() => setServings((s) => Math.max(1, s - 1))} className="rounded-full p-1 text-pink-600 hover:bg-pink-50" aria-label="Fewer servings">
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="min-w-20 text-center text-sm font-medium">{servings} servings</span>
                    <button onClick={() => setServings((s) => s + 1)} className="rounded-full p-1 text-pink-600 hover:bg-pink-50" aria-label="More servings">
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <ul className="mt-4">
  {recipe.ingredients.map((ing, i) => {
    const line = ingredientLine(ing, scale);
    const showGroup = ing.group && ing.group !== recipe.ingredients[i - 1]?.group;
    return (
      <li key={i} className={showGroup ? "mt-5 first:mt-0" : ""}>
        {showGroup && (
          <p className="mb-1 border-b border-pink-100 pb-1 text-sm font-semibold uppercase tracking-wide text-pink-600">
            {ing.group}
          </p>
        )}
        <div className="flex items-center justify-between border-b border-pink-50 py-2">
          <span>{line}</span>
          <button
            onClick={() => {
              grocery.addItems([line], recipe.title);
              toast.success("Added to grocery list");
            }}
            className="no-print rounded-full p-1.5 text-pink-500 hover:bg-pink-50"
            title="Add to grocery list"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </li>
    );
  })}
</ul>
                         
                <button onClick={addAll} className="no-print mt-3 rounded-full bg-pink-500 px-5 py-2 text-sm font-medium text-white hover:bg-pink-600">
                  Add all to grocery list
                </button>
              </section>

              {/* steps */}
              <section className="mt-8">
                <h3 className="font-serif text-2xl font-semibold text-pink-600">Instructions</h3>
                <ol className="mt-4 space-y-4">
                  {recipe.steps.map((s, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pink-100 text-sm font-semibold text-pink-600">
                        {i + 1}
                      </span>
                      <p className="pt-0.5 text-stone-700">{s}</p>
                    </li>
                  ))}
                </ol>
              </section>

              {recipe.sourceUrl && (
                <p className="mt-6 break-all text-xs text-stone-400">
                  Source:{" "}
                  <a href={recipe.sourceUrl} target="_blank" rel="noreferrer" className="underline">
                    {recipe.sourceUrl}
                  </a>
                </p>
              )}

              {/* comments */}
              <section className="no-print mt-10 border-t border-pink-100 pt-6">
                <h3 className="font-serif text-2xl font-semibold text-pink-600">Comments ({comments.length})</h3>
                <div className="mt-4 space-y-3">
                  {comments.map((c) => (
                    <div key={c.id} className="rounded-2xl bg-pink-50 px-4 py-3">
                      <p className="text-xs font-semibold text-pink-600">{c.authorName}</p>
                      <p className="text-sm text-stone-700">{c.text}</p>
                    </div>
                  ))}
                  {comments.length === 0 && <p className="text-sm text-stone-400">No comments yet.</p>}
                </div>
                <form onSubmit={postComment} className="mt-4 flex gap-2">
                  <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Add a comment..."
                    maxLength={500}
                    className={inputCls}
                  />
                  <button className="flex items-center gap-1 rounded-full bg-pink-500 px-4 text-sm font-medium text-white hover:bg-pink-600">
                    <Send className="h-4 w-4" /> Post
                  </button>
                </form>
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
}