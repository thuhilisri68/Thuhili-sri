import { ArrowUpRight, CreditCard, Headphones, RotateCcw, Star, Truck } from "lucide-react";
import { brand, defaultServiceCards, googleReviewHref, type Site } from "@/lib/catalog";

const icons = [Headphones, Truck, RotateCcw, CreditCard];

export function StoreServices({ site, preview }: { site: Site; preview: boolean }) {
  const cards = site.serviceCards ?? defaultServiceCards;
  const reviews = site.googleReviews?.entries ?? [];
  const reviewUrl = googleReviewHref(site.googleReviews?.url);
  const query = site.store.mapQuery || [brand, site.store.address].filter(Boolean).join(", ");
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  return <div className="section page-wrap store-services">
    <section className="service-cards" aria-label="Shopping support">
      {cards.map(({ title, body }, index) => {
        const Icon = icons[index];
        return <article className="service-card" key={index}>
          <Icon size={29} strokeWidth={1.4} aria-hidden="true" />
          <h3>{title}</h3>
          <p>{body}</p>
        </article>;
      })}
    </section>
    <section className="google-reviews" aria-labelledby="google-reviews-heading">
      <header className="google-reviews-heading">
        <div>
          <h2 id="google-reviews-heading">Google Reviews</h2>
          <p>{brand}</p>
        </div>
        <a className="button primary" href={reviewUrl ?? mapsUrl} target="_blank" rel="noopener noreferrer">
          {reviewUrl ? "Review us on Google" : "Find us on Google Maps"} <ArrowUpRight size={15} />
        </a>
      </header>
      {reviews.length > 0 ? (
        <div className="review-cards">
          {reviews.map((review, index) => (
            <article key={index} className="review-card">
              <div className="review-stars" role="img" aria-label={`${review.rating} out of 5 stars`}>
                {Array.from({ length: 5 }, (_, star) => (
                  <Star key={star} size={16} fill={star < review.rating ? "currentColor" : "none"} aria-hidden="true" />
                ))}
              </div>
              <p>{review.body}</p>
              <strong>{review.author}</strong>
            </article>
          ))}
        </div>
      ) : preview && (
        <div className="review-cards">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="review-card review-placeholder">
              <Star size={18} aria-hidden="true" />
              <p>Customer review placeholder</p>
            </div>
          ))}
        </div>
      )}
    </section>
  </div>;
}
