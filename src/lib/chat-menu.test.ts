import { it, expect } from "vitest";
import { menuText, menuCommand, type ChatMenu } from "./chat-menu";
const food: ChatMenu = {
  delivery: 320,
  free: 5000,
  minimum: 0,
  items: [
    { name: "House lunch", brand: "classics", price: 400, options: [] },
    ...Array.from({ length: 8 }, (_, i) => ({
      name: "Roll " + i,
      price: 425,
      brand: "paratique" as const,
      options: [{ name: "Extra filling", price_cents: 125 }],
    })),
  ],
};
it("separates channels, prices and pages", () => {
  expect(menuText("mealdeck", "menu", food)).not.toContain("Classics");
  expect(menuText("cafe1", "menu", food)).toContain("Classics");
  expect(menuText("cafe1", "delivery", food)).toContain("£3.20");
  expect(menuText("cafe1", "pickup", food)).not.toContain("£3.20");
  const page = menuText("cafe1", "paratique", food);
  for (const word of ["£4.25", "+£1.25", "Paratique 2", "?brand=paratique"])
    expect(page).toContain(word);
  expect(page).not.toContain("Roll 6");
  expect(menuText("mealdeck", "paratique 2", food)).toContain("Roll 6");
  expect(menuText("mealdeck", "paratique", food)).not.toContain("cafe1stalbans");
});
it("never treats credentials or court requests as menu choices", () => {
  for (const text of ["JURY", "judge", "457829", "judge 9876", "Tarka Box 200", "@hello"])
    expect(menuCommand(text)).toBeNull();
  expect(menuCommand("Load’d")?.brand?.id).toBe("loadd");
});
