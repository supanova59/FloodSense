import assert from "node:assert/strict";
import test from "node:test";
import { MESSAGES, translate, type Language } from "../lib/i18n";
import { resolveTheme } from "../lib/theme";

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();

test("every language has every label with the same placeholders", () => {
  for (const lang of Object.keys(MESSAGES) as Language[]) {
    for (const [key, english] of Object.entries(MESSAGES.en)) {
      const text = MESSAGES[lang][key as keyof typeof MESSAGES.en];
      assert.ok(text?.trim(), `${lang} is missing ${key}`);
      assert.equal(placeholders(text), placeholders(english), `${lang} ${key}`);
    }
  }
});

test("translate fills placeholders", () => {
  assert.equal(
    translate("en", "intro.kicker", { n: 2, total: 3 }),
    "Welcome · step 2 of 3",
  );
  assert.match(translate("kn", "intro.kicker", { n: 1, total: 3 }), /1 \/ 3/);
});

test("theme follows the system only when set to system", () => {
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
});
