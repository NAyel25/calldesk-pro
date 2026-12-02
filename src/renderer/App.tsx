import { useEffect, useState } from 'react';
import { Clock, FlaskConical, Grid3x3, LayoutDashboard, Server, Settings as SettingsIcon, Users } from 'lucide-react';
import { api, useStore, type Page } from './lib/store';
import { CallLayer } from './components/CallLayer';
import { Toasts, dotClass } from './components/ui';
import { Dashboard } from './pages/Dashboard';
import { Dialer } from './pages/Dialer';
import { History } from './pages/History';
import { Contacts } from './pages/Contacts';
import { Account } from './pages/Account';
import { Settings } from './pages/Settings';
import { prettyNumber } from './lib/format';

const NAV: Array<{ id: Page; label: string; icon: JSX.Element }> = [
  { id: 'dashboard', label: 'Tableau de bord', icon: <LayoutDashboard /> },
  { id: 'dialer', label: 'Clavier', icon: <Grid3x3 /> },
  { id: 'history', label: 'Historique', icon: <Clock /> },
  { id: 'contacts', label: 'Contacts', icon: <Users /> },
];
const NAV2: Array<{ id: Page; label: string; icon: JSX.Element }> = [
  { id: 'account', label: 'Compte SIP', icon: <Server /> },
  { id: 'settings', label: 'Paramètres', icon: <SettingsIcon /> },
];

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c7d1ff" />
          <stop offset="1" stopColor="#6d86ff" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#15171d" stroke="#2c313b" strokeWidth="2" />
      <path
        d="M24.5 18.5c1.2-.9 2.9-.6 3.7.7l3 4.9c.7 1.1.5 2.6-.5 3.5l-2.2 2c1.4 3.1 3.8 5.6 6.9 6.9l2-2.2c.9-1 2.4-1.2 3.5-.5l4.9 3c1.3.8 1.6 2.5.7 3.7l-2.1 2.8c-1.2 1.6-3.3 2.3-5.2 1.7-9.2-2.9-16.2-9.9-19.1-19.1-.6-1.9.1-4 1.7-5.2z"
        fill="url(#lg)"
      />
    </svg>
  );
}

export function App() {
  const { page, go, registration, settings, account } = useStore();
  const [missed, setMissed] = useState(0);
  const { historyVersion } = useStore();

  useEffect(() => {
    const since = Number(localStorageGet('seenHistoryAt') ?? 0);
    api()
      .listHistory({ filter: 'missed', limit: 99 })
      .then((r) => setMissed(r.filter((x) => x.startedAt > since).length));
  }, [historyVersion, page]);

  useEffect(() => {
    if (page === 'history') localStorageSet('seenHistoryAt', String(Date.now()));
  }, [page, historyVersion]);

  if (!settings) return <div className="app" />;
  const demo = settings.mode === 'demo';

  const Content = { dashboard: Dashboard, dialer: Dialer, history: History, contacts: Contacts, account: Account, settings: Settings }[page];

  return (
    <div className="app">
      <div className="titlebar">
        <div className="brand">
          <Logo size={18} />
          CALLDESK PRO
        </div>
        <div className="grow" />
        {demo && (
          <span className="demo-flag" title="Aucun appel réel n'est passé en mode démonstration">
            <FlaskConical style={{ width: 13, height: 13 }} /> MODE DÉMONSTRATION — AUCUN APPEL RÉEL
          </span>
        )}
      </div>
      <aside className="sidebar">
        <nav className="nav">
          {NAV.map((n) => (
            <button key={n.id} className={page === n.id ? 'active' : ''} onClick={() => go(n.id)}>
              {n.icon}
              {n.label}
              {n.id === 'history' && missed > 0 && page !== 'history' && <span className="badge">{missed}</span>}
            </button>
          ))}
          <div className="nav-label">Configuration</div>
          {NAV2.map((n) => (
            <button key={n.id} className={page === n.id ? 'active' : ''} onClick={() => go(n.id)}>
              {n.icon}
              {n.label}
            </button>
          ))}
        </nav>
        <div className="spacer" />
        <div className="line-card" onClick={() => go(demo ? 'settings' : 'account')} title={registration.detail}>
          <span className={`dot ${dotClass(registration.state)}`} />
          <div style={{ minWidth: 0 }}>
            <div className="t">{demo ? 'Démonstration' : registration.state === 'registered' ? 'En ligne' : registration.state === 'connecting' ? 'Connexion…' : 'Hors ligne'}</div>
            <div className="s">{demo ? 'Appels simulés' : registration.state === 'registered' ? (account?.number ? prettyNumber(account.number) : account?.username) : registration.detail}</div>
          </div>
        </div>
      </aside>
      <main className="main">
        <Content key={page} />
      </main>
      <CallLayer />
      <Toasts />
    </div>
  );
}

function localStorageGet(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function localStorageSet(k: string, v: string): void {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* stockage indisponible */
  }
}
