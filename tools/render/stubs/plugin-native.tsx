/** Stand-in for `@getpaseo/plugin/client/react-native`: real lucide glyphs (Paseo draws lucide too), plain web views for the rest. */
import * as lucide from "lucide-react";
import { createElement, type ReactNode } from "react";
import { ScrollView as NativeScrollView, TextInput as NativeTextInput, View } from "react-native";

export const ScrollView = NativeScrollView;
export const TextInput = NativeTextInput;

export function Icon({ name, size = 16, color }: { name: string; size?: number; color?: string }) {
  const glyph = (lucide as unknown as Record<string, unknown>)[name] as React.ComponentType<{ size: number; color?: string }> | undefined;
  if (!glyph) {
    console.log(`render harness: no lucide icon named ${name}`);
    return <View style={{ width: size, height: size, borderWidth: 1, borderColor: "#e11d48" }} />;
  }
  return createElement(glyph, color === undefined ? { size } : { size, color });
}

export function useToast() {
  const show = (message: string) => console.log(`toast ${message}`);
  return { show, error: show };
}

export function Modal({ open, children }: { title: string; open: boolean; children: ReactNode }) {
  return open ? <View>{children}</View> : null;
}
Modal.Content = function ModalContent({ children }: { children: ReactNode }) {
  return <View>{children}</View>;
};

export function useRevealedText(text: string): string {
  return text;
}

export async function copyText(): Promise<void> {}
