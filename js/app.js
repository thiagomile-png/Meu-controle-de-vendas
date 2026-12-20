
// ==========================================
// MEU CONTROLE DE VENDAS
// PARTE 1 DE 4
// BANCO DE DADOS, UTILITÁRIOS E CLIENTES
// ==========================================

const DB_NAME = 'MeuControleDeVendasDB';
const DB_VERSION = 4;
const STORE = 'clientes';
const PRODUCT_STORE = 'produtos';
const SALE_STORE = 'vendas';
const PAYMENT_STORE = 'pagamentos';

let db;
let editingCustomerId = null;
let editingProductId = null;
let toastTimer;

const toast = document.getElementById('toast');
const form = document.getElementById('customer-form');
const nameInput = document.getElementById('customer-name');
const phoneInput = document.getElementById('customer-phone');
const list = document.getElementById('customer-list');
const searchInput = document.getElementById('customer-search');

// ==========================================
// MENSAGENS
// ==========================================

function showMessage(message) {
  if (!toast) return;

  toast.textContent = message;
  toast.classList.add('show');

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 2800);
}

// ==========================================
// BANCO DE DADOS
// ==========================================

function openDatabase() {
  return new Promise((resolve, reject) => {

    if (!('indexedDB' in window)) {
      reject(new Error(
        'Este navegador não oferece armazenamento local compatível.'
      ));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(STORE)) {
        const store = database.createObjectStore(STORE, {
          keyPath: 'id'
        });

        store.createIndex('name', 'name', {
          unique: false
        });
      }

      if (!database.objectStoreNames.contains(PRODUCT_STORE)) {
        const products = database.createObjectStore(PRODUCT_STORE, {
          keyPath: 'id'
        });

        products.createIndex('name', 'name', {
          unique: false
        });
      }

      if (!database.objectStoreNames.contains(SALE_STORE)) {
        const sales = database.createObjectStore(SALE_STORE, {
          keyPath: 'id'
        });

        sales.createIndex('customerId', 'customerId', {
          unique: false
        });

        sales.createIndex('saleDate', 'saleDate', {
          unique: false
        });
      }

      if (!database.objectStoreNames.contains(PAYMENT_STORE)) {
        const payments = database.createObjectStore(PAYMENT_STORE, {
          keyPath: 'id'
        });

        payments.createIndex('saleId', 'saleId', {
          unique: false
        });

        payments.createIndex('paymentDate', 'paymentDate', {
          unique: false
        });

        payments.createIndex('customerId', 'customerId', {
          unique: false
        });
      }
    };

    request.onsuccess = () => {
      const database = request.result;

      database.onversionchange = () => {
        database.close();
      };

      resolve(database);
    };

    request.onerror = () => {
      reject(request.error || new Error('Erro ao abrir o banco de dados.'));
    };

    request.onblocked = () => {
      console.warn('A abertura do banco de dados está bloqueada.');
    };
  });
}

// ==========================================
// UTILITÁRIOS GERAIS
// ==========================================

function initials(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0] || '')
    .join('')
    .toUpperCase();
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function formatMoney(value) {
  return Number(value || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

function moneyCents(value) {
  return Math.round(Number(value || 0) * 100);
}

// Normaliza nomes para impedir duplicidade.
// Ignora acentos, maiúsculas e espaços extras.

function normalizeCustomerName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('pt-BR');
}

function localDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');

  return `${y}-${m}-${d}`;
}

function nextFifthDate(from = new Date()) {
  const date = new Date(
    from.getFullYear(),
    from.getMonth(),
    5
  );

  date.setHours(0, 0, 0, 0);

  const today = new Date(
    from.getFullYear(),
    from.getMonth(),
    from.getDate()
  );

  if (date <= today) {
    date.setMonth(date.getMonth() + 1);
  }

  return localDateKey(date);
}

function formatDate(dateString) {
  if (!dateString) return '—';

  const [year, month, day] = dateString.split('-');

  return `${day}/${month}/${year}`;
}

function currentMonthKey() {
  return localDateKey(new Date()).slice(0, 7);
}

function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);

  return new Date(y, m - 1, 1)
    .toLocaleDateString('pt-BR', {
      month: 'long',
      year: 'numeric'
    });
}

// ==========================================
// CLIENTES
// ==========================================

function storeTransaction(mode = 'readonly') {
  return db.transaction(STORE, mode).objectStore(STORE);
}

function getAllCustomers() {
  return new Promise((resolve, reject) => {
    const request = storeTransaction().getAll();

    request.onsuccess = () => {
      resolve(
        request.result.sort((a, b) =>
          a.name.localeCompare(b.name, 'pt-BR')
        )
      );
    };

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

// ==========================================
// ABRIR E FECHAR FORMULÁRIO DE CLIENTES
// ==========================================

function openForm(customer = null) {
  editingCustomerId = customer ? customer.id : null;

  document.getElementById('form-title').textContent =
    customer ? 'Editar cliente' : 'Novo cliente';

  document.getElementById('save-customer').textContent =
    customer ? 'Salvar alterações' : 'Salvar cliente';

  nameInput.value = customer?.name || '';
  phoneInput.value = customer?.phone || '';

  form.hidden = false;

  form.scrollIntoView({
    behavior: 'smooth',
    block: 'center'
  });

  setTimeout(() => nameInput.focus(), 250);
}

function closeForm() {
  form.hidden = true;
  form.reset();
  editingCustomerId = null;
}

// ==========================================
// MOSTRAR CLIENTES
// ==========================================

async function renderCustomers() {
  if (!db || !list) return;

  const customers = await getAllCustomers();

  const query = searchInput?.value
    .trim()
    .toLocaleLowerCase('pt-BR') || '';

  const filtered = customers.filter(customer =>
    customer.name.toLocaleLowerCase('pt-BR').includes(query)
  );

  const totalEl = document.getElementById('total-clientes');
  const countEl = document.getElementById('customer-count');

  if (totalEl) totalEl.textContent = customers.length;

  if (countEl) {
    countEl.textContent =
      `${filtered.length} ${filtered.length === 1 ? 'cliente' : 'clientes'}`;
  }

  if (!filtered.length) {
    list.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">👥</span>
        <strong>
          ${query ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado'}
        </strong>
        <p>
          ${query
            ? 'Tente buscar por outro nome.'
            : 'Toque em “Novo” para adicionar seu primeiro cliente.'}
        </p>
      </div>
    `;
    return;
  }

  list.innerHTML = filtered.map(customer => `
    <article class="customer-card">
      <div class="avatar" aria-hidden="true">
        ${escapeHTML(initials(customer.name))}
      </div>

      <div class="customer-info">
        <strong>${escapeHTML(customer.name)}</strong>
        <small>
          ${customer.phone ? escapeHTML(customer.phone) + ' · ' : ''}
          Pagamento todo dia 5
        </small>
      </div>

      <div class="customer-actions">
        <button
          type="button"
          data-edit="${escapeHTML(customer.id)}"
          aria-label="Editar ${escapeHTML(customer.name)}"
          title="Editar">✎</button>

        <button
          type="button"
          data-delete="${escapeHTML(customer.id)}"
          aria-label="Excluir ${escapeHTML(customer.name)}"
          title="Excluir">🗑</button>
      </div>
    </article>
  `).join('');

  list.querySelectorAll('[data-edit]').forEach(button => {
    button.addEventListener('click', () => {
      const customer = customers.find(
        item => item.id === button.dataset.edit
      );

      if (customer) openForm(customer);
    });
  });

  list.querySelectorAll('[data-delete]').forEach(button => {
    button.addEventListener('click', async () => {
      const customer = customers.find(
        item => item.id === button.dataset.delete
      );

      if (!customer) return;

      if (customer.hasTransactions) {
        showMessage(
          'Este cliente possui movimentações e não pode ser excluído. Inative o cadastro.'
        );
        return;
      }

      if (!confirm(`Deseja excluir o cadastro de ${customer.name}?`)) {
        return;
      }

      try {
        await deleteCustomer(customer.id);
        await renderCustomers();

        showMessage('Cliente excluído.');
      } catch (error) {
        console.error('Erro ao excluir cliente:', error);
        showMessage('Não foi possível excluir o cliente.');
      }
    });
  });
}

// ==========================================
// SALVAR CLIENTE COM BLOQUEIO DE DUPLICADOS
// ==========================================

form?.addEventListener('submit', async event => {
  event.preventDefault();

  const name = nameInput.value.trim();
  const phone = phoneInput.value.trim();

  if (!name) {
    nameInput.focus();
    showMessage('Informe o nome do cliente.');
    return;
  }

  const wasEditing = Boolean(editingCustomerId);

  try {
    const customers = await getAllCustomers();

    const normalizedName = normalizeCustomerName(name);

    const duplicate = customers.find(customer =>
      normalizeCustomerName(customer.name) === normalizedName &&
      customer.id !== editingCustomerId
    );

    if (duplicate) {
      showMessage('Já tem um cliente com este nome.');
      nameInput.focus();
      return;
    }

    const existing = editingCustomerId
      ? customers.find(item => item.id === editingCustomerId)
      : null;

    if (wasEditing && !existing) {
      showMessage('Não foi possível localizar este cliente.');
      return;
    }

    const customer = {
      id: editingCustomerId ||
        (crypto.randomUUID
          ? crypto.randomUUID()
          : `cliente-${Date.now()}-${Math.random().toString(16).slice(2)}`),

      name,
      phone,
      paymentDay: 5,

      createdAt: existing?.createdAt || new Date().toISOString(),

      updatedAt: new Date().toISOString(),

      hasTransactions: existing?.hasTransactions || false
    };

    await saveCustomer(customer);

    closeForm();

    await renderCustomers();

    showMessage(
      wasEditing
        ? 'Cadastro atualizado com sucesso!'
        : 'Cliente cadastrado com sucesso!'
    );

  } catch (error) {
    console.error('Erro ao salvar cliente:', error);

    showMessage(
      'Não foi possível salvar o cliente. Tente novamente.'
    );
  }
});

// ==========================================
// BOTÕES E NAVEGAÇÃO DE CLIENTES
// ==========================================

document.getElementById('new-customer-button')
  ?.addEventListener('click', () => openForm());

document.getElementById('go-customers')
  ?.addEventListener('click', () => openForm());

document.getElementById('shortcut-customers')
  ?.addEventListener('click', () => {
    document.getElementById('customers-section')
      ?.scrollIntoView({ behavior: 'smooth' });
  });

document.getElementById('nav-customers')
  ?.addEventListener('click', () => {
    document.getElementById('customers-section')
      ?.scrollIntoView({ behavior: 'smooth' });
  });

document.getElementById('cancel-customer')
  ?.addEventListener('click', closeForm);

document.getElementById('cancel-customer-secondary')
  ?.addEventListener('click', closeForm);

searchInput?.addEventListener('input', renderCustomers);

document.querySelectorAll('[data-message]').forEach(button => {
  button.addEventListener('click', () => {
    showMessage(button.dataset.message);
  });
});


// ==========================================
// MEU CONTROLE DE VENDAS
// PARTE 2 DE 4
// MENU SUPERIOR E PRODUTOS
// ==========================================

// ==========================================
// MENU SUPERIOR
// ==========================================

const menuButton = document.getElementById('menu-button');

const appMenu = document.createElement('nav');
appMenu.id = 'app-dropdown-menu';
appMenu.setAttribute('aria-label', 'Menu do aplicativo');
appMenu.hidden = true;

appMenu.innerHTML = `
  <button type="button" data-target="top">
    ⌂ <span>Início</span>
  </button>

  <button type="button" data-target="customers-section">
    👥 <span>Clientes</span>
  </button>

  <button type="button" data-target="products-section">
    🧁 <span>Produtos</span>
  </button>

  <button type="button" data-target="sales-section">
    ＋ <span>Vendas</span>
  </button>

  <button type="button" data-target="finance-section">
    💵 <span>Recebimentos</span>
  </button>

  <button type="button" data-target="reports-section">
    📊 <span>Relatórios</span>
  </button>

  <button type="button" data-target="customer-finance-section">
    📒 <span>Contas dos clientes</span>
  </button>

  <button type="button" data-target="backup-section">
    🔐 <span>Backup</span>
  </button>
`;

document.body.appendChild(appMenu);

// Estilo do menu

const menuStyle = document.createElement('style');

menuStyle.textContent = `
  #app-dropdown-menu {
    position: fixed;
    top: 68px;
    right: 14px;
    z-index: 10000;
    width: min(270px, calc(100vw - 28px));
    padding: 8px;
    background: #fff;
    border: 1px solid #e2e9f0;
    border-radius: 16px;
    box-shadow: 0 12px 32px rgba(16,43,70,.22);
  }

  #app-dropdown-menu[hidden] {
    display: none;
  }

  #app-dropdown-menu button {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 46px;
    padding: 10px 12px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: #203247;
    text-align: left;
    font: inherit;
    font-size: 15px;
    cursor: pointer;
  }

  #app-dropdown-menu button:active,
  #app-dropdown-menu button:focus-visible {
    background: #eef4f9;
    outline: none;
  }

  #app-dropdown-menu button span {
    flex: 1;
  }
`;

document.head.appendChild(menuStyle);

// Fechar menu

function closeAppMenu() {
  appMenu.hidden = true;

  if (menuButton) {
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Abrir menu');
  }
}

// Abrir e fechar menu

if (menuButton) {
  menuButton.setAttribute('aria-controls', 'app-dropdown-menu');
  menuButton.setAttribute('aria-expanded', 'false');

  menuButton.addEventListener('click', event => {
    event.stopPropagation();

    appMenu.hidden = !appMenu.hidden;

    menuButton.setAttribute(
      'aria-expanded',
      String(!appMenu.hidden)
    );

    menuButton.setAttribute(
      'aria-label',
      appMenu.hidden ? 'Abrir menu' : 'Fechar menu'
    );
  });
}

// Navegação pelas seções

appMenu.addEventListener('click', event => {
  const item = event.target.closest('button[data-target]');

  if (!item) return;

  const target = item.dataset.target;

  closeAppMenu();

  if (target === 'top') {
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });

    return;
  }

  const section = document.getElementById(target);

  if (section) {
    section.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  } else {
    showMessage('Esta seção não foi encontrada.');
  }
});

// Fechar ao tocar fora

document.addEventListener('click', event => {
  if (
    !appMenu.hidden &&
    !appMenu.contains(event.target) &&
    menuButton &&
    !menuButton.contains(event.target)
  ) {
    closeAppMenu();
  }
});

// Fechar com tecla Escape

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    closeAppMenu();
  }
});


// ==========================================
// PRODUTOS
// ==========================================

const productForm = document.getElementById('product-form');
const productName = document.getElementById('product-name');
const productCategory = document.getElementById('product-category');
const productPrice = document.getElementById('product-price');
const productSearch = document.getElementById('product-search');
const productList = document.getElementById('product-list');

// Acesso ao armazenamento de produtos

function productStoreTransaction(mode = 'readonly') {
  return db.transaction(PRODUCT_STORE, mode).objectStore(PRODUCT_STORE);
}

// Buscar produtos

function getAllProducts() {
  return new Promise((resolve, reject) => {
    const request = productStoreTransaction().getAll();

    request.onsuccess = () => {
      resolve(
        request.result.sort((a, b) =>
          a.name.localeCompare(b.name, 'pt-BR')
        )
      );
    };

    request.onerror = () => reject(request.error);
  });
}

// Salvar produto

function saveProduct(product) {
  return new Promise((resolve, reject) => {
    const request = productStoreTransaction('readwrite').put(product);

    request.onsuccess = () => resolve();

    request.onerror = () => reject(request.error);
  });
}

// Excluir produto

function removeProduct(id) {
  return new Promise((resolve, reject) => {
    const request = productStoreTransaction('readwrite').delete(id);

    request.onsuccess = () => resolve();

    request.onerror = () => reject(request.error);
  });
}

// Abrir formulário de produtos

function openProductForm(product = null) {
  editingProductId = product ? product.id : null;

  document.getElementById('product-form-title').textContent =
    product ? 'Editar produto' : 'Novo produto';

  document.getElementById('save-product').textContent =
    product ? 'Salvar alterações' : 'Salvar produto';

  productName.value = product?.name || '';

  productCategory.value =
    product?.category || 'Bolo de pote';

  productPrice.value =
    product ? Number(product.price).toFixed(2) : '';

  productForm.hidden = false;

  productForm.scrollIntoView({
    behavior: 'smooth',
    block: 'center'
  });

  setTimeout(() => productName.focus(), 200);
}

// Fechar formulário

function closeProductForm() {
  productForm.hidden = true;
  productForm.reset();
  editingProductId = null;
}

// Mostrar produtos

async function renderProducts() {
  if (!db) return;

  const products = await getAllProducts();

  const query = productSearch.value
    .trim()
    .toLocaleLowerCase('pt-BR');

  const filtered = products.filter(product =>
    product.name.toLocaleLowerCase('pt-BR').includes(query)
  );

  const count = document.getElementById('product-count');

  if (count) {
    count.textContent =
      `${filtered.length} ${filtered.length === 1 ? 'produto' : 'produtos'}`;
  }

  if (!filtered.length) {
    productList.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">🧁</span>

        <strong>
          ${query
            ? 'Nenhum produto encontrado'
            : 'Nenhum produto cadastrado'}
        </strong>

        <p>
          ${query
            ? 'Tente outro nome.'
            : 'Cadastre seus bolos de pote, brigadeiros e outros produtos.'}
        </p>
      </div>
    `;

    return;
  }

  productList.innerHTML = filtered.map(product => `
    <article class="customer-card">

      <div class="avatar" aria-hidden="true">
        🧁
      </div>

      <div class="customer-info">
        <strong>${escapeHTML(product.name)}</strong>

        <small>
          ${escapeHTML(product.category || '')}
          ·
          <b>${formatMoney(product.price)}</b>
        </small>
      </div>

      <div class="customer-actions">

        <button
          type="button"
          data-product-edit="${escapeHTML(product.id)}"
          aria-label="Editar produto">
          ✎
        </button>

        <button
          type="button"
          data-product-delete="${escapeHTML(product.id)}"
          aria-label="Excluir produto">
          🗑
        </button>

      </div>
    </article>
  `).join('');

  // Editar produto

  productList.querySelectorAll('[data-product-edit]')
    .forEach(button => {
      button.addEventListener('click', () => {
        const product = products.find(
          item => item.id === button.dataset.productEdit
        );

        if (product) {
          openProductForm(product);
        }
      });
    });

  // Excluir produto

  productList.querySelectorAll('[data-product-delete]')
    .forEach(button => {
      button.addEventListener('click', async () => {
        const product = products.find(
          item => item.id === button.dataset.productDelete
        );

        if (!product) return;

        if (!confirm(`Deseja excluir ${product.name}?`)) {
          return;
        }

        try {
          await removeProduct(product.id);

          await renderProducts();

          showMessage('Produto excluído.');

        } catch (error) {
          console.error(error);

          showMessage('Não foi possível excluir o produto.');
        }
      });
    });
}

// Salvar cadastro ou edição de produto

productForm?.addEventListener('submit', async event => {
  event.preventDefault();

  const name = productName.value.trim();
  const price = Number(productPrice.value);

  if (!name) {
    showMessage('Informe o nome do produto.');
    productName.focus();
    return;
  }

  if (!Number.isFinite(price) || price <= 0) {
    showMessage('Informe um preço maior que zero.');
    productPrice.focus();
    return;
  }

  const wasEditing = Boolean(editingProductId);

  try {
    const existingProducts = await getAllProducts();

    const existing = wasEditing
      ? existingProducts.find(item => item.id === editingProductId)
      : null;

    const product = {
      id: editingProductId ||
        (crypto.randomUUID
          ? crypto.randomUUID()
          : `produto-${Date.now()}-${Math.random().toString(16).slice(2)}`),

      name,

      category: productCategory.value,

      price: Math.round(price * 100) / 100,

      createdAt: existing?.createdAt || new Date().toISOString(),

      updatedAt: new Date().toISOString()
    };

    await saveProduct(product);

    closeProductForm();

    await renderProducts();

    showMessage(
      wasEditing
        ? 'Produto atualizado!'
        : 'Produto cadastrado!'
    );

  } catch (error) {
    console.error(error);

    showMessage('Não foi possível salvar o produto.');
  }
});

// Botões de produtos

document.getElementById('new-product-button')
  ?.addEventListener('click', () => openProductForm());

document.getElementById('shortcut-products')
  ?.addEventListener('click', () => {
    document.getElementById('products-section')
      ?.scrollIntoView({ behavior: 'smooth' });

    openProductForm();
  });

document.getElementById('cancel-product')
  ?.addEventListener('click', closeProductForm);

document.getElementById('cancel-product-secondary')
  ?.addEventListener('click', closeProductForm);

// Pesquisa de produtos

productSearch?.addEventListener('input', () => {
  renderProducts().catch(error => {
    console.error(error);
    showMessage('Não foi possível carregar os produtos.');
  });
});

// FIM DA PARTE 2 DE 4

// ==========================================
// MEU CONTROLE DE VENDAS
// PARTE 3 DE 4
// VENDAS, AGRUPAMENTO DIÁRIO E PAGAMENTOS
// ==========================================

// ==========================================
// ELEMENTOS DAS VENDAS
// ==========================================

let editingSaleDraft = [];

const saleForm = document.getElementById('sale-form');
const saleCustomer = document.getElementById('sale-customer');
const saleItems = document.getElementById('sale-items');
const saleList = document.getElementById('sale-list');
const saleTotal = document.getElementById('sale-total');

// ==========================================
// ACESSO AO BANCO DE VENDAS
// ==========================================

function salesStoreTransaction(mode = 'readonly') {
  return db.transaction(SALE_STORE, mode).objectStore(SALE_STORE);
}

function getAllSales() {
  return new Promise((resolve, reject) => {
    const request = salesStoreTransaction().getAll();

    request.onsuccess = () => {
      resolve(
        request.result.sort((a, b) =>
          String(b.createdAt || '').localeCompare(
            String(a.createdAt || '')
          )
        )
      );
    };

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

function updateSaleRecord(sale) {
  return new Promise((resolve, reject) => {
    const request = salesStoreTransaction('readwrite').put(sale);

    request.onsuccess = () => resolve();

    request.onerror = () => reject(request.error);
  });
}

// ==========================================
// DATA DE VENCIMENTO
// ==========================================

function nextPaymentDate(from = new Date()) {
  const date = new Date(
    from.getFullYear(),
    from.getMonth(),
    1
  );

  if (from.getDate() >= 5) {
    date.setMonth(date.getMonth() + 1);
  }

  date.setDate(5);

  return localDateKey(date);
}

// ==========================================
// ACESSO AO BANCO DE PAGAMENTOS
// ==========================================

function paymentStoreTransaction(mode = 'readonly') {
  return db.transaction(PAYMENT_STORE, mode).objectStore(PAYMENT_STORE);
}

function getAllPayments() {
  return new Promise((resolve, reject) => {
    const request = paymentStoreTransaction().getAll();

    request.onsuccess = () => {
      resolve(
        request.result.sort((a, b) =>
          String(b.createdAt || '').localeCompare(
            String(a.createdAt || '')
          )
        )
      );
    };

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

// ==========================================
// CÁLCULO DOS PAGAMENTOS
// ==========================================

function paymentBalance(sale, payments) {
  const paidCents = payments
    .filter(payment => payment.saleId === sale.id)
    .reduce(
      (sum, payment) => sum + moneyCents(payment.amount),
      0
    );

  return Math.max(
    0,
    moneyCents(sale.total) - paidCents
  );
}

function getSaleStatus(sale, payments) {
  const totalCents = moneyCents(sale.total);

  const paidCents = payments
    .filter(payment => payment.saleId === sale.id)
    .reduce(
      (sum, payment) => sum + moneyCents(payment.amount),
      0
    );

  if (totalCents <= paidCents) {
    return 'pago';
  }

  if (paidCents > 0) {
    return 'parcial';
  }

  return 'pendente';
}

// ==========================================
// PREPARAR FORMULÁRIO DE VENDA
// ==========================================

async function prepareSaleForm() {
  if (!db || !saleForm) return;

  const [customers, products] = await Promise.all([
    getAllCustomers(),
    getAllProducts()
  ]);

  saleCustomer.innerHTML =
    '<option value="">Selecione o cliente</option>' +
    customers.map(customer => `
      <option value="${escapeHTML(customer.id)}">
        ${escapeHTML(customer.name)}
      </option>
    `).join('');

  if (!customers.length) {
    showMessage('Cadastre um cliente antes de registrar uma venda.');
  }

  if (!products.length) {
    showMessage('Cadastre pelo menos um produto antes de registrar uma venda.');
  }

  saleItems.innerHTML = products.length
    ? products.map(product => `
      <label class="sale-product-row">

        <input
          type="checkbox"
          class="sale-product-check"
          value="${escapeHTML(product.id)}"
        >

        <span class="sale-product-name">
          <strong>${escapeHTML(product.name)}</strong>
          <small>${formatMoney(product.price)}</small>
        </span>

        <span class="sale-quantity">
          <small>Qtd.</small>

          <input
            type="number"
            class="sale-qty"
            data-product="${escapeHTML(product.id)}"
            min="1"
            step="1"
            value="1"
            inputmode="numeric"
            aria-label="Quantidade de ${escapeHTML(product.name)}"
          >
        </span>

      </label>
    `).join('')
    : '<p class="form-note">Nenhum produto cadastrado.</p>';

  saleItems.querySelectorAll(
    '.sale-product-check, .sale-qty'
  ).forEach(element => {
    element.addEventListener('change', updateSaleTotal);
  });

  await updateSaleTotal();
}

// ==========================================
// ATUALIZAR TOTAL DA VENDA
// ==========================================

async function updateSaleTotal() {
  if (!db || !saleItems || !saleTotal) return;

  const products = await getAllProducts();

  let totalCents = 0;

  saleItems.querySelectorAll(
    '.sale-product-check:checked'
  ).forEach(check => {
    const product = products.find(
      item => item.id === check.value
    );

    const quantityInput = saleItems.querySelector(
      `.sale-qty[data-product="${CSS.escape(check.value)}"]`
    );

    const quantity = Math.max(
      1,
      parseInt(quantityInput?.value || '1', 10)
    );

    if (product) {
      totalCents += moneyCents(product.price) * quantity;
    }
  });

  saleTotal.textContent = formatMoney(totalCents / 100);
}

// ==========================================
// AGRUPAR ITENS DA MESMA COMPRA DIÁRIA
// ==========================================

// Agrupa somente produtos com o mesmo ID e o mesmo preço.
// Se o preço mudou, mantém uma linha separada para preservar
// o histórico do valor cobrado anteriormente.

function mergeSaleItems(oldItems = [], newItems = []) {
  const merged = oldItems.map(item => ({ ...item }));

  newItems.forEach(newItem => {
    const newPriceCents = moneyCents(newItem.unitPrice);

    const existing = merged.find(item =>
      item.productId === newItem.productId &&
      moneyCents(item.unitPrice) === newPriceCents
    );

    if (existing) {
      existing.quantity =
        Number(existing.quantity) + Number(newItem.quantity);

      existing.subtotal =
        Math.round(
          moneyCents(existing.unitPrice) *
          existing.quantity
        ) / 100;

    } else {
      merged.push({
        ...newItem,
        subtotal: Math.round(
          moneyCents(newItem.unitPrice) *
          Number(newItem.quantity)
        ) / 100
      });
    }
  });

  return merged;
}

// ==========================================
// REGISTRAR VENDA OU ACRESCENTAR À VENDA DO DIA
// ==========================================

saleForm?.addEventListener('submit', async event => {
  event.preventDefault();

  if (!db) {
    showMessage('Aguarde o carregamento do banco de dados.');
    return;
  }

  const customerId = saleCustomer.value;

  if (!customerId) {
    showMessage('Selecione o cliente.');
    saleCustomer.focus();
    return;
  }

  try {
    const [customers, products, sales, payments] =
      await Promise.all([
        getAllCustomers(),
        getAllProducts(),
        getAllSales(),
        getAllPayments()
      ]);

    const customer = customers.find(
      item => item.id === customerId
    );

    if (!customer) {
      showMessage('Cliente não encontrado.');
      return;
    }

    const chosen = [
      ...saleItems.querySelectorAll(
        '.sale-product-check:checked'
      )
    ];

    if (!chosen.length) {
      showMessage('Selecione pelo menos um produto.');
      return;
    }

    const items = chosen.map(check => {
      const product = products.find(
        item => item.id === check.value
      );

      const quantityInput = saleItems.querySelector(
        `.sale-qty[data-product="${CSS.escape(check.value)}"]`
      );

      const quantity = parseInt(
        quantityInput?.value || '',
        10
      );

      if (
        !product ||
        !Number.isInteger(quantity) ||
        quantity < 1
      ) {
        return null;
      }

      const unitPriceCents = moneyCents(product.price);

      return {
        productId: product.id,
        name: product.name,
        unitPrice: unitPriceCents / 100,
        quantity,
        subtotal:
          Math.round(unitPriceCents * quantity) / 100
      };
    });

    if (items.some(item => !item)) {
      showMessage('Confira as quantidades dos produtos.');
      return;
    }

    const newTotalCents = items.reduce(
      (sum, item) => sum + moneyCents(item.subtotal),
      0
    );

    if (newTotalCents <= 0) {
      showMessage('O valor da venda precisa ser maior que zero.');
      return;
    }

    const today = new Date();
    const todayKey = localDateKey(today);

    // Procura uma venda do mesmo cliente e da mesma data.
    const existingSale = sales.find(sale =>
      sale.customerId === customerId &&
      sale.saleDate === todayKey
    );

    if (existingSale) {
      // Mantém o mesmo ID da venda.
      // Assim, todos os pagamentos anteriores continuam vinculados.

      existingSale.items = mergeSaleItems(
        existingSale.items || [],
        items
      );

      existingSale.total =
        Math.round(
          existingSale.items.reduce(
            (sum, item) => sum + moneyCents(item.subtotal),
            0
          )
        ) / 100;

      existingSale.customerName = customer.name;

      existingSale.updatedAt = new Date().toISOString();

      // Recalcula o status sem apagar pagamentos.
      existingSale.status = getSaleStatus(
        existingSale,
        payments
      );

      await updateSaleRecord(existingSale);

      await saveCustomer({
        ...customer,
        hasTransactions: true,
        updatedAt: new Date().toISOString()
      });

      saleForm.reset();

      await prepareSaleForm();
      await renderSales();

      if (typeof renderReports === 'function') {
        await renderReports();
      }

      showMessage(
        `Compra adicionada à venda de hoje! Total: ${formatMoney(existingSale.total)}`
      );

      return;
    }

    // Não existe venda desse cliente hoje.
    // Cria um novo registro normalmente.

    const sale = {
      id: crypto.randomUUID
        ? crypto.randomUUID()
        : `venda-${Date.now()}-${Math.random().toString(16).slice(2)}`,

      customerId,
      customerName: customer.name,

      items,

      total: newTotalCents / 100,

      status: 'pendente',

      saleDate: todayKey,

      dueDate: nextPaymentDate(today),

      createdAt: today.toISOString()
    };

    await saveSale(sale);

    await saveCustomer({
      ...customer,
      hasTransactions: true,
      updatedAt: new Date().toISOString()
    });

    saleForm.reset();

    await prepareSaleForm();
    await renderSales();

    if (typeof renderReports === 'function') {
      await renderReports();
    }

    showMessage(
      `Venda de ${formatMoney(sale.total)} registrada!`
    );

  } catch (error) {
    console.error('Erro ao registrar venda:', error);

    showMessage(
      'Não foi possível registrar a venda. Confira os dados e tente novamente.'
    );
  }
});

// ==========================================
// BOTÕES E NAVEGAÇÃO DE VENDAS
// ==========================================

document.getElementById('new-sale-button')
  ?.addEventListener('click', async () => {
    saleForm.hidden = false;

    try {
      await prepareSaleForm();

      saleForm.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });

    } catch (error) {
      console.error(error);
      showMessage('Não foi possível carregar o formulário de vendas.');
    }
  });

function closeSaleForm() {
  saleForm.hidden = true;
  saleForm.reset();
}

document.getElementById('cancel-sale')
  ?.addEventListener('click', closeSaleForm);

document.getElementById('cancel-sale-secondary')
  ?.addEventListener('click', closeSaleForm);

document.getElementById('shortcut-sales')
  ?.addEventListener('click', () => {
    document.getElementById('sales-section')
      ?.scrollIntoView({ behavior: 'smooth' });
  });

document.getElementById('nav-sales')
  ?.addEventListener('click', () => {
    document.getElementById('sales-section')
      ?.scrollIntoView({ behavior: 'smooth' });
  });


// ==========================================
// ELEMENTOS DOS RECEBIMENTOS
// ==========================================

const paymentForm = document.getElementById('payment-form');
const paymentSaleId = document.getElementById('payment-sale-id');
const paymentAmount = document.getElementById('payment-amount');
const paymentDate = document.getElementById('payment-date');
const paymentSaleInfo = document.getElementById('payment-sale-info');
const paymentHistory = document.getElementById('payment-history');

// ==========================================
// ABRIR FORMULÁRIO DE RECEBIMENTO
// ==========================================

function openPaymentForm(sale, balance) {
  paymentSaleId.value = sale.id;

  paymentAmount.value = (balance / 100).toFixed(2);

  paymentAmount.max = (balance / 100).toFixed(2);

  paymentDate.value = localDateKey(new Date());

  paymentSaleInfo.textContent =
    `${sale.customerName} · Saldo: ${formatMoney(balance / 100)}`;

  paymentForm.hidden = false;

  paymentForm.scrollIntoView({
    behavior: 'smooth',
    block: 'center'
  });

  setTimeout(() => paymentAmount.focus(), 150);
}

function closePaymentForm() {
  paymentForm.hidden = true;
  paymentForm.reset();
}

// ==========================================
// MOSTRAR VENDAS E RECEBIMENTOS
// ==========================================

async function renderSales() {
  if (!db) return;

  const [sales, customers, payments] = await Promise.all([
    getAllSales(),
    getAllCustomers(),
    getAllPayments()
  ]);

  const customerMap = new Map(
    customers.map(customer => [
      customer.id,
      customer.name
    ])
  );

  const pendingCents = sales.reduce(
    (sum, sale) => sum + paymentBalance(sale, payments),
    0
  );

  const monthKey = currentMonthKey();

  const monthSales = sales.filter(sale =>
    (sale.saleDate || '').slice(0, 7) === monthKey
  );

  const monthReceivedCents = payments
    .filter(payment =>
      (payment.paymentDate || '').slice(0, 7) === monthKey
    )
    .reduce(
      (sum, payment) => sum + moneyCents(payment.amount),
      0
    );

  const pendingElement = document.getElementById('total-pendente');
  const monthElement = document.getElementById('vendas-mes');
  const receivedElement = document.getElementById('total-recebido');

  if (pendingElement) {
    pendingElement.textContent = formatMoney(pendingCents / 100);
  }

  if (monthElement) {
    monthElement.textContent = monthSales.length;
  }

  if (receivedElement) {
    receivedElement.textContent =
      formatMoney(monthReceivedCents / 100);
  }

  saleList.innerHTML = sales.length
    ? sales.map(sale => {
        const balance = paymentBalance(sale, payments);

        const paidCents =
          moneyCents(sale.total) - balance;

        const status = balance === 0
          ? 'Quitada'
          : paidCents > 0
            ? 'Pagamento parcial'
            : 'Em aberto';

        return `
          <article class="customer-card sale-card">

            <div class="avatar" aria-hidden="true">
              🧾
            </div>

            <div class="customer-info">
              <strong>
                ${escapeHTML(
                  customerMap.get(sale.customerId) ||
                  sale.customerName
                )}
              </strong>

              <small>
                ${formatDate(sale.saleDate)}
                · Vence ${formatDate(sale.dueDate)}
                · ${sale.items.map(item =>
                  `${item.quantity}x ${escapeHTML(item.name)}`
                ).join(', ')}
              </small>

              <small class="payment-status">
                ${status}
                · Pago: ${formatMoney(paidCents / 100)}
                · Falta: ${formatMoney(balance / 100)}
              </small>
            </div>

            <div class="sale-value">
              <strong>${formatMoney(sale.total)}</strong>

              ${
                balance > 0
                  ? `<button
                      class="small-button payment-action"
                      type="button"
                      data-pay-sale="${escapeHTML(sale.id)}">
                      Receber
                    </button>`
                  : '<small>✓ Quitada</small>'
              }
            </div>

          </article>
        `;
      }).join('')
    : `
      <div class="empty-state">
        <span class="empty-icon">🧾</span>
        <strong>Nenhuma venda registrada</strong>
        <p>Use “Registrar venda” para lançar sua primeira venda fiada.</p>
      </div>
    `;

  saleList.querySelectorAll('[data-pay-sale]')
    .forEach(button => {
      button.addEventListener('click', () => {
        const sale = sales.find(
          item => item.id === button.dataset.paySale
        );

        if (sale) {
          openPaymentForm(
            sale,
            paymentBalance(sale, payments)
          );
        }
      });
    });

  // Histórico de pagamentos

  paymentHistory.innerHTML = payments.length
    ? payments.map(payment => `
      <article class="customer-card">

        <div class="avatar" aria-hidden="true">
          💵
        </div>

        <div class="customer-info">
          <strong>${escapeHTML(payment.customerName)}</strong>

          <small>
            ${formatDate(payment.paymentDate)}
            · ${escapeHTML(payment.note || 'Pagamento recebido')}
          </small>
        </div>

        <div class="sale-value">
          <strong>${formatMoney(payment.amount)}</strong>
          <small>Recebido</small>
        </div>

      </article>
    `).join('')
    : `
      <div class="empty-state">
        <span class="empty-icon">💵</span>
        <strong>Nenhum pagamento registrado</strong>
        <p>Os recebimentos aparecerão aqui.</p>
      </div>
    `;

  // Preserva o bloqueio de exclusão dos clientes com vendas.

  for (const customer of customers) {
    const hasSale = sales.some(
      sale => sale.customerId === customer.id
    );

    if (hasSale && !customer.hasTransactions) {
      await saveCustomer({
        ...customer,
        hasTransactions: true
      });
    }
  }

  if (typeof renderCustomerFinance === 'function') {
    await renderCustomerFinance();
  }
}

// ==========================================
// REGISTRAR PAGAMENTO PARCIAL OU TOTAL
// ==========================================

paymentForm?.addEventListener('submit', async event => {
  event.preventDefault();

  const saleId = paymentSaleId.value;
  const amount = Number(paymentAmount.value);
  const date = paymentDate.value;

  if (
    !saleId ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !date
  ) {
    showMessage('Informe um valor e uma data válidos.');
    return;
  }

  try {
    const [sales, payments] = await Promise.all([
      getAllSales(),
      getAllPayments()
    ]);

    const sale = sales.find(
      item => item.id === saleId
    );

    if (!sale) {
      showMessage('Venda não encontrada.');
      return;
    }

    const balance = paymentBalance(sale, payments);
    const cents = moneyCents(amount);

    if (cents > balance) {
      showMessage(
        `O valor não pode ultrapassar o saldo de ${formatMoney(balance / 100)}.`
      );

      paymentAmount.focus();
      return;
    }

    const customers = await getAllCustomers();

    const customer = customers.find(
      item => item.id === sale.customerId
    );

    const payment = {
      id: crypto.randomUUID
        ? crypto.randomUUID()
        : `pagamento-${Date.now()}-${Math.random().toString(16).slice(2)}`,

      saleId,

      customerId: sale.customerId,

      customerName: customer?.name || sale.customerName,

      amount: cents / 100,

      paymentDate: date,

      note: 'Pagamento recebido',

      createdAt: new Date().toISOString()
    };

    // Primeiro grava o pagamento.
    // O histórico anterior nunca é apagado.

    await savePayment(payment);

    const updatedPayments = [
      ...payments,
      payment
    ];

    sale.status = getSaleStatus(
      sale,
      updatedPayments
    );

    sale.updatedAt = new Date().toISOString();

    await updateSaleRecord(sale);

    closePaymentForm();

    await renderSales();

    if (typeof renderReports === 'function') {
      await renderReports();
    }

    const newBalance = paymentBalance(
      sale,
      updatedPayments
    );

    showMessage(
      newBalance === 0
        ? 'Pagamento registrado! Venda quitada.'
        : `Pagamento registrado! Restam ${formatMoney(newBalance / 100)}.`
    );

  } catch (error) {
    console.error('Erro ao registrar pagamento:', error);

    showMessage('Não foi possível registrar o pagamento.');
  }
});

// ==========================================
// BOTÕES DE RECEBIMENTOS
// ==========================================

document.getElementById('cancel-payment')
  ?.addEventListener('click', closePaymentForm);

document.getElementById('cancel-payment-secondary')
  ?.addEventListener('click', closePaymentForm);

document.getElementById('nav-finance')
  ?.addEventListener('click', () => {
    document.getElementById('finance-section')
      ?.scrollIntoView({ behavior: 'smooth' });
  });

document.getElementById('shortcut-finance')
  ?.addEventListener('click', () => {
    document.getElementById('finance-section')
      ?.scrollIntoView({ behavior: 'smooth' });
  });

// FIM DA PARTE 3 DE 4

// ==========================================
// MEU CONTROLE DE VENDAS
// PARTE 4 DE 4
// RELATÓRIOS, BACKUP, FINANCEIRO E INSTALAÇÃO
// ==========================================

// ==========================================
// 1. RELATÓRIOS MENSAIS
// ==========================================

const reportMonth = document.getElementById('report-month');

async function renderReports() {
  if (!db) return;

  const key = reportMonth.value || currentMonthKey();

  const [sales, payments] = await Promise.all([
    getAllSales(),
    getAllPayments()
  ]);

  const monthSales = sales.filter(s =>
    (s.saleDate || '').slice(0, 7) === key
  );

  const monthPayments = payments.filter(p =>
    (p.paymentDate || '').slice(0, 7) === key
  );

  const soldCents = monthSales.reduce(
    (sum, s) => sum + moneyCents(s.total), 0
  );

  const receivedCents = monthPayments.reduce(
    (sum, p) => sum + moneyCents(p.amount), 0
  );

  const monthPendingCents = monthSales.reduce(
    (sum, s) => sum + paymentBalance(s, payments), 0
  );

  const allPendingCents = sales.reduce(
    (sum, s) => sum + paymentBalance(s, payments), 0
  );

  document.getElementById('report-sales-total').textContent =
    formatMoney(soldCents / 100);

  document.getElementById('report-received-total').textContent =
    formatMoney(receivedCents / 100);

  document.getElementById('report-month-pending').textContent =
    formatMoney(monthPendingCents / 100);

  document.getElementById('report-all-pending').textContent =
    formatMoney(allPendingCents / 100);

  document.getElementById('report-summary').textContent =
    `${monthLabel(key)}: ${monthSales.length} ${
      monthSales.length === 1 ? 'venda registrada' : 'vendas registradas'
    } e ${monthPayments.length} ${
      monthPayments.length === 1 ? 'recebimento registrado' : 'recebimentos registrados'
    }. O total em aberto considera todas as vendas ainda não quitadas.`;
}

reportMonth.value = currentMonthKey();

reportMonth.addEventListener('change', () => {
  renderReports().catch(console.error);
});

document.getElementById('shortcut-reports').addEventListener('click', () => {
  document.getElementById('reports-section').scrollIntoView({
    behavior: 'smooth'
  });

  renderReports().catch(console.error);
});


// ==========================================
// 2. BACKUP E RESTAURAÇÃO
// ==========================================

const BACKUP_FORMAT = 'meu-controle-vendas-backup';
const BACKUP_VERSION = 1;

const BACKUP_STORES = [
  'clientes',
  'produtos',
  'vendas',
  'pagamentos'
];

const exportBackupButton = document.getElementById('export-backup');
const importBackupButton = document.getElementById('import-backup');
const importBackupFile = document.getElementById('import-backup-file');

function readStoreForBackup(storeName) {
  return new Promise((resolve, reject) => {
    const request = db
      .transaction(storeName, 'readonly')
      .objectStore(storeName)
      .getAll();

    request.onsuccess = () => resolve(request.result || []);

    request.onerror = () => reject(
      request.error || new Error('Falha ao ler dados.')
    );
  });
}

let currentBackupUrl = null;

function downloadBackupFile(data) {
  const blob = new Blob(
    [JSON.stringify(data, null, 2)],
    { type: 'application/json;charset=utf-8' }
  );

  if (currentBackupUrl) {
    URL.revokeObjectURL(currentBackupUrl);
  }

  currentBackupUrl = URL.createObjectURL(blob);

  const link = document.getElementById('download-backup-file');

  const date = new Date().toISOString().slice(0, 10);

  link.href = currentBackupUrl;

  link.download = `meu-controle-vendas-backup-${date}.json`;

  link.hidden = false;

  link.textContent = '⬇ Toque aqui para baixar seu arquivo de backup';

  link.setAttribute(
    'aria-label',
    'Baixar arquivo JSON de backup'
  );
}

exportBackupButton.addEventListener('click', async () => {
  if (!db) {
    showMessage('Aguarde o banco de dados carregar.');
    return;
  }

  exportBackupButton.disabled = true;

  try {
    const records = await Promise.all(
      BACKUP_STORES.map(readStoreForBackup)
    );

    const backup = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      createdAt: new Date().toISOString(),
      app: 'Meu Controle de Vendas',

      data: Object.fromEntries(
        BACKUP_STORES.map((name, index) => [
          name,
          records[index]
        ])
      )
    };

    downloadBackupFile(backup);

    showMessage(
      'Backup preparado! Toque no link de download que apareceu.'
    );

  } catch (error) {
    console.error(error);
    showMessage('Não foi possível criar o backup.');

  } finally {
    exportBackupButton.disabled = false;
  }
});

function validateBackup(backup) {
  if (
    !backup ||
    typeof backup !== 'object' ||
    backup.format !== BACKUP_FORMAT ||
    backup.version !== BACKUP_VERSION ||
    !backup.data ||
    typeof backup.data !== 'object'
  ) {
    throw new Error(
      'Este arquivo não é um backup compatível do Meu Controle de Vendas.'
    );
  }

  for (const storeName of BACKUP_STORES) {
    const records = backup.data[storeName];

    if (!Array.isArray(records)) {
      throw new Error(
        `O backup está incompleto: ${storeName}.`
      );
    }

    const ids = new Set();

    for (const item of records) {
      if (
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item) ||
        typeof item.id !== 'string' ||
        !item.id.trim()
      ) {
        throw new Error(
          `Há um registro inválido em ${storeName}.`
        );
      }

      if (ids.has(item.id)) {
        throw new Error(
          `O backup contém identificadores duplicados em ${storeName}.`
        );
      }

      ids.add(item.id);
    }
  }

  return true;
}

function replaceAllDataFromBackup(data) {
  return new Promise((resolve, reject) => {
    let transaction;

    try {
      transaction = db.transaction(
        BACKUP_STORES,
        'readwrite'
      );

      for (const storeName of BACKUP_STORES) {
        const store = transaction.objectStore(storeName);

        store.clear();

        for (const record of data[storeName]) {
          store.put(record);
        }
      }

    } catch (error) {
      reject(error);
      return;
    }

    transaction.oncomplete = () => resolve();

    transaction.onerror = () => reject(
      transaction.error || new Error('Falha ao restaurar dados.')
    );

    transaction.onabort = () => reject(
      transaction.error || new Error('A restauração foi cancelada.')
    );
  });
}

importBackupButton.addEventListener('click', async () => {
  const file = importBackupFile.files &&
    importBackupFile.files[0];

  if (!file) {
    showMessage('Escolha primeiro o arquivo de backup.');
    return;
  }

  if (!db) {
    showMessage('Aguarde o banco de dados carregar.');
    return;
  }

  importBackupButton.disabled = true;

  try {
    const textContent = await file.text();

    const backup = JSON.parse(textContent);

    validateBackup(backup);

    const counts = BACKUP_STORES.map(name =>
      `${backup.data[name].length} ${name}`
    ).join(', ');

    const accepted = confirm(
      `O arquivo foi validado.

Dados encontrados: ${counts}.

ATENÇÃO: os dados atuais deste aparelho serão substituídos pelos dados do backup.

Deseja continuar?`
    );

    if (!accepted) return;

    await replaceAllDataFromBackup(backup.data);

    await Promise.all([
      renderCustomers(),
      renderProducts(),
      renderSales(),
      renderReports()
    ]);

    await renderCustomerFinance();

    showMessage('Backup restaurado com sucesso!');

    importBackupFile.value = '';

  } catch (error) {
    console.error(error);

    showMessage(
      error instanceof SyntaxError
        ? 'O arquivo não é um JSON válido.'
        : (error.message || 'Não foi possível restaurar o backup.')
    );

  } finally {
    importBackupButton.disabled = false;
  }
});

document.getElementById('shortcut-backup').addEventListener('click', () => {
  document.getElementById('backup-section').scrollIntoView({
    behavior: 'smooth'
  });
});


// ==========================================
// 3. VISÃO FINANCEIRA POR CLIENTE
// ==========================================

function customerBalanceCents(customerId, sales, payments) {
  return sales
    .filter(s => s.customerId === customerId)
    .reduce(
      (sum, s) => sum + paymentBalance(s, payments),
      0
    );
}

async function renderCustomerFinance() {
  if (!db) return;

  const [customers, sales, payments] = await Promise.all([
    getAllCustomers(),
    getAllSales(),
    getAllPayments()
  ]);

  const todayKey = localDateKey(new Date());

  const nextFifth = nextFifthDate(new Date());

  const pendingSales = sales.filter(
    s => paymentBalance(s, payments) > 0
  );

  const nextSales = pendingSales.filter(
    s => (s.dueDate || '') === nextFifth
  );

  const nextTotal = nextSales.reduce(
    (sum, s) => sum + paymentBalance(s, payments),
    0
  );

  const overdueSales = pendingSales.filter(
    s => s.dueDate && s.dueDate < todayKey
  );

  const overdueTotal = overdueSales.reduce(
    (sum, s) => sum + paymentBalance(s, payments),
    0
  );

  const debtCustomers = customers
    .map(customer => ({
      customer,
      balance: customerBalanceCents(
        customer.id,
        sales,
        payments
      )
    }))
    .filter(item => item.balance > 0)
    .sort((a, b) => b.balance - a.balance);

  document.getElementById('due-next-total').textContent =
    formatMoney(nextTotal / 100);

  document.getElementById('customers-with-debt').textContent =
    String(debtCustomers.length);

  document.getElementById('overdue-total').textContent =
    formatMoney(overdueTotal / 100);

  const nextList = document.getElementById('next-due-list');

  nextList.innerHTML = nextSales.length
    ? nextSales.map(s => `
      <article class="customer-card">
        <div class="avatar">📅</div>

        <div class="customer-info">
          <strong>${escapeHTML(s.customerName)}</strong>
          <small>Vencimento: ${formatDate(s.dueDate)}</small>
        </div>

        <div class="sale-value">
          <strong>${formatMoney(paymentBalance(s, payments) / 100)}</strong>
          <small>Em aberto</small>
        </div>
      </article>
    `).join('')
    : `
      <div class="empty-state">
        <span class="empty-icon">📅</span>
        <strong>Nenhum valor previsto para o próximo dia 5</strong>
        <p>As vendas com vencimento nessa data aparecerão aqui.</p>
      </div>
    `;

  const financeList = document.getElementById(
    'customer-finance-list'
  );

  financeList.innerHTML = debtCustomers.length
    ? debtCustomers.map(({ customer, balance }) => {
        const overdue = overdueSales
          .filter(s => s.customerId === customer.id)
          .reduce(
            (sum, s) => sum + paymentBalance(s, payments),
            0
          );

        return `
          <article class="customer-card">
            <div class="avatar">
              ${escapeHTML(initials(customer.name))}
            </div>

            <div class="customer-info">
              <strong>${escapeHTML(customer.name)}</strong>
              <small>
                ${overdue
                  ? `Em atraso: ${formatMoney(overdue / 100)}`
                  : 'Sem vendas vencidas'}
              </small>
            </div>

            <div class="sale-value">
              <strong>${formatMoney(balance / 100)}</strong>

              <button
                type="button"
                class="payment-action customer-detail-button"
                data-customer-id="${escapeHTML(customer.id)}">
                Ver histórico
              </button>

              <button
                type="button"
                class="payment-action whatsapp-debt-button"
                data-customer-id="${escapeHTML(customer.id)}">
                Cobrar no WhatsApp
              </button>
            </div>
          </article>
        `;
      }).join('')
    : `
      <div class="empty-state">
        <span class="empty-icon">👏</span>
        <strong>Nenhum saldo pendente</strong>
        <p>Quando houver vendas fiadas, elas aparecerão aqui.</p>
      </div>
    `;

  financeList
    .querySelectorAll('.customer-detail-button')
    .forEach(button => {
      button.addEventListener('click', () => {
        showCustomerFinanceDetail(
          button.dataset.customerId,
          customers,
          sales,
          payments
        );
      });
    });

  financeList
    .querySelectorAll('.whatsapp-debt-button')
    .forEach(button => {
      button.addEventListener('click', () => {
        shareCustomerDebt(
          button.dataset.customerId,
          customers,
          sales,
          payments
        );
      });
    });
}


// ==========================================
// 4. COBRANÇA PELO WHATSAPP
// ==========================================

function shareCustomerDebt(customerId, customers, sales, payments) {
  const customer = customers.find(
    c => c.id === customerId
  );

  if (!customer) return;

  const customerSales = sales.filter(
    s =>
      s.customerId === customerId &&
      paymentBalance(s, payments) > 0
  );

  const balance = customerBalanceCents(
    customerId,
    sales,
    payments
  );

  if (balance <= 0) {
    showMessage('Este cliente não possui saldo pendente.');
    return;
  }

  const lines = customerSales.map(s =>
    `• ${formatDate(s.saleDate)} — ${
      formatMoney(paymentBalance(s, payments) / 100)
    }`
  );

  const message =
    `Olá, ${customer.name}! 😊\n\n` +
    `Estou passando para compartilhar seu resumo de compras no Meu Controle de Vendas.\n\n` +
    `${lines.join('\n')}\n\n` +
    `*Total em aberto: ${formatMoney(balance / 100)}*\n\n` +
    `O pagamento é previsto para o dia 5. ` +
    `Se já realizou o pagamento, por favor desconsidere esta mensagem. Obrigado!`;

  if (navigator.share) {
    navigator.share({
      title: 'Resumo de compras',
      text: message
    }).catch(error => {
      if (error && error.name !== 'AbortError') {
        showMessage(
          'Não foi possível abrir o compartilhamento. Tente novamente.'
        );
      }
    });

    return;
  }

  if (
    navigator.clipboard &&
    navigator.clipboard.writeText
  ) {
    navigator.clipboard.writeText(message)
      .then(() => {
        showMessage(
          'Mensagem copiada. Abra o WhatsApp e cole na conversa do cliente.'
        );
      })
      .catch(() => {
        window.prompt(
          'Copie a mensagem abaixo e envie pelo WhatsApp:',
          message
        );
      });

    return;
  }

  window.prompt(
    'Copie a mensagem abaixo e envie pelo WhatsApp:',
    message
  );
}


// ==========================================
// 5. HISTÓRICO FINANCEIRO DO CLIENTE
// ==========================================

function showCustomerFinanceDetail(
  customerId,
  customers,
  sales,
  payments
) {
  const customer = customers.find(
    c => c.id === customerId
  );

  if (!customer) return;

  const customerSales = sales
    .filter(s => s.customerId === customerId)
    .sort((a, b) =>
      (b.saleDate || '').localeCompare(a.saleDate || '')
    );

  const customerPayments = payments
    .filter(p => p.customerId === customerId)
    .sort((a, b) =>
      (b.paymentDate || '').localeCompare(a.paymentDate || '')
    );

  const balance = customerBalanceCents(
    customerId,
    sales,
    payments
  );

  const detail = document.getElementById(
    'customer-finance-detail'
  );

  const saleRows = customerSales.map(s => {
    const open = paymentBalance(s, payments);

    return `
      <article class="customer-card">
        <div class="customer-info">
          <strong>Compra de ${formatDate(s.saleDate)}</strong>

          <small>
            ${s.items.map(i =>
              `${i.quantity}x ${escapeHTML(i.name)}`
            ).join(', ')}
            ·
            ${s.status === 'pago'
              ? 'Quitada'
              : `Vence ${formatDate(s.dueDate)}`}
          </small>
        </div>

        <div class="sale-value">
          <strong>${formatMoney(s.total)}</strong>
          <small>
            ${open
              ? `Saldo ${formatMoney(open / 100)}`
              : 'Paga'}
          </small>
        </div>
      </article>
    `;
  }).join('');

  const paymentRows = customerPayments.map(p => `
    <article class="customer-card">
      <div class="avatar">💵</div>

      <div class="customer-info">
        <strong>Pagamento recebido</strong>
        <small>
          ${formatDate(p.paymentDate)} ·
          ${escapeHTML(p.note || 'Pagamento')}
        </small>
      </div>

      <div class="sale-value">
        <strong>${formatMoney(p.amount)}</strong>
      </div>
    </article>
  `).join('');

  detail.innerHTML = `
    <div class="section-heading">
      <div>
        <p class="eyebrow">FICHA FINANCEIRA</p>
        <h3>${escapeHTML(customer.name)}</h3>
      </div>

      <button
        type="button"
        class="cancel-button"
        id="close-customer-detail">
        Fechar
      </button>
    </div>

    <div class="customer-detail-balance">
      <small>Saldo atual em aberto</small>
      <strong>${formatMoney(balance / 100)}</strong>
    </div>

    <h4 class="subsection-title">Compras</h4>

    ${saleRows || '<p class="form-note">Nenhuma compra registrada.</p>'}

    <h4 class="subsection-title">Pagamentos</h4>

    ${paymentRows || '<p class="form-note">Nenhum pagamento registrado.</p>'}
  `;

  detail.hidden = false;

  document.getElementById(
    'close-customer-detail'
  ).addEventListener('click', () => {
    detail.hidden = true;
  });

  detail.scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
}

document.getElementById('shortcut-customer-finance')
  .addEventListener('click', () => {
    document.getElementById(
      'customer-finance-section'
    ).scrollIntoView({
      behavior: 'smooth'
    });

    renderCustomerFinance().catch(console.error);
  });


// ==========================================
// 6. INSTALAÇÃO DO APLICATIVO PWA
// ==========================================

let deferredInstallPrompt = null;

const installAppButton = document.getElementById(
  'install-app-button'
);

const appIsInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  window.navigator.standalone === true;

if (installAppButton) {
  if (appIsInstalled()) {
    installAppButton.hidden = true;
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();

    deferredInstallPrompt = event;

    installAppButton.hidden = false;
  });

  installAppButton.addEventListener('click', async () => {
    if (!deferredInstallPrompt) {
      showMessage(
        'O Chrome ainda não liberou a instalação automática. Verifique os requisitos do aplicativo e tente novamente.'
      );

      return;
    }

    deferredInstallPrompt.prompt();

    const choice = await deferredInstallPrompt.userChoice;

    if (choice && choice.outcome === 'accepted') {
      showMessage('Instalação iniciada!');
    }

    deferredInstallPrompt = null;
  });

  window.addEventListener('appinstalled', () => {
    installAppButton.hidden = true;

    deferredInstallPrompt = null;

    showMessage(
      'Meu Controle de Vendas foi instalado!'
    );
  });
}


// ==========================================
// 7. INICIALIZAÇÃO DOS MÓDULOS
// ==========================================

const finalAppReadyPoll = setInterval(() => {
  if (!db) return;

  clearInterval(finalAppReadyPoll);

  Promise.all([
    renderCustomers(),
    renderProducts(),
    renderSales(),
    renderReports(),
    renderCustomerFinance()
  ]).catch(error => {
    console.error('Erro ao atualizar o aplicativo:', error);
  });

}, 100);

