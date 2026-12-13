/**
 * The acceptance bar above the message box: while a delivery waits, the ticket, whether it is ready,
 * Accept and Details. The full card opens from Details, so nothing about a delivery is ever drawn
 * in the chat, where a later reply would end up above it.
 */
import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, Modal } from "@getpaseo/plugin/client/react-native";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { rowButtonStyle } from "./control-colors";
import { Pressable } from "./focus";
import { KeyboardRevealBoundary } from "./keyboard";
import { SPACE } from "./spacing";
import { FONT_SIZE, labelLineHeightFor } from "./type-scale";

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

/**
 * The full acceptance card in the host's titled sheet. It is drawn only while open, so its polling
 * stops with it; the Request changes box in it is placed by the host's sheet, not by a chat's scroll.
 */
export function DeliverySheet({ title, open, onOpenChange, children }: { title: string; open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode }) {
  return (
    <Modal title={title} open={open} onOpenChange={onOpenChange}>
      <Modal.Content contentContainerStyle={{ padding: SPACE.lg, gap: SPACE.md }}>{open ? <KeyboardRevealBoundary>{children}</KeyboardRevealBoundary> : null}</Modal.Content>
    </Modal>
  );
}
