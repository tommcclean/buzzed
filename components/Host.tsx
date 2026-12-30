'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { FEWEST } from '../lib/room.ts';
import { useLeft, useRoom, type Ended } from '../lib/online.ts';
import { useStored, write } from '../lib/store.ts';
import { useWakeLock } from '../lib/hooks.ts';
import { play, wake } from '../lib/sounds.ts';
import { Board, Results, useGameSounds } from './Board.tsx';
import { STATUS, statusOf, useNow } from './Face.tsx';
import { Invite } from './Invite.tsx';
import { QuizSettings, useSettings } from './Settings.tsx';
import { Avatar, Modal } from './ui.tsx';

const OVER: Record<Ended, [string, string]> = {
  gone: ['Game Over', 'This room has closed.'], join: ['Not Your Room', 'Only the browser that started this game can host it.'],
  elsewhere: ['Open Somewhere Else', 'You\u2019re hosting this in another tab.'], removed: ['Game Over', 'This room has closed.'],
};

/** The host's screen for an online game. The server runs the quiz, and this shows it. */
export function Host({ code }: { code: string }) {
  const { state, live, ended, send, act, ahead } = useRoom(code, 'host'), [menu, setMenu] = useState(false), [paused, setPaused] = useState<boolean | null>(null), [settings, setSettings] = useState(false), [ending, setEnding] = useState(false), [quiet] = useStored('quiet');
  const { value } = useSettings(), left = useLeft(state?.timer ?? null, ahead), now = useNow() + ahead.current;
  useWakeLock(true);
  useEffect(() => { if (state?.phase === 'lobby') send({ t: 'settings', settings: value }); }, [value.answer, value.wait, value.penalty, state?.phase, live, send]); // eslint-disable-line react-hooks/exhaustive-deps
  // Coming back to a paused game finds it still paused.
  useEffect(() => { if (state?.phase === 'play' && paused === null) setPaused(state.held); }, [state?.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (live && paused !== null) send({ t: 'hold', on: menu || paused, keep: paused }); }, [menu, paused, live, send]);
  useEffect(() => { if (ended) write('room', null); }, [ended]);
  // Everybody in earshot of this screen hears whoever buzzed.
  const heard = useRef<number | null>(null);
  useEffect(() => {
    if (!state) return;
    const p = state.players.find(p => p.id === state.buzzer);
    if (heard.current !== null && state.buzzes > heard.current && p && !quiet) void play(p.sound === 'My Recording' ? 'Honk' : p.sound, p.pitch);
    heard.current = state.buzzes;
  }, [state?.buzzes]); // eslint-disable-line react-hooks/exhaustive-deps
  const what = state?.timer?.what, g = state?.game?.g ?? null, shown = what === 'clock' ? left : g?.left ?? 0;
  useGameSounds(g, shown, what === 'clock', what === 'late' ? left : null, quiet);

  if (ended) return <main className="page mid"><h1 className="s big">{OVER[ended][0]}</h1><p>{OVER[ended][1]}</p><Link className="b red" href="/quizzes/">Pick a Quiz</Link></main>;
  if (!state) return <main className="page mid"><h1 className="s big">Opening the Room</h1></main>;
  // Moving on by hand also carries on.
  const tap: typeof act = a => { act(a); if (a.do === 'next') setPaused(false); };
  const end = () => { send({ t: 'end' }); setEnding(false); };
  const lost = !live && <p className="lost" role="status">Reconnecting</p>;
  const sure = ending && <Modal title="End the Game?" close={() => setEnding(false)}><p>Everyone is sent home and the room closes.</p><div className="bar end"><button className="b red" disabled={!live} onClick={end}>End the Game</button></div></Modal>;

  if (state.phase === 'lobby') {
    const waiting = state.players.filter(p => !p.ready).length, go = state.players.length >= FEWEST && !waiting;
    return <main className="lob">{lost}{sure}
      <div className="bar lobh"><h1 className="s g">{state.title}</h1><button className="b line" onClick={() => setEnding(true)}>Close Room</button><button className="b line" onClick={() => setSettings(true)}>Quiz Settings</button></div>
      <Invite code={state.code} />
      <section className="lobp"><h2 className="s">{state.players.length ? 'Who\u2019s Here' : 'Waiting for Players'}</h2>
        <ul>{state.players.map(p => <li key={p.id} className={p.ready ? 'ok' : ''}><Avatar player={p} status={statusOf(p, now)} /><span className="g"><b>{p.name}</b><small>{statusOf(p, now) !== 'here' ? STATUS[statusOf(p, now)] : p.ready ? 'Ready' : 'Getting ready'}</small></span>
          <button className="rm" aria-label={`Remove ${p.name}`} onClick={() => send({ t: 'kick', id: p.id })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button></li>)}</ul>
        <button className="b red start" disabled={!go} onClick={() => { void wake(); send({ t: 'start' }); }}>{go ? 'Start Quiz' : state.players.length < FEWEST ? 'You Need at Least Two Players' : `Waiting for ${waiting} to Get Ready`}</button></section>
      {settings && <QuizSettings close={() => setSettings(false)} />}</main>;
  }
  if (!g || !state.game) return null;
  if (g.phase === 'over') return <><Results scores={g.scores} players={state.players}><button className="b gold" disabled={!live} onClick={end}>Finish</button></Results>{lost}</>;
  return <>{lost}{sure}<Board q={state.game.view} g={g} players={state.players} act={tap} left={shown} ticking={what === 'clock'} thinking={what === 'late' ? left : null} nextIn={what === 'next' ? left : null} menu={menu} setMenu={setMenu} paused={!!paused} setPaused={setPaused} online ahead={ahead.current}
    menuTop={<p>Game code <b className="s">{state.code}</b>. Anyone who drops out can come back with it.</p>} menuEnd={<button className="b soft del" onClick={() => { setMenu(false); setEnding(true); }}>End the Game</button>} /></>;
}
