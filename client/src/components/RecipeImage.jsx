import { useState } from "react";
import { ChefHat } from "lucide-react";

export default function RecipeImage({ src, alt, className = "" }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={`flex items-center justify-center bg-linear-to-br from-pink-100 to-pink-200 text-pink-400 ${className}`}>
        <ChefHat className="h-10 w-10" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`bg-pink-50 object-cover saturate-[1.15] contrast-[1.05] ${className}`}
    />
  );
}