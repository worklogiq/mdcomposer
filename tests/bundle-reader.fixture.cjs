// A standalone consumer of trusted-release inventories. Only Node built-ins are needed.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
if (manifest.schemaVersion !== 1) throw new Error('Incompatible bundle');
const read = ({path: name, sha256}) => {
  if (/[\\:]/.test(name) || name.split('/').some(part => !part || part.startsWith('.'))) throw new Error('Unsafe path');
  let file = process.cwd();
  for (const part of name.split('/')) {
    file = path.join(file, part);
    if (fs.lstatSync(file).isSymbolicLink()) throw new Error('Unsafe link');
  }
  const bytes = fs.readFileSync(file);
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw new Error('Bad digest: ' + name);
  return bytes;
};
const pages = new Map(manifest.documents.map(doc => [doc.id, read(doc).toString('utf8')]));
for (const item of manifest.assets) {
  read(item);
  for (const variant of Object.values(item.variants)) read(variant);
}
if (!pages.has(manifest.entry)) throw new Error('No entry');
const article = manifest.documents.find(item => item.id === (process.argv[2] || manifest.entry));
const text = pages.get(article.id);
const body = article.toc ? text.slice(0, article.toc.start) + text.slice(article.toc.end) : text;
console.log(JSON.stringify({
  product: manifest.product, version: manifest.version,
  topics: manifest.navigation.map(node => manifest.documents.find(doc => doc.id === node.id).title),
  title: article.title, headings: article.headings, body,
  outline: article.toc ? text.slice(article.toc.start, article.toc.end) : null
}));
