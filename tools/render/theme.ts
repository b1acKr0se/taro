/**
 * The two palettes the render harness draws with: Paseo's default light theme and its default dark
 * theme, copied from its web app (the values only exist minified there; the package ships the type
 * alone). `tools/render/theme.test.ts` fails when a colour below no longer appears in that app.
 */
import type { PluginTheme } from "@getpaseo/plugin";

export const THEMES = {
  light: {
    colors: {
      surface0: "#ffffff",
      surface1: "#fafafa",
      surface2: "#f4f4f5",
      border: "#e4e4e7",
      foreground: "#1a1a1e",
      foregroundMuted: "#71717a",
      accent: "#20744A",
      accentForeground: "#ffffff",
      statusSuccess: "#3e704a",
      statusWarning: "#7b5d39",
      statusDanger: "#9d433b",
    },
  },
  dark: {
    colors: {
      surface0: "#181B1A",
      surface1: "#1E2120",
      surface2: "#272A29",
      border: "#252B2A",
      foreground: "#fafafa",
      foregroundMuted: "#A1A5A4",
      accent: "#20744A",
      accentForeground: "#ffffff",
      statusSuccess: "#6cb17b",
      statusWarning: "#c09664",
      statusDanger: "#d8847b",
    },
  },
} as const satisfies Record<string, PluginTheme>;

export type ThemeName = keyof typeof THEMES;
