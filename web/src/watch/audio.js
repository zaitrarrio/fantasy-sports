// All sound is synthesised: crowd, strikes, whistle, horns and wind.
let C, master, crowdG, crowdF, windG, noise; export let muted = false;
export function startAudio() {
  if (C) { C.resume?.(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; C = new A(); master = C.createGain(); master.gain.value = muted ? 0 : .8; const lim = C.createDynamicsCompressor(); master.connect(lim); lim.connect(C.destination);
  noise = C.createBuffer(1, C.sampleRate * 4, C.sampleRate); const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = b * .96 + (Math.random() * 2 - 1) * .2; d[i] = b; }
  const loop = (type, f, q, g) => { const s = C.createBufferSource(); s.buffer = noise; s.loop = true; const w = C.createBiquadFilter(); w.type = type; w.frequency.value = f; w.Q.value = q; const v = C.createGain(); v.gain.value = g; s.connect(w); w.connect(v); v.connect(master); s.start(0, Math.random() * 3); return [v, w]; };
  [crowdG, crowdF] = loop('bandpass', 620, .7, .22); loop('bandpass', 1150, 1.4, .06); [windG] = loop('lowpass', 210, .4, .12);
}
export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : .8, C.currentTime, .05); }
export function suspend(x) { if (C) x ? C.suspend() : C.resume(); }
export function crowd(x) { if (!C) return; crowdG.gain.setTargetAtTime(.14 + x * .85, C.currentTime, .25); crowdF.frequency.setTargetAtTime(520 + x * 520, C.currentTime, .3); }
const env = (v, a, d, t = C.currentTime) => { const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(master); return g; };
const osc = (type, f0, f1, v, a, d, t = C.currentTime) => { const o = C.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + a + d); o.connect(env(v, a, d, t)); o.start(t); o.stop(t + a + d + .05); };
const burst = (f, q, v, a, d, t = C.currentTime) => { const s = C.createBufferSource(); s.buffer = noise; const w = C.createBiquadFilter(); w.type = 'bandpass'; w.frequency.value = f; w.Q.value = q; s.connect(w); w.connect(env(v, a, d, t)); s.start(t, Math.random() * 2); s.stop(t + a + d + .05); };
export const sfx = {
  kick(p) { if (!C) return; osc('sine', 150 + p * 60, 45, .35 + p * .5, .002, .11); burst(1400, .8, .3 + p * .5, .001, .05); },
  whistle(n) { if (!C) return; for (let i = 0; i < n; i++) { const t = C.currentTime + i * .32, l = i === n - 1 ? .45 : .14; osc('square', 2350, 2300, .035, .01, l, t); osc('sine', 2480, 2420, .06, .01, l, t); } },
  post() { if (!C) return; for (const f of [520, 1130, 1870]) osc('sine', f, f * .99, .22, .001, .9); },
  cheer(v) { if (!C) return; burst(760, .5, v, .18, 2.8); burst(1300, .7, v * .5, .3, 2.2); },
  groan() { if (!C) return; burst(330, 1.2, .8, .15, 1.1); },
  horn() { if (!C) return; [98, 147, 196, 247].forEach((f, i) => { osc('sawtooth', f, f * .995, .07, .08, 1.7, C.currentTime + i * .09); }); },
  surge() { if (!C) return; osc('sawtooth', 70, 420, .16, .5, .7); burst(2400, 1, .5, .5, .8); },
  dragon() { if (!C) return; osc('sawtooth', 120, 38, .2, .15, 1.8); burst(240, 1.5, 1, .2, 1.7); },
  net() { if (!C) return; burst(3200, .8, .6, .005, .28); }, drum() { if (!C) return; osc('sine', 95, 42, .22, .003, .28); },
};
