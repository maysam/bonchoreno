// GitHub Pages has no rewrites: an invitation link /i/{token} lands on the 404 page.
// Forward it to the invitation page, moving the token after "#" so it is not sent to the server again.
const invitationMatch = window.location.pathname.match(/^\/i\/([A-Za-z0-9_-]{6,128})\/?$/);
if (invitationMatch) window.location.replace(`/i/#${invitationMatch[1]}`);
