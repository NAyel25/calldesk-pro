import { useEffect, useState } from 'react';

export const KEYS: Array<[string, string]> = [
  ['1', ''],
  ['2', 'ABC'],
  ['3', 'DEF'],
  ['4', 'GHI'],
  ['5', 'JKL'],
  ['6', 'MNO'],
  ['7', 'PQRS'],
  ['8', 'TUV'],
  ['9', 'WXYZ'],
  ['*', ''],
  ['0', '+'],
  ['#', ''],
];

/** Clavier téléphonique. Un appui long sur 0 produit « + ». Les touches physiques sont aussi prises en charge. */
export function Keypad({ onKey, small, listenKeyboard = true }: { onKey: (k: string) => void; small?: boolean; listenKeyboard?: boolean }) {
  const [pressed, setPressed] = useState<string | null>(null);
  const [holdTimer, setHoldTimer] = useState<number | null>(null);

  useEffect(() => {
    if (!listenKeyboard) return;
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      if (/^[0-9*#+]$/.test(e.key)) {
        e.preventDefault();
        onKey(e.key);
        setPressed(e.key === '+' ? '0' : e.key);
        setTimeout(() => setPressed(null), 120);
      }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [onKey, listenKeyboard]);

  const start = (k: string) => {
    if (k !== '0') return;
    const t = window.setTimeout(() => {
      setHoldTimer(-1);
      onKey('+');
    }, 600);
    setHoldTimer(t);
  };
  const end = (k: string) => {
    if (holdTimer === -1) {
      setHoldTimer(null);
      return;
    }
    if (holdTimer) window.clearTimeout(holdTimer);
    setHoldTimer(null);
    onKey(k);
  };

  return (
    <div className={`keypad ${small ? 'small' : ''}`}>
      {KEYS.map(([d, l]) => (
        <button
          key={d}
          className={`key ${pressed === d ? 'pressed' : ''}`}
          onPointerDown={() => start(d)}
          onPointerUp={() => end(d)}
          onPointerLeave={() => holdTimer && holdTimer > 0 && (window.clearTimeout(holdTimer), setHoldTimer(null))}
          aria-label={`Touche ${d}`}
        >
          <span className="d">{d}</span>
          <span className="l">{l}</span>
        </button>
      ))}
    </div>
  );
}
