import Database from "better-sqlite3";
import bcrypt from "bcryptjs";

const db = new Database("app.db");
const email = "test_reg@example.com";
const password = "password123";

async function test() {
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const stmt = db.prepare(
      "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)"
    );
    const info = stmt.run("Test Reg", email, hashedPassword, "tenant");
    console.log("Registration success:", info);
    
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    console.log("User found after reg:", user);
    
    // Cleanup
    db.prepare("DELETE FROM users WHERE email = ?").run(email);
    console.log("Cleanup success");
  } catch (e) {
    console.error("Registration test error:", e);
  }
}

test();
