import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, User, X } from 'lucide-react';
import { hueFor, initials } from '../lib/format';
import { useStore } from '../lib/store';
import type { RegistrationState } from '../../shared/types';

export function Avatar({ name, size }: { name?: string | null; size?: number }) {
  const label = name?.trim() || '';
  const hasLetters = /[\p{L}]/u.test(label);
  const hue = hueFor(label || '#');
  const style = {
    width: size,
    height: size,
    background: hasLetters ? `linear-gradient(145deg, hsl(${hue} 30% 30%), hsl(${hue} 25% 20%))` : '#22262e',
    color: hasLetters ? `hsl(${hue} 70% 88%)` : '#9aa0ad',
  };
  return (
    <div className="avatar" style={style}>
      {hasLetters ? initials(label) : <User />}
    </div>
  );
}

export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Fermer">
            <X />
          </button>
        </header>
        <div className="body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>
  );
}

export function Confirm({ title, text, danger, confirmLabel, onConfirm, onClose }: { title: string; text: string; danger?: boolean; confirmLabel: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Annuler
          </button>
          <button
            className={`btn ${danger ? 'danger' : 'primary'}`}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p style={{ margin: 0, color: 'var(--text-2)' }}>{text}</p>
    </Modal>
  );
}

export function Toasts() {
  const { toasts } = useStore();
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          {t.kind === 'error' ? <AlertCircle /> : t.kind === 'success' ? <CheckCircle2 /> : <Info />}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className={`switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map(([v, l]) => (
        <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

export function dotClass(state: RegistrationState): string {
  if (state === 'registered') return 'ok';
  if (state === 'connecting') return 'warn';
  if (state === 'demo') return 'demo';
  if (state === 'failed' || state === 'offline') return 'err';
  return '';
}

/** Minuteur qui se met à jour chaque seconde. */
export function useNow(active = true, interval = 1000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(t);
  }, [active, interval]);
  return now;
}

export function useRaf(cb: () => void, active: boolean): void {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    if (!active) return;
    let id = 0;
    const loop = () => {
      ref.current();
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [active]);
}
