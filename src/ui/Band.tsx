// 帯である。画面に1か所だけ置き、いま選ぶ人・いま何をすべきかの文・決定のボタン・取り消しを並べる。
// ボタンは決まった枠に置き、使わない枠は見えないまま場所を取る(文や場面が変わってもボタンの位置をずらさない)。
import type { ReactNode } from 'react';

export type BandButton = {
  readonly key: string;
  readonly label: string;
  readonly title?: string;
  /** ゲームを進めるボタンなら選択肢の ID(data-target)、進めないボタンなら data-ui の名前。 */
  readonly target?: string;
  readonly ui?: string;
  readonly primary?: boolean;
  readonly onClick: () => void;
};

type Props = {
  readonly who: string;
  readonly whoClass: string;
  readonly text: ReactNode;
  /** 決定の枠(4つ)。null の枠は空ける。 */
  readonly slots: readonly (BandButton | null)[];
  /** 取り消しの枠(3つ)。null の枠は空ける。 */
  readonly history: readonly (BandButton | null)[];
};

const Slot = ({ button }: { readonly button: BandButton | null }) =>
  button === null ? (
    <span className="band-slot empty" aria-hidden="true" />
  ) : (
    <button
      type="button"
      className={`band-slot ${button.primary === true ? 'primary' : ''}`}
      title={button.title}
      data-target={button.target}
      data-ui={button.ui}
      onClick={button.onClick}
    >
      {button.label}
    </button>
  );

export const Band = ({ who, whoClass, text, slots, history }: Props) => (
  <footer className="band">
    <div className={`band-who ${whoClass}`}>{who}</div>
    <div className="band-text">{text}</div>
    <div className="band-buttons">
      <div className="band-slots">
        {slots.map((b, i) => (
          <Slot key={b?.key ?? `s${i}`} button={b} />
        ))}
      </div>
      <div className="band-history">
        {history.map((b, i) => (
          <Slot key={b?.key ?? `h${i}`} button={b} />
        ))}
      </div>
    </div>
  </footer>
);
