const express = require("express");
const cors = require("cors");
const { notFound, errorHandler } = require("./middleware/errorHandler");

const app = express();

// The host (Render, Azure...) puts a proxy in front of us. Trust ONE proxy hop,
// so req.ip is the real visitor and the rate limits count each visitor apart.
app.set("trust proxy", 1);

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
app.use("/api/uploads", require("./routes/uploads"));         // Member 3 (Cloudinary)
app.use("/api/votes", require("./routes/votes"));             // Member 4
app.use("/api/ai", require("./routes/ai"));                   // Member 4
app.use("/api/comments", require("./routes/comments"));       // Member 5
app.use("/api/search", require("./routes/search"));           // Member 6
app.use("/api/chat", require("./routes/chat"));               // Chat (+5% bonus)
app.use("/api/games", require("./routes/games"));             // mini games: scores + leaderboard
app.use("/api/ask", require("./routes/ask"));                 // RAG: "Ask the community"

// 4. Must be LAST: nothing matched, or something threw
app.use(notFound);
app.use(errorHandler);

module.exports = app;       