// Pont sécurisé entre l'interface et le processus principal (contextIsolation).
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { CalldeskApi } from '../shared/types';

const CHANNELS = new Set(['registration', 'calls', 'audio', 'media', 'history-changed', 'navigate']);

const api: CalldeskApi = {
  getAccount: () => ipcRenderer.invoke('account:get'),
  saveAccount: (cfg, password) => ipcRenderer.invoke('account:save', cfg, password),
  clearAccount: () => ipcRenderer.invoke('account:clear'),
  reconnect: () => ipcRenderer.invoke('account:reconnect'),
  getRegistration: () => ipcRenderer.invoke('account:status'),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s) => ipcRenderer.invoke('settings:save', s),
  getSecurityInfo: () => ipcRenderer.invoke('security:info'),
  chooseCustomRingtone: () => ipcRenderer.invoke('ringtone:choose'),
  getCustomRingtone: () => ipcRenderer.invoke('ringtone:data'),

  dial: (n) => ipcRenderer.invoke('call:dial', n),
  answer: (id) => ipcRenderer.invoke('call:answer', id),
  reject: (id) => ipcRenderer.invoke('call:reject', id),
  hangup: (id) => ipcRenderer.invoke('call:hangup', id),
  setMute: (id, m) => ipcRenderer.invoke('call:mute', id, m),
  setHold: (id, h) => ipcRenderer.invoke('call:hold', id, h),
  sendDtmf: (id, d) => ipcRenderer.invoke('call:dtmf', id, d),
  getCalls: () => ipcRenderer.invoke('call:list'),
  demoSimulateIncoming: () => ipcRenderer.invoke('demo:incoming'),
  sendAudioFrame: (frame) => ipcRenderer.send('audio:frame', frame),

  listContacts: (s) => ipcRenderer.invoke('contacts:list', s),
  saveContact: (c, id) => ipcRenderer.invoke('contacts:save', c, id),
  deleteContact: (id) => ipcRenderer.invoke('contacts:delete', id),
  exportContacts: () => ipcRenderer.invoke('contacts:export'),
  importContacts: () => ipcRenderer.invoke('contacts:import'),

  listHistory: (q) => ipcRenderer.invoke('history:list', q),
  deleteHistory: (id) => ipcRenderer.invoke('history:delete', id),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  getStats: () => ipcRenderer.invoke('stats:get'),

  showWindow: () => ipcRenderer.send('window:show'),
  appVersion: () => ipcRenderer.invoke('app:version'),
  openLogsFolder: () => ipcRenderer.invoke('app:logs'),
  openExternal: (url) => ipcRenderer.invoke('app:external', url),

  on: ((channel: string, cb: (...a: unknown[]) => void) => {
    if (!CHANNELS.has(channel)) throw new Error('Canal non autorisé');
    const listener = (_e: IpcRendererEvent, ...args: unknown[]) => cb(...args);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  }) as CalldeskApi['on'],
};

contextBridge.exposeInMainWorld('calldesk', api);
