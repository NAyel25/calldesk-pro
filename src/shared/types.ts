// Types partagés entre le processus principal (Electron/Node) et l'interface (React).

export type TransportKind = 'udp' | 'tcp' | 'tls';
export type DialFormat = 'raw' | 'e164' | 'intl00';
export type AppMode = 'real' | 'demo';

export interface AccountConfig {
  /** Nom affiché à l'appelé (si le fournisseur le permet). */
  displayName: string;
  /** Domaine / registrar SIP, ex. "sip3.ovh.fr" ou "sip.fournisseur.fr:5060". */
  server: string;
  /** Proxy sortant facultatif (host[:port]). Vide = utiliser le serveur. */
  outboundProxy: string;
  /** Identifiant SIP (partie utilisateur de l'adresse SIP). */
  username: string;
  /** Identifiant d'authentification si différent de l'identifiant SIP. */
  authUsername: string;
  /** Numéro de téléphone attribué par le fournisseur (affichage). */
  number: string;
  transport: TransportKind;
  /** Port local SIP (0 = automatique). */
  localPort: number;
  /** Durée d'enregistrement en secondes. */
  expires: number;
  /** Serveur STUN "host:port" (vide = désactivé). */
  stunServer: string;
  /** Format de numérotation envoyé au fournisseur. */
  dialFormat: DialFormat;
  /** Indicatif pays sans "+", ex. "33". */
  countryCode: string;
  /** Début de plage de ports RTP. */
  rtpPortMin: number;
  rtpPortMax: number;
  /** Activer la connexion au démarrage. */
  enabled: boolean;
}

export interface AccountView extends AccountConfig {
  hasPassword: boolean;
}

export type RegistrationState =
  | 'unconfigured'
  | 'disabled'
  | 'connecting'
  | 'registered'
  | 'failed'
  | 'offline'
  | 'demo';

export interface RegistrationStatus {
  state: RegistrationState;
  detail: string;
  /** Adresse publique détectée (NAT). */
  publicAddress?: string;
  since: number;
}

export type CallDirection = 'outgoing' | 'incoming';
export type CallState =
  | 'dialing' // INVITE envoyé
  | 'ringing' // 180 reçu (sortant) / sonnerie (entrant)
  | 'early' // média précoce (183)
  | 'incoming'
  | 'connecting' // réponse en cours
  | 'active'
  | 'held'
  | 'ended';

export type CallOutcome = 'answered' | 'missed' | 'rejected' | 'failed' | 'cancelled' | 'busy';

export interface CallInfo {
  id: string;
  direction: CallDirection;
  number: string;
  /** Nom fourni par le réseau (From display name / P-Asserted-Identity). */
  remoteName?: string;
  /** Nom trouvé dans le carnet de contacts. */
  contactName?: string;
  state: CallState;
  startedAt: number;
  answeredAt?: number;
  endedAt?: number;
  muted: boolean;
  held: boolean;
  remoteHeld: boolean;
  demo: boolean;
  endReason?: string;
  statusCode?: number;
  outcome?: CallOutcome;
  codec?: string;
}

export interface CallRecord {
  id: string;
  direction: CallDirection;
  number: string;
  name: string | null;
  startedAt: number;
  answeredAt: number | null;
  endedAt: number | null;
  duration: number; // secondes
  outcome: CallOutcome;
  reason: string | null;
  demo: boolean;
}

export interface Contact {
  id: number;
  name: string;
  company: string;
  phone: string;
  phone2: string;
  email: string;
  notes: string;
  favorite: boolean;
  createdAt: number;
}

export type ContactInput = Omit<Contact, 'id' | 'createdAt'>;

export interface AppSettings {
  mode: AppMode;
  inputDeviceId: string;
  outputDeviceId: string;
  ringDeviceId: string;
  speakerVolume: number; // 0..1.5
  micVolume: number; // 0..1.5
  ringVolume: number; // 0..1
  /** Sonnerie : identifiant d'une sonnerie intégrée, ou 'custom' (fichier importé). */
  ringtone: string;
  /** Nom du fichier de sonnerie importé ('' si aucun). */
  customRingtoneName: string;
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
  notifications: boolean;
  minimizeToTray: boolean;
  launchAtStartup: boolean;
  historyRetentionDays: number; // 0 = illimité
  /** Journal SIP détaillé (dépannage). Désactivé par défaut : contient des numéros. */
  sipDebug: boolean;
}

export interface DashboardStats {
  today: { total: number; answered: number; missed: number; duration: number };
  week: { total: number; answered: number; missed: number; duration: number; outgoing: number; incoming: number };
  averageDuration: number;
  days: Array<{ date: string; outgoing: number; incoming: number; missed: number }>;
  topContacts: Array<{ number: string; name: string | null; count: number }>;
}

export interface SecurityInfo {
  encryptionAvailable: boolean;
  backend: string;
}

export interface HistoryQuery {
  search?: string;
  filter?: 'all' | 'incoming' | 'outgoing' | 'missed';
  limit?: number;
}

/** API exposée à l'interface par le preload (window.calldesk). */
export interface CalldeskApi {
  getAccount(): Promise<AccountView>;
  saveAccount(cfg: AccountConfig, password: string | null): Promise<AccountView>;
  clearAccount(): Promise<void>;
  reconnect(): Promise<void>;
  getRegistration(): Promise<RegistrationStatus>;

  getSettings(): Promise<AppSettings>;
  saveSettings(s: Partial<AppSettings>): Promise<AppSettings>;
  getSecurityInfo(): Promise<SecurityInfo>;
  /** Ouvre un sélecteur de fichier audio et l'utilise comme sonnerie. */
  chooseCustomRingtone(): Promise<{ ok: boolean; error?: string; settings?: AppSettings }>;
  getCustomRingtone(): Promise<Uint8Array | null>;

  dial(number: string): Promise<{ ok: boolean; error?: string; callId?: string }>;
  answer(callId: string): Promise<void>;
  reject(callId: string): Promise<void>;
  hangup(callId: string): Promise<void>;
  setMute(callId: string, muted: boolean): Promise<void>;
  setHold(callId: string, held: boolean): Promise<void>;
  sendDtmf(callId: string, digit: string): Promise<void>;
  getCalls(): Promise<CallInfo[]>;
  demoSimulateIncoming(): Promise<void>;

  /** Audio micro -> réseau (trames PCM 16 bits, 8 kHz, 160 échantillons). */
  sendAudioFrame(frame: Int16Array): void;

  listContacts(search?: string): Promise<Contact[]>;
  saveContact(c: ContactInput, id?: number): Promise<Contact>;
  deleteContact(id: number): Promise<void>;
  exportContacts(): Promise<{ ok: boolean; path?: string }>;
  importContacts(): Promise<{ ok: boolean; count: number }>;

  listHistory(q: HistoryQuery): Promise<CallRecord[]>;
  deleteHistory(id: string): Promise<void>;
  clearHistory(): Promise<void>;
  getStats(): Promise<DashboardStats>;

  showWindow(): void;
  openLogsFolder(): Promise<void>;
  openExternal(url: string): Promise<void>;
  appVersion(): Promise<string>;

  on(channel: 'registration', cb: (s: RegistrationStatus) => void): () => void;
  on(channel: 'calls', cb: (calls: CallInfo[]) => void): () => void;
  on(channel: 'audio', cb: (frame: Int16Array) => void): () => void;
  on(channel: 'media', cb: (m: MediaCommand) => void): () => void;
  on(channel: 'history-changed', cb: () => void): () => void;
  on(channel: 'navigate', cb: (page: string) => void): () => void;
}

/** Commandes envoyées à l'interface pour piloter l'audio local. */
export type MediaCommand =
  | { type: 'start' } // ouvrir micro + lecture
  | { type: 'stop' }
  | { type: 'ringback'; on: boolean } // tonalité de retour d'appel locale
  | { type: 'ringtone'; on: boolean } // sonnerie d'appel entrant
  | { type: 'tone'; kind: 'busy' | 'error' | 'end' } // tonalités courtes
  | { type: 'dtmf'; digit: string }; // retour sonore local des touches
