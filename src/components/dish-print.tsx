import { useState } from "react";
import extraSheet from "@/assets/counter-extras.webp";
import { views } from "@/lib/art-sheets";
import { dishArt } from "@/lib/dish-art";
import { CafePrint } from "./cafe-print";
import sheet from "@/assets/dish-icons.webp";
import "./dish-print.css";

export function DishPrint({
  category = "",
  name = "",
  photo,
  variant = "card",
}: {
  category?: string;
  name?: string;
  photo?: string | null;
  variant?: "card" | "tile" | "small" | "tab";
}) {
  const [broken, setBroken] = useState<string>();
  const [loaded, setLoaded] = useState<string>();
  const src = photo?.trim();
  const art = dishArt(category, name);
  const view = views.get(art);
  const show = !!src && broken !== src;
  return (
    <span
      aria-hidden="true"
      className={"dish-art dish-" + variant}
      data-art={art}
      data-photo={show && loaded === src}
    >
      {show && (
        <img
          key={src}
          src={src}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(src)}
          alt=""
          loading="lazy"
          onError={() => setBroken(src)}
        />
      )}
      {view ? (
        <svg viewBox="0 0 100 100" focusable="false">
          <svg
            x={(100 - view.width) / 2}
            y={(100 - view.height) / 2}
            width={view.width}
            height={view.height}
            viewBox={view.bounds.join(" ")}
            overflow="hidden"
          >
            <image href={view.sheet === "dish" ? sheet : extraSheet} width="1254" height="1254" />
          </svg>
        </svg>
      ) : (
        <CafePrint section={art as Parameters<typeof CafePrint>[0]["section"]} />
      )}
    </span>
  );
}
