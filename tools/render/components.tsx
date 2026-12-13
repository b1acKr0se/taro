/** The components the harness can mount: each lists its fixtures and draws one of them. Add a component here with a fixtures file. */
import type { ReactElement } from "react";
import { Text, View } from "react-native";

import { AcceptanceCard, AcceptNow } from "../../client/acceptance-card";
import { AcceptBar } from "../../client/accept-bar";
import { ProjectBoard } from "../../client/board";
import { DecisionCard } from "../../client/decision-card";
import { TicketCard } from "../../client/ticket-card";
import { TicketView } from "../../client/ticket-view";
import type { Card } from "../../shared/contracts";
import { FIXTURES as BOARD_FIXTURES, PROJECT, SUMMARY } from "./fixtures/board";
import { PLANS, TICKET, decision, detail } from "./fixtures/plan";
import { FIXTURES as TICKET_CARD_FIXTURES } from "./fixtures/ticket-card";
import { FIXTURE_NAMES } from "./registry";
import type { RpcHandlers } from "./stubs/plugin-client";
import { THEMES, type ThemeName } from "./theme";

export interface Mountable {
  fixtures: string[];
  /** The fixture's rendering, plus the RPC answers it needs. */
  mount(fixture: string, theme: ThemeName): { element: ReactElement; rpc: RpcHandlers };
  /** Drawing width in CSS pixels. */
  width: number;
  /** A fixed height, for a component that fills its parent (a board, a screen); left out, it takes its content's. */
  height?: number;
}

export const COMPONENTS: Record<string, Mountable> = {
  "ticket-card": {
    fixtures: FIXTURE_NAMES["ticket-card"] ?? [],
    width: 390,
    mount(fixture, theme) {
      const card: Card | undefined = TICKET_CARD_FIXTURES[fixture];
      if (!card) throw new Error(`no ticket-card fixture ${fixture}`);
      return { element: <TicketCard card={card} project="notes-app" theme={THEMES[theme]} compact selected={false} onOpen={() => {}} onChanged={() => {}} />, rpc: {} };
    },
  },
  board: {
    fixtures: FIXTURE_NAMES.board ?? [],
    width: 1500,
    height: 640,
    mount(fixture, theme) {
      const board = BOARD_FIXTURES[fixture];
      if (!board) throw new Error(`no board fixture ${fixture}`);
      return {
        element: <ProjectBoard summary={SUMMARY} theme={THEMES[theme]} compact={false} selectedTicket={null} onOpenTicket={() => {}} onOpenManager={() => {}} />,
        rpc: { "taro.board.load": () => board, "taro.stats.load": () => ({ tickets: [], managerIdleCompactions: 0 }) },
      };
    },
  },
  // TR-320 mockup: the chat with a reply last and the bar under it, or the Details sheet.
  "accept-bar": {
    fixtures: FIXTURE_NAMES["accept-bar"] ?? [],
    width: 390,
    mount(fixture, theme) {
      const card = TICKET_CARD_FIXTURES.default;
      if (!card) throw new Error("no ticket-card fixture default");
      const colors = THEMES[theme].colors;
      const bubble = (who: string, text: string) => (
        <View style={{ gap: 2, padding: 12 }}>
          <Text style={{ color: colors.foregroundMuted, fontSize: 11 }}>{who}</Text>
          <Text style={{ color: colors.foreground, fontSize: 14 }}>{text}</Text>
        </View>
      );
      const ready = fixture !== "not-ready";
      const bar = (
        <View style={{ padding: 12, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surface1, gap: 8 }}>
          <AcceptBar label={`${card.id} is ${ready ? "" : "not "}ready to accept`} ready={ready} accept={<AcceptNow card={card} project="notes-app" theme={THEMES[theme]} onChanged={() => {}} />} onDetails={() => {}} theme={THEMES[theme]} />
          <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10 }}>
            <Text style={{ color: colors.foregroundMuted, fontSize: 14 }}>Talk to {card.id}'s owner…</Text>
          </View>
        </View>
      );
      const chat = (
        <View style={{ backgroundColor: colors.surface0 }}>
          {bubble("You", "What does the search do on 10,000 notes?")}
          {bubble("Owner", "It answers in under a second: the index is built in the background, and a search never reads every note. Anything else to check before you accept?")}
        </View>
      );
      if (fixture === "before") {
        // Today: the card is drawn in the chat, under the newest delivering message, with the reply above it.
        return {
          element: (
            <View style={{ backgroundColor: colors.surface0 }}>
              {chat}
              <View style={{ padding: 12 }}>
                <AcceptanceCard card={card} project="notes-app" theme={THEMES[theme]} compact onChanged={() => {}} />
              </View>
              <View style={{ padding: 12, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surface1 }}>
                <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10 }}>
                  <Text style={{ color: colors.foregroundMuted, fontSize: 14 }}>Talk to {card.id}'s owner…</Text>
                </View>
              </View>
            </View>
          ),
          rpc: { "taro.ticket.load": () => detail("default") },
        };
      }
      if (fixture === "details") {
        return {
          element: (
            <View style={{ backgroundColor: colors.surface0, padding: 12, gap: 8 }}>
              <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: "600" }}>{card.id} · Delivery</Text>
              <AcceptanceCard card={card} project="notes-app" theme={THEMES[theme]} compact onChanged={() => {}} />
            </View>
          ),
          rpc: { "taro.ticket.load": () => detail("default") },
        };
      }
      return { element: <View style={{ backgroundColor: colors.surface0 }}>{chat}{bar}</View>, rpc: { "taro.ticket.load": () => detail("default") } };
    },
  },
  // The plan as a card in Needs you, with its Approve and Request changes buttons.
  "plan-card": {
    fixtures: FIXTURE_NAMES["plan-card"] ?? [],
    width: 560,
    mount(fixture, theme) {
      return {
        element: <DecisionCard decision={decision()} theme={THEMES[theme]} compact={false} onAnswered={() => {}} />,
        rpc: { "taro.ticket.load": () => detail(fixture) },
      };
    },
  },
  // View plan: the ticket's own view, its Plan section on top.
  "ticket-view": {
    fixtures: FIXTURE_NAMES["ticket-view"] ?? [],
    width: 720,
    height: 900,
    mount(fixture, theme) {
      return { element: <TicketView project={PROJECT} ticket={TICKET} theme={THEMES[theme]} />, rpc: { "taro.ticket.load": () => detail(fixture) } };
    },
  },
};
