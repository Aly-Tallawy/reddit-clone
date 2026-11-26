require('dotenv').config();           // 1. load .env into process.env FIRST
const connectDB = require('./config/db');
const app = require('./app');         // Member 6 builds this

const PORT = process.env.PORT || 5000;

const start = async () => {
  try {
    await connectDB();                // 2. DB first, so no request hits a dead DB
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  } catch (err) {
    console.error('Startup failed:', err.message);
    process.exit(1);                  // Fail-hard: a server with no DB is useless
  }
};

start();