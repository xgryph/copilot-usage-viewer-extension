(function () {
  'use strict';

  const ENTITLEMENT_URL  = 'https://github.com/github-copilot/chat/entitlement';
  const TARGET_ID        = 'copilot-overages-usage';
  const STORAGE_KEY      = 'cuv_history';
  const LAST_VISIT_KEY   = 'cuv_last_visit';
  const MAX_HISTORY      = 180; // ~6 months of daily snapshots
  const CHART_BARS       = 30;  // days shown in the chart

  // ── DOM ───────────────────────────────────────────────────────────────

  function waitForElement(id, timeout = 15000) {
    return new Promise((resolve, reject) => {
      const el = document.getElementById(id);
      if (el) return resolve(el);
      const observer = new MutationObserver(() => {
        const found = document.getElementById(id);
        if (found) { observer.disconnect(); resolve(found); }
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
      setTimeout(() => { observer.disconnect(); reject(new Error('Timed out waiting for #' + id)); }, timeout);
    });
  }

  // ── Formatters ────────────────────────────────────────────────────────

  function fmt(n) {
    return Math.abs(n).toLocaleString();
  }

  function fmtDate(dateStr) {
    // Explicit local midnight to avoid UTC offset shifting the displayed date
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', {
      month: 'long', day: 'numeric', year: 'numeric',
    });
  }

  function fmtDateShort(dateStr) {
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', {
      month: 'short', day: 'numeric',
    });
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function timeAgo(isoTimestamp) {
    const ms    = Date.now() - new Date(isoTimestamp).getTime();
    const mins  = Math.floor(ms / 60_000);
    const hours = Math.floor(ms / 3_600_000);
    const days  = Math.floor(ms / 86_400_000);
    if (mins  <  2) return 'just now';
    if (mins  < 60) return `${mins}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days  ===1) return 'yesterday';
    return `${days}d ago`;
  }

  function statusClass(pct) {
    return pct <= 75 ? 'cuv-ok' : pct <= 100 ? 'cuv-warn' : 'cuv-danger';
  }

  // ── Storage ───────────────────────────────────────────────────────────

  async function loadAll() {
    const result = await chrome.storage.local.get([STORAGE_KEY, LAST_VISIT_KEY]);
    return {
      history:   result[STORAGE_KEY]    || [],
      lastVisit: result[LAST_VISIT_KEY] || null,
    };
  }

  function makeSnapshot(data) {
    const { quotas, plan } = data;
    const limit     = quotas.limits.premiumInteractions;
    const remaining = quotas.remaining.premiumInteractions;
    const used      = limit - remaining;
    return {
      date:      todayISO(),
      timestamp: new Date().toISOString(),
      used,
      limit,
      remaining,
      pct:       (used / limit) * 100,
      resetDate: quotas.resetDate,
      plan:      plan || null,
    };
  }

  async function persist(history, snapshot) {
    // Upsert today's entry in the daily history
    const idx = history.findIndex(e => e.date === snapshot.date);
    if (idx >= 0) history[idx] = snapshot;
    else history.push(snapshot);
    history.sort((a, b) => a.date.localeCompare(b.date));
    if (history.length > MAX_HISTORY) history.splice(0, history.length - MAX_HISTORY);

    // Save history and last-visit snapshot in one round-trip
    await chrome.storage.local.set({
      [STORAGE_KEY]:    history,
      [LAST_VISIT_KEY]: snapshot,
    });
    return history;
  }

  // ── Delta since last visit ────────────────────────────────────────────

  function buildDeltaHTML(current, lastVisit) {
    if (!lastVisit) return '';

    const ago = timeAgo(lastVisit.timestamp);

    // Billing period reset between visits
    if (lastVisit.resetDate !== current.resetDate) {
      return `
        <div class="cuv-delta cuv-delta-reset">
          <svg class="cuv-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M1.705 8.005a.75.75 0 0 1 .834.656 5.5 5.5 0 0 0 9.592 2.97l-1.204-1.204a.25.25 0 0 1 .177-.427h3.646a.25.25 0 0 1 .25.25v3.646a.25.25 0 0 1-.427.177l-1.38-1.38A7.002 7.002 0 0 1 1.05 8.84a.75.75 0 0 1 .654-.835ZM8 2.5a5.487 5.487 0 0 0-4.131 1.869l1.204 1.204A.25.25 0 0 1 4.896 6H1.25A.25.25 0 0 1 1 5.75V2.104a.25.25 0 0 1 .427-.177l1.38 1.38A7.002 7.002 0 0 1 14.95 7.16a.75.75 0 0 1-1.49.178A5.5 5.5 0 0 0 8 2.5Z"/>
          </svg>
          Period reset since last visit (${ago}) &nbsp;·&nbsp; now at <strong>${current.pct.toFixed(1)}%</strong> this period
        </div>
      `;
    }

    const deltaPct  = current.pct  - lastVisit.pct;
    const deltaUsed = current.used - lastVisit.used;

    if (deltaUsed === 0) {
      return `
        <div class="cuv-delta cuv-delta-neutral">
          No change since last visit &nbsp;·&nbsp; ${ago}
        </div>
      `;
    }

    const up      = deltaPct > 0;
    const sign    = up ? '+' : '−';
    const cls     = statusClass(current.pct);
    const arrowSvg = up
      ? '<path d="M3.47 7.78a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1-1.06 1.06L9 5.06v6.19a.75.75 0 0 1-1.5 0V5.06L5.53 7.78a.75.75 0 0 1-1.06 0Z"/>'
      : '<path d="M12.53 8.22a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L2.97 9.28a.75.75 0 0 1 1.06-1.06l1.97 1.97V3.75a.75.75 0 0 1 1.5 0v6.44l1.97-1.97a.75.75 0 0 1 1.06 0Z"/>';

    return `
      <div class="cuv-delta cuv-delta-change ${cls}">
        <svg class="cuv-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${arrowSvg}</svg>
        <strong>${sign}${Math.abs(deltaPct).toFixed(1)}%</strong>
        &nbsp;·&nbsp; ${sign}${fmt(Math.abs(deltaUsed))} requests
        &nbsp;·&nbsp; since last visit (${ago})
      </div>
    `;
  }

  // ── History chart ─────────────────────────────────────────────────────

  function buildHistoryHTML(history) {
    if (history.length < 2) {
      return '<p class="cuv-history-empty">Visit again tomorrow — history builds up one snapshot per day.</p>';
    }

    const recent = history.slice(-CHART_BARS);
    const maxPct  = Math.max(...recent.map(e => e.pct), 100);

    const limitLineBottom = ((100 / maxPct) * 100).toFixed(1);

    const barsHTML = recent.map((entry, i) => {
      const prev      = recent[i - 1];
      const isReset   = prev && prev.resetDate !== entry.resetDate;
      const heightPct = ((entry.pct / maxPct) * 100).toFixed(1);
      const cls       = statusClass(entry.pct);
      const tooltip   = `${entry.date}\n${entry.pct.toFixed(1)}% — ${fmt(entry.used)} of ${fmt(entry.limit)} used`;
      const resetMark = isReset
        ? `<div class="cuv-chart-reset" title="Period reset · ${fmtDateShort(entry.date)}"></div>`
        : '';
      return `${resetMark}<div class="cuv-chart-bar ${cls}" style="height:${heightPct}%" title="${tooltip}"></div>`;
    }).join('');

    const currentResetDate = recent[recent.length - 1].resetDate;
    const prevEntries      = history.filter(e => e.resetDate !== currentResetDate);
    let prevPeriodHTML     = '';

    if (prevEntries.length > 0) {
      const peak  = prevEntries.reduce((m, e) => e.pct > m.pct ? e : m);
      const first = prevEntries[0];
      const last  = prevEntries[prevEntries.length - 1];
      const cls   = statusClass(peak.pct);
      prevPeriodHTML = `
        <div class="cuv-prev-period">
          <span class="cuv-prev-label">Previous period</span>
          <span class="cuv-prev-range">${fmtDateShort(first.date)} – ${fmtDateShort(last.date)}</span>
          <span class="cuv-prev-stat">
            Peak <strong class="${cls}">${peak.pct.toFixed(1)}%</strong>
            &nbsp;·&nbsp;
            Closed at ${fmt(last.used)} / ${fmt(last.limit)}
          </span>
        </div>
      `;
    }

    const dayWord = recent.length === 1 ? 'day' : 'days';

    return `
      <div class="cuv-chart-wrap">
        <div class="cuv-chart-inner">
          <div class="cuv-chart-scale" style="bottom:${limitLineBottom}%">
            <span class="cuv-chart-scale-label">100%</span>
          </div>
          <div class="cuv-chart-bars">${barsHTML}</div>
        </div>
        <p class="cuv-chart-caption">${recent.length} ${dayWord} recorded · hover a bar for details</p>
      </div>
      ${prevPeriodHTML}
    `;
  }

  // ── Render ────────────────────────────────────────────────────────────

  function render(container, data, history, lastVisit) {
    const { quotas, plan } = data;
    const limit     = quotas.limits.premiumInteractions;
    const remaining = quotas.remaining.premiumInteractions;
    const used      = limit - remaining;
    const pct       = (used / limit) * 100;
    const isOver    = remaining < 0;
    const resetDate = fmtDate(quotas.resetDate);

    const cls       = statusClass(pct);
    const barWidth  = Math.min(pct, 100).toFixed(2);
    const overLabel = isOver ? 'Over limit' : 'Remaining';
    const overValue = isOver ? fmt(Math.abs(remaining)) : fmt(remaining);
    const overClass = isOver ? 'cuv-danger' : 'cuv-ok';

    const currentSnapshot = makeSnapshot(data);

    container.className = 'cuv-root';
    container.innerHTML = `
      <div class="cuv-header">
        <div class="cuv-title-group">
          <span class="cuv-title">Premium requests</span>
          ${plan ? `<span class="cuv-badge">${plan}</span>` : ''}
        </div>
        <span class="cuv-pct ${cls}">${pct.toFixed(1)}%</span>
      </div>

      <div class="cuv-track" title="${pct.toFixed(1)}% of limit used">
        <div class="cuv-fill ${cls}" style="width:${barWidth}%"></div>
      </div>

      ${buildDeltaHTML(currentSnapshot, lastVisit)}

      <div class="cuv-stats">
        <div class="cuv-stat">
          <span class="cuv-stat-label">Used</span>
          <span class="cuv-stat-value">${fmt(used)}</span>
        </div>
        <div class="cuv-stat">
          <span class="cuv-stat-label">Limit</span>
          <span class="cuv-stat-value">${fmt(limit)}</span>
        </div>
        <div class="cuv-stat">
          <span class="cuv-stat-label">${overLabel}</span>
          <span class="cuv-stat-value ${overClass}">${overValue}</span>
        </div>
      </div>

      <div class="cuv-footer">
        <span class="cuv-footer-item">
          <svg class="cuv-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Zm7-3.25v2.992l2.028.812a.75.75 0 0 1-.557 1.392l-2.5-1A.751.751 0 0 1 7 8.25v-3.5a.75.75 0 0 1 1.5 0Z"/>
          </svg>
          Resets ${resetDate}
        </span>
        <span class="cuv-pill ${quotas.overagesEnabled ? 'cuv-pill-on' : 'cuv-pill-off'}">
          Overages ${quotas.overagesEnabled ? 'enabled' : 'disabled'}
        </span>
        ${isOver ? `<span class="cuv-pill cuv-pill-danger">${fmt(Math.abs(remaining))} over limit</span>` : ''}
      </div>

      <details class="cuv-history" open>
        <summary class="cuv-history-summary">
          <svg class="cuv-history-chevron" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M4.427 7.427l3.396 3.396a.25.25 0 0 0 .354 0l3.396-3.396A.25.25 0 0 0 11.396 7H4.604a.25.25 0 0 0-.177.427Z"/>
          </svg>
          Usage history
        </summary>
        ${buildHistoryHTML(history)}
      </details>

      <p class="cuv-note">
        Please note that there may be a delay in the displayed usage percentage.
        The premium request entitlement for your plan will reset at the start of next month.
        To enable additional premium requests,
        <a href="/settings/billing/budgets" class="Link Link--underline">update your Copilot premium request budget</a>.
      </p>
    `;
  }

  // ── Bootstrap ─────────────────────────────────────────────────────────

  async function init() {
    try {
      const [container, response, { history, lastVisit }] = await Promise.all([
        waitForElement(TARGET_ID),
        fetch(ENTITLEMENT_URL, {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        }),
        loadAll(),
      ]);

      if (!response.ok) throw new Error('Entitlement API returned ' + response.status);

      const data           = await response.json();
      const snapshot       = makeSnapshot(data);
      const updatedHistory = await persist(history, snapshot);

      render(container, data, updatedHistory, lastVisit);
    } catch (err) {
      console.warn('[Copilot Usage Viewer]', err.message);
    }
  }

  init();
})();
