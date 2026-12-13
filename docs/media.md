# Media for the Thuhili storefront

| Asset | Where it appears | Recommended resolution and ratio | Format | Use | Maximum target size |
| --- | --- | --- | --- | --- | --- |
| Wordmark and favicon | All pages | 600 × 200 (3:1), favicon 256 × 256 | Transparent PNG or WebP | Both | 150 KB each |
| Campaign film | Home hero | 1920 × 1080 (16:9) | MP4 H.264, muted | Desktop | 12 MB |
| Campaign film | Home hero | 720 × 960 (3:4) | MP4 H.264, muted | Mobile | 6 MB |
| Hero poster | Home | 1920 × 1080 (16:9) | WebP | Desktop, safe central crop for mobile | 350 KB |
| Category and occasion photography | Home, menu and collections | 1000 × 1250 (4:5) | WebP | Both | 225 KB each |
| Saree and vesti catalogue photos | Product cards and detail | 1600 × 2000 (4:5) | WebP | Both | 500 KB each |
| Zari, border and fold details | Product detail | 1400 × 1750 (4:5) | WebP | Both | 450 KB each |
| Product film | Product gallery | 720 × 960 (3:4) | MP4 H.264, muted | Both | 8 MB |
| Editorial photography | Home, About and Why Us | 1800 × 1200 (3:2) | WebP | Both | 425 KB each |
| Store exterior and interiors | Home and Store Location | 1600 × 1200 (4:3) | WebP | Both | 350 KB each |
| Social sharing image | Social previews | 1200 × 630 (1.91:1) | WebP or JPEG | Both | 250 KB |

Use steady lighting and neutral colour processing to preserve the fabric colour. Supply a draped front view and a detail view for each listing, with descriptive alt text. Keep the hero subject within the central mobile crop. Encode video for fast start and end the loop on a compatible frame.

The development images in `public/demo` were generated with the built-in ImageGen tool. They depict a burgundy saree campaign with moving fabric, six studio looks (four saree and two vesti looks), a plum-saree editorial in a limestone passage, and a folded textile still life. The catalogue examples are previews of the interface. Deploy with approved R2 assets and real product entries. Supply actual store exterior/interior photography before publishing the store gallery.

The desktop and mobile preview films animate the silk and camera framing in the development hero artwork. To replace them, set the desktop video, mobile video and poster in the hero campaign editor. The header uses the wordmark configured under Brand and announcement.

The refreshed homepage uses two illustrations made with the built-in ImageGen tool. The category strip stays directly below the hero when enabled in the homepage settings.

| Saved asset | ImageGen prompt direction |
| --- | --- |
| `public/demo/ivory-campaign.webp` | An ultra-wide fashion photograph with a South Indian woman on the right in a coral-red and antique-gold silk saree, jasmine in her hair, sunlit limestone pillars, a calm ivory area for the headline and flowing champagne silk along the far left. |
| `public/demo/category-strip.webp` | A six-tile cream studio catalogue with emerald, rose, violet and red sarees, followed by two folded ivory vesti with gold and rose borders. |

The eight-second desktop film at `public/demo/ivory-campaign.mp4` and its tighter mobile crop at `public/demo/ivory-campaign-mobile.mp4` animate the same hero artwork.
