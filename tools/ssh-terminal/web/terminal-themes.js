window.sshTerminalThemes = (() => {
  const ansiColors = [
    "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white",
    "brightBlack", "brightRed", "brightGreen", "brightYellow",
    "brightBlue", "brightMagenta", "brightCyan", "brightWhite",
  ];

  function palette(base, normal, bright) {
    const [background, foreground, cursor, cursorAccent, selectionBackground, selectionForeground] = base;
    return {
      background, foreground, cursor, cursorAccent, selectionBackground, selectionForeground,
      ...Object.fromEntries([...normal, ...bright].map((color, i) => [ansiColors[i], color])),
    };
  }

  // iTerm2 built-in presets and ports from github.com/mbadolato/iTerm2-Color-Schemes.
  // Rosé Pine Dawn comes from github.com/rose-pine/iterm.
  const solarized = {
    normal: ["#073642", "#dc322f", "#859900", "#b58900", "#268bd2", "#d33682", "#2aa198", "#eee8d5"],
    bright: ["#002b36", "#cb4b16", "#586e75", "#657b83", "#839496", "#6c71c4", "#93a1a1", "#fdf6e3"],
  };

  return new Map([
    ["default", { label: "defaultTheme", group: "default", colors: {
      background: "#080b10", foreground: "#d8e4f0", cursor: "#f8fafc",
    } }],
    ["nord", { label: "Nord", group: "dark", colors: palette(
      ["#2e3440", "#d8dee9", "#eceff4", "#282828", "#eceff4", "#4c566a"],
      ["#3b4252", "#bf616a", "#a3be8c", "#ebcb8b", "#81a1c1", "#b48ead", "#88c0d0", "#e5e9f0"],
      ["#4c566a", "#bf616a", "#a3be8c", "#ebcb8b", "#81a1c1", "#b48ead", "#8fbcbb", "#eceff4"],
    ) }],
    ["dracula", { label: "Dracula", group: "dark", colors: palette(
      ["#282a36", "#f8f8f2", "#f8f8f2", "#282a36", "#44475a", "#ffffff"],
      ["#21222c", "#ff5555", "#50fa7b", "#f1fa8c", "#bd93f9", "#ff79c6", "#8be9fd", "#f8f8f2"],
      ["#6272a4", "#ff6e6e", "#69ff94", "#ffffa5", "#d6acff", "#ff92df", "#a4ffff", "#ffffff"],
    ) }],
    ["gruvbox-dark", { label: "Gruvbox Dark", group: "dark", colors: palette(
      ["#282828", "#ebdbb2", "#ebdbb2", "#282828", "#665c54", "#ebdbb2"],
      ["#282828", "#cc241d", "#98971a", "#d79921", "#458588", "#b16286", "#689d6a", "#a89984"],
      ["#928374", "#fb4934", "#b8bb26", "#fabd2f", "#83a598", "#d3869b", "#8ec07c", "#ebdbb2"],
    ) }],
    ["atom-one-dark", { label: "Atom One Dark", group: "dark", colors: palette(
      ["#21252b", "#abb2bf", "#528bff", "#21252b", "#323844", "#abb2bf"],
      ["#21252b", "#e06c75", "#98c379", "#e5c07b", "#61afef", "#c678dd", "#56b6c2", "#abb2bf"],
      ["#767676", "#e06c75", "#98c379", "#e5c07b", "#61afef", "#c678dd", "#56b6c2", "#abb2bf"],
    ) }],
    ["solarized-dark", { label: "Solarized Dark", group: "dark", colors: palette(
      ["#002b36", "#839496", "#839496", "#073642", "#073642", "#93a1a1"],
      solarized.normal, solarized.bright,
    ) }],
    ["catppuccin-latte", { label: "Catppuccin Latte", group: "light", colors: palette(
      ["#eff1f5", "#4c4f69", "#dc8a78", "#eff1f5", "#dc8a78", "#eff1f5"],
      ["#bcc0cc", "#d20f39", "#40a02b", "#df8e1d", "#1e66f5", "#ea76cb", "#179299", "#5c5f77"],
      ["#acb0be", "#e7103f", "#46b02f", "#e49931", "#3878f6", "#ef95d7", "#19a1a8", "#6c6f85"],
    ) }],
    ["solarized-light", { label: "Solarized Light", group: "light", colors: palette(
      ["#fdf6e3", "#657b83", "#657b83", "#eee8d5", "#eee8d5", "#586e75"],
      solarized.normal, solarized.bright,
    ) }],
    ["rose-pine-dawn", { label: "Rosé Pine Dawn", group: "light", colors: palette(
      ["#faf4ed", "#575279", "#9893a5", "#575279", "#eee9e6", "#575279"],
      ["#f2e9de", "#b4637a", "#56949f", "#ea9d34", "#286983", "#907aa9", "#d7827e", "#575279"],
      ["#6e6a86", "#b4637a", "#56949f", "#ea9d34", "#286983", "#907aa9", "#d7827e", "#575279"],
    ) }],
    ["ayu-light", { label: "Ayu Light", group: "light", colors: palette(
      ["#f8f9fa", "#5c6166", "#ffaa33", "#f8f9fa", "#035bd6", "#f8f9fa"],
      ["#000000", "#ea6c6d", "#6cbf43", "#eca944", "#3199e1", "#9e75c7", "#46ba94", "#bababa"],
      ["#686868", "#f07171", "#86b300", "#f2ae49", "#399ee6", "#a37acc", "#4cbf99", "#d1d1d1"],
    ) }],
    ["github-light", { label: "GitHub Light Default", group: "light", colors: palette(
      ["#ffffff", "#1f2328", "#0969da", "#0969da", "#1f2328", "#ffffff"],
      ["#1f2328", "#cf222e", "#116329", "#4d2d00", "#0969da", "#8250df", "#1b7c83", "#59636e"],
      ["#393f46", "#a40e26", "#1a7f37", "#633c01", "#218bff", "#a475f9", "#3192aa", "#818b98"],
    ) }],
  ]);
})();

window.sshTerminalThemeChrome = (() => {
  function hexToRgb(hex) {
    const clean = String(hex || "#000000").replace("#", "").trim();
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
    const n = parseInt(full.slice(0, 6), 16);
    if (!Number.isFinite(n)) return [0, 0, 0];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgba(hex, a) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }

  function mix(hexA, hexB, t) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
    return "#" + c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
  }

  // Hand-tuned full-chrome palettes for each of the 11 themes so top Tab Bar,
  // active Tab, collapsible Sidebar, SFTP, Docker, mobile Extra Keys, and
  // bottom Status Bar harmonize effortlessly with the terminal canvas.
  const presets = {
    default: {
      isLight: false,
      barBg: "#0d111a",
      sidebarBg: "#0a0e16",
      surface: "#111723",
      surface2: "#172030",
      surface3: "#1e293b",
      hover: "#1e293b",
      border: "#223047",
      borderSoft: "#162033",
      fg: "#dbe6f4",
      fgStrong: "#f8fafc",
      muted: "#8c9db5",
      dim: "#5e708a",
      accent: "#3b82f6",
      accentHover: "#2563eb",
      accentFg: "#ffffff",
      accent2: "#22d3ee",
      success: "#22c55e",
      warning: "#f59e0b",
      danger: "#ef4444",
      purple: "#a78bfa",
    },
    nord: {
      isLight: false,
      barBg: "#242933",
      sidebarBg: "#272c36",
      surface: "#2e3440",
      surface2: "#373e4d",
      surface3: "#434c5e",
      hover: "#3b4252",
      border: "#434c5e",
      borderSoft: "#363d4c",
      fg: "#d8dee9",
      fgStrong: "#eceff4",
      muted: "#9aa6b8",
      dim: "#6c788e",
      accent: "#88c0d0",
      accentHover: "#81a1c1",
      accentFg: "#1b2028",
      accent2: "#81a1c1",
      success: "#a3be8c",
      warning: "#ebcb8b",
      danger: "#bf616a",
      purple: "#b48ead",
    },
    dracula: {
      isLight: false,
      barBg: "#1e1f29",
      sidebarBg: "#21222c",
      surface: "#282a36",
      surface2: "#313444",
      surface3: "#3d4054",
      hover: "#36394b",
      border: "#44475a",
      borderSoft: "#343747",
      fg: "#e9e9f2",
      fgStrong: "#f8f8f2",
      muted: "#9ca5c9",
      dim: "#6272a4",
      accent: "#bd93f9",
      accentHover: "#a97bf4",
      accentFg: "#181922",
      accent2: "#8be9fd",
      success: "#50fa7b",
      warning: "#f1fa8c",
      danger: "#ff5555",
      purple: "#ff79c6",
    },
    "gruvbox-dark": {
      isLight: false,
      barBg: "#1d2021",
      sidebarBg: "#222120",
      surface: "#282828",
      surface2: "#32302f",
      surface3: "#3c3836",
      hover: "#383432",
      border: "#504945",
      borderSoft: "#3c3836",
      fg: "#ebdbb2",
      fgStrong: "#fbf1c7",
      muted: "#bdae93",
      dim: "#928374",
      accent: "#d79921",
      accentHover: "#fabd2f",
      accentFg: "#1d2021",
      accent2: "#83a598",
      success: "#b8bb26",
      warning: "#fabd2f",
      danger: "#fb4934",
      purple: "#d3869b",
    },
    "atom-one-dark": {
      isLight: false,
      barBg: "#181a1f",
      sidebarBg: "#1b1e24",
      surface: "#21252b",
      surface2: "#282c34",
      surface3: "#323844",
      hover: "#2c313c",
      border: "#343b48",
      borderSoft: "#292e38",
      fg: "#cfd4de",
      fgStrong: "#edf0f6",
      muted: "#8d95a5",
      dim: "#636b7a",
      accent: "#528bff",
      accentHover: "#61afef",
      accentFg: "#ffffff",
      accent2: "#56b6c2",
      success: "#98c379",
      warning: "#e5c07b",
      danger: "#e06c75",
      purple: "#c678dd",
    },
    "solarized-dark": {
      isLight: false,
      barBg: "#00212b",
      sidebarBg: "#022630",
      surface: "#002b36",
      surface2: "#073642",
      surface3: "#0d4351",
      hover: "#0a3d4a",
      border: "#184f5e",
      borderSoft: "#0b3c48",
      fg: "#b8c7c8",
      fgStrong: "#eee8d5",
      muted: "#839496",
      dim: "#586e75",
      accent: "#268bd2",
      accentHover: "#339ae0",
      accentFg: "#ffffff",
      accent2: "#2aa198",
      success: "#859900",
      warning: "#b58900",
      danger: "#dc322f",
      purple: "#6c71c4",
    },
    "catppuccin-latte": {
      isLight: true,
      barBg: "#e6e9ef",
      sidebarBg: "#e6e9ef",
      surface: "#ffffff",
      surface2: "#dce0e8",
      surface3: "#ccd0da",
      hover: "#d8dce6",
      border: "#c6cbd7",
      borderSoft: "#dce0e8",
      fg: "#4c4f69",
      fgStrong: "#2c2e43",
      muted: "#6c6f85",
      dim: "#8c8fa1",
      accent: "#1e66f5",
      accentHover: "#1554d4",
      accentFg: "#ffffff",
      accent2: "#179299",
      success: "#40a02b",
      warning: "#df8e1d",
      danger: "#d20f39",
      purple: "#8839ef",
    },
    "solarized-light": {
      isLight: true,
      barBg: "#eee8d5",
      sidebarBg: "#f4eedb",
      surface: "#fdf6e3",
      surface2: "#eee8d5",
      surface3: "#e3dcc6",
      hover: "#e6dfc9",
      border: "#d8d0b8",
      borderSoft: "#e7e0cb",
      fg: "#4f636a",
      fgStrong: "#2f4147",
      muted: "#657b83",
      dim: "#8e9e9e",
      accent: "#268bd2",
      accentHover: "#1e76b5",
      accentFg: "#ffffff",
      accent2: "#2aa198",
      success: "#728700",
      warning: "#b58900",
      danger: "#dc322f",
      purple: "#6c71c4",
    },
    "rose-pine-dawn": {
      isLight: true,
      barBg: "#f2e9e1",
      sidebarBg: "#f5ede6",
      surface: "#fffaf3",
      surface2: "#f2e9de",
      surface3: "#e8dfd5",
      hover: "#ebe1d8",
      border: "#dfd6ce",
      borderSoft: "#ece3db",
      fg: "#575279",
      fgStrong: "#3d385c",
      muted: "#797593",
      dim: "#9893a5",
      accent: "#286983",
      accentHover: "#1f566c",
      accentFg: "#ffffff",
      accent2: "#907aa9",
      success: "#3e818c",
      warning: "#d48821",
      danger: "#b4637a",
      purple: "#907aa9",
    },
    "ayu-light": {
      isLight: true,
      barBg: "#eef0f3",
      sidebarBg: "#f2f4f7",
      surface: "#ffffff",
      surface2: "#eef0f3",
      surface3: "#e2e5ea",
      hover: "#e6e9ef",
      border: "#d6dbe2",
      borderSoft: "#e8ebf0",
      fg: "#40454b",
      fgStrong: "#1f2328",
      muted: "#6c737d",
      dim: "#9299a3",
      accent: "#2b8cd6",
      accentHover: "#1d77bd",
      accentFg: "#ffffff",
      accent2: "#33a37e",
      success: "#5da636",
      warning: "#d48a20",
      danger: "#d95556",
      purple: "#8b63b8",
    },
    "github-light": {
      isLight: true,
      barBg: "#f6f8fa",
      sidebarBg: "#f6f8fa",
      surface: "#ffffff",
      surface2: "#eff2f5",
      surface3: "#e4e9ee",
      hover: "#eaeef2",
      border: "#d0d7de",
      borderSoft: "#e5eaf0",
      fg: "#1f2328",
      fgStrong: "#0f1419",
      muted: "#59636e",
      dim: "#818b98",
      accent: "#0969da",
      accentHover: "#0550ae",
      accentFg: "#ffffff",
      accent2: "#1b7c83",
      success: "#1a7f37",
      warning: "#9a6700",
      danger: "#cf222e",
      purple: "#8250df",
    },
  };

  return function getThemeChrome(id) {
    const theme = window.sshTerminalThemes.get(id) || window.sshTerminalThemes.get("default");
    const key = presets[id] ? id : "default";
    const p = presets[key];
    const termBg = theme.colors.background;
    const termFg = theme.colors.foreground;
    const isLight = p.isLight;

    const accentSoft = rgba(p.accent, isLight ? 0.12 : 0.18);
    const accentBorder = rgba(p.accent, isLight ? 0.34 : 0.44);
    const accent2Soft = rgba(p.accent2, isLight ? 0.13 : 0.16);
    const successSoft = rgba(p.success, isLight ? 0.14 : 0.16);
    const warningSoft = rgba(p.warning, isLight ? 0.16 : 0.18);
    const dangerSoft = rgba(p.danger, isLight ? 0.12 : 0.18);
    const purpleSoft = rgba(p.purple, isLight ? 0.13 : 0.16);

    const extraKeyBg = isLight ? "#ffffff" : mix(p.surface2, p.surface3, 0.35);
    const extraKeySubtle = isLight ? mix(p.barBg, "#ffffff", 0.55) : mix(p.surface, p.surface2, 0.5);
    const extraKeyNav = isLight ? "#ffffff" : p.surface3;
    const extraKeyBorder = isLight ? p.border : mix(p.border, p.fg, 0.08);

    const vars = {
      "--terminal-bg": termBg,
      "--terminal-fg": termFg,

      // Top Tab Bar & Bottom Status Bar (dynamically synced!)
      "--chrome-bar-bg": p.barBg,
      "--chrome-bar-border": p.border,
      "--chrome-bar-fg": p.fg,
      "--chrome-bar-muted": p.muted,
      "--chrome-bar-hover": p.hover,
      "--status-bg": p.barBg,
      "--status-border": p.border,
      "--status-fg": p.fg,
      "--status-muted": p.muted,
      "--status-sep": p.border,

      // Tabs (active tab seamlessly merges into terminal canvas)
      "--tab-active-bg": termBg,
      "--tab-active-fg": p.fgStrong,
      "--tab-active-accent": p.accent,
      "--tab-inactive-fg": p.muted,
      "--tab-hover-bg": rgba(p.fg, isLight ? 0.06 : 0.08),

      // Sidebar & Surfaces
      "--chrome-sidebar-bg": p.sidebarBg,
      "--chrome-surface": p.surface,
      "--chrome-surface-2": p.surface2,
      "--chrome-surface-3": p.surface3,
      "--chrome-hover": p.hover,
      "--chrome-border": p.border,
      "--chrome-border-soft": p.borderSoft,
      "--chrome-fg": p.fg,
      "--chrome-fg-strong": p.fgStrong,
      "--chrome-muted": p.muted,
      "--chrome-dim": p.dim,

      // Semantic Accents
      "--chrome-accent": p.accent,
      "--chrome-accent-hover": p.accentHover,
      "--chrome-accent-fg": p.accentFg,
      "--chrome-accent-soft": accentSoft,
      "--chrome-accent-border": accentBorder,
      "--chrome-accent-2": p.accent2,
      "--chrome-accent-2-soft": accent2Soft,
      "--chrome-success": p.success,
      "--chrome-success-soft": successSoft,
      "--chrome-warning": p.warning,
      "--chrome-warning-soft": warningSoft,
      "--chrome-danger": p.danger,
      "--chrome-danger-soft": dangerSoft,
      "--chrome-purple": p.purple,
      "--chrome-purple-soft": purpleSoft,

      // Menus, Floating Bars & Dialogs
      "--menu-bg": isLight ? p.surface : p.surface2,
      "--menu-border": p.border,
      "--menu-shadow": isLight
        ? "0 14px 36px rgba(15, 23, 42, 0.14), 0 2px 8px rgba(15, 23, 42, 0.06)"
        : "0 18px 44px rgba(0, 0, 0, 0.56), 0 2px 10px rgba(0, 0, 0, 0.32)",
      "--backdrop-bg": isLight ? "rgba(15, 23, 42, 0.34)" : "rgba(2, 6, 23, 0.64)",
      "--focus-ring": rgba(p.accent, 0.28),
      "--scrollbar-thumb": rgba(p.muted, isLight ? 0.38 : 0.32),

      // Mobile Virtual Shortcut Keyboard
      "--extra-bg": p.barBg,
      "--extra-border": p.border,
      "--extra-key-bg": extraKeyBg,
      "--extra-key-border": extraKeyBorder,
      "--extra-key-fg": p.fgStrong,
      "--extra-key-subtle-bg": extraKeySubtle,
      "--extra-key-nav-bg": extraKeyNav,
      "--extra-key-mod-bg": accentSoft,
      "--extra-key-mod-border": accentBorder,
      "--extra-key-mod-fg": isLight ? p.accentHover : p.fgStrong,
      "--extra-group-mod-bg": rgba(p.accent, isLight ? 0.08 : 0.12),
      "--extra-group-mod-border": rgba(p.accent, isLight ? 0.24 : 0.3),
      "--extra-group-nav-bg": rgba(p.fg, isLight ? 0.05 : 0.07),
      "--extra-group-nav-border": rgba(p.fg, isLight ? 0.12 : 0.14),

      // Docker & Compose Workbench tokens
      "--dk-bg": termBg,
      "--dk-panel": p.surface,
      "--dk-panel-2": p.surface2,
      "--dk-panel-3": p.surface3,
      "--dk-border": p.border,
      "--dk-border-soft": p.borderSoft,
      "--dk-text": p.fg,
      "--dk-text-strong": p.fgStrong,
      "--dk-muted": p.muted,
      "--dk-dim": p.dim,
      "--dk-blue": p.accent,
      "--dk-blue-bg": accentSoft,
      "--dk-cyan": p.accent2,
      "--dk-cyan-bg": accent2Soft,
      "--dk-green": p.success,
      "--dk-green-bg": successSoft,
      "--dk-amber": p.warning,
      "--dk-amber-bg": warningSoft,
      "--dk-red": p.danger,
      "--dk-red-bg": dangerSoft,
      "--dk-purple": p.purple,
      "--dk-purple-bg": purpleSoft,
      "--dk-log-bg": isLight ? mix(termBg, p.barBg, 0.35) : mix(termBg, "#000000", 0.18),
      "--dk-log-fg": termFg,
      "--dk-editor-bg": termBg,
      "--dk-gutter-bg": p.barBg,

      // Map BookStark shared component / dialog tokens so inputs & BSDialog adapt too
      "--color-bg": termBg,
      "--color-surface": p.surface,
      "--color-bg-card": p.surface,
      "--color-white": p.surface,
      "--color-hover": p.hover,
      "--color-border": p.border,
      "--color-text": p.fg,
      "--color-text-secondary": p.muted,
      "--color-primary": p.accent,
      "--color-primary-hover": p.accentHover,
      "--color-danger": p.danger,
      "--color-success": p.success,
      "--color-warning": p.warning,
      "--color-focus": p.accent,
      "--color-focus-ring": rgba(p.accent, 0.25),
      "--color-gray-100": p.surface2,
      "--color-gray-300": p.border,
      "--color-gray-700": p.fg,
    };

    return {
      id: key,
      isLight,
      vars,
      swatches: [p.accent, p.accent2, p.success],
    };
  };
})();
