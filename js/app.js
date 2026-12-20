// Cadastro local de clientes com IndexedDB.
// Os dados permanecem neste aparelho mesmo depois de fechar o navegador.
const DB_NAME = 'MeuControleDeVendasDB';
const DB_VERSION = 4;
const STORE = 'clientes';
const PRODUCT_STORE = 'produtos';
let db;
let editingCustomerId = null;

const toast = document.getElementById('toast');
const form = document.getElementById('customer-form');
const nameInput = document.getElementById('customer-name');
const phoneInput = document.getElementById('customer-phone');
const list = document.getElementById('customer-list');
const searchInput = document.getElementById('customer-search');
let toastTimer;

function showMessage(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('Este navegador não oferece armazenamento local compatível.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE)) {
        const store = database.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('name', 'name', { unique: false });
      }
      if (!database.objectStoreNames.contains(PRODUCT_STORE)) {
        const products = database.createObjectStore(PRODUCT_STORE, { keyPath: 'id' });
        products.createIndex('name', 'name', { unique: false });
      }
      if (!database.objectStoreNames.contains('vendas')) {
        const sales = database.createObjectStore('vendas', { keyPath: 'id' });
        sales.createIndex('customerId', 'customerId', { unique: false });
        sales.createIndex('saleDate', 'saleDate', { unique: false });
      }
      if (!database.objectStoreNames.contains('pagamentos')) {
        const payments = database.createObjectStore('pagamentos', { keyPath: 'id' });
        payments.createIndex('saleId', 'saleId', { unique: false });
        payments.createIndex('paymentDate', 'paymentDate', { unique: false });
        payments.createIndex('customerId', 'customerId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function storeTransaction(mode = 'readonly') {
  return db.transaction(STORE, mode).objectStore(STORE);
}

function getAllCustomers() {
  return new Promise((resolve, reject) => {
    const request = storeTransaction().getAll();
    request.onsuccess = () => resolve(request.result.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
    request.onerror = () => reject(request.error);
  });
}

function saveCustomer(customer) {
  return new Promise((resolve, reject) => {
    const request = storeTransaction('readwrite').put(customer);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function deleteCustomer(id) {
  return new Promise((resolve, reject) => {
    const request = storeTransaction('readwrite').delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function openForm(customer = null) {
  editingCustomerId = customer ? customer.id : null;
  document.getElementById('form-title').textContent = customer ? 'Editar cliente' : 'Novo cliente';
  document.getElementById('save-customer').textContent = customer ? 'Salvar alterações' : 'Salvar cliente';
  nameInput.value = customer?.name || '';
  phoneInput.value = customer?.phone || '';
  form.hidden = false;
  form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => nameInput.focus(), 250);
}

function closeForm() {
  form.hidden = true;
  form.reset();
  editingCustomerId = null;
}

function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

async function renderCustomers() {
  const customers = await getAllCustomers();
  const query = searchInput.value.trim().toLocaleLowerCase('pt-BR');
  const filtered = customers.filter(customer => customer.name.toLocaleLowerCase('pt-BR').includes(query));
  document.getElementById('total-clientes').textContent = customers.length;
  document.getElementById('customer-count').textContent =
    `${filtered.length} ${filtered.length === 1 ? 'cliente' : 'clientes'}`;

  if (!filtered.length) {
    list.innerHTML = `<div class="empty-state">
      <span class="empty-icon">👥</span>
      <strong>${query ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado'}</strong>
      <p>${query ? 'Tente buscar por outro nome.' : 'Toque em “Novo” para adicionar seu primeiro cliente.'}</p>
    </div>`;
    return;
  }

  list.innerHTML = filtered.map(customer => `
    <article class="customer-card">
      <div class="avatar" aria-hidden="true">${escapeHTML(initials(customer.name))}</div>
      <div class="customer-info">
        <strong>${escapeHTML(customer.name)}</strong>
        <small>${customer.phone ? escapeHTML(customer.phone) + ' · ' : ''}Pagamento todo dia 5</small>
      </div>
      <div class="customer-actions">
        <button type="button" data-edit="${escapeHTML(customer.id)}" aria-label="Editar ${escapeHTML(customer.name)}" title="Editar">✎</button>
        <button type="button" data-delete="${escapeHTML(customer.id)}" aria-label="Excluir ${escapeHTML(customer.name)}" title="Excluir">🗑</button>
      </div>
    </article>
  `).join('');

  list.querySelectorAll('[data-edit]').forEach(button => {
    button.addEventListener('click', async () => {
      const customer = customers.find(item => item.id === button.dataset.edit);
      if (customer) openForm(customer);
    });
  });

  list.querySelectorAll('[data-delete]').forEach(button => {
    button.addEventListener('click', async () => {
      const customer = customers.find(item => item.id === button.dataset.delete);
      if (!customer) return;

      // Quando o módulo de vendas existir, este bloqueio também verificará
      // se o cliente possui movimentações financeiras vinculadas.
      if (customer.hasTransactions) {
        showMessage('Este cliente possui movimentações e não pode ser excluído. Inative o cadastro.');
        return;
      }
      if (!confirm(`Deseja excluir o cadastro de ${customer.name}?`)) return;
      try {
        await deleteCustomer(customer.id);
        await renderCustomers();
        showMessage('Cliente excluído.');
      } catch (error) {
        console.error(error);
        showMessage('Não foi possível excluir o cliente.');
      }
    });
  });
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const name = nameInput.value.trim();
  const phone = phoneInput.value.trim();

  if (!name) {
    nameInput.focus();
    showMessage('Informe o nome do cliente.');
    return;
  }

  const customer = {
    id: editingCustomerId || (crypto.randomUUID ? crypto.randomUUID() : `cliente-${Date.now()}-${Math.random().toString(16).slice(2)}`),
    name,
    phone,
    paymentDay: 5,
    createdAt: editingCustomerId ? undefined : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    hasTransactions: false
  };

  try {
    if (editingCustomerId) {
      const existing = (await getAllCustomers()).find(item => item.id === editingCustomerId);
      if (existing) {
        customer.createdAt = existing.createdAt;
        customer.hasTransactions = existing.hasTransactions || false;
      }
    }
    await saveCustomer(customer);
    closeForm();
    await renderCustomers();
    showMessage(editingCustomerId ? 'Cadastro atualizado com sucesso!' : 'Cliente cadastrado com sucesso!');
  } catch (error) {
    console.error(error);
    showMessage('Não foi possível salvar. Verifique o espaço disponível no aparelho.');
  });
});

document.getElementById('new-customer-button').addEventListener('click', () => openForm());
document.getElementById('go-customers').addEventListener('click', () => openForm());
document.getElementById('shortcut-customers').addEventListener('click', () => {
  document.getElementById('customers-section').scrollIntoView({ behavior: 'smooth' });
});
document.getElementById('nav-customers').addEventListener('click', () => {
  document.getElementById('customers-section').scrollIntoView({ behavior: 'smooth' });
});
document.getElementById('cancel-customer').addEventListener('click', closeForm);
document.getElementById('cancel-customer-secondary').addEventListener('click', closeForm);
searchInput.addEventListener('input', renderCustomers);

document.querySelectorAll('[data-message]').forEach(button => {
  button.addEventListener('click', () => showMessage(button.dataset.message));
});



document.getElementById('menu-button').addEventListener('click', () => {
  let menu = document.getElementById('main-dropdown-menu');

  if (menu) {
    menu.remove();
    return;
  }

  menu = document.createElement('div');
  menu.id = 'main-dropdown-menu';

  menu.innerHTML = `
    <style>
      #main-dropdown-menu {
        position: absolute;
        top: 65px;
        right: 12px;
        z-index: 9999;
        background: white;
        border-radius: 12px;
        box-shadow: 0 4px 18px #0003;
        min-width: 210px;
        padding: 8px;
      }
      #main-dropdown-menu button {
        display: block;
        width: 100%;
        padding: 13px;
        border: 0;
        background: white;
        text-align: left;
        font-size: 15px;
        color: #203247;
      }
      #main-dropdown-menu button:active {
        background: #eef3f8;
      }
    </style>

    <button data-target="top">🏠 Início</button>
    <button data-target="customers-section">👥 Clientes</button>
    <button data-target="products-section">🧁 Produtos</button>
    <button data-target="sales-section">＋ Vendas</button>
    <button data-target="finance-section">💵 Recebimentos</button>
    <button data-target="reports-section">📊 Relatórios</button>
    <button data-target="customer-finance-section">📒 Contas dos clientes</button>
    <button data-target="backup-section">🔐 Backup</button>
  `;

  document.body.appendChild(menu);

  menu.querySelectorAll('button').forEach(button => {
    button.addEventListener('click', () => {
      const target = button.dataset.target;

      if (target === 'top') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        document.getElementById(target)?.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      }

      menu.remove();
    });
  });

  setTimeout(() => {
    document.addEventListener('click', function closeMenu(event) {
      if (!menu.contains(event.target) &&
          event.target.id !== 'menu-button') {
        menu.remove();
        document.removeEventListener('click', closeMenu);
      }
    });
  }, 0);
});

async function startApp() {
  try {
    db = await openDatabase();
    await renderCustomers();
  } catch (error) {
    console.error(error);
    showMessage('Não foi possível iniciar o armazenamento local neste navegador.');
  }

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch(error => console.error('Falha no modo offline:', error));
  }
}

startApp();


// Cadastro de produtos: cada produto possui um preço fixo definido pelo usuário.
let editingProductId = null;
const productForm = document.getElementById('product-form');
const productName = document.getElementById('product-name');
const productCategory = document.getElementById('product-category');
const productPrice = document.getElementById('product-price');
const productSearch = document.getElementById('product-search');
const productList = document.getElementById('product-list');

function productStoreTransaction(mode = 'readonly') {
  return db.transaction(PRODUCT_STORE, mode).objectStore(PRODUCT_STORE);
}
function getAllProducts() {
  return new Promise((resolve, reject) => {
    const request = productStoreTransaction().getAll();
    request.onsuccess = () => resolve(request.result.sort((a,b) => a.name.localeCompare(b.name, 'pt-BR')));
    request.onerror = () => reject(request.error);
  });
}
function saveProduct(product) {
  return new Promise((resolve, reject) => {
    const request = productStoreTransaction('readwrite').put(product);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
function removeProduct(id) {
  return new Promise((resolve, reject) => {
    const request = productStoreTransaction('readwrite').delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
function formatMoney(value) {
  return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
function openProductForm(product = null) {
  editingProductId = product ? product.id : null;
  document.getElementById('product-form-title').textContent = product ? 'Editar produto' : 'Novo produto';
  document.getElementById('save-product').textContent = product ? 'Salvar alterações' : 'Salvar produto';
  productName.value = product?.name || '';
  productCategory.value = product?.category || 'Bolo de pote';
  productPrice.value = product ? Number(product.price).toFixed(2) : '';
  productForm.hidden = false;
  productForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  setTimeout(() => productName.focus(), 200);
}
function closeProductForm() {
  productForm.hidden = true;
  productForm.reset();
  editingProductId = null;
}
async function renderProducts() {
  const products = await getAllProducts();
  const query = productSearch.value.trim().toLocaleLowerCase('pt-BR');
  const filtered = products.filter(product => product.name.toLocaleLowerCase('pt-BR').includes(query));
  document.getElementById('product-count').textContent = `${filtered.length} ${filtered.length === 1 ? 'produto' : 'produtos'}`;
  if (!filtered.length) {
    productList.innerHTML = `<div class="empty-state"><span class="empty-icon">🧁</span><strong>${query ? 'Nenhum produto encontrado' : 'Nenhum produto cadastrado'}</strong><p>${query ? 'Tente outro nome.' : 'Cadastre seus bolos de pote, brigadeiros e outros produtos.'}</p></div>`;
    return;
  }
  productList.innerHTML = filtered.map(product => `<article class="customer-card">
    <div class="avatar" aria-hidden="true">🧁</div><div class="customer-info"><strong>${escapeHTML(product.name)}</strong>
    <small>${escapeHTML(product.category)} · <b>${formatMoney(product.price)}</b></small></div>
    <div class="customer-actions"><button type="button" data-product-edit="${escapeHTML(product.id)}" aria-label="Editar produto">✎</button><button type="button" data-product-delete="${escapeHTML(product.id)}" aria-label="Excluir produto">🗑</button></div></article>`).join('');
  productList.querySelectorAll('[data-product-edit]').forEach(button => button.addEventListener('click', () => {
    const product = products.find(item => item.id === button.dataset.productEdit);
    if (product) openProductForm(product);
  }));
  productList.querySelectorAll('[data-product-delete]').forEach(button => button.addEventListener('click', async () => {
    const product = products.find(item => item.id === button.dataset.productDelete);
    if (!product || !confirm(`Deseja excluir ${product.name}?`)) return;
    try { await removeProduct(product.id); await renderProducts(); showMessage('Produto excluído.'); }
    catch (error) { console.error(error); showMessage('Não foi possível excluir o produto.'); }
  }));
}
productForm.addEventListener('submit', async event => {
  event.preventDefault();
  const name = productName.value.trim();
  const price = Number(productPrice.value);
  if (!name) { showMessage('Informe o nome do produto.'); productName.focus(); return; }
  if (!Number.isFinite(price) || price <= 0) { showMessage('Informe um preço maior que zero.'); productPrice.focus(); return; }
  const product = { id: editingProductId || (crypto.randomUUID ? crypto.randomUUID() : `produto-${Date.now()}-${Math.random().toString(16).slice(2)}`), name, category: productCategory.value, price: Math.round(price * 100) / 100, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  const wasEditing = Boolean(editingProductId);
  try { await saveProduct(product); closeProductForm(); await renderProducts(); showMessage(wasEditing ? 'Produto atualizado!' : 'Produto cadastrado!'); }
  catch (error) { console.error(error); showMessage('Não foi possível salvar o produto.'); }
});
document.getElementById('new-product-button').addEventListener('click', () => openProductForm());
document.getElementById('shortcut-products').addEventListener('click', () => {
  document.getElementById('products-section').scrollIntoView({ behavior: 'smooth' });
  openProductForm();
});
document.getElementById('cancel-product').addEventListener('click', closeProductForm);
document.getElementById('cancel-product-secondary').addEventListener('click', closeProductForm);
productSearch.addEventListener('input', renderProducts);
const originalStartApp = startApp;
// A inicialização dos produtos ocorre após a abertura do mesmo banco local.
const startProductsWhenReady = async () => {
  if (!db) return;
  try { await renderProducts(); } catch (error) { console.error(error); }
};
const dbPoll = setInterval(() => { if (db) { clearInterval(dbPoll); startProductsWhenReady(); } }, 100);

// ETAPA 4 — Registro de vendas fiadas, preservando o histórico local.
const SALE_STORE = 'vendas';
let editingSaleDraft = [];
const saleForm = document.getElementById('sale-form');
const saleCustomer = document.getElementById('sale-customer');
const saleItems = document.getElementById('sale-items');
const saleList = document.getElementById('sale-list');
const saleTotal = document.getElementById('sale-total');

function salesStoreTransaction(mode = 'readonly') {
  return db.transaction(SALE_STORE, mode).objectStore(SALE_STORE);
}
function getAllSales() {
  return new Promise((resolve, reject) => {
    const request = salesStoreTransaction().getAll();
    request.onsuccess = () => resolve(request.result.sort((a,b) => b.createdAt.localeCompare(a.createdAt)));
    request.onerror = () => reject(request.error);
  });
}
function saveSale(sale) {
  return new Promise((resolve, reject) => {
    const request = salesStoreTransaction('readwrite').add(sale);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
function localDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
function nextPaymentDate(from = new Date()) {
  const date = new Date(from.getFullYear(), from.getMonth(), 1);
  if (from.getDate() >= 5) date.setMonth(date.getMonth() + 1);
  date.setDate(5);
  return localDateKey(date);
}
function formatDate(dateString) {
  if (!dateString) return '—';
  const [year, month, day] = dateString.split('-');
  return `${day}/${month}/${year}`;
}
async function prepareSaleForm() {
  const [customers, products] = await Promise.all([getAllCustomers(), getAllProducts()]);
  saleCustomer.innerHTML = '<option value="">Selecione o cliente</option>' + customers.map(c => `<option value="${escapeHTML(c.id)}">${escapeHTML(c.name)}</option>`).join('');
  if (!customers.length) showMessage('Cadastre um cliente antes de registrar uma venda.');
  if (!products.length) showMessage('Cadastre pelo menos um produto antes de registrar uma venda.');
  saleItems.innerHTML = products.length ? products.map(p => `
    <label class="sale-product-row">
      <input type="checkbox" class="sale-product-check" value="${escapeHTML(p.id)}">
      <span class="sale-product-name"><strong>${escapeHTML(p.name)}</strong><small>${formatMoney(p.price)}</small></span>
      <span class="sale-quantity"><small>Qtd.</small><input type="number" class="sale-qty" data-product="${escapeHTML(p.id)}" min="1" step="1" value="1" inputmode="numeric" aria-label="Quantidade de ${escapeHTML(p.name)}"></span>
    </label>`).join('') : '<p class="form-note">Nenhum produto cadastrado.</p>';
  saleItems.querySelectorAll('.sale-product-check, .sale-qty').forEach(el => el.addEventListener('change', updateSaleTotal));
  updateSaleTotal();
}
async function updateSaleTotal() {
  if (!db) return;
  const products = await getAllProducts();
  let total = 0;
  saleItems.querySelectorAll('.sale-product-check:checked').forEach(check => {
    const product = products.find(p => p.id === check.value);
    const qty = Math.max(1, parseInt(saleItems.querySelector(`.sale-qty[data-product="${CSS.escape(check.value)}"]`)?.value || '1', 10));
    if (product) total += product.price * qty;
  });
  saleTotal.textContent = formatMoney(total);
}
async function renderSales() {
  if (!db) return;
  const [sales, customers] = await Promise.all([getAllSales(), getAllCustomers()]);
  const customerMap = new Map(customers.map(c => [c.id, c.name]));
  const pending = sales.filter(s => s.status === 'pendente').reduce((sum,s) => sum + s.total, 0);
  const now = new Date();
  const monthSales = sales.filter(s => { const d = new Date(s.createdAt); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); });
  document.getElementById('total-pendente').textContent = formatMoney(pending);
  document.getElementById('vendas-mes').textContent = monthSales.length;
  saleList.innerHTML = sales.length ? sales.map(s => `
    <article class="customer-card sale-card">
      <div class="avatar" aria-hidden="true">🧾</div>
      <div class="customer-info"><strong>${escapeHTML(customerMap.get(s.customerId) || s.customerName)}</strong>
        <small>${formatDate(s.saleDate)} · Vence em ${formatDate(s.dueDate)} · ${s.items.map(i => `${i.quantity}x ${escapeHTML(i.name)}`).join(', ')}</small>
      </div><div class="sale-value"><strong>${formatMoney(s.total)}</strong><small>Em aberto</small></div>
    </article>`).join('') : '<div class="empty-state"><span class="empty-icon">🧾</span><strong>Nenhuma venda registrada</strong><p>Use “Registrar venda” para lançar sua primeira venda fiada.</p></div>';
  // Cliente com venda vinculada não pode ser apagado; o histórico é preservado.
  customers.forEach(async customer => {
    const hasSale = sales.some(s => s.customerId === customer.id);
    if (hasSale && !customer.hasTransactions) await saveCustomer({...customer, hasTransactions:true});
  });
  if (typeof renderCustomerFinance === 'function') renderCustomerFinance().catch(console.error);
}

saleForm.addEventListener('submit', async event => {
  event.preventDefault();
  const customerId = saleCustomer.value;
  if (!customerId) { showMessage('Selecione o cliente.'); saleCustomer.focus(); return; }
  const [customers, products] = await Promise.all([getAllCustomers(), getAllProducts()]);
  const customer = customers.find(c => c.id === customerId);
  const chosen = [...saleItems.querySelectorAll('.sale-product-check:checked')];
  if (!chosen.length) { showMessage('Selecione pelo menos um produto.'); return; }
  const items = chosen.map(check => {
    const product = products.find(p => p.id === check.value);
    const quantity = parseInt(saleItems.querySelector(`.sale-qty[data-product="${CSS.escape(check.value)}"]`).value, 10);
    if (!product || !Number.isInteger(quantity) || quantity < 1) return null;
    return { productId:product.id, name:product.name, unitPrice:product.price, quantity, subtotal:Math.round(product.price * quantity * 100)/100 };
  });
  if (items.some(item => !item)) { showMessage('Confira as quantidades dos produtos.'); return; }
  const total = Math.round(items.reduce((sum,item) => sum + item.subtotal, 0) * 100)/100;
  const today = new Date();
  const sale = {
    id: crypto.randomUUID ? crypto.randomUUID() : `venda-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    customerId, customerName:customer.name, items, total, status:'pendente',
    saleDate:localDateKey(today), dueDate:nextPaymentDate(today),
    createdAt:today.toISOString()
  };
  try {
    await saveSale(sale);
    await saveCustomer({...customer, hasTransactions:true, updatedAt:new Date().toISOString()});
    saleForm.reset();
    await prepareSaleForm();
    await renderSales();
    showMessage(`Venda de ${formatMoney(total)} registrada!`);
  } catch (error) { console.error(error); showMessage('Não foi possível registrar a venda.'); }
});

document.getElementById('new-sale-button').addEventListener('click', async () => {
  saleForm.hidden = false;
  await prepareSaleForm();
  saleForm.scrollIntoView({behavior:'smooth', block:'start'});
});
document.getElementById('cancel-sale').addEventListener('click', () => { saleForm.hidden = true; saleForm.reset(); });
document.getElementById('cancel-sale-secondary').addEventListener('click', () => { saleForm.hidden = true; saleForm.reset(); });
document.getElementById('shortcut-sales').addEventListener('click', () => document.getElementById('sales-section').scrollIntoView({behavior:'smooth'}));
document.getElementById('nav-sales').addEventListener('click', () => document.getElementById('sales-section').scrollIntoView({behavior:'smooth'}));
const originalOpenDatabase = openDatabase;
// Migração segura: adiciona a loja de vendas sem apagar clientes ou produtos.
// A versão é elevada antes da primeira abertura do banco nesta instalação.

const dbPollSales = setInterval(() => { if (db) { clearInterval(dbPollSales); renderSales().catch(error => console.error(error)); } }, 100);


// ETAPA 5 — Registro de pagamentos parciais ou totais, sem apagar o histórico.
const PAYMENT_STORE = 'pagamentos';
const paymentForm = document.getElementById('payment-form');
const paymentSaleId = document.getElementById('payment-sale-id');
const paymentAmount = document.getElementById('payment-amount');
const paymentDate = document.getElementById('payment-date');
const paymentSaleInfo = document.getElementById('payment-sale-info');
const paymentHistory = document.getElementById('payment-history');

function paymentStoreTransaction(mode = 'readonly') {
  return db.transaction(PAYMENT_STORE, mode).objectStore(PAYMENT_STORE);
}
function getAllPayments() {
  return new Promise((resolve, reject) => {
    const request = paymentStoreTransaction().getAll();
    request.onsuccess = () => resolve(request.result.sort((a,b) => b.createdAt.localeCompare(a.createdAt)));
    request.onerror = () => reject(request.error);
  });
}
function savePayment(payment) {
  return new Promise((resolve, reject) => {
    const request = paymentStoreTransaction('readwrite').add(payment);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
function updateSaleRecord(sale) {
  return new Promise((resolve, reject) => {
    const request = salesStoreTransaction('readwrite').put(sale);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
function moneyCents(value) { return Math.round(Number(value || 0) * 100); }
function paymentBalance(sale, payments) {
  const paid = payments.filter(p => p.saleId === sale.id).reduce((sum,p) => sum + moneyCents(p.amount), 0);
  return Math.max(0, moneyCents(sale.total) - paid);
}
function openPaymentForm(sale, balance) {
  paymentSaleId.value = sale.id;
  paymentAmount.value = (balance / 100).toFixed(2);
  paymentAmount.max = (balance / 100).toFixed(2);
  paymentDate.value = localDateKey(new Date());
  paymentSaleInfo.textContent = `${sale.customerName} · Saldo: ${formatMoney(balance / 100)}`;
  paymentForm.hidden = false;
  paymentForm.scrollIntoView({behavior:'smooth', block:'center'});
  setTimeout(() => paymentAmount.focus(), 150);
}
function closePaymentForm() { paymentForm.hidden = true; paymentForm.reset(); }

async function renderSales() {
  if (!db) return;
  const [sales, customers, payments] = await Promise.all([getAllSales(), getAllCustomers(), getAllPayments()]);
  const customerMap = new Map(customers.map(c => [c.id, c.name]));
  const pendingCents = sales.reduce((sum,sale) => sum + paymentBalance(sale, payments), 0);
  const monthKey = localDateKey(new Date()).slice(0,7);
  const monthSales = sales.filter(s => (s.saleDate || '').slice(0,7) === monthKey);
  const monthReceivedCents = payments.filter(p => (p.paymentDate || '').slice(0,7) === monthKey).reduce((sum,p) => sum + moneyCents(p.amount), 0);
  document.getElementById('total-pendente').textContent = formatMoney(pendingCents / 100);
  document.getElementById('vendas-mes').textContent = monthSales.length;
  document.getElementById('total-recebido').textContent = formatMoney(monthReceivedCents / 100);

  saleList.innerHTML = sales.length ? sales.map(sale => {
    const balance = paymentBalance(sale, payments);
    const paid = moneyCents(sale.total) - balance;
    const status = balance === 0 ? 'Quitada' : paid > 0 ? 'Pagamento parcial' : 'Em aberto';
    return `<article class="customer-card sale-card">
      <div class="avatar" aria-hidden="true">🧾</div>
      <div class="customer-info"><strong>${escapeHTML(customerMap.get(sale.customerId) || sale.customerName)}</strong>
        <small>${formatDate(sale.saleDate)} · Vence ${formatDate(sale.dueDate)} · ${sale.items.map(i => `${i.quantity}x ${escapeHTML(i.name)}`).join(', ')}</small>
        <small class="payment-status">${status} · Pago: ${formatMoney(paid/100)} · Falta: ${formatMoney(balance/100)}</small>
      </div><div class="sale-value"><strong>${formatMoney(sale.total)}</strong>
        ${balance > 0 ? `<button class="small-button payment-action" type="button" data-pay-sale="${escapeHTML(sale.id)}">Receber</button>` : '<small>✓ Quitada</small>'}
      </div>
    </article>`;
  }).join('') : '<div class="empty-state"><span class="empty-icon">🧾</span><strong>Nenhuma venda registrada</strong><p>Use “Registrar venda” para lançar sua primeira venda fiada.</p></div>';

  saleList.querySelectorAll('[data-pay-sale]').forEach(button => button.addEventListener('click', () => {
    const sale = sales.find(item => item.id === button.dataset.paySale);
    if (sale) openPaymentForm(sale, paymentBalance(sale, payments));
  }));

  paymentHistory.innerHTML = payments.length ? payments.map(payment => `
    <article class="customer-card"><div class="avatar" aria-hidden="true">💵</div>
      <div class="customer-info"><strong>${escapeHTML(payment.customerName)}</strong>
        <small>${formatDate(payment.paymentDate)} · ${escapeHTML(payment.note || 'Pagamento recebido')}</small></div>
      <div class="sale-value"><strong>${formatMoney(payment.amount)}</strong><small>Recebido</small></div>
    </article>`).join('') : '<div class="empty-state"><span class="empty-icon">💵</span><strong>Nenhum pagamento registrado</strong><p>Os recebimentos aparecerão aqui, sem apagar as vendas originais.</p></div>';

  customers.forEach(async customer => {
    const hasSale = sales.some(s => s.customerId === customer.id);
    if (hasSale && !customer.hasTransactions) await saveCustomer({...customer, hasTransactions:true});
  });
}

paymentForm.addEventListener('submit', async event => {
  event.preventDefault();
  const saleId = paymentSaleId.value;
  const amount = Number(paymentAmount.value);
  const date = paymentDate.value;
  if (!saleId || !Number.isFinite(amount) || amount <= 0 || !date) {
    showMessage('Informe um valor e uma data válidos.'); return;
  }
  try {
    const [sales, payments] = await Promise.all([getAllSales(), getAllPayments()]);
    const sale = sales.find(item => item.id === saleId);
    if (!sale) { showMessage('Venda não encontrada.'); return; }
    const balance = paymentBalance(sale, payments);
    const cents = moneyCents(amount);
    if (cents > balance) { showMessage(`O valor não pode ultrapassar o saldo de ${formatMoney(balance/100)}.`); paymentAmount.focus(); return; }
    const customers = await getAllCustomers();
    const customer = customers.find(item => item.id === sale.customerId);
    const payment = {
      id: crypto.randomUUID ? crypto.randomUUID() : `pagamento-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      saleId, customerId:sale.customerId, customerName:customer?.name || sale.customerName,
      amount:cents/100, paymentDate:date, note:'Pagamento recebido', createdAt:new Date().toISOString()
    };
    await savePayment(payment);
    const newBalance = balance - cents;
    sale.status = newBalance === 0 ? 'pago' : 'parcial';
    sale.updatedAt = new Date().toISOString();
    await updateSaleRecord(sale);
    closePaymentForm();
    await renderSales();
    showMessage(newBalance === 0 ? 'Pagamento registrado! Venda quitada.' : `Pagamento registrado! Restam ${formatMoney(newBalance/100)}.`);
  } catch (error) { console.error(error); showMessage('Não foi possível registrar o pagamento.'); }
});
document.getElementById('cancel-payment').addEventListener('click', closePaymentForm);
document.getElementById('cancel-payment-secondary').addEventListener('click', closePaymentForm);
document.getElementById('nav-finance').addEventListener('click', () => document.getElementById('finance-section').scrollIntoView({behavior:'smooth'}));
document.getElementById('shortcut-finance').addEventListener('click', () => document.getElementById('finance-section').scrollIntoView({behavior:'smooth'}));


// ETAPA 6 — relatórios mensais calculados a partir do histórico local.
const reportMonth = document.getElementById('report-month');
function currentMonthKey(){ return localDateKey(new Date()).slice(0,7); }
function monthLabel(key){ const [y,m]=key.split('-').map(Number); return new Date(y,m-1,1).toLocaleDateString('pt-BR',{month:'long',year:'numeric'}); }
async function renderReports(){
  if(!db) return;
  const key = reportMonth.value || currentMonthKey();
  const [sales,payments] = await Promise.all([getAllSales(),getAllPayments()]);
  const monthSales = sales.filter(s => (s.saleDate || '').slice(0,7) === key);
  const monthPayments = payments.filter(p => (p.paymentDate || '').slice(0,7) === key);
  const soldCents = monthSales.reduce((sum,s) => sum + moneyCents(s.total),0);
  const receivedCents = monthPayments.reduce((sum,p) => sum + moneyCents(p.amount),0);
  const monthPendingCents = monthSales.reduce((sum,s) => sum + paymentBalance(s,payments),0);
  const allPendingCents = sales.reduce((sum,s) => sum + paymentBalance(s,payments),0);
  document.getElementById('report-sales-total').textContent = formatMoney(soldCents/100);
  document.getElementById('report-received-total').textContent = formatMoney(receivedCents/100);
  document.getElementById('report-month-pending').textContent = formatMoney(monthPendingCents/100);
  document.getElementById('report-all-pending').textContent = formatMoney(allPendingCents/100);
  document.getElementById('report-summary').textContent = `${monthLabel(key)}: ${monthSales.length} ${monthSales.length===1?'venda registrada':'vendas registradas'} e ${monthPayments.length} ${monthPayments.length===1?'recebimento registrado':'recebimentos registrados'}. O total em aberto considera todas as vendas ainda não quitadas.`;
}
reportMonth.value = currentMonthKey();
reportMonth.addEventListener('change', () => renderReports().catch(console.error));
document.getElementById('shortcut-reports').addEventListener('click', () => { document.getElementById('reports-section').scrollIntoView({behavior:'smooth'}); renderReports().catch(console.error); });
const reportsReadyPoll = setInterval(() => { if(db){ clearInterval(reportsReadyPoll); renderReports().catch(console.error); } },100);


// ETAPA 7 — backup e restauração local (offline).
const BACKUP_FORMAT = 'meu-controle-vendas-backup';
const BACKUP_VERSION = 1;
const BACKUP_STORES = ['clientes', 'produtos', 'vendas', 'pagamentos'];
const exportBackupButton = document.getElementById('export-backup');
const importBackupButton = document.getElementById('import-backup');
const importBackupFile = document.getElementById('import-backup-file');

function readStoreForBackup(storeName) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error || new Error('Falha ao ler dados.'));
  });
}

let currentBackupUrl = null;
function downloadBackupFile(data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {type:'application/json;charset=utf-8'});
  if (currentBackupUrl) URL.revokeObjectURL(currentBackupUrl);
  currentBackupUrl = URL.createObjectURL(blob);
  const link = document.getElementById('download-backup-file');
  const date = new Date().toISOString().slice(0,10);
  link.href = currentBackupUrl;
  link.download = `meu-controle-vendas-backup-${date}.json`;
  link.hidden = false;
  link.textContent = '⬇ Toque aqui para baixar seu arquivo de backup';
  link.setAttribute('aria-label', 'Baixar arquivo JSON de backup');
}

exportBackupButton.addEventListener('click', async () => {
  if (!db) { showMessage('Aguarde o banco de dados carregar.'); return; }
  exportBackupButton.disabled = true;
  try {
    const records = await Promise.all(BACKUP_STORES.map(readStoreForBackup));
    const backup = {format:BACKUP_FORMAT, version:BACKUP_VERSION, createdAt:new Date().toISOString(), app:'Meu Controle de Vendas', data:Object.fromEntries(BACKUP_STORES.map((name,index)=>[name,records[index]]))};
    downloadBackupFile(backup);
    showMessage('Backup preparado! Toque no link de download que apareceu.');
  } catch(error) { console.error(error); showMessage('Não foi possível criar o backup.'); }
  finally { exportBackupButton.disabled = false; }
});

function validateBackup(backup) {
  if (!backup || typeof backup !== 'object' || backup.format !== BACKUP_FORMAT || backup.version !== BACKUP_VERSION || !backup.data || typeof backup.data !== 'object') throw new Error('Este arquivo não é um backup compatível do Meu Controle de Vendas.');
  for (const storeName of BACKUP_STORES) {
    const records = backup.data[storeName];
    if (!Array.isArray(records)) throw new Error(`O backup está incompleto: ${storeName}.`);
    const ids = new Set();
    for (const item of records) {
      if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.id !== 'string' || !item.id.trim()) throw new Error(`Há um registro inválido em ${storeName}.`);
      if (ids.has(item.id)) throw new Error(`O backup contém identificadores duplicados em ${storeName}.`);
      ids.add(item.id);
    }
  }
  return true;
}

function replaceAllDataFromBackup(data) {
  return new Promise((resolve, reject) => {
    let transaction;
    try {
      transaction = db.transaction(BACKUP_STORES, 'readwrite');
      for (const storeName of BACKUP_STORES) {
        const store = transaction.objectStore(storeName);
        store.clear();
        for (const record of data[storeName]) store.put(record);
      }
    } catch(error) { reject(error); return; }
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('Falha ao restaurar dados.'));
    transaction.onabort = () => reject(transaction.error || new Error('A restauração foi cancelada.'));
  });
}

importBackupButton.addEventListener('click', async () => {
  const file = importBackupFile.files && importBackupFile.files[0];
  if (!file) { showMessage('Escolha primeiro o arquivo de backup.'); return; }
  if (!db) { showMessage('Aguarde o banco de dados carregar.'); return; }
  importBackupButton.disabled = true;
  try {
    const textContent = await file.text();
    const backup = JSON.parse(textContent);
    validateBackup(backup);
    const counts = BACKUP_STORES.map(name => `${backup.data[name].length} ${name}`).join(', ');
    const accepted = confirm(`O arquivo foi validado.

Dados encontrados: ${counts}.

ATENÇÃO: os dados atuais deste aparelho serão substituídos pelos dados do backup. Recomendamos fazer um backup atual antes.

Deseja continuar?`);
    if (!accepted) return;
    await replaceAllDataFromBackup(backup.data);
    await Promise.all([renderCustomers(), renderProducts(), renderSales(), renderReports()]);
    showMessage('Backup restaurado com sucesso!');
    importBackupFile.value = '';
  } catch(error) {
    console.error(error);
    showMessage(error instanceof SyntaxError ? 'O arquivo não é um JSON válido.' : (error.message || 'Não foi possível restaurar o backup.'));
  } finally { importBackupButton.disabled = false; }
});
document.getElementById('shortcut-backup').addEventListener('click', () => document.getElementById('backup-section').scrollIntoView({behavior:'smooth'}));


// ETAPA 8 — visão financeira por cliente e previsão para o próximo dia 5.
function nextFifthDate(from = new Date()) {
  const date = new Date(from.getFullYear(), from.getMonth(), 5);
  date.setHours(0,0,0,0);
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  if (date < today || date.getTime() === today.getTime()) date.setMonth(date.getMonth()+1);
  return localDateKey(date);
}
function customerBalanceCents(customerId, sales, payments) {
  return sales.filter(s => s.customerId === customerId).reduce((sum,s) => sum + paymentBalance(s,payments),0);
}
async function renderCustomerFinance() {
  if (!db) return;
  const [customers,sales,payments] = await Promise.all([getAllCustomers(),getAllSales(),getAllPayments()]);
  const todayKey = localDateKey(new Date());
  const nextFifth = nextFifthDate(new Date());
  const pendingSales = sales.filter(s => paymentBalance(s,payments) > 0);
  const nextSales = pendingSales.filter(s => (s.dueDate || '') === nextFifth);
  const nextTotal = nextSales.reduce((sum,s) => sum + paymentBalance(s,payments),0);
  const overdueSales = pendingSales.filter(s => s.dueDate && s.dueDate < todayKey);
  const overdueTotal = overdueSales.reduce((sum,s) => sum + paymentBalance(s,payments),0);
  const debtCustomers = customers.map(c => ({customer:c,balance:customerBalanceCents(c.id,sales,payments)})).filter(x => x.balance > 0).sort((a,b) => b.balance-a.balance);
  document.getElementById('due-next-total').textContent = formatMoney(nextTotal/100);
  document.getElementById('customers-with-debt').textContent = String(debtCustomers.length);
  document.getElementById('overdue-total').textContent = formatMoney(overdueTotal/100);
  const nextList = document.getElementById('next-due-list');
  nextList.innerHTML = nextSales.length ? nextSales.map(s => `<article class="customer-card"><div class="avatar">📅</div><div class="customer-info"><strong>${escapeHTML(s.customerName)}</strong><small>Vencimento: ${formatDate(s.dueDate)}</small></div><div class="sale-value"><strong>${formatMoney(paymentBalance(s,payments)/100)}</strong><small>Em aberto</small></div></article>`).join('') : '<div class="empty-state"><span class="empty-icon">📅</span><strong>Nenhum valor previsto para o próximo dia 5</strong><p>As vendas com vencimento nessa data aparecerão aqui.</p></div>';
  const financeList = document.getElementById('customer-finance-list');
  financeList.innerHTML = debtCustomers.length ? debtCustomers.map(({customer,balance}) => {
    const overdue = overdueSales.filter(s => s.customerId === customer.id).reduce((sum,s) => sum + paymentBalance(s,payments),0);
    return `<article class="customer-card"><div class="avatar">${initials(customer.name)}</div><div class="customer-info"><strong>${escapeHTML(customer.name)}</strong><small>${overdue ? `Em atraso: ${formatMoney(overdue/100)}` : 'Sem vendas vencidas'}</small></div><div class="sale-value"><strong>${formatMoney(balance/100)}</strong><button type="button" class="payment-action customer-detail-button" data-customer-id="${escapeHTML(customer.id)}">Ver histórico</button><button type="button" class="payment-action whatsapp-debt-button" data-customer-id="${escapeHTML(customer.id)}">Cobrar no WhatsApp</button></div></article>`;
  }).join('') : '<div class="empty-state"><span class="empty-icon">👏</span><strong>Nenhum saldo pendente</strong><p>Quando houver vendas fiadas, elas aparecerão aqui.</p></div>';
  financeList.querySelectorAll('.customer-detail-button').forEach(button => button.addEventListener('click', () => showCustomerFinanceDetail(button.dataset.customerId, customers, sales, payments)));
  financeList.querySelectorAll('.whatsapp-debt-button').forEach(button => button.addEventListener('click', () => shareCustomerDebt(button.dataset.customerId, customers, sales, payments)));
}
function shareCustomerDebt(customerId, customers, sales, payments) {
  const customer = customers.find(c => c.id === customerId);
  if (!customer) return;
  const customerSales = sales.filter(s => s.customerId === customerId && paymentBalance(s, payments) > 0);
  const balance = customerBalanceCents(customerId, sales, payments);
  if (balance <= 0) { showMessage('Este cliente não possui saldo pendente.'); return; }
  const lines = customerSales.map(s => `• ${formatDate(s.saleDate)} — ${formatMoney(paymentBalance(s, payments) / 100)}`);
  const message = `Olá, ${customer.name}! 😊\n\nEstou passando para compartilhar seu resumo de compras no Meu Controle de Vendas.\n\n${lines.join('\n')}\n\n*Total em aberto: ${formatMoney(balance / 100)}*\n\nO pagamento é previsto para o dia 5. Se já realizou o pagamento, por favor desconsidere esta mensagem. Obrigado!`;
  // Usa o compartilhamento nativo do Android para evitar redirecionamentos
  // whatsapp:// que alguns visualizadores locais não conseguem abrir.
  if (navigator.share) {
    navigator.share({ title: 'Resumo de compras', text: message }).catch(error => {
      if (error && error.name !== 'AbortError') {
        showMessage('Não foi possível abrir o compartilhamento. Tente novamente.');
      }
    });
    return;
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(message)
      .then(() => showMessage('Mensagem copiada. Abra o WhatsApp e cole na conversa do cliente.'))
      .catch(() => window.prompt('Copie a mensagem abaixo e envie pelo WhatsApp:', message));
    return;
  }
  window.prompt('Copie a mensagem abaixo e envie pelo WhatsApp:', message);
}

function showCustomerFinanceDetail(customerId, customers, sales, payments) {
  const customer = customers.find(c => c.id === customerId);
  if (!customer) return;
  const customerSales = sales.filter(s => s.customerId === customerId).sort((a,b) => (b.saleDate||'').localeCompare(a.saleDate||''));
  const customerPayments = payments.filter(p => p.customerId === customerId).sort((a,b) => (b.paymentDate||'').localeCompare(a.paymentDate||''));
  const balance = customerBalanceCents(customerId,sales,payments);
  const detail = document.getElementById('customer-finance-detail');
  const saleRows = customerSales.map(s => { const open = paymentBalance(s,payments); return `<article class="customer-card"><div class="customer-info"><strong>Compra de ${formatDate(s.saleDate)}</strong><small>${s.items.map(i => `${i.quantity}x ${escapeHTML(i.name)}`).join(', ')} · ${s.status === 'pago' ? 'Quitada' : `Vence ${formatDate(s.dueDate)}`}</small></div><div class="sale-value"><strong>${formatMoney(s.total)}</strong><small>${open ? `Saldo ${formatMoney(open/100)}` : 'Paga'}</small></div></article>`; }).join('');
  const paymentRows = customerPayments.map(p => `<article class="customer-card"><div class="avatar">💵</div><div class="customer-info"><strong>Pagamento recebido</strong><small>${formatDate(p.paymentDate)} · ${escapeHTML(p.note || 'Pagamento')}</small></div><div class="sale-value"><strong>${formatMoney(p.amount)}</strong></div></article>`).join('');
  detail.innerHTML = `<div class="section-heading"><div><p class="eyebrow">FICHA FINANCEIRA</p><h3>${escapeHTML(customer.name)}</h3></div><button type="button" class="cancel-button" id="close-customer-detail">Fechar</button></div><div class="customer-detail-balance"><small>Saldo atual em aberto</small><strong>${formatMoney(balance/100)}</strong></div><h4 class="subsection-title">Compras</h4>${saleRows || '<p class="form-note">Nenhuma compra registrada.</p>'}<h4 class="subsection-title">Pagamentos</h4>${paymentRows || '<p class="form-note">Nenhum pagamento registrado.</p>'}`;
  detail.hidden = false;
  document.getElementById('close-customer-detail').addEventListener('click', () => { detail.hidden = true; });
  detail.scrollIntoView({behavior:'smooth',block:'start'});
}
document.getElementById('shortcut-customer-finance').addEventListener('click', () => { document.getElementById('customer-finance-section').scrollIntoView({behavior:'smooth'}); renderCustomerFinance().catch(console.error); });
const customerFinanceReadyPoll = setInterval(() => { if(db){ clearInterval(customerFinanceReadyPoll); renderCustomerFinance().catch(console.error); } },100);


// Etapa 10 — instalação do aplicativo PWA.
let deferredInstallPrompt = null;
const installAppButton = document.getElementById('install-app-button');
const appIsInstalled = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

if (installAppButton) {
  if (appIsInstalled()) installAppButton.hidden = true;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    installAppButton.hidden = false;
  });

  installAppButton.addEventListener('click', async () => {
    if (!deferredInstallPrompt) {
      showMessage('O Chrome ainda não liberou a instalação automática. Verifique os requisitos do aplicativo e tente novamente.');
      return;
    }
    
deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice && choice.outcome === 'accepted') showMessage('Instalação iniciada!');
    deferredInstallPrompt = null;
  });

  window.addEventListener('appinstalled', () => {
    installAppButton.hidden = true;
    deferredInstallPrompt = null;
    showMessage('Meu Controle de Vendas foi instalado!');
  });
}
