import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { downloadFile, createModal } from "../public/js/utils/domUtils.js";

// Minimální DOM stub (bez externí závislosti)
function makeElement(tag) {
  const listeners = {};
  const classes = new Set();
  const el = {
    tag, children: [], style: {}, innerHTML: "", href: "", download: "", removed: false, clicked: false,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
    },
    set className(v) { classes.clear(); v.split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
    get className() { return [...classes].join(" "); },
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
    dispatch: (type, ev) => (listeners[type] || []).forEach((fn) => fn(ev)),
    click() { el.clicked = true; },
    remove() { el.removed = true; el.parent?.removeChild(el); },
  };
  return el;
}

function installDom() {
  const docListeners = {};
  const body = {
    children: [],
    appendChild(el) { el.parent = body; body.children.push(el); },
    removeChild(el) { body.children = body.children.filter((c) => c !== el); },
  };
  globalThis.document = {
    body,
    createElement: makeElement,
    addEventListener: (t, fn) => { (docListeners[t] ||= []).push(fn); },
    removeEventListener: (t, fn) => { docListeners[t] = (docListeners[t] || []).filter((f) => f !== fn); },
    _fire: (t, ev) => (docListeners[t] || []).slice().forEach((fn) => fn(ev)),
    _count: (t) => (docListeners[t] || []).length,
  };
}

test("TEST-DOM-01: downloadFile vytvoří odkaz, klikne, uklidí URL i element", () => {
  installDom();
  const created = [];
  const revoked = [];
  mock.method(URL, "createObjectURL", (blob) => { created.push(blob); return "blob:fake"; });
  mock.method(URL, "revokeObjectURL", (u) => { revoked.push(u); });

  let anchor;
  const origCreate = document.createElement;
  document.createElement = (t) => (anchor = origCreate(t));

  downloadFile("a.txt", "ěšč", "text/plain;charset=utf-8");
  assert.equal(created.length, 1);
  assert.equal(created[0].type, "text/plain;charset=utf-8");
  assert.equal(anchor.href, "blob:fake");
  assert.equal(anchor.download, "a.txt");
  assert.equal(anchor.clicked, true);
  assert.equal(document.body.children.length, 0, "element musí být odebrán z DOM");
  assert.deepEqual(revoked, ["blob:fake"]);

  // BOM varianta
  downloadFile("b.doc", "x", "application/msword", true);
  return created[1].arrayBuffer().then((buf) => {
    const bytes = new Uint8Array(buf);
    assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf], "UTF-8 BOM na začátku");
    mock.restoreAll();
  });
});

test("TEST-DOM-02: createModal vloží overlay, close() ho po animaci odebere, ESC a backdrop zavírají", (t) => {
  installDom();
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let closedCb = 0;
  const { modalEl, close } = createModal({ contentHtml: "<b>x</b>", maxWidth: "700px", extraStyle: "padding:24px;", onClose: () => closedCb++ });

  assert.ok(modalEl.classList.contains("open"));
  assert.ok(modalEl.innerHTML.includes("max-width:700px"));
  assert.ok(modalEl.innerHTML.includes("padding:24px;"));
  assert.ok(modalEl.innerHTML.includes("<b>x</b>"));
  assert.equal(document.body.children.length, 1);
  assert.equal(document._count("keydown"), 1);

  close();
  close(); // druhé volání je no-op
  assert.equal(modalEl.classList.contains("open"), false);
  assert.equal(document.body.children.length, 1, "před koncem animace je ještě v DOM");
  t.mock.timers.tick(250);
  assert.equal(document.body.children.length, 0);
  assert.equal(closedCb, 1);
  assert.equal(document._count("keydown"), 0, "listener ESC musí být odregistrován");

  // ESC
  const m2 = createModal({ contentHtml: "" });
  document._fire("keydown", { key: "Enter" });
  assert.ok(m2.modalEl.classList.contains("open"));
  document._fire("keydown", { key: "Escape" });
  assert.equal(m2.modalEl.classList.contains("open"), false);
  t.mock.timers.tick(250);

  // Klik na pozadí vs. klik dovnitř
  const m3 = createModal({ contentHtml: "" });
  m3.modalEl.dispatch("click", { target: {} });
  assert.ok(m3.modalEl.classList.contains("open"));
  m3.modalEl.dispatch("click", { target: m3.modalEl });
  assert.equal(m3.modalEl.classList.contains("open"), false);
  t.mock.timers.tick(250);
});
