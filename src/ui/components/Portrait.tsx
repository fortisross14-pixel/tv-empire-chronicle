import type { Person } from '../../engine';

const SKIN: [string, string][] = [['#ffdcc2', '#f0b896'], ['#f3c9a8', '#dda27c'], ['#dfa67a', '#c28657'], ['#b9794f', '#985d38'], ['#8a5a3a', '#6d4329'], ['#6b4430', '#50301f']];
const HAIR = ['#2b2233', '#4a2f22', '#7a4a2a', '#b5652f', '#e3b04b', '#8c2f39', '#1f2a44'];
const GREY = ['#c9ccd8', '#e8e8ef', '#a3a6b5'];

/** A number for each part of the face, always the same for the same person. */
function dice(id: string) {
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (n: number, i: number) => { let x = Math.imul(h ^ (i * 2654435761), 1597334677); x ^= x >>> 15; x = Math.imul(x, 2246822519); x ^= x >>> 13; return (x >>> 0) % n; };
}

type Style = 'long' | 'bob' | 'bun' | 'curly' | 'short' | 'crop' | 'side' | 'bald' | 'spiky' | 'cap';
const STYLES: Record<'woman' | 'man' | 'any', Style[]> = {
  woman: ['long', 'bob', 'bun', 'curly', 'side', 'long'],
  man: ['short', 'crop', 'side', 'spiky', 'curly', 'bald'],
  any: ['short', 'bob', 'curly', 'bun', 'side', 'cap', 'crop', 'long'],
};

/** Hair falling behind the head and shoulders. */
function Behind({ s, c }: { s: Style; c: string }) {
  if (s === 'long') return <path d="M14 28C12 8 52 8 50 28L53 54H11Z" fill={c} />;
  if (s === 'bob') return <path d="M14.5 28C13 9 51 9 49.5 28L51 41Q32 48 13 41Z" fill={c} />;
  if (s === 'bun') return <circle cx="32" cy="8.5" r="7.5" fill={c} />;
  if (s === 'curly') return <g fill={c}>{[[17, 25, 8], [20, 15, 8], [32, 11, 9], [44, 15, 8], [47, 25, 8], [16, 34, 6], [48, 34, 6]].map(([x, y, r]) => <circle key={x + y} cx={x} cy={y} r={r} />)}</g>;
  return null;
}
/** The fringe, or whatever else sits on top of the head. */
function Front({ s, c, accent }: { s: Style; c: string; accent: string }) {
  switch (s) {
    case 'long': return <path d="M18 27C17 12 47 12 46 27C42 24 37 20 34 16C30 22 24 25 18 27Z" fill={c} />;
    case 'bob': return <path d="M17.5 28C16 11 48 11 46.5 28C44 23 42 21 32 21S20 23 17.5 28Z" fill={c} />;
    case 'bun': return <path d="M18 26C18 11 46 11 46 26C43 19 38 16.5 32 16.500S21 19 18 26Z" fill={c} />;
    case 'curly': return <g fill={c}>{[[21, 18, 5], [28, 15, 5.5], [36, 15, 5.5], [43, 18, 5]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}</g>;
    case 'short': return <path d="M17.5 28C15 11 49 9 46.5 28L44.5 22C38 23 26 22 21 19.500L19.5 23Z" fill={c} />;
    case 'crop': return <path d="M18 25C17 10 47 10 46 25C44 18.5 40 17 32 17S20 18.5 18 25Z" fill={c} />;
    case 'side': return <path d="M17.5 29C14 9 50 8 46.5 28C45 23 41 21 36 20C28 21 21 20 20 16C19 21 19 25 17.5 29Z" fill={c} />;
    case 'spiky': return <path d="M18 26L15 15L22 17L23 8L30 14L35 6L38 14L46 9L44 18L49 18L46 26C43 20 39 19 32 19S21 20 18 26Z" fill={c} />;
    case 'cap': return <g><path d="M17.5 24C16 8 48 8 46.5 24Z" fill={accent} /><path d="M17 23H47Q56 24 57 27Q48 25.5 17 26Z" fill="#241344" opacity=".55" /><circle cx="32" cy="11.5" r="1.6" fill="#fff" /></g>;
    default: return null;
  }
}

/** A drawn face for a person card: the same person always looks the same. */
export function Portrait({ person }: { person: Person }) {
  const d = dice(person.id + person.name);
  const talent = person.kind === 'talent' ? person : null;
  const [skin, shade] = SKIN[d(SKIN.length, 1)];
  const old = talent?.age === 'senior' || (!talent && d(7, 2) === 0);
  const child = talent?.age === 'child';
  const hair = old ? GREY[d(3, 3)] : HAIR[d(HAIR.length, 3)];
  const styles = STYLES[talent?.gender ?? 'any'];
  let style = styles[d(styles.length, 4)];
  if (style === 'bald' && (child || talent?.age === 'teen')) style = 'spiky';
  const h = person.hue;
  const shirt = `hsl(${(h + 200) % 360} 55% 46%)`, accent = `hsl(${(h + 40) % 360} 85% 62%)`;
  const glasses = person.kind === 'writer' ? d(3, 5) < 2 : d(6, 5) === 0;
  const beard = (talent ? talent.gender === 'man' && !child && talent.age !== 'teen' : style === 'crop' || style === 'short') && d(5, 6) < 2;
  const lip = talent?.gender === 'woman' && !child ? '#c43d5a' : '#a8483f';
  const id = `pt${person.id.replace(/\W/g, '')}`;
  return (
    <svg className="portrait" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <radialGradient id={id} cx=".35" cy=".2" r="1"><stop offset="0" stopColor={`hsl(${h} 78% 72%)`} /><stop offset="1" stopColor={`hsl(${(h + 330) % 360} 58% 36%)`} /></radialGradient>
      </defs>
      <rect width="64" height="64" fill={`url(#${id})`} />
      <circle cx="50" cy="12" r="20" fill="#fff" opacity=".09" /><circle cx="50" cy="12" r="11" fill="#fff" opacity=".1" />
      <g transform={child ? 'translate(5.8 9.5) scale(.82)' : undefined}>
        <Behind s={style} c={hair} />
        {/* Shoulders and what they wear. */}
        <path d="M8 66C8 51 20 47 32 47S56 51 56 66Z" fill={person.kind === 'talent' && !child ? '#2b2547' : shirt} />
        {person.kind === 'talent' && !child && (talent!.gender === 'man'
          ? <><path d="M25 47L32 60L39 47Z" fill="#fff" /><path d="M32 51l-5-2.500v5.500zM32 51l5-2.500v5.500z" fill={accent} /></>
          : <><path d="M22 47.500Q32 60 42 47.500L41 46H23Z" fill={skin} /><path d="M24 49.500Q32 57 40 49.5" fill="none" stroke={accent} strokeWidth="1.6" strokeDasharray=".1 2.6" strokeLinecap="round" /></>)}
        {person.kind === 'writer' && <path d="M24 45H40V51Q32 55 24 51Z" fill={shirt} stroke="rgba(0,0,0,.18)" />}
        {person.kind === 'crew' && <path d="M22 48L28 66M42 48L36 66" stroke="rgba(255,255,255,.55)" strokeWidth="2.4" />}
        <path d="M27 38H37V47Q32 51 27 47Z" fill={shade} />
        {/* Head. */}
        <circle cx="17.5" cy="30" r="3.2" fill={shade} /><circle cx="46.5" cy="30" r="3.2" fill={shade} />
        <path d="M18 25C18 13 46 13 46 25V31C46 39 39 44 32 44S18 39 18 31Z" fill={skin} />
        {beard && <path d="M18 30C19 34 23 35 26 34.500Q32 32.5 38 34.500C41 35 45 34 46 30V32C46 40 39 45.5 32 45.500S18 40 18 32Z" fill={hair} opacity=".92" />}
        <circle cx="22.5" cy="34" r="2.6" fill="#ff6b81" opacity=".22" /><circle cx="41.5" cy="34" r="2.6" fill="#ff6b81" opacity=".22" />
        <g fill="#2b2233"><ellipse cx="26" cy="29" rx="1.9" ry="2.4" /><ellipse cx="38" cy="29" rx="1.9" ry="2.4" /></g>
        <circle cx="26.7" cy="28.2" r=".7" fill="#fff" /><circle cx="38.7" cy="28.2" r=".7" fill="#fff" />
        <path d="M23 24.500q3-1.8 5.5-.4M35.5 24.100q3-1.4 5.5.4" fill="none" stroke={old ? '#8b8d9c' : style === 'bald' ? '#3a2c30' : hair} strokeWidth="1.5" strokeLinecap="round" />
        <path d="M32 29.500q1.6 3-.6 3.6" fill="none" stroke={shade} strokeWidth="1.4" strokeLinecap="round" />
        {d(3, 7) ? <path d="M27.5 36.500Q32 41.5 36.5 36.500Z" fill="#fff" stroke={lip} strokeWidth="1.3" strokeLinejoin="round" /> : <path d="M28 37.300Q32 40 36 37.3" fill="none" stroke={lip} strokeWidth="1.7" strokeLinecap="round" />}
        <Front s={style} c={hair} accent={accent} />
        {glasses && <g fill="rgba(255,255,255,.16)" stroke={accent} strokeWidth="1.4"><circle cx="26" cy="29.3" r="4.5" /><circle cx="38" cy="29.3" r="4.5" /><path d="M30.5 29h3" /></g>}
        {person.kind === 'crew' && style !== 'cap' && <g fill="none" stroke="#2b2547" strokeWidth="2.4" strokeLinecap="round"><path d="M16.5 29C15 8 49 8 47.5 29" /><path d="M16.5 33Q18 40 25 40" strokeWidth="1.5" /><rect x="13.5" y="26" width="4.5" height="8" rx="2" fill={accent} strokeWidth="1" /><rect x="46" y="26" width="4.5" height="8" rx="2" fill={accent} strokeWidth="1" /></g>}
      </g>
    </svg>
  );
}
