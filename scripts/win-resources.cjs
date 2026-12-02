// Applique l'icône et les informations de version à l'exécutable Windows (sans Wine, via resedit).
const fs = require('fs');
const path = require('path');
const ResEdit = require('resedit');
const pkg = require('../package.json');

const exePath = path.join(__dirname, '..', 'release', 'win-unpacked', `${pkg.productName}.exe`);
const data = fs.readFileSync(exePath);
const exe = ResEdit.NtExecutable.from(data, { ignoreCert: true });
const res = ResEdit.NtExecutableResource.from(exe);

const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, '..', 'build', 'icon.ico')));
const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
const groupId = groups.length ? groups[0].id : 1;
const lang = groups.length ? groups[0].lang : 1033;
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groupId, lang, ico.icons.map((i) => i.data));

const [vi] = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
const [maj, min, patch] = pkg.version.split('.').map(Number);
const langs = vi.getAllLanguagesForStringValues();
const target = langs[0] ?? { lang: 1033, codepage: 1200 };
vi.setStringValues(target, {
  ProductName: pkg.productName,
  FileDescription: pkg.productName,
  CompanyName: pkg.author,
  LegalCopyright: pkg.build.copyright,
  OriginalFilename: `${pkg.productName}.exe`,
  InternalName: pkg.name,
  ProductVersion: pkg.version,
  FileVersion: pkg.version,
});
vi.setFileVersion(maj, min, patch, 0, target.lang);
vi.setProductVersion(maj, min, patch, 0, target.lang);
vi.outputToResourceEntries(res.entries);
res.outputResource(exe);
fs.writeFileSync(exePath, Buffer.from(exe.generate()));
console.log('Ressources Windows appliquées :', exePath);
