import Database from "better-sqlite3";
try {
  const db = new Database("app.db");
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
  console.log("Tables:", tables);
  const usersCount = db.prepare("SELECT COUNT(*) as count FROM users").get();
  console.log("Users count:", usersCount);
} catch (e) {
  console.error("Database error:", e);
  process.exit(1);
}
