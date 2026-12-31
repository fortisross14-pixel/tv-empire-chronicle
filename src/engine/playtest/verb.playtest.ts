// The core verb on its own: the Rehearsal lineup, programmed by players of different skill.
// If thinking doesn't beat habit, or close calls are rare, the verb needs a redesign.
// Run with `VERB=1 npx vitest run --config vitest.playtest.config.ts verb`.
import { test } from 'vitest';
import { airWeek, answerEvent, newMissionGame, playCard, scheduleShow } from '../game';
import { forecastWeek, forecastWith } from '../contest';
import { fitStars } from '../appeal';
import { playProblem } from '../playbook';
import { slotParts, slotsOf } from '../schedule';
import type { GameState, SlotId } from '../types';

type Policy = 'random' | 'set-and-forget' | 'best-first' | 'odds' | 'odds+plays';
let x = 7;
const rnd = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const place = (s: GameState, order: SlotId[], choose: (s: GameState, slot: SlotId, free: string[]) => string | undefined) => {
  for (const slot of slotsOf(s)) s = scheduleShow(s, slot, null);
  const free = s.shows.map((v) => v.id);
  for (const slot of order) { const id = choose(s, slot, free); if (id) { s = scheduleShow(s, slot, id); free.splice(free.indexOf(id), 1); } }
  return s;
};
/** Program by the odds: fill greedily, then swap while it helps. */
export function programByOdds(s: GameState, ids = s.shows.map((v) => v.id)): GameState {
  const order = slotsOf(s);
  for (const slot of order) s = scheduleShow(s, slot, null);
  const free = [...ids];
  for (const slot of order) {
    const best = free.map((id) => ({ id, o: forecastWith(s, slot, id) })).sort((a, b) => b.o.odds - a.o.odds || b.o.share - a.o.share)[0];
    if (best) { s = scheduleShow(s, slot, best.id); free.splice(free.indexOf(best.id), 1); }
  }
  const total = (g: GameState) => Object.values(forecastWeek(g)).reduce((a, f) => a + f.odds, 0);
  let now = total(s);
  for (let pass = 0; pass < 2; pass++) for (const slot of order) for (const id of ids) {
    if (s.schedule[slot] === id) continue;
    const from = order.find((o) => s.schedule[o] === id);
    const out = s.schedule[slot];
    let t = scheduleShow(s, slot, id);
    if (from && out) t = scheduleShow(t, from, out);
    const v = total(t);
    if (v > now + 0.01) { s = t; now = v; }
  }
  return s;
}

function rehearse(seed: number, policy: Policy) {
  let s = newMissionGame(seed, 'R', 'rehearsal');
  let wins = 0, close = 0, same = 0, cmp = 0, upsets = 0;
  let prev: GameState | null = null;
  for (let w = 0; w < 13; w++) {
    if (s.pendingEvent) s = answerEvent(s, s.pendingEvent.choices.length - 1);
    if (policy === 'random') s = place(s, slotsOf(s), (_s, _slot, free) => free[Math.floor(rnd() * free.length)]);
    else if (policy === 'best-first' || (policy === 'set-and-forget' && w === 0)) {
      const order = [...slotsOf(s)].sort((a) => (slotParts(a).part === 'prime' ? -1 : 1));
      s = place(s, order, (g, slot, free) => [...free].sort((a, b) => {
        const v = (id: string) => { const h = g.shows.find((y) => y.id === id)!; const p = slotParts(slot); return h.quality * (0.4 + h.novelty / 160) * (0.8 + 0.1 * fitStars(h.formatId, p.block, p.part)); };
        return v(b) - v(a);
      })[0]);
    } else if (policy.startsWith('odds')) s = programByOdds(s);
    if (policy === 'odds+plays') {
      const f = forecastWeek(s);
      const slot = slotsOf(s).filter((o) => !playProblem(s, o, 'event')).sort((a, b) => Math.abs(f[a].odds - 0.4) - Math.abs(f[b].odds - 0.4))[0];
      if (slot) s = playCard(s, slot, 'event');
    }
    s = airWeek(s);
    for (const r of s.lastResult!.slots) {
      if (r.won) wins++;
      if (r.upset) upsets++;
      if (r.odds! > 0.25 && r.odds! < 0.75) close++;
      const p = prev?.lastResult?.slots.find((q) => q.slot === r.slot);
      if (p) { cmp++; if (p.won === r.won) same++; }
    }
    prev = s;
  }
  return { wins, close: close / 78, same: same / cmp, upsets };
}

test('core verb', () => {
  const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
  if (!ENV.VERB) return;
  const N = Number(ENV.RUNS ?? 20);
  for (const p of ['random', 'set-and-forget', 'best-first', 'odds', 'odds+plays'] as Policy[]) {
    const r = Array.from({ length: N }, (_, i) => rehearse(i + 1, p));
    const avg = (k: 'wins' | 'close' | 'same' | 'upsets') => r.reduce((a, v) => a + v[k], 0) / N;
    const wins = r.map((v) => v.wins).sort((a, b) => a - b);
    console.log(`${p.padEnd(15)} wins ${avg('wins').toFixed(1)}/78 (${wins[0]}–${wins.at(-1)})  close calls ${(avg('close') * 100).toFixed(0)}%  same winner ${(avg('same') * 100).toFixed(0)}%  upsets ${avg('upsets').toFixed(1)}`);
  }
}, 600_000);
