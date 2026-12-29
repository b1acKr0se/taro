/**
 * An image in a chat (and, from TR-021.02, in a ticket's evidence): a thumbnail that opens full
 * size, in a gallery of the images beside it that zooms and pans (TR-033; the arithmetic is in
 * `./zoom`; the top bar, the safe area and smooth gestures are TR-042; clearing the macOS desktop
 * app's window controls is TR-048). The client cannot read the
 * daemon's disk, so a `file://` URI or an absolute path is read through `taro.image.read`, which serves only the directories Taro's images live in; an `https://`
 * image, and a composer attachment's inline data (TR-192), load directly.
 */
import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Image, PanResponder, PixelRatio, Platform, Text, useWindowDimensions, View, type GestureResponderEvent, type ViewStyle } from "react-native";

import { readImageRpc, readImageSizeRpc } from "../shared/contracts";
import { COMPOSER_WIDE_WIDTH } from "./composer-height";
import { watchFullScreen } from "./desktop-window";
import { ErrorBoundary } from "./error-boundary";
import { Pressable } from "./focus";
import { sourceOf, type ImageSource } from "./image-source";
import { FullScreenModal, SafeArea } from "./safe-area";
import { SPACE } from "./spacing";
import { canCopyThumbnails, copyKey, copySizeFor, drawnUri, settledCopy, thumbnailCopy } from "./thumbnail-copy";
import { frameInRoom, naturalFrame, thumbnailFrame } from "./thumbnail-size";
import { withAlpha } from "./tint";
import { FONT_SIZE, lineHeightFor } from "./type-scale";
import { captionOf, isFallbackCaption, viewerBarText } from "./viewer-bar";
import { isMacDesktopShell, windowControlsInset } from "./window-chrome";
import {
  DOUBLE_TAP_MS,
  FIT,
  backdropCloses,
  frameOf,
  gestureEnd,
  gestureMove,
  gestureStart,
  isAtFit,
  isZoomedIn,
  positionAt,
  settleEasing,
  tapOutcome,
  toggleRealSize,
  wheelAt,
  type Ease,
  type Gesture,
  type Point,
  type Size,
  type Tap,
  type Transform,
} from "./zoom";

const THUMBNAIL_HEIGHT = 160;
const CAPTION_MIN_WIDTH = 120;

/** The image as a URI the `Image` component can draw: undefined while loading, null when it cannot be had; with its size when the daemon read it from the file (TR-164). */
function useImageUri(source: ImageSource, ready: boolean): { uri: string | null | undefined; mimeType: string; size: Size | null } {
  const read = useRpc(readImageRpc);
  const path = source.kind === "local" ? source.path : "";
  const query = useQuery({
    queryKey: ["taro", "image", path] as const,
    queryFn: () => read({ path }),
    // Only once the size is known (TR-334): a multi-megabyte reply ahead of the small size replies on the one connection would hold the rows at their stand-in shape.
    enabled: source.kind === "local" && ready,
    // An image file does not change under its name: evidence and sent images are written once.
    staleTime: Infinity,
    retry: 1,
  });
  const image = query.data?.image ?? null;
  // Built once per image: the string is the whole file.
  const uri = useMemo(() => (image === null ? null : `data:${image.mimeType};base64,${image.data}`), [image]);
  const width = image?.width;
  const height = image?.height;
  const size = useMemo(() => (width === undefined || height === undefined ? null : { width, height }), [width, height]);
  if (source.kind === "remote" || source.kind === "inline") return { uri: source.uri, mimeType: "", size: null };
  if (source.kind === "none" || query.isError) return { uri: null, mimeType: "", size: null };
  if (query.data === undefined) return { uri: undefined, mimeType: "", size: null };
  return { uri, mimeType: image?.mimeType ?? "", size };
}

/**
 * The size of a local image from its file's first bytes (TR-334): it comes long before the whole file does, so the
 * thumbnail's frame is its final shape while the pixels load and the rows below it do not move. `settled` is
 * false while the question is open.
 */
function useHeaderSize(source: ImageSource): { size: Size | null; settled: boolean } {
  const readSize = useRpc(readImageSizeRpc);
  const path = source.kind === "local" ? source.path : "";
  const query = useQuery({
    queryKey: ["taro", "image-size", path] as const,
    queryFn: () => readSize({ path }),
    enabled: source.kind === "local",
    // A file's size does not change under its name; kept for the session so a revisit starts at the final shape.
    staleTime: Infinity,
    retry: 1,
  });
  const found = query.data?.size ?? null;
  const width = found?.width;
  const height = found?.height;
  const size = useMemo(() => (width === undefined || height === undefined ? null : { width, height }), [width, height]);
  return { size, settled: source.kind !== "local" || query.isSuccess || query.isError };
}

/**
 * The image's size in pixels once known: the thumbnail keeps its shape, the gallery fits and zooms it.
 * `known` is the size the daemon sent; only without it is the image measured, which on Android
 * decodes it whole.
 */
function useImageSize(uri: string | null | undefined, known: Size | null): Size | null {
  const [measured, setMeasured] = useState<Size | null>(null);
  const measure = known === null ? uri : null;
  useEffect(() => {
    if (typeof measure !== "string") return;
    let current = true;
    Image.getSize(
      measure,
      (width, height) => {
        if (current && width > 0 && height > 0) setMeasured({ width, height });
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [measure]);
  return known ?? measured;
}

/**
 * What the thumbnail draws: on the phone, a copy at its own device pixels (`./thumbnail-copy`), so a
 * screenshot is not decoded whole for a small box; undefined while the copy is made. The full image
 * where no copy is needed or one could not be made, and always on the web, which scrolls past full
 * images smoothly.
 */
function useThumbnailUri(source: string, uri: string | null | undefined, mimeType: string, size: Size | null, frame: Size): string | null | undefined {
  const copySize = useMemo(
    () => copySizeFor(uri, size, frame, canCopyThumbnails(globalThis, Platform.OS), PixelRatio.get()),
    [uri, size, frame.width, frame.height],
  );
  const [copy, setCopy] = useState<{ key: string; uri: string | null } | null>(null);
  const key = copySize === null ? "" : copyKey(source, copySize);
  useEffect(() => {
    if (copySize === null || typeof uri !== "string" || settledCopy(globalThis, source, copySize) !== undefined) return;
    let current = true;
    void thumbnailCopy(globalThis, source, uri, mimeType, copySize).then((made) => {
      if (current) setCopy({ key, uri: made });
    });
    return () => {
      current = false;
    };
  }, [key]);
  const made = copySize === null ? undefined : copy?.key === key ? copy.uri : settledCopy(globalThis, source, copySize);
  return drawnUri(uri, copySize !== null, made);
}

/** One image of a gallery: what `ImageThumbnail` takes as `source` and `alt`, and the decision option it shows, if any (TR-055). */
export interface GalleryImage {
  source: string;
  alt: string;
  title?: string;
}

const labelOf = captionOf;

export function ImageThumbnail({
  source,
  alt,
  theme,
  height = THUMBNAIL_HEIGHT,
  set,
  index = 0,
  captioned = false,
  room,
  natural = false,
}: {
  source: string;
  alt: string;
  theme: PluginTheme;
  /** Shows the alt text under the thumbnail, two lines at most and no wider than it (TR-055). */
  captioned?: boolean;
  /** The thumbnail's height; its width follows the image. */
  height?: number;
  /** The widest the thumbnail may be: wider images shrink to it whole, in their own shape (TR-098). */
  room?: number;
  /** Draws the image at its natural size, shrunk to the chat's maximum width and height, instead of a thumbnail of `height`. */
  natural?: boolean;
  /** The images the full-size view moves through (those of one message or evidence record), this one at `index`; alone without. */
  set?: readonly GalleryImage[];
  index?: number;
}) {
  const kind = useMemo(() => sourceOf(source), [source]);
  const header = useHeaderSize(kind);
  const { uri, mimeType, size: sent } = useImageUri(kind, header.settled);
  // Measuring decodes the image whole on Android: only when neither the file's header nor the daemon gave a size.
  const size = useImageSize(header.settled ? uri : undefined, sent ?? header.size);
  const [open, setOpen] = useState(false);
  const { colors } = theme;
  const label = labelOf(alt);
  const fitted = natural ? naturalFrame(size) : thumbnailFrame(size, height, room);
  // The copy is made for the width the image draws at: the pane is never wider than the window.
  const windowWidth = useWindowDimensions().width;
  const copyFrame = useMemo(() => (natural ? frameInRoom(fitted, windowWidth) : fitted), [natural, fitted.width, fitted.height, windowWidth]);
  const drawn = useThumbnailUri(source, uri, mimeType, size, copyFrame);
  const frame = {
    // Natural size keeps its shape when the pane is narrower than the image.
    ...(natural ? { aspectRatio: fitted.width / fitted.height } : { height: fitted.height }),
    width: fitted.width,
    maxWidth: "100%" as const,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    overflow: "hidden" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  };
  const note = { color: colors.foregroundMuted, fontSize: FONT_SIZE.caption, padding: SPACE.sm, textAlign: "center" as const };
  const images = set === undefined || set.length === 0 ? [{ source, alt }] : set;

  if (kind.kind === "none") return <Text style={{ color: colors.foregroundMuted, fontSize: FONT_SIZE.small }}>[{label}]</Text>;
  const shown =
    uri === undefined || (uri !== null && drawn === undefined) ? (
      <View accessibilityLabel={`${label}, loading`} style={frame} />
    ) : uri === null ? (
      <View accessibilityLabel={`${label}: image not available`} style={frame}>
        <Text style={note}>Image not available</Text>
      </View>
    ) : (
      <>
        <Pressable accessibilityRole="imagebutton" accessibilityLabel={`${label}, open full size`} style={frame} onPress={() => setOpen(true)}>
          <Image source={{ uri: drawn ?? uri }} accessibilityLabel={label} resizeMode={room === undefined && !natural ? "cover" : "contain"} resizeMethod={Platform.OS === "android" ? "resize" : undefined} style={{ width: "100%", height: "100%" }} />
        </Pressable>
        <ImageGallery images={images} start={open ? Math.min(Math.max(0, index), images.length - 1) : null} onClose={() => setOpen(false)} />
      </>
    );
  if (!captioned || isFallbackCaption(alt)) return shown;
  return (
    // A portrait shot is narrow: its caption gets room for a few words a line, the shot at its left.
    <View style={{ width: Math.max(frame.width, CAPTION_MIN_WIDTH), maxWidth: "100%", gap: SPACE.xxs }}>
      {shown}
      <Text numberOfLines={2} style={{ color: colors.foregroundMuted, fontSize: FONT_SIZE.caption, lineHeight: lineHeightFor(FONT_SIZE.caption) }}>
        {alt}
      </Text>
    </View>
  );
}

/** The full-size view: the image at `start` of `images`, closed while `start` is null. */
export function ImageGallery({ images, start, onClose }: { images: readonly GalleryImage[]; start: number | null; onClose: () => void }) {
  const [index, setIndex] = useState(start ?? 0);
  useEffect(() => {
    if (start !== null) setIndex(start);
  }, [start]);
  const shown = images[index];
  return (
    // Drawn under Android's navigation bar too, so the image fills the whole screen; the top bar clears the status bar in SafeArea.
    <FullScreenModal visible={start !== null} transparent animationType="fade" navigationBarTranslucent onRequestClose={onClose}>
      {start === null || shown === undefined ? null : (
        // Keyed by position, so each image starts at fit with its own gesture state. A failure inside stays in the viewer, not the whole plugin (TR-054).
        <ErrorBoundary key={index} label="image viewer" fallback={<ViewerFailed onClose={onClose} />}>
          <GalleryPage image={shown} index={index} count={images.length} onIndex={setIndex} onClose={onClose} />
        </ErrorBoundary>
      )}
    </FullScreenModal>
  );
}

/** The viewer when it failed: the image's backdrop, a line saying so and a way out, with nothing that could fail again. */
function ViewerFailed({ onClose }: { onClose: () => void }) {
  return (
    <View style={{ flex: 1, backgroundColor: VIEWER.backdrop, alignItems: "center", justifyContent: "center", padding: SPACE.xl, gap: SPACE.md }}>
      <Text style={{ color: VIEWER.textMuted, fontSize: FONT_SIZE.small, textAlign: "center" }}>This image could not be shown.</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={SPACE.xs} style={{ minHeight: 44, paddingHorizontal: SPACE.lg, alignItems: "center", justifyContent: "center", borderRadius: 22, borderWidth: 1, borderColor: VIEWER.textMuted }}>
        <Text style={{ color: VIEWER.text, fontSize: FONT_SIZE.body, fontWeight: "600" }}>Close</Text>
      </Pressable>
    </View>
  );
}

/** What the web's DOM offers that this file uses; the plugin is typed without the DOM library. */
interface WebElement {
  addEventListener(type: string, listener: (event: WebWheelEvent) => void, options?: { passive: boolean }): void;
  removeEventListener(type: string, listener: (event: WebWheelEvent) => void): void;
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
}
interface WebWheelEvent {
  deltaY: number;
  deltaMode: number;
  ctrlKey: boolean;
  clientX: number;
  clientY: number;
  preventDefault(): void;
}
interface WebKeyEvent {
  key: string;
}
interface WebDocument {
  addEventListener(type: string, listener: (event: WebKeyEvent) => void): void;
  removeEventListener(type: string, listener: (event: WebKeyEvent) => void): void;
}

/**
 * The strip the macOS desktop app keeps for its traffic lights (`./window-chrome`), zero on the web, on a
 * phone and in full screen. The shell is looked up when the viewer opens, as Paseo's app injects it.
 */
function useWindowControlsInset(): number {
  const web = Platform.OS === "web";
  const shell: unknown = web ? (globalThis as { paseoDesktop?: unknown }).paseoDesktop : undefined;
  const userAgent = web ? ((globalThis as { navigator?: { userAgent?: string } }).navigator?.userAgent ?? "") : "";
  const mac = isMacDesktopShell(shell, userAgent);
  const [fullScreen, setFullScreen] = useState(false);
  useEffect(() => {
    if (!mac) return;
    return watchFullScreen((globalThis as { paseoDesktop?: unknown }).paseoDesktop, setFullScreen);
  }, [mac]);
  return windowControlsInset(shell, userAgent, fullScreen);
}

/** Electron's title-bar dragging, as Paseo's own desktop screens mark it; React Native's style types do not know the property. */
const WINDOW_DRAG = { WebkitAppRegion: "drag" } as unknown as ViewStyle;
const WINDOW_NO_DRAG = { WebkitAppRegion: "no-drag" } as unknown as ViewStyle;

/** A wheel delta in lines (Firefox) as pixels, so every browser zooms at the same rate. */
const WHEEL_LINE = 16;
const SETTLE_MS = 180;
/** Eased moves run on the UI thread on a phone; the web has no native driver. */
const NATIVE_DRIVER = Platform.OS !== "web";
const VALUE_CONFIG = NATIVE_DRIVER ? { useNativeDriver: true } : undefined;
/** The top bar's row, below the status bar: a touch target's height. */
const BAR_HEIGHT = 52;
/** How far the bar's fade reaches below the bar, and in how many steps (core React Native draws no gradient); it stays dense behind the controls and drops off below them. */
const FADE_REACH = 28;
const FADE_STEPS = 24;
const FADE_ALPHA = 0.9;
/**
 * The viewer's own colours, the one place Taro draws outside `theme.colors`: an enlarged image sits
 * on opaque black in either theme, so nothing behind it shows through (the user's choice, TR-042),
 * and the theme has no black, nor text that reads on it in the light theme.
 */
const VIEWER = { backdrop: "#000000", text: "#ffffff", textMuted: withAlpha("#ffffff", 0.7) } as const;

function GalleryPage({
  image,
  index,
  count,
  onIndex,
  onClose,
}: {
  image: GalleryImage;
  index: number;
  count: number;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const kind = useMemo(() => sourceOf(image.source), [image.source]);
  const { uri, size: sent } = useImageUri(kind, true);
  const natural = useImageSize(uri, sent);
  const label = labelOf(image.alt);
  const bar = viewerBarText({ title: image.title, alt: image.alt, index, count });
  const [stage, setStage] = useState<Size>({ width: 0, height: 0 });
  // The bar's height with its safe-area padding: the image at fit keeps clear of it and its fade, top and bottom.
  const [barHeight, setBarHeight] = useState(0);
  const frame = useMemo(() => frameOf(stage, natural, { width: 0, height: barHeight + FADE_REACH }), [stage, natural, barHeight]);
  // The only state a gesture touches is whether the image is at fit, set when that changes; a moving
  // finger only sets the animated values, so it never re-renders the page.
  const [atFit, setAtFit] = useState(true);
  const atFitShown = useRef(true);
  // Native from the start on a phone: setting a native value goes straight to the UI thread, where a
  // JS-side one makes Fabric commit the image's view again on every set (three per finger move).
  const translateX = useRef(new Animated.Value(0, VALUE_CONFIG)).current;
  const translateY = useRef(new Animated.Value(0, VALUE_CONFIG)).current;
  const scale = useRef(new Animated.Value(1, VALUE_CONFIG)).current;
  const stageRef = useRef<View>(null);
  // Gesture handlers are made once and read the latest of everything through this.
  const backdropClose = backdropCloses(Platform.OS === "web", useWindowDimensions().width, COMPOSER_WIDE_WIDTH);
  const live = useRef({ frame, index, count, onIndex, onClose, backdropClose, transform: FIT, origin: { x: 0, y: 0 } });
  live.current = { ...live.current, frame, index, count, onIndex, onClose, backdropClose };
  const gesture = useRef<Gesture | null>(null);
  const easing = useRef<Ease | null>(null);
  const lastTap = useRef<Tap | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showFit(transform: Transform): void {
    const fit = isAtFit(transform);
    if (fit === atFitShown.current) return;
    atFitShown.current = fit;
    setAtFit(fit);
  }

  /** Puts the image at a transform at once, following fingers: animated values only. */
  function place(next: Transform): void {
    live.current.transform = next;
    translateX.setValue(next.x);
    translateY.setValue(next.y);
    scale.setValue(next.scale);
  }

  /**
   * Eases the image to a transform (a tap, a button, a snap back), from where it is, even part way
   * through another ease; the bar's Fit / 1:1 follows once it is there.
   */
  function settle(next: Transform): void {
    const now = Date.now();
    const ease = { from: positionAt(easing.current, live.current.transform, now, SETTLE_MS), to: next, startedAt: now };
    easing.current = ease;
    live.current.transform = next;
    const timing = (value: Animated.Value, toValue: number) => Animated.timing(value, { toValue, duration: SETTLE_MS, easing: settleEasing, useNativeDriver: NATIVE_DRIVER });
    Animated.parallel([timing(translateX, next.x), timing(translateY, next.y), timing(scale, next.scale)]).start(({ finished }) => {
      // A native ease reports its end later: a newer ease may have started since.
      if (!finished || easing.current !== ease) return;
      easing.current = null;
      showFitRef.current(next);
    });
  }
  const settleRef = useRef(settle);
  settleRef.current = settle;
  const placeRef = useRef(place);
  placeRef.current = place;
  const showFitRef = useRef(showFit);
  showFitRef.current = showFit;

  /**
   * Stops an easing under a new touch and takes the image from where it is, not where it was heading.
   * Where it is comes from the easing's own curve: the native driver reports values only later.
   */
  function holdStill(): void {
    const moving = easing.current;
    if (moving === null) return;
    easing.current = null;
    translateX.stopAnimation();
    translateY.stopAnimation();
    scale.stopAnimation();
    placeRef.current(positionAt(moving, live.current.transform, Date.now(), SETTLE_MS));
  }

  /** A touch in stage coordinates, measured from the stage's centre. */
  function stagePoint(pageX: number, pageY: number): Point {
    const { origin, frame: bounds } = live.current;
    return { x: pageX - origin.x - bounds.stage.width / 2, y: pageY - origin.y - bounds.stage.height / 2 };
  }
  function pointsOf(event: GestureResponderEvent): Point[] {
    const touches = event.nativeEvent.touches;
    if (touches.length === 0) return [stagePoint(event.nativeEvent.pageX, event.nativeEvent.pageY)];
    return touches.map((touch) => stagePoint(touch.pageX, touch.pageY));
  }

  function onTap(at: Point): void {
    const tap = { at, time: Date.now() };
    const outcome = tapOutcome(lastTap.current, tap, live.current.transform, live.current.frame, live.current.backdropClose);
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    closeTimer.current = null;
    lastTap.current = outcome.kind === "zoom" ? null : tap;
    if (outcome.kind === "zoom") settleRef.current(outcome.transform);
    // Waits to see that this is not the first of a double-tap.
    else if (outcome.kind === "close") closeTimer.current = setTimeout(() => live.current.onClose(), DOUBLE_TAP_MS);
  }

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        holdStill();
        gesture.current = gestureStart(live.current.transform, pointsOf(event), Date.now());
      },
      onPanResponderMove: (event) => {
        if (gesture.current === null) return;
        const { transform: current, count: total, frame: bounds } = live.current;
        const step = gestureMove(gesture.current, current, pointsOf(event), total, bounds);
        gesture.current = step.gesture;
        if (step.transform !== null) placeRef.current(step.transform);
      },
      onPanResponderRelease: (_event, moved) => {
        const state = gesture.current;
        gesture.current = null;
        if (state === null) return;
        const { transform: current, index: at, count: total, frame: bounds } = live.current;
        const end = gestureEnd(state, current, moved, Date.now(), at, total, bounds);
        if (end.kind === "tap") onTap(end.at);
        else if (end.kind === "show") live.current.onIndex(end.index);
        else if (end.kind === "settle") settleRef.current(end.transform);
        // An ease just started updates the bar when it lands.
        if (easing.current === null) showFitRef.current(live.current.transform);
      },
      onPanResponderTerminate: () => {
        const state = gesture.current;
        gesture.current = null;
        if (state === null) return;
        if (!isZoomedIn(state.start)) settleRef.current(state.start);
        if (easing.current === null) showFitRef.current(live.current.transform);
      },
    }),
  ).current;

  useEffect(
    () => () => {
      if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    },
    [],
  );

  // The web's wheel (a trackpad pinch arrives as a wheel with ctrl held) and arrow and Escape keys.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const element = stageRef.current as unknown as WebElement | null;
    const page = (globalThis as { document?: WebDocument }).document;
    function onWheel(event: WebWheelEvent): void {
      event.preventDefault();
      const box = element?.getBoundingClientRect();
      if (box === undefined) return;
      holdStill();
      const at = { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };
      const delta = event.deltaMode === 1 ? event.deltaY * WHEEL_LINE : event.deltaY;
      const next = wheelAt(live.current.transform, delta, event.ctrlKey, at, live.current.frame);
      placeRef.current(next);
      showFitRef.current(next);
    }
    function onKey(event: WebKeyEvent): void {
      const { index: at, count: total } = live.current;
      if (event.key === "Escape") live.current.onClose();
      else if (event.key === "ArrowLeft" && at > 0) live.current.onIndex(at - 1);
      else if (event.key === "ArrowRight" && at < total - 1) live.current.onIndex(at + 1);
    }
    if (element !== null && typeof element.addEventListener === "function") element.addEventListener("wheel", onWheel, { passive: false });
    page?.addEventListener("keydown", onKey);
    return () => {
      if (element !== null && typeof element.removeEventListener === "function") element.removeEventListener("wheel", onWheel);
      page?.removeEventListener("keydown", onKey);
    };
  }, []);

  function onStageLayout(width: number, height: number): void {
    setStage({ width, height });
    stageRef.current?.measureInWindow((x, y) => {
      live.current.origin = { x, y };
    });
  }

  // The macOS desktop app's traffic lights sit over the window's top-left corner: the bar goes below their strip, which drags the window as the title bar would.
  const windowControls = useWindowControlsInset();
  const control = { minWidth: 44, height: 44, alignItems: "center" as const, justifyContent: "center" as const, borderRadius: 22 };
  const controlText = { color: VIEWER.text, fontSize: FONT_SIZE.body, fontWeight: "600" as const };

  return (
    <View style={{ flex: 1, backgroundColor: VIEWER.backdrop }}>
      <View
        ref={stageRef}
        onLayout={(event) => onStageLayout(event.nativeEvent.layout.width, event.nativeEvent.layout.height)}
        style={{ flex: 1, overflow: "hidden" }}
        {...responder.panHandlers}
      >
        {uri === null ? (
          <Text style={{ color: VIEWER.textMuted, fontSize: FONT_SIZE.small, textAlign: "center", marginTop: barHeight + SPACE.xl }}>Image not available</Text>
        ) : uri === undefined || frame.fitted.width === 0 ? null : (
          <Animated.View
            style={{
              position: "absolute",
              left: (stage.width - frame.fitted.width) / 2,
              top: (stage.height - frame.fitted.height) / 2,
              width: frame.fitted.width,
              height: frame.fitted.height,
              transform: [{ translateX }, { translateY }, { scale }],
            }}
          >
            <Image source={{ uri }} accessibilityLabel={label} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
          </Animated.View>
        )}
      </View>
      {/* Over the stage; touches between the controls pass through to it. */}
      <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0 }} onLayout={(event) => setBarHeight(event.nativeEvent.layout.height)}>
        <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: -FADE_REACH }}>
          {Array.from({ length: FADE_STEPS }, (_, step) => (
            <View key={step} style={{ flex: 1, backgroundColor: withAlpha(VIEWER.backdrop, FADE_ALPHA * (1 - (step / FADE_STEPS) ** 2)) }} />
          ))}
        </View>
        <SafeArea pointerEvents="box-none">
          {windowControls === 0 ? null : <View style={[{ height: windowControls }, WINDOW_DRAG]} />}
          <View
            pointerEvents="box-none"
            style={[{ height: BAR_HEIGHT, flexDirection: "row", alignItems: "center", paddingHorizontal: SPACE.xs }, windowControls === 0 ? null : WINDOW_NO_DRAG]}
          >
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={SPACE.xs} style={control}>
              <Text style={{ color: VIEWER.text, fontSize: FONT_SIZE.subtitle + 4 }}>✕</Text>
            </Pressable>
            <View pointerEvents="none" style={{ flex: 1, alignItems: "center", paddingHorizontal: SPACE.sm }}>
              {bar.heading === null ? null : (
                <Text numberOfLines={1} style={controlText}>
                  {bar.heading}
                </Text>
              )}
              <Text numberOfLines={1} style={bar.heading === null ? controlText : { color: VIEWER.textMuted, fontSize: FONT_SIZE.caption }}>
                {bar.caption}
              </Text>
            </View>
            {natural === null ? (
              <View style={control} />
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={atFit ? "Show at real size" : "Fit to screen"}
                onPress={() => settle(toggleRealSize(live.current.transform, live.current.frame))}
                hitSlop={SPACE.xs}
                style={control}
              >
                <Text style={controlText}>{atFit ? "1:1" : "Fit"}</Text>
              </Pressable>
            )}
          </View>
        </SafeArea>
      </View>
    </View>
  );
}
