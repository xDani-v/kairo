export type Direction = "row" | "column";

/** Árbol de paneles de una pestaña: hojas = paneles, nodos = divisiones. */
export type Node = { kind: "pane"; id: number } | { kind: "split"; dir: Direction; children: Node[] };

/** Posición y tamaño en porcentaje del área de la pestaña. */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const paneIds = (n: Node): number[] => (n.kind === "pane" ? [n.id] : n.children.flatMap(paneIds));

/** Divide el panel `target` en la dirección `dir` y coloca `newId` a continuación. */
export function splitPane(root: Node, target: number, dir: Direction, newId: number): Node {
  const fresh: Node = { kind: "pane", id: newId };
  const go = (n: Node): Node => {
    if (n.kind === "pane") return n.id === target ? { kind: "split", dir, children: [n, fresh] } : n;
    const idx = n.children.findIndex((c) => c.kind === "pane" && c.id === target);
    if (idx >= 0 && n.dir === dir) {
      const children = [...n.children];
      children.splice(idx + 1, 0, fresh);
      return { ...n, children };
    }
    return { ...n, children: n.children.map(go) };
  };
  return go(root);
}

/** Quita un panel. Devuelve null si era el último. Las divisiones con un solo hijo se colapsan. */
export function removePane(root: Node, id: number): Node | null {
  const go = (n: Node): Node | null => {
    if (n.kind === "pane") return n.id === id ? null : n;
    const kids = n.children.map(go).filter((c): c is Node => c !== null);
    if (kids.length === 0) return null;
    if (kids.length === 1) return kids[0];
    const children = kids.flatMap((c) => (c.kind === "split" && c.dir === n.dir ? c.children : [c]));
    return { ...n, children };
  };
  return go(root);
}

/** Reparte el espacio a partes iguales en cada división. */
export function computeRects(root: Node): Map<number, Rect> {
  const out = new Map<number, Rect>();
  const walk = (n: Node, r: Rect) => {
    if (n.kind === "pane") return void out.set(n.id, r);
    const k = n.children.length;
    n.children.forEach((c, i) =>
      walk(
        c,
        n.dir === "row"
          ? { left: r.left + (r.width / k) * i, top: r.top, width: r.width / k, height: r.height }
          : { left: r.left, top: r.top + (r.height / k) * i, width: r.width, height: r.height / k },
      ),
    );
  };
  walk(root, { left: 0, top: 0, width: 100, height: 100 });
  return out;
}
