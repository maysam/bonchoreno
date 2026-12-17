// Taking turns, the same rules as the app (product/algorithms/rotation.md).
// Pure functions: the same inputs give the same result everywhere.
// Tested against product/algorithms/vectors/rotation.json by landing/test/rotation.test.mjs.

export function isAway(member, isoDate, absences) {
  return absences.some((absence) => absence.member === member && absence.from <= isoDate && isoDate <= absence.to);
}

export function roundRobin(order, isoDates, absences) {
  let pointer = 0;
  const assignments = [];
  for (const isoDate of isoDates) {
    let chosenIndex = null;
    for (let step = 0; step < order.length; step += 1) {
      const candidateIndex = (pointer + step) % order.length;
      if (!isAway(order[candidateIndex], isoDate, absences)) {
        chosenIndex = candidateIndex;
        break;
      }
    }
    if (chosenIndex === null) {
      assignments.push({ due: isoDate, member: null, reason: "everyone_away", skipped: [] });
      continue;
    }
    const skippedCount = (chosenIndex - pointer + order.length) % order.length;
    const skipped = [];
    for (let offset = 0; offset < skippedCount; offset += 1) skipped.push(order[(pointer + offset) % order.length]);
    assignments.push({
      due: isoDate,
      member: order[chosenIndex],
      reason: skipped.length ? "skipped_away" : "next_in_turn",
      skipped,
    });
    pointer = (chosenIndex + 1) % order.length;
  }
  return assignments;
}

// ---------- Dates as ISO strings, calculated in UTC so time zones never shift a day ----------

export function parseIsoDate(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(isoDate, dayCount) {
  const date = parseIsoDate(isoDate);
  date.setUTCDate(date.getUTCDate() + dayCount);
  return toIsoDate(date);
}

export function datesEvery(firstIsoDate, intervalDays, count) {
  return Array.from({ length: count }, (_, index) => addDays(firstIsoDate, index * intervalDays));
}

export function weekdayOf(isoDate) {
  return parseIsoDate(isoDate).getUTCDay();
}

export function todayIso() {
  const now = new Date();
  return toIsoDate(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

export function isValidIsoDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && toIsoDate(parseIsoDate(value)) === value;
}

// ---------- Plan in the page link (after #, never sent to a server) ----------

export function encodeState(stateObject) {
  const bytes = new TextEncoder().encode(JSON.stringify(stateObject));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeState(encodedText) {
  try {
    const base64 = encodedText.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64 + "===".slice((base64.length + 3) % 4));
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

// Farsi uses the Gregorian calendar here, because the date inputs are Gregorian.
export function intlLocale(languageCode) {
  return languageCode === "fa" ? "fa-u-ca-gregory" : languageCode;
}

export function formatDate(isoDate, languageCode, options) {
  return new Intl.DateTimeFormat(intlLocale(languageCode), { timeZone: "UTC", ...options }).format(parseIsoDate(isoDate));
}

export function formatNumber(value, languageCode) {
  return new Intl.NumberFormat(intlLocale(languageCode)).format(value);
}
