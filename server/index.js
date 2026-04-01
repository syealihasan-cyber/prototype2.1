import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import sqlite3 from 'sqlite3';
import { promisify } from 'util';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;
const DB_PATH = process.env.DB_PATH || './data/database.sqlite';
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const SESSION_SECRET = process.env.SESSION_SECRET || 'verde-hut-secret-key-2024';
const NODE_ENV = process.env.NODE_ENV || 'development';

// Ensure data directory exists
const dataDir = path.dirname(DB_PATH);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
  console.log(`📁 Created data directory: ${dataDir}`);
}

// Ensure uploads directory exists
if (!fs.existsSync('uploads')) {
  fs.mkdirSync('uploads', { recursive: true });
  console.log('📁 Created uploads directory');
}

// Initialize SQLite Database
const db = new sqlite3.Database(DB_PATH);
const dbRun = promisify(db.run).bind(db);
const dbAll = promisify(db.all).bind(db);
const dbGet = promisify(db.get).bind(db);

// Initialize database tables
const initializeDatabase = async () => {
  try {
    await dbRun(`
      CREATE TABLE IF NOT EXISTS admin_users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbRun(`
      CREATE TABLE IF NOT EXISTS website_data (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        section TEXT UNIQUE NOT NULL,
        data TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbRun(`
      CREATE TABLE IF NOT EXISTS items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        section TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        category TEXT,
        image_url TEXT,
        hover_image_url TEXT,
        is_highlighted INTEGER DEFAULT 0,
        badge TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbRun(`
      CREATE TABLE IF NOT EXISTS todays_menu (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        category TEXT,
        image_url TEXT,
        hover_image_url TEXT,
        badge TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbRun(`
      CREATE TABLE IF NOT EXISTS time_slots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT NOT NULL,
        time TEXT NOT NULL,
        capacity INTEGER NOT NULL,
        booked INTEGER DEFAULT 0,
        is_available INTEGER DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await dbRun(`
      CREATE TABLE IF NOT EXISTS reservations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        slot_id INTEGER,
        guests INTEGER,
        status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (slot_id) REFERENCES time_slots(id)
      )
    `);

    // Initialize default admin user
    const existingAdmin = await dbGet('SELECT * FROM admin_users WHERE username = ?', [ADMIN_USERNAME]);
    if (!existingAdmin) {
      const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 10);
      await dbRun('INSERT INTO admin_users (username, password) VALUES (?, ?)', [ADMIN_USERNAME, hashedPassword]);
      console.log('✅ Default admin user created');
    }

    // Initialize default website data
    const defaultData = {
      hero: {
        heading: 'TASTE THE',
        accentHeading: 'extraordinary',
        subHeading: 'DUBAI LOUNGE & CAFE',
        description: 'Experience the finest dining in the heart of Dubai',
        backgroundImageUrl: '',
        bgPositionX: 50,
        bgPositionY: 50,
        overlayOpacity: 0.5,
        ctaText: 'EXPLORE MENU',
        ctaLink: '#menu'
      },
      story: {
        heading: 'MORE THAN',
        accentHeading: 'A Meal',
        subHeading: 'A Moment',
        description: 'Casa7 blends the warmth of Arabian hospitality with a modern dining sensibility. Whether you\'re here for a signature shisha session, hearty grills, or a quiet coffee — every moment is yours to savour.',
        imageUrl: ''
      },
      beverages: {
        heading: 'ARTISAN',
        accentHeading: 'Drinks',
        subHeading: 'BEVERAGES',
        description: 'From traditional Emirati brews to specialty cold craft beverages, every sip is prepared with care.'
      },
      desserts: {
        heading: 'HANDCRAFTED',
        accentHeading: 'Desserts',
        subHeading: 'SWEET ENDINGS',
        description: 'Arabic sweet endings and modern twists celebrating the finest flavors of the region.'
      },
      footer: {
        address: 'Abuhail - Al-Zakhir - Business Centre, Ground floor - Abu Hail St - Dubai',
        phone: '+971 58 585 5922',
        email: 'hello@verdehut.com',
        hours: 'Mon — Sun: 9:00 AM — 5:00 AM',
        instagram: 'https://instagram.com/verdehut',
        facebook: 'https://facebook.com/verdehut'
      },
      stats: [
        { value: '5+', label: 'YEARS IN DUBAI' },
        { value: '50+', label: 'MENU ITEMS' },
        { value: '20+', label: 'SHISHA FLAVOURS' }
      ]
    };

    for (const [section, data] of Object.entries(defaultData)) {
      const existing = await dbGet('SELECT * FROM website_data WHERE section = ?', [section]);
      if (!existing) {
        await dbRun('INSERT INTO website_data (section, data) VALUES (?, ?)', [section, JSON.stringify(data)]);
      }
    }

    // Initialize default menu items
    const defaultBeverages = [
      { name: 'Classic Mint', description: 'Fresh mint with traditional preparation', category: 'SIGNATURE', badge: 'SIGNATURE' },
      { name: 'Turkish Coffee', description: 'Authentic Turkish brew', category: 'CLASSIC', badge: 'CLASSIC' },
      { name: 'Karak Tea', description: 'Strong spiced tea with milk', category: 'POPULAR', badge: 'POPULAR' }
    ];

    const defaultDesserts = [
      { name: 'Mix Fresh Fruits', description: 'Seasonal fresh fruit platter', category: 'SIGNATURE', badge: 'SIGNATURE' },
      { name: 'Rasmalai', description: 'Traditional sweet cheese dessert', category: 'POPULAR', badge: 'POPULAR' },
      { name: 'Gulab Jaman', description: 'Sweet dumplings in syrup', category: 'CLASSIC', badge: 'CLASSIC' }
    ];

    const defaultTodaysMenu = [
      { name: 'Grilled Salmon', description: 'Fresh Atlantic salmon with herbs', category: 'Main Course', badge: 'CHEF SPECIAL' },
      { name: 'Beef Steak', description: 'Premium cut grilled to perfection', category: 'Main Course', badge: 'POPULAR' },
      { name: 'Chicken Risotto', description: 'Creamy Italian rice with chicken', category: 'Main Course', badge: 'NEW' }
    ];

    // Check if items already exist
    const existingItems = await dbAll('SELECT COUNT(*) as count FROM items');
    if (existingItems[0].count === 0) {
      for (const item of defaultBeverages) {
        await dbRun('INSERT INTO items (section, name, description, category, badge) VALUES (?, ?, ?, ?, ?)', 
          ['beverages', item.name, item.description, item.category, item.badge]);
      }
      for (const item of defaultDesserts) {
        await dbRun('INSERT INTO items (section, name, description, category, badge) VALUES (?, ?, ?, ?, ?)', 
          ['desserts', item.name, item.description, item.category, item.badge]);
      }
      for (const item of defaultTodaysMenu) {
        await dbRun('INSERT INTO todays_menu (name, description, category, badge) VALUES (?, ?, ?, ?)', 
          [item.name, item.description, item.category, item.badge]);
      }
      console.log('✅ Default menu items created');
    }

    // Initialize default time slots
    const existingSlots = await dbAll('SELECT COUNT(*) as count FROM time_slots');
    if (existingSlots[0].count === 0) {
      const today = new Date();
      for (let i = 0; i < 7; i++) {
        const date = new Date(today);
        date.setDate(date.getDate() + i);
        const dateStr = date.toISOString().split('T')[0];
        const times = ['12:00', '14:00', '16:00', '18:00', '20:00', '22:00'];
        for (const time of times) {
          await dbRun('INSERT INTO time_slots (date, time, capacity) VALUES (?, ?, ?)', [dateStr, time, 8]);
        }
      }
      console.log('✅ Default time slots created');
    }

    console.log('✅ Database initialized successfully');
  } catch (err) {
    console.error('❌ Database initialization error:', err);
  }
};

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX) || 100
});
app.use('/api/', limiter);

// Multer configuration for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/');
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// Serve uploaded files
app.use('/uploads', express.static('uploads'));

// Auth Middleware
const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  try {
    const verified = jwt.verify(token, SESSION_SECRET);
    req.user = verified;
    next();
  } catch (err) {
    res.status(400).json({ error: 'Invalid token' });
  }
};

// ==================== AUTH ROUTES ====================
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    
    const user = await dbGet('SELECT * FROM admin_users WHERE username = ?', [username]);
    if (!user) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign({ id: user.id, username: user.username }, SESSION_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, username: user.username } });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/auth/register', authenticateToken, async (req, res) => {
  try {
    const { username, password } = req.body;
    
    const existing = await dbGet('SELECT * FROM admin_users WHERE username = ?', [username]);
    if (existing) {
      return res.status(400).json({ error: 'Username already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await dbRun('INSERT INTO admin_users (username, password) VALUES (?, ?)', [username, hashedPassword]);
    
    res.json({ message: 'User created successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/auth/change-password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    
    const user = await dbGet('SELECT * FROM admin_users WHERE id = ?', [req.user.id]);
    const validPassword = await bcrypt.compare(currentPassword, user.password);
    
    if (!validPassword) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await dbRun('UPDATE admin_users SET password = ? WHERE id = ?', [hashedPassword, req.user.id]);
    
    res.json({ message: 'Password changed successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/auth/users', authenticateToken, async (req, res) => {
  try {
    const users = await dbAll('SELECT id, username, created_at FROM admin_users');
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// ==================== WEBSITE DATA ROUTES ====================
app.get('/api/website-data/:section', async (req, res) => {
  try {
    const { section } = req.params;
    const data = await dbGet('SELECT * FROM website_data WHERE section = ?', [section]);
    
    if (!data) {
      return res.status(404).json({ error: 'Section not found' });
    }

    res.json(JSON.parse(data.data));
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/website-data/:section', authenticateToken, async (req, res) => {
  try {
    const { section } = req.params;
    const { data } = req.body;

    await dbRun(
      'INSERT OR REPLACE INTO website_data (section, data, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)',
      [section, JSON.stringify(data)]
    );

    res.json({ message: 'Data updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// ==================== MENU ITEMS ROUTES ====================
app.get('/api/items/:section', async (req, res) => {
  try {
    const { section } = req.params;
    const items = await dbAll('SELECT * FROM items WHERE section = ? ORDER BY created_at DESC', [section]);
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/items', authenticateToken, async (req, res) => {
  try {
    const { section, name, description, category, image_url, hover_image_url, is_highlighted, badge } = req.body;
    
    const result = await dbRun(
      'INSERT INTO items (section, name, description, category, image_url, hover_image_url, is_highlighted, badge) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [section, name, description, category, image_url, hover_image_url, is_highlighted ? 1 : 0, badge]
    );

    res.json({ id: result.lastID, message: 'Item created successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/items/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, category, image_url, hover_image_url, is_highlighted, badge } = req.body;
    
    await dbRun(
      'UPDATE items SET name = ?, description = ?, category = ?, image_url = ?, hover_image_url = ?, is_highlighted = ?, badge = ? WHERE id = ?',
      [name, description, category, image_url, hover_image_url, is_highlighted ? 1 : 0, badge, id]
    );

    res.json({ message: 'Item updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/items/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    await dbRun('DELETE FROM items WHERE id = ?', [id]);
    res.json({ message: 'Item deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// ==================== TODAY'S MENU ROUTES ====================
app.get('/api/todays-menu', async (req, res) => {
  try {
    const items = await dbAll('SELECT * FROM todays_menu ORDER BY created_at DESC');
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/todays-menu', authenticateToken, async (req, res) => {
  try {
    const { name, description, category, image_url, hover_image_url, badge } = req.body;
    
    const result = await dbRun(
      'INSERT INTO todays_menu (name, description, category, image_url, hover_image_url, badge) VALUES (?, ?, ?, ?, ?, ?)',
      [name, description, category, image_url, hover_image_url, badge]
    );

    res.json({ id: result.lastID, message: 'Item created successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/todays-menu/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, category, image_url, hover_image_url, badge } = req.body;
    
    await dbRun(
      'UPDATE todays_menu SET name = ?, description = ?, category = ?, image_url = ?, hover_image_url = ?, badge = ? WHERE id = ?',
      [name, description, category, image_url, hover_image_url, badge, id]
    );

    res.json({ message: 'Item updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/todays-menu/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    await dbRun('DELETE FROM todays_menu WHERE id = ?', [id]);
    res.json({ message: 'Item deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// ==================== TIME SLOTS ROUTES ====================
app.get('/api/slots', async (req, res) => {
  try {
    const slots = await dbAll('SELECT * FROM time_slots WHERE is_available = 1 ORDER BY date, time');
    res.json(slots);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/slots', authenticateToken, async (req, res) => {
  try {
    const { date, time, capacity } = req.body;
    
    const result = await dbRun(
      'INSERT INTO time_slots (date, time, capacity) VALUES (?, ?, ?)',
      [date, time, capacity]
    );

    res.json({ id: result.lastID, message: 'Slot created successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/slots/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    await dbRun('DELETE FROM time_slots WHERE id = ?', [id]);
    res.json({ message: 'Slot deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// ==================== RESERVATIONS ROUTES ====================
app.get('/api/reservations', authenticateToken, async (req, res) => {
  try {
    const reservations = await dbAll(`
      SELECT r.*, ts.date, ts.time 
      FROM reservations r 
      LEFT JOIN time_slots ts ON r.slot_id = ts.id 
      ORDER BY r.created_at DESC
    `);
    res.json(reservations);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/reservations', async (req, res) => {
  try {
    const { name, email, phone, slot_id, guests, status } = req.body;
    
    // Check slot availability
    if (slot_id) {
      const slot = await dbGet('SELECT * FROM time_slots WHERE id = ?', [slot_id]);
      if (slot && slot.booked >= slot.capacity) {
        return res.status(400).json({ error: 'Slot is fully booked' });
      }
    }

    const result = await dbRun(
      'INSERT INTO reservations (name, email, phone, slot_id, guests, status) VALUES (?, ?, ?, ?, ?, ?)',
      [name, email, phone, slot_id, guests, status || 'pending']
    );

    // Update slot booked count
    if (slot_id) {
      await dbRun('UPDATE time_slots SET booked = booked + 1 WHERE id = ?', [slot_id]);
    }

    res.json({ id: result.lastID, message: 'Reservation created successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/reservations/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    
    await dbRun('UPDATE reservations SET status = ? WHERE id = ?', [status, id]);

    res.json({ message: 'Reservation updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/reservations/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    
    const reservation = await dbGet('SELECT * FROM reservations WHERE id = ?', [id]);
    if (reservation && reservation.slot_id) {
      await dbRun('UPDATE time_slots SET booked = booked - 1 WHERE id = ?', [reservation.slot_id]);
    }

    await dbRun('DELETE FROM reservations WHERE id = ?', [id]);
    res.json({ message: 'Reservation deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// ==================== FILE UPLOAD ROUTE ====================
app.post('/api/upload', authenticateToken, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const imageUrl = `/uploads/${req.file.filename}`;
    res.json({ url: imageUrl, message: 'File uploaded successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// ==================== BACKUP ROUTES ====================
app.get('/api/backup', authenticateToken, async (req, res) => {
  try {
    const websiteData = await dbAll('SELECT * FROM website_data');
    const items = await dbAll('SELECT * FROM items');
    const todaysMenu = await dbAll('SELECT * FROM todays_menu');
    const slots = await dbAll('SELECT * FROM time_slots');
    const reservations = await dbAll('SELECT * FROM reservations');

    const backup = {
      version: '1.0',
      created_at: new Date().toISOString(),
      website_data: websiteData,
      items: items,
      todays_menu: todaysMenu,
      slots: slots,
      reservations: reservations
    };

    res.json(backup);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/backup/restore', authenticateToken, async (req, res) => {
  try {
    const backup = req.body;

    // Begin transaction
    await dbRun('BEGIN TRANSACTION');

    // Restore website data
    for (const row of backup.website_data || []) {
      await dbRun(
        'INSERT OR REPLACE INTO website_data (section, data, updated_at) VALUES (?, ?, ?)',
        [row.section, row.data, row.updated_at]
      );
    }

    // Restore items
    for (const row of backup.items || []) {
      await dbRun(
        'INSERT OR REPLACE INTO items (id, section, name, description, category, image_url, hover_image_url, is_highlighted, badge, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [row.id, row.section, row.name, row.description, row.category, row.image_url, row.hover_image_url, row.is_highlighted, row.badge, row.created_at]
      );
    }

    // Restore today's menu
    for (const row of backup.todays_menu || []) {
      await dbRun(
        'INSERT OR REPLACE INTO todays_menu (id, name, description, category, image_url, hover_image_url, badge, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [row.id, row.name, row.description, row.category, row.image_url, row.hover_image_url, row.badge, row.created_at]
      );
    }

    // Restore slots
    for (const row of backup.slots || []) {
      await dbRun(
        'INSERT OR REPLACE INTO time_slots (id, date, time, capacity, booked, is_available, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [row.id, row.date, row.time, row.capacity, row.booked, row.is_available, row.created_at]
      );
    }

    // Restore reservations
    for (const row of backup.reservations || []) {
      await dbRun(
        'INSERT OR REPLACE INTO reservations (id, name, email, phone, slot_id, guests, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [row.id, row.name, row.email, row.phone, row.slot_id, row.guests, row.status, row.created_at]
      );
    }

    await dbRun('COMMIT');

    res.json({ message: 'Backup restored successfully' });
  } catch (err) {
    await dbRun('ROLLBACK');
    res.status(500).json({ error: 'Server error' });
  }
});

// ==================== HEALTH CHECK ====================
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    message: 'Server is running',
    environment: NODE_ENV,
    database: DB_PATH
  });
});

// Start server
const startServer = async () => {
  await initializeDatabase();
  
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📊 Environment: ${NODE_ENV}`);
    console.log(`💾 Database: ${DB_PATH}`);
    console.log(`📁 Uploads: ${path.resolve('uploads')}`);
  });
};

startServer();

export default app;
