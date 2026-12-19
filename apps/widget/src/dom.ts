import type { RefObject } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { StepPlacement } from "@openguide/db/types";

/** querySelector that never throws on selectors produced outside our control. */
export function findTarget(selector: string): Element | null {
  if (!selector || typeof document === "undefined") return null;
  try {
    return document.querySelector(selector);
  } catch {
    return null;
  }
}

/**
 * Resolve a step's selector against the host page. If the target is not in the
 * DOM yet (async-rendered apps), observe mutations until it appears.
 */
export function useTarget(selector: string, active: boolean): Element | null {
  const [target, setTarget] = useState<Element | null>(null);
  useEffect(() => {
    if (!active) {
      setTarget(null);
      return;
    }
    const existing = findTarget(selector);
    setTarget(existing);
    if (existing) return;
    if (typeof MutationObserver === "undefined" || typeof document === "undefined") return;
    const observer = new MutationObserver(() => {
      const found = findTarget(selector);
      if (found) {
        setTarget(found);
        observer.disconnect();
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
    return () => observer.disconnect();
  }, [selector, active]);
  return target;
}

/** Track a target's viewport rect while the page scrolls, resizes, or reflows. */
export function useRect(target: Element | null): DOMRect | null {
  const [rect, setRect] = useState<DOMRect | null>(null);
  useEffect(() => {
    if (!target) {
      setRect(null);
      return;
    }
    const update = (): void => setRect(target.getBoundingClientRect());
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(update);
      observer.observe(target);
      observer.observe(document.documentElement);
    }
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      observer?.disconnect();
    };
  }, [target]);
  return rect;
}

export interface FloatingPosition {
  reference: Element;
  x: number;
  y: number;
  placement: StepPlacement;
}

const GAP = 14;
const PADDING = 10;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

/**
 * Compact Floating UI-style positioning: preferred placement, flip to the
 * opposite side when it does not fit, then shift inside the viewport.
 */
export function computeFloatingPosition(
  reference: Element,
  floating: HTMLElement,
  preferred: StepPlacement,
): FloatingPosition {
  const r = reference.getBoundingClientRect();
  const w = floating.offsetWidth || 320;
  const h = floating.offsetHeight || 160;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const fits = {
    top: r.top - GAP - h >= PADDING,
    bottom: r.bottom + GAP + h <= vh - PADDING,
    left: r.left - GAP - w >= PADDING,
    right: r.right + GAP + w <= vw - PADDING,
  };
  const opposite: Record<StepPlacement, StepPlacement> = { top: "bottom", bottom: "top", left: "right", right: "left" };
  let placement = preferred;
  if (!fits[placement] && fits[opposite[placement]]) placement = opposite[placement];
  const cx = r.left + r.width / 2 - w / 2;
  const cy = r.top + r.height / 2 - h / 2;
  let x = cx;
  let y = cy;
  if (placement === "top") y = r.top - GAP - h;
  else if (placement === "bottom") y = r.bottom + GAP;
  else if (placement === "left") x = r.left - GAP - w;
  else x = r.right + GAP;
  return { reference, x: Math.round(clamp(x, PADDING, Math.max(PADDING, vw - w - PADDING))), y: Math.round(clamp(y, PADDING, Math.max(PADDING, vh - h - PADDING))), placement };
}

/** Position a fixed popover against a target, updating on scroll/resize/reflow. */
export function useFloating(
  reference: Element | null,
  floatingRef: RefObject<HTMLElement | null>,
  placement: StepPlacement,
): FloatingPosition | null {
  const [position, setPosition] = useState<FloatingPosition | null>(null);
  useEffect(() => {
    const floating = floatingRef.current;
    if (!reference || !floating) {
      setPosition(null);
      return;
    }
    const update = (): void => setPosition(computeFloatingPosition(reference, floating, placement));
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(update);
      observer.observe(reference);
      observer.observe(floating);
    }
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      observer?.disconnect();
    };
  }, [reference, floatingRef, placement]);
  return position;
}
