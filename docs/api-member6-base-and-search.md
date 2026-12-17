# API Documentation: Base Server and Search (Member 6)

This document covers the shared base of the backend (server setup, error handling, API client conventions) and the **search** feature. The other members document their own endpoints in the same style.

- **Base URL (local):** `http://localhost:5000/api`
- **Format:** every request and response body is JSON.
- **Testing:** import `reddit-clone-member6.postman_collection.json` into Postman. It contains every request below with saved examples and automated tests.

## Conventions used by the whole API

### Authentication

Protected endpoints expect a header:

```
Authorization: Bearer <token>
```

The token is returned by the login endpoint (Member 1). The website's API client attaches it automatically (see "Frontend API client" below). **Search and the health check are public.**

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

Searches users (by `username`) and communities (by `name` or `description`). Matching is **case-insensitive** and finds the text **anywhere** in the field (for example `panda` finds `Clever_Panda_939`).

- **Auth:** none (guests can search)
- **Query parameters**

| Name | Type | Required | Rules |
|---|---|---|---|
| `q` | string | yes | Spaces at both ends are trimmed. After trimming it must be 1 to 50 characters. |

**Example request**

```
GET /api/search?q=panda
```

**Response 200**

```json
{
  "users": [
    {
      "_id": "6b09fb9870967d505991f04f",
      "username": "Clever_Panda_939",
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
      "createdAt": "2026-11-15T10:30:00.000Z"
    }
  ]
}
```

| Field | Notes |
|---|---|
| `users` | Up to 10. Matches `username`. Fields: `_id`, `username`, `avatarUrl`, `bio`. `avatarUrl` and `bio` can be empty or missing if the user never set them. |
| `communities` | Up to 10. Matches `name` or `description`. **Name matches are ranked ahead of description-only matches**; within each group, results are ordered by `memberCount` (largest first), then `createdAt` (newest first). Fields: `_id`, `name`, `description`, `memberCount`, `createdAt`. *(Returns `[]` safely if the `Community` model is not yet merged.)* |

If nothing matches, the response is still **200** with two empty lists (no match is not an error):

```json
{ "users": [], "communities": [] }
```

**Errors**

| Status | Body | Cause |
|---|---|---|
| 400 | `{ "message": "Search query is required" }` | `q` missing, empty, repeated as an array, or only spaces |
| 400 | `{ "message": "Search query is too long" }` | `q` longer than 50 characters after trimming |

**Design decisions (and why)**

1. **Validation middleware** (`middleware/validate.js`). Bad requests are rejected before any database work happens.
2. **Escaped pattern characters.** The text is converted so characters like `.`, `*`, `(` and `+` are searched as plain text. Without this, a visitor could send a crafted pattern that makes the database do a huge amount of work (regex injection).
3. **Whitelisted fields.** The query selects only public fields. `email`, `password`, and other private user fields, plus community `creator` and `nameLower`, never leave the server.
4. **Limits & ranking.** Users are capped at 10. Communities fetch up to 20 candidates ordered by `memberCount` and `createdAt`, then rank `name` matches ahead of `description`-only matches before returning at most 10.
5. **Parallel queries.** Users and communities are searched at the same time (`Promise.all`).
6. **Public route.** No login check, because Reddit lets guests search.
7. **Known trade-off.** A "contains" match cannot use a standard B-tree index. That is fine at this project's scale. To scale it, match prefixes using the indexed `nameLower` field or a MongoDB text/Atlas Search index.

---

## Frontend API client (`client/src/api.js`)

All pages call the server through one helper, `api(path, { method, body })`.

- **Base URL:** `VITE_API_URL` from the environment, or `http://localhost:5000/api` by default. Changing one variable points the whole app at a deployed server.
- **Token:** read from `localStorage` and sent as `Authorization: Bearer <token>` when present.
- **Errors:** if the response is not OK, it throws an `Error` whose `message` is the server's `message`, with `err.status` (the HTTP status) and `err.data` (the full body). Pages use `try/catch` and can branch on `err.status`, for example showing "not found" on 404.
- **Empty bodies:** a response with no JSON body does not crash the helper.

## Server startup (`server/src/server.js`, `server/src/app.js`)

1. `.env` is loaded first.
2. The database connects **before** the server starts listening. If the connection fails, the process logs the reason and exits, because a server without a database is useless.
3. Middleware order in `app.js`: CORS (allowed origin comes from `CLIENT_URL`), JSON body parsing, the feature routers, then the 404 handler, and last the error handler. The error handlers must be last so they catch anything the routers did not.
