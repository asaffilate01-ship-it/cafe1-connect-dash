// Only the web menu resolves product details, options and prices.
export function dishPath({ id, range }) {
  return `/menu?brand=${encodeURIComponent(range)}&dishId=${encodeURIComponent(id)}`;
}
