import { Bookmark, Clock, Heart, Lock, MessageCircle, Sparkles, Star, Users } from "lucide-react";
import RecipeImage from "./RecipeImage";

export default function RecipeCard({ recipe: r, onOpen, onLike, onFavorite }) {
  const total = r.prepTime + r.cookTime;
  return (
    <article className="group overflow-hidden rounded-3xl border border-pink-100 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
      <button onClick={() => onOpen(r.id)} className="block w-full text-left">
        <div className="relative aspect-4/3 overflow-hidden">
          <RecipeImage
            src={r.imageUrl}
            alt={r.title}
            className="h-full w-full transition duration-500 group-hover:scale-105"
          />
          <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-pink-600">
            {r.category}
          </span>
          <div className="absolute right-3 top-3 flex gap-1">
            {r.isAi && (
              <span className="flex items-center gap-1 rounded-full bg-pink-500 px-2 py-1 text-xs text-white">
                <Sparkles className="h-3 w-3" /> AI
              </span>
            )}
            {!r.isPublic && (
              <span className="flex items-center gap-1 rounded-full bg-stone-800/80 px-2 py-1 text-xs text-white">
                <Lock className="h-3 w-3" /> Private
              </span>
            )}
          </div>
        </div>
        <div className="p-4 pb-2">
          <h3 className="font-serif text-lg font-semibold leading-snug text-stone-900">{r.title}</h3>
          <p className="mt-1 text-xs text-stone-500">by {r.authorName}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-stone-500">
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" /> {total > 0 ? `${total} min` : "-"}
            </span>
            <span className="flex items-center gap-1">
              <Users className="h-3.5 w-3.5" /> {r.servings}
            </span>
            {r.avgRating && (
              <span className="flex items-center gap-1 text-amber-500">
                <Star className="h-3.5 w-3.5 fill-current" /> {r.avgRating}
              </span>
            )}
          </div>
        </div>
      </button>

      <div className="flex items-center gap-4 px-4 pb-4 pt-2 text-sm text-stone-500">
        <button
          onClick={() => onLike(r)}
          className={`flex items-center gap-1 ${r.liked ? "text-pink-600" : "hover:text-pink-500"}`}
        >
          <Heart className={`h-5 w-5 ${r.liked ? "fill-current" : ""}`} /> {r.likeCount}
        </button>
        <button onClick={() => onOpen(r.id)} className="flex items-center gap-1 hover:text-pink-500">
          <MessageCircle className="h-5 w-5" /> {r.commentCount}
        </button>
        <button
          onClick={() => onFavorite(r)}
          className={`ml-auto ${r.favorited ? "text-pink-600" : "hover:text-pink-500"}`}
          aria-label="Favorite"
        >
          <Bookmark className={`h-5 w-5 ${r.favorited ? "fill-current" : ""}`} />
        </button>
      </div>
    </article>
  );
}