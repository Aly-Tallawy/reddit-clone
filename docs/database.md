# Database Design

Database: `reddit-clone` on MongoDB. Each member runs their own copy locally.

| Collections | Owner | Section |
|---|---|---|
| `users`, `emailverifications`, `follows`, `postactions` | Member 1 | Accounts and Profiles |
| `communities`, `memberships` | Member 2 | Communities and Moderation |
| `posts` | Member 3 | Posts |
| `votes`, `summaries` | Member 4 | Votes and AI Summary |
| `comments`, `commentvotes` | Member 5 | Comments |
| `conversations`, `messages` | Bonus | Chat |
| `gamescores` | Extra | Mini Games |
| `embeddings` | Extra | Ask the Community |

The relations between all of them, and the design rules every member follows, are at the end of this file.

---

# Communities and Moderation (Member 2)

Two collections: `communities` and `memberships`.

## communities

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Made by MongoDB |
| `name` | String | Required. 3 to 21 characters, pattern `^[A-Za-z0-9_]+$`. Cannot be changed after creation. Reserved names refused: mine, new, all, popular, search, submit, admin |
| `nameLower` | String | Required, unique. The lowercase copy of `name`, filled in automatically before the rules are checked |
| `description` | String | Optional, up to 500 characters, defaults to empty |
| `topic` | String | Optional in the database, required when a community is created. One of 29 subjects, or empty for communities made before topics existed |
| `isMature` | Boolean | Marks the community as 18+. Defaults to false |
| `themeColor` | String | Optional, defaults to empty. A 6-digit hex colour such as `#FF4500`. Only the moderator can set it. Empty means no colour was chosen, and pages fall back to their own default |
| `creator` | ObjectId, refers to `users` | Required. The user who created it, and its moderator |
| `memberCount` | Number | Starts at 1 for the creator, never below 0 |
| `iconUrl`, `iconPublicId` | String | The community logo on Cloudinary, and its id there so the old file can be deleted when it is replaced. Empty until a moderator uploads one |
| `bannerUrl`, `bannerPublicId` | String | The same, for the banner |
| `rules` | [ { `title`, `description` } ] | The community rules, in order. `title` required, up to 100 characters; `description` up to 500 |
| `createdAt`, `updatedAt` | Date | Added automatically |

Indexes:

| Index | Unique | Why |
|---|---|---|
| `_id` | yes | Default |
| `nameLower` | yes | Blocks two communities whose names differ only by case. `Cats` and `cats` cannot both exist |

Why `nameLower` exists: a unique index on `name` alone would still allow `Cats` and `cats`, because they are different strings. Storing a lowercase copy and making that unique is what gives case-insensitive uniqueness. Lookups also use `nameLower`, so they use the index instead of scanning the collection.

## memberships

One row means: this user belongs to this community, with this role.

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Made by MongoDB |
| `user` | ObjectId, refers to `users` | Required |
| `community` | ObjectId, refers to `communities` | Required |
| `role` | String | `member` or `moderator`, defaults to `member` |
| `createdAt`, `updatedAt` | Date | Added automatically. `createdAt` is when the user joined |

Indexes:

| Index | Unique | Why |
|---|---|---|
| `_id` | yes | Default |
| `user` + `community` | yes | Blocks joining the same community twice. Because `user` comes first, the same index also answers "my communities" quickly |
| `community` | no | Answers "who is in this community" quickly |

There is no separate index on `user`, because the unique index above already begins with it.

## Relations

```
users 1 ----< memberships >---- 1 communities
users 1 ----< communities   (as creator and moderator)
```

Why memberships is its own collection: one user belongs to many communities and one community has many users, so this is a many-to-many relation. The role belongs to the pair rather than to the user alone, because the same person can moderate one community and only be a member of another. Storing a list of members inside each community document would also grow without limit.

## Moderation depends on two fields owned by other members

Moderator removal is soft: nothing is erased, a status field changes.

| Collection | Owner | Field this feature needs |
|---|---|---|
| `posts` | Member 3 | `status`: `active`, `deleted` or `removed`, default `active`. Lists must show only visible posts |
| `comments` | Member 5 | `status`: the same three values. A removed comment is shown as `[removed by moderator]` so its replies stay attached |

## Diagram (Graphviz DOT)

Paste this into any Graphviz viewer to render it.

```dot
digraph communities {
  rankdir=LR;
  node [shape=record, fontname="Helvetica"];

  users [label="{users|_id : ObjectId\lusername : String\lemail : String\l}"];
  communities [label="{communities|_id : ObjectId\lname : String\lnameLower : String (unique)\ldescription : String\ltopic : String\lisMature : Boolean\lthemeColor : String\liconUrl, bannerUrl : String\lrules : [title, description]\lcreator : ObjectId\lmemberCount : Number\l}"];
  memberships [label="{memberships|_id : ObjectId\luser : ObjectId\lcommunity : ObjectId\lrole : member or moderator\l}"];
  posts [label="{posts (Member 3)|_id : ObjectId\lcommunity : ObjectId\lstatus : active/deleted/removed\l}"];
  comments [label="{comments (Member 5)|_id : ObjectId\lpostId : ObjectId\lstatus : active/deleted/removed\l}"];

  users -> memberships [label="1 to many"];
  communities -> memberships [label="1 to many"];
  users -> communities [label="creates and moderates", style=dashed];
  communities -> posts [label="1 to many"];
  posts -> comments [label="1 to many"];
}
```

## Design notes

- There are no multi-document transactions, because a local MongoDB server is standalone and transactions need a replica set. Creating a community therefore inserts the community first, then the membership, and deletes the community again if the membership fails, so no community is ever left without a moderator.
- `memberCount` is changed with `$inc`, which adds inside the database. Reading the number, adding one and writing it back would lose a count when two people join at the same moment.
- Leaving checks that the membership was really deleted before subtracting one, so a double click cannot subtract twice.
- Who may moderate is always read from the `memberships` row, never from the request and never from `creator`. That keeps working if moderation is ever handed to another member.
- `topic` is required by the create endpoint but optional in the schema. If the schema demanded it, every community made before the field existed would fail validation the next time it was saved, which would break the moderator settings.
- Removal is soft so it can be reviewed or undone, which is also how Reddit behaves.

## Several moderators per community

The `role` field lives on the membership, not on the user, so one user can be a moderator of one
community and an ordinary member of another. Nothing limits a community to a single moderator:
promoting someone is just setting `role` to `moderator` on their existing membership row, so no
new collection and no schema change were needed.

The community's `creator` field marks the **owner**. The owner is always a moderator, can never be
demoted and can never leave, which guarantees every community always has at least one moderator.
Permission checks for removing posts and comments still read the role from `memberships`; `creator`
is only used for the two owner-only rules.

---

# Accounts and Profiles (Member 1)

Four collections: `users`, `emailverifications`, `follows` and `postactions`.

## users

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Made by MongoDB |
| `username` | String | Required, unique. 3 to 20 characters, letters, digits and `_` |
| `email` | String | Required, unique, stored lowercase, so `A@B.com` and `a@b.com` are the same account |
| `password` | String | Required, at least 6 characters before hashing. Stored only as a bcrypt hash (cost 10). Never returned unless asked for (`select: false`) |
| `displayName` | String | Up to 30 characters |
| `bio` | String | Up to 300 characters |
| `avatarUrl`, `bannerUrl` | String | Empty or an http(s) link |
| `role` | String | `user` or `admin`, default `user` |
| `gender` | String | Empty, `woman`, `man`, `non-binary` or `prefer-not-to-say` |
| `interests` | [String] | Empty, or at least 5 different values from the interests list |
| `onboarded` | Boolean | True once the sign-up questions are done |
| `karma` | Number | Sum of the votes on this user's posts (own votes excluded) |
| `passwordChangedAt` | Date | Hidden. Set on every password change; tokens issued earlier are refused |
| `passwordResetToken` | String | Hidden. SHA-256 hash of the reset token, never the token itself |
| `passwordResetExpires` | Date | Hidden. 15 minutes after the reset email |
| `createdAt`, `updatedAt` | Date | Added automatically |

Indexes: `_id`, `username` (unique), `email` (unique), `passwordResetToken` (sparse, for the reset lookup).

Security notes:

- The password is hashed in a `pre("save")` hook, only when it changed, so editing a profile never re-hashes it.
- A `toJSON` transform deletes the password, reset fields and `__v` from every answer, so no endpoint can leak them by mistake.

## emailverifications

One row per email that is in the middle of signing up.

| Field | Type | Rules |
|---|---|---|
| `email` | String | Required, unique, lowercase |
| `codeHash` | String | HMAC-SHA-256 of the 6-digit code, keyed with the server secret, so a leaked database cannot be brute-forced offline |
| `attempts` | Number | Wrong tries so far; the code dies after 5 |
| `lastSentAt` | Date | For the 30-second resend cooldown |
| `expiresAt` | Date | 10 minutes after sending |

Indexes: `email` (unique), and a **TTL index** on `expiresAt` (`expireAfterSeconds: 0`): MongoDB deletes each row by itself once it expires.

## follows

One row means "follower follows following".

| Field | Type | Rules |
|---|---|---|
| `follower` | ObjectId, refers to `users` | Required |
| `following` | ObjectId, refers to `users` | Required |

Indexes: (`follower`, `following`) unique, which blocks following twice and also answers "who do I follow"; `following`, which answers "who follows me" and the follower count.

## postactions

Saved, hidden and recently viewed posts, in one collection.

| Field | Type | Rules |
|---|---|---|
| `user` | ObjectId, refers to `users` | Required |
| `post` | ObjectId, refers to `posts` | Required |
| `type` | String | `saved`, `hidden` or `viewed` |
| `createdAt`, `updatedAt` | Date | `updatedAt` orders the lists, newest first |

Indexes: (`user`, `type`, `post`) unique, so a post is saved at most once per user; (`user`, `type`, `updatedAt`) for listing one user's saved, hidden or history posts newest first. History keeps only the newest 100 views per user.

---

# Posts (Member 3)

## posts

| Field | Type | Rules |
|---|---|---|
| `type` | String | `text` (default), `link` or `media` |
| `title` | String | Required, up to 300 characters |
| `body` | String | Up to 40,000 characters (text posts) |
| `url` | String | An http(s) link; required for link posts |
| `media` | [ { `kind`, `url`, `publicId`, `width`, `height` } ] | Media posts: 1 to 10 images or exactly 1 video, all uploaded to this site's Cloudinary folder |
| `author` | ObjectId, refers to `users` | Required |
| `community` | ObjectId, refers to `communities` | Required |
| `score` | Number | Upvotes minus downvotes, changed only with `$inc` |
| `summary`, `summaryHash` | String | From an earlier version; the AI summary now uses the `summaries` collection |
| `status` | String | `active` (default), `deleted` or `removed`. Lists hide `deleted` and `removed`; a missing status counts as visible |
| `edited` | Boolean | True after the author edits it |
| `createdAt`, `updatedAt` | Date | Added automatically |

A `pre("validate")` hook keeps each type's content clean: a link post drops any body and media, a text post drops any URL and media.

Indexes, one per feed query, each ending in `_id` so paging is stable:

| Index | Serves |
|---|---|
| (`createdAt` −1, `_id` −1) | Home feed, sort New |
| (`score` −1, `createdAt` −1, `_id` −1) | Home feed, sort Top |
| (`community`, `createdAt` −1, `_id` −1) | Community feed, sort New |
| (`community`, `score` −1, `createdAt` −1, `_id` −1) | Community feed, sort Top |

The Hot sort is computed in an aggregation from `score` and `createdAt`, so it needs no stored field.

---

# Votes and AI Summary (Member 4)

## votes

| Field | Type | Rules |
|---|---|---|
| `user` | ObjectId, refers to `users` | Required |
| `post` | ObjectId, refers to `posts` | Required |
| `value` | Number | `1`, `-1`, or `0` for a removed vote |

Indexes: (`user`, `post`) unique, so a user has at most one vote per post even under simultaneous clicks; (`post`, `value`) for counting upvotes and downvotes.

## summaries

A cache of AI summaries, so the same text is never paid for twice.

| Field | Type | Rules |
|---|---|---|
| `post` | ObjectId, refers to `posts` | Required |
| `lang` | String | `en` or `ar` |
| `hash` | String | SHA-256 of the text that was summarized; when the post is edited the hash no longer matches, and the summary is made again |
| `text` | String | The summary |

Index: (`post`, `lang`) unique: one summary per post per language.

---

# Comments (Member 5)

## comments

| Field | Type | Rules |
|---|---|---|
| `postId` | ObjectId, refers to `posts` | Required |
| `authorId` | ObjectId, refers to `users` | Required |
| `content` | String | Required unless the comment has an image |
| `image` | { `kind`, `url`, `publicId`, `width`, `height` } | Optional, uploaded to this site's Cloudinary folder |
| `parentCommentId` | ObjectId, refers to `comments` | `null` for a top-level comment; set for a reply, which is how threads nest |
| `status` | String | `active`, `deleted` (by the author) or `removed` (by a moderator) |
| `editedAt` | Date | Set when the author edits it |
| `createdAt`, `updatedAt` | Date | Added automatically |

Older comments used an `isDeleted` flag instead of `status`. When such a comment is read, a `pre("init")` hook turns it into the matching `status`, so the rest of the code only deals with `status`.

## commentvotes

| Field | Type | Rules |
|---|---|---|
| `comment` | ObjectId, refers to `comments` | Required |
| `user` | ObjectId, refers to `users` | Required |
| `value` | Number | `1`, `-1` or `0` |

Index: (`comment`, `user`) unique.

---

# Chat (bonus feature)

## conversations

| Field | Type | Rules |
|---|---|---|
| `participants` | [ObjectId], refers to `users` | Exactly two users |
| `participantsKey` | String | Required, unique: the two user ids sorted and joined, so a pair can only ever have one conversation |
| `lastMessageText` | String | Preview for the list, up to 160 characters |
| `lastMessageSender` | ObjectId, refers to `users` | Who sent the last message |
| `lastMessageAt` | Date | Orders the conversation list |
| `unreadCounts` | Map of user id → Number | Unread messages per participant |
| `lastReadAt` | Map of user id → Date | For "seen" marks |

Index: (`participants`, `lastMessageAt` −1) for "my conversations, newest first".

## messages

| Field | Type | Rules |
|---|---|---|
| `conversation` | ObjectId, refers to `conversations` | Required |
| `sender` | ObjectId, refers to `users` | Required |
| `content` | String | Up to 2,000 characters |
| `media` | { `kind`: image / video / audio, `url`, `mimeType`, `size`, `duration` } | Optional; files are stored on the server's disk |
| `createdAt` | Date | Added automatically |

Index: (`conversation`, `createdAt` −1, `_id` −1) for loading older messages page by page.

---

# Mini Games (extra feature)

## gamescores

One row per user per game: that user's best score.

| Field | Type | Rules |
|---|---|---|
| `user` | ObjectId, refers to `users` | Required |
| `game` | String | `memory-match`, `higher-lower` or `quick-click` |
| `best` | Number | Changed only with `$min` (lower is better) or `$max` (higher is better), atomically |
| `createdAt`, `updatedAt` | Date | `updatedAt` breaks leaderboard ties: whoever got there first ranks higher |

Indexes: (`user`, `game`) unique, which also makes the "create on first score" upsert safe; (`game`, `best`) for the top-10 leaderboard.

---

# Ask the Community (RAG, extra feature)

## embeddings

One row per visible post or comment: the 768 numbers that describe its meaning.

| Field | Type | Rules |
|---|---|---|
| `kind` | String | `post` or `comment` |
| `source` | ObjectId | The post or comment id |
| `post` | ObjectId, refers to `posts` | The post, for links (for a comment, its post) |
| `hash` | String | SHA-256 of the text; the item is embedded again only when this changes |
| `model` | String | The embedding model that made the vector; vectors of another model are rebuilt |
| `vector` | [Number] | 768 numbers from Gemini |

Index: (`kind`, `source`) unique.

This collection is kept in sync automatically before each question: new and edited content is embedded, and rows of removed or deleted content are deleted, so they can never be quoted. Size: about 768 × 8 bytes ≈ 6 KB per item, so 5,000 items take about 31 MB.

---

# Whole database

```
users 1 ----< posts >---- 1 communities
users 1 ----< comments >---- 1 posts          comments 1 ----< comments (replies)
users 1 ----< votes >---- 1 posts             users 1 ----< commentvotes >---- 1 comments
users 1 ----< memberships >---- 1 communities
users 1 ----< follows >---- 1 users           (follower, following)
users 1 ----< postactions >---- 1 posts       (saved, hidden, viewed)
posts 1 ----< summaries                        (one per language)
users 2 ----< conversations 1 ----< messages
users 1 ----< gamescores                       (one per game)
posts 1 ----< embeddings                       (the post and each of its comments)
emailverifications                             (stand-alone, deleted by TTL)
```

```dot
digraph reddit_clone {
  rankdir=LR;
  node [shape=box, style=rounded, fontname="Helvetica"];

  users; communities; memberships; posts; comments; votes; commentvotes;
  follows; postactions; summaries; conversations; messages; gamescores; embeddings;
  emailverifications [style="rounded,dashed"];

  users -> memberships; communities -> memberships;
  users -> posts [label="author"]; communities -> posts;
  posts -> comments; users -> comments [label="author"];
  comments -> comments [label="reply"];
  posts -> votes; users -> votes;
  comments -> commentvotes; users -> commentvotes;
  users -> follows [label="follower / following"];
  users -> postactions; posts -> postactions;
  posts -> summaries;
  users -> conversations [label="2 participants"]; conversations -> messages;
  users -> gamescores;
  posts -> embeddings; comments -> embeddings;
}
```

## Design rules shared by every member

- **Soft delete for moderation.** Posts and comments get `status: removed` instead of being erased, so threads stay intact and a removal can be reviewed. Every list query hides `removed` and `deleted`.
- **Counters change inside the database.** `score`, `karma`, `memberCount` and game bests change with `$inc`, `$min` or `$max`, never by reading a number and writing it back, so simultaneous requests cannot lose an update.
- **Unique indexes enforce "only one".** One vote per user per post, one membership per user per community, one follow per pair, one conversation per pair, one best score per user per game. A double click or a race is stopped by the database itself.
- **No transactions.** A local MongoDB is a standalone server and transactions need a replica set, so multi-step writes are ordered so that a failure never leaves broken data (see the communities design notes).
- **Old documents keep working.** Fields added later (`status`, `topic`, `themeColor`, the logo and banner) are optional or have defaults, and queries treat a missing `status` as visible.
