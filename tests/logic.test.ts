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

import { addEntry, clipOutput, defaultTitle, isSensitive, removeSession, renameSession, searchSessions, type SessionRecord } from "../src/lib/sessions.ts";

const entry = (command: string, at = 1) => ({ command, output: "out", at });

test("sesiones: se crean con título del primer comando y la más reciente va primero", () => {
  let l: SessionRecord[] = [];
  l = addEntry(l, "a", "powershell", entry("git status", 1));
  l = addEntry(l, "b", "cmd", entry("dir", 2));
  l = addEntry(l, "a", "powershell", entry("git log", 3));
  assert.deepEqual(l.map((s) => s.id), ["a", "b"]);
  assert.equal(l[0].title, "git status");
  assert.equal(l[0].entries.length, 2);
});

test("sesiones: renombrar, buscar y borrar", () => {
  let l = addEntry([], "a", "powershell", entry("npm run build"));
  l = renameSession(l, "a", "  Mi build  ");
  assert.equal(l[0].title, "Mi build");
  assert.equal(renameSession(l, "a", "   ")[0].title, "Mi build", "no acepta título vacío");
  assert.equal(searchSessions(l, "npm").length, 1);
  assert.equal(searchSessions(l, "zzz").length, 0);
  assert.equal(removeSession(l, "a").length, 0);
});

test("sesiones: filtro de secretos, título y recorte", () => {
  assert.ok(isSensitive("$env:TOKEN='x'"));
  assert.ok(!isSensitive("git status"));
  assert.equal(defaultTitle("a   b\n c").length > 0, true);
  assert.ok(clipOutput("x".repeat(20000)).length < 9000);
});

import { cdCommand } from "../src/lib/dialog.ts";

test("cd: comillas seguras por shell y traducción a WSL", () => {
  assert.equal(cdCommand("powershell", "C:\\Mis 'docs'"), "Set-Location -LiteralPath 'C:\\Mis ''docs'''");
  assert.equal(cdCommand("cmd", "D:\\Proyectos\\ERP"), 'cd /d "D:\\Proyectos\\ERP"');
  assert.equal(cdCommand("wsl", "C:\\Users\\Ana\\it's"), "cd '/mnt/c/Users/Ana/it'\\''s'");
  assert.equal(cdCommand("wsl", "\\\\servidor\\carpeta"), null);
});
