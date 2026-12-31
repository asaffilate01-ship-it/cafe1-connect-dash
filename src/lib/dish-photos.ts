// Only match a specific dish in its original category. See docs/menu-photos.md.
const examples = new Map<string, string>([
  ["breakfast|boiled egg", "hard-boiled-eggs.jpg"],
  ["breakfast|toast", "slices-of-toast.jpg"],
  ["cafe 1 classics|chicken curry and rice", "chicken-curry-and-rice.jpg"],
  ["cafe 1 classics|lasagne", "lasagna.jpg"],
  ["cafe 1 classics|lentil (daal) curry and rice", "lentil-curry.jpg"],
  ["cafe 1 classics|veg lasagne", "vegetable-lasagna.jpg"],
  ["chips|plain large", "french-fries.jpg"],
  ["chips|plain regular", "french-fries.jpg"],
  ["croissants & pastries|cinnamon swirl", "cinnamon-bun.jpg"],
  ["desi|desi aloo (potato) paratha", "aloo-paratha.jpg"],
  ["desi|samosa chicken", "samosa.jpg"],
  ["desi|samosa keema (mince)", "samosa.jpg"],
  ["desi|samosa veg", "samosa.jpg"],
  ["hot drinks|cappuccino", "cappuccino-coffee.jpg"],
  ["hot drinks|espresso", "espresso.jpg"],
  ["hot drinks|flat white", "flat-white.jpg"],
  ["hot drinks|latte", "latte.jpg"],
  ["hot drinks|mocha", "mocha.jpg"],
  ["iced drinks|iced coffee", "iced-coffee.jpg"],
  ["iced drinks|iced matche latte", "matcha-latte-iced.jpg"],
  ["milkshakes|chocolate", "milkshake.jpg"],
  ["milkshakes|strawberry", "strawberry-milkshake.jpg"],
  ["cafe 1 classics|cheese flan", "cheese-flan.webp"],
  ["breakfast|full english breakfast", "full-english.webp"],
  ["desserts|chocolate mud pie", "mud-pie.webp"],
  ["grill & kebabs|mix grill", "mix-grill.jpg"],
  ["grill & kebabs|lamb chops", "lamb-chops.webp"],
  ["chips|keema loaded", "keema-chips.webp"],
  ["chips|lamb donner loaded", "doner-chips.webp"],
  ["salads|plain", "plain-salad.jpg"],
  ["hot drinks|desi karak tea", "karak.webp"],
  ["burgers|lamb donner burger", "lamb-doner-burger.webp"],
  ["hot dog|jumbo hot dog single", "hot-dog.webp"],
  ["cafe 1 classics|fish & chips", "fish-chips.webp"],
  ["breakfast|beans", "beans.webp"],
  ["milkshakes|oreo", "oreo.webp"],
  ["panini|chicken & cheese", "chicken-cheese-panini.webp"],
  ["grill & kebabs|2 seekh kebab", "seekh.webp"],
  ["desserts|chocolate fudge cake", "fudge-cake.webp"],
  ["milkshakes|oero", "oreo.webp"],
]);

export function examplePhoto(category: string | undefined, name: string) {
  const key = [category ?? "", name].map(part => part.trim().toLowerCase()).join("|");
  const file = examples.get(key);
  return file ? `/menu-photos/${file}` : undefined;
}
