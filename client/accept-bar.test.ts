/**
 * The acceptance bar (TR-320): a delivery is never drawn in the chat, where a later reply would end
 * up above it (the card sat at the end once its message left the loaded part of the chat, and moved
 * under a later `done:` reply). Accept sits in a bar above the message box and the full card opens
 * from Details. React Native that vitest cannot render, so this reads the source.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const chat = readFileSync(join(__dirname, "agent-chat.tsx"), "utf8");
const bar = readFileSync(join(__dirname, "accept-bar.tsx"), "utf8");
const transcript = chat.slice(chat.indexOf("<KeyboardRevealProvider"), chat.indexOf("</KeyboardRevealProvider>"));
const composer = chat.slice(chat.indexOf("<View style={styles.composer}>"));

describe("the acceptance card's place", () => {
  it("is nowhere in the transcript, whatever the loaded messages are", () => {
    expect(transcript).not.toMatch(/delivery/i);
    expect(chat.match(/delivery\.card/g)).toHaveLength(1);
    expect(chat).not.toMatch(/deliveryRow|deliveryTarget|measureDelivery|deliveryLast/);
  });

  it("is in the sheet Details opens, drawn only while open", () => {
    expect(chat).toMatch(/<DeliverySheet title="Delivery" open=\{detailsOpen\} onOpenChange=\{setDetailsOpen\} compact=\{compact\} note=\{delivery\.note\} theme=\{theme\}>\s*\{delivery\.card\}/);
    expect(bar).toMatch(/\{!open \? null : compact \?/);
    expect(chat).toMatch(/if \(delivery === undefined\) setDetailsOpen\(false\);/);
  });

  it("keeps Accept and Request changes… at the sheet's foot while the delivery scrolls, in a sheet wider than the host's (TR-321)", () => {
    const card = readFileSync(join(__dirname, "acceptance-card.tsx"), "utf8");
    const owner = readFileSync(join(__dirname, "owner-pane.tsx"), "utf8");
    // The sheet's card is the pinned one: the body in a ScrollView, the buttons in a foot outside it.
    expect(owner).toMatch(/<AcceptanceCard[^>]*\bpinned\b/s);
    expect(card).toMatch(/<ScrollView[^>]*>\s*\{body\}\s*<\/ScrollView>\s*<BottomSafeArea[^>]*>\s*<View[^>]*>\{footer\}/);
    // Taro's own sheet, as the host's titled sheet has neither a wider width nor a fixed foot.
    expect(bar).toMatch(/const SHEET_WIDTH = (\d+);/);
    expect(Number(/const SHEET_WIDTH = (\d+);/.exec(bar)?.[1])).toBeGreaterThanOrEqual(800);
    expect(bar).not.toContain("@getpaseo/plugin/client/react-native\";\nimport { Modal");
    expect(bar).toContain("<FullScreenModal");
    expect(bar).toContain("useKeyboardOverlap(frame)");
    // Escape is the modal's own (the top one only): a listener here would also close the sheet under a viewer opened from it.
    expect(bar).not.toMatch(/key === "Escape"|addEventListener/);
    // A short delivery is not stretched to the window's height.
    expect(bar).toContain("maxHeight: compact ? undefined");
  });

  it("is a bar above the message box whenever a delivery waits, not only while a card is off screen", () => {
    const row = composer.slice(0, composer.indexOf("places?.first === null"));
    expect(row).toMatch(/delivery === undefined \? null : \(/);
    expect(row).not.toContain("firstOnScreen");
    expect(row).toContain("<AcceptBar ticket={delivery.ticket} label={delivery.label} ready={delivery.ready} accept={delivery.accept} relaunch={delivery.relaunch} onDetails={() => setDetailsOpen(true)}");
  });

  it("offers Accept only when ready, and Details always", () => {
    expect(bar).toContain("{ready ? accept : null}");
    expect(bar).toMatch(/accessibilityLabel=\{`Details: \$\{label\}`\}/);
  });

  it("is the question card's frame (TR-324): the explanation lives in the Details sheet, and only the owner-gone reason stays inline", () => {
    expect(bar).toContain("Delivery · ${ticket}");
    expect(bar).toContain("borderRadius: 10");
    expect(bar).not.toContain("Accept finishes");
    expect(bar).not.toMatch(/\bnote\b[^\n]*Text style=\{small\}/);
    expect(bar).toMatch(/note === undefined \? null : <Text/);
    expect(bar).toContain("Its owner is archived.");
  });

  it("leaves a past delivery its finished line under its message, with no live row to skip", () => {
    expect(chat).toMatch(/deliveryCards\(agentRows, records\.deliveries, null\)/);
  });

  it("also ends an archived agent's chat, in the reading width, and offers Relaunch only with no owner and a relaunchable ticket (TR-322)", () => {
    const chat = readFileSync(join(__dirname, "agent-chat.tsx"), "utf8");
    const archived = chat.slice(chat.indexOf("readOnly !== undefined ? ("), chat.indexOf("styles.readOnly}>"));
    expect(archived).toContain("<AcceptBar ticket={delivery.ticket} label={delivery.label}");
    expect(archived).toContain("maxWidth: CHAT_MAX_WIDTH");
    const pane = readFileSync(join(__dirname, "owner-pane.tsx"), "utf8");
    expect(pane).toContain("card.owner === null && detail.data?.relaunchable === true ? <RelaunchOwnerButton");
    expect(pane.match(/delivery=\{accepting \? deliveryOf\(\) : undefined\}/g)).toHaveLength(2);
  });
});
