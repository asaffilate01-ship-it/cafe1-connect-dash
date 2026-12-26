type CatalogueDish = {
  id: string;
  category: string;
  name: string;
  description?: string | null;
  price: number;
  starting_price?: number | null;
};
export function normalise(value: string): string;
export function findDishes<T extends CatalogueDish>(items: readonly T[], query: string): T[];
export function priceLabel(item: CatalogueDish): string;
