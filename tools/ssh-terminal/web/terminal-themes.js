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

  // iTerm2 built-in presets and .itermcolors ports from github.com/mbadolato/iTerm2-Color-Schemes.
  const solarized = {
    normal: ["#073642", "#dc322f", "#859900", "#b58900", "#268bd2", "#d33682", "#2aa198", "#eee8d5"],
    bright: ["#002b36", "#cb4b16", "#586e75", "#657b83", "#839496", "#6c71c4", "#93a1a1", "#fdf6e3"],
  };

  return new Map([
    ["default", { label: "defaultTheme", group: "default", colors: {
      background: "#080b10", foreground: "#d8e4f0", cursor: "#f8fafc",
    } }],
    ["solarized-dark", { label: "Solarized Dark", group: "dark", colors: palette(
      ["#002b36", "#839496", "#839496", "#073642", "#073642", "#93a1a1"],
      solarized.normal, solarized.bright,
    ) }],
    ["dracula", { label: "Dracula", group: "dark", colors: palette(
      ["#282a36", "#f8f8f2", "#f8f8f2", "#282a36", "#44475a", "#ffffff"],
      ["#21222c", "#ff5555", "#50fa7b", "#f1fa8c", "#bd93f9", "#ff79c6", "#8be9fd", "#f8f8f2"],
      ["#6272a4", "#ff6e6e", "#69ff94", "#ffffa5", "#d6acff", "#ff92df", "#a4ffff", "#ffffff"],
    ) }],
    ["nord", { label: "Nord", group: "dark", colors: palette(
      ["#2e3440", "#d8dee9", "#eceff4", "#282828", "#eceff4", "#4c566a"],
      ["#3b4252", "#bf616a", "#a3be8c", "#ebcb8b", "#81a1c1", "#b48ead", "#88c0d0", "#e5e9f0"],
      ["#4c566a", "#bf616a", "#a3be8c", "#ebcb8b", "#81a1c1", "#b48ead", "#8fbcbb", "#eceff4"],
    ) }],
    ["tokyo-night", { label: "Tokyo Night", group: "dark", colors: palette(
      ["#1a1b26", "#c0caf5", "#c0caf5", "#1a1b26", "#283457", "#c0caf5"],
      ["#15161e", "#f7768e", "#9ece6a", "#e0af68", "#7aa2f7", "#bb9af7", "#7dcfff", "#a9b1d6"],
      ["#414868", "#f7768e", "#9ece6a", "#e0af68", "#7aa2f7", "#bb9af7", "#7dcfff", "#c0caf5"],
    ) }],
    ["catppuccin-mocha", { label: "Catppuccin Mocha", group: "dark", colors: palette(
      ["#1e1e2e", "#cdd6f4", "#f5e0dc", "#1e1e2e", "#f5e0dc", "#1e1e2e"],
      ["#45475a", "#f38ba8", "#a6e3a1", "#f9e2af", "#89b4fa", "#f5c2e7", "#94e2d5", "#bac2de"],
      ["#585b70", "#f7aec2", "#c2ecbf", "#fcd682", "#aeccfc", "#f398da", "#b1eae1", "#a6adc8"],
    ) }],
    ["solarized-light", { label: "Solarized Light", group: "light", colors: palette(
      ["#fdf6e3", "#657b83", "#657b83", "#eee8d5", "#eee8d5", "#586e75"],
      solarized.normal, solarized.bright,
    ) }],
    ["tango-light", { label: "Tango Light", group: "light", colors: palette(
      ["#ffffff", "#000000", "#000000", "#ffffff", "#c1deff", "#000000"],
      ["#000000", "#d81e00", "#5ea702", "#cfae00", "#427ab3", "#89658e", "#00a7aa", "#dbded8"],
      ["#686a66", "#f54235", "#99e343", "#fdeb61", "#84b0d8", "#bc94b7", "#37e6e8", "#f1f1f0"],
    ) }],
    ["one-half-light", { label: "One Half Light", group: "light", colors: palette(
      ["#fafafa", "#383a42", "#bfceff", "#383a42", "#bfceff", "#383a42"],
      ["#383a42", "#e45649", "#50a14f", "#c18401", "#0184bc", "#a626a4", "#0997b3", "#fafafa"],
      ["#4f525e", "#e06c75", "#98c379", "#e5c07b", "#61afef", "#c678dd", "#56b6c2", "#ffffff"],
    ) }],
    ["github-light", { label: "GitHub Light Default", group: "light", colors: palette(
      ["#ffffff", "#1f2328", "#0969da", "#0969da", "#1f2328", "#ffffff"],
      ["#1f2328", "#cf222e", "#116329", "#4d2d00", "#0969da", "#8250df", "#1b7c83", "#59636e"],
      ["#393f46", "#a40e26", "#1a7f37", "#633c01", "#218bff", "#a475f9", "#3192aa", "#818b98"],
    ) }],
    ["catppuccin-latte", { label: "Catppuccin Latte", group: "light", colors: palette(
      ["#eff1f5", "#4c4f69", "#dc8a78", "#eff1f5", "#dc8a78", "#eff1f5"],
      ["#bcc0cc", "#d20f39", "#40a02b", "#df8e1d", "#1e66f5", "#ea76cb", "#179299", "#5c5f77"],
      ["#acb0be", "#e7103f", "#46b02f", "#e49931", "#3878f6", "#ef95d7", "#19a1a8", "#6c6f85"],
    ) }],
  ]);
})();
