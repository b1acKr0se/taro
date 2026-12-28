/** The components the harness can mount: each lists its fixtures and draws one of them. Add a component here with a fixtures file. */
import type { ReactElement } from "react";
import { ScrollView, Text, View } from "react-native";

import { AcceptanceCard, AcceptNow, RelaunchOwnerButton } from "../../client/acceptance-card";
import { AcceptBar, DeliverySheet } from "../../client/accept-bar";
import { ProjectBoard } from "../../client/board";
import { NewProject } from "../../client/new-project";
import { DecisionCard } from "../../client/decision-card";
import { Markdown } from "../../client/markdown";
import { PlanBody } from "../../client/plan-body";
import { PlanDecision, usePlanMarks } from "../../client/plan-card";
import { TicketCard } from "../../client/ticket-card";
import { TicketView } from "../../client/ticket-view";
import type { Card, MockupsView, TicketDetailView } from "../../shared/contracts";
import { parsePlan, type ParsedPlan } from "../../shared/plan";
import { planEyebrow } from "../../shared/plan-layout";
import { FIXTURES as BOARD_FIXTURES, PROJECT, SUMMARY } from "./fixtures/board";
import { SOURCES as CHAT_IMAGE_SOURCES } from "./fixtures/chat-images";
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

/** A delivery long enough that the sheet scrolls, as a real one does. */
const LONG_DELIVERY = [
  "FINAL 2026-12-13T10:00Z",
  "",
  "## What changed",
  ...Array.from({ length: 14 }, (_, index) => `- Search item ${index + 1}: the list narrows as you type, and a note keeps its place when the query clears.`),
  "",
  "## How it was checked",
  ...Array.from({ length: 10 }, (_, index) => `- Check ${index + 1}: ten thousand notes answer in under a second on a phone and a desktop.`),
].join("\n");

function sheetComponent(width: number, height: number, compact: boolean): Mountable {
  return {
    fixtures: ["long", "short"],
    width,
    height,
    mount(fixture, theme) {
      const card = TICKET_CARD_FIXTURES.default;
      if (!card) throw new Error("no ticket-card fixture default");
      const base = detail("default");
      return {
        element: (
          <DeliverySheet title="Delivery" open onOpenChange={() => {}} compact={compact} note="Accept finishes the ticket, merging its work where the project merges. Request changes sends your words to the owner, or starts a fresh one if none is alive." theme={THEMES[theme]}>
            <AcceptanceCard card={card} project="notes-app" theme={THEMES[theme]} compact={compact} pinned onChanged={() => {}} />
          </DeliverySheet>
        ),
        rpc: { "taro.ticket.load": () => (fixture === "long" ? { ...base, finalSummary: LONG_DELIVERY } : base) },
      };
    },
  };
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
  // TR-321: the real Delivery sheet, open, on a desktop and on a phone.
  "delivery-sheet": sheetComponent(1100, 700, false),
  "delivery-sheet-phone": sheetComponent(390, 760, true),
  // TR-321 mockup: the delivery sheet, its buttons at the end of the scroll (before) or pinned under it (after), on a desktop and a phone.
  "accept-sheet": {
    fixtures: FIXTURE_NAMES["accept-sheet"] ?? [],
    width: 940,
    mount(fixture, theme) {
      const card = TICKET_CARD_FIXTURES.default;
      if (!card) throw new Error("no ticket-card fixture default");
      const colors = THEMES[theme].colors;
      const phone = fixture.endsWith("phone");
      const pinned = fixture.startsWith("after");
      const width = phone ? 390 : pinned ? 880 : 480;
      const height = phone ? 640 : 560;
      const inner = <AcceptanceCard card={card} project="notes-app" theme={THEMES[theme]} compact={phone} onChanged={() => {}} pinned={pinned} />;
      return {
        element: (
          <View style={{ width, height, backgroundColor: colors.surface0, borderWidth: 1, borderColor: colors.border, borderRadius: 12, overflow: "hidden" }}>
            <View style={{ padding: 14, borderBottomWidth: 1, borderColor: colors.border }}>
              <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: "600" }}>Delivery</Text>
            </View>
            {pinned ? inner : <ScrollView contentContainerStyle={{ padding: 16 }}>{inner}</ScrollView>}
          </View>
        ),
        rpc: { "taro.ticket.load": () => ({ ...detail("default"), finalSummary: LONG_DELIVERY }) },
      };
    },
  },
  // TR-322: the foot of an archived owner's or reviewer's chat, and a live owner's, with the delivery panel.
  "archived-footer": {
    fixtures: FIXTURE_NAMES["archived-footer"] ?? [],
    width: 390,
    mount(fixture, theme) {
      const card = TICKET_CARD_FIXTURES.default;
      if (!card) throw new Error("no ticket-card fixture default");
      const colors = THEMES[theme].colors;
      const archived = fixture !== "live-owner";
      const who = fixture === "archived-reviewer" ? "Reviewer" : "Owner";
      return {
        element: (
          <View style={{ backgroundColor: colors.surface0 }}>
            <View style={{ padding: 12, gap: 2 }}>
              <Text style={{ color: colors.foregroundMuted, fontSize: 11 }}>{who}</Text>
              <Text style={{ color: colors.foreground, fontSize: 14 }}>{who === "Owner" ? "Delivered: the pull request is ready and the checks pass." : "Review done: no blocking findings; two nits noted."}</Text>
            </View>
            <View style={{ padding: 12, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surface1, gap: 8 }}>
              <AcceptBar
                label={`${card.id} is ready to accept`}
                ready
                relaunch={archived ? <RelaunchOwnerButton card={card} project="notes-app" theme={THEMES[theme]} onChanged={() => {}} /> : undefined}
                accept={<AcceptNow card={card} project="notes-app" theme={THEMES[theme]} onChanged={() => {}} />}
                onDetails={() => {}}
                theme={THEMES[theme]}
              />
              <Text style={{ color: colors.foregroundMuted, fontSize: 13 }}>{archived ? `Finished — this ${who.toLowerCase()} is archived; its conversation is read-only.` : `Talk to ${card.id}'s owner…`}</Text>
            </View>
          </View>
        ),
        rpc: { "taro.ticket.load": () => detail("default") },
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
  // TR-327: images in a chat message at their natural size, shrunk to the maximum, with and without a real caption.
  "chat-images": {
    fixtures: FIXTURE_NAMES["chat-images"] ?? [],
    width: 390,
    mount(fixture, theme) {
      const colors = THEMES[theme].colors;
      return {
        element: (
          <View style={{ backgroundColor: colors.surface0, padding: 12 }}>
            <Markdown source={CHAT_IMAGE_SOURCES[fixture] ?? ""} theme={THEMES[theme]} onOpenLink={() => {}} />
          </View>
        ),
        rpc: {},
      };
    },
  },
  // TR-330: Add project, its picker listing a Paseo folder that is not a git repository yet. Press "munchie" to reach its review page.
  "new-project": {
    fixtures: FIXTURE_NAMES["new-project"] ?? [],
    width: 760,
    height: 700,
    mount(fixture, theme) {
      const projects = [
        { paseoProjectId: "prj_munchie", name: "munchie", repoPath: "/home/user/code/munchie", isGitRepository: false, remoteUrl: null, defaultBranch: "main", lastActiveAt: null, taroProject: null },
        { paseoProjectId: "prj_shop", name: "shop", repoPath: "/home/user/code/shop", isGitRepository: true, remoteUrl: "git@github.com:acme/shop.git", defaultBranch: "main", lastActiveAt: "2026-12-20T10:00:00Z", taroProject: null },
      ];
      return {
        element: <NewProject theme={THEMES[theme]} compact={false} hidden={[]} onShown={() => {}} onOpenProject={() => {}} onCreating={() => {}} />,
        rpc: {
          "taro.paseo-projects.list": () => ({ projects: fixture === "git-only" ? projects.slice(1) : projects, template: null, takenPrefixes: [] }),
          "taro.models.list": () => ({ models: [{ id: "claude/claude-opus-5-5", label: "Claude Opus 5.5", modelLabel: "Opus 5.5", thinkingOptions: [], defaultThinking: "" }] }),
          "taro.prerequisites.check": () => ({ checks: [] }),
          "taro.project.onboard.check": () => ({ problems: {} }),
          "taro.project.merge-methods": () => ({ allowed: null }),
        },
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
