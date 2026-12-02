import { useEffect, useState } from 'react';
import { Activity, ArrowDownLeft, ArrowUpRight, Clock, Grid3x3, PhoneCall, PhoneMissed, Server, Star, Timer, Users } from 'lucide-react';
import type { CallRecord, Contact, DashboardStats } from '../../shared/types';
import { api, useStore } from '../lib/store';
import { dateTime, duration, humanDuration, prettyNumber } from '../lib/format';
import { Avatar } from '../components/ui';
import { CallRow } from './History';

export function Dashboard() {
  const { registration, account, settings, go, dial, historyVersion } = useStore();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recent, setRecent] = useState<CallRecord[]>([]);
  const [favorites, setFavorites] = useState<Contact[]>([]);

  useEffect(() => {
    api().getStats().then(setStats);
    api().listHistory({ limit: 6 }).then(setRecent);
    api().listContacts().then((c) => setFavorites(c.filter((x) => x.favorite).slice(0, 6)));
  }, [historyVersion, settings?.mode]);

  const hour = new Date().getHours();
  const greet = hour < 6 ? 'Bonne nuit' : hour < 18 ? 'Bonjour' : 'Bonsoir';
  const demo = settings?.mode === 'demo';
  const ok = registration.state === 'registered';

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{greet}</h1>
          <p>Vue d’ensemble de votre activité téléphonique.</p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => go('contacts')}>
            <Users /> Contacts
          </button>
          <button className="btn primary" onClick={() => go('dialer')}>
            <Grid3x3 /> Nouvel appel
          </button>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="status-hero">
          <div className={`ring ${demo ? 'warn' : ok ? 'ok' : registration.state === 'connecting' ? 'warn' : 'err'}`}>
            <Server />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 650, fontSize: 16 }}>
              {demo ? 'Mode démonstration actif' : ok ? 'Ligne opérationnelle' : registration.state === 'connecting' ? 'Connexion en cours…' : 'Ligne non disponible'}
            </div>
            <div className="muted small">
              {demo
                ? 'Aucun appel réel n’est passé. Désactivez la démonstration dans Paramètres pour téléphoner.'
                : ok
                  ? `${account?.number ? prettyNumber(account.number) + ' · ' : ''}${account?.username}@${account?.server} · ${account?.transport.toUpperCase()}`
                  : registration.detail}
            </div>
          </div>
          {!demo && !ok && (
            <button className="btn" onClick={() => go('account')}>
              Configurer le compte
            </button>
          )}
        </div>
      </div>

      <div className="grid kpis" style={{ marginBottom: 16 }}>
        <Kpi icon={<PhoneCall />} color="var(--accent)" label="Appels aujourd’hui" value={stats?.today.total ?? 0} sub={`${stats?.today.answered ?? 0} aboutis`} />
        <Kpi icon={<PhoneMissed />} color="var(--red)" label="Manqués aujourd’hui" value={stats?.today.missed ?? 0} sub={`${stats?.week.missed ?? 0} sur 7 jours`} />
        <Kpi icon={<Clock />} color="var(--green)" label="Temps de communication" value={duration(stats?.today.duration ?? 0)} sub={`${humanDuration(stats?.week.duration ?? 0)} sur 7 jours`} />
        <Kpi icon={<Timer />} color="var(--amber)" label="Durée moyenne" value={duration(stats?.averageDuration ?? 0)} sub="par appel abouti" />
      </div>

      <div className="grid two" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
            <h3 style={{ margin: 0 }}>
              <Activity /> Activité sur 7 jours
            </h3>
            <div className="legend">
              <span>
                <i style={{ background: 'var(--green)' }} />
                Sortants
              </span>
              <span>
                <i style={{ background: 'var(--accent)' }} />
                Entrants
              </span>
              <span>
                <i style={{ background: 'var(--red)' }} />
                Manqués
              </span>
            </div>
          </div>
          {stats && <WeekChart days={stats.days} />}
          <div className="row small muted" style={{ gap: 18, marginTop: 4 }}>
            <span>
              <ArrowUpRight style={{ width: 14, verticalAlign: -3, color: 'var(--green)' }} /> {stats?.week.outgoing ?? 0} sortants
            </span>
            <span>
              <ArrowDownLeft style={{ width: 14, verticalAlign: -3, color: 'var(--accent)' }} /> {stats?.week.incoming ?? 0} entrants
            </span>
          </div>
        </div>
        <div className="card">
          <h3>
            <Star /> Favoris
          </h3>
          {favorites.length === 0 ? (
            <div className="muted small" style={{ padding: '20px 0' }}>
              Marquez des contacts comme favoris (étoile) pour les appeler en un clic.
            </div>
          ) : (
            <div className="list">
              {favorites.map((c) => (
                <div className="item" key={c.id} style={{ cursor: 'pointer' }} onClick={() => dial(c.phone || c.phone2)} title="Appeler">
                  <Avatar name={c.name} size={34} />
                  <div className="main-t">
                    <div className="name">{c.name}</div>
                    <div className="meta">{prettyNumber(c.phone || c.phone2)}</div>
                  </div>
                  <PhoneCall style={{ width: 16, color: 'var(--green)' }} />
                </div>
              ))}
            </div>
          )}
          {stats && stats.topContacts.length > 0 && (
            <>
              <div className="divider" />
              <h3>Correspondants fréquents</h3>
              {stats.topContacts.slice(0, 3).map((t) => (
                <div key={t.number} className="row small" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
                  <span className="link" onClick={() => go('dialer', t.number)}>
                    {t.name || prettyNumber(t.number)}
                  </span>
                  <span className="muted">{t.count} appel{t.count > 1 ? 's' : ''}</span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <h3 style={{ margin: 0 }}>
            <Clock /> Appels récents
          </h3>
          <button className="btn ghost sm" onClick={() => go('history')}>
            Tout l’historique
          </button>
        </div>
        {recent.length === 0 ? (
          <div className="empty">
            <PhoneCall />
            <b>Aucun appel pour le moment</b>
            Vos appels apparaîtront ici.
          </div>
        ) : (
          <div className="list">
            {recent.map((r) => (
              <CallRow key={r.id} r={r} compact time={dateTime(r.startedAt)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Kpi({ icon, label, value, sub, color }: { icon: React.ReactNode; label: string; value: string | number; sub: string; color: string }) {
  return (
    <div className="card kpi">
      <div className="label">
        <span className="ic" style={{ color }}>
          {icon}
        </span>
        {label}
      </div>
      <div className="value">{value}</div>
      <div className="sub">{sub}</div>
    </div>
  );
}

function WeekChart({ days }: { days: DashboardStats['days'] }) {
  const W = 640;
  const H = 200;
  const pad = { l: 28, r: 8, t: 12, b: 26 };
  const max = Math.max(4, ...days.map((d) => d.outgoing + d.incoming + d.missed));
  const step = (W - pad.l - pad.r) / days.length;
  const bw = Math.min(34, step * 0.5);
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const ticks = [0, Math.round(max / 2), max];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Graphique des appels sur 7 jours">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#20232a" strokeDasharray={t ? '3 4' : undefined} />
          <text x={pad.l - 8} y={y(t) + 4} fill="#5d6270" fontSize="10" textAnchor="end">
            {t}
          </text>
        </g>
      ))}
      {days.map((d, i) => {
        const x = pad.l + i * step + (step - bw) / 2;
        let acc = 0;
        const segs = [
          { v: d.outgoing, c: '#2fd17a' },
          { v: d.incoming, c: '#8ea4ff' },
          { v: d.missed, c: '#ff4d5e' },
        ];
        const label = new Date(d.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short' });
        return (
          <g key={d.date}>
            <rect x={x} y={pad.t} width={bw} height={H - pad.t - pad.b} rx={6} fill="#15171c" />
            {segs.map((s, j) => {
              if (!s.v) return null;
              const y1 = y(acc + s.v);
              const h = y(acc) - y1;
              acc += s.v;
              return (
                <rect key={j} x={x} y={y1} width={bw} height={Math.max(2, h - 1.5)} rx={4} fill={s.c}>
                  <title>{`${s.v} ${['sortant(s)', 'entrant(s)', 'manqué(s)'][j]}`}</title>
                  <animate attributeName="height" from="0" to={Math.max(2, h - 1.5)} dur="0.5s" />
                </rect>
              );
            })}
            <text x={x + bw / 2} y={H - 8} fill={i === days.length - 1 ? '#c9ccd4' : '#5d6270'} fontSize="11" textAnchor="middle">
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
