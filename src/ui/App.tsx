// 画面の入口である。保存した対局があれば続きから、なければ始める画面を出す。
import { useState } from 'react';
import './styles.css';
import { GameScreen } from './GameScreen';
import { clearSaved, loadSaved, newSaved, startSaved, useGame, type Saved } from './useGame';

const Game = ({ initial, onNewGame }: { initial: Saved; onNewGame: () => void }) => {
  const [fast, setFast] = useState(false);
  // 実行の場面には「撤回する」もあるので、自動で実行するのは利用者が選んだときだけにする(decisions.md I-032)。
  const [autoExec, setAutoExec] = useState(false);
  const session = useGame(initial, fast ? 60 : 450, autoExec);
  return <GameScreen session={session} onNewGame={onNewGame} fast={fast} onFast={setFast} autoExec={autoExec} onAutoExec={setAutoExec} />;
};

/** 新しい対局のシード。対局の中の乱数は GameState のシード付き擬似乱数だけを使う(ここは対局の外)。 */
const freshSeed = (): number => {
  const buffer = new Uint32Array(1);
  window.crypto.getRandomValues(buffer);
  return (buffer[0] ?? 1) % 1_000_000_000;
};

const Title = ({ onStart }: { onStart: (seed: number) => void }) => {
  const [seedText, setSeedText] = useState('');
  return (
    <div className="title">
      <h1>分岐と合流(仮題)</h1>
      <p>街づくりの対戦ボードゲーム。あなたと AI 2人の3人で、8ラウンドを遊ぶ(ルール v0.7)。</p>
      <ul>
        <li>設計フェイズに、非公開の図面へ道や建物を描く。</li>
        <li>着工を宣言すると、着工フェイズに受付順で図面を街へ実行する。先に建った物と重なれば衝突になる。</li>
        <li>建物に入居者を迎えると家賃が入る。建物・住宅の補正・道・公募・資金が得点になる。</li>
      </ul>
      <p>
        詳しいルールは{' '}
        <a href="https://github.com/okuson-droid/original-boardgame/blob/main/rules.md" target="_blank" rel="noreferrer">
          rules.md
        </a>{' '}
        にある。
      </p>
      <div className="title-start">
        <button type="button" className="primary" onClick={() => onStart(seedText === '' ? freshSeed() : Number(seedText) || 1)}>
          対局を始める
        </button>
        <label>
          シード(空なら無作為)
          <input inputMode="numeric" value={seedText} onChange={(e) => setSeedText(e.target.value.replace(/\D/g, ''))} />
        </label>
      </div>
      <p className="muted">対局はこのブラウザに自動で保存され、再読み込みしても続きから遊べる。</p>
    </div>
  );
};

export const App = () => {
  const [saved, setSaved] = useState<Saved | null>(() => loadSaved());
  const [gameKey, setGameKey] = useState(0);
  if (saved === null) {
    return (
      <Title
        onStart={(seed) => {
          setSaved(startSaved(newSaved(seed)));
          setGameKey((k) => k + 1);
        }}
      />
    );
  }
  return (
    <Game
      key={gameKey}
      initial={saved}
      onNewGame={() => {
        clearSaved();
        setSaved(null);
      }}
    />
  );
};
