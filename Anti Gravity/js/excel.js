// Excel (.xlsx / .xls / .ods) and CSV import/export powered by local SheetJS

import { getMonthKey, todayISO, formatMonthLabel } from './config.js';

function getXLSX() {
  if (typeof window !== 'undefined' && window.XLSX) return window.XLSX;
  throw new Error('Excel library not loaded. Please reload the app.');
}

export async function readWorkbook(file) {
  const XLSX = getXLSX();
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: true,
    raw: false,
    dateNF: 'yyyy-mm-dd',
  });
  return workbook;
}

export function pickBestSheetName(sheetNames) {
  if (!sheetNames || !sheetNames.length) return '';
  const preferred = sheetNames.find((n) => /daily\s*out|transactions?|ledger|expenses?|log/i.test(n));
  return preferred || sheetNames[0];
}

export function extractSheetRows(workbook, sheetName) {
  const XLSX = getXLSX();
  const ws = workbook.Sheets[sheetName];
  if (!ws) return { headers: [], rows: [], inferredYear: null };
  const matrix = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    defval: '',
    raw: true,
    blankrows: false,
  });
  if (!matrix.length) return { headers: [], rows: [], inferredYear: null };

  // Find the most likely header row within the first 6 non-empty rows
  let headerIdx = 0;
  let bestScore = -1;
  const headerKeywords = /date|amount|category|could\s*save|wasted|type|note|desc|memo|item|expense|income|debit|credit|payment|method|mode|account|particular/i;
  for (let i = 0; i < Math.min(matrix.length, 6); i++) {
    const row = matrix[i];
    const nonEmpty = row.filter((c) => String(c ?? '').trim() !== '').length;
    const kwHits = row.filter((c) => headerKeywords.test(String(c ?? ''))).length;
    const score = kwHits * 5 + nonEmpty;
    if (score > bestScore && nonEmpty >= 2) {
      bestScore = score;
      headerIdx = i;
    }
  }

  // Try to infer a 4-digit year from title rows above header (e.g. "Expenses Tracker 2025")
  let inferredYear = null;
  for (let i = 0; i < headerIdx; i++) {
    const joined = matrix[i].map((c) => String(c ?? '')).join(' ');
    const ym = joined.match(/\b(20\d{2}|19\d{2})\b/);
    if (ym) {
      inferredYear = Number(ym[1]);
      break;
    }
  }

  const rawHeaders = matrix[headerIdx] || [];
  const colCount = Math.max(
    rawHeaders.length,
    ...matrix.slice(headerIdx + 1, headerIdx + 30).map((r) => r.length)
  );
  const headers = [];
  for (let c = 0; c < colCount; c++) {
    const h = String(rawHeaders[c] ?? '').trim();
    headers.push(h || `Column ${c + 1}`);
  }

  const rows = matrix
    .slice(headerIdx + 1)
    .filter((r) => r.some((c) => String(c ?? '').trim() !== ''));

  // Fallback year inference from real date values inside rows
  if (!inferredYear) {
    for (const r of rows.slice(0, 60)) {
      for (const cell of r) {
        if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
          inferredYear = cell.getFullYear();
          break;
        }
        const m = String(cell ?? '').match(/\b(20\d{2})\b/);
        if (m) {
          inferredYear = Number(m[1]);
          break;
        }
      }
      if (inferredYear) break;
    }
  }

  return { headers, rows, inferredYear };
}

export function autoDetectMapping(headers, sampleRows = []) {
  const mapping = {
    date: -1,
    amount: -1,
    couldSave: -1,
    debit: -1,
    credit: -1,
    type: -1,
    category: -1,
    paymentMethod: -1,
    note: -1,
  };

  // Pick the best Date column if there are duplicates (e.g. col A month-name formula vs col B real date)
  const dateCandidates = [];
  headers.forEach((h, idx) => {
    const low = h.toLowerCase().trim();
    if (/\b(date|day|when|timestamp)\b/.test(low)) dateCandidates.push(idx);
  });
  if (dateCandidates.length === 1) {
    mapping.date = dateCandidates[0];
  } else if (dateCandidates.length > 1) {
    let bestIdx = dateCandidates[0];
    let bestHits = -1;
    dateCandidates.forEach((idx) => {
      const hits = sampleRows.slice(0, 40).filter((r) => parseFlexibleDate(r[idx], 'DMY', 2025) !== null).length;
      if (hits > bestHits) {
        bestHits = hits;
        bestIdx = idx;
      }
    });
    mapping.date = bestIdx;
  }

  const hasExplicitCategory = headers.some((h) => /\b(category|cat|group|head|tag|label|classification)\b/i.test(h));

  headers.forEach((h, idx) => {
    if (idx === mapping.date) return;
    const low = h.toLowerCase().trim();
    if (mapping.couldSave === -1 && /\b(could\s*save|wasted?|wastage|avoidable|saveable|unnecessary)\b/.test(low)) {
      mapping.couldSave = idx;
    } else if (mapping.debit === -1 && /\b(debit|withdrawal|dr|spent|outflow|expense\s*amt|paid)\b/.test(low)) {
      mapping.debit = idx;
    } else if (mapping.credit === -1 && /\b(credit|deposit|cr|received|inflow|income\s*amt|earned)\b/.test(low)) {
      mapping.credit = idx;
    } else if (mapping.amount === -1 && /\b(amount|amt|cost|price|value|total|rs|inr|usd|sum)\b/.test(low)) {
      mapping.amount = idx;
    } else if (mapping.type === -1 && /\b(type|tx\s*type|txn\s*type|flow|kind|income\/expense)\b/.test(low)) {
      mapping.type = idx;
    } else if (mapping.category === -1 && /\b(category|cat|group|head|tag|label|classification)\b/.test(low)) {
      mapping.category = idx;
    } else if (!hasExplicitCategory && mapping.category === -1 && /^accounts?$/.test(low)) {
      // Many personal Excel trackers label the category column "Account"
      mapping.category = idx;
    } else if (mapping.paymentMethod === -1 && /\b(payment|method|mode|wallet|source|card|upi|bank|via|paid\s*by)\b/.test(low)) {
      mapping.paymentMethod = idx;
    } else if (hasExplicitCategory && mapping.paymentMethod === -1 && /^accounts?$/.test(low)) {
      mapping.paymentMethod = idx;
    } else if (mapping.note === -1 && /\b(note|notes|desc|description|memo|detail|details|particular|particulars|item|merchant|narration|comment|remarks?)\b/.test(low)) {
      mapping.note = idx;
    }
  });

  // Fallback for "expense" / "income" plain column names if amount not found
  if (mapping.amount === -1 && mapping.debit === -1 && mapping.credit === -1) {
    headers.forEach((h, idx) => {
      const low = h.toLowerCase().trim();
      if (mapping.debit === -1 && /^expense(s)?$/.test(low)) mapping.debit = idx;
      if (mapping.credit === -1 && /^income(s)?$/.test(low)) mapping.credit = idx;
    });
  }

  return mapping;
}

export function parseFlexibleAmount(raw) {
  if (typeof raw === 'number' && !Number.isNaN(raw)) {
    return raw;
  }
  const str = String(raw ?? '').trim();
  if (!str) return NaN;
  const isParenNeg = /^\(.*\)$/.test(str);
  // Strip currency symbols, spaces, letters like "Rs." or "INR"
  let cleaned = str.replace(/[^\d.,\-+]/g, '');
  if (!cleaned) return NaN;

  // Handle European format like 1.234,56
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      cleaned = cleaned.replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  }

  const num = parseFloat(cleaned);
  if (Number.isNaN(num)) return NaN;
  return isParenNeg ? -Math.abs(num) : num;
}

export function parseFlexibleDate(raw, order = 'DMY', fallbackYear = null) {
  if (!raw && raw !== 0) return null;

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  if (typeof raw === 'number' && raw > 20000 && raw < 90000) {
    // Excel serial date
    const utcDays = Math.floor(raw - 25569);
    const utcMs = utcDays * 86400 * 1000;
    const dt = new Date(utcMs);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const s = String(raw).trim();
  if (!s) return null;

  // ISO: YYYY-MM-DD or YYYY/MM/DD
  let match = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (match) {
    const [, y, m, d] = match;
    return formatSafeISO(+y, +m, +d);
  }

  // DD/MM/YYYY or MM/DD/YYYY (supports 2-digit year too)
  match = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (match) {
    let [, a, b, y] = match;
    let year = +y;
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    let first = +a;
    let second = +b;
    let day, month;
    if (first > 12 && second <= 12) {
      day = first; month = second;
    } else if (second > 12 && first <= 12) {
      month = first; day = second;
    } else if (order === 'MDY') {
      month = first; day = second;
    } else {
      day = first; month = second;
    }
    return formatSafeISO(year, month, day);
  }

  // Short date without year like "3/29" (M/D or D/M)
  match = s.match(/^(\d{1,2})[-/](\d{1,2})$/);
  if (match && fallbackYear) {
    const a = +match[1];
    const b = +match[2];
    let month, day;
    if (b > 12 && a <= 12) { month = a; day = b; }
    else if (a > 12 && b <= 12) { day = a; month = b; }
    else if (order === 'MDY') { month = a; day = b; }
    else { day = a; month = b; }
    return formatSafeISO(fallbackYear, month, day);
  }

  // Native fallback (e.g. "31-Dec-2025", "15 Dec 2026", "Dec 15, 2026")
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 1990 && parsed.getFullYear() <= 2100) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return null;
}

function formatSafeISO(y, m, d) {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function mapRowsToTransactions(rows, mapping, options = {}) {
  const {
    dateOrder = 'DMY',
    fallbackYear = null,
    defaultPaymentMethod = 'UPI',
    existingTransactions = [],
    skipDuplicates = true,
  } = options;

  const existingKeys = new Set(
    existingTransactions.map((t) => `${t.date}|${t.type}|${Number(t.amount).toFixed(2)}|${(t.note || '').toLowerCase()}`)
  );

  const imported = [];
  let skipped = 0;
  let duplicates = 0;

  for (const row of rows) {
    const joined = row.map((c) => String(c ?? '').trim()).join(' ').toLowerCase();
    // Skip typical summary/total rows
    if (/^(grand\s+)?total\b|^sub\s*-?\s*total\b|^sum\b/.test(String(row[0] ?? '').trim().toLowerCase())) {
      skipped++;
      continue;
    }
    if (!joined) {
      skipped++;
      continue;
    }

    const rawDate = mapping.date >= 0 ? row[mapping.date] : null;
    const date = parseFlexibleDate(rawDate, dateOrder, fallbackYear);
    if (!date) {
      skipped++;
      continue;
    }

    let type = 'expense';
    let amount = NaN;

    if (mapping.debit >= 0 || mapping.credit >= 0) {
      const dr = mapping.debit >= 0 ? parseFlexibleAmount(row[mapping.debit]) : NaN;
      const cr = mapping.credit >= 0 ? parseFlexibleAmount(row[mapping.credit]) : NaN;
      if (!Number.isNaN(dr) && Math.abs(dr) > 0) {
        type = 'expense';
        amount = Math.abs(dr);
      } else if (!Number.isNaN(cr) && Math.abs(cr) > 0) {
        type = 'income';
        amount = Math.abs(cr);
      } else if (mapping.amount >= 0) {
        amount = parseFlexibleAmount(row[mapping.amount]);
      }
    } else if (mapping.amount >= 0) {
      amount = parseFlexibleAmount(row[mapping.amount]);
    }

    if (Number.isNaN(amount) || amount === 0) {
      skipped++;
      continue;
    }

    if (mapping.type >= 0) {
      const tStr = String(row[mapping.type] ?? '').trim().toLowerCase();
      if (/^(inc|income|credit|cr|deposit|salary|refund|in|received|\+)$/.test(tStr) || tStr.includes('income') || tStr.includes('credit')) {
        type = 'income';
      } else if (/^(exp|expense|debit|dr|withdrawal|spent|out|paid|-)$/.test(tStr) || tStr.includes('expense') || tStr.includes('debit')) {
        type = 'expense';
      } else if (amount < 0) {
        type = 'expense';
      }
    } else if (mapping.debit === -1 && mapping.credit === -1 && amount < 0) {
      type = 'expense';
    }

    amount = Math.round(Math.abs(amount) * 100) / 100;
    let couldSave = 0;
    if (type === 'expense' && mapping.couldSave >= 0) {
      const cs = parseFlexibleAmount(row[mapping.couldSave]);
      if (!Number.isNaN(cs) && cs > 0) couldSave = Math.round(cs * 100) / 100;
    }

    const rawCat = mapping.category >= 0 ? String(row[mapping.category] ?? '').trim() : '';
    const category = rawCat || (type === 'income' ? 'Other Income' : 'Other Expense');
    const rawMethod = mapping.paymentMethod >= 0 ? String(row[mapping.paymentMethod] ?? '').trim() : '';
    const paymentMethod = rawMethod || defaultPaymentMethod;
    const note = mapping.note >= 0 ? String(row[mapping.note] ?? '').trim() : '';

    const key = `${date}|${type}|${amount.toFixed(2)}|${note.toLowerCase()}`;
    if (skipDuplicates && existingKeys.has(key)) {
      duplicates++;
      continue;
    }
    existingKeys.add(key);

    imported.push({
      date,
      type,
      amount,
      couldSave,
      category,
      paymentMethod,
      note,
    });
  }

  return { imported, skipped, duplicates };
}

function saveWorkbook(wb, filename) {
  const XLSX = getXLSX();
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (typeof window !== 'undefined' && window.AndroidBridge && typeof window.AndroidBridge.saveFile === 'function') {
    const base64 = XLSX.write(wb, { bookType: 'xlsx', type: 'base64' });
    window.AndroidBridge.saveFile(base64, filename, mime);
    return;
  }
  XLSX.writeFile(wb, filename);
}

export function exportTransactionsToExcel(transactions, filename = null) {
  const XLSX = getXLSX();
  const wb = XLSX.utils.book_new();

  // Sheet 1: Daily Out / Transactions
  const txRows = [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((t) => ({
      Date: t.date,
      Type: t.type === 'income' ? 'Income' : 'Expense',
      Account: t.category,
      Amount: t.amount,
      'Could Save': t.type === 'expense' ? (t.couldSave || 0) : 0,
      'Payment Method': t.paymentMethod || '',
      Notes: t.note || '',
    }));
  const wsTx = XLSX.utils.json_to_sheet(txRows);
  wsTx['!cols'] = [
    { wch: 13 }, { wch: 10 }, { wch: 24 }, { wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 34 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTx, 'Daily out');

  // Sheet 2: Monthly Summary (mirrors user's Monthly Report sheet)
  const monthly = {};
  transactions.forEach((t) => {
    const mk = getMonthKey(t.date);
    if (!mk) return;
    if (!monthly[mk]) monthly[mk] = { income: 0, expense: 0, couldSave: 0, count: 0 };
    monthly[mk].count++;
    if (t.type === 'income') monthly[mk].income += t.amount;
    else {
      monthly[mk].expense += t.amount;
      monthly[mk].couldSave += t.couldSave || 0;
    }
  });
  const monthRows = Object.keys(monthly)
    .sort()
    .reverse()
    .map((mk) => {
      const m = monthly[mk];
      const net = Math.round((m.income - m.expense) * 100) / 100;
      const rate = m.income > 0 ? `${Math.round((net / m.income) * 100)}%` : '—';
      return {
        Month: formatMonthLabel(mk),
        Income: Math.round(m.income * 100) / 100,
        Expenses: Math.round(m.expense * 100) / 100,
        'Could Save': Math.round(m.couldSave * 100) / 100,
        'Net Balance': net,
        'Savings Rate': rate,
        Transactions: m.count,
      };
    });
  const wsMonth = XLSX.utils.json_to_sheet(monthRows.length ? monthRows : [{ Month: 'No data' }]);
  wsMonth['!cols'] = [
    { wch: 18 }, { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 14 }, { wch: 13 }, { wch: 13 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMonth, 'Monthly Report');

  // Sheet 3: Category Summary (sums EVERY category accurately)
  const catMap = {};
  let totalExp = 0;
  let totalInc = 0;
  transactions.forEach((t) => {
    const k = `${t.type}::${t.category}`;
    if (!catMap[k]) catMap[k] = { type: t.type, category: t.category, total: 0, couldSave: 0, count: 0 };
    catMap[k].total += t.amount;
    if (t.type === 'expense') {
      catMap[k].couldSave += t.couldSave || 0;
      totalExp += t.amount;
    } else {
      totalInc += t.amount;
    }
    catMap[k].count++;
  });
  const catRows = Object.values(catMap)
    .sort((a, b) => a.type.localeCompare(b.type) || b.total - a.total)
    .map((c) => {
      const denom = c.type === 'income' ? totalInc : totalExp;
      return {
        Type: c.type === 'income' ? 'Income' : 'Expense',
        Account: c.category,
        Total: Math.round(c.total * 100) / 100,
        'Could Save': Math.round(c.couldSave * 100) / 100,
        Count: c.count,
        Share: denom > 0 ? `${Math.round((c.total / denom) * 1000) / 10}%` : '0%',
      };
    });
  const wsCat = XLSX.utils.json_to_sheet(catRows.length ? catRows : [{ Account: 'No data' }]);
  wsCat['!cols'] = [{ wch: 10 }, { wch: 26 }, { wch: 13 }, { wch: 13 }, { wch: 9 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, wsCat, 'Category Report');

  const outName = filename || `PocketLedger_Expenses_${todayISO()}.xlsx`;
  saveWorkbook(wb, outName);
}

export function exportTransactionsToCSV(transactions, filename = null) {
  const header = ['Date', 'Type', 'Account', 'Amount', 'Could Save', 'Payment Method', 'Notes'];
  const escape = (v) => {
    const s = String(v ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [header.join(',')];
  [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .forEach((t) => {
      lines.push([
        t.date,
        t.type === 'income' ? 'Income' : 'Expense',
        t.category,
        t.amount,
        t.type === 'expense' ? (t.couldSave || 0) : 0,
        t.paymentMethod || '',
        t.note || '',
      ].map(escape).join(','));
    });

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, filename || `PocketLedger_Expenses_${todayISO()}.csv`);
}

export function downloadSampleTemplate() {
  const XLSX = getXLSX();
  const today = todayISO();
  const sample = [
    { Date: today, Account: 'Food Drink Related', Amount: 100, 'Could Save': 40, Notes: 'Juice' },
    { Date: today, Account: 'Vehical Related', Amount: 450, 'Could Save': 0, Notes: 'CNG @82.12 Rs/kg' },
    { Date: today, Account: 'Grocery/Vegi/Fruits Related', Amount: 350, 'Could Save': 0, Notes: 'Veggies & Fruits' },
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sample);
  ws['!cols'] = [{ wch: 13 }, { wch: 26 }, { wch: 11 }, { wch: 12 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Daily out');
  saveWorkbook(wb, 'PocketLedger_Template.xlsx');
}

export function downloadBlob(blob, filename) {
  if (typeof window !== 'undefined' && window.AndroidBridge && typeof window.AndroidBridge.saveFile === 'function') {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      window.AndroidBridge.saveFile(base64, filename, blob.type || 'application/octet-stream');
    };
    reader.readAsDataURL(blob);
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 150);
}
