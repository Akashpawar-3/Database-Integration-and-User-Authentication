const express = require("express");
const session = require("express-session");
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcryptjs");
const { DatabaseSync } = require("node:sqlite");

const app = express();
const PORT = process.env.PORT || 3000;
const SALT_ROUNDS = 10;

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.use(
  session({
    secret: "task6-demo-secret-key",
    resave: false,
    saveUninitialized: true,
    cookie: { maxAge: 1000 * 60 * 60 }, // 1 hour
  })
);

const DB_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DB_DIR, "app.db");
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR);

const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    age INTEGER,
    phone TEXT,
    bio TEXT,
    gender TEXT,
    interests TEXT,
    newsletter INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )
`);

const RESERVED_USERNAMES = ["admin", "root", "test", "signalform", "moderator"];

function rowToUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    password_hash: row.password_hash,
    age: row.age,
    phone: row.phone,
    bio: row.bio,
    gender: row.gender,
    interests: row.interests ? row.interests.split(",").filter(Boolean) : [],
    newsletter: !!row.newsletter,
    registeredAt: row.created_at,
  };
}

function getUserById(id) {
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  return rowToUser(row);
}

function getUserByUsername(username) {
  const row = db.prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE").get(username);
  return rowToUser(row);
}

function getUserByEmail(email) {
  const row = db.prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE").get(email);
  return rowToUser(row);
}

function listUsers(query) {
  let rows;
  if (query) {
    const like = "%" + query + "%";
    rows = db
      .prepare(
        "SELECT * FROM users WHERE username LIKE ? COLLATE NOCASE OR email LIKE ? COLLATE NOCASE OR interests LIKE ? COLLATE NOCASE ORDER BY id"
      )
      .all(like, like, like);
  } else {
    rows = db.prepare("SELECT * FROM users ORDER BY id").all();
  }
  return rows.map(rowToUser);
}

function insertUser(data) {
  const stmt = db.prepare(`
    INSERT INTO users (username, email, password_hash, age, phone, bio, gender, interests, newsletter, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(
    data.username,
    data.email,
    data.password_hash,
    data.age,
    data.phone,
    data.bio,
    data.gender,
    data.interests.join(","),
    data.newsletter ? 1 : 0,
    new Date().toLocaleString()
  );
  return getUserById(Number(info.lastInsertRowid));
}

function updateUser(id, fields) {
  const current = getUserById(id);
  if (!current) return null;
  const next = { ...current, ...fields };
  db.prepare(`
    UPDATE users SET username = ?, email = ?, password_hash = ?, age = ?, phone = ?, bio = ?, gender = ?, interests = ?, newsletter = ?
    WHERE id = ?
  `).run(
    next.username,
    next.email,
    next.password_hash,
    next.age,
    next.phone,
    next.bio,
    next.gender,
    (next.interests || []).join(","),
    next.newsletter ? 1 : 0,
    id
  );
  return getUserById(id);
}

function deleteUser(id) {
  const result = db.prepare("DELETE FROM users WHERE id = ?").run(id);
  return result.changes > 0;
}

function toPublicUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return safe;
}

function isUsernameAvailable(username, ignoreId) {
  if (!username) return false;
  const normalized = username.trim().toLowerCase();
  if (RESERVED_USERNAMES.includes(normalized)) return false;
  const existing = getUserByUsername(normalized);
  return !existing || existing.id === ignoreId;
}

function isEmailAvailable(email, ignoreId) {
  if (!email) return false;
  const existing = getUserByEmail(email.trim());
  return !existing || existing.id === ignoreId;
}

function scorePassword(password) {
  let score = 0;
  if (!password) return 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  return score;
}

function parseInterests(raw) {
  if (Array.isArray(raw)) return raw.map((s) => String(s).trim()).filter(Boolean);
  if (!raw) return [];
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

function validateSignup(data) {
  const errors = {};
  const { username, email, password, confirmPassword, age, phone, bio, terms, interests } = data;

  if (!username || username.trim().length < 3 || username.trim().length > 20) {
    errors.username = "Username must be between 3 and 20 characters.";
  } else if (!/^[a-zA-Z0-9_]+$/.test(username.trim())) {
    errors.username = "Username can only contain letters, numbers, and underscores.";
  } else if (!isUsernameAvailable(username)) {
    errors.username = "That username is already taken.";
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email.trim())) {
    errors.email = "Please provide a valid email address.";
  } else if (!isEmailAvailable(email)) {
    errors.email = "An account with that email already exists.";
  }

  const strength = scorePassword(password);
  if (!password || password.length < 8) {
    errors.password = "Password must be at least 8 characters long.";
  } else if (strength < 3) {
    errors.password = "Password is too weak — mix uppercase, lowercase, numbers, and a symbol.";
  }
  if (confirmPassword !== password) {
    errors.confirmPassword = "Passwords do not match.";
  }

  const ageNum = Number(age);
  if (!age || Number.isNaN(ageNum) || ageNum < 13 || ageNum > 120) {
    errors.age = "Age must be a number between 13 and 120.";
  }

  if (phone && String(phone).trim() !== "" && !/^[0-9+\-\s()]{7,15}$/.test(String(phone).trim())) {
    errors.phone = "Please provide a valid phone number, or leave this field blank.";
  }

  if (bio && bio.length > 200) {
    errors.bio = "Bio must be 200 characters or fewer.";
  }

  const interestList = parseInterests(interests);
  if (interestList.length > 5) {
    errors.interests = "Add up to 5 interests only.";
  } else if (interestList.some((i) => i.length < 2 || i.length > 20)) {
    errors.interests = "Each interest should be 2-20 characters.";
  }

  if (terms !== "on" && terms !== true) {
    errors.terms = "You must accept the Terms & Conditions to continue.";
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

function validateProfileUpdate(data, id) {
  const errors = {};
  if (data.username !== undefined) {
    if (!data.username || data.username.trim().length < 3 || data.username.trim().length > 20) {
      errors.username = "Username must be between 3 and 20 characters.";
    } else if (!/^[a-zA-Z0-9_]+$/.test(data.username.trim())) {
      errors.username = "Username can only contain letters, numbers, and underscores.";
    } else if (!isUsernameAvailable(data.username, id)) {
      errors.username = "That username is already taken.";
    }
  }
  if (data.email !== undefined) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!data.email || !emailRegex.test(data.email.trim())) {
      errors.email = "Please provide a valid email address.";
    } else if (!isEmailAvailable(data.email, id)) {
      errors.email = "An account with that email already exists.";
    }
  }
  if (data.password !== undefined && data.password !== "") {
    const strength = scorePassword(data.password);
    if (data.password.length < 8 || strength < 3) {
      errors.password = "Password is too weak — mix uppercase, lowercase, numbers, and a symbol.";
    }
  }
  if (data.age !== undefined) {
    const ageNum = Number(data.age);
    if (!data.age || Number.isNaN(ageNum) || ageNum < 13 || ageNum > 120) {
      errors.age = "Age must be a number between 13 and 120.";
    }
  }
  if (data.bio !== undefined && data.bio && data.bio.length > 200) {
    errors.bio = "Bio must be 200 characters or fewer.";
  }
  if (data.interests !== undefined) {
    const interestList = parseInterests(data.interests);
    if (interestList.length > 5) errors.interests = "Add up to 5 interests only.";
    else if (interestList.some((i) => i.length < 2 || i.length > 20)) {
      errors.interests = "Each interest should be 2-20 characters.";
    }
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

app.use((req, res, next) => {
  if (req.session.userId) {
    const user = getUserById(req.session.userId);
    res.locals.currentUser = user ? toPublicUser(user) : null;
    if (!user) req.session.userId = null; 
  } else {
    res.locals.currentUser = null;
  }
  next();
});

function requireAuth(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: "You must be logged in to do that." });
  }
  next();
}

function requireOwnership(req, res, next) {
  const targetId = Number(req.params.id);
  if (req.session.userId !== targetId) {
    return res.status(403).json({ error: "You can only modify your own account." });
  }
  next();
}


app.get("/api/registrations", (req, res) => {
  const q = (req.query.q || "").trim();
  res.json(listUsers(q).map(toPublicUser));
});

app.get("/api/registrations/:id", (req, res) => {
  const user = getUserById(Number(req.params.id));
  if (!user) return res.status(404).json({ error: "Account not found." });
  res.json(toPublicUser(user));
});

app.post("/api/registrations", (req, res) => {
  const { isValid, errors } = validateSignup(req.body);
  if (!isValid) return res.status(400).json({ errors });

  const { username, email, password, age, phone, bio, gender, newsletter, interests } = req.body;
  const password_hash = bcrypt.hashSync(password, SALT_ROUNDS);

  const user = insertUser({
    username: username.trim(),
    email: email.trim().toLowerCase(),
    password_hash,
    age: Number(age),
    phone: phone ? String(phone).trim() : null,
    bio: bio ? bio.trim() : null,
    gender: gender || "Not specified",
    interests: parseInterests(interests),
    newsletter: newsletter === "on" || newsletter === true,
  });

  req.session.userId = user.id; 
  res.status(201).location(`/api/registrations/${user.id}`).json(toPublicUser(user));
});

app.patch("/api/registrations/:id", requireAuth, requireOwnership, (req, res) => {
  const id = Number(req.params.id);
  const { isValid, errors } = validateProfileUpdate(req.body, id);
  if (!isValid) return res.status(400).json({ errors });

  const fields = {};
  if (req.body.username !== undefined) fields.username = req.body.username.trim();
  if (req.body.email !== undefined) fields.email = req.body.email.trim().toLowerCase();
  if (req.body.password) fields.password_hash = bcrypt.hashSync(req.body.password, SALT_ROUNDS);
  if (req.body.age !== undefined) fields.age = Number(req.body.age);
  if (req.body.phone !== undefined) fields.phone = req.body.phone ? String(req.body.phone).trim() : null;
  if (req.body.bio !== undefined) fields.bio = req.body.bio ? req.body.bio.trim() : null;
  if (req.body.gender !== undefined) fields.gender = req.body.gender || "Not specified";
  if (req.body.interests !== undefined) fields.interests = parseInterests(req.body.interests);
  if (req.body.newsletter !== undefined) fields.newsletter = req.body.newsletter === "on" || req.body.newsletter === true;

  const updated = updateUser(id, fields);
  res.json(toPublicUser(updated));
});

app.delete("/api/registrations/:id", requireAuth, requireOwnership, (req, res) => {
  const id = Number(req.params.id);
  const deleted = deleteUser(id);
  if (!deleted) return res.status(404).json({ error: "Account not found." });
  req.session.destroy(() => {}); 
  res.json({ deleted: true, id });
});

app.get("/api/check-username", (req, res) => {
  const username = (req.query.username || "").trim();
  if (username.length < 3) return res.json({ checked: false });
  res.json({ checked: true, available: isUsernameAvailable(username) });
});


app.post("/api/auth/login", (req, res) => {
  const { identifier, password } = req.body; 
  const user = getUserByUsername(identifier || "") || getUserByEmail(identifier || "");
  if (!user || !bcrypt.compareSync(password || "", user.password_hash)) {
    return res.status(401).json({ error: "Incorrect username/email or password." });
  }
  req.session.userId = user.id;
  res.json(toPublicUser(user));
});

app.post("/api/auth/logout", (req, res) => {
  req.session.destroy(() => {
    res.json({ loggedOut: true });
  });
});

app.get("/api/auth/me", (req, res) => {
  res.json({ user: res.locals.currentUser });
});

app.get("/", (req, res) => {
  res.render("index", {
    title: "Sign Up",
    page: "home",
    errors: {},
    old: {},
    registrationCount: listUsers().length,
  });
});

app.post("/register", (req, res) => {
  const { username, email, password, age, phone, bio, gender, newsletter, terms, interests } = req.body;
  const { isValid, errors } = validateSignup(req.body);

  if (!isValid) {
    return res.status(400).render("index", {
      title: "Sign Up",
      page: "home",
      errors,
      old: { username, email, age, phone, bio, gender, newsletter, interests },
      registrationCount: listUsers().length,
    });
  }

  const password_hash = bcrypt.hashSync(password, SALT_ROUNDS);
  const user = insertUser({
    username: username.trim(),
    email: email.trim().toLowerCase(),
    password_hash,
    age: Number(age),
    phone: phone ? phone.trim() : null,
    bio: bio ? bio.trim() : null,
    gender: gender || "Not specified",
    interests: parseInterests(interests),
    newsletter: newsletter === "on",
  });
  req.session.userId = user.id;

  res.render("success", { title: "Welcome", page: "success", entry: toPublicUser(user) });
});

app.get("/login", (req, res) => {
  res.render("login", { title: "Log In", page: "login", error: null });
});

app.post("/login", (req, res) => {
  const { identifier, password } = req.body;
  const user = getUserByUsername(identifier || "") || getUserByEmail(identifier || "");
  if (!user || !bcrypt.compareSync(password || "", user.password_hash)) {
    return res.status(401).render("login", {
      title: "Log In",
      page: "login",
      error: "Incorrect username/email or password.",
    });
  }
  req.session.userId = user.id;
  res.redirect("/");
});

app.post("/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/"));
});

app.get("/registrations", (req, res) => {
  res.render("registrations", {
    title: "All Accounts",
    page: "storage",
    registrations: listUsers().map(toPublicUser),
  });
});

app.get("/api-explorer", (req, res) => {
  res.render("api-explorer", { title: "API Explorer", page: "api-explorer" });
});

app.use((req, res) => {
  res.status(404).render("404", { title: "Page Not Found", page: "notfound" });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  console.log(`SQLite database at ${DB_PATH}`);
});
