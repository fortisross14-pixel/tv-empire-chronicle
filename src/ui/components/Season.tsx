import { useState } from 'react';
import {
  PLAYBOOK_ROOM, PLAYS_PER_WEEK, SEASON, TACTICS, canChangePlaybook, cardById, overheadOf, pledgeById, pledgeStars, pledgeTargets,
  seasonLabelAt, seasonWeeks, type GameState, type PlaybookCard,
} from '../../engine';
import { Sheet } from './Sheet';
import { Confetti } from './Confetti';
import { cx, money, signedMoney } from '../util';

const starText = (n: number) => <span className="s-stars" aria-label={`${n} of 3 stars`}>{'★'.repeat(n)}<i>{'★'.repeat(3 - n)}</i></span>;

/** Progress towards a pledge: a bar with the three star marks on it. */
export function PledgeBar({ count, targets, gain = 0 }: { count: number; targets: readonly number[]; gain?: number }) {
  const max = Math.max(targets[2], count);
  const at = (n: number) => `${(n / max) * 100}%`;
  return (
    <div className="pledge-bar" role="img" aria-label={`${count} so far. Stars at ${targets.join(', ')}.`}>
      <div className="pb-track">
        <i style={{ width: at(count) }} />
        {gain > 0 && <i className="gain" style={{ left: at(count - gain), width: at(gain) }} />}
      </div>
      {targets.map((t) => (
        <span key={t} className={cx('pb-mark', count >= t && 'on')} style={{ left: at(t) }}>★<small>{t}</small></span>
      ))}
    </div>
  );
}

/** The season at a glance, on Home and above the Guide. Tapping it opens the season sheet. */
export function SeasonBar({ state, onOpen }: { state: GameState; onOpen: () => void }) {
  const s = state.season;
  if (!s) return null;
  const pledge = s.pledge ? pledgeById(s.pledge) : null;
  const total = seasonWeeks(state);
  return (
    <button className={cx('season-bar', !pledge && 'todo-now')} onClick={onOpen}>
      <span className="sb-icon">{pledge?.icon ?? '📋'}</span>
      <span className="sb-main">
        <span className="spread">
          <b>{pledge ? pledge.name : 'Pick this season’s pledge'}</b>
          <span className="tiny muted">Week {Math.min(total, s.aired + 1)} of {total}</span>
        </span>
        {pledge && s.targets
          ? <PledgeBar count={s.count} targets={s.targets} />
          : <span className="small muted">Keep it to earn cash, reputation and a new card.</span>}
      </span>
      <span className="go" aria-hidden="true">›</span>
    </button>
  );
}

function BookCard({ card, on, disabled, onClick }: { card: PlaybookCard; on?: boolean; disabled?: boolean; onClick?: () => void }) {
  return (
    <button className={cx('book-card', on && 'on')} aria-pressed={on} disabled={disabled} onClick={onClick}>
      <span className="bk-icon">{card.icon}</span>
      <span className="bk-main">
        <b>{card.name}</b>
        <span className="small">{card.text}</span>
        <span className="tiny muted">{card.catch}</span>
      </span>
      <span className="bk-kind">{card.kind === 'play' ? 'Play' : 'Rule'}</span>
    </button>
  );
}

/**
 * The Upfront: promise the advertisers something for the season, and pick the playbook cards to
 * use. Once the first week has aired it is only a reminder.
 */
export function SeasonSheet({ state, onPledge, onPlaybook, onClose }: {
  state: GameState; onPledge: (id: string) => void; onPlaybook: (cards: string[]) => void; onClose: () => void;
}) {
  const s = state.season!;
  const open = canChangePlaybook(state);
  const room = PLAYBOOK_ROOM[state.tier];
  const { owned, active } = state.playbook;
  const canPledge = !s.pledge || s.aired === 0;
  const toggle = (id: string) => onPlaybook(active.includes(id) ? active.filter((x) => x !== id) : [...active, id]);
  return (
    <Sheet title={seasonLabelAt(s.endsAt - 1)} onClose={onClose}
      footer={<button className="btn primary" onClick={onClose}>{s.pledge ? 'To the Guide' : 'Decide later'}</button>}>
      <div className="stack">
        <section className="stack-sm">
          <h3>{canPledge ? 'Promise the advertisers' : 'Your pledge'}</h3>
          {(canPledge ? s.offers : [s.pledge!]).map((id) => {
            const p = pledgeById(id);
            const targets = s.pledge === id && s.targets ? s.targets : pledgeTargets(state, p);
            return (
              <button key={id} className={cx('book-card', s.pledge === id && 'on')} aria-pressed={s.pledge === id} disabled={!canPledge} onClick={() => onPledge(id)}>
                <span className="bk-icon">{p.icon}</span>
                <span className="bk-main">
                  <b>{p.name}</b>
                  <span className="small">{p.text.replace('{n}', String(targets[0]))}</span>
                  <span className="tiny muted">★★ {targets[1]}, ★★★ {targets[2]}. {p.hint}</span>
                </span>
              </button>
            );
          })}
          <p className="tiny muted">Each star pays {money(Math.round(overheadOf(state) * SEASON.cashPerStar))} and {SEASON.repPerStar} reputation. A broken pledge costs {SEASON.brokenRep} reputation.</p>
        </section>
        <section className="stack-sm">
          <div className="spread"><h3>Playbook</h3><span className="small muted">{active.length} of {room} in use</span></div>
          {owned.length === 0 && <p className="small muted">No cards yet. Keep a pledge to earn your first.</p>}
          {owned.map((id) => (
            <BookCard key={id} card={cardById(id)} on={active.includes(id)}
              disabled={!open || (!active.includes(id) && active.length >= room)} onClick={() => toggle(id)} />
          ))}
          <p className="tiny muted">{open ? `Fixed once the season starts. You can make ${PLAYS_PER_WEEK[state.tier]} play${PLAYS_PER_WEEK[state.tier] > 1 ? 's' : ''} a week from the Guide.` : 'You can swap cards when the next season opens.'}</p>
        </section>
      </div>
    </Sheet>
  );
}

/** The end of a season: how it went, what the rivals learned, and a card to take. */
export function SeasonReportSheet({ state, onDone }: { state: GameState; onDone: (card: string | null) => void }) {
  const r = state.seasonReport!;
  const [pick, setPick] = useState<string | null>(null);
  const pledge = r.pledge ? pledgeById(r.pledge) : null;
  const need = r.cards.length > 0;
  return (
    <Sheet title={`${r.label}: season over`}
      footer={<button className="btn primary" disabled={need && !pick} onClick={() => onDone(pick)}>{need ? (pick ? `Take ${cardById(pick).name}` : 'Pick a card') : 'On to the next season'}</button>}>
      {r.stars === 3 && <Confetti />}
      <div className="stack">
        <div className="season-score">
          <div className="ss-stars" aria-label={`${r.stars} of 3 stars`}>
            {[0, 1, 2].map((i) => <span key={i} className={cx(i < r.stars && 'on')} style={{ animationDelay: `${0.25 + i * 0.28}s` }}>★</span>)}
          </div>
          <b>{pledge ? `${pledge.icon} ${pledge.name}: ${r.stars > 0 ? 'kept' : 'broken'}` : 'No pledge this season'}</b>
          {pledge && r.targets && <PledgeBar count={r.count} targets={r.targets} />}
        </div>
        <div className="kpis three">
          <div className="kpi flat"><div className="label">Slots won</div><div className="value">{r.wins}</div>
            <div className={cx('delta', r.record ? 'pos' : 'muted')}>{r.record ? 'Your best season' : r.previousBest ? `Best: ${Math.max(r.previousBest, r.wins)}` : `of ${r.slots}`}</div></div>
          <div className="kpi flat"><div className="label">Upsets</div><div className="value">{r.upsets}</div><div className="delta muted">against the odds</div></div>
          <div className="kpi flat"><div className="label">Earned</div><div className="value snug">{signedMoney(r.net + r.cash)}</div>
            <div className="delta muted">{r.cash > 0 ? `${money(r.cash)} from the pledge` : r.rep < 0 ? `${r.rep} reputation` : 'in all'}</div></div>
        </div>
        {r.rival && (
          <div className={cx('panel flat small rival-answer', r.rival.learned && 'learned')}>
            <b>{TACTICS[r.rival.tactic].icon} {r.rival.short} {r.rival.learned ? `learned: ${TACTICS[r.rival.tactic].name}` : `gave up ${TACTICS[r.rival.tactic].name}`}</b>
            {r.rival.learned && <div>{TACTICS[r.rival.tactic].text} <span className="muted">{TACTICS[r.rival.tactic].answer}</span></div>}
          </div>
        )}
        {need && (
          <section className="stack-sm">
            <h3>Pick a card for your playbook</h3>
            {r.cards.map((id) => <BookCard key={id} card={cardById(id)} on={pick === id} onClick={() => setPick(id)} />)}
          </section>
        )}
        <p className="tiny muted">Your game is saved. The next season starts with a new pledge, so this is a good place to stop.</p>
      </div>
    </Sheet>
  );
}

/** One line in the week's results: how the pledge moved. */
export function SeasonWeek({ state, gain }: { state: GameState; gain: number }) {
  const s = state.season;
  if (!s?.pledge || !s.targets) return null;
  const p = pledgeById(s.pledge);
  const before = pledgeStars(s.count - gain, s.targets);
  const now = pledgeStars(s.count, s.targets);
  return (
    <div className="panel season-week">
      <div className="spread"><b>{p.icon} {p.name}</b><span className={cx('small', gain > 0 ? 'pos' : 'muted')}>{gain > 0 ? `+${gain} this week` : 'No progress this week'}</span></div>
      <PledgeBar count={s.count} targets={s.targets} gain={gain} />
      {now > before && <div className="small star-up">{starText(now)} {now === 3 ? 'Every star is yours.' : 'New star reached!'}</div>}
    </div>
  );
}
