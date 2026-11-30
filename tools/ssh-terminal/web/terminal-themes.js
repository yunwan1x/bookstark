window.sshTerminalThemes = (() => {
  const ansiColors = [
    "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white",
    "brightBlack", "brightRed", "brightGreen", "brightYellow",
    "brightBlue", "brightMagenta", "brightCyan", "brightWhite",
  ];

  function palette(background, foreground, cursor, selectionBackground, normal, bright) {
    return {
      background, foreground, cursor, selectionBackground,
      ...Object.fromEntries([...normal, ...bright].map((color, i) => [ansiColors[i], color])),
    };
  }

  // Campbell, One Half and Solarized: github.com/microsoft/terminal
  // Dracula: github.com/dracula/windows-terminal
  // Nord: github.com/nordtheme/nord (Polar Night, Snow Storm and Aurora colors)
  // Catppuccin Latte: github.com/catppuccin/windows-terminal
  const solarized = {
    normal: ["#002b36", "#dc322f", "#859900", "#b58900", "#268bd2", "#d33682", "#2aa198", "#eee8d5"],
    bright: ["#073642", "#cb4b16", "#586e75", "#657b83", "#839496", "#6c71c4", "#93a1a1", "#fdf6e3"],
  };

  return new Map([
    ["default", { label: "defaultTheme", group: "darkThemes", colors: {
      background: "#080b10", foreground: "#d8e4f0", cursor: "#f8fafc",
    } }],
    ["campbell", { label: "Campbell", group: "darkThemes", colors: palette(
      "#0c0c0c", "#cccccc", "#ffffff", "#ffffff",
      ["#0c0c0c", "#c50f1f", "#13a10e", "#c19c00", "#0037da", "#881798", "#3a96dd", "#cccccc"],
      ["#767676", "#e74856", "#16c60c", "#f9f1a5", "#3b78ff", "#b4009e", "#61d6d6", "#f2f2f2"],
    ) }],
    ["dracula", { label: "Dracula", group: "darkThemes", colors: palette(
      "#282a36", "#f8f8f2", "#f8f8f2", "#44475a",
      ["#21222c", "#ff5555", "#50fa7b", "#f1fa8c", "#bd93f9", "#ff79c6", "#8be9fd", "#f8f8f2"],
      ["#6272a4", "#ff6e6e", "#69ff94", "#ffffa5", "#d6acff", "#ff92df", "#a4ffff", "#ffffff"],
    ) }],
    ["nord", { label: "Nord", group: "darkThemes", colors: palette(
      "#2e3440", "#d8dee9", "#d8dee9", "#434c5e",
      ["#3b4252", "#bf616a", "#a3be8c", "#ebcb8b", "#81a1c1", "#b48ead", "#88c0d0", "#e5e9f0"],
      ["#4c566a", "#bf616a", "#a3be8c", "#ebcb8b", "#81a1c1", "#b48ead", "#8fbcbb", "#eceff4"],
    ) }],
    ["one-half-dark", { label: "One Half Dark", group: "darkThemes", colors: palette(
      "#282c34", "#dcdfe4", "#ffffff", "#ffffff",
      ["#282c34", "#e06c75", "#98c379", "#e5c07b", "#61afef", "#c678dd", "#56b6c2", "#dcdfe4"],
      ["#5a6374", "#e06c75", "#98c379", "#e5c07b", "#61afef", "#c678dd", "#56b6c2", "#dcdfe4"],
    ) }],
    ["solarized-dark", { label: "Solarized Dark", group: "darkThemes", colors: palette(
      "#002b36", "#839496", "#ffffff", "#586e75",
      solarized.normal, solarized.bright,
    ) }],
    ["solarized-light", { label: "Solarized Light", group: "lightThemes", colors: palette(
      "#fdf6e3", "#657b83", "#002b36", "#2c4d57",
      solarized.normal, solarized.bright,
    ) }],
    ["one-half-light", { label: "One Half Light", group: "lightThemes", colors: palette(
      "#fafafa", "#383a42", "#4f525d", "#383a42",
      ["#383a42", "#e45649", "#50a14f", "#c18301", "#0184bc", "#a626a4", "#0997b3", "#fafafa"],
      ["#4f525d", "#df6c75", "#98c379", "#e4c07a", "#61afef", "#c577dd", "#56b5c1", "#ffffff"],
    ) }],
    ["catppuccin-latte", { label: "Catppuccin Latte", group: "lightThemes", colors: palette(
      "#eff1f5", "#4c4f69", "#dc8a78", "#acb0be",
      ["#5c5f77", "#d20f39", "#40a02b", "#df8e1d", "#1e66f5", "#ea76cb", "#179299", "#acb0be"],
      ["#acb0be", "#d20f39", "#40a02b", "#df8e1d", "#1e66f5", "#ea76cb", "#179299", "#bcc0cc"],
    ) }],
  ]);
})();
