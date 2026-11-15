import { AppError, TEAMS, FEED_URL, parseFeed, newMatch, applyCommand, matchScore } from './cricket.mjs';
const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const uuid = (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const present = (r) => ({ id: r.id, document: JSON.parse(r.document), revision: r.revision, createdAt: r.created_at, updatedAt: r.updated_at, score: matchScore(JSON.parse(r.document)) });
async function readTextLimited(response, limit) {
  if (Number(response.headers.get('content-length')) > limit) throw new AppError(413, 'Request too large.');
  const reader = response.body?.getReader(); if (!reader) throw new AppError(400, 'A body is required.');
  let bytes = 0, text = ''; const decoder = new TextDecoder();
  while (true) { const c = await reader.read(); if (c.done) break; bytes += c.value.byteLength; if (bytes > limit) { await reader.cancel(); throw new AppError(413, 'Request too large.'); } text += decoder.decode(c.value, { stream: true }); }
  return text + decoder.decode();
}
async function body(request) {
  if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) throw new AppError(415, 'Send JSON.');
  const text = await readTextLimited(request, 16384);
  try { const v = JSON.parse(text); if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(); return v; } catch { throw new AppError(400, 'Invalid JSON object.'); }
}
export async function loadFeed(db, fetcher, now) {
  await db.prepare("INSERT INTO feed_cache (key) VALUES ('npl-live') ON CONFLICT(key) DO NOTHING").run();
  let row = await db.prepare("SELECT * FROM feed_cache WHERE key = 'npl-live'").first();
  if (row.next_attempt <= now) {
    const claim = await db.prepare("UPDATE feed_cache SET next_attempt = ?, last_attempt = ? WHERE key = 'npl-live' AND next_attempt <= ?").bind(now + 60_000, now, now).run();
    if (claim.meta.changes) {
      try {
        const r = await fetcher(FEED_URL, { headers: { Accept: 'application/rss+xml, application/xml, text/xml' }, signal: AbortSignal.timeout(8000), redirect: 'error' });
        if (!r.ok || !/(xml|rss)/i.test(r.headers.get('content-type') || '')) throw new Error('Provider unavailable');
        const items = parseFeed(await readTextLimited(r, 1_000_000));
        await db.prepare("UPDATE feed_cache SET payload = ?, last_success = ?, failed = 0 WHERE key = 'npl-live'").bind(JSON.stringify(items), now).run();
      } catch { await db.prepare("UPDATE feed_cache SET failed = 1, next_attempt = ? WHERE key = 'npl-live'").bind(now + 300_000).run(); }
      row = await db.prepare("SELECT * FROM feed_cache WHERE key = 'npl-live'").first();
    }
  }
  const items = JSON.parse(row.payload), stale = Boolean(row.failed || (row.last_success && now - row.last_success > 90_000));
  return { items, status: !row.last_success ? 'unavailable' : stale ? 'stale' : items.length ? 'available' : 'empty', fetchedAt: row.last_success, checkedAt: row.last_attempt, stale, source: { name: 'ESPNcricinfo RSS', url: FEED_URL }, note: 'Entries are matched by competition name or two full franchise names. RSS does not provide a structured NPL identifier or verified live status. An empty feed does not prove there are no matches.' };
}
/** @param {Request} request @param {any} options */
export async function handleApi(request, { db, user = null, fetcher = fetch, now = Date.now() }) {
  try {
    const url = new URL(request.url), path = url.pathname.replace(/\/$/, ''), method = request.method;
    if (!['GET', 'POST', 'PATCH', 'PUT'].includes(method)) return reply({ error: 'Method not allowed.' }, 405);
    if (method !== 'GET') {
      if (request.headers.get('origin') !== url.origin || request.headers.get('sec-fetch-site') === 'cross-site') throw new AppError(403, 'This action must come from the app.');
      if (!user?.userId) throw new AppError(401, 'Sign in to save your data.');
    }
    if (path === '/api/me' && method === 'GET') return reply({ signedIn: Boolean(user?.userId), name: user?.displayName || null, userId: user?.userId || null });
    if (path === '/api/teams' && method === 'GET') return reply({ teams: TEAMS });
    if (!db) throw new AppError(503, 'Database is temporarily unavailable.');
    if (path === '/api/health' && method === 'GET') { await db.prepare('SELECT 1 AS ready').first(); return reply({ ok: true, database: 'connected', service: 'npl-fullstack' }); }
    if (path === '/api/feed' && method === 'GET') return reply(await loadFeed(db, fetcher, now));
    if (!user?.userId) throw new AppError(401, 'Sign in to save your data.');
    const owner = user.userId;
    if (path === '/api/preferences' && method === 'GET') return reply(await db.prepare('SELECT language, theme FROM preferences WHERE user_id = ?').bind(owner).first() || { language: 'en', theme: 'dark' });
    if (path === '/api/preferences' && method === 'PUT') {
      const d = await body(request);
      if (!['ne', 'en'].includes(d.language) || !['dark', 'light'].includes(d.theme)) throw new AppError(400, 'Choose a supported language and theme.');
      await db.prepare('INSERT INTO preferences (user_id, language, theme, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET language=excluded.language, theme=excluded.theme, updated_at=excluded.updated_at').bind(owner, d.language, d.theme, now).run();
      return reply({ language: d.language, theme: d.theme });
    }
    if (path === '/api/favourites' && method === 'GET') { const rows = await db.prepare('SELECT team_id FROM favourites WHERE user_id = ? ORDER BY created_at, team_id').bind(owner).all(); return reply({ teamIds: rows.results.map((x) => x.team_id) }); }
    if (path.startsWith('/api/favourites/') && method === 'PUT') {
      const teamId = path.substring('/api/favourites/'.length), d = await body(request);
      if (!TEAMS.some((t) => t.id === teamId) || typeof d.favourite !== 'boolean') throw new AppError(400, 'Unknown team or favourite selection.');
      if (d.favourite) await db.prepare('INSERT INTO favourites (user_id, team_id, created_at) VALUES (?, ?, ?) ON CONFLICT(user_id, team_id) DO NOTHING').bind(owner, teamId, now).run();
      else await db.prepare('DELETE FROM favourites WHERE user_id = ? AND team_id = ?').bind(owner, teamId).run();
      return reply({ teamId, favourite: d.favourite });
    }
    if (path === '/api/sessions' && method === 'GET') {
      let query = 'SELECT * FROM score_sessions WHERE user_id = ?', values = [owner];
      const cursor = url.searchParams.get('cursor');
      if (cursor) { const [timestamp, id, extra] = cursor.split('~'); const t = Number(timestamp); if (extra || !Number.isSafeInteger(t) || t < 0 || !uuid(id)) throw new AppError(400, 'Invalid page cursor.'); query += ' AND (updated_at < ? OR (updated_at = ? AND id < ?))'; values.push(t, t, id); }
      const rows = (await db.prepare(query + ' ORDER BY updated_at DESC, id DESC LIMIT 21').bind(...values).all()).results;
      const more = rows.length > 20; if (more) rows.pop(); const last = rows.at(-1);
      return reply({ sessions: rows.map(present), nextCursor: more && last ? `${last.updated_at}~${last.id}` : null });
    }
    if (path === '/api/sessions' && method === 'POST') {
      const d = await body(request); if (!uuid(d.id)) throw new AppError(400, 'A unique session ID is required.'); const doc = newMatch(d);
      await db.prepare('INSERT INTO score_sessions (id, user_id, document, revision, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?) ON CONFLICT(id) DO NOTHING').bind(d.id, owner, JSON.stringify(doc), now, now).run();
      const row = await db.prepare('SELECT * FROM score_sessions WHERE id = ? AND user_id = ?').bind(d.id, owner).first();
      if (!row) throw new AppError(404, 'Session not found.'); return reply(present(row), 201);
    }
    if (/^\/api\/sessions\/[^/]+$/.test(path) && ['GET', 'PATCH'].includes(method)) {
      const id = path.substring('/api/sessions/'.length); if (!uuid(id)) throw new AppError(404, 'Session not found.');
      const row = await db.prepare('SELECT * FROM score_sessions WHERE id = ? AND user_id = ?').bind(id, owner).first();
      if (!row) throw new AppError(404, 'Session not found.'); if (method === 'GET') return reply(present(row));
      const d = await body(request);
      if (!Number.isInteger(d.revision) || d.revision < 0) throw new AppError(400, 'A valid revision is required.');
      if (d.revision !== row.revision) throw new AppError(409, 'This session changed on another device. Reload it before scoring.');
      const updated = applyCommand(JSON.parse(row.document), d);
      const result = await db.prepare('UPDATE score_sessions SET document = ?, revision = revision + 1, updated_at = ? WHERE id = ? AND user_id = ? AND revision = ?').bind(JSON.stringify(updated), now, id, owner, d.revision).run();
      if (!result.meta.changes) throw new AppError(409, 'This session changed on another device. Reload it before scoring.');
      return reply(present({ ...row, document: JSON.stringify(updated), revision: row.revision + 1, updated_at: now }));
    }
    return reply({ error: 'Not found.' }, 404);
  } catch (error) {
    if (error instanceof AppError) return reply({ error: error.message }, error.status);
    console.error('NPL API request failed', error instanceof Error ? error.name : 'Error');
    return reply({ error: 'The service could not complete this request. Please try again.' }, 503);
  }
}
