/* what the code allocates while walking: node tools/alloc.mjs (needs prof.html, an unminified build) */
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: 844, height: 390 } });
await p.goto('file:///home/user/melbourne/prof.html?low'); await p.waitForFunction(() => window.melbourne, null, { timeout: 120000 }); await p.evaluate(() => { melbourne.manual = true;  }); const c = await p.context().newCDPSession(p);
for (const [n, a] of [['CITY walk', [60, 30]], ['BOX HILL walk', ['Box Hill']]]) { await p.evaluate(a => { melbourne.go(...a); for (let i = 0; i < 30; i++) melbourne.step(.033); }, a);
  await p.evaluate(() => { }); await c.send('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  console.log('==', n, await p.evaluate(() => { const P = melbourne.player, x = P.x, z = P.z; melbourne.keys.u = 1; for (let i = 0; i < 300; i++) { melbourne.step(.033); if (i % 60 === 0) melbourne.renderer.render(melbourne.scene, melbourne.camera); } melbourne.keys.u = 0; return 'walked ' + Math.hypot(P.x - x, P.z - z).toFixed(0) + ' m, 300 steps'; }));
  const { profile } = await c.send('HeapProfiler.stopSampling'), S = {}; const go = (n, up) => { const k = n.callFrame.functionName + ':' + n.callFrame.lineNumber, s = n.selfSize / 1e6; if (s > .01) S[k + ' < ' + up.slice(0, 2).join(' < ')] = (S[k + ' < ' + up.slice(0, 2).join(' < ')] || 0) + s; for (const q of n.children) go(q, [k, ...up]); }; go(profile.head, []); console.log('objects MB', Object.values(S).reduce((a, b) => a + b, 0).toFixed(1)); console.log(Object.entries(S).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `  ${v.toFixed(1)} ${k}`).join('\n'));
}
await b.close();
