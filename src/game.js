import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';

const canvas = document.querySelector('#view');
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc1ad87, 66, 150);

function makeSky(){
  const c=document.createElement('canvas');c.width=2048;c.height=1024;const ctx=c.getContext('2d');
  const g=ctx.createLinearGradient(0,0,0,c.height);g.addColorStop(0,'#687d80');g.addColorStop(.34,'#94a19a');g.addColorStop(.52,'#e2c397');g.addColorStop(.68,'#c7a67d');g.addColorStop(1,'#83745c');ctx.fillStyle=g;ctx.fillRect(0,0,c.width,c.height);
  for(let i=0;i<42;i++){const x=Math.random()*c.width,y=210+Math.random()*260,rx=100+Math.random()*250,ry=12+Math.random()*35;const cloud=ctx.createRadialGradient(x,y,2,x,y,rx);cloud.addColorStop(0,`rgba(244,232,206,${.035+Math.random()*.035})`);cloud.addColorStop(1,'rgba(244,232,206,0)');ctx.fillStyle=cloud;ctx.beginPath();ctx.ellipse(x,y,rx,ry,Math.random()*.1,0,Math.PI*2);ctx.fill();}
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;texture.mapping=THREE.EquirectangularReflectionMapping;scene.background=texture;
}
makeSky();

const playerRig = new THREE.Group();
playerRig.position.set(0, 3.48, 0);
scene.add(playerRig);
const camera = new THREE.PerspectiveCamera(76, 1, 0.06, 190);
camera.position.set(0, 1.63, 0);
camera.rotation.order = 'YXZ';
camera.rotation.x = -0.075;
playerRig.add(camera);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.65));
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');

scene.add(new THREE.HemisphereLight(0xd9ddcd, 0x594c36, 2.05));
const sun = new THREE.DirectionalLight(0xffe0ac, 3.5);
sun.position.set(-26, 37, -30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -38;
sun.shadow.camera.right = 38;
sun.shadow.camera.top = 34;
sun.shadow.camera.bottom = -34;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 105;
sun.shadow.bias = -0.00035;
sun.shadow.normalBias = 0.025;
scene.add(sun);
const warmBounce = new THREE.DirectionalLight(0xb6c3b2, 1.1);
warmBounce.position.set(19, 12, 18);
scene.add(warmBounce);

const ui = {
  health: document.querySelector('#lives'), pips: document.querySelector('#life-pips'), wave: document.querySelector('#wave'),
  waveState: document.querySelector('#wave-state'), waveLabel: document.querySelector('#wave-label'), waveCount: document.querySelector('#wave-count'),
  arrows: document.querySelector('#arrows'), weaponName: document.querySelector('#weapon-name'), weaponLevel: document.querySelector('#weapon-level'),
  weaponDamage: document.querySelector('#weapon-damage'), arrowKind: document.querySelector('#arrow-kind'), nextWeapon: document.querySelector('#next-weapon'),
  upgradeLabel: document.querySelector('#upgrade-label'), launch: document.querySelector('#launch-wave'), toast: document.querySelector('#toast'),
  modal: document.querySelector('#modal'), modalTitle: document.querySelector('#modal-title'), modalKicker: document.querySelector('#modal-kicker'), modalCopy: document.querySelector('#modal-copy'), modalOk: document.querySelector('#modal-ok'),
};

const WEAPONS = [
  { name: 'Rough training bow', arrow: 'Flint point', damage: 24, speed: 49, draw: 0.92, color: 0x886441 },
  { name: 'Hunting bow', arrow: 'Iron point', damage: 37, speed: 56, draw: 1.08, color: 0x91643b },
  { name: 'Yew longbow', arrow: 'Bodkin point', damage: 52, speed: 63, draw: 1.2, color: 0x795034 },
  { name: 'Recurve warbow', arrow: 'Forged broadhead', damage: 71, speed: 71, draw: 1.31, color: 0x68442e },
  { name: 'Composite warbow', arrow: 'Hardened bodkin', damage: 94, speed: 78, draw: 1.43, color: 0x59402c },
  { name: 'English warbow', arrow: 'Tempered steel', damage: 122, speed: 87, draw: 1.58, color: 0x493527 },
  { name: 'Master bow', arrow: 'Armour-piercing head', damage: 154, speed: 96, draw: 1.72, color: 0x3c3126 },
];
const PATH = [
  new THREE.Vector3(-12, 0, -45), new THREE.Vector3(-5, 0, -41), new THREE.Vector3(7, 0, -36),
  new THREE.Vector3(9, 0, -28), new THREE.Vector3(-7, 0, -23), new THREE.Vector3(-10, 0, -17),
  new THREE.Vector3(5, 0, -13), new THREE.Vector3(7, 0, -9), new THREE.Vector3(-2, 0, -7),
  new THREE.Vector3(0, 0, -4.4),
];
const pathCurve = new THREE.CatmullRomCurve3(PATH, false, 'centripetal', 0.4);
const pathLength = pathCurve.getLength();

const state = {
  health: 20, wave: 1, weaponIndex: 0, kills: 0, phase: 'ready', spawnLeft: 0, spawnClock: 0,
  enemies: [], arrows: [], sparks: [], controllers: [], rightController: null, leftController: null,
  drawnArrow: null, drawStart: null, movementSpeed: 2.7,
  desktopPitch: -0.075, desktopYaw: 0, lastTime: 0, toastTimeout: null, audioOn: true, audio: null,
  shotsThisWave: 0, hitsThisWave: 0,
};

function mat(color, roughness = 0.78, metalness = 0, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...options });
}
function add(parent, geometry, material, position, cast = true, receive = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}
function proceduralTexture(kind, size = 512) {
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  if (kind === 'dirt') {
    ctx.fillStyle = '#817052'; ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 42000; i++) {
      const shade = 65 + Math.random() * 95;
      ctx.fillStyle = `rgba(${shade},${shade * 0.91},${shade * 0.68},${Math.random() * 0.2})`;
      const r = Math.random() * 2.5 + 0.3; ctx.beginPath(); ctx.arc(Math.random() * size, Math.random() * size, r, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 30; i++) {
      ctx.strokeStyle = 'rgba(52,45,32,.26)'; ctx.lineWidth = Math.random() * 2 + 0.5; ctx.beginPath();
      const x = Math.random() * size, y = Math.random() * size; ctx.moveTo(x, y); ctx.lineTo(x + (Math.random() - .5) * 26, y + Math.random() * 22); ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#aaa18d'; ctx.fillRect(0, 0, size, size);
    const rows = 7, cols = 5, h = size / rows, w = size / cols;
    for (let row = 0; row < rows; row++) for (let col = -1; col < cols + 1; col++) {
      const x = col * w + ((row % 2) * w / 2), y = row * h;
      const tone = 117 + Math.random() * 56;
      ctx.fillStyle = `rgb(${tone},${tone * .97},${tone * .87})`;
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      ctx.strokeStyle = 'rgba(58,52,43,.22)'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      for (let k = 0; k < 10; k++) { ctx.fillStyle = `rgba(46,42,36,${Math.random() * .12})`; ctx.fillRect(x + Math.random() * w, y + Math.random() * h, 4 + Math.random() * 17, 2 + Math.random() * 5); }
    }
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4; return tex;
}
const dirtTexture = proceduralTexture('dirt');
dirtTexture.repeat.set(12, 20);
const dirtBump = dirtTexture.clone(); dirtBump.colorSpace = THREE.NoColorSpace; dirtBump.needsUpdate = true;
const dirtMat = new THREE.MeshStandardMaterial({ map: dirtTexture, bumpMap: dirtBump, bumpScale: 0.095, roughness: 1, color: '#c3b08a' });
const stoneTexture = proceduralTexture('stone');
stoneTexture.repeat.set(1.2, 1.5);
const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTexture, bumpMap: stoneTexture, bumpScale: 0.035, roughness: 0.9, color: '#c2b9a5' });
const darkStone = mat('#514d43', .91);
const woodMat = mat('#705034', .69);
const timberMat = mat('#37291d', .79);
const ironMat = mat('#30312b', .42, .72);
const leatherMat = mat('#62422c', .88);
const clothBrown = mat('#645043', .94);
const clothRed = mat('#624039', .94);

function addTerrain() {
  const ground = add(scene, new THREE.PlaneGeometry(340, 340), dirtMat, [0, -0.35, -55], false, true);
  ground.rotation.x = -Math.PI / 2;
  const roadCurve = new THREE.CatmullRomCurve3(PATH.map(p => new THREE.Vector3(p.x, .015, p.z)), false, 'centripetal', .4);
  const road = add(scene, new THREE.TubeGeometry(roadCurve, 220, 1.18, 10, false), mat('#78684a', .98), [0, 0, 0], false, true);
  road.scale.y = .18;

  // Low dry banks give the road a worn, raised edge.
  for (let i = 0; i < 54; i++) {
    const t = (i + .5) / 54, p = roadCurve.getPointAt(t), tangent = roadCurve.getTangentAt(t);
    const side = i % 2 ? 1 : -1;
    const n = new THREE.Vector3(-tangent.z, 0, tangent.x).multiplyScalar(side * (1.4 + Math.random() * 1.2));
    const pebble = add(scene, new THREE.DodecahedronGeometry(.2 + Math.random() * .55, 0), mat(['#8e8065','#766950','#a08d6c'][i % 3], .97), [p.x + n.x, -.16 + Math.random() * .08, p.z + n.z]);
    pebble.scale.y = .35 + Math.random() * .3;
  }

  // Distance layers: low hills, ridge-cut mountains and an old frontier tree line.
  const addRidge=(z,baseY,color,seed)=>{
    const positions=[],indices=[],samples=64,minX=-122,maxX=122;
    const peak=(x)=>{const broad=10+7*Math.sin(x*.043+seed)+4*Math.sin(x*.105+seed*2);const shoulder=4*Math.sin(x*.31+seed*4)+2.5*Math.sin(x*.58+seed);return Math.max(2,broad+shoulder);};
    for(let i=0;i<=samples;i++){const x=minX+(maxX-minX)*i/samples;positions.push(x,baseY,z,x,baseY+peak(x),z+(Math.sin(x*.04+seed)*3));}
    for(let i=0;i<samples;i++){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();
    const ridge=new THREE.Mesh(geometry,mat(color,1,0,{side:THREE.DoubleSide}));ridge.receiveShadow=true;ridge.castShadow=false;scene.add(ridge);
  };
  addRidge(-133,-5,'#6f786c',1.4);addRidge(-106,-4,'#87866e',3.1);
  for (let i = 0; i < 30; i++) {
    const side = i % 2 ? 1 : -1;
    const z = -8 - Math.random() * 61;
    const x = side * (10 + Math.random() * 26);
    const trunk = add(scene, new THREE.CylinderGeometry(.16, .29, 2.2, 7), mat('#473626', 1), [x, .65, z]);
    trunk.rotation.z = (Math.random() - .5) * .22;
    for (let tier = 0; tier < 3; tier++) {
      const crown = add(scene, new THREE.ConeGeometry(1.25 - tier * .19, 2.2, 8), mat(['#46513a','#55543c','#676044'][i % 3], 1), [x, 1.8 + tier * 1.05, z]);
      crown.scale.z = .68;
    }
  }
  for (let i = 0; i < 80; i++) {
    const x = (Math.random() - .5) * 70, z = -10 - Math.random() * 62;
    const nearRoad = roadCurve.getPoints(60).some(p => Math.hypot(p.x - x, p.z - z) < 2.1);
    if (nearRoad || Math.abs(x) < 5 && z > -14) continue;
    const tuft = new THREE.Group(); tuft.position.set(x, -.15, z); scene.add(tuft);
    for (let j = 0; j < 3; j++) {
      const blade = add(tuft, new THREE.ConeGeometry(.045, .35 + Math.random() * .4, 4), mat(i % 3 ? '#666c45' : '#8a7749', 1), [(Math.random() - .5) * .25, .2, (Math.random() - .5) * .25], false, false);
      blade.rotation.z = (Math.random() - .5) * .6;
    }
  }
}

function addTower() {
  const shaft = add(scene, new THREE.CylinderGeometry(3.15, 4.05, 4.0, 20, 3), stoneMat, [0, 1.55, 0]);
  shaft.castShadow = true;
  const footing = add(scene, new THREE.CylinderGeometry(4.15, 4.5, .55, 20), darkStone, [0, -.72, 0]);
  add(scene, new THREE.CylinderGeometry(4.15, 4.15, .45, 28), darkStone, [0, 3.45, 0]);
  add(scene, new THREE.CylinderGeometry(3.89, 4.02, .18, 28), stoneMat, [0, 3.76, 0]);
  // Broad stone paving laid across the tower roof.
  for (let z = -3; z <= 3; z++) for (let x = -3; x <= 3; x++) {
    if (x * x + z * z > 13.4) continue;
    const slab = add(scene, new THREE.BoxGeometry(1.02, .12, 1.02), (x + z) % 3 ? stoneMat : darkStone, [x * 1.08, 3.89, z * 1.08], false, true);
    slab.rotation.y = (x + z) % 2 ? .006 : -.006;
  }
  const wallMaterial = stoneMat;
  const parapetY = 4.42;
  const segments = [
    [-3.15,-3.55,1.25,.86,.6], [-2.05,-3.55,.65,.86,.6], [2.05,-3.55,.65,.86,.6], [3.15,-3.55,1.25,.86,.6],
    [-3.55,-2.9,.6,.86,1.4], [-3.55,-1.45,.6,.86,1.2], [-3.55,0,.6,.86,1.2], [-3.55,1.45,.6,.86,1.2], [-3.55,2.9,.6,.86,1.2],
    [3.55,-2.9,.6,.86,1.4], [3.55,-1.45,.6,.86,1.2], [3.55,0,.6,.86,1.2], [3.55,1.45,.6,.86,1.2], [3.55,2.9,.6,.86,1.2],
    [-3.1,3.55,1.35,.86,.6], [-1.65,3.55,1.35,.86,.6], [0,3.55,1.35,.86,.6], [1.65,3.55,1.35,.86,.6], [3.1,3.55,1.35,.86,.6],
  ];
  for (const [x,z,w,h,d] of segments) {
    const block = add(scene, new THREE.BoxGeometry(w,h,d), wallMaterial, [x, parapetY, z]);
    block.castShadow = true;
  }
  // Heavy corner merlons, chipped-looking stone caps, iron arrow loops and the defender's painted board.
  for (const [x,z] of [[-3.45,-3.4],[3.45,-3.4],[-3.45,3.4],[3.45,3.4]]) {
    add(scene, new THREE.BoxGeometry(.86,.31,.86), darkStone, [x,4.99,z]);
    add(scene, new THREE.BoxGeometry(.72,.08,.72), mat('#d0c5ad',.91), [x,5.17,z]);
  }
  add(scene,new THREE.BoxGeometry(.12,.45,2.0),timberMat,[-3.76,4.66,0]);
  const signFace = makeText('FANMAN VR', 700, 160, '#f0d69a', '#392d21');
  signFace.scale.set(1.7,1.7,1); signFace.position.set(-3.69,4.67,0);signFace.rotation.y=Math.PI/2;scene.add(signFace);
  for (const x of [-2.8,-1.7,1.7,2.8]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(.105,.025,6,12), ironMat);
    loop.position.set(x,4.53,-3.28); loop.rotation.x = Math.PI/2; scene.add(loop);
  }
  // Roof beams, a winch, bundled spare arrows, and a hooded lantern.
  add(scene,new THREE.BoxGeometry(6.15,.2,.22),woodMat,[0,3.98,2.45]);
  for (const x of [-2.45,2.45]) add(scene,new THREE.BoxGeometry(.22,.2,5.0),woodMat,[x,3.98,0]);
  const rack = new THREE.Group(); rack.position.set(-2.65,4.0,2.05); rack.rotation.y=.4; scene.add(rack);
  add(rack,new THREE.BoxGeometry(.8,.12,.18),timberMat,[0,0,0]);
  for(let i=0;i<5;i++){const a=add(rack,new THREE.CylinderGeometry(.016,.02,1.15,6),woodMat,[-.3+i*.15,.55,0]);a.rotation.x=.08;add(rack,new THREE.ConeGeometry(.045,.15,6),ironMat,[-.3+i*.15,1.19,0]);}
  const lantern=new THREE.Group();lantern.position.set(2.7,4.15,2.3);scene.add(lantern);
  add(lantern,new THREE.BoxGeometry(.32,.42,.32),mat('#785a34',.38,.42,{emissive:'#e69b3b',emissiveIntensity:.8}),[0,.35,0]);
  add(lantern,new THREE.ConeGeometry(.27,.2,4),ironMat,[0,.66,0]);
  const flame=new THREE.PointLight(0xffae50,15,9,2);flame.position.set(0,.42,0);lantern.add(flame);

  // The tower doorway sits at the end of the invasion road.
  add(scene,new THREE.BoxGeometry(1.65,2.15,.16),mat('#201b16',.95),[0,.68,-3.16],false,true);
  add(scene,new THREE.BoxGeometry(1.85,.18,.24),darkStone,[0,1.77,-3.12]);
  add(scene,new THREE.BoxGeometry(.12,2.1,.23),darkStone,[-.89,.7,-3.12]);
  add(scene,new THREE.BoxGeometry(.12,2.1,.23),darkStone,[.89,.7,-3.12]);
  return { shaft };
}

function makeText(text, width, height, color, bg) {
  const canvasText=document.createElement('canvas');canvasText.width=width;canvasText.height=height;
  const ctx=canvasText.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);ctx.strokeStyle='rgba(224,196,139,.7)';ctx.lineWidth=6;ctx.strokeRect(5,5,width-10,height-10);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='800 72px Arial';ctx.fillStyle=color;ctx.fillText(text,width/2,height/2,width-40);
  const texture=new THREE.CanvasTexture(canvasText);texture.colorSpace=THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(1,height/width),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
}

function makeBow(weapon, vr = false) {
  const root = new THREE.Group();
  const length = weapon.draw;
  const points = [new THREE.Vector3(0,-length*.5,0),new THREE.Vector3(.23,-length*.34,0),new THREE.Vector3(.31,-length*.08,0),new THREE.Vector3(.27,length*.26,0),new THREE.Vector3(0,length*.5,0)];
  const curve = new THREE.CatmullRomCurve3(points);
  const limb = new THREE.Mesh(new THREE.TubeGeometry(curve,32,.037,8,false),mat(weapon.color,.51));
  root.add(limb);
  const stringPoints=[points[0],new THREE.Vector3(-.06,0,.015),points.at(-1)];
  const stringGeometry=new THREE.BufferGeometry().setFromPoints(stringPoints);
  const string=new THREE.Line(stringGeometry,new THREE.LineBasicMaterial({color:'#d6cbb3'}));root.add(string);
  add(root,new THREE.CylinderGeometry(.052,.055,.22,8),leatherMat,[.14,0,0]).rotation.z=Math.PI/2;
  const wrap=add(root,new THREE.CylinderGeometry(.061,.061,.12,8),mat('#ad8857',.88),[.14,0,0]);wrap.rotation.z=Math.PI/2;
  const hand=add(root,new THREE.SphereGeometry(.14,12,10),leatherMat,[.24,-.04,.015]);hand.scale.set(.78,1.25,.78);
  if(vr){root.scale.setScalar(.7);root.position.set(.04,-.03,-.2);}
  else {root.scale.setScalar(.77);root.position.set(.51,-.43,-.94);root.rotation.z=-.18;root.rotation.y=-.1;}
  return root;
}

const bowHolder = new THREE.Group();
camera.add(bowHolder);
let desktopBow = makeBow(WEAPONS[0],false);bowHolder.add(desktopBow);
const vrBow = makeBow(WEAPONS[0],true);
let vrBowAttached=false;

// A visible back quiver gives the draw action a clear source when the player turns.
const backQuiver=new THREE.Group();backQuiver.position.set(-.28,1.23,.34);playerRig.add(backQuiver);
add(backQuiver,new THREE.CylinderGeometry(.12,.16,.48,10),leatherMat,[0,0,0]);
for(let i=0;i<5;i++){
  const shaft=add(backQuiver,new THREE.CylinderGeometry(.012,.016,.82,6),woodMat,[(i-2)*.045,.48,0]);
  shaft.rotation.z=(i-2)*.035;
  add(backQuiver,new THREE.ConeGeometry(.035,.12,5),ironMat,[(i-2)*.045,.95,0]);
  add(backQuiver,new THREE.BoxGeometry(.012,.12,.06),mat(i%2?'#aa654b':'#d6bb91',.84),[(i-2)*.045,.15,.025]);
}

function makeArrow() {
  const root=new THREE.Group();
  const shaft=add(root,new THREE.CylinderGeometry(.015,.019,.92,7),mat('#8a6640',.62),[0,0,0]);
  add(root,new THREE.ConeGeometry(.058,.18,6),mat('#b5a181',.33,.72),[0,.55,0]);
  add(root,new THREE.CylinderGeometry(.019,.019,.055,6),mat('#54483b',.69),[0,-.52,0]);
  for(const side of [-1,1]){
    const feather=add(root,new THREE.BoxGeometry(.012,.22,.07),mat(side<0?'#aa654b':'#dbb596',.84),[side*.028,-.36,0]);feather.rotation.z=side*.14;
  }
  return root;
}

function makeEnemy(kind) {
  const brute=kind==='brute',runner=kind==='runner';
  const scale = brute ? 1.25 : runner ? 0.85 : 1;
  const group=new THREE.Group();
  const tunic=kind==='raider'?clothRed:clothBrown;
  const torso=add(group,new THREE.CapsuleGeometry(.29,.62,4,10),tunic,[0,1.0*scale,0]);
  torso.scale.set(.88,1, .65);
  const belt=add(group,new THREE.CylinderGeometry(.29,.3,.12,10),leatherMat,[0,.77*scale,0]);belt.rotation.x=Math.PI/2;
  const head=add(group,new THREE.SphereGeometry(.205,16,12),mat('#a97957',.9),[0,1.57*scale,0]);head.scale.set(1,.92,.93);
  add(group,new THREE.SphereGeometry(.04,8,8),mat('#1f1712',.45),[.075,1.6*scale,.17]);
  const helmet=add(group,new THREE.SphereGeometry(.225,12,8,0,Math.PI*2,0,Math.PI*.53),brute?ironMat:mat('#63523a',.68,.12),[0,1.68*scale,-.012]);
  helmet.scale.set(1.12,.75,1.08);
  const arms=[];
  for(const side of [-1,1]){
    const arm=new THREE.Group();arm.position.set(side*.31,1.27*scale,0);group.add(arm);
    const sleeve=add(arm,new THREE.CapsuleGeometry(.09,.36,3,7),tunic,[side*.04,-.2,0]);sleeve.rotation.z=side*.17;
    add(arm,new THREE.SphereGeometry(.105,9,8),mat('#a97957',.9),[side*.055,-.42,0]);
    arms.push(arm);
  }
  const legs=[];
  for(const side of [-1,1]){
    const leg=new THREE.Group();leg.position.set(side*.13,.67*scale,0);group.add(leg);
    const piece=add(leg,new THREE.CapsuleGeometry(.105,.42,3,7),mat('#4b392b',.91),[0,-.22,0]);
    add(leg,new THREE.BoxGeometry(.19,.12,.34),mat('#362a20',.95),[0,-.48,.06]);legs.push(leg);
  }
  // Scuffed round shield and a short iron raider's blade.
  const shield=new THREE.Group();shield.position.set(-.52,1.02,.08);shield.rotation.y=.14;group.add(shield);
  add(shield,new THREE.CylinderGeometry(.31,.31,.085,12),mat('#615039',.8),[0,0,0]).rotation.x=Math.PI/2;
  add(shield,new THREE.SphereGeometry(.105,10,8),ironMat,[0,0,.053]);
  for(let i=0;i<4;i++)add(shield,new THREE.BoxGeometry(.024,.49,.022),ironMat,[(i-1.5)*.12,0,.058]);
  const blade=new THREE.Group();blade.position.set(.5,.9,.06);blade.rotation.z=-.35;group.add(blade);
  add(blade,new THREE.BoxGeometry(.06,.63,.038),ironMat,[0,.39,0]);
  add(blade,new THREE.BoxGeometry(.26,.055,.07),mat('#47392c',.54,.44),[0,.07,0]);
  group.scale.setScalar(scale);
  const hp=(brute?185:runner?58:82)+state.wave*9;
  const speed=(brute?2.05:runner?4.25:2.75)*(1+Math.min(state.wave*.018,.19));
  scene.add(group);
  return{group,arms,legs,hp,maxHp:hp,speed,kind,radius:brute ? .68 : .44,progress:0,phase:Math.random()*6,flash:0};
}

function placeEnemy(enemy) {
  const t=THREE.MathUtils.clamp(enemy.progress/pathLength,0,1);
  const p=pathCurve.getPointAt(t), tangent=pathCurve.getTangentAt(t);
  enemy.group.position.set(p.x,Math.abs(Math.sin(enemy.phase))*0.035,p.z);
  enemy.group.rotation.y=Math.atan2(tangent.x,tangent.z);
  const stride=Math.sin(enemy.phase);
  enemy.legs[0].rotation.x=stride*.48;enemy.legs[1].rotation.x=-stride*.48;
  enemy.arms[0].rotation.x=-stride*.23;enemy.arms[1].rotation.x=stride*.32;
}

function spawnEnemy() {
  const kind=state.wave>=4&&Math.random()<.16?'brute':state.wave>1&&Math.random()<.28?'runner':'raider';
  const enemy=makeEnemy(kind);enemy.progress=pathLength*.38;placeEnemy(enemy);state.enemies.push(enemy);
}
function cleanEnemy(enemy) {
  scene.remove(enemy.group);
  enemy.group.traverse(o=>{if(o.geometry)o.geometry.dispose();});
  const i=state.enemies.indexOf(enemy);if(i>=0)state.enemies.splice(i,1);
}
function showToast(message,warning=false){ui.toast.textContent=message;ui.toast.classList.toggle('warn',warning);ui.toast.classList.add('show');clearTimeout(state.toastTimeout);state.toastTimeout=setTimeout(()=>ui.toast.classList.remove('show'),2200);}
function chirp(freq=360,duration=.09,gainValue=.025){if(!state.audioOn)return;try{state.audio??=new AudioContext();if(state.audio.state==='suspended')state.audio.resume();const osc=state.audio.createOscillator(),gain=state.audio.createGain();osc.type='triangle';osc.frequency.setValueAtTime(freq,state.audio.currentTime);osc.frequency.exponentialRampToValueAtTime(Math.max(65,freq*.62),state.audio.currentTime+duration);gain.gain.setValueAtTime(gainValue,state.audio.currentTime);gain.gain.exponentialRampToValueAtTime(.0001,state.audio.currentTime+duration);osc.connect(gain);gain.connect(state.audio.destination);osc.start();osc.stop(state.audio.currentTime+duration+.02);}catch{}}

function burst(position,color=0x896a40,count=5){for(let i=0;i<count;i++){const mesh=new THREE.Mesh(new THREE.SphereGeometry(.025+Math.random()*.025,6,5),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.92}));mesh.position.copy(position);scene.add(mesh);state.sparks.push({mesh,v:new THREE.Vector3((Math.random()-.5)*2,Math.random()*1.6,(Math.random()-.5)*2),life:.28+Math.random()*.2});}}
function fireArrow(origin,direction,power=1){
  if(state.phase==='gameover')return;
  if(state.phase!=='active'){showToast('Start the wave before loosing an arrow.',true);return;}
  const arrow=makeArrow();
  const dir=direction.clone().normalize();
  arrow.position.copy(origin).addScaledVector(dir,.42).add(new THREE.Vector3(0,-.08,0));
  arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);
  scene.add(arrow);
  state.arrows.push({mesh:arrow,velocity:dir.clone().multiplyScalar(WEAPONS[state.weaponIndex].speed*power),damage:WEAPONS[state.weaponIndex].damage*power,life:2.1});
  state.shotsThisWave++;chirp(220+state.weaponIndex*27,.06,.018);
}
function hitEnemy(enemy,damage,point){
  if(!state.enemies.includes(enemy))return;
  enemy.hp-=damage;enemy.flash=.11;burst(point,0xa7855b,3);state.hitsThisWave++;
  if(enemy.hp<=0){state.kills++;burst(enemy.group.position.clone().add(new THREE.Vector3(0,1,0)),0x936b42,8);cleanEnemy(enemy);chirp(460,.07,.02);}
  syncUI();
}
function breach(enemy){
  cleanEnemy(enemy);state.health=Math.max(0,state.health-1);chirp(120,.18,.05);showToast('A raider reached the tower gate.',true);syncUI();
  if(state.health===0)gameOver();
}

function updateCombat(dt,time){
  updateQuestMovement(dt);
  if(state.phase==='active'){
    state.spawnClock-=dt;
    if(state.spawnLeft>0&&state.spawnClock<=0){spawnEnemy();state.spawnLeft--;state.spawnClock=Math.max(.72,1.65-state.wave*.035);syncUI();}
    for(const enemy of [...state.enemies]){enemy.phase+=dt*7;enemy.progress+=enemy.speed*dt;placeEnemy(enemy);if(enemy.progress>=pathLength){breach(enemy);if(state.phase==='gameover')break;}}
    for(let i=state.arrows.length-1;i>=0;i--){
      const arrow=state.arrows[i];const previous=arrow.mesh.position.clone();
      arrow.velocity.y-=9.8*dt;arrow.mesh.position.addScaledVector(arrow.velocity,dt);arrow.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),arrow.velocity.clone().normalize());
      arrow.life-=dt;let struck=null,impact=null;
      for(const enemy of state.enemies){const center=enemy.group.position.clone().add(new THREE.Vector3(0,1.05*(enemy.kind==='brute'?1.25:1),0));const seg=arrow.mesh.position.clone().sub(previous);const q=seg.lengthSq()?THREE.MathUtils.clamp(center.clone().sub(previous).dot(seg)/seg.lengthSq(),0,1):0;const closest=previous.addScaledVector(seg,q);if(closest.distanceTo(center)<enemy.radius){struck=enemy;impact=closest;break;}}
      if(struck){hitEnemy(struck,arrow.damage,impact);scene.remove(arrow.mesh);arrow.mesh.traverse(o=>{if(o.geometry)o.geometry.dispose();});state.arrows.splice(i,1);}
      else if(arrow.life<=0||arrow.mesh.position.y<-.1){scene.remove(arrow.mesh);arrow.mesh.traverse(o=>{if(o.geometry)o.geometry.dispose();});state.arrows.splice(i,1);}
    }
    if(state.spawnLeft===0&&state.enemies.length===0&&state.phase==='active')finishWave();
  }
  for(let i=state.sparks.length-1;i>=0;i--){const p=state.sparks[i];p.life-=dt;p.v.y-=6*dt;p.mesh.position.addScaledVector(p.v,dt);p.mesh.material.opacity=Math.max(0,p.life*3);if(p.life<=0){scene.remove(p.mesh);p.mesh.geometry.dispose();p.mesh.material.dispose();state.sparks.splice(i,1);}}
}

function startWave(){
  if(state.phase==='active')return;
  if(state.phase==='gameover'){restart();return;}
  state.phase='active';state.spawnLeft=7+state.wave*2;state.spawnClock=.1;state.shotsThisWave=0;state.hitsThisWave=0;
  showToast(`Wave ${String(state.wave).padStart(2,'0')} — raiders on the road.`);chirp(390,.14,.035);syncUI();
}
function finishWave(){
  state.phase='clear';
  showToast(state.weaponIndex<WEAPONS.length-1?'Wave survived. Visit the wall armory to upgrade.':'The tower holds. Your bow is fully mastered.');
  state.wave++;chirp(620,.2,.045);syncUI();
}
function gameOver(){
  state.phase='gameover';ui.modalKicker.textContent='TOWER BREACHED';ui.modalTitle.textContent='The gate has fallen.';ui.modalCopy.textContent=`Fanman VR held through wave ${String(Math.max(1,state.wave-1)).padStart(2,'0')} and brought down ${state.kills} raiders. Draw again from the watchtower.`;ui.modalOk.textContent='DEFEND THE TOWER AGAIN';ui.modal.hidden=false;syncUI();
}
function restart(){
  for(const enemy of [...state.enemies])cleanEnemy(enemy);for(const arrow of state.arrows)scene.remove(arrow.mesh);for(const spark of state.sparks)scene.remove(spark.mesh);
  state.arrows=[];state.sparks=[];state.health=20;state.wave=1;state.weaponIndex=0;state.kills=0;state.phase='ready';state.spawnLeft=0;state.desktopYaw=0;state.desktopPitch=-.015;playerRig.rotation.y=0;camera.rotation.set(state.desktopPitch,0,0);
  desktopBow.removeFromParent();desktopBow=makeBow(WEAPONS[0],false);bowHolder.add(desktopBow);ui.modal.hidden=true;syncUI();showToast('Fanman VR is back on the watch.');
}

function syncUI(){
  ui.health.textContent=state.health;ui.wave.textContent=String(state.wave).padStart(2,'0');ui.waveCount.textContent=`Wave ${String(state.wave).padStart(2,'0')}`;
  ui.waveState.textContent=state.phase==='active'?'UNDER ATTACK':state.phase==='clear'?'UPGRADED':state.phase==='gameover'?'BREACHED':'READY';
  ui.waveLabel.textContent=state.phase==='active'?'RAIDERS ON THE ROAD':state.phase==='clear'?'WEAPON IMPROVED':'RAIDERS SPOTTED';
  ui.launch.disabled=state.phase==='active';
  ui.launch.querySelector('strong').textContent=state.phase==='active'?`${state.enemies.length+state.spawnLeft} raiders incoming`:state.phase==='clear'?'Start next wave':state.phase==='gameover'?'Defend again':'Start wave';
  ui.launch.querySelector('small').textContent=state.phase==='active'?'HOLD THE NORTH GATE':state.phase==='clear'?'YOUR BOW HAS IMPROVED':'THE GATE IS HOLDING';
  ui.weaponName.textContent=WEAPONS[state.weaponIndex].name;ui.weaponLevel.textContent=['I','II','III','IV','V','VI','VII'][state.weaponIndex];
  ui.weaponDamage.textContent=WEAPONS[state.weaponIndex].damage;ui.arrowKind.textContent=WEAPONS[state.weaponIndex].arrow;
  ui.nextWeapon.textContent=WEAPONS[Math.min(state.weaponIndex+1,WEAPONS.length-1)].name;
  ui.upgradeLabel.textContent=state.weaponIndex===WEAPONS.length-1?'MASTER BOW':'NEXT WAVE UPGRADE';
  [...ui.pips.children].forEach((pip,i)=>pip.classList.toggle('off',i>=state.health/2));
  ui.arrows.textContent='∞';
  if(armoryMesh)updateArmory();
}

function updatePanel(mesh,title,subtitle){
  const c=mesh.userData.canvas,ctx=mesh.userData.ctx;ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle='#29251d';ctx.fillRect(0,0,c.width,c.height);ctx.strokeStyle='#d0aa66';ctx.lineWidth=5;ctx.strokeRect(3,3,c.width-6,c.height-6);ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#f0d8a8';ctx.font='700 34px Arial';ctx.fillText(title,c.width/2,42,c.width-22);ctx.fillStyle='#d3c5a6';ctx.font='500 20px Arial';ctx.fillText(subtitle,c.width/2,77,c.width-22);mesh.userData.texture.needsUpdate=true;
}
function panel(title,subtitle,w,h){const c=document.createElement('canvas');c.width=640;c.height=112;const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,side:THREE.DoubleSide}));mesh.userData.canvas=c;mesh.userData.ctx=c.getContext('2d');mesh.userData.texture=mesh.material.map;updatePanel(mesh,title,subtitle);return mesh;}
let armoryMesh=null;
function updateArmory(){
  const c=armoryMesh.userData.canvas,ctx=armoryMesh.userData.ctx;
  ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle='#211f19';ctx.fillRect(0,0,c.width,c.height);
  ctx.strokeStyle='#d0aa66';ctx.lineWidth=7;ctx.strokeRect(5,5,c.width-10,c.height-10);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#e5bd73';ctx.font='700 32px Arial';ctx.fillText('FANMAN  /  TOWER ARMORY',320,45);
  ctx.fillStyle='#eee0c2';ctx.font='700 27px Arial';ctx.fillText(WEAPONS[state.weaponIndex].name,320,100);
  ctx.fillStyle='#c6b99b';ctx.font='20px Arial';ctx.fillText(`${WEAPONS[state.weaponIndex].damage} DAMAGE   ·   WAVE ${String(state.wave).padStart(2,'0')}`,320,137);
  ctx.fillStyle='#6c512e';ctx.fillRect(20,184,286,86);ctx.fillRect(334,184,286,86);
  ctx.strokeStyle='#d0aa66';ctx.lineWidth=2;ctx.strokeRect(20,184,286,86);ctx.strokeRect(334,184,286,86);
  ctx.fillStyle='#f4dfb2';ctx.font='700 24px Arial';ctx.fillText('UPGRADE BOW',163,216);ctx.fillText('START WAVE',477,216);
  ctx.fillStyle='#cbbd9e';ctx.font='17px Arial';ctx.fillText(state.weaponIndex<WEAPONS.length-1?`NEXT: ${WEAPONS[state.weaponIndex+1].name}`:'BOW FULLY MASTERED',163,246);
  ctx.fillText(state.phase==='active'?'RAID IN PROGRESS':'READY TO DEFEND',477,246);armoryMesh.userData.texture.needsUpdate=true;
}
function buildArmory(){
  add(scene,new THREE.BoxGeometry(1.95,1.18,.16),timberMat,[0,4.72,3.08]);
  const c=document.createElement('canvas');c.width=640;c.height=300;const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
  armoryMesh=new THREE.Mesh(new THREE.PlaneGeometry(1.78,.84),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
  armoryMesh.position.set(0,4.72,2.985);armoryMesh.rotation.y=Math.PI;armoryMesh.userData={canvas:c,ctx:c.getContext('2d'),texture};scene.add(armoryMesh);updateArmory();
}
function upgradeWeapon(){
  if(state.phase==='active'){showToast('The armory is locked during a raid.',true);return;}
  if(state.weaponIndex>=WEAPONS.length-1){showToast('Your bow is fully mastered.');return;}
  state.weaponIndex++;const next=WEAPONS[state.weaponIndex];
  desktopBow.removeFromParent();desktopBow=makeBow(next,false);bowHolder.add(desktopBow);
  for(const c of state.controllers)if(c.userData.handedness==='left'){c.getObjectByName('fanman-bow')?.removeFromParent();const bow=makeBow(next,true);bow.name='fanman-bow';c.add(bow);}
  showToast(`${next.name} ready at the armory.`);syncUI();
}

addTerrain();addTower();buildArmory();
for(let i=0;i<10;i++){const t=i/10,p=pathCurve.getPointAt(t);const post=add(scene,new THREE.CylinderGeometry(.11,.17,1.5,7),mat('#4a3927',.93),[p.x+(i%2?1:-1)*2.1,.6,p.z]);post.rotation.z=(Math.random()-.5)*.17;}
const bannerPole=add(scene,new THREE.CylinderGeometry(.045,.07,4.7,8),ironMat,[-3.1,6.2,2.5]);
const banner=add(scene,new THREE.PlaneGeometry(1.6,1.0),mat('#6b4431',.95,0,{side:THREE.DoubleSide}),[-2.3,7.3,2.5]);
banner.rotation.y=-.28;

const raycaster=new THREE.Raycaster();
const controllerRay=new THREE.Vector3();
function startDrawing(controller){
  if(controller!==state.rightController||state.drawnArrow)return;
  const arrow=makeArrow();controller.add(arrow);arrow.position.set(0,-.04,-.36);arrow.rotation.x=-Math.PI/2;
  state.drawnArrow=arrow;state.drawStart=new THREE.Vector3();controller.getWorldPosition(state.drawStart);
}
function releaseArrow(){
  if(!state.drawnArrow||!state.rightController)return;
  const hand=new THREE.Vector3();state.rightController.getWorldPosition(hand);const pull=state.drawStart.distanceTo(hand);
  const arrow=state.drawnArrow;state.drawnArrow=null;state.drawStart=null;if(pull<.16){arrow.removeFromParent();return;}
  const direction=new THREE.Vector3(0,0,-1).applyQuaternion(state.leftController.getWorldQuaternion(new THREE.Quaternion())).normalize();
  const origin=new THREE.Vector3();arrow.getWorldPosition(origin);arrow.removeFromParent();fireArrow(origin,direction,Math.min(1.5,pull/.55));
}
function interactArmory(controller){
  controllerRay.set(0,0,-1).applyQuaternion(controller.getWorldQuaternion(new THREE.Quaternion())).normalize();const origin=new THREE.Vector3();controller.getWorldPosition(origin);raycaster.set(origin,controllerRay);
  const hit=raycaster.intersectObject(armoryMesh,false)[0];if(!hit)return;
  if(hit.uv.x<.5)upgradeWeapon();else if(state.phase!=='active')startWave();
}
function updateQuestMovement(dt){
  if(!renderer.xr.isPresenting)return;const session=renderer.xr.getSession();if(!session)return;
  const pad=session.inputSources.find(s=>s.handedness==='left'&&s.gamepad)?.gamepad;if(!pad)return;
  const a=pad.axes,x=a.length>=4?a[2]:a[0],z=a.length>=4?a[3]:a[1];if(Math.hypot(x||0,z||0)<.12)return;
  const move=new THREE.Vector3(x||0,0,z||0).applyAxisAngle(new THREE.Vector3(0,1,0),playerRig.rotation.y).multiplyScalar(state.movementSpeed*dt);
  const nx=playerRig.position.x+move.x,nz=playerRig.position.z+move.z;if(Math.hypot(nx,nz)<2.95){playerRig.position.x=nx;playerRig.position.z=nz;}
}
for(let i=0;i<2;i++){
  const controller=renderer.xr.getController(i);state.controllers.push(controller);scene.add(controller);
  controller.addEventListener('connected',event=>{
    controller.userData.handedness=event.data.handedness;
    if(event.data.handedness==='left'){state.leftController=controller;if(!controller.getObjectByName('fanman-bow')){const bow=makeBow(WEAPONS[state.weaponIndex],true);bow.name='fanman-bow';controller.add(bow);}}
    if(event.data.handedness==='right')state.rightController=controller;
  });
  controller.addEventListener('disconnected',()=>{if(state.leftController===controller)state.leftController=null;if(state.rightController===controller)state.rightController=null;});
  controller.addEventListener('select',()=>interactArmory(controller));
  controller.addEventListener('squeezestart',()=>startDrawing(controller));
  controller.addEventListener('squeezeend',()=>{if(controller===state.rightController)releaseArrow();});
}

const vrButton=VRButton.createButton(renderer,{optionalFeatures:['local-floor','bounded-floor','hand-tracking']});
vrButton.classList.add('VRButton');document.body.appendChild(vrButton);
vrButton.style.display='none';
renderer.xr.addEventListener('sessionstart',()=>{document.body.classList.add('quest-session');showToast('Left stick moves. Hold right grip, pull back, release to shoot.');});
renderer.xr.addEventListener('sessionend',()=>{document.body.classList.remove('quest-session');});
if(navigator.xr?.isSessionSupported){navigator.xr.isSessionSupported('immersive-vr').then(supported=>{vrButton.style.display=supported?'':'none';}).catch(()=>{vrButton.style.display='none';});}

let pointerLocked=false;
document.body.classList.add('quest-only');
canvas.addEventListener('click',event=>{
  if(!renderer.xr.isPresenting)showToast('Fanman VR requires a Meta Quest headset.',true);
});
document.addEventListener('pointerlockchange',()=>{pointerLocked=document.pointerLockElement===canvas;document.querySelector('#scene-hint').innerHTML=pointerLocked?'<span class="hint-key">ESC</span><span>RELEASE MOUSE</span><b>·</b><span>CLICK TO SHOOT</span>':'<span class="hint-key">MOUSE</span><span>CLICK VIEW TO AIM</span><b>·</b><span>CLICK TO SHOOT</span><b>·</b><span>SPACE: NEXT WAVE</span>';});
document.addEventListener('mousemove',event=>{if(!pointerLocked||renderer.xr.isPresenting)return;state.desktopYaw-=event.movementX*.0018;state.desktopPitch=THREE.MathUtils.clamp(state.desktopPitch-event.movementY*.0018,-.82,.55);playerRig.rotation.y=state.desktopYaw;camera.rotation.x=state.desktopPitch;});

ui.launch.addEventListener('click',startWave);
document.querySelector('#sound-toggle').addEventListener('click',event=>{state.audioOn=!state.audioOn;event.currentTarget.textContent=state.audioOn?'♫':'♪';event.currentTarget.style.opacity=state.audioOn?'1':'.48';showToast(state.audioOn?'Sound on':'Sound off');});
document.querySelector('#help-button').addEventListener('click',()=>{ui.modalKicker.textContent="DEFENDER'S FIELD GUIDE";ui.modalTitle.textContent='The tower is yours.';ui.modalCopy.textContent='You are Fanman VR, posted on the North Watchtower. Raiders are coming up the road. Keep the gate intact.';ui.modalOk.textContent='TAKE THE WATCH';ui.modal.hidden=false;});
document.querySelector('#modal-close').addEventListener('click',()=>ui.modal.hidden=true);
ui.modalOk.addEventListener('click',()=>{if(state.phase==='gameover')restart();else ui.modal.hidden=true;});
ui.modal.addEventListener('pointerdown',event=>{if(event.target===ui.modal)ui.modal.hidden=true;});
window.addEventListener('keydown',event=>{if(event.key==='Escape'&&!ui.modal.hidden)ui.modal.hidden=true;});

function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));renderer.setSize(innerWidth,innerHeight,false);}
window.addEventListener('resize',resize);
const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(canvas);
function animate(ms){const dt=Math.min(.045,state.lastTime?(ms-state.lastTime)/1000:0);state.lastTime=ms;updateCombat(dt,ms/1000);renderer.render(scene,camera);}
const initialPips=Array.from({length:10},()=>'<i></i>').join('');ui.pips.innerHTML=initialPips;
syncUI();renderer.setAnimationLoop(animate);
