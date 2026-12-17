# Changelog

## 2026-12-17

### Added
- Farsi, now the default language at `/`, right to left. English moved to `/en/`, German stays at `/de/`. 20 Farsi pages (everything English has), Farsi header, footer, launch-news form, social image, and Farsi strings in both tools (Gregorian dates, Persian digits).
- Language switcher with two links per page. Translations are matched by path or by a `"key"` in the front matter, and the build derives `hreflang` (`x-default` is Farsi) and the sitemap from that. The old `"alternate"` field is gone.
- `OUT_DIR` environment variable for the build output folder (default `dist`).

### Changed
- CSS uses logical properties, so the layout flips for right to left. Farsi text gets no letter-spacing and a taller line height.
- Mobile: tighter spacing, single-column cards, stacked store buttons and launch form, and larger tap targets. Fixed a grid column in the tool lists that made the chore chart page 443 px wide on a 375 px screen. Checked at 375 px and 320 px: no horizontal scrolling on 10 sampled pages.
- The invitation page and the 404 page are Farsi, with a line in English and German on the invitation page.

## 2026-12-16

### Fixed
- GitHub Actions: the workflow ran in a `landing/` folder that doesn't exist in this repository. It now builds from the repository root and publishes `dist/`.
- Tests no longer need `../product/`. They use a copy of the shared vectors in `test/vectors/rotation.json`, and check that the copy matches when `product/` is present.

### Added
- Subpath support: `siteUrl` may include a path (`https://maysam.github.io/bonchoreno`). The build adds the prefix to every link, and the preview server, `robots.txt`, the invitation page and the 404 forward follow it.
- GitHub Pages deployment: CSP as a meta tag, the 404 page forwards `/i/{token}` to `/i/#{token}`, and `.nojekyll`.
- First version of the website: 28 pages in English and German, chore chart generator, rotation calculator, build script with checks, nginx and Docker setup for Coolify. See README.md.
