// 画面の入口である。ロビーと対局を切り替え、設定を保存する。
import { useState } from 'react';
import './styles.css';
import { GameView } from './GameView';
import { Lobby } from './Lobby';
import { createSession } from './session';
import { loadSettings, parseHash, saveSettings, type Settings } from './settings';
import { browserStorage, clearGame, loadGame, saveGame, type Loaded } from './storage';

export const App = () => {
  const hash = parseHash(window.location.hash);
  const [settings, setSettings] = useState<Settings>(() => {
    const loaded = loadSettings(browserStorage());
    return hash.speed === undefined ? loaded : { ...loaded, speed: hash.speed };
  });
  const [saved, setSaved] = useState<Loaded | null>(() => loadGame(browserStorage()));
  const [playing, setPlaying] = useState<Loaded | null>(null);
  const [gameKey, setGameKey] = useState(0);

  const changeSettings = (next: Settings) => {
    setSettings(next);
    saveSettings(browserStorage(), next);
  };

  if (playing !== null) {
    return (
      <GameView
        key={gameKey}
        initial={playing.session}
        initialThinking={playing.thinking}
        settings={settings}
        onSettings={changeSettings}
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
      onStart={(setup) => {
        clearGame(browserStorage());
        const session = createSession(setup);
        saveGame(browserStorage(), session);
        setPlaying({ session, thinking: undefined });
        setGameKey((k) => k + 1);
      }}
    />
  );
};
