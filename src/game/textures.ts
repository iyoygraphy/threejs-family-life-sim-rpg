import * as THREE from 'three';

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4,
  isColor = true,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random generator for crisp, repeatable photorealistic procedural detail
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface ProceduralTextureSet {
  woodFloor: THREE.CanvasTexture;
  aizahRoomFloor: THREE.CanvasTexture;
  ortuRoomFloor: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  kitchenTile: THREE.CanvasTexture;
  bathroomTile: THREE.CanvasTexture;
  terracottaRoof: THREE.CanvasTexture;
  roofBump: THREE.CanvasTexture;
  lawnGrass: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  stonePath: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  stuccoWall: THREE.CanvasTexture;
  stuccoBump: THREE.CanvasTexture;
  asphaltRoad: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  treeBark: THREE.CanvasTexture;
  treeBarkBump: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  skinBump: THREE.CanvasTexture;
  tireBump: THREE.CanvasTexture;
  wovenRug: THREE.CanvasTexture;
  ayahPlaid: THREE.CanvasTexture;
  ibuFloralBlue: THREE.CanvasTexture;
  catOrangeTabby: THREE.CanvasTexture;
  playgroundMat: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  faceAizah: THREE.CanvasTexture;
  faceAyah: THREE.CanvasTexture;
  faceIbu: THREE.CanvasTexture;
  hairBrown: THREE.CanvasTexture;
  hairDark: THREE.CanvasTexture;
  hairBump: THREE.CanvasTexture;
  tvCanvas: HTMLCanvasElement;
  tvTexture: THREE.CanvasTexture;
  dispose: () => void;
}

interface CharacterFaceStyle {
  skinBase: string;
  skinShadow: string;
  skinHighlight: string;
  blushColor: string;
  blushAlpha: number;
  eyeY: number;
  eyeOffsetX: number;
  eyeRx: number;
  eyeRy: number;
  irisRadius: number;
  irisOuter: string;
  irisMid: string;
  irisGlow: string;
  lashThickness: number;
  lashWing: boolean;
  browY: number;
  browColor: string;
  browThickness: number;
  browArch: number;
  mouthY: number;
  mouthHalfW: number;
  mouthCurve: number;
  openToothSmile?: boolean;
  lipUpperColor: string;
  lipLowerColor: string;
  freckles?: boolean;
  noseShadowY: number;
}

function createCharacterFaceTexture(style: CharacterFaceStyle, maxAnisotropy: number): THREE.CanvasTexture {
  const tex = createCanvasTexture(
    1024,
    512,
    (ctx, w, h) => {
      const cx = w * 0.5;

      // 1. Seamless base skin tone matching body matSkin
      ctx.fillStyle = style.skinBase;
      ctx.fillRect(0, 0, w, h);

      // Subtle warm center-face luminosity (forehead, nose bridge, chin)
      const faceGlow = ctx.createRadialGradient(cx, h * 0.5, 20, cx, h * 0.5, 220);
      faceGlow.addColorStop(0, style.skinHighlight);
      faceGlow.addColorStop(0.65, 'rgba(255, 232, 214, 0.04)');
      faceGlow.addColorStop(1, 'rgba(255, 232, 214, 0)');
      ctx.fillStyle = faceGlow;
      ctx.fillRect(cx - 240, h * 0.14, 480, h * 0.76);

      // Soft warm jaw/neck transition shading at very bottom
      const chinShade = ctx.createLinearGradient(0, h * 0.68, 0, h * 0.92);
      chinShade.addColorStop(0, 'rgba(155, 92, 66, 0)');
      chinShade.addColorStop(1, style.skinShadow);
      ctx.fillStyle = chinShade;
      ctx.fillRect(0, h * 0.68, w, h * 0.32);

      // 2. Soft rosy cheeks matching Disney/Pixar CGI reference sheets
      for (const sx of [-1, 1]) {
        const bx = cx + sx * (style.eyeOffsetX + 26);
        const by = style.eyeY + style.eyeRy + 26;
        const blush = ctx.createRadialGradient(bx, by, 4, bx, by, 46);
        blush.addColorStop(0, style.blushColor.replace('ALPHA', String(style.blushAlpha)));
        blush.addColorStop(0.55, style.blushColor.replace('ALPHA', String(style.blushAlpha * 0.45)));
        blush.addColorStop(1, style.blushColor.replace('ALPHA', '0'));
        ctx.fillStyle = blush;
        ctx.beginPath();
        ctx.ellipse(bx, by, 46, 30, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Optional delicate freckles across nose bridge & cheeks (Ibu reference sheet!)
      if (style.freckles) {
        const rand = mulberry32(907);
        ctx.fillStyle = 'rgba(156, 98, 66, 0.34)';
        for (let i = 0; i < 38; i++) {
          const fx = cx + (rand() - 0.5) * 190;
          const distCenter = Math.abs(fx - cx);
          const fy = style.noseShadowY - 8 + (rand() - 0.35) * 26 + (distCenter > 30 ? 8 : 0);
          const fr = 1.0 + rand() * 1.4;
          ctx.beginPath();
          ctx.arc(fx, fy, fr, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Soft nose bridge highlight & delicate under-nose shadow
      const noseShade = ctx.createRadialGradient(cx, style.noseShadowY, 2, cx, style.noseShadowY, 20);
      noseShade.addColorStop(0, 'rgba(148, 86, 62, 0.22)');
      noseShade.addColorStop(1, 'rgba(148, 86, 62, 0)');
      ctx.fillStyle = noseShade;
      ctx.beginPath();
      ctx.ellipse(cx, style.noseShadowY, 18, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tiny soft philtrum shadow above upper lip
      ctx.fillStyle = 'rgba(148, 86, 62, 0.12)';
      ctx.beginPath();
      ctx.ellipse(cx, (style.noseShadowY + style.mouthY) * 0.52, 6, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // 4. Expressive Reference-Faithful Eyes + Eyelid Creases + Eyebrows
      for (const sx of [-1, 1]) {
        const ex = cx + sx * style.eyeOffsetX;
        const ey = style.eyeY;
        const rx = style.eyeRx;
        const ry = style.eyeRy;

        // Soft ambient orbital contour around socket
        const socket = ctx.createRadialGradient(ex, ey - 2, rx * 0.35, ex, ey, rx * 1.55);
        socket.addColorStop(0, 'rgba(135, 78, 56, 0.16)');
        socket.addColorStop(1, 'rgba(135, 78, 56, 0)');
        ctx.fillStyle = socket;
        ctx.beginPath();
        ctx.ellipse(ex, ey, rx * 1.55, ry * 1.55, 0, 0, Math.PI * 2);
        ctx.fill();

        // Almond/rounded eye clip path
        const traceEyePath = () => {
          ctx.beginPath();
          ctx.moveTo(ex - sx * rx, ey + ry * 0.08);
          ctx.bezierCurveTo(
            ex - sx * rx * 0.55,
            ey - ry * 1.15,
            ex + sx * rx * 0.55,
            ey - ry * 1.12,
            ex + sx * rx,
            ey - ry * 0.04,
          );
          ctx.bezierCurveTo(
            ex + sx * rx * 0.55,
            ey + ry * 1.05,
            ex - sx * rx * 0.52,
            ey + ry * 1.06,
            ex - sx * rx,
            ey + ry * 0.08,
          );
          ctx.closePath();
        };

        // Sclera with realistic soft top-lid shadow
        ctx.save();
        traceEyePath();
        ctx.clip();

        const scleraGrad = ctx.createLinearGradient(ex, ey - ry, ex, ey + ry);
        scleraGrad.addColorStop(0, '#DCD6D0');
        scleraGrad.addColorStop(0.24, '#FBF9F6');
        scleraGrad.addColorStop(0.85, '#F8F5F0');
        scleraGrad.addColorStop(1, '#E6DDD6');
        ctx.fillStyle = scleraGrad;
        ctx.fillRect(ex - rx - 4, ey - ry - 4, rx * 2 + 8, ry * 2 + 8);

        // Layered glossy iris (dark limbal ring + warm chestnut/amber lower glow)
        const ir = style.irisRadius;
        const irisCenterY = ey + ry * 0.04;
        const irisGrad = ctx.createRadialGradient(ex, irisCenterY + ir * 0.25, ir * 0.12, ex, irisCenterY, ir);
        irisGrad.addColorStop(0, style.irisGlow);
        irisGrad.addColorStop(0.55, style.irisMid);
        irisGrad.addColorStop(0.88, style.irisOuter);
        irisGrad.addColorStop(1, '#1A0F0A');
        ctx.fillStyle = irisGrad;
        ctx.beginPath();
        ctx.arc(ex, irisCenterY, ir, 0, Math.PI * 2);
        ctx.fill();

        // Warm lower crescent highlight inside iris (signature Disney-CGI warmth!)
        const glowGrad = ctx.createRadialGradient(ex, irisCenterY + ir * 0.45, 1, ex, irisCenterY + ir * 0.45, ir * 0.65);
        glowGrad.addColorStop(0, 'rgba(214, 140, 74, 0.55)');
        glowGrad.addColorStop(1, 'rgba(214, 140, 74, 0)');
        ctx.fillStyle = glowGrad;
        ctx.beginPath();
        ctx.arc(ex, irisCenterY + ir * 0.42, ir * 0.65, 0, Math.PI * 2);
        ctx.fill();

        // Crisp dark pupil
        ctx.fillStyle = '#120B08';
        ctx.beginPath();
        ctx.arc(ex, irisCenterY - ir * 0.04, ir * 0.47, 0, Math.PI * 2);
        ctx.fill();

        // Top eyelid cast shadow over upper iris
        const topLidShade = ctx.createLinearGradient(ex, ey - ry, ex, ey - ry * 0.05);
        topLidShade.addColorStop(0, 'rgba(28, 16, 12, 0.46)');
        topLidShade.addColorStop(1, 'rgba(28, 16, 12, 0)');
        ctx.fillStyle = topLidShade;
        ctx.fillRect(ex - rx - 2, ey - ry - 2, rx * 2 + 4, ry * 1.05);

        // Dual specular catchlights (upper-right in UV = upper-left from viewer's eye!)
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(ex + ir * 0.34, irisCenterY - ir * 0.34, ir * 0.25, ir * 0.22, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(ex - ir * 0.3, irisCenterY + ir * 0.34, ir * 0.11, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // Subtle soft lower lash contour
        ctx.strokeStyle = 'rgba(98, 58, 44, 0.42)';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - sx * rx * 0.88, ey + ry * 0.22);
        ctx.quadraticCurveTo(ex, ey + ry * 1.04, ex + sx * rx * 0.9, ey + ry * 0.14);
        ctx.stroke();

        // Crisp dark curved upper lash line
        ctx.strokeStyle = '#201410';
        ctx.lineWidth = style.lashThickness;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - sx * rx * 0.98, ey + ry * 0.06);
        ctx.bezierCurveTo(
          ex - sx * rx * 0.55,
          ey - ry * 1.12,
          ex + sx * rx * 0.55,
          ey - ry * 1.12,
          ex + sx * (rx * (style.lashWing ? 1.12 : 1.0)),
          ey - ry * (style.lashWing ? 0.18 : 0.04),
        );
        ctx.stroke();

        // Delicate upper eyelid crease line
        ctx.strokeStyle = 'rgba(128, 72, 52, 0.48)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(ex - sx * rx * 0.78, ey - ry * 0.78);
        ctx.quadraticCurveTo(ex, ey - ry * 1.48, ex + sx * rx * 0.85, ey - ry * 0.72);
        ctx.stroke();

        // Soft sculpted arched eyebrow
        ctx.strokeStyle = style.browColor;
        ctx.lineWidth = style.browThickness;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - sx * rx * 0.96, style.browY + style.browArch * 0.32);
        ctx.quadraticCurveTo(
          ex + sx * rx * 0.08,
          style.browY - style.browArch,
          ex + sx * rx * 1.06,
          style.browY + style.browArch * 0.48,
        );
        ctx.stroke();
      }

      // 5. Reference-Matched Smile & Lips
      const my = style.mouthY;
      const mw = style.mouthHalfW;
      const mc = style.mouthCurve;

      if (style.openToothSmile) {
        // Ayah's broad cheerful joyful smile with clean bright upper teeth!
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx - mw, my - mc * 0.35);
        ctx.quadraticCurveTo(cx, my + mc * 0.22, cx + mw, my - mc * 0.35);
        ctx.quadraticCurveTo(cx, my + mc * 1.45, cx - mw, my - mc * 0.35);
        ctx.closePath();

        // Warm interior mouth + clean bright upper teeth
        ctx.fillStyle = '#8C443D';
        ctx.fill();
        ctx.clip();

        ctx.fillStyle = '#FAF6F0';
        ctx.beginPath();
        ctx.moveTo(cx - mw * 0.9, my - mc * 0.22);
        ctx.quadraticCurveTo(cx, my + mc * 0.12, cx + mw * 0.9, my - mc * 0.22);
        ctx.quadraticCurveTo(cx, my + mc * 0.95, cx - mw * 0.9, my - mc * 0.22);
        ctx.fill();
        ctx.restore();

        // Sculpted upper lip contour
        ctx.strokeStyle = style.lipUpperColor;
        ctx.lineWidth = 4.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - mw, my - mc * 0.34);
        ctx.quadraticCurveTo(cx, my + mc * 0.16, cx + mw, my - mc * 0.34);
        ctx.stroke();

        // Full warm lower lip
        ctx.strokeStyle = style.lipLowerColor;
        ctx.lineWidth = 5.4;
        ctx.beginPath();
        ctx.moveTo(cx - mw * 0.82, my + mc * 0.08);
        ctx.quadraticCurveTo(cx, my + mc * 1.42, cx + mw * 0.82, my + mc * 0.08);
        ctx.stroke();

        // Subtle warm smile dimples on cheeks
        ctx.strokeStyle = 'rgba(132, 76, 48, 0.26)';
        ctx.lineWidth = 2.4;
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(cx + sx * (mw + 10), my - mc * 0.95);
          ctx.quadraticCurveTo(cx + sx * (mw + 15), my - mc * 0.1, cx + sx * (mw + 8), my + mc * 0.45);
          ctx.stroke();
        }
      } else {
        // Gentle Disney-CGI closed curved smile (Aizah & Ibu!)
        // Soft tinted lower lip fullness
        ctx.fillStyle = style.lipLowerColor;
        ctx.beginPath();
        ctx.moveTo(cx - mw * 0.72, my + mc * 0.12);
        ctx.quadraticCurveTo(cx, my + mc * 1.25, cx + mw * 0.72, my + mc * 0.12);
        ctx.quadraticCurveTo(cx, my + mc * 0.45, cx - mw * 0.72, my + mc * 0.12);
        ctx.fill();

        // Soft upper lip Cupid's bow tint
        ctx.fillStyle = style.lipUpperColor;
        ctx.beginPath();
        ctx.moveTo(cx - mw * 0.82, my - mc * 0.1);
        ctx.quadraticCurveTo(cx - mw * 0.25, my - mc * 0.58, cx, my - mc * 0.22);
        ctx.quadraticCurveTo(cx + mw * 0.25, my - mc * 0.58, cx + mw * 0.82, my - mc * 0.1);
        ctx.quadraticCurveTo(cx, my + mc * 0.42, cx - mw * 0.82, my - mc * 0.1);
        ctx.fill();

        // Crisp delicate upturned smile line
        ctx.strokeStyle = 'rgba(132, 64, 58, 0.72)';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - mw, my - mc * 0.26);
        ctx.quadraticCurveTo(cx, my + mc * 0.52, cx + mw, my - mc * 0.26);
        ctx.stroke();

        // Subtle moist shine highlight on center of lower lip
        ctx.fillStyle = 'rgba(255, 240, 236, 0.42)';
        ctx.beginPath();
        ctx.ellipse(cx, my + mc * 0.56, mw * 0.24, 3.0, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft chin shadow right below lower lip
      const underLip = ctx.createRadialGradient(cx, my + mc * 1.35 + 6, 1, cx, my + mc * 1.35 + 6, 20);
      underLip.addColorStop(0, 'rgba(135, 76, 56, 0.2)');
      underLip.addColorStop(1, 'rgba(135, 76, 56, 0)');
      ctx.fillStyle = underLip;
      ctx.beginPath();
      ctx.ellipse(cx, my + mc * 1.35 + 6, 20, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    },
    1,
    1,
    maxAnisotropy,
  );
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Rich natural teak/oak hardwood floor + matching bump map
  const woodFloor = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = mulberry32(101);
      ctx.fillStyle = '#9E6B3E';
      ctx.fillRect(0, 0, w, h);
      const planks = 8;
      const ph = h / planks;
      for (let i = 0; i < planks; i++) {
        const y0 = i * ph;
        const rOff = Math.floor((rand() - 0.5) * 24);
        const gOff = Math.floor((rand() - 0.5) * 18);
        const bOff = Math.floor((rand() - 0.5) * 12);
        const grad = ctx.createLinearGradient(0, y0, w, y0 + ph);
        grad.addColorStop(0, `rgb(${156 + rOff}, ${106 + gOff}, ${64 + bOff})`);
        grad.addColorStop(0.5, `rgb(${168 + rOff}, ${116 + gOff}, ${72 + bOff})`);
        grad.addColorStop(1, `rgb(${148 + rOff}, ${98 + gOff}, ${58 + bOff})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, y0 + 1, w, ph - 2);

        // Realistic flowing wood grain fibers
        for (let g = 0; g < 14; g++) {
          ctx.strokeStyle =
            g % 3 === 0 ? 'rgba(72, 42, 20, 0.22)' : 'rgba(205, 152, 98, 0.14)';
          ctx.lineWidth = 0.8 + rand() * 1.4;
          ctx.beginPath();
          const gy = y0 + 4 + (g / 14) * (ph - 8);
          ctx.moveTo(0, gy);
          ctx.bezierCurveTo(
            w * 0.33,
            gy + (rand() - 0.5) * 7,
            w * 0.66,
            gy + (rand() - 0.5) * 7,
            w,
            gy,
          );
          ctx.stroke();
        }
        // Dark beveled plank seams & staggered end-joints
        ctx.fillStyle = 'rgba(54, 30, 14, 0.55)';
        ctx.fillRect(0, y0, w, 2);
        const jointX = Math.floor(((i * 173 + 60) % (w - 80)) + 40);
        ctx.fillRect(jointX, y0, 2.5, ph);
      }
    },
    4,
    6,
    aniso,
  );

  const woodBump = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#B8B8B8';
      ctx.fillRect(0, 0, w, h);
      const planks = 8;
      const ph = h / planks;
      for (let i = 0; i < planks; i++) {
        const y0 = i * ph;
        ctx.fillStyle = '#303030';
        ctx.fillRect(0, y0, w, 2);
        const jointX = Math.floor(((i * 87 + 30) % (w - 40)) + 20);
        ctx.fillRect(jointX, y0, 2, ph);
        ctx.strokeStyle = 'rgba(95,95,95,0.35)';
        for (let g = 0; g < 6; g++) {
          ctx.beginPath();
          const gy = y0 + 4 + (g / 6) * (ph - 8);
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy + (g % 2 === 0 ? 1.5 : -1.5));
          ctx.stroke();
        }
      }
    },
    4,
    6,
    aniso,
    false,
  );

  // 1b. Pastel Blush-Cream Hardwood Floor for Kamar Aizah
  const aizahRoomFloor = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = mulberry32(115);
      ctx.fillStyle = '#E8C5C8';
      ctx.fillRect(0, 0, w, h);
      const planks = 8;
      const ph = h / planks;
      for (let i = 0; i < planks; i++) {
        const y0 = i * ph;
        const t = Math.floor((rand() - 0.5) * 16);
        const grad = ctx.createLinearGradient(0, y0, w, y0 + ph);
        grad.addColorStop(0, `rgb(${236 + t}, ${202 + t}, ${206 + t})`);
        grad.addColorStop(0.5, `rgb(${244 + t}, ${212 + t}, ${216 + t})`);
        grad.addColorStop(1, `rgb(${228 + t}, ${194 + t}, ${198 + t})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, y0 + 1, w, ph - 2);
        ctx.strokeStyle = 'rgba(176, 128, 134, 0.18)';
        ctx.lineWidth = 1.2;
        for (let g = 0; g < 8; g++) {
          const gy = y0 + 5 + (g / 8) * (ph - 10);
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy + (rand() - 0.5) * 4);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(150, 108, 114, 0.42)';
        ctx.fillRect(0, y0, w, 2);
        const jx = Math.floor(((i * 151 + 50) % (w - 80)) + 40);
        ctx.fillRect(jx, y0, 2, ph);
      }
    },
    3,
    4,
    aniso,
  );

  // 1c. Warm Rich Walnut Parquet Floor for Kamar Ayah & Ibu
  const ortuRoomFloor = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = mulberry32(129);
      ctx.fillStyle = '#7E5438';
      ctx.fillRect(0, 0, w, h);
      const planks = 8;
      const ph = h / planks;
      for (let i = 0; i < planks; i++) {
        const y0 = i * ph;
        const t = Math.floor((rand() - 0.5) * 18);
        const grad = ctx.createLinearGradient(0, y0, w, y0 + ph);
        grad.addColorStop(0, `rgb(${132 + t}, ${90 + t}, ${60 + t})`);
        grad.addColorStop(0.5, `rgb(${146 + t}, ${102 + t}, ${70 + t})`);
        grad.addColorStop(1, `rgb(${120 + t}, ${80 + t}, ${54 + t})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, y0 + 1, w, ph - 2);
        ctx.strokeStyle = 'rgba(58, 34, 18, 0.24)';
        ctx.lineWidth = 1.1;
        for (let g = 0; g < 10; g++) {
          const gy = y0 + 4 + (g / 10) * (ph - 8);
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy + (rand() - 0.5) * 4);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(44, 24, 12, 0.55)';
        ctx.fillRect(0, y0, w, 2);
        const jx = Math.floor(((i * 193 + 70) % (w - 80)) + 40);
        ctx.fillRect(jx, y0, 2, ph);
      }
    },
    3,
    4,
    aniso,
  );

  // 2. Warm Cream & Sage-Terracotta Checkered Ceramic Kitchen Tile (distinctly colored!)
  const kitchenTile = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = mulberry32(202);
      ctx.fillStyle = '#CFC3B2';
      ctx.fillRect(0, 0, w, h);
      const step = w / 4;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const isAccent = (r + c) % 2 === 0;
          const v = Math.floor((rand() - 0.5) * 8);
          ctx.fillStyle = isAccent
            ? `rgb(${245 + v}, ${234 + v}, ${216 + v})`
            : `rgb(${218 + v}, ${178 + v}, ${146 + v})`;
          ctx.fillRect(c * step + 3, r * step + 3, step - 6, step - 6);
          ctx.strokeStyle = isAccent ? 'rgba(180, 152, 122, 0.2)' : 'rgba(155, 112, 82, 0.22)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(c * step + 12, r * step + rand() * step);
          ctx.quadraticCurveTo(
            c * step + step * 0.5,
            r * step + rand() * step,
            (c + 1) * step - 12,
            r * step + rand() * step,
          );
          ctx.stroke();
        }
      }
      ctx.strokeStyle = '#9D8E7B';
      ctx.lineWidth = 4;
      for (let i = 0; i <= 4; i++) {
        const p = i * step;
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, h);
        ctx.moveTo(0, p);
        ctx.lineTo(w, p);
        ctx.stroke();
      }
    },
    3,
    3,
    aniso,
  );

  // 3. Vibrant Coastal Aqua-Blue Ceramic Bathroom Tiles
  const bathroomTile = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#7FB6CE';
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const grad = ctx.createLinearGradient(c * 64, r * 64, (c + 1) * 64, (r + 1) * 64);
          grad.addColorStop(0, (r + c) % 2 === 0 ? '#A4D8EC' : '#8AC7E0');
          grad.addColorStop(1, '#7BBBD6');
          ctx.fillStyle = grad;
          ctx.fillRect(c * 64 + 2, r * 64 + 2, 60, 60);
        }
      }
    },
    3,
    3,
    aniso,
  );

  // 4. Sun-baked Mediterranean clay terracotta roof tiles + deep ridge bump map
  const terracottaRoof = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = mulberry32(303);
      ctx.fillStyle = '#8F3E24';
      ctx.fillRect(0, 0, w, h);
      const cols = 10;
      const rows = 10;
      const cw = w / cols;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cw;
          const y = r * rh;
          const tint = Math.floor((rand() - 0.5) * 28);
          const grad = ctx.createLinearGradient(x, y, x + cw, y + rh);
          grad.addColorStop(0, `rgb(${198 + tint}, ${102 + Math.floor(tint * 0.6)}, ${64 + Math.floor(tint * 0.4)})`);
          grad.addColorStop(0.52, `rgb(${172 + tint}, ${78 + Math.floor(tint * 0.5)}, ${46 + Math.floor(tint * 0.4)})`);
          grad.addColorStop(1, `rgb(${116 + Math.floor(tint * 0.4)}, ${48 + Math.floor(tint * 0.3)}, ${28})`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(x + 1.5, y + 1, cw - 3, rh - 1.5, [5, 5, 14, 14]);
          ctx.fill();
          // Subtle weathering streak
          ctx.fillStyle = 'rgba(42, 22, 12, 0.14)';
          ctx.fillRect(x + 2, y + rh - 5, cw - 4, 4);
        }
      }
    },
    5,
    8,
    aniso,
  );

  const roofBump = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#242424';
      ctx.fillRect(0, 0, w, h);
      const cols = 10;
      const rows = 10;
      const cw = w / cols;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * cw;
          const y = r * rh;
          const grad = ctx.createLinearGradient(x, y, x + cw, y);
          grad.addColorStop(0, '#555555');
          grad.addColorStop(0.45, '#EEEEEE');
          grad.addColorStop(1, '#444444');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.roundRect(x + 1, y + 1, cw - 2, rh - 2, [4, 4, 8, 8]);
          ctx.fill();
        }
      }
    },
    5,
    8,
    aniso,
    false,
  );

  // 5. Photorealistic tropical botanical lawn grass (deep organic greens, soil flecks, zero neon lime!)
  const lawnGrass = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = mulberry32(404);
      ctx.fillStyle = '#4B6E2A';
      ctx.fillRect(0, 0, w, h);
      // Organic sunlit/shaded turf patches
      for (let p = 0; p < 48; p++) {
        const px = rand() * w;
        const py = rand() * h;
        const rad = 28 + rand() * 64;
        const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
        g.addColorStop(0, p % 2 === 0 ? 'rgba(98, 134, 46, 0.34)' : 'rgba(56, 82, 30, 0.32)');
        g.addColorStop(1, 'rgba(75, 110, 42, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
      // 4500 realistic fine micro-blades & rich earth undertones
      for (let i = 0; i < 4500; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const pick = rand();
        if (pick < 0.36) ctx.fillStyle = 'rgba(116, 152, 54, 0.52)';
        else if (pick < 0.72) ctx.fillStyle = 'rgba(62, 92, 32, 0.56)';
        else if (pick < 0.92) ctx.fillStyle = 'rgba(138, 160, 68, 0.42)';
        else ctx.fillStyle = 'rgba(78, 66, 40, 0.32)';
        ctx.fillRect(x, y, 1.8 + rand() * 1.4, 5 + rand() * 7);
      }
    },
    8,
    10,
    aniso,
  );

  const grassBump = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(405);
      ctx.fillStyle = '#6E6E6E';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        const shade = Math.floor(60 + rand() * 160);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(rand() * w, rand() * h, 2, 5);
      }
    },
    8,
    10,
    aniso,
    false,
  );

  // 6. Natural travertine stone paver walkway + stone bump
  const stonePath = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = mulberry32(505);
      ctx.fillStyle = '#8B8175';
      ctx.fillRect(0, 0, w, h);
      const rows = 4;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * rh;
        const split = r % 2 === 0 ? 256 : 184;
        const tiles = [
          [4, y + 4, split - 8, rh - 8],
          [split + 4, y + 4, w - split - 8, rh - 8],
        ];
        for (const [tx, ty, tw, th] of tiles) {
          const shade = Math.floor((rand() - 0.5) * 20);
          ctx.fillStyle = `rgb(${198 + shade}, ${184 + shade}, ${166 + shade})`;
          ctx.beginPath();
          ctx.roundRect(tx, ty, tw, th, 4);
          ctx.fill();
          // Natural mineral speckles
          for (let s = 0; s < 120; s++) {
            const sx = tx + rand() * tw;
            const sy = ty + rand() * th;
            ctx.fillStyle =
              s % 2 === 0 ? 'rgba(110, 98, 84, 0.18)' : 'rgba(242, 234, 222, 0.22)';
            ctx.fillRect(sx, sy, 2 + rand() * 3, 2 + rand() * 2);
          }
        }
      }
    },
    1,
    4,
    aniso,
  );

  const stoneBump = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(506);
      ctx.fillStyle = '#282828';
      ctx.fillRect(0, 0, w, h);
      const rh = h / 4;
      for (let r = 0; r < 4; r++) {
        const y = r * rh;
        const split = r % 2 === 0 ? 128 : 92;
        ctx.fillStyle = '#C8C8C8';
        ctx.fillRect(3, y + 3, split - 6, rh - 6);
        ctx.fillRect(split + 3, y + 3, w - split - 6, rh - 6);
      }
      for (let i = 0; i < 900; i++) {
        const v = Math.floor(140 + rand() * 80);
        ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
    },
    1,
    4,
    aniso,
    false,
  );

  // 7. Realistic warm architectural stucco plaster wall + micro-grain bump
  const stuccoWall = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = mulberry32(606);
      ctx.fillStyle = '#DFC8AE';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        const px = rand() * w;
        const py = rand() * h;
        const rad = 35 + rand() * 75;
        const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(242, 228, 208, 0.22)' : 'rgba(176, 152, 126, 0.18)');
        g.addColorStop(1, 'rgba(223, 200, 174, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
      for (let i = 0; i < 3800; i++) {
        const v = rand() > 0.5 ? 'rgba(255,248,238,0.16)' : 'rgba(130,112,92,0.16)';
        ctx.fillStyle = v;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
    },
    3,
    2,
    aniso,
  );

  const stuccoBump = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(607);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4200; i++) {
        const v = Math.floor(85 + rand() * 110);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
    },
    3,
    2,
    aniso,
    false,
  );

  // 8. GTA-style residential asphalt road with aggregate grain, tire tracks & dashed lane divider
  const asphaltRoad = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = mulberry32(707);
      ctx.fillStyle = '#383A3E';
      ctx.fillRect(0, 0, w, h);
      // Subtle worn tire lanes
      ctx.fillStyle = 'rgba(30, 32, 36, 0.35)';
      ctx.fillRect(0, h * 0.22, w, h * 0.14);
      ctx.fillRect(0, h * 0.64, w, h * 0.14);
      // Mineral aggregate noise
      for (let i = 0; i < 7500; i++) {
        const v = Math.floor(38 + rand() * 52);
        ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
      // Subtle asphalt micro-crack
      ctx.strokeStyle = 'rgba(22, 23, 25, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(40, 120);
      ctx.lineTo(130, 145);
      ctx.lineTo(190, 132);
      ctx.stroke();
      // Sun-weathered warm dashed center lane stripe
      ctx.fillStyle = 'rgba(232, 206, 132, 0.86)';
      ctx.fillRect(42, h * 0.485, 175, 16);
      ctx.fillRect(298, h * 0.485, 175, 16);
      // Faint edge shoulder stripes
      ctx.fillStyle = 'rgba(225, 225, 222, 0.48)';
      ctx.fillRect(0, 18, w, 9);
      ctx.fillRect(0, h - 27, w, 9);
    },
    10,
    1,
    aniso,
  );

  const asphaltBump = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(708);
      ctx.fillStyle = '#787878';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4500; i++) {
        const v = Math.floor(60 + rand() * 145);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
    },
    10,
    1,
    aniso,
    false,
  );

  // 9. Deep organic ridged tree bark + bark bump
  const treeBark = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(808);
      ctx.fillStyle = '#533B2A';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 48; i++) {
        const x = (i / 48) * w;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(34, 22, 14, 0.65)' : 'rgba(104, 78, 56, 0.42)';
        ctx.lineWidth = 2 + rand() * 4;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + (rand() - 0.5) * 14, h * 0.35, x + (rand() - 0.5) * 14, h * 0.7, x, h);
        ctx.stroke();
      }
    },
    2,
    3,
    aniso,
  );

  const treeBarkBump = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(809);
      ctx.fillStyle = '#707070';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 54; i++) {
        const x = (i / 54) * w;
        ctx.strokeStyle = i % 2 === 0 ? '#222222' : '#DCDCDC';
        ctx.lineWidth = 2 + rand() * 3;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (rand() - 0.5) * 8, h);
        ctx.stroke();
      }
    },
    2,
    3,
    aniso,
    false,
  );

  // 10. Fine woven fabric bump, subtle skin micro-bump & rubber tire tread bump
  const fabricBump = createCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#A8A8A8';
      for (let y = 0; y < h; y += 4) {
        for (let x = 0; x < w; x += 4) {
          if ((x + y) % 8 === 0) ctx.fillRect(x, y, 2, 2);
        }
      }
    },
    6,
    6,
    aniso,
    false,
  );

  const skinBump = createCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      const rand = mulberry32(909);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1200; i++) {
        const v = Math.floor(118 + rand() * 20);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rand() * w, rand() * h, 1.5, 1.5);
      }
    },
    3,
    3,
    aniso,
    false,
  );

  const tireBump = createCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#383838';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#D0D0D0';
      for (let y = 0; y < h; y += 12) {
        ctx.fillRect(6, y + 2, 48, 7);
        ctx.fillRect(w - 54, y + 6, 48, 7);
      }
    },
    1,
    3,
    aniso,
    false,
  );

  // 11. Cozy woven living room rug
  const wovenRug = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#DDD0BC';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(136, 114, 88, 0.36)';
      ctx.lineWidth = 2;
      for (let i = 0; i < w; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, h);
        ctx.moveTo(0, i);
        ctx.lineTo(w, i);
        ctx.stroke();
      }
      ctx.strokeStyle = '#BDA382';
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, w - 20, h - 20);
    },
    1,
    1,
    aniso,
  );

  // 12. Ayah navy-cream plaid shirt pattern (matching Ayah_Character_Sheet_Plaid_Outfit.png)
  const ayahPlaid = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#253861';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(232, 218, 194, 0.8)';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(i * 128 + 20, 0, 34, h);
        ctx.fillRect(0, i * 128 + 20, w, 34);
      }
      ctx.fillStyle = 'rgba(72, 96, 142, 0.54)';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(i * 128 + 74, 0, 26, h);
        ctx.fillRect(0, i * 128 + 74, w, 26);
      }
      ctx.fillStyle = 'rgba(182, 134, 86, 0.68)';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(i * 128 + 36, 0, 4, h);
        ctx.fillRect(0, i * 128 + 36, w, 4);
      }
    },
    2,
    2,
    aniso,
  );

  // 13. Ibu baby-blue floral gamis (matching Ibu_Character_Sheet_Baby_Blue_Outfit.png)
  const ibuFloralBlue = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#DCE6F0';
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const cx = c * 64 + (r % 2) * 32 + 16;
          const cy = r * 64 + 24;
          ctx.fillStyle = '#85AACF';
          for (let p = 0; p < 5; p++) {
            const a = (p / 5) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(cx + Math.cos(a) * 8.5, cy + Math.sin(a) * 8.5, 6, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#F5E4BE';
          ctx.beginPath();
          ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    2,
    2,
    aniso,
  );

  // 14. Kucing Oren natural fur tabby stripes
  const catOrangeTabby = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(991);
      ctx.fillStyle = '#E08C3E';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#B85D1D';
      for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.roundRect(0, i * 38 + 6, w, 15, 6);
        ctx.fill();
      }
      for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 180, 0.22)' : 'rgba(128, 62, 16, 0.2)';
        ctx.fillRect(rand() * w, rand() * h, 1.5, 5);
      }
    },
    1,
    1,
    aniso,
  );

  // 15. Rubberized playground safety mat with subtle granule texture & yellow flowers
  const playgroundMat = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rand = mulberry32(995);
      ctx.fillStyle = '#D46A54';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 2400; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,220,200,0.14)' : 'rgba(120,48,34,0.16)';
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
      const drawFlower = (fx: number, fy: number, rad: number) => {
        ctx.fillStyle = '#EBBF45';
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(fx + Math.cos(a) * rad * 0.72, fy + Math.sin(a) * rad * 0.72, rad * 0.56, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(fx, fy, rad * 0.5, 0, Math.PI * 2);
        ctx.fill();
      };
      drawFlower(352, 344, 48);
      drawFlower(164, 380, 28);
      drawFlower(390, 184, 24);
    },
    1,
    1,
    aniso,
  );

  // 16. Soft realistic ambient-occlusion contact shadow disc
  const contactShadow = createCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      const grad = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      grad.addColorStop(0, 'rgba(18, 16, 14, 0.56)');
      grad.addColorStop(0.55, 'rgba(18, 16, 14, 0.24)');
      grad.addColorStop(1, 'rgba(18, 16, 14, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    1,
    1,
    1,
  );

  // 17. Reference-faithful equirectangular character face textures (Aizah, Ayah, Ibu)
  const faceAizah = createCharacterFaceTexture(
    {
      skinBase: '#F4C9B0',
      skinShadow: 'rgba(176, 114, 88, 0.22)',
      skinHighlight: 'rgba(255, 240, 228, 0.32)',
      blushColor: 'rgba(242, 124, 114, ALPHA)',
      blushAlpha: 0.42,
      eyeY: 248,
      eyeOffsetX: 54,
      eyeRx: 32,
      eyeRy: 26,
      irisRadius: 21,
      irisOuter: '#2A150C',
      irisMid: '#62351E',
      irisGlow: '#9A5A32',
      lashThickness: 5.5,
      lashWing: true,
      browY: 204,
      browColor: '#3B2316',
      browThickness: 5.8,
      browArch: 7.5,
      mouthY: 326,
      mouthHalfW: 26,
      mouthCurve: 11,
      lipUpperColor: 'rgba(218, 114, 114, 0.78)',
      lipLowerColor: 'rgba(232, 128, 128, 0.86)',
      noseShadowY: 288,
    },
    aniso,
  );

  const faceAyah = createCharacterFaceTexture(
    {
      skinBase: '#D19369',
      skinShadow: 'rgba(118, 66, 38, 0.25)',
      skinHighlight: 'rgba(235, 186, 146, 0.2)',
      blushColor: 'rgba(196, 102, 74, ALPHA)',
      blushAlpha: 0.16,
      eyeY: 236,
      eyeOffsetX: 50,
      eyeRx: 23,
      eyeRy: 15,
      irisRadius: 13.5,
      irisOuter: '#22130B',
      irisMid: '#4A2B18',
      irisGlow: '#784829',
      lashThickness: 4.0,
      lashWing: false,
      browY: 200,
      browColor: '#1E1714',
      browThickness: 9.2,
      browArch: 8.5,
      mouthY: 318,
      mouthHalfW: 34,
      mouthCurve: 14,
      openToothSmile: true,
      lipUpperColor: '#A96150',
      lipLowerColor: '#B86E5C',
      noseShadowY: 284,
    },
    aniso,
  );

  const faceIbu = createCharacterFaceTexture(
    {
      skinBase: '#EEC2AA',
      skinShadow: 'rgba(166, 104, 80, 0.22)',
      skinHighlight: 'rgba(255, 234, 220, 0.24)',
      blushColor: 'rgba(232, 126, 118, ALPHA)',
      blushAlpha: 0.26,
      eyeY: 240,
      eyeOffsetX: 49,
      eyeRx: 22,
      eyeRy: 14.5,
      irisRadius: 13,
      irisOuter: '#23140D',
      irisMid: '#4B2B1A',
      irisGlow: '#7A492B',
      lashThickness: 4.4,
      lashWing: true,
      browY: 204,
      browColor: '#2E221D',
      browThickness: 5.4,
      browArch: 8.0,
      mouthY: 320,
      mouthHalfW: 27,
      mouthCurve: 10,
      lipUpperColor: 'rgba(208, 114, 108, 0.72)',
      lipLowerColor: 'rgba(218, 124, 116, 0.8)',
      freckles: true,
      noseShadowY: 286,
    },
    aniso,
  );

  // 17b. Silky Disney-CGI procedural hair-strand color & bump maps (warm chestnut for Aizah, soft espresso-black for Ayah/Ibu)
  const createHairColorTex = (baseHex: string, darkRgba: string, lightRgba: string, sheenRgba: string, seed: number) =>
    createCanvasTexture(
      256,
      256,
      (ctx, w, h) => {
        const rand = mulberry32(seed);
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, w, h);
        // Fine parallel hair strands running top-to-bottom (V axis)
        for (let i = 0; i < 420; i++) {
          const x = rand() * w;
          const lw = 0.7 + rand() * 1.9;
          ctx.strokeStyle = i % 3 === 0 ? lightRgba : darkRgba;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.bezierCurveTo(
            x + (rand() - 0.5) * 4,
            h * 0.33,
            x + (rand() - 0.5) * 4,
            h * 0.67,
            x,
            h,
          );
          ctx.stroke();
        }
        // Soft silky anisotropic sheen band across mid-crown
        const sheen = ctx.createLinearGradient(0, 0, 0, h);
        sheen.addColorStop(0.0, 'rgba(0,0,0,0.14)');
        sheen.addColorStop(0.28, sheenRgba);
        sheen.addColorStop(0.42, 'rgba(255,255,255,0)');
        sheen.addColorStop(0.82, 'rgba(0,0,0,0.04)');
        sheen.addColorStop(1.0, 'rgba(0,0,0,0.18)');
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, w, h);
      },
      2,
      1,
      aniso,
      true,
    );

  const hairBrown = createHairColorTex(
    '#4A2B1B',
    'rgba(38, 19, 10, 0.36)',
    'rgba(116, 72, 44, 0.32)',
    'rgba(182, 126, 86, 0.24)',
    701,
  );
  const hairDark = createHairColorTex(
    '#25201E',
    'rgba(14, 11, 10, 0.42)',
    'rgba(78, 66, 60, 0.34)',
    'rgba(138, 122, 114, 0.22)',
    709,
  );
  const hairBump = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rand = mulberry32(719);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 460; i++) {
        const x = rand() * w;
        const v = Math.floor(72 + rand() * 124);
        ctx.strokeStyle = `rgb(${v},${v},${v})`;
        ctx.lineWidth = 0.8 + rand() * 1.6;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (rand() - 0.5) * 3, h);
        ctx.stroke();
      }
    },
    2,
    1,
    aniso,
    false,
  );

  // 18. Animated TV screen canvas texture
  const tvCanvas = document.createElement('canvas');
  tvCanvas.width = 256;
  tvCanvas.height = 144;
  const tvTexture = new THREE.CanvasTexture(tvCanvas);
  tvTexture.colorSpace = THREE.SRGBColorSpace;
  drawTvScreen(tvCanvas, true, 0, 0);
  tvTexture.needsUpdate = true;

  return {
    woodFloor,
    aizahRoomFloor,
    ortuRoomFloor,
    woodBump,
    kitchenTile,
    bathroomTile,
    terracottaRoof,
    roofBump,
    lawnGrass,
    grassBump,
    stonePath,
    stoneBump,
    stuccoWall,
    stuccoBump,
    asphaltRoad,
    asphaltBump,
    treeBark,
    treeBarkBump,
    fabricBump,
    skinBump,
    tireBump,
    wovenRug,
    ayahPlaid,
    ibuFloralBlue,
    catOrangeTabby,
    playgroundMat,
    contactShadow,
    faceAizah,
    faceAyah,
    faceIbu,
    hairBrown,
    hairDark,
    hairBump,
    tvCanvas,
    tvTexture,
    dispose: () => {
      woodFloor.dispose();
      aizahRoomFloor.dispose();
      ortuRoomFloor.dispose();
      woodBump.dispose();
      kitchenTile.dispose();
      bathroomTile.dispose();
      terracottaRoof.dispose();
      roofBump.dispose();
      lawnGrass.dispose();
      grassBump.dispose();
      stonePath.dispose();
      stoneBump.dispose();
      stuccoWall.dispose();
      stuccoBump.dispose();
      asphaltRoad.dispose();
      asphaltBump.dispose();
      treeBark.dispose();
      treeBarkBump.dispose();
      fabricBump.dispose();
      skinBump.dispose();
      tireBump.dispose();
      wovenRug.dispose();
      ayahPlaid.dispose();
      ibuFloralBlue.dispose();
      catOrangeTabby.dispose();
      playgroundMat.dispose();
      contactShadow.dispose();
      faceAizah.dispose();
      faceAyah.dispose();
      faceIbu.dispose();
      hairBrown.dispose();
      hairDark.dispose();
      hairBump.dispose();
      tvTexture.dispose();
    },
  };
}

export function drawTvScreen(
  canvas: HTMLCanvasElement,
  isOn: boolean,
  channel: number,
  elapsedSec: number,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  if (!isOn) {
    ctx.fillStyle = '#15181E';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  const ch = channel % 3;
  if (ch === 0) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#4FA4E8');
    sky.addColorStop(1, '#BCE2FA');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#FFD166';
    ctx.beginPath();
    ctx.arc(46, 36, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6EA632';
    ctx.beginPath();
    ctx.ellipse(80, 145, 110, 52, 0, 0, Math.PI * 2);
    ctx.ellipse(205, 148, 95, 48, 0, 0, Math.PI * 2);
    ctx.fill();
    const bx = 60 + ((elapsedSec * 48) % 136);
    const by = 92 - Math.abs(Math.sin(elapsedSec * 3.5)) * 34;
    ctx.fillStyle = '#FF6B9D';
    ctx.beginPath();
    ctx.arc(bx, by, 13, 0, Math.PI * 2);
    ctx.fill();
  } else if (ch === 1) {
    ctx.fillStyle = '#F5DFC2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#D98829';
    ctx.fillRect(0, 96, w, 48);
    ctx.fillStyle = '#4B5A6B';
    ctx.fillRect(88, 66, 80, 40);
    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < 3; i++) {
      const sy = 56 - ((elapsedSec * 22 + i * 16) % 34);
      ctx.beginPath();
      ctx.arc(106 + i * 22, sy, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#1B2847';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#FFE082';
    ctx.beginPath();
    ctx.arc(198, 42, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1B2847';
    ctx.beginPath();
    ctx.arc(206, 37, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFF9C4';
    for (let i = 0; i < 12; i++) {
      const sx = (i * 37 + 19) % (w - 20) + 10;
      const sy = (i * 23 + 15) % 90 + 10;
      const r = 2 + Math.sin(elapsedSec * 3 + i) * 1.2;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1, r), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
