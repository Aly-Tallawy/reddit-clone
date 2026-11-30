const express = require("express");
const cors = require("cors");
const { notFound, errorHandler } = require("./middleware/errorHandler");

const app = express();

// 1. Global middleware (runs on every request, in this order)
app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());

// 2. Health check: quick way to see that the server is up
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

// 3. Feature routes
app.use("/api/auth", require("./routes/auth"));
app.use("/api/users", require("./routes/users"));
app.use("/api/communities", require("./routes/communities")); // Member 2
app.use("/api/posts", require("./routes/posts"));             // Member 3

// Uncomment each line ONLY after that member pushes a working router.
// Empty route files crash the server ("handler must be a function").

app.use('/api/communities', require('./routes/communities')); // Member 2
app.use('/api/posts', require('./routes/posts'));             // Member 3
 app.use('/api/votes', require('./routes/votes'));             // Member 4
// app.use('/api/ai', require('./routes/ai'));                   // Member 4
<<<<<<< HEAD
app.use('/api/comments', require('./routes/comments'));       // Member 5
// app.use('/api/search', require('./routes/search'));           // Member 6
=======
// app.use('/api/comments', require('./routes/comments'));       // Member 5
app.use('/api/search', require('./routes/search'));           // Member 6
>>>>>>> origin/feature/base-search

// 4. Must be LAST: nothing matched, or something threw
app.use(notFound);
app.use(errorHandler);

module.exports = app;