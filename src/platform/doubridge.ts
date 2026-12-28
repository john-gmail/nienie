/**
 * Unified Platform Bridge for Douyin XiaoZhan (Doubridge SDK) with multi-level graceful fallbacks.
 *
 * Official docs reference:
 * - SDK Reference: https://creator.douyin.com/doubridge/sdk
 * - Integration Guide: https://creator.douyin.com/doubridge/guide
 *
 * All uncertain Doubridge SDK method names/signatures are explicitly marked with TODO comments
 * and safely feature-detected at runtime so the game runs 100% offline with zero crashes.
 */

export type HapticLevel = 'light' | 'medium' | 'heavy' | 'double' | 'legendary';

export interface SafeAreaInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface CopyResult {
  ok: boolean;
  method: 'doubridge' | 'clipboard' | 'execCommand' | 'manual';
  text: string;
}

export interface SharePayload {
  title: string;
  text: string;
  score: number;
}

export interface ShareResult {
  ok: boolean;
  method: 'doubridge' | 'webshare' | 'screenshot-tip';
}

export interface PlatformDiagnostics {
  doubridgeDetected: boolean;
  isDouyinWebView: boolean;
  hasNavigatorVibrate: boolean;
  hasClipboardApi: boolean;
  hasLocalStorage: boolean;
}

interface DoubridgeLike {
  // TODO(Doubridge SDK - creator.douyin.com/doubridge/sdk):
  // Confirm exact global object name (e.g. window.doubridge / window.DouBridge / window.tt)
  // and exact method names/payload schemas from the creator portal SDK docs.
  vibrateShort?: (opts?: { type?: 'light' | 'medium' | 'heavy' }) => unknown;
  vibrateLong?: () => unknown;
  vibrate?: (opts?: Record<string, unknown>) => unknown;
  share?: (opts: { title?: string; desc?: string; text?: string }) => Promise<unknown> | unknown;
  setClipboardData?: (opts: { data: string }) => Promise<unknown> | unknown;
  setStorageSync?: (key: string, value: string) => void;
  getStorageSync?: (key: string) => string | null | undefined;
  getSystemInfoSync?: () => {
    safeArea?: { top?: number; bottom?: number; left?: number; right?: number };
    screenHeight?: number;
    screenWidth?: number;
    statusBarHeight?: number;
  };
  onHide?: (cb: () => void) => void;
  onShow?: (cb: () => void) => void;
  offHide?: (cb: () => void) => void;
  offShow?: (cb: () => void) => void;
}

function getDoubridge(): DoubridgeLike | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  // TODO(Doubridge SDK - creator.douyin.com/doubridge/sdk):
  // Verify official runtime namespace injected by Douyin XiaoZhan WebView container.
  const candidate = (w.doubridge || w.DouBridge || w.tt) as DoubridgeLike | undefined;
  return candidate && typeof candidate === 'object' ? candidate : null;
}

function detectDouyinUA(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /aweme|bytedancewebview|toutiao|douyin/i.test(navigator.userAgent || '');
}

const memoryStorage = new Map<string, string>();
let lastVibrateTs = 0;

function readCssEnvInset(side: 'top' | 'bottom' | 'left' | 'right'): number {
  if (typeof document === 'undefined' || !document.body) return 0;
  try {
    const probe = document.createElement('div');
    probe.style.cssText = `position:fixed;visibility:hidden;pointer-events:none;padding-${side}:env(safe-area-inset-${side}, 0px);`;
    document.body.appendChild(probe);
    const val = parseFloat(getComputedStyle(probe).getPropertyValue(`padding-${side}`)) || 0;
    document.body.removeChild(probe);
    return Math.max(0, Math.round(val));
  } catch {
    return 0;
  }
}

export const Platform = {
  vibrate(level: HapticLevel): boolean {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // Rate-limit haptics to avoid motor buzzing on continuous drag
    const minInterval = level === 'light' ? 55 : level === 'medium' ? 75 : 40;
    if (now - lastVibrateTs < minInterval) return false;
    lastVibrateTs = now;

    const sdk = getDoubridge();
    // Tier 1: Doubridge SDK haptics
    // TODO(Doubridge SDK - creator.douyin.com/doubridge/sdk):
    // Confirm whether Doubridge exposes `vibrateShort({ type })` / `vibrateLong()` or `hapticFeedback(...)`.
    if (sdk) {
      try {
        if ((level === 'heavy' || level === 'legendary') && typeof sdk.vibrateLong === 'function') {
          sdk.vibrateLong();
          return true;
        }
        if (typeof sdk.vibrateShort === 'function') {
          const type = level === 'light' ? 'light' : level === 'medium' ? 'medium' : 'heavy';
          sdk.vibrateShort({ type });
          return true;
        }
        if (typeof sdk.vibrate === 'function') {
          sdk.vibrate({ level });
          return true;
        }
      } catch {
        // Fall through to navigator.vibrate
      }
    }

    // Tier 2: Web Vibration API
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        const pattern: number | number[] =
          level === 'light'
            ? 8
            : level === 'medium'
              ? 18
              : level === 'double'
                ? [14, 36, 22]
                : level === 'heavy'
                  ? 34
                  : [24, 32, 42, 28, 60];
        return navigator.vibrate(pattern);
      } catch {
        return false;
      }
    }

    // Tier 3: Silent no-op
    return false;
  },

  async copy(text: string): Promise<CopyResult> {
    const sdk = getDoubridge();
    // Tier 1: Doubridge SDK clipboard
    // TODO(Doubridge SDK - creator.douyin.com/doubridge/sdk):
    // Confirm exact clipboard method signature (e.g. `setClipboardData({ data })` or `copyToClipboard`).
    if (sdk && typeof sdk.setClipboardData === 'function') {
      try {
        await Promise.resolve(sdk.setClipboardData({ data: text }));
        return { ok: true, method: 'doubridge', text };
      } catch {
        // Fall through
      }
    }

    // Tier 2: Async Clipboard API
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return { ok: true, method: 'clipboard', text };
      } catch {
        // Fall through
      }
    }

    // Tier 3: Hidden textarea execCommand fallback
    if (typeof document !== 'undefined' && document.body) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0;';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, text.length);
        const copied = document.execCommand('copy');
        document.body.removeChild(ta);
        if (copied) {
          return { ok: true, method: 'execCommand', text };
        }
      } catch {
        // Fall through to manual copy UI
      }
    }

    // Tier 4: Manual long-press selection fallback handled by UI
    return { ok: false, method: 'manual', text };
  },

  async share(payload: SharePayload): Promise<ShareResult> {
    const sdk = getDoubridge();
    // Tier 1: Doubridge SDK native share sheet
    // TODO(Doubridge SDK - creator.douyin.com/doubridge/guide):
    // Confirm native share API name & supported params (title, desc, imageUrl / snapshot capture).
    if (sdk && typeof sdk.share === 'function') {
      try {
        await Promise.resolve(
          sdk.share({
            title: payload.title,
            desc: payload.text,
            text: payload.text,
          })
        );
        return { ok: true, method: 'doubridge' };
      } catch {
        // Fall through
      }
    }

    // Tier 2: Web Share API (if available on mobile browser)
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: payload.title,
          text: payload.text,
        });
        return { ok: true, method: 'webshare' };
      } catch {
        // User cancelled or blocked in iframe -> fall through to screenshot tip
      }
    }

    // Tier 3: Screenshot-ready poster hint
    return { ok: true, method: 'screenshot-tip' };
  },

  storage: {
    get<T>(key: string, fallback: T): T {
      const namespaced = `nebula_gel_v1:${key}`;
      const sdk = getDoubridge();
      // Tier 1: Doubridge SDK persistent storage
      // TODO(Doubridge SDK - creator.douyin.com/doubridge/sdk):
      // Confirm sync/async storage API (`getStorageSync` / `storage.get`).
      if (sdk && typeof sdk.getStorageSync === 'function') {
        try {
          const raw = sdk.getStorageSync(namespaced);
          if (typeof raw === 'string' && raw.length > 0) {
            return JSON.parse(raw) as T;
          }
        } catch {
          // Fall through
        }
      }

      // Tier 2: localStorage
      try {
        if (typeof localStorage !== 'undefined') {
          const raw = localStorage.getItem(namespaced);
          if (raw !== null) {
            return JSON.parse(raw) as T;
          }
        }
      } catch {
        // Fall through
      }

      // Tier 3: In-memory session storage
      const mem = memoryStorage.get(namespaced);
      if (mem) {
        try {
          return JSON.parse(mem) as T;
        } catch {
          return fallback;
        }
      }
      return fallback;
    },

    set<T>(key: string, value: T): boolean {
      const namespaced = `nebula_gel_v1:${key}`;
      const serialized = JSON.stringify(value);
      memoryStorage.set(namespaced, serialized);

      let persisted = false;
      const sdk = getDoubridge();
      // Tier 1: Doubridge SDK storage
      // TODO(Doubridge SDK - creator.douyin.com/doubridge/sdk):
      // Confirm sync/async storage write API (`setStorageSync` / `storage.set`).
      if (sdk && typeof sdk.setStorageSync === 'function') {
        try {
          sdk.setStorageSync(namespaced, serialized);
          persisted = true;
        } catch {
          // Fall through
        }
      }

      // Tier 2: localStorage mirror
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(namespaced, serialized);
          persisted = true;
        }
      } catch {
        // Ignore quota / privacy mode error
      }
      return persisted;
    },
  },

  safeArea: {
    get(): SafeAreaInsets {
      const sdk = getDoubridge();
      // Tier 1: Doubridge SDK system safeArea
      // TODO(Doubridge SDK - creator.douyin.com/doubridge/sdk):
      // Verify `getSystemInfoSync().safeArea` & Douyin top capsule/titlebar height offset.
      if (sdk && typeof sdk.getSystemInfoSync === 'function') {
        try {
          const info = sdk.getSystemInfoSync();
          if (info && info.safeArea) {
            const top = Math.max(info.safeArea.top ?? 0, info.statusBarHeight ?? 0);
            const bottom =
              info.screenHeight && info.safeArea.bottom
                ? Math.max(0, info.screenHeight - info.safeArea.bottom)
                : 0;
            return {
              top: Math.max(top, detectDouyinUA() ? 48 : 0),
              bottom: Math.max(bottom, 16),
              left: Math.max(0, info.safeArea.left ?? 0),
              right:
                info.screenWidth && info.safeArea.right
                  ? Math.max(0, info.screenWidth - info.safeArea.right)
                  : 0,
            };
          }
        } catch {
          // Fall through
        }
      }

      // Tier 2: CSS env(safe-area-inset-*) + Douyin WebView header reserve
      const envTop = readCssEnvInset('top');
      const envBottom = readCssEnvInset('bottom');
      const envLeft = readCssEnvInset('left');
      const envRight = readCssEnvInset('right');
      const isDouyin = detectDouyinUA();

      return {
        // Reserve space for Douyin native top bar / back capsule if running in Douyin WebView
        top: Math.max(envTop, isDouyin ? 48 : 12),
        bottom: Math.max(envBottom, isDouyin ? 24 : 12),
        left: envLeft,
        right: envRight,
      };
    },
  },

  lifecycle: {
    subscribe(onHide: () => void, onShow: () => void): () => void {
      let isHidden = false;
      const triggerHide = () => {
        if (isHidden) return;
        isHidden = true;
        onHide();
      };
      const triggerShow = () => {
        if (!isHidden) return;
        isHidden = false;
        onShow();
      };

      const handleVisibility = () => {
        if (document.hidden) {
          triggerHide();
        } else {
          triggerShow();
        }
      };

      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', handleVisibility);
      }
      if (typeof window !== 'undefined') {
        window.addEventListener('pagehide', triggerHide);
        window.addEventListener('pageshow', triggerShow);
      }

      const sdk = getDoubridge();
      // Tier 1: Doubridge SDK foreground/background lifecycle events
      // TODO(Doubridge SDK - creator.douyin.com/doubridge/guide):
      // Verify `onHide` / `onShow` subscription and cleanup signatures in Douyin XiaoZhan runtime.
      if (sdk) {
        try {
          if (typeof sdk.onHide === 'function') sdk.onHide(triggerHide);
          if (typeof sdk.onShow === 'function') sdk.onShow(triggerShow);
        } catch {
          // Ignore if unsupported
        }
      }

      return () => {
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', handleVisibility);
        }
        if (typeof window !== 'undefined') {
          window.removeEventListener('pagehide', triggerHide);
          window.removeEventListener('pageshow', triggerShow);
        }
        if (sdk) {
          try {
            if (typeof sdk.offHide === 'function') sdk.offHide(triggerHide);
            if (typeof sdk.offShow === 'function') sdk.offShow(triggerShow);
          } catch {
            // Ignore
          }
        }
      };
    },
  },

  diagnostics(): PlatformDiagnostics {
    let hasLocalStorage = false;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('__ng_probe__', '1');
        localStorage.removeItem('__ng_probe__');
        hasLocalStorage = true;
      }
    } catch {
      hasLocalStorage = false;
    }

    return {
      doubridgeDetected: getDoubridge() !== null,
      isDouyinWebView: detectDouyinUA(),
      hasNavigatorVibrate: typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function',
      hasClipboardApi:
        typeof navigator !== 'undefined' &&
        Boolean(navigator.clipboard && typeof navigator.clipboard.writeText === 'function'),
      hasLocalStorage,
    };
  },
};
