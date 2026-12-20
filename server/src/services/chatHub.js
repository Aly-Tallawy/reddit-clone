// Lightweight in-memory Server-Sent Events (SSE) hub.
// Maps userId -> Set<Express Response> so a user can have multiple open tabs
// and receive new chat messages / read receipts instantaneously.
const clients = new Map();

const subscribe = (userId, res) => {
  const key = String(userId);
  if (!clients.has(key)) clients.set(key, new Set());
  clients.get(key).add(res);

  return () => {
    const set = clients.get(key);
    if (!set) return;
    set.delete(res);
    if (set.size === 0) clients.delete(key);
  };
};

const publish = (userIds, event, payload) => {
  const frame = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const id of new Set(userIds.map(String))) {
    const set = clients.get(id);
    if (!set) continue;
    for (const res of set) {
      try {
        res.write(frame);
      } catch {
        // Dead socket will be cleaned up by its close handler.
      }
    }
  }
};

const isOnline = (userId) => {
  const set = clients.get(String(userId));
  return Boolean(set && set.size > 0);
};

module.exports = { subscribe, publish, isOnline };
