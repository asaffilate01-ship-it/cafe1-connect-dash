export type Dispatch = {
  address_line1?: string | null;
  source: string | null;
  pos_terminal: string | null;
  court_location?: string | null;
  jury_room?: string | null;
};
export function dispatchLabel(t: Dispatch) {
  const venue = t.court_location ?? "";
  if (t.pos_terminal === "judge" || /^judges?['’]? room/i.test(venue))
    return "Judges";
  if (t.jury_room || t.pos_terminal === "jury") {
    const room = t.jury_room || venue;
    if (/magistrates|^MAG\b|^MC\b/i.test(room)) return "Jury MC";
    if (/crown|^CC\b/i.test(room)) return "Jury CC";
    return "Jury side";
  }
  if (/magistrates.{0,3} court/i.test(t.address_line1 ?? "")) return "MC";
  if (/^(MAG|MC|Magistrates)\b/i.test(venue)) return "MC";
  if (/^CC\b/i.test(venue)) return "CC";
  const labels: Record<string, string> = {
    mealdeck: "MealDeck website",
    web: "Café 1 website",
    website: "Café 1 website",
    uber_eats: "Uber Eats",
    ubereats: "Uber Eats",
    uber: "Uber Eats",
    deliveroo: "Deliveroo",
    justeat: "Just Eat",
    just_eat: "Just Eat",
    tgtg: "Too Good To Go",
    counter: "Public",
    sumup_pos: "Public",
    till: "Public",
  };
  return (
    labels[t.source?.toLowerCase() ?? ""] ??
    (t.pos_terminal === "public" ? "Public" : "Check source")
  );
}
