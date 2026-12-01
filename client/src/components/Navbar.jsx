import { Bookmark, ChefHat, LogIn, LogOut, Plus, ShoppingBasket, Sparkles, Users, Utensils } from "lucide-react";

const TABS = [
  { id: "discover", label: "Discover", icon: Sparkles },
  { id: "community", label: "Community", icon: Users },
  { id: "mine", label: "My Recipes", icon: Utensils },
  { id: "favorites", label: "Favorites", icon: Bookmark },
  { id: "grocery", label: "Grocery", icon: ShoppingBasket },
];

export default function Navbar({ view, setView, user, groceryCount, onAdd, onLogin, onLogout }) {
  const tab = (t, mobile) => {
    const Icon = t.icon;
    const active = view === t.id;
    return (
      <button
        key={t.id}
        onClick={() => setView(t.id)}
        className={
          mobile
            ? `relative flex flex-col items-center gap-0.5 px-3 text-[11px] ${active ? "text-pink-600" : "text-stone-500"}`
            : `relative flex items-center gap-2 px-3 py-2 text-xs font-semibold uppercase tracking-widest transition ${
                active ? "text-pink-600" : "text-stone-500 hover:text-pink-500"
              }`
        }
      >
        {mobile && <Icon className="h-5 w-5" />}
        {t.label}
        {t.id === "grocery" && groceryCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-pink-500 px-1 text-[10px] text-white">
            {groceryCount}
          </span>
        )}
      </button>
    );
  };

  return (
    <>
      <header className="no-print sticky top-0 z-30 border-b border-pink-100 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
          <button onClick={() => setView("discover")} className="flex items-center gap-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-pink-500 text-white shadow-md shadow-pink-200">
              <ChefHat className="h-5 w-5" />
            </span>
            <span className="font-serif text-xl font-bold text-slate-900">
              The Pink <span className="text-pink-500">Apron</span>
            </span>
          </button>

          <nav className="ml-auto hidden items-center gap-1 md:flex">{TABS.map((t) => tab(t, false))}</nav>

          <div className="ml-auto flex items-center gap-2 md:ml-4">
            <button
              onClick={onAdd}
              className="hidden items-center gap-1 rounded-full border border-pink-300 px-4 py-2 text-sm font-medium text-pink-600 hover:bg-pink-50 md:flex"
            >
              <Plus className="h-4 w-4" /> Add Recipe
            </button>
            {user ? (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setView("mine")}
                  title="My recipes"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-pink-100 font-semibold text-pink-600"
                >
                  {user.name[0].toUpperCase()}
                </button>
                <button onClick={onLogout} title="Log out" className="rounded-full p-2 text-stone-500 hover:bg-pink-50">
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={onLogin}
                className="flex items-center gap-2 rounded-full bg-pink-500 px-5 py-2.5 text-sm font-medium text-white shadow-md shadow-pink-200 hover:bg-pink-600"
              >
                <LogIn className="h-4 w-4" /> Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <nav className="no-print fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-pink-100 bg-white py-2 md:hidden">
        {tab(TABS[0], true)}
        {tab(TABS[1], true)}
        <button
          onClick={onAdd}
          aria-label="Add recipe"
          className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-pink-500 text-white shadow-lg"
        >
          <Plus className="h-6 w-6" />
        </button>
        {tab(TABS[3], true)}
        {tab(TABS[4], true)}
      </nav>
    </>
  );
}