// Chore chart generator: a printable weekly chart with turns filled in.
import { roundRobin, addDays, weekdayOf, todayIso, isValidIsoDate, encodeState, decodeState, formatDate, formatNumber } from "./rotation-core.js";
import { element, uniqueId, textListEditor, copyCurrentLink, announce } from "./tool-ui.js";

const languageCode = ["fa", "de"].includes(document.documentElement.lang) ? document.documentElement.lang : "en";
const strings = {
  fa: {
    people: "افراد", person: "نفر", addPerson: "افزودن نفر", remove: "حذف", moveUp: "بالا", moveDown: "پایین",
    chores: "کارها", chore: "کار", addChore: "افزودن کار", howOften: "هر چند وقت", everyDay: "هر روز",
    weekly: (weekdayName) => `هر ${weekdayName}`, options: "جدول", startDate: "هفته شروع می‌شود از", weeks: "تعداد هفته‌ها",
    chartTitle: "جدول کارها", weekOf: (dateText) => `هفته‌ی ${dateText}`, total: "تعداد کارهای هر نفر", choreColumn: "کار",
    copyLink: "کپی پیوند این جدول", print: "چاپ", linkCopied: "پیوند کپی شد. هر کس آن را داشته باشد این جدول را می‌بیند.", linkCopyFailed: "کپی نشد. نشانی را از مرورگر کپی کنید.",
    defaultPeople: ["آنا", "بن"], defaultChores: [["شستن ظرف‌ها", "d"], ["بیرون بردن زباله", "1"], ["لباس‌شویی", "3"], ["جاروبرقی", "6"], ["نظافت حمام", "6"]],
    choreCount: (count) => `${formatNumber(count, "fa")} کار`,
  },
  en: {
    people: "People", person: "Person", addPerson: "Add person", remove: "Remove", moveUp: "Move up", moveDown: "Move down",
    chores: "Chores", chore: "Chore", addChore: "Add chore", howOften: "How often", everyDay: "Every day",
    weekly: (weekdayName) => `Every ${weekdayName}`, options: "Chart", startDate: "Week starts on", weeks: "Number of weeks",
    chartTitle: "Chore chart", weekOf: (dateText) => `Week of ${dateText}`, total: "Chores per person", choreColumn: "Chore",
    copyLink: "Copy link to this chart", print: "Print", linkCopied: "Link copied. Anyone with it sees this chart.", linkCopyFailed: "Couldn't copy. Copy the address from your browser instead.",
    defaultPeople: ["Ana", "Ben"], defaultChores: [["Wash the dishes", "d"], ["Take out the bin", "1"], ["Laundry", "3"], ["Vacuum", "6"], ["Clean the bathroom", "6"]],
    choreCount: (count) => `${count} ${count === 1 ? "chore" : "chores"}`,
  },
  de: {
    people: "Personen", person: "Person", addPerson: "Person hinzufügen", remove: "Entfernen", moveUp: "Nach oben", moveDown: "Nach unten",
    chores: "Aufgaben", chore: "Aufgabe", addChore: "Aufgabe hinzufügen", howOften: "Wie oft", everyDay: "Jeden Tag",
    weekly: (weekdayName) => `Jeden ${weekdayName}`, options: "Plan", startDate: "Woche beginnt am", weeks: "Anzahl Wochen",
    chartTitle: "Putzplan", weekOf: (dateText) => `Woche ab ${dateText}`, total: "Aufgaben pro Person", choreColumn: "Aufgabe",
    copyLink: "Link zu diesem Plan kopieren", print: "Drucken", linkCopied: "Link kopiert. Wer ihn hat, sieht diesen Plan.", linkCopyFailed: "Kopieren ging nicht. Kopiere die Adresse aus dem Browser.",
    defaultPeople: ["Anna", "Ben"], defaultChores: [["Abwasch", "d"], ["Müll rausbringen", "1"], ["Wäsche", "3"], ["Staubsaugen", "6"], ["Bad putzen", "6"]],
    choreCount: (count) => `${count} ${count === 1 ? "Aufgabe" : "Aufgaben"}`,
  },
}[languageCode];

const maximumPeople = 12;
const maximumChores = 20;
const root = document.getElementById("chore-chart-tool");

// 2027-01-03 is a Sunday: weekday names from Intl, so they follow the language.
const weekdayNames = Array.from({ length: 7 }, (_, weekday) => formatDate(addDays("2027-01-03", weekday), languageCode, { weekday: "long" }));

function nextMonday() {
  const today = todayIso();
  return addDays(today, (8 - weekdayOf(today)) % 7);
}

function defaultState() {
  return { people: [...strings.defaultPeople], chores: strings.defaultChores.map(([name, frequency]) => [name, frequency]), start: nextMonday(), weeks: 1 };
}

function sanitizeState(candidate) {
  const state = defaultState();
  if (!candidate || typeof candidate !== "object") return state;
  if (Array.isArray(candidate.people) && candidate.people.length) state.people = candidate.people.slice(0, maximumPeople).map((name) => String(name).slice(0, 40));
  if (Array.isArray(candidate.chores) && candidate.chores.length) {
    const validChores = candidate.chores
      .filter((entry) => Array.isArray(entry) && typeof entry[0] === "string" && /^(d|[0-6])$/.test(entry[1]))
      .slice(0, maximumChores)
      .map(([name, frequency]) => [name.slice(0, 60), frequency]);
    if (validChores.length) state.chores = validChores;
  }
  if (isValidIsoDate(candidate.start)) state.start = candidate.start;
  if (Number.isInteger(candidate.weeks) && candidate.weeks >= 1 && candidate.weeks <= 4) state.weeks = candidate.weeks;
  return state;
}

let state = sanitizeState(decodeState(window.location.hash.slice(1)));

function displayName(index) {
  return (state.people[index] || "").trim() || `${strings.person} ${index + 1}`;
}

// ---------- Chore editor ----------

const choreListNode = element("ul", { class: "repeat-list chore-rows" });
const addChoreButton = element("button", { type: "button", class: "button-quiet button-small", text: `+ ${strings.addChore}`,
  onclick: () => { state.chores.push(["", "d"]); renderChoreList(state.chores.length - 1); update(); } });

function renderChoreList(focusIndex = -1) {
  choreListNode.replaceChildren();
  state.chores.forEach((chore, choreIndex) => {
    const nameId = uniqueId("chore");
    const frequencyId = uniqueId("frequency");
    const nameInput = element("input", { id: nameId, type: "text", value: chore[0], maxlength: 60, autocomplete: "off", placeholder: strings.chore,
      oninput: (event) => { chore[0] = event.target.value; update(); } });
    const frequencySelect = element("select", { id: frequencyId, onchange: (event) => { chore[1] = event.target.value; update(); } }, [
      element("option", { value: "d", selected: chore[1] === "d", text: strings.everyDay }),
      // Monday first.
      ...[1, 2, 3, 4, 5, 6, 0].map((weekday) => element("option", { value: String(weekday), selected: chore[1] === String(weekday), text: strings.weekly(weekdayNames[weekday]) })),
    ]);
    choreListNode.append(element("li", {}, [
      element("label", { for: nameId, class: "visually-hidden", text: `${strings.chore} ${choreIndex + 1}` }),
      nameInput,
      element("label", { for: frequencyId, class: "visually-hidden", text: `${strings.howOften}: ${chore[0] || choreIndex + 1}` }),
      frequencySelect,
      element("button", { type: "button", class: "icon-button", "aria-label": `${strings.remove}: ${chore[0] || choreIndex + 1}`, disabled: state.chores.length <= 1, text: "✕",
        onclick: () => { state.chores.splice(choreIndex, 1); renderChoreList(Math.min(choreIndex, state.chores.length - 1)); update(); } }),
    ]));
    if (choreIndex === focusIndex) window.requestAnimationFrame(() => nameInput.focus());
  });
  addChoreButton.disabled = state.chores.length >= maximumChores;
}

const peopleEditor = textListEditor({
  items: state.people, label: strings.person, addLabel: strings.addPerson, removeLabel: strings.remove, upLabel: strings.moveUp, downLabel: strings.moveDown,
  placeholder: strings.person, maximum: maximumPeople, onChange: (values) => { state.people = values; update(); },
});

const startId = uniqueId("start");
const weeksId = uniqueId("weeks");
const statusNode = element("p", { class: "tool-status", role: "status" });
const outputNode = element("div", { class: "tool-output", "aria-live": "polite" });

const form = element("form", { class: "no-print", onsubmit: (event) => event.preventDefault() }, [
  element("fieldset", {}, [element("legend", { text: strings.people }), peopleEditor.node]),
  element("fieldset", {}, [element("legend", { text: strings.chores }), choreListNode, addChoreButton]),
  element("fieldset", {}, [
    element("legend", { text: strings.options }),
    element("div", { class: "field-row" }, [
      element("div", { class: "field" }, [
        element("label", { for: startId, text: strings.startDate }),
        element("input", { id: startId, type: "date", value: state.start, required: true, oninput: (event) => { if (isValidIsoDate(event.target.value)) { state.start = event.target.value; update(); } } }),
      ]),
      element("div", { class: "field" }, [
        element("label", { for: weeksId, text: strings.weeks }),
        element("select", { id: weeksId, onchange: (event) => { state.weeks = Number(event.target.value); update(); } },
          [1, 2, 3, 4].map((weekCount) => element("option", { value: weekCount, selected: state.weeks === weekCount, text: weekCount }))),
      ]),
    ]),
  ]),
]);

const actions = element("div", { class: "tool-actions no-print" }, [
  element("button", { type: "button", text: strings.copyLink, onclick: () => copyCurrentLink(statusNode, strings) }),
  element("button", { type: "button", class: "button-quiet", text: strings.print, onclick: () => window.print() }),
  statusNode,
]);

// ---------- Chart ----------

function buildAssignments() {
  const allDays = Array.from({ length: state.weeks * 7 }, (_, dayIndex) => addDays(state.start, dayIndex));
  const peopleCount = state.people.length;
  const order = state.people.map((_, index) => String(index));
  const assignmentsByChore = state.chores.map((chore, choreIndex) => {
    const choreDays = chore[1] === "d" ? allDays : allDays.filter((day) => String(weekdayOf(day)) === chore[1]);
    // Start each chore with a different person, so the first person doesn't get everything.
    const offset = choreIndex % peopleCount;
    const rotatedOrder = order.slice(offset).concat(order.slice(0, offset));
    return new Map(roundRobin(rotatedOrder, choreDays, []).map((assignment) => [assignment.due, Number(assignment.member)]));
  });
  return { allDays, assignmentsByChore };
}

function renderChart() {
  const { allDays, assignmentsByChore } = buildAssignments();
  const perPersonCounts = state.people.map(() => 0);
  const weekTables = [];
  for (let weekIndex = 0; weekIndex < state.weeks; weekIndex += 1) {
    const weekDays = allDays.slice(weekIndex * 7, weekIndex * 7 + 7);
    const headerRow = element("tr", {}, [
      element("th", { scope: "col", text: strings.choreColumn }),
      ...weekDays.map((day) => element("th", { scope: "col" }, [
        formatDate(day, languageCode, { weekday: "short" }), element("br"),
        element("span", { class: "muted", text: formatDate(day, languageCode, { day: "numeric", month: "numeric" }) }),
      ])),
    ]);
    const bodyRows = state.chores.map((chore, choreIndex) => element("tr", {}, [
      element("th", { scope: "row", text: chore[0].trim() || `${strings.chore} ${choreIndex + 1}` }),
      ...weekDays.map((day) => {
        const personIndex = assignmentsByChore[choreIndex].get(day);
        if (personIndex === undefined) return element("td", {});
        perPersonCounts[personIndex] += 1;
        return element("td", {}, [displayName(personIndex), element("span", { class: "box", "aria-hidden": "true" })]);
      }),
    ]));
    const caption = strings.weekOf(formatDate(weekDays[0], languageCode, { day: "numeric", month: "long", year: "numeric" }));
    weekTables.push(element("div", { class: "table-scroll" }, [
      element("table", { class: "chart-table" }, [element("caption", { class: "visually-hidden", text: caption }), element("thead", {}, [headerRow]), element("tbody", {}, bodyRows)]),
    ]));
    if (state.weeks > 1) weekTables[weekTables.length - 1].prepend(element("h3", { text: caption }));
  }
  outputNode.replaceChildren(
    element("h2", { text: strings.chartTitle }),
    ...weekTables,
    element("h3", { text: strings.total }),
    element("ul", { class: "check-list" }, state.people.map((_, personIndex) => element("li", { text: `${displayName(personIndex)}: ${strings.choreCount(perPersonCounts[personIndex])}` }))),
  );
}

let updateTimer = 0;
function update() {
  window.clearTimeout(updateTimer);
  updateTimer = window.setTimeout(() => {
    history.replaceState(null, "", `#${encodeState(state)}`);
    renderChart();
  }, 120);
}

renderChoreList();
root.replaceChildren(form, actions, outputNode);
renderChart();
announce(statusNode, "");
