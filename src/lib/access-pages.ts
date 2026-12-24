// The REST result limit must not silently omit required options or older debts.
export async function pages<T>(
  query: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  const rows: T[] = [];
  for (let i = 0; ; i += 250) {
    const result = await query(i, i + 249);
    if (result.error || !result.data)
      return {
        data: null,
        error: result.error ?? { message: "Unable to load records" },
      };
    rows.push(...result.data);
    if (result.data.length < 250) return { data: rows, error: null };
  }
}
