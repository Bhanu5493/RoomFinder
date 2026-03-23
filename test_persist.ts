import Database from "better-sqlite3";
import bcrypt from "bcryptjs";

const db = new Database("app.db");
const email = "test_persist@example.com";
const password = "password123";

async function test() {
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const stmt = db.prepare(
      "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)"
    );
    const info = stmt.run("Test Persist", email, hashedPassword, "tenant");
    console.log("Registration success:", info);
    
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    console.log("User found after reg:", user);
  } catch (e) {
    console.error("Registration test error:", e);
  }
}

test();
