import { useCallback, useEffect, useMemo, useState } from 'react';
import { Delete, Phone, UserPlus } from 'lucide-react';
import type { CallRecord, Contact } from '../../shared/types';
import { cleanNumber, isDialable, numberKey } from '../../shared/phone';
import { api, useStore } from '../lib/store';
import { dateTime, prettyNumber } from '../lib/format';
import { Avatar } from '../components/ui';
import { Keypad } from '../components/Keypad';
import { ContactEditor } from './Contacts';

export function Dialer() {
  const { dialDraft, setDialDraft, dial, registration, settings, audio, historyVersion } = useStore();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [recent, setRecent] = useState<CallRecord[]>([]);
  const [adding, setAdding] = useState(false);
  const number = dialDraft;

  useEffect(() => {
    api().listContacts().then(setContacts);
    api().listHistory({ limit: 40 }).then(setRecent);
  }, [historyVersion]);

  const ready = registration.state === 'registered' || settings?.mode === 'demo';
  const press = useCallback(
    (k: string) => {
      setDialDraft((dialDraft + k).slice(0, 32));
      if (k !== '+') audio?.playDtmf(k);
    },
    [dialDraft, setDialDraft, audio],
  );

  const exact = useMemo(() => {
    if (cleanNumber(number).length < 4) return undefined;
    const k = numberKey(number);
    return contacts.find((c) => numberKey(c.phone) === k || (c.phone2 && numberKey(c.phone2) === k));
  }, [number, contacts]);

  const suggestions = useMemo(() => {
    const q = number.replace(/\D/g, '');
    if (!q) return [] as Contact[];
    return contacts.filter((c) => [c.phone, c.phone2].some((p) => p && p.replace(/\D/g, '').includes(q))).slice(0, 6);
  }, [number, contacts]);

  const recentUnique = useMemo(() => {
    const seen = new Set<string>();
    return recent.filter((r) => r.number && !seen.has(r.number) && seen.add(r.number)).slice(0, 8);
  }, [recent]);

  const call = async (n = number) => {
    if (!isDialable(n)) return;
    if (await dial(n)) setDialDraft('');
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && t.tagName === 'INPUT' && !t.classList.contains('dial-input')) return;
      if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      if (e.key === 'Enter') call();
      if (e.key === 'Backspace' && t?.tagName !== 'INPUT') setDialDraft(dialDraft.slice(0, -1));
      if (e.key === 'Escape') setDialDraft('');
      if (t?.tagName !== 'INPUT' && /^[0-9*#+]$/.test(e.key)) press(e.key);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Clavier</h1>
          <p>Composez un numéro fixe ou mobile, ou saisissez-le au clavier de l’ordinateur.</p>
        </div>
      </div>
      <div className="dialer">
        <div className="card" style={{ padding: '18px 26px 28px' }}>
          <div className="dial-display">
            <input
              className="dial-input"
              value={number}
              onChange={(e) => setDialDraft(e.target.value.replace(/[^\d+*#\s.\-()]/g, '').slice(0, 32))}
              placeholder="Saisir un numéro"
              aria-label="Numéro à composer"
              autoFocus
            />
            {number && (
              <button className="icon-btn" onClick={() => setDialDraft(number.slice(0, -1))} onDoubleClick={() => setDialDraft('')} title="Effacer (double-clic : tout effacer)">
                <Delete />
              </button>
            )}
          </div>
          <div className="dial-match">
            {exact ? exact.name : number && cleanNumber(number).length >= 10 ? (
              <span className="link" onClick={() => setAdding(true)}>
                <UserPlus style={{ width: 14, verticalAlign: -2 }} /> Ajouter aux contacts
              </span>
            ) : (
              ''
            )}
          </div>
          <Keypad onKey={press} listenKeyboard={false} />
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 22 }}>
            <button
              className="call-btn"
              aria-disabled={!isDialable(number) || !ready}
              onClick={() => call()}
              title={!ready ? registration.detail : 'Appeler (Entrée)'}
              aria-label="Appeler"
            >
              <Phone />
            </button>
          </div>
          {!ready && (
            <div className="small" style={{ textAlign: 'center', marginTop: 14, color: 'var(--amber)' }}>
              {registration.detail}
            </div>
          )}
        </div>

        <div className="card" style={{ padding: 10 }}>
          <h3 style={{ padding: '6px 8px 0' }}>{suggestions.length ? 'Contacts correspondants' : 'Numéros récents'}</h3>
          <div className="list">
            {(suggestions.length ? suggestions.map((c) => ({ key: 'c' + c.id, name: c.name, num: c.phone || c.phone2, sub: c.company })) : recentUnique.map((r) => ({ key: r.id, name: r.name ?? '', num: r.number, sub: dateTime(r.startedAt) }))).map((x) => (
              <div className="item" key={x.key} style={{ cursor: 'pointer' }} onClick={() => setDialDraft(x.num)} onDoubleClick={() => call(x.num)}>
                <Avatar name={x.name} size={34} />
                <div className="main-t">
                  <div className="name">{x.name || prettyNumber(x.num)}</div>
                  <div className="meta">
                    {x.name && <span>{prettyNumber(x.num)}</span>}
                    {x.sub && <span>{x.sub}</span>}
                  </div>
                </div>
                <button
                  className="icon-btn call"
                  title="Appeler"
                  onClick={(e) => {
                    e.stopPropagation();
                    call(x.num);
                  }}
                >
                  <Phone />
                </button>
              </div>
            ))}
            {!suggestions.length && !recentUnique.length && <div className="empty small">Aucun numéro récent.</div>}
          </div>
        </div>
      </div>
      {adding && <ContactEditor initial={{ phone: number }} onClose={() => setAdding(false)} />}
    </div>
  );
}
