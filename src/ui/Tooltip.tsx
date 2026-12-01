// 吹き出しである。画面に1つだけ置く。要素は data-tip に文を持つ。
// PC はカーソルを合わせると、触れる端末は長押しで出す。長押しの後の押下は、手として扱わない。
import { useEffect, useRef, useState } from 'react';

type Tip = { readonly text: string; readonly x: number; readonly y: number; readonly below: boolean };

const LONG_PRESS_MS = 500;

const tipOf = (target: EventTarget | null): Element | null => (target instanceof Element ? target.closest('[data-tip]') : null);

const place = (el: Element, text: string): Tip => {
  const r = el.getBoundingClientRect();
  const below = r.top < 120;
  return { text, x: r.left + r.width / 2, y: below ? r.bottom + 6 : r.top - 6, below };
};

export const TipLayer = () => {
  const [tip, setTip] = useState<Tip | null>(null);
  const timer = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const clear = () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
    };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = tipOf(e.target);
      const text = el?.getAttribute('data-tip') ?? '';
      setTip(el === null || text === '' ? null : place(el, text));
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      setTip(null);
      const el = tipOf(e.target);
      const text = el?.getAttribute('data-tip') ?? '';
      clear();
      if (el === null || text === '') return;
      start.current = { x: e.clientX, y: e.clientY };
      timer.current = window.setTimeout(() => {
        setTip(place(el, text));
        suppressClick.current = true;
      }, LONG_PRESS_MS);
    };
    const onMove = (e: PointerEvent) => {
      const s = start.current;
      if (s !== null && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) clear();
    };
    const onUp = () => {
      clear();
      start.current = null;
    };
    const onClick = (e: MouseEvent) => {
      if (!suppressClick.current) return;
      suppressClick.current = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const onScroll = () => setTip(null);
    document.addEventListener('pointerover', onOver);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    document.addEventListener('click', onClick, true);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      clear();
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, []);

  if (tip === null) return null;
  return (
    <div
      className={`tip ${tip.below ? 'below' : 'above'}`}
      role="tooltip"
      style={{ left: `clamp(8px, ${tip.x}px - 140px, calc(100vw - 288px))`, top: tip.y }}
    >
      {tip.text}
    </div>
  );
};
