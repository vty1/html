import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";

const $ = (s) => document.querySelector(s);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------- Radio (YouTube) ----------
const CANCIONES = [
  { id: "BOjuL8WxnE0", nombre: "La Colegiala — Rodolfo Aicardi" },
  { id: "vOUCwNFsbuk", nombre: "La Cumbia de Diciembre — Rodolfo Aicardi" },
  { id: "4mZTyJvczeI", nombre: "Grito Vagabundo — Guillermo Buitrago" },
  { id: "CMSzwmlkOyc", nombre: "Cantares de Navidad — Rodolfo Aicardi" },
  { id: "SaQJ3xi8WWQ", nombre: "La Víspera de Año Nuevo — Los 50 de Joselito" },
  { id: "AkJBox146RY", nombre: "Adonay — Rodolfo Aicardi" },
  { id: "Sd8qFu-KenA", nombre: "El Año Viejo — Tony Camargo" },
];
let player, listo = false, pendiente = null, iCancion = -1, sonando = false;
function crearPlayer() {
  player = new YT.Player("yt", {
    width: 200, height: 200,
    playerVars: { controls: 0, playsinline: 1 },
    events: {
      onReady: () => { listo = true; if (pendiente !== null) poner(pendiente); },
      onStateChange: (e) => {
        sonando = e.data === YT.PlayerState.PLAYING;
        $("#play").textContent = sonando ? "⏸" : "▶";
        if (e.data === YT.PlayerState.ENDED) poner(iCancion + 1);
      },
      onError: () => poner(iCancion + 1),
    },
  });
}
if (window.YT && YT.loaded) crearPlayer(); else window.onYouTubeIframeAPIReady = crearPlayer;

function poner(i) {
  iCancion = (i + CANCIONES.length) % CANCIONES.length;
  const c = CANCIONES[iCancion];
  $("#cancion").textContent = `🎶 ${c.nombre}`;
  dibujarCartelRadio(c.nombre);
  if (!listo) { pendiente = iCancion; return; }
  pendiente = null;
  player.loadVideoById(c.id);
  avisar(`📻 Ahora suena: ${c.nombre}`);
}
function playPausa() {
  if (iCancion < 0 || !listo) return poner(Math.max(iCancion, 0));
  sonando ? player.pauseVideo() : player.playVideo();
}
$("#ant").addEventListener("click", () => poner(iCancion - 1));
$("#sig").addEventListener("click", () => poner(iCancion + 1));
$("#play").addEventListener("click", playPausa);

let tAviso;
function avisar(txt) {
  const t = $("#toast");
  t.textContent = txt; t.classList.add("ver");
  clearTimeout(tAviso); tAviso = setTimeout(() => t.classList.remove("ver"), 3500);
}

// ---------- Escena ----------
if (!document.createElement("canvas").getContext("webgl2")) {
  $("#cargando").textContent = "Este navegador tiene apagado el 3D (WebGL). Ábrelo en el celular o en otro navegador 💚";
  throw new Error("sin WebGL");
}
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1233);
scene.fog = new THREE.Fog(0x0b1233, 28, 70);
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 200);
camera.position.set(0, 4.2, 8.5);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false; controls.enableDamping = true;
controls.minDistance = 4; controls.maxDistance = 24; controls.maxPolarAngle = 1.38;
controls.target.set(0, 1, 0);

// Brillo de las luces (velitas, bombillos, ventanas) como en una foto de noche.
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.06;
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.8, 0.55, 1.05);
composer.addPass(bloom);
composer.addPass(new OutputPass());

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
});

// Sombreado tipo caricatura (3 tonos).
const toon = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...extra });
const sinBorde = (m) => { m.userData.outlineParameters = { visible: false }; return m; };
const basica = (opts) => sinBorde(new THREE.MeshBasicMaterial(opts));

function toonify(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); // el bus viene sin normales y se vería negro
    const conv = (m) => { const c = m.clone(); c.metalness = Math.min(c.metalness, 0.1); return c; }; // copia propia para poder teñir cada una
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
  return root;
}
function materiales(root, fn) {
  root.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach(fn); });
}
// Escala el modelo a una altura o largo y lo apoya en el piso, centrado.
// Con huesos, la caja se mide ya deformada: la del archivo puede ser 100 veces más grande que lo que se ve.
function medir(obj) {
  obj.updateMatrixWorld(true);
  obj.traverse((o) => { if (o.isSkinnedMesh) o.computeBoundingBox(); });
  return new THREE.Box3().setFromObject(obj);
}
function ajustar(obj, { alto, largo }) {
  const t = medir(obj).getSize(V());
  obj.scale.multiplyScalar(alto ? alto / t.y : largo / Math.max(t.x, t.z));
  const caja = medir(obj), c = caja.getCenter(V());
  obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= caja.min.y;
  const g = new THREE.Group(); g.add(obj); scene.add(g);
  return g;
}
function caja(w, h, d, color, x, y, z, padre = scene) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === "number" ? toon(color) : color);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; padre.add(m);
  return m;
}
function cilindro(rt, rb, h, color, x, y, z, padre = scene) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 16), typeof color === "number" ? toon(color) : color);
  m.position.set(x, y, z); m.castShadow = true; padre.add(m);
  return m;
}
function esfera(r, color, x, y, z, padre = scene) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), typeof color === "number" ? toon(color) : color);
  m.position.set(x, y, z); m.castShadow = true; padre.add(m);
  return m;
}

// Texturas de texto en canvas.
function lienzo(w, h, dibujar) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const redibujar = (...a) => { dibujar(c.getContext("2d"), w, h, ...a); tex.needsUpdate = true; };
  redibujar();
  return { tex, redibujar };
}
function letrero(texto, { w = 1024, h = 192, bg = "#fff7e6", color = "#3b2a20", borde = "#7a1f2b", fuente = 84 } = {}) {
  return lienzo(w, h, (ctx) => {
    ctx.fillStyle = borde; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = bg; ctx.fillRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = color; ctx.font = `600 ${fuente}px Fredoka, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(texto, w / 2, h / 2 + 4);
  }).tex;
}
function plano(tex, w, h, x, y, z, ry = 0, padre = scene) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basica({ map: tex, side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.rotation.y = ry; padre.add(m);
  return m;
}
function envolver(ctx, texto, x, y, ancho, alto) {
  const palabras = texto.split(" "), lineas = [];
  let l = "";
  for (const p of palabras) {
    const prueba = l ? `${l} ${p}` : p;
    if (ctx.measureText(prueba).width > ancho && l) { lineas.push(l); l = p; } else l = prueba;
  }
  if (l) lineas.push(l);
  lineas.forEach((t, i) => ctx.fillText(t, x, y + (i - (lineas.length - 1) / 2) * alto));
}

// Corazones y chispas que suben.
const emojiTex = {};
function texEmoji(e) {
  return (emojiTex[e] ??= lienzo(128, 128, (ctx) => {
    ctx.font = "100px serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(e, 64, 70);
  }).tex);
}
const particulas = [];
function lluvia(pos, emojis, n = 10) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(sinBorde(new THREE.SpriteMaterial({ map: texEmoji(emojis[i % emojis.length]), transparent: true, depthWrite: false })));
    s.position.copy(pos); s.scale.setScalar(0.28);
    scene.add(s);
    particulas.push({ s, v: V((Math.random() - 0.5) * 1.4, 1.2 + Math.random() * 1.2, (Math.random() - 0.5) * 1.4), vida: 1.6 });
  }
}

// ---------- Luz y cielo ----------
scene.add(new THREE.HemisphereLight(0x4a5fa8, 0x1c1420, 0.22));
const luna = new THREE.DirectionalLight(0x9fb3ff, 0.3);
luna.position.set(-12, 20, 12); luna.castShadow = true;
luna.shadow.mapSize.set(2048, 2048);
Object.assign(luna.shadow.camera, { left: -26, right: 26, top: 20, bottom: -20, far: 70 });
scene.add(luna);
esfera(2.2, basica({ color: new THREE.Color(0xfff4d6).multiplyScalar(2.5) }), -26, 24, -48);

const estrellas = new THREE.BufferGeometry();
estrellas.setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: 1500 }, (_, i) =>
  i % 3 === 1 ? 18 + Math.random() * 40 : (Math.random() - 0.5) * 160 - (i % 3 === 2 ? 40 : 0)), 3));
scene.add(new THREE.Points(estrellas, new THREE.PointsMaterial({ color: 0xffffff, size: 0.25, fog: false })));

// ---------- Calle ----------
caja(140, 0.1, 70, toon(0x4a3d38, { roughness: 0.95 }), 0, -0.05, -5);                // tierra/adoquín
caja(140, 0.02, 6, toon(0x1c1e25, { roughness: 0.18, metalness: 0.35 }), 0, 0.01, -7); // calle mojada que refleja las luces
for (let x = -66; x < 70; x += 4) caja(2, 0.02, 0.15, 0xf2c14e, x, 0.03, -7); // línea central
caja(140, 0.04, 9, toon(0x8f7f6a, { roughness: 0.85 }), 0, 0.02, 0.5);                // andén de Paula
caja(140, 0.04, 2.2, toon(0x8f7f6a, { roughness: 0.85 }), 0, 0.02, -11.1);            // andén de las casas

// ---------- Cargar modelos ----------
const loader = new GLTFLoader();
const cargar = (n) => loader.loadAsync(`modelos/${n}.glb`);
const [gPaula, gGato, gBus, gFarol, gVelas, gRadio, gCasa, gCasa2, gMostrador, gPalma] = await Promise.all(
  ["paula", "gato", "bus", "farol", "velas", "radio", "casa", "casa2", "mostrador", "palma"].map(cargar));

// Casas de colores, como en cualquier pueblo santandereano.
const COLORES_CASA = [0xf2c14e, 0x4fa3d1, 0xe76f51, 0x8bc34a, 0xf4a3b5, 0xfff1d6, 0x5ec2b7];
for (let i = 0, x = -36; x <= 36; i++, x += 9.6) {
  const m = toonify((i % 2 ? gCasa2 : gCasa).scene.clone(true));
  materiales(m, (mat) => {
    if (mat.name === "Beige") mat.color.set(COLORES_CASA[i % COLORES_CASA.length]);
    if (mat.name === "LightYellow") { mat.emissive.set(0xffb85c); mat.emissiveIntensity = 1.4; }
  });
  const casa = ajustar(m, { largo: 9.4 });
  const prof = new THREE.Box3().setFromObject(casa).getSize(V()).z;
  casa.position.set(x, 0, -12.2 - prof / 2);
}

// Postes de luz con su luz cálida.
const POSTES = [-24, -12, 0, 12, 24];
toonify(gFarol.scene);
materiales(gFarol.scene, (m) => { if (m.name === "Light") { m.emissive.set(0xffd27a); m.emissiveIntensity = 4; } });
for (const x of POSTES) {
  const p = ajustar(gFarol.scene.clone(true), { alto: 4.4 });
  p.position.set(x, 0, -3.8);
  const luz = new THREE.PointLight(0xffb45c, 30, 14, 1.6);
  luz.position.set(x, 4, -3.6); scene.add(luz);
}

// Palmas.
toonify(gPalma.scene);
for (const [x, z] of [[-17, 4.6], [17, 4.6], [-30, 4.2], [30, 4.2]]) ajustar(gPalma.scene.clone(true), { alto: 5.5 }).position.set(x, 0, z);

// Alumbrados: guirnaldas de bombillos de colores que titilan.
const COLORES_LUZ = [0xff3b5c, 0xffd23f, 0x3bd16f, 0x3fa7ff, 0xff8cf0, 0xffffff].map((c) => new THREE.Color(c).multiplyScalar(3)); // más de 1 para que brillen con el bloom
const guirnaldas = [];
function guirnalda(a, b, comba = 0.8, n = 28) {
  const bombillos = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), basica({ color: 0xffffff }), n);
  const puntos = [], m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), p = a.clone().lerp(b, t);
    p.y -= Math.sin(Math.PI * t) * comba;
    puntos.push(p); m.setPosition(p); bombillos.setMatrixAt(i, m);
    bombillos.setColorAt(i, COLORES_LUZ[i % COLORES_LUZ.length]);
  }
  scene.add(bombillos);
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(puntos), new THREE.LineBasicMaterial({ color: 0x222222 })));
  guirnaldas.push(bombillos);
}
for (let i = 0; i < POSTES.length - 1; i++) guirnalda(V(POSTES[i], 4.1, -3.8), V(POSTES[i + 1], 4.1, -3.8));
for (let x = -30; x <= 30; x += 6) guirnalda(V(x, 5.2, -12), V(x + 3, 4.2, -3.8), 0.9, 22);

// Velitas y faroles de papel a lo largo del andén (el 7 de diciembre).
toonify(gVelas.scene);
const llamas = [];
materiales(gVelas.scene, (m) => { if (m.name === "Light") { m.emissive.set(0xff9a2e); m.emissiveIntensity = 5; llamas.push(m); } });
const COLORES_FAROL = [0xff4f6d, 0xffc93c, 0x6ad16a, 0x5aa9ff];
const faroles = COLORES_FAROL.map((c) => toon(c, { emissive: c, emissiveIntensity: 2.2, transparent: true, opacity: 0.92 }));
for (let i = 0, x = -22; x <= 22; i++, x += 1.4) {
  if (Math.abs(x) < 3) continue; // frente a la barra queda despejado
  if (i % 2) ajustar(gVelas.scene.clone(true), { alto: 0.32 }).position.set(x, 0.04, 4.5);
  else {
    const f = cilindro(0.14, 0.14, 0.34, faroles[i % faroles.length], x, 0.21, 4.5);
    cilindro(0.15, 0.15, 0.03, 0x3b2a20, x, 0.39, 4.5);
    f.castShadow = false;
  }
}
const lucesVelas = [-15, -6, 6, 15].map((x) => {
  const l = new THREE.PointLight(0xff9a3c, 3, 4.5, 1.5); l.position.set(x, 0.6, 4.4); scene.add(l); return l;
});

// ---------- La barra de matcha ----------
const BARRA = V(0, 0, -1.4);
toonify(gMostrador.scene);
const altoBarra = 0.95;
for (const dx of [-1, 1]) ajustar(gMostrador.scene.clone(true), { alto: altoBarra }).position.set(BARRA.x + dx, 0, BARRA.z);
const tope = altoBarra + 0.005;
// Toldo a rayas verde matcha y crema.
const rayas = lienzo(256, 64, (ctx) => { for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? "#fff7e6" : "#8db255"; ctx.fillRect(i * 32, 0, 32, 64); } });
for (const dx of [-2.2, 2.2]) for (const dz of [-0.9, 0.7]) cilindro(0.05, 0.05, 2.6, 0x7a4a2a, BARRA.x + dx, 1.3, BARRA.z + dz);
const toldo = caja(4.8, 0.1, 2, toon(0xffffff, { map: rayas.tex }), BARRA.x, 2.62, BARRA.z - 0.1);
toldo.rotation.x = -0.12;
plano(letrero("🍵 Matcha de mi churca 🍣", { borde: "#8db255" }), 3.2, 0.6, BARRA.x, 3.05, BARRA.z + 0.75);
caja(4.6, 2.6, 0.1, 0xf6e7c8, BARRA.x, 1.3, BARRA.z - 1.05); // pared de atrás
for (const dx of [-1.2, 1.2]) { const l = new THREE.PointLight(0xffc27a, 6, 6, 1.4); l.position.set(BARRA.x + dx, 2.3, BARRA.z + 0.2); scene.add(l); } // bombillos cálidos bajo el toldo

const interactivos = [];
const tocable = (obj, accion) => { obj.userData.accion = accion; interactivos.push(obj); return obj; };

// Vasito de matcha (frapé con leche y pitillo).
const vasito = new THREE.Group();
cilindro(0.075, 0.058, 0.22, toon(0xffffff, { transparent: true, opacity: 0.45 }), 0, 0.11, 0, vasito);
cilindro(0.068, 0.054, 0.15, 0x8db255, 0, 0.08, 0, vasito);
cilindro(0.07, 0.068, 0.04, 0xf4f0e0, 0, 0.175, 0, vasito);
cilindro(0.012, 0.012, 0.18, 0x2e7d32, 0.02, 0.27, 0, vasito).rotation.z = -0.15;
const VASITO_BASE = V(BARRA.x + 0.15, tope, BARRA.z + 0.2);
vasito.position.copy(VASITO_BASE); scene.add(vasito);
tocable(vasito, "matcha");

// Bandeja de sushi.
const sushi = new THREE.Group();
caja(0.5, 0.03, 0.26, 0x2b2b2b, 0, 0.015, 0, sushi);
for (let i = 0; i < 4; i++) {
  const x = -0.17 + i * 0.115;
  cilindro(0.045, 0.045, 0.05, 0x1f3b1f, x, 0.055, -0.05, sushi);        // maki con alga
  cilindro(0.035, 0.035, 0.051, 0xffffff, x, 0.056, -0.05, sushi);
  esfera(0.018, 0xff7f50, x, 0.08, -0.05, sushi);
  const n = caja(0.09, 0.035, 0.05, 0xffffff, x, 0.05, 0.06, sushi);     // nigiri
  caja(0.1, 0.018, 0.055, 0xff8a5c, 0, 0.026, 0, n);
}
sushi.position.set(BARRA.x - 0.55, tope, BARRA.z + 0.15); scene.add(sushi);
tocable(sushi, "sushi");

// Peluches: papoi y pautroll, con su carita.
function cara(src, cx, cy, r) {
  return lienzo(256, 256, (ctx) => {
    const img = new Image();
    img.onload = () => { ctx.save(); ctx.beginPath(); ctx.arc(128, 128, 126, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(img, cx - r, cy - r, 2 * r, 2 * r, 0, 0, 256, 256); ctx.restore(); caraTex.forEach((t) => (t.needsUpdate = true)); };
    img.src = src;
  }).tex;
}
const caraTex = [];
function disco(tex, r, x, y, z, padre) {
  caraTex.push(tex);
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), basica({ map: tex, transparent: true }));
  m.position.set(x, y, z); padre.add(m); return m;
}
const papoi = new THREE.Group();
cilindro(0.17, 0.17, 0.3, 0xf6d23c, 0, 0.27, 0, papoi);
esfera(0.17, 0xf6d23c, 0, 0.42, 0, papoi);
cilindro(0.178, 0.178, 0.16, 0x3d6fb6, 0, 0.14, 0, papoi);
esfera(0.17, 0x3d6fb6, 0, 0.12, 0, papoi).scale.y = 0.6;
const correa = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.018, 8, 24), toon(0x333333));
correa.rotation.x = Math.PI / 2; correa.position.y = 0.4; papoi.add(correa);
for (const dx of [-0.08, 0.08]) esfera(0.05, 0x222222, dx, 0.03, 0.03, papoi);
disco(cara("fotos/papoi.jpg", 540, 495, 300), 0.12, 0, 0.36, 0.172, papoi);
papoi.scale.setScalar(0.85);
papoi.position.set(BARRA.x - 1.55, tope, BARRA.z + 0.1); scene.add(papoi);
tocable(papoi, "papoi");

const pautroll = new THREE.Group();
cilindro(0.11, 0.16, 0.26, 0x3c8fc4, 0, 0.13, 0, pautroll);
esfera(0.18, 0xff5fa2, 0, 0.42, 0, pautroll);
const pelo = cilindro(0.04, 0.16, 0.42, 0xff2e8a, 0, 0.75, 0, pautroll);
pelo.scale.z = 0.85;
const balaca = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.025, 8, 24), toon(0x5aa54a));
balaca.rotation.x = Math.PI / 2 - 0.25; balaca.position.y = 0.52; pautroll.add(balaca);
for (const a of [-0.9, -0.3, 0.3, 0.9]) esfera(0.035, 0x5ab0e8, Math.sin(a) * 0.165, 0.53 + Math.cos(a) * 0.02, Math.cos(a) * 0.165 - 0.02, pautroll);
for (const dx of [-0.19, 0.19]) esfera(0.06, 0xff5fa2, dx, 0.44, 0, pautroll).scale.set(0.6, 1.2, 0.8);
disco(cara("fotos/pautroll.jpg", 390, 430, 200), 0.13, 0, 0.42, 0.178, pautroll);
pautroll.scale.setScalar(0.8);
pautroll.position.set(BARRA.x - 1.05, tope, BARRA.z + 0.05); scene.add(pautroll);
tocable(pautroll, "pautroll");

// Televisor de madera con los motivos.
const MOTIVOS_TV = (typeof MOTIVOS !== "undefined" ? MOTIVOS : [{ seccion: "Para ti", texto: "Eres lo más bonito de mi vida" }]);
let iMotivo = Math.floor(Math.random() * MOTIVOS_TV.length);
const pantalla = lienzo(512, 384, (ctx, w, h, m = MOTIVOS_TV[iMotivo]) => {
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#ffe3ec"); g.addColorStop(1, "#fff7e6");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#7a1f2b"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = "600 24px Fredoka, sans-serif"; ctx.fillText(`💛 ${m.seccion} 💛`, w / 2, 40);
  ctx.fillStyle = "#3b2a20"; ctx.font = "600 34px Fredoka, sans-serif";
  envolver(ctx, m.texto, w / 2, h / 2 + 20, w - 60, 42);
});
const tv = new THREE.Group();
caja(0.78, 0.6, 0.5, 0xb5773f, 0, 0.32, 0, tv);
caja(0.62, 0.46, 0.02, 0x222222, -0.04, 0.33, 0.25, tv);
plano(pantalla.tex, 0.56, 0.42, -0.04, 0.33, 0.262, 0, tv);
esfera(0.03, 0xf2c14e, 0.32, 0.45, 0.255, tv); esfera(0.03, 0xf2c14e, 0.32, 0.34, 0.255, tv);
for (const a of [-0.45, 0.45]) cilindro(0.008, 0.008, 0.45, 0x888888, Math.sin(a) * 0.2, 0.8, 0, tv).rotation.z = a;
for (const dx of [-0.3, 0.3]) cilindro(0.025, 0.02, 0.04, 0x3b2a20, dx, 0.02, 0, tv);
tv.position.set(BARRA.x + 0.95, tope, BARRA.z - 0.05); scene.add(tv);
tocable(tv, "tv");
function siguienteMotivo() { iMotivo = (iMotivo + 1) % MOTIVOS_TV.length; pantalla.redibujar(); }

// Radio con cartel que dice qué suena.
toonify(gRadio.scene);
const radio = ajustar(gRadio.scene, { largo: 0.55 });
radio.position.set(BARRA.x + 1.75, tope, BARRA.z + 0.05);
tocable(radio, "radio");
const cartelRadio = lienzo(512, 128, (ctx, w, h, t = "📻 Tócame para poner música") => {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "rgba(255,247,230,.95)"; ctx.beginPath(); ctx.roundRect(4, 4, w - 8, h - 8, 40); ctx.fill();
  ctx.fillStyle = "#3b2a20"; ctx.font = "600 34px Fredoka, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  envolver(ctx, t, w / 2, h / 2, w - 50, 38);
});
const spriteRadio = new THREE.Sprite(sinBorde(new THREE.SpriteMaterial({ map: cartelRadio.tex, transparent: true, depthWrite: false })));
spriteRadio.scale.set(1.6, 0.4, 1); spriteRadio.position.set(radio.position.x, tope + 0.95, radio.position.z); scene.add(spriteRadio);
function dibujarCartelRadio(nombre) { cartelRadio.redibujar(`🎶 ${nombre}`); }

// Puesto de buñuelos y natilla (vecino de la barra).
const puesto = V(-6.5, 0, -1.6);
caja(2.2, 0.9, 0.9, 0xc0392b, puesto.x, 0.45, puesto.z);
caja(2.3, 0.06, 1, 0xfff1d6, puesto.x, 0.93, puesto.z);
for (let i = 0; i < 9; i++) esfera(0.08, 0xd9952f, puesto.x - 0.6 + (i % 3) * 0.18, 1.02 + Math.floor(i / 3) * 0.1, puesto.z - 0.1 + (i % 2) * 0.05);
for (let i = 0; i < 3; i++) caja(0.22, 0.1, 0.22, 0xf3d9a4, puesto.x + 0.35 + i * 0.26, 1.01, puesto.z + 0.1);
for (const dx of [-1.05, 1.05]) cilindro(0.04, 0.04, 2.2, 0x7a4a2a, puesto.x + dx, 1.1, puesto.z + 0.4);
plano(letrero("Buñuelos y natilla 🎄", { borde: "#c0392b", fuente: 80 }), 2.3, 0.45, puesto.x, 2.25, puesto.z + 0.42);

// Paradero de bus.
const PARADERO_X = 7;
cilindro(0.05, 0.05, 2.4, 0x5b6b7a, PARADERO_X, 1.2, -3.6);
plano(letrero("🚏 Paradero · Bucaramanga ⇄ Piedecuesta", { w: 1280, h: 160, bg: "#2e7d32", color: "#fff", borde: "#1b4d1f", fuente: 54 }), 3, 0.38, PARADERO_X, 2.3, -3.58);

// ---------- Bus Bucaramanga → Piedecuesta ----------
toonify(gBus.scene);
const bus = ajustar(gBus.scene, { largo: 9 });
{
  const t = new THREE.Box3().setFromObject(gBus.scene).getSize(V());
  const tex = letrero("BUCARAMANGA ⇄ PIEDECUESTA", { w: 1024, h: 128, bg: "#2e7d32", color: "#fff", borde: "#1b4d1f", fuente: 64 });
  // medido antes de girarlo: el largo va en z y el ancho en x
  for (const lado of [-1, 1]) plano(tex, 5.5, 0.6, lado * (t.x / 2 + 0.02), t.y * 0.82, 0, lado * Math.PI / 2, bus);
}
bus.rotation.y = Math.PI / 2;
const B = { x: -50, parado: 0, yaParo: false };
bus.position.set(B.x, 0, -6.2);

// ---------- Paula ----------
// Sirve con cualquier modelo con huesos: el de Quaternius o el que salga de Tripo con sus fotos.
const buscarClip = (clips, ...pats) => { for (const p of pats) { const c = clips.find((a) => p.test(a.name)); if (c) return c; } };
function acciones3D(mezclador, clips, mapa) {
  return Object.fromEntries(Object.entries(mapa).map(([k, pats]) => { const c = buscarClip(clips, ...pats); return [k, c && mezclador.clipAction(c)]; }));
}
const normal = (n) => n.toLowerCase().replace(/[^a-z]/g, "");
const MANOS = ["palmr", "righthand", "mixamorigrighthand", "handr", "rhand", "righthandindex", "wristr", "rightwrist"];

const paulaModelo = toonify(gPaula.scene);
const COLORES_PAULA = { Shirt: 0x7d1a2c, Pants: 0xb3b795, Skin: 0xb9805a, Hair: 0x120c0b, HairBase: 0x120c0b, Shoes: 0xf2f2f2, Socks: 0xffffff };
materiales(paulaModelo, (m) => { if (COLORES_PAULA[m.name]) { m.color.set(COLORES_PAULA[m.name]); m.roughness = m.name === "Hair" ? 0.45 : 0.8; } });
const paula = ajustar(paulaModelo, { alto: 1.6 });
paula.position.set(0, 0, 2);
paulaModelo.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
let mano = null;
paulaModelo.traverse((o) => { if (!mano && o.isBone && MANOS.includes(normal(o.name))) mano = o; });

const mixer = new THREE.AnimationMixer(paulaModelo);
const acc = acciones3D(mixer, gPaula.animations, {
  quieta: [/female_idle/i, /idle/i, /stand/i],
  camina: [/female_walk/i, /walk/i],
  corre: [/female_run$/i, /run/i, /walk/i],
  aplaude: [/clap/i, /wave/i, /cheer/i, /happy/i, /jump/i],
});
if (acc.aplaude) { acc.aplaude.setLoop(THREE.LoopOnce); acc.aplaude.clampWhenFinished = true; }
let actual = acc.quieta; actual?.play();
function animar(a) {
  if (!a || a === actual) return;
  a.reset().fadeIn(0.25).play(); actual?.fadeOut(0.25); actual = a;
}
mixer.addEventListener("finished", (e) => { if (e.action === acc.aplaude) animar(acc.quieta); });

const P = { destino: null, alLlegar: null, yaw: 0, mirarA: null, conVasito: false };
const teclas = new Set();
addEventListener("keydown", (e) => { if (e.key.startsWith("Arrow") || "wasd".includes(e.key.toLowerCase())) { teclas.add(e.key.toLowerCase()); if (e.key.startsWith("Arrow")) e.preventDefault(); } });
addEventListener("keyup", (e) => teclas.delete(e.key.toLowerCase()));
function irA(x, z, fn = null, mirar = null) { P.destino = V(x, 0, z); P.alLlegar = fn; P.mirarA = mirar; }

function limitar(p) {
  p.x = THREE.MathUtils.clamp(p.x, -24, 24);
  p.z = THREE.MathUtils.clamp(p.z, -3.3, 6);
  // no atravesar la barra ni el puesto de buñuelos
  for (const [cx, cz, mx, mz] of [[BARRA.x, BARRA.z, 2.4, 0.95], [puesto.x, puesto.z, 1.3, 0.65]]) {
    if (Math.abs(p.x - cx) < mx && Math.abs(p.z - cz) < mz) {
      const dz = p.z - cz, dx = p.x - cx;
      if (mz - Math.abs(dz) < mx - Math.abs(dx)) p.z = cz + Math.sign(dz || 1) * mz; else p.x = cx + Math.sign(dx || 1) * mx;
    }
  }
}

function moverPaula(dt) {
  const dir = V(
    (teclas.has("arrowright") || teclas.has("d")) - (teclas.has("arrowleft") || teclas.has("a")), 0,
    (teclas.has("arrowdown") || teclas.has("s")) - (teclas.has("arrowup") || teclas.has("w")));
  let rapido = false;
  if (dir.lengthSq()) P.destino = null;
  else if (P.destino) {
    dir.subVectors(P.destino, paula.position).setY(0);
    const d = dir.length();
    rapido = d > 5;
    if (d < 0.08) {
      P.destino = null; dir.set(0, 0, 0);
      if (P.mirarA !== null) P.yaw = P.mirarA;
      const fn = P.alLlegar; P.alLlegar = null; fn?.();
    }
  }
  if (dir.lengthSq()) {
    dir.normalize();
    const falta = P.destino ? paula.position.distanceTo(P.destino) : Infinity;
    paula.position.addScaledVector(dir, Math.min((rapido ? 3.4 : 1.5) * dt, falta));
    limitar(paula.position);
    P.yaw = Math.atan2(dir.x, dir.z);
    animar(rapido ? acc.corre : acc.camina);
  } else if (actual === acc.camina || actual === acc.corre) animar(acc.quieta);
  // girar suave hacia donde va
  let dy = P.yaw - paula.rotation.y;
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  paula.rotation.y += dy * Math.min(1, dt * 10);
}

// ---------- Gatos ----------
// Si existe modelos/gato-<archivo>.glb (hecho en Tripo con su foto) se usa ese; si no, el gato genérico teñido.
const GATOS = [
  { nombre: "Lula", archivo: "lula", color: 0xc98f5f },
  { nombre: "Itachi", archivo: "itachi", color: 0xd9b080 },
  { nombre: "Limón", archivo: "limon", color: 0x3a3a3a },
  { nombre: "Pequeñín", archivo: "pequenin", color: 0xe6e6e6 },
];
const propios = await Promise.all(GATOS.map((g) => loader.loadAsync(`modelos/gato-${g.archivo}.glb`).catch(() => null)));
const gatos = GATOS.map((g, i) => {
  const fuente = propios[i] || gGato;
  const m = toonify(SkeletonUtils.clone(fuente.scene));
  if (!propios[i]) materiales(m, (mat) => mat.color.set(g.color));
  m.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  const obj = ajustar(m, { alto: 0.4 });
  const ang = i * (Math.PI / 2) + Math.PI / 4;
  obj.position.set(Math.sin(ang) * 1.3, 0, 2 + Math.cos(ang) * 1.3); // nacen alrededor de Paula
  tocable(obj, `gato:${i}`);
  const mezclador = new THREE.AnimationMixer(m);
  const a = acciones3D(mezclador, fuente.animations, {
    Idle: [/\|idle$/i, /idle/i, /sit/i],
    Walk: [/\|walk$/i, /walk/i],
    Run: [/\|run$/i, /run/i, /walk/i],
    Idle_Eating: [/eat/i, /idle/i],
    Headbutt: [/headbutt/i, /jump/i, /attack/i, /idle/i],
  });
  if (a.Headbutt) { a.Headbutt.setLoop(THREE.LoopOnce); a.Headbutt.clampWhenFinished = true; }
  a.Idle?.play();
  const nombre = new THREE.Sprite(sinBorde(new THREE.SpriteMaterial({ map: letrero(g.nombre, { w: 512, h: 160, fuente: 90, borde: "#e8b4b8" }), transparent: true, depthWrite: false })));
  nombre.scale.set(0.42, 0.13, 1); nombre.position.y = 0.62; obj.add(nombre);
  const gato = { ...g, i, obj, mezclador, a, actual: a.Idle, destino: null, espera: Math.random() * 3, mimo: 0 };
  mezclador.addEventListener("finished", () => { gato.mimo = 0; animarGato(gato, a.Idle); });
  return gato;
});
function animarGato(g, a) {
  if (!a || g.actual === a) return;
  a.reset().fadeIn(0.2).play(); g.actual?.fadeOut(0.2); g.actual = a;
}
function moverGato(g, dt, t) {
  g.mezclador.update(dt);
  if (g.mimo > 0) return;
  const pos = g.obj.position, dPaula = pos.distanceTo(paula.position);
  if (dPaula < 12) {
    // se le acercan y se acomodan alrededor de ella
    const ang = g.i * (Math.PI / 2) + Math.sin(t * 0.3 + g.i) * 0.4 + paula.rotation.y + Math.PI / 4;
    g.destino = V(paula.position.x + Math.sin(ang) * 0.75, 0, paula.position.z + Math.cos(ang) * 0.75);
  } else if (!g.destino && (g.espera -= dt) < 0) {
    g.destino = V(THREE.MathUtils.randFloat(-18, 18), 0, THREE.MathUtils.randFloat(-3, 5.5));
  }
  if (!g.destino) return;
  const dir = V().subVectors(g.destino, pos).setY(0), d = dir.length();
  if (d < 0.12) {
    g.destino = null; g.espera = 2 + Math.random() * 4;
    animarGato(g, Math.random() < 0.3 ? g.a.Idle_Eating : g.a.Idle);
    if (dPaula < 12) g.obj.rotation.y = Math.atan2(paula.position.x - pos.x, paula.position.z - pos.z);
    return;
  }
  const corre = d > 2.5;
  pos.addScaledVector(dir.normalize(), Math.min(d, (corre ? 2.8 : 1.1) * dt));
  limitar(pos);
  g.obj.rotation.y = Math.atan2(dir.x, dir.z);
  animarGato(g, corre ? g.a.Run : g.a.Walk);
}

// ---------- Interacciones ----------
const MIRAR_BARRA = Math.PI; // de frente a la barra
function frenteBarra(x) { return [x, BARRA.z + 1.05]; }
const acciones = {
  matcha() {
    if (P.conVasito) {
      irA(...frenteBarra(VASITO_BASE.x), () => {
        scene.attach(vasito); vasito.position.copy(VASITO_BASE); vasito.rotation.set(0, 0, 0);
        P.conVasito = false; avisar("El vasito vuelve a la barra 🍵");
      }, MIRAR_BARRA);
      return;
    }
    irA(...frenteBarra(VASITO_BASE.x), () => {
      const sosten = mano || paula;
      vasito.position.copy(mano ? mano.getWorldPosition(V()) : paula.localToWorld(V(0.22, 0.95, 0.12))); sosten.attach(vasito);
      P.conVasito = true; animar(acc.aplaude);
      lluvia(paula.position.clone().setY(1.4), ["💚", "🍵", "💛"], 12);
      avisar("Mmm… matcha 🍵💚 ¡Feliz día de velitas, mi churca!");
    }, MIRAR_BARRA);
  },
  sushi() {
    irA(...frenteBarra(sushi.position.x), () => {
      animar(acc.aplaude);
      lluvia(sushi.position.clone().setY(tope + 0.4), ["🍣", "💚", "🥢"], 12);
      avisar("¡Sushi para la más linda! 🍣");
    }, MIRAR_BARRA);
  },
  papoi() { apachurrar(papoi); lluvia(papoi.position.clone().setY(tope + 0.5), ["💛", "😚"], 8); avisar("¡Papoi! 💛 la más gritona y la más linda"); },
  pautroll() { apachurrar(pautroll); lluvia(pautroll.position.clone().setY(tope + 0.6), ["💖", "🌸"], 8); avisar("Pautroll en modo cara seria 😌💖"); },
  tv() { siguienteMotivo(); lluvia(tv.position.clone().setY(tope + 0.7), ["💛"], 5); },
  radio() { iCancion < 0 ? poner(0) : poner(iCancion + 1); lluvia(radio.position.clone().setY(tope + 0.5), ["🎵", "🎶"], 6); },
};
function gatoTocado(i) {
  const g = gatos[i];
  g.mimo = 1; g.destino = null;
  g.obj.rotation.y = Math.atan2(paula.position.x - g.obj.position.x, paula.position.z - g.obj.position.z);
  animarGato(g, g.a.Headbutt);
  if (!g.a.Headbutt) setTimeout(() => (g.mimo = 0), 1200);
  lluvia(g.obj.position.clone().setY(0.8), ["💛", "🐾"], 6);
  avisar(`Miau 💛 — ${g.nombre}`);
}
const apachurrados = new Map();
function apachurrar(obj) { apachurrados.set(obj, 0); }

const raycaster = new THREE.Raycaster(), puntero = new THREE.Vector2();
const piso = new THREE.Plane(V(0, 1, 0), 0);
let inicio = null;
renderer.domElement.addEventListener("pointerdown", (e) => (inicio = [e.clientX, e.clientY]));
renderer.domElement.addEventListener("pointerup", (e) => {
  if (!inicio || Math.hypot(e.clientX - inicio[0], e.clientY - inicio[1]) > 6) return; // fue arrastre de cámara
  puntero.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(puntero, camera);
  const golpe = raycaster.intersectObjects(interactivos, true)[0];
  if (golpe) {
    let o = golpe.object;
    while (o && !o.userData.accion) o = o.parent;
    const a = o.userData.accion;
    return a.startsWith("gato:") ? gatoTocado(+a.slice(5)) : acciones[a]();
  }
  const p = raycaster.ray.intersectPlane(piso, V());
  if (p) { limitar(p); irA(p.x, p.z); }
});
renderer.domElement.addEventListener("pointermove", (e) => {
  puntero.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(puntero, camera);
  renderer.domElement.style.cursor = raycaster.intersectObjects(interactivos, true).length ? "pointer" : "";
});

// Chispitas cálidas que flotan en el aire.
const NCHISPAS = reduce ? 0 : 120;
const chispas = new THREE.BufferGeometry();
chispas.setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: NCHISPAS * 3 }, (_, i) =>
  i % 3 === 0 ? (Math.random() - 0.5) * 50 : i % 3 === 1 ? Math.random() * 6 : Math.random() * 14 - 9), 3));
scene.add(new THREE.Points(chispas, new THREE.PointsMaterial({ color: 0xffd27a, size: 0.07, transparent: true, opacity: 0.85 })));

// ---------- Bucle ----------
const reloj = new THREE.Clock();
let tLuces = 0, tTv = 0, tNotas = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(reloj.getDelta(), 0.05), t = reloj.elapsedTime;

  moverPaula(dt);
  mixer.update(dt);
  gatos.forEach((g) => moverGato(g, dt, t));

  // la cámara sigue a Paula sin perder el ángulo que eligió quien mira
  const seguir = V(paula.position.x, 1, paula.position.z).sub(controls.target).multiplyScalar(1 - Math.exp(-3 * dt));
  controls.target.add(seguir); camera.position.add(seguir);
  controls.update();

  // bus: pasa, para en el paradero y sigue a Piedecuesta
  if (B.parado > 0) B.parado -= dt;
  else {
    const antes = B.x; B.x += 6 * dt;
    if (!B.yaParo && antes < PARADERO_X && B.x >= PARADERO_X) { B.parado = 3; B.yaParo = true; }
    if (B.x > 50) { B.x = -50; B.yaParo = false; }
  }
  bus.position.x = B.x; bus.position.y = B.parado > 0 ? 0 : Math.abs(Math.sin(t * 9)) * 0.03;

  // velitas que titilan
  const f = 4.5 + Math.sin(t * 13) * 0.6 + Math.sin(t * 7.3) * 0.6;
  llamas.forEach((m) => (m.emissiveIntensity = f));
  lucesVelas.forEach((l, i) => (l.intensity = 3 + Math.sin(t * 11 + i * 2) * 0.7 + Math.sin(t * 5.7 + i) * 0.5));
  faroles.forEach((m, i) => (m.emissiveIntensity = 2.1 + Math.sin(t * 6 + i) * 0.3));

  // alumbrados que corren
  if ((tLuces += dt) > 0.45) {
    tLuces = 0;
    const paso = Math.floor(t / 0.45);
    for (const g of guirnaldas) { for (let i = 0; i < g.count; i++) g.setColorAt(i, COLORES_LUZ[(i + paso) % COLORES_LUZ.length]); g.instanceColor.needsUpdate = true; }
  }
  if ((tTv += dt) > 8) { tTv = 0; siguienteMotivo(); }
  if (sonando && (tNotas += dt) > 0.7) { tNotas = 0; lluvia(radio.position.clone().setY(tope + 0.45), ["🎵", "🎶"], 1); }

  // peluches apachurrados
  for (const [obj, k] of apachurrados) {
    const k2 = k + dt * 3; apachurrados.set(obj, k2);
    const s = obj === papoi ? 0.85 : 0.8, a = Math.sin(k2 * Math.PI * 3) * (1 - k2) * 0.25;
    obj.scale.set(s * (1 + a), s * (1 - a), s * (1 + a));
    if (k2 >= 1) { obj.scale.setScalar(s); apachurrados.delete(obj); }
  }

  // partículas
  for (let i = particulas.length - 1; i >= 0; i--) {
    const p = particulas[i];
    p.vida -= dt; p.s.position.addScaledVector(p.v, dt); p.v.y -= dt * 0.6;
    p.s.material.opacity = Math.min(1, p.vida);
    if (p.vida <= 0) { scene.remove(p.s); p.s.material.dispose(); particulas.splice(i, 1); }
  }
  if (NCHISPAS) {
    const pos = chispas.attributes.position;
    for (let i = 0; i < NCHISPAS; i++) {
      let y = pos.getY(i) + dt * 0.25;
      if (y > 6) y = 0;
      pos.setY(i, y); pos.setX(i, pos.getX(i) + Math.sin(t + i) * dt * 0.1);
    }
    pos.needsUpdate = true;
  }

  composer.render();
});

// ---------- Entrada ----------
$("#cargando").textContent = "¡Ya están prendidas! 🕯️";
$("#empezar").hidden = false;
$("#empezar").focus();
$("#empezar").addEventListener("click", () => {
  $("#inicio").remove();
  poner(0);
  animar(acc.aplaude);
  lluvia(paula.position.clone().setY(1.5), ["💚", "🕯️", "💛"], 14);
  setTimeout(() => avisar("Toca el vasito de matcha 🍵 o el sushi 🍣 en la barra"), 3800);
});
