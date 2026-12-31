import type { Tier } from '../types';

/**
 * The playbook: what a station can do beyond putting shows in slots. A *play* is a one-week move
 * on one slot; a *rule* changes how the station works for as long as it is in use.
 * Cards add options, not power: only a few can be in use at a time.
 */
export interface PlaybookCard {
  id: string;
  kind: 'play' | 'rule';
  name: string;
  icon: string;
  /** What it does, in one short line. */
  text: string;
  /** What it costs you besides the price. */
  catch: string;
  /** Plays: reputation spent. */
  rep?: number;
  /** Plays: cash spent, in weeks of running costs. */
  cash?: number;
}

export const PLAYBOOK: PlaybookCard[] = [
  { id: 'event', kind: 'play', name: 'Event Night', icon: '🎆', cash: 1, text: 'Two episodes in one night: +35% appeal.', catch: 'Uses 2 episodes and tires the show faster.' },
  { id: 'live', kind: 'play', name: 'Live Special', icon: '🎲', rep: 2, text: 'Anything can happen: a huge swing, up or down.', catch: 'A sure win becomes a gamble too.' },
  { id: 'spoiler', kind: 'play', name: 'Spoiler', icon: '🤫', rep: 3, text: 'Leak the strongest rival’s ending: −25% for it this week.', catch: 'That rival will hit back next week.' },
  { id: 'marathon', kind: 'play', name: 'Marathon', icon: '🍿', rep: 2, text: 'The show also fills the next slot that day.', catch: 'The second helping draws 15% less.' },
  { id: 'raid', kind: 'play', name: 'Raid', icon: '🏴‍☠️', rep: 2, text: 'Buy the rival’s show out of this slot. It’s yours now.', catch: 'Every raid in a season costs more, and they hit back.' },
  { id: 'rerun-kings', kind: 'rule', name: 'Rerun Kings', icon: '📼', text: 'Reruns draw 80% of a new episode instead of 55%.', catch: 'Your premieres get no boost.' },
  { id: 'slow-burn', kind: 'rule', name: 'Slow Burn', icon: '🕯️', text: 'A show that wins its slot loses no novelty.', catch: 'A show that loses it tires twice as fast.' },
  { id: 'theme-nights', kind: 'rule', name: 'Theme Nights', icon: '🎭', text: 'Same genre back to back: a much bigger lead-in.', catch: 'No lead-in at all between different genres.' },
  { id: 'specialty', kind: 'rule', name: 'House Specialty', icon: '🏅', text: 'Your most-aired genre gets +12% appeal.', catch: 'Every other genre gets −8%.' },
  { id: 'counter', kind: 'rule', name: 'Counter-programmer', icon: '🛣️', text: 'An open lane is worth +30% instead of +12%.', catch: 'Every head-to-head costs you 28%, even against a weaker show.' },
];
export const cardById = (id: string) => PLAYBOOK.find((c) => c.id === id)!;

/** Playbook cards in use at once, and plays per week. */
export const PLAYBOOK_ROOM: Record<Tier, number> = { local: 2, state: 3, national: 4 };
export const PLAYS_PER_WEEK: Record<Tier, number> = { local: 1, state: 2, national: 3 };

/** What the cards do, in numbers. */
export const PLAY = {
  event: 1.35, eventDecay: 1.6, liveSwing: 0.5, spoiler: 0.75, marathon: 0.85,
  rerunKings: 0.8, slowBurnLoss: 2, specialty: 1.12, offSpecialty: 0.92, counterOpen: 1.3,
  /** Raid price: running costs × quality ÷ this, × `raidGrowth` for every raid this season. */
  raidDivisor: 5, raidGrowth: 1.6,
};

// ---------- Pledges ----------

/** What a season promises the advertisers. */
export interface Pledge {
  id: string;
  name: string;
  icon: string;
  /** "{n}" is the target. */
  text: string;
  hint: string;
  /** Targets for 1, 2 and 3 stars over a full 13-week season. */
  targets: Record<Tier, [number, number, number]>;
}

export const PLEDGES: Pledge[] = [
  { id: 'prime', name: 'Own the Night', icon: '🌙', text: 'Win {n} prime-time slots', hint: 'Your best shows, at the hardest hour.',
    targets: { local: [10, 16, 23], state: [18, 25, 32], national: [24, 30, 37] } },
  { id: 'upsets', name: 'Giant Killer', icon: '🪨', text: 'Win {n} slots you were not expected to', hint: 'Win where the odds are under 50%.',
    targets: { local: [1, 3, 5], state: [4, 7, 11], national: [5, 9, 14] } },
  { id: 'fresh', name: 'New Blood', icon: '🌱', text: 'Premiere {n} shows or new seasons', hint: 'Keep the studio busy.',
    targets: { local: [4, 6, 8], state: [8, 10, 13], national: [10, 12, 14] } },
  { id: 'pairs', name: 'Don’t Touch the Remote', icon: '🛋️', text: 'Win two slots in a row {n} times', hint: 'Build a day where each show hands over to the next.',
    targets: { local: [8, 14, 22], state: [10, 17, 30], national: [12, 19, 28] } },
  { id: 'mix', name: 'Something for Everyone', icon: '🎨', text: 'Win with {n} different genres, counted every week', hint: 'Each genre that wins a slot counts once a week.',
    targets: { local: [14, 21, 28], state: [22, 28, 35], national: [27, 34, 42] } },
  { id: 'lanes', name: 'Road Less Travelled', icon: '🛣️', text: 'Win {n} slots in an open lane', hint: 'Air a genre nobody else has on at that hour.',
    targets: { local: [9, 17, 26], state: [24, 36, 50], national: [28, 42, 60] } },
];
export const pledgeById = (id: string) => PLEDGES.find((p) => p.id === id)!;

export const SEASON = {
  weeks: 13,
  /** A season that would be shorter than this runs to the end of the next one. */
  minWeeks: 6,
  offers: 3,
  /** Cash per star, in weeks of running costs. */
  cashPerStar: 2,
  repPerStar: 2,
  brokenRep: 4,
};

// ---------- Rival tactics ----------

export type Tactic = 'copycat' | 'stunts' | 'spoilers';
export const TACTICS: Record<Tactic, { name: string; icon: string; text: string; answer: string }> = {
  copycat: { name: 'Copycat', icon: '🪞', text: 'Airs your genre against your best slot.', answer: 'Its copies are weaker shows: beat them, or change genre.' },
  stunts: { name: 'Sweeps stunts', icon: '💥', text: 'Prime time is 20% stronger in sweeps months.', answer: 'Save your plays for sweeps, or win other hours.' },
  spoilers: { name: 'Spoilers', icon: '🗯️', text: 'Hits one of your slots by 15%, and says which.', answer: 'Move your best show out of that slot for the week.' },
};
export const TACTIC = { stunt: 1.2, spoil: 0.85, every: 4, copyBonus: -6 };

// ---------- Founders ----------

/** Who starts the station. Opened by mission stars; each begins as a different game. */
export interface Founder {
  id: string;
  name: string;
  icon: string;
  /** Mission stars needed. */
  stars: number;
  text: string;
  catch: string;
  cards: string[];
}
export const FOUNDERS: Founder[] = [
  { id: 'regular', name: 'The Station Manager', icon: '🧑‍💼', stars: 0, text: 'Starts with Event Night.', catch: 'No strings attached.', cards: ['event'] },
  { id: 'gambler', name: 'The Gambler', icon: '🎲', stars: 6, text: 'Also starts with Live Special.', catch: 'A quarter of the starting cash is already lost.', cards: ['event', 'live'] },
  { id: 'archivist', name: 'The Archivist', icon: '📼', stars: 14, text: 'Also starts with Rerun Kings and a movie pack.', catch: 'No starting people pack: house staff only.', cards: ['event', 'rerun-kings'] },
  { id: 'purist', name: 'The Purist', icon: '🕯️', stars: 24, text: 'Starts with Slow Burn and Theme Nights.', catch: 'No plays at all until you earn one.', cards: ['slow-burn', 'theme-nights'] },
  { id: 'shark', name: 'The Shark', icon: '🦈', stars: 36, text: 'Also starts with Raid.', catch: 'Every rival already knows a tactic.', cards: ['event', 'raid'] },
];
export const founderById = (id: string | null | undefined) => FOUNDERS.find((f) => f.id === id) ?? FOUNDERS[0];
