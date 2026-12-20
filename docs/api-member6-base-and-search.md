# API Documentation: Base Server and Search (Member 6)

This document covers the shared base of the backend (server setup, error handling, API client conventions) and the **search** feature (full search across posts, communities, and users, plus live autocomplete suggestions).

- **Base URL (local):** `http://localhost:5000/api`
- **Format:** every request and response body is JSON.
- **Testing:** import `reddit-clone-member6.postman_collection.json` into Postman. It contains every request below with saved examples and automated tests.

## Conventions used by the whole API

### Authentication

Protected endpoints expect a header:

```
Authorization: Bearer <token>
```

The token is returned by the login endpoint (Member 1). The website's API client attaches it automatically (see "Frontend API client" below). **Search, autocomplete, and the health check are public** (`GET /api/search` uses optional auth so logged-in users also get their vote/saved/joined flags and have their hidden posts excluded).

### Error format

Every error has the same shape, so the frontend can always read `message`:

```json
{ "message": "Human-readable explanation" }
```

| Status | When | Example `message` |
|---|---|---|
| 400 | The request is invalid | `Search query is required` |
| 400 | The JSON body cannot be parsed | `Invalid JSON body` |
| 401 / 403 | Not logged in / not allowed (feature endpoints) | defined by each feature |
| 404 | No route matches the URL | `Not found: GET /api/does-not-exist` |
| 500 | Unexpected server failure | `Server error` |
| 502 / 503 | Explicit upstream/service failure (e.g. AI summary unavailable) | `AI service unavailable, try again` |

On an unexpected `500`, the real error is only written to the server log and internal details are never sent to the client. Explicit non-500 errors thrown by feature services (such as `502`/`503` AI provider errors) preserve their user-facing `message`.

---

## Endpoints

### GET `/api/health`

Checks that the server is running.

- **Auth:** none
- **Parameters:** none

**Response 200**

```json
{ "status": "ok" }
```

---

### GET `/api/search`

Searches **posts** (by `title` or `body`), **communities** (by `name` or `description`), and **users** (by `username` or `displayName`). Matching is **case-insensitive** and finds the text **anywhere** in the field (for example `panda` finds `Clever_Panda_939`).

- **Auth:** optional (guests can search; when logged in, hidden posts are excluded and posts include `myVote`, `joined`, `saved`, `hidden`)
- **Query parameters**

| Name | Type | Required | Rules |
|---|---|---|---|
| `q` | string | yes | Spaces at both ends are trimmed. After trimming it must be 1 to 50 characters. Optional leading `r/` or `u/` prefix (e.g. `r/pandalovers`, `u/Clever_Panda`) is stripped automatically. |
| `sort` | string | no | Applies to `posts`: `relevance` (default), `new`, or `top`. Any other value falls back to `relevance`. |

**Example request**

```
GET /api/search?q=panda&sort=relevance
```

**Response 200**

```json
{
  "users": [
    {
      "_id": "6b09fb9870967d505991f04f",
      "username": "Clever_Panda_939",
      "displayName": "Panda Fan",
      "avatarUrl": "https://example.com/avatar.png",
      "bio": "hello"
    }
  ],
  "communities": [
    {
      "_id": "6b0a1c2d3e4f5a6b7c8d9e0f",
      "name": "pandalovers",
      "description": "All about pandas",
      "memberCount": 12,
      "themeColor": "#FF4500",
      "createdAt": "2026-11-15T10:30:00.000Z"
    }
  ],
  "posts": [
    {
      "_id": "6b0a99999999999999999999",
      "type": "text",
      "title": "Why pandas are awesome",
      "body": "Fun facts about giant pandas...",
      "author": { "_id": "6b09fb9870967d505991f04f", "username": "Clever_Panda_939", "avatarUrl": "" },
      "community": { "_id": "6b0a1c2d3e4f5a6b7c8d9e0f", "name": "pandalovers", "themeColor": "#FF4500" },
      "score": 5,
      "commentCount": 2,
      "myVote": 0,
      "joined": false,
      "saved": false,
      "hidden": false,
      "createdAt": "2026-12-01T12:00:00.000Z"
    }
  ]
}
```

| Field | Notes |
|---|---|
| `users` | Up to 10. Matches `username` or `displayName` (`username` matches ranked first). Public fields only: `_id`, `username`, `displayName`, `avatarUrl`, `bio`. |
| `communities` | Up to 10. Matches `name` or `description`. **Name matches are ranked ahead of description-only matches**; within each group, results are ordered by `memberCount` (largest first), then `createdAt` (newest first). Fields: `_id`, `name`, `description`, `memberCount`, `themeColor`, `createdAt`. |
| `posts` | Up to 10 visible posts (`status` not `removed` or `deleted`, excluding the viewer's hidden posts). Matches `title` or `body`. Under `relevance`, title matches rank ahead of body-only matches (ties broken by `score`, then `createdAt`). Includes populated `author`, `community`, `commentCount`, vote tallies, and reader flags. |

If nothing matches, the response is still **200** with empty lists:

```json
{ "users": [], "communities": [], "posts": [] }
```

**Errors**

| Status | Body | Cause |
|---|---|---|
| 400 | `{ "message": "Search query is required" }` | `q` missing, empty, repeated as an array, or only spaces |
| 400 | `{ "message": "Search query is too long" }` | `q` longer than 50 characters after trimming |

---

### GET `/api/search/suggest`

Fast, lightweight autocomplete endpoint used by the header search bar as the user types. Returns up to 5 matching communities and 5 matching users without running post aggregations.

- **Auth:** none (public)
- **Query parameters:** `q` (same validation rules as `GET /api/search`)

**Example request**

```
GET /api/search/suggest?q=panda
```

**Response 200**

```json
{
  "communities": [
    {
      "_id": "6b0a1c2d3e4f5a6b7c8d9e0f",
      "name": "pandalovers",
      "memberCount": 12,
      "themeColor": "#FF4500"
    }
  ],
  "users": [
    {
      "_id": "6b09fb9870967d505991f04f",
      "username": "Clever_Panda_939",
      "displayName": "Panda Fan",
      "avatarUrl": "https://example.com/avatar.png"
    }
  ]
}
```

**Design decisions (and why)**

1. **Validation middleware** (`middleware/validate.js`). Bad requests are rejected before any database work happens.
2. **Escaped pattern characters.** The text is converted so characters like `.`, `*`, `(` and `+` are searched as plain text, preventing regex injection / ReDoS.
3. **Whitelisted fields.** Only public fields leave the server: `email`, `password`, `role`, `creator`, `nameLower`, and `summaryHash` are never exposed.
4. **Separate lightweight `/suggest` endpoint.** Keystroke autocomplete skips post `$lookup` aggregations so typing stays fast and responsive (debounced 200 ms on the client).
5. **Parallel queries.** Posts, communities, and users are queried at the same time (`Promise.all`).
6. **Moderation & privacy respected.** Moderator-removed posts, deleted posts, and the signed-in user's hidden posts never appear in search results.
7. **Known trade-off.** A "contains" match cannot use a standard B-tree index. That is fine at this project's scale; to scale further, use MongoDB text or Atlas Search indexes.

---

## Frontend API client (`client/src/api.js`)

All pages call the server through one helper, `api(path, { method, body })`.

- **Base URL:** `VITE_API_URL` from the environment, or `http://localhost:5000/api` by default.
- **Token:** read from `localStorage` and sent as `Authorization: Bearer <token>` when present.
- **Errors:** if the response is not OK, it throws an `Error` whose `message` is the server's `message`, with `err.status` and `err.data`.
- **Empty bodies:** a response with no JSON body does not crash the helper.

## Server startup (`server/src/server.js`, `server/src/app.js`)

1. `.env` is loaded first.
2. The database connects **before** the server starts listening.
3. Middleware order in `app.js`: CORS (`CLIENT_URL`), JSON body parsing, feature routers, 404 handler, and last the error handler.
