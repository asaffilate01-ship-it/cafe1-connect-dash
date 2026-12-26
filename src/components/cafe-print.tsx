import { prints } from "@/lib/art-sheets";
import icons from "@/assets/cafe-counter-icons.webp";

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
