// COMPARAISON avant / apres (2026-11-21, G61) : sessions de jeu (session-jeu.cjs) alternees entre plusieurs
// variantes, a configuration identique (graine 12345, ressources Moyenne, meme profil Edge, meme sonde), puis
// tableau par scenario. Avant chaque session : charge concurrente relevee (processeur et moteur 3D du GPU des autres
// processus) ; une session dont la fenetre a perdu le premier plan ou le focus est signalee et ecartee du tableau.
// Variables :
//   VARIANTS  liste « nom=url[|patch] » separee par des virgules (patch : voir PATCH de session-jeu.cjs), ex.
//             avant=http://localhost:4176/,apres=http://localhost:4177/
//   AREAS     tailles (defaut 20,32) ; REPS passages par variante et par taille (defaut 2) ; l'ordre des variantes
//             s'inverse d'un passage a l'autre ;
//   ONLY      scenarios (defaut village-defile,village-rotation,village-zoom,groupe-1er,camp ; groupe-1er comprend
//             groupe-retour et groupe-stable) ; NAME prefixe des fichiers (defaut cmp).
// Usage (depuis arrow-tactics/, chaque variante servie par `vite preview --outDir <build> --port <port>`) :
//   VARIANTS=avant=http://localhost:4176/,apres=http://localhost:4177/ node tests/perf/comparer.cjs
const { spawnSync, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const L = require('./lib.cjs');

const VARIANTS = (process.env.VARIANTS || '').split(',').filter(Boolean).map((v) => { const [name, rest] = v.split(/=(.*)/s); const [url, patch] = rest.split('|'); return { name, url, patch: patch || '' }; });
if (VARIANTS.length < 2) { console.error('VARIANTS : au moins deux variantes nom=url[|patch]'); process.exit(1); }
const AREAS = (process.env.AREAS || '20,32').split(',').map(Number);
const REPS = Number(process.env.REPS || 2);
const ONLY = process.env.ONLY || 'village-defile,village-rotation,village-zoom,groupe-1er,camp';
const NAME = process.env.NAME || 'cmp';

function load() {
  const ps = "$a = Get-Process | Select-Object Id, ProcessName, CPU; Start-Sleep 2; $b = Get-Process | Select-Object Id, ProcessName, CPU; $cpu = $b | ForEach-Object { $p = $_; $o = $a | Where-Object Id -eq $p.Id; if ($o -and $p.CPU -and $p.ProcessName -notmatch 'msedge|node|powershell|Idle') { [pscustomobject]@{ n = $p.ProcessName; v = [Math]::Round((($p.CPU - $o.CPU) / 2) * 100 / [Environment]::ProcessorCount, 1) } } } | Where-Object { $_.v -ge 1 } | Sort-Object v -Descending | Select-Object -First 5; $g = Get-Counter '\\GPU Engine(*engtype_3D)\\Utilization Percentage' -SampleInterval 1 -MaxSamples 2 -ErrorAction SilentlyContinue; $gpu = @{}; foreach ($s in $g) { foreach ($c in $s.CounterSamples) { if ($c.CookedValue -gt 0.5 -and $c.InstanceName -match 'pid_(\\d+)') { $n = (Get-Process -Id ([int]$Matches[1]) -ErrorAction SilentlyContinue).ProcessName; if ($n -and $n -notmatch 'msedge') { $gpu[$n] = [Math]::Round(($gpu[$n] + $c.CookedValue / 2), 1) } } } }; ($cpu | ForEach-Object { $_.n + ' ' + $_.v + '% CPU' }) + ($gpu.GetEnumerator() | ForEach-Object { $_.Key + ' ' + $_.Value + '% 3D' }) -join ' ; '";
  try { return execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }).trim() || 'aucune'; } catch { return 'non relevee'; }
}

const runs = [];
for (const area of AREAS) {
  for (let rep = 1; rep <= REPS; rep++) {
    const order = rep % 2 === 1 ? VARIANTS : [...VARIANTS].reverse();
    for (const v of order) {
      const tag = `${NAME}-a${area}-${v.name}-${rep}`;
      const charge = load();
      console.log(`\n=== ${tag} (charge concurrente : ${charge})`);
      const r = spawnSync(process.execPath, [path.join(__dirname, 'session-jeu.cjs')], { encoding: 'utf8', env: { ...process.env, BASE: v.url, AREA: String(area), TAG: tag, ONLY, PATCH: v.patch, GPU: '0' }, maxBuffer: 64 * 1024 * 1024 });
      process.stdout.write((r.stdout || '').split('\n').filter((l) => !l.includes('inventaire')).join('\n'));
      if (r.status !== 0) { console.log(`ECHEC de la session ${tag} : ${(r.stderr || '').slice(0, 400)}`); continue; }
      runs.push({ tag, area, variant: v.name, rep, charge, file: path.join(L.OUT, `${tag}.json`) });
    }
  }
}

// Tableau : par taille et scenario, mediane des passages valides de chaque variante.
const med = (xs) => { const s = xs.filter((x) => typeof x === 'number').sort((a, b) => a - b); return s.length ? +s[Math.floor((s.length - 1) / 2)].toFixed(2) : null; };
const table = {};
for (const run of runs) {
  const data = JSON.parse(fs.readFileSync(run.file, 'utf8'));
  for (const [scen, s] of Object.entries(data.scenarios)) {
    const fgOk = s.foreground && s.foreground.after === 'jeu' && s.foreground.focus;
    const key = `x${run.area} ${scen}`;
    table[key] = table[key] || {};
    const row = (table[key][run.variant] = table[key][run.variant] || { n: 0, ecartes: 0, fps: [], med: [], p95: [], max: [], sup50: [], cpu: [], scene: [], ombre: [], reperes: [], renderer: [], sim: [], appels: [], tri: [], programmes: [] });
    if (!fgOk) { row.ecartes++; continue; }
    row.n++;
    const sec = (k) => s.sections[k]?.cpu?.mean ?? 0;
    row.fps.push(s.fps); row.med.push(s.intervalMs.med); row.p95.push(s.intervalMs.p95); row.max.push(s.intervalMs.max); row.sup50.push(s.over['50ms']);
    row.cpu.push(s.cpuFrameMs.mean); row.scene.push(sec('gl.scene')); row.ombre.push(sec('gl.shadow')); row.reperes.push(sec('gl.overlay')); row.renderer.push(sec('renderer')); row.sim.push(sec('sim'));
    row.appels.push(s.drawCalls.med); row.tri.push(s.trianglesK.med); row.programmes.push(s.memory.programs - (data.programsAtStart ?? s.memory.programs));
  }
}
console.log('\n--- Medianes des passages valides (images/s ; intervalle median, p95, max en ms ; images > 50 ms ; CPU moyen par image et par passe en ms, sans double compte ; appels de dessin ; milliers de triangles ; programmes compiles pendant la partie)');
for (const [key, byVariant] of Object.entries(table)) {
  console.log(`\n${key}`);
  for (const v of VARIANTS) {
    const r = byVariant[v.name];
    if (!r) continue;
    console.log(`  ${v.name.padEnd(22)} n=${r.n}${r.ecartes ? ` (ecartes ${r.ecartes})` : ''} | ${med(r.fps)} img/s | ${med(r.med)} / ${med(r.p95)} / ${med(r.max)} ms | >50 ms ${med(r.sup50)} | CPU ${med(r.cpu)} (scene ${med(r.scene)}, ombre ${med(r.ombre)}, reperes ${med(r.reperes)}, Renderer ${med(r.renderer)}, sim ${med(r.sim)}) | appels ${med(r.appels)} | tri ${med(r.tri)}k | programmes +${med(r.programmes)}`);
  }
}
const file = L.save(`${NAME}-tableau`, { variants: VARIANTS, runs: runs.map(({ file, ...r }) => r), table });
console.log(`\nTableau : ${file}`);
