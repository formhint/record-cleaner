// Elements from data. Text goes in as text, never as HTML: what a customer typed into a form once is shown, not run.

/** @typedef {Node | string | null | undefined | false} Leaf */
/** @typedef {Leaf | Leaf[] | Leaf[][]} Child */

/**
 * @template {keyof HTMLElementTagNameMap} T
 * @param {T} tag
 * @param {Record<string, any>} [props] `on…` listeners, `data-…` and `aria-…` attributes, or the element's properties
 * @param {...Child} children
 * @returns {HTMLElementTagNameMap[T]}
 */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null) continue;
    if (name.startsWith("on")) element.addEventListener(name.slice(2), value);
    else if (name.includes("-") || name === "role" || name === "scope" || name === "for") element.setAttribute(name, String(value));
    else Object.assign(element, { [name]: value });
  }
  element.append(...nodes(children));
  return element;
}

/** Puts the children in place of what the element held. @param {Element} element @param {...Child} children */
export function fill(element, ...children) {
  element.replaceChildren(...nodes(children));
}

/** @param {Child[]} children @returns {(Node | string)[]} */
function nodes(children) {
  return /** @type {Leaf[]} */ (children.flat(Infinity)).filter((child) => typeof child === "string" || child instanceof Node);
}

/** @template {HTMLElement} [T=HTMLElement] @param {string} id @returns {T} */
export function byId(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`#${id} is missing`);
  return /** @type {T} */ (element);
}

/** The text with the words the other one doesn't have marked. @param {string} text @param {string} other */
export function marked(text, other) {
  const bare = (/** @type {string} */ word) => word.replace(/[,;]$/, "");
  const known = new Set(other.split(/\s+/).map(bare));
  /** @type {Leaf[]} */
  const parts = [];
  /** @type {string[]} */
  let fresh = [];
  const flush = () => {
    if (fresh.length) parts.push(h("mark", {}, fresh.join(" ")), " ");
    fresh = [];
  };
  for (const word of text.split(/\s+/)) {
    if (!known.has(bare(word))) fresh.push(word);
    else {
      flush();
      parts.push(`${word} `);
    }
  }
  flush();
  return parts;
}
