import { ArrowRight, Heart, Sparkles } from "lucide-react";
import RecipeImage from "./RecipeImage";

export default function Landing({ total, samples, onJoin, onExplore }) {
  return (
    <section className="grid items-center gap-12 pb-10 pt-4 md:grid-cols-2 md:pb-16 md:pt-10">
      <div>
        <span className="inline-flex items-center gap-2 rounded-full bg-pink-100 px-4 py-2 text-xs font-bold uppercase tracking-widest text-pink-600">
          <Sparkles className="h-4 w-4" /> Welcome to The Pink Apron
        </span>
        <h1 className="mt-6 font-serif text-5xl font-bold leading-[1.05] text-slate-900 md:text-7xl">
          Where Every <em className="text-pink-500">Recipe</em> Tells a Story.
        </h1>
        <p className="mt-6 max-w-lg text-lg text-stone-500">
          Your personal digital sanctuary for culinary inspiration. Save, organize, and share your favorite meals in a
          space designed with love.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button
            onClick={onJoin}
            className="flex items-center gap-2 rounded-full bg-pink-500 px-8 py-4 font-semibold text-white shadow-lg shadow-pink-200 hover:bg-pink-600"
          >
            Join the Kitchen <ArrowRight className="h-4 w-4" />
          </button>
          <button
            onClick={onExplore}
            className="rounded-full border border-pink-200 bg-white px-8 py-4 font-semibold text-pink-600 hover:bg-pink-50"
          >
            Explore Recipes
          </button>
        </div>
      </div>

      <div className="relative mx-auto w-full max-w-md">
        <div className="rounded-[2.5rem] bg-white p-3 shadow-2xl shadow-pink-200">
          <div className="grid h-96 grid-cols-2 grid-rows-2 gap-2 overflow-hidden rounded-[2rem]">
            {[0, 1, 2].map((i) => (
              <RecipeImage
                key={i}
                src={samples[i]?.imageUrl}
                alt={samples[i]?.title || "Recipe"}
                className={`h-full w-full ${i === 0 ? "row-span-2" : ""}`}
              />
            ))}
          </div>
        </div>
        <div className="absolute -bottom-6 -right-2 flex items-center gap-3 rounded-3xl bg-white px-5 py-4 shadow-xl">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-pink-500 text-white">
            <Heart className="h-5 w-5 fill-current" />
          </span>
          <div>
            <p className="font-bold text-slate-900">{total} Recipes</p>
            <p className="text-xs text-stone-500">Shared with love</p>
          </div>
        </div>
      </div>
    </section>
  );
}