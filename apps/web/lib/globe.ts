import rows from "./land.json";

// Coastline crossings in degrees, sampled from Natural Earth at the midpoint
// of each degree of latitude. Even/odd pairs enclose land.
const rad = Math.PI / 180;
const tau = Math.PI * 2;
const radius = 218;
const tilt = 19 * rad;
const sinTilt = Math.sin(tilt);
const cosTilt = Math.cos(tilt);

function point(lon: number, lat: number) {
  const ring = Math.cos(lat * rad);
  return { x: ring * Math.sin(lon * rad), y: Math.sin(lat * rad), z: ring * Math.cos(lon * rad) };
}

function surface() {
  const dots = [];
  let seed = 41;
  function noise() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (const [index, crossings] of rows.entries()) {
    const lat = index - 89.5;
    const count = Math.round(360 * Math.cos(lat * rad));
    let edge = 0;
    for (let i = 0; i < count; i++) {
      const lon = -180 + (360 * i) / count;
      while (crossings[edge] <= lon) edge++;
      const land = edge % 2 === 1;
      if (!land && noise() < 0.62) continue;
      dots.push({ ...point(lon, lat), land, shade: noise(), scatter: noise() - 0.5 });
    }
  }
  return dots;
}

// The route lights illustrate a data network. They are independent of feed activity.
const cities = [
  [-122, 38],
  [-74, 41],
  [-87, 42],
  [-99, 19],
  [-46, -23],
  [-74, 5],
  [-0.1, 51],
  [13, 52],
  [-9, 39],
  [31, 30],
  [28, -26],
  [3, 6],
  [55, 25],
  [73, 19],
  [103, 1],
  [139, 36],
  [151, -34],
  [121, 31],
].map(([lon, lat]) => point(lon, lat));

const links = [
  [0, 1],
  [0, 3],
  [1, 6],
  [1, 4],
  [2, 8],
  [3, 5],
  [4, 8],
  [4, 10],
  [6, 7],
  [6, 12],
  [7, 9],
  [9, 11],
  [10, 12],
  [11, 8],
  [7, 15],
  [12, 13],
  [12, 14],
  [13, 17],
  [14, 16],
  [15, 16],
  [15, 0],
  [17, 15],
  [16, 0],
];

export function createGlobe(context: CanvasRenderingContext2D) {
  const dots = surface();
  const c = context;
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, 18);
  glow.addColorStop(0, "#ffdcc2");
  glow.addColorStop(0.13, "#ff7a2a");
  glow.addColorStop(0.36, "#ff5b0066");
  glow.addColorStop(1, "#ff510000");

  function beacon(x: number, y: number, size: number) {
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.fillStyle = glow;
    c.fillRect(-18, -18, 36, 36);
    c.fillStyle = "#ffefdc";
    c.beginPath();
    c.arc(0, 0, 2.2, 0, tau);
    c.fill();
    c.restore();
  }

  return function draw(seconds: number, assembly: number) {
    const angle = rad * (37 + 28 * Math.sin(seconds * 0.095));
    const sin = Math.sin(angle),
      cos = Math.cos(angle);
    c.setTransform(
      c.canvas.width / 640,
      0,
      0,
      c.canvas.height / 540,
      c.canvas.width / 2,
      c.canvas.height / 2,
    );
    c.clearRect(-320, -270, 640, 540);
    c.rotate(-0.15);
    const shade = c.createRadialGradient(-30, 25, 30, 0, 0, radius + 34);
    shade.addColorStop(0, "#0b0b0b");
    shade.addColorStop(0.78, "#17100c");
    shade.addColorStop(0.878, "#361909");
    shade.addColorStop(0.885, "#ff6d2290");
    shade.addColorStop(0.892, "#ff5a0026");
    shade.addColorStop(1, "#ff5a0000");
    c.fillStyle = shade;
    c.fillRect(-260, -260, 520, 520);

    // Faint graticule below the raster.
    c.strokeStyle = "#ff8c4c30";
    c.lineWidth = 0.65;
    c.beginPath();
    for (let i = -75; i <= 75; i += 15) {
      const y = Math.sin(i * rad);
      const width = Math.cos(i * rad);
      const boundary = Math.acos(Math.max(-1, Math.min(1, (-y * sinTilt) / (width * cosTilt))));
      const row = -y * cosTilt * radius;
      c.moveTo(
        width * radius * Math.sin(boundary),
        row + width * radius * sinTilt * Math.cos(boundary),
      );
      c.ellipse(
        0,
        row,
        width * radius,
        width * radius * sinTilt,
        0,
        Math.PI / 2 - boundary,
        Math.PI / 2 + boundary,
      );
    }
    for (let i = 0; i < 180; i += 15) {
      const a = i * rad + angle;
      const start = -Math.atan2(Math.cos(a) * cosTilt, sinTilt);
      for (let k = 0; k <= 64; k++) {
        const b = start + (Math.PI * k) / 64;
        const x = Math.sin(a) * Math.cos(b) * radius;
        const y = (Math.cos(a) * Math.cos(b) * sinTilt - Math.sin(b) * cosTilt) * radius;
        if (k === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    c.stroke();

    // Reuse precomputed unit vectors. Only a rotation and a depth test per dot.
    c.fillStyle = "#ff772c";
    for (const dot of dots) {
      const z = dot.z * cos - dot.x * sin;
      const depth = z * cosTilt + dot.y * sinTilt;
      if (depth <= 0) continue;
      const dx = (dot.x * cos + dot.z * sin) * radius;
      const dy = (z * sinTilt - dot.y * cosTilt) * radius;
      const spread = assembly * dot.scatter;
      const size = dot.land ? 1.15 + dot.shade * 1.35 : 0.85;
      c.globalAlpha = dot.land
        ? (0.53 + 0.47 * dot.shade) * Math.min(1, 0.28 + depth * 2)
        : 0.25 + 0.25 * dot.shade;
      c.fillRect(dx + spread * 200 - size / 2, dy + spread * 30, size, size);
    }
    c.globalAlpha = 1;

    const nodes = cities.map((p) => {
      const z = p.z * cos - p.x * sin;
      return {
        x: (p.x * cos + p.z * sin) * radius,
        y: (z * sinTilt - p.y * cosTilt) * radius,
        depth: z * cosTilt + p.y * sinTilt,
      };
    });
    links.forEach(([a, b], i) => {
      const from = nodes[a],
        to = nodes[b];
      if (Math.min(from.depth, to.depth) < -0.3) return;
      const height = Math.hypot(from.x - to.x, from.y - to.y) * 0.32;
      const x = (from.x + to.x) * 0.61;
      const y = (from.y + to.y) * 0.55 - height;
      const t = (i * 0.413 + seconds / (2 + (i % 3))) % 1;
      const ix = (1 - t) ** 2 * from.x + 2 * (1 - t) * t * x + t * t * to.x;
      const iy = (1 - t) ** 2 * from.y + 2 * (1 - t) * t * y + t * t * to.y;
      c.globalAlpha = Math.min(1, (Math.min(from.depth, to.depth) + 0.3) * 2.5);
      const line = c.createLinearGradient(from.x, from.y, to.x, to.y);
      line.addColorStop(0, "#ff6c2285");
      line.addColorStop(t, "#ffaf70");
      line.addColorStop(1, "#ff6c2277");
      c.strokeStyle = line;
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(from.x, from.y);
      c.quadraticCurveTo(x, y, to.x, to.y);
      c.stroke();
      beacon(ix, iy, 0.5);
    });
    nodes.forEach(({ x, y, depth }, i) => {
      if (depth < 0) return;
      const pulse = (i * 0.47 + seconds * 0.48) % 1;
      c.globalAlpha = Math.min(1, depth * 8);
      beacon(x, y, 1.15);
      c.globalAlpha *= (1 - pulse) * 0.85;
      c.strokeStyle = "#ff995c";
      c.beginPath();
      c.arc(x, y, 3 + pulse * 13, 0, tau);
      c.stroke();
    });
    c.globalAlpha = 1;
  };
}
