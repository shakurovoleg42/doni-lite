import { useColorScheme } from "react-native";

const light = {
  background: "#F5F6F8",
  surface: "#FFFFFF",
  border: "#DDE1E7",
  text: "#11181C",
  textSecondary: "#5F6670",
  primary: "#208AEF",
  onPrimary: "#FFFFFF",
  success: "#1F9D55",
  successSoft: "#E3F5EA",
  danger: "#D93636",
  dangerSoft: "#FCE8E8",
  warning: "#B7791F",
  warningSoft: "#FDF3DC",
};

export type Theme = typeof light;

const dark: Theme = {
  background: "#0E1013",
  surface: "#1A1D21",
  border: "#30353B",
  text: "#ECEDEE",
  textSecondary: "#9BA1A6",
  primary: "#3D9BF2",
  onPrimary: "#FFFFFF",
  success: "#3FBF75",
  successSoft: "#173524",
  danger: "#F06262",
  dangerSoft: "#3A1D1D",
  warning: "#E0A43A",
  warningSoft: "#3A2E14",
};

/** Цвета под светлую/тёмную тему телефона. */
export function useTheme(): Theme {
  return useColorScheme() === "dark" ? dark : light;
}

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = { sm: 8, md: 12, lg: 16 } as const;
