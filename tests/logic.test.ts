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

import { computeRects, paneIds, removePane, splitPane, type Node } from "../src/lib/layout.ts";

const P = (id: number): Node => ({ kind: "pane", id });

test("layout: dividir en la misma dirección añade un hermano; en otra, anida", () => {
  let t: Node = splitPane(P(1), 1, "row", 2);
  t = splitPane(t, 2, "row", 3);
  assert.deepEqual(paneIds(t), [1, 2, 3]);
  assert.equal(t.kind === "split" && t.children.length, 3, "plano, no anidado");
  t = splitPane(t, 2, "column", 4);
  assert.deepEqual(paneIds(t), [1, 2, 4, 3]);
  const r = computeRects(t);
  assert.equal(r.get(1)!.width.toFixed(2), "33.33");
  assert.equal(r.get(2)!.height, 50);
  assert.equal(r.get(4)!.top, 50);
});

test("layout: cerrar colapsa divisiones y el último devuelve null", () => {
  let t: Node = splitPane(splitPane(P(1), 1, "row", 2), 2, "column", 3);
  t = removePane(t, 3)!;
  assert.deepEqual(t, { kind: "split", dir: "row", children: [P(1), P(2)] });
  t = removePane(t, 2)!;
  assert.deepEqual(t, P(1));
  assert.equal(removePane(t, 1), null);
});

import { restoreFrom, snapshotOf, type Workspace } from "../src/lib/workspace.ts";

test("sesión: snapshot y restauración conservan paneles, directorios y pestaña activa", () => {
  const layout: Node = splitPane(P(1), 1, "row", 2);
  const ws: Workspace = {
    tabs: [{ id: 10, title: "api", renamed: true, layout, focused: 2, panes: [
      { id: 1, shell: "powershell", recId: "a" }, { id: 2, shell: "wsl:Ubuntu", recId: "b" } ] }],
    activeId: 10,
  };
  const snap = JSON.parse(JSON.stringify(snapshotOf(ws, (id) => (id === 1 ? "C:\\x" : undefined))));
  let n = 100;
  const back = restoreFrom(snap, () => n++)!;
  assert.equal(back.tabs[0].title, "api");
  assert.equal(back.tabs[0].renamed, true);
  assert.deepEqual(back.tabs[0].panes.map((p) => [p.shell, p.cwd]), [["powershell", "C:\\x"], ["wsl:Ubuntu", undefined]]);
  assert.equal(back.tabs[0].focused, back.tabs[0].panes[1].id);
  assert.ok(back.tabs[0].panes.every((p) => p.id >= 100));
  assert.equal(back.activeId, back.tabs[0].id);
});

test("sesión: datos corruptos o hostiles no rompen", () => {
  assert.equal(restoreFrom(null, () => 1), null);
  assert.equal(restoreFrom({ tabs: [{ layout: { kind: "pane", shell: "calc.exe" } }] }, () => 1), null);
  assert.equal(restoreFrom({ tabs: "x" }, () => 1), null);
});

import { isShellKind, shellLabel } from "../src/lib/pty.ts";
import { isCustomized, presetById, DEFAULT_THEME } from "../src/lib/theme.ts";

test("perfiles de shell: validación, etiquetas y cd en Git Bash", () => {
  for (const ok of ["powershell", "pwsh", "cmd", "wsl", "gitbash", "wsl:Ubuntu-22.04"]) assert.ok(isShellKind(ok), ok);
  for (const bad of ["calc.exe", "wsl:", "wsl:a;b", "bash", 5, null]) assert.ok(!isShellKind(bad), String(bad));
  assert.equal(shellLabel("wsl:Debian"), "WSL: Debian");
  assert.equal(shellLabel("gitbash"), "Git Bash");
  assert.equal(cdCommand("gitbash", "C:\\Users\\Ana\\proyecto"), "cd '/c/Users/Ana/proyecto'");
  assert.equal(cdCommand("wsl:Ubuntu", "D:\\x"), "cd '/mnt/d/x'");
});

test("tema: detecta colores personalizados", () => {
  assert.equal(isCustomized(DEFAULT_THEME), false);
  assert.equal(isCustomized({ ...DEFAULT_THEME, cursor: "#ff0000" }), true);
  assert.equal(presetById("no-existe").id, "kairo");
});
