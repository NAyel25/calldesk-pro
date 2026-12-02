import { describe, expect, it } from 'vitest';
import { parseMessage, SipMessage, StreamFramer, parseNameAddr, parseUri, splitList, tagOf } from '../src/main/sip/message';
import { buildAuthorization, parseChallenge } from '../src/main/sip/digest';
import { decodeG711, encodeG711 } from '../src/main/sip/g711';
import { buildSdp, negotiateCodec, parseSdp } from '../src/main/sip/sdp';
import { buildBindingRequest, parseBindingResponse } from '../src/main/sip/stun';
import { cleanNumber, formatForDialing, numberKey, prettyNumber, toNational } from '../src/shared/phone';
import { maskSecrets } from '../src/main/sip/userAgent';

describe('messages SIP', () => {
  const raw =
    'INVITE sip:0612345678@sip.example.fr SIP/2.0\r\n' +
    'v: SIP/2.0/UDP 10.0.0.2:5060;branch=z9hG4bKabc;rport, SIP/2.0/UDP 10.0.0.3;branch=z9hG4bKdef\r\n' +
    'f: "Dupont, Jean" <sip:jean@example.fr>;tag=123\r\n' +
    't: <sip:0612345678@sip.example.fr>\r\n' +
    'i: abc@host\r\nCSeq: 42 INVITE\r\nSubject: ligne\r\n  continuée\r\n' +
    'l: 4\r\n\r\nv=0\r\nEXTRA';
  it('analyse en-têtes compacts, listes et corps', () => {
    const m = parseMessage(raw);
    expect(m.method).toBe('INVITE');
    expect(m.getAll('via')).toHaveLength(2);
    expect(m.branch()).toBe('z9hG4bKabc');
    expect(m.cseq()).toEqual({ seq: 42, method: 'INVITE' });
    expect(m.get('subject')).toBe('ligne continuée');
    expect(m.body).toBe('v=0\r');
    expect(tagOf(m.get('from'))).toBe('123');
    expect(parseNameAddr(m.get('from')!).display).toBe('Dupont, Jean');
  });
  it('sérialise avec Content-Length correct', () => {
    const m = SipMessage.response(200, 'OK');
    m.add('Via', 'SIP/2.0/UDP x;branch=z9hG4bK1');
    m.body = 'é';
    expect(m.toString()).toContain('Content-Length: 2');
  });
  it('découpe un flux TCP', () => {
    const f = new StreamFramer();
    const a = 'OPTIONS sip:a SIP/2.0\r\nContent-Length: 3\r\n\r\nabc';
    expect(f.push(Buffer.from('\r\n\r\n' + a.slice(0, 10)))).toEqual([]);
    expect(f.push(Buffer.from(a.slice(10) + a))).toEqual([a, a]);
  });
  it('analyse URI et listes', () => {
    expect(parseUri('sip:0145@1.2.3.4:5070;transport=tcp')).toMatchObject({ user: '0145', host: '1.2.3.4', port: 5070 });
    expect(splitList('<sip:a;lr>, "x,y" <sip:b>')).toEqual(['<sip:a;lr>', '"x,y" <sip:b>']);
  });
});

describe('digest', () => {
  it('calcule la réponse RFC 2617 (vecteur de référence)', () => {
    const ch = parseChallenge('Digest realm="testrealm@host.com", qop="auth,auth-int", nonce="dcd98b7102dd2f0e8b11d0f600bfb0c093", opaque="5ccc069c403ebaf9f0171e9517f40e41"')!;
    const h = buildAuthorization(ch, { username: 'Mufasa', password: 'Circle Of Life', method: 'GET', uri: '/dir/index.html', nc: 1, cnonce: '0a4f113b' });
    expect(h).toContain('response="6629fae49393a05397450978507c4ef1"');
  });
});

describe('G.711', () => {
  it('aller-retour A-law et µ-law avec erreur faible', () => {
    const pcm = new Int16Array(160).map((_, i) => Math.round(Math.sin(i / 5) * 12000));
    for (const k of ['PCMA', 'PCMU'] as const) {
      const back = decodeG711(k, encodeG711(k, pcm));
      for (let i = 0; i < pcm.length; i++) expect(Math.abs(back[i] - pcm[i])).toBeLessThan(Math.abs(pcm[i]) * 0.07 + 40);
    }
  });
});

describe('SDP', () => {
  it('génère et relit une offre', () => {
    const sdp = buildSdp({ address: '192.0.2.1', port: 4000, sessionId: 1, version: 1, codecs: [{ pt: 8, name: 'PCMA' }, { pt: 0, name: 'PCMU' }], dtmfPt: 101, direction: 'sendrecv' });
    const m = parseSdp(sdp)!;
    expect(m).toMatchObject({ address: '192.0.2.1', port: 4000, dtmfPt: 101, direction: 'sendrecv' });
    expect(negotiateCodec({ ...m, codecs: [0, 8] }, [{ pt: 8, name: 'PCMA' }, { pt: 0, name: 'PCMU' }])?.name).toBe('PCMU');
  });
  it('reconnaît une mise en attente', () => {
    expect(parseSdp('v=0\r\nc=IN IP4 0.0.0.0\r\nm=audio 5000 RTP/AVP 8\r\n')!.direction).toBe('inactive');
    expect(parseSdp('v=0\r\nc=IN IP4 1.1.1.1\r\nm=audio 5000 RTP/AVP 8\r\na=sendonly\r\n')!.direction).toBe('sendonly');
  });
  it('refuse les codecs inconnus', () => {
    expect(negotiateCodec(parseSdp('v=0\r\nc=IN IP4 1.1.1.1\r\nm=audio 5000 RTP/AVP 9\r\na=rtpmap:9 G722/8000\r\n')!, [{ pt: 8, name: 'PCMA' }])).toBeNull();
  });
});

describe('STUN', () => {
  it('décode XOR-MAPPED-ADDRESS', () => {
    const { tid } = buildBindingRequest();
    const b = Buffer.alloc(32);
    b.writeUInt16BE(0x0101, 0);
    b.writeUInt16BE(12, 2);
    b.writeUInt32BE(0x2112a442, 4);
    tid.copy(b, 8);
    b.writeUInt16BE(0x0020, 20);
    b.writeUInt16BE(8, 22);
    b[25] = 1;
    b.writeUInt16BE(5060 ^ 0x2112, 26);
    b.writeUInt32BE((0xc0000201 ^ 0x2112a442) >>> 0, 28);
    expect(parseBindingResponse(b, tid)).toEqual({ address: '192.0.2.1', port: 5060 });
  });
});

describe('numéros', () => {
  it('nettoie et formate', () => {
    expect(cleanNumber('06 12.34-56 78')).toBe('0612345678');
    expect(formatForDialing('06 12 34 56 78', 'e164')).toBe('+33612345678');
    expect(formatForDialing('0612345678', 'intl00')).toBe('0033612345678');
    expect(formatForDialing('+44 20 7946 0000', 'intl00')).toBe('00442079460000');
    expect(formatForDialing('3179', 'e164')).toBe('3179');
    expect(formatForDialing('*21#', 'e164')).toBe('*21#');
    expect(formatForDialing('0612345678', 'raw')).toBe('0612345678');
    expect(numberKey('+33612345678')).toBe(numberKey('06 12 34 56 78'));
    expect(prettyNumber('0612345678')).toBe('06 12 34 56 78');
    expect(toNational('+33612345678')).toBe('0612345678');
  });
});

it('masque les secrets dans les journaux', () => {
  expect(maskSecrets('Authorization: Digest response="abc", cnonce="def"')).not.toMatch(/abc|def/);
});

describe('sonneries', () => {
  it('valide le choix de sonnerie', async () => {
    const { DEFAULT_SETTINGS, sanitizeSettings, RINGTONE_IDS } = await import('../src/main/config');
    const { RINGTONES } = await import('../src/renderer/audio/ringtones');
    // Chaque sonnerie intégrée est acceptée par le processus principal, et inversement.
    expect(RINGTONES.map((r) => r.id).concat('custom').sort()).toEqual([...RINGTONE_IDS].sort());
    expect(sanitizeSettings(DEFAULT_SETTINGS, { ringtone: 'carillon' }).ringtone).toBe('carillon');
    expect(sanitizeSettings(DEFAULT_SETTINGS, { ringtone: '../../etc' }).ringtone).toBe('trille');
    // « custom » refusé tant qu'aucun fichier n'a été importé.
    expect(sanitizeSettings(DEFAULT_SETTINGS, { ringtone: 'custom' }).ringtone).toBe('trille');
    expect(sanitizeSettings({ ...DEFAULT_SETTINGS, customRingtoneName: 'a.mp3' }, { ringtone: 'custom' }).ringtone).toBe('custom');
    // Le nom du fichier ne peut pas être modifié depuis l'interface.
    expect(sanitizeSettings(DEFAULT_SETTINGS, { customRingtoneName: 'x' } as never).customRingtoneName).toBe('');
  });
});
