import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Clock, Phone, PhoneMissed, Search, Trash2, UserPlus } from 'lucide-react';
import type { CallRecord, HistoryQuery } from '../../shared/types';
import { api, useStore } from '../lib/store';
import { dateTime, duration, OUTCOME_LABEL, prettyNumber } from '../lib/format';
import { Confirm, Seg } from '../components/ui';
import { ContactEditor } from './Contacts';

export function History() {
  const { historyVersion } = useStore();
  const [filter, setFilter] = useState<NonNullable<HistoryQuery['filter']>>('all');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<CallRecord[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [addNumber, setAddNumber] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => api().listHistory({ filter, search, limit: 1000 }).then(setRows), 120);
    return () => clearTimeout(t);
  }, [filter, search, historyVersion]);

  // Regroupement par jour.
  const groups: Array<[string, CallRecord[]]> = [];
  for (const r of rows) {
    const d = new Date(r.startedAt);
    const key = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const g = groups[groups.length - 1];
    if (g && g[0] === key) g[1].push(r);
    else groups.push([key, [r]]);
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Historique</h1>
          <p>Tous vos appels entrants, sortants et manqués.</p>
        </div>
        <div className="row wrap">
          <div className="search">
            <Search />
            <input className="input" placeholder="Rechercher un nom ou un numéro" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <button className="btn danger" disabled={!rows.length} onClick={() => setConfirmClear(true)}>
            <Trash2 /> Effacer
          </button>
        </div>
      </div>
      <div className="tabs-inline">
        <Seg
          value={filter}
          onChange={setFilter}
          options={[
            ['all', 'Tous'],
            ['incoming', 'Entrants'],
            ['outgoing', 'Sortants'],
            ['missed', 'Manqués'],
          ]}
        />
      </div>
      <div className="card" style={{ padding: 8 }}>
        {rows.length === 0 ? (
          <div className="empty">
            <Clock />
            <b>Aucun appel</b>
            {search ? 'Aucun résultat pour cette recherche.' : 'L’historique est vide.'}
          </div>
        ) : (
          groups.map(([day, list]) => (
            <div key={day}>
              <div className="small muted" style={{ padding: '12px 12px 4px', textTransform: 'capitalize', fontWeight: 600 }}>
                {day}
              </div>
              <div className="list">
                {list.map((r) => (
                  <CallRow
                    key={r.id}
                    r={r}
                    time={new Date(r.startedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                    onAdd={!r.name && r.number ? () => setAddNumber(r.number) : undefined}
                    onDelete={() => api().deleteHistory(r.id)}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </div>
      {confirmClear && (
        <Confirm
          title="Effacer l’historique"
          text="Tous les appels de l’historique seront définitivement supprimés de cet ordinateur. Cette action est irréversible."
          danger
          confirmLabel="Tout effacer"
          onConfirm={() => api().clearHistory()}
          onClose={() => setConfirmClear(false)}
        />
      )}
      {addNumber !== null && <ContactEditor initial={{ phone: addNumber }} onClose={() => setAddNumber(null)} />}
    </div>
  );
}

export function CallRow({ r, time, compact, onDelete, onAdd }: { r: CallRecord; time: string; compact?: boolean; onDelete?: () => void; onAdd?: () => void }) {
  const { dial } = useStore();
  const missed = r.outcome === 'missed';
  const failed = ['failed', 'busy', 'cancelled', 'rejected'].includes(r.outcome);
  const Icon = missed ? PhoneMissed : r.direction === 'incoming' ? ArrowDownLeft : ArrowUpRight;
  const title = r.name || (r.number ? prettyNumber(r.number) : 'Numéro masqué');
  return (
    <div className="item">
      <div className={`dir ${missed ? 'missed' : r.direction === 'incoming' ? 'in' : 'out'}`}>
        <Icon />
      </div>
      <div className="main-t">
        <div className="name" style={missed ? { color: 'var(--red)' } : undefined}>
          {title}
        </div>
        <div className="meta">
          {r.name && r.number && <span>{prettyNumber(r.number)}</span>}
          <span>{r.direction === 'incoming' ? 'Entrant' : 'Sortant'}</span>
          {r.outcome !== 'answered' && <span className={`tag ${missed || failed ? 'red' : ''}`}>{OUTCOME_LABEL[r.outcome]}</span>}
          {r.demo && <span className="tag demo">DÉMO</span>}
          {!compact && failed && r.reason && <span title={r.reason}>{r.reason}</span>}
        </div>
      </div>
      <div className="actions">
        {onAdd && (
          <button className="icon-btn" title="Ajouter aux contacts" onClick={onAdd}>
            <UserPlus />
          </button>
        )}
        {r.number && (
          <button className="icon-btn call" title="Rappeler" onClick={() => dial(r.number)}>
            <Phone />
          </button>
        )}
        {onDelete && (
          <button className="icon-btn del" title="Supprimer" onClick={onDelete}>
            <Trash2 />
          </button>
        )}
      </div>
      <div className="right">
        <div>{time}</div>
        {r.duration > 0 && <div style={{ color: 'var(--text-2)' }}>{duration(r.duration)}</div>}
      </div>
    </div>
  );
}

export { dateTime };
