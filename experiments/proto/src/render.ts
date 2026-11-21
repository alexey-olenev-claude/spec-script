// YAML-сценарии -> Markdown для чтения.
// Запуск: node src/render.ts  (все spec/*.scenarios.yaml -> out/*.scenarios.md)

import { readdirSync, writeFileSync } from 'node:fs';
import { loadScenarios, compact, type Scenario } from './lib.ts';

const pad = '\n       ';
const givenText = (s: Scenario) => Object.entries(s.given).map(([t, d]) => compact(t, d)).join(pad);
const whenText = (s: Scenario) => `${compact(s.when.command, s.when.args)} by ${s.when.actor}`;
const thenText = (s: Scenario) =>
  'error' in s.then
    ? `error ${s.then.error}`
    : [
        ...Object.entries(s.then.states).map(([t, d]) => compact(t, d)),
        s.then.created && `создан ${compact(s.then.created.type, s.then.created.data)}`,
        ...s.then.events.map(e => (e.data ? compact(e.name, e.data) : e.name)),
      ].filter(Boolean).join(pad + '+ ');

for (const name of readdirSync('spec').filter(f => f.endsWith('.scenarios.yaml')).sort()) {
  const src = `spec/${name}`, dst = `out/${name.replace(/\.yaml$/, '.md')}`;
  const file = loadScenarios(src);
  const out: string[] = [`<!-- Сгенерировано из ${src}. Не редактировать. -->`, `# ${file.title}`];
  if (file.intro) out.push(file.intro.trim());

  for (const [key, sec] of Object.entries(file.sections)) {
    const items = file.scenarios.filter(s => s.section === key);
    if (!items.length) continue;
    out.push(`## ${sec.title}`);
    if (sec.text) out.push(sec.text.trim());
    for (const s of items) {
      out.push(`<a id="sc-${s.id.replace(/[^a-zA-Z0-9-]+/g, '-')}"></a>**${s.title}**` + (s.why ? ` — ${s.why}` : ''));   // якорь — для ссылок из out/model.md
      out.push(['```', `given: ${givenText(s)}`, `when:  ${whenText(s)}`, `then:  ${thenText(s)}`, '```'].join('\n'));
    }
  }
  writeFileSync(dst, out.join('\n\n') + '\n');
  console.log(`Записано: ${dst}`);
}
