/** Which items are drawn as stickers, and how big and tilted they are (pure). */
import { tilt } from '../theme';
import type { Size } from './fit';
import type { ViewTransform } from './pick';

/** The most stickers drawn at once; with more items on screen they are drawn as dots */
export const STICKER_LIMIT = 60;
/** Edge of a sticker on screen at 1:1, in points (the border included) */
export const STICKER_SIZE = 38;
/** Touch radius of a hub's tag at 1:1, in points */
export const HUB_TAG_RADIUS = 22;
/** A hub's tag counts as on screen when its centre is within this distance of the screen */
const HUB_TAG_REACH = 60;

/**
 * Stickers and tags shrink with the zoom below 1:1 so that the layout's spacing keeps them apart; they never grow.
 * It runs on the UI thread, in the style of a sticker.
 */
export function stickerScale(zoom: number): number {
  'worklet';
  return Math.min(1, zoom);
}

/** The edge of a sticker on screen at `zoom` */
export const stickerSize = (zoom: number): number => STICKER_SIZE * stickerScale(zoom);

/** A tilt in [-5, 5] degrees that is always the same for the same id */
export function stickerTilt(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const unit = ((h >>> 0) % 10001) / 10000;
  return (unit * 2 - 1) * tilt.graphStickerMax;
}

type Point = { id: string; x: number; y: number };

/** The ids of the points whose centre is on screen, or within `reach` points of it, in id order. */
export function onScreen(points: Point[], view: ViewTransform, size: Size, reach: number): string[] {
  return points
    .filter((p) => {
      const x = p.x * view.scale + view.x;
      const y = p.y * view.scale + view.y;
      return x >= -reach && x <= size.width + reach && y >= -reach && y <= size.height + reach;
    })
    .map((p) => p.id)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * The items to draw as stickers: those on the screen (a sticker that is partly in still counts). When more than
 * `limit` are on screen the answer is none, and they are all drawn as dots.
 */
export function pickStickers(items: Point[], view: ViewTransform, size: Size, limit: number = STICKER_LIMIT): string[] {
  const ids = onScreen(items, view, size, stickerSize(view.scale) / 2);
  return ids.length > limit ? [] : ids;
}

/** The hubs to draw as tags: those on the screen. Only asked for when stickers are drawn. */
export function pickHubTags(hubs: Point[], view: ViewTransform, size: Size, limit: number = STICKER_LIMIT): string[] {
  const ids = onScreen(hubs, view, size, HUB_TAG_REACH);
  return ids.length > limit ? [] : ids;
}
