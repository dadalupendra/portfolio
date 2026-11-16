'use client';

import { useEffect, useState } from 'react';
import { TEAMS } from '../../lib/cricket.mjs';
import directory from '../../lib/squad-directory.json';
import { TeamLogo, teamMedia } from '../team-logo';

type Player = {
  team: string;
  name: string;
  url: string;
  role: string | null;
  image: string | null;
  source: string | null;
};

function Portrait({ player, nepali }: { player: Player; nepali: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="portrait">
      {player.image && !failed ? (
        <img
          src={player.image} alt={player.name} loading="lazy" decoding="async"
          width={96} height={96} referrerPolicy="no-referrer" onError={() => setFailed(true)}
        />
      ) : (
        <>
          <span aria-hidden="true">{player.name.split(/\s+/).slice(0, 2).map((word) => word[0]).join('')}</span>
          <small>{nepali ? 'फोटो उपलब्ध छैन' : 'Photo unavailable'}</small>
        </>
      )}
    </div>
  );
}

export default function SquadDirectory() {
  const [query, setQuery] = useState('');
  const [teamId, setTeamId] = useState('');
  const [nepali, setNepali] = useState(false);

  useEffect(() => {
    const team = window.location.hash.slice(1);
    if (TEAMS.some((entry) => entry.id === team)) setTeamId(team);
    try {
      const preferences = JSON.parse(localStorage.getItem('npl_preferences_v1') || '{}');
      setNepali(preferences.language === 'ne');
      document.documentElement.dataset.theme = preferences.theme === 'light' ? 'light' : 'dark';
    } catch {}
  }, []);

  const t = (en: string, ne: string) => nepali ? ne : en;
  const normalize = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const match = normalize(query);
  const players: Player[] = directory.players;
  const groups = TEAMS.filter((team) => !teamId || team.id === teamId).map((team) => ({
    team,
    players: players.filter((player) =>
      player.team === team.id && (!match || normalize(player.name).includes(match))),
  })).filter((group) => group.players.length);
  const shown = groups.reduce((count, group) => count + group.players.length, 0);

  return (
    <main className="squads-main">
      <nav className="squads-nav" aria-label={t('Site navigation', 'साइट नेभिगेसन')}>
        <a className="text-link" href="/">{t('← NPL home', '← NPL गृहपृष्ठ')}</a>
        <a className="text-link" href="/archive.html?view=squads">{t('Season archive', 'सिजन अभिलेख')} ↗</a>
      </nav>
      <h1 className="page-title">{t('Teams & player photos', 'टोली र खेलाडीका फोटो')}</h1>
      <p className="intro">{t('NPL 2026. Browse squads and open each player’s source profile.', 'NPL २०२६। टोली छान्नुहोस् र खेलाडीको स्रोत प्रोफाइल खोल्नुहोस्।')}</p>
      <div className="squad-filters">
        <label>
          {t('Find a player', 'खेलाडी खोज्नुहोस्')}
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder={t('Player name', 'खेलाडीको नाम')} />
        </label>
        <label>
          {t('Team', 'टोली')}
          <select value={teamId} onChange={(event) => setTeamId(event.target.value)}>
            <option value="">{t('All teams', 'सबै टोली')}</option>
            {TEAMS.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
          </select>
        </label>
      </div>
      <p className="caption" role="status">{shown} {t('players shown', 'खेलाडी देखाइएका छन्')}</p>
      {!shown && <p className="notice">{t('No players match this search.', 'खोजीसँग मिल्ने खेलाडी भेटिएनन्।')}</p>}
      {groups.map(({ team, players: roster }) => (
        <section className="panel squad-section" aria-label={team.name} key={team.id} id={team.id}>
          <header className="squad-heading">
            <TeamLogo team={team} large />
            <div>
              <h2>{team.name}</h2>
              <a className="text-link" href={teamMedia[team.id].source} target="_blank" rel="noreferrer">
                {t('Team source', 'टोलीको स्रोत')} ↗
              </a>
            </div>
          </header>
          <ul className="squad-grid">
            {roster.map((player) => (
              <li className="squad-player" key={player.url}>
                <a className="player-profile" href={player.url} target="_blank" rel="noreferrer">
                  <Portrait player={player} nepali={nepali} />
                  <strong>{player.name}</strong>
                  {player.role && <small>{player.role}</small>}
                </a>
                {player.image && player.source && (
                  <a className="photo-source" href={player.source} target="_blank" rel="noreferrer">
                    {t('Photo source', 'फोटोको स्रोत')} ↗
                  </a>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <footer>
        <span>{t('Squad listings and match appearances may differ.', 'टोली सूची र खेलमा सहभागी खेलाडी फरक हुन सक्छन्।')}</span>
        <a href="https://www.cricpointer.com/players" target="_blank" rel="noreferrer">CricPointer roster ↗</a>
        <a href="https://www.espncricinfo.com/live-cricket-score" target="_blank" rel="noreferrer">ESPNcricinfo ↗</a>
      </footer>
    </main>
  );
}
