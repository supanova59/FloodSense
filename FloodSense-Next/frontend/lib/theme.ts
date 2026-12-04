// Light / dark appearance. The stored choice is "light", "dark" or "system";
// the resolved theme is written to <html data-theme> so CSS can follow it.
export type ThemeChoice = "system" | "light" | "dark";
export const THEME_KEY = "floodsense-theme";

export const isThemeChoice = (v: unknown): v is ThemeChoice =>
  v === "system" || v === "light" || v === "dark";

export function resolveTheme(choice: ThemeChoice, systemDark: boolean) {
  return choice === "dark" || (choice === "system" && systemDark)
    ? "dark"
    : "light";
}

/** Runs before the page paints so a dark-theme visitor never sees a white
 * flash; also applies the stored interface language to <html lang>. */
export const THEME_BOOT_SCRIPT = `(function(){try{var c=localStorage.getItem("${THEME_KEY}");var d=c==="dark"||(c!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light";var l=localStorage.getItem("floodsense-language");if(l==="kn"||l==="hi")document.documentElement.lang=l}catch(e){}})()`;
