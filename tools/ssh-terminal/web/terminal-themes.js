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
