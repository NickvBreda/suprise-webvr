import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { puzzles } from './puzzles.js';

// ---------- Instellingen ----------
const TABLE_Y = 0.8;                 // hoogte van het midden van het tafelblad
const TABLE_TOP = TABLE_Y + 0.025;   // bovenkant tafelblad
const TABLE_CENTER_Z = -0.9;
const TABLE_HALF_W = 1.3;
const TABLE_MIN_Z = -1.7;
const TABLE_MAX_Z = -0.1;
const ASSEMBLY_SIZE = 0.45;          // grootste afmeting van het samengestelde object (m)
const ASSEMBLY_X = 0;
const ASSEMBLY_Z = -1.2;             // waar het ingebouwde object op de tafel staat
const SNAP_DIST_XZ = 0.1;            // hoe dichtbij (horizontaal) om te snappen
const SNAP_DIST_Y = 0.1;             // hoe dichtbij (verticaal) om te snappen
const LIFT_Y = TABLE_TOP + 0.3;      // hoogte waarop een stukje wordt opgetild (desktop)
const ROT_STEP = THREE.MathUtils.degToRad(15);   // draaistap per scrollklik / Q-E
const SNAP_ANGLE = THREE.MathUtils.degToRad(30); // hoe precies gedraaid moet het stukje zijn
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const HEIGHT_STEP = 0.02;                        // hoogtestap per R/F-druk (desktop)

// Desktop: hoogte van het vastgehouden stuk aanpassen, niet onder het tafelblad.
function changeHeight(obj, dy) {
  obj.position.y = THREE.MathUtils.clamp(obj.position.y + dy, obj.userData.restY, 1.8);
}

const statusEl = document.getElementById('status');
const statusText = (t) => { statusEl.textContent = t; };

// ---------- Renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);
document.body.appendChild(VRButton.createButton(renderer));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b2430);

// Draaibare opstelling: de rig staat in het midden van de tafel, de user-groep
// is de plek van de kijker. Draai de rig om de puzzel van alle kanten te zien.
const rig = new THREE.Group();
rig.position.set(0, 0, TABLE_CENTER_Z);
scene.add(rig);
const user = new THREE.Group();
user.position.set(0, 0, 1.5);
rig.add(user);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 100);
camera.position.set(0, 1.5, 0);                     // desktop-kijkpositie; in VR bepaalt de headset de camera
camera.rotation.x = -Math.atan2(1.5 - TABLE_Y, 1.5); // kijk schuin omlaag naar de tafel
user.add(camera);

scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(2, 4, 2);
sun.castShadow = true;
scene.add(sun);

// ---------- Omgeving ----------
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(20, 20),
  new THREE.MeshStandardMaterial({ color: 0x2a3340 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const table = new THREE.Mesh(
  new THREE.BoxGeometry(TABLE_HALF_W * 2, 0.05, TABLE_MAX_Z - TABLE_MIN_Z),
  new THREE.MeshStandardMaterial({ color: 0x7a5c3e, roughness: 0.8 })
);
table.position.set(0, TABLE_Y, TABLE_CENTER_Z);
table.receiveShadow = true;
scene.add(table);

// ---------- Puzzel laden ----------
const loader = new GLTFLoader();
const gltfCache = new Map();          // url -> Promise<gltf>, zodat elk bestand maar één keer laadt

let pieces = [];                      // alle puzzelstukjes (Object3D met userData.piece = true)
let ghostGroup = null;                // omtrekken waar elk stukje hoort
let loadToken = 0;                    // voorkomt dat een oud laadverzoek een nieuw puzzel overschrijft
let mouseDrag = null;                 // { obj, offset } tijdens slepen met de muis
let orbit = null;                     // { startX, startYaw } tijdens draaien van de puzzel met de muis

function base64ToArrayBuffer(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

// .glb laadt direct; .json bevat het GLB als base64 (nodig voor de artifact-viewer).
function loadGltf(url) {
  if (!gltfCache.has(url)) {
    let p;
    if (url.endsWith('.json')) {
      p = fetch(url)
        .then((r) => r.json())
        .then((d) => new Promise((resolve, reject) =>
          loader.parse(base64ToArrayBuffer(d.glb_base64), '', resolve, reject)));
    } else {
      p = loader.loadAsync(url);
    }
    gltfCache.set(url, p);
  }
  return gltfCache.get(url);
}

function clearPuzzle() {
  pieces.forEach((p) => scene.remove(p));
  pieces = [];
  if (ghostGroup) { scene.remove(ghostGroup); ghostGroup = null; }
  mouseDrag = null;
}

async function buildPuzzle(puzzle) {
  const token = ++loadToken;
  statusText(`Laden: ${puzzle.name}…`);

  let gltf;
  try {
    gltf = await loadGltf(puzzle.file);
  } catch (err) {
    console.error(err);
    statusText('Kon het model niet laden. Draait de app via een lokale server?');
    return;
  }
  if (token !== loadToken) return; // er is intussen een andere puzzel gekozen

  clearPuzzle();

  // Het object is het eerste kind van de GLB-scène; zijn kinderen zijn de stukjes.
  const obj = gltf.scene.children[0].clone(true);
  const asm = new THREE.Group();
  asm.add(obj);

  // Schaal het object zodat het past op de tafel en plaats het op het tafelblad.
  obj.updateMatrixWorld(true);
  const size0 = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
  const maxDim = Math.max(size0.x, size0.y, size0.z) || 1;
  asm.scale.setScalar(ASSEMBLY_SIZE / maxDim);
  asm.updateMatrixWorld(true);
  const wb = new THREE.Box3().setFromObject(asm);
  const center = wb.getCenter(new THREE.Vector3());
  asm.position.set(ASSEMBLY_X - center.x, TABLE_TOP - wb.min.y, ASSEMBLY_Z - center.z);
  asm.updateMatrixWorld(true);

  ghostGroup = new THREE.Group();
  scene.add(ghostGroup);

  // Maak van elk onderdeel een los stukje in de scène.
  for (const part of [...obj.children]) {
    part.updateMatrixWorld(true);

    const target = part.getWorldPosition(new THREE.Vector3());
    const targetQuat = part.getWorldQuaternion(new THREE.Quaternion());
    const pbox = new THREE.Box3().setFromObject(part);
    const psize = pbox.getSize(new THREE.Vector3());
    const pcenter = pbox.getCenter(new THREE.Vector3());
    const lowOffset = pbox.min.y - target.y;   // afstand van oorsprong tot de onderkant

    scene.attach(part); // los van het object, wereldpositie blijft behouden

    const ghost = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(psize.x, psize.y, psize.z)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 })
    );
    ghost.position.copy(pcenter);
    ghostGroup.add(ghost);

    part.userData = {
      piece: true,
      target: target.clone(),
      targetQuat: targetQuat.clone(),
      ghost,
      restY: TABLE_TOP - lowOffset,
      home: new THREE.Vector3(),
      locked: false
    };
    part.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(part);
    pieces.push(part);
  }

  scatter();
}

// Leg alle stukjes in een raster aan de voorkant van de tafel.
function scatter() {
  pieces.forEach((p, i) => {
    const ud = p.userData;
    const col = i % 4;
    const row = Math.floor(i / 4);
    ud.home.set(-0.825 + col * 0.55, ud.restY, -0.45 - row * 0.3);
    ud.locked = false;
    ud.ghost.visible = true;
    p.position.copy(ud.home);
    applyYaw(p, Math.random() * Math.PI * 2); // start willekeurig gedraaid
  });
  mouseDrag = null;
  updateStatus();
}

function updateStatus() {
  const left = pieces.filter((p) => !p.userData.locked).length;
  statusText(left === 0
    ? 'Gefeliciteerd, het object staat compleet op de tafel!'
    : `Nog ${left} stukje(s) te plaatsen van ${pieces.length}.`);
}

function freePieces() {
  return pieces.filter((p) => !p.userData.locked);
}

// Staat dit stuk dichtbij genoeg op zijn juiste plek (positie en hoek)?
function isNear(obj) {
  const ud = obj.userData;
  const p = obj.getWorldPosition(new THREE.Vector3());
  const q = obj.getWorldQuaternion(new THREE.Quaternion());
  return Math.hypot(p.x - ud.target.x, p.z - ud.target.z) < SNAP_DIST_XZ
    && Math.abs(p.y - ud.target.y) < SNAP_DIST_Y
    && q.angleTo(ud.targetQuat) < SNAP_ANGLE;
}

// Hoogte van de oorsprong waarop dit stuk moet rusten: op de tafel of op het hoogste
// vastgezette stuk eronder (footprint in x/z).
function restOriginY(obj) {
  obj.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj);
  const low = b.min.y - obj.position.y;
  let top = TABLE_TOP;
  for (const p of pieces) {
    const ud = p.userData;
    if (p === obj || !ud.locked || !ud.bbox) continue;
    const pb = ud.bbox;
    if (pb.max.x < b.min.x || pb.min.x > b.max.x || pb.max.z < b.min.z || pb.min.z > b.max.z) continue;
    top = Math.max(top, pb.max.y);
  }
  return top - low;
}

// Draai een stukje om de verticale as. yaw = 0 betekent: goed gedraaid (targetQuat).
function applyYaw(piece, yaw) {
  const ud = piece.userData;
  ud.yaw = yaw;
  piece.quaternion
    .setFromAxisAngle(Y_AXIS, yaw)
    .multiply(ud.targetQuat);
}

// Zoek het puzzelstukje dat bij de geraakte mesh hoort.
function pieceFromHits(hits) {
  if (!hits.length) return null;
  let o = hits[0].object;
  while (o && !(o.userData && o.userData.piece)) o = o.parent;
  return o || null;
}

// ---------- Loslaten en snappen (gedeeld door desktop en VR) ----------
function release(obj) {
  scene.attach(obj); // terug naar de scène, wereldpositie blijft behouden
  const ud = obj.userData;
  const p = obj.position;
  const t = ud.target;

  if (isNear(obj)) {
    // Op de juiste plek en goed gedraaid: vastzetten
    p.copy(t);
    applyYaw(obj, 0);
    obj.updateMatrixWorld(true);
    ud.bbox = new THREE.Box3().setFromObject(obj);
    ud.locked = true;
    ud.ghost.visible = false;
  } else if (Math.abs(p.x) > TABLE_HALF_W || p.z > TABLE_MAX_Z || p.z < TABLE_MIN_Z) {
    // Naast de tafel: terug naar de startpositie
    p.copy(ud.home);
  } else {
    // Loslaten: zakt op het hoogste oppervlak eronder (tafel of vastgezet stuk)
    p.y = restOriginY(obj);
  }
  updateStatus();
}

// ---------- Desktop: muis / touch ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LIFT_Y);
const planeHit = new THREE.Vector3();

function setRayFromPointer(e) {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
}

const canvas = renderer.domElement;

canvas.addEventListener('pointerdown', (e) => {
  setRayFromPointer(e);
  const obj = pieceFromHits(raycaster.intersectObjects(freePieces(), true));
  if (!obj) {
    // Geen stukje geraakt: sleep over de achtergrond om de puzzel te draaien
    orbit = { startX: e.clientX, startYaw: rig.rotation.y };
    canvas.setPointerCapture(e.pointerId);
    return;
  }

  obj.position.y = Math.max(LIFT_Y, obj.position.y);
  if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
    mouseDrag = {
      obj,
      offset: new THREE.Vector3(obj.position.x - planeHit.x, 0, obj.position.z - planeHit.z)
    };
  }
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (orbit) {
    rig.rotation.y = orbit.startYaw + (e.clientX - orbit.startX) * 0.01;
    return;
  }
  if (!mouseDrag) return;
  setRayFromPointer(e);
  if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
    mouseDrag.obj.position.x = planeHit.x + mouseDrag.offset.x;
    mouseDrag.obj.position.z = planeHit.z + mouseDrag.offset.z;
  }
});

canvas.addEventListener('pointerup', () => {
  if (orbit) { orbit = null; return; }
  if (!mouseDrag) return;
  const obj = mouseDrag.obj;
  mouseDrag = null;
  release(obj);
});

// Draaien op desktop: scrollwiel (over een stukje of het gepakte stukje) en Q/E.
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  let obj = mouseDrag ? mouseDrag.obj : null;
  if (!obj) {
    setRayFromPointer(e);
    obj = pieceFromHits(raycaster.intersectObjects(freePieces(), true));
  }
  if (obj) applyYaw(obj, obj.userData.yaw + Math.sign(e.deltaY) * ROT_STEP);
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') rig.rotation.y -= ROT_STEP;
  if (e.key === 'ArrowRight') rig.rotation.y += ROT_STEP;
  if (!mouseDrag) return;
  if (e.key === 'r' || e.key === 'R') changeHeight(mouseDrag.obj, HEIGHT_STEP);
  if (e.key === 'f' || e.key === 'F') changeHeight(mouseDrag.obj, -HEIGHT_STEP);
  if (e.key === 'q' || e.key === 'Q') applyYaw(mouseDrag.obj, mouseDrag.obj.userData.yaw - ROT_STEP);
  if (e.key === 'e' || e.key === 'E') applyYaw(mouseDrag.obj, mouseDrag.obj.userData.yaw + ROT_STEP);
});

// ---------- VR: Quest-controllers ----------
const rayGeom = new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(0, 0, -1)
]);

const controllers = [];
for (let i = 0; i < 2; i++) {
  const controller = renderer.xr.getController(i);
  user.add(controller); // volgt de kijker bij het draaien van de rig

  const ray = new THREE.Line(rayGeom, new THREE.LineBasicMaterial({ color: 0xffffff }));
  ray.scale.z = 2;
  controller.add(ray);

  controller.userData.held = null;
  controllers.push(controller);

  // Gamepad van de controller (joystick) voor het draaien van een vastgehouden stukje
  controller.addEventListener('connected', (e) => { controller.userData.gamepad = e.data.gamepad; });
  controller.addEventListener('disconnected', () => { controller.userData.gamepad = null; });

  controller.addEventListener('selectstart', () => {
    if (controller.userData.held) return;
    const tempMatrix = new THREE.Matrix4().extractRotation(controller.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);

    const obj = pieceFromHits(raycaster.intersectObjects(freePieces(), true));
    if (obj) {
      controller.attach(obj); // volgt de controller, behoudt wereldpositie
      controller.userData.held = obj;
    }
  });

  controller.addEventListener('selectend', () => {
    const obj = controller.userData.held;
    if (!obj) return;
    controller.userData.held = null;
    release(obj);
  });
}

// ---------- UI ----------
const select = document.getElementById('puzzleSelect');
puzzles.forEach((p, i) => {
  const opt = document.createElement('option');
  opt.value = String(i);
  opt.textContent = p.name;
  select.appendChild(opt);
});
select.addEventListener('change', () => buildPuzzle(puzzles[Number(select.value)]));
document.getElementById('resetBtn').addEventListener('click', scatter);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Start ----------
buildPuzzle(puzzles[0]);

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  // Joystick van de linker of rechter controller draait het vastgehouden stukje
  for (const c of controllers) {
    const obj = c.userData.held;
    const gp = c.userData.gamepad;
    if (obj && gp && gp.axes.length >= 4 && Math.abs(gp.axes[2]) > 0.2) {
      applyYaw(obj, obj.userData.yaw + gp.axes[2] * dt * 2.0);
    }
    // Joystick omhoog/omlaag: hoogte van het stuk (stuk zit aan de controller vast)
    if (obj && gp && gp.axes.length >= 4 && Math.abs(gp.axes[3]) > 0.2) {
      obj.position.y -= gp.axes[3] * dt * 0.4;
    }
  }
  // Joystick zonder stukje in de hand draait de puzzel (rondlopen om de tafel)
  for (const c of controllers) {
    const gp = c.userData.gamepad;
    if (!c.userData.held && gp && gp.axes.length >= 4 && Math.abs(gp.axes[2]) > 0.2) {
      rig.rotation.y += gp.axes[2] * dt * 1.5;
    }
  }
  // Automatisch vastklikken zodra een vastgehouden stuk dichtbij genoeg is
  const held = [...controllers.map((c) => c.userData.held), mouseDrag ? mouseDrag.obj : null]
    .filter(Boolean);
  for (const obj of held) {
    if (isNear(obj)) {
      for (const c of controllers) if (c.userData.held === obj) c.userData.held = null;
      if (mouseDrag && mouseDrag.obj === obj) mouseDrag = null;
      release(obj);
    }
  }
  // Groene omtrek = dit stuk ligt bijna goed
  for (const p of pieces) {
    if (!p.userData.locked) p.userData.ghost.material.color.set(isNear(p) ? 0x66ff66 : 0xffffff);
  }
  renderer.render(scene, camera);
});
