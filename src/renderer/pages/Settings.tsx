import { useEffect, useRef, useState } from 'react';
import { Bell, FileText, FlaskConical, Headphones, Info, Lock, Mic, PhoneIncoming, ShieldCheck, Upload, Volume2 } from 'lucide-react';
import type { AppSettings, SecurityInfo } from '../../shared/types';
import { api, useStore } from '../lib/store';
import { MicMeter } from '../audio/AudioEngine';
import { CUSTOM_RINGTONE, RINGTONES } from '../audio/ringtones';
import { Confirm, Seg, Switch, useRaf } from '../components/ui';

export function Settings() {
  const { settings, updateSettings, audio, toast } = useStore();
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([]);
  const [security, setSecurity] = useState<SecurityInfo | null>(null);
  const [version, setVersion] = useState('');
  const [testing, setTesting] = useState(false);
  const [level, setLevel] = useState(0);
  const [confirmDemo, setConfirmDemo] = useState<AppSettings['mode'] | null>(null);
  const meter = useRef(new MicMeter());

  useEffect(() => {
    const load = async () => {
      // Une autorisation micro est nécessaire pour obtenir le nom des périphériques.
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        s.getTracks().forEach((t) => t.stop());
      } catch {
        /* autorisation refusée : les noms resteront génériques */
      }
      const all = await navigator.mediaDevices.enumerateDevices();
      setInputs(all.filter((d) => d.kind === 'audioinput'));
      setOutputs(all.filter((d) => d.kind === 'audiooutput'));
    };
    load();
    navigator.mediaDevices.addEventListener('devicechange', load);
    api().getSecurityInfo().then(setSecurity);
    api().appVersion().then(setVersion);
    const m = meter.current;
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', load);
      m.stop();
    };
  }, []);

  useRaf(() => setLevel(meter.current.level()), testing);

  if (!settings) return null;
  const s = settings;

  const toggleMicTest = async () => {
    if (testing) {
      meter.current.stop();
      setTesting(false);
      setLevel(0);
      return;
    }
    try {
      await meter.current.start(s);
      setTesting(true);
    } catch (e) {
      toast(`Microphone inaccessible : ${(e as Error).message}`, 'error');
    }
  };

  const restartMeter = async (patch: Partial<AppSettings>) => {
    await updateSettings(patch);
    if (testing) await meter.current.start({ ...s, ...patch });
  };

  const chooseRingtone = async () => {
    const r = await api().chooseCustomRingtone();
    if (!r.ok) {
      if (r.error) toast(r.error, 'error');
      return;
    }
    audio?.resetCustomRingtone();
    await updateSettings({ ringtone: CUSTOM_RINGTONE });
    toast('Sonnerie personnelle enregistrée', 'success');
    audio?.previewRingtone();
  };

  const deviceSelect = (kind: 'input' | 'output', value: string, onChange: (v: string) => void) => {
    const list = kind === 'input' ? inputs : outputs;
    return (
      <select className="input" style={{ flex: '0 1 280px', minWidth: 0 }} value={list.some((d) => d.deviceId === value) ? value : 'default'} onChange={(e) => onChange(e.target.value)}>
        {!list.some((d) => d.deviceId === 'default') && <option value="default">Périphérique par défaut de Windows</option>}
        {list.map((d, i) => (
          <option key={d.deviceId || i} value={d.deviceId}>
            {d.deviceId === 'default' ? `Par défaut — ${d.label.replace(/^Default - |^Par défaut - /, '')}` : d.deviceId === 'communications' ? `Communications — ${d.label.replace(/^Communications - /, '')}` : d.label || `${kind === 'input' ? 'Microphone' : 'Sortie'} ${i + 1}`}
          </option>
        ))}
      </select>
    );
  };

  const slider = (value: number, max: number, onChange: (v: number) => void, label: string) => (
    <div className="row">
      <input type="range" min={0} max={max} step={0.05} value={value} style={{ ['--p' as string]: `${(value / max) * 100}%` }} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
      <span className="small muted" style={{ width: 40, textAlign: 'right' }}>
        {Math.round(value * 100)}%
      </span>
    </div>
  );

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Paramètres</h1>
          <p>Audio, notifications, confidentialité et mode de fonctionnement.</p>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3>
          <FlaskConical /> Mode de fonctionnement
        </h3>
        <div className="setting">
          <div className="txt">
            <b>{s.mode === 'real' ? 'Mode réel — appels via votre fournisseur SIP' : 'Mode démonstration — aucun appel réel'}</b>
            <span>
              {s.mode === 'real'
                ? 'Les appels sont passés sur le réseau téléphonique via le compte SIP configuré.'
                : 'Les appels sont simulés localement pour découvrir l’interface ; votre voix vous est renvoyée pour tester l’audio. Rien n’est envoyé sur le réseau.'}
            </span>
          </div>
          <Seg
            value={s.mode}
            onChange={(v) => v !== s.mode && setConfirmDemo(v)}
            options={[
              ['real', 'Réel'],
              ['demo', 'Démonstration'],
            ]}
          />
        </div>
        {s.mode === 'demo' && (
          <div className="setting">
            <div className="txt">
              <b>Simuler un appel entrant</b>
              <span>Affiche un appel entrant fictif (sonnerie, notification, décroché). Astuce : appelez un numéro finissant par 486 pour simuler « occupé ».</span>
            </div>
            <button className="btn" onClick={() => api().demoSimulateIncoming()}>
              <PhoneIncoming /> Simuler
            </button>
          </div>
        )}
      </div>

      <div className="grid half" style={{ marginBottom: 16 }}>
        <div className="card">
          <h3>
            <Mic /> Microphone
          </h3>
          <div className="setting">
            <div className="txt">
              <b>Périphérique d’entrée</b>
            </div>
            {deviceSelect('input', s.inputDeviceId, (v) => restartMeter({ inputDeviceId: v }))}
          </div>
          <div className="setting">
            <div className="txt">
              <b>Volume du micro</b>
            </div>
            {slider(s.micVolume, 1.5, (v) => restartMeter({ micVolume: v }), 'Volume du micro')}
          </div>
          <div className="setting">
            <div className="txt">
              <b>Tester le micro</b>
              <span>Parlez : la jauge doit réagir.</span>
            </div>
            <div className="row">
              <div className="meter">
                <div style={{ width: `${Math.round(level * 100)}%` }} />
              </div>
              <button className="btn sm" onClick={toggleMicTest}>
                {testing ? 'Arrêter' : 'Tester'}
              </button>
            </div>
          </div>
          <div className="setting">
            <div className="txt">
              <b>Annulation d’écho</b>
              <span>Recommandé sans casque.</span>
            </div>
            <Switch on={s.echoCancellation} onChange={(v) => restartMeter({ echoCancellation: v })} label="Annulation d'écho" />
          </div>
          <div className="setting">
            <div className="txt">
              <b>Réduction du bruit</b>
            </div>
            <Switch on={s.noiseSuppression} onChange={(v) => restartMeter({ noiseSuppression: v })} label="Réduction du bruit" />
          </div>
          <div className="setting">
            <div className="txt">
              <b>Contrôle automatique du gain</b>
            </div>
            <Switch on={s.autoGainControl} onChange={(v) => restartMeter({ autoGainControl: v })} label="Gain automatique" />
          </div>
        </div>

        <div className="card">
          <h3>
            <Headphones /> Haut-parleurs et sonnerie
          </h3>
          <div className="setting">
            <div className="txt">
              <b>Haut-parleurs / casque</b>
              <span>Voix du correspondant.</span>
            </div>
            {deviceSelect('output', s.outputDeviceId, (v) => updateSettings({ outputDeviceId: v }))}
          </div>
          <div className="setting">
            <div className="txt">
              <b>Volume d’écoute</b>
            </div>
            {slider(s.speakerVolume, 1.5, (v) => updateSettings({ speakerVolume: v }), "Volume d'écoute")}
          </div>
          <div className="setting">
            <div className="txt">
              <b>Tester les haut-parleurs</b>
            </div>
            <button className="btn sm" onClick={() => audio?.testSpeaker(s.outputDeviceId)}>
              <Volume2 /> Jouer un son
            </button>
          </div>
          <div className="setting">
            <div className="txt">
              <b>Sortie de la sonnerie</b>
              <span>Ex. haut-parleurs du PC pour entendre sonner sans casque.</span>
            </div>
            {deviceSelect('output', s.ringDeviceId, (v) => updateSettings({ ringDeviceId: v }))}
          </div>
          <div className="setting">
            <div className="txt">
              <b>Volume de la sonnerie</b>
            </div>
            {slider(s.ringVolume, 1, (v) => updateSettings({ ringVolume: v }), 'Volume de la sonnerie')}
          </div>
          <div className="setting">
            <div className="txt">
              <b>Sonnerie</b>
              <span>{s.ringtone === CUSTOM_RINGTONE ? `Fichier : ${s.customRingtoneName}` : 'Sonnerie des appels entrants.'}</span>
            </div>
            <select
              className="input"
              style={{ flex: '0 1 280px', minWidth: 0 }}
              value={s.ringtone}
              aria-label="Sonnerie"
              onChange={async (e) => {
                await updateSettings({ ringtone: e.target.value });
                audio?.previewRingtone();
              }}
            >
              {RINGTONES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
              {s.customRingtoneName && <option value={CUSTOM_RINGTONE}>Mon fichier — {s.customRingtoneName}</option>}
            </select>
          </div>
          <div className="setting">
            <div className="txt">
              <b>Sonnerie personnelle</b>
              <span>MP3, WAV, OGG, M4A… (15 Mo max).</span>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn sm" onClick={chooseRingtone}>
                <Upload /> Importer un fichier
              </button>
              <button className="btn sm" onClick={() => audio?.previewRingtone()}>
                <Bell /> Écouter
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="grid half" style={{ marginBottom: 16 }}>
        <div className="card">
          <h3>
            <Bell /> Application
          </h3>
          <div className="setting">
            <div className="txt">
              <b>Notifications Windows</b>
              <span>Appels entrants et manqués.</span>
            </div>
            <Switch on={s.notifications} onChange={(v) => updateSettings({ notifications: v })} label="Notifications" />
          </div>
          <div className="setting">
            <div className="txt">
              <b>Rester actif dans la zone de notification</b>
              <span>Fermer la fenêtre la réduit : vous continuez à recevoir les appels.</span>
            </div>
            <Switch on={s.minimizeToTray} onChange={(v) => updateSettings({ minimizeToTray: v })} label="Zone de notification" />
          </div>
          <div className="setting">
            <div className="txt">
              <b>Lancer au démarrage de Windows</b>
              <span>Démarre réduit, prêt à recevoir des appels.</span>
            </div>
            <Switch on={s.launchAtStartup} onChange={(v) => updateSettings({ launchAtStartup: v })} label="Démarrage automatique" />
          </div>
        </div>

        <div className="card">
          <h3>
            <ShieldCheck /> Confidentialité et sécurité
          </h3>
          <div className="setting">
            <div className="txt">
              <b>
                <Lock style={{ width: 14, verticalAlign: -2 }} /> Chiffrement des données
              </b>
              <span>
                {security?.encryptionAvailable
                  ? `Mot de passe SIP, contacts et historique chiffrés (AES-256) — clé protégée par ${security.backend}.`
                  : `Protection système indisponible : ${security?.backend ?? '…'}`}
              </span>
            </div>
            <span className={`tag ${security?.encryptionAvailable ? 'green' : 'red'}`}>{security?.encryptionAvailable ? 'ACTIF' : 'LIMITÉ'}</span>
          </div>
          <div className="setting">
            <div className="txt">
              <b>Enregistrement des conversations</b>
              <span>CALLDESK PRO n’enregistre jamais vos conversations.</span>
            </div>
            <span className="tag">JAMAIS</span>
          </div>
          <div className="setting">
            <div className="txt">
              <b>Conservation de l’historique</b>
            </div>
            <select className="input" style={{ width: 170 }} value={s.historyRetentionDays} onChange={(e) => updateSettings({ historyRetentionDays: Number(e.target.value) })}>
              <option value={0}>Illimitée</option>
              <option value={30}>30 jours</option>
              <option value={90}>90 jours</option>
              <option value={365}>1 an</option>
            </select>
          </div>
          <div className="setting">
            <div className="txt">
              <b>Journal SIP détaillé</b>
              <span>Pour le dépannage avec votre fournisseur. Contient des numéros : à désactiver ensuite.</span>
            </div>
            <Switch on={s.sipDebug} onChange={(v) => updateSettings({ sipDebug: v })} label="Journal SIP" />
          </div>
          <div className="setting">
            <div className="txt">
              <b>Journaux</b>
            </div>
            <button className="btn sm" onClick={() => api().openLogsFolder()}>
              <FileText /> Ouvrir le dossier
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <h3>
          <Info /> À propos
        </h3>
        <div className="muted small">
          CALLDESK PRO {version} — téléphone logiciel SIP pour Windows. Signalisation SIP (RFC 3261) UDP/TCP/TLS, audio G.711 A-law/µ-law, DTMF RFC 4733, traversée NAT (rport, STUN, RTP symétrique).
        </div>
      </div>

      {confirmDemo && (
        <Confirm
          title={confirmDemo === 'demo' ? 'Passer en mode démonstration ?' : 'Repasser en mode réel ?'}
          text={
            confirmDemo === 'demo'
              ? 'La ligne SIP sera déconnectée : vous ne recevrez plus d’appels réels tant que le mode démonstration est actif. Les appels simulés sont marqués « DÉMO » dans l’historique.'
              : 'CALLDESK PRO va se connecter à votre fournisseur SIP. Les appels seront réels.'
          }
          confirmLabel="Confirmer"
          onConfirm={() => updateSettings({ mode: confirmDemo })}
          onClose={() => setConfirmDemo(null)}
        />
      )}
    </div>
  );
}
