import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage, Section } from "@/components/legal-layout";
import { faqJsonLd, jsonLdScript } from "@/lib/seo";

const faqs = [
  {
    question: "Where is Café 1 and what are the opening hours?",
    answer:
      "Café 1 is inside St Albans Crown Court, 6 Bricket Road, St Albans, AL1 3JU. The public can visit after security checks. We serve breakfast, lunch and hot drinks on court sitting days. Check the menu for today’s status.",
  },
  {
    question: "Can I order online for collection or delivery?",
    answer:
      "Choose dine in, collection or delivery first. Standard website delivery costs £2.99 with no minimum order. Check your postcode for addresses within half a mile of the café. You can change the service and select an available time at checkout.",
  },
  {
    question: "How do I pay?",
    answer:
      "Card online via SumUp, plus Google Pay and Apple Pay where supported, or card and cash at the counter.",
  },
  {
    question: "What if my postcode is outside the delivery area?",
    answer:
      "You can switch to collection or dine in and keep your basket. If you use a delivery partner, check your full address there and place a separate order. Prices and fees can differ.",
  },
  {
    question: "Do you cater for halal, vegetarian and allergy needs?",
    answer:
      "We serve halal chicken and lamb, with vegetarian and vegan options daily. Please speak to the café before ordering about ingredients, substitutions and cross-contact.",
  },
  {
    question: "How do I use a promo code?",
    answer:
      "Enter it in the promo code field on the place-order page. One promo applies per order and codes cannot be combined with member discounts.",
  },
  {
    question: "Something went wrong with my order — what do I do?",
    answer:
      "Speak to the counter team, or email info@cafe1stalbans.co.uk with your order number. Our formal complaints process is published on the complaints page.",
  },
];

export const Route = createFileRoute("/faq")({
  head: () => ({
    meta: [
      { title: "FAQ — Ordering, Payments & Delivery | Café 1 St Albans" },
      {
        name: "description",
        content:
          "Answers about Café 1 St Albans: opening hours, online ordering, delivery, SumUp payments, halal and allergy information.",
      },
      { property: "og:title", content: "Café 1 St Albans — Frequently Asked Questions" },
      {
        property: "og:description",
        content:
          "Opening hours, ordering, delivery, payments and menu options explained.",
      },
      { property: "og:type", content: "article" },
      { property: "og:url", content: "https://cafe1stalbans.co.uk/faq" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [{ rel: "canonical", href: "https://cafe1stalbans.co.uk/faq" }],
    scripts: [jsonLdScript(faqJsonLd(faqs))],
  }),
  component: FaqPage,
});

function FaqPage() {
  return (
    <LegalPage
      title="Frequently asked questions"
      intro="Find out how to order, check delivery and get help with your food."
    >
      {faqs.map((faq) => (
        <details key={faq.question} className="border-b border-border">
          <summary className="cursor-pointer py-4 font-bold hover:text-primary">{faq.question}</summary>
          <p className="pb-5 leading-relaxed">{faq.answer}</p>
        </details>
      ))}
      <Section heading="Still need help?">
        <p>
          Email info@cafe1stalbans.co.uk, or use our{" "}
          <Link to="/contact" className="text-primary underline underline-offset-2">
            contact page
          </Link>
          . For formal issues see{" "}
          <Link to="/complaints" className="text-primary underline underline-offset-2">
            complaints
          </Link>
          .
        </p>
      </Section>
    </LegalPage>
  );
}