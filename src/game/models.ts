import * as THREE from 'three';
import type { TeamConfig } from './types';

export interface StickmanRig {
  root: THREE.Group;
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightLeg: THREE.Group;
  leftLeg: THREE.Group;
  batGroup: THREE.Group | null;
  helmetGroup: THREE.Group;
  capGroup: THREE.Group;
  padsMeshes: THREE.Mesh[];
  jerseyMeshes: THREE.Mesh[];
  accentMeshes: THREE.Mesh[];
  helmetMat: THREE.MeshStandardMaterial;
  jerseyMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  padMat: THREE.MeshStandardMaterial;
  shadowPlane: THREE.Mesh;
}

export interface StumpPiece {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  flying: boolean;
}

export interface StumpsSet {
  group: THREE.Group;
  pieces: StumpPiece[]; // 3 stumps + 2 bails
}

export interface StadiumBundle {
  group: THREE.Group;
  skyDome: THREE.Mesh;
  crowdMesh: THREE.InstancedMesh;
  floodlightHeads: THREE.MeshStandardMaterial[];
  floodlightPoles: THREE.Group[];
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
  setTimeOfDay: (mode: 'night' | 'sunset' | 'day', skyTex: THREE.CanvasTexture) => void;
}

export function createStickmanRig(
  team: TeamConfig,
  options: {
    hasBat?: boolean;
    hasHelmet?: boolean;
    hasPads?: boolean;
    isUmpire?: boolean;
    batTexture?: THREE.CanvasTexture;
    shadowTexture: THREE.CanvasTexture;
  }
): StickmanRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Soft radial contact shadow grounded beneath actor
  const shadowGeo = new THREE.PlaneGeometry(1.15, 1.15);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: options.shadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  const jerseyColor = options.isUmpire ? 0xf8fafc : team.primaryColor;
  const accentColor = options.isUmpire ? 0xdc2626 : team.secondaryColor;
  const helmetColor = options.isUmpire ? 0x1e293b : team.helmetColor;
  const padColor = options.hasPads ? team.padColor : 0x1e293b;

  const jerseyMat = new THREE.MeshStandardMaterial({
    color: jerseyColor,
    roughness: 0.72,
    metalness: 0.05,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.45,
    metalness: 0.15,
  });
  const stickMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.48,
    metalness: 0.2,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.42,
    metalness: 0.08,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: helmetColor,
    roughness: 0.26,
    metalness: 0.35,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: padColor,
    roughness: 0.52,
    metalness: 0.08,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.65,
    metalness: 0.05,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.85,
  });

  const jerseyMeshes: THREE.Mesh[] = [];
  const accentMeshes: THREE.Mesh[] = [];
  const padsMeshes: THREE.Mesh[] = [];

  // Torso pivot at hips (bottom-center ground contact via legs)
  const torso = new THREE.Group();
  torso.position.y = 0.92;
  body.add(torso);

  // Pelvis / Shorts hip block
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.2, 10), options.isUmpire ? stickMat : jerseyMat);
  pelvis.position.y = 0.02;
  pelvis.castShadow = true;
  torso.add(pelvis);
  if (!options.isUmpire) jerseyMeshes.push(pelvis);

  // Sleek stickman-pro athletic torso
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.56, 12), jerseyMat);
  chest.position.y = 0.38;
  chest.castShadow = true;
  torso.add(chest);
  jerseyMeshes.push(chest);

  // Diagonal / shoulder accent stripe for authentic jersey read
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.09, 0.29), accentMat);
  stripe.position.set(0, 0.54, 0.02);
  torso.add(stripe);
  accentMeshes.push(stripe);

  // Collar ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.026, 8, 16), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.67;
  torso.add(collar);
  accentMeshes.push(collar);

  // Head group
  const head = new THREE.Group();
  head.position.y = 0.78;
  torso.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.14, 8), stickMat);
  neck.position.y = -0.02;
  head.add(neck);

  // Crisp glossy stickman sphere head
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 14), skinMat);
  skull.position.y = 0.16;
  skull.castShadow = true;
  head.add(skull);

  // Expressive dark visor eyes facing -Z by default or +Z depending on actor orientation
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 });
  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeMat);
  leftEye.position.set(-0.058, 0.17, 0.155);
  const rightEye = leftEye.clone();
  rightEye.position.x = 0.058;
  head.add(leftEye, rightEye);

  // Batting Helmet (shell + peak + wire grille visor)
  const helmetGroup = new THREE.Group();
  helmetGroup.position.y = 0.17;
  head.add(helmetGroup);

  const helmetShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.195, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    helmetMat
  );
  helmetShell.castShadow = true;
  helmetGroup.add(helmetShell);

  const helmetPeak = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.032, 14, 1, false, -Math.PI * 0.35, Math.PI * 0.7), helmetMat);
  helmetPeak.position.set(0, -0.02, 0.1);
  helmetPeak.rotation.x = 0.15;
  helmetGroup.add(helmetPeak);

  const grilleBar1 = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.008, 6, 12, Math.PI * 0.72), metalMat);
  grilleBar1.rotation.z = -Math.PI * 0.36;
  grilleBar1.rotation.x = Math.PI / 2 - 0.12;
  grilleBar1.position.set(0, -0.06, 0.06);
  helmetGroup.add(grilleBar1);

  const grilleBar2 = grilleBar1.clone();
  grilleBar2.position.y = -0.105;
  helmetGroup.add(grilleBar2);

  helmetGroup.visible = !!options.hasHelmet;

  // Fielder / Umpire Cap
  const capGroup = new THREE.Group();
  capGroup.position.y = 0.2;
  head.add(capGroup);
  const capDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.182, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    options.isUmpire ? helmetMat : jerseyMat
  );
  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.024, 0.16), options.isUmpire ? helmetMat : accentMat);
  capBrim.position.set(0, 0.01, 0.16);
  capBrim.rotation.x = 0.14;
  capGroup.add(capDome, capBrim);
  if (!options.isUmpire) {
    jerseyMeshes.push(capDome);
    accentMeshes.push(capBrim);
  }
  capGroup.visible = !options.hasHelmet;

  // Arms helper
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.22, 0.58, 0);
    torso.add(shoulder);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.32, 8), jerseyMat);
    upper.position.y = -0.15;
    upper.castShadow = true;
    shoulder.add(upper);
    jerseyMeshes.push(upper);

    const forearm = new THREE.Group();
    forearm.position.y = -0.3;
    shoulder.add(forearm);

    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.29, 8), stickMat);
    lower.position.y = -0.14;
    lower.castShadow = true;
    forearm.add(lower);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(options.hasBat || options.hasPads ? 0.056 : 0.044, 10, 8),
      options.hasBat || options.hasPads ? gloveMat : stickMat
    );
    hand.position.y = -0.29;
    forearm.add(hand);

    return { shoulder, forearm };
  };

  const rArm = makeArm(1);
  const lArm = makeArm(-1);

  // Legs helper (anchored so feet touch y = 0)
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.1, 0.9, 0);
    body.add(hip);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.44, 8), stickMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.034, 0.44, 8), stickMat);
    shin.position.y = -0.63;
    shin.castShadow = true;
    hip.add(shin);

    // Athletic cricket batting pad
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.52, 0.085), padMat);
    pad.position.set(0, -0.58, 0.055);
    pad.castShadow = true;
    pad.visible = !!options.hasPads;
    hip.add(pad);
    padsMeshes.push(pad);

    // Spiked cricket boot
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.2), new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.42,
      metalness: 0.12,
    }));
    shoe.position.set(0, -0.86, 0.05);
    shoe.castShadow = true;
    hip.add(shoe);

    return hip;
  };

  const rightLeg = makeLeg(1);
  const leftLeg = makeLeg(-1);

  // Detailed English Willow Cricket Bat attached to right hand
  let batGroup: THREE.Group | null = null;
  if (options.hasBat) {
    batGroup = new THREE.Group();
    batGroup.position.set(0, -0.29, 0.04);

    const handleMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.85,
      metalness: 0.05,
    });
    const bladeMat = new THREE.MeshStandardMaterial({
      map: options.batTexture || null,
      color: options.batTexture ? 0xffffff : 0xe5c485,
      roughness: 0.48,
      metalness: 0.05,
    });
    const gripBandMat = new THREE.MeshStandardMaterial({
      color: 0x00e676,
      roughness: 0.6,
      metalness: 0.1,
    });

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 8), handleMat);
    handle.position.y = -0.1;
    batGroup.add(handle);

    const gripBand = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8), gripBandMat);
    gripBand.position.y = -0.24;
    batGroup.add(gripBand);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.68, 0.052), bladeMat);
    blade.position.set(0, -0.56, 0);
    blade.castShadow = true;
    batGroup.add(blade);

    // Thick willow spine ridge on back
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.56, 0.03), bladeMat);
    spine.position.set(0, -0.54, -0.025);
    batGroup.add(spine);

    rArm.forearm.add(batGroup);
  }

  return {
    root,
    body,
    torso,
    head,
    rightArm: rArm.shoulder,
    rightForearm: rArm.forearm,
    leftArm: lArm.shoulder,
    leftForearm: lArm.forearm,
    rightLeg,
    leftLeg,
    batGroup,
    helmetGroup,
    capGroup,
    padsMeshes,
    jerseyMeshes,
    accentMeshes,
    helmetMat,
    jerseyMat,
    accentMat,
    padMat,
    shadowPlane,
  };
}

export function applyTeamToRig(rig: StickmanRig, team: TeamConfig) {
  rig.jerseyMat.color.setHex(team.primaryColor);
  rig.accentMat.color.setHex(team.secondaryColor);
  rig.helmetMat.color.setHex(team.helmetColor);
  rig.padMat.color.setHex(team.padColor);
}

export function createStumpsSet(zPos: number): StumpsSet {
  const group = new THREE.Group();
  group.position.set(0, 0, zPos);

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xf4e3b8,
    roughness: 0.45,
    metalness: 0.06,
  });
  const ledCapMat = new THREE.MeshStandardMaterial({
    color: 0xff2d55,
    emissive: 0xff2d55,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.2,
  });

  const pieces: StumpPiece[] = [];
  const xs = [-0.145, 0, 0.145];
  xs.forEach((x) => {
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.78, 10), woodMat);
    stump.position.set(x, 0.39, 0);
    stump.castShadow = true;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.024, 0.04, 10), ledCapMat);
    crown.position.y = 0.38;
    stump.add(crown);
    group.add(stump);
    pieces.push({
      mesh: stump,
      basePos: stump.position.clone(),
      baseRot: stump.rotation.clone(),
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      flying: false,
    });
  });

  // 2 Bails resting across stumps
  [-0.072, 0.072].forEach((bx) => {
    const bail = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.135, 8), ledCapMat);
    bail.rotation.z = Math.PI / 2;
    bail.position.set(bx, 0.795, 0);
    bail.castShadow = true;
    group.add(bail);
    pieces.push({
      mesh: bail,
      basePos: bail.position.clone(),
      baseRot: bail.rotation.clone(),
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      flying: false,
    });
  });

  return { group, pieces };
}

export function resetStumps(set: StumpsSet) {
  set.pieces.forEach((p) => {
    p.mesh.position.copy(p.basePos);
    p.mesh.rotation.copy(p.baseRot);
    p.vel.set(0, 0, 0);
    p.angVel.set(0, 0, 0);
    p.flying = false;
  });
}

export function shatterStumps(set: StumpsSet, impactDir: THREE.Vector3) {
  set.pieces.forEach((p, idx) => {
    p.flying = true;
    const isBail = idx >= 3;
    const spread = (idx - 1.5) * 1.4;
    p.vel.set(
      impactDir.x * (isBail ? 3.8 : 1.9) + spread + (Math.random() - 0.5) * 2.2,
      isBail ? 5.2 + Math.random() * 2.6 : 2.6 + Math.random() * 1.8,
      Math.max(2.5, Math.abs(impactDir.z) * (isBail ? 0.9 : 0.6)) + Math.random() * 2.5
    );
    p.angVel.set(
      (Math.random() - 0.5) * 14,
      (Math.random() - 0.5) * 12,
      (Math.random() - 0.5) * 16
    );
  });
}

export function createStadium(
  outfieldMap: THREE.CanvasTexture,
  outfieldRough: THREE.CanvasTexture,
  pitchMap: THREE.CanvasTexture,
  sponsorTex: THREE.CanvasTexture,
  skyTex: THREE.CanvasTexture
): StadiumBundle {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [outfieldMap, outfieldRough, pitchMap, sponsorTex, skyTex];

  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Sky Dome
  const skyGeo = track(new THREE.SphereGeometry(260, 32, 20));
  const skyMat = trackM(
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
    })
  );
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyDome);

  // Extended surrounding ground apron so outdoor arena never floats in void
  const outerGeo = track(new THREE.CircleGeometry(240, 48));
  outerGeo.rotateX(-Math.PI / 2);
  const outerMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x0f2e1a,
      roughness: 0.96,
      metalness: 0,
    })
  );
  const outerGround = new THREE.Mesh(outerGeo, outerMat);
  outerGround.position.y = -0.06;
  group.add(outerGround);

  // Main manicured cricket outfield (radius 64m boundary arena)
  const fieldGeo = track(new THREE.CircleGeometry(64, 64));
  fieldGeo.rotateX(-Math.PI / 2);
  const fieldMat = trackM(
    new THREE.MeshStandardMaterial({
      map: outfieldMap,
      roughnessMap: outfieldRough,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const field = new THREE.Mesh(fieldGeo, fieldMat);
  field.receiveShadow = true;
  group.add(field);

  // 22-yard cricket clay pitch (offset slightly above grass to prevent Z-fighting)
  const pitchGeo = track(new THREE.PlaneGeometry(3.4, 24.4));
  pitchGeo.rotateX(-Math.PI / 2);
  const pitchMat = trackM(
    new THREE.MeshStandardMaterial({
      map: pitchMap,
      roughness: 0.92,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const pitch = new THREE.Mesh(pitchGeo, pitchMat);
  pitch.position.y = 0.015;
  pitch.receiveShadow = true;
  group.add(pitch);

  // Boundary cushion rope (radius 57.5m)
  const ropeGeo = track(new THREE.TorusGeometry(57.5, 0.28, 8, 96));
  ropeGeo.rotateX(Math.PI / 2);
  const ropeMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.6,
      metalness: 0.05,
    })
  );
  const rope = new THREE.Mesh(ropeGeo, ropeMat);
  rope.position.y = 0.22;
  group.add(rope);

  // Perimeter LED sponsor boards ring
  const boardGeo = track(new THREE.CylinderGeometry(61.5, 61.5, 1.85, 64, 1, true));
  const boardMat = trackM(
    new THREE.MeshStandardMaterial({
      map: sponsorTex,
      emissive: 0xffffff,
      emissiveMap: sponsorTex,
      emissiveIntensity: 0.45,
      side: THREE.BackSide,
      roughness: 0.35,
      metalness: 0.1,
    })
  );
  const boards = new THREE.Mesh(boardGeo, boardMat);
  boards.position.y = 0.92;
  group.add(boards);

  // Sight screens behind both bowler ends (vital broadcast visual landmark)
  const screenMat = trackM(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55, metalness: 0.05 }));
  const frameMat = trackM(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 }));
  const screenGeo = track(new THREE.BoxGeometry(11.5, 5.2, 0.35));
  const legGeo = track(new THREE.BoxGeometry(0.45, 6.2, 0.45));
  [-62.5, 62.5].forEach((sz) => {
    const ss = new THREE.Group();
    ss.position.set(0, 0, sz);
    const panel = new THREE.Mesh(screenGeo, screenMat);
    panel.position.y = 3.2;
    const legL = new THREE.Mesh(legGeo, frameMat);
    legL.position.set(-5.2, 3.1, 0);
    const legR = legL.clone();
    legR.position.x = 5.2;
    ss.add(panel, legL, legR);
    group.add(ss);
  });

  // Stadium concrete tiered seating bowl (lower + upper decks + canopy roof)
  const tier1Mat = trackM(new THREE.MeshStandardMaterial({ color: 0x1b2434, roughness: 0.85, metalness: 0.1 }));
  const tier2Mat = trackM(new THREE.MeshStandardMaterial({ color: 0x131b29, roughness: 0.8, metalness: 0.15 }));
  const roofMat = trackM(new THREE.MeshStandardMaterial({ color: 0x263248, roughness: 0.45, metalness: 0.55, side: THREE.DoubleSide }));
  const fasciaMat = trackM(new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xff9f1c, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.4 }));

  const lowerBowl = new THREE.Mesh(track(new THREE.CylinderGeometry(74, 62, 10, 48, 1, true)), tier1Mat);
  lowerBowl.position.y = 5;
  lowerBowl.material.side = THREE.DoubleSide;
  group.add(lowerBowl);

  const midRing = new THREE.Mesh(track(new THREE.TorusGeometry(74, 0.48, 8, 64)), fasciaMat);
  midRing.rotation.x = Math.PI / 2;
  midRing.position.y = 10.2;
  group.add(midRing);

  const upperBowl = new THREE.Mesh(track(new THREE.CylinderGeometry(84, 73, 12, 48, 1, true)), tier2Mat);
  upperBowl.position.y = 16;
  upperBowl.material.side = THREE.DoubleSide;
  group.add(upperBowl);

  // Cantilevered curved stadium roof
  const roof = new THREE.Mesh(track(new THREE.RingGeometry(67, 87, 48)), roofMat);
  roof.rotation.x = Math.PI / 2;
  roof.position.y = 22.8;
  group.add(roof);

  // Instanced cheering spectators across lower and upper tiers
  const crowdCount = 720;
  const specGeo = track(new THREE.BoxGeometry(0.95, 1.35, 0.72));
  const specMat = trackM(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.05 }));
  const crowdMesh = new THREE.InstancedMesh(specGeo, specMat, crowdCount);
  crowdMesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const crowdPalette = [0x1d6ce8, 0xff8a2b, 0x16a34a, 0xfacc15, 0xe2e8f0, 0xef4444, 0x38bdf8, 0x94a3b8];
  for (let i = 0; i < crowdCount; i++) {
    const isUpper = i >= crowdCount * 0.52;
    const angle = (i * 2.39996) % (Math.PI * 2); // golden angle spread
    const rowFrac = ((i * 17) % 100) / 100;
    const radius = isUpper ? 73.2 + rowFrac * 9.0 : 62.6 + rowFrac * 9.5;
    const y = isUpper ? 11.4 + rowFrac * 9.2 : 1.8 + rowFrac * 7.4;
    const scale = 0.85 + Math.random() * 0.35;
    dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    dummy.rotation.set(0, -angle + Math.PI / 2, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    crowdMesh.setMatrixAt(i, dummy.matrix);
    color.setHex(crowdPalette[i % crowdPalette.length]);
    color.offsetHSL(0, 0, (Math.random() - 0.5) * 0.14);
    crowdMesh.setColorAt(i, color);
  }
  crowdMesh.instanceMatrix.needsUpdate = true;
  if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
  crowdMesh.computeBoundingSphere();
  group.add(crowdMesh);

  // 4 Towering Stadium Floodlight Pylons
  const poleMat = trackM(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.82 }));
  const floodlightHeads: THREE.MeshStandardMaterial[] = [];
  const floodlightPoles: THREE.Group[] = [];

  const angles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  angles.forEach((ang) => {
    const tower = new THREE.Group();
    const r = 82;
    tower.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
    tower.lookAt(0, 12, 0);

    const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.65, 1.45, 48, 8)), poleMat);
    mast.position.y = 24;
    tower.add(mast);

    const headFrame = new THREE.Mesh(track(new THREE.BoxGeometry(11.5, 6.2, 1.2)), poleMat);
    headFrame.position.set(0, 48.5, 0.8);
    headFrame.rotation.x = 0.28;
    tower.add(headFrame);

    const lampMat = trackM(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfff3c4,
        emissiveIntensity: 1.65,
        roughness: 0.1,
        metalness: 0.1,
      })
    );
    floodlightHeads.push(lampMat);
    const lampBank = new THREE.Mesh(track(new THREE.PlaneGeometry(10.5, 5.2)), lampMat);
    lampBank.position.set(0, 48.4, 1.46);
    lampBank.rotation.x = 0.28;
    tower.add(lampBank);

    group.add(tower);
    floodlightPoles.push(tower);
  });

  // Giant LED Stadium Scoreboard Arch on far boundary
  const sbGroup = new THREE.Group();
  sbGroup.position.set(-28, 0, -68);
  sbGroup.lookAt(0, 8, 0);
  const sbLegL = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 14, 0.9)), poleMat);
  sbLegL.position.set(-7.5, 7, 0);
  const sbLegR = sbLegL.clone();
  sbLegR.position.x = 7.5;
  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 512;
  sbCanvas.height = 256;
  const sctx = sbCanvas.getContext('2d')!;
  sctx.fillStyle = '#071120';
  sctx.fillRect(0, 0, 512, 256);
  sctx.strokeStyle = '#ffd700';
  sctx.lineWidth = 10;
  sctx.strokeRect(8, 8, 496, 240);
  sctx.fillStyle = '#ffd700';
  sctx.font = '900 54px sans-serif';
  sctx.textAlign = 'center';
  sctx.fillText('PRO LEAGUE', 256, 102);
  sctx.fillStyle = '#00e676';
  sctx.font = '700 34px sans-serif';
  sctx.fillText('STADIUM ARENA', 256, 168);
  const sbTex = new THREE.CanvasTexture(sbCanvas);
  sbTex.colorSpace = THREE.SRGBColorSpace;
  textures.push(sbTex);
  const sbPanel = new THREE.Mesh(
    track(new THREE.BoxGeometry(17, 8.5, 0.9)),
    trackM(
      new THREE.MeshStandardMaterial({
        map: sbTex,
        emissive: 0xffffff,
        emissiveMap: sbTex,
        emissiveIntensity: 0.65,
        roughness: 0.3,
        metalness: 0.2,
      })
    )
  );
  sbPanel.position.set(0, 15.5, 0);
  sbGroup.add(sbLegL, sbLegR, sbPanel);
  group.add(sbGroup);

  const setTimeOfDay = (mode: 'night' | 'sunset' | 'day', newSkyTex: THREE.CanvasTexture) => {
    skyMat.map = newSkyTex;
    skyMat.needsUpdate = true;
    if (mode === 'night') {
      boardMat.emissiveIntensity = 0.55;
      fasciaMat.emissiveIntensity = 0.4;
      floodlightHeads.forEach((m) => (m.emissiveIntensity = 1.75));
    } else if (mode === 'sunset') {
      boardMat.emissiveIntensity = 0.35;
      fasciaMat.emissiveIntensity = 0.25;
      floodlightHeads.forEach((m) => (m.emissiveIntensity = 1.15));
    } else {
      boardMat.emissiveIntensity = 0.1;
      fasciaMat.emissiveIntensity = 0.05;
      floodlightHeads.forEach((m) => (m.emissiveIntensity = 0.12));
    }
  };

  return {
    group,
    skyDome,
    crowdMesh,
    floodlightHeads,
    floodlightPoles,
    disposables: { geometries, materials, textures },
    setTimeOfDay,
  };
}
