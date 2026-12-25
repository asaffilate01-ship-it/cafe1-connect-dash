import { z } from "zod";

const group = z
  .object({
    name: z.enum(["Type", "Base", "Sauce", "Protein", "Side", "Extras"]),
    options: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(80)
          .refine(
            (label) =>
              !label.includes("/") &&
              [...label].every((char) => char.charCodeAt(0) >= 32),
          ),
      )
      .min(1)
      .max(30)
      .refine(
        (values) =>
          new Set(values.map((v) => v.toLowerCase())).size === values.length,
      ),
  })
  .strict();
const draft = z
  .object({
    name: z.enum([
      "Pasta",
      "Noodles",
      "Curry",
      "Pasta bowl",
      "Noodle bowl",
      "Chicken curry",
      "Mac & cheese",
    ]),
    groups: z.array(group).max(4),
  })
  .strict()
  .refine((d) => {
    const expected = d.name === "Curry" ? "Protein,Side" : "Base,Sauce,Protein";
    const keys = d.groups.map((g) => g.name).join(",");
    if (d.name === "Mac & cheese") return !keys;
    if (d.name === "Chicken curry")
      return (
        (keys === "Side" || keys === "Side,Extras") &&
        d.groups[0].options
          .map((s) => s.toLowerCase())
          .sort()
          .join(",") === "naan,paratha,rice"
      );
    if (d.name === "Pasta bowl" || d.name === "Noodle bowl") {
      return (
        (keys === "Type,Sauce,Protein" ||
          keys === "Type,Sauce,Protein,Extras") &&
        [2, 3, 5].every((count, i) => d.groups[i].options.length === count)
      );
    }
    return keys === expected || keys === expected + ",Extras";
  });
export const reviewFile = z
  .object({
    status: z.literal("private review"),
    currency: z.literal("GBP"),
    drafts: z
      .array(draft)
      .min(1)
      .max(7)
      .refine((ds) => new Set(ds.map((d) => d.name)).size === ds.length),
    review: z.record(
      z
        .string()
        .regex(
          /^(Pasta|Noodles|Curry|Pasta bowl|Noodle bowl|Chicken curry|Mac & cheese)(\/[^/]+\/[^/]+)?$/,
        ),
      z
        .object({
          price: z.string().max(12).optional(),
          allergens: z.string().max(300).optional(),
        })
        .strict(),
    ),
  })
  .strict();
export type MealReview = z.infer<typeof reviewFile>;
