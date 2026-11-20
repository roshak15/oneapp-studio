import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDuration, shortUid, generateNickname } from "../public/js/utils/formatUtils.js";

test("TEST-MDL-01: formatDuration a shortUid", () => {
  assert.equal(formatDuration(0), "00:00");
  assert.equal(formatDuration(59), "00:59");
  assert.equal(formatDuration(60), "01:00");
  assert.equal(formatDuration(3661), "61:01");
  assert.equal(formatDuration(undefined), "–");
  assert.equal(formatDuration(null), "–");

  assert.equal(shortUid(null), null);
  assert.equal(shortUid("abc"), "abc", "krátké UID se nemění");
  const uid = "abcdefghijklmnopqrstuvwxyz12";
  const s = shortUid(uid);
  assert.ok(s.startsWith("abcde…yz12 ("));
  assert.equal(s, shortUid(uid), "deterministické");
  assert.equal(generateNickname(""), "Anonymní Žák");
});
