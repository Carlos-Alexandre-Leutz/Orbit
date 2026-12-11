import { deflateSync } from 'node:zlib';

type Rgb = [number, number, number];

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (const byte of data) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** An 8-bit RGB PNG whose pixels come from `pixel`. The Sub filter keeps smooth gradients a few kilobytes. */
function png(
  width: number,
  height: number,
  pixel: (x: number, y: number) => Rgb,
): Buffer {
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (stride + 1);
    raw[row] = 1;
    const previous = [0, 0, 0];
    for (let x = 0; x < width; x++) {
      const rgb = pixel(x, y);
      for (let c = 0; c < 3; c++) {
        const value = Math.round(Math.min(255, Math.max(0, rgb[c])));
        raw[row + 1 + x * 3 + c] = (value - previous[c] + 256) & 0xff;
        previous[c] = value;
      }
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** The picture of a product: a soft gradient of the category's color with a lighter disc in the middle. */
export function productImage(top: Rgb, bottom: Rgb): Buffer {
  const [w, h] = [480, 360];
  const light: Rgb = [255, 255, 255];
  return png(w, h, (x, y) => {
    const base = mix(top, bottom, y / h);
    const distance = Math.hypot(x - w / 2, y - h / 2);
    const edge = Math.min(1, Math.max(0, (118 - distance) / 3));
    return mix(base, light, edge * 0.55);
  });
}

/** The banner of the storefront: a wide diagonal gradient with two large soft circles. */
export function bannerImage(from: Rgb, to: Rgb): Buffer {
  const [w, h] = [1600, 420];
  const light: Rgb = [255, 255, 255];
  return png(w, h, (x, y) => {
    const base = mix(from, to, (x / w + y / h) / 2);
    const a = Math.min(
      1,
      Math.max(0, (190 - Math.hypot(x - 1250, y - 120)) / 3),
    );
    const b = Math.min(
      1,
      Math.max(0, (120 - Math.hypot(x - 1420, y - 330)) / 3),
    );
    return mix(base, light, Math.max(a * 0.22, b * 0.3));
  });
}

/** The logo: a square with a disc of the store's color. */
export function logoImage(color: Rgb): Buffer {
  const size = 160;
  const light: Rgb = [255, 255, 255];
  return png(size, size, (x, y) => {
    const d = Math.hypot(x - size / 2, y - size / 2);
    const disc = Math.min(1, Math.max(0, (60 - d) / 2));
    const ring = Math.min(1, Math.max(0, (32 - d) / 2));
    return mix(mix(light, color, disc), light, ring * 0.9);
  });
}

/** The colors of a category: [top, bottom] of the gradient behind its products. */
export const CATEGORY_COLORS: Record<string, [Rgb, Rgb]> = {
  kitchen: [
    [251, 191, 119],
    [217, 119, 87],
  ],
  desk: [
    [147, 197, 253],
    [79, 70, 229],
  ],
  home: [
    [167, 243, 208],
    [16, 140, 110],
  ],
};

export const STORE_COLOR: Rgb = [79, 70, 229];
export const BANNER_COLORS: [Rgb, Rgb] = [
  [79, 70, 229],
  [236, 72, 153],
];

export interface DemoPictures {
  logo: Buffer;
  banner: Buffer;
  /** One picture per category slug. */
  products: Record<string, Buffer>;
}

let drawn: DemoPictures | undefined;

/** The pictures every demo store uses. They never change, so they are drawn once per process. */
export function demoPictures(): DemoPictures {
  drawn ??= {
    logo: logoImage(STORE_COLOR),
    banner: bannerImage(...BANNER_COLORS),
    products: Object.fromEntries(
      Object.entries(CATEGORY_COLORS).map(([category, [top, bottom]]) => [
        category,
        productImage(top, bottom),
      ]),
    ),
  };
  return drawn;
}
