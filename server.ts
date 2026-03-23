import express from "express";
import { createServer as createViteServer } from "vite";
import { createServer } from "http";
import { Server } from "socket.io";
import Database from "better-sqlite3";
import cors from "cors";
import path from "path";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { GoogleGenAI } from "@google/genai";

const JWT_SECRET = process.env.JWT_SECRET || "super-secret-key-for-jwt";

// Initialize Database
const db = new Database(process.env.VERCEL ? "/tmp/app.db" : "app.db");
db.pragma("journal_mode = WAL");

// Add Haversine distance function to SQLite
db.function('haversine', (lat1: any, lon1: any, lat2: any, lon2: any) => {
  if (lat1 === null || lon1 === null || lat2 === null || lon2 === null) return null;
  const R = 6371; // km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
});

// Create Tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'tenant' -- 'admin', 'owner', 'tenant'
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    price REAL NOT NULL,
    type TEXT NOT NULL, -- '1BHK', '2BHK', 'single'
    location TEXT NOT NULL,
    city TEXT,
    state TEXT,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    images TEXT NOT NULL, -- JSON array of URLs
    phone TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    is_fraud_suspected BOOLEAN DEFAULT 0,
    fraud_reason TEXT,
    FOREIGN KEY (owner_id) REFERENCES users(id)
  );

  -- Migration for existing databases
  PRAGMA table_info(rooms);
`);

// Check if columns exist and add them if not
const tableInfo = db.prepare("PRAGMA table_info(rooms)").all() as any[];
const hasCity = tableInfo.some(col => col.name === 'city');
const hasState = tableInfo.some(col => col.name === 'state');
const hasPhone = tableInfo.some(col => col.name === 'phone');

if (!hasCity) {
  db.exec("ALTER TABLE rooms ADD COLUMN city TEXT");
}
if (!hasState) {
  db.exec("ALTER TABLE rooms ADD COLUMN state TEXT");
}
if (!hasPhone) {
  db.exec("ALTER TABLE rooms ADD COLUMN phone TEXT");
}

db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER NOT NULL,
    receiver_id INTEGER NOT NULL,
    room_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sender_id) REFERENCES users(id),
    FOREIGN KEY (receiver_id) REFERENCES users(id),
    FOREIGN KEY (room_id) REFERENCES rooms(id)
  );

  CREATE TABLE IF NOT EXISTS favorites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    room_id INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (room_id) REFERENCES rooms(id),
    UNIQUE(user_id, room_id)
  );
`);

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*" },
});

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Request logging
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
  next();
});

// Socket.io for Real-time Chat
io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("join_room", (data) => {
      // data can be roomId (legacy) or { roomId, userId, otherUserId }
      if (typeof data === 'object') {
        const { roomId, userId, otherUserId } = data;
        const roomName = [userId, otherUserId].sort().join('_') + `_room_${roomId}`;
        socket.join(roomName);
      } else {
        socket.join(data.toString());
      }
    });

    socket.on("send_message", (data) => {
      const { sender_id, receiver_id, room_id, content } = data;
      const stmt = db.prepare(
        "INSERT INTO messages (sender_id, receiver_id, room_id, content) VALUES (?, ?, ?, ?)"
      );
      const info = stmt.run(sender_id, receiver_id, room_id, content);
      
      const msg = db.prepare("SELECT m.*, u.name as sender_name FROM messages m JOIN users u ON m.sender_id = u.id WHERE m.id = ?").get(info.lastInsertRowid);
      
      // Emit to private room
      const roomName = [sender_id, receiver_id].sort().join('_') + `_room_${room_id}`;
      io.to(roomName).emit("receive_message", msg);
      
      // Also emit to legacy room for backward compatibility if needed, 
      // but better to just use the private one.
      io.to(room_id.toString()).emit("receive_message", msg);
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
    });
  });

  // Middleware for Authentication
  const authenticateToken = (req: any, res: any, next: any) => {
    const authHeader = req.headers["authorization"];
    const token = typeof authHeader === 'string' ? authHeader.split(" ")[1] : undefined;
    if (!token) return res.sendStatus(401);

    jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
      if (err) return res.sendStatus(403);
      req.user = user;
      next();
    });
  };

  // --- API ROUTES ---

  // Auth
  app.post("/api/auth/register", async (req, res) => {
    const { name, email: rawEmail, password, role } = req.body;
    if (!rawEmail || !password || !name) {
      return res.status(400).json({ error: "Name, email and password are required" });
    }
    const email = rawEmail.trim().toLowerCase();
    console.log(`Registration attempt for: ${email}`);
    try {
      const hashedPassword = await bcrypt.hash(password, 10);
      const stmt = db.prepare(
        "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)"
      );
      
      // Auto-assign admin role if it's the primary user
      const assignedRole = email === 'bhanukalasani60@gmail.com' ? 'admin' : (role || "tenant");
      
      const info = stmt.run(name, email, hashedPassword, assignedRole);
      console.log(`Registration successful for: ${email}, ID: ${info.lastInsertRowid}, Role: ${assignedRole}`);
      res.json({ id: info.lastInsertRowid, message: "User created successfully" });
    } catch (error: any) {
      if (error.message.includes('UNIQUE constraint failed: users.email')) {
        return res.status(400).json({ error: "An account with this email already exists" });
      }
      console.error(`Registration error for ${email}:`, error);
      res.status(400).json({ error: error.message });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    const { email: rawEmail, password } = req.body;
    if (!rawEmail || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }
    const email = rawEmail.trim().toLowerCase();
    console.log(`Login attempt for: ${email}`);
    try {
      const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as any;
      if (!user) {
        console.log(`User not found: ${email}`);
        return res.status(400).json({ error: "User not found. Please check your email or create a new account." });
      }

      const validPassword = await bcrypt.compare(password, user.password);
      if (!validPassword) {
        console.log(`Invalid password for: ${email}`);
        return res.status(400).json({ error: "Invalid password" });
      }

      const token = jwt.sign({ id: user.id, role: user.role, name: user.name }, JWT_SECRET);
      console.log(`Login successful for: ${email} (Role: ${user.role})`);
      res.json({ token, user: { id: user.id, name: user.name, role: user.role, email: user.email } });
    } catch (error: any) {
      console.error(`Login error for ${email}:`, error);
      res.status(500).json({ error: "Internal server error during login" });
    }
  });

  // Rooms
  app.get("/api/rooms", (req, res) => {
    const { location, city, state, type, minPrice, maxPrice, nearLat, nearLng, radius } = req.query;
    let query = "";
    const params: any[] = [];

    if (nearLat && nearLng) {
      const r = radius ? parseFloat(radius as string) : 50; // Default 50km
      const lat = parseFloat(nearLat as string);
      const lng = parseFloat(nearLng as string);
      query = `SELECT *, haversine(?, ?, lat, lng) AS distance FROM rooms WHERE haversine(?, ?, lat, lng) < ?`;
      params.push(lat, lng, lat, lng, r);
    } else {
      query = "SELECT * FROM rooms WHERE 1=1";
    }

    if (location) {
      const keywords = (location as string).split(/\s+/).filter(k => k.length > 0);
      keywords.forEach(keyword => {
        query += " AND (location LIKE ? OR title LIKE ? OR description LIKE ? OR city LIKE ? OR state LIKE ?)";
        params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
      });
    }
    if (city) {
      query += " AND city LIKE ?";
      params.push(`%${city}%`);
    }
    if (state) {
      query += " AND state LIKE ?";
      params.push(`%${state}%`);
    }
    if (type) {
      query += " AND type = ?";
      params.push(type);
    }
    if (minPrice) {
      query += " AND price >= ?";
      params.push(minPrice);
    }
    if (maxPrice) {
      query += " AND price <= ?";
      params.push(maxPrice);
    }

    if (nearLat && nearLng) {
      query += " ORDER BY distance ASC";
    } else {
      query += " ORDER BY created_at DESC";
    }
    
    const rooms = db.prepare(query).all(...params);
    res.json(rooms);
  });

  app.get("/api/rooms/:id", (req, res) => {
    const room = db.prepare(`
      SELECT r.*, u.name as owner_name 
      FROM rooms r 
      JOIN users u ON r.owner_id = u.id 
      WHERE r.id = ?
    `).get(req.params.id);
    if (!room) return res.status(404).json({ error: "Room not found" });
    res.json(room);
  });

  app.post("/api/rooms", authenticateToken, async (req: any, res: any) => {
    const { title, description, price, type, location, city, state, lat, lng, images, phone } = req.body;
    
    const stmt = db.prepare(
      "INSERT INTO rooms (owner_id, title, description, price, type, location, city, state, lat, lng, images, phone, is_fraud_suspected, fraud_reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const info = stmt.run(
      req.user.id, title, description, price, type, location, city, state, lat, lng, JSON.stringify(images), phone, 0, null
    );
    const roomId = info.lastInsertRowid;

    res.json({ id: roomId });
  });

  app.delete("/api/rooms/:id", authenticateToken, (req: any, res: any) => {
    const roomId = req.params.id;
    console.log(`DELETE request for room ID: ${roomId} by user: ${req.user.id} (${req.user.role})`);
    
    const room = db.prepare("SELECT * FROM rooms WHERE id = ?").get(Number(roomId)) as any;
    
    if (!room) {
      console.log(`Room ${roomId} not found in database`);
      return res.status(404).json({ error: "Room not found" });
    }
    
    // Only owner or admin can delete. Use Number() to ensure type-safe comparison
    const isOwner = Number(room.owner_id) === Number(req.user.id);
    const isAdmin = req.user.role === 'admin';

    console.log(`Authorization check for room ${roomId}:`, {
      roomOwnerId: room.owner_id,
      roomOwnerIdType: typeof room.owner_id,
      userId: req.user.id,
      userIdType: typeof req.user.id,
      isOwner,
      isAdmin
    });

    if (!isOwner && !isAdmin) {
      console.log(`Unauthorized delete attempt for room ${roomId}`);
      return res.status(403).json({ error: "Unauthorized to delete this room" });
    }

    // Delete associated data
    db.prepare("DELETE FROM messages WHERE room_id = ?").run(roomId);
    db.prepare("DELETE FROM favorites WHERE room_id = ?").run(roomId);
    db.prepare("DELETE FROM rooms WHERE id = ?").run(roomId);

    res.json({ success: true, message: "Room deleted successfully" });
  });

  // Chat Messages
  app.get("/api/messages/:roomId", authenticateToken, (req: any, res: any) => {
    const { otherUserId } = req.query;
    const roomId = req.params.roomId;
    const userId = req.user.id;

    let messages;
    if (otherUserId) {
      messages = db.prepare(`
        SELECT m.*, u.name as sender_name 
        FROM messages m 
        JOIN users u ON m.sender_id = u.id 
        WHERE room_id = ? 
        AND ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)) 
        ORDER BY created_at ASC
      `).all(roomId, userId, otherUserId, otherUserId, userId);
    } else {
      // Default to room owner if not specified
      const room: any = db.prepare("SELECT owner_id FROM rooms WHERE id = ?").get(roomId);
      if (!room) return res.status(404).json({ error: "Room not found" });
      
      messages = db.prepare(`
        SELECT m.*, u.name as sender_name 
        FROM messages m 
        JOIN users u ON m.sender_id = u.id 
        WHERE room_id = ? 
        AND ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)) 
        ORDER BY created_at ASC
      `).all(roomId, userId, room.owner_id, room.owner_id, userId);
    }
    res.json(messages);
  });

  app.get("/api/conversations", authenticateToken, (req: any, res: any) => {
    const userId = req.user.id;
    const conversations = db.prepare(`
      SELECT DISTINCT 
        m.room_id, 
        r.title as room_title,
        CASE WHEN m.sender_id = ? THEN m.receiver_id ELSE m.sender_id END as other_user_id,
        u.name as other_user_name
      FROM messages m
      JOIN rooms r ON m.room_id = r.id
      JOIN users u ON u.id = (CASE WHEN m.sender_id = ? THEN m.receiver_id ELSE m.sender_id END)
      WHERE m.sender_id = ? OR m.receiver_id = ?
    `).all(userId, userId, userId, userId);
    res.json(conversations);
  });

  // Favorites
  app.get("/api/favorites", authenticateToken, (req: any, res: any) => {
    const favorites = db.prepare(
      "SELECT r.* FROM favorites f JOIN rooms r ON f.room_id = r.id WHERE f.user_id = ?"
    ).all(req.user.id);
    res.json(favorites);
  });

  app.post("/api/favorites", authenticateToken, (req: any, res: any) => {
    try {
      const stmt = db.prepare("INSERT INTO favorites (user_id, room_id) VALUES (?, ?)");
      stmt.run(req.user.id, req.body.roomId);
      res.json({ success: true });
    } catch (e) {
      res.status(400).json({ error: "Already favorited" });
    }
  });

  app.delete("/api/favorites/:roomId", authenticateToken, (req: any, res: any) => {
    const stmt = db.prepare("DELETE FROM favorites WHERE user_id = ? AND room_id = ?");
    stmt.run(req.user.id, req.params.roomId);
    res.json({ success: true });
  });

  // AI Recommendations (Legacy - now handled in frontend)
  app.post("/api/recommendations", authenticateToken, async (req: any, res: any) => {
    const allRooms = db.prepare("SELECT id, title, description, price, location, type FROM rooms LIMIT 50").all();
    res.json(allRooms.slice(0, 5));
  });

// Vite middleware for development
async function setupVite() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares as express.RequestHandler);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
}

// Error handling middleware
app.use((err: any, req: any, res: any, next: any) => {
  console.error("Middleware Error:", err);
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: "Invalid JSON payload" });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: "Payload too large" });
  }
  res.status(500).json({ error: "Internal server error" });
});

if (process.env.NODE_ENV !== "production" || !process.env.VERCEL) {
  setupVite().then(() => {
    const PORT = 3000;
    httpServer.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  }).catch(err => {
    console.error("Failed to setup Vite:", err);
    // Still try to start the server even if Vite fails
    const PORT = 3000;
    httpServer.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on http://localhost:${PORT} (Vite failed)`);
    });
  });
} else {
  // On Vercel, we just need to setup the static files
  const distPath = path.join(process.cwd(), "dist");
  app.use(express.static(distPath));
  app.get("*", (req, res) => {
    res.sendFile(path.join(distPath, "index.html"));
  });
}

export default app;

// Handle clean shutdown
const shutdown = () => {
  console.log('Closing database connection...');
  try {
    db.close();
  } catch (e) {
    console.error('Error closing database:', e);
  }
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
