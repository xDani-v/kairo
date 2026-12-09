import { test } from "node:test";
import assert from "node:assert/strict";
import { exportCommands, fill, importCommands, newCommand, placeholders, validateCommand, validateValues } from "../src/lib/commands.ts";
import { bindingError, DEFAULT_SHORTCUTS } from "../src/lib/shortcuts.ts";

const base = () => ({ ...newCommand(), name: "X", steps: [{ command: "echo {{p}}", mode: "wait" as const, continueOnError: false }] });
const withParam = () => ({ ...base(), params: [{ name: "p", default: "" }] });

test("fill sustituye parámetros", () => {
  assert.equal(fill("cd {{dir}} && {{ x }}", { dir: "a", x: "b" }), "cd a && b");
  assert.deepEqual(placeholders("{{a}} {{b}}"), ["a", "b"]);
});

test("validateValues acepta valores seguros", () => {
  assert.equal(validateValues({ a: "ok-1.2/x_y" }), null);
});

test("validateValues rechaza metacaracteres de shell", () => {
  for (const bad of ["a; rm", "a && b", "$(x)", "a|b", "`x`", "a\nb", "%PATH%", 'a"b']) {
    assert.notEqual(validateValues({ a: bad }), null, JSON.stringify(bad));
  }
});

test("validateCommand", () => {
  assert.ok(validateCommand(base(), [], []).some((e) => e.includes("sin definir")));
  assert.deepEqual(validateCommand(withParam(), [], []), []);
  assert.ok(validateCommand({ ...withParam(), shortcut: "Ctrl+Shift+T" }, [], Object.values(DEFAULT_SHORTCUTS)).length > 0, "reservado");
  assert.ok(validateCommand({ ...withParam(), shortcut: "Ctrl+C" }, [], []).length > 0, "pisaría Ctrl+C del shell");
  assert.deepEqual(validateCommand({ ...withParam(), shortcut: "Alt+1" }, [], []), []);
});

test("importar: ids nuevos, sin atajos, y rechaza formatos inválidos", () => {
  const c = { ...withParam(), shortcut: "Alt+1" };
  const out = importCommands(exportCommands([c]));
  assert.equal(out.length, 1);
  assert.equal(out[0].shortcut, "");
  assert.notEqual(out[0].id, c.id);
  assert.throws(() => importCommands('[{"name":""}]'));
  assert.throws(() => importCommands("no es json"));
});

test("atajos: solo Alt o Ctrl+Shift", () => {
  assert.equal(bindingError("Ctrl+Shift+T"), null);
  assert.equal(bindingError("Alt+1"), null);
  assert.notEqual(bindingError("Ctrl+C"), null);
  assert.notEqual(bindingError("F5"), null);
});
