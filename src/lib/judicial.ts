export function londonDay(at = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/London" }).format(
    at,
  );
}
export function activeJudge(
  code: string,
  until: string | null,
  when = new Date(),
) {
  return (
    /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$/.test(code) &&
    !!until &&
    /^\d{4}-\d{2}-\d{2}$/.test(until) &&
    until >= londonDay() &&
    until >= londonDay(when)
  );
}
export function roomOnly(input: {
  type: string;
  address_line1?: string;
  address_line2?: string;
  postcode?: string;
  city?: string;
  delivery_notes?: string;
  table_number?: string;
  court_location?: string;
  jury_room?: string;
  voucher_code?: string;
  juror_id?: string;
  pay_at_counter?: boolean;
}) {
  return (
    input.type === "dine_in" &&
    ![
      input.address_line1,
      input.address_line2,
      input.city,
      input.postcode,
      input.delivery_notes,
      input.table_number,
      input.court_location,
      input.jury_room,
      input.voucher_code,
      input.juror_id,
      input.pay_at_counter,
    ].some(Boolean)
  );
}
