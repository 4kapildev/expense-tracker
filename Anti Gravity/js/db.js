// Offline-first IndexedDB storage layer for PocketLedger

import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  DEFAULT_PAYMENT_METHODS,
} from './config.js';

const DB_NAME = 'pocketledger_db';
const DB_VERSION = 1;

const DEFAULT_SETTINGS = {
  currency: 'INR',
  theme: 'auto', // 'auto' | 'light' | 'dark'
  overallMonthlyBudget: 0,
  yearlyCouldSaveTarget: 70000,
  expenseCategories: DEFAULT_EXPENSE_CATEGORIES,
  incomeCategories: DEFAULT_INCOME_CATEGORIES,
  paymentMethods: DEFAULT_PAYMENT_METHODS,
  dateFormatOrder: 'DMY', // default hint for ambiguous Excel dates like 03/04/2026
  onboarded: false,
};

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains('transactions')) {
        const txStore = db.createObjectStore('transactions', { keyPath: 'id' });
        txStore.createIndex('date', 'date', { unique: false });
        txStore.createIndex('type', 'type', { unique: false });
        txStore.createIndex('category', 'category', { unique: false });
      }
      if (!db.objectStoreNames.contains('budgets')) {
        db.createObjectStore('budgets', { keyPath: 'category' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `tx_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export async function getAllTransactions() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('transactions', 'readonly');
    const req = tx.objectStore('transactions').getAll();
    req.onsuccess = () => {
      const items = req.result || [];
      items.sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveTransaction(entry) {
  const db = await openDB();
  const record = {
    id: entry.id || uid(),
    type: entry.type === 'income' ? 'income' : 'expense',
    amount: Math.round(Math.abs(Number(entry.amount) || 0) * 100) / 100,
    couldSave: entry.type === 'income' ? 0 : Math.round(Math.max(0, Number(entry.couldSave) || 0) * 100) / 100,
    date: entry.date,
    category: entry.category || (entry.type === 'income' ? 'Other Income' : 'Other Expense'),
    paymentMethod: entry.paymentMethod || 'UPI',
    note: String(entry.note || '').trim(),
    createdAt: entry.createdAt || Date.now(),
    updatedAt: Date.now(),
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction('transactions', 'readwrite');
    tx.objectStore('transactions').put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  });
}

export async function bulkAddTransactions(entries) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('transactions', 'readwrite');
    const store = tx.objectStore('transactions');
    const now = Date.now();
    entries.forEach((entry, idx) => {
      store.put({
        id: entry.id || uid(),
        type: entry.type === 'income' ? 'income' : 'expense',
        amount: Math.round(Math.abs(Number(entry.amount) || 0) * 100) / 100,
        couldSave: entry.type === 'income' ? 0 : Math.round(Math.max(0, Number(entry.couldSave) || 0) * 100) / 100,
        date: entry.date,
        category: entry.category || (entry.type === 'income' ? 'Other Income' : 'Other Expense'),
        paymentMethod: entry.paymentMethod || 'Other',
        note: String(entry.note || '').trim(),
        createdAt: entry.createdAt || now + idx,
        updatedAt: now,
      });
    });
    tx.oncomplete = () => resolve(entries.length);
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteTransaction(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('transactions', 'readwrite');
    tx.objectStore('transactions').delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllTransactions() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('transactions', 'readwrite');
    tx.objectStore('transactions').clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllBudgets() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('budgets', 'readonly');
    const req = tx.objectStore('budgets').getAll();
    req.onsuccess = () => {
      const map = {};
      (req.result || []).forEach((b) => {
        if (b.limit > 0) map[b.category] = b.limit;
      });
      resolve(map);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function setBudget(category, limit) {
  const db = await openDB();
  const num = Number(limit) || 0;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('budgets', 'readwrite');
    const store = tx.objectStore('budgets');
    if (num <= 0) {
      store.delete(category);
    } else {
      store.put({ category, limit: Math.round(num * 100) / 100 });
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllBudgets() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('budgets', 'readwrite');
    tx.objectStore('budgets').clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getSettings() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('settings', 'readonly');
    const req = tx.objectStore('settings').getAll();
    req.onsuccess = () => {
      const result = structuredClone(DEFAULT_SETTINGS);
      (req.result || []).forEach((item) => {
        result[item.key] = item.value;
      });
      resolve(result);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveSetting(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('settings', 'readwrite');
    tx.objectStore('settings').put({ key, value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function exportFullBackup() {
  const [transactions, budgets, settings] = await Promise.all([
    getAllTransactions(),
    getAllBudgets(),
    getSettings(),
  ]);
  return {
    app: 'PocketLedger',
    version: 1,
    exportedAt: new Date().toISOString(),
    transactions,
    budgets,
    settings,
  };
}

export async function restoreFullBackup(data) {
  if (!data || !Array.isArray(data.transactions)) {
    throw new Error('Invalid backup file format.');
  }
  await clearAllTransactions();
  await clearAllBudgets();
  if (data.transactions.length) {
    await bulkAddTransactions(data.transactions);
  }
  if (data.budgets && typeof data.budgets === 'object') {
    for (const [category, limit] of Object.entries(data.budgets)) {
      await setBudget(category, limit);
    }
  }
  if (data.settings && typeof data.settings === 'object') {
    for (const [k, v] of Object.entries(data.settings)) {
      await saveSetting(k, v);
    }
  }
}

export function getDefaultSettings() {
  return structuredClone(DEFAULT_SETTINGS);
}
