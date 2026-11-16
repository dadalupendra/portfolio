'use client';

import { useState } from 'react';
import media from '../lib/team-media.json';

export const teamMedia: Record<string, { logo: string; source: string }> = media;

export function TeamLogo({ team, large = false }: {
  team: { id: string; short: string; colour: string };
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const logo = teamMedia[team.id]?.logo;
  const size = large ? 62 : 42;
  return (
    <span
      aria-hidden="true"
      className={'team-badge photo-badge' + (large ? ' large' : '')}
      style={{ '--team': team.colour } as React.CSSProperties}
    >
      {logo && !failed ? (
        <img src={logo} alt="" width={size} height={size} loading="lazy"
          decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : team.short}
    </span>
  );
}
