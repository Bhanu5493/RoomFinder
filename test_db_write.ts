import Database from "better-sqlite3";
const db = new Database("app.db");
try {
  const stmt = db.prepare("INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)");
  const info = stmt.run("Test User", "test@example.com", "password", "tenant");
  console.log("Insert success:", info);
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get("test@example.com");
  console.log("User found:", user);
  // Cleanup
  db.prepare("DELETE FROM users WHERE email = ?").run("test@example.com");
  console.log("Cleanup success");
} catch (e) {
  console.error("Database write error:", e);
}
