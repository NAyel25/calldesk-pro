import { useState } from 'react'
import { Cloud, LogOut, RefreshCw, UploadCloud, DownloadCloud, RotateCcw } from 'lucide-react'
import { useSync } from '../store/sync'
import { useStudio } from '../store/studio'
import { Button, Field, PageHeader, Panel, Segmented, TextInput, toast } from '../components/ui'
import { timeAgo } from '../lib/util'

export default function Account() {
  const { user, status, lastSync, error, serverAvailable, login, register, logout, push, pull } = useSync()
  const { importWorkspace, resetWorkspace } = useStudio()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    try {
      if (mode === 'register') { await register(email, password, name); toast('Compte créé — espace synchronisé') }
      else {
        const { remote } = await login(email, password)
        if (remote && confirm('Un espace de travail existe sur le serveur. Le charger ? (Annuler = envoyer l’espace local vers le serveur)')) importWorkspace(remote)
        else await push()
        toast('Connecté')
      }
    } catch (e) { toast((e as Error).message) }
    setBusy(false)
  }

  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Compte" title={user ? `Bonjour ${user.name}` : 'Compte & synchronisation'} subtitle="Vos données sont enregistrées en continu dans ce navigateur (IndexedDB). Connectez-vous pour les sauvegarder sur le serveur 100 VISAGE et les retrouver sur un autre poste." />
      {!serverAvailable && !user && <div className="mb-6 rounded-xl border border-amber-900/50 bg-amber-950/20 p-4 text-sm text-amber-200">Serveur non détecté. Lancez l’application avec <code className="rounded bg-black/40 px-1">npm run dev</code> ou <code className="rounded bg-black/40 px-1">npm start</code> pour activer comptes et sauvegarde distante. Le mode local reste pleinement fonctionnel.</div>}
      {user ? (
        <Panel title="Synchronisation">
          <div className="flex items-center gap-3 text-sm">
            <Cloud size={18} />
            <div className="flex-1">
              <div className="font-semibold">{user.email}</div>
              <div className="text-xs text-ink-400">{status === 'error' ? error : status === 'syncing' ? 'Synchronisation…' : lastSync ? `Dernière sauvegarde ${timeAgo(lastSync)}` : 'Synchronisation automatique active'}</div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => push().then(() => toast('Espace envoyé au serveur'))}><UploadCloud size={15} /> Envoyer maintenant</Button>
            <Button onClick={async () => { const w = await pull(); if (w && confirm('Remplacer l’espace local par la version serveur ?')) { importWorkspace(w); toast('Espace récupéré') } }}><DownloadCloud size={15} /> Récupérer du serveur</Button>
            <Button variant="ghost" onClick={() => logout()}><LogOut size={15} /> Déconnexion</Button>
          </div>
        </Panel>
      ) : (
        <Panel title={mode === 'login' ? 'Connexion' : 'Créer un compte manager'}>
          <div className="space-y-4">
            <Segmented value={mode} onChange={setMode} options={[{ value: 'login', label: 'Connexion' }, { value: 'register', label: 'Créer un compte' }]} />
            {mode === 'register' && <Field label="Nom"><TextInput value={name} onChange={(e) => setName(e.target.value)} /></Field>}
            <Field label="E-mail"><TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label="Mot de passe"><TextInput type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} /></Field>
            <Button variant="primary" disabled={busy || !serverAvailable} onClick={submit}><RefreshCw size={15} className={busy ? 'animate-spin' : ''} /> {mode === 'login' ? 'Se connecter' : 'Créer le compte'}</Button>
          </div>
        </Panel>
      )}
      <Panel title="Zone sensible" className="mt-6">
        <p className="mb-3 text-sm text-ink-300">Réinitialise l’espace local avec les données de départ (LMDS, NOTRACE et exemples). Pensez à exporter une sauvegarde avant.</p>
        <Button variant="danger" onClick={() => confirm('Réinitialiser tout l’espace de travail local ?') && resetWorkspace()}><RotateCcw size={14} /> Réinitialiser</Button>
      </Panel>
    </div>
  )
}
