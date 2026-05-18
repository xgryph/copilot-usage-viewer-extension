(function () {
  'use strict';

  const ENTITLEMENT_URL = 'https://github.com/github-copilot/chat/entitlement';
  const TARGET_ID = 'copilot-overages-usage';

  function waitForElement(id, timeout = 15000) {
    return new Promise((resolve, reject) => {
      const el = document.getElementById(id);
      if (el) return resolve(el);

      const observer = new MutationObserver(() => {
        const found = document.getElementById(id);
        if (found) {
          observer.disconnect();
          resolve(found);
        }
      });

      observer.observe(document.documentElement, { childList: true, subtree: true });

      setTimeout(() => {
        observer.disconnect();
        reject(new Error('Timed out waiting for #' + id));
      }, timeout);
    });
  }

  function fmt(n) {
    return Math.abs(n).toLocaleString();
  }

  function fmtDate(dateStr) {
    // Append time to avoid UTC-offset date-shifting
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function render(container, data) {
    const { quotas, plan } = data;
    const limit = quotas.limits.premiumInteractions;
    const remaining = quotas.remaining.premiumInteractions;
    const used = limit - remaining;
    const pct = (used / limit) * 100;
    const isOver = remaining < 0;
    const resetDate = fmtDate(quotas.resetDate);

    const statusClass = pct <= 75 ? 'cuv-ok' : pct <= 100 ? 'cuv-warn' : 'cuv-danger';
    const barWidth = Math.min(pct, 100).toFixed(2);

    const overLabel = isOver ? 'Over limit' : 'Remaining';
    const overValue = isOver ? fmt(Math.abs(remaining)) : fmt(remaining);
    const overClass = isOver ? 'cuv-danger' : 'cuv-ok';

    container.className = 'cuv-root';
    container.innerHTML = `
      <div class="cuv-header">
        <div class="cuv-title-group">
          <span class="cuv-title">Premium requests</span>
          ${plan ? `<span class="cuv-badge">${plan}</span>` : ''}
        </div>
        <span class="cuv-pct ${statusClass}">${pct.toFixed(1)}%</span>
      </div>

      <div class="cuv-track" title="${pct.toFixed(1)}% of limit used">
        <div class="cuv-fill ${statusClass}" style="width:${barWidth}%"></div>
      </div>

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

      <p class="cuv-note">
        Please note that there may be a delay in the displayed usage percentage.
        The premium request entitlement for your plan will reset at the start of next month.
        To enable additional premium requests,
        <a href="/settings/billing/budgets" class="Link Link--underline">update your Copilot premium request budget</a>.
      </p>
    `;
  }

  async function init() {
    try {
      const [container, response] = await Promise.all([
        waitForElement(TARGET_ID),
        fetch(ENTITLEMENT_URL, {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        }),
      ]);

      if (!response.ok) throw new Error('Entitlement API returned ' + response.status);

      const data = await response.json();
      render(container, data);
    } catch (err) {
      console.warn('[Copilot Usage Viewer]', err.message);
    }
  }

  init();
})();
