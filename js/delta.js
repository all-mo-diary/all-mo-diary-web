// Draws a text the app's editor wrote: a Quill Delta, a list of pieces of text and embedded things with their
// formats. The formats are the ones the app's toolbar has; others are left out, the text stays.
//
// ★ Everything goes in as text or as a style property, never as HTML.
(function () {
  const { h } = window.cloudView;

  const NAMED_SIZES = { small: 10, large: 18, huge: 22 };
  const ALIGNMENTS = ["center", "right", "justify"];

  // The app writes a colour with its opacity in front (#AARRGGBB), a web page has it at the end.
  const colour = (c) => (/^#[0-9a-f]{8}$/i.test(c) ? `#${c.slice(3)}${c.slice(1, 3)}` : c);

  // Black or white, whichever reads better on this background; for text that names no colour of its own.
  function textOn(background) {
    const m = /^#(?:[0-9a-f]{2})?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(background);
    if (!m) return "";
    const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16));
    return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? "#000" : "#fff";
  }

  function link(address) {
    try {
      const url = new URL(address);
      return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : null;
    } catch (e) { return null; }
  }

  // One piece of text in its formats.
  function piece(text, a) {
    let el = document.createTextNode(text);
    const wrap = (tag, props) => { el = h(tag, props, el); };
    if (a.bold) wrap("strong");
    if (a.italic) wrap("em");
    if (a.underline) wrap("u");
    if (a.strike) wrap("s");
    const points = NAMED_SIZES[a.size] || Number(a.size);
    if (points >= 4 && points <= 100 || a.color || a.background) {
      wrap("span");
      if (points >= 4 && points <= 100) el.style.fontSize = `${points}pt`;
      if (a.background) { el.style.backgroundColor = colour(String(a.background)); el.style.color = textOn(String(a.background)); }
      if (a.color) el.style.color = colour(String(a.color));
    }
    const href = typeof a.link === "string" && link(a.link);
    if (href) wrap("a", { href, target: "_blank", rel: "noopener noreferrer" });
    return el;
  }

  const unknown = () => h("span", { class: "unknown" }, "這裡的內容要更新網站才能顯示");

  // `embeds`: how to draw each kind of embedded thing, by its name; one that returns null isn't readable.
  function renderDelta(ops, embeds) {
    const root = h("div", { class: "body" });
    let lists = []; // The open lists, outermost first: {type, indent, el}.
    let quote = null;

    function put(line, a) {
      if (a.list) {
        const type = a.list === "ordered" ? "ol" : "ul", indent = Number(a.indent) || 0;
        while (lists.length && (lists.at(-1).indent > indent || (lists.at(-1).indent === indent && lists.at(-1).type !== type))) lists.pop();
        if (!lists.length || lists.at(-1).indent < indent) {
          const el = h(type);
          (lists.length ? lists.at(-1).el.lastElementChild : root).append(el);
          // Deeper than its list by more than one level, or without one above it.
          const above = lists.length ? lists.at(-1).indent + 1 : 0;
          if (indent > above) el.style.marginLeft = `${(indent - above) * 1.5}em`;
          lists.push({ type, indent, el });
        }
        lists.at(-1).el.append(h("li", null, ...line));
        return lists.at(-1).el.lastElementChild;
      }
      lists = [];
      const el = h(a.header >= 1 && a.header <= 3 ? `h${Number(a.header) + 1}` : "div", { class: "line" }, ...line);
      if (!line.length) el.append(h("br"));
      if (a.blockquote) {
        if (!quote) root.append((quote = h("blockquote")));
        quote.append(el);
        return el;
      }
      root.append(el);
      if (Number(a.indent) > 0) el.style.marginLeft = `${Math.min(Number(a.indent), 10) * 1.5}em`;
      return el;
    }

    let line = [];
    function end(a) {
      if (!a.blockquote || a.list) quote = null;
      const el = put(line, a);
      if (ALIGNMENTS.includes(a.align)) el.style.textAlign = a.align;
      line = [];
    }

    for (const op of Array.isArray(ops) ? ops : []) {
      const a = (op && op.attributes) || {};
      if (op && typeof op.insert === "string") {
        // A line's format is on the line break that ends it.
        op.insert.split("\n").forEach((text, i) => {
          if (i > 0) end(a);
          if (text) line.push(piece(text, a));
        });
      } else if (op && op.insert && typeof op.insert === "object") {
        const [name] = Object.keys(op.insert);
        const draw = Object.prototype.hasOwnProperty.call(embeds, name) && embeds[name];
        line.push((draw && draw(op.insert[name])) || unknown());
      }
    }
    if (line.length) end({});
    return root;
  }

  // The text a person would read, for lists and searching.
  const plainText = (ops) => (Array.isArray(ops) ? ops : []).map((op) => (op && typeof op.insert === "string" ? op.insert : "")).join("").replace(/\n$/, "");

  window.renderDelta = renderDelta;
  window.deltaText = plainText;
})();
