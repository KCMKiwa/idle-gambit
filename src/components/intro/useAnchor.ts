"use client";

// Where the tutorial's anchor element is on screen, kept in sync with the page: a small external
// store over the DOM read through `useSyncExternalStore` (no setState in effects). It wakes on
// resize, scroll, DOM changes (an anchor appears or goes), the anchor's own size, and a light
// interval for anything that moves without telling (layout shifts, animations).
import { useCallback, useState, useSyncExternalStore } from "react";
import { anchorSelector, TUTORIAL_ANCHOR, type TutorialAnchor } from "./anchors";

export interface AnchorRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface AnchorSnapshot {
  /** The first anchor of the list that is on screen, or null. */
  anchor: TutorialAnchor | null;
  rect: AnchorRect | null;
  /** A piece is selected on the training board (the board anchor holds a selected square). */
  boardSelected: boolean;
  /** Viewport size, for placing the bubble. */
  vw: number;
  vh: number;
}

/** How often the anchor is measured again when nothing else woke the store (ms). */
export const ANCHOR_POLL_MS = 300;

const EMPTY: AnchorSnapshot = { anchor: null, rect: null, boardSelected: false, vw: 0, vh: 0 };

/** On screen: a hidden element (display: none, a closed tab or mode kept in the DOM) has no size. */
function onScreen(rect: DOMRect): boolean {
  return rect.width > 0 && rect.height > 0;
}

function findAnchor(list: readonly TutorialAnchor[]): { anchor: TutorialAnchor; el: Element; rect: DOMRect } | null {
  for (const anchor of list) {
    const el = document.querySelector(anchorSelector(anchor));
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (onScreen(rect)) return { anchor, el, rect };
  }
  return null;
}

function same(a: AnchorSnapshot, b: AnchorSnapshot): boolean {
  if (a.anchor !== b.anchor || a.boardSelected !== b.boardSelected || a.vw !== b.vw || a.vh !== b.vh) return false;
  if (a.rect === null || b.rect === null) return a.rect === b.rect;
  return (
    a.rect.left === b.rect.left &&
    a.rect.top === b.rect.top &&
    a.rect.width === b.rect.width &&
    a.rect.height === b.rect.height
  );
}

interface AnchorStore {
  read(list: readonly TutorialAnchor[]): AnchorSnapshot;
  subscribe(onChange: () => void): () => void;
}

function createAnchorStore(): AnchorStore {
  let last: AnchorSnapshot = EMPTY;
  let observed: Element | null = null;
  let resize: ResizeObserver | null = null;

  return {
    read(list) {
      if (typeof document === "undefined") return EMPTY;
      const found = findAnchor(list);
      const board = document.querySelector(anchorSelector(TUTORIAL_ANCHOR.board));
      const next: AnchorSnapshot = {
        anchor: found?.anchor ?? null,
        rect: found
          ? {
              left: Math.round(found.rect.left),
              top: Math.round(found.rect.top),
              width: Math.round(found.rect.width),
              height: Math.round(found.rect.height),
            }
          : null,
        // Only a board on screen counts (the lessons stay mounted, hidden, in the other modes).
        boardSelected: !!board && onScreen(board.getBoundingClientRect()) && !!board.querySelector(".ig-bd-sq-selected"),
        vw: window.innerWidth,
        vh: window.innerHeight,
      };
      // Follow the anchor's own size changes too.
      const el = found?.el ?? null;
      if (resize && el !== observed) {
        if (observed) resize.unobserve(observed);
        if (el) resize.observe(el);
      }
      observed = el;
      if (!same(last, next)) last = next;
      return last;
    },
    subscribe(onChange) {
      let frame = 0;
      const kick = () => {
        if (frame) return;
        frame = window.setTimeout(() => {
          frame = 0;
          onChange();
        }, 16);
      };
      resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(kick);
      if (resize && observed) resize.observe(observed);
      const mutation = typeof MutationObserver === "undefined" ? null : new MutationObserver(kick);
      mutation?.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["data-tutorial"],
      });
      window.addEventListener("resize", kick);
      window.addEventListener("scroll", kick, true);
      const poll = window.setInterval(onChange, ANCHOR_POLL_MS);
      return () => {
        window.clearTimeout(frame);
        window.clearInterval(poll);
        window.removeEventListener("resize", kick);
        window.removeEventListener("scroll", kick, true);
        mutation?.disconnect();
        resize?.disconnect();
        resize = null;
      };
    },
  };
}

const noSubscribe = () => () => {};
const serverSnapshot = () => EMPTY;

/**
 * The first of `anchors` that is on screen and its viewport rect. `active` false: nothing is
 * watched and the result is empty.
 */
export function useAnchor(anchors: readonly TutorialAnchor[], active: boolean): AnchorSnapshot {
  const [store] = useState(createAnchorStore);
  const key = anchors.join(" ");
  const subscribe = useCallback((onChange: () => void) => store.subscribe(onChange), [store]);
  const getSnapshot = useCallback(
    () => (active && key !== "" ? store.read(key.split(" ") as TutorialAnchor[]) : EMPTY),
    [store, key, active],
  );
  return useSyncExternalStore(active ? subscribe : noSubscribe, getSnapshot, serverSnapshot);
}
