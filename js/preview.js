// preview.js – 3D-Bühne (three.js): das fertige Haus bei Tag und mit Licht, geöffnet oder als Druckplatten.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { anzeige } from './params.js';

const BETT = 256;

/** Fensterlicht trifft nur Flächen, die nach unten zeigen (Dachüberstände); Dächer und leuchtende Wände bleiben sonst frei davon. */
function nurVonUnten(m, k, scheiben = false) {
  m.onBeforeCompile = (s) => {
    // Dünne Scheiben schlucken bei Tag Licht nach innen und sehen etwas dunkler aus als die Wand (Alphakanal des Leuchtbilds)
    if (scheiben) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n diffuseColor.rgb *= texture2D( emissiveMap, vEmissiveMapUv ).a;');
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', `getPointLightInfo( pointLight, geometryPosition, directLight ); directLight.color *= smoothstep( 0.0, -0.5, dot( normal, normalize( ( viewMatrix * vec4( 0.0, 0.0, 1.0, 0.0 ) ).xyz ) ) ) * ${k};`));
  };
  m.customProgramCacheKey = () => `unten${k}${scheiben}`; return m;
}

export class Buehne {
  constructor(el) {
    this.el = el;
    this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.r.setClearColor(0x000000, 0);
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFSoftShadowMap; this.r.shadowMap.autoUpdate = false;
    el.appendChild(this.r.domElement);
    this.szene = new THREE.Scene();
    this.kam = new THREE.PerspectiveCamera(26, 1, 1, 6000); this.kam.up.set(0, 0, 1);
    this.steuer = new OrbitControls(this.kam, this.r.domElement);
    this.steuer.enableDamping = true; this.steuer.dampingFactor = 0.12; this.steuer.maxPolarAngle = Math.PI * 0.56;
    this.steuer.addEventListener('change', () => this.zeichne());
    this.himmel = new THREE.HemisphereLight(0xffffff, 0xcfd3d6, 1.05); this.szene.add(this.himmel);
    this.sonne = new THREE.DirectionalLight(0xfff4e2, 2.2); this.sonne.castShadow = true; this.sonne.shadow.mapSize.set(2048, 2048); this.sonne.shadow.bias = -0.0007; this.szene.add(this.sonne, this.sonne.target);
    this.fuell = new THREE.DirectionalLight(0xdfe9ff, 0.55); this.fuell.position.set(260, 200, 160); this.szene.add(this.fuell);
    this.gruppe = new THREE.Group(); this.szene.add(this.gruppe);
    this.lampen = new THREE.Group(); this.szene.add(this.lampen);
    this.stoffe = new Map(); this.geos = []; this.texturen = [];
    this.licht = false; this.offen = false; this.sicht = null; this.erg = null;
    this.boden = new THREE.Mesh(new THREE.CircleGeometry(900, 64), new THREE.ShadowMaterial({ opacity: 0.2 })); this.boden.receiveShadow = true; this.szene.add(this.boden);
    this.nachtboden = new THREE.Mesh(new THREE.CircleGeometry(900, 64), new THREE.MeshStandardMaterial({ color: 0x3a332e, roughness: 0.95 })); this.nachtboden.visible = false; this.szene.add(this.nachtboden);
    new ResizeObserver(() => this.groesse()).observe(el);
    this.groesse();
    const lauf = () => { if (!this.halt) { if (this.steuer.update()) this.zeichne(); } requestAnimationFrame(lauf); };
    requestAnimationFrame(lauf);
  }

  groesse() {
    const w = this.el.clientWidth || 300, h = this.el.clientHeight || 300;
    this.r.setSize(w, h, false); if (this.komp) { this.komp.setPixelRatio(this.r.getPixelRatio()); this.komp.setSize(w, h); }
    this.kam.aspect = w / h; this.kam.updateProjectionMatrix();
    if (this.sicht) this.einpassen(true);
    this.zeichne();
  }
  /** Die Sonne steht immer schräg hinter dem Betrachter – so wirkt es, als drehe man das Haus, und jede Seite hat Licht. */
  sonneNach() {
    const K = this.kasten; if (!K) return; const d = this.kam.position, t = this.steuer.target, w = Math.atan2(d.y - t.y, d.x - t.x);
    if (this.sonneW != null && Math.abs(Math.atan2(Math.sin(w - this.sonneW), Math.cos(w - this.sonneW))) < 0.03) return;
    this.sonneW = w; const gr = Math.max(K.w, K.t, K.h), a = w + 0.62; this.sonne.position.set(K.c[0] + Math.cos(a) * gr * 1.4, K.c[1] + Math.sin(a) * gr * 1.4, K.c[2] + gr * 1.25); this.fuell.position.set(K.c[0] + Math.cos(w - 1.05) * 300, K.c[1] + Math.sin(w - 1.05) * 300, 130); this.r.shadowMap.needsUpdate = true;
  }
  zeichne() {
    if (this.halt) return; this.sonneNach();
    if (this.licht && this.sicht !== 'platte') {
      if (!this.komp) {
        this.komp = new EffectComposer(this.r); this.komp.setPixelRatio(this.r.getPixelRatio());
        this.komp.addPass(new RenderPass(this.szene, this.kam)); this.schein = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.55, 0.62); this.komp.addPass(this.schein); this.komp.addPass(new OutputPass());
        this.komp.setSize(this.el.clientWidth || 300, this.el.clientHeight || 300);
      }
      this.komp.render();
    } else this.r.render(this.szene, this.kam);
  }

  leeren() { if (this.blink) { this.szene.remove(this.blink); this.blink = null; } this.gruppe.clear(); this.lampen.clear(); for (const g of this.geos) g.dispose(); for (const t of this.texturen) t.dispose(); this.geos = []; this.texturen = []; this.leucht = []; this.wandbilder = null; }
  /** Farbe als Kunststoff. dach = true: Das Fensterlicht trifft nur Flächen, die nach unten zeigen (Dachüberstände). */
  stoff(hex, dach = false) {
    const f = anzeige(hex), id = f + (dach ? 'd' : '');
    if (!this.stoffe.has(id)) {
      const m = new THREE.MeshStandardMaterial({ color: f, roughness: 0.82, metalness: 0, flatShading: true });
      if (dach) nurVonUnten(m, '0.6');
      this.stoffe.set(id, m);
    }
    return this.stoffe.get(id);
  }
  /** Schnee auf dem Dach ist weißer Kunststoff: Von innen beleuchtet schimmert er schwach durch (geschätzt, nicht gemessen). */
  schnee(hex) { const m = new THREE.MeshStandardMaterial({ color: anzeige(hex), roughness: 0.82, flatShading: true, emissive: 0xffb45e, emissiveIntensity: 0 }); m.userData.tag = m.color.clone(); m.userData.glimm = 0.06; nurVonUnten(m, '0.6'); this.leucht.push(m); return m; }
  /** Ring auf dem Rasen um das Nebengebäude, das gerade bearbeitet wird: Ecken innen und außen, null nimmt ihn weg. Hinter anderen Häusern scheint er durch. */
  markiere(ringe) {
    const neu = ringe ? ringe.flat(2).map((v) => v.toFixed(1)).join() : ''; if ((this.markeS || '') === neu) return; this.markeS = neu; if (this.marke) { this.szene.remove(this.marke); this.marke.children[0].geometry.dispose(); this.marke = null; }
    if (ringe) {
      const [I, A] = ringe, P = [], n = I.length, g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) { const j = (i + 1) % n; P.push(...I[i], ...A[i], ...A[j], ...I[i], ...A[j], ...I[j]); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      this.markeStoffe ||= [{}, { transparent: true, opacity: 0.3, depthTest: false, depthWrite: false }].map((o) => new THREE.MeshBasicMaterial({ color: this.licht ? 0x6f8cff : 0x1238b8, side: THREE.DoubleSide, toneMapped: false, ...o }));
      this.marke = new THREE.Group(); this.markeStoffe.forEach((m, i) => { const o = new THREE.Mesh(g, m); o.renderOrder = 5 * i; this.marke.add(o); }); this.marke.visible = this.sicht !== 'platte'; this.szene.add(this.marke);
    }
    this.zeichne();
  }
  /** Ein Gebäude kurz aufleuchten lassen, damit man sieht, welches jetzt dran ist (Nummer wie bei tippen). */
  blinke(nr, dauer = 900) {
    if (this.sicht !== 'haus') return; const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0x3f6bff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false }), ab = performance.now();
    for (const q of this.gruppe.children) if (q.isMesh && q.userData.bau === nr) { const k = new THREE.Mesh(q.geometry, m); k.matrixAutoUpdate = false; k.matrix.copy(q.matrix); g.add(k); } if (this.blink) this.szene.remove(this.blink); this.blink = g; this.szene.add(g);
    const takt = () => { if (this.blink !== g) { m.dispose(); return; } const t = (performance.now() - ab) / dauer; if (t >= 1) { this.szene.remove(g); this.blink = null; m.dispose(); this.zeichne(); return; } m.opacity = 0.6 * (1 - t); this.zeichne(); requestAnimationFrame(takt); }; takt();
  }
  /** Meldet das Gebäude, das man in der Ansicht antippt: 0 = Haupthaus, sonst seine Nummer. Ziehen dreht nur die Ansicht. */
  tippen(fn) {
    const el = this.r.domElement; let t = null;
    el.addEventListener('pointerdown', (e) => { t = !t && e.isPrimary && this.sicht === 'haus' ? { x: e.clientX, y: e.clientY, id: e.pointerId, ab: performance.now() } : null; });
    el.addEventListener('pointercancel', () => { t = null; });
    el.addEventListener('pointerup', (e) => {
      const q = t; t = null; if (!q || q.id !== e.pointerId || Math.hypot(e.clientX - q.x, e.clientY - q.y) > 7 || performance.now() - q.ab > 700) return;
      const r = el.getBoundingClientRect(), s = new THREE.Raycaster(); s.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.kam);
      const h = s.intersectObjects(this.gruppe.children, false)[0]; if (h && h.object.userData.bau != null) fn(h.object.userData.bau);
    });
  }
  geo(t) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(t.positions, 3));
    // Der Schattenwurf braucht Normalen im Netz; gezeichnet wird mit den Flächennormalen (flatShading)
    const n = new Int8Array(t.positions.length); for (let i = 2; i < n.length; i += 3) n[i] = 127; g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
    if (t.uv) g.setAttribute('uv', new THREE.BufferAttribute(t.uv, 2)); if (t.indices) g.setIndex(new THREE.BufferAttribute(t.indices, 1));
    this.geos.push(g); return g;
  }
  leuchtstoff(b, hex) {
    const t = new THREE.DataTexture(b.data, b.w, b.h, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; this.texturen.push(t);
    const m = new THREE.MeshStandardMaterial({ color: anzeige(hex), roughness: 0.82, flatShading: true, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0 }); m.userData.tag = m.color.clone(); nurVonUnten(m, '0.3', true); this.leucht.push(m); return m;
  }
  /** Wand im Modellbau: Farbe des Filaments mit den Fugen aus dem Wandbild. */
  wandstoff(b, hex) {
    this.wandbilder ||= new Map(); let t = this.wandbilder.get(b); if (!t) { t = new THREE.DataTexture(b.data, b.w, b.h, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; this.texturen.push(t); this.wandbilder.set(b, t); }
    return nurVonUnten(new THREE.MeshStandardMaterial({ color: anzeige(hex), roughness: 0.82, metalness: 0, flatShading: true, map: t }), '0.6');
  }
  /** Fensterscheibe im Modellbau: glatt, bei Licht leuchtet sie warm. */
  glas(hex) { const m = new THREE.MeshStandardMaterial({ color: anzeige(hex), roughness: 0.18, metalness: 0.05, flatShading: true, emissive: 0xffb050, emissiveIntensity: 0 }); m.userData.tag = m.color.clone(); m.userData.glimm = 0.95; nurVonUnten(m, '0.3'); this.leucht.push(m); return m; }
  netz(g, stoff, M) { const m = new THREE.Mesh(g, stoff); if (M) { m.matrixAutoUpdate = false; m.matrix.fromArray(M); m.matrixWorldNeedsUpdate = true; } m.castShadow = true; m.receiveShadow = true; return m; }

  /** art: 'haus' oder 'platte'. */
  zeige(erg, art, halten = false) {
    this.leeren(); this.erg = erg; const F = Object.fromEntries(erg.filamente.map((f) => [f.id, f.color])), alt = this.sicht; this.dachteile = [];
    if (art === 'platte') {
      const n = erg.platten.length, sp = Math.ceil(Math.sqrt(n)), ab = BETT + 26, geo = {};
      erg.platten.forEach((pl, i) => {
        const X = (i % sp) * ab, Y = -Math.floor(i / sp) * ab, bg = new THREE.BoxGeometry(BETT, BETT, 3); this.geos.push(bg);
        const bett = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: 0x5f6a73, roughness: 1 })); bett.position.set(X + BETT / 2, Y + BETT / 2, -1.55); bett.receiveShadow = true; this.gruppe.add(bett);
        for (const it of pl.items) for (const id of it.teile) { const t = erg.teile.find((q) => q.id === id), m = this.netz((geo[id] ||= this.geo(t)), this.stoff(F[t.farbe])); m.position.set(X + it.x, Y + it.y, 0); m.rotation.z = it.dreh ? Math.PI / 2 : 0; this.gruppe.add(m); }
      });
      const w = sp * ab - 26, h = Math.ceil(n / sp) * ab - 26; this.kasten = { c: [w / 2, BETT - h / 2, 0], w, h: 40, t: h, z0: 0 };
    } else {
      const scheibe = {}; for (const t of erg.teile) {
        const M = t.lage, ab = this.gruppe.children.length, nr = /-n(\d+)$/.exec(t.id), gehoert = nr ? +nr[1] : /^(haus|dach|front|fenster|balkon|vordach|carport|scheibe|tuer|tor|laden|gitter)/.test(t.id) ? 0 : null, fertig = () => { for (const m of this.gruppe.children.slice(ab)) m.userData.bau = gehoert; };
        if (t.waende) { const X = t.matrix; t.waende.forEach((w, i) => { if (w.positions.length) this.gruppe.add(this.netz(this.geo(w), t.farbig ? this.wandstoff((t.bilder || erg.teile.find((q) => q.id === t.bildVon).bilder)[i], F[t.farbe]) : this.leuchtstoff(t.bilder[i], F[t.farbe]), X)); }); this.gruppe.add(this.netz(this.geo({ positions: t.positionsHaus, indices: t.rest }), this.stoff(F[t.farbe]), X)); fertig(); continue; }
        if (t.bild) { const g = this.geo({ positions: t.positions, indices: t.indices, uv: t.uv }); const m = this.netz(g, this.leuchtstoff(t.bild, F[t.farbe]), M); this.gruppe.add(m); this.dachteile.push([m, M]); fertig(); continue; }
        const m = this.netz(this.geo(t), t.gruppe === 'schnee' && !t.dunkel ? this.schnee(F[t.farbe]) : t.gruppe === 'glas' ? (scheibe[t.farbe] ||= this.glas(F[t.farbe])) : this.stoff(F[t.farbe], t.id.startsWith('dach') || t.gruppe === 'einsatz'), M); this.gruppe.add(m); fertig(); if (/^dach(-schnee)?(-n\d+)?$/.test(t.id) || (erg.modell && /^(front|fenster)/.test(t.id))) this.dachteile.push([m, M]);
      }
      const q = erg.platte, z0 = erg.unten; this.kasten = { c: [(q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, (z0 + erg.oben) / 2], w: q.x1 - q.x0, t: q.y1 - q.y0, h: erg.oben - z0, z0, P: erg.umriss };
      // Schein der Fenster auf Garten und Dachunterseiten
      for (const l of erg.lampen) { const p = new THREE.PointLight(0xffa552, 0, 130, 1.25); p.position.set(l.x, l.y, l.z); p.userData.i = l.i; this.lampen.add(p); }
      const k = new THREE.PointLight(0xffb060, 0, 260, 1.0); k.userData.i = 1.2; k.position.set(0, 0, 24); this.lampen.add(k);
      if (erg.kerzen.length) this.gruppe.add(...erg.kerzen.map((q) => this.kerze(...q)));
    }
    this.sicht = art; if (this.marke) this.marke.visible = art !== 'platte'; const K = this.kasten, gr = Math.max(K.w, K.t, K.h);
    for (const b of [this.boden, this.nachtboden]) b.position.set(K.c[0], K.c[1], K.z0 - (art === 'platte' ? 3.1 : 0.02));
    this.sonne.target.position.set(...K.c); this.sonneW = null; const s = this.sonne.shadow.camera; s.left = s.bottom = -gr; s.right = s.top = gr; s.near = 1; s.far = gr * 5; s.updateProjectionMatrix();
    this.oeffne(this.offen, false); this.schalte(this.licht, false);
    this.r.shadowMap.needsUpdate = true;
    const q = this.kastenAlt; if (!halten || alt !== art) this.einpassen(false); else if (q && Math.abs(K.h - q.h) + Math.abs(K.w - q.w) + Math.abs(K.t - q.t) > 6) this.einpassen(true);
    this.kastenAlt = K; this.zeichne();
  }
  kerze(x, y, z, hoch = 1) {
    const o = new THREE.Group(), a = new THREE.CylinderGeometry(19, 19, 17, 40), b = new THREE.SphereGeometry(4.2, 18, 14); this.geos.push(a, b); a.rotateX(Math.PI / 2); b.scale(1, 1, 2.1);
    const k = new THREE.Mesh(a, new THREE.MeshStandardMaterial({ color: 0xfaf7ef, roughness: 0.6 })); k.position.set(x, y, z + 8.5 * hoch); k.scale.z = hoch; this.flamme ||= new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffb347, emissiveIntensity: 0.15 });
    const f = new THREE.Mesh(b, this.flamme); f.position.set(x, y, z + 24 * hoch); f.scale.setScalar(hoch); o.add(k, f); return o;
  }

  /** Licht an oder aus. */
  schalte(an, malen = true) {
    this.licht = an; const nacht = an && this.sicht !== 'platte';
    this.szene.background = nacht ? new THREE.Color(0x0d1119) : null; this.szene.fog = nacht ? new THREE.Fog(0x0d1119, this.kasten.w * 4.2, this.kasten.w * 7) : null; this.himmel.intensity = nacht ? 0.3 : 1.05; this.himmel.color.set(nacht ? 0x8fa6d8 : 0xffffff); this.sonne.intensity = nacht ? 0.34 : 2.9; this.sonne.color.set(nacht ? 0x9db4ff : 0xfff4e2); this.fuell.intensity = nacht ? 0.07 : 1.0;
    this.boden.visible = !nacht; this.nachtboden.visible = nacht; for (const m of this.markeStoffe || []) m.color.set(nacht ? 0x6f8cff : 0x1238b8);
    for (const m of this.leucht) { m.emissiveIntensity = nacht ? m.userData.glimm ?? 1.0 : 0; m.color.copy(m.userData.tag).multiplyScalar(nacht ? 0.32 : 1); } // nachts zählt das Leuchten, nicht das Mondlicht
    for (const l of this.lampen.children) l.intensity = nacht ? l.userData.i * 46 : 0;
    if (this.flamme) this.flamme.emissiveIntensity = nacht ? 3 : 0.15;
    if (malen) this.zeichne();
  }
  /** Dach abheben, um das Teelicht zu sehen. */
  oeffne(auf, malen = true) {
    this.offen = auf; const hub = auf && this.kasten ? this.kasten.h * 0.42 : 0;
    for (const [m, M] of this.dachteile || []) { m.matrix.fromArray(M); m.matrix.elements[14] += hub; m.matrixWorldNeedsUpdate = true; }
    if (malen) { this.r.shadowMap.needsUpdate = true; this.einpassen(true); }
  }

  /** Kamera so stellen, dass alles zu sehen ist. */
  einpassen(richtungHalten = false) {
    const k0 = this.kasten; if (!k0) return; const hub = this.offen && this.sicht === 'haus' ? k0.h * 0.42 : 0, k = { ...k0, c: [k0.c[0], k0.c[1], k0.c[2] + hub / 2], h: k0.h + hub };
    const v = (this.kam.fov * Math.PI) / 360, a = this.kam.aspect, dir = new THREE.Vector3();
    if (richtungHalten) dir.copy(this.kam.position).sub(this.steuer.target).normalize(); else if (this.sicht === 'platte') dir.set(0, -0.62, 1).normalize(); else dir.set(-0.62, -1, 0.46).normalize();
    const hoehe = this.el.clientHeight || 400, frei = hoehe < 460 ? 0.82 : 0.86, rechts = new THREE.Vector3(-dir.y, dir.x, 0).normalize(), hoch = new THREE.Vector3().crossVectors(dir, rechts), tv = Math.tan(v), P = []; let d = 10;
    if (k0.P && this.sicht === 'haus') { for (const [x, y, z] of k0.P) { P.push(new THREE.Vector3(x, y, z)); if (hub && z > 4) P.push(new THREE.Vector3(x, y, z + hub)); } } else for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) P.push(new THREE.Vector3(k.c[0] + x * k.w, k.c[1] + y * k.t, k.c[2] + z * k.h));
    // Ausschnitt eng um das Modell: Abstand und Mitte abwechselnd nachstellen, bis alle Punkte in das freie Feld passen
    const z = new THREE.Vector3(...k.c), q = new THREE.Vector3(), mitte = hoehe < 460 ? -0.07 : -0.035;
    for (let r = 0; r < 6; r++) {
      d = 10; for (const p of P) { q.copy(p).sub(z); const t = q.dot(dir); d = Math.max(d, t + Math.abs(q.dot(rechts)) / (tv * a * 0.93), t + Math.abs(q.dot(hoch)) / (tv * frei)); }
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of P) { q.copy(p).sub(z); const t = d - q.dot(dir), x = q.dot(rechts) / t, y = q.dot(hoch) / t; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      z.addScaledVector(rechts, ((x0 + x1) / 2) * d).addScaledVector(hoch, ((y0 + y1) / 2) * d);
    }
    this.steuer.target.copy(z).addScaledVector(hoch, -d * tv * mitte);
    this.kam.position.copy(this.steuer.target).addScaledVector(dir, d); this.kam.near = Math.max(1, d / 50); this.kam.far = d * 12; this.kam.updateProjectionMatrix(); this.steuer.update(); this.zeichne();
  }

  /** Vorschaubild als PNG. */
  async bild(s = 512, stand = null) {
    const merke = this.kam.position.clone(), z = this.steuer.target.clone(), a = this.kam.aspect, pr = this.r.getPixelRatio(), w = this.el.clientWidth || 300, h = this.el.clientHeight || 300, l = this.licht;
    const marke = this.marke && this.marke.visible; if (marke) this.marke.visible = false;
    this.r.setPixelRatio(1); this.r.setSize(s, s, false); if (this.komp) { this.komp.setPixelRatio(1); this.komp.setSize(s, s); } this.kam.aspect = 1; this.kam.updateProjectionMatrix();
    if (stand && stand.licht != null) this.schalte(stand.licht, false); this.einpassen(!!(stand && stand.halten)); this.zeichne();
    const cv = document.createElement('canvas'); cv.width = cv.height = s; cv.getContext('2d').drawImage(this.r.domElement, 0, 0, s, s); const b = await new Promise((ok) => cv.toBlob(ok, 'image/png'));
    this.r.setPixelRatio(pr); this.r.setSize(w, h, false); if (this.komp) { this.komp.setPixelRatio(pr); this.komp.setSize(w, h); } this.kam.aspect = a; this.steuer.target.copy(z); this.kam.position.copy(merke); this.kam.updateProjectionMatrix(); this.schalte(l, false); this.steuer.update(); if (marke) this.marke.visible = true; this.zeichne();
    return new Uint8Array(await b.arrayBuffer());
  }
}
