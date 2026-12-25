// Only the web menu resolves product details, options and prices.
export function dishPath({ id }) {
  return `/menu?dishId=${encodeURIComponent(id)}`;
}
