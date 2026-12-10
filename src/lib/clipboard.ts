import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager";

// navigator.clipboard no está disponible de forma fiable en el WebView de Tauri
// (origen no seguro), por eso se usa el plugin oficial.
export const copyText = (text: string) => writeText(text).catch(() => undefined);
export const pasteText = () => readText().catch(() => "");
