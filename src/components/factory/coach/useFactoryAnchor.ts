"use client";

// Where the first-minutes coach's target is on screen. A small external store over the DOM read
// through `useSyncExternalStore` (no setState in effects), the approach of the version 2
// `useAnchor` (intro/), cut down to what the factory needs: the first of a list of
// `data-factory-tutorial` anchors that is on screen, whether a modal dialog covers the game, and
// the window size for placing the bubble.
import { useCallback, useState, useSyncExternalStore } from "react";
import type { AnchorRect } from "@/components/intro/useAnchor";

export interface FactoryAnchorSnapshot {
  anchor: string | null;
  rect: AnchorRect | null;
  /** A modal dialog is open: the coach waits. */
  covered: boolean;
  vw: number;
  vh: number;
}

/** How often the anchor is measured when nothing else woke the store (ms). */
export const FACTORY_ANCHOR_POLL_MS = 300;

const EMPTY: FactoryAnchorSnapshot = { anchor: null, rect: null, covered: false, vw: 0, vh: 0 };

export function factoryAnchorSelector(anchor: string): string {
  return `[data-factory-tutorial="${anchor}"]`;
}

function rounded(rect: DOMRect): AnchorRect {
  return { left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height) };
}

function sameRect(a: AnchorRect | null, b: AnchorRect | null): boolean {
  if (a === null || b === null) return a === b;
  return a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height;
}

function createStore() {
  let last: FactoryAnchorSnapshot = EMPTY;
  return {
    read(list: readonly string[]): FactoryAnchorSnapshot {
      if (typeof document === "undefined") return EMPTY;
      let anchor: string | null = null;
      let rect: AnchorRect | null = null;
      for (const name of list) {
        const el = document.querySelector(factoryAnchorSelector(name));
        const r = el?.getBoundingClientRect();
        if (r && r.width > 0 && r.height > 0) {
          anchor = name;
          rect = rounded(r);
          break;
        }
      }
      const next: FactoryAnchorSnapshot = {
        anchor,
        rect,
        covered: document.querySelector('[aria-modal="true"]') !== null,
        vw: window.innerWidth,
        vh: window.innerHeight,
      };
      const same =
        last.anchor === next.anchor && last.covered === next.covered && last.vw === next.vw && last.vh === next.vh && sameRect(last.rect, next.rect);
      if (!same) last = next;
      return last;
    },
    subscribe(onChange: () => void): () => void {
      let frame = 0;
      const kick = () => {
        if (frame) return;
        frame = window.setTimeout(() => {
          frame = 0;
          onChange();
        }, 16);
      };
      const mutation = typeof MutationObserver === "undefined" ? null : new MutationObserver(kick);
      mutation?.observe(document.body, { childList: true, subtree: true });
      window.addEventListener("resize", kick);
      const poll = window.setInterval(onChange, FACTORY_ANCHOR_POLL_MS);
      return () => {
        window.clearTimeout(frame);
        window.clearInterval(poll);
        window.removeEventListener("resize", kick);
        mutation?.disconnect();
      };
    },
  };
}

const noSubscribe = () => () => {};
const serverSnapshot = () => EMPTY;

/** The first of `anchors` on screen; empty while `active` is false. */
export function useFactoryAnchor(anchors: readonly string[], active: boolean): FactoryAnchorSnapshot {
  const [store] = useState(createStore);
  const key = anchors.join(" ");
  const subscribe = useCallback((onChange: () => void) => store.subscribe(onChange), [store]);
  const getSnapshot = useCallback(() => (active && key !== "" ? store.read(key.split(" ")) : EMPTY), [store, key, active]);
  return useSyncExternalStore(active ? subscribe : noSubscribe, getSnapshot, serverSnapshot);
}
