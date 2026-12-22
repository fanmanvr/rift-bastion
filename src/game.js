import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';

const canvas = document.querySelector('#view');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#08141d');
scene.fog = new THREE.FogExp2('#08141d', 0.014);

const camera = new THREE.PerspectiveCamera(43, 1, 0.1, 150);
camera.position.set(10.4, 12.7, 11.7);
camera.lookAt(0, 0.35, 0);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');

scene.add(new THREE.HemisphereLight(0x9bcdd5, 0x18212b, 2.0));
const keyLight = new THREE.DirectionalLight(0xe5f5ff, 3.6);
keyLight.position.set(-7, 12, 8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1536, 1536);
keyLight.shadow.camera.left = -8;
keyLight.shadow.camera.right = 8;
keyLight.shadow.camera.top = 9;
keyLight.shadow.camera.bottom = -8;
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 32;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);
const coolFill = new THREE.DirectionalLight(0x62bcce, 1.1);
coolFill.position.set(8, 4, -6);
scene.add(coolFill);

const boardSpace = new THREE.Group();
scene.add(boardSpace);

const ui = {
  credits: document.querySelector('#credits'), lives: document.querySelector('#lives'), wave: document.querySelector('#wave'),
  waveState: document.querySelector('#wave-state'), waveLabel: document.querySelector('#wave-label'), waveCount: document.querySelector('#wave-count'),
  launch: document.querySelector('#launch-wave'), speed: document.querySelector('#speed-button'), toast: document.querySelector('#toast'),
  status: document.querySelector('#build-status-text'), selection: document.querySelector('#selection-actions'),
  selectedName: document.querySelector('#selected-name'), selectedLevel: document.querySelector('#selected-level'),
  upgradeCost: document.querySelector('#upgrade-cost'), upgrade: document.querySelector('#upgrade-button'), sell: document.querySelector('#sell-button'),
  modal: document.querySelector('#modal'), modalTitle: document.querySelector('#modal-title'), modalKicker: document.querySelector('#modal-kicker'),
  modalCopy: document.querySelector('#modal-copy'), modalOk: document.querySelector('#modal-ok'),
};

const GRID = 9;
const CELL = 0.9;
const PATH_POINTS = [
  [-4, -4], [-3, -4], [-2, -4], [-2, -3], [-2, -2], [-1, -2], [0, -2], [1, -2],
  [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-2, 1], [-3, 1], [-3, 2], [-3, 3],
  [-2, 3], [-1, 3], [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [4, 4],
];
const pathKeys = new Set(PATH_POINTS.map(([x, z]) => `${x},${z}`));
const route = PATH_POINTS.map(([x, z]) => new THREE.Vector3(x * CELL, 0.27, z * CELL));
const routeLength = [0];
for (let i = 1; i < route.length; i++) routeLength[i] = routeLength[i - 1] + route[i].distanceTo(route[i - 1]);
const totalRouteLength = routeLength.at(-1);

const TOWER_DATA = {
  pulse: { name: 'Pulse turret', cost: 65, color: 0x65f1d6, glow: 0x31d5c0, damage: 18, range: 2.5, cooldown: 0.55, speed: 9.5, splash: 0 },
  mortar: { name: 'Arc mortar', cost: 110, color: 0xffb772, glow: 0xef8653, damage: 43, range: 3.05, cooldown: 1.65, speed: 6.2, splash: 0.86 },
  cryo: { name: 'Frost beacon', cost: 85, color: 0x9dc2ff, glow: 0x659aff, damage: 10, range: 2.7, cooldown: 0.9, speed: 10.5, splash: 0 },
};

const game = {
  credits: 180,
  lives: 20,
  wave: 1,
  phase: 'standby',
  spawnLeft: 0,
  spawnTimer: 0,
  waveKills: 0,
  speed: 1,
  buildType: 'pulse',
  selectedTower: null,
  towers: [],
  enemies: [],
  shots: [],
  sparks: [],
  cells: [],
  hoverCell: null,
  audioEnabled: true,
  audio: null,
  toastTimer: null,
};

function standard(color, roughness = 0.6, metalness = 0.12, emissive = 0x000000, emissiveIntensity = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
}

function addMesh(parent, geometry, material, position, { cast = true, receive = true, name = '' } = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function makeStarfield() {
  const positions = [];
  const colors = [];
  for (let i = 0; i < 850; i++) {
    const radius = 32 + Math.random() * 62;
    const y = (Math.random() - 0.37) * radius;
    const angle = Math.random() * Math.PI * 2;
    const ring = Math.sqrt(Math.max(0, radius * radius - y * y));
    positions.push(Math.cos(angle) * ring, y, Math.sin(angle) * ring);
    const tint = Math.random();
    colors.push(0.47 + tint * 0.32, 0.68 + tint * 0.22, 0.72 + tint * 0.25);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const stars = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.095, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: 0.7 }));
  scene.add(stars);

  const moon = new THREE.Mesh(new THREE.SphereGeometry(5.5, 42, 34), standard(0x34475c, 0.93, 0.02, 0x101b31, 0.25));
  moon.position.set(-20, 12, -29);
  scene.add(moon);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(7.5, 0.035, 8, 130), new THREE.MeshBasicMaterial({ color: 0x82aeb8, transparent: true, opacity: 0.23 }));
  halo.position.copy(moon.position);
  halo.rotation.set(1.13, 0.2, -0.27);
  scene.add(halo);
}

makeStarfield();

function makeBoard() {
  const underlay = standard(0x13232c, 0.72, 0.45);
  const edge = standard(0x25434d, 0.49, 0.62, 0x071b20, 0.3);
  const floor = standard(0x26333b, 0.92, 0.05);
  const tileDark = standard(0x303e42, 0.79, 0.15);
  const tileAlt = standard(0x344447, 0.78, 0.15);
  const pathMat = standard(0x26343a, 0.85, 0.1, 0x0a2325, 0.36);
  const roadStripe = new THREE.MeshBasicMaterial({ color: 0x52e4cf, transparent: true, opacity: 0.33 });
  const roadGold = new THREE.MeshBasicMaterial({ color: 0xffbf69, transparent: true, opacity: 0.62 });

  addMesh(boardSpace, new THREE.BoxGeometry(9.05, 0.42, 9.05), underlay, [0, -0.15, 0]);
  addMesh(boardSpace, new THREE.BoxGeometry(8.82, 0.14, 8.82), edge, [0, 0.12, 0]);
  addMesh(boardSpace, new THREE.BoxGeometry(8.52, 0.15, 8.52), floor, [0, 0.205, 0]);
  addMesh(boardSpace, new THREE.PlaneGeometry(35, 35), standard(0x101d23, 0.95, 0.02), [0, -0.39, 0], { cast: false, receive: true }).rotation.x = -Math.PI / 2;

  const gridLine = new THREE.MeshBasicMaterial({ color: 0x73a5a7, transparent: true, opacity: 0.14 });
  const tileGeometry = new THREE.BoxGeometry(CELL - 0.045, 0.075, CELL - 0.045);
  for (let z = -4; z <= 4; z++) {
    for (let x = -4; x <= 4; x++) {
      const onRoad = pathKeys.has(`${x},${z}`);
      const tile = addMesh(boardSpace, tileGeometry, onRoad ? pathMat : ((x + z) % 3 === 0 ? tileAlt : tileDark), [x * CELL, 0.315, z * CELL], { cast: onRoad, receive: true, name: `tile-${x}-${z}` });
      tile.userData.kind = 'tile';
      tile.userData.gridX = x;
      tile.userData.gridZ = z;
      tile.userData.onRoad = onRoad;
      game.cells.push(tile);
      if (!onRoad) {
        const tiny = addMesh(boardSpace, new THREE.BoxGeometry(0.028, 0.009, 0.028), gridLine, [x * CELL + CELL * 0.35, 0.359, z * CELL + CELL * 0.34], { cast: false, receive: false });
        tiny.userData.decoration = true;
      }
    }
  }

  for (let i = 0; i < route.length - 1; i++) {
    const a = route[i];
    const b = route[i + 1];
    const delta = b.clone().sub(a);
    const length = delta.length() + 0.03;
    const segment = addMesh(boardSpace, new THREE.BoxGeometry(length, 0.018, 0.57), pathMat, [(a.x + b.x) / 2, 0.365, (a.z + b.z) / 2], { cast: false, receive: true });
    segment.rotation.y = -Math.atan2(delta.z, delta.x);
    const stripe = addMesh(boardSpace, new THREE.BoxGeometry(length * 0.7, 0.008, 0.024), roadStripe, [(a.x + b.x) / 2, 0.379, (a.z + b.z) / 2], { cast: false, receive: false });
    stripe.rotation.y = segment.rotation.y;
    if (i === 0 || i === route.length - 2) {
      const accent = addMesh(boardSpace, new THREE.BoxGeometry(length * 0.7, 0.01, 0.045), roadGold, [(a.x + b.x) / 2, 0.383, (a.z + b.z) / 2], { cast: false, receive: false });
      accent.rotation.y = segment.rotation.y;
    }
  }

  const rim = new THREE.Mesh(new THREE.BoxGeometry(8.66, 0.018, 8.66), new THREE.MeshBasicMaterial({ color: 0x4b9e9b, transparent: true, opacity: 0.55 }));
  rim.position.y = 0.289;
  rim.position.z = 0.001;
  const rimEdges = new THREE.EdgesGeometry(rim.geometry);
  const rimLine = new THREE.LineSegments(rimEdges, new THREE.LineBasicMaterial({ color: 0x6af0d9, transparent: true, opacity: 0.52 }));
  rimLine.position.copy(rim.position);
  boardSpace.add(rimLine);

  for (let i = 0; i < 4; i++) {
    const t = (i + 1) * 0.18;
    const x = (Math.random() > 0.5 ? 1 : -1) * (3.95 + Math.random() * 0.1);
    const z = (i % 2 === 0 ? 1 : -1) * (3.96 + Math.random() * 0.1);
    const shard = addMesh(boardSpace, new THREE.OctahedronGeometry(0.12 + t * 0.1, 0), standard(0x4ca69f, 0.33, 0.28, 0x31cab2, 1.2), [x, 0.42, z]);
    shard.scale.y = 1.35;
    const halo = new THREE.PointLight(0x50e1c4, 1.2, 1.1, 2);
    halo.position.set(x, 0.65, z);
    boardSpace.add(halo);
  }

  makeGate(route[0], true);
  makeGate(route.at(-1), false);
  makeVrControls();
}

function makeGate(point, entrance) {
  const group = new THREE.Group();
  group.position.set(point.x, 0.39, point.z);
  boardSpace.add(group);
  const hue = entrance ? 0x79ffe6 : 0xffb86d;
  const core = addMesh(group, new THREE.OctahedronGeometry(entrance ? 0.18 : 0.23, 0), standard(hue, 0.26, 0.35, hue, 1.6), [0, 0.19, 0]);
  core.scale.y = 1.25;
  core.userData.rotate = true;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.025, 8, 34), new THREE.MeshBasicMaterial({ color: hue, transparent: true, opacity: 0.78 }));
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.2;
  group.add(halo);
  const lamp = new THREE.PointLight(hue, 1.45, 1.65, 2);
  lamp.position.y = 0.55;
  group.add(lamp);
  const label = entrance ? 'RIFT ENTRY' : 'CORE';
  const labelMesh = makeTextPlane(label, 420, 88, { size: 30, color: entrance ? '#9bfff1' : '#ffd39c', bg: '#0c1a21' });
  labelMesh.scale.set(0.86, 0.18, 1);
  labelMesh.position.set(0, 0.75, 0);
  labelMesh.rotation.x = -0.55;
  group.add(labelMesh);
}

const uiTargets = [];
const towerHitMeshes = [];

function makeTextPlane(text, width = 512, height = 160, options = {}) {
  const { size = 34, color = '#efffff', bg = '#0d2029', accent = '#65f1d6', sub = '' } = options;
  const target = document.createElement('canvas');
  target.width = width;
  target.height = height;
  const ctx = target.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(139, 219, 214, .45)';
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, width - 6, height - 6);
  ctx.fillStyle = accent;
  ctx.fillRect(16, 16, 7, height - 32);
  ctx.font = `700 ${size}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, width / 2 + 5, sub ? height * 0.4 : height * 0.52, width - 40);
  if (sub) {
    ctx.font = '500 23px Arial, sans-serif';
    ctx.fillStyle = '#a0c5c4';
    ctx.fillText(sub, width / 2 + 5, height * 0.72, width - 40);
  }
  const texture = new THREE.CanvasTexture(target);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, height / width), new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide }));
  mesh.userData.canvas = target;
  mesh.userData.context = ctx;
  mesh.userData.texture = texture;
  return mesh;
}

function updateTextPlane(mesh, text, options = {}) {
  const target = mesh.userData.canvas;
  const ctx = mesh.userData.context;
  const width = target.width;
  const height = target.height;
  const { size = 34, color = '#efffff', bg = '#0d2029', accent = '#65f1d6', sub = '' } = options;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(139, 219, 214, .45)';
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, width - 6, height - 6);
  ctx.fillStyle = accent;
  ctx.fillRect(16, 16, 7, height - 32);
  ctx.font = `700 ${size}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, width / 2 + 5, sub ? height * 0.4 : height * 0.52, width - 40);
  if (sub) {
    ctx.font = '500 23px Arial, sans-serif';
    ctx.fillStyle = '#a0c5c4';
    ctx.fillText(sub, width / 2 + 5, height * 0.72, width - 40);
  }
  mesh.userData.texture.needsUpdate = true;
}

function makeVrButton(label, sub, action, x, y, width = 1.2, height = 0.42, color = '#efffff', accent = '#65f1d6') {
  const button = makeTextPlane(label, 480, 168, { size: 39, color, accent, sub });
  button.scale.set(width, height, 1);
  button.position.set(x, y, 3.36);
  button.userData.kind = 'action';
  button.userData.action = action;
  boardSpace.add(button);
  uiTargets.push(button);
  return button;
}

let vrCards = {};
let vrAction = {};
function makeVrControls() {
  const frame = addMesh(boardSpace, new THREE.BoxGeometry(3.74, 1.45, 0.09), standard(0x0d1d25, 0.43, 0.54, 0x071b20, 0.4), [0, 2.67, 3.23], { cast: false, receive: false });
  frame.userData.decoration = true;
  const title = makeTextPlane('OUTPOST 09', 640, 110, { size: 36, color: '#9affea', bg: '#0b1c25', accent: '#5cebd3', sub: 'FIELD ARMORY  /  CHOOSE A DEFENSE' });
  title.scale.set(1.35, 0.24, 1);
  title.position.set(0, 3.3, 3.37);
  boardSpace.add(title);
  title.userData.decoration = true;

  const cardConfig = {
    pulse: ['PULSE TURRET', 'FAST FIRE  ·  65 ◈', '#9bfff1', '#65f1d6'],
    mortar: ['ARC MORTAR', 'HEAVY BLAST  ·  110 ◈', '#ffd2a0', '#ffb772'],
    cryo: ['FROST BEACON', 'CHILL FIELD  ·  85 ◈', '#d4e3ff', '#9dc2ff'],
  };
  Object.entries(cardConfig).forEach(([type, [name, sub, color, accent]], index) => {
    const card = makeTextPlane(name, 520, 176, { size: 32, color, accent, sub });
    card.scale.set(1.08, 0.37, 1);
    card.position.set((index - 1) * 1.2, 2.68, 3.36);
    card.userData.kind = 'action';
    card.userData.action = `tower:${type}`;
    card.userData.towerType = type;
    boardSpace.add(card);
    uiTargets.push(card);
    vrCards[type] = card;
  });

  vrAction.launch = makeVrButton('LAUNCH WAVE', 'SEND THE SWARM', 'launch', -0.76, 2.13, 1.68, 0.4, '#b9fff1', '#65f1d6');
  vrAction.speed = makeVrButton('SPEED  1×', 'RUNTIME', 'speed', 0.78, 2.13, 0.92, 0.4, '#d9e8ee', '#86aeb5');
  vrAction.upgrade = makeVrButton('UPGRADE', 'NEXT TIER  ·  80 ◈', 'upgrade', -0.76, 1.63, 1.25, 0.33, '#b9fff1', '#65f1d6');
  vrAction.sell = makeVrButton('SELL TOWER', 'RECOVER ALLOY', 'sell', 0.78, 1.63, 1.25, 0.33, '#ffddb5', '#ffb772');
  setVrState();
}

function makeTower(type, gridX, gridZ) {
  const config = TOWER_DATA[type];
  const root = new THREE.Group();
  root.position.set(gridX * CELL, 0.385, gridZ * CELL);
  root.userData.kind = 'towerRoot';
  root.userData.tower = null;
  boardSpace.add(root);

  const baseMat = standard(0x263a40, 0.44, 0.63);
  const trimMat = standard(config.glow, 0.29, 0.36, config.glow, 0.72);
  const bodyMat = standard(type === 'mortar' ? 0x765542 : type === 'cryo' ? 0x4d668c : 0x356c69, 0.39, 0.52, config.glow, 0.12);
  const base = addMesh(root, new THREE.CylinderGeometry(0.34, 0.4, 0.2, 8), baseMat, [0, 0.08, 0]);
  base.userData.kind = 'towerPart';
  const bottomRing = addMesh(root, new THREE.TorusGeometry(0.305, 0.027, 7, 22), trimMat, [0, 0.2, 0], { cast: false, receive: false });
  bottomRing.rotation.x = Math.PI / 2;
  const pedestal = addMesh(root, new THREE.CylinderGeometry(0.17, 0.24, 0.28, 7), bodyMat, [0, 0.3, 0]);
  const cap = addMesh(root, new THREE.CylinderGeometry(0.24, 0.22, 0.08, 8), trimMat, [0, 0.47, 0]);
  const gun = new THREE.Group();
  gun.position.y = 0.49;
  root.add(gun);
  const turret = addMesh(gun, new THREE.CylinderGeometry(type === 'mortar' ? 0.21 : 0.18, 0.24, 0.18, 8), bodyMat, [0, 0.08, 0]);
  turret.rotation.x = Math.PI / 2;
  const barrel = addMesh(gun, new THREE.BoxGeometry(type === 'mortar' ? 0.16 : 0.095, 0.095, type === 'mortar' ? 0.5 : 0.42), trimMat, [0, 0.12, 0.27]);
  const muzzle = addMesh(gun, new THREE.SphereGeometry(type === 'mortar' ? 0.105 : 0.065, 12, 10), new THREE.MeshBasicMaterial({ color: config.color }), [0, 0.12, type === 'mortar' ? 0.52 : 0.47], { cast: false, receive: false });
  const lamp = new THREE.PointLight(config.glow, 0.75, 1.4, 2);
  lamp.position.set(0, 0.55, 0);
  root.add(lamp);
  root.traverse((object) => {
    if (object.isMesh) {
      object.userData.tower = null;
      towerHitMeshes.push(object);
    }
  });

  const rangeMesh = new THREE.Mesh(new THREE.CircleGeometry(config.range, 64), new THREE.MeshBasicMaterial({ color: config.color, transparent: true, opacity: 0.055, side: THREE.DoubleSide, depthWrite: false }));
  rangeMesh.rotation.x = -Math.PI / 2;
  rangeMesh.position.y = 0.012;
  rangeMesh.visible = false;
  root.add(rangeMesh);
  const ring = new THREE.Mesh(new THREE.RingGeometry(config.range - 0.014, config.range + 0.014, 64), new THREE.MeshBasicMaterial({ color: config.color, transparent: true, opacity: 0.64, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025;
  ring.visible = false;
  root.add(ring);

  const tower = {
    type, x: gridX * CELL, z: gridZ * CELL, gridX, gridZ, root, gun, config, rangeMesh, ring,
    cooldown: 0.15 + Math.random() * 0.22, level: 1, invested: config.cost,
    damage: config.damage, range: config.range, cadence: config.cooldown,
  };
  root.userData.tower = tower;
  root.traverse((object) => { object.userData.tower = tower; });
  return tower;
}

function makeEnemy(wave) {
  const elite = wave > 1 && Math.random() < Math.min(0.17 + wave * 0.015, 0.36);
  const brute = wave >= 4 && Math.random() < 0.13;
  const type = brute ? 'brute' : elite ? 'runner' : 'crawler';
  const health = (type === 'brute' ? 95 : type === 'runner' ? 32 : 48) + (wave - 1) * (type === 'brute' ? 17 : 11);
  const hue = type === 'brute' ? 0xff735f : type === 'runner' ? 0x71d9ff : 0xc181f7;
  const glow = type === 'brute' ? 0xe94f43 : type === 'runner' ? 0x42a9e4 : 0x9554d4;
  const scale = type === 'brute' ? 1.35 : type === 'runner' ? 0.78 : 1;
  const group = new THREE.Group();
  const shell = addMesh(group, new THREE.OctahedronGeometry(0.26, 1), standard(hue, 0.32, 0.25, glow, 1.0), [0, 0.42, 0]);
  shell.scale.setScalar(scale);
  const core = addMesh(group, new THREE.SphereGeometry(0.115, 14, 12), new THREE.MeshBasicMaterial({ color: type === 'brute' ? 0xffd3a7 : 0xbafaff }), [0, 0.43, 0]);
  core.scale.setScalar(scale * 0.9);
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.34 * scale, 0.018, 7, 24), new THREE.MeshBasicMaterial({ color: hue, transparent: true, opacity: 0.7 }));
  orbit.position.y = 0.42;
  orbit.rotation.x = Math.PI * 0.38;
  group.add(orbit);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.29 * scale, 20), new THREE.MeshBasicMaterial({ color: 0x03070b, transparent: true, opacity: 0.38, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  group.add(shadow);

  const barBg = new THREE.Mesh(new THREE.PlaneGeometry(0.58 * scale, 0.072), new THREE.MeshBasicMaterial({ color: 0x111c20, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }));
  barBg.position.set(0, 0.9 * scale, 0);
  group.add(barBg);
  const barFill = new THREE.Mesh(new THREE.PlaneGeometry(0.54 * scale, 0.042), new THREE.MeshBasicMaterial({ color: 0x76f4c8, side: THREE.DoubleSide, depthWrite: false }));
  barFill.position.set(0, 0.9 * scale + 0.002, 0.002);
  group.add(barFill);
  group.position.copy(route[0]);
  group.position.y = 0;
  boardSpace.add(group);

  return {
    group, shell, orbit, barFill, health, maxHealth: health, distance: 0,
    speed: type === 'brute' ? 0.55 : type === 'runner' ? 1.08 : 0.77,
    slowUntil: 0, slowFactor: 1, radius: type === 'brute' ? 0.36 : 0.27,
    type, hue, reward: type === 'brute' ? 17 : type === 'runner' ? 8 : 10,
  };
}

function setEnemyPosition(enemy) {
  const distance = Math.min(enemy.distance, totalRouteLength);
  let segment = 0;
  while (segment < routeLength.length - 2 && routeLength[segment + 1] < distance) segment++;
  const span = routeLength[segment + 1] - routeLength[segment];
  const t = span ? (distance - routeLength[segment]) / span : 0;
  enemy.group.position.lerpVectors(route[segment], route[segment + 1], t);
  enemy.group.position.y = 0.03 + Math.sin(performance.now() * 0.004 + enemy.distance) * 0.045;
  enemy.shell.rotation.x += 0.012;
  enemy.shell.rotation.y += 0.02;
  enemy.orbit.rotation.z += 0.018;
}

function syncEnemyBar(enemy) {
  const ratio = THREE.MathUtils.clamp(enemy.health / enemy.maxHealth, 0, 1);
  enemy.barFill.scale.x = Math.max(ratio, 0.001);
  enemy.barFill.position.x = -0.27 * (1 - ratio) * (enemy.type === 'brute' ? 1.35 : enemy.type === 'runner' ? 0.78 : 1);
  enemy.barFill.material.color.set(ratio > 0.55 ? '#76f4c8' : ratio > 0.25 ? '#ffca74' : '#ff707b');
}

function addSparkBurst(position, color, count = 7) {
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.035 + Math.random() * 0.025, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 }));
    mesh.position.copy(position);
    boardSpace.add(mesh);
    game.sparks.push({ mesh, velocity: new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.7 + Math.random() * 1.2, (Math.random() - 0.5) * 1.6), life: 0.34 + Math.random() * 0.3 });
  }
}

function removeEnemy(enemy, escaped = false) {
  const index = game.enemies.indexOf(enemy);
  if (index >= 0) game.enemies.splice(index, 1);
  const position = enemy.group.position.clone().add(new THREE.Vector3(0, 0.4, 0));
  boardSpace.remove(enemy.group);
  enemy.group.traverse((object) => {
    if (object.geometry && object !== enemy.group) object.geometry.dispose();
  });
  if (escaped) {
    game.lives = Math.max(0, game.lives - 1);
    ping(170, 0.1, 0.045);
    toast('A rift crawler breached the perimeter', true);
    if (game.lives <= 0) finishGame();
  } else {
    game.credits += enemy.reward;
    game.waveKills++;
    addSparkBurst(position, enemy.hue, enemy.type === 'brute' ? 12 : 8);
    ping(420 + Math.random() * 120, 0.055, 0.025);
  }
  syncUi();
}

function damageEnemy(enemy, damage, sourceType) {
  if (!game.enemies.includes(enemy)) return;
  enemy.health -= damage;
  if (sourceType === 'cryo') {
    enemy.slowUntil = performance.now() / 1000 + 1.9;
    enemy.slowFactor = 0.56;
  }
  syncEnemyBar(enemy);
  enemy.shell.material.emissiveIntensity = 2.3;
  setTimeout(() => { if (enemy.shell.parent) enemy.shell.material.emissiveIntensity = 1.0; }, 75);
  if (enemy.health <= 0) removeEnemy(enemy);
}

function fire(tower, target) {
  const config = tower.config;
  const color = config.color;
  const projectile = new THREE.Mesh(new THREE.SphereGeometry(tower.type === 'mortar' ? 0.105 : 0.075, 12, 10), new THREE.MeshBasicMaterial({ color }));
  projectile.position.set(tower.x, 0.98, tower.z);
  boardSpace.add(projectile);
  const glow = new THREE.PointLight(config.glow, 1.1, 1.0, 2);
  projectile.add(glow);
  game.shots.push({ mesh: projectile, tower, target, damage: tower.damage, speed: config.speed, splash: config.splash });
  ping(tower.type === 'mortar' ? 110 : tower.type === 'cryo' ? 650 : 300, 0.045, tower.type === 'mortar' ? 0.018 : 0.009);
}

function updateTowers(delta, timeSeconds) {
  for (const tower of game.towers) {
    tower.cooldown -= delta;
    if (tower.selectedPulse) {
      tower.selectedPulse.material.opacity = 0.47 + Math.sin(timeSeconds * 3.5) * 0.14;
    }
    let target = null;
    for (const enemy of game.enemies) {
      if (enemy.group.position.distanceTo(new THREE.Vector3(tower.x, 0.1, tower.z)) <= tower.range) {
        if (!target || enemy.distance > target.distance) target = enemy;
      }
    }
    if (target) {
      tower.gun.rotation.y = Math.atan2(target.group.position.x - tower.x, target.group.position.z - tower.z);
      if (tower.cooldown <= 0) {
        fire(tower, target);
        tower.cooldown = tower.cadence;
      }
    }
  }
}

function updateShots(delta) {
  for (let i = game.shots.length - 1; i >= 0; i--) {
    const shot = game.shots[i];
    if (!game.enemies.includes(shot.target)) {
      boardSpace.remove(shot.mesh);
      shot.mesh.geometry.dispose();
      shot.mesh.material.dispose();
      game.shots.splice(i, 1);
      continue;
    }
    const destination = shot.target.group.position.clone().add(new THREE.Vector3(0, 0.46, 0));
    const step = destination.sub(shot.mesh.position);
    const move = shot.speed * delta;
    if (step.length() <= move + 0.08) {
      const impact = shot.target.group.position.clone().add(new THREE.Vector3(0, 0.45, 0));
      boardSpace.remove(shot.mesh);
      shot.mesh.geometry.dispose();
      shot.mesh.material.dispose();
      game.shots.splice(i, 1);
      addSparkBurst(impact, shot.tower.config.color, shot.splash ? 6 : 3);
      if (shot.splash) {
        for (const enemy of [...game.enemies]) {
          if (enemy.group.position.distanceTo(shot.target.group.position) < shot.splash) damageEnemy(enemy, shot.damage * (enemy === shot.target ? 1 : 0.68), shot.tower.type);
        }
      } else damageEnemy(shot.target, shot.damage, shot.tower.type);
    } else {
      step.normalize().multiplyScalar(move);
      shot.mesh.position.add(step);
    }
  }
}

function updateEnemies(delta, now) {
  for (const enemy of [...game.enemies]) {
    const slow = now < enemy.slowUntil ? enemy.slowFactor : 1;
    enemy.distance += enemy.speed * slow * delta;
    setEnemyPosition(enemy);
    if (enemy.distance >= totalRouteLength) removeEnemy(enemy, true);
  }
}

function updateSparks(delta) {
  for (let i = game.sparks.length - 1; i >= 0; i--) {
    const spark = game.sparks[i];
    spark.life -= delta;
    spark.velocity.y -= delta * 3.6;
    spark.mesh.position.addScaledVector(spark.velocity, delta);
    spark.mesh.rotation.x += delta * 3;
    spark.mesh.rotation.z += delta * 2;
    spark.mesh.material.opacity = Math.max(0, spark.life * 2);
    if (spark.life <= 0) {
      boardSpace.remove(spark.mesh);
      spark.mesh.geometry.dispose();
      spark.mesh.material.dispose();
      game.sparks.splice(i, 1);
    }
  }
}

function startWave() {
  if (game.phase === 'active') return;
  if (game.phase === 'gameover') {
    restartGame();
    return;
  }
  game.phase = 'active';
  game.spawnLeft = 6 + game.wave * 2;
  game.spawnTimer = 0.16;
  game.waveKills = 0;
  toast(`Wave ${String(game.wave).padStart(2, '0')} is inbound`);
  ping(540, 0.12, 0.04);
  syncUi();
}

function finishWave() {
  const bonus = 24 + game.wave * 4;
  const cleared = game.wave;
  game.credits += bonus;
  game.wave++;
  game.phase = 'standby';
  toast(`Wave ${String(cleared).padStart(2, '0')} cleared · +${bonus} alloy`);
  ping(780, 0.16, 0.04);
  syncUi();
}

function finishGame() {
  game.phase = 'gameover';
  syncUi();
  ui.modalKicker.textContent = 'OUTPOST OVERRUN';
  ui.modalTitle.textContent = 'The rift broke through.';
  ui.modalCopy.textContent = `Your outpost held through wave ${String(Math.max(1, game.wave - 1)).padStart(2, '0')}. Rebuild the line and try a new defense plan.`;
  ui.modalOk.textContent = 'REDEPLOY AT OUTPOST 09';
  ui.modal.hidden = false;
}

function restartGame() {
  for (const enemy of game.enemies) boardSpace.remove(enemy.group);
  for (const shot of game.shots) boardSpace.remove(shot.mesh);
  for (const spark of game.sparks) boardSpace.remove(spark.mesh);
  for (const tower of [...game.towers]) removeTower(tower, false);
  game.enemies = [];
  game.shots = [];
  game.sparks = [];
  game.towers = [];
  game.credits = 180;
  game.lives = 20;
  game.wave = 1;
  game.phase = 'standby';
  game.spawnLeft = 0;
  game.selectedTower = null;
  game.buildType = 'pulse';
  chooseBuildType('pulse');
  ui.modal.hidden = true;
  syncUi();
  toast('Outpost systems restored');
}

function buyTower(type, gridX, gridZ) {
  const config = TOWER_DATA[type];
  if (pathKeys.has(`${gridX},${gridZ}`)) {
    toast('The road needs to stay clear', true);
    return;
  }
  const occupied = game.towers.some((tower) => tower.gridX === gridX && tower.gridZ === gridZ);
  if (occupied) {
    toast('That tile is already defended', true);
    return;
  }
  if (game.credits < config.cost) {
    toast('Not enough alloy credits', true);
    return;
  }
  game.credits -= config.cost;
  const tower = makeTower(type, gridX, gridZ);
  game.towers.push(tower);
  game.selectedTower = null;
  ping(760, 0.09, 0.04);
  toast(`${config.name} deployed`);
  syncUi();
}

function setTowerSelection(tower) {
  if (game.selectedTower && game.selectedTower !== tower) {
    game.selectedTower.ring.visible = false;
    game.selectedTower.rangeMesh.visible = false;
  }
  game.selectedTower = game.selectedTower === tower ? null : tower;
  if (game.selectedTower) {
    tower.ring.visible = true;
    tower.rangeMesh.visible = true;
    tower.selectedPulse = tower.rangeMesh;
  } else {
    tower.ring.visible = false;
    tower.rangeMesh.visible = false;
    tower.selectedPulse = null;
  }
  syncUi();
}

function upgradeSelected() {
  const tower = game.selectedTower;
  if (!tower) return;
  if (tower.level >= 3) {
    toast('This tower is already max level', true);
    return;
  }
  const price = 80 * tower.level;
  if (game.credits < price) {
    toast('Not enough alloy credits', true);
    return;
  }
  game.credits -= price;
  tower.invested += price;
  tower.level++;
  tower.damage *= 1.36;
  tower.range += 0.18;
  tower.cadence *= 0.88;
  tower.ring.geometry.dispose();
  tower.rangeMesh.geometry.dispose();
  tower.ring.geometry = new THREE.RingGeometry(tower.range - 0.014, tower.range + 0.014, 64);
  tower.rangeMesh.geometry = new THREE.CircleGeometry(tower.range, 64);
  toast(`${tower.config.name} upgraded to level ${tower.level}`);
  ping(700, 0.12, 0.035);
  syncUi();
}

function removeTower(tower, refund = true) {
  const index = game.towers.indexOf(tower);
  if (index >= 0) game.towers.splice(index, 1);
  if (refund) {
    const amount = Math.round(tower.invested * 0.58);
    game.credits += amount;
    toast(`Tower sold · +${amount} alloy`);
    ping(360, 0.07, 0.03);
  }
  if (game.selectedTower === tower) game.selectedTower = null;
  boardSpace.remove(tower.root);
  tower.root.traverse((object) => {
    if (object.geometry) object.geometry.dispose();
    if (object.material && object.material.dispose) object.material.dispose();
  });
  for (let i = towerHitMeshes.length - 1; i >= 0; i--) if (!towerHitMeshes[i].userData.tower || towerHitMeshes[i].userData.tower === tower) towerHitMeshes.splice(i, 1);
  syncUi();
}

function chooseBuildType(type) {
  game.buildType = type;
  document.querySelectorAll('.tower-card').forEach((card) => card.classList.toggle('active', card.dataset.tower === type));
  const data = TOWER_DATA[type];
  ui.status.textContent = `${data.name.toUpperCase()} SELECTED`;
  setVrState();
}

function setVrState() {
  if (vrCards.pulse) {
    for (const [type, card] of Object.entries(vrCards)) {
      const chosen = game.buildType === type;
      updateTextPlane(card, `${chosen ? '▣  ' : ''}${TOWER_DATA[type].name.toUpperCase()}`, {
        size: 32,
        color: type === 'mortar' ? '#ffd2a0' : type === 'cryo' ? '#d4e3ff' : '#9bfff1',
        bg: chosen ? '#174244' : '#0d2029',
        accent: type === 'mortar' ? '#ffb772' : type === 'cryo' ? '#9dc2ff' : '#65f1d6',
        sub: `${type === 'pulse' ? 'FAST FIRE' : type === 'mortar' ? 'HEAVY BLAST' : 'CHILL FIELD'}  ·  ${TOWER_DATA[type].cost} ◈`,
      });
    }
    if (vrAction.launch) {
      updateTextPlane(vrAction.launch, game.phase === 'active' ? 'WAVE INBOUND' : game.phase === 'gameover' ? 'REDEPLOY' : 'LAUNCH WAVE', { size: 34, color: '#b9fff1', bg: game.phase === 'active' ? '#192d34' : '#10524b', accent: '#65f1d6', sub: game.phase === 'active' ? 'DEFENSE SYSTEMS ACTIVE' : 'SEND THE SWARM' });
      updateTextPlane(vrAction.speed, `SPEED  ${game.speed}×`, { size: 32, color: '#d9e8ee', bg: '#142833', accent: '#86aeb5', sub: 'RUNTIME' });
      const tower = game.selectedTower;
      updateTextPlane(vrAction.upgrade, tower ? tower.level >= 3 ? 'MAX TIER' : 'UPGRADE' : 'SELECT TOWER', { size: 29, color: '#b9fff1', bg: '#0d2d31', accent: '#65f1d6', sub: tower && tower.level < 3 ? `NEXT TIER  ·  ${80 * tower.level} ◈` : tower ? 'LEVEL 3 REACHED' : 'AIM AT A TOWER' });
      updateTextPlane(vrAction.sell, tower ? 'SELL TOWER' : 'SELL', { size: 29, color: '#ffddb5', bg: '#33251e', accent: '#ffb772', sub: tower ? `RECOVER  ·  ${Math.round(tower.invested * 0.58)} ◈` : 'RECOVER ALLOY' });
    }
  }
}

function syncUi() {
  ui.credits.textContent = game.credits;
  ui.lives.textContent = game.lives;
  ui.wave.textContent = String(game.wave).padStart(2, '0');
  ui.waveCount.textContent = `Wave ${String(game.wave).padStart(2, '0')}`;
  ui.waveState.textContent = game.phase === 'active' ? 'ENGAGED' : game.phase === 'gameover' ? 'OVERRUN' : 'STANDBY';
  ui.waveState.style.color = game.phase === 'active' ? '#ffbe75' : game.phase === 'gameover' ? '#ff808a' : '';
  ui.waveLabel.textContent = game.phase === 'active' ? 'SWARM DETECTED' : 'NEXT INBOUND';
  const pips = document.querySelector('#life-pips');
  if (pips.childElementCount !== 10) pips.innerHTML = Array.from({ length: 10 }, () => '<i></i>').join('');
  [...pips.children].forEach((pip, index) => pip.classList.toggle('off', index >= Math.ceil(game.lives / 2)));
  ui.launch.disabled = game.phase === 'active';
  ui.launch.querySelector('strong').textContent = game.phase === 'active' ? `${game.enemies.length + game.spawnLeft} enemies incoming` : game.phase === 'gameover' ? 'Redeploy outpost' : game.wave > 1 ? 'Launch next wave' : 'Launch wave';
  ui.launch.querySelector('small').textContent = game.phase === 'active' ? 'DEFENSES ARE ENGAGED' : game.phase === 'gameover' ? 'START A NEW RUN' : 'THE SWARM IS WAITING';
  ui.speed.querySelector('strong').textContent = `${game.speed}×`;
  if (game.selectedTower) {
    const tower = game.selectedTower;
    ui.selection.hidden = false;
    ui.selectedName.textContent = tower.config.name;
    ui.selectedLevel.textContent = `LEVEL ${tower.level}`;
    ui.upgradeCost.textContent = tower.level >= 3 ? 'MAX' : `${80 * tower.level} ◈`;
    ui.upgrade.disabled = tower.level >= 3;
    ui.upgrade.style.opacity = tower.level >= 3 ? '0.5' : '';
    ui.sell.querySelector('span')?.remove();
    ui.sell.textContent = `SELL +${Math.round(tower.invested * 0.58)} ◈`;
  } else ui.selection.hidden = true;
  setVrState();
}

function toast(message, warning = false) {
  ui.toast.textContent = message;
  ui.toast.classList.toggle('warn', warning);
  ui.toast.classList.add('show');
  clearTimeout(game.toastTimer);
  game.toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 1900);
}

function ping(frequency, duration, volume) {
  if (!game.audioEnabled) return;
  try {
    if (!game.audio) game.audio = new AudioContext();
    if (game.audio.state === 'suspended') game.audio.resume();
    const oscillator = game.audio.createOscillator();
    const gain = game.audio.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, game.audio.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(55, frequency * 0.7), game.audio.currentTime + duration);
    gain.gain.setValueAtTime(volume, game.audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, game.audio.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(game.audio.destination);
    oscillator.start();
    oscillator.stop(game.audio.currentTime + duration + 0.02);
  } catch { /* Audio stays optional when a device does not support Web Audio. */ }
}

makeBoard();

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const targetObjects = () => [...game.cells, ...towerHitMeshes];

function findTarget(object) {
  let current = object;
  while (current) {
    if (current.userData?.kind === 'action') return current;
    if (current.userData?.kind === 'tile') return current;
    if (current.userData?.tower) return current;
    current = current.parent;
  }
  return null;
}

function useTarget(target) {
  if (!target) return;
  if (target.userData.kind === 'action') {
    const action = target.userData.action;
    if (action.startsWith('tower:')) chooseBuildType(action.split(':')[1]);
    else if (action === 'launch') startWave();
    else if (action === 'speed') toggleSpeed();
    else if (action === 'upgrade') upgradeSelected();
    else if (action === 'sell' && game.selectedTower) removeTower(game.selectedTower);
    return;
  }
  if (target.userData.kind === 'tile') {
    buyTower(game.buildType, target.userData.gridX, target.userData.gridZ);
    return;
  }
  if (target.userData.tower) setTowerSelection(target.userData.tower);
}

canvas.addEventListener('pointermove', (event) => {
  if (renderer.xr.isPresenting) return;
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(targetObjects(), false).find((entry) => !entry.object.userData.decoration);
  const target = hit ? findTarget(hit.object) : null;
  if (game.hoverCell) game.hoverCell.scale.setScalar(1);
  game.hoverCell = null;
  if (target?.userData.kind === 'tile' && !target.userData.onRoad) {
    target.scale.setScalar(1.035);
    game.hoverCell = target;
  }
  canvas.style.cursor = target ? 'pointer' : 'default';
});

canvas.addEventListener('pointerleave', () => {
  if (game.hoverCell) game.hoverCell.scale.setScalar(1);
  game.hoverCell = null;
  canvas.style.cursor = 'default';
});

canvas.addEventListener('pointerdown', (event) => {
  if (renderer.xr.isPresenting || event.button !== 0) return;
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(targetObjects(), false)[0];
  const target = hit ? findTarget(hit.object) : null;
  if (target?.userData.kind === 'tile') {
    if (target.userData.onRoad) { toast('Build beside the route, not on it', true); return; }
    useTarget(target);
  } else if (target?.userData.tower) useTarget(target);
});

document.querySelectorAll('.tower-card').forEach((card) => card.addEventListener('click', () => chooseBuildType(card.dataset.tower)));
ui.launch.addEventListener('click', startWave);
ui.speed.addEventListener('click', toggleSpeed);
ui.upgrade.addEventListener('click', upgradeSelected);
ui.sell.addEventListener('click', () => { if (game.selectedTower) removeTower(game.selectedTower); });

function toggleSpeed() {
  game.speed = game.speed === 1 ? 2 : 1;
  syncUi();
}

document.querySelector('#sound-toggle').addEventListener('click', (event) => {
  game.audioEnabled = !game.audioEnabled;
  event.currentTarget.style.color = game.audioEnabled ? '' : '#657881';
  event.currentTarget.textContent = game.audioEnabled ? '♫' : '♪';
  toast(game.audioEnabled ? 'Sound on' : 'Sound off');
});
document.querySelector('#help-button').addEventListener('click', () => {
  ui.modalKicker.textContent = 'FIELD GUIDE';
  ui.modalTitle.textContent = 'Hold the line.';
  ui.modalCopy.textContent = 'Pick a tower, place it beside the road, then send in the next wave. Your defenses aim automatically.';
  ui.modalOk.textContent = 'BACK TO OUTPOST';
  ui.modal.hidden = false;
});
document.querySelector('#modal-close').addEventListener('click', () => { ui.modal.hidden = true; });
ui.modalOk.addEventListener('click', () => {
  if (game.phase === 'gameover') restartGame();
  else ui.modal.hidden = true;
});
ui.modal.addEventListener('pointerdown', (event) => { if (event.target === ui.modal) ui.modal.hidden = true; });
window.addEventListener('keydown', (event) => {
  if (event.key === '1' || event.key === '2' || event.key === '3') chooseBuildType(['pulse', 'mortar', 'cryo'][Number(event.key) - 1]);
  if (event.code === 'Space') { event.preventDefault(); startWave(); }
  if (event.key.toLowerCase() === 'v' && navigator.xr) vrButton.click();
  if (event.key === 'Escape' && !ui.modal.hidden) ui.modal.hidden = true;
});

const vrButton = VRButton.createButton(renderer, { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
vrButton.classList.add('VRButton');
document.body.appendChild(vrButton);
vrButton.style.position = 'absolute';
vrButton.style.top = '18px';
vrButton.style.right = '20px';
vrButton.style.bottom = 'auto';
vrButton.style.left = 'auto';
vrButton.style.width = '76px';
vrButton.style.height = '30px';

const controllerLines = [];
for (let index = 0; index < 2; index++) {
  const controller = renderer.xr.getController(index);
  const lineGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const line = new THREE.Line(lineGeometry, new THREE.LineBasicMaterial({ color: 0x78f8df, transparent: true, opacity: 0.69 }));
  line.scale.z = 4.8;
  controller.add(line);
  scene.add(controller);
  controller.addEventListener('select', () => {
    raycaster.setFromXRController(controller);
    const hits = raycaster.intersectObjects([...uiTargets, ...targetObjects()], true);
    for (const hit of hits) {
      const target = findTarget(hit.object);
      if (target && !target.userData.decoration) { useTarget(target); break; }
    }
  });
  controllerLines.push(line);
}

renderer.xr.addEventListener('sessionstart', () => {
  boardSpace.position.set(0, -0.58, -3.85);
  boardSpace.scale.setScalar(0.76);
  scene.fog.density = 0.006;
  document.querySelector('#scene-hint').style.display = 'none';
  toast('Aim with a controller and squeeze the trigger');
});
renderer.xr.addEventListener('sessionend', () => {
  boardSpace.position.set(0, 0, 0);
  boardSpace.scale.setScalar(1);
  scene.fog.density = 0.014;
  document.querySelector('#scene-hint').style.display = '';
  syncUi();
});

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.setSize(width, height, false);
}
window.addEventListener('resize', resize);

function animate(time) {
  const now = time / 1000;
  const dt = Math.min(renderer.xr.isPresenting ? 0.04 : 0.05, game.lastTime === undefined ? 0 : (time - game.lastTime) / 1000) * game.speed;
  game.lastTime = time;
  if (game.phase === 'active') {
    if (game.spawnLeft > 0) {
      game.spawnTimer -= dt;
      if (game.spawnTimer <= 0) {
        game.enemies.push(makeEnemy(game.wave));
        game.spawnLeft--;
        game.spawnTimer = Math.max(0.56, 1.18 - game.wave * 0.025);
        syncUi();
      }
    }
    updateEnemies(dt, now);
    updateTowers(dt, now);
    updateShots(dt);
    if (game.spawnLeft === 0 && game.enemies.length === 0 && game.phase === 'active') finishWave();
  }
  updateSparks(dt);
  renderer.render(scene, camera);
}

chooseBuildType('pulse');
syncUi();
renderer.setAnimationLoop(animate);
