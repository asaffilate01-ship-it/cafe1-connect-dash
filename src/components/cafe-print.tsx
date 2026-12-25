import type { Section } from "@/lib/menu-sections";

// Small two-ink menu illustrations. Decorative only, never a product photo.
export function CafePrint({ section }: { section?: Section }) {
  const cream = "var(--print-paper, #fff9eb)";
  const gold = "var(--print-gold, #ffbd46)";
  const artwork = () => {
    switch (section) {
      case "drinks":
        return (
          <>
            <path d="M9 78Q4 69 45 67T94 75Q92 89 54 90T9 78Z" fill={cream} />
            <path d="M16 77Q41 90 85 77M73 41C108 26 101 64 72 66L72 59C87 58 97 39 74 49Z" />
            <path d="M18 36Q19 74 37 77Q52 81 63 76Q77 68 78 36" fill={cream} />
            <ellipse cx="48" cy="36" rx="30" ry="9" fill={cream} />
            <path
              d="M23 40C31 31 64 30 73 40Q44 50 23 40Z"
              fill="currentColor"
            />
            <path d="M40 56C43 48 49 53 48 57C56 46 64 58 48 67Z" fill={gold} />
            <path d="M26 49Q27 60 34 67M32 55L34 60M38 24C45 16 32 15 42 6M51 22C60 15 48 13 57 5M62 25C70 20 61 17 68 13" />
          </>
        );
      case "breakfast":
        return (
          <>
            <ellipse cx="50" cy="54" rx="45" ry="35" fill={cream} />
            <ellipse cx="50" cy="54" rx="39" ry="29" />
            <path
              d="M21 39C12 33 27 11 44 17Q58 12 60 25L68 55L30 68Z"
              fill={gold}
            />
            <path d="M24 32Q29 21 43 22M28 39L34 54M39 29L42 32M47 39L51 45" />
            <path
              d="M44 46C47 26 77 32 77 44C96 58 78 70 69 69C56 85 23 75 34 59Q28 49 44 46Z"
              fill={cream}
            />
            <ellipse cx="58" cy="54" rx="12" ry="10" fill={gold} />
            <path d="M51 53Q52 49 57 49M76 19L81 11M83 25L92 21" />
          </>
        );
      case "burgers":
        return (
          <>
            <path d="M12 65H88Q89 84 74 84H25Q10 84 12 65Z" fill={gold} />
            <rect
              x="11"
              y="51"
              width="78"
              height="16"
              rx="8"
              fill="currentColor"
            />
            <path d="M11 50H89L67 65L47 55L28 60Z" fill={gold} />
            <path
              d="M13 40Q1 49 16 52Q20 60 32 51Q41 45 50 52Q60 59 67 52Q73 46 80 52Q98 55 87 40Z"
              fill={cream}
            />
            <path d="M10 42C10 3 89 5 90 42Z" fill={gold} />
            <path d="M27 31L31 28M40 23L43 25M55 22L58 20M54 32L58 33M69 28L72 30M25 75L39 75" />
          </>
        );
      case "parathas":
      case "wraps":
        return (
          <>
            <path
              d="M41 24Q44 9 53 17Q64 4 70 16Q85 11 82 23Q96 27 83 39L76 49Z"
              fill={gold}
            />
            <path
              d="M34 32Q34 14 48 23Q58 14 61 26Q78 20 79 32L83 40L68 54L38 53Z"
              fill={cream}
            />
            <path d="M12 70L37 23Q66 28 84 43L37 88Q21 87 12 70Z" fill={gold} />
            <path
              d="M14 69L47 32Q72 35 84 43L37 88Q20 85 14 69Z"
              fill={cream}
            />
            <path d="M21 61Q38 61 53 74M32 58L46 44M42 58L57 44M56 54L60 50M19 74L27 75M14 36L20 38M22 21L26 27" />
          </>
        );
      case "sides":
      case "snacks":
        return (
          <>
            <path
              d="M24 56L10 21L19 17L31 43L30 10H40L44 42L50 18L61 20L59 43L71 11L81 15L74 39L86 24L94 31L76 59Z"
              fill={gold}
            />
            <path d="M14 38Q49 59 86 38L72 88H29Z" fill={cream} />
            <path d="M24 51L32 76M76 53L69 76" />
            <circle cx="50" cy="66" r="13" fill={gold} />
            <path d="M46 63L51 59V73M47 73H55" />
          </>
        );
      case "desserts":
        return (
          <>
            <path d="M6 78L69 91L96 74L31 64Z" fill={cream} />
            <path d="M13 43L67 57L89 37V69L67 84L13 72Z" fill={gold} />
            <path d="M13 56L67 70L89 53V60L67 76L13 63Z" fill={cream} />
            <path
              d="M13 43L50 26Q74 22 89 37L89 47Q83 44 80 51Q77 60 72 55L67 64Q59 68 59 59Q54 51 49 56Q46 63 40 53Q38 47 34 51Q29 57 26 49L13 47Z"
              fill={cream}
            />
            <path d="M13 43L67 57L89 37M67 57V84M42 40L49 42M50 45L53 45" />
            <circle cx="60" cy="28" r="9" fill="currentColor" />
            <path d="M60 22Q62 9 74 6" />
          </>
        );
      case "pasta":
      case "noodles":
      case "curry":
      case "salads":
      case "classics":
        return (
          <>
            <ellipse cx="49" cy="81" rx="33" ry="5" fill="currentColor" />
            <path d="M7 46Q14 78 41 82H59Q85 78 93 46Z" fill={cream} />
            <ellipse cx="50" cy="46" rx="43" ry="11" fill={gold} />
            <path d="M15 45Q22 32 32 42T47 43Q55 31 63 44Q75 33 84 46M20 48L27 44M38 49L43 47M67 49L75 44M17 59Q52 74 83 59M25 67L31 70" />
            {section === "curry" ||
            section === "classics" ||
            section === "salads" ? (
              <path d="M30 29C36 24 27 18 33 12M49 27C55 19 42 15 51 7M64 30C71 24 60 20 68 15" />
            ) : (
              <path d="M30 18L88 6M30 20L91 15M39 19C49 26 28 27 41 41M45 18C54 29 34 31 48 41M52 18C60 28 42 29 56 40M58 18Q76 28 59 31" />
            )}
          </>
        );
      default:
        return (
          <>
            <path d="M8 56L59 77L89 46L90 56L59 86L8 66Z" fill={gold} />
            <path
              d="M9 57Q4 47 14 47Q15 38 26 47L85 34Q98 44 86 50Q91 56 76 56Q80 67 69 66Q70 80 58 74Q48 83 43 69Q33 76 29 63Q13 68 9 57Z"
              fill={cream}
            />
            <path d="M10 43L38 15Q66 13 90 33L89 41L58 69L10 51Z" fill={gold} />
            <path d="M10 43L38 15Q66 13 90 33L58 60Z" fill={cream} />
            <path d="M58 60V68M34 40L53 22M46 44L64 26M57 47L74 31M17 20L11 15M24 14L21 7M13 28L5 27" />
          </>
        );
    }
  };
  return (
    <svg
      className="cafe-print"
      viewBox="0 0 100 100"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {artwork()}
    </svg>
  );
}
