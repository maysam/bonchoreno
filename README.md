# BonChoreNo website

The landing site specified in [product/specifications/website.md](../product/specifications/website.md). Static HTML, CSS and small vanilla JavaScript. No framework, no dependencies, no cookies, no third-party requests.

## Commands

Needs Node 18 or later.

```sh
npm run build     # writes dist/
npm test          # rotation code against test/vectors/rotation.json
OUT_DIR=docs npm run build   # write to another folder, for example docs/ for "deploy from a folder"
npm run serve     # build, then preview on http://localhost:4321 (with the /i/{token} rewrite)
```

## Languages

| Language | Where | Direction |
|---|---|---|
| Farsi (default) | `/` | right to left |
| English | `/en/` | left to right |
| German | `/de/` | left to right |

Page files live in `pages/` (Farsi), `pages/en/` and `pages/de/`. Pages in different languages are linked as translations when they have the same path, for example `pages/tools/chore-chart/` and `pages/en/tools/chore-chart/`. When the paths differ, give both pages the same `"key"` in the front matter (`pages/de/tools/putzplan/` uses `"key": "/tools/chore-chart/"`). From that the build creates the language switcher, `hreflang` links (`x-default` is Farsi) and the sitemap. A page missing in one language links to that language's home page.

Farsi notes: the layout uses logical CSS properties (`margin-inline-start` and so on), so it flips by itself. No letter-spacing on Farsi text (it breaks the joined letters). Dates in the tools use the Gregorian calendar (`fa-u-ca-gregory`) to match the date inputs, with Persian digits. Fonts stay system fonts: Vazirmatn is first in the stack and used only if installed.

To add a language: add it to `languages` in `build/build.mjs`, add partials `header`, `footer` and `launch-news` for it, a folder in `pages/`, store labels, strings in both tools, and `static/assets/og-xx.png`.

## Layout

```
landing/
  pages/            one file per URL: pages/tools/rotation/index.html → /tools/rotation/ (Farsi)
    en/  de/        English (/en/...) and German (/de/...) pages
    i/              invitation page, served for every /i/{token}
  build/
    build.mjs       adds header, footer, metadata, JSON-LD, sitemap.xml, robots.txt; runs the checks
    partials/       header, footer and launch-news form, per language
    site.config.json  site URL, emails, store links, release switch
    serve.mjs       local preview only
  static/           copied as is: styles.css, assets/, tools/js/, .well-known/, favicons
  test/             rotation tests, with a copy of the app's shared vectors in test/vectors/.
                    When ../product/ exists next to this folder, the test fails if the copy is out of date.
  Dockerfile, nginx.conf   production image for Coolify
```

### Page front matter

Every page starts with a JSON comment:

```html
<!--
{
  "title": "Chore app for couples",            unique, becomes "… · BonChoreNo" (or use fullTitle)
  "short": "Couples",                          breadcrumb name
  "description": "…",                          unique, at most about 160 characters
  "key": "/tools/chore-chart/",                only when the translation has a different path
  "scripts": ["/tools/js/chore-chart.js"],     module scripts, only for tools
  "app": true,                                 adds MobileApplication structured data
  "noindex": true, "noReferrer": true          for /i/ and 404
}
-->
```

Placeholders in pages and partials: `<!-- stores -->`, `<!-- launch-news -->`, `<!-- screenshot:today -->`, `{{supportEmail}}`, `{{privacyEmail}}`, `{{year}}`. HTML comments are removed from the output. `FAQPage` data is generated from `<details class="faq-item">` blocks, and `BreadcrumbList` from the URL.

### What the build checks

It fails on: duplicate or missing titles and descriptions, broken internal links, `alternate` pages that don't point back, inline scripts or `style=""` (the CSP forbids them), a first load over 100 KB without images, and a tool script over 30 KB. It warns about open `TODO(...)` notes and a missing Today screenshot.

## Before going live

| Item | Where |
|---|---|
| Real domain (now `bonchoreno.com`) | `build/site.config.json`, `nginx.conf` (form-action), `.well-known/apple-app-site-association` |
| Launch-news endpoint with confirmed opt-in on the API. The form posts `email`, `language` and the honeypot `website`; the endpoint must redirect back to the site | `launchNewsEndpoint` in `site.config.json` |
| Real Today screenshots, FA, EN and DE, 360×780 | `static/assets/screenshots/today-fa.avif` + `.png`, and the same for `en` and `de`. They appear on the home pages automatically, and the "Start in two minutes" card hides |
| Register number and VAT ID, legal check of imprint, privacy and terms | `pages/imprint/`, `pages/de/imprint/`, `pages/privacy/`, `pages/de/privacy/`, `pages/terms/` (marked `TODO(legal)`) |
| Google Play rule for web deletion requests | `pages/delete-account/` |
| Play App Signing SHA-256 fingerprint | `static/.well-known/assetlinks.json` |
| Apple Team ID | `static/.well-known/apple-app-site-association` |
| At release: `"released": true` and the store URLs. Buttons become links and the email form disappears | `build/site.config.json` |

## Deployment: GitHub Pages

This folder is its own repository. The workflow [.github/workflows/pages.yml](.github/workflows/pages.yml) runs the tests and the build on every push to `main`, then publishes `dist/`. No Jekyll: `.nojekyll` is included, so `.well-known/` is served.

1. Push the repository to GitHub.
2. Settings → Pages → Source: **GitHub Actions**.
3. Set `siteUrl` in `build/site.config.json` to where the site lives. A subpath works: with `https://maysam.github.io/bonchoreno`, the build prefixes every link with `/bonchoreno`. Pages are always written with plain `/` links.
4. Later, with a custom domain: set it in Settings → Pages, tick "Enforce HTTPS", and change `siteUrl` to the domain.

**Under a subpath, app links don't work.** Android and iOS read `/.well-known/` only at the root of the domain, so `/i/{token}` links open the web page instead of the app until the site has its own domain.

What GitHub Pages can't do, and what we do instead:

| nginx feature | On GitHub Pages |
|---|---|
| Content-Security-Policy header | Same policy as a `<meta>` tag in every page. `frame-ancestors` (clickjacking protection) is lost, since it works only as a header |
| HSTS, `X-Content-Type-Options`, `Permissions-Policy` headers | Not available. GitHub forces HTTPS once "Enforce HTTPS" is on |
| `/i/{token}` rewrite | The 404 page forwards `/i/{token}` to `/i/#{token}`. If the app is installed, App Links and universal links open it before the page loads. The first response has status 404 |
| `noindex` and `no-referrer` headers on `/i/` | The same as meta tags in the page |
| `apple-app-site-association` as `application/json` | Served without a JSON content type. Apple's CDN usually accepts this, but test it with a real iPhone before the iOS release |
| Server logs for counting visits | Not available. GitHub gives no visit numbers. Counting needs a self-hosted tool, or stay with Coolify |

## Deployment: Coolify

1. New resource → Dockerfile, base directory `landing/`.
2. Domain `bonchoreno.com` (and `www` redirect) in Coolify; Traefik terminates HTTPS.
3. The container serves static files only, so the site stays up when the API is down.

nginx sets the Content-Security-Policy, HSTS and other headers, rewrites `/i/{token}` to the invitation page with `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex`, and serves the `.well-known` files as JSON. Visits are counted from nginx logs (kept 14 days, as the privacy policy says).

## Pages in this version

Farsi and English: home, features (chores, rewards, shopping), for couples, families and roommates, free tools (chore chart generator, rotation calculator), cleaning checklist printable, two guides, privacy, terms, support, delete account, imprint. German: home, for couples, Putzplan-Generator, Impressum, Datenschutz. Language-neutral (Farsi, with a line in English and German): invitation, 404. The Farsi legal pages are translations and say that the German or English version prevails; they need a legal check.

Expenses and routines get pages only when they exist in the app (Phase 2).
