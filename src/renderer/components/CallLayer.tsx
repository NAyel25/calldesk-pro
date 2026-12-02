import { useEffect, useMemo, useState } from 'react';
import { Grid3x3, Mic, MicOff, Minimize2, Pause, Phone, PhoneOff, Play, Volume1, Volume2 } from 'lucide-react';
import type { CallInfo } from '../../shared/types';
import { api, useStore } from '../lib/store';
import { duration, prettyNumber } from '../lib/format';
import { Avatar, useNow } from './ui';
import { Keypad } from './Keypad';

const STATE_LABEL: Record<CallInfo['state'], string> = {
  dialing: 'Appel en cours…',
  ringing: 'Ça sonne…',
  early: 'Connexion…',
  incoming: 'Appel entrant',
  connecting: 'Connexion…',
  active: 'En communication',
  held: 'En attente',
  ended: 'Appel terminé',
};

export function displayName(c: CallInfo): string {
  return c.contactName || c.remoteName || (c.number ? prettyNumber(c.number) : 'Numéro masqué');
}

export function CallLayer() {
  const { calls, audio, settings, updateSettings } = useStore();
  const [minimized, setMinimized] = useState(false);
  const [showPad, setShowPad] = useState(false);
  const [dtmf, setDtmf] = useState('');
  const now = useNow(calls.length > 0);

  const incoming = calls.find((c) => c.state === 'incoming');
  const primary = useMemo(
    () =>
      calls.find((c) => c.state !== 'incoming' && c.state !== 'ended' && c.state !== 'held') ??
      calls.find((c) => c.state === 'held') ??
      calls.find((c) => c.state === 'ended'),
    [calls],
  );
  const others = calls.filter((c) => c !== primary && c.state !== 'incoming' && c.state !== 'ended');

  useEffect(() => {
    if (!primary) {
      setMinimized(false);
      setShowPad(false);
      setDtmf('');
    }
  }, [primary]);
  useEffect(() => {
    if (incoming) setMinimized(false);
  }, [incoming]);

  if (incoming) return <IncomingCard call={incoming} busyWith={primary && primary.state !== 'ended' ? primary : undefined} />;
  if (!primary) return null;

  const live = primary.state !== 'ended';
  const elapsed = primary.answeredAt ? ((primary.endedAt ?? now) - primary.answeredAt) / 1000 : 0;
  const canControl = primary.state === 'active' || primary.state === 'held';
  const name = displayName(primary);

  const sendDigit = (d: string) => {
    if (primary.state !== 'active' && primary.state !== 'early') return;
    setDtmf((s) => (s + d).slice(-24));
    audio?.playDtmf(d);
    api().sendDtmf(primary.id, d);
  };

  if (minimized && live) {
    return (
      <div className="call-dock" onClick={() => setMinimized(false)} title="Afficher l'appel">
        <Avatar name={primary.contactName || primary.remoteName} size={34} />
        <div>
          <div style={{ fontWeight: 600 }}>{name}</div>
          <div className="small">
            {primary.answeredAt ? <span className="timer">{duration(elapsed)}</span> : <span className="muted">{STATE_LABEL[primary.state]}</span>}
            {primary.muted && <span className="muted"> · micro coupé</span>}
          </div>
        </div>
        <button
          className="call-btn end"
          style={{ width: 42, height: 42 }}
          onClick={(e) => {
            e.stopPropagation();
            api().hangup(primary.id);
          }}
          aria-label="Raccrocher"
        >
          <Phone style={{ width: 18, height: 18 }} />
        </button>
      </div>
    );
  }

  const vol = settings?.speakerVolume ?? 1;
  return (
    <div className="overlay">
      <div className={`call-card ${showPad && live ? 'compact' : ''}`}>
        {live && (
          <button className="icon-btn minimize" onClick={() => setMinimized(true)} title="Réduire (l'appel continue)">
            <Minimize2 />
          </button>
        )}
        <div className="state">{primary.demo ? 'Démonstration · ' : ''}{STATE_LABEL[primary.state]}</div>
        <div className={`big-avatar ${primary.state === 'ringing' || primary.state === 'dialing' ? 'pulse blue' : ''}`}>
          <Avatar name={primary.contactName || primary.remoteName} />
        </div>
        <div className="who">{name}</div>
        {(primary.contactName || primary.remoteName) && primary.number && <div className="num">{prettyNumber(primary.number)}</div>}
        {primary.answeredAt ? <div className="timer">{duration(elapsed)}</div> : null}
        {!live && primary.endReason && <div className="reason">{primary.endReason}</div>}
        <div className="call-meta">
          {primary.demo && <span className="tag demo">MODE DÉMO</span>}
          {primary.codec && !primary.demo && <span className="tag">{primary.codec === 'PCMA' ? 'G.711 A-law' : primary.codec === 'PCMU' ? 'G.711 µ-law' : primary.codec}</span>}
          {primary.remoteHeld && <span className="tag">Le correspondant vous a mis en attente</span>}
          {primary.muted && <span className="tag red">Micro coupé</span>}
        </div>

        {showPad && live && (
          <div style={{ marginTop: 18 }}>
            <div className="mono" style={{ minHeight: 20, color: 'var(--text-2)', letterSpacing: '0.2em' }}>
              {dtmf || ' '}
            </div>
            <div style={{ marginTop: 8 }}>
              <Keypad small onKey={(k) => sendDigit(k === '+' ? '0' : k)} />
            </div>
          </div>
        )}

        {live && (
          <>
            <div className="call-actions">
              <button className={`ctl ${primary.muted ? 'on' : ''}`} aria-disabled={!primary.answeredAt} onClick={() => primary.answeredAt && api().setMute(primary.id, !primary.muted)}>
                <span className="c">{primary.muted ? <MicOff /> : <Mic />}</span>
                {primary.muted ? 'Réactiver' : 'Muet'}
              </button>
              <button className={`ctl ${showPad ? 'on' : ''}`} onClick={() => setShowPad((v) => !v)}>
                <span className="c">
                  <Grid3x3 />
                </span>
                Clavier
              </button>
              <button className={`ctl ${primary.held ? 'on' : ''}`} aria-disabled={!canControl} onClick={() => canControl && api().setHold(primary.id, !primary.held)}>
                <span className="c">{primary.held ? <Play /> : <Pause />}</span>
                {primary.held ? 'Reprendre' : 'Attente'}
              </button>
            </div>
            <div className="row" style={{ justifyContent: 'center', marginTop: showPad ? 14 : 22, gap: 12 }}>
              <Volume1 style={{ width: 16, color: 'var(--muted)' }} />
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={vol}
                style={{ ['--p' as string]: `${(vol / 1.5) * 100}%` }}
                onChange={(e) => updateSettings({ speakerVolume: Number(e.target.value) })}
                aria-label="Volume du haut-parleur"
              />
              <Volume2 style={{ width: 16, color: 'var(--muted)' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: showPad ? 16 : 24 }}>
              <button className="call-btn end" onClick={() => api().hangup(primary.id)} aria-label="Raccrocher" title="Raccrocher">
                <Phone />
              </button>
            </div>
          </>
        )}

        {others.length > 0 && (
          <div className="other-calls">
            <div className="small muted">Autres appels</div>
            {others.map((o) => (
              <div className="mini-call" key={o.id}>
                <Pause style={{ width: 14, color: 'var(--amber)' }} />
                <div className="grow">
                  <b>{displayName(o)}</b> <span className="muted">· {STATE_LABEL[o.state]}</span>
                </div>
                {o.state === 'held' && (
                  <button className="btn sm" onClick={() => api().setHold(o.id, false)}>
                    Reprendre
                  </button>
                )}
                <button className="btn sm danger" onClick={() => api().hangup(o.id)}>
                  <PhoneOff />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function IncomingCard({ call, busyWith }: { call: CallInfo; busyWith?: CallInfo }) {
  const name = displayName(call);
  const sub = (call.contactName || call.remoteName) && call.number ? prettyNumber(call.number) : call.number ? 'Numéro inconnu' : '';
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Enter') api().answer(call.id);
      if (e.key === 'Escape') api().reject(call.id);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [call.id]);
  return (
    <div className="overlay">
      <div className="call-card incoming">
        <div className="state">{call.demo ? 'Démonstration · ' : ''}Appel entrant</div>
        <div className="big-avatar pulse">
          <Avatar name={call.contactName || call.remoteName} />
        </div>
        <div className="who">{name}</div>
        {sub && <div className="num">{sub}</div>}
        {call.demo && (
          <div className="call-meta">
            <span className="tag demo">MODE DÉMO — appel simulé</span>
          </div>
        )}
        {busyWith && <div className="reason small">Répondre mettra en attente votre appel avec {displayName(busyWith)}.</div>}
        <div className="answer-row">
          <div>
            <button className="call-btn end" onClick={() => api().reject(call.id)} aria-label="Refuser" title="Refuser (Échap)">
              <Phone />
            </button>
            <div className="lbl">Refuser</div>
          </div>
          <div>
            <button className="call-btn wiggle" onClick={() => api().answer(call.id)} aria-label="Accepter" title="Accepter (Entrée)">
              <Phone />
            </button>
            <div className="lbl">Accepter</div>
          </div>
        </div>
      </div>
    </div>
  );
}
