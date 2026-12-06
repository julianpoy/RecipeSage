import { Injectable, inject } from "@angular/core";
import { NavigationEnd, Router } from "@angular/router";
import {
  Capacitor,
  SystemBars,
  SystemBarsStyle,
  SystemBarType,
} from "@capacitor/core";

const UPDATE_EVENTS = [
  "ionModalDidPresent",
  "ionModalDidDismiss",
  "ionPopoverDidPresent",
  "ionPopoverDidDismiss",
  "ionAlertDidPresent",
  "ionAlertDidDismiss",
  "ionActionSheetDidPresent",
  "ionActionSheetDidDismiss",
  "ionLoadingDidPresent",
  "ionLoadingDidDismiss",
  "ionDidOpen",
  "ionDidClose",
  "ionScrollEnd",
];

const UPDATE_DELAYS_MS = [100, 450, 900];
const OPAQUE_ALPHA_THRESHOLD = 0.98;
const OPAQUE_MEDIA_TAGS = ["IMG", "VIDEO", "CANVAS"];
const STATUS_BAR_SAMPLE_EDGE_OFFSET = 12;
const STATUS_BAR_SAMPLE_Y = 8;
const VERTICAL_STATUS_BAR_SAMPLE_Y = [24, 56];
const LIGHT_BACKGROUND_LUMINANCE_THRESHOLD = 0.179;

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const parseColor = (value: string): Rgba | null => {
  const match = value.match(/rgba?\(([^)]+)\)/);
  if (!match) return null;

  const parts = match[1]
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map(parseFloat);
  if (parts.length < 3 || parts.some((part) => Number.isNaN(part))) {
    return null;
  }

  return {
    r: parts[0],
    g: parts[1],
    b: parts[2],
    a: parts.length > 3 ? parts[3] : 1,
  };
};

const containsPoint = (element: Element, x: number, y: number) => {
  const rect = element.getBoundingClientRect();
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
};

const getLayerStack = (x: number, y: number): Element[] => {
  const stack: Element[] = [];
  for (const element of document.elementsFromPoint(x, y)) {
    if (element.shadowRoot) {
      const shadowLayers = Array.from(
        element.shadowRoot.querySelectorAll("*"),
      ).filter((child) => containsPoint(child, x, y));
      stack.push(...shadowLayers.reverse());
    }
    stack.push(element);
  }
  return stack;
};

const getVisibleColorAt = (x: number, y: number): Rgba | null => {
  let r = 0;
  let g = 0;
  let b = 0;
  let remainingTransparency = 1;

  for (const element of getLayerStack(x, y)) {
    const style = getComputedStyle(element);
    if (style.visibility === "hidden" || style.display === "none") continue;

    const parsedOpacity = parseFloat(style.opacity);
    const opacity = Number.isNaN(parsedOpacity) ? 1 : parsedOpacity;
    const color = parseColor(style.backgroundColor);
    const hasImage =
      OPAQUE_MEDIA_TAGS.includes(element.tagName) ||
      style.backgroundImage.includes("url(");
    const alpha = hasImage ? opacity : (color?.a ?? 0) * opacity;
    if (alpha <= 0) continue;

    const layer = hasImage ? { r: 0, g: 0, b: 0, a: 1 } : color;
    if (!layer) continue;

    r += remainingTransparency * alpha * layer.r;
    g += remainingTransparency * alpha * layer.g;
    b += remainingTransparency * alpha * layer.b;
    remainingTransparency *= 1 - alpha;
    if (remainingTransparency <= 1 - OPAQUE_ALPHA_THRESHOLD) break;
  }

  if (remainingTransparency >= 1) return null;

  const coveredOpacity = 1 - remainingTransparency;
  return {
    r: r / coveredOpacity,
    g: g / coveredOpacity,
    b: b / coveredOpacity,
    a: 1,
  };
};

const isDrawnUnderSystemBars = () => {
  const probe = document.createElement("div");
  probe.style.cssText = [
    "position: fixed",
    "visibility: hidden",
    "pointer-events: none",
    "padding-top: var(--safe-area-inset-top, env(safe-area-inset-top, 0px))",
    "padding-right: var(--safe-area-inset-right, env(safe-area-inset-right, 0px))",
    "padding-bottom: var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))",
    "padding-left: var(--safe-area-inset-left, env(safe-area-inset-left, 0px))",
  ].join(";");
  document.body.appendChild(probe);
  const style = getComputedStyle(probe);
  const insetTotal = [
    style.paddingTop,
    style.paddingRight,
    style.paddingBottom,
    style.paddingLeft,
  ].reduce((sum, value) => sum + (parseFloat(value) || 0), 0);
  probe.remove();
  return insetTotal > 0;
};

const getStatusBarSamplePoints = (): [number, number][] => {
  const width = window.innerWidth;
  const app = document.querySelector("ion-app");
  if (app?.classList.contains("ios-theme-vertical-bars")) {
    const x = app.classList.contains("ios-theme-vertical-bars-left")
      ? STATUS_BAR_SAMPLE_EDGE_OFFSET
      : width - STATUS_BAR_SAMPLE_EDGE_OFFSET;
    return VERTICAL_STATUS_BAR_SAMPLE_Y.map((y) => [x, y]);
  }

  return [
    [STATUS_BAR_SAMPLE_EDGE_OFFSET, STATUS_BAR_SAMPLE_Y],
    [width - STATUS_BAR_SAMPLE_EDGE_OFFSET, STATUS_BAR_SAMPLE_Y],
  ];
};

const getRelativeLuminance = ({ r, g, b }: Rgba) => {
  const channel = (value: number) => {
    const normalized = value / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : Math.pow((normalized + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

@Injectable({
  providedIn: "root",
})
export class SystemBarsStyleService {
  private router = inject(Router);

  private currentStyle?: SystemBarsStyle;
  private updateTimeouts: ReturnType<typeof setTimeout>[] = [];

  init() {
    if (!Capacitor.isNativePlatform()) return;

    this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) this.scheduleUpdate();
    });

    for (const eventName of UPDATE_EVENTS) {
      document.addEventListener(eventName, () => this.scheduleUpdate());
    }

    new MutationObserver(() => this.scheduleUpdate()).observe(
      document.documentElement,
      { attributes: true, attributeFilter: ["class"] },
    );
    new MutationObserver(() => this.scheduleUpdate()).observe(document.body, {
      attributes: true,
      attributeFilter: ["class"],
    });

    window.addEventListener("resize", () => this.scheduleUpdate());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") this.scheduleUpdate();
    });

    this.scheduleUpdate();
  }

  scheduleUpdate() {
    for (const timeout of this.updateTimeouts) clearTimeout(timeout);
    this.updateTimeouts = UPDATE_DELAYS_MS.map((delay) =>
      setTimeout(() => this.update(), delay),
    );
  }

  private update() {
    if (!isDrawnUnderSystemBars()) {
      this.applyStyle(SystemBarsStyle.Default);
      return;
    }

    const luminances = getStatusBarSamplePoints()
      .map(([x, y]) => getVisibleColorAt(x, y))
      .filter((color) => color !== null)
      .map((color) => getRelativeLuminance(color));
    if (!luminances.length) return;

    const averageLuminance =
      luminances.reduce((sum, luminance) => sum + luminance, 0) /
      luminances.length;
    this.applyStyle(
      averageLuminance < LIGHT_BACKGROUND_LUMINANCE_THRESHOLD
        ? SystemBarsStyle.Dark
        : SystemBarsStyle.Light,
    );
  }

  private applyStyle(style: SystemBarsStyle) {
    if (style === this.currentStyle) return;

    this.currentStyle = style;
    SystemBars.setStyle({ style, bar: SystemBarType.StatusBar }).catch((e) => {
      console.error("Failed to set status bar style", e);
    });
  }
}
