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
| Mohamed Sami Moussa Shahin | 24P0090  |  |
| Abdelrahman Amro Hussein Mansour | 24P0350 | |
| Omar Ramy Mohamed Ahmed Salama | 24P0252 |  |
| Ahmed Baher Amir Mahmoud El Damhougy | 24P0274 | |
| Aly Ahmed Mohamed Elsayed Eltallawy | 24P0279 | Aly-Tallawy |
| Jana Hisham Waheed Aly Mogahed | 24P0297 | |


Who builds what is listed in [docs/contributions.md](docs/contributions.md).

## Repository

- GitHub: https://github.com/Aly-Tallawy/reddit-clone

## Feature checklist

Tick a box when the feature works on `main`.

- [ ] Sign up, log in, log out 
- [ ] Profile page 
- [ ] Create a community 
- [ ] Join and leave a community 
- [ ] Community page with its posts 
- [ ] Sorting (new or top) and endless scrolling 
- [ ] Create a post 
- [ ] Home feed 
- [ ] Search 
- [ ] Up and down voting 
- [ ] AI summary of a post 
- [ ] Comments 
- [ ] Replies to replies 
- [ ] Edit and delete your own posts and comments 
- [ ] Moderator removes posts and comments 

## Folders

```
client/              the website (React)
  src/pages/         one file per page
  src/components/    pieces reused on many pages
server/              the server (Express)
  src/models/        how data is stored in MongoDB
  src/routes/        the web addresses the server answers
  src/controllers/   what happens when an address is called
  src/middleware/    shared checks (login, errors, input)
  tests/             server tests
docs/                api.md, database.md, contributions.md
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
