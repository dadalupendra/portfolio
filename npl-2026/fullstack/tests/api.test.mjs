import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handleApi, loadFeed } from '../lib/api.mjs';
import { newMatch, applyCommand, matchScore, inningsScore, parseFeed } from '../lib/cricket.mjs';
const alice = { userId: 'test-alice', displayName: 'Test Alice' }, bob = { userId: 'test-bob', displayName: 'Test Bob' };
const sourceXml = '<rss><channel><item><title>Biratnagar Kings 4/0 v Chitwan Rhinos</title><link>https://www.espncricinfo.com/ci/engine/match/test-fixture.html</link><description>Test fixture only</description></item></channel></rss>';
function database(file = ':memory:', migrate = true) {
  const sqlite = new DatabaseSync(file);
  if (migrate) for (const f of readdirSync(new URL('../drizzle/', import.meta.url)).filter((f) => f.endsWith('.sql')).sort()) sqlite.exec(readFileSync(new URL('../drizzle/' + f, import.meta.url), 'utf8'));
  return { sqlite, prepare(sql) { const stmt = sqlite.prepare(sql); let args = []; return { bind(...values) { args = values; return this; }, async first() { return stmt.get(...args) || null; }, async all() { return { results: stmt.all(...args) }; }, async run() { const result = stmt.run(...args); return { meta: { changes: Number(result.changes) } }; } }; } };
}
function request(path, method = 'GET', data, origin = 'https://npl.test') { return new Request('https://npl.test/api/' + path, { method, headers: { Origin: origin, 'Content-Type': 'application/json' }, body: data === undefined ? undefined : JSON.stringify(data) }); }
async function call(db, path, method = 'GET', data, user = alice, origin) { const r = await handleApi(request(path, method, data, origin), { db, user, now: 1700000000000 }); return { status: r.status, data: await r.json() }; }
const match = () => ({ id: crypto.randomUUID(), home: 'Test East', away: 'Test West', overs: 1 });

test('legal balls, wickets and extras use the displayed scoring rules', () => {
  assert.deepEqual(inningsScore(['4', 'WD', 'NB', 'LB', 'W', '0', '6', '1']), { runs: 14, wickets: 1, balls: 6, extras: 3, overs: '1.0', runRate: '14.00' });
});
test('two-innings result, limits and undo are authoritative', () => {
  let doc = newMatch(match());
  for (const event of ['4','0','0','0','0','0']) doc = applyCommand(doc, { action: 'ball', event });
  assert.throws(() => applyCommand(doc, { action: 'ball', event: '6' }), /finished/);
  doc = applyCommand(doc, { action: 'next' }); doc = applyCommand(doc, { action: 'ball', event: '6' });
  assert.equal(matchScore(doc).result, 'Test West won by 10 wickets');
  doc = applyCommand(doc, { action: 'undo' }); assert.equal(matchScore(doc).complete, false);
  for (const event of ['4','0','0','0','0','0']) doc = applyCommand(doc, { action: 'ball', event });
  assert.equal(matchScore(doc).result, 'Match tied');
});
test('invalid configuration and commands cannot alter a session', () => {
  assert.throws(() => newMatch({ home: 'A', away: 'a', overs: 20 }));
  for (const overs of [0, 51, 1.5, '20']) assert.throws(() => newMatch({ home: 'A', away: 'B', overs }));
  const doc = newMatch(match()); assert.throws(() => applyCommand(doc, { action: 'ball', event: '100' }));
  assert.throws(() => applyCommand(doc, { action: 'next' })); assert.equal(doc.innings[0].length, 0);
});
test('database health and anonymous identity are distinct from private records', async () => {
  const db = database(); assert.equal((await call(db, 'health', 'GET', undefined, null)).status, 200);
  assert.equal((await call(db, 'me', 'GET', undefined, null)).data.signedIn, false);
  for (const path of ['preferences','favourites','sessions']) assert.equal((await call(db, path, 'GET', undefined, null)).status, 401);
  assert.equal((await call(db, 'sessions','POST',match(),null)).status, 401); db.sqlite.close();
});
test('same-origin checks and body validation reject unsafe writes', async () => {
  const db = database(); assert.equal((await call(db,'sessions','POST',match(),alice,'https://evil.test')).status,403);
  assert.equal((await call(db,'preferences','PUT',{ language:'xx',theme:'dark' })).status,400);
  const big = await handleApi(new Request('https://npl.test/api/sessions',{method:'POST',headers:{Origin:'https://npl.test','Content-Type':'application/json'},body:JSON.stringify({junk:'a'.repeat(17000)})}), {db,user:alice}); assert.equal(big.status,413);
  const bad = await handleApi(new Request('https://npl.test/api/sessions',{method:'POST',headers:{Origin:'https://npl.test','Content-Type':'application/json'},body:'{bad'}), {db,user:alice}); assert.equal(bad.status,400); db.sqlite.close();
});
test('favourites and preferences persist and belong to one user', async () => {
  const folder=mkdtempSync(join(tmpdir(),'npl-db-')), path=join(folder,'test.sqlite'); let db=database(path);
  assert.equal((await call(db,'favourites/karnali','PUT',{favourite:true})).status,200);
  await call(db,'favourites/karnali','PUT',{favourite:true});
  await call(db,'preferences','PUT',{language:'ne',theme:'light'});
  db.sqlite.close(); db=database(path,false);
  assert.deepEqual((await call(db,'favourites')).data.teamIds,['karnali']);
  assert.deepEqual((await call(db,'preferences')).data,{language:'ne',theme:'light'});
  assert.deepEqual((await call(db,'favourites','GET',undefined,bob)).data.teamIds,[]);
  assert.equal((await call(db,'favourites/unknown','PUT',{favourite:true})).status,400);
  await call(db,'favourites/karnali','PUT',{favourite:false}); assert.deepEqual((await call(db,'favourites')).data.teamIds,[]);
  db.sqlite.close(); rmSync(folder,{recursive:true});
});
test('session retries are idempotent; ownership and optimistic concurrency hold', async () => {
  const db=database(), input=match();
  assert.equal((await call(db,'sessions','POST',input)).status,201);
  assert.equal((await call(db,'sessions','POST',input)).data.revision,0);
  assert.equal((await call(db,'sessions')).data.sessions.length,1);
  assert.equal((await call(db,'sessions/'+input.id,'GET',undefined,bob)).status,404);
  assert.equal((await call(db,'sessions','POST',input,bob)).status,404);
  const results=await Promise.all([call(db,'sessions/'+input.id,'PATCH',{action:'ball',event:'4',revision:0}),call(db,'sessions/'+input.id,'PATCH',{action:'ball',event:'6',revision:0})]);
  assert.deepEqual(results.map((r)=>r.status).sort(),[200,409]);
  const final=(await call(db,'sessions/'+input.id)).data;assert.equal(final.revision,1);assert.equal(final.document.innings[0].length,1);
  assert.equal((await call(db,'sessions/'+input.id,'PATCH',{action:'ball',event:'4',revision:1},bob)).status,404);
  db.sqlite.close();
});
test('session pagination does not drop records with equal timestamps', async () => {
  const db=database(); for(let n=0;n<24;n++) await call(db,'sessions','POST',match());
  const first=(await call(db,'sessions')).data;assert.equal(first.sessions.length,20);assert.ok(first.nextCursor);
  const second=(await call(db,'sessions?cursor='+encodeURIComponent(first.nextCursor))).data;
  assert.equal(second.sessions.length,4);assert.equal(new Set([...first.sessions,...second.sessions].map((s)=>s.id)).size,24);assert.equal(second.nextCursor,null);
  db.sqlite.close();
});
test('RSS matches conservatively, rejects hostile content, and never invents live status', () => {
  const rows=parseFeed(sourceXml);assert.equal(rows.length,1);assert.equal(rows[0].classification,'team-name-match');assert.equal(rows[0].status,'provider-report');
  assert.equal(parseFeed(sourceXml.replace('Chitwan Rhinos','India')).length,0);
  assert.equal(parseFeed(sourceXml.replace('www.espncricinfo.com','evil.test')).length,0);
  assert.throws(()=>parseFeed('<html>blocked</html>'));assert.throws(()=>parseFeed('<!DOCTYPE x>'+sourceXml));
  assert.deepEqual(parseFeed('<rss><channel></channel></rss>'),[]);
});
test('feed TTL prevents repeated fetches and preserves the last successful timestamp on failure', async () => {
  const db=database();let calls=0;const fetcher=async()=>{calls++;return new Response(sourceXml,{headers:{'Content-Type':'application/xml'}});};
  const a=await loadFeed(db,fetcher,1700000000000);assert.equal(a.status,'available');
  await loadFeed(db,fetcher,1700000020000);assert.equal(calls,1);
  const failed=await loadFeed(db,async()=>{throw new Error('offline');},1700000070000);
  assert.equal(failed.status,'stale');assert.equal(failed.fetchedAt,a.fetchedAt);assert.deepEqual(failed.items,a.items);
  db.sqlite.close();
});
test('empty and unavailable providers do not become fabricated match records', async () => {
  const db=database();const empty=await loadFeed(db,async()=>new Response('<rss><channel></channel></rss>',{headers:{'Content-Type':'application/xml'}}),1700000000000);
  assert.equal(empty.status,'empty');assert.equal(empty.items.length,0);db.sqlite.close();
  const other=database();const unavailable=await loadFeed(other,async()=>new Response('blocked',{status:403}),1700000000000);
  assert.equal(unavailable.status,'unavailable');assert.equal(unavailable.fetchedAt,null);assert.equal(unavailable.items.length,0);other.sqlite.close();
});
test('PWA caches only named non-personal assets and has install icons', () => {
  const manifest=JSON.parse(readFileSync(new URL('../public/manifest.webmanifest',import.meta.url),'utf8'));
  assert.equal(manifest.display,'standalone');for(const icon of manifest.icons) assert.ok(readFileSync(new URL('../public'+icon.src,import.meta.url)).length>100);
  const sw=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');assert.ok(sw.includes("url.pathname.startsWith('/api/')"));assert.ok(sw.includes('response.redirected'));
  assert.ok(!sw.includes('cache.put(request'));assert.ok(!sw.includes("cache.put('/'"));
});
