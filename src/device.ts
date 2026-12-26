import { useEffect, useState } from 'react';

export type DeviceFormFactor = 'phone' | 'tablet' | 'desktop';
export type InputMode = 'touch' | 'mouse';
export type ViewportOrientation = 'portrait' | 'landscape';

export type DeviceContext = {
  formFactor: DeviceFormFactor;
  input: InputMode;
  orientation: ViewportOrientation;
  hostWidth: number;
  hostHeight: number;
};

export type DeviceProbe = {
  width: number;
  height: number;
  coarsePrimary: boolean;
  noHover: boolean;
  maxTouchPoints: number;
  mobileUA?: boolean;
  lastPointerType?: 'touch' | 'mouse' | 'pen' | null;
};

const PHONE_SHORT_EDGE_MAX = 520;
const MOBILE_UA_RE = /Android.+Mobile|iPhone|iPod|Windows Phone|webOS|BlackBerry|IEMobile|Opera Mini/i;

export function classifyDevice(probe: DeviceProbe): DeviceContext {
  const hostWidth = Math.max(0, Math.round(probe.width || 0));
  const hostHeight = Math.max(0, Math.round(probe.height || 0));
  const shortEdge = Math.min(hostWidth, hostHeight);
  const orientation: ViewportOrientation = hostHeight > hostWidth ? 'portrait' : 'landscape';

  const isTouchPrimary = probe.coarsePrimary && probe.noHover;
  const isQuirkyMobileWebView = Boolean(probe.mobileUA) && probe.maxTouchPoints > 0 && shortEdge > 0 && shortEdge <= PHONE_SHORT_EDGE_MAX;

  let formFactor: DeviceFormFactor = 'desktop';
  if ((isTouchPrimary || isQuirkyMobileWebView) && shortEdge > 0 && shortEdge <= PHONE_SHORT_EDGE_MAX) {
    formFactor = 'phone';
  } else if (isTouchPrimary && shortEdge > PHONE_SHORT_EDGE_MAX) {
    formFactor = 'tablet';
  }

  let input: InputMode;
  if (probe.lastPointerType === 'touch' || probe.lastPointerType === 'pen') {
    input = 'touch';
  } else if (probe.lastPointerType === 'mouse') {
    input = 'mouse';
  } else {
    input = isTouchPrimary || isQuirkyMobileWebView ? 'touch' : 'mouse';
  }

  return { formFactor, input, orientation, hostWidth, hostHeight };
}

export function readWindowDevice(lastPointerType: 'touch' | 'mouse' | 'pen' | null = null): DeviceContext {
  if (typeof window === 'undefined') {
    return { formFactor: 'desktop', input: 'mouse', orientation: 'landscape', hostWidth: 1280, hostHeight: 720 };
  }
  const width = window.visualViewport?.width || window.innerWidth || 0;
  const height = window.visualViewport?.height || window.innerHeight || 0;
  const coarsePrimary = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const noHover = typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches;
  const maxTouchPoints = typeof navigator !== 'undefined' ? (navigator.maxTouchPoints ?? 0) : 0;
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { userAgentData?: { mobile?: boolean } }) : undefined;
  const mobileUA = typeof nav?.userAgentData?.mobile === 'boolean'
    ? nav.userAgentData.mobile
    : typeof navigator !== 'undefined' && MOBILE_UA_RE.test(navigator.userAgent || '');

  return classifyDevice({
    width,
    height,
    coarsePrimary,
    noHover,
    maxTouchPoints,
    mobileUA,
    lastPointerType,
  });
}

export function applyDeviceAttributes(el: HTMLElement | null | undefined, ctx: DeviceContext) {
  if (!el) return;
  el.dataset.device = ctx.formFactor;
  el.dataset.input = ctx.input;
  el.dataset.orientation = ctx.orientation;
}

export function useDeviceContext(): DeviceContext {
  const [ctx, setCtx] = useState<DeviceContext>(() => readWindowDevice(null));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let lastPointer: 'touch' | 'mouse' | 'pen' | null = null;

    const sync = () => {
      const next = readWindowDevice(lastPointer);
      applyDeviceAttributes(document.documentElement, next);
      setCtx(prev =>
        prev.formFactor === next.formFactor &&
        prev.input === next.input &&
        prev.orientation === next.orientation &&
        Math.abs(prev.hostWidth - next.hostWidth) < 2 &&
        Math.abs(prev.hostHeight - next.hostHeight) < 2
          ? prev
          : next,
      );
    };

    const onPointerDown = (event: PointerEvent) => {
      const pt = event.pointerType;
      if (pt === 'touch' || pt === 'mouse' || pt === 'pen') {
        if (lastPointer !== pt) {
          lastPointer = pt;
          sync();
        }
      }
    };

    sync();
    const mqCoarse = window.matchMedia?.('(pointer: coarse)');
    const mqHover = window.matchMedia?.('(hover: none)');
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    window.visualViewport?.addEventListener('resize', sync);
    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    mqCoarse?.addEventListener?.('change', sync);
    mqHover?.addEventListener?.('change', sync);

    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      window.visualViewport?.removeEventListener('resize', sync);
      window.removeEventListener('pointerdown', onPointerDown, true);
      mqCoarse?.removeEventListener?.('change', sync);
      mqHover?.removeEventListener?.('change', sync);
    };
  }, []);

  return ctx;
}
