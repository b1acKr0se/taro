/** The components the harness can mount: each lists its fixtures and draws one of them. Add a component here with a fixtures file. */
import type { ReactElement } from "react";

import { ProjectBoard } from "../../client/board";
import { DecisionCard } from "../../client/decision-card";
import { PlanBody } from "../../client/plan-body";
import { TicketCard } from "../../client/ticket-card";
import { TicketView } from "../../client/ticket-view";
import type { Card } from "../../shared/contracts";
import { parsePlan } from "../../shared/plan";
import { planEyebrow } from "../../shared/plan-layout";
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
  // The plan as a page alone, as wide as a wide pane: its screens' mockups side by side, Out of scope beside How I'll prove it.
  "plan-page": {
    fixtures: FIXTURE_NAMES["plan-page"] ?? [],
    width: 760,
    mount(fixture, theme) {
      const ticket = detail(fixture);
      const plan = parsePlan(ticket.plan);
      if (plan === null) throw new Error(`plan fixture ${fixture} is not in the template's shape`);
      return { element: <PlanBody plan={plan} theme={THEMES[theme]} mockups={ticket.mockups} eyebrow={planEyebrow(TICKET, PLANS[fixture]?.complexity === "high" ? "high" : "medium")} />, rpc: {} };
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
