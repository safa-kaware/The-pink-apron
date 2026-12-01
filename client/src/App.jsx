import { useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import { Loader2, Search } from "lucide-react";
import { api } from "./api";
import { useAuth } from "./AuthContext";
import { useGroceryList } from "./useGroceryList";
import { CATEGORIES } from "./utils";
import Navbar from "./components/Navbar";
import Landing from "./components/Landing";
import RecipeCard from "./components/RecipeCard";
import RecipeDetail from "./components/RecipeDetail";
import RecipeForm from "./components/RecipeForm";
import GroceryList from "./components/GroceryList";
import AuthModal from "./components/AuthModal";

const SECTION = {
  discover: "Discover Favorites",
  community: "Community Recipes",
  mine: "My Recipes",
  favorites: "Saved Recipes",
};

export default function App() {
  const { user, loading: authLoading, logout } = useAuth();
  const grocery = useGroceryList();

  const [view, setView] = useState("discover");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [recipes, setRecipes] = useState([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState(
    () => Number(new URLSearchParams(window.location.search).get("recipe")) || null
  );
  const [form, setForm] = useState({ open: false, recipe: null });
  const [authOpen, setAuthOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const needsLogin = (view === "mine" || view === "favorites") && !user;

  async function load(offset) {
    setLoading(true);
    try {
      const d = await api.listRecipes({ scope: view, q: search, category, limit: 12, offset });
      setRecipes((prev) => (offset === 0 ? d.recipes : [...prev, ...d.recipes]));
      setHasMore(d.hasMore);
      setTotal(d.total);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (view === "grocery" || authLoading) return;
    if (needsLogin) {
      setRecipes([]);
      setHasMore(false);
      setTotal(0);
      return;
    }
    const t = setTimeout(() => load(0), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, search, category, user?.id, authLoading, reloadKey]);

  const requireLogin = () => {
    if (user) return true;
    toast("Please sign in first");
    setAuthOpen(true);
    return false;
  };

  const patchRecipe = (updated) =>
    setRecipes((list) => {
      if (view === "favorites" && !updated.favorited) return list.filter((r) => r.id !== updated.id);
      return list.map((r) => (r.id === updated.id ? updated : r));
    });

  const act = (fn) => async (recipe) => {
    if (!requireLogin()) return;
    try {
      patchRecipe(await fn(recipe.id));
    } catch (e) {
      toast.error(e.message);
    }
  };

  const openDetail = (id) => {
    setSelectedId(id);
    window.history.replaceState(null, "", `?recipe=${id}`);
  };
  const closeDetail = () => {
    setSelectedId(null);
    window.history.replaceState(null, "", window.location.pathname);
  };

  const showLanding = !user && view === "discover";
  const showBigHeading = user && view === "discover";

  return (
    <div className="min-h-screen pb-24 md:pb-10">
      <Toaster position="top-center" richColors />
      <Navbar
        view={view}
        setView={setView}
        user={user}
        groceryCount={grocery.items.filter((i) => !i.done).length}
        onAdd={() => (requireLogin() ? setForm({ open: true, recipe: null }) : null)}
        onLogin={() => setAuthOpen(true)}
        onLogout={() => {
          logout();
          setView("discover");
        }}
      />

      <main className="mx-auto max-w-6xl px-4 py-8">
        {view === "grocery" ? (
          <GroceryList {...grocery} />
        ) : (
          <>
            {showLanding && (
              <Landing
                total={total}
                samples={recipes}
                onJoin={() => setAuthOpen(true)}
                onExplore={() => document.getElementById("browse")?.scrollIntoView({ behavior: "smooth" })}
              />
            )}

            <div id="browse" className="scroll-mt-24">
              {showBigHeading && (
                <div className="mb-8 text-center">
                  <h1 className="font-serif text-4xl font-bold text-pink-600 md:text-6xl">
                    Discover &amp; Share <em>Sweet</em> Moments
                  </h1>
                  <p className="mx-auto mt-4 max-w-xl text-stone-500">
                    Your personal digital cookbook. Save your favorite meals, organize them with love, and share the
                    joy of cooking with others.
                  </p>
                </div>
              )}

              <div className="relative mx-auto mb-6 max-w-xl">
                <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-pink-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search recipes or tags..."
                  className="w-full rounded-full border border-pink-200 bg-white py-3 pl-11 pr-4 text-sm shadow-sm focus:border-pink-400 focus:ring-2 focus:ring-pink-200 focus:outline-none"
                />
              </div>

              <div className="flex gap-2 overflow-x-auto pb-2">
                {["All", ...CATEGORIES].map((c) => (
                  <button
                    key={c}
                    onClick={() => setCategory(c)}
                    className={`shrink-0 rounded-full border px-5 py-1.5 text-sm transition ${
                      category === c
                        ? "border-pink-500 bg-pink-500 text-white shadow-md shadow-pink-200"
                        : "border-pink-200 bg-white text-pink-600 hover:bg-pink-50"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>

              {needsLogin ? (
                <div className="mt-8 rounded-3xl border border-pink-100 bg-white p-10 text-center">
                  <p className="text-stone-600">Sign in to see this page.</p>
                  <button
                    onClick={() => setAuthOpen(true)}
                    className="mt-4 rounded-full bg-pink-500 px-6 py-2 text-sm font-medium text-white hover:bg-pink-600"
                  >
                    Sign in
                  </button>
                </div>
              ) : (
                <>
                  <div className="mb-6 mt-10 flex items-baseline justify-between">
                    <h2 className="font-serif text-2xl font-bold text-slate-900">{SECTION[view]}</h2>
                    <span className="text-sm text-pink-500">{total} recipes</span>
                  </div>

                  <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                    {recipes.map((r) => (
                      <RecipeCard
                        key={r.id}
                        recipe={r}
                        onOpen={openDetail}
                        onLike={act(api.toggleLike)}
                        onFavorite={act(api.toggleFavorite)}
                      />
                    ))}
                  </div>

                  {!loading && recipes.length === 0 && (
                    <div className="rounded-3xl border border-dashed border-pink-200 bg-white p-10 text-center text-stone-500">
                      {view === "discover"
                        ? "The kitchen is still empty. Run npm run seed in the server folder to fill it with AI recipes."
                        : "No recipes here yet. Hit Add Recipe to paste a link or ask the AI chef!"}
                    </div>
                  )}

                  {loading && (
                    <div className="flex justify-center py-8 text-pink-500">
                      <Loader2 className="h-6 w-6 animate-spin" />
                    </div>
                  )}

                  {hasMore && !loading && (
                    <div className="mt-8 flex justify-center">
                      <button
                        onClick={() => load(recipes.length)}
                        className="rounded-full border border-pink-300 bg-white px-6 py-2 text-sm font-medium text-pink-600 hover:bg-pink-50"
                      >
                        Load more recipes
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </main>

      {selectedId && (
        <RecipeDetail
          key={selectedId}
          id={selectedId}
          user={user}
          grocery={grocery}
          requireLogin={requireLogin}
          onClose={closeDetail}
          onChange={patchRecipe}
          onEdit={(recipe) => {
            closeDetail();
            setForm({ open: true, recipe });
          }}
          onDeleted={() => {
            closeDetail();
            setReloadKey((k) => k + 1);
          }}
          onImported={() => setReloadKey((k) => k + 1)}
        />
      )}

      {form.open && (
        <RecipeForm
          initial={form.recipe}
          onClose={() => setForm({ open: false, recipe: null })}
          onSaved={() => {
            setForm({ open: false, recipe: null });
            setReloadKey((k) => k + 1);
            toast.success("Recipe saved");
          }}
        />
      )}

      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} />}
    </div>
  );
}