/** The bell itself. It swings each time `hits` goes up. */
export function Bell({ hits }: { hits: number }) {
  return <>{hits > 0 && <span key={hits} className="ring" />}
    <svg key={'b' + hits} className={hits ? 'hit' : ''} viewBox="0 0 360 360" aria-hidden="true"><ellipse cx="184" cy="326" rx="168" ry="24" fill="#5c2f13" /><path d="M22 296h316v14a22 22 0 0 1-22 22H44a22 22 0 0 1-22-22z" fill="#1a1c1b" />
      <g className="knob"><rect x="164" y="66" width="32" height="46" fill="#c98a16" /><ellipse cx="180" cy="58" rx="46" ry="24" fill="#d6303a" /></g>
      <path d="M36 290C36 176 96 104 180 104s144 72 144 186z" fill="#f2b632" /><path d="M180 104c84 0 144 72 144 186h-58c0-104-24-172-86-186z" fill="#c98a16" /><path d="M70 262c4-62 32-104 74-122" fill="none" stroke="#fff" strokeWidth="14" strokeLinecap="round" /><rect x="26" y="280" width="308" height="20" rx="10" fill="#f7cf73" /></svg></>;
}
