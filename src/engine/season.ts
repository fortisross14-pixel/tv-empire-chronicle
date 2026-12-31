// Seasons: 13 weeks with a pledge to keep, a report at the end and a new playbook card.
import type { GameState, SeasonReport, SlotResult } from './types';
import { GameError } from './errors';
import { addNews, round1 } from './news';
import { pick, shuffle } from './rng';
import { absWeek } from './rights';
import { overheadOf, slotParts } from './schedule';
import { missionById } from './data/missions';
import { PLAYBOOK, PLEDGES, SEASON, TACTICS, pledgeById, type Pledge, type Tactic } from './data/playbook';
import { gainCard } from './playbook';
import { slotBefore } from './contest';

const LABELS = ['Winter', 'Spring', 'Summer', 'Fall'];
/** "Fall, Year 2": the calendar quarter a week belongs to. */
export const seasonLabelAt = (abs: number) => {
  const week = ((abs - 1) % 52) + 1;
  return `${LABELS[Math.floor((week - 1) / 13)]}, Year ${Math.floor((abs - 1) / 52)}`;
};

/** Seasons start once a first show has aired, and stay out of the Beginner missions. */
export function seasonsOn(s: GameState): boolean {
  if (!s.shopUnlocked) return false;
  const run = s.mission;
  if (!run || run.custom || run.status !== 'playing') return true;
  const group = missionById(run.id)?.group;
  return group !== 'beginner' && group !== 'practice';
}

export function startSeason(s: GameState): void {
  const now = absWeek(s);
  let weeks = SEASON.weeks - ((s.week - 1) % SEASON.weeks);
  if (weeks < SEASON.minWeeks) weeks += SEASON.weeks;
  const last = s.seasonReport?.pledge ?? null;
  const offers = shuffle(s, PLEDGES.filter((p) => p.id !== last)).slice(0, SEASON.offers).map((p) => p.id);
  s.seasonCount += 1;
  s.season = {
    no: s.seasonCount, startAt: now, endsAt: now + weeks, aired: 0, offers, pledge: null, targets: null, count: 0,
    wins: 0, slots: 0, upsets: 0, net: 0, plays: 0, raids: 0, best: null,
  };
}

export const seasonWeeks = (s: Pick<GameState, 'season'>) => (s.season ? s.season.endsAt - s.season.startAt : SEASON.weeks);
/** What a pledge asks for this season, for 1, 2 and 3 stars (shorter or longer seasons scale it). */
export function pledgeTargets(s: Pick<GameState, 'tier' | 'season'>, pledge: Pledge): [number, number, number] {
  const k = seasonWeeks(s) / SEASON.weeks;
  let floor = 0;
  return pledge.targets[s.tier].map((n) => (floor = Math.max(floor + 1, Math.round(n * k)))) as [number, number, number];
}
export const pledgeStars = (count: number, targets: readonly number[]) => targets.filter((t) => count >= t).length;

/** The pledge can still be chosen until the season's first week has aired. */
export function choosePledge(s: GameState, id: string): void {
  if (!s.season) throw new GameError('No season is running.');
  if (s.season.pledge && s.season.aired > 0) throw new GameError('You already made your pledge.');
  if (!s.season.offers.includes(id)) throw new GameError('That pledge is not on the table.');
  s.season.pledge = id;
  s.season.targets = pledgeTargets(s, pledgeById(id));
}

/** How much a week adds to a pledge. */
export function pledgeProgress(s: Pick<GameState, 'tier'>, id: string, slots: SlotResult[]): number {
  const won = slots.filter((r) => r.won);
  switch (id) {
    case 'prime': return won.filter((r) => slotParts(r.slot).part === 'prime').length;
    case 'upsets': return won.filter((r) => (r.odds ?? 1) < 0.5).length;
    case 'fresh': return slots.filter((r) => r.premiere).length;
    case 'pairs': {
      const ids = new Set(won.map((r) => r.slot));
      return won.filter((r) => { const b = slotBefore(s, r.slot); return !!b && ids.has(b); }).length;
    }
    case 'mix': return new Set(won.map((r) => r.genre)).size;
    case 'lanes': return won.filter((r) => r.lane === 'open').length;
    default: return 0;
  }
}

/** Count the week that just aired. */
export function trackSeason(s: GameState, slots: SlotResult[]): void {
  const season = s.season;
  if (!season) return;
  season.aired += 1;
  season.wins += slots.filter((r) => r.won).length;
  season.slots += slots.length;
  season.upsets += slots.filter((r) => r.upset).length;
  season.net = round1(season.net + (s.lastResult?.net ?? 0));
  if (season.pledge) season.count += pledgeProgress(s, season.pledge, slots);
  for (const r of slots) {
    if (r.kind === 'show' && (!season.best || r.share > season.best.share)) season.best = { name: r.showName, share: r.share };
  }
}

/** Rivals answer a strong season by learning a tactic, and lose one after a weak one. */
function rivalsAnswer(s: GameState, stars: number, pledged: boolean): SeasonReport['rival'] {
  const all = Object.keys(TACTICS) as Tactic[];
  if (stars >= 2) {
    const open = s.rivals.filter((r) => (r.tactics?.length ?? 0) < 2);
    if (!open.length) return null;
    // The strongest one is the first to adapt.
    const rival = open.reduce((a, b) => ((b.history.at(-1) ?? 0) > (a.history.at(-1) ?? 0) ? a : b));
    const tactic = pick(s, all.filter((t) => !rival.tactics?.includes(t)));
    rival.tactics = [...(rival.tactics ?? []), tactic];
    addNews(s, `${TACTICS[tactic].icon} ${rival.short} learns a new tactic: ${TACTICS[tactic].name}. ${TACTICS[tactic].text}`, 'bad');
    return { short: rival.short, tactic, learned: true };
  }
  if (stars === 0 && pledged) {
    const rival = s.rivals.find((r) => r.tactics?.length);
    if (!rival) return null;
    const tactic = rival.tactics!.pop()!;
    return { short: rival.short, tactic, learned: false };
  }
  return null;
}

/** Close the season: stars, rewards, the rivals' answer and the cards to choose from. */
function endSeason(s: GameState): void {
  const season = s.season!;
  const pledge = season.pledge ? pledgeById(season.pledge) : null;
  const targets = season.targets;
  const stars = targets ? pledgeStars(season.count, targets) : 0;
  const cash = Math.round(overheadOf(s) * SEASON.cashPerStar * stars);
  const rep = pledge ? (stars > 0 ? SEASON.repPerStar * stars : -SEASON.brokenRep) : 0;
  s.cash = round1(s.cash + cash);
  s.reputation = round1(Math.max(0, Math.min(100, s.reputation + rep)));
  // One star shows two cards, two show three, three show four: a better season is a better choice.
  const left = shuffle(s, PLAYBOOK.map((c) => c.id).filter((id) => !s.playbook.owned.includes(id)));
  const previous = s.bestSeason;
  const label = seasonLabelAt(season.endsAt - 1);
  s.seasonReport = {
    no: season.no, label, pledge: season.pledge, stars, count: season.count, targets, wins: season.wins, slots: season.slots,
    upsets: season.upsets, net: season.net, cash, rep, best: season.best, cards: stars > 0 ? left.slice(0, stars + 1) : [],
    rival: rivalsAnswer(s, stars, !!pledge), record: season.wins > (previous?.wins ?? 0) && !!previous, previousBest: previous?.wins ?? null,
  };
  if (!previous || season.wins > previous.wins) s.bestSeason = { wins: season.wins, label };
  if (pledge) addNews(s, stars > 0 ? `📋 ${label}: "${pledge.name}" kept, ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}.` : `📋 ${label}: "${pledge.name}" broken. Advertisers are not amused.`, stars > 0 ? 'good' : 'bad');
}

/** After each week: close a finished season and open the next. */
export function turnSeason(s: GameState): void {
  if (s.season && absWeek(s) >= s.season.endsAt) {
    if (s.seasonReport) closeReport(s, s.seasonReport.cards[0] ?? null);
    endSeason(s);
    s.season = null;
  }
  if (!s.season && seasonsOn(s)) startSeason(s);
}

/** Take a card from the season report (or none, when there is none to take). */
export function closeReport(s: GameState, card: string | null): void {
  const r = s.seasonReport;
  if (!r) throw new GameError('No season report is waiting.');
  if (r.cards.length && (!card || !r.cards.includes(card))) throw new GameError('Pick one of the cards.');
  if (card) gainCard(s, card);
  s.seasonReport = null;
}
