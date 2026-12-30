'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { answering, play, type Action, type Game } from '../lib/game.ts';
import { look } from '../lib/look.ts';
import { running } from '../lib/quiz.ts';
import { useStored, write, type Player, type SavedGame } from '../lib/store.ts';
import { useCountdown, useWakeLock } from '../lib/hooks.ts';
import { Board, Results, useGameSounds } from './Board.tsx';

/** A game with everyone in one room, run entirely by this browser. */
export function QuizScreen({ saved, again }: { saved: SavedGame; again: () => void }) {
  const { quiz } = saved, questions = useMemo(() => running(quiz), [quiz]);
  const [game, setGame] = useState<Game>(saved.game), [menu, setMenu] = useState(false), [quiet] = useStored('quiet'), [known] = useStored('players'), [wait] = useStored('wait'), [limit] = useStored('answer'), [penalty] = useStored('penalty');
  const players: Player[] = saved.players.map(p => ({ ...p, photo: known.find(k => k.id === p.id)?.photo }));
  const act = useCallback((a: Action) => setGame(now => play(now, a, questions, { penalty })), [questions, penalty]);
  const { view: q, g } = useMemo(() => look(game, questions, quiz), [game, questions, quiz]);
  useWakeLock(true);

  useEffect(() => { write('game', { ...saved, game }); }, [game, saved]);
  useEffect(() => { if (g.phase === 'intro' && !menu) { const t = setTimeout(() => act({ do: 'go' }), 2600); return () => clearTimeout(t); } }, [g.phase, g.k, menu, act]);
  useEffect(() => { if (g.picked) { const t = setTimeout(() => act({ do: 'judge' }), 1200); return () => clearTimeout(t); } }, [g.picked, act]);
  const ticking = g.phase === 'open' && !g.who && !g.paused && !g.shown && !menu && !!q?.seconds;
  useEffect(() => { if (ticking) { const t = setInterval(() => act({ do: 'tick' }), 1000); return () => clearInterval(t); } }, [ticking, act]);
  // After a right answer the quiz moves itself on, except to the final scores, which the host reveals. Opening the menu stops it.
  const moving = g.phase === 'done' && !!g.winner && wait > 0 && g.k + 1 < questions.length && !menu;
  const nextIn = useCountdown(moving, wait, g.k, () => act({ do: 'next' }));
  const timed = answering(g) && limit > 0 && !menu, thinking = useCountdown(timed, limit, g.who + ' ' + g.clue, () => act({ do: 'late' }));
  useGameSounds(g, g.left, ticking, timed ? thinking : null, quiet);

  if (g.phase === 'over' || !q) return <Results scores={g.scores} players={players}><button className="b gold" onClick={again}>Play Again</button><Link className="b line" href="/quizzes/">Pick Another Quiz</Link></Results>;
  return <Board q={q} g={g} players={players} act={act} left={g.left} ticking={ticking} thinking={timed ? thinking : null} nextIn={moving ? nextIn : null} menu={menu} setMenu={setMenu}
    menuEnd={<Link className="b line dk" href="/quizzes/">Leave, Carry On Later</Link>} />;
}
