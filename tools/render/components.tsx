/** The components the harness can mount: each lists its fixtures and draws one of them. Add a component here with a fixtures file. */
import type { ReactElement } from "react";

import { AcceptanceCard } from "../../client/acceptance-card";
import { ProjectBoard } from "../../client/board";
import { DecisionCard } from "../../client/decision-card";
import { PlanBody } from "../../client/plan-body";
import { PlanDecision, usePlanMarks } from "../../client/plan-card";
import { TicketCard } from "../../client/ticket-card";
import { TicketView } from "../../client/ticket-view";
import type { Card, MockupsView, TicketDetailView } from "../../shared/contracts";
import { parsePlan, type ParsedPlan } from "../../shared/plan";
import { planEyebrow } from "../../shared/plan-layout";
import { FIXTURES as BOARD_FIXTURES, PROJECT, SUMMARY } from "./fixtures/board";
import { PLANS, TICKET, decision, delivered, detail } from "./fixtures/plan";
import { card as ticketCard, FIXTURES as TICKET_CARD_FIXTURES } from "./fixtures/ticket-card";
import { FIXTURE_NAMES } from "./registry";
import type { RpcHandlers } from "./stubs/plugin-client";
import { THEMES, type ThemeName } from "./theme";
import type { PluginTheme } from "@getpaseo/plugin";

/** A plan page with its change marks, for `plan-page` (a hook, so a component of its own). */
function MarkedPlanPage(props: { plan: ParsedPlan; previous: TicketDetailView["previousPlan"]; theme: PluginTheme; mockups: MockupsView | null; eyebrow: string }) {
  const marks = usePlanMarks(props.plan, props.previous);
  return <PlanBody plan={props.plan} marks={marks} theme={props.theme} mockups={props.mockups} eyebrow={props.eyebrow} />;
}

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
  // The same card as a ticket on a phone's board: compact and brief, its ticket on top, the summary cut to three lines.
  "plan-card-phone": {
    fixtures: FIXTURE_NAMES["plan-card-phone"] ?? [],
    width: 358,
    mount(fixture, theme) {
      return {
        element: (
          <PlanDecision decision={decision()} theme={THEMES[theme]} compact brief head={`${TICKET} · Speed up the notes search`} onAnswered={() => {}}>
            {null}
          </PlanDecision>
        ),
        rpc: { "taro.ticket.load": () => detail(fixture) },
      };
    },
  },
  // The plan as a page alone, as wide as a wide pane: its screens' mockups side by side, Out of scope beside How I'll prove it;
  // a fixture with a previous plan is marked against it, as View plan marks a plan asked again.
  "plan-page": {
    fixtures: FIXTURE_NAMES["plan-page"] ?? [],
    width: 760,
    mount(fixture, theme) {
      const ticket = detail(fixture);
      const plan = parsePlan(ticket.plan);
      if (plan === null) throw new Error(`plan fixture ${fixture} is not in the template's shape`);
      const eyebrow = planEyebrow(TICKET, PLANS[fixture]?.complexity === "high" ? "high" : "medium");
      return { element: <MarkedPlanPage plan={plan} previous={ticket.previousPlan} theme={THEMES[theme]} mockups={ticket.mockups} eyebrow={eyebrow} />, rpc: {} };
    },
  },
  // The Accept card in the owner's chat: a low ticket's delivery summary, then its plan, which was never asked on a card.
  "accept-card": {
    fixtures: FIXTURE_NAMES["accept-card"] ?? [],
    width: 560,
    mount(fixture, theme) {
      const card = ticketCard({ id: TICKET, title: "Speed up the notes search", status: "Awaiting acceptance", column: "needs-you", labels: ["complexity-low"], complexity: "low", pullRequest: "https://github.com/example/notes-app/pull/42", pullRequestState: "open" });
      return {
        element: <AcceptanceCard card={card} project={PROJECT} theme={THEMES[theme]} compact={false} onChanged={() => {}} />,
        rpc: { "taro.ticket.load": () => delivered(fixture) },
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
