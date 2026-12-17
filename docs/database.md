# Database Design

Database: `reddit-clone` on MongoDB. Each member runs their own copy locally.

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
  communities [label="{communities|_id : ObjectId\lname : String\lnameLower : String (unique)\ldescription : String\ltopic : String\lisMature : Boolean\lthemeColor : String\lcreator : ObjectId\lmemberCount : Number\l}"];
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
