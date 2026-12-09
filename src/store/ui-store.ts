import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Theme = "light" | "dark" | "system";
export type Density = "comfortable" | "compact";

interface UIState {
  theme: Theme;
  sidebarCollapsed: boolean;
  density: Density;
  language: "en" | "hi" | "te";
  /** Parent portal: currently selected child. */
  selectedChildId: string | null;
  recentSearches: string[];
  setTheme: (t: Theme) => void;
  toggleSidebar: () => void;
  setDensity: (d: Density) => void;
  setLanguage: (l: UIState["language"]) => void;
  setSelectedChild: (id: string) => void;
  addRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      theme: "system",
      sidebarCollapsed: false,
      density: "comfortable",
      language: "en",
      selectedChildId: null,
      recentSearches: [],
      setTheme: (theme) => set({ theme }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setDensity: (density) => set({ density }),
      setLanguage: (language) => set({ language }),
      setSelectedChild: (selectedChildId) => set({ selectedChildId }),
      addRecentSearch: (q) => set((s) => ({ recentSearches: [q, ...s.recentSearches.filter((x) => x !== q)].slice(0, 6) })),
      clearRecentSearches: () => set({ recentSearches: [] }),
    }),
    { name: "acharya-ui" },
  ),
);

export function applyTheme(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}
