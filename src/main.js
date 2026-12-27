import * as THREE from "three";

const sounds = {
  collect: new Audio("./sounds/collect.mp3"),
  correct: new Audio("./sounds/correct.mp3"),
  victory: new Audio("./sounds/victory.mp3"),
  warning: new Audio("./sounds/warning.mp3")
};

function playSound(name) {
  const sound = sounds[name];
  if (!sound) return;

  sound.currentTime = 0;
  sound.play().catch(() => {});
}
const root = document.getElementById("game-root");
const hud = document.getElementById("hud");
const startScreen = document.getElementById("start-screen");
const pauseScreen = document.getElementById("pause-screen");
const endScreen = document.getElementById("end-screen");
const puzzlePanel = document.getElementById("puzzle-panel");
const toastEl = document.getElementById("toast");
const promptEl = document.getElementById("interaction-prompt");
const objectiveEl = document.getElementById("objective");
const countEl = document.getElementById("diya-count");
const timerEl = document.getElementById("timer");
const crosshair = document.getElementById("crosshair");

let leftArm,rightArm;
let collectionEffects=[];
let rangoliEffects=[];

let scene, camera, renderer, clock;
let player, playerBody, playerHead, playerGlow;
let gameStarted = false, paused = false, ended = false, puzzleOpen = false;
let collected = 0, timeLeft = 240, lastToast = 0;
let velocityY = 0, grounded = true;
let cameraYaw = 0, cameraPitch = 0.28;
let keys = {};
let nearbyTarget = null;
let puzzleSolved = false;
const collectibles = [];
const interactables = [];
const colliders = [];
const decorativeLights = [];
const symbols = ["sun", "lotus", "star"];
const symbolIcons = { sun: "☀", lotus: "✿", star: "✦" };
const targetSequence = ["sun", "lotus", "star"];
let puzzleInput = [];

const rendererOptions = { antialias: true, powerPreference: "high-performance" };
renderer = new THREE.WebGLRenderer(rendererOptions);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
root.prepend(renderer.domElement);

scene = new THREE.Scene();
scene.background = new THREE.Color(0x17132c);
scene.fog = new THREE.FogExp2(0x17132c, 0.018);
camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 180);
clock = new THREE.Clock();

const hemi = new THREE.HemisphereLight(0x9a9bd1, 0x302036, 1.35);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0xaab9ff, 1.15);
moon.position.set(-18, 28, 12);
moon.castShadow = true;
moon.shadow.mapSize.set(1024, 1024);
moon.shadow.camera.left = -35; moon.shadow.camera.right = 35;
moon.shadow.camera.top = 35; moon.shadow.camera.bottom = -35;
scene.add(moon);

function mat(color, roughness = 0.85, emissive = 0x000000, intensity = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, emissive, emissiveIntensity: intensity });
}
const materials = {
  grass: mat(0x283b32), path: mat(0x8b6952), wall: mat(0xd18b59), wall2: mat(0xb86b51),
  roof: mat(0x57354a), dark: mat(0x2a2034), wood: mat(0x684333), gold: mat(0xffc56b, .45, 0x8b3b00, .4),
  diya: mat(0xffa83e, .35, 0xff7a12, 2), blue: mat(0x537ca0), pink: mat(0xc65b7b),
  green: mat(0x4f8764), white: mat(0xf4dfbd), leaf: mat(0x3c7850)
};

function mesh(geometry, material, parent = scene, position = [0,0,0]) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...position);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function box(parent, x,y,z, sx,sy,sz, material, ry=0) {
  const m = mesh(new THREE.BoxGeometry(sx,sy,sz), material, parent, [x,y,z]);
  m.rotation.y = ry; return m;
}
function cylinder(parent, x,y,z, rt, rb, h, material, seg=12) {
  return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material, parent, [x,y,z]);
}
function addLight(color, intensity, distance, x,y,z) {
  const l = new THREE.PointLight(color, intensity, distance, 2);
  l.position.set(x,y,z); scene.add(l); decorativeLights.push(l); return l;
}

function buildGround() {
  mesh(new THREE.PlaneGeometry(100,100), materials.grass, scene, [0,-.12,0]).rotation.x = -Math.PI/2;
  // Main village paths
  const path1 = mesh(new THREE.PlaneGeometry(8,58), materials.path, scene, [0,-.04,0]); path1.rotation.x = -Math.PI/2;
  const path2 = mesh(new THREE.PlaneGeometry(54,7), materials.path, scene, [0,-.035,0]); path2.rotation.x = -Math.PI/2;
  // Square central courtyard
  const court = mesh(new THREE.CircleGeometry(8,48), mat(0x9a785b), scene, [0,-.025,0]); court.rotation.x = -Math.PI/2;
  // stepping stones
  for (let i=0;i<12;i++) {
    const a = i*Math.PI/6;
    const stone = mesh(new THREE.CylinderGeometry(.52,.58,.12,8), mat(i%2?0xb88e6a:0x967458), scene, [Math.cos(a)*10,-.01,Math.sin(a)*10]);
    stone.rotation.y = a;
  }
}

function buildHouse(x,z, color, rotation=0) {
  const g = new THREE.Group(); g.position.set(x,0,z); g.rotation.y=rotation; scene.add(g);
  box(g,0,1.15,0,5.2,2.3,4.2,mat(color));
  // roof as two sloping slabs
  const roofMat = materials.roof;
  const left = box(g,-1.35,2.55,0,3.2,.28,4.8,roofMat,-.45);
  const right = box(g,1.35,2.55,0,3.2,.28,4.8,roofMat,.45);
  box(g,0,2.95,0,.25,.25,4.9,materials.gold);
  // door and windows face toward village center (local -z)
  box(g,0,.85,-2.12,1.05,1.7,.12,materials.wood);
  box(g,-1.65,1.35,-2.18,.72,.72,.13,materials.blue);
  box(g,1.65,1.35,-2.18,.72,.72,.13,materials.blue);
  // porch
  box(g,0,.16,-2.65,3.2,.22,1.2,materials.path);
  // Traditional decorative window frames
box(g,-1.65,1.35,-2.27,.88,.88,.08,materials.gold);
box(g,1.65,1.35,-2.27,.88,.88,.08,materials.gold);

// Colourful entrance decoration
box(g,0,1.8,-2.24,1.35,.12,.08,materials.gold);
box(g,-.65,1.45,-2.24,.12,.65,.08,materials.gold);
box(g,.65,1.45,-2.24,.12,.65,.08,materials.gold);

// Decorative flower pots
cylinder(g,-1.9,.28,-2.85,.22,.45,.22,mat(0xc45b36),12);
cylinder(g,1.9,.28,-2.85,.22,.45,.22,mat(0xc45b36),12);
  // festive trim
  for(let i=0;i<7;i++){
    const bulb = mesh(new THREE.SphereGeometry(.09,8,8), materials.gold, g, [-2.1+i*.7,2.05,-2.22]);
    addLight(0xffa94a,.28,3,x-2.1+i*.7,.2+2.05,z-2.22);
  }
  colliders.push({x,z,r:3.2});
  return g;
}

function buildTree(x,z) {
  cylinder(scene,x,.9,z,.28,.42,1.8,materials.wood,8);
  const crown = mesh(new THREE.IcosahedronGeometry(1.5,1), materials.leaf, scene, [x,2.5,z]);
  crown.scale.set(1.05,1.15,1.05);
  const crown2 = mesh(new THREE.IcosahedronGeometry(1.05,1), mat(0x477d54), scene, [x+.65,2.8,z+.25]);
  crown2.scale.set(1,1.1,1);
}

function buildDiyas() {
  const spots = [
    [-10, -13], [10,-14], [-15,-2], [15,1], [-11,14],
    [11,14], [-22,8], [22,-8], [-23,-16], [23,16]
  ];
  spots.forEach((p,i)=>{
    const group = new THREE.Group(); group.position.set(p[0],0,p[1]); scene.add(group);
    cylinder(group,0,.16,0,.42,.5,.24,mat(0xb94e32),16);
    cylinder(group,0,.29,0,.28,.38,.12,materials.gold,16);
    const flame = mesh(new THREE.SphereGeometry(.13,10,10), materials.diya, group, [0,.48,0]);
    flame.scale.set(.65,1.5,.65);
    const light = new THREE.PointLight(0xffa43d,1.4,5,2); light.position.set(0,.65,0); group.add(light);
    const halo = mesh(new THREE.TorusGeometry(.65,.025,6,28), mat(0xffc56b,.5,0xff9b26,1), group, [0,.08,0]);
    halo.rotation.x = Math.PI/2;
    group.userData.baseY = 0;
    collectibles.push({group, x:p[0], z:p[1], taken:false, phase:i});
  });
}

function buildRangoli() {
  const g = new THREE.Group(); g.position.set(0,.02,0); scene.add(g);
  const base = mesh(new THREE.CircleGeometry(3.5,64), mat(0x34243a), g, [0,0,0]); base.rotation.x=-Math.PI/2;
  const ring1 = mesh(new THREE.RingGeometry(2.7,2.82,64), materials.gold, g, [0,.02,0]); ring1.rotation.x=-Math.PI/2;
  const ring2 = mesh(new THREE.RingGeometry(1.7,1.8,64), materials.pink, g, [0,.03,0]); ring2.rotation.x=-Math.PI/2;
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    const petal=mesh(new THREE.SphereGeometry(.38,12,10), i%2?materials.pink:materials.gold, g, [Math.cos(a)*2.25,.08,Math.sin(a)*2.25]);
    petal.scale.set(.7,.18,1.4); petal.rotation.y=-a;
  }
  const center = mesh(new THREE.CylinderGeometry(.8,.8,.12,32), materials.gold, g, [0,.12,0]);
  const lamp = new THREE.Group(); lamp.position.set(0,.25,0); g.add(lamp);
  cylinder(lamp,0,.12,0,.72,.85,.22,mat(0xc15a34),20);
  const flame=mesh(new THREE.SphereGeometry(.2,12,12),materials.diya,lamp,[0,.42,0]); flame.scale.y=1.7;
  const l=new THREE.PointLight(0xffa33c,0,18,2); l.position.set(0,1,0); lamp.add(l);
  const marker = new THREE.Group(); marker.position.set(0,0,0); scene.add(marker);
  const ring=mesh(new THREE.TorusGeometry(4.3,.08,8,48),mat(0xffc56b,.5,0xff9d2c,.5),marker,[0,.04,0]); ring.rotation.x=Math.PI/2;
  interactables.push({type:"puzzle",x:0,z:0,radius:5.1,action:()=>openPuzzle()});
  return {lamp, light:l, ring};
}
const rangoli = buildRangoli();

function buildFestivalGate() {
  const g=new THREE.Group(); g.position.set(0,0,-26); scene.add(g);
  box(g,0,3,0,12,.5,.6,materials.wood);
  for(const x of [-5.5,5.5]){
    box(g,x,1.5,0,.5,3,.5,materials.wood);
    cylinder(g,x,3.5,0,.48,.48,.25,materials.gold,12);
  }
  for(let i=0;i<11;i++){
    const b=mesh(new THREE.SphereGeometry(.13,8,8),materials.gold,g,[-5+i,2.7,-.38]);
    addLight(0xffb94d,.45,4,-5+i,2.7,-26);
  }
  const sign=box(g,0,3.9,0,4,.8,.25,mat(0x693c43));
  sign.rotation.z=0;
  // Colourful Diwali hanging decorations
for (let i = 0; i < 7; i++) {
  const x = -4.5 + i * 1.5;

  // Hanging flower decoration
  cylinder(g, x, 2.1, -0.45, .16, .3, .16,
    [materials.gold, materials.pink, materials.blue][i % 3], 10);

  // Decorative glowing light
  const lamp = mesh(
    new THREE.SphereGeometry(.12, 10, 10),
    materials.gold,
    g,
    [x, 2.35, -.48]
  );

  addLight(0xffa52e, .3, 3, x, 2.35, -26);
}
}

function buildVillage() {
  buildGround();
  buildFestivalGate();
  // Extra Diwali entrance decorations
  for (let i = 0; i < 8; i++) {
  const x = -3.5 + i;
  const y = 3.2 + Math.sin(i * 0.8) * 0.25;

  const bulb = mesh(
    new THREE.SphereGeometry(0.12, 10, 10),
    [materials.gold, materials.pink, materials.blue][i % 3],
    scene,
    [x, y, -24]
  );

  addLight(0xffaa55, 0.3, 3, x, y, -24);
}
  buildHouse(-11,-8,0xc47b55,0.1);
  buildHouse(11,-8,0xb86d54,-.1);
  buildHouse(-19,2,0xd49b64,Math.PI/2);
  buildHouse(19,2,0xc17a60,-Math.PI/2);
  buildHouse(-11,10,0xc98b5a,Math.PI);
  buildHouse(11,10,0xb96b52,Math.PI);
  [[-25,-22],[25,-22],[-28,16],[28,16],[-4,25],[5,-25]].forEach(p=>buildTree(...p));
  // decorative festival strings between poles
  for(let z=-18;z<=18;z+=12){
    for(let x=-22;x<=22;x+=4){
      const lantern=mesh(new THREE.SphereGeometry(.17,10,10),iColor((x+z)%3),scene,[x,4,z]);
      lantern.scale.y=1.35;
      addLight(0xffa74a,.35,4,x,4,z);
    }
  }
  // rangoli is central, and small diyas around courtyard
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    const x=Math.cos(a)*6.4, z=Math.sin(a)*6.4;
    cylinder(scene,x,.12,z,.22,.28,.18,mat(0xc15a34),12);
    const f=mesh(new THREE.SphereGeometry(.08,8,8),materials.diya,scene,[x,.29,z]); f.scale.y=1.5;
    addLight(0xff9c35,.45,3,x,.4,z);
  }
}
function iColor(n){ return [materials.gold,materials.pink,materials.blue][Math.abs(Math.floor(n))%3]; }

function createPlayer() {
  player = new THREE.Group(); scene.add(player);
  playerBody = mesh(new THREE.CapsuleGeometry(.42,.75,4,8), mat(0x315f83), player, [0,1.05,0]);
  playerBody.scale.set(.8,1,.7);
  playerHead = mesh(new THREE.SphereGeometry(.32,12,12), mat(0xb97750), player, [0,1.85,0]);
  const hair=mesh(new THREE.SphereGeometry(.33,12,8),mat(0x211a20),player,[0,2.02,-.03]); hair.scale.set(1,.55,1);
  const scarf=box(player,0,1.15,.32,.62,.18,.12,mat(0xe8a34d));
  // Character arms
const armMaterial = mat(0x315f83);
const skinMaterial = mat(0xb97750);

// Animated arms
leftArm = box(player,-.43,1.12,0,.2,.72,.22,armMaterial);
rightArm = box(player,.43,1.12,0,.2,.72,.22,armMaterial);

// Hands
mesh(new THREE.SphereGeometry(.13,10,8),
  skinMaterial,player,[-.43,.73,0]);

mesh(new THREE.SphereGeometry(.13,10,8),
  skinMaterial,player,[.43,.73,0]);

  player.position.set(0,0,20);
  // feet
  box(player,-.2,.22,.03,.25,.35,.42,mat(0x382a35));
  box(player,.2,.22,.03,.25,.35,.42,mat(0x382a35));
  playerGlow = new THREE.PointLight(0xffc16b,.4,4); playerGlow.position.set(0,1.4,0); player.add(playerGlow);
}

function createStars() {
  const geo=new THREE.BufferGeometry(); const pts=[];
  for(let i=0;i<500;i++) pts.push((Math.random()-.5)*150,20+Math.random()*45,(Math.random()-.5)*150);
  geo.setAttribute("position",new THREE.Float32BufferAttribute(pts,3));
  const stars=new THREE.Points(geo,new THREE.PointsMaterial({color:0xffe8c3,size:.18,transparent:true,opacity:.8}));
  scene.add(stars);
}

function setupWorld() {
  createStars(); buildVillage(); buildDiyas(); createPlayer();
  camera.position.set(0,5,27);
  camera.lookAt(player.position.x,1.2,player.position.z);
}

function showToast(message) {
  toastEl.textContent=message; toastEl.classList.remove("hidden");
  clearTimeout(lastToast); lastToast=setTimeout(()=>toastEl.classList.add("hidden"),2200);
}
function updateHUD() {
  countEl.textContent=`${collected} / 10`;
  const m=Math.floor(timeLeft/60), s=Math.floor(timeLeft%60);
  timerEl.textContent=`${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
  if(collected===10 && !puzzleSolved) objectiveEl.textContent="All diyas found! Return to the central rangoli.";
  else if(puzzleSolved) objectiveEl.textContent="The rangoli is awake. Light the central festival lamp!";
}

function startVictoryCelebration() {
  for (let i = 0; i < 5; i++) {
    createFirework(clock.elapsedTime + i * 0.2);
  }
}


function endGame(won) {
  ended = true;
  if(won) playSound("victory");
  gameStarted = false;

  if (won) {
    startVictoryCelebration();
  }

  hud.classList.add("hidden");
  crosshair.classList.add("hidden");
  endScreen.classList.remove("hidden");

  document.getElementById("end-eyebrow").textContent =
    won ? "THE VILLAGE SHINES AGAIN" : "THE NIGHT IS NOT OVER";

  document.getElementById("end-title").textContent =
    won ? "FESTIVAL RESTORED!" : "TIME RAN OUT";

  document.getElementById("end-message").textContent =
    won
      ? "You brought the light back to the village. A beautiful Diwali begins!"
      : "The village still needs its guardian. Try again and bring back the lights.";

  document.getElementById("final-score").textContent =
    `${collected} / 10 DIYAS`;

  document.exitPointerLock?.();
}

function createCollectionEffect(position) {
  const particles = new THREE.Group();

  for (let i = 0; i < 12; i++) {
    const geometry = new THREE.SphereGeometry(0.045, 6, 6);
    const material = new THREE.MeshBasicMaterial({
      color: 0xffd54a
    });

    const particle = new THREE.Mesh(geometry, material);
    particle.position.copy(position);

    particle.userData.velocity = new THREE.Vector3(
      (Math.random() - 0.5) * 2,
      Math.random() * 2 + 0.5,
      (Math.random() - 0.5) * 2
    );

    particles.add(particle);
  }

  scene.add(particles);

  collectionEffects.push({
    group: particles,
    life: 0.7
  });
}

function updateCollectionEffects(dt) {
  collectionEffects = collectionEffects.filter(effect => {
    effect.life -= dt;

    effect.group.children.forEach(p => {
      p.position.addScaledVector(p.userData.velocity, dt);
      p.userData.velocity.y -= 2 * dt;
    });

    if (effect.life <= 0) {
      scene.remove(effect.group);
      effect.group.children.forEach(p => {
        p.geometry.dispose();
        p.material.dispose();
      });
      return false;
    }

    return true;
  });
}


function collect(item) {
  if (item.taken) return;

  item.taken = true;
  playSound("collect");
  collected++;

  createCollectionEffect(item.group.position.clone());
  scene.remove(item.group);

  showToast("✦ A lost diya has been restored!");
  updateHUD();

  if (collected === 10) {
    showToast("All 10 diyas found! Return to the rangoli.");
  }
}

function openPuzzle() {
  if(collected<10){showToast(`Find all 10 diyas first. You have ${collected}.`);return;}
  if(puzzleSolved){showToast("The rangoli is already glowing!");return;}
  puzzleOpen=true; paused=true; puzzleInput=[];
  puzzlePanel.classList.remove("hidden");
  document.getElementById("puzzle-feedback").textContent="Memorize the sequence, then enter it.";
  const display=document.getElementById("sequence-display");
  display.innerHTML="";
  targetSequence.forEach((s,i)=>{
    const span=document.createElement("span"); span.textContent=symbolIcons[s]; span.style.opacity="1"; display.appendChild(span);
    setTimeout(()=>{span.style.opacity=".25";},900+i*450);
  });
  document.exitPointerLock?.();
}

function createRangoliCelebration() {
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.5 + i * 0.7, 0.035, 8, 64),
      new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0.9
      })
    );

    ring.position.copy(rangoli.ring.position);
    ring.rotation.x = Math.PI / 2;
    scene.add(ring);

    rangoliEffects.push({
      mesh: ring,
      life: 1.5
    });
  }
}

function updateRangoliCelebration(dt) {
  rangoliEffects = rangoliEffects.filter(effect => {
    effect.life -= dt;

    effect.mesh.scale.multiplyScalar(1 + dt * 0.8);
    effect.mesh.material.opacity = Math.max(0, effect.life / 1.5);

    if (effect.life <= 0) {
      scene.remove(effect.mesh);
      effect.mesh.geometry.dispose();
      effect.mesh.material.dispose();
      return false;
    }

    return true;
  });
}


function submitPuzzle(symbol) {
  if(!puzzleOpen) return;
  puzzleInput.push(symbol);
  const index=puzzleInput.length-1;
  const spans=[...document.querySelectorAll("#sequence-display span")];
  if(symbol!==targetSequence[index]){
    puzzleInput=[]; document.getElementById("puzzle-feedback").textContent="Not quite! Watch the pattern and try again.";
    spans.forEach(s=>s.style.opacity=".25"); return;
  }
  playSound("correct");

  if(puzzleInput.length===targetSequence.length){
    puzzleSolved=true; puzzleOpen=false; paused=false; puzzlePanel.classList.add("hidden");
    createRangoliCelebration();
    rangoli.light.intensity=3.5;
    rangoli.ring.material=mat(0xffc56b,.3,0xff9d2c,2);
    showToast("The rangoli awakens! The festival lamp is ready.");
    objectiveEl.textContent="Go to the central lamp and press E to finish.";
  } else {
    document.getElementById("puzzle-feedback").textContent="Correct! Keep going...";
  }
}

function nearestInteraction() {
  let best=null, bestD=999;
  for(const obj of interactables){
    if(obj.type==="puzzle" && puzzleSolved) continue;
    if(obj.type==="final" && !puzzleSolved) continue;
    const d=Math.hypot(player.position.x-obj.x,player.position.z-obj.z);
    if(d<obj.radius && d<bestD){best=obj;bestD=d;}
  }
  nearbyTarget=best;
  promptEl.classList.toggle("hidden",!best || puzzleOpen || paused || ended);
  if(best) promptEl.innerHTML=best.type==="puzzle"?"Press <b>E</b> to awaken the rangoli":"Press <b>E</b> to light the festival lamp";
}
function interact() {
  if(!nearbyTarget) return;
  if(nearbyTarget.type==="puzzle") nearbyTarget.action();
  if(nearbyTarget.type==="final"){
    if(!puzzleSolved){showToast("Solve the rangoli puzzle first.");return;}
    endGame(true);
  }
}
interactables.push({type:"final",x:0,z:0,radius:2.2});

function collides(x,z) {
  // Village houses are simple circular blockers; the courtyard remains open.
  for(const c of colliders){
    if(Math.hypot(x-c.x,z-c.z)<c.r) return true;
  }
  // Keep the player inside the playable village.
  return Math.abs(x)>31 || Math.abs(z)>31;
}
function updatePlayer(dt) {
  const forward=(keys["KeyW"]||keys["ArrowUp"]?1:0)-(keys["KeyS"]||keys["ArrowDown"]?1:0);
  const side=(keys["KeyD"]||keys["ArrowRight"]?1:0)-(keys["KeyA"]||keys["ArrowLeft"]?1:0);
  const moving=forward!==0||side!==0;
  if(moving){
    const dir=new THREE.Vector3(side,0,-forward).normalize();
    dir.applyAxisAngle(new THREE.Vector3(0,1,0),cameraYaw);
    const speed=keys["ShiftLeft"]?8:5.3;
    const nx=player.position.x+dir.x*speed*dt, nz=player.position.z+dir.z*speed*dt;
    if(!collides(nx,player.position.z)) player.position.x=nx;
    if(!collides(player.position.x,nz)) player.position.z=nz;
    player.rotation.y=Math.atan2(dir.x,dir.z);
    const walking = Math.hypot(dir.x, dir.z) > 0;

if (leftArm && rightArm) {
  const swing = walking ? Math.sin(performance.now() * 0.012) * 0.45 : 0;
  leftArm.rotation.x = swing;
  rightArm.rotation.x = -swing;
}
    playerBody.position.y = 1.05 + (grounded ? Math.sin(performance.now() * 0.012) * 0.025 : 0);
  }
  if(keys["Space"]&&grounded){velocityY=7;grounded=false;}
  velocityY-=18*dt; player.position.y+=velocityY*dt;
  if(player.position.y<=0){player.position.y=0;velocityY=0;grounded=true;}
  // camera follows player with a smoothed orbit
  const distance=7.5;
  const target=new THREE.Vector3(
    player.position.x+Math.sin(cameraYaw)*distance*Math.cos(cameraPitch),
    player.position.y+2.5+Math.sin(cameraPitch)*distance,
    player.position.z+Math.cos(cameraYaw)*distance*Math.cos(cameraPitch)
  );
  camera.position.lerp(target,1-Math.pow(.001,dt));
  camera.lookAt(player.position.x,player.position.y+1.25,player.position.z);
}

function updateCollectibles(t) {
  collectibles.forEach(c => {
    if (c.taken) return;

    c.group.position.y = .15 + Math.sin(t * 2 + c.phase) * .12;
    c.group.rotation.y = t * .65;

    const dx = player.position.x - c.x;
    const dz = player.position.z - c.z;

    if (dx * dx + dz * dz < 1.3225) {
      collect(c);
    }
  });
}
// Diwali fireworks
let fireworks = [];
let nextFirework = 0;

function createFirework(t) {
  const colors = [0xff4444, 0xffcc33, 0x44ccff, 0xff66cc];
  const color = colors[Math.floor(Math.random() * colors.length)];

  const particles = new THREE.Group();
  const x = (Math.random() - 0.5) * 35;
  const y = 10 + Math.random() * 8;
  const z = -15 - Math.random() * 15;

  for (let i = 0; i < 18; i++) {
    const particle = new THREE.Mesh(
      new THREE.SphereGeometry(.09, 6, 6),
      new THREE.MeshBasicMaterial({ color })
    );

    particle.position.set(x, y, z);
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 3;

    particle.userData.velocity = new THREE.Vector3(
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      (Math.random() - .5) * 2
    );

    particles.add(particle);
  }

  scene.add(particles);
  fireworks.push({ particles, life: 1.5 });
}

function updateFireworks(dt, t) {
  if (t > nextFirework) {
    createFirework(t);
    nextFirework = t + 3;
  }

  fireworks.forEach(f => {
    f.life -= dt;
    f.particles.children.forEach(p => {
      p.position.addScaledVector(p.userData.velocity, dt);
      p.userData.velocity.y -= 2 * dt;
    });
  });

  fireworks = fireworks.filter(f => {
    if (f.life <= 0) {
      scene.remove(f.particles);
      return false;
    }
    return true;
  });
}
let hudTimer = 0;

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), .04);
  const t = clock.elapsedTime;

  if (gameStarted && !paused && !ended) {
    timeLeft -= dt;
    if(timeLeft<=30 && timeLeft>29.95){
      playSound("warning");
    }

    if (timeLeft <= 0) {
      timeLeft = 0;
      updateHUD();
      endGame(false);
    }

    updateRangoliCelebration(dt);
    updateCollectionEffects(dt);
    updatePlayer(dt);
    updateCollectibles(t);
    nearestInteraction();
    updateHUD();

    rangoli.ring.rotation.z = t * .12;
    rangoli.lamp.rotation.y = t * .25;

    decorativeLights.forEach((l, i) => {
      l.intensity = .25 + Math.sin(t * 2 + i) * .08;
    });

    
  } else {
    if (!gameStarted && !ended) {
      camera.position.x = Math.sin(t * .12) * .6;
      camera.lookAt(0, 1, 0);
    }
  }
  if(ended && !paused){
    updateFireworks(dt, t);
  }
  renderer.render(scene, camera);
}

document.getElementById("start-button").addEventListener("click",()=>{
  startScreen.classList.add("hidden"); hud.classList.remove("hidden"); crosshair.classList.remove("hidden");
  gameStarted=true; paused=false; clock.start();
  renderer.domElement.requestPointerLock?.();
});
document.getElementById("resume-button").addEventListener("click",()=>{
  pauseScreen.classList.add("hidden"); paused=false; renderer.domElement.requestPointerLock?.();
});
document.getElementById("restart-button").addEventListener("click",()=>location.reload());
document.getElementById("close-puzzle").addEventListener("click",()=>{
  puzzlePanel.classList.add("hidden"); puzzleOpen=false; paused=false;
});
document.querySelectorAll(".symbol-button").forEach(btn=>btn.addEventListener("click",()=>submitPuzzle(btn.dataset.symbol)));
document.addEventListener("keydown",e=>{
  keys[e.code]=true;
  if(e.code==="KeyE"&&!e.repeat&&!puzzleOpen) interact();
  if(e.code==="Escape"&&gameStarted&&!ended&&!puzzleOpen){
    paused=!paused; pauseScreen.classList.toggle("hidden",!paused);
    if(paused)document.exitPointerLock?.(); else renderer.domElement.requestPointerLock?.();
  }
});
document.addEventListener("keyup",e=>keys[e.code]=false);
document.addEventListener("mousemove",e=>{
  if(document.pointerLockElement===renderer.domElement && gameStarted&&!paused){
    cameraYaw-=e.movementX*.0025;
    cameraPitch=THREE.MathUtils.clamp(cameraPitch+e.movementY*.0018,-.05,.8);
  }
});
renderer.domElement.addEventListener("click",()=>{
  if(gameStarted&&!paused&&!puzzleOpen&&document.pointerLockElement!==renderer.domElement) renderer.domElement.requestPointerLock?.();
});
window.addEventListener("resize",()=>{
  camera.aspect=window.innerWidth/window.innerHeight;camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth,window.innerHeight);
});
setupWorld();
updateHUD();
animate();
