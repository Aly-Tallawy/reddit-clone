// BroadcastChannel reaches other tabs, while local listeners cover this tab.
const channel = typeof BroadcastChannel === "function"
  ? new BroadcastChannel("view-updates")
  : null;
if (import.meta.hot) import.meta.hot.dispose(() => channel?.close());

const events = new EventTarget();
function dispatch({ type, detail }) {
  events.dispatchEvent(new CustomEvent(type, { detail }));
}
channel?.addEventListener("message", ({ data }) => dispatch(data));

export function publish(type, detail) {
  dispatch({ type, detail });
  channel?.postMessage({ type, detail });
}

export function subscribe(type, callback) {
  const listener = ({ detail }) => callback(detail);
  events.addEventListener(type, listener);
  return () => events.removeEventListener(type, listener);
}
