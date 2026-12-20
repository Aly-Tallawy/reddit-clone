// Keep this order stable so existing communities retain their assigned palette.
const palettes = [
  // Accent, light surface, hover
  ["#4B5563", "#F0F2F4", "#DFE4E9"], // Slate Grey
  ["#245C9C", "#EAF1FA", "#D5E3F4"], // Ocean Blue
  ["#28694F", "#E9F3ED", "#D2E7DB"], // Forest Green
  ["#72509F", "#F1ECF8", "#E5D9F3"], // Soft Purple
  ["#8C5B23", "#F9F1E5", "#F0E1C9"], // Warm Amber
  ["#9B4460", "#FAEDF1", "#F1D7E0"], // Muted Rose
];

function paletteForId(id) {
  let hash = 0;
  for (const char of String(id ?? "")) {
    hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  }
  return palettes[hash % palettes.length];
}

function rgb(hex) {
  return hex.slice(1).match(/../g).map(channel => parseInt(channel, 16));
}

function luminance(channels) {
  const [r, g, b] = channels.map(value => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function communityPalette(community) {
  const color = community?.themeColor;
  if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color)) {
    return paletteForId(community?._id);
  }

  // Pair a custom accent with the closest preset's surface and hover colors.
  let channels = rgb(color);
  const distance = ([accent]) => rgb(accent).reduce(
    (sum, value, i) => sum + (value - channels[i]) ** 2, 0
  );
  const closest = palettes.reduce((a, b) => distance(a) <= distance(b) ? a : b);
  if (closest[0] === color.toUpperCase()) return closest;

  // The accent is used for text on white and behind white submit labels.
  while (1.05 / (luminance(channels) + 0.05) < 4.5) {
    channels = channels.map(value => Math.floor(value * 0.95));
  }
  const accent = "#" + channels.map(value => value.toString(16).padStart(2, "0")).join("");
  return [accent, closest[1], closest[2]];
}

// The pills keep the community's tint in both themes: the accent is mixed into
// the current theme's surface (white in light mode, near-black in dark mode).
// The palette's own light surface/hover are only kept as a fallback for
// browsers without color-mix().
export function postDetailTheme(community) {
  const [accent, surface, hover] = communityPalette(community);
  const tint = (percent, fallback) =>
    typeof CSS !== "undefined" && CSS.supports?.("color", "color-mix(in srgb, red 50%, white)")
      ? `color-mix(in srgb, ${accent} ${percent}%, var(--surface))`
      : fallback;
  return {
    "--detail-accent": accent,
    "--detail-surface": tint(12, surface),
    "--detail-hover": tint(22, hover),
  };
}
