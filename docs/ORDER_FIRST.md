# Café 1 public ordering

The first public menu visit asks for dine in, collection or delivery. Category, kiosk, offer and dish links keep their destination. The choice belongs to the current order. Checkout requires a method even if a basket was restored without one. For an outside postcode, switching service keeps the basket. Private sessions still use the separate restricted routes.

## Delivery checks

The server uses St Albans settings, the existing geocoder and the same distance rules as order submission. Passing a postcode check does not reserve a slot or promise a courier. The server checks the order again. Lookup failure offers a retry, collection and dine in. Only a measured distance outside the active service area prompts marketplace checks.

Until coverage is confirmed, links are labelled for address checks or search. A marketplace search does not establish that Café 1 is listed. No postcode is added to outbound links. The customer must check the precise address, prices and delivery time on the partner site. A partner order has a separate basket. Uber Direct does not establish Uber Eats coverage.

### Optional server configuration

Use verified Café 1 St Albans restaurant URLs only. Set the existing site settings `justeat_url` and `deliveroo_url` and optional server environment variable `CAFE1_UBER_EATS_URL`. No other site's links or credentials should be used.

The optional availability integration stays off unless an approved HTTPS service and server secret are explicitly configured in `CAFE1_COVERAGE_URL` and `CAFE1_COVERAGE_TOKEN`. Only enable after confirming provider access, privacy requirements and the service's data handling. The service must be a read-only eligibility check and must never create quotes, bookings or payments.

The request is a bearer-authenticated JSON POST with `postcode` and `links`. Link keys are `uber`, `justeat`, `deliveroo`, with sanitised URLs or null. The response is a JSON array of records containing `partner`, exact `listing`, normalised `postcode`, boolean `available` and UTC ISO timestamp `checkedAt`. Positive results less than five minutes old are prioritised. Fresh negatives suppress that partner. Missing or invalid evidence, redirects, timeouts and service failures leave only manual checks. No provider keys are sent to the browser.

## Recommendations

The existing public favourites aggregate requires at least ten distinct eligible paid orders per dish name over 30 days. Do not guess which dish a duplicate name refers to. Recheck the selected ID against the current catalogue before customising. The local category shortlist comes from [Just Eat's St Albans guide](https://www.just-eat.co.uk/takeaway/st-albans). Review this editorial shortlist periodically. It is not a live sales feed. Only matching available sections appear. Extras remain optional and basket-dependent.

## Before publication

- Verify published terms, hours, fees, minimum, postcode origin and effective radius against the approved business settings.
- Verify each store link and postcode coverage source independently, including negative and unavailable responses. Test on real devices before signing off.
- Keep publication, hosted settings, payment and courier dispatch on hold. Mocked browser journeys are not evidence of live partner coverage.
