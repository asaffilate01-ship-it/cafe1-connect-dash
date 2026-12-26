import type { Section } from "./menu-sections";

// Bounds of each independent print on the shared transparent 900 × 720 sheet.
// A small inset viewport keeps neighbouring prints out of the image at any size.
export const prints = {
  breakfast: [3, 38, 179, 145],
  pasta: [183, 38, 181, 144],
  curry: [365, 48, 178, 130],
  noodles: [543, 12, 176, 178],
  wraps: [727, 19, 167, 173],
  panini: [2, 213, 187, 144],
  sandwiches: [189, 205, 171, 155],
  toasties: [366, 206, 173, 151],
  parathas: [540, 209, 181, 145],
  burgers: [722, 201, 171, 158],
  grill: [3, 368, 182, 166],
  chicken: [185, 373, 171, 157],
  classics: [357, 381, 181, 150],
  salads: [539, 379, 181, 150],
  kids: [726, 370, 162, 163],
  sides: [10, 540, 166, 169],
  snacks: [180, 548, 170, 154],
  drinks: [351, 548, 193, 160],
  desserts: [546, 534, 163, 176],
  juice: [740, 533, 135, 178],
} as const satisfies Record<Section | "juice", readonly [number, number, number, number]>;

// For display only. Product IDs, modifiers, ingredients and pricing always come
// from the catalogue. Explicit categories disambiguate short duplicate names.
export const dishPrints = [
  ["english", "desi", "omelette", "sausage", "beans", "hash"],
  ["mac", "rice", "naan", "flatbread", "creamy", "wok"],
  ["baguette", "shawarma", "beefBurger", "chickenBurger", "nuggets", "loaded"],
  ["pasty", "quiche", "potato", "pie", "jamun", "pudding"],
  ["tea", "latte", "cappuccino", "iced", "matcha", "lassi"],
  ["cola", "orange", "water", "pink", "chocolate", "cooler"],
] as const;

export const extraPrints = [
  ["tomatoes", "fish", "mushrooms", "fried", "scrambled"],
  ["boiled", "rashers", "butter", "beanToast", "cheeseToast"],
  ["spread", "jam", "marmalade", "espresso", "cocoa"],
  ["eggSandwich", "tunaSandwich", "chickenWrap", "chickenSalad", "chana"],
  ["sprinkle", "croissant", "crisps", "energy", "berry"],
] as const;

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
export const views = new Map<
  string,
  {
    sheet: "dish" | "extra";
    bounds: [number, number, number, number];
    width: number;
    height: number;
  }
>();
function addSheet(
  names: readonly (readonly string[])[],
  sheet: "dish" | "extra",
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
        bounds: [left, top, w, h],
        width: w * scale,
        height: h * scale,
      });
    }),
  );
}
addSheet(dishPrints, "dish", edges, rows);
addSheet(
  extraPrints,
  "extra",
  [
    [4, 253, 499, 739, 986, 1250],
    [4, 247, 502, 739, 992, 1250],
    [4, 253, 499, 743, 994, 1250],
    [4, 251, 489, 739, 992, 1250],
    [4, 248, 508, 747, 985, 1250],
  ],
  [36, 270, 502, 744, 971, 1241],
);
