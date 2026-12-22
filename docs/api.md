# API Documentation

Base address: `http://localhost:5000/api`

Rules that apply to every endpoint:

- All answers are JSON.
- Every error answers with `{ "message": "..." }`.
- "Login: required" means the request must carry the header `Authorization: Bearer <token>`. A missing or invalid token answers `401 { "message": "Not logged in" }`.
- "Login: optional" means the endpoint works without a token, but answers extra details when one is sent.

## Endpoint index

| Area | Owner | Base path | Section |
|---|---|---|---|
| Sign-up, login, password reset | Member 1 | `/api/auth` | Accounts and Profiles |
| Profiles, follows, saved, hidden, history | Member 1 | `/api/users` | Accounts and Profiles |
| Communities, membership, moderation | Member 2 | `/api/communities` | Communities and Moderation |
| Posts and feeds | Member 3 | `/api/posts` | Posts, Feed and Uploads |
| Upload signatures (Cloudinary) | Member 3 | `/api/uploads` | Posts, Feed and Uploads |
| Votes | Member 4 | `/api/votes` | Votes and AI Summary |
| AI post summary | Member 4 | `/api/ai` | Votes and AI Summary |
| Comments and comment votes | Member 5 | `/api/comments` | Comments |
| Health check and search | Member 6 | `/api/health`, `/api/search` | Base Server and Search |
| Private chat | Bonus | `/api/chat` | Chat |
| Mini games and leaderboards | Extra | `/api/games` | Mini Games and Leaderboard |
| Ask the community (RAG) | Extra | `/api/ask` | Ask the Community |

## Template for every member

Copy this block for each endpoint you own, and keep your endpoints under your own heading.

```
### METHOD /api/your-path
One line saying what it does.
- Login: required / optional / none
- Body: { "field": "type" }   (or: none)
- Success: 200 { ... }
- Errors:
  - 400 what makes it invalid
  - 404 what was not found
```

---

# Communities and Moderation (Member 2)

A community is a group that users can create and join.
A membership is one row saying "this user belongs to this community", with the role `member` or `moderator`.

A community can have **more than one moderator**. The user who created it is the **owner**:
the owner is always a moderator, can never be demoted, and can never leave. Any moderator can
promote a member; only the owner can demote a moderator back to a member. The owner is stored
in the community's `creator` field. Every other permission check reads the role from the
membership row, never from `creator`.

The community object looks like this in every answer below:

```json
{
  "_id": "6b0b3a966940a74f5fdb624c",
  "name": "cats_club",
  "nameLower": "cats_club",
  "description": "All about cats",
  "topic": "Games",
  "isMature": false,
  "themeColor": "#FF4500",
  "iconUrl": "",
  "bannerUrl": "",
  "rules": [ { "title": "Be civil", "description": "No personal attacks." } ],
  "creator": "6b088aca87635b880a2e717e",
  "memberCount": 1,
  "createdAt": "2026-11-28T20:33:26.810Z",
  "updatedAt": "2026-11-28T20:33:26.810Z"
}
```

`topic` is one of the subjects listed at the bottom of this section. `isMature` marks a community as 18+.
`themeColor` is empty until a moderator sets one. An empty value means "no colour chosen", and other pages fall back to their own default.
`iconUrl` and `bannerUrl` are the community logo and banner (empty until a moderator uploads one). `rules` is the community's numbered rules list, shown on the community page.

### POST /api/communities

Create a community. The creator becomes its first member and its moderator in the same request.

- Login: required
- Body:

```json
{
  "name": "cats_club",
  "description": "All about cats",
  "topic": "Games",
  "isMature": false
}
```

- `name`: 3 to 21 characters, letters, digits and underscore only. It cannot be changed after creation. These names are reserved and refused: `mine`, `new`, `all`, `popular`, `search`, `submit`, `admin`.
- `description`: required, up to 500 characters.
- `topic`: required, and must be one of the subjects listed at the end of this section.
- `isMature`: optional, true or false, defaults to false.
- Success: `201 { "community": { ..., "memberCount": 1 } }`
- Errors:
  - `400 Name is required`
  - `400 Name must be at least 3 characters`
  - `400 Name must be at most 21 characters`
  - `400 Letters, numbers and underscores only`
  - `400 That name is reserved`
  - `400 Description must be text`
  - `400 Description is required`
  - `400 Description must be at most 500 characters`
  - `400 Pick a topic from the list`
  - `400 Mature must be true or false`
  - `401 Not logged in`
  - `409 A community named r/<name> already exists`

Names are unique ignoring case, so `Cats_Club` is refused when `cats_club` exists.

### GET /api/communities/mine

The communities the logged-in user belongs to, each with that user's role. Useful for a sidebar, or for a feed limited to joined communities.

- Login: required
- Body: none
- Success:

```json
{ "communities": [ { "...community fields": "...", "role": "moderator" } ] }
```

- Errors:
  - `401 Not logged in`

This path is declared before `/:name` in the router, so `mine` is never read as a community name.

### GET /api/communities/:name

One community, found by name ignoring case, plus where the current user stands in it.

- Login: optional
- Body: none
- Success:

```json
{
  "community": { "...": "..." },
  "moderator": "Aly_Tallawy2006",
  "isMember": true,
  "isModerator": true,
  "isCreator": true
}
```

- `moderator` is the owner's username, or `null` if that user no longer exists.
- `isMember`, `isModerator` and `isCreator` are all `false` when no token is sent.
- `isCreator` tells the page whether to show the "Remove moderator" button.
- Errors:
  - `404 Community not found`

### PATCH /api/communities/:name

Change the community's settings. Only the moderator may do this, and the name can never change.

- Login: required, and the caller must be the moderator
- Body: either field may be left out

```json
{
  "description": "All about cats",
  "topic": "Games",
  "isMature": false,
  "themeColor": "#0079D3",
  "icon": { "url": "https://res.cloudinary.com/...", "publicId": "..." },
  "banner": null,
  "rules": [ { "title": "Be civil", "description": "No personal attacks." } ]
}
```

- Any field may be left out. Only the ones sent are changed.
- `themeColor`: a 6-digit hex colour such as `#FF4500`, or an empty string to clear it.
- `topic`: one of the subjects listed at the end of this section.
- `icon` and `banner`: `{ "url", "publicId" }` from an upload signed with kind `community-icon` or `community-banner`, or `null` to remove it. The old file is deleted from Cloudinary after a successful save.
- `rules`: the whole list, replacing the old one. Each rule has a `title` (up to 100 characters) and an optional `description` (up to 500).
- Success: `200 { "community": { ... } }` with the new values
- Errors:
  - `400 Description must be text`
  - `400 Topic must be text`
  - `400 Mature must be true or false`
  - `400 Pick a topic from the list`
  - `400 Colour must be text`
  - `400 Colour must be a hex value like #FF4500`
  - `400 The image must be uploaded through this site`
  - `400 Rules must be a list of { title, description }`
  - `400 A rule needs a title`, `400 A rule title must be at most 100 characters`, `400 A rule description must be at most 500 characters`
  - `401 Not logged in`
  - `403 Only the moderator can do this`
  - `404 Community not found`

### POST /api/communities/:name/join

The logged-in user joins the community. The member count goes up by one.

- Login: required
- Body: none
- Success: `200 { "community": { ... }, "isMember": true }` with the member count already updated
- Errors:
  - `401 Not logged in`
  - `404 Community not found`
  - `409 You are already a member of this community`

A unique index on (user, community) is what blocks a second membership, so two requests arriving at the same moment cannot both succeed. The member count is changed with `$inc` inside the database, so it stays correct under simultaneous joins.

### POST /api/communities/:name/leave

The logged-in user leaves the community. The member count goes down by one.

- Login: required
- Body: none
- Success: `200 { "community": { ... }, "isMember": false }`
- Errors:
  - `401 Not logged in`
  - `403 The owner cannot leave the community`
  - `403 The last moderator cannot leave the community`
  - `404 Community not found`
  - `409 You are not a member of this community`

The owner can never leave, so a community always has someone responsible for it. A promoted
moderator may leave, but only while at least one other moderator stays behind.

### GET /api/communities/:name/members

Everyone inside the community, with their role. Private: only a moderator may read it.

- Login: required, and the caller must be a moderator of this community
- Body: none
- Success:

```json
{
  "members": [
    { "username": "alice", "role": "moderator", "joinedAt": "2026-01-01T00:00:00.000Z", "isCreator": true },
    { "username": "bob",   "role": "moderator", "joinedAt": "2026-01-02T00:00:00.000Z", "isCreator": false },
    { "username": "carol", "role": "member",    "joinedAt": "2026-01-03T00:00:00.000Z", "isCreator": false }
  ]
}
```

- Order: the owner first, then the other moderators, then the oldest members.
- Only the username is returned. No email and no password hash can leak out of this endpoint.
- Errors:
  - `401 Not logged in`
  - `403 Only the moderator can do this`
  - `404 Community not found`

### PATCH /api/communities/:name/members/:username

Promote a member to moderator, or demote a moderator back to a member.

- Login: required, and the caller must be a moderator of this community
- Body: `{ "role": "moderator" }` or `{ "role": "member" }`
- Success: `200 { "username": "carol", "role": "moderator" }`
- Errors:
  - `400 Role must be member or moderator`
  - `401 Not logged in`
  - `403 Only the moderator can do this`
  - `403 Only the owner can remove a moderator`
  - `403 The owner cannot be removed as moderator`
  - `404 Community not found`
  - `404 That user is not a member of this community`
  - `409 That user is already a moderator`

Rules:

- Any moderator can promote a member. Only the owner can demote. Without that, two moderators
  could demote each other in a loop and the community could end up with nobody in charge.
- The owner can never be demoted.
- The username is matched exactly, because usernames are stored exactly as the user typed them.
- A user who does not exist and a user who exists but is not inside get the **same** `404`,
  so this endpoint cannot be used to discover which usernames are taken.
- The moderator check runs before the body is read, so a stranger learns nothing.

### DELETE /api/communities/:name/posts/:postId

The moderator removes a post from their own community. The post is not erased: its `status` becomes `removed`, and the lists stop showing it. This matches how Reddit works, and it can be undone later.

- Login: required, and the caller must be the moderator of this community
- Body: none
- Success: `200 { "message": "Post removed", "postId": "...", "status": "removed" }`
- Errors:
  - `400 Invalid post id`
  - `401 Not logged in`
  - `403 Only the moderator can do this`
  - `404 Community not found`
  - `404 Post not found in this community`
  - `409 This post is already removed`

The moderator check runs before anything else, so someone who is not the moderator gets the same `403` whatever they send and cannot use the answers to find out which posts exist.

### DELETE /api/communities/:name/comments/:commentId

The same, for a comment. The comment's community is found through the post it belongs to.

- Login: required, and the caller must be the moderator of this community
- Body: none
- Success: `200 { "message": "Comment removed", "commentId": "...", "status": "removed" }`
- Errors:
  - `400 Invalid comment id`
  - `401 Not logged in`
  - `403 Only the moderator can do this`
  - `404 Community not found`
  - `404 Comment not found in this community`
  - `409 This comment is already removed`

A removed comment keeps its place in the thread so its replies stay attached, and is shown as `[removed by moderator]`.

### Helpers other controllers can reuse

`server/src/controllers/communityController.js` also exports:

- `isModerator(userId, communityId)` - true when that user is the moderator, read from the membership table.
- `getMembership(userId, communityId)` - the membership row, or null.
- `findByName(name)` - the community, found case-insensitively.

### The topic list

A community's `topic` must be one of these, or an empty string for a community made before topics existed:

Anime & Cosplay, Art, Business & Finance, Collectibles & Other Hobbies, Education & Career, Fashion & Beauty, Food & Drinks, Games, Health, Home & Garden, Humanities & Law, Identity & Relationships, Internet Culture, Movies & TV, Music, Nature & Outdoors, News & Politics, Places & Travel, Pop Culture, Q&As & Stories, Reading & Writing, Sciences, Spooky, Sports, Technology, Vehicles, Wellness, Adult Content, Mature Topics.

The list lives in the enum on the `topic` field in `server/src/models/Community.js`, and is repeated in `client/src/pages/CreateCommunity.jsx` so the chips can be drawn without an extra request. Change both together.

---

# Accounts and Profiles (Member 1)

Sign-up is a three-step flow, like Reddit's: the email is proved first with a 6-digit code, then the account is created with a short-lived **signup token**. Login answers a JWT that the website sends as `Authorization: Bearer <token>` on every protected request.

The user object in every answer below never contains the password hash, reset token or reset expiry (the model strips them):

```json
{
  "_id": "6b088aca87635b880a2e717e",
  "username": "alice_dev",
  "email": "alice@example.com",
  "displayName": "Alice",
  "bio": "Building things for the web.",
  "avatarUrl": "",
  "bannerUrl": "",
  "role": "user",
  "gender": "",
  "interests": ["Technology", "Games", "Music", "Art", "Sciences"],
  "onboarded": true,
  "karma": 185,
  "createdAt": "2026-11-26T18:00:00.000Z",
  "updatedAt": "2026-12-20T10:00:00.000Z"
}
```

## Sign-up

### POST /api/auth/signup/start

Sends a 6-digit code to the email. The code is stored only as a keyed hash and expires after 10 minutes.

- Login: none
- Body: `{ "email": "alice@example.com" }`
- Success: `200 { "message": "Code sent", "retryIn": 30 }`
- Errors:
  - `400 Enter a valid email`
  - `409 That email is already registered`
  - `429 Please wait before asking for a new code` (also carries `retryIn` in seconds)
  - `429 Too many attempts, try again in 15 minutes` (20 sign-up requests per 15 minutes per IP)

### POST /api/auth/signup/verify

Checks the code. Each wrong try is counted atomically; after 5 the code is dead.

- Login: none
- Body: `{ "email": "alice@example.com", "code": "482913" }`
- Success: `200 { "signupToken": "<jwt valid for 30 minutes>" }`
- Errors:
  - `400 Enter the 6-digit code`
  - `400 Wrong code` (also carries `attemptsLeft`)
  - `400 Code expired or too many tries, request a new one`

### GET /api/auth/username-available?username=alice_dev

- Login: none
- Success: `200 { "available": true, "message": "Great name! It's not taken so it's all yours" }`
- A badly formed name answers `available: false` with `3-20 characters: letters, numbers and _`.

### GET /api/auth/username-suggestion

A random free username for the sign-up form.

- Login: none
- Success: `200 { "username": "Brave_Otter_482" }`
- Errors: `503 Could not find a free name, try again`

### GET /api/auth/interests

The list of interests shown during onboarding.

- Login: none
- Success: `200 { "interests": ["Anime & Cosplay", "Art", "..."] }`

### POST /api/auth/register

Creates the account. The email comes from the signup token, never from the body, so only a verified email can register.

- Login: none
- Body: `{ "signupToken": "<from /signup/verify>", "username": "alice_dev", "password": "secret123" }`
- `username`: 3 to 20 characters, letters, digits and underscore. `password`: at least 6 characters, stored only as a bcrypt hash.
- Success: `201 { "token": "<jwt>", "user": { ... } }`
- Errors:
  - `400` schema messages, for example `Letters, numbers and underscores only`
  - `401 Email not verified or session expired, please start again`
  - `409 username is already taken`

## Login and session

### POST /api/auth/login

- Login: none
- Body: `{ "email": "alice@example.com", "password": "secret123" }`
- Success: `200 { "token": "<jwt, 7 days by default>", "user": { ... } }`
- Errors:
  - `400 Email and password are required`
  - `401 Invalid email or password` (the same message whether the email exists or not, so accounts cannot be discovered)

### POST /api/auth/logout

JWTs are stateless, so logging out means the website deletes its token. This endpoint only confirms.

- Login: none
- Success: `200 { "message": "Logged out" }`

### GET /api/auth/me

Who the current token belongs to. The website calls it on every page load.

- Login: required
- Success: `200 { "user": { ... } }`
- Errors:
  - `401 Not logged in`, `401 Invalid token`, `401 Session expired, please log in again`
  - `401 User no longer exists`
  - `401 Password was changed, please log in again` (tokens issued before a password change stop working)

## Forgot and reset password

### POST /api/auth/forgot-password

Emails a one-time reset link valid for 15 minutes. Without SMTP settings the email is printed in the server terminal instead.

- Login: none
- Body: `{ "email": "alice@example.com" }`
- Success: `200 { "message": "If that email is registered, a reset link has been sent" }` (identical whether or not the email exists)
- Errors:
  - `400 Email is required`
  - `429 Too many requests, please try again in 15 minutes` (5 per 15 minutes per IP)
  - `500 Could not send email, try again later`

### POST /api/auth/reset-password/:token

The token in the link is compared by its SHA-256 hash; only the hash is stored.

- Login: none
- Body: `{ "password": "newSecret456" }`
- Success: `200 { "message": "Password updated, you can now log in" }`
- Errors:
  - `400 Password must be at least 6 characters`
  - `400 Reset link is invalid or has expired`
  - `429` as above (shares the 5 per 15 minutes limit)

## Profiles

### GET /api/users/:username

A public profile with its statistics.

- Login: optional
- Success:

```json
{
  "user": { "username": "alice_dev", "displayName": "Alice", "bio": "...", "avatarUrl": "", "bannerUrl": "", "createdAt": "..." },
  "stats": { "karma": 185, "contributions": 2, "followers": 4, "following": 3, "activeIn": { "...": "..." } },
  "isFollowing": false,
  "isOwner": true
}
```

- Only public fields are returned (no email).
- Errors: `404 User not found`

### PATCH /api/users/me

Edits the logged-in user's own profile. Only these fields are read; anything else (role, email, password, karma) is ignored.

- Login: required
- Body (any subset): `displayName` (up to 30), `bio` (up to 300), `avatarUrl`, `bannerUrl` (http or https links), `gender`, `interests` (empty, or at least 5 different ones from the list), `onboarded`
- Success: `200 { "user": { ... } }`
- Errors: `400` validation messages, `401 Not logged in`

### GET /api/users/:username/overview, /posts, /comments

The profile tabs. Overview mixes posts and comments, newest first.

- Login: optional (adds the reader's own vote to each post)
- Query: `page` (from 1), `limit` (default 10, at most 25)
- Success: `200 { "items": [ { "kind": "post", ... } | { "kind": "comment", ... } ], "hasMore": true }`
- Errors: `404 User not found`

### GET /api/users/:username/followers, /following

- Login: optional
- Query: `page`, `limit` (default 20, at most 50)
- Success: `200 { "users": [ { "username": "...", "avatarUrl": "...", "...": "..." } ], "page": 1, "hasMore": false }`

### POST /api/users/:username/follow and DELETE /api/users/:username/follow

Follow or unfollow. A unique index on (follower, following) makes a double click harmless.

- Login: required
- Success: `200 { "isFollowing": true, "followers": 5 }`
- Errors:
  - `400 You can't follow yourself`
  - `401 Not logged in`
  - `404 User not found`

## Saved, hidden and history

These lists belong to the logged-in user only; every path starts with `/api/users/me`.

| Method and path | What it does | Success |
|---|---|---|
| `GET /me/post-flags` | Which posts I saved or hid (up to 1,000) | `{ "saved": [ids], "hidden": [ids] }` |
| `GET /me/lists/:list` | One list as posts: `saved`, `hidden`, `history`, `upvoted`, `downvoted`. Query `page`, `limit` | `{ "items": [...], "hasMore": false }` |
| `PUT /me/saved/:postId` | Save a post | `{ "postId": "...", "saved": true }` |
| `DELETE /me/saved/:postId` | Unsave | `{ "postId": "...", "saved": false }` |
| `PUT /me/hidden/:postId` | Hide a post from my feed | `{ "postId": "...", "hidden": true }` |
| `DELETE /me/hidden/:postId` | Unhide | `{ "postId": "...", "hidden": false }` |
| `PUT /me/history/:postId` | Record that I opened a post (keeps my newest 100) | `{ "recorded": true }` |
| `DELETE /me/history` | Clear my history | `{ "cleared": 12 }` |

- Login: required for all of them.
- Errors: `400 Invalid post id`, `404 Post not found` (saving, hiding, recording), `404 Unknown list`, `401 Not logged in`.

---

# Posts, Feed and Uploads (Member 3)

A post belongs to one community and has one of three types: `text` (title and optional body), `link` (title and URL) or `media` (title and 1 to 10 images, or one video). Media files are uploaded by the browser straight to Cloudinary; the server only signs the upload and later checks that each file really came from this site's Cloudinary folder.

The post object in feeds and on the post page:

```json
{
  "_id": "6b27da3547e030f88ba15747",
  "type": "text",
  "title": "My login page finally survives a password reset",
  "body": "Old sessions now expire the moment the password changes.",
  "url": "",
  "media": [],
  "author": { "_id": "...", "username": "alice_dev", "avatarUrl": "" },
  "community": { "_id": "...", "name": "webdev", "themeColor": "#0079D3", "iconUrl": "" },
  "score": 128,
  "status": "active",
  "edited": false,
  "commentCount": 2,
  "myVote": 1,
  "joined": true,
  "saved": false,
  "hidden": false,
  "createdAt": "2026-12-20T10:00:00.000Z",
  "updatedAt": "2026-12-20T10:00:00.000Z"
}
```

`myVote`, `joined`, `saved` and `hidden` depend on the reader and are only meaningful when a token is sent. `commentCount` counts active comments only.

### GET /api/posts

The home feed, a community feed or the following feed, one page at a time.

- Login: optional (required for `feed=following`)
- Query:
  - `sort`: `hot` (default), `new` or `top`
  - `t`: time window for `top`: `hour`, `day`, `week`, `month`, `year` or `all` (default)
  - `page`: from 1; `limit`: default 10, at most 25
  - `community`: a community name, for that community's feed
  - `feed=following`: only posts by users I follow
- Success: `200 { "posts": [ ... ], "page": 1, "hasMore": true, "sort": "hot", "t": "all" }`
- Errors:
  - `401 Not logged in` (following feed without a token)
  - `404 Community not found`

Rules:

- Removed and deleted posts never appear in lists. Posts saved before the `status` field existed count as visible.
- Posts the reader hid do not come back in the feed.
- A moderator viewing their own community also sees removed posts, so they can review them.
- `hot` uses Reddit's formula, computed inside MongoDB: sign(score) × log₁₀(max(|score|, 1)) + (createdAt in seconds − 1134028003) / 45000. A tenfold score is worth 12.5 hours of freshness.
- `_id` is the last sort key, so pages never overlap or skip a post.

### GET /api/posts/:id

One post for the post page. Unlike the feed, it also returns removed posts with their `status`, so the page can show "removed by moderator".

- Login: optional
- Success: `200 { "post": { ... } }`
- Errors: `404 Post not found` (also for a malformed id)

### GET /api/posts/community-search?q=web

Community picker for the create-post form. Ignores case, spaces, `_` and `-`, so "web dev" finds `r/web_dev`.

- Login: none
- Success: `200 { "communities": [ ... ] }` (at most 8)

### POST /api/posts

- Login: required
- Body:

```json
{ "type": "text", "title": "Hello", "body": "First post", "community": "webdev" }
```

  - `community` (a name) or `communityId`: required.
  - `title`: required, up to 300 characters. `body`: up to 40,000 characters.
  - `type: "link"` needs `url` (http or https). `type: "media"` needs `media`: `[{ "kind": "image" | "video", "url", "publicId", "width", "height" }]` from an upload.
- Success: `201 { "post": { ... } }`
- Errors:
  - `400 Choose a community`
  - `400 Title is required`, `400 A link post needs a URL`, `400 Enter a valid link starting with http:// or https://`
  - `400 Add at least one image or a video`, `400 A post can have images or one video, not both`, `400 A post can have only one video`, `400 A post can have at most 10 images`, `400 Media must be uploaded through this site`
  - `401 Not logged in`
  - `404 Community not found`

### PATCH /api/posts/:id

The author edits the body (and, for media posts, the attachments). Marks the post `edited`.

- Login: required, author only
- Body: `{ "body": "New text", "media": [ ... ] }` (`media` optional)
- Success: `200 { "post": { ... } }`
- Errors:
  - `400 Body is required`
  - `403 You can only edit your own posts`
  - `404 Post not found`
  - `409 Link posts can't be edited`, `409 Only media posts can change attachments`, `409 This post was removed and can't be edited`

### DELETE /api/posts/:id

The author deletes their post for good. Its comments, votes and saved, hidden and history entries are deleted with it, and its uploaded files are removed from Cloudinary. (Moderators do not delete: they remove a post through the communities API, which keeps it.)

- Login: required, author only
- Success: `200 { "message": "Post deleted" }`
- Errors: `403 You can only delete your own posts`, `404 Post not found`

### POST /api/uploads/signature

Signs one direct upload to Cloudinary. The browser then sends the file to Cloudinary with these values.

- Login: required
- Body: `{ "kind": "post-image" }`, where `kind` is `post-image`, `post-video`, `avatar`, `banner`, `community-icon` or `community-banner`
- Success: `200 { "uploadUrl", "apiKey", "timestamp", "folder", "allowedFormats", "signature", "resourceType", "maxBytes" }`. The limit is 10 MB for images and 100 MB for a video. The API secret never leaves the server: only the signature does.
- Errors:
  - `400 kind must be one of: ...`
  - `503 Uploads are not set up yet (missing Cloudinary settings)`

---

# Votes and AI Summary (Member 4)

### POST /api/votes/:postId

Upvote, downvote or clear a vote. One vote per user per post, enforced by a unique index.

- Login: required
- Body: `{ "value": 1 }`, where `value` is `1` (up), `-1` (down) or `0` (remove)
- Success:

```json
{ "score": 129, "myVote": 1, "upvotes": 130, "downvotes": 1, "upvoteRatio": 99 }
```

- Errors:
  - `400 Invalid post id`
  - `400 value must be -1, 0 or 1`
  - `401 Not logged in`
  - `404 Post not found` (missing, removed or deleted)

How the score stays correct when many people vote at once: the vote row is upserted and the server reads what it was **before**; the post's `score` then changes with `$inc` by the difference (new value − old value). Changing an upvote to a downvote is therefore −2 in one atomic step. The author's `karma` changes by the same difference, except when voting on your own post.

### DELETE /api/votes/:postId

The same as sending `value: 0`.

- Login: required
- Success and errors: as above.

### POST /api/ai/summarize/:postId?lang=en

A 2 to 3 sentence summary of a post, written by Google Gemini, in English (`lang=en`) or Arabic (`lang=ar`).

- Login: required
- Body: none
- Success: `200 { "summary": "...", "lang": "en", "cached": false }`
- Errors:
  - `400 Invalid post id`, `400 lang must be en or ar`
  - `404 Post not found`
  - `422 This post is too short to summarize` (under 50 characters)
  - `429 Too many summary requests, wait a minute` (5 per minute per user)
  - `502 AI service unavailable, try again`, `503 AI summary is not configured`

Summaries are cached per post and language, keyed by a SHA-256 hash of the post text, so a summary is only generated again after the post is edited.

### POST /api/ai/summarize/:postId/stream?lang=en

The same summary as Server-Sent Events, so the text appears while Gemini writes it.

- Login: required
- Response: `Content-Type: text/event-stream`, events of the form `data: {...}`:
  - `{ "text": "..." }` a piece of the summary
  - `{ "done": true, "cached": false }` the end
  - `{ "error": "..." }` it failed
- If the reader leaves early, the request to Gemini is cancelled so it stops costing money.

---

# Comments (Member 5)

Comments are threaded: a reply carries `parentCommentId`. A comment can have text, an image, or both.

The comment object:

```json
{
  "_id": "...",
  "postId": "...",
  "authorId": { "_id": "...", "username": "bob_games", "avatarUrl": "" },
  "content": "Did you also block old tokens on public pages?",
  "image": null,
  "parentCommentId": null,
  "status": "active",
  "editedAt": null,
  "score": 3,
  "myVote": 0,
  "createdAt": "...",
  "updatedAt": "..."
}
```

### GET /api/comments/post/:postId

All comments of a post, for building the thread. Deleted and removed comments keep their place so their replies stay attached, but the server replaces their text with `[deleted]` or `[removed by moderator]`, drops their image and sets `authorId` to `null`.

- Login: optional (adds `myVote`)
- Success: `200 [ comment, ... ]`
- Errors: `400 Invalid post ID`

### POST /api/comments/post/:postId

- Login: required
- Body: `{ "content": "Nice post", "parentCommentId": "<optional>", "image": { "kind": "image", "url", "publicId", "width", "height" } }`
- Success: `201` the new comment
- Errors:
  - `400 Invalid post ID`, `400 Invalid parent comment ID`, `400 Invalid comment content`, `400 Invalid comment image`
  - `400 Parent comment belongs to a different post`
  - `400 Cannot reply to a deleted comment` (or `removed`)
  - `403 Comments are closed on removed posts`
  - `404 Post not found`, `404 Parent comment not found`

### PATCH /api/comments/:commentId

The author edits the text, and may drop the image with `removeImage: true`. Sets `editedAt`.

- Login: required, author only
- Body: `{ "content": "Edited text", "removeImage": false }`
- Success: `200` the updated comment
- Errors:
  - `400 Invalid comment ID`, `400 Invalid comment content`, `400 A comment needs text or an image`
  - `400 Cannot edit a deleted comment` (or `removed`)
  - `403 You can only edit your own comments`
  - `404 Comment not found`
  - `409 Comment is no longer active` (a moderator removed it meanwhile)

### DELETE /api/comments/:commentId

Soft delete by the author: the status becomes `deleted`, and replies stay.

- Login: required, author only
- Success: `200 { "message": "Comment deleted successfully" }`
- Errors: `400 Invalid comment ID`, `400 Cannot delete a removed comment`, `403 you can only delete your own comments`, `404 comment not found`, `409 Comment is no longer active`

### POST /api/comments/:commentId/vote

The same rules as post votes, stored in `commentvotes`.

- Login: required
- Body: `{ "value": 1 }` (`1`, `-1` or `0`)
- Success: `200 { "score": 4, "myVote": 1 }`
- Errors: `400 Invalid comment ID`, `400 value must be -1, 0 or 1`, `404 Comment not found`

---

# Base Server and Search (Member 6)

Full details, with examples and a Postman collection, are in `docs/api-member6-base-and-search.md` and `docs/reddit-clone-member6.postman_collection.json`. Summary:

| Method and path | Login | What it does |
|---|---|---|
| `GET /api/health` | none | `{ "status": "ok" }` when the server is up |
| `GET /api/search?q=&sort=` | optional | Users, communities and posts matching `q` (up to 10 of each). `q` is required and at most 50 characters (a leading `r/` or `u/` is ignored); special characters are matched as plain text. `sort` for posts: `relevance` (default), `new` or `top` |
| `GET /api/search/suggest?q=` | none | Fast autocomplete for the header: up to 5 communities and 5 users |

Errors shared by the whole API (written by Member 6 in `server/src/middleware/errorHandler.js`):

- An unknown route answers `404 { "message": "Not found: GET /api/..." }`.
- A body that is not valid JSON answers `400 Invalid JSON body`.
- An unexpected failure answers `500 Server error`; the real error is only written to the server log.

---

# Chat (bonus feature)

One-to-one private messages between users, with photos, short videos and voice messages, delivered live. A conversation always has exactly two people, and a unique `participantsKey` (the two user ids, sorted) guarantees there is only ever one conversation per pair, even if both click "Chat" at the same moment.

Media for chat is stored on the server's own disk (`server/uploads/chat`), not on Cloudinary.

### GET /api/chat/stream

A Server-Sent Events connection that stays open. The server sends a comment line every 25 seconds so proxies keep it alive.

- Login: required
- Events:
  - `event: message` with `{ "conversationId", "message", "lastMessageText", "lastMessageAt" }` when either person sends something
  - `event: read` when the other person reads the conversation

### GET /api/chat/unread

- Login: required
- Success: `200 { "unreadTotal": 3 }`

### GET /api/chat/conversations

My conversations, the newest activity first.

- Login: required
- Success:

```json
{
  "conversations": [
    {
      "_id": "...",
      "otherUser": { "username": "bob_games", "displayName": "", "avatarUrl": "", "online": true },
      "lastMessageText": "See you tomorrow",
      "lastMessageSender": "...",
      "lastMessageAt": "...",
      "unreadCount": 1,
      "otherLastReadAt": "..."
    }
  ]
}
```

### POST /api/chat/conversations

Opens the conversation with a user, or returns the existing one.

- Login: required
- Body: `{ "username": "bob_games" }`
- Success: `200 { "conversation": { ... } }`
- Errors: `400 Username is required`, `400 You cannot chat with yourself`, `404 User not found`

### GET /api/chat/conversations/:id/messages

Older messages page by page, using the oldest message on screen as the cursor.

- Login: required, participants only
- Query: `before=<messageId>` (optional), `limit` (default 30, at most 50)
- Success: `200 { "messages": [ ... oldest first ... ], "hasMore": true }`
- Errors: `400 Invalid conversation id`, `400 Invalid cursor id`, `403 You do not have access to this conversation`, `404 Conversation not found`

### POST /api/chat/conversations/:id/messages

- Login: required, participants only
- Body: `{ "content": "Hello" }` (up to 2,000 characters)
- Success: `201 { "message": { ... } }`
- Errors: `400 Message cannot be empty`, `400 Message can be at most 2000 characters`, plus the conversation errors above

### POST /api/chat/conversations/:id/media

Sends a photo, video or voice message. The request body is the raw file, not JSON.

- Login: required, participants only
- Headers: `Content-Type` = the file's type; optional `X-Caption` (URL-encoded, up to 2,000 characters)
- Allowed: images (JPEG, PNG, GIF, WebP, up to 10 MB), videos (MP4, WebM, MOV, up to 15 MB), audio (WebM, OGG, M4A, MP3, WAV, up to 10 MB)
- Success: `201 { "message": { ..., "media": { "kind", "url", "mimeType", "size" } } }`
- Errors: `400 Unsupported file type. ...`, `400 File is empty`, `400` file too large, `400 Caption can be at most 2000 characters`

### GET /api/chat/media/:filename

Serves a chat file. Only names in the server's own random format are accepted, so no other file on the server can be reached.

- Login: none
- Errors: `400 Invalid media filename`, `404 Media not found`

### POST /api/chat/conversations/:id/read

Marks the conversation as read and tells the other person (a `read` event).

- Login: required, participants only
- Success: `200 { "conversationId": "...", "unreadCount": 0, "readAt": "..." }`

---

# Mini Games and Leaderboard (extra feature)

Three single-player games (Memory Match, Higher or Lower, Quick Click). Each user's **best** score per game is stored in the database, and each game has a public top-10 leaderboard.

The server only accepts known games and believable scores:

| Game id | Better score | Accepted range |
|---|---|---|
| `memory-match` | lower (moves) | 6 to 500 |
| `higher-lower` | higher (streak) | 1 to 1000 |
| `quick-click` | lower (milliseconds) | 80 to 5000 |

### POST /api/games/:game/score

Saves a finished round. Only the better score is kept, compared inside MongoDB with `$min` or `$max` in one atomic step, so two rounds sent at the same moment can never replace a better score with a worse one.

- Login: required
- Body: `{ "score": 241 }`
- Success: `200 { "best": 241, "isRecord": true }`
- Errors:
  - `400 Score must be a whole number from <min> to <max>`
  - `401 Not logged in`
  - `404 Unknown game`
  - `429 Too many scores, slow down a little` (60 per minute)

### GET /api/games/:game/leaderboard

- Login: optional (adds my own best and rank)
- Success:

```json
{
  "top": [ { "rank": 1, "username": "alice_dev", "avatarUrl": "", "best": 241 } ],
  "mine": { "best": 280, "rank": 2 }
}
```

- `top` has at most 10 rows; ties go to whoever reached the score first. `mine` is `null` for guests and for users who have not played.
- No email or other private field is returned.
- Errors: `404 Unknown game`

---

# Ask the Community (RAG, extra feature)

A question is answered only from the forum's own posts and comments, with numbered citations. Every visible post and comment is turned into an embedding (768 numbers, Google Gemini `gemini-embedding-001`), the 6 closest to the question are found by cosine similarity, and Gemini writes the answer from those excerpts only. The full design is explained in the separate RAG design document.

### POST /api/ask

- Login: required
- Body: `{ "question": "How do old sessions expire after a password change?" }` (5 to 300 characters)
- Success:

```json
{
  "answer": "Old sessions expire the moment the password changes [1].",
  "sources": [
    {
      "n": 1,
      "kind": "post",
      "postId": "6b27da3547e030f88ba15747",
      "title": "My login page finally survives a password reset",
      "community": "webdev",
      "author": "alice_dev",
      "snippet": "My login page finally survives a password reset\nOld sessions now expire ...",
      "score": 0.812
    }
  ]
}
```

- `sources` lists only the excerpts the answer actually cites; `[n]` in the answer matches `n`.
- When nothing relevant is found, `answer` is `"The community has not discussed this yet."` and `sources` is empty.
- Removed and deleted content is never used.
- Errors:
  - `400 Ask a question of 5 to 300 characters`
  - `401 Not logged in`
  - `429 Too many questions, wait a minute` (5 per minute per user)
  - `502 AI service unavailable, try again`, `503 AI is not configured`

Settings: `GEMINI_API_KEY` (shared with the AI summary) and optionally `GEMINI_EMBED_MODEL`.
