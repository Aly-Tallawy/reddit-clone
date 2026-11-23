# Reddit Clone

Web Development, Fall 2026, Project Idea 1. Team of 6.

A website like Reddit where people can sign up, create communities, post, vote, comment and search. It also has an AI button that summarizes a post.

## Tech

- **Database:** MongoDB
- **Server:** Node.js with Express
- **Website:** React
- **Language:** JavaScript



## Team Members

| Name | Student ID | GitHub Username |
|------|------------|-----------------|
| Mohamed Sami Moussa Shahin | 24P0090  |mohamedsami2005-dev |
| Abdelrahman Amro Hussein Mansour | 24P0350 |Abdelrahman0350 |
| Omar Ramy Mohamed Ahmed Salama | 24P0252 |omarramy997  |
| Ahmed Baher Amir Mahmoud El Damhougy | 24P0274 |Ahmedbaher905-png|
| Aly Ahmed Mohamed Elsayed Eltallawy | 24P0279 | Aly-Tallawy |
| Jana Hisham Waheed Aly Mogahed | 24P0297 |jana-hisham |


Who builds what is listed in [docs/contributions.md](docs/contributions.md).

## Repository

- GitHub: https://github.com/Aly-Tallawy/reddit-clone

## Feature Checklist

Check a feature only when it has been implemented, tested, and merged into `main`.

### Authentication & Users
- [ ] User registration, login, and logout
- [ ] View and edit user profiles

### Communities
- [ ] Create communities
- [ ] Join and leave communities
- [ ] View community pages and their posts
- [ ] Community moderation (remove posts and comments)

### Posts & Feed
- [ ] Create posts
- [ ] View the home feed
- [ ] View posts within a community
- [ ] Sort posts by New and Top
- [ ] Pagination or infinite scrolling
- [ ] Edit and delete your own posts

### Voting
- [ ] Upvote and downvote posts
- [ ] Change or remove an existing vote
- [ ] Handle concurrent votes correctly

### Comments
- [ ] Add comments to posts
- [ ] Reply to comments (nested threads)
- [ ] Edit and delete your own comments

### Search & AI
- [ ] Search for users and communities
- [ ] AI-powered post summarization

## Project Structure

The repository separates the React frontend, Express backend, and project documentation.

```text
reddit-clone/
├── client/                  # React frontend
│   └── src/
│       ├── pages/           # Application pages
│       ├── components/      # Reusable UI components
│       ├── context/         # Shared React state
│       ├── assets/          # Images, icons, and other assets
│       └── styles/          # CSS and styling
│
├── server/                  # Node.js + Express backend
│   ├── src/
│   │   ├── config/          # Database and app configuration
│   │   ├── models/          # MongoDB data models
│   │   ├── routes/          # API endpoints
│   │   ├── controllers/     # Request handling
│   │   ├── services/        # Business logic
│   │   └── middleware/      # Authentication, validation, errors
│   └── tests/               # Backend tests
│
├── docs/
│   ├── api.md               # API documentation
│   ├── database.md          # Database schema documentation
│   └── contributions.md     # Team responsibilities
│
├── package.json             # Root development scripts
├── .gitignore
└── README.md
```

## Get the code

```bash
git clone https://github.com/Aly-Tallawy/reddit-clone.git
cd reddit-clone
```


## How we work

1. Never work directly on `main`. Make your own branch:
   ```bash
   git pull
   git checkout -b feat/short-name
   ```
2. Save often with a short message:
   ```bash
   git add -A
   git commit -m "Add login page"
   ```
3. Upload your branch:
   ```bash
   git push -u origin feat/short-name
   ```
4. On GitHub, open a **Pull Request**. Another member reads it and clicks **Merge**.
5. Before editing a file owned by someone else, pull first and tell the owner.
6. Never upload passwords or the `.env` file. Use `.env.example` to show which settings are needed.


