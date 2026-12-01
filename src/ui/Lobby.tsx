// ロビーである。人数、席ごとの人/AI と名前と AI の性格、シードを決めて対局を始める。
import { useState } from 'react';
import type { PlayerCount } from '../data';
import { DEFAULT_DATA } from '../game';
import { ReferenceDialog } from './Reference';
import { TipLayer } from './Tooltip';
import type { ReplayRecord } from '../game';
import { parseRecord } from './replay';
import type { GameSetup, SeatConfig } from './session';

const RULES_URL = 'https://github.com/okuson-droid/original-boardgame/blob/main/rules.md';

/** AI の性格の画面での名前。キーは src/ai/agent.ts の PROFILES。 */
export const PROFILE_NAME: Readonly<Record<string, string>> = {
  balanced: '万能',
  housing: '住宅好き',
  commerce: '商工好き',
  roads: '道好き',
  patient: '待ち上手',
  evictor: '立ち退き屋',
  saver: '倹約家',
};

const DEFAULT_PROFILES = ['roads', 'commerce', 'housing'];

/** 記録の局面から遊ぶときの席(humanSeat だけ人、ほかは AI)。 */
export const seatsWithHuman = (players: number, humanSeat: number): SeatConfig[] =>
  Array.from({ length: players }, (_, i): SeatConfig =>
    i === humanSeat ? { kind: 'human', name: 'あなた', profile: null } : { kind: 'ai', name: `AI ${i}`, profile: DEFAULT_PROFILES[i % 3] ?? 'balanced' },
  );

const defaultSeats = (): SeatConfig[] => [
  { kind: 'human', name: 'あなた', profile: null },
  ...DEFAULT_PROFILES.map((profile, i): SeatConfig => ({ kind: 'ai', name: `AI ${i + 1}`, profile })),
];

type Props = {
  readonly initialSeed: number | null;
  readonly canContinue: boolean;
  readonly onContinue: () => void;
  readonly onStart: (setup: GameSetup) => void;
  readonly onReplay: (record: ReplayRecord) => void;
};

const freshSeed = (): number => {
  // 対局の外の値なので、ブラウザの乱数を使ってよい。対局の中の乱数は GameState のシード付き擬似乱数だけである。
  const buffer = new Uint32Array(1);
  window.crypto.getRandomValues(buffer);
  return (buffer[0] ?? 1) % 1_000_000_000;
};

export const Lobby = ({ initialSeed, canContinue, onContinue, onStart, onReplay }: Props) => {
  const [players, setPlayers] = useState<PlayerCount>(3);
  const [seats, setSeats] = useState<SeatConfig[]>(defaultSeats);
  const [seedText, setSeedText] = useState(initialSeed === null ? '' : String(initialSeed));
  const [reference, setReference] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const used = seats.slice(0, players);
  const humans = used.filter((s) => s.kind === 'human').length;

  const update = (i: number, change: Partial<SeatConfig>) =>
    setSeats((list) => list.map((s, j) => (j === i ? { ...s, ...change } : s)));

  return (
    <div className="lobby">
      <h1>分岐と合流(仮題)</h1>
      <p>
        街づくりの対戦ボードゲームです。非公開の図面に道や建物を描き、着工を宣言すると、受付順に街へ建てていきます。{DEFAULT_DATA.constants.rounds}
        ラウンドで、建物・住宅・道・公募・資金の得点が多い人の勝ちです。
      </p>
      <p>
        ルールの全文は{' '}
        <a href={RULES_URL} target="_blank" rel="noreferrer">
          rules.md
        </a>{' '}
        にあります。
      </p>
      <p>
        <button type="button" className="small" data-ui="reference" onClick={() => setReference(true)}>
          早見表・カードの一覧
        </button>
      </p>
      {canContinue && (
        <button type="button" className="primary" data-ui="continue" onClick={onContinue}>
          続きから遊ぶ
        </button>
      )}
      <h2>新しい対局</h2>
      <div className="lobby-row" role="group" aria-label="人数">
        人数:
        {([3, 4] as const).map((n) => (
          <button key={n} type="button" data-ui={`players-${n}`} className={`toggle ${players === n ? 'on' : ''}`} onClick={() => setPlayers(n)}>
            {n}人
          </button>
        ))}
      </div>
      <table className="seats">
        <tbody>
          {used.map((s, i) => (
            <tr key={i}>
              <td className={`seat-chip seat-bg-${i}`}>席{i}</td>
              <td>
                <select data-ui={`kind-${i}`} value={s.kind} onChange={(e) => update(i, e.target.value === 'human' ? { kind: 'human', profile: null } : { kind: 'ai', profile: DEFAULT_PROFILES[i % 3] ?? 'balanced' })}>
                  <option value="human">人</option>
                  <option value="ai">AI</option>
                </select>
              </td>
              <td>
                <input data-ui={`name-${i}`} value={s.name} maxLength={12} onChange={(e) => update(i, { name: e.target.value })} aria-label={`席${i}の名前`} />
              </td>
              <td>
                {s.kind === 'ai' && (
                  <select data-ui={`profile-${i}`} value={s.profile ?? 'balanced'} onChange={(e) => update(i, { profile: e.target.value })} aria-label={`席${i}の AI の性格`}>
                    {Object.entries(PROFILE_NAME).map(([k, name]) => (
                      <option key={k} value={k}>
                        {name}
                      </option>
                    ))}
                  </select>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {humans >= 2 && <p className="muted">人が2人以上のときは、1台の画面を交代で使います。番が替わるたびに画面を隠すので、次の人に渡してください。</p>}
      <div className="lobby-row">
        <label>
          シード(空なら無作為):{' '}
          <input data-ui="seed" inputMode="numeric" value={seedText} onChange={(e) => setSeedText(e.target.value.replace(/\D/g, ''))} />
        </label>
      </div>
      <button
        type="button"
        className="primary"
        data-ui="start"
        onClick={() =>
          onStart({
            players,
            seed: seedText === '' ? freshSeed() : Number(seedText),
            seats: used.map((s, i) => ({ ...s, name: s.name.trim() === '' ? `席${i}` : s.name.trim() })),
          })
        }
      >
        対局を始める
      </button>
      <h2>記録</h2>
      <p>
        <label className="file-button">
          記録を読み込んで再生する
          <input
            type="file"
            accept="application/json,.json"
            data-ui="import"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file === undefined) return;
              void file.text().then((text) => {
                const parsed = parseRecord(text);
                if ('error' in parsed) setImportError(parsed.error);
                else {
                  setImportError(null);
                  onReplay(parsed.record);
                }
              });
            }}
          />
        </label>
      </p>
      {importError !== null && (
        <p className="bad" role="alert">
          読み込めませんでした: {importError}
        </p>
      )}
      <p className="muted">対話プレイのコマンド(npm run play)の記録も読み込めます。</p>
      {reference && <ReferenceDialog data={DEFAULT_DATA} state={null} seatName={(s) => `席${s}`} onClose={() => setReference(false)} />}
      <TipLayer />
      <p className="muted">対局はこのブラウザに自動で保存され、再読み込みしても続きから遊べます。AI はシミュレーション用の打ち手で、あまり強くありません。</p>
    </div>
  );
};
