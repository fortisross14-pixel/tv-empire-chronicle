import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DAYPARTS, DAYPART_ICON, DAYPART_LABEL, DAY_BLOCKS, DAY_BLOCK_LABEL, FILLER_NAME, fitStars, formatById, grade, slotLabel,
  rightsById, inSeason, TIERS, sportsRightsForSlot, slotsOf,
  activePlays, cardById, forecastWeek, forecastWith, playCost, playIn, playProblem, playsLeft, playsOn, type Forecast, type GameState, type OwnedRights, type Show, type SlotId,
} from '../../engine';
import { PersonCard, ShowCard, Stars } from '../components/Cards';
import { RightsCard, seasonLabel } from '../components/RightsCard';
import { Sheet } from '../components/Sheet';
import { RivalsView } from './RivalsView';
import { Poster, showPoster } from '../components/Poster';
import { LaneTag, OddsPill, laneInfo, oddsText } from '../components/Odds';
import { SeasonBar } from '../components/Season';
import { cx, gradeClass, money } from '../util';

/** A short buzz on phones that have it, when something lands in a slot. */
const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* not allowed: no matter */ } };
const MOVED = { counter: '⚔️ moved in on you', copy: '🪞 copies you', new: 'new' } as const;


export function ScheduleScreen({
  state, onSchedule, onAssignTeam, onOpenShow, onPlay, onUndoPlay, onSeason,
}: {
  state: GameState;
  onOpenShow: (id: string) => void;
  onSchedule: (slot: SlotId, id: string | null) => boolean;
  onPlay: (slot: SlotId, card: string) => boolean;
  onUndoPlay: (slot: SlotId) => boolean;
  onSeason: () => void;
  onAssignTeam: (rightsId: string, crewId: string, talentId: string) => boolean;
}) {
  const [picking, setPicking] = useState<SlotId | null>(null);
  const [teamFor, setTeamFor] = useState<OwnedRights | null>(null);
  const [view, setView] = useState<'ours' | 'rivals'>('ours');
  const active = state.shows.filter((x) => !x.archived);
  const showIn = (slot: SlotId) => state.shows.find((s) => s.id === state.schedule[slot]);
  const sports = state.rights.filter((r) => rightsById(r.defId).kind === 'sports');
  const movies = state.rights.filter((r) => rightsById(r.defId).kind === 'film');
  const filmIn = (slot: SlotId) => state.rights.find((r) => r.id === state.schedule[slot]);
  const sportsFor = (slot: SlotId) => sportsRightsForSlot(state, slot);
  const tier = TIERS[state.tier];
  const odds = useMemo(() => forecastWeek(state), [state]);
  // What the last change did to every slot's odds: a new show also lifts or sinks what follows it.
  const before = useRef(odds);
  const [ripple, setRipple] = useState<{ n: number; slot: SlotId | null; by: Partial<Record<SlotId, number>> }>({ n: 0, slot: null, by: {} });
  const touched = useRef<SlotId | null>(null);
  useEffect(() => {
    const old = before.current;
    before.current = odds;
    const slot = touched.current;
    touched.current = null;
    if (!slot || old === odds) return;
    const by: Partial<Record<SlotId, number>> = {};
    for (const k of Object.keys(odds) as SlotId[]) {
      const d = Math.round(odds[k].odds * 100) - Math.round((old[k]?.odds ?? 0) * 100);
      if (d) by[k] = d;
    }
    setRipple((x) => ({ n: x.n + 1, slot, by }));
    buzz(odds[slot].odds >= 0.85 ? 24 : 12);
  }, [odds]);
  const expected = slotsOf(state).reduce((a, s) => a + odds[s].odds, 0);
  const left = playsLeft(state);
  const canPlay = playsOn(state) && activePlays(state).length > 0;

  return (
    <>
      <div className="segmented">
        <button className={view === 'ours' ? 'on' : ''} onClick={() => setView('ours')}>Your guide</button>
        <button className={view === 'rivals' ? 'on' : ''} onClick={() => setView('rivals')}>Rivals ({state.rivals.length})</button>
      </div>
      {view === 'rivals' && <RivalsView state={state} />}
      {view === 'ours' && <>
      <SeasonBar state={state} onOpen={onSeason} />
      <section>
        <div className="section-title"><h2>Next week's guide</h2><span className="sub">Tap a slot</span></div>
        <div className="guide-sum">
          <span>Expect <b>{expected.toFixed(1)}</b> wins of {slotsOf(state).length}</span>
          {canPlay && <span className={cx('plays-left', left > 0 && 'ready')}>{left > 0 ? `${left} play${left > 1 ? 's' : ''} left` : 'Plays used'}</span>}
        </div>
        <div className={cx(tier.blocks.length > 3 && 'sched-scroll')}>
        <div className={cx('sched', tier.blocks.length > 2 && 'cols-3')} style={{ gridTemplateColumns: `repeat(${tier.blocks.length}, minmax(0, 1fr))` }}>
          {tier.blocks.map((b) => <div key={b} className="sched-head">{DAY_BLOCK_LABEL[b]}</div>)}
          {tier.dayparts.flatMap((part) => tier.blocks.map((block) => {
            const slot = `${block}-${part}` as SlotId;
            const show = showIn(slot);
            const film = filmIn(slot);
            const sport = sportsFor(slot);
            const sportDef = sport ? rightsById(sport.defId) : null;
            const live = !!sportDef && inSeason(sportDef, state.week);
            const f = odds[slot];
            const play = playIn(state, slot);
            const marathon = f.contest.marathon;
            const filled = show || film;
            const delta = ripple.by[slot];
            return (
              <button key={slot} className={cx('slot', !filled && !live && !marathon && 'filler', play && 'has-play', f.threat && 'threat', ripple.slot === slot && (ripple.n % 2 ? 'landed-a' : 'landed-b'))} onClick={() => setPicking(slot)}>
                {show && <span className="accent" style={{ background: formatById(show.formatId).color }} />}
                {film && <span className="accent" style={{ background: '#5a4fcf' }} />}
                {live && <span className="accent" style={{ background: '#18a36b' }} />}
                <div className="slot-part"><span>{DAYPART_ICON[part]} {DAYPART_LABEL[part]}</span>
                  {f.contest.kind && <span className="odds-wrap"><OddsPill odds={f.odds} />
                    {delta !== undefined && <i key={ripple.n} className={cx('odds-delta', delta > 0 ? 'up' : 'down')} aria-hidden="true">{delta > 0 ? `+${delta}` : `−${-delta}`}</i>}</span>}
                </div>
                {marathon && <div className="slot-show">🍿 {f.contest.name}</div>}
                {live && <div className="slot-show">{sportDef!.icon} {sportDef!.short} games</div>}
                <div className={live || marathon ? 'tiny muted' : 'slot-show'}>
                  {(live || marathon) && filled ? 'Waits: ' : ''}
                  {show ? `${formatById(show.formatId).icon} ${show.name}` : film ? `${rightsById(film.defId).icon} ${rightsById(film.defId).name}` : live || marathon ? '' : FILLER_NAME}
                </div>
                {play && <div className="play-tag">{cardById(play.card).icon} {cardById(play.card).name}</div>}
                {f.threat && <div className="play-tag bad">🗯️ {f.threat.short}: −15%</div>}
                <LaneTag lane={f.lane} />
                {show && !live && !marathon && (
                  <div className="row tiny muted">
                    <span className={cx('grade', gradeClass(grade(show.quality)))} style={{ minWidth: 22, height: 20, fontSize: 11, borderRadius: 6 }}>{grade(show.quality)}</span>
                    <span>{show.episodesLeft > 0 ? `${show.episodesLeft} eps left` : 'reruns'}</span>
                  </div>
                )}
                {film && !live && <div className="tiny muted">{film.airingsLeft} airings left</div>}
                {sportDef && !live && <div className="tiny muted">{sportDef.icon} Games from {seasonLabel(sportDef.season!)}</div>}
                <div className="slot-vs">{state.rivals.map((rv) => (
                  <div key={rv.id}>vs <b style={{ color: rv.color }}>{rv.short}</b>: {formatById(rv.schedule[slot].formatId).icon} {rv.schedule[slot].name}
                    {rv.moved?.filter((m) => m.slot === slot).map((m) => <em key={m.kind} className={cx('moved', m.kind !== 'new' && 'hot')}> {MOVED[m.kind]}</em>)}</div>
                ))}</div>
              </button>
            );
          }))}
        </div>
        </div>
        <p className="tiny muted" style={{ marginTop: 8 }}>
          {state.tier === 'local' ? 'Weekday slots air 5 times a week, weekend slots twice.' : state.tier === 'state' ? 'Mon–Wed slots air 3 times a week, Thu–Fri and weekend slots twice.' : 'Mon–Tue, Wed–Thu and weekend slots air twice a week, Friday once. Scroll sideways for all days.'} The % is your chance to win the slot. Sports games take over their slot in season.
        </p>
      </section>

      <section>
        <div className="section-title"><h2>Your shows</h2><span className="sub">{active.length} · past shows in the Studio</span></div>
        {active.length === 0
          ? <div className="empty"><div className="big">🎬</div>Finished shows appear here. Start one in the Studio.</div>
          : (
            <div className="poster-grid">
              {active.map((show) => <Poster key={show.id} {...showPoster(show, state)} onClick={() => onOpenShow(show.id)} />)}
            </div>
          )}
      </section>

      {sports.length > 0 && (
        <section>
          <div className="section-title"><h2>Sports rights</h2><span className="sub">{sports.length}</span></div>
          <div className="grid-wide">
            {sports.map((r) => {
              const crew = state.people.find((p) => p.id === r.crewId);
              const talent = state.people.find((p) => p.id === r.talentId);
              return (
                <RightsCard key={r.id} defId={r.defId} owned={r} state={state}>
                  <div className="spread small">
                    <span>🎥 {crew?.name ?? '—'} · 🎙️ {talent?.name ?? '—'}</span>
                    <button className="btn ghost small" onClick={() => setTeamFor(r)}>Change team</button>
                  </div>
                </RightsCard>
              );
            })}
          </div>
        </section>
      )}

      {movies.length > 0 && (
        <section>
          <div className="section-title"><h2>Movies</h2><span className="sub">{movies.length} · tap a slot to air one</span></div>
          <div className="movie-list">
            {movies.map((r) => {
              const def = rightsById(r.defId);
              const slot = slotsOf(state).find((x) => state.schedule[x] === r.id);
              return (
                <div key={r.id} className="movie-row">
                  <span className="movie-icon">{def.icon}</span>
                  <div className="movie-info">
                    <b>{def.name}</b>
                    <span className="tiny muted">{def.isNew ? 'New release · ' : ''}{r.airingsLeft} airing{r.airingsLeft !== 1 && 's'} left</span>
                  </div>
                  <span className={cx('grade', gradeClass(grade(def.quality)))}>{grade(def.quality)}</span>
                  {slot ? <span className="chip good">{slotLabel(slot)}</span> : <span className="chip">Not on air</span>}
                </div>
              );
            })}
          </div>
        </section>
      )}

      </>}
      {picking && (
        <SlotPicker state={state} slot={picking} now={odds[picking]}
          onPlay={(card) => { touched.current = picking; if (!onPlay(picking, card)) touched.current = null; }}
          onUndoPlay={() => { touched.current = picking; if (!onUndoPlay(picking)) touched.current = null; }}
          onPick={(id) => { touched.current = picking; if (!onSchedule(picking, id)) touched.current = null; setPicking(null); }} onClose={() => setPicking(null)} />
      )}
      {teamFor && (
        <TeamPicker state={state} rights={teamFor} onClose={() => setTeamFor(null)}
          onSave={(c, t) => { if (onAssignTeam(teamFor.id, c, t)) setTeamFor(null); }} />
      )}
    </>
  );
}

function SlotPicker({
  state, slot, now, onPick, onPlay, onUndoPlay, onClose,
}: {
  state: GameState; slot: SlotId; now: Forecast; onPick: (id: string | null) => void;
  onPlay: (card: string) => void; onUndoPlay: () => void; onClose: () => void;
}) {
  const [block, part] = slot.split('-') as [typeof DAY_BLOCKS[number], typeof DAYPARTS[number]];
  const where = (id: string) => Object.entries(state.schedule).find(([, sid]) => sid === id)?.[0] as SlotId | undefined;
  const sport = sportsRightsForSlot(state, slot);
  const here = state.schedule[slot];
  // Everything that could go here, best chance first.
  const options = useMemo(() => [
    ...state.shows.filter((x) => !x.archived).map((show) => ({ id: show.id, show, film: null as OwnedRights | null })),
    ...state.rights.filter((x) => rightsById(x.defId).kind === 'film').map((film) => ({ id: film.id, show: null as Show | null, film })),
  ].filter((o) => o.id !== here).map((o) => ({ ...o, f: forecastWith(state, slot, o.id) }))
    .sort((a, b) => b.f.odds - a.f.odds || b.f.share - a.f.share), [state, slot, here]);
  const note = (id: string) => { const other = where(id); return other ? `Now on ${slotLabel(other)}` : ''; };
  const why = (f: Forecast) => (
    <div className="pick-why">
      <OddsPill odds={f.odds} big />
      <span className="tiny muted">{f.lane && laneInfo(f.lane).short}{f.premiere && ', premiere'}{f.rerun && ', rerun'}</span>
      <span className="tiny muted">{Math.round(f.share * 100)}% share</span>
    </div>
  );
  return (
    <Sheet title={slotLabel(slot)} onClose={onClose}>
      <div className="panel flat small stack-sm" style={{ marginBottom: 12 }}>
        {now.contest.rivals.map(({ rival: rv, name, formatId }) => (
          <div key={rv.id}><b style={{ color: rv.color }}>{rv.short}</b> airs <b>{name}</b> <span className="muted">{formatId === 'sports' ? 'Live sports' : `${formatById(formatId).name}, grade ${grade(rv.schedule[slot].quality)}`}</span></div>
        ))}
      </div>
      {sport && (
        <div className="panel flat small" style={{ marginBottom: 12 }}>
          {rightsById(sport.defId).icon} {rightsById(sport.defId).name} games take over this slot {seasonLabel(rightsById(sport.defId).season!)}. Whatever you schedule here waits on game weeks.
        </div>
      )}
      <div className="stack">
        {(now.contest.kind || here) && (
          <div className="now-here">
            <div className="spread">
              <div><b>{now.contest.kind ? now.contest.name : 'Filler'}</b><div className="small muted">{now.lane ? laneInfo(now.lane).text : 'On now'}</div></div>
              <OddsPill odds={now.odds} big />
            </div>
            <Plays state={state} slot={slot} now={now} onPlay={onPlay} onUndoPlay={onUndoPlay} />
            {here && <button className="btn ghost small" onClick={() => onPick(null)}>Take it off this slot</button>}
          </div>
        )}
        {!now.contest.kind && !here && state.playbook.active.includes('raid') && <Plays state={state} slot={slot} now={now} only="raid" onPlay={onPlay} onUndoPlay={onUndoPlay} />}
        {options.length === 0 && !here && <div className="empty">No finished shows yet.</div>}
        {([['free', here ? 'Swap it for' : 'Put on'], ['busy', 'Move here from another slot']] as const).map(([group, title]) => {
          const list = options.filter((o) => (group === 'busy') === !!where(o.id));
          return list.length > 0 && (
            <section key={group} className="stack">
              <h3 style={{ fontSize: 15 }}>{title}</h3>
              {list.map((o) => (
                <div key={o.id} className="pick-row">
                  {why(o.f)}
                  <div className="pick-card">
                    {o.show ? <ShowCard show={o.show} state={state} compact onClick={() => onPick(o.id)} /> : (
                      <button style={{ textAlign: 'left', width: '100%' }} onClick={() => onPick(o.id)}><RightsCard defId={o.film!.defId} owned={o.film!} state={state} /></button>
                    )}
                    <div className="row tiny muted" style={{ margin: '4px 6px 0' }}>
                      <span>Slot fit <Stars n={fitStars(o.show?.formatId ?? 'movie', block, part)} /></span><span>{note(o.id)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </section>
          );
        })}
      </div>
    </Sheet>
  );
}

/** The plays you could make here, each with what it would do to the odds. */
function Plays({ state, slot, now, only, onPlay, onUndoPlay }: { state: GameState; slot: SlotId; now: Forecast; only?: string; onPlay: (card: string) => void; onUndoPlay: () => void }) {
  if (!playsOn(state)) return null;
  const made = playIn(state, slot);
  if (made) {
    const card = cardById(made.card);
    return (
      <div className="play-made">
        <span className="small"><b>{card.icon} {card.name}</b><br /><span className="muted">{card.catch}</span></span>
        {made.card !== 'raid' && <button className="btn ghost small" onClick={onUndoPlay}>Take back</button>}
      </div>
    );
  }
  const plays = activePlays(state).filter((c) => !only || c.id === only);
  if (!plays.length) return null;
  const price = (id: string) => {
    const c = playCost(state, cardById(id), slot);
    return [c.rep && `${c.rep} rep`, c.cash && money(c.cash)].filter(Boolean).join(' + ');
  };
  return (
    <div className="stack-sm">
      {plays.map((card) => {
        const problem = playProblem(state, slot, card.id);
        const tied = card.id === 'event' || card.id === 'live' || card.id === 'marathon';
        // Marathon and Raid change what airs, so their effect is told in words instead.
        const after = !problem && card.id !== 'raid' && card.id !== 'marathon'
          ? forecastWeek({ ...state, plays: [...state.plays, { slot, card: card.id, showId: tied ? state.schedule[slot] : null, rep: 0, cash: 0 }] }, slot.split('-')[0] as typeof DAY_BLOCKS[number])[slot].odds : null;
        return (
          <button key={card.id} className="play-btn" disabled={!!problem} onClick={() => onPlay(card.id)}>
            <span className="pl-icon">{card.icon}</span>
            <span className="pl-main"><b>{card.name}</b><span className="tiny muted">{problem ?? card.text}</span></span>
            <span className="pl-side">{after !== null && <b className={cx(after > now.odds ? 'pos' : after < now.odds && 'neg')}>{oddsText(after)}</b>}<span className="tiny muted">{price(card.id)}</span></span>
          </button>
        );
      })}
    </div>
  );
}

function TeamPicker({
  state, rights, onSave, onClose,
}: { state: GameState; rights: OwnedRights; onSave: (crewId: string, talentId: string) => void; onClose: () => void }) {
  const [crew, setCrew] = useState(rights.crewId);
  const [talent, setTalent] = useState(rights.talentId);
  const def = rightsById(rights.defId);
  return (
    <Sheet title={`${def.icon} Broadcast team`} onClose={onClose}
      footer={<button className="btn primary" disabled={!crew || !talent} onClick={() => onSave(crew!, talent!)}>Save team</button>}>
      <p className="small muted" style={{ marginBottom: 12 }}>
        On game weeks they call the game and can't work in the studio. Crew uses directing, visual and audio; the commentator uses hosting and voice. Pack cards spend 1 use for the season.
      </p>
      {(['crew', 'talent'] as const).map((kind) => (
        <div key={kind}>
          <h3 style={{ fontSize: 15, margin: '8px 0' }}>{kind === 'crew' ? '🎥 Crew' : '🎙️ Commentator'}</h3>
          <div className="hscroll">
            {state.people.filter((p) => p.kind === kind).map((p) => (
              <div key={p.id} style={{ width: 190 }}>
                <PersonCard person={p} disabled={!p.house && p.uses <= 0 && p.id !== crew && p.id !== talent}
                  highlight={kind === 'crew' ? ['direction', 'image', 'audio'] : ['hosting', 'voice']}
                  selected={(kind === 'crew' ? crew : talent) === p.id}
                  onClick={() => (kind === 'crew' ? setCrew(p.id) : setTalent(p.id))} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </Sheet>
  );
}
