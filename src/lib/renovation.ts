export function renovating(now = Date.now()) {
  return now < Date.parse("2027-01-04T09:00:00Z");
}
