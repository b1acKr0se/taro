/**
 * The acceptance bar above the message box: while a delivery waits, the ticket, whether it is ready,
 * Accept and Details. The full card opens from Details, so nothing about a delivery is ever drawn
 * in the chat, where a later reply would end up above it.
 */
import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/react-native";
import { useEffect, useRef, type ReactNode } from "react";
import { Platform, Text, View } from "react-native";

import { rowButtonStyle } from "./control-colors";
import { Pressable } from "./focus";
import { KeyboardRevealBoundary, useKeyboardOverlap } from "./keyboard";
import { FullScreenModal, SafeArea } from "./safe-area";
import { SPACE } from "./spacing";
import { withAlpha } from "./tint";
import { FONT_SIZE, labelLineHeightFor, lineHeightFor } from "./type-scale";
import { IconButton } from "./ui";

export function AcceptBar({ label, ready, accept, onDetails, theme }: { label: string; ready: boolean; accept: ReactNode; onDetails: () => void; theme: PluginTheme }) {
  const { colors } = theme;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, alignItems: "center" }}>
      <Icon name={ready ? "PackageCheck" : "PackageX"} size={13} color={ready ? colors.accent : colors.statusWarning} />
      <Text style={{ flex: 1, color: colors.foreground, fontSize: FONT_SIZE.caption }} numberOfLines={1}>
        {label}
      </Text>
      {ready ? accept : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`Details: ${label}`} style={rowButtonStyle(colors)} onPress={onDetails}>
        <Text style={{ color: colors.accent, fontSize: FONT_SIZE.caption, lineHeight: labelLineHeightFor(FONT_SIZE.caption), fontWeight: "600" }}>Details</Text>
      </Pressable>
    </View>
  );
}

/** The wide sheet's width, and its margin above and below: past the macOS traffic lights' 45 px strip (TR-321). */
const SHEET_WIDTH = 880;
const SHEET_MARGIN = 56;

interface WebKeyEvent {
  key: string;
}
interface WebDocument {
  addEventListener(type: string, listener: (event: WebKeyEvent) => void): void;
  removeEventListener(type: string, listener: (event: WebKeyEvent) => void): void;
}

/**
 * The full acceptance card in a sheet of Taro's own (TR-321): the host's titled sheet can be neither
 * widened nor given a fixed foot, and the card's Accept sat at the end of its scroll. Full screen on
 * a phone, a centred panel on a wide screen. The card scrolls inside it and keeps its buttons at the
 * foot (`pinned`); the sheet is drawn only while open, so the card's polling stops with it. A sheet
 * outside the host's keeps the keyboard off the foot itself, and Escape closes it on the web.
 */
export function DeliverySheet({
  title,
  open,
  onOpenChange,
  compact,
  theme,
  children,
}: {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  compact: boolean;
  theme: PluginTheme;
  children: ReactNode;
}) {
  const { colors } = theme;
  const frame = useRef<View>(null);
  const keyboard = useKeyboardOverlap(frame);
  const close = useRef(onOpenChange);
  close.current = onOpenChange;
  useEffect(() => {
    if (!open || Platform.OS !== "web") return undefined;
    const page = (globalThis as { document?: WebDocument }).document;
    const onKey = (event: WebKeyEvent) => {
      if (event.key === "Escape") close.current(false);
    };
    page?.addEventListener("keydown", onKey);
    return () => page?.removeEventListener("keydown", onKey);
  }, [open]);

  const sheet = (
    <View
      ref={frame}
      collapsable={false}
      style={{
        flex: compact ? 1 : undefined,
        // A definite height, so the card's scroll area has room to scroll in.
        height: compact ? undefined : "100%",
        width: "100%",
        maxWidth: compact ? undefined : SHEET_WIDTH,
        backgroundColor: colors.surface0,
        borderRadius: compact ? 0 : 12,
        borderWidth: compact ? 0 : 1,
        borderColor: colors.border,
        overflow: "hidden",
        paddingBottom: keyboard,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.sm, paddingLeft: SPACE.lg, paddingRight: SPACE.md, paddingVertical: SPACE.sm, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface1 }}>
        <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, color: colors.foreground, fontSize: FONT_SIZE.body, lineHeight: lineHeightFor(FONT_SIZE.body), fontWeight: "600" }}>
          {title}
        </Text>
        <IconButton icon="X" label="Close" theme={theme} onPress={() => onOpenChange(false)} />
      </View>
      <KeyboardRevealBoundary>{children}</KeyboardRevealBoundary>
    </View>
  );

  return (
    <FullScreenModal visible={open} transparent={!compact} animationType={compact ? "slide" : "fade"} onRequestClose={() => onOpenChange(false)}>
      {!open ? null : compact ? (
        <SafeArea style={{ flex: 1, backgroundColor: colors.surface0 }}>{sheet}</SafeArea>
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: SHEET_MARGIN, paddingHorizontal: SPACE.xl }}>
          {/* The dimmed page behind closes it, as a click outside a dialog does. */}
          <Pressable accessibilityRole="button" accessibilityLabel="Close the delivery" onPress={() => onOpenChange(false)} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: withAlpha(colors.surface0, 0.75) }} />
          {sheet}
        </View>
      )}
    </FullScreenModal>
  );
}
