Communities and Moderation (Member 2)
A community is a group that users can create and join. Its creator is its moderator.
A membership is one row saying "this user belongs to this community", with the role `member` or `moderator`.
The community object looks like this in every answer below:

```json
{
  "\_id": "6b0b3a966940a74f5fdb624c",
  "name": "cats\_club",
  "nameLower": "cats\_club",
  "description": "All about cats",
  "creator": "6b088aca87635b880a2e717e",
  "memberCount": 1,
  "createdAt": "2026-11-28T20:33:26.810Z",
  "updatedAt": "2026-11-28T20:33:26.810Z"
}
```

POST /api/communities
Create a community. The creator becomes its first member and its moderator in the same request.
Login: required
Body:

```json
{ "name": "cats\_club", "description": "All about cats" }
```

`name`: 3 to 21 characters, letters, digits and underscore only. It cannot be changed after creation. These names are reserved and refused: `mine`, `new`, `all`, `popular`, `search`, `submit`, `admin`.
`description`: optional, up to 500 characters.
Success: `201 { "community": { ... , "memberCount": 1 } }`
Errors:
`400 Name is required`
`400 Name must be at least 3 characters`
`400 Name must be at most 21 characters`
`400 Letters, numbers and underscores only`
`400 That name is reserved`
`400 Description must be text`
`400 Description must be at most 500 characters`
`401 Not logged in`
`409 A community named r/<name> already exists`
Names are unique ignoring case, so `Cats\_Club` is refused when `cats\_club` exists.
GET /api/communities/mine
The communities the logged-in user belongs to, each with that user's role. Useful for a sidebar or for a feed limited to joined communities.
Login: required
Body: none
Success:

```json
{ "communities": \[ { "...community fields": "...", "role": "moderator" } ] }
```

Errors:
`401 Not logged in`
This path is declared before `/:name` in the router, so `mine` is never read as a community name.
GET /api/communities/:name
One community, found by name ignoring case, plus where the current user stands in it.
Login: optional
Body: none
Success:

```json
{
  "community": { "...": "..." },
  "moderator": "Aly\_Tallawy2006",
  "isMember": true,
  "isModerator": true
}
```

`moderator` is the creator's username, or `null` if that user no longer exists.
`isMember` and `isModerator` are both `false` when no token is sent.
Errors:
`404 Community not found`
POST /api/communities/:name/join
The logged-in user joins the community. The member count goes up by one.
Login: required
Body: none
Success: `200 { "community": { ... }, "isMember": true }` with the member count already updated
Errors:
`401 Not logged in`
`404 Community not found`
`409 You are already a member of this community`
A unique index on (user, community) is what blocks a second membership, so two requests arriving at the same moment cannot both succeed. The member count is changed with `$inc` inside the database, so it stays correct under simultaneous joins.
POST /api/communities/:name/leave
The logged-in user leaves the community. The member count goes down by one.
Login: required
Body: none
Success: `200 { "community": { ... }, "isMember": false }`
Errors:
`401 Not logged in`
`403 The moderator cannot leave the community`
`404 Community not found`
`409 You are not a member of this community`
The moderator cannot leave, so a community always has someone responsible for it.
Planned, not built yet
These two are designed but not implemented.
`DELETE /api/communities/:name/posts/:postId` - the moderator removes a post from their own community.
`DELETE /api/communities/:name/comments/:commentId` - the moderator removes a comment from their own community.
Removal: the item's `status` becomes `removed`, so nothing is erased.
