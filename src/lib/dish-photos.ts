// Only match a specific dish in its original category. See docs/menu-photos.md.
const examples = new Map<string, string>([
  ["breakfast|boiled egg", "hard-boiled-eggs"],
  ["breakfast|toast", "slices-of-toast"],
  ["cafe 1 classics|chicken curry and rice", "chicken-curry-and-rice"],
  ["cafe 1 classics|lasagne", "lasagna"],
  ["cafe 1 classics|lentil (daal) curry and rice", "lentil-curry"],
  ["cafe 1 classics|veg lasagne", "vegetable-lasagna"],
  ["chips|plain large", "french-fries"],
  ["chips|plain regular", "french-fries"],
  ["croissants & pastries|cinnamon swirl", "cinnamon-bun"],
  ["desi|desi aloo (potato) paratha", "aloo-paratha"],
  ["desi|samosa chicken", "samosa"],
  ["desi|samosa keema (mince)", "samosa"],
  ["desi|samosa veg", "samosa"],
  ["desserts|chocolate fudge cake", "chocolate-cake-slice"],
  ["hot drinks|cappuccino", "cappuccino-coffee"],
  ["hot drinks|espresso", "espresso"],
  ["hot drinks|flat white", "flat-white"],
  ["hot drinks|latte", "latte"],
  ["hot drinks|mocha", "mocha"],
  ["iced drinks|iced coffee", "iced-coffee"],
  ["iced drinks|iced matche latte", "matcha-latte-iced"],
  ["milkshakes|chocolate", "milkshake"],
  ["milkshakes|strawberry", "strawberry-milkshake"],
]);

export function examplePhoto(category: string | undefined, name: string) {
  const key = [category ?? "", name].map(part => part.trim().toLowerCase()).join("|");
  const file = examples.get(key);
  return file ? `/menu-photos/${file}.jpg` : undefined;
}
