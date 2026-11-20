import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, sanitizeFilename, escapeGift } from "../public/js/utils/stringUtils.js";

test("TEST-STR-01: escapeHtml escapes XSS characters", () => {
  const raw = '<script>alert("XSS & \'attack\'")</script>';
  const expected = '&lt;script&gt;alert(&quot;XSS &amp; &#39;attack&#39;&quot;)&lt;/script&gt;';
  assert.equal(escapeHtml(raw), expected);
});

test("TEST-STR-02: escapeHtml handles null, undefined and empty input", () => {
  assert.equal(escapeHtml(""), "");
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(undefined), "");
});

test("TEST-STR-03: sanitizeFilename normalizes and cleans name", () => {
  assert.equal(sanitizeFilename("Příliš žluťoučký kůň 123", "fallback", ".txt"), "prilis_zlutoucky_kun_123.txt");
  assert.equal(sanitizeFilename("../../../etc/passwd", "file", ".pdf"), "etc_passwd.pdf");
  assert.equal(sanitizeFilename("", "default_name", "md"), "default_name.md");
});

test("TEST-STR-04: escapeGift escapes GIFT control characters", () => {
  const giftInput = "Otázka {1} = správně ~ špatně # vysvětlení";
  const expected = "Otázka \\{1\\} \\= správně \\~ špatně \\# vysvětlení";
  assert.equal(escapeGift(giftInput), expected);
});

test("TEST-STR-05: escapeHtml neutralizuje XSS vektory (<script>, onerror=, javascript:)", () => {
  const scriptTag = '<script>alert("pwned")</script>';
  assert.equal(escapeHtml(scriptTag), '&lt;script&gt;alert(&quot;pwned&quot;)&lt;/script&gt;');
  assert.equal(escapeHtml(scriptTag).includes("<script>"), false);

  const imgOnError = '<img src="x" onerror="alert(1)">';
  const escapedImg = escapeHtml(imgOnError);
  assert.equal(escapedImg.includes("<img"), false);
  assert.equal(escapedImg, '&lt;img src=&quot;x&quot; onerror=&quot;alert(1)&quot;&gt;');

  const jsHref = '<a href="javascript:alert(1)">klikni</a>';
  const escapedHref = escapeHtml(jsHref);
  assert.equal(escapedHref.includes("<a"), false);
  assert.equal(escapedHref, '&lt;a href=&quot;javascript:alert(1)&quot;&gt;klikni&lt;/a&gt;');
});

