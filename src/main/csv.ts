// Import / export CSV des contacts (compatible Excel FR : séparateur « ; »).
import type { Contact, ContactInput } from '../shared/types';

const COLS = ['Nom', 'Société', 'Téléphone', 'Téléphone 2', 'E-mail', 'Notes', 'Favori'];

function esc(v: string): string {
  // Neutralise les formules (injection CSV) et échappe les guillemets.
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s) && !/^\+?\d[\d\s.]*$/.test(s)) s = "'" + s;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function contactsToCsv(list: Contact[]): string {
  const lines = [COLS.join(';')];
  for (const c of list) lines.push([c.name, c.company, c.phone, c.phone2, c.email, c.notes, c.favorite ? 'oui' : ''].map(esc).join(';'));
  return lines.join('\r\n') + '\r\n';
}

export function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      row.push(cur);
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur);
      cur = '';
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else cur += ch;
  }
  row.push(cur);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

export function csvToContacts(text: string): ContactInput[] {
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const find = (...names: string[]) => header.findIndex((h) => names.some((n) => h === n || h.includes(n)));
  const hasHeader = find('nom', 'name', 'téléphone', 'phone') >= 0;
  const idx = hasHeader
    ? {
        name: find('nom', 'name'),
        company: find('société', 'societe', 'company', 'entreprise'),
        phone: find('téléphone', 'telephone', 'phone', 'mobile', 'tel'),
        phone2: find('téléphone 2', 'phone 2', 'phone2', 'fixe'),
        email: find('e-mail', 'email', 'mail'),
        notes: find('notes', 'note'),
        favorite: find('favori', 'favorite'),
      }
    : { name: 0, company: 1, phone: 2, phone2: 3, email: 4, notes: 5, favorite: 6 };
  if (idx.phone2 === idx.phone) idx.phone2 = -1;
  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim().replace(/^'/, '') : '');
  return rows.slice(hasHeader ? 1 : 0).map((r) => ({
    name: get(r, idx.name),
    company: get(r, idx.company),
    phone: get(r, idx.phone),
    phone2: get(r, idx.phone2),
    email: get(r, idx.email),
    notes: get(r, idx.notes),
    favorite: /^(oui|yes|1|true|x)$/i.test(get(r, idx.favorite)),
  }));
}
