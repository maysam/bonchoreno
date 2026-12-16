// Invitation page: on Android, offer an intent link that opens the app with the token.
// The token never leaves this page except into the app. The page sends no referrer.
const openButton = document.getElementById("open-app");
// nginx serves this page at /i/{token}. GitHub Pages can't rewrite, so its 404 page
// forwards /i/{token} to /i/#{token} (the part after # never reaches a server).
const tokenPattern = /^[A-Za-z0-9_-]{6,128}$/;
const basePath = document.documentElement.dataset.base || "";
const sitePath = window.location.pathname.startsWith(basePath) ? window.location.pathname.slice(basePath.length) : window.location.pathname;
const pathMatch = sitePath.match(/^\/i\/([A-Za-z0-9_-]{6,128})\/?$/);
const hashToken = window.location.hash.slice(1);
const tokenMatch = pathMatch || (tokenPattern.test(hashToken) ? [null, hashToken] : null);
if (openButton && tokenMatch) {
  const token = tokenMatch[1];
  const androidPackage = "com.aralel.bonchoreno";
  if (/Android/i.test(navigator.userAgent)) {
    openButton.href = `intent://${window.location.host}${basePath}/i/${token}#Intent;scheme=https;package=${androidPackage};end`;
  } else {
    // iOS and others: universal links open the app when it is installed.
    openButton.href = `${basePath}/i/${token}`;
  }
} else if (openButton) {
  openButton.hidden = true;
}
