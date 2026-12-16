# Changelog

## 2026-12-16

### Fixed
- GitHub Actions: the workflow ran in a `landing/` folder that doesn't exist in this repository. It now builds from the repository root and publishes `dist/`.
- Tests no longer need `../product/`. They use a copy of the shared vectors in `test/vectors/rotation.json`, and check that the copy matches when `product/` is present.

### Added
- Subpath support: `siteUrl` may include a path (`https://maysam.github.io/bonchoreno`). The build adds the prefix to every link, and the preview server, `robots.txt`, the invitation page and the 404 forward follow it.
- GitHub Pages deployment: CSP as a meta tag, the 404 page forwards `/i/{token}` to `/i/#{token}`, and `.nojekyll`.
- First version of the website: 28 pages in English and German, chore chart generator, rotation calculator, build script with checks, nginx and Docker setup for Coolify. See README.md.
