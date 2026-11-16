import type { Metadata } from 'next';
import SquadDirectory from './squad-directory';

export const metadata: Metadata = {
  title: 'NPL 2026 · Teams & Player Photos',
  description: 'Browse the eight NPL franchises, source-linked squad lists and cricket player headshots.',
};

export default function SquadsPage() {
  return <SquadDirectory />;
}
