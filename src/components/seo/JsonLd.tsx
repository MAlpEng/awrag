/**
 * JsonLd — server-only React component that emits a `<script type="application/ld+json">`
 * block containing schema.org structured data. Pure render helper — no client state,
 * no effects, no JS shipped to the browser. Crawlers read the JSON-LD payload straight
 * from the raw server HTML without executing any JavaScript.
 *
 * Sourced values must either read from the page's existing visible text or be stable
 * identity facts about the organization. Never fabricate ratings, reviews, or dates
 * that would go stale without an owner.
 */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
