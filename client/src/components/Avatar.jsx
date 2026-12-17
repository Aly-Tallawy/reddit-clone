import { useState } from "react";

const COLORS = [
  "#0dd3bb",
  "#ff4500",
  "#0079d3",
  "#ffb000",
  "#46d160",
  "#7193ff",
  "#ff66ac",
];

// same username -> same colour, every time
function colorFor(name = "") {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length];
}

export default function Avatar({ user, size = 32, className = "" }) {
  const [broken, setBroken] = useState(false);
  const name = user?.username || "?";

  if (user?.avatarUrl && !broken) {
    return (
      <img
        src={user.avatarUrl}
        alt=""
        width={size}
        height={size}
        className={`avatar ${className}`}
        onError={() => setBroken(true)}
      />
    );
  }

  return (
    <span
      className={`avatar avatar-default ${className}`}
      style={{
        width: size,
        height: size,
        background: colorFor(name),
        fontSize: size * 0.45,
      }}
      aria-hidden="true"
    >
      {name[0].toUpperCase()}
    </span>
  );
}
