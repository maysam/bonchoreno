// Chore rotation calculator: who does a chore on which date, with away dates.
import { roundRobin, datesEvery, todayIso, isValidIsoDate, encodeState, decodeState, formatDate, formatNumber } from "./rotation-core.js";
import { element, uniqueId, textListEditor, copyCurrentLink, announce } from "./tool-ui.js";

const languageCode = ["fa", "de"].includes(document.documentElement.lang) ? document.documentElement.lang : "en";
const strings = {
  fa: {
    people: "افراد، به ترتیب نوبت", person: "نفر", addPerson: "افزودن نفر", remove: "حذف", moveUp: "بالا", moveDown: "پایین",
    chore: "کار", chorePlaceholder: "نظافت حمام", schedule: "برنامه", firstDate: "اولین تاریخ", every: "تکرار هر", days: "روز", weeks: "هفته",
    count: "تعداد تاریخ‌ها", away: "تاریخ‌های غیبت", awayHint: "هر کس در یک تاریخ نباشد رد می‌شود و بعداً جبران نمی‌کند.", addAway: "افزودن غیبت",
    who: "چه کسی", from: "از", to: "تا", result: "چرخش نوبت", date: "تاریخ", reasonColumn: "چرا",
    nextInTurn: (previous) => previous ? `نوبت بعدی. دفعه‌ی قبل ${previous} انجام داد.` : "اولین نوبت.",
    skippedAway: (names, until) => `${names} ${names.includes(" و ") ? "نیستند" : "نیست"}${until ? ` تا ${until}` : ""}، پس نوبت جلو می‌رود.`,
    everyoneAway: "همه نیستند. کسی تعیین نشده.", totals: "تعداد نوبت هر نفر",
    copyLink: "کپی پیوند این برنامه", print: "چاپ", linkCopied: "پیوند کپی شد. هر کس آن را داشته باشد این برنامه را می‌بیند.", linkCopyFailed: "کپی نشد. نشانی را از مرورگر کپی کنید.",
    and: "و", nobody: "هیچ‌کس", needPeople: "دست‌کم یک نفر اضافه کنید.", defaultPeople: ["آنا", "بن"], defaultChore: "نظافت حمام",
  },
  en: {
    people: "People, in turn order", person: "Person", addPerson: "Add person", remove: "Remove", moveUp: "Move up", moveDown: "Move down",
    chore: "Chore", chorePlaceholder: "Clean the bathroom", schedule: "Schedule", firstDate: "First date", every: "Repeat every", days: "days", weeks: "weeks",
    count: "Number of dates", away: "Away dates", awayHint: "Whoever is away on a date is skipped. They don't catch up later.", addAway: "Add away dates",
    who: "Who", from: "From", to: "To", result: "Rotation", date: "Date", reasonColumn: "Why",
    nextInTurn: (previous) => previous ? `Next in turn. ${previous} did it last time.` : "First turn.",
    skippedAway: (names, until) => `${names} ${names.includes(" and ") ? "are" : "is"} away${until ? ` until ${until}` : ""}, so the turn passes on.`,
    everyoneAway: "Everyone is away. Nobody is assigned.", totals: "Turns per person",
    copyLink: "Copy link to this plan", print: "Print", linkCopied: "Link copied. Anyone with it sees this plan.", linkCopyFailed: "Couldn't copy. Copy the address from your browser instead.",
    and: "and", nobody: "Nobody", needPeople: "Add at least one person.", defaultPeople: ["Ana", "Ben"], defaultChore: "Clean the bathroom",
  },
  de: {
    people: "Personen, in Reihenfolge", person: "Person", addPerson: "Person hinzufügen", remove: "Entfernen", moveUp: "Nach oben", moveDown: "Nach unten",
    chore: "Aufgabe", chorePlaceholder: "Bad putzen", schedule: "Zeitplan", firstDate: "Erstes Datum", every: "Wiederholen alle", days: "Tage", weeks: "Wochen",
    count: "Anzahl Termine", away: "Abwesenheiten", awayHint: "Wer an einem Termin weg ist, wird übersprungen und muss nichts nachholen.", addAway: "Abwesenheit hinzufügen",
    who: "Wer", from: "Von", to: "Bis", result: "Reihum-Plan", date: "Datum", reasonColumn: "Warum",
    nextInTurn: (previous) => previous ? `Der Reihe nach. Zuletzt war ${previous} dran.` : "Erster Durchgang.",
    skippedAway: (names, until) => `${names} ${names.includes(" und ") ? "sind" : "ist"}${until ? ` bis ${until}` : ""} weg, deshalb geht es weiter.`,
    everyoneAway: "Alle sind weg. Niemand ist eingeteilt.", totals: "Termine pro Person",
    copyLink: "Link zu diesem Plan kopieren", print: "Drucken", linkCopied: "Link kopiert. Wer ihn hat, sieht diesen Plan.", linkCopyFailed: "Kopieren ging nicht. Kopiere die Adresse aus dem Browser.",
    and: "und", nobody: "Niemand", needPeople: "Mindestens eine Person eintragen.", defaultPeople: ["Ana", "Ben"], defaultChore: "Bad putzen",
  },
}[languageCode];

const maximumPeople = 12;
const maximumDates = 104;
const root = document.getElementById("rotation-tool");

function defaultState() {
  return { chore: strings.defaultChore, people: [...strings.defaultPeople], first: todayIso(), interval: 1, unit: "w", count: 8, away: [] };
}

function sanitizeState(candidate) {
  const state = defaultState();
  if (!candidate || typeof candidate !== "object") return state;
  if (typeof candidate.chore === "string") state.chore = candidate.chore.slice(0, 60);
  if (Array.isArray(candidate.people) && candidate.people.length) state.people = candidate.people.slice(0, maximumPeople).map((name) => String(name).slice(0, 40));
  if (isValidIsoDate(candidate.first)) state.first = candidate.first;
  if (Number.isInteger(candidate.interval) && candidate.interval >= 1 && candidate.interval <= 365) state.interval = candidate.interval;
  if (candidate.unit === "d" || candidate.unit === "w") state.unit = candidate.unit;
  if (Number.isInteger(candidate.count) && candidate.count >= 1 && candidate.count <= maximumDates) state.count = candidate.count;
  if (Array.isArray(candidate.away)) {
    state.away = candidate.away
      .filter((entry) => Array.isArray(entry) && Number.isInteger(entry[0]) && isValidIsoDate(entry[1]) && isValidIsoDate(entry[2]))
      .slice(0, 30);
  }
  return state;
}

let state = sanitizeState(decodeState(window.location.hash.slice(1)));

function saveState() {
  history.replaceState(null, "", `#${encodeState(state)}`);
}

function displayName(index) {
  const name = (state.people[index] || "").trim();
  return name || `${strings.person} ${index + 1}`;
}

function joinNames(names) {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(languageCode === "fa" ? "، " : ", ")} ${strings.and} ${names[names.length - 1]}`;
}

// ---------- Form ----------

const outputNode = element("div", { class: "tool-output", "aria-live": "polite" });
const statusNode = element("p", { class: "tool-status", role: "status" });

function numberField(labelText, value, attributes, onValue) {
  const inputId = uniqueId("field");
  return element("div", { class: "field" }, [
    element("label", { for: inputId, text: labelText }),
    element("input", { id: inputId, type: "number", inputmode: "numeric", value, ...attributes,
      oninput: (event) => { const parsed = Number.parseInt(event.target.value, 10); if (Number.isInteger(parsed)) onValue(parsed); } }),
  ]);
}

function dateField(labelText, value, onValue) {
  const inputId = uniqueId("field");
  return element("div", { class: "field" }, [
    element("label", { for: inputId, text: labelText }),
    element("input", { id: inputId, type: "date", value, required: true, oninput: (event) => { if (isValidIsoDate(event.target.value)) onValue(event.target.value); } }),
  ]);
}

const awayListNode = element("ul", { class: "repeat-list" });

function renderAwayList() {
  awayListNode.replaceChildren();
  state.away.forEach((entry, entryIndex) => {
    const selectId = uniqueId("away-who");
    const select = element("select", { id: selectId, onchange: (event) => { entry[0] = Number(event.target.value); update(); } },
      state.people.map((_, personIndex) => element("option", { value: personIndex, selected: personIndex === entry[0], text: displayName(personIndex) })));
    awayListNode.append(element("li", {}, [
      element("div", { class: "field-row" }, [
        element("div", { class: "field" }, [element("label", { for: selectId, text: strings.who }), select]),
        dateField(strings.from, entry[1], (value) => { entry[1] = value; update(); }),
        dateField(strings.to, entry[2], (value) => { entry[2] = value; update(); }),
        element("button", { type: "button", class: "icon-button", "aria-label": `${strings.remove}: ${strings.away} ${entryIndex + 1}`, text: "✕",
          onclick: () => { state.away.splice(entryIndex, 1); renderAwayList(); update(); } }),
      ]),
    ]));
  });
}

const peopleEditor = textListEditor({
  items: state.people, label: strings.person, addLabel: strings.addPerson, removeLabel: strings.remove, upLabel: strings.moveUp, downLabel: strings.moveDown,
  placeholder: strings.person, maximum: maximumPeople,
  onChange: (values) => {
    state.people = values;
    state.away = state.away.filter((entry) => entry[0] < values.length);
    renderAwayList();
    update();
  },
});

const choreInputId = uniqueId("chore");
const unitSelectId = uniqueId("unit");
const form = element("form", { class: "no-print", onsubmit: (event) => event.preventDefault() }, [
  element("fieldset", {}, [
    element("legend", { text: strings.chore }),
    element("div", { class: "field" }, [
      element("label", { for: choreInputId, class: "visually-hidden", text: strings.chore }),
      element("input", { id: choreInputId, type: "text", value: state.chore, maxlength: 60, placeholder: strings.chorePlaceholder, oninput: (event) => { state.chore = event.target.value; update(); } }),
    ]),
  ]),
  element("fieldset", {}, [element("legend", { text: strings.people }), peopleEditor.node]),
  element("fieldset", {}, [
    element("legend", { text: strings.schedule }),
    element("div", { class: "field-row" }, [
      dateField(strings.firstDate, state.first, (value) => { state.first = value; update(); }),
      numberField(strings.every, state.interval, { min: 1, max: 365 }, (value) => { state.interval = Math.min(365, Math.max(1, value)); update(); }),
      element("div", { class: "field" }, [
        element("label", { for: unitSelectId, class: "visually-hidden", text: strings.every }),
        element("select", { id: unitSelectId, onchange: (event) => { state.unit = event.target.value; update(); } }, [
          element("option", { value: "d", selected: state.unit === "d", text: strings.days }),
          element("option", { value: "w", selected: state.unit === "w", text: strings.weeks }),
        ]),
      ]),
      numberField(strings.count, state.count, { min: 1, max: maximumDates }, (value) => { state.count = Math.min(maximumDates, Math.max(1, value)); update(); }),
    ]),
  ]),
  element("fieldset", {}, [
    element("legend", { text: strings.away }),
    element("p", { class: "field-hint", text: strings.awayHint }),
    awayListNode,
    element("button", { type: "button", class: "button-quiet button-small", text: `+ ${strings.addAway}`,
      onclick: () => { state.away.push([0, state.first, state.first]); renderAwayList(); update(); } }),
  ]),
]);

const actions = element("div", { class: "tool-actions no-print" }, [
  element("button", { type: "button", text: strings.copyLink, onclick: () => copyCurrentLink(statusNode, strings) }),
  element("button", { type: "button", class: "button-quiet", text: strings.print, onclick: () => window.print() }),
  statusNode,
]);

// ---------- Result ----------

function renderResult() {
  const order = state.people.map((_, index) => String(index));
  if (!order.length) {
    outputNode.replaceChildren(element("p", { text: strings.needPeople }));
    return;
  }
  const intervalDays = state.unit === "w" ? state.interval * 7 : state.interval;
  const dates = datesEvery(state.first, intervalDays, state.count);
  const absences = state.away.map(([personIndex, from, to]) => ({ member: String(personIndex), from, to }));
  const assignments = roundRobin(order, dates, absences);
  const turnCounts = new Map(order.map((member) => [member, 0]));
  let previousMember = null;

  const rows = assignments.map((assignment) => {
    let whoText;
    let reasonText;
    if (assignment.member === null) {
      whoText = strings.nobody;
      reasonText = strings.everyoneAway;
    } else {
      turnCounts.set(assignment.member, turnCounts.get(assignment.member) + 1);
      whoText = displayName(Number(assignment.member));
      if (assignment.reason === "skipped_away") {
        const skippedNames = assignment.skipped.map((member) => displayName(Number(member)));
        const awayUntil = absences
          .filter((absence) => assignment.skipped.includes(absence.member) && absence.from <= assignment.due && assignment.due <= absence.to)
          .map((absence) => absence.to).sort().pop();
        reasonText = strings.skippedAway(joinNames(skippedNames), awayUntil ? formatDate(awayUntil, languageCode, { day: "numeric", month: "long" }) : "");
      } else {
        reasonText = strings.nextInTurn(previousMember === null || previousMember === assignment.member ? "" : displayName(Number(previousMember)));
      }
      previousMember = assignment.member;
    }
    return element("tr", {}, [
      element("td", { text: formatDate(assignment.due, languageCode, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) }),
      element("td", {}, [element("strong", { text: whoText })]),
      element("td", { class: "reason", text: reasonText }),
    ]);
  });

  const title = state.chore.trim() || strings.result;
  outputNode.replaceChildren(
    element("h2", { text: title }),
    element("div", { class: "table-scroll" }, [
      element("table", {}, [
        element("thead", {}, [element("tr", {}, [
          element("th", { scope: "col", text: strings.date }),
          element("th", { scope: "col", text: strings.who }),
          element("th", { scope: "col", text: strings.reasonColumn }),
        ])]),
        element("tbody", {}, rows),
      ]),
    ]),
    element("h3", { text: strings.totals }),
    element("ul", { class: "check-list" }, order.map((member) => element("li", { text: `${displayName(Number(member))}: ${formatNumber(turnCounts.get(member), languageCode)}` }))),
  );
}

let updateTimer = 0;
function update() {
  window.clearTimeout(updateTimer);
  updateTimer = window.setTimeout(() => { saveState(); renderResult(); }, 120);
}

renderAwayList();
root.replaceChildren(form, actions, outputNode);
renderResult();
announce(statusNode, "");
