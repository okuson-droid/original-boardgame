// 手番の音である。Web Audio で合成し、素材のファイルを持たない。
// 自分の手番は倍音を重ねた目立つ音(小さなスピーカーでも聞こえる高めの音)、それ以外は小さく1音。

let context: AudioContext | null = null;

const audio = (): AudioContext | null => {
  try {
    if (context === null) context = new AudioContext();
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    return null;
  }
};

/** 利用者の操作の中で呼び、音を出せる状態にする(ブラウザは操作の前に音を出させない)。 */
export const unlockAudio = (): void => {
  audio();
};

const tone = (ctx: AudioContext, freq: number, start: number, length: number, gain: number) => {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(gain, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(g).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length + 0.05);
};

export const playTurnSound = (mine: boolean): void => {
  const ctx = audio();
  if (ctx === null || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  if (mine) {
    // 2音の上行に、2倍・3倍の倍音を重ねる。
    for (const [freq, at] of [
      [880, 0],
      [1175, 0.14],
    ] as const) {
      tone(ctx, freq, t + at, 0.35, 0.22);
      tone(ctx, freq * 2, t + at, 0.25, 0.08);
      tone(ctx, freq * 3, t + at, 0.18, 0.04);
    }
  } else {
    tone(ctx, 660, t, 0.12, 0.05);
  }
};
