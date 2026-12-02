import { useEffect, useState } from 'react';
import { Download, Pencil, Phone, Plus, Search, Star, Trash2, Upload, Users } from 'lucide-react';
import type { Contact, ContactInput } from '../../shared/types';
import { isDialable } from '../../shared/phone';
import { api, useStore } from '../lib/store';
import { prettyNumber } from '../lib/format';
import { Avatar, Confirm, Modal, Switch } from '../components/ui';

export function Contacts() {
  const { toast, historyVersion } = useStore();
  const [search, setSearch] = useState('');
  const [list, setList] = useState<Contact[]>([]);
  const [editing, setEditing] = useState<Contact | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const [version, setVersion] = useState(0);
  const { dial } = useStore();

  useEffect(() => {
    const t = setTimeout(() => api().listContacts(search).then(setList), 100);
    return () => clearTimeout(t);
  }, [search, version, historyVersion]);

  const refresh = () => setVersion((v) => v + 1);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Contacts</h1>
          <p>
            {list.length} contact{list.length > 1 ? 's' : ''} · stockés chiffrés sur cet ordinateur
          </p>
        </div>
        <div className="row wrap">
          <div className="search">
            <Search />
            <input className="input" placeholder="Nom, société, numéro…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <button
            className="btn"
            title="Importer un fichier CSV"
            onClick={async () => {
              const r = await api().importContacts();
              if (r.ok) {
                toast(`${r.count} contact(s) importé(s)`, 'success');
                refresh();
              }
            }}
          >
            <Upload /> Importer
          </button>
          <button
            className="btn"
            title="Exporter au format CSV"
            onClick={async () => {
              const r = await api().exportContacts();
              if (r.ok) toast(`Contacts exportés : ${r.path}`, 'success');
            }}
          >
            <Download /> Exporter
          </button>
          <button className="btn primary" onClick={() => setEditing('new')}>
            <Plus /> Nouveau contact
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 8 }}>
        {list.length === 0 ? (
          <div className="empty">
            <Users />
            <b>{search ? 'Aucun résultat' : 'Aucun contact'}</b>
            {search ? 'Essayez un autre terme.' : 'Ajoutez vos contacts ou importez un fichier CSV.'}
          </div>
        ) : (
          <div className="list">
            {list.map((c) => (
              <div className="item" key={c.id} onDoubleClick={() => setEditing(c)}>
                <Avatar name={c.name} />
                <div className="main-t">
                  <div className="name">
                    {c.name} {c.favorite && <Star style={{ width: 13, color: 'var(--amber)', fill: 'var(--amber)', verticalAlign: -1 }} />}
                  </div>
                  <div className="meta">
                    {c.company && <span>{c.company}</span>}
                    {c.email && <span>{c.email}</span>}
                  </div>
                </div>
                <div className="actions">
                  <button
                    className={`icon-btn star ${c.favorite ? 'on' : ''}`}
                    title={c.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                    onClick={async () => {
                      await api().saveContact({ ...c, favorite: !c.favorite }, c.id);
                      refresh();
                    }}
                  >
                    <Star />
                  </button>
                  <button className="icon-btn" title="Modifier" onClick={() => setEditing(c)}>
                    <Pencil />
                  </button>
                  <button className="icon-btn del" title="Supprimer" onClick={() => setDeleting(c)}>
                    <Trash2 />
                  </button>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  {[c.phone, c.phone2].filter(Boolean).map((p) => (
                    <button key={p} className="btn sm" title={`Appeler ${p}`} onClick={() => dial(p)}>
                      <Phone style={{ color: 'var(--green)' }} /> {prettyNumber(p)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {editing && (
        <ContactEditor
          contact={editing === 'new' ? undefined : editing}
          onClose={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}
      {deleting && (
        <Confirm
          title="Supprimer le contact"
          text={`Supprimer définitivement « ${deleting.name} » ?`}
          danger
          confirmLabel="Supprimer"
          onConfirm={async () => {
            await api().deleteContact(deleting.id);
            refresh();
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

export function ContactEditor({ contact, initial, onClose }: { contact?: Contact; initial?: Partial<ContactInput>; onClose: () => void }) {
  const { toast } = useStore();
  const [f, setF] = useState<ContactInput>({
    name: contact?.name ?? initial?.name ?? '',
    company: contact?.company ?? initial?.company ?? '',
    phone: contact?.phone ?? initial?.phone ?? '',
    phone2: contact?.phone2 ?? initial?.phone2 ?? '',
    email: contact?.email ?? initial?.email ?? '',
    notes: contact?.notes ?? initial?.notes ?? '',
    favorite: contact?.favorite ?? false,
  });
  const [err, setErr] = useState('');
  const set = (k: keyof ContactInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const save = async () => {
    if (!f.name.trim()) return setErr('Le nom est obligatoire.');
    if (!f.phone.trim() && !f.phone2.trim()) return setErr('Indiquez au moins un numéro.');
    for (const p of [f.phone, f.phone2]) if (p.trim() && !isDialable(p)) return setErr(`Numéro invalide : ${p}`);
    try {
      await api().saveContact(f, contact?.id);
      toast(contact ? 'Contact mis à jour' : 'Contact ajouté', 'success');
      onClose();
    } catch (e) {
      setErr((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''));
    }
  };

  return (
    <Modal
      title={contact ? 'Modifier le contact' : 'Nouveau contact'}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Annuler
          </button>
          <button className="btn primary" onClick={save}>
            Enregistrer
          </button>
        </>
      }
    >
      <div className="form-grid" onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && save()}>
        <div className="field full">
          <label>Nom complet *</label>
          <input className="input" autoFocus value={f.name} onChange={set('name')} placeholder="Ex. Marie Dupont" />
        </div>
        <div className="field">
          <label>Téléphone *</label>
          <input className="input" value={f.phone} onChange={set('phone')} placeholder="06 12 34 56 78" />
        </div>
        <div className="field">
          <label>Téléphone 2</label>
          <input className="input" value={f.phone2} onChange={set('phone2')} placeholder="01 23 45 67 89" />
        </div>
        <div className="field">
          <label>Société</label>
          <input className="input" value={f.company} onChange={set('company')} />
        </div>
        <div className="field">
          <label>E-mail</label>
          <input className="input" type="email" value={f.email} onChange={set('email')} />
        </div>
        <div className="field full">
          <label>Notes</label>
          <textarea className="input" rows={3} value={f.notes} onChange={set('notes')} />
        </div>
        <div className="row full">
          <Switch on={f.favorite} onChange={(v) => setF({ ...f, favorite: v })} label="Favori" />
          <span>Favori (accès rapide depuis le tableau de bord)</span>
        </div>
        {err && <div className="full" style={{ color: 'var(--red)' }}>{err}</div>}
      </div>
    </Modal>
  );
}
