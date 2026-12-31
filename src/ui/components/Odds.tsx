import { ODDS_LABEL, oddsBand, type Forecast, type Lane } from '../../engine';
import { cx } from '../util';

export const oddsText = (odds: number) => `${Math.round(odds * 100)}%`;

/** The chance to win a slot. The number says it; the color only helps. */
export function OddsPill({ odds, big }: { odds: number; big?: boolean }) {
  const band = oddsBand(odds);
  return <span className={cx('odds', band, big && 'big')} title={ODDS_LABEL[band]} aria-label={`${oddsText(odds)} chance to win: ${ODDS_LABEL[band]}`}>{oddsText(odds)}</span>;
}

const LANES: Record<Lane, { icon: string; short: string; text: string }> = {
  open: { icon: '🛣️', short: 'Open lane', text: 'Nobody else airs this genre here.' },
  stronger: { icon: '⚔️', short: 'Head-to-head', text: 'A rival airs the same genre. Yours is the stronger show.' },
  weaker: { icon: '⚔️', short: 'Outgunned', text: 'A rival airs the same genre with a stronger show.' },
};
export const laneInfo = (lane: Lane) => LANES[lane];

export function LaneTag({ lane }: { lane: Lane | null }) {
  if (!lane) return null;
  return <span className={cx('lane', lane)} title={LANES[lane].text}>{LANES[lane].icon} {LANES[lane].short}</span>;
}

/** Why the odds are what they are, in a few words. */
export function oddsWhy(f: Forecast): string[] {
  const out: string[] = [];
  if (f.lane) out.push(LANES[f.lane].short.toLowerCase());
  if (f.premiere) out.push('premiere boost');
  if (f.rerun) out.push('rerun');
  if (f.threat) out.push(`${f.threat.short} spoils it`);
  return out;
}
