import { ImageFormat, Skia } from '@shopify/react-native-skia';
import { Directory, File, Paths } from 'expo-file-system';

/** 48 pictures drawn in the app: 0-15 landscape, 16-31 portrait, 32-47 square. The DB item refers to them by `thumbName`. */
export const THUMB_COUNT = 48;
const SIZES = { landscape: [960, 540], portrait: [540, 960], square: [720, 720] } as const;
const SHAPES_PER_PICTURE = 420;

export const thumbName = (index: number) => `lab-${index}.jpg`;

const directory = () => new Directory(Paths.document, 'thumbnails');

/** Deterministic random numbers, so that every picture is the same on every run */
function random(seed: number): () => number {
  let state = seed * 2654435761 + 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function hsl(h: number, s: number, l: number): number[] {
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [channel(0), channel(8), channel(4)];
}

function draw(index: number): Uint8Array {
  const [width, height] = SIZES[index < 16 ? 'landscape' : index < 32 ? 'portrait' : 'square'];
  const next = random(index + 1);
  const surface = Skia.Surface.MakeOffscreen(width, height);
  if (!surface) throw new Error('Skia could not make an offscreen surface');
  const canvas = surface.getCanvas();
  const hue = next() * 360;
  const color = (h: number, s: number, l: number, alpha = 1) => {
    const [r, g, b] = hsl(((h % 360) + 360) % 360, s, l);
    return Skia.Color(Float32Array.of(r, g, b, alpha));
  };
  const paint = Skia.Paint();
  paint.setShader(Skia.Shader.MakeLinearGradient({ x: 0, y: 0 }, { x: width, y: height }, [color(hue, 0.7, 0.7), color(hue + 60, 0.7, 0.45)], null, 0));
  canvas.drawPaint(paint);
  const shape = Skia.Paint();
  for (let i = 0; i < SHAPES_PER_PICTURE; i++) {
    shape.setColor(color(hue + next() * 140 - 20, 0.4 + next() * 0.5, 0.25 + next() * 0.55, 0.25 + next() * 0.6));
    const x = next() * width;
    const y = next() * height;
    const size = 8 + next() * (Math.min(width, height) / 5);
    if (next() < 0.5) canvas.drawCircle(x, y, size / 2, shape);
    else canvas.drawRect(Skia.XYWHRect(x, y, size, size * (0.4 + next())), shape);
  }
  surface.flush();
  const bytes = surface.makeImageSnapshot().encodeToBytes(ImageFormat.JPEG, 80);
  if (bytes.length === 0) throw new Error(`Skia could not encode picture ${index}`);
  return bytes;
}

/** Draws the 48 pictures into `Documents/thumbnails/` (not bundled as assets). */
export function writeThumbnails(): void {
  directory().create({ idempotent: true, intermediates: true });
  for (let i = 0; i < THUMB_COUNT; i++) new File(directory(), thumbName(i)).write(draw(i));
}

/** Removes the pictures the lab wrote and nothing else. */
export function removeThumbnails(): void {
  for (let i = 0; i < THUMB_COUNT; i++) {
    const file = new File(directory(), thumbName(i));
    if (file.exists) file.delete();
  }
}
