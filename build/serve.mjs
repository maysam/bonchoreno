#!/usr/bin/env node
// Local preview of landing/dist, with the same /i/{token} rewrite as nginx.conf. Not for production.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, extname, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const distDirectory = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
const siteConfig = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "site.config.json"), "utf8"));
const basePath = new URL(siteConfig.siteUrl).pathname.replace(/\/+$/, "");
const port = Number(process.env.PORT || 4321);
const contentTypes = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".avif": "image/avif", ".ico": "image/x-icon", ".xml": "application/xml", ".txt": "text/plain" };

createServer(async (request, response) => {
  let urlPath = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  if (basePath && urlPath.startsWith(basePath)) urlPath = urlPath.slice(basePath.length) || "/";
  if (/^\/i\/[A-Za-z0-9_-]+\/?$/.test(urlPath)) urlPath = "/i/index.html";
  let filePath = normalize(join(distDirectory, urlPath));
  if (!filePath.startsWith(distDirectory)) { response.writeHead(403).end(); return; }
  try {
    if ((await stat(filePath)).isDirectory()) filePath = join(filePath, "index.html");
    const body = await readFile(filePath);
    const type = urlPath.startsWith("/.well-known/apple-app-site-association") ? "application/json" : contentTypes[extname(filePath)] || "application/octet-stream";
    response.writeHead(200, { "Content-Type": type, "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; form-action 'self' https://api.bonchoreno.com; base-uri 'none'; object-src 'none'" }).end(body);
  } catch {
    response.writeHead(404, { "Content-Type": "text/html; charset=utf-8" }).end(await readFile(join(distDirectory, "404.html")).catch(() => "Not found"));
  }
}).listen(port, () => console.log(`Preview on http://localhost:${port}${basePath}/`));
