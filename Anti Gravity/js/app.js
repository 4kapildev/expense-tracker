// PocketLedger — Main Application Controller

import {
  CURRENCIES,
  CATEGORY_COLORS,
  svgIcon,
  getMonthKey,
  todayISO,
  offsetDateISO,
  currentMonthKey,
  shiftMonthKey,
  formatMonthLabel,
  formatShortMonth,
  formatDateHeading,
  escapeHtml,
} from './config.js';

import {
  getAllTransactions,
  saveTransaction,
  bulkAddTransactions,
  deleteTransaction,
  clearAllTransactions,
  getAllBudgets,
  setBudget,
  clearAllBudgets,
  getSettings,
  saveSetting,
  exportFullBackup,
  restoreFullBackup,
} from './db.js';

import {
  readWorkbook,
  pickBestSheetName,
  extractSheetRows,
  autoDetectMapping,
  mapRowsToTransactions,
  exportTransactionsToExcel,
  exportTransactionsToCSV,
  downloadSampleTemplate,
  downloadBlob,
} from './excel.js';

import {
  renderDonutChart,
  renderCashflowBarChart,
  renderExpensesVsCouldSaveChart,
  renderDailyTrendChart,
} from './charts.js';

// App State
const state = {
  tab: 'home',
  selectedMonth: currentMonthKey(),
  chartsMode: 'month', // 'month' | 'year'
  yearlyDonutType: 'expense', // 'expense' | 'couldSave'
  transactions: [],
  budgets: {},
  settings: null,
  deferredInstallPrompt: null,
  historyFilters: {
    search: '',
    type: 'all', // 'all' | 'expense' | 'income'
    category: 'all',
    method: 'all',
    scope: 'month', // 'month' | 'all'
    onlyCouldSave: false,
  },
};

const els = {
  headerTitle: document.getElementById('header-title'),
  headerSubtitle: document.getElementById('header-subtitle'),
  monthBar: document.getElementById('month-bar'),
  monthLabel: document.getElementById('month-label'),
  main: document.getElementById('main-content'),
  modalRoot: document.getElementById('modal-root'),
  toast: document.getElementById('toast'),
  excelInput: document.getElementById('excel-file-input'),
  backupInput: document.getElementById('backup-file-input'),
  installBanner: document.getElementById('install-banner'),
};

let toastTimer = null;

function showToast(message, duration = 2600) {
  els.toast.textContent = message;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, duration);
}

function getCurrency() {
  return CURRENCIES.find((c) => c.code === state.settings?.currency) || CURRENCIES[0];
}

function fmtMoney(amount, withSign = false, type = null) {
  const cur = getCurrency();
  const abs = Math.abs(Number(amount) || 0);
  const formatted = new Intl.NumberFormat(cur.locale, {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(abs);
  const numStr = `${cur.symbol}${formatted}`;
  if (withSign && type === 'expense') return `-${numStr}`;
  if (withSign && type === 'income') return `+${numStr}`;
  if (Number(amount) < 0) return `-${numStr}`;
  return numStr;
}

function fmtCompact(amount) {
  const cur = getCurrency();
  const abs = Math.abs(Number(amount) || 0);
  if (cur.code === 'INR') {
    if (abs >= 100000) return `${cur.symbol}${(abs / 100000).toFixed(abs % 100000 === 0 ? 0 : 1)}L`;
    if (abs >= 1000) return `${cur.symbol}${(abs / 1000).toFixed(abs % 1000 === 0 ? 0 : 1)}k`;
  } else {
    if (abs >= 1000000) return `${cur.symbol}${(abs / 1000000).toFixed(1)}M`;
    if (abs >= 1000) return `${cur.symbol}${(abs / 1000).toFixed(abs % 1000 === 0 ? 0 : 1)}k`;
  }
  return `${cur.symbol}${Math.round(abs)}`;
}

function getCategoryMeta(name, type = 'expense') {
  const list = type === 'income'
    ? (state.settings?.incomeCategories || [])
    : (state.settings?.expenseCategories || []);
  const found = list.find((c) => c.name.toLowerCase() === String(name || '').toLowerCase());
  if (found) return found;
  // fallback across both lists
  const all = [...(state.settings?.expenseCategories || []), ...(state.settings?.incomeCategories || [])];
  const cross = all.find((c) => c.name.toLowerCase() === String(name || '').toLowerCase());
  if (cross) return cross;
  return { id: 'custom', name: name || 'Other', color: '#64748B', icon: type === 'income' ? 'wallet' : 'tag' };
}

function applyTheme(themePref) {
  const pref = themePref || state.settings?.theme || 'auto';
  const root = document.documentElement;
  let dark = false;
  if (pref === 'dark') {
    dark = true;
  } else if (pref === 'auto') {
    dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  root.setAttribute('data-theme', dark ? 'dark' : 'light');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', dark ? '#111827' : '#0f766e');
  const themeBtn = document.getElementById('btn-header-theme');
  if (themeBtn) themeBtn.innerHTML = svgIcon(dark ? 'sun' : 'moon', 19);
}

function getMonthTransactions(monthKey = state.selectedMonth) {
  return state.transactions.filter((t) => getMonthKey(t.date) === monthKey);
}

function computeTotals(list) {
  let income = 0;
  let expense = 0;
  let couldSave = 0;
  for (const t of list) {
    if (t.type === 'income') income += t.amount;
    else {
      expense += t.amount;
      couldSave += Number(t.couldSave) || 0;
    }
  }
  return {
    income: Math.round(income * 100) / 100,
    expense: Math.round(expense * 100) / 100,
    couldSave: Math.round(couldSave * 100) / 100,
    net: Math.round((income - expense) * 100) / 100,
  };
}

function getYearTransactions(year) {
  const prefix = `${year}-`;
  return state.transactions.filter((t) => String(t.date || '').startsWith(prefix));
}

function getDaysInMonth(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

function groupByCategory(txs, type = 'expense') {
  const map = {};
  const filtered = txs.filter((t) => t.type === type);
  const total = filtered.reduce((s, t) => s + t.amount, 0);
  filtered.forEach((t) => {
    if (!map[t.category]) map[t.category] = { name: t.category, total: 0, count: 0 };
    map[t.category].total += t.amount;
    map[t.category].count++;
  });
  return Object.values(map)
    .sort((a, b) => b.total - a.total)
    .map((item) => {
      const meta = getCategoryMeta(item.name, type);
      return {
        ...item,
        color: meta.color,
        icon: meta.icon,
        pct: total > 0 ? Math.round((item.total / total) * 100) : 0,
      };
    });
}

// ============================================================
// Initialization
// ============================================================

async function init() {
  state.settings = await getSettings();
  state.transactions = await getAllTransactions();
  state.budgets = await getAllBudgets();

  applyTheme(state.settings.theme);

  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (state.settings?.theme === 'auto') applyTheme('auto');
    });
  }

  bindGlobalEvents();
  registerServiceWorker();
  render();

  // Handle PWA shortcuts
  const params = new URLSearchParams(window.location.search);
  const action = params.get('action');
  if (action === 'add') {
    openTransactionModal();
  } else if (action === 'import') {
    els.excelInput.click();
  }
}

function registerServiceWorker() {
  if (window.AndroidBridge || location.hostname === 'appassets.androidplatform.net') return;
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

// Hook for Android hardware back button inside the APK wrapper
window.__plHandleBack = () => {
  if (!els.modalRoot.classList.contains('hidden')) {
    closeModal();
    return true;
  }
  if (state.tab !== 'home') {
    state.tab = 'home';
    render();
    return true;
  }
  return false;
};

function bindGlobalEvents() {
  // Bottom nav tabs
  document.querySelectorAll('.nav-item[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tab = btn.dataset.tab;
      render();
    });
  });

  // Month switcher
  document.getElementById('btn-prev-month').addEventListener('click', () => {
    state.selectedMonth = shiftMonthKey(state.selectedMonth, -1);
    render();
  });
  document.getElementById('btn-next-month').addEventListener('click', () => {
    state.selectedMonth = shiftMonthKey(state.selectedMonth, 1);
    render();
  });
  document.getElementById('btn-current-month').addEventListener('click', () => {
    state.selectedMonth = currentMonthKey();
    render();
    showToast(`Showing ${formatMonthLabel(state.selectedMonth)}`);
  });

  // Header actions
  document.getElementById('btn-header-import').addEventListener('click', () => {
    els.excelInput.value = '';
    els.excelInput.click();
  });
  document.getElementById('btn-header-theme').addEventListener('click', async () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const next = isDark ? 'light' : 'dark';
    state.settings.theme = next;
    await saveSetting('theme', next);
    applyTheme(next);
    if (state.tab === 'settings') render();
  });

  // FAB
  document.getElementById('fab-add').addEventListener('click', () => openTransactionModal());

  // File inputs
  els.excelInput.addEventListener('change', handleExcelFileSelected);
  els.backupInput.addEventListener('change', handleBackupFileSelected);

  // Close modal on backdrop click
  els.modalRoot.addEventListener('click', (e) => {
    if (e.target === els.modalRoot) closeModal();
  });

  // PWA install prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    if (!localStorage.getItem('pl_dismiss_install')) {
      els.installBanner.classList.remove('hidden');
    }
  });
  document.getElementById('btn-install-pwa').addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    els.installBanner.classList.add('hidden');
  });
  document.getElementById('btn-dismiss-install').addEventListener('click', () => {
    localStorage.setItem('pl_dismiss_install', '1');
    els.installBanner.classList.add('hidden');
  });
  window.addEventListener('appinstalled', () => {
    els.installBanner.classList.add('hidden');
    showToast('PocketLedger installed!');
  });
}

// ============================================================
// Rendering Router
// ============================================================

function render() {
  // Update nav active states
  document.querySelectorAll('.nav-item[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === state.tab);
  });

  // Update header & month bar visibility
  const showMonthBar = state.tab === 'home' || state.tab === 'analytics' || state.tab === 'budgets';
  els.monthBar.classList.toggle('hidden', !showMonthBar);
  els.monthLabel.textContent = formatMonthLabel(state.selectedMonth);

  const titles = {
    home: ['PocketLedger', `${state.transactions.length} total entries`],
    history: ['History', 'Search & filter all logs'],
    analytics: ['Charts & Insights', formatMonthLabel(state.selectedMonth)],
    budgets: ['Monthly Budgets', 'Keep spending on track'],
    settings: ['Data & Settings', 'Excel sync, categories & backup'],
  };
  const [title, sub] = titles[state.tab] || titles.home;
  els.headerTitle.textContent = title;
  els.headerSubtitle.textContent = sub;

  switch (state.tab) {
    case 'home': renderHome(); break;
    case 'history': renderHistory(); break;
    case 'analytics': renderAnalytics(); break;
    case 'budgets': renderBudgets(); break;
    case 'settings': renderSettings(); break;
  }
}

function renderTxRowHtml(tx) {
  const meta = getCategoryMeta(tx.category, tx.type);
  const title = tx.note || tx.category;
  const subParts = [tx.category];
  if (tx.paymentMethod && tx.paymentMethod !== '—') subParts.push(tx.paymentMethod);
  if (state.tab === 'home') subParts.push(formatDateHeading(tx.date));
  const csBadge = tx.type === 'expense' && Number(tx.couldSave) > 0
    ? `<div class="tx-save-badge tabular">Save ${fmtMoney(tx.couldSave)}</div>`
    : '';
  return `
    <div class="tx-row" data-tx-id="${escapeHtml(tx.id)}">
      <div class="cat-badge" style="background:${escapeHtml(meta.color)}">
        ${svgIcon(meta.icon, 20)}
      </div>
      <div class="tx-info">
        <div class="tx-title">${escapeHtml(title)}</div>
        <div class="tx-sub">${escapeHtml(subParts.join(' • '))}</div>
      </div>
      <div class="tx-right-col">
        <div class="tx-amount tabular ${tx.type}">${fmtMoney(tx.amount, true, tx.type)}</div>
        ${csBadge}
      </div>
    </div>
  `;
}

// ============================================================
// HOME TAB
// ============================================================

function renderHome() {
  const monthTxs = getMonthTransactions();
  const totals = computeTotals(monthTxs);
  const selectedYear = state.selectedMonth.slice(0, 4);
  const yearTotals = computeTotals(getYearTransactions(selectedYear));
  const csTarget = Number(state.settings?.yearlyCouldSaveTarget ?? 70000);
  const savingsRate = totals.income > 0 ? Math.round((totals.net / totals.income) * 100) : null;
  const overallBudget = Number(state.settings?.overallMonthlyBudget || 0);
  const topCats = groupByCategory(monthTxs, 'expense').slice(0, 4);
  const recent = monthTxs.slice(0, 6);

  let budgetCardHtml = '';
  if (overallBudget > 0) {
    const pct = Math.round((totals.expense / overallBudget) * 100);
    const barClass = pct >= 100 ? 'progress-over' : pct >= 75 ? 'progress-warn' : 'progress-ok';
    const remaining = overallBudget - totals.expense;
    budgetCardHtml = `
      <div class="card">
        <div class="card-header" style="margin-bottom:8px;">
          <h2 class="card-title">Monthly Budget</h2>
          <button class="link-btn" id="home-goto-budgets">${pct}% used</button>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${barClass}" style="width:${Math.min(pct, 100)}%"></div>
        </div>
        <div class="budget-summary-meta tabular">
          <span>Spent ${fmtMoney(totals.expense)} of ${fmtMoney(overallBudget)}</span>
          <span style="font-weight:700;color:${remaining < 0 ? 'var(--expense)' : 'var(--income)'}">
            ${remaining < 0 ? `Over ${fmtMoney(Math.abs(remaining))}` : `${fmtMoney(remaining)} left`}
          </span>
        </div>
      </div>
    `;
  }

  let couldSaveCardHtml = '';
  if (csTarget > 0 || yearTotals.couldSave > 0) {
    const csPct = csTarget > 0 ? Math.round((yearTotals.couldSave / csTarget) * 100) : 0;
    const csBarClass = csPct >= 100 ? 'progress-over' : csPct >= 75 ? 'progress-warn' : 'progress-warn';
    const fillColor = csPct >= 100 ? 'var(--expense)' : csPct >= 75 ? 'var(--warning)' : '#f59e0b';
    couldSaveCardHtml = `
      <div class="card could-save-card">
        <div class="card-header" style="margin-bottom:8px;">
          <h2 class="card-title" style="display:flex;align-items:center;gap:6px;">
            <span style="color:var(--warning)">${svgIcon('alert', 17)}</span>
            Could Save / Wastage (${escapeHtml(selectedYear)})
          </h2>
          <button class="link-btn" id="home-goto-year-report">Yearly</button>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:7px;">
          <span class="tabular" style="font-size:20px;font-weight:800;color:var(--warning)">${fmtMoney(yearTotals.couldSave)}</span>
          <span class="tabular" style="font-size:12.5px;color:var(--text-muted)">
            ${csTarget > 0 ? `of ${fmtMoney(csTarget)} limit (${csPct}%)` : 'No yearly limit set'}
          </span>
        </div>
        ${csTarget > 0 ? `
          <div class="progress-track" style="height:8px;">
            <div class="progress-fill ${csBarClass}" style="width:${Math.min(csPct, 100)}%;background:${fillColor}"></div>
          </div>
        ` : ''}
        <div class="budget-summary-meta tabular">
          <span>This month: <strong>${fmtMoney(totals.couldSave)}</strong></span>
          <span>${csTarget > 0 ? (yearTotals.couldSave > csTarget ? `Over by ${fmtMoney(yearTotals.couldSave - csTarget)}` : `${fmtMoney(csTarget - yearTotals.couldSave)} cushion left`) : ''}</span>
        </div>
      </div>
    `;
  }

  let bodyHtml = `
    <section class="hero-card">
      <div class="hero-top">
        <span class="hero-label">${totals.income > 0 ? `Net Balance` : `Monthly Spend`} • ${escapeHtml(formatShortMonth(state.selectedMonth))}</span>
        <span class="hero-pill tabular">
          ${savingsRate !== null ? `Savings ${savingsRate}%` : `${monthTxs.length} entries`}
        </span>
      </div>
      <div class="hero-balance tabular">${fmtMoney(totals.income > 0 ? totals.net : totals.expense)}</div>
      <div class="hero-split">
        <div class="hero-stat">
          <div class="hero-stat-icon ${totals.income > 0 ? 'inc' : 'warn'}">${svgIcon(totals.income > 0 ? 'arrowDown' : 'alert', 16)}</div>
          <div>
            <div class="hero-stat-label">${totals.income > 0 ? 'Income' : 'Could Save'}</div>
            <div class="hero-stat-val tabular">${fmtMoney(totals.income > 0 ? totals.income : totals.couldSave)}</div>
          </div>
        </div>
        <div class="hero-stat">
          <div class="hero-stat-icon exp">${svgIcon('arrowUp', 16)}</div>
          <div>
            <div class="hero-stat-label">Expenses</div>
            <div class="hero-stat-val tabular">${fmtMoney(totals.expense)}</div>
          </div>
        </div>
      </div>
    </section>

    <div class="quick-row">
      <button class="quick-tile" id="qa-add-exp">
        <span class="quick-tile-icon" style="background:var(--expense-soft);color:var(--expense)">${svgIcon('plus', 18)}</span>
        <span>Log Expense</span>
      </button>
      <button class="quick-tile" id="qa-import-xls">
        <span class="quick-tile-icon">${svgIcon('upload', 18)}</span>
        <span>Import Excel</span>
      </button>
      <button class="quick-tile" id="qa-export-xls">
        <span class="quick-tile-icon" style="background:var(--income-soft);color:var(--income)">${svgIcon('download', 18)}</span>
        <span>Export .xlsx</span>
      </button>
    </div>

    ${couldSaveCardHtml}
    ${budgetCardHtml}
  `;

  if (!state.transactions.length) {
    bodyHtml += `
      <div class="card empty-state">
        <div class="empty-icon">${svgIcon('sheet', 28)}</div>
        <h3 class="empty-title">Bring in your Excel sheet</h3>
        <p class="empty-text">Import your existing <strong>.xlsx</strong> or <strong>.csv</strong> expense log in seconds, or tap <strong>+</strong> below to start fresh.</p>
        <div class="empty-actions">
          <button class="btn btn-primary btn-sm" id="empty-import-btn">${svgIcon('upload', 16)} Import Excel</button>
          <button class="btn btn-secondary btn-sm" id="empty-demo-btn">Load Sample Data</button>
        </div>
      </div>
    `;
  } else {
    if (topCats.length) {
      bodyHtml += `
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Top Spending</h2>
            <button class="link-btn" id="home-goto-charts">See Charts</button>
          </div>
          <div class="breakdown-list">
            ${topCats.map((c) => `
              <div class="breakdown-row" data-filter-cat="${escapeHtml(c.name)}">
                <div class="breakdown-top">
                  <div class="breakdown-left">
                    <span class="cat-badge cat-badge-sm" style="background:${escapeHtml(c.color)}">${svgIcon(c.icon, 16)}</span>
                    <span class="breakdown-name">${escapeHtml(c.name)}</span>
                  </div>
                  <div class="breakdown-right tabular">${fmtMoney(c.total)}<span class="breakdown-pct">${c.pct}%</span></div>
                </div>
                <div class="progress-track" style="height:6px;">
                  <div class="progress-fill" style="width:${c.pct}%;background:${escapeHtml(c.color)}"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    bodyHtml += `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Recent Entries</h2>
          <button class="link-btn" id="home-goto-history">View All</button>
        </div>
        ${recent.length
          ? `<div class="tx-list">${recent.map(renderTxRowHtml).join('')}</div>`
          : `<div class="chart-empty">No entries in ${escapeHtml(formatMonthLabel(state.selectedMonth))}.</div>`
        }
      </div>
    `;
  }

  els.main.innerHTML = bodyHtml;

  // Listeners
  document.getElementById('qa-add-exp')?.addEventListener('click', () => openTransactionModal(null, 'expense'));
  document.getElementById('qa-import-xls')?.addEventListener('click', () => { els.excelInput.value = ''; els.excelInput.click(); });
  document.getElementById('qa-export-xls')?.addEventListener('click', handleExportExcel);
  document.getElementById('empty-import-btn')?.addEventListener('click', () => { els.excelInput.value = ''; els.excelInput.click(); });
  document.getElementById('empty-demo-btn')?.addEventListener('click', loadDemoData);
  document.getElementById('home-goto-budgets')?.addEventListener('click', () => { state.tab = 'budgets'; render(); });
  document.getElementById('home-goto-charts')?.addEventListener('click', () => { state.tab = 'analytics'; render(); });
  document.getElementById('home-goto-year-report')?.addEventListener('click', () => { state.tab = 'analytics'; state.chartsMode = 'year'; render(); });
  document.getElementById('home-goto-history')?.addEventListener('click', () => { state.tab = 'history'; render(); });

  els.main.querySelectorAll('.tx-row[data-tx-id]').forEach((row) => {
    row.addEventListener('click', () => {
      const tx = state.transactions.find((t) => t.id === row.dataset.txId);
      if (tx) openTransactionModal(tx);
    });
  });

  els.main.querySelectorAll('[data-filter-cat]').forEach((row) => {
    row.addEventListener('click', () => {
      state.historyFilters = {
        ...state.historyFilters,
        scope: 'month',
        type: 'expense',
        category: row.dataset.filterCat,
        search: '',
      };
      state.tab = 'history';
      render();
    });
  });
}

// ============================================================
// HISTORY TAB
// ============================================================

function getFilteredHistory() {
  const f = state.historyFilters;
  const q = f.search.trim().toLowerCase();
  return state.transactions.filter((t) => {
    if (f.scope === 'month' && getMonthKey(t.date) !== state.selectedMonth) return false;
    if (f.type !== 'all' && t.type !== f.type) return false;
    if (f.onlyCouldSave && !(t.type === 'expense' && Number(t.couldSave) > 0)) return false;
    if (f.category !== 'all' && t.category !== f.category) return false;
    if (f.method !== 'all' && (t.paymentMethod || '') !== f.method) return false;
    if (q) {
      const hay = `${t.note} ${t.category} ${t.paymentMethod} ${t.amount} ${t.date}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderHistory() {
  const f = state.historyFilters;
  const allCats = [...new Set(state.transactions.map((t) => t.category))].sort();
  const allMethods = [...new Set([
    ...(state.settings?.paymentMethods || []),
    ...state.transactions.map((t) => t.paymentMethod).filter(Boolean),
  ])].sort();

  els.main.innerHTML = `
    <div class="search-box">
      ${svgIcon('search', 18)}
      <input type="search" id="hist-search" class="search-input" placeholder="Search notes, category, amount..." value="${escapeHtml(f.search)}" />
    </div>

    <div class="filter-bar">
      <button class="chip ${f.scope === 'month' ? 'active' : ''}" data-scope="month">${escapeHtml(formatShortMonth(state.selectedMonth))}</button>
      <button class="chip ${f.scope === 'all' ? 'active' : ''}" data-scope="all">All Time</button>
      <button class="chip ${f.type === 'all' ? 'active' : ''}" data-type="all">All</button>
      <button class="chip ${f.type === 'expense' ? 'active' : ''}" data-type="expense">Expenses</button>
      <button class="chip ${f.type === 'income' ? 'active' : ''}" data-type="income">Income</button>
      <button class="chip ${f.onlyCouldSave ? 'active-warn' : ''}" id="hist-toggle-cs">Could Save</button>
    </div>

    <div class="filter-selects">
      <select id="hist-cat" class="select" aria-label="Filter by category">
        <option value="all">All Categories</option>
        ${allCats.map((c) => `<option value="${escapeHtml(c)}" ${f.category === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
      </select>
      <select id="hist-method" class="select" aria-label="Filter by payment method">
        <option value="all">All Methods</option>
        ${allMethods.map((m) => `<option value="${escapeHtml(m)}" ${f.method === m ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
      </select>
    </div>

    <div id="hist-results"></div>
  `;

  const updateResults = () => {
    const filtered = getFilteredHistory();
    const totals = computeTotals(filtered);
    const groups = {};
    filtered.forEach((t) => {
      if (!groups[t.date]) groups[t.date] = [];
      groups[t.date].push(t);
    });
    const dates = Object.keys(groups).sort().reverse();

    const container = document.getElementById('hist-results');
    if (!container) return;

    let html = `
      <div class="summary-strip">
        <div>
          <div class="summary-strip-label">Expense</div>
          <div class="summary-strip-val tabular" style="color:var(--expense)">${fmtMoney(totals.expense)}</div>
        </div>
        <div>
          <div class="summary-strip-label">Could Save</div>
          <div class="summary-strip-val tabular" style="color:var(--warning)">${fmtMoney(totals.couldSave)}</div>
        </div>
        <div>
          <div class="summary-strip-label">${totals.income > 0 ? 'Income' : `${filtered.length} Shown`}</div>
          <div class="summary-strip-val tabular" style="${totals.income > 0 ? 'color:var(--income)' : ''}">${totals.income > 0 ? fmtMoney(totals.income) : filtered.length}</div>
        </div>
      </div>
    `;

    if (!filtered.length) {
      html += `
        <div class="card empty-state" style="margin-top:12px;">
          <div class="empty-icon">${svgIcon('search', 26)}</div>
          <h3 class="empty-title">No matching entries</h3>
          <p class="empty-text">Try clearing filters or switching to All Time.</p>
          <button class="btn btn-secondary btn-sm" id="hist-reset-filters">Reset Filters</button>
        </div>
      `;
    } else {
      html += `
        <div style="display:flex;justify-content:flex-end;margin:8px 0 2px;">
          <button class="link-btn" id="hist-export-filtered" style="display:inline-flex;align-items:center;gap:5px;">
            ${svgIcon('download', 14)} Export ${filtered.length} rows (.xlsx)
          </button>
        </div>
      `;
      dates.forEach((d) => {
        const items = groups[d];
        const dt = computeTotals(items);
        html += `
          <div class="date-group-header">
            <span>${escapeHtml(formatDateHeading(d))}</span>
            <span class="date-group-net" style="color:${dt.net >= 0 ? 'var(--income)' : 'var(--expense)'}">
              ${dt.net >= 0 ? '+' : '-'}${fmtMoney(Math.abs(dt.net))}
            </span>
          </div>
          <div class="card" style="padding:4px 12px;margin-bottom:8px;">
            <div class="tx-list">${items.map(renderTxRowHtml).join('')}</div>
          </div>
        `;
      });
    }

    container.innerHTML = html;

    container.querySelectorAll('.tx-row[data-tx-id]').forEach((row) => {
      row.addEventListener('click', () => {
        const tx = state.transactions.find((t) => t.id === row.dataset.txId);
        if (tx) openTransactionModal(tx);
      });
    });

    document.getElementById('hist-reset-filters')?.addEventListener('click', () => {
      state.historyFilters = { search: '', type: 'all', category: 'all', method: 'all', scope: 'all', onlyCouldSave: false };
      renderHistory();
    });

    document.getElementById('hist-export-filtered')?.addEventListener('click', () => {
      exportTransactionsToExcel(filtered, `PocketLedger_Filtered_${todayISO()}.xlsx`);
      showToast('Filtered Excel file downloaded');
    });
  };

  document.getElementById('hist-search').addEventListener('input', (e) => {
    state.historyFilters.search = e.target.value;
    updateResults();
  });
  document.getElementById('hist-cat').addEventListener('change', (e) => {
    state.historyFilters.category = e.target.value;
    updateResults();
  });
  document.getElementById('hist-method').addEventListener('change', (e) => {
    state.historyFilters.method = e.target.value;
    updateResults();
  });
  els.main.querySelectorAll('.chip[data-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.historyFilters.scope = btn.dataset.scope;
      renderHistory();
    });
  });
  els.main.querySelectorAll('.chip[data-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.historyFilters.type = btn.dataset.type;
      renderHistory();
    });
  });
  document.getElementById('hist-toggle-cs')?.addEventListener('click', () => {
    state.historyFilters.onlyCouldSave = !state.historyFilters.onlyCouldSave;
    renderHistory();
  });

  updateResults();
}

// ============================================================
// ANALYTICS / CHARTS TAB (Monthly + Yearly Report)
// ============================================================

function renderAnalytics() {
  const modeSwitcher = `
    <div class="segmented">
      <button type="button" class="seg-btn ${state.chartsMode === 'month' ? 'active-brand' : ''}" id="charts-mode-month">Monthly</button>
      <button type="button" class="seg-btn ${state.chartsMode === 'year' ? 'active-brand' : ''}" id="charts-mode-year">Yearly Report (${escapeHtml(state.selectedMonth.slice(0, 4))})</button>
    </div>
  `;

  if (state.chartsMode === 'year') {
    renderYearlyAnalytics(modeSwitcher);
    return;
  }

  const monthTxs = getMonthTransactions();
  const totals = computeTotals(monthTxs);
  const daysInMonth = getDaysInMonth(state.selectedMonth);
  const isCurrent = state.selectedMonth === currentMonthKey();
  const elapsedDays = isCurrent ? Math.max(1, new Date().getDate()) : daysInMonth;
  const avgDaily = totals.expense / elapsedDays;
  const savingsRate = totals.income > 0 ? Math.round((totals.net / totals.income) * 100) : 0;

  const catBreakdown = groupByCategory(monthTxs, 'expense');
  const donutSegments = catBreakdown.map((c) => ({
    label: c.name,
    value: c.total,
    color: c.color,
    formatted: fmtMoney(c.total),
  }));

  // 6-month trend ending at selected month
  const sixMonths = [];
  for (let i = -5; i <= 0; i++) {
    const mk = shiftMonthKey(state.selectedMonth, i);
    const t = computeTotals(getMonthTransactions(mk));
    sixMonths.push({
      key: mk,
      label: formatMonthLabel(mk),
      shortLabel: formatShortMonth(mk),
      income: t.income,
      expense: t.expense,
      active: i === 0,
    });
  }

  // Daily spending array
  const dailyTotals = new Array(daysInMonth).fill(0);
  monthTxs
    .filter((t) => t.type === 'expense')
    .forEach((t) => {
      const day = Number(String(t.date).slice(8, 10));
      if (day >= 1 && day <= daysInMonth) dailyTotals[day - 1] += t.amount;
    });

  // Payment method breakdown
  const methodMap = {};
  monthTxs
    .filter((t) => t.type === 'expense')
    .forEach((t) => {
      const m = t.paymentMethod || 'Unspecified';
      if (!methodMap[m]) methodMap[m] = { name: m, total: 0, count: 0 };
      methodMap[m].total += t.amount;
      methodMap[m].count++;
    });
  const methods = Object.values(methodMap).sort((a, b) => b.total - a.total);

  els.main.innerHTML = `
    ${modeSwitcher}

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Avg / Day Spend</div>
        <div class="kpi-val tabular">${fmtMoney(avgDaily)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Could Save (${escapeHtml(formatShortMonth(state.selectedMonth))})</div>
        <div class="kpi-val tabular" style="color:var(--warning)">${fmtMoney(totals.couldSave)}</div>
      </div>
    </div>

    ${totals.income > 0 ? `
      <div class="card" style="padding:12px 14px;display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:13px;color:var(--text-muted)">Savings Rate</span>
        <span class="tabular" style="font-size:16px;font-weight:800;color:${totals.net >= 0 ? 'var(--income)' : 'var(--expense)'}">${savingsRate}%</span>
      </div>
    ` : ''}

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Spending by Category</h2>
        <span style="font-size:12px;color:var(--text-muted)">${catBreakdown.length} categories</span>
      </div>
      ${renderDonutChart(donutSegments, 'Expenses', fmtCompact(totals.expense))}
      <div class="breakdown-list">
        ${catBreakdown.map((c) => `
          <div class="breakdown-row" data-chart-cat="${escapeHtml(c.name)}">
            <div class="breakdown-top">
              <div class="breakdown-left">
                <span class="dot" style="background:${escapeHtml(c.color)};width:10px;height:10px;"></span>
                <span class="breakdown-name">${escapeHtml(c.name)}</span>
                <span style="font-size:11.5px;color:var(--text-subtle)">(${c.count})</span>
              </div>
              <div class="breakdown-right tabular">${fmtMoney(c.total)}<span class="breakdown-pct">${c.pct}%</span></div>
            </div>
            <div class="progress-track" style="height:6px;">
              <div class="progress-fill" style="width:${c.pct}%;background:${escapeHtml(c.color)}"></div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Daily Spending Trend</h2>
        <span style="font-size:12px;color:var(--text-muted)">${escapeHtml(formatShortMonth(state.selectedMonth))}</span>
      </div>
      ${renderDailyTrendChart(dailyTotals, daysInMonth, fmtCompact)}
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">6-Month Cashflow</h2>
      </div>
      ${renderCashflowBarChart(sixMonths, fmtCompact)}
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Payment Methods</h2>
      </div>
      ${methods.length ? `
        <div class="breakdown-list">
          ${methods.map((m) => {
            const pct = totals.expense > 0 ? Math.round((m.total / totals.expense) * 100) : 0;
            return `
              <div class="breakdown-row" data-chart-method="${escapeHtml(m.name)}">
                <div class="breakdown-top">
                  <div class="breakdown-left">
                    <span class="breakdown-name">${escapeHtml(m.name)}</span>
                    <span style="font-size:11.5px;color:var(--text-subtle)">(${m.count} tx)</span>
                  </div>
                  <div class="breakdown-right tabular">${fmtMoney(m.total)}<span class="breakdown-pct">${pct}%</span></div>
                </div>
                <div class="progress-track" style="height:6px;">
                  <div class="progress-fill" style="width:${pct}%;background:var(--brand)"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `<div class="chart-empty">No expense payment data for this month.</div>`}
    </div>
  `;

  document.getElementById('charts-mode-month').addEventListener('click', () => { state.chartsMode = 'month'; renderAnalytics(); });
  document.getElementById('charts-mode-year').addEventListener('click', () => { state.chartsMode = 'year'; renderAnalytics(); });

  els.main.querySelectorAll('[data-chart-cat], .donut-slice[data-category]').forEach((el) => {
    el.addEventListener('click', () => {
      const cat = el.dataset.chartCat || el.dataset.category;
      state.historyFilters = { ...state.historyFilters, scope: 'month', type: 'expense', category: cat, method: 'all', search: '', onlyCouldSave: false };
      state.tab = 'history';
      render();
    });
  });
  els.main.querySelectorAll('[data-chart-method]').forEach((el) => {
    el.addEventListener('click', () => {
      state.historyFilters = { ...state.historyFilters, scope: 'month', type: 'expense', category: 'all', method: el.dataset.chartMethod, search: '', onlyCouldSave: false };
      state.tab = 'history';
      render();
    });
  });
}

function renderYearlyAnalytics(modeSwitcher) {
  const year = state.selectedMonth.slice(0, 4);
  const yearTxs = getYearTransactions(year);
  const yearTotals = computeTotals(yearTxs);
  const csTarget = Number(state.settings?.yearlyCouldSaveTarget ?? 70000);
  const csPctOfTarget = csTarget > 0 ? Math.round((yearTotals.couldSave / csTarget) * 100) : 0;

  // Build Jan..Dec table
  const months = [];
  for (let m = 1; m <= 12; m++) {
    const mk = `${year}-${String(m).padStart(2, '0')}`;
    const t = computeTotals(getMonthTransactions(mk));
    months.push({
      key: mk,
      label: new Date(Number(year), m - 1, 1).toLocaleDateString('en-US', { month: 'long' }),
      shortLabel: new Date(Number(year), m - 1, 1).toLocaleDateString('en-US', { month: 'short' }),
      expense: t.expense,
      couldSave: t.couldSave,
      income: t.income,
    });
  }

  // Category-wise yearly totals (ALL categories, fixing Excel partial SUM bug!)
  const catMap = {};
  yearTxs.filter((t) => t.type === 'expense').forEach((t) => {
    if (!catMap[t.category]) catMap[t.category] = { name: t.category, total: 0, couldSave: 0, count: 0 };
    catMap[t.category].total += t.amount;
    catMap[t.category].couldSave += Number(t.couldSave) || 0;
    catMap[t.category].count++;
  });
  const useCouldSave = state.yearlyDonutType === 'couldSave';
  const catList = Object.values(catMap)
    .map((c) => {
      const meta = getCategoryMeta(c.name, 'expense');
      const val = useCouldSave ? c.couldSave : c.total;
      return { ...c, color: meta.color, icon: meta.icon, val };
    })
    .filter((c) => (useCouldSave ? c.couldSave > 0 : c.total > 0))
    .sort((a, b) => b.val - a.val);

  const donutDenom = useCouldSave ? yearTotals.couldSave : yearTotals.expense;
  const donutSegments = catList.map((c) => ({
    label: c.name,
    value: c.val,
    color: c.color,
    formatted: fmtMoney(c.val),
  }));

  els.main.innerHTML = `
    ${modeSwitcher}

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">FY ${escapeHtml(year)} Expenses</div>
        <div class="kpi-val tabular" style="color:var(--expense)">${fmtMoney(yearTotals.expense)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">FY ${escapeHtml(year)} Could Save</div>
        <div class="kpi-val tabular" style="color:var(--warning)">${fmtMoney(yearTotals.couldSave)}</div>
      </div>
    </div>

    ${csTarget > 0 ? `
      <div class="card">
        <div class="card-header" style="margin-bottom:7px;">
          <h2 class="card-title">Yearly Wastage Target</h2>
          <span class="budget-status-pill tabular ${csPctOfTarget >= 100 ? 'pill-over' : csPctOfTarget >= 75 ? 'pill-warn' : 'pill-ok'}">${csPctOfTarget}%</span>
        </div>
        <div class="progress-track" style="height:10px;">
          <div class="progress-fill" style="width:${Math.min(csPctOfTarget, 100)}%;background:${csPctOfTarget >= 100 ? 'var(--expense)' : 'var(--warning)'}"></div>
        </div>
        <div class="budget-summary-meta tabular">
          <span>Target: &lt; ${fmtMoney(csTarget)}</span>
          <span>${yearTotals.couldSave > csTarget ? `Over by ${fmtMoney(yearTotals.couldSave - csTarget)}` : `${fmtMoney(csTarget - yearTotals.couldSave)} below limit`}</span>
        </div>
      </div>
    ` : ''}

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Expenses &amp; Could Save (${escapeHtml(year)})</h2>
      </div>
      ${renderExpensesVsCouldSaveChart(months, fmtCompact)}
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Yearly Categories (${catList.length})</h2>
        <div class="mini-toggle">
          <button type="button" class="pill-btn ${!useCouldSave ? 'active' : ''}" id="yr-donut-exp">Total</button>
          <button type="button" class="pill-btn ${useCouldSave ? 'active' : ''}" id="yr-donut-cs">Could Save</button>
        </div>
      </div>
      ${renderDonutChart(donutSegments, useCouldSave ? 'Could Save' : 'FY Total', fmtCompact(donutDenom))}
      <div class="breakdown-list">
        ${catList.map((c) => {
          const pct = donutDenom > 0 ? Math.round((c.val / donutDenom) * 100) : 0;
          return `
            <div class="breakdown-row" data-yr-cat="${escapeHtml(c.name)}">
              <div class="breakdown-top">
                <div class="breakdown-left">
                  <span class="dot" style="background:${escapeHtml(c.color)};width:10px;height:10px;"></span>
                  <span class="breakdown-name">${escapeHtml(c.name)}</span>
                  <span style="font-size:11.5px;color:var(--text-subtle)">(${c.count})</span>
                </div>
                <div class="breakdown-right tabular">${fmtMoney(c.val)}<span class="breakdown-pct">${pct}%</span></div>
              </div>
              <div class="progress-track" style="height:6px;">
                <div class="progress-fill" style="width:${pct}%;background:${escapeHtml(c.color)}"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Monthly Report (${escapeHtml(year)})</h2>
      </div>
      <div class="preview-table-wrap" style="max-height:none;">
        <table class="preview-table tabular">
          <thead>
            <tr>
              <th>Month</th>
              <th style="text-align:right;">Expenses</th>
              <th style="text-align:right;">Could Save</th>
            </tr>
          </thead>
          <tbody>
            ${months.map((m) => `
              <tr data-jump-month="${m.key}" style="cursor:pointer;">
                <td><strong>${escapeHtml(m.label)}</strong></td>
                <td style="text-align:right;">${fmtMoney(m.expense)}</td>
                <td style="text-align:right;color:${m.couldSave > 0 ? 'var(--warning)' : 'var(--text-subtle)'};">${fmtMoney(m.couldSave)}</td>
              </tr>
            `).join('')}
            <tr style="background:var(--surface-muted);font-weight:800;">
              <td>FY ${escapeHtml(year)}</td>
              <td style="text-align:right;">${fmtMoney(yearTotals.expense)}</td>
              <td style="text-align:right;color:var(--warning);">${fmtMoney(yearTotals.couldSave)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('charts-mode-month').addEventListener('click', () => { state.chartsMode = 'month'; renderAnalytics(); });
  document.getElementById('charts-mode-year').addEventListener('click', () => { state.chartsMode = 'year'; renderAnalytics(); });
  document.getElementById('yr-donut-exp').addEventListener('click', () => { state.yearlyDonutType = 'expense'; renderAnalytics(); });
  document.getElementById('yr-donut-cs').addEventListener('click', () => { state.yearlyDonutType = 'couldSave'; renderAnalytics(); });

  els.main.querySelectorAll('[data-jump-month]').forEach((row) => {
    row.addEventListener('click', () => {
      state.selectedMonth = row.dataset.jumpMonth;
      state.chartsMode = 'month';
      render();
    });
  });

  els.main.querySelectorAll('[data-yr-cat], .donut-slice[data-category]').forEach((el) => {
    el.addEventListener('click', () => {
      const cat = el.dataset.yrCat || el.dataset.category;
      state.historyFilters = { ...state.historyFilters, scope: 'all', type: 'expense', category: cat, method: 'all', search: '', onlyCouldSave: useCouldSave };
      state.tab = 'history';
      render();
    });
  });
}

// ============================================================
// BUDGETS TAB
// ============================================================

function renderBudgets() {
  const monthTxs = getMonthTransactions();
  const totals = computeTotals(monthTxs);
  const spentByCat = {};
  monthTxs.filter((t) => t.type === 'expense').forEach((t) => {
    spentByCat[t.category] = (spentByCat[t.category] || 0) + t.amount;
  });

  const overallBudget = Number(state.settings?.overallMonthlyBudget || 0);
  const overallPct = overallBudget > 0 ? Math.round((totals.expense / overallBudget) * 100) : 0;
  const overallClass = overallPct >= 100 ? 'progress-over' : overallPct >= 75 ? 'progress-warn' : 'progress-ok';
  const daysInMonth = getDaysInMonth(state.selectedMonth);
  const todayDay = state.selectedMonth === currentMonthKey() ? new Date().getDate() : 1;
  const remainingDays = Math.max(1, daysInMonth - todayDay + 1);
  const safePerDay = overallBudget > 0 ? Math.max(0, overallBudget - totals.expense) / remainingDays : 0;

  const selectedYear = state.selectedMonth.slice(0, 4);
  const yearTotals = computeTotals(getYearTransactions(selectedYear));
  const csTarget = Number(state.settings?.yearlyCouldSaveTarget ?? 70000);
  const csPct = csTarget > 0 ? Math.round((yearTotals.couldSave / csTarget) * 100) : 0;

  const categories = state.settings?.expenseCategories || [];
  const totalCatBudgets = Object.values(state.budgets).reduce((s, v) => s + (Number(v) || 0), 0);

  els.main.innerHTML = `
    <div class="card could-save-card">
      <div class="card-header">
        <h2 class="card-title">Yearly "Could Save" Limit (${escapeHtml(selectedYear)})</h2>
        <button class="btn btn-secondary btn-sm" id="btn-edit-cs-target">${csTarget > 0 ? 'Edit' : 'Set Limit'}</button>
      </div>
      ${csTarget > 0 ? `
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;">
          <span class="tabular" style="font-size:24px;font-weight:800;color:var(--warning)">${fmtMoney(yearTotals.couldSave)}</span>
          <span class="tabular" style="font-size:13px;color:var(--text-muted)">of ${fmtMoney(csTarget)} (${csPct}%)</span>
        </div>
        <div class="progress-track" style="height:11px;">
          <div class="progress-fill" style="width:${Math.min(csPct, 100)}%;background:${csPct >= 100 ? 'var(--expense)' : 'var(--warning)'}"></div>
        </div>
        <div class="budget-summary-meta tabular">
          <span>Target: limit wastage &lt; ${fmtMoney(csTarget)}</span>
          <span>${yearTotals.couldSave > csTarget ? `Over ${fmtMoney(yearTotals.couldSave - csTarget)}` : `${fmtMoney(csTarget - yearTotals.couldSave)} left`}</span>
        </div>
      ` : `<p class="settings-desc" style="margin:0;">Track avoidable spending against an annual cap (e.g. ₹70,000).</p>`}
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Overall Monthly Budget</h2>
        <button class="btn btn-secondary btn-sm" id="btn-edit-overall-budget">${overallBudget > 0 ? 'Edit' : 'Set Limit'}</button>
      </div>
      ${overallBudget > 0 ? `
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;">
          <span class="tabular" style="font-size:24px;font-weight:800;">${fmtMoney(totals.expense)}</span>
          <span class="tabular" style="font-size:13px;color:var(--text-muted)">of ${fmtMoney(overallBudget)} (${overallPct}%)</span>
        </div>
        <div class="progress-track" style="height:11px;">
          <div class="progress-fill ${overallClass}" style="width:${Math.min(overallPct, 100)}%"></div>
        </div>
        <div class="budget-summary-meta tabular">
          <span>${totals.expense > overallBudget ? `Over by ${fmtMoney(totals.expense - overallBudget)}` : `${fmtMoney(overallBudget - totals.expense)} remaining`}</span>
          <span>Safe / day: <strong>${fmtMoney(safePerDay)}</strong></span>
        </div>
      ` : `
        <p class="settings-desc" style="margin:0;">Set an overall monthly spending cap to track your daily safe spend and get warned before overspending.</p>
      `}
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Category Limits</h2>
        <span style="font-size:12px;color:var(--text-muted)" class="tabular">Total: ${fmtMoney(totalCatBudgets)}</span>
      </div>
      <div>
        ${categories.map((cat) => {
          const limit = Number(state.budgets[cat.name] || 0);
          const spent = spentByCat[cat.name] || 0;
          const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
          const barClass = pct >= 100 ? 'progress-over' : pct >= 75 ? 'progress-warn' : 'progress-ok';
          const pillClass = pct >= 100 ? 'pill-over' : pct >= 75 ? 'pill-warn' : 'pill-ok';
          return `
            <div class="budget-row" data-budget-cat="${escapeHtml(cat.name)}">
              <div class="budget-row-top">
                <div class="budget-row-left">
                  <span class="cat-badge cat-badge-sm" style="background:${escapeHtml(cat.color)}">${svgIcon(cat.icon, 16)}</span>
                  <div>
                    <div class="settings-title">${escapeHtml(cat.name)}</div>
                    <div class="settings-desc tabular">Spent ${fmtMoney(spent)}${limit > 0 ? ` / ${fmtMoney(limit)}` : ''}</div>
                  </div>
                </div>
                ${limit > 0
                  ? `<span class="budget-status-pill tabular ${pillClass}">${pct}%</span>`
                  : `<span class="link-btn" style="padding:2px 6px;">+ Set</span>`
                }
              </div>
              ${limit > 0 ? `
                <div class="progress-track" style="height:7px;">
                  <div class="progress-fill ${barClass}" style="width:${Math.min(pct, 100)}%"></div>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  document.getElementById('btn-edit-cs-target').addEventListener('click', () => {
    openBudgetModal('__COULD_SAVE__', 'Yearly "Could Save" Limit', csTarget);
  });

  document.getElementById('btn-edit-overall-budget').addEventListener('click', () => {
    openBudgetModal('__OVERALL__', 'Overall Monthly Budget', overallBudget);
  });

  els.main.querySelectorAll('.budget-row[data-budget-cat]').forEach((row) => {
    row.addEventListener('click', () => {
      const cat = row.dataset.budgetCat;
      openBudgetModal(cat, `${cat} Budget`, Number(state.budgets[cat] || 0));
    });
  });
}

// ============================================================
// SETTINGS / DATA TAB
// ============================================================

function renderSettings() {
  const s = state.settings;
  const curOptions = CURRENCIES.map((c) => `<option value="${c.code}" ${s.currency === c.code ? 'selected' : ''}>${escapeHtml(c.label)}</option>`).join('');

  els.main.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Excel & CSV Sync</h2>
      </div>
      <p class="settings-desc" style="margin:0 0 12px;">Import your existing spreadsheet with smart column mapping, or export your full log back to Excel anytime.</p>
      <div class="btn-stack">
        <button class="btn btn-primary" id="set-import-excel">${svgIcon('upload', 18)} Import Excel / CSV (.xlsx, .xls, .csv)</button>
        <div class="btn-grid-2">
          <button class="btn btn-secondary" id="set-export-excel">${svgIcon('download', 17)} Export .xlsx</button>
          <button class="btn btn-secondary" id="set-export-csv">${svgIcon('sheet', 17)} Export .csv</button>
        </div>
        <button class="btn btn-ghost btn-sm" id="set-download-template">${svgIcon('download', 15)} Download Sample Excel Template</button>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Preferences</h2>
      </div>
      <div class="settings-group">
        <div class="settings-row">
          <div>
            <div class="settings-title">Currency</div>
            <div class="settings-desc">Display symbol & number format</div>
          </div>
          <select id="set-currency" class="select" style="width:auto;max-width:170px;">${curOptions}</select>
        </div>
        <div class="settings-row">
          <div>
            <div class="settings-title">Appearance</div>
            <div class="settings-desc">Light, Dark, or follow system</div>
          </div>
          <select id="set-theme" class="select" style="width:auto;">
            <option value="auto" ${s.theme === 'auto' ? 'selected' : ''}>Auto</option>
            <option value="light" ${s.theme === 'light' ? 'selected' : ''}>Light</option>
            <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>Dark</option>
          </select>
        </div>
        <div class="settings-row">
          <div>
            <div class="settings-title">Excel Date Format</div>
            <div class="settings-desc">For ambiguous dates like 04/05/2026</div>
          </div>
          <select id="set-date-order" class="select" style="width:auto;">
            <option value="DMY" ${s.dateFormatOrder !== 'MDY' ? 'selected' : ''}>DD/MM/YYYY</option>
            <option value="MDY" ${s.dateFormatOrder === 'MDY' ? 'selected' : ''}>MM/DD/YYYY</option>
          </select>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Categories & Payment Methods</h2>
      </div>
      <div class="settings-group">
        <div class="settings-row">
          <div>
            <div class="settings-title">Expense Categories</div>
            <div class="settings-desc">${s.expenseCategories.length} categories</div>
          </div>
          <button class="btn btn-secondary btn-sm" id="set-manage-exp-cats">Manage</button>
        </div>
        <div class="settings-row">
          <div>
            <div class="settings-title">Income Categories</div>
            <div class="settings-desc">${s.incomeCategories.length} categories</div>
          </div>
          <button class="btn btn-secondary btn-sm" id="set-manage-inc-cats">Manage</button>
        </div>
        <div class="settings-row">
          <div>
            <div class="settings-title">Payment Methods</div>
            <div class="settings-desc">${s.paymentMethods.length} methods (UPI, Cash, Card…)</div>
          </div>
          <button class="btn btn-secondary btn-sm" id="set-manage-methods">Manage</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Backup & Privacy</h2>
      </div>
      <p class="settings-desc" style="margin:0 0 12px;">All data stays 100% locally on your phone (IndexedDB). No account, no servers, works offline.</p>
      <div class="btn-grid-2" style="margin-bottom:8px;">
        <button class="btn btn-secondary btn-sm" id="set-backup-json">${svgIcon('download', 15)} Backup JSON</button>
        <button class="btn btn-secondary btn-sm" id="set-restore-json">${svgIcon('upload', 15)} Restore JSON</button>
      </div>
      <div class="btn-grid-2">
        <button class="btn btn-secondary btn-sm" id="set-load-demo">Load Sample Data</button>
        <button class="btn btn-danger btn-sm" id="set-clear-all">${svgIcon('trash', 15)} Clear All Data</button>
      </div>
    </div>

    <div class="card" style="background:var(--brand-soft);border-color:transparent;">
      <div style="display:flex;gap:10px;align-items:flex-start;">
        <span style="color:var(--brand-text);margin-top:2px;">${svgIcon('smartphone', 20)}</span>
        <div style="font-size:13px;">
          <strong style="color:var(--text);">Install on Android</strong>
          <p style="margin:4px 0 0;color:var(--text-muted);">Open this app in Chrome on your phone (over HTTPS), tap the <strong>⋮ menu</strong>, and choose <strong>Add to Home screen / Install app</strong>. It launches fullscreen and works offline.</p>
        </div>
      </div>
    </div>
  `;

  document.getElementById('set-import-excel').addEventListener('click', () => { els.excelInput.value = ''; els.excelInput.click(); });
  document.getElementById('set-export-excel').addEventListener('click', handleExportExcel);
  document.getElementById('set-export-csv').addEventListener('click', () => {
    if (!state.transactions.length) return showToast('Nothing to export yet.');
    exportTransactionsToCSV(state.transactions);
    showToast('CSV file downloaded');
  });
  document.getElementById('set-download-template').addEventListener('click', () => {
    downloadSampleTemplate();
    showToast('Sample Excel template downloaded');
  });

  document.getElementById('set-currency').addEventListener('change', async (e) => {
    state.settings.currency = e.target.value;
    await saveSetting('currency', e.target.value);
    showToast('Currency updated');
    render();
  });
  document.getElementById('set-theme').addEventListener('change', async (e) => {
    state.settings.theme = e.target.value;
    await saveSetting('theme', e.target.value);
    applyTheme(e.target.value);
  });
  document.getElementById('set-date-order').addEventListener('change', async (e) => {
    state.settings.dateFormatOrder = e.target.value;
    await saveSetting('dateFormatOrder', e.target.value);
    showToast('Excel date format updated');
  });

  document.getElementById('set-manage-exp-cats').addEventListener('click', () => openManageCategoriesModal('expense'));
  document.getElementById('set-manage-inc-cats').addEventListener('click', () => openManageCategoriesModal('income'));
  document.getElementById('set-manage-methods').addEventListener('click', openManageMethodsModal);

  document.getElementById('set-backup-json').addEventListener('click', async () => {
    const data = await exportFullBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `PocketLedger_Backup_${todayISO()}.json`);
    showToast('Backup JSON saved');
  });
  document.getElementById('set-restore-json').addEventListener('click', () => {
    els.backupInput.value = '';
    els.backupInput.click();
  });
  document.getElementById('set-load-demo').addEventListener('click', loadDemoData);
  document.getElementById('set-clear-all').addEventListener('click', openClearConfirmModal);
}

// ============================================================
// Modals
// ============================================================

function openModal(html) {
  els.modalRoot.innerHTML = `<div class="modal-sheet">${html}</div>`;
  els.modalRoot.classList.remove('hidden');
  els.modalRoot.querySelector('[data-close-modal]')?.addEventListener('click', closeModal);
}

function closeModal() {
  els.modalRoot.classList.add('hidden');
  els.modalRoot.innerHTML = '';
}

function openTransactionModal(existing = null, defaultType = 'expense') {
  const isEdit = Boolean(existing);
  let txType = existing ? existing.type : defaultType;
  let selectedCat = existing ? existing.category : (
    txType === 'income'
      ? (state.settings.incomeCategories[0]?.name || 'Salary')
      : (state.settings.expenseCategories[0]?.name || 'Food & Dining')
  );
  let selectedMethod = existing ? existing.paymentMethod : (state.settings.paymentMethods[0] || 'UPI');
  const cur = getCurrency();

  const renderSheet = () => {
    const cats = txType === 'income' ? state.settings.incomeCategories : state.settings.expenseCategories;
    if (!cats.some((c) => c.name === selectedCat)) {
      selectedCat = cats[0]?.name || (txType === 'income' ? 'Other Income' : 'Other');
    }
    const methods = state.settings.paymentMethods || [];

    const amountVal = document.getElementById('tx-amount')?.value ?? (existing ? String(existing.amount) : '');
    const couldSaveVal = document.getElementById('tx-could-save')?.value ?? (existing && existing.couldSave > 0 ? String(existing.couldSave) : '');
    const dateVal = document.getElementById('tx-date')?.value ?? (existing ? existing.date : todayISO());
    const noteVal = document.getElementById('tx-note')?.value ?? (existing ? existing.note : '');

    openModal(`
      <div class="sheet-handle"></div>
      <div class="sheet-header">
        <h2 class="sheet-title">${isEdit ? 'Edit Entry' : 'Add Entry'}</h2>
        <button class="icon-btn icon-btn-sm" data-close-modal aria-label="Close">${svgIcon('x', 18)}</button>
      </div>
      <div class="sheet-body">
        <div class="segmented">
          <button type="button" class="seg-btn ${txType === 'expense' ? 'active-expense' : ''}" data-tx-type="expense">Expense</button>
          <button type="button" class="seg-btn ${txType === 'income' ? 'active-income' : ''}" data-tx-type="income">Income</button>
        </div>

        <div class="amount-input-wrap">
          <span class="amount-currency">${escapeHtml(cur.symbol)}</span>
          <input id="tx-amount" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0" class="amount-input" value="${escapeHtml(amountVal)}" />
        </div>

        <div class="quick-amounts">
          ${[50, 100, 250, 500, 1000].map((v) => `<button type="button" class="pill-btn" data-add-amt="${v}">+${v}</button>`).join('')}
        </div>

        ${txType === 'expense' ? `
          <div class="field">
            <label class="field-label" for="tx-could-save" style="display:flex;justify-content:space-between;">
              <span>Could Save / Avoidable (optional)</span>
              <span style="color:var(--warning);font-weight:700;">Wastage Tracker</span>
            </label>
            <div style="display:flex;gap:6px;align-items:center;">
              <input id="tx-could-save" type="number" inputmode="decimal" step="0.01" min="0" class="input tabular" placeholder="0" value="${escapeHtml(couldSaveVal)}" style="flex:1;" />
              <button type="button" class="pill-btn" data-cs-pct="0">0</button>
              <button type="button" class="pill-btn" data-cs-pct="0.5">50%</button>
              <button type="button" class="pill-btn" data-cs-pct="1">All</button>
            </div>
          </div>
        ` : ''}

        <div class="field">
          <label class="field-label">Category</label>
          <div class="cat-grid">
            ${cats.map((c) => `
              <button type="button" class="cat-tile ${selectedCat === c.name ? 'selected' : ''}" data-pick-cat="${escapeHtml(c.name)}">
                <span class="cat-badge cat-badge-sm" style="background:${escapeHtml(c.color)}">${svgIcon(c.icon, 16)}</span>
                <span>${escapeHtml(c.name)}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="field">
          <label class="field-label">Payment Method</label>
          <div class="filter-bar" style="flex-wrap:wrap;">
            ${methods.map((m) => `<button type="button" class="pill-btn ${selectedMethod === m ? 'active' : ''}" data-pick-method="${escapeHtml(m)}">${escapeHtml(m)}</button>`).join('')}
          </div>
        </div>

        <div class="field">
          <label class="field-label" for="tx-date">Date</label>
          <div style="display:flex;gap:6px;align-items:center;">
            <input id="tx-date" type="date" class="input" value="${escapeHtml(dateVal)}" />
            <button type="button" class="pill-btn" id="btn-date-today" style="padding:10px 10px;">Today</button>
            <button type="button" class="pill-btn" id="btn-date-yest" style="padding:10px 10px;">Yest</button>
          </div>
        </div>

        <div class="field">
          <label class="field-label" for="tx-note">Note (optional)</label>
          <input id="tx-note" type="text" class="input" placeholder="e.g. Lunch, Uber, Monthly rent..." value="${escapeHtml(noteVal)}" />
        </div>
      </div>
      <div class="sheet-footer">
        ${isEdit ? `<button type="button" class="btn btn-danger" id="btn-delete-tx" aria-label="Delete">${svgIcon('trash', 18)}</button>` : ''}
        ${!isEdit ? `<button type="button" class="btn btn-secondary" id="btn-save-more" style="flex:0.8;">Save &amp; +1</button>` : ''}
        <button type="button" class="btn btn-primary" id="btn-save-tx" style="flex:1.2;">${isEdit ? 'Update' : 'Save'}</button>
      </div>
    `);

    const sheet = els.modalRoot;
    sheet.querySelectorAll('[data-tx-type]').forEach((b) => {
      b.addEventListener('click', () => {
        txType = b.dataset.txType;
        renderSheet();
      });
    });
    sheet.querySelectorAll('[data-pick-cat]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedCat = b.dataset.pickCat;
        sheet.querySelectorAll('[data-pick-cat]').forEach((x) => x.classList.toggle('selected', x === b));
      });
    });
    sheet.querySelectorAll('[data-pick-method]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedMethod = b.dataset.pickMethod;
        sheet.querySelectorAll('[data-pick-method]').forEach((x) => x.classList.toggle('active', x === b));
      });
    });
    sheet.querySelectorAll('[data-add-amt]').forEach((b) => {
      b.addEventListener('click', () => {
        const input = document.getElementById('tx-amount');
        const curVal = parseFloat(input.value) || 0;
        input.value = String(curVal + Number(b.dataset.addAmt));
      });
    });
    sheet.querySelectorAll('[data-cs-pct]').forEach((b) => {
      b.addEventListener('click', () => {
        const amt = parseFloat(document.getElementById('tx-amount').value) || 0;
        const pct = Number(b.dataset.csPct);
        const csInput = document.getElementById('tx-could-save');
        if (csInput) csInput.value = pct === 0 ? '' : String(Math.round(amt * pct * 100) / 100);
      });
    });
    document.getElementById('btn-date-today').addEventListener('click', () => {
      document.getElementById('tx-date').value = todayISO();
    });
    document.getElementById('btn-date-yest').addEventListener('click', () => {
      document.getElementById('tx-date').value = offsetDateISO(-1);
    });

    const handleSave = async (keepOpen = false) => {
      const amt = parseFloat(document.getElementById('tx-amount').value);
      const csVal = txType === 'expense' ? Math.max(0, parseFloat(document.getElementById('tx-could-save')?.value) || 0) : 0;
      const date = document.getElementById('tx-date').value;
      const note = document.getElementById('tx-note').value.trim();
      if (!amt || amt <= 0) {
        showToast('Enter an amount greater than 0');
        document.getElementById('tx-amount').focus();
        return;
      }
      if (!date) {
        showToast('Please select a date');
        return;
      }

      await saveTransaction({
        id: existing?.id,
        createdAt: existing?.createdAt,
        type: txType,
        amount: amt,
        couldSave: csVal,
        date,
        category: selectedCat,
        paymentMethod: selectedMethod,
        note,
      });

      state.transactions = await getAllTransactions();
      state.selectedMonth = getMonthKey(date);
      showToast(isEdit ? 'Entry updated' : 'Entry saved');
      if (keepOpen) {
        document.getElementById('tx-amount').value = '';
        if (document.getElementById('tx-could-save')) document.getElementById('tx-could-save').value = '';
        document.getElementById('tx-note').value = '';
        document.getElementById('tx-amount').focus();
        render();
      } else {
        closeModal();
        render();
      }
    };

    document.getElementById('btn-save-tx').addEventListener('click', () => handleSave(false));
    document.getElementById('btn-save-more')?.addEventListener('click', () => handleSave(true));
    document.getElementById('btn-delete-tx')?.addEventListener('click', async () => {
      await deleteTransaction(existing.id);
      state.transactions = await getAllTransactions();
      closeModal();
      render();
      showToast('Entry deleted');
    });
  };

  renderSheet();
  setTimeout(() => {
    if (!isEdit) document.getElementById('tx-amount')?.focus();
  }, 120);
}

function openBudgetModal(key, title, currentLimit) {
  const cur = getCurrency();
  openModal(`
    <div class="sheet-handle"></div>
    <div class="sheet-header">
      <h2 class="sheet-title">${escapeHtml(title)}</h2>
      <button class="icon-btn icon-btn-sm" data-close-modal aria-label="Close">${svgIcon('x', 18)}</button>
    </div>
    <div class="sheet-body">
      <p class="settings-desc" style="margin:0;">Set a monthly spending limit (leave 0 to remove the limit).</p>
      <div class="amount-input-wrap">
        <span class="amount-currency">${escapeHtml(cur.symbol)}</span>
        <input id="budget-limit-input" type="number" inputmode="decimal" min="0" step="1" class="amount-input" value="${currentLimit > 0 ? currentLimit : ''}" placeholder="0" />
      </div>
    </div>
    <div class="sheet-footer">
      ${currentLimit > 0 ? `<button type="button" class="btn btn-danger" id="btn-remove-budget">Remove</button>` : ''}
      <button type="button" class="btn btn-primary" id="btn-save-budget" style="flex:1;">Save Limit</button>
    </div>
  `);

  setTimeout(() => document.getElementById('budget-limit-input')?.focus(), 100);

  document.getElementById('btn-save-budget').addEventListener('click', async () => {
    const val = Math.max(0, parseFloat(document.getElementById('budget-limit-input').value) || 0);
    if (key === '__OVERALL__') {
      state.settings.overallMonthlyBudget = val;
      await saveSetting('overallMonthlyBudget', val);
    } else if (key === '__COULD_SAVE__') {
      state.settings.yearlyCouldSaveTarget = val;
      await saveSetting('yearlyCouldSaveTarget', val);
    } else {
      await setBudget(key, val);
      state.budgets = await getAllBudgets();
    }
    closeModal();
    render();
    showToast(val > 0 ? 'Limit saved' : 'Limit removed');
  });

  document.getElementById('btn-remove-budget')?.addEventListener('click', async () => {
    if (key === '__OVERALL__') {
      state.settings.overallMonthlyBudget = 0;
      await saveSetting('overallMonthlyBudget', 0);
    } else if (key === '__COULD_SAVE__') {
      state.settings.yearlyCouldSaveTarget = 0;
      await saveSetting('yearlyCouldSaveTarget', 0);
    } else {
      await setBudget(key, 0);
      state.budgets = await getAllBudgets();
    }
    closeModal();
    render();
    showToast('Limit removed');
  });
}

function openManageCategoriesModal(type) {
  const key = type === 'income' ? 'incomeCategories' : 'expenseCategories';
  let chosenColor = CATEGORY_COLORS[0];

  const renderList = () => {
    const list = state.settings[key] || [];
    openModal(`
      <div class="sheet-handle"></div>
      <div class="sheet-header">
        <h2 class="sheet-title">${type === 'income' ? 'Income' : 'Expense'} Categories</h2>
        <button class="icon-btn icon-btn-sm" data-close-modal aria-label="Close">${svgIcon('x', 18)}</button>
      </div>
      <div class="sheet-body">
        <div class="tag-list">
          ${list.map((c, idx) => `
            <span class="tag-item">
              <span class="dot" style="background:${escapeHtml(c.color)};margin-right:0;"></span>
              <span>${escapeHtml(c.name)}</span>
              ${list.length > 1 ? `<button type="button" class="tag-remove" data-del-cat="${idx}" aria-label="Remove">${svgIcon('x', 14)}</button>` : ''}
            </span>
          `).join('')}
        </div>
        <div class="field" style="margin-top:6px;">
          <label class="field-label">Add New Category</label>
          <input id="new-cat-name" type="text" class="input" placeholder="e.g. Pets, Gym, Subscriptions..." />
        </div>
        <div class="swatch-row">
          ${CATEGORY_COLORS.map((color) => `<button type="button" class="swatch ${chosenColor === color ? 'selected' : ''}" data-pick-color="${color}" style="background:${color}" aria-label="Color ${color}"></button>`).join('')}
        </div>
      </div>
      <div class="sheet-footer">
        <button type="button" class="btn btn-primary" id="btn-add-cat" style="flex:1;">Add Category</button>
      </div>
    `);

    els.modalRoot.querySelectorAll('[data-pick-color]').forEach((sw) => {
      sw.addEventListener('click', () => {
        chosenColor = sw.dataset.pickColor;
        els.modalRoot.querySelectorAll('[data-pick-color]').forEach((x) => x.classList.toggle('selected', x === sw));
      });
    });

    els.modalRoot.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.delCat);
        const updated = [...state.settings[key]];
        updated.splice(idx, 1);
        state.settings[key] = updated;
        await saveSetting(key, updated);
        renderList();
      });
    });

    document.getElementById('btn-add-cat').addEventListener('click', async () => {
      const name = document.getElementById('new-cat-name').value.trim();
      if (!name) return showToast('Enter a category name');
      if (state.settings[key].some((c) => c.name.toLowerCase() === name.toLowerCase())) {
        return showToast('Category already exists');
      }
      const updated = [
        ...state.settings[key],
        { id: `custom_${Date.now()}`, name, color: chosenColor, icon: type === 'income' ? 'wallet' : 'tag' },
      ];
      state.settings[key] = updated;
      await saveSetting(key, updated);
      showToast(`Added "${name}"`);
      renderList();
    });
  };

  renderList();
}

function openManageMethodsModal() {
  const renderList = () => {
    const list = state.settings.paymentMethods || [];
    openModal(`
      <div class="sheet-handle"></div>
      <div class="sheet-header">
        <h2 class="sheet-title">Payment Methods</h2>
        <button class="icon-btn icon-btn-sm" data-close-modal aria-label="Close">${svgIcon('x', 18)}</button>
      </div>
      <div class="sheet-body">
        <div class="tag-list">
          ${list.map((m, idx) => `
            <span class="tag-item">
              <span>${escapeHtml(m)}</span>
              ${list.length > 1 ? `<button type="button" class="tag-remove" data-del-method="${idx}" aria-label="Remove">${svgIcon('x', 14)}</button>` : ''}
            </span>
          `).join('')}
        </div>
        <div class="field" style="margin-top:6px;">
          <label class="field-label">Add New Method</label>
          <input id="new-method-name" type="text" class="input" placeholder="e.g. GPay, PhonePe, HDFC Card..." />
        </div>
      </div>
      <div class="sheet-footer">
        <button type="button" class="btn btn-primary" id="btn-add-method" style="flex:1;">Add Method</button>
      </div>
    `);

    els.modalRoot.querySelectorAll('[data-del-method]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.delMethod);
        const updated = [...state.settings.paymentMethods];
        updated.splice(idx, 1);
        state.settings.paymentMethods = updated;
        await saveSetting('paymentMethods', updated);
        renderList();
      });
    });

    document.getElementById('btn-add-method').addEventListener('click', async () => {
      const name = document.getElementById('new-method-name').value.trim();
      if (!name) return showToast('Enter a method name');
      if (state.settings.paymentMethods.some((m) => m.toLowerCase() === name.toLowerCase())) {
        return showToast('Method already exists');
      }
      const updated = [...state.settings.paymentMethods, name];
      state.settings.paymentMethods = updated;
      await saveSetting('paymentMethods', updated);
      showToast(`Added "${name}"`);
      renderList();
    });
  };
  renderList();
}

function openClearConfirmModal() {
  openModal(`
    <div class="sheet-handle"></div>
    <div class="sheet-header">
      <h2 class="sheet-title">Clear All Data?</h2>
      <button class="icon-btn icon-btn-sm" data-close-modal aria-label="Close">${svgIcon('x', 18)}</button>
    </div>
    <div class="sheet-body">
      <p style="margin:0;color:var(--text-muted);">This permanently deletes all ${state.transactions.length} transactions and budget limits from this device. Export to Excel first if you want a backup.</p>
    </div>
    <div class="sheet-footer">
      <button type="button" class="btn btn-secondary" data-close-modal style="flex:1;">Cancel</button>
      <button type="button" class="btn btn-danger" id="btn-confirm-clear" style="flex:1;">Delete Everything</button>
    </div>
  `);
  document.getElementById('btn-confirm-clear').addEventListener('click', async () => {
    await clearAllTransactions();
    await clearAllBudgets();
    state.settings.overallMonthlyBudget = 0;
    await saveSetting('overallMonthlyBudget', 0);
    state.transactions = [];
    state.budgets = {};
    closeModal();
    render();
    showToast('All data cleared');
  });
}

// ============================================================
// Excel / CSV Import Wizard
// ============================================================

async function handleExcelFileSelected(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const workbook = await readWorkbook(file);
    if (!workbook.SheetNames.length) {
      return showToast('No sheets found in this file.');
    }
    openExcelMapperModal(file.name, workbook);
  } catch (err) {
    console.error(err);
    showToast('Could not read file. Try .xlsx or .csv format.');
  }
}

function openExcelMapperModal(fileName, workbook) {
  let sheetName = pickBestSheetName(workbook.SheetNames);
  let parsed = extractSheetRows(workbook, sheetName);
  let mapping = autoDetectMapping(parsed.headers, parsed.rows);
  let skipDuplicates = true;
  let dateOrder = state.settings.dateFormatOrder || 'DMY';

  const makeOptions = (selectedIdx, optional = true) => {
    const first = optional ? `<option value="-1" ${selectedIdx === -1 ? 'selected' : ''}>— None —</option>` : '';
    return first + parsed.headers
      .map((h, i) => `<option value="${i}" ${selectedIdx === i ? 'selected' : ''}>${escapeHtml(h)}</option>`)
      .join('');
  };

  const renderMapper = () => {
    const previewRows = parsed.rows.slice(0, 5);
    const hasAmountCol = mapping.amount >= 0 || mapping.debit >= 0 || mapping.credit >= 0;

    openModal(`
      <div class="sheet-handle"></div>
      <div class="sheet-header">
        <h2 class="sheet-title">Import Spreadsheet</h2>
        <button class="icon-btn icon-btn-sm" data-close-modal aria-label="Close">${svgIcon('x', 18)}</button>
      </div>
      <div class="sheet-body">
        <div style="font-size:12.5px;color:var(--text-muted);">
          <strong>${escapeHtml(fileName)}</strong> • ${parsed.rows.length} rows found${parsed.inferredYear ? ` • Year ${parsed.inferredYear}` : ''}
        </div>

        ${workbook.SheetNames.length > 1 ? `
          <div class="field">
            <label class="field-label" for="imp-sheet">Sheet</label>
            <select id="imp-sheet" class="select">
              ${workbook.SheetNames.map((n) => `<option value="${escapeHtml(n)}" ${n === sheetName ? 'selected' : ''}>${escapeHtml(n)}</option>`).join('')}
            </select>
          </div>
        ` : ''}

        <div class="mapper-grid">
          <div class="field">
            <label class="field-label">Date Column *</label>
            <select id="map-date" class="select">${makeOptions(mapping.date)}</select>
          </div>
          <div class="field">
            <label class="field-label">Amount Column</label>
            <select id="map-amount" class="select">${makeOptions(mapping.amount)}</select>
          </div>
          <div class="field">
            <label class="field-label">Category / Account</label>
            <select id="map-category" class="select">${makeOptions(mapping.category)}</select>
          </div>
          <div class="field">
            <label class="field-label">Could Save (optional)</label>
            <select id="map-could-save" class="select">${makeOptions(mapping.couldSave)}</select>
          </div>
          <div class="field">
            <label class="field-label">Notes / Description</label>
            <select id="map-note" class="select">${makeOptions(mapping.note)}</select>
          </div>
          <div class="field">
            <label class="field-label">Payment Method</label>
            <select id="map-method" class="select">${makeOptions(mapping.paymentMethod)}</select>
          </div>
          <div class="field">
            <label class="field-label">Type (Inc / Exp)</label>
            <select id="map-type" class="select">${makeOptions(mapping.type)}</select>
          </div>
          <div class="field">
            <label class="field-label">Separate Debit (Exp)</label>
            <select id="map-debit" class="select">${makeOptions(mapping.debit)}</select>
          </div>
          <div class="field">
            <label class="field-label">Separate Credit (Inc)</label>
            <select id="map-credit" class="select">${makeOptions(mapping.credit)}</select>
          </div>
        </div>

        <div class="field">
          <label class="field-label">Date Format Hint</label>
          <select id="imp-date-order" class="select">
            <option value="DMY" ${dateOrder === 'DMY' ? 'selected' : ''}>DD/MM/YYYY (e.g. 25/12/2026)</option>
            <option value="MDY" ${dateOrder === 'MDY' ? 'selected' : ''}>MM/DD/YYYY (e.g. 12/25/2026)</option>
          </select>
        </div>

        <label class="checkbox-row">
          <input type="checkbox" id="imp-skip-dupes" ${skipDuplicates ? 'checked' : ''} />
          <span>Skip duplicate rows already in app</span>
        </label>

        ${!hasAmountCol || mapping.date === -1 ? `
          <div style="font-size:12.5px;color:var(--expense);background:var(--expense-soft);padding:8px 10px;border-radius:10px;">
            Please map a <strong>Date</strong> column and either <strong>Amount</strong> or <strong>Debit / Credit</strong> columns.
          </div>
        ` : ''}

        <div class="field">
          <label class="field-label">Preview (first ${previewRows.length} rows)</label>
          <div class="preview-table-wrap">
            <table class="preview-table">
              <thead><tr>${parsed.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
              <tbody>
                ${previewRows.map((r) => `<tr>${parsed.headers.map((_, ci) => {
                  const val = r[ci];
                  const disp = val instanceof Date ? val.toISOString().slice(0, 10) : String(val ?? '');
                  return `<td>${escapeHtml(disp.slice(0, 28))}</td>`;
                }).join('')}</tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div class="sheet-footer">
        <button type="button" class="btn btn-secondary" data-close-modal>Cancel</button>
        <button type="button" class="btn btn-primary" id="btn-run-import" style="flex:1;">Import Rows</button>
      </div>
    `);

    document.getElementById('imp-sheet')?.addEventListener('change', (e) => {
      sheetName = e.target.value;
      parsed = extractSheetRows(workbook, sheetName);
      mapping = autoDetectMapping(parsed.headers, parsed.rows);
      renderMapper();
    });

    const bindMapSelect = (id, field) => {
      document.getElementById(id)?.addEventListener('change', (e) => {
        mapping[field] = Number(e.target.value);
      });
    };
    bindMapSelect('map-date', 'date');
    bindMapSelect('map-amount', 'amount');
    bindMapSelect('map-could-save', 'couldSave');
    bindMapSelect('map-category', 'category');
    bindMapSelect('map-type', 'type');
    bindMapSelect('map-method', 'paymentMethod');
    bindMapSelect('map-note', 'note');
    bindMapSelect('map-debit', 'debit');
    bindMapSelect('map-credit', 'credit');

    document.getElementById('imp-date-order').addEventListener('change', (e) => { dateOrder = e.target.value; });
    document.getElementById('imp-skip-dupes').addEventListener('change', (e) => { skipDuplicates = e.target.checked; });

    document.getElementById('btn-run-import').addEventListener('click', async () => {
      if (mapping.date === -1) return showToast('Select a Date column first.');
      if (mapping.amount === -1 && mapping.debit === -1 && mapping.credit === -1) {
        return showToast('Select an Amount or Debit/Credit column.');
      }

      const result = mapRowsToTransactions(parsed.rows, mapping, {
        dateOrder,
        fallbackYear: parsed.inferredYear,
        defaultPaymentMethod: mapping.paymentMethod >= 0 ? (state.settings.paymentMethods[0] || 'UPI') : '—',
        existingTransactions: state.transactions,
        skipDuplicates,
      });

      if (!result.imported.length) {
        return showToast(`No new rows imported (${result.duplicates} dupes, ${result.skipped} skipped).`);
      }

      // Sync any new categories & payment methods found in the Excel sheet
      const expCats = [...state.settings.expenseCategories];
      const incCats = [...state.settings.incomeCategories];
      const methods = [...state.settings.paymentMethods];
      let colorIdx = 0;

      result.imported.forEach((tx) => {
        const list = tx.type === 'income' ? incCats : expCats;
        const found = list.find((c) => c.name.toLowerCase() === tx.category.toLowerCase());
        if (found) {
          tx.category = found.name; // normalize casing
        } else {
          list.push({
            id: `imp_${Date.now()}_${colorIdx}`,
            name: tx.category,
            color: CATEGORY_COLORS[colorIdx % CATEGORY_COLORS.length],
            icon: tx.type === 'income' ? 'wallet' : 'tag',
          });
          colorIdx++;
        }
        if (tx.paymentMethod) {
          const foundM = methods.find((m) => m.toLowerCase() === tx.paymentMethod.toLowerCase());
          if (foundM) tx.paymentMethod = foundM;
          else methods.push(tx.paymentMethod);
        }
      });

      await bulkAddTransactions(result.imported);
      state.settings.expenseCategories = expCats;
      state.settings.incomeCategories = incCats;
      state.settings.paymentMethods = methods;
      await Promise.all([
        saveSetting('expenseCategories', expCats),
        saveSetting('incomeCategories', incCats),
        saveSetting('paymentMethods', methods),
      ]);

      state.transactions = await getAllTransactions();
      if (state.transactions.length) {
        state.selectedMonth = getMonthKey(state.transactions[0].date);
      }

      closeModal();
      state.tab = 'home';
      render();
      showToast(`Imported ${result.imported.length} entries! (${result.duplicates} dupes skipped)`);
    });
  };

  renderMapper();
}

function handleExportExcel() {
  if (!state.transactions.length) {
    return showToast('No entries to export yet.');
  }
  exportTransactionsToExcel(state.transactions);
  showToast('Excel workbook (.xlsx) downloaded');
}

async function handleBackupFileSelected(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    await restoreFullBackup(data);
    state.settings = await getSettings();
    state.transactions = await getAllTransactions();
    state.budgets = await getAllBudgets();
    applyTheme(state.settings.theme);
    render();
    showToast(`Restored ${state.transactions.length} entries!`);
  } catch (err) {
    console.error(err);
    showToast('Invalid backup JSON file.');
  }
}

async function loadDemoData() {
  const cur = currentMonthKey();
  const prev = shiftMonthKey(cur, -1);
  const prev2 = shiftMonthKey(cur, -2);
  const todayDay = Math.min(27, new Date().getDate());
  const d = (mk, day) => `${mk}-${String(Math.min(day, getDaysInMonth(mk))).padStart(2, '0')}`;

  const sample = [
    // Current month
    { date: d(cur, 1), type: 'expense', category: 'Saving Related', amount: 10500, couldSave: 0, paymentMethod: 'Bank Transfer', note: 'SIP' },
    { date: d(cur, 2), type: 'expense', category: 'Vehical Related', amount: 582, couldSave: 0, paymentMethod: 'UPI', note: 'CNG @82.12 Rs/kg' },
    { date: d(cur, 3), type: 'expense', category: 'Grocery/Vegi/Fruits Related', amount: 440, couldSave: 0, paymentMethod: 'UPI', note: 'Groceries & Fruits' },
    { date: d(cur, 5), type: 'expense', category: 'Recharge Related', amount: 1149, couldSave: 0, paymentMethod: 'UPI', note: 'Mobile Recharge' },
    { date: d(cur, Math.max(1, todayDay - 4)), type: 'expense', category: 'Food Drink Related', amount: 340, couldSave: 100, paymentMethod: 'UPI', note: 'Snacks & Juice' },
    { date: d(cur, Math.max(1, todayDay - 3)), type: 'expense', category: 'Commute/Transport', amount: 90, couldSave: 30, paymentMethod: 'Cash', note: 'Auto & Rapido' },
    { date: d(cur, Math.max(1, todayDay - 2)), type: 'expense', category: 'Item Purchase Related', amount: 575, couldSave: 0, paymentMethod: 'Credit Card', note: 'Household item' },
    { date: d(cur, Math.max(1, todayDay - 1)), type: 'expense', category: 'Food Drink Related', amount: 100, couldSave: 40, paymentMethod: 'UPI', note: 'Juice' },
    { date: d(cur, todayDay), type: 'expense', category: 'Education Related', amount: 50, couldSave: 0, paymentMethod: 'Cash', note: 'Stationery' },
    // Previous month
    { date: d(prev, 2), type: 'expense', category: 'Saving Related', amount: 10000, couldSave: 0, paymentMethod: 'Bank Transfer', note: 'SIP' },
    { date: d(prev, 8), type: 'expense', category: 'Grocery/Vegi/Fruits Related', amount: 860, couldSave: 0, paymentMethod: 'UPI', note: 'Cooking Gas' },
    { date: d(prev, 14), type: 'expense', category: 'Health Related', amount: 260, couldSave: 0, paymentMethod: 'Cash', note: 'Medical Checkup' },
    { date: d(prev, 19), type: 'expense', category: 'Vehical Related', amount: 1000, couldSave: 0, paymentMethod: 'UPI', note: 'Petrol' },
    { date: d(prev, 24), type: 'expense', category: 'Food Drink Related', amount: 450, couldSave: 150, paymentMethod: 'Credit Card', note: 'Eating out' },
    // Two months ago
    { date: d(prev2, 3), type: 'expense', category: 'Saving Related', amount: 10000, couldSave: 0, paymentMethod: 'Bank Transfer', note: 'SIP' },
    { date: d(prev2, 12), type: 'expense', category: 'Food Drink Related', amount: 650, couldSave: 200, paymentMethod: 'UPI', note: 'Restaurant dinner' },
    { date: d(prev2, 20), type: 'expense', category: 'Grocery/Vegi/Fruits Related', amount: 1400, couldSave: 0, paymentMethod: 'UPI', note: 'Monthly groceries' },
    { date: d(prev2, 25), type: 'expense', category: 'Commute/Transport', amount: 500, couldSave: 0, paymentMethod: 'UPI', note: 'Train MST' },
  ];

  await bulkAddTransactions(sample);
  state.settings.overallMonthlyBudget = 25000;
  state.settings.yearlyCouldSaveTarget = 70000;
  await saveSetting('overallMonthlyBudget', 25000);
  await saveSetting('yearlyCouldSaveTarget', 70000);
  await setBudget('Food Drink Related', 3000);
  await setBudget('Grocery/Vegi/Fruits Related', 5000);
  await setBudget('Vehical Related', 5000);

  state.transactions = await getAllTransactions();
  state.budgets = await getAllBudgets();
  state.selectedMonth = cur;
  state.tab = 'home';
  render();
  showToast('Loaded sample expenses & budgets!');
}

init();
