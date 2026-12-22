# Contributions

Each member lists only the work they did and can explain. During the project discussion, every point under your name may be asked about.

---

## Member 1: Database, Accounts and Profiles

Name: Abdelrahman Amro Hussein Mansour
Branches: `Database-&-Accounts`, `Forgot-Password`, `PFP-login`, `profile-page`, then directly on `Final_integration`

### Database

- Set up the MongoDB connection and server startup (`server/src/config/db.js`, `server/src/server.js`): the server connects to the database before it accepts any request, and stops at once if the connection fails.
- Designed and wrote the `User` model (`server/src/models/User.js`): unique username and email (email stored lowercase), password hashed with bcrypt in a `pre("save")` hook only when it changes, `select: false` and a `toJSON` transform so the password and reset fields can never be sent out, profile fields with validation, the interests rule (none, or at least 5 different ones) and `karma`.
- Wrote the `EmailVerification` model with a TTL index, so MongoDB deletes expired sign-up codes by itself.
- Wrote the `Follow` and `PostAction` models (saved, hidden and viewed posts) with their unique and listing indexes.
- Wrote the accounts part of `docs/database.md`.

### Server

- Authentication (`authController.js`, `routes/auth.js`, `middleware/auth.js`): register, login, logout and "who am I", with JWTs. The `protect` middleware also refuses a token if the user was deleted or changed their password after it was issued. `optionalAuth` for public pages that show extra details to logged-in users, and `restrictTo` for roles.
- Sign-up with email verification (`signupController.js`): a 6-digit code stored as a keyed hash, a 10-minute expiry, a 30-second resend cooldown and at most 5 tries counted atomically; then a 30-minute signup token, so only a verified email can create an account. Username availability check and random username suggestions.
- Forgot and reset password: a one-time token, stored only as its SHA-256 hash, valid for 15 minutes; the same answer whether or not the email exists, so accounts cannot be discovered; a rate limit of 5 requests per 15 minutes.
- Profiles (`userController.js`, `services/profileService.js`): public profile with statistics (karma, contributions, followers, communities active in), editing one's own profile through a whitelist of fields, the Overview, Posts and Comments tabs, follow and unfollow, and the saved, hidden, history, upvoted and downvoted lists.
- Wrote the accounts part of `docs/api.md`.

### Website

- `AuthContext.jsx`: login state for the whole app, the saved token checked on every page load, and `RequireAuth` to protect pages.
- Sign-up flow (email, code, account, about you, interests), Login, Forgot password and Reset password pages.
- Profile page: tabs, sidebar with statistics, and the edit-profile dialog. User menu with the dark-mode switch.

### Later additions on `Final_integration`

- New look for the whole site: one set of light and dark theme colours used by every page, a new header, a collapsible sidebar and a "Recent posts" panel.
- Three mini games (Memory Match, Higher or Lower, Quick Click) with best scores stored in the database and a top-10 leaderboard per game (`GameScore` model, `gameController.js`).
- "Ask the community": retrieval-augmented generation over the forum's posts and comments with Gemini embeddings and cited answers (`Embedding` model, `embeddingService.js`, `ragIndexer.js`, `ragService.js`, `askController.js`), including the later fix so older posts without a `status` field are included.

### Working with the others

- Wrote the shared `handleDbError` helper that turns database errors into clear 400 and 409 messages; other controllers reuse it.
- Provided `protect` and `optionalAuth`, which every member's protected routes use.

### Testing

- Tested sign-up, login, password reset and token expiry by hand. Tested the games and "Ask the community" with automated API and browser tests against a real database.

### Still to do

- Automated tests for the authentication rules in the team's test setup.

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

---

## Member 3: Posts and Feed

Name: _(to fill in)_ (GitHub: ahmedbaher905-png)
Branches: `posts`, `Integration`

> **Draft for Member 3 to complete.** Keep only what you did and can explain, and describe it in your own words. The commits below are taken from GitHub as a starting point.

Commits on GitHub:

- 2026-11-27 posts and feeds
- 2026-11-30 added create post button and join community from post
- 2026-12-01 fixed some errors; Update postController.js
- 2026-12-05 fixed community join bug
- 2026-12-17 updated posts
- 2026-12-20 compact feature
- 2026-12-21 fixed post bug

### Database

### Server

### Website

### Working with the others

### Testing

---

## Member 4: Voting and AI Summary

Name: _(to fill in)_ (GitHub: omarRamy997)
Branches: `feature/voting`, `feature/ai-summary`, `feature/voting-ai`

> **Draft for Member 4 to complete.** Keep only what you did and can explain, and describe it in your own words. The commits below are taken from GitHub as a starting point.

Commits on GitHub:

- 2026-11-26 Create voteService.js; Update Vote.js; Add vote controller and route; Add vote buttons component
- 2026-11-30 Add AI post summary; Add summarize button; Update voteService.js
- 2026-12-17 Add close button to AI summary and switch to faster model; fix bugs; add bonus

### Database

### Server

### Website

### Working with the others

### Testing

---

## Member 5: Comments and Replies

Name: _(to fill in)_ (GitHub: jana-hisham)
Branches: `feature/comments`, `fix/community-theme`

> **Draft for Member 5 to complete.** Keep only what you did and can explain, and describe it in your own words. The commits below are taken from GitHub as a starting point.

Commits on GitHub:

- 2026-11-28 Add Comment model with nested reply support; Implement comment CRUD, nested replies and ownership checks; comment UI with nested replies, editing and deletion
- 2026-12-06 Integrate comments with backend and real posts
- 2026-12-12 Enhance post detail UI and add comment voting
- 2026-12-14 Integrate AI summarization into post detail page
- 2026-12-17 Add dynamic community-based theming; threaded comment search, compact composer, automatic text direction; Update comment deletion, sorting and UI styling
- 2026-12-19 Toggle saved moderator colours back to the automatic palette
- 2026-12-20 Add comment formatting and refine community styling

### Database

### Server

### Website

### Working with the others

### Testing

---

## Member 6: Website Base, Search and Integration

Name: _(to fill in)_ (GitHub: mohamedsami2005-dev; some commits appear under the name Mohamed Shahin)
Branches: `feature/layout`, `feature/base-search`, `feature/search-only`, `feature/search-upgrade`

> **Draft for Member 6 to complete.** Keep only what you did and can explain, and describe it in your own words. The commits below are taken from GitHub as a starting point. If the two git names are two different people, split this section.

Commits on GitHub:

- 2026-11-29 Add search backend for users; Add header search box and search results page
- 2026-11-30 Mount comments route; Tidy route list in app.js; Fix conflict markers left in App.jsx and app.js after merges
- 2026-12-17 Add standalone Member 6 search module, error handler fix, and API docs; Integrate sidebar and layout from feature/layout
- 2026-12-20 Add posts search with sorting/tabs, live autocomplete, and edge-case hardening
- 2026-12-20 Add followers/following lists modal and following posts feed
- 2026-12-20 Make comment usernames and avatars link to user profiles
- 2026-12-20 Add floating Reddit-style real-time chat with media and voice messages (bonus)

### Server

### Website

### Integration

### Testing
