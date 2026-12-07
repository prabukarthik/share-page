// Trip Board – snapshot sharing.
// The whole trip is compressed into the part of the link after "#",
// which browsers never send to any server. No backend needed.
(function (g) {
  // ===== Set these after you publish the sharing page (see README → "Set up sharing") =====
  const CONFIG = {
    pageUrl: '',   // e.g. 'https://your-username.github.io/trip-board-share/'
    storeUrl: ''   // your Chrome Web Store listing, once it's live
  };
  // ======================================================================================

  const MAX_STOPS = 10;
  const VERSION = '1';
  const r5 = (x) => (typeof x === 'number' && isFinite(x) ? Math.round(x * 1e5) / 1e5 : null);

  // ---- packing ----
  function packPlace(p, notes) {
    const a = [p.name || '', p.address || '', p.category || '', r5(p.lat), r5(p.lng), notes ? (p.note || '') : ''];
    while (a.length > 1 && (a[a.length - 1] === '' || a[a.length - 1] == null)) a.pop();
    return a;
  }
  function pack(trip, notes) {
    return {
      v: 1,
      n: trip.name || 'Trip',
      s: trip.startDate || '',
      o: notes ? (trip.notes || '') : '',
      d: trip.days.map((d) => d.places.map((p) => packPlace(p, notes))),
      i: trip.ideas.map((p) => packPlace(p, notes))
    };
  }

  // ---- validation of untrusted link data ----
  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  function cleanPlace(a) {
    a = Array.isArray(a) ? a : [];
    const lat = typeof a[3] === 'number' && Math.abs(a[3]) <= 90 ? a[3] : null;
    const lng = typeof a[4] === 'number' && Math.abs(a[4]) <= 180 ? a[4] : null;
    return {
      name: str(a[0], 200) || 'Untitled place',
      address: str(a[1], 300),
      category: str(a[2], 100),
      lat: lat != null && lng != null ? lat : null,
      lng: lat != null && lng != null ? lng : null,
      note: str(a[5], 2000)
    };
  }
  function clean(p) {
    if (!p || typeof p !== 'object' || p.v !== 1) throw new Error('Unknown format');
    let budget = 300; // max places
    const take = (arr) => (Array.isArray(arr) ? arr : []).slice(0, Math.max(0, budget)).map((x) => { budget--; return cleanPlace(x); });
    const days = (Array.isArray(p.d) ? p.d : []).slice(0, 60).map(take);
    return {
      name: str(p.n, 80) || 'Shared trip',
      startDate: /^\d{4}-\d{2}-\d{2}$/.test(p.s) ? p.s : '',
      notes: str(p.o, 5000),
      days: days.length ? days : [[]],
      ideas: take(p.i)
    };
  }

  // ---- compression + base64url ----
  async function deflate(text) {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function inflate(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const text = await new Response(stream).text();
    if (text.length > 1000000) throw new Error('Too large');
    return text;
  }
  function toB64u(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function fromB64u(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function encode(trip, opts = {}) {
    const json = JSON.stringify(pack(trip, opts.notes !== false));
    return VERSION + '.' + toB64u(await deflate(json));
  }
  async function decode(code) {
    const m = String(code || '').match(/^1\.([A-Za-z0-9_-]+)$/);
    if (!m) throw new Error('Not a Trip Board code');
    return clean(JSON.parse(await inflate(fromB64u(m[1]))));
  }
  function extractCode(input) {
    const s = String(input || '').trim();
    const m = s.match(/[#&]t=([A-Za-z0-9._-]+)/);
    if (m) return m[1];
    if (/^1\.[A-Za-z0-9_-]+$/.test(s)) return s;
    throw new Error('No trip in this link');
  }
  const makeLink = (base, code) => base.replace(/#.*$/, '') + '#t=' + code;

  // ---- Google Maps links (same rules as the extension) ----
  function placeQuery(p) {
    if (p.address) return `${p.name}, ${p.address}`;
    if (p.lat != null && p.lng != null) return `${p.lat},${p.lng}`;
    return p.name;
  }
  const placeLink = (p) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(placeQuery(p));
  function routeLink(places) {
    const stops = places.slice(0, MAX_STOPS);
    if (!stops.length) return null;
    if (stops.length === 1) return placeLink(stops[0]);
    const q = stops.map(placeQuery);
    const params = new URLSearchParams({ api: '1', origin: q[0], destination: q[q.length - 1] });
    if (q.length > 2) params.set('waypoints', q.slice(1, -1).join('|'));
    return 'https://www.google.com/maps/dir/?' + params.toString();
  }
  function routeParts(places) {
    if (!places.length) return [];
    if (places.length <= MAX_STOPS) return [{ start: 0, end: places.length - 1, url: routeLink(places) }];
    const parts = [];
    for (let s = 0; s < places.length - 1; s += MAX_STOPS - 1) {
      const e = Math.min(s + MAX_STOPS - 1, places.length - 1);
      parts.push({ start: s, end: e, url: routeLink(places.slice(s, e + 1)) });
    }
    return parts;
  }

  g.TBShare = { CONFIG, encode, decode, extractCode, makeLink, placeLink, routeParts };
})(typeof window !== 'undefined' ? window : self);
