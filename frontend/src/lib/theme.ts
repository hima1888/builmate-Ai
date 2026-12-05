import type { Theme } from "@/types/workspace";

const KEY = "bm-theme";
const media = () => window.matchMedia("(prefers-color-scheme: light)");

export function getStoredTheme(): Theme {
  const v = localStorage.getItem(KEY);
  return v === "light" || v === "system" || v === "dark" ? v : "dark";
}

function paint(theme: Theme) {
  const light = theme === "light" || (theme === "system" && media().matches);
  const root = document.documentElement;
  root.classList.toggle("light", light);
  root.classList.toggle("dark", !light);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", light ? "#f7f7f4" : "#0d0f14");
}

export function applyTheme(theme: Theme) {
  localStorage.setItem(KEY, theme);
  paint(theme);
}

/** Apply the saved theme before first render and follow the OS when set to "system". */
export function initTheme() {
  paint(getStoredTheme());
  media().addEventListener("change", () => {
    if (getStoredTheme() === "system") paint("system");
  });
}
