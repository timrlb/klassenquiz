// Data model of the app for the type check (D7, Etappe 3, Dec 2026): `npm run typecheck` (tsc, no build step, nothing of this
// ends up in index.html). Files with `// @ts-check` in the first line are checked against these types. The saved format is
// described here once; CLAUDE.md ("Daten") names the same fields. Saved names never change, old formats stay readable
// (sanitizeQuiz/sanitizeGame), so a field may only be added here as optional or with a default set when reading.

type Lang = 'de' | 'en' | 'fr' | 'es';
type ItemType = 'open' | 'mc' | 'tf';
type PuKind = 'swap' | 'second' | 'turbo' | 'extra' | 'radar';
type ModeId = 'one' | 'all';

interface McOption { t: string; ok: boolean }
interface Item {
  id: string; q: string;
  a: string;                            // open: the solution; mc/tf: the explanation (as before Etappe 6)
  ex: string;                           // open: the explanation (Etappe 6, Dec 2026; '' in older data); see itemExpl()
  img: string; aimg: string;            // data:image/… or ''
  type: ItemType; opts: McOption[]; tf: boolean | null;
}
interface Category { id: string; name: string; items: Item[] }
/** Saved as quiz:<id>. One item per point row in every category. */
interface Quiz { id: string; topic: string; lang: Lang; points: number[]; categories: Category[]; updated: number }

interface Team { id: string; name: string; adjust: number }
/** A played question (game.played[itemId]). */
interface Played {
  alloc: Record<string, number>;        // points per team id, whole numbers, may be negative
  at?: number;                          // time of the first answer (ms)
  rt?: number;                          // time to answer: question opened → answer shown (ms)
  jk?: true;                            // there was a joker on it
  turn?: string;                        // team on turn
  all?: true;                           // played in the mode "all teams answer"
  tb?: string[];                        // teams whose turbo was used on it
  base?: number;                        // swapped-in question: value of the question chosen first
  sw?: string;                          // swapped-in question: the question swapped away
  sc?: string;                          // team that used a second chance on it
  xt?: true;                            // an extra turn was used after it
  rd?: string;                          // team that found it with the joker radar
  fn?: true;                            // played in the Endspurt: counts double
  ps?: string[];                        // teams it was passed to, in order (Etappe 7)
}
/** A question being passed on (Etappe 7): teams it went to, struck options, the team holding it answered wrong. */
interface Pass { id: string; teams: string[]; struck: number[]; miss: boolean }
interface Swap { from: string; to: string; base: number; team: string | null }
/** Saved as game:<quizId>. Team total = adjust + sum of alloc (the turbo is already inside alloc). */
interface Game {
  teams: Team[]; played: Record<string, Played>; jokers: string[];
  pu: Record<string, PuKind>;           // held power-ups per team
  puDone: number; puLast: number;       // round of the last check / of the last power-up given
  turbo: string[]; extra: string | null;// switched on, not used yet
  seen: string[];                       // swapped away, open and known
  swap: Swap | null;                    // swapped-in question until the next answer
  second: { id: string; team: string } | null;   // second chance until the next answer
  radar: { id: string; team: string }[];        // jokers found by the joker radar, shown on the board until answered (one object or null until 16.12.2026)
  pass: Pass | null;                    // passing on and tapped options until the next answer (Etappe 7; missing in older data)
  started: boolean; turnSet?: boolean; turn: string | null;
  finishedShown: boolean; decidedShown: boolean; ended: boolean;
}
interface Settings { sound: boolean; timer: number; jokers: boolean; allAnswer: boolean; powerUps: boolean; finale: boolean }
/** Saved as meta. */
interface Meta extends Settings { order: string[]; activeId: string | null; seed: number }

/** Where a question sits on the board. */
interface Cell { item: Item; c: number; r: number }
/** What the rules get: the open quiz, its game, the settings and the board index (04b-rules.js). */
interface RuleState { quiz: Quiz; game: Game; settings: Settings; index: Map<string, Cell> }

/** One entry of the mode table (04a-modes.js). */
interface Mode {
  id: ModeId; label: string; short: string; desc: string; icon: string; standard: boolean;
  pick: boolean; flagAll: boolean; countsTurns: boolean; passOn: boolean;
  turboAnyTurn: boolean; turboForAll: boolean;
  puKinds: PuKind[]; puSecond: boolean;
  puDesc: Partial<Record<PuKind, string>>; puReplace: Partial<Record<PuKind, PuKind>>;
  winners: 'sole' | 'all';
}
/** What settling an answer brings, in the order the screen shows it (04e-rules-answer.js). */
type AnswerEvent =
  | { type: 'points'; deltas: { tm: Team; d: number }[]; double: boolean }
  | { type: 'lead'; tm: Team }
  | { type: 'overtake'; tm: Team; passed: Team[]; place: number }
  | { type: 'extra'; tm: Team }
  | { type: 'powerUps'; gifts: { tm: Team; kind: PuKind }[] }
  | { type: 'finale'; n: number }
  | { type: 'radarGone'; teams: Team[] }
  | { type: 'finished' }
  | { type: 'decided'; tm: Team };
interface AnswerResult { prev: Played | null; keepTurn: boolean; leader: string | null; events: AnswerEvent[] }
/** One entry of the power-up table (04c-rules-powerups.js): strength and text keys. */
interface PuInfo { strong: boolean; name: string; short: string; desc: string; when: string }

// Joined in by tools/build.py, not part of src/app.
declare const DEFAULT_QUIZZES: unknown[];
declare const VENDOR: Record<string, () => void>;
declare const I18N: Record<string, Record<string, string>>;
