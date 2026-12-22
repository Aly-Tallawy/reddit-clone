import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthSession } from '../src/context/authSession.js';

const alice = { _id: 'alice' };
const bob = { _id: 'bob' };

// Storage changes notify other windows only, just like the browser.
function setup(t) {
  const windows = [];
  let token = null;
  function tab(api) {
    const browser = new EventTarget();
    browser.document = new EventTarget();
    windows.push(browser);
    function write(value, key) {
      token = value;
      for (const other of windows) {
        if (other !== browser) other.dispatchEvent(Object.assign(new Event('storage'), { key }));
      }
    }
    browser.localStorage = {
      getItem: () => token,
      setItem: (key, value) => write(value, key),
      removeItem: key => write(null, key),
      clear: () => write(null, null),
    };
    const session = createAuthSession(browser, api);
    t.after(session.subscribe(() => {}));
    return { browser, ...session };
  }
  return { tab, missedChange(value) { token = value; } };
}

test('login, account switch, logout and registration propagate across tabs', async t => {
  const { tab } = setup(t);
  const a = tab(async (path, { body }) => {
    if (path === '/auth/logout') throw new Error('offline');
    const user = body.email === 'bob@example.test' ? bob : alice;
    return { user, token: user._id };
  });
  const b = tab(async () => ({ user: b.browser.localStorage.getItem('token') === 'alice' ? alice : bob }));
  await a.login('alice@example.test', 'password');
  assert.equal(b.getSnapshot().user, alice);
  await a.login('bob@example.test', 'password');
  assert.equal(b.getSnapshot().user, bob);
  b.updateUser(alice);
  assert.equal(b.getSnapshot().user, bob);
  a.logout();
  for (const session of [a, b]) assert.deepEqual(session.getSnapshot(), { user: null, loading: false });
  await a.register('signup', 'alice', 'password');
  assert.equal(b.getSnapshot().user, alice);
  a.browser.localStorage.clear();
  assert.equal(b.getSnapshot().user, null);
});

test('a late verification cannot restore a logged-out user or remove a newer token', async t => {
  const { tab } = setup(t);
  const a = tab();
  const requests = [];
  const b = tab(() => {
    const request = Promise.withResolvers();
    requests.push(request);
    return request.promise;
  });
  const storage = a.browser.localStorage;
  storage.setItem('token', 'alice');
  storage.removeItem('token');
  requests[0].resolve({ user: alice });
  await Promise.resolve();
  assert.deepEqual(b.getSnapshot(), { user: null, loading: false });
  storage.setItem('token', 'alice');
  storage.setItem('token', 'bob');
  requests[2].resolve({ user: bob });
  requests[1].reject({ status: 401 });
  await Promise.resolve();
  assert.equal(storage.getItem('token'), 'bob');
  assert.equal(b.getSnapshot().user, bob);
  storage.setItem('token', 'invalid');
  assert.deepEqual(b.getSnapshot(), { user: null, loading: true });
  requests[3].reject({ status: 401 });
  await Promise.resolve();
  assert.equal(storage.getItem('token'), null);
  assert.deepEqual(b.getSnapshot(), { user: null, loading: false });
});

test('resuming a tab reconciles missed login and logout events', async t => {
  const { tab, missedChange } = setup(t);
  const a = tab(async () => ({ user: alice }));
  missedChange('alice');
  a.browser.dispatchEvent(new Event('pageshow'));
  await Promise.resolve();
  assert.equal(a.getSnapshot().user, alice);
  missedChange(null);
  a.browser.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(a.getSnapshot().user, null);
});

test('a slow login cannot overwrite another tab’s newer session', async t => {
  const { tab } = setup(t);
  const login = Promise.withResolvers();
  const a = tab(path => path === '/auth/login' ? login.promise : Promise.resolve({ user: bob }));
  const b = tab(async () => ({ token: 'bob', user: bob }));
  const pending = a.login('alice@example.test', 'password');
  await b.login('bob@example.test', 'password');
  login.resolve({ token: 'alice', user: alice });
  await pending;
  assert.equal(a.browser.localStorage.getItem('token'), 'bob');
  assert.equal(a.getSnapshot().user, bob);
  assert.equal(b.getSnapshot().user, bob);
});
