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

// Leave contrast headroom for text on tinted surfaces and hover states.
function readableAccent(color, dark) {
  let channels = color.slice(1).match(/../g).map(channel => parseInt(channel, 16));
  // Match the light and dark --surface values in theme.css.
  const background = dark ? luminance([14, 17, 19]) : 1;
  const contrast = () => {
    const foreground = luminance(channels);
    return dark
      ? (foreground + 0.05) / (background + 0.05)
      : (background + 0.05) / (foreground + 0.05);
  };

  while (contrast() < 7) {
    channels = channels.map(value =>
      dark ? Math.ceil(value + (255 - value) * 0.05) : Math.floor(value * 0.95)
    );
  }
  return "#" + channels.map(value => value.toString(16).padStart(2, "0")).join("");
}

export function postDetailTheme(community) {
  const color = community?.themeColor;
  if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color)) {
    const [accent, surface, hover] = paletteForId(community?._id);
    return {
      "--community-color": accent,
      "--community-accent-light": accent,
      "--community-accent-dark": readableAccent(accent, true),
      "--community-surface-light": surface,
      "--community-hover-light": hover,
    };
  }

  return {
    "--community-color": color,
    "--community-accent-light": readableAccent(color, false),
    "--community-accent-dark": readableAccent(color, true),
  };
}
