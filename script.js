const endpoints = {
  login: '/api/login',
  products: '/api/products',
  transactions: '/api/transactions',
  users: '/api/users',
};

const state = {
  token: null,
  currentUser: null,
  products: [],
  users: [],
  transactions: [],
  cart: new Map(),
  searchQuery: '',
  currentTransactionId: null,
};

const loginScreen = document.getElementById('loginScreen');
const appShell = document.getElementById('appShell');
const loginUsername = document.getElementById('loginUsername');
const loginPassword = document.getElementById('loginPassword');
const loginButton = document.getElementById('loginButton');
const loginMessage = document.getElementById('loginMessage');
const logoutButton = document.getElementById('logoutButton');
const userNameDisplay = document.getElementById('userNameDisplay');
const productSearch = document.getElementById('productSearch');
const productList = document.getElementById('productList');
const cartItems = document.getElementById('cartItems');
const cartCount = document.getElementById('cartCount');
const cartTotal = document.getElementById('cartTotal');
const cashInput = document.getElementById('cashInput');
const changeAmount = document.getElementById('changeAmount');
const paymentMessage = document.getElementById('paymentMessage');
const checkoutButton = document.getElementById('checkoutButton');
const clearCartButton = document.getElementById('clearCartButton');
const receiptPanel = document.getElementById('receiptPanel');
const receiptContent = document.getElementById('receiptContent');
const printReceiptButton = document.getElementById('printReceiptButton');
const newTransactionButton = document.getElementById('newTransactionButton');
const customerNameInput = document.getElementById('customerName');
const stockProductSelect = document.getElementById('stockProductSelect');
const stockMovementType = document.getElementById('stockMovementType');
const stockMovementQty = document.getElementById('stockMovementQty');
const stockMovementNote = document.getElementById('stockMovementNote');
const applyStockMovementButton = document.getElementById('applyStockMovementButton');
const newProductSkuInput = document.getElementById('newProductSku');
const newProductNameInput = document.getElementById('newProductName');
const newProductPriceInput = document.getElementById('newProductPrice');
const newProductStockInput = document.getElementById('newProductStock');
const newProductDescriptionInput = document.getElementById('newProductDescription');
const addProductButton = document.getElementById('addProductButton');
const employeePanel = document.getElementById('employeePanel');
const stockPanel = document.getElementById('stockPanel');
const newUserUsername = document.getElementById('newUserUsername');
const newUserName = document.getElementById('newUserName');
const newUserPassword = document.getElementById('newUserPassword');
const newUserRole = document.getElementById('newUserRole');
const addUserButton = document.getElementById('addUserButton');
const employeeList = document.getElementById('employeeList');
const transactionHistory = document.getElementById('transactionHistory');
const salesReport = document.getElementById('salesReport');

const formatRupiah = (value) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' }).format(value);

const apiRequest = async (url, options = {}) => {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const response = await fetch(url, { ...options, headers });
  const text = await response.text();
  let data = {};

  if (text) {
    try {
      data = JSON.parse(text);
    } catch (err) {
      // fallback jika respons bukan JSON
      data = {};
    }
  }

  if (!response.ok) {
    throw new Error(data.error || response.statusText || 'Terjadi kesalahan API');
  }
  return data;
};

const generateTransactionId = () => `ALF-${Date.now().toString().slice(-8)}`;

const setUser = (user, token) => {
  state.currentUser = user;
  state.token = token;
  userNameDisplay.textContent = user.name;
  if (loginScreen) {
    loginScreen.classList.add('hidden');
  }
  if (appShell) {
    appShell.classList.remove('hidden');
  }
  employeePanel.classList.toggle('hidden', user.role !== 'admin');
  stockPanel.classList.toggle('hidden', user.role !== 'admin');
  state.currentTransactionId = generateTransactionId();
};

const showLogin = () => {
  if (loginScreen) {
    loginScreen.classList.remove('hidden');
  }
  if (appShell) {
    appShell.classList.add('hidden');
  }
  if (loginMessage) {
    loginMessage.textContent = '';
  }
  if (loginUsername) {
    loginUsername.value = '';
  }
  if (loginPassword) {
    loginPassword.value = '';
  }
  employeePanel.classList.add('hidden');
  stockPanel.classList.add('hidden');
};

const initApp = async () => {
  const token = localStorage.getItem('kasirToken');
  const storedUser = localStorage.getItem('kasirUser');
  if (!token || !storedUser) {
    window.location.href = 'index.html';
    return;
  }

  try {
    const user = JSON.parse(storedUser);
    setUser(user, token);
    await refreshData();
  } catch (error) {
    localStorage.removeItem('kasirToken');
    localStorage.removeItem('kasirUser');
    window.location.href = 'index.html';
  }
};

const loadProducts = async () => {
  const data = await apiRequest(endpoints.products);
  state.products = data.products;
  renderProducts();
  renderProductSelect();
};

const loadUsers = async () => {
  if (state.currentUser.role !== 'admin') return;
  const data = await apiRequest(endpoints.users);
  state.users = data.users;
  renderEmployees();
};

const loadTransactions = async () => {
  const data = await apiRequest(endpoints.transactions);
  state.transactions = data.transactions;
  renderTransactions();
  renderSalesReport();
};

const computeSalesReport = () => {
  const totals = {
    totalRevenue: 0,
    totalTransactions: state.transactions.length,
    totalItemsSold: 0,
    topProducts: [],
  };

  const productMap = new Map();

  for (const trx of state.transactions) {
    totals.totalRevenue += trx.total;
    for (const item of trx.items) {
      totals.totalItemsSold += item.quantity;
      const existing = productMap.get(item.product_name) || { name: item.product_name, quantity: 0, revenue: 0 };
      existing.quantity += item.quantity;
      existing.revenue += item.price * item.quantity;
      productMap.set(item.product_name, existing);
    }
  }

  totals.topProducts = Array.from(productMap.values())
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, 5);

  return totals;
};

const renderSalesReport = () => {
  if (!salesReport) return;

  const report = computeSalesReport();
  if (report.totalTransactions === 0) {
    salesReport.innerHTML = '<p class="empty-state">Belum ada data transaksi untuk dianalisis.</p>';
    return;
  }

  salesReport.innerHTML = `
    <div class="transaction-card">
      <div class="transaction-header">
        <div>
          <strong>Total Transaksi</strong>
          <span>${report.totalTransactions} transaksi</span>
        </div>
        <span>${formatRupiah(report.totalRevenue)}</span>
      </div>
      <div class="transaction-details">
        <span>Total item terjual: ${report.totalItemsSold}</span>
      </div>
      <div class="transaction-items">
        <strong>Produk Terlaris</strong>
        ${report.topProducts
          .map(
            (product, index) =>
              `<div>${index + 1}. ${product.name} — ${product.quantity} pcs (${formatRupiah(product.revenue)})</div>`
          )
          .join('')}
      </div>
    </div>
  `;
};

const renderEmployees = () => {
  employeeList.innerHTML = state.users
    .map(
      (user) => `
      <div class="employee-card">
        <div>
          <strong>${user.name}</strong>
          <span>${user.username}</span>
        </div>
        <span class="role-tag ${user.role === 'admin' ? 'admin-tag' : 'kasir-tag'}">${user.role}</span>
      </div>`
    )
    .join('');
};

const renderProducts = () => {
  const filtered = state.products.filter((product) =>
    product.name.toLowerCase().includes(state.searchQuery.toLowerCase()) ||
    product.sku.toLowerCase().includes(state.searchQuery.toLowerCase()) ||
    product.description.toLowerCase().includes(state.searchQuery.toLowerCase())
  );

  if (filtered.length === 0) {
    productList.innerHTML = '<p class="empty-state">Produk tidak ditemukan.</p>';
    return;
  }

  productList.innerHTML = filtered
    .map((product) => {
      const inCart = state.cart.get(product.id)?.quantity || 0;
      const availableStock = Math.max(product.stock - inCart, 0);
      return `
      <article class="product-card ${availableStock === 0 ? 'out-of-stock' : ''}">
        <div class="product-header">
          <h3>${product.name}</h3>
          <span class="sku-label">${product.sku}</span>
        </div>
        <p>${product.description}</p>
        <div class="product-meta">
          <span class="price">${formatRupiah(product.price)}</span>
          <span class="stock-label">${availableStock > 0 ? `${availableStock} stok` : 'Habis'}</span>
        </div>
        <button data-product-id="${product.id}" class="primary-button" ${availableStock === 0 ? 'disabled' : ''}>Tambah</button>
      </article>`;
    })
    .join('');
};

const renderCart = () => {
  const items = Array.from(state.cart.values());
  cartItems.innerHTML = items.length
    ? items
        .map(
          (item) => `
      <div class="cart-item">
        <div class="item-info">
          <strong>${item.name}</strong>
          <small>${formatRupiah(item.price)}</small>
        </div>
        <div class="item-actions">
          <div class="quantity-controls">
            <button data-decrease-id="${item.id}" class="quantity-button">−</button>
            <span>${item.quantity}</span>
            <button data-increase-id="${item.id}" class="quantity-button">+</button>
          </div>
          <div class="summary-row">
            <span>Subtotal</span>
            <strong>${formatRupiah(item.price * item.quantity)}</strong>
          </div>
          <button data-remove-id="${item.id}" class="danger-button">Hapus</button>
        </div>
      </div>`
        )
        .join('')
    : '<p class="empty-state">Keranjang kosong. Tambahkan produk terlebih dahulu.</p>';
  updateTotals();
};

const renderProductSelect = () => {
  stockProductSelect.innerHTML = state.products
    .map((product) => `<option value="${product.id}">${product.sku} — ${product.name}</option>`)
    .join('');
};

const renderTransactions = () => {
  transactionHistory.innerHTML = state.transactions
    .map(
      (trx) => `
      <div class="transaction-card">
        <div class="transaction-header">
          <div>
            <strong>${trx.customer_name || 'Pelanggan Umum'}</strong>
            <span>${new Date(trx.created_at).toLocaleString('id-ID')}</span>
          </div>
          <span>${formatRupiah(trx.total)}</span>
        </div>
        <div class="transaction-details">
          <span>Kasir: ${trx.cashier_name}</span>
          <span>Tunai: ${formatRupiah(trx.cash)}</span>
          <span>Kembali: ${formatRupiah(trx.change_amount)}</span>
        </div>
        <div class="transaction-items">
          ${trx.items.map((item) => `<div>${item.product_name} x${item.quantity} = ${formatRupiah(item.price * item.quantity)}</div>`).join('')}
        </div>
      </div>`
    )
    .join('');
};

const updateTotals = () => {
  const items = Array.from(state.cart.values());
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  cartTotal.textContent = formatRupiah(total);
  cartCount.textContent = items.reduce((sum, item) => sum + item.quantity, 0);

  const cash = Number(cashInput.value || 0);
  const change = cash - total;
  changeAmount.textContent = formatRupiah(Math.max(change, 0));
  checkoutButton.disabled = total === 0 || cash < total;

  if (total === 0) {
    paymentMessage.textContent = 'Tambahkan barang ke keranjang untuk melanjutkan pembayaran.';
  } else if (cash < total) {
    paymentMessage.textContent = 'Jumlah tunai kurang. Masukkan tunai yang cukup untuk melanjutkan.';
  } else {
    paymentMessage.textContent = 'Jumlah tunai cukup. Klik Bayar untuk menyelesaikan transaksi.';
  }
};

const showError = (element, message) => {
  element.textContent = message;
  setTimeout(() => {
    if (element.textContent === message) {
      element.textContent = '';
    }
  }, 4000);
};

const handleLogin = async () => {
  try {
    const response = await apiRequest(endpoints.login, {
      method: 'POST',
      body: JSON.stringify({ username: loginUsername.value.trim(), password: loginPassword.value }),
    });
    setUser(response.user, response.token);
    await refreshData();
  } catch (error) {
    showError(loginMessage, error.message);
  }
};

const handleLogout = () => {
  state.token = null;
  state.currentUser = null;
  state.products = [];
  state.users = [];
  state.transactions = [];
  state.cart.clear();
  state.searchQuery = '';
  localStorage.removeItem('kasirToken');
  localStorage.removeItem('kasirUser');
  window.location.href = 'index.html';
};

const refreshData = async () => {
  await loadProducts();
  await loadTransactions();
  await loadUsers();
  renderCart();
};

const addProduct = async () => {
  try {
    await apiRequest(endpoints.products, {
      method: 'POST',
      body: JSON.stringify({
        sku: newProductSkuInput.value.trim(),
        name: newProductNameInput.value.trim(),
        description: newProductDescriptionInput.value.trim(),
        price: Number(newProductPriceInput.value),
        stock: Number(newProductStockInput.value),
      }),
    });
    newProductSkuInput.value = '';
    newProductNameInput.value = '';
    newProductPriceInput.value = '';
    newProductStockInput.value = '';
    newProductDescriptionInput.value = '';
    await loadProducts();
  } catch (error) {
    alert(error.message);
  }
};

const applyStockMovement = async () => {
  try {
    const productId = Number(stockProductSelect.value);
    const movementType = stockMovementType.value;
    const quantity = Number(stockMovementQty.value);
    const note = stockMovementNote.value.trim();
    if (!productId || quantity <= 0) {
      alert('Pilih produk dan masukkan jumlah yang valid.');
      return;
    }
    await apiRequest(`${endpoints.products}/${productId}/stock`, {
      method: 'POST',
      body: JSON.stringify({ movementType, quantity, note }),
    });
    stockMovementQty.value = '';
    stockMovementNote.value = '';
    await loadProducts();
  } catch (error) {
    alert(error.message);
  }
};

const addUser = async () => {
  try {
    await apiRequest(endpoints.users, {
      method: 'POST',
      body: JSON.stringify({
        username: newUserUsername.value.trim(),
        name: newUserName.value.trim(),
        password: newUserPassword.value,
        role: newUserRole.value,
      }),
    });
    newUserUsername.value = '';
    newUserName.value = '';
    newUserPassword.value = '';
    newUserRole.value = 'kasir';
    await loadUsers();
  } catch (error) {
    alert(error.message);
  }
};

const buildReceipt = (transactionId) => {
  const items = Array.from(state.cart.values());
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const cash = Number(cashInput.value || 0);
  const change = cash - total;
  const customer = customerNameInput.value.trim() || 'Pelanggan Umum';
  const lines = [];
  lines.push('====== ALFAMART ======');
  lines.push(`No. Transaksi: ${transactionId}`);
  lines.push(`Kasir: ${state.currentUser.name}`);
  lines.push(`Nama: ${customer}`);
  lines.push(`Tanggal: ${new Date().toLocaleString('id-ID')}`);
  lines.push('-----------------------------');
  items.forEach((item) => {
    lines.push(`${item.name} x${item.quantity}  ${formatRupiah(item.price * item.quantity)}`);
  });
  lines.push('-----------------------------');
  lines.push(`Total: ${formatRupiah(total)}`);
  lines.push(`Tunai: ${formatRupiah(cash)}`);
  lines.push(`Kembali: ${formatRupiah(change)}`);
  lines.push('-----------------------------');
  lines.push('Terima kasih atas kunjungan Anda!');
  return lines.join('\n');
};

const checkout = async () => {
  try {
    const items = Array.from(state.cart.values()).map((item) => ({
      productId: item.id,
      quantity: item.quantity,
    }));
    const total = items.reduce((sum, item) => sum + state.products.find((p) => p.id === item.productId).price * item.quantity, 0);
    const cash = Number(cashInput.value || 0);
    if (items.length === 0) {
      alert('Keranjang masih kosong.');
      return;
    }
    if (cash < total) {
      alert('Uang tunai kurang.');
      return;
    }
    const response = await apiRequest(endpoints.transactions, {
      method: 'POST',
      body: JSON.stringify({
        customerName: customerNameInput.value.trim(),
        cash,
        items,
      }),
    });
    receiptContent.innerHTML = `<pre>${buildReceipt(response.transactionId || state.currentTransactionId)}</pre>`;
    receiptPanel.classList.remove('hidden');
    state.cart.clear();
    customerNameInput.value = '';
    cashInput.value = '';
    await refreshData();
  } catch (error) {
    alert(error.message);
  }
};

const addToCart = (productId) => {
  const product = state.products.find((item) => item.id === productId);
  if (!product) return;
  const currentQuantity = state.cart.get(productId)?.quantity || 0;
  if (currentQuantity + 1 > product.stock) {
    alert('Stok tidak cukup.');
    return;
  }
  state.cart.set(productId, {
    ...product,
    quantity: currentQuantity + 1,
  });
  renderProducts();
  renderCart();
};

const changeQuantity = (productId, amount) => {
  const item = state.cart.get(productId);
  if (!item) return;
  const product = state.products.find((p) => p.id === productId);
  const nextQuantity = item.quantity + amount;
  if (nextQuantity <= 0) {
    state.cart.delete(productId);
  } else if (nextQuantity > product.stock) {
    alert('Stok tidak cukup.');
    return;
  } else {
    state.cart.set(productId, { ...item, quantity: nextQuantity });
  }
  renderProducts();
  renderCart();
};

const removeFromCart = (productId) => {
  state.cart.delete(productId);
  renderProducts();
  renderCart();
};

const clearCart = () => {
  state.cart.clear();
  cartItems.innerHTML = '';
  cartCount.textContent = '0';
  cartTotal.textContent = formatRupiah(0);
  changeAmount.textContent = formatRupiah(0);
  customerNameInput.value = '';
  cashInput.value = '';
  paymentMessage.textContent = 'Tambahkan barang untuk melanjutkan pembayaran.';
  renderProducts();
};

loginButton.addEventListener('click', handleLogin);
logoutButton.addEventListener('click', handleLogout);
productSearch.addEventListener('input', (event) => {
  state.searchQuery = event.target.value.trim();
  renderProducts();
});
addProductButton.addEventListener('click', addProduct);
applyStockMovementButton.addEventListener('click', applyStockMovement);
addUserButton.addEventListener('click', addUser);
clearCartButton.addEventListener('click', clearCart);
checkoutButton.addEventListener('click', checkout);
printReceiptButton.addEventListener('click', () => window.print());
newTransactionButton.addEventListener('click', () => receiptPanel.classList.add('hidden'));

productList.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-product-id]');
  if (!button) return;
  addToCart(Number(button.dataset.productId));
});

cartItems.addEventListener('click', (event) => {
  const decreaseButton = event.target.closest('button[data-decrease-id]');
  if (decreaseButton) {
    changeQuantity(Number(decreaseButton.dataset.decreaseId), -1);
    return;
  }
  const increaseButton = event.target.closest('button[data-increase-id]');
  if (increaseButton) {
    changeQuantity(Number(increaseButton.dataset.increaseId), 1);
    return;
  }
  const removeButton = event.target.closest('button[data-remove-id]');
  if (!removeButton) return;
  removeFromCart(Number(removeButton.dataset.removeId));
});

initApp();
