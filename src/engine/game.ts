import type { GameState, Pack, PackKind, PosterSpec, SlotId } from './types';
import { CITY } from './data/names';
import { addHouseCards } from './people';
import { applyPack, ipPool, IP_PACK_PRICE, keepCards, makePack, MOVIE_PACK_PRICE, PRICES } from './packs';
import { GameError, projectPeople, startPost, startProject, startScript, startShoot, type PostPlan, type ScriptPlan, type ShootPlan, type ShowPlan } from './production';
import { makeRivals } from './rivals';
import { applyPromo, applySponsor } from './network';
import { resolvePendingEvent } from './events';
import { rightsById } from './data/rights';
import { assignTeam, buySports, moveSports, onSportsTeam } from './rights';
import { AFFILIATE_MAX, affiliateCost, emptySchedule, reachOf, slotsOf, tierSlot } from './schedule';
import { addNews, round1 } from './news';
import { simulateWeek, CHAMPION_WEEKS, LOAN } from './sim';
import { applyMission, applySandbox } from './mission';
import { build, growLot, hasBuilding, licenseUpgrades, move, presetLot, sell, starterLot, upgrade } from './lot';
import type { BuildingKind } from './types';
import type { SandboxDifficulty } from './types';
import { missionById } from './data/missions';
import { TACTICS, founderById, type Tactic } from './data/playbook';
import { choosePledge, closeReport, seasonsOn, startSeason } from './season';
import { dropStalePlays, makePlay, setActive, takeBackPlay } from './playbook';
import { pick } from './rng';

/** A new game set up for a mission (or a plain Sandbox game without one). */
export function newMissionGame(
  seed: number, stationName: string, missionId: string | null,
  sandbox?: { difficulty: SandboxDifficulty; goals: string[] }, founderId?: string,
): GameState {
  const s = newGame(seed, stationName);
  if (missionId && missionId !== 'sandbox') applyMission(s, missionById(missionId));
  else if (sandbox) applySandbox(s, sandbox.difficulty, sandbox.goals);
  // Stations that start with sports or licenses, or have to get them, come with the annex for it.
  const def = missionId && missionId !== 'sandbox' ? missionById(missionId) : null;
  const goalKinds = def ? [...def.goals, ...(def.bonus ? [def.bonus] : [])].map((g) => g.kind as string) : [];
  presetLot(s, {
    truck: s.rights.some((r) => rightsById(r.defId).kind === 'sports') || goalKinds.some((k) => k === 'sportsGames' || k === 'rights'),
    licensing: s.ips.some((x) => x.defId) || goalKinds.includes('ips'),
  });
  const group = def?.group;
  if (founderId && group !== 'beginner' && group !== 'practice') applyFounder(s, founderId);
  if (seasonsOn(s)) startSeason(s);
  return s;
}

/** Who starts the station: their playbook cards, and what comes with them. */
function applyFounder(s: GameState, id: string): void {
  const f = founderById(id);
  s.founder = f.id;
  s.playbook = { owned: [...f.cards], active: [...f.cards] };
  if (f.id === 'gambler') s.cash = Math.round(s.cash * 0.75);
  if (f.id === 'archivist') {
    s.unopened = s.unopened.filter((p) => p.kind !== 'starter-people');
    s.unopened.push(makePack(s, 'movies'));
  }
  sharkRivals(s);
}

/** The Shark's rivals come prepared, at every level. */
function sharkRivals(s: GameState): void {
  if (s.founder !== 'shark') return;
  const all = Object.keys(TACTICS) as Tactic[];
  s.rivals.forEach((r) => { r.tactics = [pick(s, all)]; });
}

export const SAVE_VERSION = 18;

/** What it takes to become a State network. */
export const STATE_LICENSE = { reputation: 40, cash: 350, fee: 250 };
/** What it takes to go National. */
export const NATIONAL_LICENSE = { reputation: 60, cash: 4000, fee: 2500 };
export const START_CASH = 120;
export { CHAMPION_WEEKS, LOAN };


export function newGame(seed: number, stationName: string): GameState {
  const state: GameState = {
    version: SAVE_VERSION,
    lot: { w: 0, h: 0, buildings: [] },
    mission: null,
    rng: seed | 0,
    stationName: stationName.trim() || 'Channel 8',
    tier: 'local',
    milestone: null,
    affiliates: 0,
    shareHistory: [],
    champion: false,
    primeStreak: 0,
    week: 27,
    year: 1,
    cash: START_CASH,
    reputation: 5,
    rateCard: 1,
    loan: null,
    loanUsed: false,
    people: [],
    formats: [],
    topics: [],
    twists: {},
    projects: [],
    shows: [],
    schedule: emptySchedule('local'),
    rivals: [],
    unopened: [],
    reveal: null,
    businessCards: 0,
    lastResult: null,
    news: [],
    knownFormats: [],
    sweeps: { shareSum: 0, samples: 0 },
    shopUnlocked: false,
    networkCards: [],
    facilities: [],
    sponsorDeals: [],
    pendingEvent: null,
    modifiers: [],
    ceremony: null,
    trophies: [],
    eventCooldown: 4,
    rightsMarket: null,
    rights: [],
    rivalRights: [],
    ips: [],
    rivalIps: [],
    founder: 'regular',
    playbook: { owned: ['event'], active: ['event'] },
    plays: [],
    season: null,
    seasonReport: null,
    seasonCount: 0,
    bestSeason: null,
    newlyFinished: [],
    gameOver: null,
    nextId: 0,
  };
  addHouseCards(state);
  starterLot(state);
  state.rivals = makeRivals(state);
  state.unopened.push(makePack(state, 'starter'), makePack(state, 'starter-people'));
  addNews(state, `${state.stationName} goes on air in ${CITY}! Open your two free packs to plan a first show.`, 'good');
  return state;
}


/**
 * Every action works on a copy, so React state is never mutated.
 * While an event waits for an answer, only answering it (and closing screens) is allowed,
 * so nothing the event refers to can disappear first.
 */
function produce(state: GameState, fn: (draft: GameState) => void, opts: { duringEvent?: boolean } = {}): GameState {
  if (state.gameOver) throw new GameError('Game over. Start a new game.');
  if (state.pendingEvent && !opts.duringEvent) throw new GameError('Answer the event first.');
  const draft = structuredClone(state);
  fn(draft);
  return draft;
}

// ---------- Actions ----------

export const openPack = (state: GameState, packId: string) =>
  produce(state, (s) => {
    const pack = s.unopened.find((p) => p.id === packId);
    if (!pack) throw new GameError('Pack not found.');
    s.unopened = s.unopened.filter((p) => p.id !== packId);
    s.reveal = applyPack(s, pack);
  });

/** Close the pack screen. A choice left unmade keeps the first cards. */
export const dismissReveal = (state: GameState) =>
  produce(state, (s) => {
    if (s.reveal?.choose) keepCards(s, s.reveal, Array.from({ length: s.reveal.choose }, (_, i) => i));
    s.reveal = null;
  }, { duringEvent: true });

/** Movie and IP packs: keep these cards (by position) and discard the rest. */
export const keepPackCards = (state: GameState, keep: number[]) =>
  produce(state, (s) => {
    if (!s.reveal?.choose) throw new GameError('There is no pack to choose from.');
    if (new Set(keep).size !== s.reveal.choose) throw new GameError(`Keep exactly ${s.reveal.choose}.`);
    keepCards(s, s.reveal, keep);
    s.reveal = null;
  }, { duringEvent: true });

type ShopPack = Extract<PackKind, 'program' | 'people' | 'network' | 'movies' | 'ip'>;
export const packPrice = (s: Pick<GameState, 'tier'>, kind: ShopPack) =>
  kind === 'movies' ? MOVIE_PACK_PRICE[s.tier] : kind === 'ip' ? IP_PACK_PRICE[s.tier] : PRICES[kind];

export const buyPack = (state: GameState, kind: ShopPack) =>
  produce(state, (s) => {
    if (!s.shopUnlocked) throw new GameError('The shop opens after your first show airs.');
    if (kind === 'ip') {
      if (!hasBuilding(s, 'licensing')) throw new GameError('Build a Licensing Office on your lot first.');
      if (ipPool(s).length === 0) throw new GameError('You hold every license at your level.');
    }
    const price = packPrice(s, kind);
    if (s.cash < price) throw new GameError('Not enough cash.');
    s.cash = round1(s.cash - price);
    const pack: Pack = makePack(s, kind);
    s.reveal = applyPack(s, pack);
  });

export const buyBusinessCard = (state: GameState) =>
  produce(state, (s) => {
    if (!s.shopUnlocked) throw new GameError('The shop opens after your first show airs.');
    if (s.cash < PRICES.business) throw new GameError('Not enough cash.');
    s.cash = round1(s.cash - PRICES.business);
    s.businessCards += 1;
  });

export const BUSINESS_CARD_USES = 5;

export const useBusinessCard = (state: GameState, personId: string) =>
  produce(state, (s) => {
    if (s.businessCards <= 0) throw new GameError('You have no Business Cards.');
    const person = s.people.find((p) => p.id === personId);
    if (!person) throw new GameError('Person not found.');
    if (person.house) throw new GameError('House staff never run out of uses.');
    person.uses += BUSINESS_CARD_USES;
    s.businessCards -= 1;
    addNews(s, `${person.name} signs on for ${BUSINESS_CARD_USES} more seasons.`, 'good');
  });

export const createShow = (state: GameState, plan: ShowPlan) =>
  produce(state, (s) => startProject(s, plan));

/** Order a script at the Writers' Room; it becomes a script card when it's written. */
export const writeScript = (state: GameState, plan: ScriptPlan) =>
  produce(state, (s) => { startScript(s, plan); });

/** Shoot a finished script at a Sound Stage. */
export const shootScript = (state: GameState, projectId: string, plan: ShootPlan) =>
  produce(state, (s) => startShoot(s, projectId, plan));

/** Send a filmed show to a Post-production Suite. */
export const postShow = (state: GameState, projectId: string, plan: PostPlan) =>
  produce(state, (s) => startPost(s, projectId, plan));

/** Marketing for a finished season: what it costs at a Local station ($K) and the hype it brings. */
export const MARKETING = [
  { label: 'No campaign', blurb: 'Let the show speak for itself.', cost: 0, hype: 0 },
  { label: 'Local buzz', blurb: 'Posters, radio spots and a few interviews.', cost: 8, hype: 12 },
  { label: 'Big campaign', blurb: 'Billboards, trailers and a launch party.', cost: 25, hype: 28 },
] as const;
/** Reaching a state or a country costs far more than reaching a town. */
export const MARKETING_TIER: Record<GameState['tier'], number> = { local: 1, state: 5, national: 25 };
export const marketingCost = (s: Pick<GameState, 'tier'>, level: 0 | 1 | 2) => Math.round(MARKETING[level].cost * MARKETING_TIER[s.tier]);

/** The last step before airing, at the tower: pick the marketing (the poster is set with setPoster). */
export const releaseShow = (state: GameState, showId: string, marketing: 0 | 1 | 2) =>
  produce(state, (s) => {
    const show = s.shows.find((x) => x.id === showId);
    if (!show) throw new GameError('Show not found.');
    if (show.released) throw new GameError('This season is already released.');
    const cost = marketingCost(s, marketing);
    if (s.cash < cost) throw new GameError('Not enough cash for that campaign.');
    s.cash = round1(s.cash - cost);
    show.hype = Math.min(100, show.hype + MARKETING[marketing].hype);
    show.released = true;
    show.marketing = marketing;
  });

export const cancelProject = (state: GameState, projectId: string) =>
  produce(state, (s) => {
    const project = s.projects.find((p) => p.id === projectId);
    if (!project) throw new GameError('Project not found.');
    s.projects = s.projects.filter((p) => p.id !== projectId);
    s.cash = round1(s.cash + project.cost / 2);
    // People get their season back; a twist token is returned too.
    for (const id of projectPeople(project)) {
      const person = s.people.find((x) => x.id === id);
      if (person && !person.house) person.uses += 1;
    }
    if (project.twist) s.twists[project.topicId] = (s.twists[project.topicId] ?? 0) + 1;
    addNews(s, `"${project.name}" was scrapped. Half the budget came back, and the team got their season back.`, 'bad');
  });

export const scheduleShow = (state: GameState, slot: SlotId, showId: string | null) =>
  produce(state, (s) => {
    if (!slotsOf(s).includes(slot)) throw new GameError('That time slot is not on your schedule.');
    const film = showId ? s.rights.find((r) => r.id === showId) : null;
    if (film && rightsById(film.defId).kind !== 'film') throw new GameError('Sports air automatically in their own slot.');
    if (showId && !film && !s.shows.some((x) => x.id === showId)) throw new GameError('Show not found.');
    if (showId && s.shows.find((x) => x.id === showId)?.archived) throw new GameError('Restore the show from the archive first.');
    for (const other of slotsOf(s)) if (showId && s.schedule[other] === showId) s.schedule[other] = null;
    s.schedule[slot] = showId;
    dropStalePlays(s);
  });

// ---------- Seasons and the playbook ----------

/** At the Upfront: promise the advertisers one of the season's pledges. */
export const pledgeSeason = (state: GameState, pledgeId: string) =>
  produce(state, (s) => choosePledge(s, pledgeId), { duringEvent: true });

/** Which playbook cards to use this season. */
export const setPlaybook = (state: GameState, cards: string[]) =>
  produce(state, (s) => setActive(s, cards), { duringEvent: true });

/** Close the season report, taking one of its playbook cards. */
export const finishReport = (state: GameState, card: string | null) =>
  produce(state, (s) => closeReport(s, card), { duringEvent: true });

/** Make a play in a slot for the coming week. */
export const playCard = (state: GameState, slot: SlotId, cardId: string) =>
  produce(state, (s) => makePlay(s, slot, cardId));

export const undoPlay = (state: GameState, slot: SlotId) =>
  produce(state, (s) => takeBackPlay(s, slot));

export const cancelShow = (state: GameState, showId: string) =>
  produce(state, (s) => {
    s.sponsorDeals = s.sponsorDeals.filter((d) => d.showId !== showId);
    const show = s.shows.find((x) => x.id === showId);
    if (!show) throw new GameError('Show not found.');
    if (s.projects.some((p) => p.showId === showId)) throw new GameError('A new season is in production.');
    s.shows = s.shows.filter((x) => x.id !== showId);
    for (const slot of slotsOf(s)) if (s.schedule[slot] === showId) s.schedule[slot] = null;
    dropStalePlays(s);
    addNews(s, `${s.stationName} cancels "${show.name}".`, 'neutral');
  });

/** Archive a show (off the air, kept in the library) or bring it back. */
export const archiveShow = (state: GameState, showId: string, archived = true) =>
  produce(state, (s) => {
    const show = s.shows.find((x) => x.id === showId);
    if (!show) throw new GameError('Show not found.');
    if (archived && s.projects.some((p) => p.showId === showId)) throw new GameError('A new season is in production.');
    show.archived = archived;
    if (archived) {
      s.sponsorDeals = s.sponsorDeals.filter((d) => d.showId !== showId);
      for (const slot of slotsOf(s)) if (s.schedule[slot] === showId) s.schedule[slot] = null;
      dropStalePlays(s);
      addNews(s, `"${show.name}" goes into the archive.`, 'neutral');
    } else {
      addNews(s, `"${show.name}" is back from the archive.`, 'neutral');
    }
  });

export const dismissFinished = (state: GameState) => produce(state, (s) => void (s.newlyFinished = []), { duringEvent: true });

export const usePromo = (state: GameState, cardId: string, targetId: string) =>
  produce(state, (s) => addNews(s, applyPromo(s, cardId, targetId), 'good'));

export const useSponsor = (state: GameState, cardId: string, showId: string) =>
  produce(state, (s) => addNews(s, applySponsor(s, cardId, showId), 'good'));

export const answerEvent = (state: GameState, choice: number) =>
  produce(state, (s) => addNews(s, resolvePendingEvent(s, choice), 'neutral'), { duringEvent: true });

/** Buy a competition's rights (needs a Sports Truck). Its games air in `slot`, or its first free slot. */
export const buySportsRights = (state: GameState, defId: string, slot?: SlotId) =>
  produce(state, (s) => { buySports(s, defId, slot); });

/** Move a competition's games to another of its slots. */
export const moveSportsRights = (state: GameState, rightsId: string, slot: SlotId) =>
  produce(state, (s) => moveSports(s, rightsId, slot));

export const assignSportsTeam = (state: GameState, rightsId: string, crewId: string, talentId: string) =>
  produce(state, (s) => assignTeam(s, rightsId, crewId, talentId));

export const MAX_POSTER_ICONS = 8;

/** The minimum poster: a background (always set) plus at least one cast image or icon. */
export const posterIsComplete = (p: PosterSpec) => p.fronts.length > 0 || (p.icons?.ids.length ?? 0) > 0;

/** Save a poster design for a show (null goes back to the automatic poster). */
export const setPoster = (state: GameState, showId: string, poster: PosterSpec | null) =>
  produce(state, (s) => {
    const show = s.shows.find((x) => x.id === showId);
    if (!show) throw new GameError('Show not found.');
    if (poster && (poster.fronts.length > 2 || typeof poster.sky !== 'string')) throw new GameError('A poster has one sky and up to two front images.');
    if (poster?.icons && poster.icons.ids.length > MAX_POSTER_ICONS) throw new GameError(`Up to ${MAX_POSTER_ICONS} icons per poster.`);
    if (poster && !posterIsComplete(poster)) throw new GameError('A poster needs at least one cast image or icon.');
    show.poster = poster ? structuredClone(poster) : null;
  });

export const dismissMilestone = (state: GameState) => produce(state, (s) => void (s.milestone = null), { duringEvent: true });

/** The next license for this station, or null at the top. */
export const nextLicense = (s: Pick<GameState, 'tier'>) =>
  s.tier === 'local' ? { tier: 'state' as const, ...STATE_LICENSE } : s.tier === 'state' ? { tier: 'national' as const, ...NATIONAL_LICENSE } : null;

/** What is missing for the next license. */
export function licenseGaps(s: GameState): string[] {
  const lic = nextLicense(s);
  if (!lic) return [];
  const gaps: string[] = [];
  if (s.reputation < lic.reputation) gaps.push(`Reputation ${Math.floor(s.reputation)}/${lic.reputation}`);
  if (s.cash < lic.cash) gaps.push(`Cash $${Math.floor(s.cash)}K/$${lic.cash}K`);
  return gaps;
}

/** Kept for older callers: gaps for the State license. */
export const stateLicenseGaps = (s: GameState) => (s.tier === 'local' ? licenseGaps(s) : []);

function moveUp(s: GameState) {
  const lic = nextLicense(s);
  if (!lic) throw new GameError('You are already a national network.');
  const gaps = licenseGaps(s);
  if (gaps.length) throw new GameError(`Not yet: ${gaps.join(', ')}.`);
  s.cash = round1(s.cash - lic.fee);
  s.tier = lic.tier;
  for (const p of [...s.plays]) if (p.card !== 'raid') takeBackPlay(s, p.slot);
  s.plays = [];
  const old = s.schedule;
  s.schedule = emptySchedule(lic.tier);
  for (const [slot, id] of Object.entries(old) as [SlotId, string | null][]) {
    const target = tierSlot(slot, lic.tier);
    if (id && !s.schedule[target]) s.schedule[target] = id;
  }
  s.rivals = makeRivals(s);
  sharkRivals(s);
  // Rival-owned rights belonged to the old competitors; they go back on the market.
  s.rivalRights = [];
  s.sweeps = { shareSum: 0, samples: 0 };
  s.milestone = lic.tier;
  growLot(s);
  licenseUpgrades(s);
  // A welcome gift: movies of the new tier, so the bigger schedule isn't empty on day one.
  s.unopened.push(makePack(s, 'movies'));
  return lic.tier;
}

/** Sign one more affiliate station (national only): +5% reach. */
export const signAffiliate = (state: GameState) =>
  produce(state, (s) => {
    if (s.tier !== 'national') throw new GameError('Affiliates are for national networks.');
    if (s.affiliates >= AFFILIATE_MAX) throw new GameError('Your network already covers the whole country.');
    const cost = affiliateCost(s.affiliates);
    if (s.cash < cost) throw new GameError('Not enough cash.');
    s.cash = round1(s.cash - cost);
    s.affiliates += 1;
    addNews(s, `📡 A new affiliate joins ${s.stationName}. Reach is now ${Math.round(reachOf(s) * 100)}% of the country.`, 'good');
  });

export const expandToNational = (state: GameState) =>
  produce(state, (s) => {
    if (s.tier !== 'state') throw new GameError('Become a State network first.');
    moveUp(s);
    addNews(s, `🇺🇸 ${s.stationName} goes national! 20 slots, 12M households, and rivals ${s.rivals.map((r) => r.short).join(', ')}.`, 'good');
  });

/** Become a State network: bigger audience, 15 slots, state rivals, Advanced productions. */
export const expandToState = (state: GameState) =>
  produce(state, (s) => {
    if (s.tier !== 'local') throw new GameError('You are already a State network.');
    moveUp(s);
    addNews(s, `🎉 ${s.stationName} is now a State network! 15 slots, 2.4M households, and new rivals: ${s.rivals.map((r) => r.short).join(' and ')}.`, 'good');
  });

/** The player has seen the mission's result screen. */
export const ackMission = (state: GameState) =>
  produce(state, (s) => { if (s.mission) s.mission.counters.resultSeen = 1; }, { duringEvent: true });

// ---------- The studio lot ----------

export const buildBuilding = (state: GameState, kind: BuildingKind, x: number, y: number, rot = 0) =>
  produce(state, (s) => { const b = build(s, kind, x, y, rot); addNews(s, `🏗️ A new ${b.kind === 'stage' ? 'Sound Stage' : b.kind === 'writers' ? "Writers' Room" : b.kind === 'post' ? 'Post-production Suite' : b.kind} goes up on the lot.`, 'good'); });

export const moveBuilding = (state: GameState, id: string, x: number, y: number, rot: number) =>
  produce(state, (s) => move(s, id, x, y, rot));

export const upgradeBuilding = (state: GameState, id: string) =>
  produce(state, (s) => upgrade(s, id));

export const sellBuilding = (state: GameState, id: string) =>
  produce(state, (s) => { const refund = sell(s, id); addNews(s, `A building is cleared from the lot (+$${refund}K).`, 'neutral'); });

export const dismissCeremony = (state: GameState) => produce(state, (s) => void (s.ceremony = null), { duringEvent: true });

/** Let a person go for good. House staff can't be released. */
export const releasePerson = (state: GameState, personId: string) =>
  produce(state, (s) => {
    const p = s.people.find((x) => x.id === personId);
    if (!p) throw new GameError('Person not found.');
    if (p.house) throw new GameError('House staff stay with the station.');
    if (s.projects.some((pr) => projectPeople(pr).includes(p.id))) throw new GameError(`${p.name} is working on a show.`);
    if (onSportsTeam(s, p.id)) throw new GameError(`${p.name} is on a sports broadcast team. Change the team first.`);
    s.people = s.people.filter((x) => x.id !== personId);
    addNews(s, `${p.name} leaves ${s.stationName}. Thanks for everything!`, 'neutral');
  });

// ---------- Airing ----------

/** Air one week: see sim.ts for the steps. */
export const airWeek = (state: GameState) => produce(state, (s) => simulateWeek(s));

export { GameError };
