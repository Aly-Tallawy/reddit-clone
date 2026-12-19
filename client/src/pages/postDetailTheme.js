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

function luminance(channels) {
  const [r, g, b] = channels.map(value => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function rgb(color) {
  return color.slice(1).match(/../g).map(channel => parseInt(channel, 16));
}

function hex(channels) {
  return "#" + channels.map(value => value.toString(16).padStart(2, "0")).join("");
}

function readableAccent(color, darkBackground) {
  let channels = rgb(color);
  const background = darkBackground ? luminance(darkBackground) : 1;
  const contrast = () => {
    const foreground = luminance(channels);
    return darkBackground
      ? (foreground + 0.05) / (background + 0.05)
      : (background + 0.05) / (foreground + 0.05);
  };

  while (contrast() < (darkBackground ? 5 : 7)) {
    channels = channels.map(value =>
      darkBackground ? Math.ceil(value + (255 - value) * 0.05) : Math.floor(value * 0.95)
    );
  }
  return hex(channels);
}

function darkPalette(color) {
  const channels = rgb(color);
  const low = Math.min(...channels);
  const high = Math.max(...channels);
  // Preserve hue while bounding brightness. Limit amplification for slate and near-greys.
  const midpoint = (high + low) / 2;
  const range = Math.max(80, high - low);
  const shade = (lightness, spread) => channels.map(channel =>
    Math.round(lightness + (channel - midpoint) * spread / range)
  );
  // Keep large areas near black and reserve stronger tints for controls.
  const hover = shade(47, 38);
  return {
    "--community-page-dark": hex(shade(19, 10)),
    "--community-surface-dark": hex(shade(30, 18)),
    "--community-action-dark": hex(shade(39, 32)),
    "--community-hover-dark": hex(hover),
    // The hover surface is the lightest background used for accent text.
    "--community-accent-dark": readableAccent(color, hover),
  };
}

export function postDetailTheme(community) {
  const color = community?.themeColor;
  if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color)) {
    const [accent, surface, hover] = paletteForId(community?._id);
    return {
      "--community-color": accent,
      "--community-accent-light": accent,
      ...darkPalette(accent),
      "--community-surface-light": surface,
      "--community-hover-light": hover,
    };
  }

  return {
    "--community-color": color,
    "--community-accent-light": readableAccent(color),
    ...darkPalette(color),
  };
}
