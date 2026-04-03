/* =============================================
   PENGELOLA KEUANGAN — app.js
   Fitur opsional:
     1. Kategori kustom
     2. Urutkan transaksi (jumlah / kategori / tanggal)
     3. Highlight jika melebihi limit
   ============================================= */

// ── Storage keys ──────────────────────────────
const STORAGE_KEY   = 'ebv_transactions';
const LIMIT_KEY     = 'ebv_spending_limit';
const THEME_KEY     = 'ebv_theme';
const CAT_KEY       = 'ebv_categories';

// ── Default categories ─────────────────────────
const DEFAULT_CATEGORIES = ['Food', 'Transport', 'Fun'];

// ── App state ─────────────────────────────────
let transactions  = [];
let spendingLimit = 0;
let chartInstance = null;

// ── DOM refs ──────────────────────────────────
const form               = document.getElementById('transactionForm');
const itemNameInput      = document.getElementById('itemName');
const amountInput        = document.getElementById('amount');
const categorySelect     = document.getElementById('category');
const totalBalanceEl     = document.getElementById('totalBalance');
const transactionListEl  = document.getElementById('transactionList');
const emptyMsgEl         = document.getElementById('emptyMsg');
const limitInput         = document.getElementById('spendingLimit');
const setLimitBtn        = document.getElementById('setLimitBtn');
const limitWarningEl     = document.getElementById('limitWarning');
const limitDisplayEl     = document.getElementById('limitDisplay');
const sortSelect         = document.getElementById('sortSelect');
const themeToggleBtn     = document.getElementById('themeToggle');
const addCategoryBtn     = document.getElementById('addCategoryBtn');
const customCategoryRow  = document.getElementById('customCategoryRow');
const customCategoryInput= document.getElementById('customCategoryInput');
const confirmCategoryBtn = document.getElementById('confirmCategoryBtn');
const balanceStatusEl    = document.getElementById('balanceStatus');

// ── Error elements ────────────────────────────
const nameError     = document.getElementById('nameError');
const amountError   = document.getElementById('amountError');
const categoryError = document.getElementById('categoryError');

/* ==============================================
   FORMAT RUPIAH
   ============================================== */

/** Format angka ke format Rupiah: Rp 12.500 */
function formatRupiah(amount) {
  return 'Rp ' + Math.round(amount).toLocaleString('id-ID');
}

/* ==============================================
   LOCAL STORAGE HELPERS
   ============================================== */

function loadTransactions() {
  var raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : [];
}

function saveTransactions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

function loadLimit() {
  var raw = localStorage.getItem(LIMIT_KEY);
  return raw ? parseFloat(raw) : 0;
}

function loadCategories() {
  var raw = localStorage.getItem(CAT_KEY);
  return raw ? JSON.parse(raw) : DEFAULT_CATEGORIES.slice();
}

function saveCategories(cats) {
  localStorage.setItem(CAT_KEY, JSON.stringify(cats));
}

/* ==============================================
   CATEGORY MANAGEMENT
   ============================================== */

function renderCategoryOptions() {
  var cats = loadCategories();
  var current = categorySelect.value;
  categorySelect.innerHTML = '';
  cats.forEach(function(cat) {
    var opt = document.createElement('option');
    opt.value = cat;
    // Tampilkan label Indonesia untuk kategori default
    var labels = { Food: '🍜 Makanan', Transport: '🚗 Transportasi', Fun: '🎮 Hiburan' };
    opt.textContent = labels[cat] || cat;
    categorySelect.appendChild(opt);
  });
  if (cats.includes(current)) categorySelect.value = current;
}

function addCustomCategory() {
  var name = customCategoryInput.value.trim();
  if (!name) return;
  var cats = loadCategories();
  if (cats.map(function(c) { return c.toLowerCase(); }).includes(name.toLowerCase())) {
    customCategoryInput.value = '';
    customCategoryRow.classList.add('hidden');
    return;
  }
  cats.push(name);
  saveCategories(cats);
  renderCategoryOptions();
  categorySelect.value = name;
  customCategoryInput.value = '';
  customCategoryRow.classList.add('hidden');
}

/* ==============================================
   UTILITY
   ============================================== */

/** Kembalikan CSS class badge berdasarkan kategori */
function categoryBadgeClass(cat) {
  var map = { Food: 'cat-food', Transport: 'cat-transport', Fun: 'cat-fun' };
  return map[cat] || 'cat-default';
}

/** Label tampilan kategori (Indonesia) */
function categoryLabel(cat) {
  var labels = { Food: 'Makanan', Transport: 'Transportasi', Fun: 'Hiburan' };
  return labels[cat] || cat;
}

/** Escape HTML untuk mencegah XSS */
function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ==============================================
   VALIDATION
   ============================================== */

function validateForm() {
  var valid = true;
  nameError.textContent     = '';
  amountError.textContent   = '';
  categoryError.textContent = '';
  itemNameInput.classList.remove('invalid');
  amountInput.classList.remove('invalid');
  categorySelect.classList.remove('invalid');

  if (!itemNameInput.value.trim()) {
    nameError.textContent = 'Nama item wajib diisi.';
    itemNameInput.classList.add('invalid');
    valid = false;
  }

  var amt = parseFloat(amountInput.value);
  if (!amountInput.value || isNaN(amt) || amt <= 0) {
    amountError.textContent = 'Masukkan jumlah yang valid (> 0).';
    amountInput.classList.add('invalid');
    valid = false;
  }

  if (!categorySelect.value) {
    categoryError.textContent = 'Pilih kategori terlebih dahulu.';
    categorySelect.classList.add('invalid');
    valid = false;
  }

  return valid;
}

/* ==============================================
   TRANSACTION CRUD
   ============================================== */

function addTransaction(name, amount, category) {
  var tx = {
    id:       Date.now(),
    name:     name,
    amount:   amount,
    category: category,
    date:     new Date().toISOString()
  };
  transactions.push(tx);
  saveTransactions();
  refresh();
}

function deleteTransaction(id) {
  transactions = transactions.filter(function(tx) { return tx.id !== id; });
  saveTransactions();
  refresh();
}

/* ==============================================
   SORTING
   ============================================== */

function getSortedTransactions() {
  var mode = sortSelect.value;
  var copy = transactions.slice();
  switch (mode) {
    case 'amount-desc': return copy.sort(function(a,b){ return b.amount - a.amount; });
    case 'amount-asc':  return copy.sort(function(a,b){ return a.amount - b.amount; });
    case 'category':    return copy.sort(function(a,b){ return a.category.localeCompare(b.category); });
    case 'date-asc':    return copy.sort(function(a,b){ return new Date(a.date) - new Date(b.date); });
    default:            return copy.sort(function(a,b){ return new Date(b.date) - new Date(a.date); });
  }
}

/* ==============================================
   RENDER — TRANSACTION LIST
   ============================================== */

function renderTransactions() {
  transactionListEl.innerHTML = '';
  var sorted = getSortedTransactions();

  if (sorted.length === 0) {
    emptyMsgEl.style.display = 'flex';
    return;
  }
  emptyMsgEl.style.display = 'none';

  sorted.forEach(function(tx) {
    var li = document.createElement('li');
    li.className = 'transaction-item';
    li.dataset.id = tx.id;

    var badge = categoryBadgeClass(tx.category);

    var info = document.createElement('div');
    info.className = 'transaction-info';

    var nameEl = document.createElement('div');
    nameEl.className = 'transaction-name';
    nameEl.textContent = tx.name;

    var amtEl = document.createElement('div');
    amtEl.className = 'transaction-amount';
    amtEl.textContent = formatRupiah(tx.amount);

    var catEl = document.createElement('span');
    catEl.className = 'transaction-category ' + badge;
    catEl.textContent = categoryLabel(tx.category);

    info.appendChild(nameEl);
    info.appendChild(amtEl);
    info.appendChild(catEl);

    var delBtn = document.createElement('button');
    delBtn.className = 'btn-delete';
    delBtn.setAttribute('aria-label', 'Hapus ' + tx.name);
    delBtn.setAttribute('title', 'Hapus');
    delBtn.textContent = '\uD83D\uDDD1\uFE0F'; // 🗑️
    delBtn.addEventListener('click', function() { deleteTransaction(tx.id); });

    li.appendChild(info);
    li.appendChild(delBtn);
    transactionListEl.appendChild(li);
  });
}

/* ==============================================
   RENDER — BALANCE
   ============================================== */

function renderBalance() {
  var total = transactions.reduce(function(sum, tx) { return sum + tx.amount; }, 0);
  totalBalanceEl.textContent = formatRupiah(total);

  // Warna & status badge
  totalBalanceEl.classList.remove('is-positive', 'is-over-limit');

  if (spendingLimit > 0 && total > spendingLimit) {
    totalBalanceEl.classList.add('is-over-limit');
    limitWarningEl.classList.remove('hidden');
    limitDisplayEl.textContent = formatRupiah(spendingLimit);
    if (balanceStatusEl) {
      balanceStatusEl.textContent = 'Melebihi Limit';
      balanceStatusEl.classList.add('is-danger');
    }
  } else {
    limitWarningEl.classList.add('hidden');
    if (total > 0) totalBalanceEl.classList.add('is-positive');
    if (balanceStatusEl) {
      balanceStatusEl.textContent = total > 0 ? 'Aman' : 'Kosong';
      balanceStatusEl.classList.remove('is-danger');
    }
  }
}

/* ==============================================
   RENDER — PIE CHART
   ============================================== */

function getCategoryTotals() {
  var totals = {};
  transactions.forEach(function(tx) {
    totals[tx.category] = (totals[tx.category] || 0) + tx.amount;
  });
  return totals;
}

/** Warna pastel per kategori */
function categoryColor(name) {
  var palette = { Food: '#A8E6CF', Transport: '#7AA2F7', Fun: '#CBAACB' };
  if (palette[name]) return palette[name];
  var hash = 0;
  for (var i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  var h = Math.abs(hash) % 360;
  return 'hsl(' + h + ', 52%, 74%)';
}

function renderChart() {
  var totals = getCategoryTotals();
  var rawLabels = Object.keys(totals);
  var data      = Object.values(totals);
  var colors    = rawLabels.map(categoryColor);

  // Tampilkan label Indonesia di chart
  var labelMap = { Food: 'Makanan', Transport: 'Transportasi', Fun: 'Hiburan' };
  var labels = rawLabels.map(function(l) { return labelMap[l] || l; });

  var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  var legendColor = isDark ? '#D4E2F8' : '#1A2540';

  if (chartInstance) {
    chartInstance.data.labels  = labels;
    chartInstance.data.datasets[0].data            = data;
    chartInstance.data.datasets[0].backgroundColor = colors;
    chartInstance.data.datasets[0].borderColor     = isDark ? '#182035' : '#ffffff';
    chartInstance.options.plugins.legend.labels.color = legendColor;
    chartInstance.update();
    return;
  }

  var ctx = document.getElementById('spendingChart').getContext('2d');
  chartInstance = new Chart(ctx, {
    type: 'pie',
    data: {
      labels: labels,
      datasets: [{
        data:            data,
        backgroundColor: colors,
        borderWidth:     3,
        borderColor:     isDark ? '#182035' : '#ffffff',
        hoverOffset:     10
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color:         legendColor,
            padding:       18,
            font:          { size: 12, family: 'Poppins', weight: '500' },
            usePointStyle: true,
            pointStyle:    'circle'
          }
        },
        tooltip: {
          callbacks: {
            label: function(ctx) {
              return '  ' + ctx.label + ': ' + formatRupiah(ctx.parsed);
            }
          }
        }
      }
    }
  });
}

/* ==============================================
   MASTER REFRESH
   ============================================== */

function refresh() {
  renderBalance();
  renderTransactions();
  renderChart();
}

/* ==============================================
   THEME TOGGLE
   ============================================== */

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  var icon  = themeToggleBtn.querySelector('.theme-icon');
  var label = themeToggleBtn.querySelector('.theme-label');
  if (icon)  icon.textContent  = theme === 'dark' ? '\u2600\uFE0F' : '\uD83C\uDF19';
  if (label) label.textContent = theme === 'dark' ? 'Terang' : 'Gelap';
  localStorage.setItem(THEME_KEY, theme);
  if (chartInstance) { chartInstance.destroy(); chartInstance = null; }
  renderChart();
}

function toggleTheme() {
  var current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

/* ==============================================
   SPENDING LIMIT
   ============================================== */

function setSpendingLimit() {
  var val = parseFloat(limitInput.value);
  if (isNaN(val) || val < 0) return;
  spendingLimit = val;
  localStorage.setItem(LIMIT_KEY, spendingLimit);
  renderBalance();
}

/* ==============================================
   EVENT LISTENERS
   ============================================== */

form.addEventListener('submit', function(e) {
  e.preventDefault();
  if (!validateForm()) return;
  addTransaction(
    itemNameInput.value.trim(),
    parseFloat(amountInput.value),
    categorySelect.value
  );
  form.reset();
  nameError.textContent = amountError.textContent = categoryError.textContent = '';
});

sortSelect.addEventListener('change', renderTransactions);
themeToggleBtn.addEventListener('click', toggleTheme);
setLimitBtn.addEventListener('click', setSpendingLimit);
limitInput.addEventListener('keydown', function(e) { if (e.key === 'Enter') setSpendingLimit(); });

addCategoryBtn.addEventListener('click', function() {
  customCategoryRow.classList.toggle('hidden');
  if (!customCategoryRow.classList.contains('hidden')) customCategoryInput.focus();
});

confirmCategoryBtn.addEventListener('click', addCustomCategory);
customCategoryInput.addEventListener('keydown', function(e) { if (e.key === 'Enter') addCustomCategory(); });

/* ==============================================
   INIT
   ============================================== */

(function init() {
  var savedTheme = localStorage.getItem(THEME_KEY) || 'light';
  document.documentElement.setAttribute('data-theme', savedTheme);
  var icon  = themeToggleBtn.querySelector('.theme-icon');
  var label = themeToggleBtn.querySelector('.theme-label');
  if (icon)  icon.textContent  = savedTheme === 'dark' ? '\u2600\uFE0F' : '\uD83C\uDF19';
  if (label) label.textContent = savedTheme === 'dark' ? 'Terang' : 'Gelap';

  spendingLimit = loadLimit();
  if (spendingLimit > 0) limitInput.value = spendingLimit;

  renderCategoryOptions();
  transactions = loadTransactions();
  refresh();
})();
