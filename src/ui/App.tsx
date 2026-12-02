// 画面の入口である。ロビー・対局・記録の再生を切り替え、設定を保存する。
import { useState } from 'react';
import './styles.css';
import { DEFAULT_DATA, createRecord, type ReplayRecord } from '../game';
import { GameView } from './GameView';
import { IconGallery } from './IconGallery';
import { Lobby, seatsWithHuman } from './Lobby';
import { buildIndex, type ReplayIndex } from './replay';
import { ReplayView } from './ReplayView';
import { createSession, sessionFromSaved, type GameSetup } from './session';
import { loadSettings, parseHash, saveSettings, type Settings } from './settings';
import { browserStorage, clearGame, loadGame, saveGame, type Loaded } from './storage';

type Replaying = { readonly index: ReplayIndex; readonly setup: GameSetup | null };

export const App = () => {
  const hash = parseHash(window.location.hash);
  const [settings, setSettings] = useState<Settings>(() => {
    const loaded = loadSettings(browserStorage());
    return hash.speed === undefined ? loaded : { ...loaded, speed: hash.speed };
  });
  const [saved, setSaved] = useState<Loaded | null>(() => loadGame(browserStorage()));
  const [playing, setPlaying] = useState<Loaded | null>(null);
  const [replaying, setReplaying] = useState<Replaying | null>(null);
  const [gameKey, setGameKey] = useState(0);

  const changeSettings = (next: Settings) => {
    setSettings(next);
    saveSettings(browserStorage(), next);
  };

  const startGame = (loaded: Loaded) => {
    clearGame(browserStorage());
    saveGame(browserStorage(), loaded.session);
    setReplaying(null);
    setPlaying(loaded);
    setGameKey((k) => k + 1);
  };

  const replay = (record: ReplayRecord, setup: GameSetup | null) => {
    setPlaying(null);
    setReplaying({ index: buildIndex(record, DEFAULT_DATA), setup });
  };

  if (hash.icons === true) return <IconGallery />;

  if (replaying !== null) {
    return (
      <ReplayView
        index={replaying.index}
        setup={replaying.setup}
        settings={settings}
        onClose={() => {
          setSaved(loadGame(browserStorage()));
          setReplaying(null);
        }}
        onPlayFrom={(k, humanSeat) => {
          const { record } = replaying.index;
          const players = record.config.players;
          const setup: GameSetup = { players, seed: record.seed, seats: replaying.setup?.seats ?? seatsWithHuman(players, humanSeat) };
          // いまのデータで再生できた手までを、いまのデータの版の記録として続ける。
          const base = createRecord(players, record.seed, DEFAULT_DATA);
          try {
            const session = sessionFromSaved({ format: 1, setup, record: { ...base, moves: record.moves.slice(0, k) } });
            startGame({ session, thinking: undefined });
          } catch (e) {
            window.alert(`この局面からは遊べません: ${String(e)}`);
          }
        }}
      />
    );
  }

  if (playing !== null) {
    return (
      <GameView
        key={gameKey}
        initial={playing.session}
        initialThinking={playing.thinking}
        settings={settings}
        onSettings={changeSettings}
        onReplay={(record, setup) => replay(record, setup)}
        onExit={() => {
          setSaved(loadGame(browserStorage()));
          setPlaying(null);
        }}
      />
    );
  }
  return (
    <Lobby
      initialSeed={hash.seed ?? null}
      canContinue={saved !== null && saved.session.states[saved.session.states.length - 1]?.phase !== 'over'}
      onContinue={() => {
        if (saved === null) return;
        setPlaying(saved);
        setGameKey((k) => k + 1);
      }}
      onStart={(setup) => startGame({ session: createSession(setup), thinking: undefined })}
      onReplay={(record) => replay(record, null)}
    />
  );
};
