// The nested loop: odds and plays (week), pledges and reports (season), founders and Rehearsal (career).
import { airWeek, finishReport, newMissionGame, playCard, pledgeSeason, scheduleShow, setPlaybook, undoPlay, SAVE_VERSION } from './game';
import { forecastWeek, forecastWith, LANE, winOdds, slotAfter } from './contest';
import { PLAYBOOK, PLEDGES, TACTICS, FOUNDERS, PLAY } from './data/playbook';
import { overheadOf, slotsOf } from './schedule';
import { playCost, playProblem, playsLeft } from './playbook';
import { pledgeStars, startSeason, turnSeason } from './season';
import { totalStars } from './mission';
import { migrate } from './save';
import type { GameState, SlotId } from './types';

/** Rehearsal's ten finished shows, with seasons and the whole playbook switched on. */
function stage(seed = 1, cards = PLAYBOOK.map((c) => c.id)): GameState {
  const s = newMissionGame(seed, 'Test', 'rehearsal');
  s.mission = null;
  s.shopUnlocked = true;
  s.reputation = 60;
  s.playbook = { owned: [...cards], active: [...cards] };
  startSeason(s);
  return s;
}
const quick = (s: GameState): GameState => { let n = s; while (n.pendingEvent) n = { ...n, pendingEvent: null }; return n; };

describe('odds', () => {
  test('what the Guide says is what happens', () => {
    // Air the same week many times: the slots win about as often as promised.
    let expected = 0; let won = 0; let n = 0;
    for (let seed = 1; seed <= 250; seed++) {
      const s = stage(3);
      slotsOf(s).forEach((slot, i) => { s.schedule[slot] = s.shows[i]?.id ?? null; });
      s.rng = seed * 7919;
      const f = forecastWeek(s);
      for (const r of airWeek(s).lastResult!.slots) { expected += f[r.slot].odds; won += r.won ? 1 : 0; n += 1; }
    }
    expect(Math.abs(expected - won) / n).toBeLessThan(0.05);
  });

  test('trying a show in a slot changes nothing until it is placed', () => {
    const s = stage();
    const copy = JSON.stringify(s);
    const slot = slotsOf(s)[0];
    const f = forecastWith(s, slot, s.shows[0].id);
    expect(JSON.stringify(s)).toBe(copy);
    expect(forecastWeek(scheduleShow(s, slot, s.shows[0].id))[slot].odds).toBeCloseTo(f.odds, 6);
  });

  test('even odds are a coin toss, and lanes matter', () => {
    expect(winOdds(50, 0.2, [50])).toBeCloseTo(0.5, 1);
    expect(winOdds(90, 0.2, [50])).toBe(1);
    expect(LANE.open).toBeGreaterThan(LANE.stronger);
    expect(LANE.stronger).toBeGreaterThan(LANE.weaker);
  });
});

describe('plays', () => {
  const ready = (cards?: string[]) => {
    const s = stage(2, cards);
    const slot = 'weekday-evening' as SlotId;
    return { s: scheduleShow(s, slot, s.shows[0].id), slot };
  };

  test('a play is paid for, limited per week, and refunded when taken back', () => {
    const { s, slot } = ready();
    const a = playCard(s, slot, 'event');
    expect(a.cash).toBeCloseTo(s.cash - overheadOf(s), 0);
    expect(playsLeft(a)).toBe(0);
    expect(playProblem(a, slotAfter(a, slot)!, 'live')).toMatch(/No plays left/);
    const b = undoPlay(a, slot);
    expect(b.cash).toBe(s.cash);
    expect(b.reputation).toBe(s.reputation);
    expect(b.plays).toEqual([]);
  });

  test('a play leaves with its show', () => {
    const { s, slot } = ready();
    const b = scheduleShow(playCard(s, slot, 'live'), slot, s.shows[1].id);
    expect(b.plays).toEqual([]);
    expect(b.reputation).toBe(s.reputation);
  });

  test('Event Night uses two episodes; plays are gone after the week', () => {
    const { s, slot } = ready();
    const left = s.shows[0].episodesLeft;
    const b = quick(airWeek(playCard(s, slot, 'event')));
    expect(b.shows.find((x) => x.id === s.shows[0].id)!.episodesLeft).toBe(left - 2);
    expect(b.plays).toEqual([]);
  });

  test('a Marathon fills the next slot and uses one episode per week', () => {
    const { s, slot } = ready();
    const a = playCard(s, slot, 'marathon');
    const next = slotAfter(s, slot)!;
    expect(forecastWeek(a)[next].contest.marathon).toBe(true);
    const r = airWeek(a).lastResult!.slots;
    expect(r.find((x) => x.slot === next)!.showId).toBe(s.shows[0].id);
  });

  test('a Raid takes the show for good, makes an enemy and gets dearer', () => {
    const { s, slot } = ready();
    s.cash = 5000;
    const price = playCost(s, PLAYBOOK.find((c) => c.id === 'raid')!, slot).cash;
    const a = playCard(s, slot, 'raid');
    expect(a.shows.length).toBe(s.shows.length + 1);
    expect(a.schedule[slot]).toBe(a.shows.at(-1)!.id);
    expect(a.rivals.some((r) => r.provoked)).toBe(true);
    expect(() => undoPlay(a, slot)).toThrow(/signed/);
    expect(playCost(a, PLAYBOOK.find((c) => c.id === 'raid')!, slot).cash).toBeGreaterThan(price);
  });

  test('a Spoiler weakens the strongest rival and is answered next week', () => {
    const { s, slot } = ready();
    const top = (x: GameState) => Math.max(...forecastWeek(x)[slot].contest.rivals.map((r) => r.appeal));
    const a = playCard(s, slot, 'spoiler');
    expect(top(a)).toBeLessThan(top(s));
    expect(forecastWeek(a)[slot].odds).toBeGreaterThanOrEqual(forecastWeek(s)[slot].odds);
    const b = airWeek(a);
    expect(b.rivals.some((r) => r.provoked || r.moved?.some((m) => m.kind === 'counter'))).toBe(true);
  });

  test('Rerun Kings makes reruns worth airing and premieres ordinary', () => {
    const { s, slot } = ready([]);
    const rerun = structuredClone(s);
    rerun.shows[0].episodesLeft = 0;
    const withRule = structuredClone(rerun);
    withRule.playbook.active = ['rerun-kings'];
    expect(forecastWeek(withRule)[slot].contest.ours / forecastWeek(rerun)[slot].contest.ours).toBeGreaterThan(PLAY.rerunKings / 0.55 * 0.7);
  });
});

describe('seasons', () => {
  test('start after the first show, never in Beginner missions or Rehearsal', () => {
    expect(newMissionGame(1, 'A', 'b1-first-hit').season).toBeNull();
    expect(newMissionGame(1, 'A', 'rehearsal').season).toBeNull();
    expect(newMissionGame(1, 'A', 'n1-stale-giant').season?.offers).toHaveLength(3);
  });

  test('one pledge, fixed once the season airs, and a playbook fixed with it', () => {
    let s = stage();
    const [a, b] = s.season!.offers;
    s = pledgeSeason(pledgeSeason(s, a), b);
    expect(s.season!.targets).toHaveLength(3);
    expect(() => pledgeSeason(s, PLEDGES.find((p) => !s.season!.offers.includes(p.id))!.id)).toThrow(/not on the table/);
    s = setPlaybook(s, ['live']);
    s = quick(airWeek(s));
    expect(() => pledgeSeason(s, a)).toThrow(/already/);
    expect(() => setPlaybook(s, [])).toThrow(/until the end/);
  });

  test('ends with a report, pays the stars, offers cards, and opens the next season', () => {
    const s = stage(4, ['event']);
    s.season!.pledge = 'fresh';
    s.season!.targets = [1, 2, 3];
    s.season!.count = 3;
    s.season!.endsAt = s.year * 52 + s.week;
    const { cash } = s;
    turnSeason(s);
    const r = s.seasonReport!;
    expect(r.stars).toBe(3);
    expect(s.cash).toBeCloseTo(cash + r.cash, 1);
    expect(r.cards).toHaveLength(4);
    expect(r.rival?.learned).toBe(true);
    expect(s.season!.no).toBe(2);
    expect(s.season!.offers).not.toContain('fresh');
    expect(() => finishReport(s, null)).toThrow(/Pick one/);
    const after = finishReport(s, r.cards[1]);
    expect(after.playbook.owned).toContain(r.cards[1]);
    expect(after.seasonReport).toBeNull();
  });

  test('a broken pledge costs reputation and gives rivals no reason to adapt', () => {
    const s = stage(4);
    s.season!.pledge = 'prime';
    s.season!.targets = [5, 6, 7];
    s.season!.endsAt = s.year * 52 + s.week;
    const { reputation } = s;
    turnSeason(s);
    expect(s.reputation).toBeLessThan(reputation);
    expect(s.seasonReport!.cards).toEqual([]);
    expect(s.rivals.every((r) => !r.tactics?.length)).toBe(true);
  });

  test('stars count the targets reached', () => {
    expect([0, 4, 6, 9].map((n) => pledgeStars(n, [4, 6, 8]))).toEqual([0, 1, 2, 3]);
  });

  test('every pledge asks for more at each star', () => {
    for (const p of PLEDGES) for (const [a, b, c] of Object.values(p.targets)) { expect(b).toBeGreaterThan(a); expect(c).toBeGreaterThan(b); }
  });

  test('rival tactics show their hand before the week airs', () => {
    let s = stage(6);
    slotsOf(s).forEach((slot, i) => { s.schedule[slot] = s.shows[i]?.id ?? null; });
    s.rivals.forEach((r) => { r.tactics = Object.keys(TACTICS) as never; });
    let threats = 0; let copies = 0;
    for (let i = 0; i < 9; i++) {
      s = quick(airWeek(s));
      threats += s.rivals.filter((r) => r.threat).length;
      copies += s.rivals.filter((r) => r.moved?.some((m) => m.kind === 'copy')).length;
      for (const r of s.rivals) if (r.threat) expect(forecastWeek(s)[r.threat].threat!.id).toBe(r.id);
    }
    expect(threats).toBeGreaterThan(0);
    expect(copies).toBeGreaterThan(0);
  });
});

describe('between games', () => {
  test('each founder starts a different game, but never in the Beginner missions', () => {
    for (const f of FOUNDERS) {
      const s = newMissionGame(1, 'A', null, undefined, f.id);
      expect(s.founder).toBe(f.id);
      expect(s.playbook.active).toEqual(f.cards);
    }
    expect(newMissionGame(1, 'A', null, undefined, 'gambler').cash).toBeLessThan(newMissionGame(1, 'A', null).cash);
    expect(newMissionGame(1, 'A', null, undefined, 'shark').rivals.every((r) => r.tactics?.length === 1)).toBe(true);
    expect(newMissionGame(1, 'A', 'b1-first-hit', undefined, 'shark').founder).toBe('regular');
  });

  test('founders open with mission stars', () => {
    expect(totalStars({ stars: { a: 3, b: 2 } } as never)).toBe(5);
    expect(FOUNDERS[0].stars).toBe(0);
  });

  test('Rehearsal is the verb on its own: shows ready, both rivals, no studio needed', () => {
    const s = newMissionGame(1, 'A', 'rehearsal');
    expect(s.shows).toHaveLength(10);
    expect(s.rivals).toHaveLength(2);
    expect(s.unopened).toHaveLength(0);
    // It always runs its 13 weeks, even once the goal is met, and never opens a season.
    let r = structuredClone(s);
    slotsOf(r).forEach((slot, i) => { r.schedule[slot] = r.shows[i].id; });
    r.mission!.counters = { g0: 60, gbonus: 60 };
    for (let i = 0; i < 13; i++) { expect(r.mission!.status).toBe('playing'); r = quick(airWeek(r)); }
    expect(r.mission!.status).toBe('won');
    expect(quick(airWeek(r)).season).toBeNull();
  });

  test('a save from before seasons loads and joins in after its next week', () => {
    const old = JSON.parse(JSON.stringify(newMissionGame(1, 'Old', 'n1-stale-giant')));
    for (const k of ['founder', 'playbook', 'plays', 'season', 'seasonReport', 'seasonCount', 'bestSeason']) delete old[k];
    old.version = 17;
    const s = migrate(old)!;
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.playbook.owned).toEqual(['event']);
    expect(airWeek(s).season).not.toBeNull();
  });
});
