const express = require('express');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const cors = require('cors');

const app = express();
const dbFile = path.join(__dirname, 'kasir.db');
const db = new sqlite3.Database(dbFile);
const sessions = new Map();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

async function initDatabase() {
  await run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL
  )`);

  await run(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    price INTEGER NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0
  )`);

  await run(`CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cashier_id INTEGER NOT NULL,
    customer_name TEXT,
    total INTEGER NOT NULL,
    cash INTEGER NOT NULL,
    change_amount INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(cashier_id) REFERENCES users(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS transaction_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    transaction_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    price INTEGER NOT NULL,
    FOREIGN KEY(transaction_id) REFERENCES transactions(id),
    FOREIGN KEY(product_id) REFERENCES products(id)
  )`);

  await run(`CREATE TABLE IF NOT EXISTS stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    movement_type TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(product_id) REFERENCES products(id)
  )`);

  const userCount = await get('SELECT COUNT(*) AS count FROM users');
  if (userCount.count === 0) {
    const adminHash = bcrypt.hashSync('admin123789', 10);
    const kasirHash = bcrypt.hashSync('kasir123', 10);
    await run('INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)', [
      'admin',
      adminHash,
      'Admin flash mart',
      'admin',
    ]);
    await run('INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)', [
      'kasir1',
      kasirHash,
      'Rina',
      'kasir',
    ]);
  }

  const productCount = await get('SELECT COUNT(*) AS count FROM products');
  if (productCount.count === 0) {
    const starterProducts = [
      ['BR-001', 'Beras 5kg', 'Beras kualitas premium.', 65000, 4],
      ['MG-002', 'Minyak Goreng 2L', 'Minyak goreng kemasan.', 32000, 8],
      ['GL-003', 'Gula Pasir 1kg', 'Gula pasir putih.', 15000, 10],
      ['TC-004', 'Teh Celup 25pcs', 'Teh celup original.', 12000, 12],
      ['SS-005', 'Susu UHT 1L', 'Susu UHT full cream.', 18000, 6],
      ['RT-006', 'Roti Tawar', 'Roti tawar lembut.', 14000, 9],
      ['AM-007', 'Air Mineral 600ml', 'Air minum kemasan.', 7000, 15],
      ['PM-008', 'Permen Mint', 'Permen segar untuk pelanggan.', 5000, 20],
    ];

    for (const [sku, name, description, price, stock] of starterProducts) {
      await run('INSERT INTO products (sku, name, description, price, stock) VALUES (?, ?, ?, ?, ?)', [
        sku,
        name,
        description,
        price,
        stock,
      ]);
    }
  }
}

function createSession(user) {
  const token = Buffer.from(`${user.id}:${Date.now()}`).toString('base64');
  sessions.set(token, { id: user.id, name: user.name, role: user.role, username: user.username });
  return token;
}

function authMiddleware(req, res, next) {
  const authorization = req.headers.authorization || '';
  const token = authorization.replace('Bearer ', '');
  const user = sessions.get(token);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Akses ditolak. Hanya admin yang dapat melakukan tindakan ini.' });
  }
  next();
}

app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username dan password wajib diisi.' });
    }

    const user = await get('SELECT * FROM users WHERE username = ?', [username]);
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ error: 'Username atau password salah.' });
    }

    const token = createSession(user);
    res.json({ token, user: { id: user.id, name: user.name, username: user.username, role: user.role } });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
});

app.get('/api/products', authMiddleware, async (req, res) => {
  try {
    const products = await all('SELECT id, sku, name, description, price, stock FROM products ORDER BY name');
    res.json({ products });
  } catch (error) {
    res.status(500).json({ error: 'Gagal mengambil daftar produk.' });
  }
});

app.post('/api/products', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { sku, name, description, price, stock } = req.body;
    if (!sku || !name || !price || price <= 0 || stock == null || stock < 0) {
      return res.status(400).json({ error: 'Data produk tidak valid.' });
    }

    await run('INSERT INTO products (sku, name, description, price, stock) VALUES (?, ?, ?, ?, ?)', [
      sku,
      name,
      description,
      price,
      stock,
    ]);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    if (error.message.includes('SQLITE_CONSTRAINT')) {
      return res.status(400).json({ error: 'SKU sudah digunakan.' });
    }
    res.status(500).json({ error: 'Gagal menambahkan produk.' });
  }
});

app.post('/api/products/:id/stock', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const productId = Number(req.params.id);
    const { movementType, quantity, note } = req.body;
    if (!['in', 'out'].includes(movementType) || !Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({ error: 'Permintaan stok tidak valid.' });
    }

    const product = await get('SELECT * FROM products WHERE id = ?', [productId]);
    if (!product) {
      return res.status(404).json({ error: 'Produk tidak ditemukan.' });
    }

    let newStock = product.stock;
    if (movementType === 'in') {
      newStock += quantity;
    } else if (movementType === 'out') {
      if (product.stock < quantity) {
        return res.status(400).json({ error: 'Stok tidak cukup untuk pengeluaran.' });
      }
      newStock -= quantity;
    }

    await run('UPDATE products SET stock = ? WHERE id = ?', [newStock, productId]);
    await run(
      'INSERT INTO stock_movements (product_id, movement_type, quantity, note, created_at) VALUES (?, ?, ?, ?, ?)',
      [productId, movementType, quantity, note || '', new Date().toISOString()]
    );

    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal memperbarui stok produk.' });
  }
});

app.post('/api/transactions', authMiddleware, async (req, res) => {
  try {
    const { customerName, cash, items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Keranjang transaksi kosong.' });
    }

    const productIds = items.map((item) => item.productId);
    const products = await all(`SELECT id, price, stock FROM products WHERE id IN (${productIds.map(() => '?').join(',')})`, productIds);
    const productMap = new Map(products.map((product) => [product.id, product]));

    let total = 0;
    for (const item of items) {
      const product = productMap.get(item.productId);
      if (!product) {
        return res.status(400).json({ error: `Produk ID ${item.productId} tidak ditemukan.` });
      }
      if (product.stock < item.quantity) {
        return res.status(400).json({ error: `Stok tidak cukup untuk produk ID ${item.productId}.` });
      }
      total += product.price * item.quantity;
    }

    const changeAmount = cash - total;
    if (changeAmount < 0) {
      return res.status(400).json({ error: 'Jumlah tunai kurang.' });
    }

    const createdAt = new Date().toISOString();
    const transaction = await run(
      'INSERT INTO transactions (cashier_id, customer_name, total, cash, change_amount, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.id, customerName || 'Pelanggan Umum', total, cash, changeAmount, createdAt]
    );

    const transactionId = transaction.lastID;
    const statements = items.map((item) =>
      run('INSERT INTO transaction_items (transaction_id, product_id, quantity, price) VALUES (?, ?, ?, ?)', [
        transactionId,
        item.productId,
        item.quantity,
        productMap.get(item.productId).price,
      ])
    );
    await Promise.all(statements);

    const stockUpdates = items.map((item) =>
      run('UPDATE products SET stock = stock - ? WHERE id = ?', [item.quantity, item.productId])
    );
    await Promise.all(stockUpdates);

    res.json({ success: true, transactionId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal menyelesaikan transaksi.' });
  }
});

app.get('/api/users', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const users = await all('SELECT id, username, name, role FROM users ORDER BY role DESC, name');
    res.json({ users });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal mengambil daftar pengguna.' });
  }
});

app.post('/api/users', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { username, name, password, role } = req.body;
    if (!username || !name || !password || !['kasir', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Data pengguna tidak valid.' });
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    await run('INSERT INTO users (username, password, name, role) VALUES (?, ?, ?, ?)', [
      username,
      passwordHash,
      name,
      role,
    ]);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    if (error.message.includes('SQLITE_CONSTRAINT')) {
      return res.status(400).json({ error: 'Username sudah digunakan.' });
    }
    res.status(500).json({ error: 'Gagal menambahkan pengguna.' });
  }
});

app.get('/api/transactions', authMiddleware, async (req, res) => {
  try {
    const transactions = await all(
      `SELECT t.id, t.cashier_id, u.name as cashier_name, t.customer_name, t.total, t.cash, t.change_amount, t.created_at
       FROM transactions t
       JOIN users u ON u.id = t.cashier_id
       ORDER BY t.created_at DESC LIMIT 50`
    );

    const transactionIds = transactions.map((t) => t.id);
    let items = [];
    if (transactionIds.length > 0) {
      items = await all(
        `SELECT ti.transaction_id, p.name AS product_name, ti.quantity, ti.price
         FROM transaction_items ti
         JOIN products p ON p.id = ti.product_id
         WHERE ti.transaction_id IN (${transactionIds.map(() => '?').join(',')})`,
        transactionIds
      );
    }

    const itemMap = new Map();
    for (const item of items) {
      const list = itemMap.get(item.transaction_id) || [];
      list.push(item);
      itemMap.set(item.transaction_id, list);
    }

    const result = transactions.map((transaction) => ({
      ...transaction,
      items: itemMap.get(transaction.id) || [],
    }));

    res.json({ transactions: result });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal mengambil riwayat transaksi.' });
  }
});

const server = app.listen(PORT, async () => {
  await initDatabase();
  console.log(`Server berjalan di http://localhost:${PORT}`);
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} sudah digunakan. Silakan hentikan proses lain yang menggunakan port ini atau jalankan dengan PORT lain, misalnya: PORT=3001 npm start`);
    process.exit(1);
  }
  throw error;
});
