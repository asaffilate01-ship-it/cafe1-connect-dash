type Line = {
  id: string;
  qty: number;
  name: string;
  notes: string | null;
  menu_item_id: string | null;
};
export function lineKey(line: Line) {
  return JSON.stringify([
    line.id,
    line.menu_item_id,
    line.qty,
    line.name,
    line.notes,
  ]);
}
export function allChecked(lines: Line[], keys: string[]) {
  return (
    lines.length > 0 &&
    lines.length === keys.length &&
    new Set(keys).size === lines.length &&
    lines.every((line) => line.qty > 0 && keys.includes(lineKey(line)))
  );
}
