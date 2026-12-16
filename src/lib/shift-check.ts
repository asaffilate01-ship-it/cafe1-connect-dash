import { attendanceReview } from "./st-albans";
// Site-bound opt-in check. Only a review flag is attached to a time entry.
export function shiftFlag(
  site: string,
  config: string,
  lat: number,
  lng: number,
  accuracy: number,
  out: boolean,
) {
  const parts = config.split(",");
  if (parts.length !== 3 || parts[0] !== site || parts.some((p) => !p.trim()))
    return "manual";
  const a = Number(parts[1]),
    b = Number(parts[2]);
  if (
    ![a, b, lat, lng, accuracy].every(Number.isFinite) ||
    Math.abs(a) > 90 ||
    Math.abs(b) > 180 ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180 ||
    accuracy > 30 ||
    accuracy < 0
  )
    return "manual";
  const rad = Math.PI / 180;
  const h =
    Math.sin(((lat - a) * rad) / 2) ** 2 +
    Math.cos(a * rad) *
      Math.cos(lat * rad) *
      Math.sin(((lng - b) * rad) / 2) ** 2;
  const metres = 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
  return attendanceReview(metres, accuracy, 0, out);
}
export function checkPunch(site: string, config: string, out: boolean) {
  return new Promise<string>((resolve) => {
    if (!navigator.geolocation) return resolve("manual");
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) =>
        resolve(
          shiftFlag(site, config, c.latitude, c.longitude, c.accuracy, out),
        ),
      () => resolve("manual"),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 6000 },
    );
  });
}
