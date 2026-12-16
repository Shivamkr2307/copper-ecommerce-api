const state = {
  token: localStorage.getItem('copper_jwt') || '',
  user: null,
  products: [],
  categories: [],
  cart: { items: [], itemCount: 0, totalAmount: 0 },
  myOrders: [],
  adminDashboard: null,
  adminOrders: [],
  activeView: 'shop',
  filters: {
    search: '',
    category: 'All',
    minPrice: '',
    maxPrice: '',
    sort: 'newest',
  },
  authMode: 'login',
};

const API_PRESETS = [
  {
    method: 'GET',
    path: '/api/health',
    label: 'Health & Storage Status',
    body: '',
  },
  {
    method: 'POST',
    path: '/api/auth/register',
    label: 'Register Customer',
    body: JSON.stringify(
      {
        name: 'Vikram Nair',
        email: `vikram.${Math.floor(Math.random() * 1000)}@copper.store`,
        password: 'Password@123',
      },
      null,
      2
    ),
  },
  {
    method: 'POST',
    path: '/api/auth/login',
    label: 'Login (Customer / Admin)',
    body: JSON.stringify(
      {
        email: 'customer@copper.store',
        password: 'Customer@123',
      },
      null,
      2
    ),
  },
  {
    method: 'GET',
    path: '/api/products?category=Audio&minPrice=500&maxPrice=3000',
    label: 'List & Filter Products',
    body: '',
  },
  {
    method: 'GET',
    path: '/api/products/prod-101',
    label: 'Product Details',
    body: '',
  },
  {
    method: 'POST',
    path: '/api/products',
    label: 'Create Product (Admin)',
    body: JSON.stringify(
      {
        name: 'Copper Desk Lamp',
        description: 'Warm LED architect lamp with USB-C charging base',
        price: 1899,
        category: 'Workspace',
        stock: 14,
        sku: 'SKU-0299',
        imageUrl: '',
      },
      null,
      2
    ),
  },
  {
    method: 'POST',
    path: '/api/cart',
    label: 'Add Item to Cart',
    body: JSON.stringify({ productId: 'prod-102', quantity: 1 }, null, 2),
  },
  {
    method: 'GET',
    path: '/api/cart',
    label: 'View Server-Calculated Cart',
    body: '',
  },
  {
    method: 'POST',
    path: '/api/orders',
    label: 'Place Order from Cart',
    body: JSON.stringify(
      {
        shippingAddress: '42 Indiranagar 100ft Rd, Bengaluru',
      },
      null,
      2
    ),
  },
  {
    method: 'GET',
    path: '/api/orders/my-orders',
    label: 'View My Orders',
    body: '',
  },
  {
    method: 'PATCH',
    path: '/api/orders/ORD-1084/status',
    label: 'Update Order Status (Admin)',
    body: JSON.stringify({ status: 'Shipped' }, null, 2),
  },
];

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatINR(num) {
  return '₹' + Number(num || 0).toLocaleString('en-IN');
}

function showToast(message, type = 'info') {
  const stack = document.getElementById('toastStack');
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'toast-error' : type === 'success' ? 'toast-success' : ''}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

async function apiFetch(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Request failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function setToken(token, user) {
  state.token = token || '';
  state.user = user || null;
  if (token) {
    localStorage.setItem('copper_jwt', token);
  } else {
    localStorage.removeItem('copper_jwt');
  }
  renderUserChrome();
}

function renderUserChrome() {
  const user = state.user;
  const initial = user ? user.name.charAt(0).toUpperCase() : '?';

  document.getElementById('sidebarAvatar').textContent = initial;
  document.getElementById('sidebarUserName').textContent = user ? user.name : 'Guest Visitor';
  document.getElementById('sidebarUserRole').textContent = user ? user.role.toUpperCase() : 'PUBLIC';

  document.getElementById('topbarAvatar').textContent = initial;
  document.getElementById('topbarName').textContent = user ? user.name.split(' ')[0] : 'Sign In';
  document.getElementById('topbarRole').textContent = user
    ? `${user.role === 'admin' ? 'Admin' : 'Customer'}`
    : 'Customer / Admin';

  const logoutBtn = document.getElementById('logoutBtn');
  logoutBtn.classList.toggle('hidden', !user);

  if (user && user.role === 'admin') {
    document.getElementById('adminGreeting').textContent = `Good day, ${user.name.split(' ')[0]}!`;
  }
}

function formatDateHeading() {
  return new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

async function restoreSession() {
  if (!state.token) {
    renderUserChrome();
    return;
  }
  try {
    const data = await apiFetch('/api/auth/me');
    state.user = data.user;
    renderUserChrome();
    await loadCart();
  } catch (_) {
    setToken('', null);
  }
}

async function loginWithCredentials(email, password) {
  const data = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setToken(data.token, data.user);
  showToast(`Signed in as ${data.user.name} (${data.user.role})`, 'success');
  closeAuthModal();
  await loadCart();
  if (data.user.role === 'admin' && state.activeView.startsWith('admin')) {
    await refreshCurrentView();
  } else if (data.user.role === 'admin' && state.activeView === 'shop') {
    await refreshCurrentView();
  } else {
    await refreshCurrentView();
  }
}

async function switchView(viewId) {
  state.activeView = viewId;
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  const target = document.getElementById(`view-${viewId}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewId);
  });

  const labels = {
    shop: 'Browse Shop',
    'my-orders': 'My Orders',
    'admin-dashboard': 'Dashboard',
    'admin-products': 'Products & Stock',
    'admin-orders': 'Manage Orders',
    'api-explorer': 'API Explorer',
  };
  document.getElementById('breadcrumbCurrent').textContent = labels[viewId] || viewId;
  document.getElementById('sidebar').classList.remove('open');

  await refreshCurrentView();
}

async function refreshCurrentView() {
  if (state.activeView === 'shop') {
    await loadProducts();
  } else if (state.activeView === 'my-orders') {
    await loadMyOrders();
  } else if (state.activeView === 'admin-dashboard') {
    await loadAdminDashboard();
  } else if (state.activeView === 'admin-products') {
    await loadAdminProducts();
  } else if (state.activeView === 'admin-orders') {
    await loadAdminOrders();
  }
}

/* ---------------- STOREFRONT ---------------- */
async function loadProducts() {
  const params = new URLSearchParams();
  if (state.filters.search) params.set('search', state.filters.search);
  if (state.filters.category && state.filters.category !== 'All') {
    params.set('category', state.filters.category);
  }
  if (state.filters.minPrice !== '') params.set('minPrice', state.filters.minPrice);
  if (state.filters.maxPrice !== '') params.set('maxPrice', state.filters.maxPrice);
  if (state.filters.sort) params.set('sort', state.filters.sort);

  const data = await apiFetch(`/api/products?${params.toString()}`);
  state.products = data.products || [];
  state.categories = data.categories || [];
  renderCategoryPills();
  renderProductGrid();
}

function renderCategoryPills() {
  const container = document.getElementById('categoryPills');
  const cats = ['All', ...state.categories];
  container.innerHTML = cats
    .map(
      (cat) =>
        `<button class="pill ${state.filters.category === cat ? 'active' : ''}" data-category="${esc(cat)}" type="button">${esc(cat)}</button>`
    )
    .join('');

  container.querySelectorAll('.pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filters.category = btn.dataset.category;
      loadProducts();
    });
  });
}

function renderProductGrid() {
  const grid = document.getElementById('productGrid');
  if (!state.products.length) {
    grid.innerHTML = `<div class="card empty-state" style="grid-column: 1 / -1;">No products match your search or filter criteria.</div>`;
    return;
  }

  grid.innerHTML = state.products
    .map((p) => {
      const stockClass = p.stock <= 5 ? 'stock-low' : 'stock-ok';
      const stockText = p.stock > 0 ? `${p.stock} in stock` : 'Out of stock';
      const fallbackImg = `data:image/svg+xml;utf8,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#F4EFE8"/><text x="200" y="155" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#6E7685">${p.name}</text></svg>`
      )}`;
      return `
        <article class="card product-card">
          <div class="product-img-wrap" data-detail-id="${esc(p.id)}">
            <img src="${esc(p.imageUrl || fallbackImg)}" alt="${esc(p.name)}" />
            <span class="product-cat-tag">${esc(p.category)}</span>
          </div>
          <div class="product-body">
            <div class="product-sku">${esc(p.sku || p.id)}</div>
            <h3 class="product-title" data-detail-id="${esc(p.id)}">${esc(p.name)}</h3>
            <p class="product-desc">${esc(p.description)}</p>
            <div class="product-footer">
              <div>
                <div class="product-price">${formatINR(p.price)}</div>
                <div class="stock-note ${stockClass}">${stockText}</div>
              </div>
              <button class="btn btn-primary btn-sm" data-add-cart="${esc(p.id)}" ${p.stock <= 0 ? 'disabled' : ''} type="button">
                ${p.stock > 0 ? '+ Add to Cart' : 'Sold Out'}
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  grid.querySelectorAll('[data-detail-id]').forEach((el) => {
    el.addEventListener('click', () => openProductDetail(el.dataset.detailId));
  });
  grid.querySelectorAll('[data-add-cart]').forEach((btn) => {
    btn.addEventListener('click', () => handleAddToCart(btn.dataset.addCart));
  });
}

async function openProductDetail(productId) {
  try {
    const data = await apiFetch(`/api/products/${encodeURIComponent(productId)}`);
    const p = data.product;
    document.getElementById('detailTitle').textContent = p.name;
    document.getElementById('detailContent').innerHTML = `
      <img src="${esc(p.imageUrl)}" alt="${esc(p.name)}" />
      <div>
        <div class="product-sku" style="margin-bottom:6px;">${esc(p.sku)} &bull; ${esc(p.category)}</div>
        <div style="font-size:1.5rem;font-weight:800;margin-bottom:8px;">${formatINR(p.price)}</div>
        <p style="color:var(--muted);line-height:1.55;margin-top:0;">${esc(p.description)}</p>
        <p style="font-size:0.85rem;font-weight:600;">Availability: ${p.stock > 0 ? `${p.stock} units ready to ship` : 'Out of stock'}</p>
        <button class="btn btn-primary" id="detailAddBtn" ${p.stock <= 0 ? 'disabled' : ''} type="button">Add to Cart</button>
      </div>
    `;
    document.getElementById('detailAddBtn').addEventListener('click', async () => {
      await handleAddToCart(p.id);
      document.getElementById('detailModal').classList.add('hidden');
    });
    document.getElementById('detailModal').classList.remove('hidden');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ---------------- CART & ORDERS ---------------- */
async function loadCart() {
  if (!state.token) {
    state.cart = { items: [], itemCount: 0, totalAmount: 0 };
    renderCart();
    return;
  }
  try {
    const data = await apiFetch('/api/cart');
    state.cart = data.cart;
    renderCart();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleAddToCart(productId) {
  if (!state.token) {
    showToast('Please sign in first (try Quick Customer Login in the sidebar!)', 'error');
    openAuthModal();
    return;
  }
  try {
    const data = await apiFetch('/api/cart', {
      method: 'POST',
      body: JSON.stringify({ productId, quantity: 1 }),
    });
    state.cart = data.cart;
    renderCart();
    showToast('Added item to cart', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function updateCartQty(productId, quantity) {
  try {
    const data = await apiFetch(`/api/cart/${encodeURIComponent(productId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    });
    state.cart = data.cart;
    renderCart();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function removeCartItem(productId) {
  try {
    const data = await apiFetch(`/api/cart/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
    });
    state.cart = data.cart;
    renderCart();
    showToast('Removed from cart');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderCart() {
  const badge = document.getElementById('cartBadge');
  badge.textContent = state.cart.itemCount || 0;
  document.getElementById('cartTotalValue').textContent = formatINR(state.cart.totalAmount || 0);

  const container = document.getElementById('cartItemsContainer');
  if (!state.token) {
    container.innerHTML = `<div class="empty-state">Sign in as a Customer or Admin to manage your server-side cart.</div>`;
    return;
  }
  if (!state.cart.items || !state.cart.items.length) {
    container.innerHTML = `<div class="empty-state">Your shopping cart is empty. Add products from the shop!</div>`;
    return;
  }

  container.innerHTML = state.cart.items
    .map(
      (item) => `
      <div class="cart-item-row">
        <div class="cart-item-info">
          <strong>${esc(item.name)}</strong>
          <small>${formatINR(item.price)} &times; ${item.quantity} = <strong>${formatINR(item.lineTotal)}</strong> (Stock: ${item.stock})</small>
        </div>
        <div class="qty-stepper">
          <button class="qty-btn" data-qty-dec="${esc(item.productId)}" data-qty="${item.quantity}" type="button">-</button>
          <span>${item.quantity}</span>
          <button class="qty-btn" data-qty-inc="${esc(item.productId)}" data-qty="${item.quantity}" type="button">+</button>
          <button class="btn btn-ghost btn-sm" data-qty-del="${esc(item.productId)}" type="button">&times;</button>
        </div>
      </div>
    `
    )
    .join('');

  container.querySelectorAll('[data-qty-dec]').forEach((b) =>
    b.addEventListener('click', () => updateCartQty(b.dataset.qtyDec, Number(b.dataset.qty) - 1))
  );
  container.querySelectorAll('[data-qty-inc]').forEach((b) =>
    b.addEventListener('click', () => updateCartQty(b.dataset.qtyInc, Number(b.dataset.qty) + 1))
  );
  container.querySelectorAll('[data-qty-del]').forEach((b) =>
    b.addEventListener('click', () => removeCartItem(b.dataset.qtyDel))
  );
}

async function placeOrder() {
  if (!state.token) {
    openAuthModal();
    return;
  }
  const shippingAddress = document.getElementById('shippingAddressInput').value.trim();
  try {
    const data = await apiFetch('/api/orders', {
      method: 'POST',
      body: JSON.stringify({ shippingAddress }),
    });
    showToast(`Order ${data.order.id} placed (${formatINR(data.order.totalAmount)})!`, 'success');
    closeCartDrawer();
    await loadCart();
    await loadProducts();
    await switchView('my-orders');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadMyOrders() {
  const container = document.getElementById('myOrdersContainer');
  if (!state.token) {
    container.innerHTML = `<div class="card empty-state">Please sign in to view your order history.</div>`;
    return;
  }
  try {
    const data = await apiFetch('/api/orders/my-orders');
    state.myOrders = data.orders || [];
    if (!state.myOrders.length) {
      container.innerHTML = `<div class="card empty-state">You have not placed any orders yet.</div>`;
      return;
    }
    container.innerHTML = state.myOrders
      .map(
        (order) => `
        <div class="card order-card">
          <div class="order-card-head">
            <div>
              <strong>${esc(order.id)}</strong>
              <span style="color:var(--muted);font-size:0.82rem;margin-left:8px;">${new Date(order.createdAt).toLocaleString()}</span>
            </div>
            <span class="badge badge-${esc(order.status.toLowerCase())}">${esc(order.status)}</span>
          </div>
          <div class="order-items-list">
            ${order.items
              .map(
                (i) => `
                <div class="order-item-line">
                  <span>${esc(i.name)} &times; ${i.quantity}</span>
                  <strong>${formatINR(i.lineTotal)}</strong>
                </div>
              `
              )
              .join('')}
          </div>
          <div class="order-card-foot">
            <span style="color:var(--muted);">Ship to: ${esc(order.shippingAddress)}</span>
            <strong>Total: ${formatINR(order.totalAmount)}</strong>
          </div>
        </div>
      `
      )
      .join('');
  } catch (err) {
    container.innerHTML = `<div class="card empty-state">${esc(err.message)}</div>`;
  }
}

/* ---------------- ADMIN CONSOLE ---------------- */
function ensureAdminAccess(targetContainerId) {
  if (!state.token || state.user?.role !== 'admin') {
    if (targetContainerId) {
      document.getElementById(targetContainerId).innerHTML = `
        <tr><td colspan="6" class="empty-state">Admin role required. Click <strong>Quick Demo Login &rarr; Admin</strong> in the sidebar to explore the Copper Admin Console.</td></tr>
      `;
    }
    return false;
  }
  return true;
}

async function loadAdminDashboard() {
  document.getElementById('adminDateLine').textContent = formatDateHeading();
  if (!state.token || state.user?.role !== 'admin') {
    document.getElementById('kpiRevenue').textContent = 'Admin Only';
    document.getElementById('kpiOrders').textContent = '—';
    document.getElementById('kpiProducts').textContent = '—';
    document.getElementById('kpiPending').textContent = '—';
    ensureAdminAccess('recentOrdersTbody');
    ensureAdminAccess('inventoryAlertsTbody');
    return;
  }
  try {
    const data = await apiFetch('/api/admin/dashboard');
    const d = data.dashboard;
    document.getElementById('kpiRevenue').textContent = formatINR(d.totalRevenue);
    document.getElementById('kpiOrders').textContent = d.totalOrders.toLocaleString('en-IN');
    document.getElementById('kpiProducts').textContent = d.activeProducts;
    document.getElementById('kpiProductsSub').textContent = `${d.totalProducts} total SKUs`;
    document.getElementById('kpiPending').textContent = d.pendingOrders;
    document.getElementById('kpiPendingBadge').textContent = `${d.pendingOrders} active`;

    document.getElementById('recentOrdersTbody').innerHTML = d.recentOrders
      .map(
        (o) => `
        <tr>
          <td><strong>${esc(o.id)}</strong></td>
          <td>${esc(o.customerName)}</td>
          <td>${esc(o.items.map((i) => i.name).join(', '))}</td>
          <td><strong>${formatINR(o.totalAmount)}</strong></td>
          <td><span class="badge badge-${esc(o.status.toLowerCase())}">${esc(o.status)}</span></td>
        </tr>
      `
      )
      .join('');

    document.getElementById('inventoryAlertsTbody').innerHTML = d.inventoryAlerts.length
      ? d.inventoryAlerts
          .map(
            (a) => `
            <tr>
              <td><strong>${esc(a.name)}</strong></td>
              <td class="mono">${esc(a.sku)}</td>
              <td>${a.stock} left</td>
              <td><span class="badge badge-${esc(a.level.toLowerCase())}">${esc(a.level)}</span></td>
            </tr>
          `
          )
          .join('')
      : `<tr><td colspan="4" class="empty-state">All products are well stocked!</td></tr>`;
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadAdminProducts() {
  if (!ensureAdminAccess('adminProductsTbody')) return;
  try {
    const data = await apiFetch('/api/products');
    state.products = data.products || [];
    document.getElementById('adminProductsTbody').innerHTML = state.products
      .map(
        (p) => `
        <tr>
          <td><strong>${esc(p.name)}</strong></td>
          <td class="mono">${esc(p.sku)}</td>
          <td>${esc(p.category)}</td>
          <td><strong>${formatINR(p.price)}</strong></td>
          <td><span class="badge ${p.stock <= 5 ? 'badge-low' : 'badge-delivered'}">${p.stock} units</span></td>
          <td>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-secondary btn-sm" data-edit-prod="${esc(p.id)}" type="button">Edit</button>
              <button class="btn btn-danger btn-sm" data-del-prod="${esc(p.id)}" type="button">Delete</button>
            </div>
          </td>
        </tr>
      `
      )
      .join('');

    document.querySelectorAll('[data-edit-prod]').forEach((b) =>
      b.addEventListener('click', () => openProductModal(b.dataset.editProd))
    );
    document.querySelectorAll('[data-del-prod]').forEach((b) =>
      b.addEventListener('click', () => deleteProduct(b.dataset.delProd))
    );
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadAdminOrders() {
  if (!ensureAdminAccess('adminOrdersTbody')) return;
  const status = document.getElementById('adminOrderStatusFilter').value;
  try {
    const qs = status && status !== 'All' ? `?status=${encodeURIComponent(status)}` : '';
    const data = await apiFetch(`/api/orders${qs}`);
    state.adminOrders = data.orders || [];
    if (!state.adminOrders.length) {
      document.getElementById('adminOrdersTbody').innerHTML = `<tr><td colspan="6" class="empty-state">No orders found.</td></tr>`;
      return;
    }
    document.getElementById('adminOrdersTbody').innerHTML = state.adminOrders
      .map(
        (o) => `
        <tr>
          <td><strong>${esc(o.id)}</strong></td>
          <td>${esc(o.customerName)}<br /><small style="color:var(--muted);">${esc(o.customerEmail)}</small></td>
          <td>${esc(o.items.map((i) => `${i.name} (x${i.quantity})`).join(', '))}</td>
          <td><strong>${formatINR(o.totalAmount)}</strong></td>
          <td><span class="badge badge-${esc(o.status.toLowerCase())}">${esc(o.status)}</span></td>
          <td>
            <select data-order-status="${esc(o.id)}" aria-label="Change status for ${esc(o.id)}">
              ${['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled']
                .map((s) => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${s}</option>`)
                .join('')}
            </select>
          </td>
        </tr>
      `
      )
      .join('');

    document.querySelectorAll('[data-order-status]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        try {
          await apiFetch(`/api/orders/${encodeURIComponent(sel.dataset.orderStatus)}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status: sel.value }),
          });
          showToast(`Order ${sel.dataset.orderStatus} marked ${sel.value}`, 'success');
          await loadAdminOrders();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openProductModal(productId = null) {
  if (state.user?.role !== 'admin') {
    showToast('Sign in as Admin to add or edit products', 'error');
    openAuthModal();
    return;
  }
  const prod = productId ? state.products.find((p) => p.id === productId) : null;
  document.getElementById('productModalTitle').textContent = prod ? `Edit ${prod.name}` : 'Add New Product';
  document.getElementById('prodIdInput').value = prod ? prod.id : '';
  document.getElementById('prodNameInput').value = prod ? prod.name : '';
  document.getElementById('prodSkuInput').value = prod ? prod.sku : '';
  document.getElementById('prodCategoryInput').value = prod ? prod.category : 'Workspace';
  document.getElementById('prodPriceInput').value = prod ? prod.price : '';
  document.getElementById('prodStockInput').value = prod ? prod.stock : 10;
  document.getElementById('prodImageInput').value = prod ? prod.imageUrl : '';
  document.getElementById('prodDescInput').value = prod ? prod.description : '';
  document.getElementById('productModal').classList.remove('hidden');
}

async function saveProductForm(e) {
  e.preventDefault();
  const id = document.getElementById('prodIdInput').value;
  const payload = {
    name: document.getElementById('prodNameInput').value.trim(),
    sku: document.getElementById('prodSkuInput').value.trim() || undefined,
    category: document.getElementById('prodCategoryInput').value.trim(),
    price: Number(document.getElementById('prodPriceInput').value),
    stock: Number(document.getElementById('prodStockInput').value),
    imageUrl: document.getElementById('prodImageInput').value.trim(),
    description: document.getElementById('prodDescInput').value.trim(),
  };

  try {
    if (id) {
      await apiFetch(`/api/products/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      showToast('Product updated', 'success');
    } else {
      await apiFetch('/api/products', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast('Product created', 'success');
    }
    document.getElementById('productModal').classList.add('hidden');
    await refreshCurrentView();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteProduct(productId) {
  try {
    await apiFetch(`/api/products/${encodeURIComponent(productId)}`, { method: 'DELETE' });
    showToast('Product deleted', 'success');
    await loadAdminProducts();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ---------------- API EXPLORER ---------------- */
function initApiExplorer() {
  const list = document.getElementById('apiEndpointList');
  list.innerHTML = API_PRESETS.map(
    (ep, idx) => `
    <button class="endpoint-btn ${idx === 3 ? 'active' : ''}" data-preset-idx="${idx}" type="button">
      <span class="method-pill method-${ep.method}">${ep.method}</span>
      <div>
        <div style="font-weight:600;">${esc(ep.label)}</div>
        <div class="mono" style="font-size:0.72rem;color:var(--muted);">${esc(ep.path)}</div>
      </div>
    </button>
  `
  ).join('');

  const selectPreset = (idx) => {
    const ep = API_PRESETS[idx];
    document.getElementById('runnerMethod').textContent = ep.method;
    document.getElementById('runnerMethod').className = `method-pill method-${ep.method}`;
    document.getElementById('runnerPath').value = ep.path;
    document.getElementById('runnerBody').value = ep.body;
    list.querySelectorAll('.endpoint-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.presetIdx) === idx);
    });
  };

  list.querySelectorAll('.endpoint-btn').forEach((btn) => {
    btn.addEventListener('click', () => selectPreset(Number(btn.dataset.presetIdx)));
  });

  selectPreset(3);
}

async function runExplorerRequest() {
  const method = document.getElementById('runnerMethod').textContent.trim();
  const path = document.getElementById('runnerPath').value.trim();
  const rawBody = document.getElementById('runnerBody').value.trim();

  const headers = {};
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const opts = { method, headers };

  if (method !== 'GET' && method !== 'DELETE' && rawBody) {
    headers['Content-Type'] = 'application/json';
    opts.body = rawBody;
  }

  try {
    const res = await fetch(path, opts);
    const data = await res.json().catch(() => ({}));
    document.getElementById('runnerStatus').textContent = `HTTP ${res.status}`;
    document.getElementById('runnerResponse').textContent = JSON.stringify(data, null, 2);
    if (path === '/api/auth/login' || path === '/api/auth/register') {
      if (data.token && data.user) {
        setToken(data.token, data.user);
        await loadCart();
      }
    }
  } catch (err) {
    document.getElementById('runnerStatus').textContent = 'ERR';
    document.getElementById('runnerResponse').textContent = err.message;
  }
}

/* ---------------- DRAWER & MODALS ---------------- */
function openCartDrawer() {
  document.getElementById('cartBackdrop').classList.remove('hidden');
  document.getElementById('cartDrawer').classList.remove('hidden');
  loadCart();
}

function closeCartDrawer() {
  document.getElementById('cartBackdrop').classList.add('hidden');
  document.getElementById('cartDrawer').classList.add('hidden');
}

function openAuthModal() {
  document.getElementById('authModal').classList.remove('hidden');
}

function closeAuthModal() {
  document.getElementById('authModal').classList.add('hidden');
}

function setAuthMode(mode) {
  state.authMode = mode;
  document.getElementById('loginTabBtn').classList.toggle('active', mode === 'login');
  document.getElementById('registerTabBtn').classList.toggle('active', mode === 'register');
  document.getElementById('registerNameField').classList.toggle('hidden', mode === 'login');
  document.getElementById('authSubmitBtn').textContent = mode === 'login' ? 'Sign In' : 'Create Account';
}

/* ---------------- BOOTSTRAP ---------------- */
document.addEventListener('DOMContentLoaded', async () => {
  initApiExplorer();

  // Navigation
  document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.getElementById('mobileMenuBtn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.add('open');
  });
  document.getElementById('sidebarCloseBtn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.remove('open');
  });

  // Search & Filters
  let searchTimer;
  document.getElementById('globalSearchInput').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.filters.search = e.target.value.trim();
      if (state.activeView !== 'shop') {
        switchView('shop');
      } else {
        loadProducts();
      }
    }, 200);
  });

  document.getElementById('minPriceInput').addEventListener('change', (e) => {
    state.filters.minPrice = e.target.value;
    loadProducts();
  });
  document.getElementById('maxPriceInput').addEventListener('change', (e) => {
    state.filters.maxPrice = e.target.value;
    loadProducts();
  });
  document.getElementById('sortSelect').addEventListener('change', (e) => {
    state.filters.sort = e.target.value;
    loadProducts();
  });
  document.getElementById('resetFiltersBtn').addEventListener('click', () => {
    state.filters = { search: '', category: 'All', minPrice: '', maxPrice: '', sort: 'newest' };
    document.getElementById('globalSearchInput').value = '';
    document.getElementById('minPriceInput').value = '';
    document.getElementById('maxPriceInput').value = '';
    document.getElementById('sortSelect').value = 'newest';
    loadProducts();
  });

  // Cart
  document.getElementById('openCartBtn').addEventListener('click', openCartDrawer);
  document.getElementById('closeCartBtn').addEventListener('click', closeCartDrawer);
  document.getElementById('cartBackdrop').addEventListener('click', closeCartDrawer);
  document.getElementById('placeOrderBtn').addEventListener('click', placeOrder);
  document.getElementById('clearCartBtn').addEventListener('click', async () => {
    if (!state.token) return;
    const data = await apiFetch('/api/cart', { method: 'DELETE' });
    state.cart = data.cart;
    renderCart();
  });

  // Auth
  document.getElementById('openAuthBtn').addEventListener('click', openAuthModal);
  document.getElementById('heroAuthBtn').addEventListener('click', openAuthModal);
  document.getElementById('closeAuthModalBtn').addEventListener('click', closeAuthModal);
  document.getElementById('loginTabBtn').addEventListener('click', () => setAuthMode('login'));
  document.getElementById('registerTabBtn').addEventListener('click', () => setAuthMode('register'));

  document.getElementById('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;
    const name = document.getElementById('authName').value.trim();
    try {
      if (state.authMode === 'register') {
        const data = await apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password }),
        });
        setToken(data.token, data.user);
        showToast(`Welcome, ${data.user.name}!`, 'success');
        closeAuthModal();
        await loadCart();
      } else {
        await loginWithCredentials(email, password);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  const demoCustLogin = () => loginWithCredentials('customer@copper.store', 'Customer@123');
  const demoAdminLogin = async () => {
    await loginWithCredentials('admin@copper.store', 'Admin@123');
    await switchView('admin-dashboard');
  };

  document.getElementById('quickCustomerBtn').addEventListener('click', demoCustLogin);
  document.getElementById('quickAdminBtn').addEventListener('click', demoAdminLogin);
  document.getElementById('modalDemoCustomerBtn').addEventListener('click', demoCustLogin);
  document.getElementById('modalDemoAdminBtn').addEventListener('click', demoAdminLogin);

  document.getElementById('logoutBtn').addEventListener('click', () => {
    setToken('', null);
    state.cart = { items: [], itemCount: 0, totalAmount: 0 };
    renderCart();
    showToast('Signed out');
    refreshCurrentView();
  });

  // Admin & Modals
  document.getElementById('quickAddProductHeroBtn').addEventListener('click', () => openProductModal());
  document.getElementById('qaAddProductBtn').addEventListener('click', () => openProductModal());
  document.getElementById('addProductBtn').addEventListener('click', () => openProductModal());
  document.getElementById('closeProductModalBtn').addEventListener('click', () => {
    document.getElementById('productModal').classList.add('hidden');
  });
  document.getElementById('productForm').addEventListener('submit', saveProductForm);
  document.getElementById('closeDetailModalBtn').addEventListener('click', () => {
    document.getElementById('detailModal').classList.add('hidden');
  });

  document.getElementById('qaManageOrdersBtn').addEventListener('click', () => switchView('admin-orders'));
  document.getElementById('viewAllOrdersLink').addEventListener('click', () => switchView('admin-orders'));
  document.getElementById('qaManageProductsBtn').addEventListener('click', () => switchView('admin-products'));
  document.getElementById('manageInventoryLink').addEventListener('click', () => switchView('admin-products'));
  document.getElementById('qaStorefrontBtn').addEventListener('click', () => switchView('shop'));
  document.getElementById('qaApiBtn').addEventListener('click', () => switchView('api-explorer'));
  document.getElementById('openApiFromShopBtn').addEventListener('click', () => switchView('api-explorer'));

  document.getElementById('refreshMyOrdersBtn').addEventListener('click', loadMyOrders);
  document.getElementById('refreshAdminOrdersBtn').addEventListener('click', loadAdminOrders);
  document.getElementById('adminOrderStatusFilter').addEventListener('change', loadAdminOrders);
  document.getElementById('runApiBtn').addEventListener('click', runExplorerRequest);
  document.getElementById('copyTokenBtn').addEventListener('click', async () => {
    if (!state.token) {
      showToast('No active JWT token. Sign in first!', 'error');
      return;
    }
    await navigator.clipboard.writeText(state.token);
    showToast('Active JWT copied to clipboard', 'success');
  });

  await restoreSession();
  await loadProducts();
});
