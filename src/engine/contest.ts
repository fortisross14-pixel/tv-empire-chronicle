// The fight for one time slot. The weekly airing and the odds shown in the Guide both come from
// here, so what the player is told is what happens (give or take the week's luck).
import type { DayBlock, GameState, OwnedRights, Rival, Show, SlotId } from './types';
import { clamp } from './rng';
import { isFallPremiere, isSweeps } from './calendar';
import { formatById } from './data/formats';
import { rightsById, weeksToSeasonEnd } from './data/rights';
import { appeal } from './appeal';
import { HYPE_POWER } from './network';
import { wordOfMouth } from './reviews';
import { rivalSportsInSlot, sportsInSlot, sportsQuality } from './rights';
import { FILLER_APPEAL, FILLER_NAME, OTHER_APPEAL, TIERS, slotParts, slotsOf } from './schedule';
import { PLAY, TACTIC } from './data/playbook';

export const APPEAL = {
  rerun: 0.55,
  classic: 1.1,
  premiere: 1.15,
  fallPremiere: 1.3,
  holidayFilmBoost: 1.3,
  playoffs: 1.25,
  /** Lead-in: each point of share above 15% in the previous slot adds 0.8 points of appeal, within these bounds. */
  leadIn: { pivot: 0.15, slope: 0.8, min: -0.06, max: 0.12 },
  /** Theme Nights: the lead-in between two shows of the same genre. */
  themeLeadIn: { slope: 2.5, max: 0.3 },
};
/** A show's week can be this much better or worse than expected. */
export const LUCK = 0.2;
/** Same genre as a rival in the slot, or a lane of its own. */
export const LANE = { open: 1.12, stronger: 0.95, weaker: 0.72 };

export type Lane = 'open' | 'stronger' | 'weaker';
/** Movies count as drama; live sports are their own genre. */
export const laneOf = (formatId: string): string => (formatId === 'sports' ? 'sports' : formatById(formatId).genre);

/** What came before in the same block: its share and genre. */
export interface LeadIn { share: number; lane: string | null }

export interface Contest {
  slot: SlotId;
  kind?: 'show' | 'film' | 'sports';
  name: string;
  show: Show | null;
  film: OwnedRights | null;
  sports: OwnedRights | null;
  /** The show is here because of a Marathon in the slot before. */
  marathon: boolean;
  rerun: boolean;
  premiere: boolean;
  lane: Lane | null;
  genre: string | null;
  play: string | null;
  /** Expected appeal, before the week's luck. */
  ours: number;
  swing: number;
  rivals: { rival: Rival; name: string; formatId: string; appeal: number }[];
}

const has = (s: Pick<GameState, 'playbook'>, card: string) => s.playbook.active.includes(card);
export const playIn = (s: Pick<GameState, 'plays'>, slot: SlotId) => s.plays.find((p) => p.slot === slot) ?? null;

/** The slot before this one on the same days. */
export function slotBefore(s: Pick<GameState, 'tier'>, slot: SlotId): SlotId | null {
  const { block, part } = slotParts(slot);
  const parts = TIERS[s.tier].dayparts;
  const i = parts.indexOf(part);
  return i > 0 ? (`${block}-${parts[i - 1]}` as SlotId) : null;
}
export function slotAfter(s: Pick<GameState, 'tier'>, slot: SlotId): SlotId | null {
  const { block, part } = slotParts(slot);
  const parts = TIERS[s.tier].dayparts;
  const i = parts.indexOf(part);
  return i < parts.length - 1 ? (`${block}-${parts[i + 1]}` as SlotId) : null;
}

/** House Specialty: the genre with the most scheduled shows (at least two). */
export function specialtyOf(s: GameState): string | null {
  const count: Record<string, number> = {};
  for (const slot of slotsOf(s)) {
    const show = s.shows.find((x) => x.id === s.schedule[slot]);
    if (show) count[laneOf(show.formatId)] = (count[laneOf(show.formatId)] ?? 0) + 1;
  }
  const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  return top && top[1] >= 2 ? top[0] : null;
}

/** What airs in a slot and how strong everyone is, before luck. */
export function contestIn(s: GameState, slot: SlotId, before: LeadIn | null): Contest {
  const { block, part } = slotParts(slot);
  const sports = sportsInSlot(s, slot);
  const prev = slotBefore(s, slot);
  const marathonShow = !sports && prev && playIn(s, prev)?.card === 'marathon' ? s.shows.find((x) => x.id === s.schedule[prev]) ?? null : null;
  const film = sports || marathonShow ? null : s.rights.find((x) => x.id === s.schedule[slot]) ?? null;
  const show = sports || film ? null : marathonShow ?? s.shows.find((x) => x.id === s.schedule[slot]) ?? null;
  const play = playIn(s, slot)?.card ?? null;
  const c: Contest = {
    slot, kind: undefined, name: FILLER_NAME, show, film, sports, marathon: !!marathonShow, rerun: false, premiere: false,
    lane: null, genre: null, play, ours: FILLER_APPEAL, swing: play === 'live' ? PLAY.liveSwing : LUCK, rivals: [],
  };
  let formatId: string | null = null;
  if (show) {
    c.kind = 'show';
    c.name = show.name;
    formatId = show.formatId;
    c.rerun = show.episodesLeft <= 0;
    c.premiere = !c.rerun && !show.premiered && !marathonShow;
    let a = appeal({ quality: show.quality, novelty: show.novelty, fame: show.fame, formatId, block, part });
    if (c.rerun) a *= has(s, 'rerun-kings') ? PLAY.rerunKings : APPEAL.rerun;
    if (show.classic) a *= APPEAL.classic;
    if (c.premiere && !has(s, 'rerun-kings')) a *= isFallPremiere(s.week) ? APPEAL.fallPremiere : APPEAL.premiere;
    a *= 1 + (show.hype / 100) * HYPE_POWER;
    a *= wordOfMouth(show.reviews);
    if (play === 'event') a *= PLAY.event;
    if (marathonShow) a *= PLAY.marathon;
    if (has(s, 'specialty')) {
      const special = specialtyOf(s);
      if (special) a *= laneOf(formatId) === special ? PLAY.specialty : PLAY.offSpecialty;
    }
    c.ours = a;
  } else if (film) {
    c.kind = 'film';
    const def = rightsById(film.defId);
    c.name = def.name;
    formatId = 'movie';
    let a = appeal({ quality: def.quality, novelty: film.novelty, fame: def.fame, formatId, block, part });
    // A new release's first TV airing is an event, like a premiere.
    if (def.isNew && film.airingsLeft === def.airings) a *= APPEAL.premiere;
    if (def.boostWeeks && s.week >= def.boostWeeks[0] && s.week <= def.boostWeeks[1]) a *= APPEAL.holidayFilmBoost;
    c.ours = a;
  } else if (sports) {
    c.kind = 'sports';
    const def = rightsById(sports.defId);
    const q = sportsQuality(s, sports);
    c.name = def.name;
    formatId = 'sports';
    let a = appeal({ quality: q.quality, novelty: 85, fame: q.fame, formatId, block, part });
    if (weeksToSeasonEnd(def, s.week) <= 2) a *= APPEAL.playoffs;
    c.ours = a;
  }

  c.rivals = s.rivals.map((rival) => {
    const sport = rivalSportsInSlot(s, slot, rival.id);
    const r = sport
      ? { name: `${sport.short} on ${rival.short}`, formatId: 'sports', quality: sport.quality + 5, novelty: 85, fame: sport.fame }
      : rival.schedule[slot];
    let a = appeal({ quality: r.quality, novelty: r.novelty, fame: r.fame, formatId: r.formatId, block, part });
    if (part === 'prime' && rival.tactics?.includes('stunts') && isSweeps(s.week)) a *= TACTIC.stunt;
    return { rival, name: r.name, formatId: r.formatId, appeal: a };
  });
  if (play === 'spoiler' && c.rivals.length) {
    const top = c.rivals.reduce((a, b) => (b.appeal > a.appeal ? b : a));
    top.appeal *= PLAY.spoiler;
  }

  if (formatId) {
    const genre = c.genre = laneOf(formatId);
    // Lead-in from the slot before (the first slot of the day follows the night's leftovers).
    const share = before?.share ?? 0.1;
    if (has(s, 'theme-nights')) {
      if (before?.lane === genre) c.ours *= 1 + clamp((share - APPEAL.leadIn.pivot) * APPEAL.themeLeadIn.slope, 0, APPEAL.themeLeadIn.max);
    } else {
      const L = APPEAL.leadIn;
      c.ours *= 1 + clamp((share - L.pivot) * L.slope, L.min, L.max);
    }
    if (s.rivals.some((r) => r.threat === slot)) c.ours *= TACTIC.spoil;
    // Lanes: a genre to ourselves, or a head-to-head with a rival's show of the same genre.
    const same = c.rivals.filter((r) => laneOf(r.formatId) === genre);
    const counter = has(s, 'counter');
    if (!same.length) { c.lane = 'open'; c.ours *= counter ? PLAY.counterOpen : LANE.open; }
    else {
      c.lane = !counter && c.ours >= Math.max(...same.map((r) => r.appeal)) ? 'stronger' : 'weaker';
      c.ours *= LANE[c.lane];
    }
  }
  return c;
}

/** Shares of the audience for a set of appeals. */
export function sharesOf(ours: number, rivals: number[]): { ours: number; rivals: number[] } {
  const total = ours + rivals.reduce((a, b) => a + b, 0) + OTHER_APPEAL;
  return { ours: ours / total, rivals: rivals.map((r) => r / total) };
}

/** Chance (0–1) that our show beats every rival, given everybody's luck. */
export function winOdds(ours: number, swing: number, rivals: number[]): number {
  const N = 60;
  let sum = 0;
  for (let i = 0; i < N; i++) {
    const mine = ours * (1 - swing + ((i + 0.5) / N) * 2 * swing);
    sum += rivals.reduce((p, r) => p * clamp((mine / r - (1 - LUCK)) / (2 * LUCK), 0, 1), 1);
  }
  return sum / N;
}

export interface Forecast {
  /** Chance to win the slot, 0–1. Filler never wins. */
  odds: number;
  share: number;
  lane: Lane | null;
  premiere: boolean;
  rerun: boolean;
  /** A rival said it will hit this slot. */
  threat: Rival | null;
  contest: Contest;
}

/** The odds for every slot of the coming week, as the schedule stands. */
export function forecastWeek(s: GameState, only?: DayBlock): Record<SlotId, Forecast> {
  const out = {} as Record<SlotId, Forecast>;
  for (const block of TIERS[s.tier].blocks) {
    if (only && block !== only) continue;
    let before: LeadIn | null = null;
    for (const part of TIERS[s.tier].dayparts) {
      const slot = `${block}-${part}` as SlotId;
      const contest = contestIn(s, slot, before);
      const rivals = contest.rivals.map((r) => r.appeal);
      const share = sharesOf(contest.ours, rivals).ours;
      out[slot] = {
        odds: contest.kind ? winOdds(contest.ours, contest.swing, rivals) : 0,
        share, lane: contest.lane, premiere: contest.premiere, rerun: contest.rerun,
        threat: s.rivals.find((r) => r.threat === slot) ?? null, contest,
      };
      before = { share, lane: contest.genre };
    }
  }
  return out;
}

/** The odds for a slot if this show or movie (or nothing) were put there. */
export function forecastWith(s: GameState, slot: SlotId, id: string | null): Forecast {
  const schedule = { ...s.schedule };
  for (const k of Object.keys(schedule) as SlotId[]) if (id && schedule[k] === id) schedule[k] = null;
  schedule[slot] = id;
  // A play stays with the show it was made for.
  const plays = s.plays.filter((p) => p.showId === null || schedule[p.slot] === p.showId);
  return forecastWeek({ ...s, schedule, plays }, slotParts(slot).block)[slot];
}

export type OddsBand = 'sure' | 'likely' | 'toss' | 'long' | 'none';
export const oddsBand = (odds: number): OddsBand => (odds >= 0.85 ? 'sure' : odds >= 0.6 ? 'likely' : odds >= 0.4 ? 'toss' : odds >= 0.1 ? 'long' : 'none');
export const ODDS_LABEL: Record<OddsBand, string> = { sure: 'Strong', likely: 'Likely', toss: 'Toss-up', long: 'Long shot', none: 'No chance' };
