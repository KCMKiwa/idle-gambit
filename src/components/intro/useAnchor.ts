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
  /** The training board while it is on screen and is not the anchor (the bubble keeps clear of it). */
  board: AnchorRect | null;
  /** The info column beside the training board while it is on screen (a board step's bubble keeps clear of it). */
  info: AnchorRect | null;
  /** A modal dialog is open that does not hold the anchor (a lesson card of another lesson): the coach waits. */
  covered: boolean;
  /** Viewport size, for placing the bubble. */
  vw: number;
  vh: number;
}

/** How often the anchor is measured again when nothing else woke the store (ms). */
export const ANCHOR_POLL_MS = 300;

const EMPTY: AnchorSnapshot = {
  anchor: null,
  rect: null,
  boardSelected: false,
  board: null,
  info: null,
  covered: false,
  vw: 0,
  vh: 0,
};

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

function sameRect(a: AnchorRect | null, b: AnchorRect | null): boolean {
  if (a === null || b === null) return a === b;
  return a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height;
}

function same(a: AnchorSnapshot, b: AnchorSnapshot): boolean {
  if (a.anchor !== b.anchor || a.boardSelected !== b.boardSelected || a.covered !== b.covered) return false;
  if (a.vw !== b.vw || a.vh !== b.vh) return false;
  return sameRect(a.rect, b.rect) && sameRect(a.board, b.board) && sameRect(a.info, b.info);
}

function rounded(rect: DOMRect): AnchorRect {
  return {
    left: Math.round(rect.left),
    top: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  };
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
      // Only a board on screen counts (the lessons stay mounted, hidden, in the other modes).
      const boardRect = board?.getBoundingClientRect() ?? null;
      const boardShown = !!boardRect && onScreen(boardRect);
      const infoRect = document.querySelector(anchorSelector(TUTORIAL_ANCHOR.lessonInfo))?.getBoundingClientRect() ?? null;
      const next: AnchorSnapshot = {
        anchor: found?.anchor ?? null,
        rect: found ? rounded(found.rect) : null,
        boardSelected: boardShown && !!board?.querySelector(".ig-bd-sq-selected"),
        board: boardShown && boardRect && found?.el !== board ? rounded(boardRect) : null,
        info: infoRect && onScreen(infoRect) ? rounded(infoRect) : null,
        covered: [...document.querySelectorAll('[aria-modal="true"]')].some(
          (dialog) => !(found && dialog.contains(found.el)),
        ),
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
