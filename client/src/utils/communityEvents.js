// Tells every listener (the sidebar) that the reader's list of communities changed:
// they joined, left or created one. Same idea as the "themechange" event in theme.js.
export const COMMUNITIES_EVENT = "communitieschange";

export function notifyCommunitiesChanged() {
  window.dispatchEvent(new Event(COMMUNITIES_EVENT));
}
