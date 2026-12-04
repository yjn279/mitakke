/** Which items are drawn as stickers and which hubs as tags, and how big and tilted they are (pure). */
import { tilt } from '../theme';
import type { Size } from './fit';
import { overlaps, type Box } from './labels';
import type { ViewTransform } from './pick';

/** The most stickers drawn at once, a drawing budget: more candidates than this are not dropped but chosen from */
export const STICKER_BUDGET = 80;
/** The most tags drawn at once. The required ones (platforms) come on top of it. */
export const TAG_BUDGET = 16;
/** Edge of a sticker on screen at full size, in points (the border included) */
export const STICKER_SIZE = 38;
/** The smallest edge of a sticker on screen, in points */
export const STICKER_MIN_SIZE = 22;
/** Space left between tags that were moved apart, in points */
const TAG_GAP = 2;
/** Touch radius of a hub's tag at full size, in points */
export const HUB_TAG_RADIUS = 22;

/** A tilted sticker is wider than its edge: the extent of a square turned by the largest tilt */
const TILTED = Math.cos((tilt.graphStickerMax * Math.PI) / 180) + Math.sin((tilt.graphStickerMax * Math.PI) / 180);

/**
 * How much stickers and tags are scaled on screen: with the zoom, but never below the smallest size that reads and
 * never above full size. It runs on the UI thread, in the style of a sticker.
 */
export function stickerScale(zoom: number): number {
  'worklet';
  return Math.min(1, Math.max(STICKER_MIN_SIZE / STICKER_SIZE, zoom));
}

/** The edge of a sticker on screen at `zoom` */
export const stickerSize = (zoom: number): number => STICKER_SIZE * stickerScale(zoom);

function hashOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A tilt in [-5, 5] degrees that is always the same for the same id */
export function stickerTilt(id: string): number {
  const unit = (hashOf(id) % 10001) / 10000;
  return (unit * 2 - 1) * tilt.graphStickerMax;
}

type Point = { id: string; x: number; y: number };

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The box a sticker takes on screen, including its tilt */
export function stickerBox(point: Point, view: ViewTransform): Box {
  const edge = stickerSize(view.scale) * TILTED;
  return { left: point.x * view.scale + view.x - edge / 2, top: point.y * view.scale + view.y - edge / 2, width: edge, height: edge };
}

/**
 * The items to draw as stickers: on screen (a sticker that is partly in still counts), in a fixed order that does not
 * depend on the view, each taken when it overlaps no sticker already taken and nothing in `avoid`, until `budget`
 * is reached. Zooming in spreads the items apart, so more of them fit. The answer is in id order.
 */
export function pickStickers(items: Point[], view: ViewTransform, size: Size, budget: number = STICKER_BUDGET, avoid: Box[] = []): string[] {
  const reach = (stickerSize(view.scale) * TILTED) / 2;
  const candidates = items
    .filter((p) => {
      const x = p.x * view.scale + view.x;
      const y = p.y * view.scale + view.y;
      return x >= -reach && x <= size.width + reach && y >= -reach && y <= size.height + reach;
    })
    .map((p) => ({ p, order: hashOf(p.id) }))
    .sort((a, b) => a.order - b.order || compare(a.p.id, b.p.id));
  // Boxes are kept in a grid of cells so that a candidate meets only the boxes near it, not every tag and label
  const CELL = 64;
  const cells = new Map<number, Box[]>();
  const each = (box: Box, visit: (key: number) => boolean): boolean => {
    const x1 = Math.floor((box.left + box.width) / CELL);
    const y1 = Math.floor((box.top + box.height) / CELL);
    for (let cx = Math.floor(box.left / CELL); cx <= x1; cx++) for (let cy = Math.floor(box.top / CELL); cy <= y1; cy++) if (visit(cx * 100003 + cy)) return true;
    return false;
  };
  const add = (box: Box) =>
    each(box, (key) => {
      const list = cells.get(key);
      if (list) list.push(box);
      else cells.set(key, [box]);
      return false;
    });
  const blocked = (box: Box) => each(box, (key) => cells.get(key)?.some((other) => overlaps(box, other, 0)) ?? false);
  for (const box of avoid) add(box);
  const taken: string[] = [];
  for (const { p } of candidates) {
    if (taken.length >= budget) break;
    const box = stickerBox(p, view);
    if (blocked(box)) continue;
    add(box);
    taken.push(p.id);
  }
  return taken.sort(compare);
}

export type TagPoint = Point & {
  /** The size of the tag at full size */
  width: number;
  height: number;
  /** Always taken (platform hubs) */
  required: boolean;
  /** Larger is taken first among the optional ones */
  priority: number;
};

/** `shift` is how far down, in points on screen, the tag was moved off its hub so that it does not cover another tag */
export type TagPlacement = Box & { id: string; shift: number };

/** The size of a hub's tag at full size, estimated from its text: a platform tag is a larger filled pill */
export function tagSize(text: string, byPlatform: boolean): { width: number; height: number } {
  const font = byPlatform ? 17 : 13.5;
  let em = 0;
  for (const char of text) em += (char.codePointAt(0) ?? 0) > 0x2e7f ? 1 : 0.6;
  return byPlatform
    ? { width: 40 + em * font, height: font + 18 }
    : { width: Math.min(170, 36 + em * font), height: font + 14 };
}

/**
 * The hubs to draw as tags, with their boxes: every required hub on screen, then the others by priority while each
 * fits wholly on screen without overlapping a tag already taken, up to `budget`.
 */
export function pickHubTags(hubs: TagPoint[], view: ViewTransform, size: Size, budget: number = TAG_BUDGET): TagPlacement[] {
  const scale = stickerScale(view.scale);
  const placed = hubs
    .map((hub) => {
      const width = hub.width * scale;
      const height = hub.height * scale;
      return { hub, box: { id: hub.id, shift: 0, left: hub.x * view.scale + view.x - width / 2, top: hub.y * view.scale + view.y - height / 2, width, height } };
    })
    .filter(({ hub, box }) =>
      hub.required
        ? box.left + box.width > 0 && box.left < size.width && box.top + box.height > 0 && box.top < size.height
        : box.left >= 0 && box.left + box.width <= size.width && box.top >= 0 && box.top + box.height <= size.height,
    )
    .sort((a, b) => Number(b.hub.required) - Number(a.hub.required) || b.hub.priority - a.hub.priority || compare(a.hub.id, b.hub.id));
  const taken: TagPlacement[] = [];
  let optional = 0;
  for (const { hub, box } of placed) {
    if (!hub.required) {
      if (optional >= budget || taken.some((t) => overlaps(box, t, 0))) continue;
      optional++;
    } else {
      // A required tag is never dropped: when it covers another tag it moves down below it
      const home = box.top;
      for (let tries = 0; tries < taken.length; tries++) {
        const covered = taken.find((t) => overlaps(box, t, 0));
        if (!covered) break;
        box.top = covered.top + covered.height + TAG_GAP;
      }
      box.shift = box.top - home;
    }
    taken.push(box);
  }
  return taken;
}
