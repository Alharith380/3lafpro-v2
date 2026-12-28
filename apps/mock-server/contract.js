// يقرأ ENDPOINTS.md: الأدوار، الحقول المطلوبة، مفاتيح data، وأكواد الأخطاء
const fs = require('fs');
function keys(text) { // مفاتيح المستوى الأول من أول { }
  const s = text.replace(/\/\*.*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/"(\w+)"\s*:/g, '$1:').replace(/"[^"]*"/g, '0');
  let depth = 0, part = '', out = [];
  for (const ch of s.slice(s.indexOf('{') + 1)) {
    if ('{['.includes(ch)) depth++;
    if ('}]'.includes(ch) && depth-- === 0) break;
    if (ch === ',' && !depth) { out.push(part); part = ''; } else part += ch;
  }
  return [...out, part].map(p => p.trim().match(/^(\w+)(\?)?/)).filter(Boolean).map(m => ({ k: m[1], optional: !!m[2] }));
}
const ALL = ['FARMER', 'TRADER', 'MILL', 'MILK_TRADER', 'INVESTOR', 'ADMIN'], MEMBER = ALL.slice(0, 4);
function roles(c) {
  if (c.startsWith('PUBLIC')) return null;
  if (c.startsWith('ADMIN')) return ['ADMIN'];
  if (c.startsWith('INVESTOR')) return ['INVESTOR'];
  if (c.startsWith('FARMER')) return ['FARMER'];
  if (c.includes('MILK_TRADER')) return MEMBER.slice(0, 3);
  if (c.includes('غير الإدارة')) return ALL.slice(0, 5);
  if (/^(MEMBER|المشتري|البائع|طرف|المالك)/.test(c)) return MEMBER;
  return ALL;
}
module.exports = (file) => {
  const md = fs.readFileSync(file, 'utf8'), routes = {}, errors = {}, messages = {}, schemas = {};
  for (const block of md.split('## 3.')[1].split('## 4.')[0].split('\n\n')) {
    const m = block.match(/\/\/ (\w+)[^\n]*\n\{[\s\S]*/);
    if (m) schemas[m[1]] = keys(m[0].slice(m[0].indexOf('\n'))).map(x => x.k);
  }
  for (const line of md.split('\n')) {
    const c = line.split(/(?<!\\)\|/).map(s => s.trim().replace(/\\\|/g, '|'));
    if (/^`[A-Z_]+`/.test(c[1] ?? '') && /^\d{3}$/.test(c[2])) for (const [, code] of c[1].matchAll(/`(\w+)`/g)) { errors[code] = +c[2]; messages[code] = c[3].replace(/\s*\(.*$/, ''); }
    if (!/^(GET|POST|PUT|PATCH|DELETE)(\/[A-Z]+)*$/.test(c[1] ?? '')) continue;
    const admin = /^B[12]$/.test(c[4]), req = admin ? c[5] : c[4], res = admin ? c[5] : c[5];
    const literal = res?.match(/`(?:201 )?(\[ ?)?(\{[^`]*\})/), named = res?.match(/^`(?:201 )?(\w+)`/);
    for (const [, raw] of c[2].matchAll(/`([^`]+)`/g)) {
      const opt = raw.match(/\[(.+)\]/)?.[1], base = raw.replace(/\[.+\]/, '');
      for (const m of c[1].split('/')) {
        const paths = !opt ? [base] : m === 'PATCH' ? [base + opt] : m === 'POST' ? [base] : [base, base + opt];
        for (const p of paths) routes[`${m} ${p}`] = {
          roles: roles(c[3]),
          required: (m === 'POST' || m === 'PUT' || p.endsWith('/status')) && req?.includes('{') ? keys(req).filter(x => !x.optional).map(x => x.k) : [],
          data: admin ? [] : literal ? keys(literal[2]).filter(x => !x.optional).map(x => x.k) : schemas[named?.[1]] ?? [],
        };
      }
    }
  }
  const settings = JSON.parse(md.split('PlatformSettings`**')[1].split('```jsonc')[1].split('```')[0].replace(/\/\/.*$/gm, ''));
  return { routes, errors, messages, settings };
};
if (require.main === module) fs.writeFileSync('src/spec.json', JSON.stringify(module.exports(process.argv[2])));
