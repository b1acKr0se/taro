/**
 * The acceptance bar above the message box: while a delivery waits, the ticket, whether it is ready,
 * Accept and Details. The full card opens from Details, so nothing about a delivery is ever drawn
 * in the chat, where a later reply would end up above it.
 */
import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/react-native";
import { useRef, type ReactNode } from "react";
import { Text, View } from "react-native";

import { rowButtonStyle } from "./control-colors";
import { Pressable } from "./focus";
import { KeyboardRevealBoundary, useKeyboardOverlap } from "./keyboard";
import { FullScreenModal, SafeArea } from "./safe-area";
import { SPACE } from "./spacing";
import { withAlpha } from "./tint";
import { FONT_SIZE, labelLineHeightFor, lineHeightFor } from "./type-scale";
import { IconButton } from "./ui";

/**
 * The delivery panel above the message box (TR-322): an accent rule and a header of its own, so it does
 * not read as a question or approval card, laid out like the question card (TR-324). `relaunch` is given only while no
 * owner is alive, with the reason beside it; what Accept and Request changes do is in the sheet.
 */
export function AcceptBar({
  ticket,
  label,
  ready,
  accept,
  onDetails,
  relaunch,
  theme,
}: {
  ticket: string;
  label: string;
  ready: boolean;
  accept: ReactNode;
  onDetails: () => void;
  relaunch?: ReactNode;
  theme: PluginTheme;
}) {
  const { colors } = theme;
  const tone = ready ? colors.accent : colors.statusWarning;
  const small = { color: colors.foregroundMuted, fontSize: FONT_SIZE.caption, lineHeight: lineHeightFor(FONT_SIZE.caption) };
  // The question card's frame (head, line, buttons) in the delivery's own colour, so it reads as that card's sibling (TR-324).
  return (
    <View style={{ borderWidth: 1, borderColor: withAlpha(tone, 0.55), borderRadius: 10, padding: SPACE.md, gap: SPACE.sm, backgroundColor: withAlpha(tone, 0.08) }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.sm }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tone }} />
        <Text style={{ flex: 1, color: colors.foregroundMuted, fontSize: FONT_SIZE.caption, fontWeight: "600" }} numberOfLines={1}>
          {`Delivery · ${ticket}`}
        </Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: SPACE.sm }}>
        <View style={{ width: 14, paddingTop: (lineHeightFor(FONT_SIZE.body) - 13) / 2 }}>
          <Icon name={ready ? "PackageCheck" : "PackageX"} size={13} color={tone} />
        </View>
        <Text style={{ flex: 1, minWidth: 0, color: colors.foreground, fontSize: FONT_SIZE.body, fontWeight: "600", lineHeight: lineHeightFor(FONT_SIZE.body) }}>
          {ready ? "Ready to accept" : "Not ready to accept"}
        </Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, alignItems: "center" }}>
        {ready ? accept : null}
        <Pressable accessibilityRole="button" accessibilityLabel={`Details: ${label}`} style={rowButtonStyle(colors)} onPress={onDetails}>
          <Text style={{ color: colors.accent, fontSize: FONT_SIZE.caption, lineHeight: labelLineHeightFor(FONT_SIZE.caption), fontWeight: "600" }}>Details</Text>
        </Pressable>
      </View>
      {relaunch === undefined || relaunch === null ? null : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.sm }}>
          {relaunch}
          <Text style={[small, { flex: 1, minWidth: 160 }]}>Its owner is archived. A fresh one picks up from the ticket to answer questions or rework.</Text>
        </View>
      )}
    </View>
  );
}

/** The wide sheet's width, and its margin above and below: past the macOS traffic lights' 45 px strip (TR-321). */
const SHEET_WIDTH = 880;
const SHEET_MARGIN = 56;

/**
 * The full acceptance card in a sheet of Taro's own (TR-321): the host's titled sheet can be neither
 * widened nor given a fixed foot, and the card's Accept sat at the end of its scroll. Full screen on
 * a phone, a centred panel on a wide screen. The card scrolls inside it and keeps its buttons at the
 * foot (`pinned`); the sheet is drawn only while open, so the card's polling stops with it. A sheet
 * outside the host's keeps the keyboard off the foot itself; Escape on the web closes only the top modal, through `onRequestClose`, so a viewer opened from the card closes alone.
 */
export function DeliverySheet({
  title,
  open,
  onOpenChange,
  compact,
  note,
  theme,
  children,
}: {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  compact: boolean;
  note?: string | undefined;
  theme: PluginTheme;
  children: ReactNode;
}) {
  const { colors } = theme;
  const frame = useRef<View>(null);
  const keyboard = useKeyboardOverlap(frame);
  const sheet = (
    <View
      ref={frame}
      collapsable={false}
      style={{
        flex: compact ? 1 : undefined,
        // As tall as the delivery, up to the window: a short one is not a sheet of empty space (TR-321).
        maxHeight: compact ? undefined : "100%",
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
      {note === undefined ? null : <Text style={{ color: colors.foregroundMuted, fontSize: FONT_SIZE.caption, lineHeight: lineHeightFor(FONT_SIZE.caption), paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm }}>{note}</Text>}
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
