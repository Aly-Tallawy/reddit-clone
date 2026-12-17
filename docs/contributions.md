# Contributions

Each member lists only the work they did and can explain. During the project discussion, every point under your name may be asked about.

---

## Member 2: Communities and Moderation

Name: Aly Ahmed Mohamed Elsayed Eltallawy (GitHub: Aly-Tallawy)
Branch: `communities-moderation`

### Database

- Designed and wrote the `Community` model (`server/src/models/Community.js`): the field rules, the name that cannot change after creation, the lowercase twin `nameLower` with a unique index for case-insensitive names, the reserved names list, the `topic` field with its list of 29 subjects, the `isMature` flag, and the `themeColor` field with hex validation.
- Designed and wrote the `Membership` model (`server/src/models/Membership.js`): the user and community pair with a role, a unique index on (user, community) to block joining twice, and an index on community.
- Wrote the communities part of `docs/database.md`, including the relations, the reasons behind each index, and the Graphviz diagram.

### Server

Wrote `server/src/controllers/communityController.js` and `server/src/routes/communities.js`, eight endpoints in all:

- create a community, which also makes the creator the moderator and sets the member count to 1 in the same request, and deletes the community again if the membership cannot be created, so no community is left without a moderator.
- get one community by name, case-insensitively, with the moderator's username and whether the current user is a member or the moderator.
- get the communities the current user belongs to, with the role in each.
- change the community settings (description and colour), moderator only, with the name kept immutable.
- join a community, using `$inc` so the count stays correct when several people join at the same moment.
- leave a community, refusing the moderator and refusing someone who is not a member, and checking the membership was really deleted before subtracting one.
- moderator removal of a post, soft: the status becomes `removed` rather than the post being erased.
- moderator removal of a comment, the same, finding the community through the post.
- the shared helpers `findByName`, `getMembership` and `isModerator`, exported so other members can reuse the moderator check instead of writing their own.

Switched the communities router on in `server/src/app.js` (one line, agreed with the owner of that file).
Wrote the communities part of `docs/api.md`, and provided the entry template the other members fill in.

### Website

- `client/src/pages/CreateCommunity.jsx` and `client/src/styles/CreateCommunity.css`: the create form as a two-step flow like Reddit's. Step one picks the subject from chips and sets the 18+ switch; step two takes the name and description with the `r/` prefix, character counters and a live preview card that fills in as you type. The server's own error messages are shown inline, and it jumps to the new community on success.
- `client/src/pages/Community.jsx` and `client/src/styles/Community.css`: the community page, laid out to match the current Reddit. Banner and icon in the community's colour, the title and member count, Join and Joined, a sort menu (New and Top), a view menu (Card and Compact), the posts list with Load more, the moderator's Remove button on each post, a removed post shown greyed as `[removed by moderator]`, the about card, a moderator tools panel with a colour picker that saves to the server, and the loading, not found, error and empty states. One column on a narrow screen.
- Added the two routes in `client/src/App.jsx` (agreed with the owner of that file).

### Working with the others

- Agreed with Member 3 that posts carry a `status` field and that his lists hide non-active posts, so moderator removal has a visible effect, and checked his finished API field by field against the community page.
- Agreed the same `status` design with Member 5 for comments.
- Added `themeColor` at Member 6's request so her pages can use the community's chosen colour instead of an automatic one.

### Testing

- Tested every communities endpoint by hand against a real database, including duplicate names that differ only by case, invalid and reserved names, joining twice, leaving twice, and the moderator being refused when leaving. Checked the stored data and both unique indexes in MongoDB Compass.

### Still to do

- Automatic tests for the membership and moderator rules, once the team's test setup exists.
- The security and permission review of the whole application.
