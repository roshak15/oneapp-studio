import { test } from "node:test";
import assert from "node:assert/strict";
import { getActiveApiKey, setCustomApiKey } from "../public/js/config/GeminiService.js";

test("TEST-CFG-01: Bezpečné volání getActiveApiKey v Node.js prostředí bez localStorage", () => {
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

  try {
    // 1. Ověření chování v prostředí bez localStorage (Node.js runtime)
    Object.defineProperty(globalThis, "localStorage", {
      value: undefined,
      configurable: true,
      writable: true,
    });

    assert.equal(typeof localStorage, "undefined");
    assert.equal(getActiveApiKey(), "");
    assert.doesNotThrow(() => setCustomApiKey("test-key"));
    assert.doesNotThrow(() => setCustomApiKey(null));

    // 2. Ověření chování s definovaným localStorage (prohlížeč)
    const store = new Map();
    const mockStorage = {
      getItem: (key) => store.get(key) || null,
      setItem: (key, val) => store.set(key, String(val)),
      removeItem: (key) => store.delete(key),
    };

    Object.defineProperty(globalThis, "localStorage", {
      value: mockStorage,
      configurable: true,
      writable: true,
    });

    setCustomApiKey("custom-api-key-123");
    assert.equal(getActiveApiKey(), "custom-api-key-123");

    setCustomApiKey("");
    assert.equal(getActiveApiKey(), "");
  } finally {
    if (originalLocalStorage) {
      Object.defineProperty(globalThis, "localStorage", originalLocalStorage);
    } else {
      delete globalThis.localStorage;
    }
  }
});
