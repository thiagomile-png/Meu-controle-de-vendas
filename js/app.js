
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
      reject(new Error('Este navegador não oferece armazenamento local compatível.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(STORE)) {
        const store = database.createObjectStore(STORE, {
          keyPath: 'id'
        });
        store.createIndex('name', 'name', { unique: false });
      }

      if (!database.objectStoreNames.contains(PRODUCT_STORE)) {
        const products = database.createObjectStore(PRODUCT_STORE, {
          keyPath: 'id'
        });
        products.createIndex('name', 'name', { unique: false });
      }

      if (!database.objectStoreNames.contains(SALE_STORE)) {
        const sales = database.createObjectStore(SALE_STORE, {
          keyPath: 'id'
        });
        sales.createIndex('customerId', 'customerId', { unique: false });
        sales.createIndex('saleDate', 'saleDate', { unique: false });
      }

      if (!database.objectStoreNames.contains(PAYMENT_STORE)) {
        const payments = database.createObjectStore(PAYMENT_STORE, {
          keyPath: 'id'
        });
        payments.createIndex('saleId', 'saleId', { unique: false });
        payments.createIndex('paymentDate', 'paymentDate', { unique: false });
        payments.createIndex('customerId', 'customerId', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// ==========================================
// UTILITÁRIOS GERAIS
// ==========================================

function initials(name) {
  return name.trim().split(/\s+/)
    .slice(0, 2)
    .map(part => part[0])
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
  return Number(value).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

function moneyCents(value) {
  return Math.round(Number(value || 0) * 100);
}

// Normaliza nomes para impedir cadastros duplicados.
// Exemplo: "João Silva" e " JOÃO  SILVA " são considerados iguais.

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
  if (!db) return;

  const customers = await getAllCustomers();

  const query = searchInput.value
    .trim()
    .toLocaleLowerCase('pt-BR');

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
        console.error(error);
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
      editingCustomerId
        ? 'Cadastro atualizado com sucesso!'
        : 'Cliente cadastrado com sucesso!'
    );

  } catch (error) {
    console.error(error);

    showMessage(
      'Não foi possível salvar. Verifique o espaço disponível no aparelho.'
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

// FIM DA PARTE 1 DE 4
