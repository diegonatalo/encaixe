import { themeScript, type ThemeColors } from "@/lib/theme";

/** A cor da barra do navegador em cada tema: o `--bg` de `app/globals.css`. */
export const THEME_COLORS: ThemeColors = { light: "#fafafa", dark: "#09090b" };

/**
 * O `themeScript` com a cor da barra. O próprio script cria o `<meta name="theme-color">`:
 * o do `viewport` do Next é do React, que o recria com a cor original ao trocar de página.
 */
export const themeScriptWithBar = (key: string): string =>
  `(function(){var m=document.createElement("meta");m.name="theme-color";document.head.appendChild(m)})();` +
  themeScript(key, THEME_COLORS);
