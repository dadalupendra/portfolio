export const TEAMS = [
  { id: 'biratnagar', name: 'Biratnagar Kings', short: 'BRK', colour: '#efbc4b', place: 'Biratnagar' },
  { id: 'chitwan', name: 'Chitwan Rhinos', short: 'CWR', colour: '#f27d42', place: 'Chitwan' },
  { id: 'janakpur', name: 'Janakpur Bolts', short: 'JNB', colour: '#e95e98', place: 'Janakpur' },
  { id: 'karnali', name: 'Karnali Yaks', short: 'KRY', colour: '#64b8de', place: 'Karnali' },
  { id: 'kathmandu', name: 'Kathmandu Gorkhas', short: 'KTG', colour: '#b09bea', place: 'Kathmandu' },
  { id: 'lumbini', name: 'Lumbini Lions', short: 'LBL', colour: '#e6ca67', place: 'Lumbini' },
  { id: 'pokhara', name: 'Pokhara Avengers', short: 'PKA', colour: '#4bc5b9', place: 'Pokhara' },
  { id: 'sudurpaschim', name: 'Sudurpaschim Royals', short: 'SPR', colour: '#da705f', place: 'Sudurpaschim' },
];
export const EVENTS = ['0', '1', '2', '3', '4', '6', 'W', 'WD', 'NB', 'LB'];
export class AppError extends Error { constructor(status, message) { super(message); this.status = status; } }
export function teamName(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 60 || /[\u0000-\u001f\u007f]/.test(value)) throw new AppError(400, 'Enter a team name of 1–60 characters.');
  return value.trim();
}
export function newMatch(input) {
  const home = teamName(input.home), away = teamName(input.away);
  if (home.toLowerCase() === away.toLowerCase()) throw new AppError(400, 'Choose two different team names.');
  if (!Number.isInteger(input.overs) || input.overs < 1 || input.overs > 50) throw new AppError(400, 'Overs must be a whole number from 1 to 50.');
  return { home, away, overs: input.overs, currentInnings: 0, innings: [[], []], ended: [false, false] };
}
export function inningsScore(events) {
  let runs = 0, wickets = 0, balls = 0, extras = 0;
  for (const event of events) {
    if (!EVENTS.includes(event)) throw new AppError(400, 'Unknown scoring event.');
    if (event === 'WD' || event === 'NB') { runs++; extras++; }
    else { balls++; if (event === 'W') wickets++; else if (event === 'LB') { runs++; extras++; } else runs += Number(event); }
  }
  return { runs, wickets, balls, extras, overs: `${Math.floor(balls / 6)}.${balls % 6}`, runRate: balls ? (runs * 6 / balls).toFixed(2) : '0.00' };
}
export function matchScore(doc) {
  const innings = doc.innings.map(inningsScore);
  const finished = (i) => doc.ended[i] || innings[i].balls >= doc.overs * 6 || innings[i].wickets >= 10;
  const target = innings[0].runs + 1, chased = doc.currentInnings === 1 && innings[1].runs >= target;
  const complete = doc.currentInnings === 1 && (chased || finished(1));
  let result = null;
  if (complete) result = chased ? `${doc.away} won by ${10 - innings[1].wickets} wickets` : innings[0].runs === innings[1].runs ? 'Match tied' : `${doc.home} won by ${innings[0].runs - innings[1].runs} runs`;
  return { innings, target: doc.currentInnings === 1 ? target : null, complete, currentFinished: finished(doc.currentInnings) || chased, result };
}
export function applyCommand(original, command) {
  const doc = structuredClone(original), score = matchScore(doc), i = doc.currentInnings;
  if (command.action === 'ball') {
    if (!EVENTS.includes(command.event)) throw new AppError(400, 'Unknown scoring event.');
    if (score.currentFinished) throw new AppError(409, 'This innings is finished. Start the next innings or undo a ball.');
    if (doc.innings[i].length >= 1500) throw new AppError(409, 'This innings has reached the supported event limit.');
    doc.innings[i].push(command.event);
  } else if (command.action === 'undo') {
    if (!doc.innings[i].length) throw new AppError(409, 'There is no ball to undo in this innings.');
    doc.innings[i].pop(); doc.ended[i] = false;
  } else if (command.action === 'end') {
    if (doc.ended[i]) throw new AppError(409, 'This innings is already closed.');
    doc.ended[i] = true;
  } else if (command.action === 'next') {
    if (i !== 0 || !score.currentFinished) throw new AppError(409, 'Close the first innings before starting the chase.');
    doc.currentInnings = 1; doc.ended[0] = true;
  } else throw new AppError(400, 'Unknown scorebook action.');
  return doc;
}
export const FEED_URL = 'https://static.cricinfo.com/rss/livescores.xml';
const decode = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, '').replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (_, n) => {
  const c = n[0].toLowerCase() === 'x' ? parseInt(n.substring(1), 16) : Number(n); return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : '';
}).replace(/&(amp|lt|gt|quot|apos);/g, (_, x) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[x]).trim();
export function parseFeed(xml) {
  if (typeof xml !== 'string' || xml.length > 1_000_000 || !/<rss\b/i.test(xml) || !/<channel\b/i.test(xml) || !/<\/rss>/i.test(xml) || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('Invalid score feed');
  const items = [];
  for (const match of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const field = (name) => decode((match[1].match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i')) || [,''])[1]);
    const title = field('title').substring(0, 500), description = field('description').substring(0, 800), link = field('link');
    let url; try { url = new URL(link); } catch { continue; }
    if (!['https:', 'http:'].includes(url.protocol) || !['www.espncricinfo.com', 'www.cricinfo.com', 'espncricinfo.com', 'cricinfo.com', 'static.cricinfo.com'].includes(url.hostname)) continue;
    const text = (title + ' ' + description).toLowerCase(), matchedTeams = TEAMS.filter((t) => text.includes(t.name.toLowerCase()));
    const explicitNpl = /\bnepal premier league\b/i.test(text);
    // RSS has no structured competition or match status. Do not invent either.
    if (!explicitNpl && matchedTeams.length < 2) continue;
    url.protocol = 'https:';
    if (!title || items.some((x) => x.url === url.href)) continue;
    items.push({ title, description, url: url.href, teamIds: matchedTeams.map((x) => x.id), classification: explicitNpl ? 'competition-name' : 'team-name-match', status: 'provider-report' });
  }
  return items;
}
