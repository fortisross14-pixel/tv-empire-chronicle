// Plays: one-week moves on a slot, paid in reputation or cash. Rules in the playbook are read
// where they apply (contest.ts, sim.ts).
import type { GameState, Show, SlotId } from './types';
import { GameError } from './errors';
import { addNews, round1 } from './news';
import { newId } from './people';
import { formatById } from './data/formats';
import { missionById } from './data/missions';
import { PLAY, PLAYBOOK_ROOM, PLAYS_PER_WEEK, cardById, type PlaybookCard } from './data/playbook';
import { contestIn, playIn, slotAfter } from './contest';
import { makeRivalShow } from './rivals';
import { rivalSportsInSlot, sportsInSlot } from './rights';
import { overheadOf, slotsOf } from './schedule';
import { clamp } from './rng';

/** Seasons start once a first show has aired, and stay out of the Beginner missions and Rehearsal. */
export function seasonsOn(s: GameState): boolean {
  if (!s.shopUnlocked) return false;
  const run = s.mission;
  if (!run || run.custom || run.status !== 'playing') return !run || run.id !== 'rehearsal';
  const group = missionById(run.id)?.group;
  return group !== 'beginner' && group !== 'practice';
}
/** Plays come with the first season (Rehearsal is there to try them). */
export const playsOn = (s: GameState) => !!s.season || s.mission?.id === 'rehearsal';

export const playsLeft = (s: Pick<GameState, 'tier' | 'plays'>) => PLAYS_PER_WEEK[s.tier] - s.plays.length;
export const activePlays = (s: Pick<GameState, 'playbook'>): PlaybookCard[] => s.playbook.active.map(cardById).filter((c) => c.kind === 'play');

/** The rival a Raid or a Spoiler goes after: the strongest in the slot. */
export function strongestRival(s: GameState, slot: SlotId) {
  const list = contestIn({ ...s, plays: [] }, slot, null).rivals;
  return list.length ? list.reduce((a, b) => (b.appeal > a.appeal ? b : a)) : null;
}

export function playCost(s: GameState, card: PlaybookCard, slot?: SlotId): { rep: number; cash: number } {
  if (card.id === 'raid') {
    const target = slot ? strongestRival(s, slot) : null;
    const quality = target ? target.rival.schedule[slot!].quality : 60;
    return { rep: card.rep ?? 0, cash: Math.round((overheadOf(s) * quality / PLAY.raidDivisor) * PLAY.raidGrowth ** (s.season?.raids ?? 0)) };
  }
  return { rep: card.rep ?? 0, cash: Math.round((card.cash ?? 0) * overheadOf(s)) };
}

/** Why a play can't be made here, or null. */
export function playProblem(s: GameState, slot: SlotId, cardId: string): string | null {
  const card = cardById(cardId);
  if (!card || card.kind !== 'play' || !s.playbook.active.includes(cardId)) return 'That play is not in your playbook this season.';
  if (!playsOn(s)) return 'Plays open with your first season.';
  if (!slotsOf(s).includes(slot)) return 'That time slot is not on your schedule.';
  if (playIn(s, slot)) return 'There is already a play in this slot.';
  if (playsLeft(s) <= 0) return 'No plays left this week.';
  const show = s.shows.find((x) => x.id === s.schedule[slot]);
  const live = sportsInSlot(s, slot);
  if (cardId === 'raid') {
    const target = strongestRival(s, slot);
    if (!target) return 'There is no rival here.';
    if (rivalSportsInSlot(s, slot, target.rival.id)) return 'Live games can’t be bought out.';
  } else if (cardId === 'spoiler') {
    if (!s.rivals.length) return 'There is no rival here.';
    if (!s.schedule[slot] && !live) return 'Put something in this slot first.';
  } else {
    if (live) return 'A game is on in this slot this week.';
    if (!show) return 'This play needs a show in the slot.';
    if (cardId === 'event' && show.episodesLeft < 2) return 'It needs 2 episodes left.';
    if (cardId === 'marathon') {
      const next = slotAfter(s, slot);
      if (!next) return 'There is no later slot that day.';
      if (sportsInSlot(s, next)) return 'A game is on in the next slot.';
      if (playIn(s, next)) return 'The next slot already has a play.';
    }
  }
  const cost = playCost(s, card, slot);
  if (s.cash < cost.cash) return 'Not enough cash.';
  if (s.reputation < cost.rep) return `Needs ${cost.rep} reputation.`;
  return null;
}

export function makePlay(s: GameState, slot: SlotId, cardId: string): void {
  const problem = playProblem(s, slot, cardId);
  if (problem) throw new GameError(problem);
  const cost = playCost(s, cardById(cardId), slot);
  s.cash = round1(s.cash - cost.cash);
  s.reputation = round1(s.reputation - cost.rep);
  const tied = cardId === 'event' || cardId === 'live' || cardId === 'marathon';
  if (cardId === 'raid') raid(s, slot);
  s.plays.push({ slot, card: cardId, showId: tied ? s.schedule[slot] : null, ...cost });
  if (s.season) s.season.plays += 1;
}

/** Take a play back before the week airs. A Raid is a done deal. */
export function takeBackPlay(s: GameState, slot: SlotId): void {
  const play = playIn(s, slot);
  if (!play) throw new GameError('There is no play in this slot.');
  if (play.card === 'raid') throw new GameError('The deal is signed: a Raid can’t be taken back.');
  s.plays = s.plays.filter((p) => p !== play);
  s.cash = round1(s.cash + play.cash);
  s.reputation = round1(Math.min(100, s.reputation + play.rep));
  if (s.season) s.season.plays = Math.max(0, s.season.plays - 1);
}

/** Plays made for a show that has since left the slot are taken back. */
export function dropStalePlays(s: GameState): void {
  for (const p of [...s.plays]) if (p.showId !== null && s.schedule[p.slot] !== p.showId) takeBackPlay(s, p.slot);
}

function raid(s: GameState, slot: SlotId): void {
  const target = strongestRival(s, slot)!.rival;
  const r = target.schedule[slot];
  const format = formatById(r.formatId);
  const show: Show = {
    id: newId(s, 's'), name: r.name, formatId: r.formatId, topicId: r.topicId, topic2Id: null,
    level: s.tier === 'local' ? 'basic' : s.tier === 'state' ? 'advanced' : 'aaa', season: 1,
    scores: { script: r.quality, technical: r.quality, art: r.quality, screen: r.quality }, quality: r.quality, focusMatch: 0,
    scriptStars: clamp(Math.round(r.quality / 20), 1, 5), teamBonus: 0, classic: false, fame: r.fame, talentName: `Ex-${target.short}`,
    episodesTotal: format.episodes, episodesLeft: Math.min(format.episodes, clamp(r.weeksLeft, 4, 10)), novelty: r.novelty, noveltyCap: 100,
    premiered: true, history: [], bestViewers: 0, hype: 0, reviews: null, awards: [], premieredAt: null, lastPlan: null, poster: null,
    ipId: null, released: true, marketing: 0,
  };
  s.shows.push(show);
  s.schedule[slot] = show.id;
  target.schedule[slot] = makeRivalShow(s, slot, target, -8);
  target.shares[slot] = [];
  target.provoked = true;
  if (s.season) s.season.raids += 1;
  addNews(s, `🏴‍☠️ You buy "${show.name}" away from ${target.short}. They won't forget it.`, 'good');
}

// ---------- The playbook itself ----------

/** Cards can be swapped at the Upfront: before the season's first week airs, or with no season running. */
export const canChangePlaybook = (s: GameState) => !s.season || s.season.aired === 0;

export function setActive(s: GameState, cards: string[]): void {
  if (!canChangePlaybook(s)) throw new GameError('The playbook is set until the end of the season.');
  const next = [...new Set(cards)];
  if (next.some((id) => !s.playbook.owned.includes(id))) throw new GameError('You do not have that card yet.');
  if (next.length > PLAYBOOK_ROOM[s.tier]) throw new GameError(`Only ${PLAYBOOK_ROOM[s.tier]} cards can be in use.`);
  for (const p of [...s.plays]) if (p.card !== 'raid' && !next.includes(p.card)) takeBackPlay(s, p.slot);
  s.playbook.active = next;
}

export function gainCard(s: GameState, id: string): void {
  if (s.playbook.owned.includes(id)) return;
  s.playbook.owned.push(id);
  if (s.playbook.active.length < PLAYBOOK_ROOM[s.tier]) s.playbook.active.push(id);
}
