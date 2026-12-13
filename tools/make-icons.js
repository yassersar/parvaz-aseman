/* Generates app icons and splash images with no external dependencies.
 * Output:
 *   resources/icon.png       1024x1024 (source for @capacitor/assets)
 *   resources/splash.png     2732x2732
 *   www/icons/icon-512.png
 *   www/icons/icon-192.png
 *   www/icons/favicon-64.png
 * Usage: node tools/make-icons.js
 */
'use strict';

var fs = require('fs');
var path = require('path');
var zlib = require('zlib');

var ROOT = path.join(__dirname, '..');

/* ---------------- PNG encoder ---------------- */
var CRC_TABLE = (function () {
  var t = new Uint32Array(256);
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  var c = 0xffffffff;
  for (var i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  var len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  var typeBuf = Buffer.from(type, 'ascii');
  var body = Buffer.concat([typeBuf, data]);
  var crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePNG(width, height, rgba) {
  var ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  var stride = width * 4;
  var raw = Buffer.alloc((stride + 1) * height);
  for (var y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy
      ? rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride)
      : raw.set(rgba.subarray(y * stride, y * stride + stride), y * (stride + 1) + 1);
  }

  var idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

/* ---------------- geometry helpers ---------------- */
function pointInPoly(px, py, poly) {
  var inside = false;
  for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    var xi = poly[i][0], yi = poly[i][1];
    var xj = poly[j][0], yj = poly[j][1];
    var inter = ((yi > py) !== (yj > py)) &&
      (px < (xj - xi) * (py - yi) / (yj - yi + 1e-12) + xi);
    if (inter) inside = !inside;
  }
  return inside;
}

function circle(px, py, cx, cy, r) {
  var dx = px - cx, dy = py - cy;
  return dx * dx + dy * dy <= r * r;
}

function circleSoft(px, py, cx, cy, r, soft) {
  var dx = px - cx, dy = py - cy;
  var d = Math.sqrt(dx * dx + dy * dy);
  return Math.max(0, Math.min(1, (r - d) / soft));
}

function mix(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ];
}

function starPoly(cx, cy, outer, inner, points, rot) {
  var poly = [];
  for (var i = 0; i < points * 2; i++) {
    var r = (i % 2 === 0) ? outer : inner;
    var a = (Math.PI / points) * i + (rot || 0);
    poly.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return poly;
}

function hex(h) {
  return [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16)
  ];
}

/* ---------------- the icon artwork ---------------- */
var SKY_TOP = hex('#2f8fe0');
var SKY_BOTTOM = hex('#bfeaff');
var SUN = hex('#fff5b8');
var CLOUD = hex('#ffffff');
var PLANE_LIGHT = hex('#ff8b8b');
var PLANE = hex('#ef4d4d');
var PLANE_DARK = hex('#cf3838');
var STAR = hex('#ffd23f');
var STAR_EDGE = hex('#e0a400');

var PLANE_BODY = [
  [0.245, 0.500], [0.320, 0.462], [0.640, 0.452], [0.735, 0.478],
  [0.760, 0.500], [0.735, 0.522], [0.640, 0.548], [0.320, 0.538]
];
var PLANE_WING = [[0.400, 0.516], [0.470, 0.640], [0.625, 0.530]];
var PLANE_TOPWING = [[0.395, 0.478], [0.330, 0.360], [0.600, 0.452]];
var PLANE_TAIL = [[0.300, 0.470], [0.245, 0.352], [0.352, 0.452]];
var STAR_POLY = starPoly(0.755, 0.300, 0.072, 0.031, 5, -Math.PI / 2);

function sample(u, v) {
  var out = [0, 0, 0, 0];

  function over(rgb, a) {
    if (a <= 0) return;
    var na = a + out[3] * (1 - a);
    out[0] = (rgb[0] * a + out[0] * out[3] * (1 - a)) / (na || 1);
    out[1] = (rgb[1] * a + out[1] * out[3] * (1 - a)) / (na || 1);
    out[2] = (rgb[2] * a + out[2] * out[3] * (1 - a)) / (na || 1);
    out[3] = na;
  }

  // sky
  var t = Math.pow(v, 1.15);
  over(mix(SKY_TOP, SKY_BOTTOM, t), 1);

  // sun glow
  var g = circleSoft(u, v, 0.805, 0.165, 0.30, 0.30);
  if (g > 0) over(SUN, g * 0.65);
  if (circle(u, v, 0.805, 0.165, 0.088)) over(hex('#fffbe0'), 1);

  // clouds
  var clouds = [
    [0.20, 0.255, 0.055], [0.255, 0.235, 0.070], [0.310, 0.262, 0.052],
    [0.70, 0.640, 0.050], [0.750, 0.615, 0.068], [0.805, 0.645, 0.048],
    [0.16, 0.760, 0.046], [0.205, 0.742, 0.058]
  ];
  for (var i = 0; i < clouds.length; i++) {
    var c = clouds[i];
    var a = circleSoft(u, v, c[0], c[1], c[2], 0.012);
    if (a > 0) over(CLOUD, a * 0.80);
  }

  // star
  if (pointInPoly(u, v, STAR_POLY)) over(STAR, 1);
  var starEdge = starPoly(0.755, 0.300, 0.072, 0.031, 5, -Math.PI / 2);
  if (pointInPoly(u, v, starEdge) === false && pointInPoly(u, v, STAR_POLY) === false) {
    // soft glow around star
    var sd = Math.hypot(u - 0.755, v - 0.300);
    if (sd < 0.105) over(STAR, (1 - sd / 0.105) * 0.20);
  }

  // plane shadow
  var shadowA = 0;
  var dx = (u - 0.50) / 0.20, dy = (v - 0.615) / 0.045;
  var dist = dx * dx + dy * dy;
  if (dist < 1) shadowA = (1 - dist) * 0.18;
  if (shadowA > 0) over(hex('#123c5c'), shadowA);

  // plane parts
  if (pointInPoly(u, v, PLANE_TOPWING)) over(PLANE_DARK, 1);
  if (pointInPoly(u, v, PLANE_TAIL)) over(PLANE, 1);
  if (pointInPoly(u, v, PLANE_WING)) over(PLANE_DARK, 1);
  if (pointInPoly(u, v, PLANE_BODY)) {
    var bodyT = Math.max(0, Math.min(1, (v - 0.452) / 0.096));
    over(mix(PLANE_LIGHT, PLANE, bodyT), 1);
  }
  // cockpit
  if (circle(u, v, 0.655, 0.487, 0.030)) over(hex('#bfe9ff'), 1);
  if (circle(u, v, 0.664, 0.480, 0.014)) over(hex('#ffffff'), 0.9);
  // white stripe
  var sx = (u - 0.470) / 0.085, sy = (v - 0.497) / 0.011;
  if (sx * sx + sy * sy <= 1) over(hex('#ffffff'), 0.9);
  // propeller
  var px = Math.abs(u - 0.766);
  if (px < 0.007 && Math.abs(v - 0.500) < 0.050) over(hex('#4b4b57'), 0.9);
  var sp = Math.abs(v - 0.500);
  if (px > 0.004 && px < 0.016 && sp < 0.058) over(hex('#ffffff'), 0.35);

  return out;
}

function render(size) {
  var rgba = Buffer.alloc(size * size * 4);
  for (var y = 0; y < size; y++) {
    for (var x = 0; x < size; x++) {
      var u = (x + 0.5) / size;
      var v = (y + 0.5) / size;
      var c = sample(u, v);
      var o = (y * size + x) * 4;
      rgba[o] = Math.max(0, Math.min(255, Math.round(c[0])));
      rgba[o + 1] = Math.max(0, Math.min(255, Math.round(c[1])));
      rgba[o + 2] = Math.max(0, Math.min(255, Math.round(c[2])));
      rgba[o + 3] = Math.max(0, Math.min(255, Math.round(c[3] * 255)));
    }
  }
  return rgba;
}

function downscale(src, srcSize, dstSize) {
  if (srcSize === dstSize) return src;
  var out = Buffer.alloc(dstSize * dstSize * 4);
  var ratio = srcSize / dstSize;
  for (var y = 0; y < dstSize; y++) {
    for (var x = 0; x < dstSize; x++) {
      var r = 0, g = 0, b = 0, a = 0, n = 0;
      var steps = Math.max(1, Math.min(4, Math.floor(ratio)));
      for (var sy = 0; sy < steps; sy++) {
        for (var sx = 0; sx < steps; sx++) {
          var px = Math.min(srcSize - 1, Math.floor(x * ratio + (sx + 0.5) * ratio / steps));
          var py = Math.min(srcSize - 1, Math.floor(y * ratio + (sy + 0.5) * ratio / steps));
          var o = (py * srcSize + px) * 4;
          r += src[o]; g += src[o + 1]; b += src[o + 2]; a += src[o + 3];
          n++;
        }
      }
      var oo = (y * dstSize + x) * 4;
      out[oo] = Math.round(r / n);
      out[oo + 1] = Math.round(g / n);
      out[oo + 2] = Math.round(b / n);
      out[oo + 3] = Math.round(a / n);
    }
  }
  return out;
}

function splash(base, baseSize, size) {
  var out = Buffer.alloc(size * size * 4);
  var bg = hex('#8ed2f7');
  for (var y = 0; y < size; y++) {
    for (var x = 0; x < size; x++) {
      var t = y / size;
      var c = mix(hex('#4aa8ea'), hex('#d6f0ff'), Math.pow(t, 1.2));
      var o = (y * size + x) * 4;
      out[o] = Math.round(c[0]);
      out[o + 1] = Math.round(c[1]);
      out[o + 2] = Math.round(c[2]);
      out[o + 3] = 255;
    }
  }
  var scale = 0.46;
  var logoSize = Math.round(size * scale);
  var off = Math.round((size - logoSize) / 2);
  for (var ly = 0; ly < logoSize; ly++) {
    for (var lx = 0; lx < logoSize; lx++) {
      var sx = Math.min(baseSize - 1, Math.floor(lx * baseSize / logoSize));
      var sy = Math.min(baseSize - 1, Math.floor(ly * baseSize / logoSize));
      var so = (sy * baseSize + sx) * 4;
      var a = base[so + 3] / 255;
      if (a <= 0) continue;
      var to = ((ly + off) * size + (lx + off)) * 4;
      out[to] = Math.round(base[so] * a + out[to] * (1 - a));
      out[to + 1] = Math.round(base[so + 1] * a + out[to + 1] * (1 - a));
      out[to + 2] = Math.round(base[so + 2] * a + out[to + 2] * (1 - a));
      out[to + 3] = 255;
    }
  }
  return out;
}

/* ---------------- write files ---------------- */
function write(file, size, buf) {
  var full = path.join(ROOT, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, encodePNG(size, size, buf));
  console.log('wrote ' + file + ' (' + size + 'x' + size + ')');
}

console.log('rendering 1024x1024 artwork...');
var base = render(1024);

write('resources/icon.png', 1024, base);
write('www/icons/icon-512.png', 512, downscale(base, 1024, 512));
write('www/icons/icon-192.png', 192, downscale(base, 1024, 192));
write('www/icons/favicon-64.png', 64, downscale(base, 1024, 64));

console.log('rendering splash...');
write('resources/splash.png', 2732, splash(base, 1024, 2732));
console.log('done.');
