import { expect, test } from "@playwright/test";

test("the offer strip glides below the navigation and can be paused", async ({ page }) => {
  await page.goto("/");
  await page.mouse.move(10, 200);
  const strip = page.getByRole("region", { name: "Store announcements" });
  await expect(page.locator(".header-inner + .announcement-strip")).toBeVisible();
  await expect(strip.getByText("50% off all collections. Use coupon code THUHILI50 at checkout.").first()).toBeVisible();
  const track = strip.locator(".announcement-track");
  await expect(track).toHaveCSS("animation-name", "announcement-glide");
  const offset = () => track.evaluate(element => new DOMMatrixReadOnly(getComputedStyle(element).transform).m41);
  await expect.poll(offset).toBeLessThan(-5);
  await strip.getByRole("button", { name: "Pause announcements" }).click();
  await expect(track).toHaveCSS("animation-play-state", "paused");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(track).toHaveCSS("animation-name", "none");
});

test("portrait reels sit between the collection sections and play one at a time", async ({ page }) => {
  await page.goto("/");
  const reels = page.getByRole("region", { name: "Shop the Reels" });
  await expect(reels.getByRole("heading")).toHaveCount(0);
  await expect(reels.getByRole("link")).toHaveCount(0);
  await expect(reels.getByText("Rose & Gold Zari", { exact: true })).toHaveCount(0);
  await expect(page.locator(".reel-section + section").getByRole("heading", { name: "Shop by Occasion" })).toBeVisible();
  await expect(reels.getByRole("article")).toHaveCount(4);
  await expect(reels.locator("video")).toHaveCount(0);
  await reels.getByRole("button", { name: "Play Rose & Gold Zari" }).click();
  await expect.poll(() => reels.locator("video").evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0);
  await reels.getByRole("button", { name: "Play Silk in Motion" }).click();
  await expect(reels.locator("video")).toHaveCount(1);
  await expect(reels.locator("video")).toHaveAttribute("aria-label", "Silk in Motion");
});

test("four editable service cards sit above the Google reviews section", async ({ page }) => {
  await page.goto("/");
  const services = page.getByRole("region", { name: "Shopping support" });
  await expect(services.getByRole("article")).toHaveCount(4);
  const reviews = page.locator(".service-cards + .google-reviews");
  await expect(reviews.getByRole("heading", { name: "Google Reviews" })).toBeVisible();
  await expect(reviews.getByRole("link", { name: "Find us on Google Maps" })).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps\/search\//);
  await expect(reviews.getByText("Customer review placeholder")).toHaveCount(5);
});

test("the collection invitation sits immediately below the price cards", async ({ page }) => {
  await page.goto("/");
  const banner = page.locator(".price-section + .collection-invitation");
  await expect(banner.getByRole("heading", { name: "Find Your Next Favourite Drape" })).toBeVisible();
  await banner.getByRole("link", { name: "Shop the collection" }).click();
  await expect(page).toHaveURL(/\/collection$/, { timeout: 15000 });
});

test("price cards open a collection filtered to their range", async ({ page }) => {
  await page.goto("/");
  const prices = page.getByRole("region", { name: "Shop by Price Range" });
  await expect(prices.getByRole("link")).toHaveCount(4);
  await prices.getByRole("link", { name: "Occasion Favourites ₹5,000 – ₹10,000" }).click();
  await expect(page).toHaveURL(/\/collection\?price=5000-10000$/, { timeout: 15000 });
  await expect(page.getByText("4 pieces · ₹5,000 – ₹10,000")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ivory Gold Border Vesti" })).toHaveCount(0);
});

test("Just Arrived shows five cards and adds from the hover action", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const arrivals = page.getByRole("region", { name: "Just Arrived" });
  const cards = arrivals.getByRole("article");
  await expect(cards).toHaveCount(5);
  expect(await cards.evaluateAll(items => new Set(items.map(item => item.getBoundingClientRect().top)).size)).toBe(1);
  const action = cards.first().getByRole("button", { name: "Add Aruna Zari Saree to bag" });
  await expect(action.locator("..")).toHaveCSS("opacity", "0");
  await cards.first().getByRole("link", { name: "Aruna Zari Saree", exact: true }).first().hover();
  await expect(action.locator("..")).toHaveCSS("opacity", "1");
  await action.click();
  const bag = page.getByRole("dialog", { name: "Shopping Bag" });
  await expect(bag.getByRole("link", { name: "Aruna Zari Saree" })).toBeVisible();
});

test("category cards move left, loop, and let shoppers pause", async ({ page }) => {
  await page.goto("/");
  const strip = page.getByRole("navigation", { name: "Shop by category" });
  const row = strip.locator(".hero-category-window");
  const scrollPosition = () => row.evaluate(element => element.scrollLeft);

  await expect.poll(scrollPosition).toBeGreaterThan(12);
  await strip.getByRole("button", { name: "Pause category motion" }).click();
  const pausedAt = await scrollPosition();
  await row.evaluate(async () => {
    for (let frame = 0; frame < 4; frame++) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    }
  });
  expect(await scrollPosition()).toBe(pausedAt);

  await strip.getByRole("button", { name: "Play category motion" }).click();
  await page.mouse.move(0, 0);
  const cycleWidth = await row.evaluate(element => {
    const width = element.firstElementChild!.getBoundingClientRect().width;
    element.scrollLeft = Math.ceil(width) - 4;
    return width;
  });
  await expect.poll(scrollPosition).toBeLessThan(cycleWidth / 2);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(strip.getByRole("button", { name: /category motion/ })).toHaveCount(0);
  await expect(strip.getByRole("link")).toHaveCount(6);
});

test("hero film plays inline and the campaign control pauses the film and logo", async ({ page }) => {
  await page.goto("/");
  const campaign = page.getByRole("region", { name: "Featured campaign" });
  const video = campaign.locator("video");
  const logo = page.locator(".home-header .wordmark-name");
  await expect(logo).toHaveCSS("animation-name", "wordmark-glint");
  await expect(video).toHaveAttribute("data-visible", "true");
  await expect.poll(() => video.evaluate((player: HTMLVideoElement) => player.currentTime)).toBeGreaterThan(0);
  await campaign.getByRole("button", { name: "Pause campaign" }).click();
  await expect.poll(() => video.evaluate((player: HTMLVideoElement) => player.paused)).toBe(true);
  await expect(logo).toHaveCSS("animation-name", "none");
  await campaign.getByRole("button", { name: "Play campaign" }).click();
  await expect.poll(() => video.evaluate((player: HTMLVideoElement) => player.paused)).toBe(false);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(video).toHaveCount(0);
  await expect(campaign.getByRole("img", { name: "Illustrative rose and gold silk saree in a sunlit colonnade" })).toBeVisible();
  await campaign.getByRole("button", { name: /^Show campaign 2/ }).click();
  await expect(campaign.getByRole("heading", { name: "Silks for the Occasion" })).toBeVisible();
});

test("storefront media, collection filters, product gallery and shopping bag", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Tradition in");
  await expect(page.getByRole("img", { name: "Illustrative rose and gold silk saree in a sunlit colonnade" })).toBeVisible();
  const categories = page.getByRole("navigation", { name: "Shop by category" });
  await expect(categories.getByRole("link")).toHaveCount(6);
  await expect(categories.getByRole("link", { name: "4-Cubit Vesti" })).toHaveAttribute("href", "/collection/mens-vesti?category=4-cubit-vesti");
  await page.getByRole("link", { name: "Explore Collection", exact: true }).click();
  await expect(page).toHaveURL(/\/collection$/);
  await page.getByLabel("Colour", { exact: true }).selectOption("Ink Blue");
  await expect(page.getByText("1 piece", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Neela Contemporary Saree", exact: true }).first().click();
  await page.getByRole("button", { name: "Image 2", exact: true }).click();
  await page.getByRole("button", { name: "Open full-screen gallery" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Add to bag" }).click();
  await expect(page.getByRole("dialog", { name: "Shopping Bag" })).toBeVisible();
  await page.getByRole("button", { name: "Increase Neela Contemporary Saree quantity" }).click();
  await expect(page.getByRole("dialog").getByText("₹10,980")).toBeVisible();
  await page.getByRole("link", { name: "Proceed to checkout" }).click();
  await expect(page.getByRole("button", { name: "Pay with Razorpay" })).toBeDisabled();
  expect(errors).toEqual([]);
});
test("keyboard navigation and unauthorized admin requests", async ({ page, request }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Search the collection" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Search the collection" })).not.toBeVisible();
  await page.goto("/admin/products");
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect((await request.get("/api/admin/products")).status()).toBe(401);
  expect((await request.post("/api/admin/products", { data: {} })).status()).toBe(403);
});
test("home fits the requested viewport widths", async ({ page }) => {
  for (const width of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 390) {
      await page.getByRole("button", { name: "Open menu" }).click();
      await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeVisible();
      await page.getByRole("button", { name: "Close", exact: true }).click();
    }
  }
});
