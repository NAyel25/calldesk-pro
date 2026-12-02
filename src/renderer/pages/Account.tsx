import { useEffect, useState } from 'react';
import { ChevronRight, Eye, EyeOff, Globe, KeyRound, RefreshCw, Server, ShieldCheck, Trash2 } from 'lucide-react';
import type { AccountConfig, TransportKind } from '../../shared/types';
import { api, useStore } from '../lib/store';
import { Confirm, Seg, Switch, dotClass } from '../components/ui';
import { prettyNumber } from '../lib/format';

const STATE_TITLE: Record<string, string> = {
  registered: 'Connecté au fournisseur',
  connecting: 'Connexion en cours…',
  failed: 'Connexion refusée',
  offline: 'Serveur injoignable',
  unconfigured: 'Aucun compte configuré',
  disabled: 'Compte désactivé',
  demo: 'Mode démonstration',
};

export function Account() {
  const { account, setAccount, registration, toast, settings } = useStore();
  const [f, setF] = useState<AccountConfig | null>(account);
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (account && !f) setF(account);
  }, [account, f]);
  if (!f || !account) return null;

  const set = <K extends keyof AccountConfig>(k: K, v: AccountConfig[K]) => setF({ ...f, [k]: v });
  const txt = (k: keyof AccountConfig) => ({
    value: String(f[k] ?? ''),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value as never),
  });

  const validate = () => {
    const e: Record<string, string> = {};
    if (!f.server.trim()) e.server = 'Indiquez le serveur SIP fourni par votre opérateur.';
    else if (/\s|^https?:/i.test(f.server.trim())) e.server = 'Format attendu : nom de domaine ou IP, éventuellement suivi de :port.';
    if (!f.username.trim()) e.username = 'Indiquez votre identifiant SIP.';
    if (!password && !account.hasPassword) e.password = 'Indiquez le mot de passe SIP.';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const save = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const v = await api().saveAccount(f, password || null);
      setAccount(v);
      setF(v);
      setPassword('');
      toast('Compte enregistré. Connexion au fournisseur…', 'success');
    } catch (e) {
      toast((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'error');
    } finally {
      setSaving(false);
    }
  };

  const demo = settings?.mode === 'demo';

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Compte téléphonique</h1>
          <p>Connexion à votre fournisseur SIP pour appeler les fixes et mobiles.</p>
        </div>
      </div>

      {demo && (
        <div className="banner amber">
          <ShieldCheck />
          <div>
            <b>Le mode démonstration est actif</b>
            <span>Le compte ci-dessous ne sera utilisé qu’après être repassé en mode réel (Paramètres → Mode de fonctionnement).</span>
          </div>
        </div>
      )}

      <div className="grid two">
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="status-hero">
              <div className={`ring ${dotClass(registration.state) === 'ok' ? 'ok' : dotClass(registration.state) === 'err' ? 'err' : 'warn'}`}>
                <Server />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row" style={{ gap: 8 }}>
                  <span className={`dot ${dotClass(registration.state)}`} />
                  <b>{STATE_TITLE[registration.state] ?? registration.state}</b>
                </div>
                <div className="muted small" style={{ marginTop: 2 }}>
                  {registration.detail}
                </div>
                {registration.publicAddress && <div className="muted small">Adresse publique détectée : {registration.publicAddress}</div>}
              </div>
              <button className="btn" onClick={() => api().reconnect()} disabled={!account.hasPassword || demo}>
                <RefreshCw /> Reconnecter
              </button>
            </div>
          </div>

          <div className="card">
            <h3>
              <KeyRound /> Identifiants SIP
            </h3>
            <div className="form-grid">
              <div className="field">
                <label>Serveur SIP (registrar) *</label>
                <input className="input" placeholder="sip.fournisseur.fr" {...txt('server')} />
                <span className="hint" style={errors.server ? { color: 'var(--red)' } : undefined}>
                  {errors.server ?? 'Domaine ou IP, avec :port si différent de 5060.'}
                </span>
              </div>
              <div className="field">
                <label>Numéro attribué</label>
                <input className="input" placeholder="09 xx xx xx xx" {...txt('number')} />
                <span className="hint">Votre numéro de téléphone (affichage).</span>
              </div>
              <div className="field">
                <label>Identifiant SIP *</label>
                <input className="input" placeholder="Ex. 0033972xxxxxx" autoComplete="off" {...txt('username')} />
                {errors.username && (
                  <span className="hint" style={{ color: 'var(--red)' }}>
                    {errors.username}
                  </span>
                )}
              </div>
              <div className="field">
                <label>Mot de passe SIP *</label>
                <div className="pw">
                  <input
                    className="input"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder={account.hasPassword ? '•••••••• (enregistré, chiffré)' : 'Mot de passe'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button className="icon-btn" onClick={() => setShowPw((v) => !v)} aria-label="Afficher le mot de passe" type="button">
                    {showPw ? <EyeOff /> : <Eye />}
                  </button>
                </div>
                <span className="hint" style={errors.password ? { color: 'var(--red)' } : undefined}>
                  {errors.password ?? (account.hasPassword ? 'Laissez vide pour conserver le mot de passe actuel.' : 'Stocké chiffré par Windows (DPAPI).')}
                </span>
              </div>
              <div className="field">
                <label>Nom affiché</label>
                <input className="input" placeholder="Votre nom ou société" {...txt('displayName')} />
              </div>
              <div className="field">
                <label>Identifiant d’authentification</label>
                <input className="input" placeholder="Si différent de l’identifiant SIP" autoComplete="off" {...txt('authUsername')} />
              </div>
              <div className="field">
                <label>Transport</label>
                <Seg<TransportKind>
                  value={f.transport}
                  onChange={(v) => set('transport', v)}
                  options={[
                    ['udp', 'UDP'],
                    ['tcp', 'TCP'],
                    ['tls', 'TLS (chiffré)'],
                  ]}
                />
                <span className="hint">UDP est le plus courant. TLS chiffre la signalisation (port 5061).</span>
              </div>
              <div className="field">
                <label>Compte actif</label>
                <div className="row" style={{ height: 40 }}>
                  <Switch on={f.enabled} onChange={(v) => set('enabled', v)} label="Compte actif" />
                  <span className="muted small">{f.enabled ? 'Connexion automatique au démarrage' : 'Désactivé'}</span>
                </div>
              </div>
            </div>

            <div className="divider" />
            <details>
              <summary>
                <ChevronRight className="chev" /> Paramètres avancés (réseau, NAT, format des numéros)
              </summary>
              <div className="form-grid" style={{ marginTop: 16 }}>
                <div className="field">
                  <label>Proxy sortant</label>
                  <input className="input" placeholder="Facultatif — host:port" {...txt('outboundProxy')} />
                </div>
                <div className="field">
                  <label>Serveur STUN</label>
                  <input className="input" placeholder="stun.l.google.com:19302" {...txt('stunServer')} />
                  <span className="hint">Détection de l’adresse publique pour l’audio derrière une box. Vide = désactivé.</span>
                </div>
                <div className="field">
                  <label>Format des numéros composés</label>
                  <select className="input" value={f.dialFormat} onChange={(e) => set('dialFormat', e.target.value as AccountConfig['dialFormat'])}>
                    <option value="raw">Tel que saisi (06…, 01…)</option>
                    <option value="e164">International E.164 (+33…)</option>
                    <option value="intl00">International 00 (0033…)</option>
                  </select>
                  <span className="hint">Selon les exigences de votre fournisseur.</span>
                </div>
                <div className="field">
                  <label>Indicatif pays</label>
                  <input className="input" {...txt('countryCode')} placeholder="33" />
                </div>
                <div className="field">
                  <label>Durée d’enregistrement (s)</label>
                  <input className="input" type="number" min={60} max={3600} value={f.expires} onChange={(e) => set('expires', Number(e.target.value))} />
                </div>
                <div className="field">
                  <label>Port SIP local</label>
                  <input className="input" type="number" min={0} max={65535} value={f.localPort} onChange={(e) => set('localPort', Number(e.target.value))} />
                  <span className="hint">0 = automatique (recommandé).</span>
                </div>
                <div className="field">
                  <label>Ports audio RTP — début</label>
                  <input className="input" type="number" value={f.rtpPortMin} onChange={(e) => set('rtpPortMin', Number(e.target.value))} />
                </div>
                <div className="field">
                  <label>Ports audio RTP — fin</label>
                  <input className="input" type="number" value={f.rtpPortMax} onChange={(e) => set('rtpPortMax', Number(e.target.value))} />
                </div>
              </div>
            </details>

            <div className="row" style={{ justifyContent: 'space-between', marginTop: 22 }}>
              <button className="btn danger" onClick={() => setConfirmDel(true)} disabled={!account.server && !account.hasPassword}>
                <Trash2 /> Supprimer le compte
              </button>
              <button className="btn primary" onClick={save} disabled={saving}>
                {saving ? 'Enregistrement…' : 'Enregistrer et se connecter'}
              </button>
            </div>
          </div>
        </div>

        <div className="card">
          <h3>
            <Globe /> Obtenir une ligne téléphonique
          </h3>
          <p className="muted small" style={{ marginTop: 0 }}>
            CALLDESK PRO est un téléphone logiciel SIP. Pour joindre les fixes et mobiles (01–05, 06, 07, 09…), il faut un abonnement chez un
            opérateur VoIP qui fournit un <b>compte SIP</b> et un <b>numéro</b>.
          </p>
          <ol className="steps small">
            <li>Souscrivez une ligne / un compte SIP chez un opérateur VoIP (offres « ligne SIP », « trunk SIP » ou « softphone »).</li>
            <li>
              Dans votre espace client, relevez : <b>serveur (registrar)</b>, <b>identifiant SIP</b>, <b>mot de passe SIP</b> et votre <b>numéro</b>.
            </li>
            <li>Saisissez-les ici puis cliquez sur « Enregistrer et se connecter ».</li>
            <li>Le voyant passe au vert : vous pouvez appeler et recevoir des appels.</li>
          </ol>
          <div className="divider" />
          <div className="grid" style={{ gap: 10 }}>
            <div className="provider">
              <b>Opérateurs compatibles</b>
              <span>Tout opérateur fournissant un compte SIP standard (RFC 3261) avec audio G.711 : opérateurs VoIP grand public et professionnels, IPBX (3CX, Asterisk, FreePBX, Wildix…).</span>
            </div>
            <div className="provider">
              <b>Réseau</b>
              <span>Autorisez CALLDESK PRO dans le pare-feu Windows (demandé au premier lancement). Si l’audio ne passe que dans un sens, laissez le STUN activé ou essayez TCP.</span>
            </div>
            <div className="provider">
              <b>Format des numéros</b>
              <span>Si les appels échouent avec « Numéro inexistant », essayez le format international (+33 ou 0033) dans les paramètres avancés.</span>
            </div>
          </div>
          {account.number && (
            <>
              <div className="divider" />
              <div className="muted small">Votre numéro</div>
              <div style={{ fontSize: 20, fontWeight: 600 }}>{prettyNumber(account.number)}</div>
            </>
          )}
        </div>
      </div>

      {confirmDel && (
        <Confirm
          title="Supprimer le compte SIP"
          text="Les identifiants et le mot de passe seront effacés de cet ordinateur. Les contacts et l’historique sont conservés."
          danger
          confirmLabel="Supprimer"
          onConfirm={async () => {
            await api().clearAccount();
            const v = await api().getAccount();
            setAccount(v);
            setF(v);
          }}
          onClose={() => setConfirmDel(false)}
        />
      )}
    </div>
  );
}
