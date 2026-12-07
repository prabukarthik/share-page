// Read-only view of a shared trip. All data comes from the link and is treated as untrusted text.
(function () {
  const view = document.getElementById('view');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isPreview = location.protocol === 'chrome-extension:';

  function dayDate(start, i, opts) {
    if (!start) return '';
    const d = new Date(start + 'T00:00');
    if (isNaN(d)) return '';
    d.setDate(d.getDate() + i);
    return d.toLocaleDateString(undefined, opts);
  }

  function routeButtons(places, label) {
    const parts = TBShare.routeParts(places);
    if (places.length < 2) return '';
    return parts.map((pt, k) => `
      <a class="btn primary" href="${esc(pt.url)}" target="_blank" rel="noopener">
        ${esc(label)}${parts.length > 1 ? ` · part ${k + 1}` : ''} ↗
      </a>`).join('');
  }

  function placeItem(p, n) {
    const meta = [p.category, p.address].filter(Boolean).join(' · ');
    return `
      <li>
        ${n ? `<span class="num">${n}</span>` : '<span class="dot"></span>'}
        <div>
          <a class="pname" href="${esc(TBShare.placeLink(p))}" target="_blank" rel="noopener">${esc(p.name)}</a>
          ${meta ? `<div class="meta">${esc(meta)}</div>` : ''}
          ${p.note ? `<div class="pnote">${esc(p.note)}</div>` : ''}
        </div>
      </li>`;
  }

  function render(t) {
    document.title = `${t.name} · Trip Board`;
    const total = t.days.reduce((n, d) => n + d.length, 0) + t.ideas.length;
    const nDays = t.days.length;
    let when = `${nDays} ${nDays === 1 ? 'day' : 'days'} · ${total} ${total === 1 ? 'place' : 'places'}`;
    if (t.startDate) {
      const long = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
      when = dayDate(t.startDate, 0, long) + (nDays > 1 ? ' – ' + dayDate(t.startDate, nDays - 1, long) : '') + ' · ' + when;
    }
    const all = t.days.flat();
    const daysWithPlaces = t.days.filter((d) => d.length).length;

    view.innerHTML = `
      ${isPreview ? '<div class="banner"><strong>Preview.</strong> This is what friends see when they open your link.</div>' : ''}
      <h1>${esc(t.name)}</h1>
      <p class="sub">${esc(when)}</p>
      ${t.notes ? `<div class="notes">${esc(t.notes)}</div>` : ''}
      ${daysWithPlaces > 1 && all.length > 1 ? `
        <div class="full">
          <div class="btns">${routeButtons(all, 'Whole trip route')}</div>
          ${all.length > 10 ? '<span class="meta">Google Maps allows 10 stops per route, so the trip opens in parts. Each part starts where the last one ends.</span>' : ''}
        </div>` : ''}
      ${t.days.map((places, i) => `
        <section class="day">
          <div class="day-head">
            <div>
              <h2>Day ${i + 1}${t.startDate ? ' · ' + esc(dayDate(t.startDate, i, { weekday: 'short', day: 'numeric', month: 'short' })) : ''}</h2>
              <span class="count">${places.length} ${places.length === 1 ? 'place' : 'places'}</span>
            </div>
            <div class="btns">${routeButtons(places, 'Route')}</div>
          </div>
          ${places.length ? `<ol>${places.map((p, j) => placeItem(p, j + 1)).join('')}</ol>` : '<p class="empty-day">Nothing planned yet.</p>'}
        </section>`).join('')}
      ${t.ideas.length ? `
        <section class="day">
          <div class="day-head"><div><h2>Ideas</h2><span class="count">Not scheduled yet</span></div></div>
          <ul class="ideas">${t.ideas.map((p) => placeItem(p, 0)).join('')}</ul>
        </section>` : ''}
      <section class="cta">
        <h3>Plan your own trips with Trip Board</h3>
        <p>Save places from Google Maps, sort them into days, and share plans like this one. Free Chrome extension.</p>
        <div class="btns">
          ${TBShare.CONFIG.storeUrl ? `<a class="btn primary" href="${esc(TBShare.CONFIG.storeUrl)}" target="_blank" rel="noopener">Get Trip Board</a>` : ''}
          <button class="btn" id="copy-link" type="button">Copy this link</button>
        </div>
        <p class="meta">Already have Trip Board? Copy this link, then click <strong>Import shared trip</strong> on your board to get your own editable copy.</p>
      </section>`;

    const copy = document.getElementById('copy-link');
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        copy.textContent = 'Copied ✓';
      } catch {
        copy.textContent = 'Copy from the address bar';
      }
    });
  }

  function showError() {
    view.innerHTML = `
      <div class="error">
        <h1 style="font-size:22px;margin-top:0">This trip link isn't complete</h1>
        <p class="sub">Part of the link may have been cut off when it was sent. Ask your friend to share it again, or to copy the whole link.</p>
      </div>`;
  }

  async function load() {
    try {
      const trip = await TBShare.decode(TBShare.extractCode(location.hash));
      render(trip);
    } catch (e) {
      showError();
    }
  }

  window.addEventListener('hashchange', load);
  load();
})();
