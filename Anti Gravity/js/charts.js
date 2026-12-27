// Crisp zero-dependency SVG charts for PocketLedger

import { escapeHtml } from './config.js';

export function renderDonutChart(segments, totalLabel, totalFormatted) {
  if (!segments.length) {
    return `<div class="chart-empty">No expenses recorded for this month yet.</div>`;
  }

  const size = 200;
  const cx = size / 2;
  const cy = size / 2;
  const r = 74;
  const strokeWidth = 26;
  const circumference = 2 * Math.PI * r;
  const total = segments.reduce((sum, s) => sum + s.value, 0) || 1;

  let offset = 0;
  const gap = segments.length > 1 ? 2.5 : 0;

  const arcs = segments.map((seg) => {
    const frac = seg.value / total;
    const len = Math.max(frac * circumference - gap, 1.5);
    const dashArray = `${len.toFixed(2)} ${(circumference - len).toFixed(2)}`;
    const dashOffset = -offset;
    offset += frac * circumference;
    return `<circle
      cx="${cx}" cy="${cy}" r="${r}"
      fill="none"
      stroke="${escapeHtml(seg.color)}"
      stroke-width="${strokeWidth}"
      stroke-dasharray="${dashArray}"
      stroke-dashoffset="${dashOffset.toFixed(2)}"
      stroke-linecap="butt"
      class="donut-slice"
      data-category="${escapeHtml(seg.label)}"
    ><title>${escapeHtml(seg.label)}: ${escapeHtml(seg.formatted)} (${Math.round(frac * 100)}%)</title></circle>`;
  }).join('');

  return `
    <div class="donut-wrap">
      <svg viewBox="0 0 ${size} ${size}" class="donut-svg" role="img" aria-label="Expense breakdown donut chart">
        <g transform="rotate(-90 ${cx} ${cy})">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--surface-muted)" stroke-width="${strokeWidth}"/>
          ${arcs}
        </g>
        <text x="${cx}" y="${cy - 8}" text-anchor="middle" class="donut-center-label">${escapeHtml(totalLabel)}</text>
        <text x="${cx}" y="${cy + 14}" text-anchor="middle" class="donut-center-value">${escapeHtml(totalFormatted)}</text>
      </svg>
    </div>
  `;
}

export function renderCashflowBarChart(months, formatCompact) {
  if (!months.length) {
    return `<div class="chart-empty">Add transactions to see your 6-month trend.</div>`;
  }

  const width = 360;
  const height = 190;
  const padL = 42;
  const padR = 12;
  const padT = 18;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxVal = Math.max(
    100,
    ...months.map((m) => Math.max(m.income, m.expense))
  );
  // Nice rounded top
  const mag = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const niceMax = Math.ceil(maxVal / mag) * mag;

  const gridLines = [0, 0.5, 1].map((t) => {
    const y = padT + innerH - t * innerH;
    const val = niceMax * t;
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="${t === 0 ? 'none' : '3 3'}"/>
      <text x="${padL - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="chart-axis-text">${escapeHtml(formatCompact(val))}</text>
    `;
  }).join('');

  const slotW = innerW / months.length;
  const barW = Math.min(18, slotW * 0.30);
  const gap = 4;

  const bars = months.map((m, i) => {
    const center = padL + i * slotW + slotW / 2;
    const incH = Math.max(m.income > 0 ? 3 : 0, (m.income / niceMax) * innerH);
    const expH = Math.max(m.expense > 0 ? 3 : 0, (m.expense / niceMax) * innerH);
    const incY = padT + innerH - incH;
    const expY = padT + innerH - expH;
    const isActive = m.active;

    return `
      <g class="${isActive ? 'bar-group-active' : ''}">
        <rect x="${(center - barW - gap / 2).toFixed(1)}" y="${incY.toFixed(1)}" width="${barW.toFixed(1)}" height="${incH.toFixed(1)}" rx="4" fill="var(--income)">
          <title>${escapeHtml(m.label)} Income: ${escapeHtml(formatCompact(m.income))}</title>
        </rect>
        <rect x="${(center + gap / 2).toFixed(1)}" y="${expY.toFixed(1)}" width="${barW.toFixed(1)}" height="${expH.toFixed(1)}" rx="4" fill="var(--expense)">
          <title>${escapeHtml(m.label)} Expense: ${escapeHtml(formatCompact(m.expense))}</title>
        </rect>
        <text x="${center.toFixed(1)}" y="${height - 10}" text-anchor="middle" class="chart-axis-text ${isActive ? 'chart-axis-active' : ''}">${escapeHtml(m.shortLabel)}</text>
      </g>
    `;
  }).join('');

  return `
    <div class="chart-box">
      <svg viewBox="0 0 ${width} ${height}" class="bar-svg" role="img" aria-label="6 month income vs expense chart">
        ${gridLines}
        ${bars}
      </svg>
      <div class="chart-legend-inline">
        <span><i class="dot" style="background:var(--income)"></i>Income</span>
        <span><i class="dot" style="background:var(--expense)"></i>Expense</span>
      </div>
    </div>
  `;
}

export function renderExpensesVsCouldSaveChart(months, formatCompact) {
  if (!months.some((m) => m.expense > 0 || m.couldSave > 0)) {
    return `<div class="chart-empty">No expense data for this year yet.</div>`;
  }

  const width = 360;
  const height = 190;
  const padL = 42;
  const padR = 10;
  const padT = 18;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxVal = Math.max(100, ...months.map((m) => Math.max(m.expense, m.couldSave)));
  const mag = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const niceMax = Math.ceil(maxVal / mag) * mag;

  const gridLines = [0, 0.5, 1].map((t) => {
    const y = padT + innerH - t * innerH;
    return `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="${t === 0 ? 'none' : '3 3'}"/>
      <text x="${padL - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="chart-axis-text">${escapeHtml(formatCompact(niceMax * t))}</text>
    `;
  }).join('');

  const slotW = innerW / months.length;
  const barW = Math.max(6, Math.min(13, slotW * 0.36));

  const bars = months.map((m, i) => {
    const cx = padL + i * slotW + slotW / 2;
    const expH = m.expense > 0 ? Math.max(2, (m.expense / niceMax) * innerH) : 0;
    const csH = m.couldSave > 0 ? Math.max(2, (m.couldSave / niceMax) * innerH) : 0;
    return `
      <g>
        <rect x="${(cx - barW - 1).toFixed(1)}" y="${(padT + innerH - expH).toFixed(1)}" width="${barW.toFixed(1)}" height="${expH.toFixed(1)}" rx="3" fill="var(--brand)">
          <title>${escapeHtml(m.shortLabel)} Expenses: ${escapeHtml(formatCompact(m.expense))}</title>
        </rect>
        <rect x="${(cx + 1).toFixed(1)}" y="${(padT + innerH - csH).toFixed(1)}" width="${barW.toFixed(1)}" height="${csH.toFixed(1)}" rx="3" fill="var(--warning)">
          <title>${escapeHtml(m.shortLabel)} Could Save: ${escapeHtml(formatCompact(m.couldSave))}</title>
        </rect>
        <text x="${cx.toFixed(1)}" y="${height - 10}" text-anchor="middle" class="chart-axis-text">${escapeHtml(m.shortLabel.slice(0, 1))}</text>
      </g>
    `;
  }).join('');

  return `
    <div class="chart-box">
      <svg viewBox="0 0 ${width} ${height}" class="bar-svg" role="img" aria-label="Yearly Expenses vs Could Save chart">
        ${gridLines}
        ${bars}
      </svg>
      <div class="chart-legend-inline">
        <span><i class="dot" style="background:var(--brand)"></i>Expenses</span>
        <span><i class="dot" style="background:var(--warning)"></i>Could Save</span>
      </div>
    </div>
  `;
}

export function renderDailyTrendChart(dailyTotals, daysInMonth, formatCompact) {
  const hasAny = dailyTotals.some((v) => v > 0);
  if (!hasAny) {
    return `<div class="chart-empty">No daily spending to plot yet.</div>`;
  }

  const width = 360;
  const height = 148;
  const padL = 40;
  const padR = 12;
  const padT = 16;
  const padB = 26;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const maxVal = Math.max(10, ...dailyTotals);

  const points = dailyTotals.map((val, i) => {
    const x = padL + (i / Math.max(daysInMonth - 1, 1)) * innerW;
    const y = padT + innerH - (val / maxVal) * innerH;
    return { x, y, day: i + 1, val };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)},${(padT + innerH).toFixed(1)} L${padL},${(padT + innerH).toFixed(1)} Z`;

  const xTicks = [1, Math.round(daysInMonth / 2), daysInMonth].map((d) => {
    const p = points[d - 1];
    return `<text x="${p.x.toFixed(1)}" y="${height - 8}" text-anchor="middle" class="chart-axis-text">${d}</text>`;
  }).join('');

  const dots = points
    .filter((p) => p.val > 0)
    .map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.6" fill="var(--brand)"><title>Day ${p.day}: ${escapeHtml(formatCompact(p.val))}</title></circle>`)
    .join('');

  return `
    <div class="chart-box">
      <svg viewBox="0 0 ${width} ${height}" class="line-svg" role="img" aria-label="Daily spending trend">
        <defs>
          <linearGradient id="spendAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--brand)" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="var(--brand)" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        <line x1="${padL}" y1="${padT}" x2="${width - padR}" y2="${padT}" stroke="var(--border)" stroke-dasharray="3 3"/>
        <line x1="${padL}" y1="${padT + innerH}" x2="${width - padR}" y2="${padT + innerH}" stroke="var(--border)"/>
        <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" class="chart-axis-text">${escapeHtml(formatCompact(maxVal))}</text>
        <text x="${padL - 6}" y="${padT + innerH + 4}" text-anchor="end" class="chart-axis-text">0</text>
        <path d="${areaPath}" fill="url(#spendAreaGrad)"/>
        <path d="${linePath}" fill="none" stroke="var(--brand)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        ${dots}
        ${xTicks}
      </svg>
    </div>
  `;
}
