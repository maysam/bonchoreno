#!/usr/bin/env node
// Builds the static website: wraps every page in landing/pages with the shared
// header, footer and metadata, copies landing/static, writes sitemap.xml and
// checks titles, descriptions, internal links and page weight.
// No dependencies: Node 18 or later.

import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync, copyFileSync, existsSync } from "node:fs";
import { join, dirname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const landingDirectory = join(dirname(fileURLToPath(import.meta.url)), "..");
const pagesDirectory = join(landingDirectory, "pages");
const staticDirectory = join(landingDirectory, "static");
const partialsDirectory = join(landingDirectory, "build", "partials");
const outputDirectory = join(landingDirectory, process.env.OUT_DIR || "dist");
const siteConfig = JSON.parse(readFileSync(join(landingDirectory, "build", "site.config.json"), "utf8"));

// A site served under a subpath (GitHub project pages: https://user.github.io/repo) needs
// every root link prefixed. Pages are written with "/" links; the prefix is added on output.
const basePath = new URL(siteConfig.siteUrl).pathname.replace(/\/+$/, "");
function applyBasePath(text) {
  if (!basePath) return text;
  return text.replace(/(\s(?:href|src|srcset|action)=")\/(?!\/)/g, `$1${basePath}/`);
}

// Farsi is the default language and lives at the root. English is /en/, German is /de/.
const languages = {
  fa: { home: "/", locale: "fa", ogLocale: "fa_IR", direction: "rtl", name: "فارسی", skip: "پرش به محتوا", breadcrumb: "مسیر صفحه" },
  en: { home: "/en/", locale: "en", ogLocale: "en_US", direction: "ltr", name: "English", skip: "Skip to content", breadcrumb: "Breadcrumb" },
  de: { home: "/de/", locale: "de", ogLocale: "de_DE", direction: "ltr", name: "Deutsch", skip: "Zum Inhalt springen", breadcrumb: "Brotkrümelnavigation" },
};
const defaultLanguage = "fa";
function languageOfPath(urlPath) {
  if (urlPath.startsWith("/en/")) return "en";
  if (urlPath.startsWith("/de/")) return "de";
  return "fa";
}
function pathWithoutLanguage(urlPath) {
  return urlPath.replace(/^\/(?:en|de)\//, "/");
}

const firstLoadBudgetBytes = 100 * 1024;
const toolScriptBudgetBytes = 30 * 1024;
const buildErrors = [];
const buildWarnings = new Set();

function listFilesRecursively(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory).flatMap((entryName) => {
    const entryPath = join(directory, entryName);
    if (entryName === ".DS_Store") return [];
    return statSync(entryPath).isDirectory() ? listFilesRecursively(entryPath) : [entryPath];
  });
}

function escapeHtml(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function stripTags(html) {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function readPartial(partialName, languageCode) {
  return readFileSync(join(partialsDirectory, `${partialName}.${languageCode}.html`), "utf8");
}

// ---------- Read pages ------------------------------------------------------

const pageSourceFiles = listFilesRecursively(pagesDirectory).filter((filePath) => filePath.endsWith(".html"));

const pages = pageSourceFiles.map((sourcePath) => {
  const relativeSourcePath = relative(pagesDirectory, sourcePath).split(sep).join("/");
  const sourceText = readFileSync(sourcePath, "utf8");
  const frontMatterMatch = sourceText.match(/^<!--\s*(\{[\s\S]*?\})\s*-->\s*/);
  if (!frontMatterMatch) throw new Error(`${relativeSourcePath}: missing front matter comment`);
  const pageMeta = JSON.parse(frontMatterMatch[1]);
  const urlPath = "/" + relativeSourcePath.replace(/index\.html$/, "");
  const languageCode = languageOfPath(urlPath);
  const translationKey = pageMeta.key || pathWithoutLanguage(urlPath);
  return { sourcePath: relativeSourcePath, urlPath, languageCode, translationKey, meta: pageMeta, body: sourceText.slice(frontMatterMatch[0].length) };
});

const pagesByUrl = new Map(pages.map((page) => [page.urlPath, page]));

// Pages with the same translation key are translations of each other.
const translationGroups = new Map();
for (const page of pages) {
  if (!translationGroups.has(page.translationKey)) translationGroups.set(page.translationKey, {});
  translationGroups.get(page.translationKey)[page.languageCode] = page;
}
function translationsOf(page) {
  return translationGroups.get(page.translationKey) || {};
}

// ---------- Shared fragments --------------------------------------------------

const storeLabels = {
  fa: { soon: "به‌زودی", play: "Google Play", appStore: "App Store", getOn: "دریافت از", download: "دریافت از", comingTo: "به‌زودی در" },
  en: { soon: "Coming soon", play: "Google Play", appStore: "App Store", getOn: "Get it on", download: "Download on the", comingTo: "Coming to" },
  de: { soon: "Bald verfügbar", play: "Google Play", appStore: "App Store", getOn: "Jetzt bei", download: "Laden im", comingTo: "Bald bei" },
};

function renderStoreButtons(languageCode) {
  const labels = storeLabels[languageCode];
  const storeEntries = [
    { name: labels.play, url: siteConfig.googlePlayUrl, icon: "play" },
    { name: labels.appStore, url: siteConfig.appStoreUrl, icon: "apple" },
  ];
  const buttons = storeEntries.map((storeEntry) => {
    const iconMarkup = `<svg class="store-icon" aria-hidden="true" width="20" height="20"><use href="/assets/icons.svg#${storeEntry.icon}"></use></svg>`;
    if (siteConfig.released && storeEntry.url) {
      const prefix = storeEntry.icon === "play" ? labels.getOn : labels.download;
      return `<a class="store-button" href="${escapeHtml(storeEntry.url)}">${iconMarkup}<span><small>${prefix}</small>${storeEntry.name}</span></a>`;
    }
    return `<span class="store-button is-soon" aria-disabled="true">${iconMarkup}<span><small>${labels.comingTo}</small>${storeEntry.name}</span></span>`;
  });
  return `<div class="store-buttons">${buttons.join("")}</div>`;
}

function renderLaunchNewsForm(languageCode) {
  if (siteConfig.released) return "";
  return readPartial("launch-news", languageCode);
}

function renderTodayScreenshot(languageCode) {
  // Only real screenshots. The figure appears once the files exist.
  const screenshotBase = `assets/screenshots/today-${languageCode}`;
  const avifPath = join(staticDirectory, `${screenshotBase}.avif`);
  const pngPath = join(staticDirectory, `${screenshotBase}.png`);
  if (!existsSync(avifPath) || !existsSync(pngPath)) {
    buildWarnings.add(`Home (${languageCode}): no real Today screenshot at static/${screenshotBase}.avif and .png, so it is left out`);
    return "";
  }
  const altText = { fa: "صفحه‌ی امروز در BonChoreNo", de: "Der Heute-Bildschirm von BonChoreNo", en: "The Today screen in BonChoreNo" }[languageCode];
  return `<figure class="screenshot"><picture><source srcset="/${screenshotBase}.avif" type="image/avif"><img src="/${screenshotBase}.png" width="360" height="780" alt="${altText}" fetchpriority="high"></picture></figure>`;
}

function replaceTokens(html, languageCode) {
  const withFragments = html
    .replaceAll("<!-- stores -->", () => renderStoreButtons(languageCode))
    .replaceAll("<!-- launch-news -->", () => renderLaunchNewsForm(languageCode))
    .replaceAll("<!-- screenshot:today -->", () => renderTodayScreenshot(languageCode));
  return withFragments
    .replaceAll("{{supportEmail}}", siteConfig.supportEmail)
    .replaceAll("{{privacyEmail}}", siteConfig.privacyEmail)
    .replaceAll("{{siteUrl}}", siteConfig.siteUrl)
    .replaceAll("{{launchNewsEndpoint}}", siteConfig.launchNewsEndpoint)
    .replaceAll("{{androidPackage}}", siteConfig.androidPackage)
    .replaceAll("{{year}}", String(new Date().getFullYear()));
}

// ---------- Structured data ---------------------------------------------------

function breadcrumbTrail(page) {
  const homePath = languages[page.languageCode].home;
  const trail = [];
  const pathSegments = page.urlPath.slice(homePath.length).split("/").filter(Boolean);
  let ancestorPath = homePath;
  trail.push(pagesByUrl.get(homePath));
  for (const pathSegment of pathSegments) {
    ancestorPath += pathSegment + "/";
    const ancestorPage = pagesByUrl.get(ancestorPath);
    if (ancestorPage) trail.push(ancestorPage);
  }
  return trail.filter(Boolean);
}

function shortName(page) {
  return page.meta.short || page.meta.title;
}

function extractFaqEntries(html) {
  const faqEntries = [];
  const detailsPattern = /<details class="faq-item">\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g;
  for (const match of html.matchAll(detailsPattern)) {
    faqEntries.push({ question: stripTags(match[1]), answer: stripTags(match[2]) });
  }
  return faqEntries;
}

function buildStructuredData(page, renderedBody) {
  const absoluteUrl = siteConfig.siteUrl + page.urlPath;
  const graph = [];
  if (page.meta.app) {
    graph.push({
      "@type": "MobileApplication",
      name: siteConfig.siteName,
      operatingSystem: "Android, iOS",
      applicationCategory: "LifestyleApplication",
      description: page.meta.description,
      inLanguage: page.languageCode,
      url: absoluteUrl,
      offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
      publisher: { "@type": "Organization", name: "Aralel GmbH", url: "https://aralel.com" },
    });
  }
  const trail = breadcrumbTrail(page);
  if (trail.length > 1) {
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: trail.map((trailPage, position) => ({
        "@type": "ListItem",
        position: position + 1,
        name: shortName(trailPage),
        item: siteConfig.siteUrl + trailPage.urlPath,
      })),
    });
  }
  const faqEntries = extractFaqEntries(renderedBody);
  if (faqEntries.length) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: faqEntries.map((faqEntry) => ({
        "@type": "Question",
        name: faqEntry.question,
        acceptedAnswer: { "@type": "Answer", text: faqEntry.answer },
      })),
    });
  }
  if (!graph.length) return "";
  const jsonText = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
  return `<script type="application/ld+json">${jsonText}</script>`;
}

// ---------- Layout ------------------------------------------------------------

const stylesheetHash = createHash("sha256").update(readFileSync(join(staticDirectory, "styles.css"))).digest("hex").slice(0, 10);

function renderBreadcrumbNav(page) {
  const trail = breadcrumbTrail(page);
  if (trail.length < 2 || page.meta.hideBreadcrumb) return "";
  const label = languages[page.languageCode].breadcrumb;
  const items = trail.map((trailPage, position) =>
    position === trail.length - 1
      ? `<li><span aria-current="page">${escapeHtml(shortName(trailPage))}</span></li>`
      : `<li><a href="${trailPage.urlPath}">${escapeHtml(shortName(trailPage))}</a></li>`,
  );
  return `<nav class="breadcrumb wrap" aria-label="${label}"><ol>${items.join("")}</ol></nav>`;
}

function renderLanguageSwitch(page) {
  const translations = translationsOf(page);
  const links = Object.keys(languages)
    .filter((otherCode) => otherCode !== page.languageCode)
    .map((otherCode) => {
      const target = translations[otherCode] ? translations[otherCode].urlPath : languages[otherCode].home;
      return `<a class="language-switch" href="${target}" hreflang="${otherCode}" lang="${otherCode}">${languages[otherCode].name}</a>`;
    });
  return `<div class="language-switches">${links.join("")}</div>`;
}

function renderPage(page) {
  const { meta, languageCode, urlPath } = page;
  for (const match of page.body.matchAll(/TODO\(([^)]*)\)/g)) buildWarnings.add(`${page.urlPath}: TODO(${match[1]}) still open`);
  const renderedBody = replaceTokens(page.body, languageCode).replace(/<!--[\s\S]*?-->\s*/g, "");
  const fullTitle = meta.fullTitle || `${meta.title} · ${siteConfig.siteName}`;
  const absoluteUrl = siteConfig.siteUrl + urlPath;
  const headLines = [
    `<meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<title>${escapeHtml(fullTitle)}</title>`,
    `<meta name="description" content="${escapeHtml(meta.description)}">`,
    `<meta name="color-scheme" content="light dark">`,
    `<meta name="theme-color" content="#FAF7F2" media="(prefers-color-scheme: light)">`,
    `<meta name="theme-color" content="#141A19" media="(prefers-color-scheme: dark)">`,
  ];
  if (meta.noindex) {
    headLines.push(`<meta name="robots" content="noindex, nofollow">`);
  } else {
    headLines.push(`<link rel="canonical" href="${absoluteUrl}">`);
  }
  // Same policy as nginx.conf, as a meta tag for hosts that can't set headers (GitHub Pages).
  // frame-ancestors only works as a header, so it is left out here.
  headLines.push(`<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self' ${new URL(siteConfig.launchNewsEndpoint).origin}; base-uri 'none'; object-src 'none'">`);
  if (meta.noReferrer) headLines.push(`<meta name="referrer" content="no-referrer">`);
  const translations = translationsOf(page);
  if (!meta.noindex && Object.keys(translations).length > 1) {
    for (const [translationCode, translatedPage] of Object.entries(translations)) {
      headLines.push(`<link rel="alternate" hreflang="${translationCode}" href="${siteConfig.siteUrl}${translatedPage.urlPath}">`);
    }
    const defaultPage = translations[defaultLanguage] || translations.en || page;
    headLines.push(`<link rel="alternate" hreflang="x-default" href="${siteConfig.siteUrl}${defaultPage.urlPath}">`);
  }
  headLines.push(
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${siteConfig.siteName}">`,
    `<meta property="og:title" content="${escapeHtml(meta.ogTitle || meta.title)}">`,
    `<meta property="og:description" content="${escapeHtml(meta.description)}">`,
    `<meta property="og:url" content="${absoluteUrl}">`,
    `<meta property="og:locale" content="${languages[languageCode].ogLocale}">`,
    `<meta property="og:image" content="${siteConfig.siteUrl}/assets/og-${languageCode}.png">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<link rel="icon" href="/favicon.svg" type="image/svg+xml">`,
    `<link rel="icon" href="/favicon.ico" sizes="32x32">`,
    `<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">`,
    `<link rel="stylesheet" href="/styles.css?v=${stylesheetHash}">`,
  );
  for (const scriptPath of meta.scripts || []) {
    headLines.push(`<script type="module" src="${scriptPath}"></script>`);
  }
  const structuredData = meta.noindex ? "" : buildStructuredData(page, renderedBody);
  if (structuredData) headLines.push(structuredData);

  const skipLabel = languages[languageCode].skip;
  const header = replaceTokens(readPartial("header", languageCode), languageCode).replace("<!-- language-switch -->", renderLanguageSwitch(page));
  const footer = replaceTokens(readPartial("footer", languageCode), languageCode);

  return `<!doctype html>
<html lang="${languageCode}" dir="${languages[languageCode].direction}" data-base="${basePath}">
<head>
${headLines.join("\n")}
</head>
<body class="${escapeHtml(meta.bodyClass || "")}">
<a class="skip-link" href="#content">${skipLabel}</a>
${header}
${renderBreadcrumbNav(page)}
<main id="content" tabindex="-1">
${renderedBody.trim()}
</main>
${footer}
</body>
</html>
`;
}

// ---------- Write output ----------------------------------------------------

rmSync(outputDirectory, { recursive: true, force: true });
mkdirSync(outputDirectory, { recursive: true });

for (const staticPath of listFilesRecursively(staticDirectory)) {
  const targetPath = join(outputDirectory, relative(staticDirectory, staticPath));
  mkdirSync(dirname(targetPath), { recursive: true });
  copyFileSync(staticPath, targetPath);
}

const renderedPages = new Map();
for (const page of pages) {
  const html = renderPage(page);
  renderedPages.set(page.urlPath, html);
  const targetPath = join(outputDirectory, page.urlPath, "index.html");
  mkdirSync(dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, applyBasePath(html));
}

// 404 page is served by nginx from /404.html as well.
if (renderedPages.has("/404/")) writeFileSync(join(outputDirectory, "404.html"), applyBasePath(renderedPages.get("/404/")));

// ---------- Sitemap -----------------------------------------------------------

const indexablePages = pages.filter((page) => !page.meta.noindex).sort((first, second) => first.urlPath.localeCompare(second.urlPath));
const sitemapEntries = indexablePages.map((page) => {
  const translations = translationsOf(page);
  const alternateLinks = Object.keys(translations).length > 1
    ? Object.entries(translations).map(([translationCode, translatedPage]) => `\n    <xhtml:link rel="alternate" hreflang="${translationCode}" href="${siteConfig.siteUrl}${translatedPage.urlPath}"/>`).join("")
    : "";
  return `  <url>\n    <loc>${siteConfig.siteUrl}${page.urlPath}</loc>${alternateLinks}\n  </url>`;
});
writeFileSync(
  join(outputDirectory, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${sitemapEntries.join("\n")}\n</urlset>\n`,
);
writeFileSync(
  join(outputDirectory, "robots.txt"),
  `User-agent: *\nDisallow: ${basePath}/i/\n\nSitemap: ${siteConfig.siteUrl}/sitemap.xml\n`,
);

// ---------- Checks ------------------------------------------------------------

function checkUnique(fieldName) {
  const seen = new Map();
  for (const page of indexablePages) {
    const value = page.meta[fieldName];
    if (!value) buildErrors.push(`${page.sourcePath}: missing ${fieldName}`);
    else if (seen.has(value)) buildErrors.push(`${page.sourcePath}: same ${fieldName} as ${seen.get(value)}`);
    else seen.set(value, page.sourcePath);
  }
}
checkUnique("title");
checkUnique("description");

for (const page of pages) {
  if (page.meta.description && page.meta.description.length > 165) buildWarnings.add(`${page.sourcePath}: description is ${page.meta.description.length} characters`);
}

// Internal links must resolve to a page or a file.
for (const [urlPath, html] of renderedPages) {
  for (const match of html.matchAll(/\s(?:href|src|srcset)="(\/[^"#?]*)[^"]*"/g)) {
    const linkTarget = match[1];
    if (linkTarget.startsWith("//")) continue;
    const exists = pagesByUrl.has(linkTarget) || existsSync(join(outputDirectory, linkTarget)) && statSync(join(outputDirectory, linkTarget)).isFile();
    if (!exists) buildErrors.push(`${urlPath}: broken link ${linkTarget}`);
  }
  if (/<script(?![^>]*\b(?:src=|type="application\/ld\+json"))[^>]*>/.test(html)) buildErrors.push(`${urlPath}: inline script found, CSP forbids it`);
  if (/\sstyle="/.test(html)) buildErrors.push(`${urlPath}: inline style attribute found, CSP forbids it`);
}

// First load without images: HTML + CSS + the page's own scripts.
const stylesheetBytes = statSync(join(outputDirectory, "styles.css")).size;
for (const page of pages) {
  const htmlBytes = Buffer.byteLength(renderedPages.get(page.urlPath));
  const scriptBytes = (page.meta.scripts || []).reduce((total, scriptPath) => total + statSync(join(outputDirectory, scriptPath)).size, 0);
  const totalBytes = htmlBytes + stylesheetBytes + scriptBytes;
  if (totalBytes > firstLoadBudgetBytes) buildErrors.push(`${page.urlPath}: first load is ${totalBytes} bytes, budget ${firstLoadBudgetBytes}`);
}
for (const toolScriptPath of listFilesRecursively(join(outputDirectory, "tools")).filter((filePath) => filePath.endsWith(".js"))) {
  const scriptBytes = statSync(toolScriptPath).size;
  if (scriptBytes > toolScriptBudgetBytes) buildErrors.push(`${relative(outputDirectory, toolScriptPath)}: ${scriptBytes} bytes, budget ${toolScriptBudgetBytes}`);
}

for (const warning of buildWarnings) console.warn(`warning: ${warning}`);
if (buildErrors.length) {
  for (const error of buildErrors) console.error(`error: ${error}`);
  console.error(`\nBuild failed with ${buildErrors.length} error(s).`);
  process.exit(1);
}
console.log(`Built ${pages.length} pages into ${relative(process.cwd(), outputDirectory) || "."} (${indexablePages.length} in the sitemap, ${buildWarnings.size} warning(s)).`);
