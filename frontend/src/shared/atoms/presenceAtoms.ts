import { atom } from 'jotai';
import type { Participant } from '../types/models';

const PALETTE = [
  '#FF0032', '#2563EB', '#16A34A', '#D97706', '#9333EA',
  '#0891B2', '#E11D48', '#4F46E5', '#059669', '#CA8A04',
];

let colorIdx = 0;
function pickColor(): string {
  return PALETTE[colorIdx++ % PALETTE.length];
}

/* ── primitive atoms ── */
export const participantsAtom = atom<Map<string, Participant>>(new Map());
export const selfAtom = atom<Participant | null>(null);

/* ── write atoms ── */
export const setSelfAtom = atom(null, (get, set, user: Participant) => {
  const enriched: Participant = {
    ...user,
    color: user.color || pickColor(),
    lastSeen: Date.now(),
  };
  set(selfAtom, enriched);
  const next = new Map(get(participantsAtom));
  next.set(enriched.id, enriched);
  set(participantsAtom, next);
});

export const upsertParticipantAtom = atom(null, (get, set, user: Participant) => {
  const next = new Map(get(participantsAtom));
  const existing = next.get(user.id);
  next.set(user.id, {
    ...user,
    color: existing?.color || user.color || pickColor(),
    lastSeen: Date.now(),
  });
  set(participantsAtom, next);
});

export const removeParticipantAtom = atom(null, (get, set, userId: string) => {
  const next = new Map(get(participantsAtom));
  next.delete(userId);
  set(participantsAtom, next);
});

export const clearParticipantsAtom = atom(null, (_get, set) => {
  set(participantsAtom, new Map());
});

/* ── derived atoms ── */
export const activeParticipantsAtom = atom((get) => {
  const now = Date.now();
  const timeout = 5 * 60_000;
  const out: Participant[] = [];
  get(participantsAtom).forEach((p) => {
    if (now - p.lastSeen < timeout) out.push(p);
  });
  return out;
});
