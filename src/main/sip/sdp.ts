// Offre / réponse SDP (RFC 4566, RFC 3264) pour l'audio G.711 + DTMF RFC 4733.

export type Direction = 'sendrecv' | 'sendonly' | 'recvonly' | 'inactive';

export interface CodecChoice {
  pt: number;
  name: 'PCMA' | 'PCMU';
}

export interface RemoteMedia {
  address: string;
  port: number;
  codecs: number[];
  rtpmap: Record<number, string>;
  dtmfPt?: number;
  direction: Direction;
  ptime?: number;
}

export interface LocalSdpParams {
  address: string;
  port: number;
  sessionId: number;
  version: number;
  codecs: CodecChoice[];
  dtmfPt: number;
  direction: Direction;
}

export function buildSdp(p: LocalSdpParams): string {
  const ipv = p.address.includes(':') ? 'IP6' : 'IP4';
  const pts = [...p.codecs.map((c) => c.pt), p.dtmfPt];
  const lines = [
    'v=0',
    `o=CalldeskPro ${p.sessionId} ${p.version} IN ${ipv} ${p.address}`,
    's=CALLDESK PRO',
    `c=IN ${ipv} ${p.address}`,
    't=0 0',
    `m=audio ${p.port} RTP/AVP ${pts.join(' ')}`,
    ...p.codecs.map((c) => `a=rtpmap:${c.pt} ${c.name}/8000`),
    `a=rtpmap:${p.dtmfPt} telephone-event/8000`,
    `a=fmtp:${p.dtmfPt} 0-16`,
    'a=ptime:20',
    `a=${p.direction}`,
  ];
  return lines.join('\r\n') + '\r\n';
}

export function parseSdp(sdp: string): RemoteMedia | null {
  const lines = sdp.split(/\r?\n/).map((l) => l.trim());
  let sessionAddr = '';
  let sessionDir: Direction = 'sendrecv';
  let media: RemoteMedia | null = null;
  let inAudio = false;
  let sawMedia = false;
  for (const l of lines) {
    if (l.startsWith('m=')) {
      sawMedia = true;
      const m = /^m=(\w+)\s+(\d+)(?:\/\d+)?\s+(\S+)\s*(.*)$/.exec(l);
      if (m && m[1] === 'audio' && !media && /RTP\/(S?)AVP/.test(m[3])) {
        inAudio = true;
        media = {
          address: sessionAddr,
          port: parseInt(m[2], 10),
          codecs: m[4].split(/\s+/).filter(Boolean).map((x) => parseInt(x, 10)),
          rtpmap: {},
          direction: sessionDir,
        };
      } else inAudio = false;
      continue;
    }
    if (l.startsWith('c=')) {
      const addr = l.split(/\s+/)[2] ?? '';
      if (!sawMedia) sessionAddr = addr;
      else if (inAudio && media) media.address = addr;
      continue;
    }
    const dir = /^a=(sendrecv|sendonly|recvonly|inactive)$/.exec(l);
    if (dir) {
      if (!sawMedia) sessionDir = dir[1] as Direction;
      else if (inAudio && media) media.direction = dir[1] as Direction;
      continue;
    }
    if (!inAudio || !media) continue;
    const rm = /^a=rtpmap:(\d+)\s+([^/\s]+)\/(\d+)/.exec(l);
    if (rm) {
      const pt = parseInt(rm[1], 10);
      media.rtpmap[pt] = rm[2].toUpperCase();
      if (rm[2].toLowerCase() === 'telephone-event' && rm[3] === '8000') media.dtmfPt = pt;
    }
    const pm = /^a=ptime:(\d+)/.exec(l);
    if (pm) media.ptime = parseInt(pm[1], 10);
  }
  if (media && !media.address) media.address = sessionAddr;
  if (media && media.address === '0.0.0.0') media.direction = 'inactive'; // ancien style de mise en attente
  return media;
}

/** Choisit le codec commun préféré (ordre du distant, RFC 3264). */
export function negotiateCodec(remote: RemoteMedia, supported: CodecChoice[]): CodecChoice | null {
  for (const pt of remote.codecs) {
    const name = (remote.rtpmap[pt] ?? (pt === 8 ? 'PCMA' : pt === 0 ? 'PCMU' : '')).toUpperCase();
    const s = supported.find((c) => c.name === name);
    if (s) return { pt, name: s.name };
  }
  return null;
}

export function invertDirection(d: Direction): Direction {
  if (d === 'sendonly') return 'recvonly';
  if (d === 'recvonly') return 'sendonly';
  return d;
}
