import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const $ = (s) => document.querySelector(s);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------- Radio: playlist oficial "Música de Diciembre" de Discos Fuentes en Spotify ----------
// (YouTube no sirve: Discos Fuentes bloquea sus videos fuera de YouTube. Con sesión de Spotify suenan completas; sin sesión, 30 s de cada una)
const MIX = { nombre: "Música de Diciembre — Discos Fuentes 🇨🇴" };
// El reproductor de Spotify es un iframe sin script (su API usa eval y la política de seguridad lo bloquea),
// así que no se sabe si está sonando: cuando Pau le da clic al reproductor se asume que puso música.
// shortcut: no detecta la pausa, cambiar a la API de Spotify si algún día deja de usar eval.
let sonando = false;
addEventListener("blur", () => setTimeout(() => {
  if (document.activeElement?.id === "spotify") { sonando = !sonando; compu.redibujar(); }
}));
function playPausa() { avisar("🎶 Dale play en el reproductor de Spotify de la esquina 👉"); $("#spotify").focus(); }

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
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b1430); // el cuarto flota como una maqueta
const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 200);
const celular = innerWidth < 768;
camera.position.set(...(celular ? [29.6, 14, 31.4] : [12.5, 7.2, 12.8]));
const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false; controls.enableDamping = true;
controls.minDistance = 6; controls.maxDistance = 45;
// Solo desde el lado abierto del cuarto (las dos paredes siempre quedan atrás).
controls.minAzimuthAngle = 0; controls.maxAzimuthAngle = Math.PI / 2;
controls.minPolarAngle = 0.2; controls.maxPolarAngle = Math.PI / 2;
controls.target.set(...(celular ? [-0.08, 3.3, -0.74] : [0.2, 2.6, -0.9]));

// Brillo de las luces (velitas, bombillos, ventanas) como en una foto de noche.
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.25;


addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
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
    s.position.copy(pos); s.scale.setScalar(0.4);
    scene.add(s);
    particulas.push({ s, v: V((Math.random() - 0.5) * 1.4, 1.2 + Math.random() * 1.2, (Math.random() - 0.5) * 1.4), vida: 1.6 });
  }
}


// ---------- El cuarto (Room Folio de Andrew Woan, licencia MIT) con las cosas de Pau ----------
const loader = new GLTFLoader();
loader.setDRACOLoader(new DRACOLoader().setDecoderPath("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/"));
const cargar = (n) => loader.loadAsync(`modelos/${n}.glb`);
const [gCuarto, gPaula, gLula, gItachi, gLimon, gPequenin, gPapoi, gPautroll, gBus] = await Promise.all(
  ["cuarto/cuarto", "paula-tripo", "gato-lula", "gato-itachi", "gato-limon", "gato-pequenin", "papoi", "pautroll", "bus-amb"].map(cargar));
const sombras = (root) => { root.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } }); return root; };

const interactivos = [];
const tocable = (obj, fn) => { obj.userData.accion = fn; interactivos.push(obj); return obj; };
const apachurrados = new Map();
const apachurrar = (obj) => { if (!apachurrados.has(obj)) apachurrados.set(obj, { k: 0, s: obj.scale.clone() }); };

// El cuarto viene con la luz ya "horneada" en 4 texturas de noche: se pinta sin luces, tal cual.
const texturas = {};
for (const n of ["First", "Second", "Third", "Fourth"]) {
  const t = new THREE.TextureLoader().load(`modelos/cuarto/${n.toLowerCase()}.webp`);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; texturas[n] = t;
}
// Cosas personales de la dueña original (su nombre, redes, fotos) y lo que reemplazan las cosas de Pau.
const QUITAR = /Name_Letter|About_Button|Contact_Button|My_Work_Button|GitHub|Twitter|YouTube|Kirby|Poro|Coffee_Mug|Headphones|Frame_|Fish_/;
const cuarto = gCuarto.scene, piezas = {};
cuarto.traverse((o) => {
  if (!o.isMesh) return;
  piezas[o.name] = o;
  if (QUITAR.test(o.name)) return void (o.visible = false);
  const set = ["First", "Second", "Third", "Fourth"].find((s) => o.name.includes(s));
  if (o.name.includes("Glass")) o.material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false });
  else if (o.name.includes("Water")) o.material = new THREE.MeshBasicMaterial({ color: 0x558bc8, transparent: true, opacity: 0.4, depthWrite: false });
  else o.material = new THREE.MeshBasicMaterial({ map: texturas[set] ?? null });
  o.material.toneMapped = false;
});
scene.add(cuarto);
const PISO = 0.5, K = 3.47; // el cuarto está a escala ×3.47 (un escritorio de 75 cm mide 2.6)
scene.background = new THREE.Color(0x2a2350);

// Luz para lo de Tripo (el cuarto no la necesita): violeta suave, lámpara cálida y el brillo de la compu.
scene.add(new THREE.HemisphereLight(0xd9c8ff, 0x3a2a55, 0.55));
const calida = new THREE.PointLight(0xffb070, 12, 14, 1.4); calida.position.set(0.5, 6, -0.5); scene.add(calida);
const pantallaLuz = new THREE.PointLight(0xb8a4ff, 5, 7, 1.5); pantallaLuz.position.set(-1.8, 4.5, -1.4); scene.add(pantallaLuz);
const frente = new THREE.DirectionalLight(0xffe2f0, 0.35); frente.position.set(12, 14, 12); scene.add(frente);

// ---------- La compu con las canciones navideñas ----------
const barras = Array.from({ length: 24 }, () => 0.2);
const compu = lienzo(640, 400, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#1d3b2a"); g.addColorStop(1, "#5a1a2a");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#ffe9a8"; ctx.font = "600 34px Fredoka, sans-serif"; ctx.textAlign = "center";
  ctx.fillText("🎄 Navidad con Pau 🎧", w / 2, 48);
  ctx.font = "600 26px Fredoka, sans-serif"; ctx.fillStyle = "#ffffff";
  ctx.fillText(`${sonando ? "▶" : "⏸"}  Música de Diciembre 🇨🇴`, w / 2, 112);
  ctx.font = "500 21px Fredoka, sans-serif"; ctx.fillStyle = "#d7e8d0";
  ["Discos Fuentes en Spotify", "🕯️ cumbias y parrandas", "de las de verdad", "pa' la noche de velitas 💚"].forEach((t, i) => ctx.fillText(t, w / 2, 165 + i * 32));
  if (!sonando) { ctx.fillStyle = "#ffe9a8"; ctx.fillText("toca la pantalla para ponerlo ▶", w / 2, 330); }
  barras.forEach((b, i) => { ctx.fillStyle = ["#ff5b6e", "#ffd23f", "#6ee08a"][i % 3]; const bh = b * 70; ctx.fillRect(40 + i * 23.5, h - 20 - bh, 16, bh); });
});
compu.tex.flipY = false; // las UV del modelo vienen de Blender
piezas.Screen.material = new THREE.MeshBasicMaterial({ map: compu.tex, toneMapped: false });
tocable(piezas.Screen, () => { playPausa(); lluvia(V(-2.2, 5.4, -1.5), ["🎵", "🎄", "🎶"], 8); });

// ---------- Letreros de la entrada: PAULA 💚 SEBAS ----------
const tablaTexto = (t) => letrero(t, { w: 640, h: 300, bg: "#8a5a3a", color: "#fff1d6", borde: "#5e3b24", fuente: 120 });
[["My_Work_Button_Third_Raycaster_Pointer_Hover", "Paula"], ["About_Button_Third_Raycaster_Pointer_Hover", "💚"], ["Contact_Button_Third_Raycaster_Pointer_Hover", "Sebas"]].forEach(([n, t]) => {
  const b = new THREE.Box3().setFromObject(piezas[n]), c = b.getCenter(V()), s = b.getSize(V());
  const p = plano(tablaTexto(t), s.z, s.y, b.max.x + 0.005, c.y, c.z, Math.PI / 2);
  p.material.toneMapped = false;
});

// ---------- Velitas en la ventana: PAULA arriba, SEBAS abajo ----------
const cielo = lienzo(512, 512, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#0a1038"); g.addColorStop(1, "#33285e");
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) { ctx.fillStyle = `rgba(255,255,255,${Math.random()})`; ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  ctx.fillStyle = "#fff4d0"; ctx.beginPath(); ctx.arc(w * 0.78, h * 0.18, 26, 0, 7); ctx.fill();
});
plano(cielo.tex, 3, 3.6, 1.25, 4.7, -4.9).material.toneMapped = false;
const LETRAS = {
  P: ["11110", "10001", "11110", "10000", "10000"], A: ["01110", "10001", "11111", "10001", "10001"],
  U: ["10001", "10001", "10001", "10001", "01110"], L: ["10000", "10000", "10000", "10000", "11111"],
  S: ["01111", "10000", "01110", "00001", "11110"], E: ["11111", "10000", "11110", "10000", "11111"],
  B: ["11110", "10001", "11110", "10001", "11110"],
};
const VEN = { x: 1.24, arriba: 5.65, abajo: 4.45, z: -4.2 }, PASO = 0.05, FILA = 0.12;
const puntos = [];
["PAULA", "SEBAS"].forEach((palabra, linea) => {
  [...palabra].forEach((l, i) => LETRAS[l].forEach((fila, r) => [...fila].forEach((b, c) => {
    if (b === "1") puntos.push([VEN.x + (i * 6 + c - 14) * PASO, (linea ? VEN.abajo : VEN.arriba) - r * FILA]);
  })));
});
const llamaMat = basica({ color: new THREE.Color(0xffa040).multiplyScalar(2) });
const COLORES_VELA = [0xfff3dc, 0xff7a95, 0xffd23f, 0x7fd17f, 0x6fb4ff];
function velitas(sitios, alto, r, colores = COLORES_VELA) {
  const n = sitios.length, m4 = new THREE.Matrix4();
  const cuerpos = new THREE.InstancedMesh(new THREE.CylinderGeometry(r, r * 1.05, 1, 10), toon(0xffffff), n);
  const llamas = new THREE.InstancedMesh(new THREE.ConeGeometry(r * 0.8, r * 2.8, 8), llamaMat, n);
  sitios.forEach(([x, y, z], i) => {
    const a = alto * (0.8 + Math.random() * 0.4);
    cuerpos.setMatrixAt(i, m4.compose(V(x, y + a / 2, z), new THREE.Quaternion(), V(1, a, 1)));
    cuerpos.setColorAt(i, new THREE.Color(colores[i % colores.length]));
    llamas.setMatrixAt(i, m4.makeTranslation(x, y + a + r * 1.4, z));
  });
  scene.add(cuerpos, llamas);
}
velitas(puntos.map(([x, y]) => [x, y, VEN.z]), 0.05, 0.016, [0xfff3dc]);
velitas(Array.from({ length: 10 }, (_, i) => [0.48 + i * 0.165, 3.4, -4.22]), 0.12, 0.028); // donde estaba el nombre, en el alféizar
const luzVentana = new THREE.PointLight(0xff9a3c, 6, 5, 1.5); luzVentana.position.set(VEN.x, 4.6, -3.5); scene.add(luzVentana);
const toqueVentana = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.6), basica({ transparent: true, opacity: 0, depthWrite: false }));
toqueVentana.position.set(VEN.x, 4.7, -4.1); scene.add(toqueVentana);
tocable(toqueVentana, () => { lluvia(V(VEN.x, 4.8, -3.6), ["🕯️", "💚", "💛"], 14); avisar("🕯️ Paula 💚 Sebas — feliz día de velitas"); });

// Afiche de Rauw Alejandro encima del que traía el cuarto (foto: Eric Alvarez, CC BY-SA 2.0, Wikimedia Commons).
let afiche;
const fotoRauw = new Image();
fotoRauw.crossOrigin = "anonymous";
fotoRauw.onload = () => afiche.redibujar();
fotoRauw.src = "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8c/Rauw_Alejandro_Vice_Versa_Tour.jpg/960px-Rauw_Alejandro_Vice_Versa_Tour.jpg";
afiche = lienzo(360, 640, (ctx, w, h) => {
  ctx.fillStyle = "#1a1030"; ctx.fillRect(0, 0, w, h);
  if (fotoRauw.complete && fotoRauw.naturalWidth) {
    const k = Math.max(w / fotoRauw.naturalWidth, 520 / fotoRauw.naturalHeight), fw = fotoRauw.naturalWidth * k;
    ctx.drawImage(fotoRauw, (w - fw) / 2, 0, fw, fotoRauw.naturalHeight * k);
  }
  const g = ctx.createLinearGradient(0, 380, 0, h); g.addColorStop(0, "rgba(26,16,48,0)"); g.addColorStop(0.4, "#1a1030");
  ctx.fillStyle = g; ctx.fillRect(0, 380, w, h - 380);
  ctx.textAlign = "center"; ctx.fillStyle = "#ff8fd8"; ctx.font = "600 52px Fredoka, sans-serif"; ctx.fillText("RAUW", w / 2, 560);
  ctx.fillStyle = "#fff"; ctx.font = "600 34px Fredoka, sans-serif"; ctx.fillText("ALEJANDRO", w / 2, 602);
});
plano(afiche.tex, 0.64, 1.12, -0.92, 4.6, -4.145).material.toneMapped = false;

// ---------- Luces de navidad: los bombillos del cuarto cambian de color ----------
const COLORES_LUZ = [0xff3b4e, 0xffd23f, 0x3bd16f, 0x4f8bff, 0xff8cf0].map((c) => new THREE.Color(c).multiplyScalar(1.5));
const bombillos = Object.keys(piezas).filter((n) => n.startsWith("Bulb_")).sort().map((n) => {
  piezas[n].material = basica({ color: 0xffffff }); piezas[n].material.toneMapped = false; return piezas[n];
});
const guirnaldas = [];
function guirnalda(a, b, comba, n) {
  const g = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 8, 6), basica({ color: 0xffffff }), n), pts = [], m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), p = a.clone().lerp(b, t); p.y -= Math.sin(Math.PI * t) * comba;
    g.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)); g.setColorAt(i, COLORES_LUZ[i % COLORES_LUZ.length]); pts.push(p);
  }
  scene.add(g, new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2e4a2e })));
  guirnaldas.push(g);
}
guirnalda(V(-3.15, 7.0, 1.9), V(-3.15, 7.0, -3.9), 0.35, 30);  // pared de la compu
guirnalda(V(-3.1, 7.0, -3.95), V(3.0, 7.0, -3.95), 0.35, 30);  // pared de la ventana

// ---------- Cama de gatos en el tapete, con los tres durmiendo ----------
const CAMITA = V(1.35, PISO, 0.15);
{
  const cojin = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.12, 40), toon(0xf6c6d6, { roughness: 0.95 }));
  cojin.position.set(CAMITA.x, PISO + 0.06, CAMITA.z); cojin.receiveShadow = true; scene.add(cojin);
  const borde = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.2, 14, 40), toon(0xe98aa5, { roughness: 0.95 }));
  borde.rotation.x = Math.PI / 2; borde.position.set(CAMITA.x, PISO + 0.16, CAMITA.z); borde.castShadow = borde.receiveShadow = true; scene.add(borde);
}
// Los gatos de Tripo vienen de pie: se acuestan de lado hechos bolita (lomo curvo, patas recogidas), como gato dormido.
function enroscar(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), partes = [];
  root.traverse((o) => { if (o.isMesh) partes.push(o); });
  const g = new THREE.Group(), caja = new THREE.Box3();
  const geos = partes.map((m) => { const geo = m.geometry.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld)); geo.computeBoundingBox(); caja.union(geo.boundingBox); return geo; });
  const t = caja.getSize(V()), c = caja.getCenter(V()), largoX = t.x >= t.z, L = Math.max(t.x, t.z);
  const GIRO = 0.55 * Math.PI, R = L / (2 * GIRO), panza = caja.min.y + t.y * 0.45, medio = caja.min.y + t.y * 0.6;
  geos.forEach((geo, k) => {
    const P = geo.attributes.position, N = geo.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i) - c.x, z = P.getZ(i) - c.z;
      let y = P.getY(i);
      const a = largoX ? x : z, b = largoX ? z : -x; // giro propio (no espejo) para que las caras no se volteen
      if (y < panza) y = panza - (panza - y) * 0.12; // patas recogidas
      const yr = y - medio, th = (a / (L / 2)) * GIRO, rr = R + yr; // se curva el lomo hacia afuera
      const a2 = rr * Math.sin(th), y2 = -R + rr * Math.cos(th);
      P.setXYZ(i, a2, b * 1.7, -y2); // y luego se acuesta de lado (más gordito: de lado queda muy plano)
      if (N) {
        const na = largoX ? N.getX(i) : N.getZ(i), nb = largoX ? N.getZ(i) : -N.getX(i), ny = N.getY(i);
        const na2 = na * Math.cos(th) + ny * Math.sin(th), ny2 = -na * Math.sin(th) + ny * Math.cos(th);
        N.setXYZ(i, na2, nb, -ny2);
      }
    }
    P.needsUpdate = true; if (N) N.needsUpdate = true;
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, partes[k].material); g.add(m);
  });
  return g;
}
function acostar(obj, piso) { // los gatos de Tripo vienen de pie: se acuestan de lado
  const m = obj.children[0], t = medir(m).getSize(V());
  if (t.x > t.z) m.rotation.x = Math.PI / 2; else m.rotation.z = Math.PI / 2;
  obj.position.y += piso - medir(obj).min.y;
}
const gatos = [
  { nombre: "Itachi", g: gItachi, d: [-0.3, -0.35], giro: 0.3 },
  { nombre: "Limón", g: gLimon, d: [0.38, 0.05], giro: -1.4 },
  { nombre: "Pequeñín", g: gPequenin, d: [-0.3, 0.4], giro: 2.6 },
].map((d, i) => {
  const obj = ajustar(enroscar(d.g.scene), { largo: 1.0 });
  obj.position.set(CAMITA.x + d.d[0], PISO + 0.12, CAMITA.z + d.d[1]); obj.rotation.y = d.giro;
  tocable(obj, () => { apachurrar(obj); lluvia(obj.position.clone().add(V(0, 0.6, 0)), ["💛", "🐾"], 6); avisar(`Mrrr… ${d.nombre} sigue dormidito 💤`); });
  return { obj, base: obj.scale.y, i };
});

// ---------- Peluches: Papoi y Pautroll donde estaba Kirby; el bus junto a ellos ----------
function peluche(g, alto, x, z, giro, msg, emojis) {
  const p = ajustar(sombras(g.scene), { alto });
  p.position.set(x, PISO, z); p.rotation.y = giro;
  tocable(p, () => { apachurrar(p); lluvia(p.position.clone().add(V(0, alto + 0.2, 0)), emojis, 8); avisar(msg); });
  return p;
}
peluche(gPapoi, 1.05, 1.0, -2.2, 0.6, "¡Papoi! 💛 la más gritona y la más linda", ["💛", "😚"]);
peluche(gPautroll, 1.15, 1.85, -2.0, 0.4, "Pautroll en modo cara seria 😌💖", ["💖", "🌸"]);
{
  const bus = ajustar(sombras(gBus.scene), { largo: 0.8 });
  const encima = new THREE.Raycaster(V(-2.6, 10, 0.5), V(0, -1, 0)).intersectObject(cuarto)[0];
  bus.position.set(-2.6, encima ? encima.point.y : 2.28, 0.5); bus.rotation.y = 0.25; // encima de la cajonera
  tocable(bus, () => { apachurrar(bus); lluvia(bus.position.clone().add(V(0, 0.9, 0)), ["🚌", "💛"], 6); avisar("🚌 Bucaramanga ⇄ Piedecuesta: ¡súbase que hay puesto!"); });
}

// ---------- Matcha y sushi en el escritorio ----------
const MESA_Y = 3.09;
const vasito = new THREE.Group();
cilindro(0.06, 0.047, 0.18, toon(0xffffff, { transparent: true, opacity: 0.45 }), 0, 0.09, 0, vasito);
cilindro(0.055, 0.044, 0.12, 0x8db255, 0, 0.065, 0, vasito);
cilindro(0.057, 0.055, 0.035, 0xf4f0e0, 0, 0.145, 0, vasito);
cilindro(0.01, 0.01, 0.15, 0x2e7d32, 0.015, 0.22, 0, vasito).rotation.z = -0.15;
vasito.scale.setScalar(K * 0.75); vasito.position.set(-1.6, MESA_Y, -0.32); scene.add(vasito);
tocable(vasito, () => { apachurrar(vasito); lluvia(vasito.position.clone().add(V(0, 0.7, 0)), ["💚", "🍵"], 10); avisar("Mmm… matcha 🍵💚 el favorito de mi churca"); });
const sushi = new THREE.Group(), bocados = [];
caja(0.42, 0.025, 0.22, 0x2b2b2b, 0, 0.012, 0, sushi);
for (let i = 0; i < 4; i++) {
  const x = -0.14 + i * 0.095;
  const maki = new THREE.Group(); maki.position.set(x, 0, -0.045); sushi.add(maki);
  cilindro(0.038, 0.038, 0.042, 0x1f3b1f, 0, 0.046, 0, maki); cilindro(0.03, 0.03, 0.043, 0xffffff, 0, 0.047, 0, maki); esfera(0.015, 0xff7f50, 0, 0.068, 0, maki);
  const n = caja(0.075, 0.03, 0.042, 0xffffff, x, 0.04, 0.05, sushi); caja(0.085, 0.015, 0.046, 0xff8a5c, 0, 0.022, 0, n);
  bocados.push(n, maki);
}
sushi.scale.setScalar(K * 0.75); sushi.position.set(-2.1, MESA_Y, 0.3); sushi.rotation.y = Math.PI / 2; scene.add(sushi);
let comidos = 0;
tocable(sushi, () => {
  if (comidos === bocados.length) { bocados.forEach((b) => (b.visible = true)); comidos = 0; return avisar("¡Llegó más sushi! 🍣"); }
  bocados[comidos++].visible = false;
  lluvia(sushi.position.clone().add(V(0, 0.5, 0)), ["🍣", "😋"], 6); avisar("Ñam 🍣 ¡sushi para la más linda!");
});

// ---------- Pau en la silla, de frente al cuarto, escuchando música ----------
// La silla mira al escritorio; se gira sobre su centro para que Pau quede de frente.
const MIRA = 0.75; // hacia donde está la cámara
const sillaTop = piezas.Chair_Top_Fourth;
{
  const c0 = new THREE.Box3().setFromObject(sillaTop).getCenter(V());
  sillaTop.rotation.y += MIRA + Math.PI / 2;
  sillaTop.updateMatrixWorld(true);
  const c1 = new THREE.Box3().setFromObject(sillaTop).getCenter(V());
  sillaTop.position.x += c0.x - c1.x; sillaTop.position.z += c0.z - c1.z; // (ojo: el padre no tiene escala)
}
cuarto.updateMatrixWorld(true);
const cajaSilla = new THREE.Box3().setFromObject(sillaTop), SILLA = cajaSilla.getCenter(V());
// Altura del cojín: un rayo hacia abajo un poco delante del centro (para no pegarle al espaldar).
const rayo = new THREE.Raycaster(V(SILLA.x + Math.sin(MIRA) * 0.2, cajaSilla.max.y + 1, SILLA.z + Math.cos(MIRA) * 0.2), V(0, -1, 0));
const ASIENTO = rayo.intersectObject(sillaTop)[0]?.point.y ?? 2.4;

const paulaModelo = sombras(gPaula.scene);
const paula = ajustar(paulaModelo, { alto: 1.62 * K * 0.8 }); // un poco más pequeña, como los muñecos del cuarto
const hueso = (n) => paulaModelo.getObjectByName(`mixamorig:${n}`) || paulaModelo.getObjectByName(`mixamorig${n}`);
const cabeza = hueso("Head");

// Audífonos de diadema rosados, colgados del hueso de la cabeza en la pose de T (antes de animar).
scene.updateMatrixWorld(true);
const audifonos = new THREE.Group();
{
  const rosa = toon(0xff8fb8, { roughness: 0.4 }), blanco = toon(0xffffff, { roughness: 0.4 }), R = 0.25;
  audifonos.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.018, 8, 24, Math.PI), rosa));
  for (const s of [-1, 1]) {
    const copa = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.06, 20), rosa);
    copa.rotation.z = Math.PI / 2; copa.position.set(s * R, -0.01, 0); audifonos.add(copa);
    const cojin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 20), blanco);
    cojin.rotation.z = Math.PI / 2; cojin.position.set(s * (R - 0.03), -0.01, 0); audifonos.add(cojin);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), basica({ color: new THREE.Color(0xff5fa2).multiplyScalar(1.3) }));
    led.position.set(s * (R + 0.03), -0.01, 0.02); audifonos.add(led);
  }
  audifonos.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const pc = paula.worldToLocal(cabeza.getWorldPosition(V()));
  audifonos.position.copy(paula.localToWorld(V(pc.x, pc.y + 0.1 * K * 0.8, pc.z)));
  audifonos.quaternion.copy(paula.getWorldQuaternion(new THREE.Quaternion()));
  audifonos.scale.setScalar(K * 0.8);
  scene.add(audifonos); cabeza.attach(audifonos);
}
const mixer = new THREE.AnimationMixer(paulaModelo);
mixer.clipAction(gPaula.animations[0]).play();
mixer.update(1.2);
paula.rotation.y = MIRA;
paula.updateMatrixWorld(true);
{
  const c = hueso("Hips").getWorldPosition(V());
  paula.position.x += SILLA.x - c.x; paula.position.z += SILLA.z - c.z;
  paula.position.y += ASIENTO + 0.1 * K * 0.8 - c.y;
}
tocable(paula, () => { lluvia(cabeza.getWorldPosition(V()).add(V(0, 0.9, 0)), ["💖", "🎧", "🎶"], 10); avisar(sonando ? `🎧 Pau escuchando: ${MIX.nombre}` : "🎧 Toca la compu para ponerle música a Pau"); });

// Lula durmiendo en las piernas de Pau.
paula.updateMatrixWorld(true);
const lula = ajustar(enroscar(gLula.scene), { largo: 1.0 });
{
  const muslos = ["LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg"].map((n) => hueso(n).getWorldPosition(V()));
  const regazo = muslos.reduce((a, b) => a.add(b), V()).multiplyScalar(0.25);
  lula.position.set(regazo.x, regazo.y + 0.02, regazo.z); lula.rotation.y = MIRA;
}
tocable(lula, () => { apachurrar(lula); lluvia(lula.position.clone().add(V(0, 0.8, 0)), ["💛", "😽"], 8); avisar("Lula ronronea en las piernas de Pau 💛"); });
gatos.push({ obj: lula, base: lula.scale.y, i: 3 });

// ---------- Arbolito de navidad en la esquina ----------
const arbol = new THREE.Group(); arbol.position.set(-0.7, 1.21, 1.15); scene.add(arbol); // sobre el banquito donde estaba la pecera
cilindro(0.07, 0.09, 0.3, 0x6b4226, 0, 0.15, 0, arbol);
cilindro(0.26, 0.2, 0.22, 0xc0392b, 0, 0.11, 0, arbol);
const verde = toon(0x2f7d4a, { roughness: 0.9 }), adornos = [];
[[0.75, 0.75, 0.55], [0.6, 0.65, 1.0], [0.42, 0.55, 1.4]].forEach(([r, h, y]) => {
  const cono = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), verde);
  cono.position.set(0, y, 0); cono.castShadow = true; arbol.add(cono);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + y; adornos.push(V(Math.sin(a) * r * 0.82, y - h * 0.32, Math.cos(a) * r * 0.82)); }
});
adornos.forEach((p, i) => i % 2 && esfera(0.045, [0xc0392b, 0xf2c14e, 0x4f8bff][i % 3], p.x, p.y, p.z, arbol));
const lucesArbol = new THREE.InstancedMesh(new THREE.SphereGeometry(0.025, 8, 6), basica({ color: 0xffffff }), adornos.length);
adornos.forEach((p, i) => { lucesArbol.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y + 0.08, p.z)); lucesArbol.setColorAt(i, COLORES_LUZ[i % 5]); });
arbol.add(lucesArbol); guirnaldas.push(lucesArbol);
const estrella = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), basica({ color: new THREE.Color(0xffd23f).multiplyScalar(1.8) }));
estrella.position.set(0, 1.95, 0); arbol.add(estrella);
for (const [dx, dz, c, s] of [[0.5, 0.3, 0xe74c6f, 0.26], [-0.1, 0.62, 0x4f8bff, 0.2], [0.6, -0.35, 0xf2c14e, 0.22]]) {
  const regalo = caja(s, s * 0.8, s, c, dx, s * 0.4, dz, arbol);
  caja(s + 0.01, s * 0.8 + 0.01, 0.04, 0xffffff, 0, 0, 0, regalo);
}
arbol.scale.setScalar(0.85);
const luzArbol = new THREE.PointLight(0xffc46b, 3, 5, 1.5); luzArbol.position.set(-0.4, 2.6, 1.6); scene.add(luzArbol);
const toqueArbol = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2, 8), basica({ transparent: true, opacity: 0, depthWrite: false }));
toqueArbol.position.set(0, 1, 0); arbol.add(toqueArbol);
let lucesRapidas = false;
tocable(toqueArbol, () => { lucesRapidas = !lucesRapidas; lluvia(estrella.getWorldPosition(V()), ["⭐", "🎄", "✨"], 10); avisar(lucesRapidas ? "🎄 ¡Luces en modo fiesta!" : "🎄 Luces tranquilitas"); });

// ---------- El piano suena (sintetizador del navegador) ----------
let audio;
function nota(frec) {
  audio ||= new AudioContext();
  const t = audio.currentTime, o = audio.createOscillator(), o2 = audio.createOscillator(), v = audio.createGain();
  o.type = "triangle"; o.frequency.value = frec; o2.type = "sine"; o2.frequency.value = frec * 2;
  v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.35, t + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
  o.connect(v); o2.connect(v); v.connect(audio.destination);
  o.start(t); o2.start(t); o.stop(t + 1.5); o2.stop(t + 1.5);
}
const SEMITONO = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
const teclasAbajo = new Map();
for (const [n, m] of Object.entries(piezas)) {
  const k = n.match(/^([A-G]#?)([12])_Key/);
  if (!k) continue;
  const midi = 60 + (Number(k[2]) - 1) * 12 + SEMITONO[k[1]], y0 = m.position.y;
  tocable(m, () => {
    nota(440 * 2 ** ((midi - 69) / 12));
    m.position.y = y0 - 0.04; teclasAbajo.set(m, [y0, 0.18]);
    lluvia(m.getWorldPosition(V()).add(V(0, 0.4, 0)), ["🎵", "🎶"], 1);
  });
}

// ---------- Clics ----------
const raycaster = new THREE.Raycaster(), puntero = new THREE.Vector2();
let inicio = null;
renderer.domElement.addEventListener("pointerdown", (e) => (inicio = [e.clientX, e.clientY]));
renderer.domElement.addEventListener("pointerup", (e) => {
  if (!inicio || Math.hypot(e.clientX - inicio[0], e.clientY - inicio[1]) > 6) return; // fue arrastre de cámara
  puntero.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(puntero, camera);
  let o = raycaster.intersectObjects(interactivos, true)[0]?.object;
  while (o && !o.userData.accion) o = o.parent;
  o?.userData.accion();
});
renderer.domElement.addEventListener("pointermove", (e) => {
  puntero.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(puntero, camera);
  renderer.domElement.style.cursor = raycaster.intersectObjects(interactivos, true).length ? "pointer" : "";
});

// ---------- Bucle ----------
const reloj = new THREE.Clock();
let tLuces = 0, tNotas = 0, tCompu = 0, tZzz = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(reloj.getDelta(), 0.05), t = reloj.elapsedTime;
  mixer.update(dt);
  if (sonando && !reduce) cabeza.rotation.x += Math.sin(t * Math.PI * 2 * 1.1) * 0.07; // mueve la cabeza al ritmo

  const f = 1 + Math.sin(t * 13) * 0.12 + Math.sin(t * 7.3) * 0.1; // velitas que titilan
  llamaMat.color.setRGB(1, 0.63, 0.25).multiplyScalar(2 * f);
  luzVentana.intensity = 3 * f;

  if ((tLuces += dt) > (lucesRapidas ? 0.15 : 0.6)) {
    tLuces = 0;
    const paso = Math.floor(t / 0.15);
    for (const g of guirnaldas) { for (let i = 0; i < g.count; i++) g.setColorAt(i, COLORES_LUZ[(i + paso) % 5]); g.instanceColor.needsUpdate = true; }
    bombillos.forEach((b, i) => b.material.color.copy(COLORES_LUZ[(i + paso) % 5]));
  }
  estrella.rotation.y += dt;

  for (const g of gatos) if (!apachurrados.has(g.obj)) g.obj.scale.y = g.base * (1 + Math.sin(t * 1.6 + g.i * 2) * 0.035); // respiran
  if ((tZzz += dt) > 2.2) { tZzz = 0; const g = gatos[Math.floor(Math.random() * gatos.length)]; lluvia(g.obj.position.clone().add(V(0, 0.5, 0)), ["💤"], 1); }

  if (sonando && (tNotas += dt) > 0.9) { tNotas = 0; lluvia(audifonos.getWorldPosition(V()).add(V(0, 0.6, 0)), ["🎵", "🎶"], 1); }
  if (sonando && (tCompu += dt) > 0.2) {
    tCompu = 0;
    barras.forEach((_, i) => (barras[i] = sonando ? 0.25 + Math.abs(Math.sin(t * (2 + i * 0.37) + i)) * 0.75 : 0.12));
    compu.redibujar();
  }

  for (const [m, a] of teclasAbajo) { a[1] -= dt; if (a[1] <= 0) { m.position.y = a[0]; teclasAbajo.delete(m); } }
  for (const [obj, a] of apachurrados) {
    a.k += dt * 3; const w = Math.sin(a.k * Math.PI * 3) * (1 - a.k) * 0.22;
    obj.scale.set(a.s.x * (1 + w), a.s.y * (1 - w), a.s.z * (1 + w));
    if (a.k >= 1) { obj.scale.copy(a.s); apachurrados.delete(obj); }
  }
  for (let i = particulas.length - 1; i >= 0; i--) {
    const p = particulas[i];
    p.vida -= dt; p.s.position.addScaledVector(p.v, dt); p.v.y -= dt * 0.6;
    p.s.material.opacity = Math.min(1, p.vida);
    if (p.vida <= 0) { scene.remove(p.s); p.s.material.dispose(); particulas.splice(i, 1); }
  }
  controls.update();
  renderer.render(scene, camera);
});

// ---------- Entrada ----------
$("#cargando").textContent = "¡Ya están prendidas! 🕯️";
$("#empezar").hidden = false;
$("#empezar").focus();
$("#empezar").addEventListener("click", () => {
  $("#inicio").remove();
  playPausa();
  lluvia(V(VEN.x, 4.8, -3.6), ["💚", "🕯️", "💛"], 14);
}, { once: true });
