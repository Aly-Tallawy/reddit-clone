# API Documentation

Base address: `http://localhost:5000/api`

Rules that apply to every endpoint:

- All answers are JSON.
- Every error answers with `{ "message": "..." }`.
- "Login: required" means the request must carry the header `Authorization: Bearer <token>`. A missing or invalid token answers `401 { "message": "Not logged in" }`.
- "Login: optional" means the endpoint works without a token, but answers extra details when one is sent.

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

A community is a group that users can create and join. Its creator is its moderator.
A membership is one row saying "this user belongs to this community", with the role `member` or `moderator`.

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
  "creator": "6b088aca87635b880a2e717e",
  "memberCount": 1,
  "createdAt": "2026-11-28T20:33:26.810Z",
  "updatedAt": "2026-11-28T20:33:26.810Z"
}
```

`topic` is one of the subjects listed at the bottom of this section. `isMature` marks a community as 18+.
`themeColor` is empty until a moderator sets one. An empty value means "no colour chosen", and other pages fall back to their own default.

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
  "isModerator": true
}
```

- `moderator` is the creator's username, or `null` if that user no longer exists.
- `isMember` and `isModerator` are both `false` when no token is sent.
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
  "themeColor": "#0079D3"
}
```

- Any field may be left out. Only the ones sent are changed.
- `themeColor`: a 6-digit hex colour such as `#FF4500`, or an empty string to clear it.
- `topic`: one of the subjects listed at the end of this section.
- Success: `200 { "community": { ... } }` with the new values
- Errors:
  - `400 Description must be text`
  - `400 Topic must be text`
  - `400 Mature must be true or false`
  - `400 Pick a topic from the list`
  - `400 Colour must be text`
  - `400 Colour must be a hex value like #FF4500`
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
  - `403 The moderator cannot leave the community`
  - `404 Community not found`
  - `409 You are not a member of this community`

The moderator cannot leave, so a community always has someone responsible for it.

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
