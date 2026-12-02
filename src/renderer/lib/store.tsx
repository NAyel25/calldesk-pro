import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AccountView, AppSettings, CallInfo, CalldeskApi, RegistrationStatus } from '../../shared/types';
import { AudioEngine } from '../audio/AudioEngine';

declare global {
  interface Window {
    calldesk: CalldeskApi;
  }
}

export const api = (): CalldeskApi => window.calldesk;

export type Page = 'dashboard' | 'dialer' | 'history' | 'contacts' | 'account' | 'settings';

export interface Toast {
  id: number;
  kind: 'info' | 'success' | 'error';
  text: string;
}

interface Store {
  page: Page;
  go: (p: Page, dialNumber?: string) => void;
  dialDraft: string;
  setDialDraft: (s: string) => void;
  registration: RegistrationStatus;
  calls: CallInfo[];
  settings: AppSettings | null;
  updateSettings: (p: Partial<AppSettings>) => Promise<void>;
  account: AccountView | null;
  setAccount: (a: AccountView) => void;
  audio: AudioEngine | null;
  toasts: Toast[];
  toast: (text: string, kind?: Toast['kind']) => void;
  dial: (n: string) => Promise<boolean>;
  historyVersion: number;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('Store manquant');
  return s;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [page, setPage] = useState<Page>('dashboard');
  const [dialDraft, setDialDraft] = useState('');
  const [registration, setRegistration] = useState<RegistrationStatus>({ state: 'offline', detail: 'Initialisation…', since: Date.now() });
  const [calls, setCalls] = useState<CallInfo[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [account, setAccount] = useState<AccountView | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);
  const audioRef = useRef<AudioEngine | null>(null);
  const [audio, setAudio] = useState<AudioEngine | null>(null);
  const toastId = useRef(0);

  const toast = useCallback((text: string, kind: Toast['kind'] = 'info') => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-3), { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 4000);
  }, []);

  useEffect(() => {
    const a = api();
    let disposed = false;
    Promise.all([a.getSettings(), a.getAccount(), a.getRegistration(), a.getCalls()]).then(([s, acc, reg, c]) => {
      if (disposed) return;
      setSettings(s);
      setAccount(acc);
      setRegistration(reg);
      setCalls(c);
      const eng = new AudioEngine(s);
      eng.onFrame = (f) => a.sendAudioFrame(f);
      eng.onError = (m) => toast(m, 'error');
      audioRef.current = eng;
      setAudio(eng);
      if (!acc.server && s.mode === 'real') setPage('account');
    });
    const offs = [
      a.on('registration', setRegistration),
      a.on('calls', setCalls),
      a.on('audio', (f) => audioRef.current?.play(f)),
      a.on('media', (m) => audioRef.current?.handle(m)),
      a.on('history-changed', () => setHistoryVersion((v) => v + 1)),
      a.on('navigate', (p) => setPage(p as Page)),
    ];
    return () => {
      disposed = true;
      offs.forEach((o) => o());
      audioRef.current?.stop();
    };
  }, [toast]);

  const updateSettings = useCallback(async (p: Partial<AppSettings>) => {
    const s = await api().saveSettings(p);
    setSettings(s);
    await audioRef.current?.updateSettings(s);
  }, []);

  const go = useCallback((p: Page, dialNumber?: string) => {
    if (dialNumber !== undefined) setDialDraft(dialNumber);
    setPage(p);
  }, []);

  const dial = useCallback(
    async (n: string) => {
      if (!n.trim()) return false;
      // Ouvre le micro dès la numérotation pour éviter le délai au décroché (autorisation Windows).
      const r = await api().dial(n);
      if (!r.ok) {
        toast(r.error ?? "Impossible de lancer l'appel", 'error');
        return false;
      }
      return true;
    },
    [toast],
  );

  const value = useMemo<Store>(
    () => ({ page, go, dialDraft, setDialDraft, registration, calls, settings, updateSettings, account, setAccount, audio, toasts, toast, dial, historyVersion }),
    [page, go, dialDraft, registration, calls, settings, updateSettings, account, audio, toasts, toast, dial, historyVersion],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
