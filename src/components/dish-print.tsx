import { useState } from "react";
import extraSheet from "@/assets/counter-extras.webp";
import { dishArt, dishPrints, extraPrints } from "@/lib/dish-art";
import { CafePrint } from "./cafe-print";
import sheet from "@/assets/dish-icons.webp";
import "./dish-print.css";

// Artwork bounds in the original 1254px design, with individual optical insets.
const edges = [
  [4, 224, 431, 634, 836, 1038, 1251],
  [4, 222, 427, 619, 829, 1036, 1251],
  [4, 230, 421, 624, 827, 1034, 1251],
  [4, 226, 424, 616, 837, 1040, 1251],
  [4, 223, 400, 632, 826, 1032, 1251],
  [4, 218, 423, 615, 830, 1030, 1251],
];
const rows = [12, 217, 419, 638, 815, 1021, 1250];
const views = new Map<
  string,
  { sheet: string; view: string; width: number; height: number }
>();
function addSheet(
  names: readonly (readonly string[])[],
  sheet: string,
  edges: number[][],
  rows: number[],
) {
  names.forEach((row, y) =>
    row.forEach((key, x) => {
      const left = edges[y][x],
        top = rows[y];
      const w = edges[y][x + 1] - left,
        h = rows[y + 1] - top;
      const scale = 100 / Math.max(w, h);
      views.set(key, {
        sheet,
        view: [left, top, w, h].join(" "),
        width: w * scale,
        height: h * scale,
      });
    }),
  );
}
addSheet(dishPrints, sheet, edges, rows);
addSheet(
  extraPrints,
  extraSheet,
  [
    [4, 253, 499, 739, 986, 1250],
    [4, 247, 502, 739, 992, 1250],
    [4, 253, 499, 743, 994, 1250],
    [4, 251, 489, 739, 992, 1250],
    [4, 248, 508, 747, 985, 1250],
  ],
  [36, 270, 502, 744, 971, 1241],
);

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
  const art = dishArt(category, name);
  const view = views.get(art);
  const show = photo && broken !== photo;
  return (
    <span
      aria-hidden="true"
      className={"dish-art dish-" + variant}
      data-art={art}
      data-photo={!!show}
    >
      {show && (
        <img
          src={photo}
          alt=""
          loading="lazy"
          onError={() => setBroken(photo)}
        />
      )}
      {view ? (
        <svg viewBox="0 0 100 100" focusable="false">
          <svg
            x={(100 - view.width) / 2}
            y={(100 - view.height) / 2}
            width={view.width}
            height={view.height}
            viewBox={view.view}
            overflow="hidden"
          >
            <image href={view.sheet} width="1254" height="1254" />
          </svg>
        </svg>
      ) : (
        <CafePrint
          section={art as Parameters<typeof CafePrint>[0]["section"]}
        />
      )}
    </span>
  );
}
