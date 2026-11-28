# Humpton Decor

Angular 22 website for humptondecor.com with home, visual catalogue and individual material-category pages, built for static hosting. The entire Angular project lives in `angular/`. The original root HTML files, CNAME and `assets/` remain untouched.

The redesign retains the exact original Humpton Decor SVG logo in the header and footer, plus the original HD favicon. The hero uses five interior photographs in an Embla carousel with smooth crossfades and two-second autoplay. Previous/next arrows, slide selectors and a pause/play control support manual browsing; reduced-motion preferences disable autoplay and animation. The carousel is destroyed when leaving the home route. The original chalk/green-neutral light palette, burgundy accents and charcoal dark palette are restored. Themes follow the initial system preference and remember manual changes.

The catalogue has a visual material gallery with editable titles, images, prices and units, plus a lookbook reader for the old site's original artwork. The reader supports page selection, previous/next navigation, zoom and page downloads. The original duplicate page is shown once, leaving 26 unique artwork pages. The final catalogue contains 15 product collections in four groups; unset prices display "Price on request" rather than invented values.

## Run locally

Use Node 22.22.3+ or Node 24. From the repository root:

```sh
npm --prefix angular ci
npm --prefix angular start
```

Home: http://127.0.0.1:4200/
Catalogue: http://127.0.0.1:4200/#/catalogue
Bamboo charcoal products: http://127.0.0.1:4200/#/catalogue/bamboo-charcoal
Louvers: http://127.0.0.1:4200/#/catalogue/louvers

Inside `angular/`, the usual `npm ci`, `npm start`, `npm test` and `npm run build` commands also work. Production output is `angular/dist/humpton-decor/browser` relative to the repository root. Windows tests use installed Edge; Linux/CI requires `npx playwright install chromium` from inside `angular/`. Set `PLAYWRIGHT_CHANNEL=chromium` to use downloaded Chromium on Windows instead.

## Shared catalogue administration

Choose **Admin login** in the footer and enter the email and password of an approved Supabase administrator. Admin controls can add products with a title/picture, edit names/prices/units, replace pictures and remove products. Uploaded JPG, PNG and WebP files must be under 3 MB. Changes are saved to the shared database and are visible to other visitors on their next load or refresh. Supabase remembers the authenticated session; choose **Sign out** to lock the editor.

Supabase configuration and the database setup below are required. There is no local password gate, browser-only catalogue or offline editing fallback. Missing configuration or a failed database request displays an unavailable/error message; failed writes do not update the displayed catalogue or claim publication. Existing browser catalogue edits are ignored and are not automatically uploaded. Only cart selections, theme preferences and Supabase authentication sessions remain browser-persisted.

## Enquiry cart

Category product cards and the product-detail dialog support **Add to cart** as well as individual WhatsApp enquiry. The cart icon in the header opens selections from every category. Repeated additions increase quantity; quantities can be edited from 1 to 999, and products can be removed individually or the cart cleared.

**Send enquiry list** opens a WhatsApp draft addressed to the existing business number with every selected product's title, product ID, category, image ID, quantity, unit and listed rate. Unpriced products are marked **Price on request**. The customer reviews and sends the message in WhatsApp; opening the draft does not place an order or automatically send a message. Individual enquiry links still prepare a message for one product only.

The cart persists in this browser under `humpton-enquiry-cart-v1`, storing only product UUIDs and quantities, not large image data. Details and rates are resolved from the current catalogue, and deleted/unavailable products are omitted. No sign-in is needed and no customer cart is published to Supabase. Rates and availability remain subject to quotation.

## Material-category products

The 15 product collections have their own `/#/catalogue/:category` page. Click a collection image, title or **Browse products** link from the home/catalogue overview. A fresh catalogue starts with 20 placeholder items per collection (300 items plus 15 overview entries). Routes and ID prefixes are defined in `src/material-categories.ts`.

- **Wall Panels:** Bamboo Charcoal Panels, WPC Fluted Panels, PVC Fluted Panels, Flexible Soft Stone Panels, PU Stone Panels, UV Marble Sheets, Acrylic Sheets.
- **Ceiling Panels:** Aluminium Honey Comb Panels, PVC Ceiling Panels, Sofit Panels.
- **Flooring:** SPC Flooring, Aluminium Skirting.
- **Accessories:** Aluminium Alloy Decorative Strings, Honey Comb Aluminium Channels, Fasteners.

Retained collections keep their existing URLs and IDs: `louvers` now represents PVC Fluted Panels and `wpc-louvers` represents WPC Fluted Panels. The seven new collections use neutral placeholders until real photos are uploaded.

Products display a product ID (for example `BC-001`), image ID (`BC-IMG-001`), title, rate and unit. Search is case-insensitive, matches product IDs or names, and stays within the current category. Switching categories clears the search. Rate sorting places unpriced products last. The category price-list download includes only that category; the main catalogue export includes all records and their IDs.

Prices remain unset until supplied; the product cards show **To be confirmed**, not fabricated sample quotations. Placeholder photographs are supplied by `assets/images/product-placeholder.svg`. After signing in, **Add product** uses the current category, and its product/image IDs are editable. A placeholder can be saved without uploading a photo, then replaced later through the picture field. Product IDs are globally unique, case-insensitive, and normalized to uppercase. Image IDs are reference labels; replacing a photo does not silently change its image ID. IDs support letters, numbers, dots, underscores and dashes.

The admin editor's **Material category** selector can assign a product to another category. **Material overview** retains the overview-editing workflow. Products load exclusively from Supabase, including the initially seeded placeholders; deleted products are not regenerated on reload.

## Asset copies

`angular/assets/images/` is an independent copy of all 59 original images with readable names such as `bamboo-charcoal-panels.jpg`, `architectural-dining-room.jpg` and `humpton-decor-favicon.png`. `asset-map.json` records every original filename and its renamed copy. SHA-256 tests verify that all copies preserve the original bytes. The exact old logo is also stored locally as `humpton-decor-logo.svg`, so branding does not depend on Framer's asset server.

All five original hero photos have been replaced with new 2560px-wide interior photographs from Unsplash, stored locally for reliable loading. These are photographs, not AI-generated images. Existing product imagery and original asset copies are unchanged. Sources are covered by the [Unsplash license](https://unsplash.com/license):

| Local file | Source |
| --- | --- |
| `hero-designer-interior-wide.jpg` | https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea |
| `hero-contemporary-interior-wide.jpg` | https://images.unsplash.com/photo-1600210491892-03d54c0aaf87 |
| `hero-living-room-wide.jpg` | https://images.unsplash.com/photo-1600210492486-724fe5c67fb0 |
| `hero-open-plan-interior-wide.jpg` | https://images.unsplash.com/photo-1600607687920-4e2a09cf159d |
| `hero-modern-interior-wide.jpg` | https://images.unsplash.com/photo-1600607687939-ce8a6c25118c |

Product-name and price edits update the visual material gallery and downloadable CSV. The original lookbook artwork has embedded text and is intentionally preserved; product edits do not rewrite that text into those images.

## Supabase setup

Supabase supplies Auth, PostgreSQL and image storage; the Angular frontend remains static with no application server or checkout. Email/password sign-in and approved admin membership are required to publish shared changes.

1. For a new Supabase project, run `supabase/setup.sql`, then `supabase/category-products.sql`, then `supabase/final-catalogue.sql` in the SQL editor. For the already configured project with category products, run **only `supabase/final-catalogue.sql`** before deploying this frontend. The first two scripts are historical setup migrations and must not be rerun after deleting products.
2. In Supabase Authentication, create/invite the administrator with a real email and password. Disable public signups. Set the Site URL to `https://humptondecor.com` and configure redirect URLs for invitation/password recovery as needed.
3. Copy the user's UUID from Authentication. In the SQL editor run `insert into public.site_admins (user_id) values ('YOUR-ADMIN-USER-UUID');`. Only trusted dashboard access can grant admin membership; website users cannot grant themselves this role.
4. Edit `public/site-config.json` inside `angular/`: set `supabaseUrl` to the project's HTTPS URL and `supabasePublishableKey` to its public publishable (or legacy anon) key. These are the only configuration fields. Never place a service-role/secret key in this file, repository or browser.
5. Rebuild and deploy. Use **Admin login** in the footer. Approved admins can publish products and prices immediately; visitors see those changes on their next load without rebuilding the site.

Database row-level security enforces write permissions even if someone bypasses the UI. Storage enforces approved admin uploads, file types and size limits. Only public image URLs are stored in shared products. Replaced/deleted images are retained in storage to avoid breaking other references; periodically remove unused files in the Supabase dashboard.

The final migration is transactional and records its completion, so rerunning it does not recreate deleted items. It snapshots the existing catalogue in the private `catalogue_archive.products_before_final_catalogue` table before removing superseded collections from the active catalogue. Retained collections preserve product UUIDs, codes, image IDs, photos, rates, units and custom item titles; only default item titles and group names are renamed. WPC Panels, Seamless Boards, LED Skirt Aluminum, LED Strips, Exterior Cladding Materials and Vanity Mirror are retired. Seven new collections receive 20 placeholders each. Existing deleted items in retained collections stay deleted. The archive is inaccessible to anonymous and authenticated website users.

If the final migration was already applied with the singular category name, rerun the updated `supabase/final-catalogue.sql` to rename it to **Wall Panels** without reseeding products.

Quotation currency is INR, matching the existing Indian contact. Confirm your intended units, taxes and prices before publishing. If an existing Supabase database contains the old hashed asset paths, the frontend maps them to the renamed files when loading products.

## Deploy at humptondecor.com

In repository **Settings > Pages**, select **GitHub Actions** as the source. The root `.github/workflows/deploy.yml` builds from `angular/` on pushes to `main`/`master` or manual dispatch and deploys only the Angular browser output. A copy of the existing CNAME is included. Existing root HTML files are not overwritten in source control; Pages serves the generated artifact after deployment. The deployed runtime configuration must point to your configured Supabase project.

For another static host, upload the contents of `angular/dist/humpton-decor/browser`, not the source folder. Angular hash routing makes `/#/catalogue` and all category pages work on GitHub Pages without rewrite rules, including direct links and refreshes. The base URL is `/` for the custom domain. No server-side rendering is required.

## Verification boundaries

Cart tests verify multi-category selection, quantities, browser persistence, individual and combined WhatsApp drafts, current product details, deleted-product exclusion and visible final actions at 1440px, 390px and 320px in both restored themes. Tests inspect draft URLs without sending WhatsApp messages.

Tests use mocked Supabase configuration, Auth, database and storage requests; they cannot modify the real project. They cover all 15 collection routes, the exact four groups and collection names, SQL/metadata consistency, 20 unique placeholders per collection, scoped ID search, category CRUD/photo replacement, ID/rate persistence, duplicate rejection, deletion persistence, ignored browser catalogue data and scoped CSV export. Cloud checks cover missing configuration, invalid credentials, denied admin membership, failed writes and separate-visitor visibility, alongside carousel, overview, keyboard, theme, reader and asset-integrity checks. Category screenshots cover 1440px, 390px and 320px in both themes. Home/catalogue screenshots cover desktop/mobile, and every hero slide is also checked at 320px. Live Supabase migrations, write policies and cross-device publication must be verified against your project; local tests do not apply SQL or deploy the site.