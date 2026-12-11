import * as THREE from 'three';

export interface ProceduralTextures {
  trackAlbedo: THREE.CanvasTexture;
  trackEmissive: THREE.CanvasTexture;
  trackRoughness: THREE.CanvasTexture;
  trackBump: THREE.CanvasTexture;
  startFinishAlbedo: THREE.CanvasTexture;
  boostPadTexture: THREE.CanvasTexture;
  floatPadTexture: THREE.CanvasTexture;
  cornerChevronTexture: THREE.CanvasTexture;
  gantryBannerTexture: THREE.CanvasTexture;
  gatePadTexture: THREE.CanvasTexture;
  approachRunwayTexture: THREE.CanvasTexture;
  buildingEmissive: THREE.CanvasTexture;
  buildingFacadeAlbedo: THREE.CanvasTexture;
  buildingFacadeBump: THREE.CanvasTexture;
  buildingFacadeRoughness: THREE.CanvasTexture;
  groundGridTexture: THREE.CanvasTexture;
  oceanSurfaceTexture: THREE.CanvasTexture;
  oceanBumpTexture: THREE.CanvasTexture;
  lunarSurfaceTexture: THREE.CanvasTexture;
  lunarBumpTexture: THREE.CanvasTexture;
  earthSurfaceTexture: THREE.CanvasTexture;
  skyCloudsTexture: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  particleGlow: THREE.CanvasTexture;
  hullPanelBump: THREE.CanvasTexture;
  hullPanelRoughness: THREE.CanvasTexture;
  carbonWeaveAlbedo: THREE.CanvasTexture;
  carbonWeaveBump: THREE.CanvasTexture;
  titaniumBrushedBump: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const created: THREE.Texture[] = [];
  const register = (tex: THREE.CanvasTexture, isSRGB: boolean, repeatX = 1, repeatY = 1): THREE.CanvasTexture => {
    if (isSRGB) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.anisotropy = maxAnisotropy;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.needsUpdate = true;
    created.push(tex);
    return tex;
  };

  // 1. Track Deck Albedo (futuristic carbon-composite plates + edge curbs)
  const trackCanvas = document.createElement('canvas');
  trackCanvas.width = 512;
  trackCanvas.height = 512;
  const tCtx = trackCanvas.getContext('2d')!;
  tCtx.fillStyle = '#0d1320';
  tCtx.fillRect(0, 0, 512, 512);

  // Subtle composite panel seams
  tCtx.strokeStyle = '#182236';
  tCtx.lineWidth = 2;
  for (let y = 0; y <= 512; y += 64) {
    tCtx.beginPath();
    tCtx.moveTo(0, y);
    tCtx.lineTo(512, y);
    tCtx.stroke();
  }
  for (let x = 64; x < 512; x += 128) {
    tCtx.beginPath();
    tCtx.moveTo(x, 0);
    tCtx.lineTo(x, 512);
    tCtx.stroke();
  }

  // Micro carbon grain
  for (let i = 0; i < 1600; i++) {
    const gx = (i * 73) % 512;
    const gy = (i * 137) % 512;
    tCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.12)';
    tCtx.fillRect(gx, gy, 4, 4);
  }

  // Edge curb strips (amber & cyan industrial chevrons)
  tCtx.fillStyle = '#162033';
  tCtx.fillRect(0, 0, 36, 512);
  tCtx.fillRect(476, 0, 36, 512);
  for (let y = 0; y < 512; y += 64) {
    tCtx.fillStyle = (y / 64) % 2 === 0 ? '#0ea5e9' : '#1e293b';
    tCtx.fillRect(10, y + 4, 14, 48);
    tCtx.fillStyle = (y / 64) % 2 === 0 ? '#f59e0b' : '#1e293b';
    tCtx.fillRect(488, y + 4, 14, 48);
  }

  // 4-lane subtle dashed divider strips (lanes at 25%, 50%, 75% across track)
  tCtx.fillStyle = '#1e293b';
  tCtx.fillRect(246, 0, 20, 512);
  for (let y = 16; y < 512; y += 128) {
    tCtx.fillStyle = '#38bdf8';
    tCtx.fillRect(253, y, 6, 72);
    tCtx.fillStyle = 'rgba(148, 163, 184, 0.35)';
    tCtx.fillRect(138, y + 8, 4, 48);
    tCtx.fillRect(370, y + 8, 4, 48);
  }

  const trackAlbedo = register(new THREE.CanvasTexture(trackCanvas), true);

  // 2. Track Emissive (glowing edge lanes + center guide ticks)
  const emCanvas = document.createElement('canvas');
  emCanvas.width = 512;
  emCanvas.height = 512;
  const eCtx = emCanvas.getContext('2d')!;
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, 512, 512);
  // Crisp cyan left strip & warm amber right strip
  eCtx.fillStyle = '#06b6d4';
  eCtx.fillRect(36, 0, 6, 512);
  eCtx.fillStyle = '#f59e0b';
  eCtx.fillRect(470, 0, 6, 512);
  // Center + lane dashed LED markers
  for (let y = 16; y < 512; y += 128) {
    eCtx.fillStyle = '#0284c7';
    eCtx.fillRect(254, y, 4, 68);
    eCtx.fillStyle = '#0c4a6e';
    eCtx.fillRect(139, y + 8, 3, 48);
    eCtx.fillRect(370, y + 8, 3, 48);
  }
  const trackEmissive = register(new THREE.CanvasTexture(emCanvas), true);

  // 3. Track Roughness Map (linear)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#707070'; // ~0.44 roughness road
  rCtx.fillRect(0, 0, 256, 256);
  // Smoother polished magnetic center track
  rCtx.fillStyle = '#3a3a3a';
  rCtx.fillRect(118, 0, 20, 256);
  const trackRoughness = register(new THREE.CanvasTexture(roughCanvas), false);

  // 3b. Track Bump Map (composite road seams, magnetic center ribs & curb grooves)
  const tbTrackCanvas = document.createElement('canvas');
  tbTrackCanvas.width = 512;
  tbTrackCanvas.height = 512;
  const tbCtx = tbTrackCanvas.getContext('2d')!;
  tbCtx.fillStyle = '#909090';
  tbCtx.fillRect(0, 0, 512, 512);
  // Subtle brushed road grip lines
  for (let x = 44; x < 468; x += 12) {
    tbCtx.fillStyle = x % 24 === 0 ? '#9c9c9c' : '#858585';
    tbCtx.fillRect(x, 0, 3, 512);
  }
  // Recessed plate seams
  tbCtx.fillStyle = '#404040';
  for (let y = 0; y < 512; y += 64) {
    tbCtx.fillRect(0, y, 512, 3);
  }
  for (let x = 64; x < 512; x += 128) {
    tbCtx.fillRect(x, 0, 3, 512);
  }
  // Raised magnetic center rail & edge curbs
  tbCtx.fillStyle = '#c8c8c8';
  tbCtx.fillRect(248, 0, 16, 512);
  for (let y = 0; y < 512; y += 64) {
    tbCtx.fillStyle = '#d4d4d4';
    tbCtx.fillRect(8, y + 6, 18, 44);
    tbCtx.fillRect(486, y + 6, 18, 44);
  }
  const trackBump = register(new THREE.CanvasTexture(tbTrackCanvas), false);

  // 4. Start / Finish Line Texture
  const sfCanvas = document.createElement('canvas');
  sfCanvas.width = 512;
  sfCanvas.height = 128;
  const sfCtx = sfCanvas.getContext('2d')!;
  const cell = 32;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 16; c++) {
      sfCtx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
      sfCtx.fillRect(c * cell, r * cell, cell, cell);
    }
  }
  sfCtx.fillStyle = '#06b6d4';
  sfCtx.fillRect(0, 0, 512, 10);
  sfCtx.fillRect(0, 118, 512, 10);
  const startFinishAlbedo = register(new THREE.CanvasTexture(sfCanvas), true);
  startFinishAlbedo.wrapS = THREE.ClampToEdgeWrapping;
  startFinishAlbedo.wrapT = THREE.ClampToEdgeWrapping;

  // 5. Boost Pad Chevron Texture (seamless 128px vertical period for smooth UV scroll)
  const bpCanvas = document.createElement('canvas');
  bpCanvas.width = 256;
  bpCanvas.height = 512;
  const bpCtx = bpCanvas.getContext('2d')!;
  bpCtx.fillStyle = '#041222';
  bpCtx.fillRect(0, 0, 256, 512);
  // Subtle longitudinal energy rails
  bpCtx.fillStyle = '#082f49';
  bpCtx.fillRect(10, 0, 16, 512);
  bpCtx.fillRect(230, 0, 16, 512);
  bpCtx.fillStyle = '#38bdf8';
  bpCtx.fillRect(16, 0, 4, 512);
  bpCtx.fillRect(236, 0, 4, 512);
  // Repeating seamless glowing chevrons (4 per 512px tile, exact 128px step)
  for (let y = 0; y < 512; y += 128) {
    bpCtx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
    bpCtx.lineWidth = 24;
    bpCtx.beginPath();
    bpCtx.moveTo(36, y + 86);
    bpCtx.lineTo(128, y + 22);
    bpCtx.lineTo(220, y + 86);
    bpCtx.stroke();

    bpCtx.strokeStyle = '#67e8f9';
    bpCtx.lineWidth = 11;
    bpCtx.beginPath();
    bpCtx.moveTo(36, y + 86);
    bpCtx.lineTo(128, y + 22);
    bpCtx.lineTo(220, y + 86);
    bpCtx.stroke();
  }
  const boostPadTexture = register(new THREE.CanvasTexture(bpCanvas), true);

  // 5b. Aero Float Pad Texture (seamless 128px period mint-teal levitation ellipses & updraft glyphs)
  const fpCanvas = document.createElement('canvas');
  fpCanvas.width = 256;
  fpCanvas.height = 512;
  const fpCtx = fpCanvas.getContext('2d')!;
  fpCtx.fillStyle = '#021b1b';
  fpCtx.fillRect(0, 0, 256, 512);
  fpCtx.fillStyle = '#14b8a6';
  fpCtx.fillRect(12, 0, 5, 512);
  fpCtx.fillRect(239, 0, 5, 512);
  for (let y = 0; y < 512; y += 128) {
    fpCtx.strokeStyle = 'rgba(94, 234, 212, 0.45)';
    fpCtx.lineWidth = 6;
    fpCtx.beginPath();
    fpCtx.ellipse(128, y + 72, 84, 24, 0, 0, Math.PI * 2);
    fpCtx.stroke();

    fpCtx.strokeStyle = '#5eead4';
    fpCtx.lineWidth = 11;
    fpCtx.beginPath();
    fpCtx.moveTo(46, y + 76);
    fpCtx.lineTo(128, y + 24);
    fpCtx.lineTo(210, y + 76);
    fpCtx.stroke();
  }
  const floatPadTexture = register(new THREE.CanvasTexture(fpCanvas), true);

  // 5c. Corner Turn Warning Chevron Board (256x128)
  const ccCanvas = document.createElement('canvas');
  ccCanvas.width = 256;
  ccCanvas.height = 128;
  const ccCtx = ccCanvas.getContext('2d')!;
  ccCtx.fillStyle = '#0a0f1c';
  ccCtx.fillRect(0, 0, 256, 128);
  ccCtx.strokeStyle = '#f59e0b';
  ccCtx.lineWidth = 5;
  ccCtx.strokeRect(4, 4, 248, 120);
  // Three bold forward-directional chevrons pointing right (+X)
  for (let cx = 42; cx <= 178; cx += 68) {
    ccCtx.strokeStyle = cx === 110 ? '#fde047' : '#f59e0b';
    ccCtx.lineWidth = 14;
    ccCtx.beginPath();
    ccCtx.moveTo(cx, 24);
    ccCtx.lineTo(cx + 38, 64);
    ccCtx.lineTo(cx, 104);
    ccCtx.stroke();
  }
  const cornerChevronTexture = register(new THREE.CanvasTexture(ccCanvas), true);
  cornerChevronTexture.wrapS = THREE.ClampToEdgeWrapping;
  cornerChevronTexture.wrapT = THREE.ClampToEdgeWrapping;

  // 5d. Start / Finish Gantry Overhead Banner (1024x256)
  const gbCanvas = document.createElement('canvas');
  gbCanvas.width = 1024;
  gbCanvas.height = 256;
  const gbCtx = gbCanvas.getContext('2d')!;
  const gbGrad = gbCtx.createLinearGradient(0, 0, 0, 256);
  gbGrad.addColorStop(0, '#040814');
  gbGrad.addColorStop(0.5, '#0b152a');
  gbGrad.addColorStop(1, '#050914');
  gbCtx.fillStyle = gbGrad;
  gbCtx.fillRect(0, 0, 1024, 256);

  // Subtle horizontal telemetry scanlines
  gbCtx.fillStyle = 'rgba(56, 189, 248, 0.05)';
  for (let sy = 8; sy < 256; sy += 8) {
    gbCtx.fillRect(0, sy, 1024, 2);
  }

  // Outer glowing border + corner brackets
  gbCtx.strokeStyle = '#22d3ee';
  gbCtx.lineWidth = 6;
  gbCtx.strokeRect(8, 8, 1008, 240);
  gbCtx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
  gbCtx.lineWidth = 3;
  gbCtx.strokeRect(18, 18, 988, 220);

  // Diagonal racing accent bars on ends
  for (let i = 0; i < 5; i++) {
    gbCtx.fillStyle = i % 2 === 0 ? '#06b6d4' : '#f59e0b';
    gbCtx.fillRect(32 + i * 24, 34, 13, 188);
    gbCtx.fillRect(979 - i * 24, 34, 13, 188);
  }
  gbCtx.shadowColor = '#22d3ee';
  gbCtx.shadowBlur = 18;
  gbCtx.fillStyle = '#f8fafc';
  gbCtx.font = 'bold 78px "Chakra Petch", sans-serif';
  gbCtx.textAlign = 'center';
  gbCtx.textBaseline = 'middle';
  gbCtx.fillText('HYPERION GP', 512, 102);
  gbCtx.shadowBlur = 0;
  gbCtx.fillStyle = '#38bdf8';
  gbCtx.font = 'bold 28px "Chakra Petch", sans-serif';
  gbCtx.fillText('ANTI-GRAVITY GRAND PRIX // START GRID', 512, 186);
  const gantryBannerTexture = register(new THREE.CanvasTexture(gbCanvas), true);
  gantryBannerTexture.wrapS = THREE.ClampToEdgeWrapping;
  gantryBannerTexture.wrapT = THREE.ClampToEdgeWrapping;

  // 5e. Quiz Gate Holographic Floor Pad (512x512)
  const gpCanvas = document.createElement('canvas');
  gpCanvas.width = 512;
  gpCanvas.height = 512;
  const gpCtx = gpCanvas.getContext('2d')!;
  gpCtx.clearRect(0, 0, 512, 512);
  const gpRad = gpCtx.createRadialGradient(256, 256, 40, 256, 256, 240);
  gpRad.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
  gpRad.addColorStop(0.6, 'rgba(255, 255, 255, 0.14)');
  gpRad.addColorStop(1, 'rgba(255, 255, 255, 0.03)');
  gpCtx.fillStyle = gpRad;
  gpCtx.fillRect(20, 20, 472, 472);

  gpCtx.strokeStyle = '#ffffff';
  gpCtx.lineWidth = 12;
  gpCtx.strokeRect(24, 24, 464, 464);

  // Corner L-brackets
  gpCtx.lineWidth = 16;
  const br = 56;
  [
    [16, 16, 1, 1],
    [496, 16, -1, 1],
    [16, 496, 1, -1],
    [496, 496, -1, -1],
  ].forEach(([cx, cy, sx, sy]) => {
    gpCtx.beginPath();
    gpCtx.moveTo(cx, cy + sy * br);
    gpCtx.lineTo(cx, cy);
    gpCtx.lineTo(cx + sx * br, cy);
    gpCtx.stroke();
  });

  // Concentric emitter rings + ticks
  gpCtx.lineWidth = 7;
  gpCtx.beginPath();
  gpCtx.arc(256, 256, 168, 0, Math.PI * 2);
  gpCtx.stroke();
  gpCtx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  gpCtx.lineWidth = 4;
  gpCtx.setLineDash([16, 14]);
  gpCtx.beginPath();
  gpCtx.arc(256, 256, 132, 0, Math.PI * 2);
  gpCtx.stroke();
  gpCtx.setLineDash([]);

  // Crisp forward double chevron
  gpCtx.strokeStyle = '#ffffff';
  gpCtx.lineWidth = 14;
  gpCtx.beginPath();
  gpCtx.moveTo(132, 316);
  gpCtx.lineTo(256, 188);
  gpCtx.lineTo(380, 316);
  gpCtx.moveTo(164, 366);
  gpCtx.lineTo(256, 272);
  gpCtx.lineTo(348, 366);
  gpCtx.stroke();
  const gatePadTexture = register(new THREE.CanvasTexture(gpCanvas), true);
  gatePadTexture.wrapS = THREE.ClampToEdgeWrapping;
  gatePadTexture.wrapT = THREE.ClampToEdgeWrapping;

  // 5f. Quiz Gate Approach Runway Guide Chevrons (256x512, seamless repeat)
  const arCanvas = document.createElement('canvas');
  arCanvas.width = 256;
  arCanvas.height = 512;
  const arCtx = arCanvas.getContext('2d')!;
  arCtx.clearRect(0, 0, 256, 512);
  arCtx.fillStyle = 'rgba(14, 165, 233, 0.24)';
  arCtx.fillRect(18, 0, 9, 512);
  arCtx.fillRect(229, 0, 9, 512);
  arCtx.fillStyle = 'rgba(224, 242, 254, 0.35)';
  for (let y = 16; y < 512; y += 64) {
    arCtx.fillRect(34, y, 6, 24);
    arCtx.fillRect(216, y, 6, 24);
  }
  arCtx.strokeStyle = 'rgba(56, 189, 248, 0.68)';
  arCtx.lineWidth = 12;
  for (let y = 0; y < 512; y += 128) {
    arCtx.beginPath();
    arCtx.moveTo(54, y + 96);
    arCtx.lineTo(128, y + 32);
    arCtx.lineTo(202, y + 96);
    arCtx.stroke();
  }
  const approachRunwayTexture = register(new THREE.CanvasTexture(arCanvas), true, 1, 3);

  // 6. Architectural Curtain-Wall Facade Albedo, Bump, Roughness & Emissive (512x1024)
  const bEmitCanvas = document.createElement('canvas');
  bEmitCanvas.width = 512;
  bEmitCanvas.height = 1024;
  const bEmit = bEmitCanvas.getContext('2d')!;

  const bAlbCanvas = document.createElement('canvas');
  bAlbCanvas.width = 512;
  bAlbCanvas.height = 1024;
  const bAlb = bAlbCanvas.getContext('2d')!;

  const bBumpCanvas = document.createElement('canvas');
  bBumpCanvas.width = 512;
  bBumpCanvas.height = 1024;
  const bBump = bBumpCanvas.getContext('2d')!;

  const bRoughCanvas = document.createElement('canvas');
  bRoughCanvas.width = 512;
  bRoughCanvas.height = 1024;
  const bRough = bRoughCanvas.getContext('2d')!;

  bEmit.fillStyle = '#020408';
  bEmit.fillRect(0, 0, 512, 1024);
  bAlb.fillStyle = '#141d2e';
  bAlb.fillRect(0, 0, 512, 1024);
  bBump.fillStyle = '#c8c8c8'; // Raised structural columns & spandrels
  bBump.fillRect(0, 0, 512, 1024);
  bRough.fillStyle = '#a8a8a8'; // Matte aluminum/concrete frame
  bRough.fillRect(0, 0, 512, 1024);

  const floorHeight = 24;
  const bayWidth = 32;
  for (let row = 0; row < 42; row++) {
    const y = row * floorHeight + 12;
    const isMechanicalFloor = row % 11 === 0;
    const isSkyLobby = row === 20 || row === 36;

    // Horizontal spandrel beam shadow & highlight
    bAlb.fillStyle = isMechanicalFloor ? '#0e1624' : '#1b263b';
    bAlb.fillRect(0, y - 4, 512, 6);
    bBump.fillStyle = '#e0e0e0';
    bBump.fillRect(0, y - 3, 512, 3);

    if (isMechanicalFloor) {
      // Louvered mechanical equipment band
      for (let lx = 8; lx < 504; lx += 8) {
        bAlb.fillStyle = '#0b111c';
        bAlb.fillRect(lx, y + 3, 4, floorHeight - 9);
        bBump.fillStyle = '#606060';
        bBump.fillRect(lx, y + 3, 4, floorHeight - 9);
      }
      // Subtle cyan aviation/service strip on mechanical levels
      bEmit.fillStyle = row === 22 ? '#0891b2' : '#0c4a6e';
      bEmit.fillRect(12, y + 8, 488, 3);
      continue;
    }

    const rowLitBias = ((row * 13) % 7) / 7;
    for (let col = 0; col < 16; col++) {
      const x = col * bayWidth;
      const hash = (col * 37 + row * 19 + col * row * 3) % 23;
      const paneX = x + 4;
      const paneY = y + 3;
      const paneW = bayWidth - 8;
      const paneH = floorHeight - 8;

      // Glossy curtain-wall glass pane
      bAlb.fillStyle = isSkyLobby ? '#263a59' : hash < 6 ? '#1f3352' : '#132038';
      bAlb.fillRect(paneX, paneY, paneW, paneH);
      bBump.fillStyle = '#585858'; // Recessed glass
      bBump.fillRect(paneX, paneY, paneW, paneH);
      bRough.fillStyle = '#242424'; // Smooth specular glass reflection
      bRough.fillRect(paneX, paneY, paneW, paneH);

      // Vertical inner window mullion
      bAlb.fillStyle = '#1a2538';
      bAlb.fillRect(paneX + Math.floor(paneW / 2) - 1, paneY, 2, paneH);
      bBump.fillStyle = '#a0a0a0';
      bBump.fillRect(paneX + Math.floor(paneW / 2) - 1, paneY, 2, paneH);

      // Architectural interior lighting (office clusters, warm residential, cool tech)
      if (isSkyLobby) {
        bEmit.fillStyle = col % 2 === 0 ? '#7dd3fc' : '#bae6fd';
        bEmit.fillRect(paneX + 1, paneY + 2, paneW - 2, paneH - 4);
      } else if (hash < 4 || (rowLitBias > 0.65 && hash < 9)) {
        bEmit.fillStyle = hash === 0 ? '#fbbf24' : hash === 1 ? '#fde68a' : '#38bdf8';
        bEmit.fillRect(paneX + 1, paneY + 2, paneW - 2, paneH - 4);
        // Subtle ceiling light gradient inside lit office
        bEmit.fillStyle = 'rgba(255, 255, 255, 0.25)';
        bEmit.fillRect(paneX + 1, paneY + 2, paneW - 2, 4);
      } else if (hash < 12) {
        bEmit.fillStyle = '#0f2744';
        bEmit.fillRect(paneX + 1, paneY + 2, paneW - 2, paneH - 4);
      }
    }
  }
  // Major vertical steel pilasters every 4 bays
  for (let px = 0; px < 512; px += 128) {
    bAlb.fillStyle = '#24324a';
    bAlb.fillRect(px, 0, 6, 1024);
    bBump.fillStyle = '#f2f2f2';
    bBump.fillRect(px, 0, 6, 1024);
    bRough.fillStyle = '#686868';
    bRough.fillRect(px, 0, 6, 1024);
  }

  const buildingEmissive = register(new THREE.CanvasTexture(bEmitCanvas), true, 1, 3);
  const buildingFacadeAlbedo = register(new THREE.CanvasTexture(bAlbCanvas), true, 1, 3);
  const buildingFacadeBump = register(new THREE.CanvasTexture(bBumpCanvas), false, 1, 3);
  const buildingFacadeRoughness = register(new THREE.CanvasTexture(bRoughCanvas), false, 1, 3);

  // 7. Nocturnal Cyber-Metropolis Urban Street Grid Basin (Orbital 1024x1024)
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 1024;
  gCanvas.height = 1024;
  const gCtx = gCanvas.getContext('2d')!;
  gCtx.fillStyle = '#040711';
  gCtx.fillRect(0, 0, 1024, 1024);

  // City blocks with subtle asphalt/concrete variation
  for (let by = 0; by < 8; by++) {
    for (let bx = 0; bx < 8; bx++) {
      const px = bx * 128;
      const py = by * 128;
      const tone = (bx * 7 + by * 13) % 4;
      gCtx.fillStyle = tone === 0 ? '#070d1c' : tone === 1 ? '#091124' : '#060b18';
      gCtx.fillRect(px + 14, py + 14, 100, 100);
      gCtx.strokeStyle = '#102442';
      gCtx.lineWidth = 2;
      gCtx.strokeRect(px + 14, py + 14, 100, 100);
      // Courtyard / plaza markings
      gCtx.fillStyle = '#0c1830';
      gCtx.fillRect(px + 30, py + 30, 68, 68);
    }
  }
  // Arterial avenues & glowing lane dividers
  for (let i = 0; i <= 1024; i += 128) {
    const isMainAvenue = i % 256 === 0;
    const roadW = isMainAvenue ? 24 : 14;
    gCtx.fillStyle = '#050812';
    gCtx.fillRect(i - roadW / 2, 0, roadW, 1024);
    gCtx.fillRect(0, i - roadW / 2, 1024, roadW);

    gCtx.strokeStyle = isMainAvenue ? 'rgba(56, 189, 248, 0.42)' : 'rgba(14, 116, 144, 0.25)';
    gCtx.lineWidth = isMainAvenue ? 2 : 1;
    gCtx.setLineDash([12, 10]);
    gCtx.beginPath();
    gCtx.moveTo(i, 0);
    gCtx.lineTo(i, 1024);
    gCtx.moveTo(0, i);
    gCtx.lineTo(1024, i);
    gCtx.stroke();
    gCtx.setLineDash([]);
  }
  // Streetlight pools along main avenues
  for (let y = 32; y < 1024; y += 64) {
    for (let x = 0; x < 1024; x += 256) {
      gCtx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      gCtx.fillRect(x - 16, y - 3, 6, 6);
      gCtx.fillStyle = 'rgba(245, 158, 11, 0.14)';
      gCtx.fillRect(x + 10, y - 3, 6, 6);
    }
  }
  const groundGridTexture = register(new THREE.CanvasTexture(gCanvas), true, 48, 48);

  // 8. Ocean Surface Albedo & Wave Bump Map (Oceanic City & Tidal Power Plants)
  const oCanvas = document.createElement('canvas');
  oCanvas.width = 512;
  oCanvas.height = 512;
  const oCtx = oCanvas.getContext('2d')!;
  oCtx.fillStyle = '#031728';
  oCtx.fillRect(0, 0, 512, 512);

  const oBumpCanvas = document.createElement('canvas');
  oBumpCanvas.width = 512;
  oBumpCanvas.height = 512;
  const obCtx = oBumpCanvas.getContext('2d')!;
  obCtx.fillStyle = '#808080';
  obCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 180; i++) {
    const wy = (i * 19) % 512;
    const wx = (i * 83) % 512;
    const wLen = 48 + ((i * 29) % 84);
    oCtx.fillStyle =
      i % 4 === 0
        ? 'rgba(45, 212, 191, 0.16)'
        : i % 2 === 0
          ? 'rgba(14, 165, 233, 0.11)'
          : 'rgba(6, 78, 112, 0.18)';
    oCtx.fillRect(wx, wy, wLen, 3);

    const waveGrad = obCtx.createLinearGradient(wx, wy - 6, wx, wy + 6);
    waveGrad.addColorStop(0, '#606060');
    waveGrad.addColorStop(0.5, '#d0d0d0');
    waveGrad.addColorStop(1, '#585858');
    obCtx.fillStyle = waveGrad;
    obCtx.fillRect(wx, wy - 5, wLen, 10);
  }
  const oceanSurfaceTexture = register(new THREE.CanvasTexture(oCanvas), true, 80, 80);
  const oceanBumpTexture = register(new THREE.CanvasTexture(oBumpCanvas), false, 80, 80);

  // 9. Lunar Regolith Surface & Crater Bump Maps (1024x1024)
  const lCanvas = document.createElement('canvas');
  lCanvas.width = 1024;
  lCanvas.height = 1024;
  const lCtx = lCanvas.getContext('2d')!;
  lCtx.fillStyle = '#202531';
  lCtx.fillRect(0, 0, 1024, 1024);

  const lBumpCanvas = document.createElement('canvas');
  lBumpCanvas.width = 1024;
  lBumpCanvas.height = 1024;
  const lbCtx = lBumpCanvas.getContext('2d')!;
  lbCtx.fillStyle = '#808080';
  lbCtx.fillRect(0, 0, 1024, 1024);

  for (let i = 0; i < 3600; i++) {
    const lx = (i * 97) % 1024;
    const ly = (i * 193) % 1024;
    const sz = 2 + (i % 5);
    lCtx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.18)';
    lCtx.fillRect(lx, ly, sz, sz);
    lbCtx.fillStyle = i % 2 === 0 ? '#969696' : '#686868';
    lbCtx.fillRect(lx, ly, sz, sz);
  }
  for (let c = 0; c < 42; c++) {
    const cx = ((c * 173 + 64) % 900) + 62;
    const cy = ((c * 241 + 80) % 900) + 62;
    const r = 14 + ((c * 23) % 44);
    const craterGrad = lCtx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r * 1.15);
    craterGrad.addColorStop(0, 'rgba(8, 11, 18, 0.55)');
    craterGrad.addColorStop(0.75, 'rgba(22, 27, 38, 0.35)');
    craterGrad.addColorStop(0.92, 'rgba(148, 163, 184, 0.24)');
    craterGrad.addColorStop(1, 'rgba(32, 37, 49, 0)');
    lCtx.fillStyle = craterGrad;
    lCtx.beginPath();
    lCtx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
    lCtx.fill();

    const bumpGrad = lbCtx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.15);
    bumpGrad.addColorStop(0, '#303030');
    bumpGrad.addColorStop(0.78, '#666666');
    bumpGrad.addColorStop(0.92, '#d8d8d8');
    bumpGrad.addColorStop(1, '#808080');
    lbCtx.fillStyle = bumpGrad;
    lbCtx.beginPath();
    lbCtx.arc(cx, cy, r * 1.15, 0, Math.PI * 2);
    lbCtx.fill();
  }
  const lunarSurfaceTexture = register(new THREE.CanvasTexture(lCanvas), true, 36, 36);
  const lunarBumpTexture = register(new THREE.CanvasTexture(lBumpCanvas), false, 36, 36);

  // 9b. Blue Earth Texture for Lunar Sky (512x256)
  const earthCanvas = document.createElement('canvas');
  earthCanvas.width = 512;
  earthCanvas.height = 256;
  const eaCtx = earthCanvas.getContext('2d')!;
  const oceanGrad = eaCtx.createLinearGradient(0, 0, 0, 256);
  oceanGrad.addColorStop(0, '#bae6fd');
  oceanGrad.addColorStop(0.14, '#0369a1');
  oceanGrad.addColorStop(0.5, '#075985');
  oceanGrad.addColorStop(0.86, '#0369a1');
  oceanGrad.addColorStop(1, '#e0f2fe');
  eaCtx.fillStyle = oceanGrad;
  eaCtx.fillRect(0, 0, 512, 256);
  // Stylized continents
  eaCtx.fillStyle = 'rgba(34, 197, 94, 0.42)';
  for (let i = 0; i < 14; i++) {
    const cx = (i * 89 + 40) % 480;
    const cy = 50 + ((i * 47) % 156);
    eaCtx.beginPath();
    eaCtx.ellipse(cx, cy, 24 + (i % 4) * 14, 14 + (i % 3) * 10, (i * 0.4) % Math.PI, 0, Math.PI * 2);
    eaCtx.fill();
  }
  // Atmospheric cloud bands
  eaCtx.fillStyle = 'rgba(248, 250, 252, 0.42)';
  for (let i = 0; i < 24; i++) {
    const cx = (i * 67) % 512;
    const cy = 24 + ((i * 31) % 208);
    eaCtx.beginPath();
    eaCtx.ellipse(cx, cy, 38 + (i % 5) * 12, 6 + (i % 3) * 4, 0.12, 0, Math.PI * 2);
    eaCtx.fill();
  }
  const earthSurfaceTexture = register(new THREE.CanvasTexture(earthCanvas), true);
  earthSurfaceTexture.wrapS = THREE.RepeatWrapping;
  earthSurfaceTexture.wrapT = THREE.ClampToEdgeWrapping;

  // 10. Aerial Cloud-Sea Texture (Sky City)
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 512;
  cCanvas.height = 512;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.fillStyle = '#111330';
  cCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 56; i++) {
    const px = (i * 103) % 512;
    const py = (i * 67) % 512;
    const rad = 52 + ((i * 23) % 78);
    const cg = cCtx.createRadialGradient(px, py, 6, px, py, rad);
    cg.addColorStop(0, i % 3 === 0 ? 'rgba(192, 132, 252, 0.25)' : 'rgba(56, 189, 248, 0.2)');
    cg.addColorStop(1, 'rgba(17, 19, 48, 0)');
    cCtx.fillStyle = cg;
    cCtx.beginPath();
    cCtx.arc(px, py, rad, 0, Math.PI * 2);
    cCtx.fill();
  }
  const skyCloudsTexture = register(new THREE.CanvasTexture(cCanvas), true, 32, 32);

  // 11. Soft Radial Contact Shadow
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 128;
  sCanvas.height = 128;
  const sCtx = sCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.45)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = register(new THREE.CanvasTexture(sCanvas), true);
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // 12. Speed Particle Soft Glow (128x128 crisp spark core)
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 128;
  pCanvas.height = 128;
  const pCtx = pCanvas.getContext('2d')!;
  const pGrad = pCtx.createRadialGradient(64, 64, 3, 64, 64, 60);
  pGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  pGrad.addColorStop(0.22, 'rgba(224, 242, 254, 0.92)');
  pGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.45)');
  pGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 128, 128);
  const particleGlow = register(new THREE.CanvasTexture(pCanvas), true);
  particleGlow.wrapS = THREE.ClampToEdgeWrapping;
  particleGlow.wrapT = THREE.ClampToEdgeWrapping;

  // 13. Machine Hull Aerospace Panel Seam & Rivet Bump / Roughness Maps (512x512)
  const hpBumpCanvas = document.createElement('canvas');
  hpBumpCanvas.width = 512;
  hpBumpCanvas.height = 512;
  const hpb = hpBumpCanvas.getContext('2d')!;
  hpb.fillStyle = '#c8c8c8';
  hpb.fillRect(0, 0, 512, 512);

  const hpRoughCanvas = document.createElement('canvas');
  hpRoughCanvas.width = 512;
  hpRoughCanvas.height = 512;
  const hpr = hpRoughCanvas.getContext('2d')!;
  hpr.fillStyle = '#404040';
  hpr.fillRect(0, 0, 512, 512);

  // Subtle metallic micro-grain across plates
  for (let i = 0; i < 900; i++) {
    const x = (i * 97) % 512;
    const y = (i * 193) % 512;
    hpb.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
    hpb.fillRect(x, y, 6, 2);
  }

  // Slight tonal variation between adjacent aerospace armor panels
  const panelRects: [number, number, number, number, string, string][] = [
    [0, 0, 256, 192, '#d2d2d2', '#383838'],
    [256, 0, 256, 192, '#bebebe', '#4c4c4c'],
    [0, 192, 160, 160, '#c2c2c2', '#464646'],
    [160, 192, 192, 160, '#d6d6d6', '#343434'],
    [352, 192, 160, 160, '#c0c0c0', '#4a4a4a'],
    [0, 352, 256, 160, '#cacaca', '#3e3e3e'],
    [256, 352, 256, 160, '#d0d0d0', '#3a3a3a'],
  ];
  for (const [x, y, w, h, bCol, rCol] of panelRects) {
    hpb.fillStyle = bCol;
    hpb.fillRect(x + 2, y + 2, w - 4, h - 4);
    hpr.fillStyle = rCol;
    hpr.fillRect(x + 2, y + 2, w - 4, h - 4);
  }

  // Crisp recessed panel seams (orthogonal + angled aero cuts)
  const drawSeam = (x1: number, y1: number, x2: number, y2: number, width = 3) => {
    hpb.strokeStyle = '#323232';
    hpb.lineWidth = width;
    hpb.beginPath();
    hpb.moveTo(x1, y1);
    hpb.lineTo(x2, y2);
    hpb.stroke();

    hpb.strokeStyle = '#ececec';
    hpb.lineWidth = 1;
    hpb.beginPath();
    hpb.moveTo(x1 + 1, y1 + 1);
    hpb.lineTo(x2 + 1, y2 + 1);
    hpb.stroke();

    hpr.strokeStyle = '#a8a8a8';
    hpr.lineWidth = width + 1;
    hpr.beginPath();
    hpr.moveTo(x1, y1);
    hpr.lineTo(x2, y2);
    hpr.stroke();
  };

  drawSeam(0, 192, 512, 192, 3);
  drawSeam(0, 352, 512, 352, 3);
  drawSeam(256, 0, 256, 192, 3);
  drawSeam(160, 192, 160, 352, 2.5);
  drawSeam(352, 192, 352, 352, 2.5);
  drawSeam(256, 352, 256, 512, 3);
  // Angled technical access hatch seams
  drawSeam(48, 32, 208, 32, 2);
  drawSeam(208, 32, 228, 156, 2);
  drawSeam(228, 156, 36, 156, 2);
  drawSeam(36, 156, 48, 32, 2);
  drawSeam(288, 384, 464, 384, 2);
  drawSeam(464, 384, 480, 480, 2);
  drawSeam(480, 480, 272, 480, 2);
  drawSeam(272, 480, 288, 384, 2);

  // Cooling louver slits inside middle panel
  for (let ly = 224; ly <= 320; ly += 16) {
    drawSeam(192, ly, 320, ly, 2.5);
  }

  // Micro flush rivets along main seams
  const rivetPositions: [number, number][] = [];
  for (let rx = 24; rx < 512; rx += 32) {
    rivetPositions.push([rx, 184], [rx, 200], [rx, 344], [rx, 360]);
  }
  for (let ry = 24; ry < 192; ry += 32) {
    rivetPositions.push([248, ry], [264, ry]);
  }
  for (const [rx, ry] of rivetPositions) {
    hpb.fillStyle = '#555555';
    hpb.beginPath();
    hpb.arc(rx, ry, 2.1, 0, Math.PI * 2);
    hpb.fill();
    hpb.fillStyle = '#e5e5e5';
    hpb.beginPath();
    hpb.arc(rx - 0.5, ry - 0.5, 0.9, 0, Math.PI * 2);
    hpb.fill();
  }

  const hullPanelBump = register(new THREE.CanvasTexture(hpBumpCanvas), false);
  const hullPanelRoughness = register(new THREE.CanvasTexture(hpRoughCanvas), false);

  // 14. 2x2 Twill Carbon Fiber Weave (128x128)
  const cwCanvas = document.createElement('canvas');
  cwCanvas.width = 128;
  cwCanvas.height = 128;
  const cwc = cwCanvas.getContext('2d')!;
  const cwBumpCanvas = document.createElement('canvas');
  cwBumpCanvas.width = 128;
  cwBumpCanvas.height = 128;
  const cwbc = cwBumpCanvas.getContext('2d')!;

  const cellSz = 8;
  for (let gy = 0; gy < 128; gy += cellSz) {
    for (let gx = 0; gx < 128; gx += cellSz) {
      const ix = gx / cellSz;
      const iy = gy / cellSz;
      const phase = (ix + iy) % 4;
      const isWarp = phase < 2;
      if (isWarp) {
        const gradW = cwc.createLinearGradient(gx, gy, gx + cellSz, gy);
        gradW.addColorStop(0, '#0b101b');
        gradW.addColorStop(0.5, '#1e293b');
        gradW.addColorStop(1, '#0b101b');
        cwc.fillStyle = gradW;
        cwc.fillRect(gx, gy, cellSz, cellSz);

        const gradB = cwbc.createLinearGradient(gx, gy, gx + cellSz, gy);
        gradB.addColorStop(0, '#404040');
        gradB.addColorStop(0.5, '#dcdcdc');
        gradB.addColorStop(1, '#404040');
        cwbc.fillStyle = gradB;
        cwbc.fillRect(gx, gy, cellSz, cellSz);
      } else {
        const gradW = cwc.createLinearGradient(gx, gy, gx, gy + cellSz);
        gradW.addColorStop(0, '#090e17');
        gradW.addColorStop(0.5, '#162032');
        gradW.addColorStop(1, '#090e17');
        cwc.fillStyle = gradW;
        cwc.fillRect(gx, gy, cellSz, cellSz);

        const gradB = cwbc.createLinearGradient(gx, gy, gx, gy + cellSz);
        gradB.addColorStop(0, '#363636');
        gradB.addColorStop(0.5, '#b8b8b8');
        gradB.addColorStop(1, '#363636');
        cwbc.fillStyle = gradB;
        cwbc.fillRect(gx, gy, cellSz, cellSz);
      }
    }
  }
  const carbonWeaveAlbedo = register(new THREE.CanvasTexture(cwCanvas), true);
  const carbonWeaveBump = register(new THREE.CanvasTexture(cwBumpCanvas), false);

  // 15. Brushed Titanium Anisotropic Streak Bump (128x128)
  const tbCanvas = document.createElement('canvas');
  tbCanvas.width = 128;
  tbCanvas.height = 128;
  const tbc = tbCanvas.getContext('2d')!;
  tbc.fillStyle = '#808080';
  tbc.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y++) {
    const shade = 104 + ((y * 53 + (y % 5) * 19) % 52);
    tbc.fillStyle = `rgb(${shade},${shade},${shade})`;
    tbc.fillRect(0, y, 128, 1);
  }
  //Machined collar grooves
  tbc.fillStyle = '#383838';
  tbc.fillRect(0, 28, 128, 3);
  tbc.fillRect(0, 96, 128, 3);
  const titaniumBrushedBump = register(new THREE.CanvasTexture(tbCanvas), false);

  return {
    trackAlbedo,
    trackEmissive,
    trackRoughness,
    trackBump,
    startFinishAlbedo,
    boostPadTexture,
    floatPadTexture,
    cornerChevronTexture,
    gantryBannerTexture,
    gatePadTexture,
    approachRunwayTexture,
    buildingEmissive,
    buildingFacadeAlbedo,
    buildingFacadeBump,
    buildingFacadeRoughness,
    groundGridTexture,
    oceanSurfaceTexture,
    oceanBumpTexture,
    lunarSurfaceTexture,
    lunarBumpTexture,
    earthSurfaceTexture,
    skyCloudsTexture,
    contactShadow,
    particleGlow,
    hullPanelBump,
    hullPanelRoughness,
    carbonWeaveAlbedo,
    carbonWeaveBump,
    titaniumBrushedBump,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
