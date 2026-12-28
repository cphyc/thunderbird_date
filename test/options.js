const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { JSDOM } = require("jsdom");
const languages = require("../src/languages.json");

const html = fs.readFileSync(path.join(__dirname, "../src/options.html"), "utf8");
const script = fs.readFileSync(path.join(__dirname, "../.build/runtime/options.js"), "utf8");

describe("date detection settings", () => {
    for (const initial of [undefined, false, true]) {
        it(`loads and saves the default independently of languages (stored: ${initial})`, async () => {
            const { document } = new JSDOM(html).window;
            const stored = { dateDetectionLanguages: ["en"] };
            if (initial !== undefined) {
                stored.dateDetectionEnabledByDefault = initial;
            }
            let saved;
            const local = {
                get: async (keys) => Object.fromEntries(keys.map((key) => [key, stored[key]])),
                set: async (values) => { saved = structuredClone(values); },
            };
            await vm.runInNewContext(script, {
                document,
                browser: { runtime: { getURL: (file) => file }, storage: { local } },
                fetch: async () => ({ ok: true, json: async () => languages }),
            });

            const enabled = document.querySelector("#detect-by-default");
            assert.strictEqual(enabled.checked, initial ?? true);
            assert.strictEqual(document.querySelector('input[name="language"]:checked').value, "en");
            enabled.click();
            const expected = !(initial ?? true);
            assert.strictEqual(enabled.checked, expected);
            document.querySelector("#deselect-all").click();
            assert.strictEqual(enabled.checked, expected);
            document.querySelector("#select-all").click();
            assert.strictEqual(enabled.checked, expected);

            document.querySelector('button[type="submit"]').click();
            assert.deepStrictEqual(saved, {
                dateDetectionLanguages: languages.map(({ code }) => code),
                dateDetectionEnabledByDefault: expected,
            });
        });
    }
});
