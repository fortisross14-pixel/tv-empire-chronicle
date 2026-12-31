// The weekly simulation, as named steps. `airWeek` in game.ts runs them in order on a draft state.
import { makePack } from './packs';
import type { AwardLevel, GameState, Show, SlotId, SlotResult, WeekResult } from './types';
import { clamp, random } from './rng';
import { dateLabel, isSweeps, periodOf, type Period } from './calendar';
import { formatById } from './data/formats';
import { networkById } from './data/network';
import { rightsById, weeksToSeasonEnd } from './data/rights';
import { APPEAL, LUCK, contestIn, sharesOf, winOdds, type LeadIn } from './contest';
import { PLAY } from './data/playbook';
import { trackSeason, turnSeason } from './season';
import { makeReviews } from './reviews';
import { maybeStartEvent } from './events';
import { AWARD_LEVELS, AWARD_WEEKS, holdCeremony } from './awards';
import { advanceProjects } from './production';
import { advanceRivals, recordRivalShares } from './rivals';
import {
  expireRights, closeOldMarket, gameName, SPORTS_AIRINGS, SPORTS_CPM_BONUS,
} from './rights';
import {
  AIRINGS, CPM, HUT, TIERS, overheadOf, reachOf, slotsOf,
} from './schedule';
import { addNews, round1 } from './news';
import { ipPremium, expireIps, settleSeasonIp } from './ip';
import { rankOf, trackMission } from './mission';
import { MOVIE_NOVELTY } from './rights';

const TIER_ORDER = ['local', 'state', 'national'] as const;

// ---------- Tuning ----------
export { APPEAL };
export const NOVELTY = {
  /** Decay multiplier per matching show on air (same format; topic match counts fully). */
  saturation: 0.45,
  rerunDecay: 1.5,
  classicDecay: 0.6,
  /** Points recovered per week off the air. */
  restRecovery: 3,
};
/** Hype left after each airing. */
export const HYPE_FADE = 0.6;
export const REPUTATION = {
  /** Share below this costs reputation. */
  baseline: 0.12,
  winBonus: 0.12,
  primeWeight: 1.5,
  /** Points per critic point above 50 on a premiere. */
  criticsPerPoint: 1 / 8,
  /** Fraction of reputation lost each week. */
  decay: 0.02,
  /** Reputation from airing is scaled to a schedule of this many slots. */
  referenceSlots: 6,
};
export const SWEEPS_RATE = { base: 0.75, perShare: 2.2, min: 0.75, max: 1.6 };
/** Weeks in a row at #1 in prime time to be crowned the #1 network. */
export const CHAMPION_WEEKS = 26;
export const SHARE_HISTORY_CAP = 26;
export const SHOW_HISTORY_CAP = 26;
export const LOAN = { amount: 100, total: 125, payment: 2.5 };

/** Working state for one week. */
export interface WeekContext {
  period: Period;
  slots: SlotResult[];
  aired: Set<string>;
  reputationDelta: number;
}

// ---------- Steps ----------

/** Won with less than this chance: an upset. */
export const UPSET_ODDS = 0.35;
export const UPSET = { rep: 1, hype: 10 };

/** Air every slot: our show, film or sports against the rivals, each with its own luck this week. */
export function airSlots(s: GameState): WeekContext {
  const ctx: WeekContext = { period: periodOf(s.week), slots: [], aired: new Set(), reputationDelta: 0 };
  const viewerMod = s.modifiers.reduce((m, x) => m * x.mult, 1);
  const tier = TIERS[s.tier];
  // Reputation per slot is scaled so 20 national slots don't earn 3x what 6 local ones do.
  const slotWeight = REPUTATION.referenceSlots / (tier.blocks.length * tier.dayparts.length);
  const luck = (swing: number) => 1 - swing + random(s) * 2 * swing;
  for (const block of tier.blocks) {
    let before: LeadIn | null = null;
    for (const part of tier.dayparts) {
      const slot = `${block}-${part}` as SlotId;
      const c = contestIn(s, slot, before);
      const { kind, show, film, sports, rerun, premiere } = c;
      let entryName = c.name;
      let airings: number = AIRINGS[block];
      let cpmBonus = 1;
      if (show) {
        // A known name sells: ads on a show based on an IP are worth more.
        const brand = show.ipId ? s.ips.find((x) => x.id === show.ipId) : undefined;
        if (brand) cpmBonus = 1 + ipPremium(brand, show.formatId);
      } else if (sports) {
        const def = rightsById(sports.defId);
        entryName = gameName(s, def);
        if (weeksToSeasonEnd(def, s.week) <= 2) entryName += ' · Playoffs!';
        airings = SPORTS_AIRINGS;
        cpmBonus = SPORTS_CPM_BONUS;
        sports.games += 1;
      }
      const odds = kind ? winOdds(c.ours, c.swing, c.rivals.map((r) => r.appeal)) : 0;
      const shares = sharesOf(c.ours * (kind ? luck(c.swing) : 1), c.rivals.map((r) => r.appeal * luck(LUCK)));
      const share = shares.ours;
      const rivalsHere = c.rivals.map((r, i) => ({ id: r.rival.id, short: r.rival.short, name: r.name, share: shares.rivals[i] }))
        .sort((a, b) => b.share - a.share);
      const rivalShare = rivalsHere[0]?.share ?? 0;
      // A local team's games are watched by its local fans, whatever the network's size.
      const sportsTier = sports ? rightsById(sports.defId).tier : null;
      const households = sportsTier && sportsTier !== 'national' && sportsTier !== s.tier && TIER_ORDER.indexOf(sportsTier) < TIER_ORDER.indexOf(s.tier)
        ? TIERS[sportsTier].households : tier.households * reachOf(s);
      const watching = households * HUT[block][part] * ctx.period.viewing;
      const viewers = round1(watching * share * viewerMod);
      const revenue = round1((viewers * airings * CPM[part] * cpmBonus * ctx.period.adPrice * s.rateCard) / 1000);
      const won = !!kind && share > rivalShare;
      const upset = won && odds < UPSET_ODDS;
      ctx.slots.push({
        kind, slot, showId: show?.id ?? film?.id ?? sports?.id ?? null, showName: entryName, rerun, premiere,
        viewers, share, revenue, rivalName: rivalsHere[0]?.name ?? '', rivalShare, won, rivals: rivalsHere,
        odds, lane: c.lane, genre: c.genre, play: c.play, upset,
      });
      before = { share, lane: c.genre };
      if (film) {
        film.airingsLeft -= 1;
        const fdef = rightsById(film.defId);
        // Pack movies: a new release drops to classic novelty after its premiere; classics stay put.
        film.novelty = fdef.rarity ? (fdef.isNew ? MOVIE_NOVELTY.classic : film.novelty) : Math.max(0, film.novelty - (fdef.decay ?? 6));
      }
      if (upset) {
        ctx.reputationDelta += UPSET.rep;
        if (show) show.hype = Math.min(100, show.hype + UPSET.hype);
        addNews(s, `🎯 Upset! "${entryName}" beats "${rivalsHere[0].name}" against the odds.`, 'good');
      }
      if (kind) {
        if (show) ctx.aired.add(show.id);
        const weight = (part === 'prime' ? REPUTATION.primeWeight : 1) * slotWeight;
        ctx.reputationDelta += ((share - REPUTATION.baseline) + (won ? REPUTATION.winBonus : 0)) * weight;
      }
      // A Spoiler makes an enemy.
      if (c.play === 'spoiler' && c.rivals.length) c.rivals.reduce((a, b) => (b.appeal > a.appeal ? b : a)).rival.provoked = true;
    }
  }
  return ctx;
}

/** How many shows on air share this show's format and topic (saturation). */
export function saturation(state: GameState, show: Show): number {
  let same = 0;
  const match = (formatId: string, topicId: string) => (formatId === show.formatId ? (topicId === show.topicId ? 1 : 0.3) : 0);
  for (const slot of slotsOf(state)) {
    const id = state.schedule[slot];
    const other = id && id !== show.id ? state.shows.find((x) => x.id === id) : null;
    if (other) same += match(other.formatId, other.topicId);
    for (const rival of state.rivals) {
      const r = rival.schedule[slot];
      if (r) same += match(r.formatId, r.topicId);
    }
  }
  return same;
}

/** Shows age after airing (premieres get reviews); shows resting off-air recover novelty. */
export function ageShows(s: GameState, ctx: WeekContext): void {
  for (const show of s.shows) {
    if (!ctx.aired.has(show.id)) {
      show.novelty = Math.min(show.noveltyCap, round1(show.novelty + NOVELTY.restRecovery));
      continue;
    }
    const res = ctx.slots.find((r) => r.showId === show.id)!;
    const decay = formatById(show.formatId).decay
      * (1 + NOVELTY.saturation * saturation(s, show))
      * (res.rerun ? NOVELTY.rerunDecay : 1)
      * (show.classic ? NOVELTY.classicDecay : 1)
      * (res.play === 'event' ? PLAY.eventDecay : 1)
      * (s.playbook.active.includes('slow-burn') ? (res.won ? 0 : PLAY.slowBurnLoss) : 1);
    show.novelty = Math.max(0, round1(show.novelty - decay));
    show.history.push({ week: s.week, year: s.year, slot: res.slot, viewers: res.viewers, share: res.share });
    if (show.history.length > SHOW_HISTORY_CAP) show.history.splice(0, show.history.length - SHOW_HISTORY_CAP);
    show.bestViewers = Math.max(show.bestViewers, res.viewers);
    if (res.premiere) {
      show.premiered = true;
      show.premieredAt = { week: s.week, year: s.year };
      show.reviews = makeReviews(s, show);
      res.reviews = show.reviews;
      ctx.reputationDelta += (show.reviews.critics - 50) * REPUTATION.criticsPerPoint;
      addNews(s, `"${show.name}"${show.season > 1 ? ` season ${show.season}` : ''} premieres to ${Math.round(res.viewers)}K viewers. Critics ${show.reviews.critics}, audience ${show.reviews.audience}.`, 'good');
    }
    show.hype = Math.round(show.hype * HYPE_FADE);
    if (!res.rerun) {
      show.episodesLeft = Math.max(0, show.episodesLeft - (res.play === 'event' ? 2 : 1));
      if (show.episodesLeft === 0) {
        settleSeasonIp(s, show);
        addNews(s, `"${show.name}" airs its ${show.episodesTotal > 1 ? 'season finale' : 'premiere night'}. Renew it, rerun it or rest it.`, 'neutral');
      }
    }
  }
  if (!s.shopUnlocked && ctx.slots.some((r) => r.showId)) {
    s.shopUnlocked = true;
    addNews(s, 'The card shop is open! Buy packs for new formats, topics and people.', 'good');
  }
}

const avgShare = (slots: SlotResult[]) => slots.reduce((sum, r) => sum + r.share, 0) / Math.max(1, slots.length);

/** Sweeps months set the rate card for the months after. */
export function runSweeps(s: GameState, ctx: WeekContext): void {
  if (!isSweeps(s.week)) return;
  s.sweeps.shareSum += avgShare(ctx.slots);
  s.sweeps.samples += 1;
  if (isSweeps((s.week % 52) + 1)) return;
  const sweepsAvg = s.sweeps.shareSum / s.sweeps.samples;
  const old = s.rateCard;
  const R = SWEEPS_RATE;
  s.rateCard = Math.round(clamp(R.base + sweepsAvg * R.perShare, R.min, R.max) * 100) / 100;
  s.sweeps = { shareSum: 0, samples: 0 };
  const up = s.rateCard >= old;
  addNews(s, `Sweeps are over: average share ${(sweepsAvg * 100).toFixed(1)}%. Ad prices ${up ? 'rise' : 'fall'} to ×${s.rateCard.toFixed(2)}.`, up ? 'good' : 'bad');
}

/** Sponsors pay while their show holds its share. Returns this week's sponsor income. */
export function paySponsors(s: GameState, ctx: WeekContext): number {
  let sponsors = 0;
  for (const deal of s.sponsorDeals) {
    const res = ctx.slots.find((r) => r.showId === deal.showId);
    if (res && res.share >= deal.minShare) {
      res.sponsorPay = deal.perWeek;
      sponsors += deal.perWeek;
    }
    deal.weeksLeft -= 1;
    if (deal.weeksLeft <= 0) addNews(s, `The ${networkById(deal.defId).name} sponsor deal has ended.`, 'neutral');
  }
  s.sponsorDeals = s.sponsorDeals.filter((d) => d.weeksLeft > 0);
  s.modifiers = s.modifiers.map((m) => ({ ...m, weeksLeft: m.weeksLeft - 1 })).filter((m) => m.weeksLeft > 0);
  return round1(sponsors);
}

/** Money and reputation for the week; records the week result. */
export function settleWeek(s: GameState, ctx: WeekContext, sponsors: number): void {
  const revenue = round1(ctx.slots.reduce((sum, r) => sum + r.revenue, 0));
  let loanPayment = 0;
  if (s.loan) {
    loanPayment = Math.min(s.loan.payment, s.loan.balance);
    s.loan.balance = round1(s.loan.balance - loanPayment);
    if (s.loan.balance <= 0) {
      s.loan = null;
      addNews(s, 'The bank loan is paid off.', 'good');
    }
  }
  const overhead = overheadOf(s);
  const net = round1(revenue + sponsors - overhead - loanPayment);
  s.cash = round1(s.cash + net);
  ctx.reputationDelta -= s.reputation * REPUTATION.decay;
  s.reputation = round1(clamp(s.reputation + ctx.reputationDelta, 0, 100));
  s.lastResult = {
    week: s.week, year: s.year, slots: ctx.slots, revenue, sponsors, overhead, loanPayment, net,
    reputationDelta: round1(ctx.reputationDelta),
  } satisfies WeekResult;
}

/** Shares for the rivals' AI and the #1 network race. */
export function trackShares(s: GameState, ctx: WeekContext): void {
  recordRivalShares(s, ctx.slots);
  s.shareHistory.push(avgShare(ctx.slots));
  if (s.shareHistory.length > SHARE_HISTORY_CAP) s.shareHistory.shift();
  // The crown: #1 in prime time, the hours that decide a network, CHAMPION_WEEKS weeks ahead.
  // A week off the top takes one back: with luck in every slot, a streak would punish one bad roll.
  if (s.tier === 'national' && !s.champion) {
    s.primeStreak = rankOf(s, true) === 1 ? (s.primeStreak ?? 0) + 1 : Math.max(0, (s.primeStreak ?? 0) - 1);
    if (s.primeStreak >= CHAMPION_WEEKS) {
      s.champion = true;
      s.milestone = 'champion';
      addNews(s, `👑 ${s.stationName} is the #1 network in the country!`, 'good');
    }
  }
  const wins = ctx.slots.filter((r) => r.won).length;
  if (wins > 0) addNews(s, `${s.stationName} wins ${wins} of ${ctx.slots.length} slots this week.`, 'good');
}

/** Studio work happens during the week too. */
export function studioWeek(s: GameState): void {
  const { finished, scripts } = advanceProjects(s);
  for (const p of scripts) {
    const stars = p.script!.stars;
    addNews(s, `Script done for "${p.name}": ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}. On to production.`, stars >= 4 ? 'good' : 'neutral');
  }
  for (const show of finished) {
    if (show.classic) addNews(s, `🏆 Critics rave: "${show.name}" is a Show for the Ages! Quality ${show.quality}.`, 'good');
    else addNews(s, `"${show.name}"${show.season > 1 ? ` season ${show.season}` : ''} is ready to air. Quality ${show.quality}.`, 'good');
  }
}

export function awardSeason(s: GameState): void {
  for (const level of Object.keys(AWARD_WEEKS) as AwardLevel[]) {
    if (AWARD_WEEKS[level] !== s.week) continue;
    const ceremony = holdCeremony(s, level);
    if (!ceremony) {
      addNews(s, `The ${AWARD_LEVELS[level].title} were held. You had no show that premiered this year.`, 'neutral');
      continue;
    }
    s.ceremony = ceremony;
    const wins = ceremony.categories.filter((c) => c.weWon).length;
    addNews(s, wins
      ? `🏆 ${s.stationName} wins ${wins} award${wins > 1 ? 's' : ''} at the ${ceremony.title}!`
      : `${ceremony.title}: no wins for ${s.stationName} this year.`, wins ? 'good' : 'neutral');
  }
}

/** Move to next week: rivals, rights market, expiries, calendar news. */
export function nextWeek(s: GameState, ctx: WeekContext): void {
  maybeStartEvent(s);
  s.week += 1;
  if (s.week > 52) {
    s.week = 1;
    s.year += 1;
    addNews(s, `Happy new year! Year ${s.year} begins.`, 'neutral');
    for (const r of s.rivals) r.winsVsYou = 0;
  }
  for (const line of advanceRivals(s, s.week === 36, ctx.slots)) addNews(s, line, 'bad');
  closeOldMarket(s);
  for (const line of expireRights(s)) addNews(s, line, 'neutral');
  for (const line of expireIps(s)) addNews(s, line, 'neutral');
  if (s.week === 36) addNews(s, 'Fall premiere season starts! New shows get a big boost for the next 5 weeks.', 'neutral');
}

/** Money trouble: one bank loan, then game over. */
export function checkBankruptcy(s: GameState): void {
  if (s.cash >= 0) return;
  if (!s.loanUsed) {
    s.loanUsed = true;
    s.loan = { balance: LOAN.total, payment: LOAN.payment };
    s.cash = round1(s.cash + LOAN.amount);
    addNews(s, `Cash ran out. The bank lends $${LOAN.amount}K, to be repaid at $${LOAN.payment}K a week. There will be no second loan.`, 'bad');
  } else if (!s.bailedOut) {
    // One more lifeline: investors cover the hole and a little more, and take the credit for it.
    s.bailedOut = true;
    s.cash = round1(overheadOf(s) * 6);
    s.reputation = round1(Math.max(0, s.reputation - 8));
    addNews(s, 'Out of money again. Investors step in and keep the station on the air, but word gets around: reputation drops. This was the last rescue.', 'bad');
  } else {
    s.gameOver = `${s.stationName} ran out of money on ${dateLabel(s.week, s.year)}.`;
  }
}

/** A grant when a small station is stuck: little cash, no reputation. At most once a year. */
export const GRANT = { cash: 60, belowCash: 35, belowReputation: 8, everyWeeks: 52, minShows: 2 };
export function maybeGrant(s: GameState): void {
  const now = s.year * 52 + s.week;
  if (s.tier !== 'local' || s.cash >= GRANT.belowCash || s.reputation >= GRANT.belowReputation) return;
  // Only for a station that has really tried: it has made shows and still sits at the bottom.
  if (s.shows.length < GRANT.minShows || now - (s.aidAt ?? -999) < GRANT.everyWeeks) return;
  s.aidAt = now;
  s.cash = round1(s.cash + GRANT.cash);
  s.unopened.push(makePack(s, 'program'), makePack(s, 'people'));
  addNews(s, `The Port Ellison Arts Council backs local TV: a $${GRANT.cash}K grant and two free packs (open them on the lot).`, 'good');
}

/** One full week, in order. */
export function simulateWeek(s: GameState): void {
  s.newlyFinished = [];
  s.ceremony = null;
  const ctx = airSlots(s);
  ageShows(s, ctx);
  runSweeps(s, ctx);
  const sponsors = paySponsors(s, ctx);
  settleWeek(s, ctx, sponsors);
  trackShares(s, ctx);
  trackSeason(s, ctx.slots);
  s.plays = [];
  studioWeek(s);
  awardSeason(s);
  nextWeek(s, ctx);
  turnSeason(s);
  maybeGrant(s);
  checkBankruptcy(s);
  trackMission(s);
}
