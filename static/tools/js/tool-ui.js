// Small DOM helpers shared by the tools. User text only ever goes through textContent.

export function element(tagName, attributes = {}, children = []) {
  const node = document.createElement(tagName);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === false || value === null || value === undefined) continue;
    if (name === "text") node.textContent = value;
    else if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (value === true) node.setAttribute(name, "");
    else node.setAttribute(name, String(value));
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

let uniqueCounter = 0;
export function uniqueId(prefix) {
  uniqueCounter += 1;
  return `${prefix}-${uniqueCounter}`;
}

export function announce(statusNode, message) {
  statusNode.textContent = "";
  window.setTimeout(() => { statusNode.textContent = message; }, 50);
}

export async function copyCurrentLink(statusNode, strings) {
  try {
    await navigator.clipboard.writeText(window.location.href);
    announce(statusNode, strings.linkCopied);
  } catch {
    announce(statusNode, strings.linkCopyFailed);
  }
}

// A list of text inputs with add, remove and move buttons.
export function textListEditor({ items, label, addLabel, removeLabel, upLabel, downLabel, placeholder, maximum, onChange }) {
  const listNode = element("ul", { class: "repeat-list" });
  const wrapper = element("div", {}, [listNode]);
  let values = [...items];

  function render(focusIndex) {
    listNode.replaceChildren();
    values.forEach((value, index) => {
      const inputId = uniqueId("item");
      const input = element("input", {
        id: inputId, type: "text", value, maxlength: 40, placeholder, autocomplete: "off",
        oninput: (event) => { values[index] = event.target.value; onChange(values); },
      });
      const row = element("li", {}, [
        element("label", { for: inputId, class: "visually-hidden", text: `${label} ${index + 1}` }),
        input,
        element("button", { type: "button", class: "icon-button", "aria-label": `${upLabel}: ${value || index + 1}`, disabled: index === 0, text: "↑",
          onclick: () => { [values[index - 1], values[index]] = [values[index], values[index - 1]]; onChange(values); render(index - 1); } }),
        element("button", { type: "button", class: "icon-button", "aria-label": `${downLabel}: ${value || index + 1}`, disabled: index === values.length - 1, text: "↓",
          onclick: () => { [values[index + 1], values[index]] = [values[index], values[index + 1]]; onChange(values); render(index + 1); } }),
        element("button", { type: "button", class: "icon-button", "aria-label": `${removeLabel}: ${value || index + 1}`, disabled: values.length <= 1, text: "✕",
          onclick: () => { values.splice(index, 1); onChange(values); render(Math.min(index, values.length - 1)); } }),
      ]);
      listNode.append(row);
      if (index === focusIndex) window.requestAnimationFrame(() => input.focus());
    });
    addButton.disabled = values.length >= maximum;
  }

  const addButton = element("button", { type: "button", class: "button-quiet button-small", text: `+ ${addLabel}`,
    onclick: () => { values.push(""); onChange(values); render(values.length - 1); } });
  wrapper.append(addButton);
  render(-1);
  return { node: wrapper, setValues(newValues) { values = [...newValues]; render(-1); } };
}
