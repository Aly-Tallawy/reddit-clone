// Each tab owns its verified user. Only the existing token is shared by the browser.
export function createAuthSession(browser, api) {
  const storage = browser.localStorage;
  const readToken = () => storage.getItem('token');
  let token;
  let revision = 0;
  let snapshot = { user: null, loading: true };
  const listeners = new Set();

  function publish(user, loading = false) {
    snapshot = { user, loading };
    for (const notify of listeners) notify();
  }

  async function sync() {
    // Read the latest value even when several storage events were queued.
    const next = readToken();
    if (next === token) return;
    token = next;
    const current = ++revision;
    publish(null, Boolean(next));
    if (!next) return;

    try {
      const { user } = await api('/auth/me');
      if (current === revision && next === readToken()) publish(user);
    } catch (error) {
      if (current !== revision || next !== readToken()) return;
      if (error.status === 401) {
        storage.removeItem('token');
        token = null;
      } else {
        // Retry temporary network failures when the tab resumes.
        token = undefined;
      }
      publish(null);
    }
  }

  function onStorage(event) {
    if (event.key === 'token' || event.key === null) sync();
  }

  function subscribe(notify) {
    listeners.add(notify);
    browser.addEventListener('storage', onStorage);
    browser.addEventListener('pageshow', sync);
    browser.addEventListener('focus', sync);
    browser.document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      listeners.delete(notify);
      if (listeners.size) return;
      browser.removeEventListener('storage', onStorage);
      browser.removeEventListener('pageshow', sync);
      browser.removeEventListener('focus', sync);
      browser.document.removeEventListener('visibilitychange', sync);
      ++revision;
      token = undefined;
    };
  }

  async function authenticate(path, body) {
    const current = ++revision;
    const previous = readToken();
    const data = await api(path, { method: 'POST', body });
    if (current !== revision || previous !== readToken()) return;
    storage.setItem('token', data.token);
    token = data.token;
    publish(data.user);
    return data.user;
  }

  function logout() {
    if (token !== readToken()) return sync();
    // Start the stateless logout request with the old token, without waiting on it.
    api('/auth/logout', { method: 'POST' }).catch(() => {});
    storage.removeItem('token');
    sync();
  }

  function updateUser(updated) {
    if (snapshot.user?._id === updated._id && token === readToken()) publish(updated);
  }

  return {
    subscribe,
    getSnapshot: () => snapshot,
    login: (email, password) => authenticate('/auth/login', { email, password }),
    register: (signupToken, username, password) =>
      authenticate('/auth/register', { signupToken, username, password }),
    logout,
    updateUser,
  };
}
