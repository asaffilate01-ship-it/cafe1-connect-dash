import type { Section } from "@/lib/menu-sections";
import icons from "@/assets/cafe-counter-icons.webp";

// Bounds of each independent print on the shared transparent 900 × 720 sheet.
// A small inset viewport keeps neighbouring prints out of the image at any size.
const prints = {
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
} as const satisfies Record<
  Section | "juice",
  readonly [number, number, number, number]
>;

export function CafePrint({ section }: { section: keyof typeof prints }) {
  const [x, y, w, h] = prints[section];
  const scale = 190 / Math.max(w, h);
  return (
    <svg
      className="cafe-print"
      data-print={section}
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 200 200"
    >
      <svg
        x={100 - (w * scale) / 2}
        y={100 - (h * scale) / 2}
        width={w * scale}
        height={h * scale}
        viewBox={prints[section].join(" ")}
        overflow="hidden"
      >
        <image href={icons} width="900" height="720" x={0} y={0} />
      </svg>
    </svg>
  );
}
