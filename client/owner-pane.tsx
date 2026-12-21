/**
 * A ticket beside the board (decision 6): the conversation of one of its
 * agents — the live owner, a subagent, or an archived agent read-only — or its
 * ticket, and a way back to the manager. Nothing is pinned above the chat (TR-026):
 * each open decision is a card under the message that asked it, and a delivered
 * ticket's Accept / Request changes sit in a row at the composer. A reopened round's owner has Close
 * round above its chat box (TR-229), as the Ticket tab's row has.
 * With the board hidden the ticket sits in its own panel beside, so the pane is the chat alone.
 * Opened by View plan (TR-061) it shows the Ticket tab, its Plan on top, and Back returns to where
 * View plan was pressed. Cards asked and agents recorded outside Paseo (in the ticket file) have no chat: they are
 * listed apart, above the chat or in place of it when no Paseo agent works the ticket.
 */
import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { Icon, useToast } from "@getpaseo/plugin/client/react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";

import { closeRound, loadTicket, tellAgent, type Card } from "../shared/contracts";
import { SCOPE_APPROVAL } from "../shared/decision-view";
import { withoutDecisionBlocks } from "../shared/reports";
import { offersSpecChange } from "../shared/spec-change";
import { isTrackerAgentId, type StoredDecision } from "../shared/state";
import type { TrackerAgent } from "../shared/tracker-cards";
import { AgentChat } from "./agent-chat";
import type { DeliveryRecord } from "./finished-cards";
import { AcceptanceCard, AcceptNow, RelaunchOwnerButton } from "./acceptance-card";
import { acceptanceReady, offersAcceptance } from "./card-calls";
import { rowButtonStyle } from "./control-colors";
import { Pressable } from "./focus";
import { askedElsewhere, openingPaneAgent, outsideAskCaption, paneAgents, paneAgentJob, paneOpening, paneStatus, recordedAgentRows, roleIcon, type PaneOpening } from "./pane-agents";
import { SectionHeading } from "./badges";
import { DecisionCard } from "./decision-card";
import { OptionChips } from "./option-chips";
import { KeyboardScrollView } from "./keyboard";
import { PaneHeader } from "./pane-header";
import { cacheViewOf } from "./cache-view";
import { useTicketRecords } from "./plan-card";
import { polled } from "./polling";
import { SpecChangeBox } from "./spec-change-box";
import { paneGutter, SPACE } from "./spacing";
import { TIPS } from "./ticket-actions";
import { TicketView } from "./ticket-view";
import { FONT_SIZE, labelLineHeightFor, lineHeightFor } from "./type-scale";
import { IconButton, Segmented } from "./ui";
import { AgentChips } from "./agent-chips";
import { KeptPane, useVisited } from "./kept-pane";
import { useActions } from "./use-actions";
import { useNow } from "./use-now";

const ACCEPT_NOTE = "Accept finishes the ticket, merging its work where the project merges. Request changes (in Details) sends your words to the owner, or starts a fresh one if none is alive.";
const ARCHIVED_NOTE = "Finished — this agent is archived; its conversation is read-only.";

const NO_RECORDS: readonly DeliveryRecord[] = [];

const NO_DECISIONS: readonly StoredDecision[] = [];

const NO_AGENTS: readonly TrackerAgent[] = [];

/**
 * What a session outside Paseo keeps in the ticket file: its open cards and the agents it recorded. `full` draws each
 * card whole, with its reply box (no Paseo agent works the ticket, so nothing else is in the pane); otherwise each is
 * its question and options, above the Paseo agent's chat.
 */
function OutsidePaseo({
  theme,
  compact,
  asks,
  agents,
  now,
  full,
  onAnswered,
}: {
  theme: PluginTheme;
  compact: boolean;
  asks: readonly StoredDecision[];
  agents: readonly TrackerAgent[];
  now: number;
  full: boolean;
  onAnswered: () => void;
}) {
  const { colors } = theme;
  const rows = recordedAgentRows(agents, now);
  return (
    <View style={{ gap: SPACE.sm }}>
      <SectionHeading theme={theme} icon="Globe" text="Outside Paseo" />
      {rows.map((row) => (
        <View key={row.name} style={{ flexDirection: "row", alignItems: "center", gap: SPACE.sm }}>
          <Icon name={row.icon} size={14} color={row.running ? colors.statusSuccess : colors.foregroundMuted} />
          <Text style={{ flexShrink: 1, color: colors.foreground, fontSize: FONT_SIZE.small }} numberOfLines={1}>
            {row.label}
          </Text>
          <Text style={{ flexShrink: 0, color: row.stale ? colors.statusWarning : colors.foregroundMuted, fontSize: FONT_SIZE.caption }} numberOfLines={1}>
            {row.detail}
          </Text>
        </View>
      ))}
      {asks.map((decision) =>
        full ? (
          <DecisionCard key={decision.key} decision={decision} theme={theme} compact={compact} showAgent answeredFrom="screen" onAnswered={onAnswered} />
        ) : (
          <View key={decision.key} style={{ gap: SPACE.xs }}>
            <Text style={{ color: colors.foreground, fontSize: FONT_SIZE.small }} numberOfLines={2}>
              {decision.question}
            </Text>
            <AskCaption theme={theme} caption={outsideAskCaption(decision, now)} />
            {decision.options.length === 0 ? (
              <Text style={{ color: colors.foregroundMuted, fontSize: FONT_SIZE.caption }}>Answer it in the Inbox.</Text>
            ) : (
              <OptionChips decision={decision} theme={theme} onOpen={() => undefined} onAnswered={onAnswered} />
            )}
          </View>
        ),
      )}
    </View>
  );
}

/** Who asked a card outside Paseo and when, in the warning colour once it is stale. */
function AskCaption({ theme, caption }: { theme: PluginTheme; caption: { text: string; stale: boolean } }) {
  return (
    <Text style={{ color: caption.stale ? theme.colors.statusWarning : theme.colors.foregroundMuted, fontSize: FONT_SIZE.caption }} numberOfLines={1}>
      {caption.text}
    </Text>
  );
}

export function OwnerPane({
  card,
  project,
  theme,
  compact,
  ticketBeside,
  backTo,
  planOpen = false,
  planRequest = 0,
  onBack,
  onLeavePlan = () => undefined,
  onOpenAgent,
  onChanged,
  onShowBoard,
  opening = 0,
}: {
  card: Card;
  project: string;
  theme: PluginTheme;
  compact: boolean;
  /** The ticket is drawn in a panel beside this pane: no Chat · Ticket switch. */
  ticketBeside: boolean;
  /** Where Back returns, as named on its button on a wide screen and read out on a phone: "Board" (TR-065). */
  backTo: string;
  /** Opened by View plan: the Ticket tab shows, and Back returns to where it was pressed. */
  planOpen?: boolean;
  /** View plan presses so far: each unfolds the Plan in the Ticket tab, as a past plan's ticket keeps it folded (TR-149). */
  planRequest?: number;
  onBack: () => void;
  /** The user switched from the plan to the chat. */
  onLeavePlan?: () => void;
  onOpenAgent: ((agentId: string) => void) | null;
  onChanged: () => void;
  /** Brings the hidden board back; null while it shows. */
  onShowBoard: (() => void) | null;
  /** Counts taps that opened a ticket: each starts the pane afresh, on the agent asking then (TR-096). */
  opening?: number;
}) {
  const tell = useRpc(tellAgent);
  const records = useTicketRecords(project, card.id);
  const queries = useQueryClient();
  // A plan answered anywhere (its card here, the board, the Ticket tab, Paseo's tab) leaves the open
  // decisions: its record is on the ticket by then, so the ticket is read at once, and until it is the
  // plan's line waits rather than read as answered in chat.
  const openPlans = card.decisions
    .filter((decision) => decision.id === SCOPE_APPROVAL && decision.status === "open")
    .map((decision) => decision.key)
    .join("\n");
  const seenPlans = useRef(openPlans);
  const [settling, setSettling] = useState(false);
  useEffect(() => {
    const closed = seenPlans.current.split("\n").some((key) => key !== "" && !openPlans.split("\n").includes(key));
    seenPlans.current = openPlans;
    if (!closed) return;
    setSettling(true);
    void queries.invalidateQueries({ queryKey: ["taro", "ticket", project, card.id] }).finally(() => setSettling(false));
  }, [openPlans, project, card.id, queries]);
  // Kept with the card it was chosen on: opening another ticket (its Answer → or Review →) starts on Chat, where its asks are answered.
  // A tap on the ticket already open is a new opening too: Review lands on the chat of whoever asks (TR-096).
  const openKey = `${card.id}#${opening}`;
  const [chosenTab, setTab] = useState<{ card: string; tab: "chat" | "ticket" } | null>(null);
  const tab = ticketBeside ? "chat" : planOpen ? "ticket" : chosenTab?.card !== openKey ? "chat" : chosenTab.tab;
  // Chat and Ticket stay mounted once shown for this card, so switching between them draws nothing new (TR-069).
  const tabsVisited = useVisited(`${card.id}:${tab}`);
  // Back from a plan returns to wherever View plan was pressed, which it does not name.
  const backLabel = planOpen ? "Back" : `Back to ${backTo}`;
  // Remembered with the card it was made on, so opening another ticket starts from its default agent.
  const [chosen, setChosen] = useState<{ card: string; agent: string } | null>(null);
  /** The status the shown agent's chat follows (TR-201): it sees a turn start or end before the board's next poll. */
  const [chatStatus, setChatStatus] = useState<{ agentId: string; status: string } | null>(null);
  const agents = useMemo(() => paneAgents(card), [card.owner, card.subagents, card.pastAgents]);
  const now = useNow();
  const chosenId = chosen?.card === openKey ? chosen.agent : null;
  // Who asked permission as the ticket opened is kept with that opening, so answering does not move the chat to the owner (TR-096).
  const askerId = card.permission?.agentId ?? null;
  const [openedOn, setOpenedOn] = useState<PaneOpening>(() => paneOpening(null, openKey, askerId));
  const current = paneOpening(openedOn, openKey, askerId);
  if (current !== openedOn) setOpenedOn(current);
  const shown = agents.find((agent) => agent.id === chosenId) ?? openingPaneAgent(agents, current.asker, card.parent !== null) ?? agents[0] ?? null;
  const inset = paneGutter(compact);
  // Changes sent end the delivery at once (TR-131), before the board reads the ticket back In Progress: kept for the card as it was then.
  const [changesSentOn, setChangesSentOn] = useState<string | null>(null);
  const deliveryEnded = changesSentOn === `${card.id}@${card.updatedAt ?? ""}`;
  const accepting = offersAcceptance(card) && !deliveryEnded;
  // A Queued ticket nobody owns yet takes a change of spec through the manager (TR-129).
  const specChangeable = offersSpecChange({ status: card.status, parent: card.parent, ownerRunning: card.owner !== null || card.ownerElsewhere !== null, paused: card.pause !== null });
  const shownAsks = useMemo(() => card.decisions.filter((decision) => decision.agentId === shown?.id), [card.decisions, shown?.id]);
  // Asked outside Paseo: no agent's chat holds these, so the pane lists them itself.
  const trackerAsks = useMemo(() => card.decisions.filter((decision) => isTrackerAgentId(decision.agentId)), [card.decisions]);
  // A permission or question another of the ticket's agents asked is answered in that agent's chat.
  const elsewhere = askedElsewhere(card, shown?.id ?? null, agents);
  // Close round (TR-229) is the ticket's detail flag: read, with the Ticket tab's cache, only for a top-level ticket being worked.
  const load = useRpc(loadTicket);
  const toast = useToast();
  const closePresses = useActions();
  const mayClose = card.parent === null && card.status !== "Done" && card.status !== "Cancelled" && card.status !== "Awaiting acceptance";
  // Read for every ticket: it also holds the agents recorded outside Paseo, which the board does not carry.
  const detail = useQuery({ queryKey: ["taro", "ticket", project, card.id], queryFn: () => load({ project, ticket: card.id }), ...polled(6_000) });
  const recorded = detail.data?.trackerAgents ?? NO_AGENTS;
  const outside = trackerAsks.length > 0 || recorded.length > 0;
  const closable = mayClose && detail.data?.closable === true && shown !== null && shown.live && shown.id === card.owner?.id;
  const close = useRpc(closeRound);
  const [closeTipOpen, setCloseTipOpen] = useState(false);
  // One press closes the round, as Park stops an owner in one press; Reopen undoes a mistaken one.
  const closeRoundLine = !closable ? null : (
    <IconButton
      icon="CircleCheck"
      label="Close round"
      showLabel
      theme={theme}
      disabled={closePresses.busy}
      state={closePresses.stateOf("close-round")}
      tip={{ text: TIPS.closeRound, onShow: setCloseTipOpen }}
      onPress={() => {
        setCloseTipOpen(false);
        closePresses.press("close-round", () => close({ project, ticket: card.id }), {
          onSuccess: (result) => {
            toast.show(result.message, { variant: "success" });
            void queries.invalidateQueries({ queryKey: ["taro", "ticket", project, card.id] });
            onChanged();
          },
        });
      }}
    />
  );
  const tabSwitch = (iconsOnly: boolean) => (
    <Segmented
      theme={theme}
      value={tab}
      iconsOnly={iconsOnly}
      options={[
        { value: "chat", label: "Chat", icon: "MessageSquare" },
        { value: "ticket", label: "Ticket", icon: "ClipboardList" },
      ]}
      onChange={(value: "chat" | "ticket") => {
        if (planOpen && value === "chat") onLeavePlan();
        setTab({ card: openKey, tab: value });
      }}
    />
  );
  // The delivery's panel is drawn in any chat of the ticket, live or finished, owner or subagent (TR-322).
  const deliveryOf = () => ({
    ticket: card.id,
    note: ACCEPT_NOTE,
    relaunch: card.owner === null && detail.data?.relaunchable === true ? <RelaunchOwnerButton card={card} project={project} theme={theme} onChanged={onChanged} /> : undefined,
    card: (
      <AcceptanceCard
        card={card}
        project={project}
        theme={theme}
        compact={compact}
        pinned
        onChanged={onChanged}
        onChangesSent={() => setChangesSentOn(`${card.id}@${card.updatedAt ?? ""}`)}
      />
    ),
    label: acceptanceReady(card) ? `${card.id} is ready to accept` : `${card.id} is not ready to accept`,
    ready: acceptanceReady(card),
    accept: <AcceptNow card={card} project={project} theme={theme} onChanged={onChanged} />,
  });
  return (
    <View style={{ flex: 1 }}>
      {/* On a phone one row holds Back, who it is, Chat / Ticket and Open: the chat keeps the screen (TR-031). */}
      <PaneHeader
        theme={theme}
        title={`${card.id} · ${card.title}`}
        subtitle={shown === null ? undefined : `${shown.label} · ${paneStatus(shown, chatStatus)}`}
        icon={shown === null ? "Bot" : roleIcon(shown)}
        compact={compact}
        // An arrow alone on a phone, the size of Open beside it, so the title keeps the row (TR-077); its target is still read out.
        leading={compact ? <IconButton icon="ArrowLeft" label={backLabel} theme={theme} onPress={onBack} /> : undefined}
      >
        {compact && !ticketBeside ? tabSwitch(true) : null}
        {shown !== null && onOpenAgent !== null ? <IconButton icon="ExternalLink" label="Open in Paseo" theme={theme} onPress={() => onOpenAgent(shown.id)} /> : null}
        {compact ? null : <IconButton icon="ArrowLeft" label={backLabel} showLabel theme={theme} onPress={onBack} />}
        {onShowBoard === null ? null : <IconButton icon="PanelRightOpen" label="Show the board" theme={theme} onPress={onShowBoard} />}
      </PaneHeader>
      {/* Nothing to show here (a phone, one agent) takes no height at all. */}
      {!(ticketBeside || compact) || (tab === "chat" && (agents.length > 1 || (shown !== null && outside) || (shown !== null && card.owner === null && card.ownerElsewhere !== null))) ? (
      <View style={{ paddingHorizontal: inset, paddingVertical: compact ? SPACE.xs : SPACE.sm, gap: SPACE.sm }}>
        {ticketBeside || compact ? null : tabSwitch(false)}
        {/* Archived agents here do not mean the work stopped: the current owner may run elsewhere. */}
        {tab === "chat" && shown !== null && card.owner === null && card.ownerElsewhere !== null ? (
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: FONT_SIZE.small }}>Its current owner runs on {card.ownerElsewhere}.</Text>
        ) : null}
        {tab === "chat" && agents.length > 1 ? (
          <AgentChips theme={theme} slim={compact} agents={agents} selectedId={shown?.id ?? null} now={now} onSelect={(agentId) => setChosen({ card: openKey, agent: agentId })} />
        ) : null}
        {tab === "chat" && shown !== null && outside ? <OutsidePaseo theme={theme} compact={compact} asks={trackerAsks} agents={recorded} now={now} full={false} onAnswered={onChanged} /> : null}
      </View>
      ) : null}
      <View style={{ flex: 1 }}>
        {tabsVisited.has(`${card.id}:ticket`) ? (
          <KeptPane key={`ticket:${card.id}`} shown={tab === "ticket"}>
            <TicketView project={project} ticket={card.id} theme={theme} planRequest={planOpen ? planRequest : 0} />
          </KeptPane>
        ) : null}
        {!tabsVisited.has(`${card.id}:chat`) ? null : (
          <KeptPane key={`chat:${card.id}`} shown={tab === "chat"}>
            {shown === null && outside ? (
              <KeyboardScrollView contentContainerStyle={{ padding: SPACE.lg, gap: SPACE.md }}>
                <OutsidePaseo theme={theme} compact={compact} asks={trackerAsks} agents={recorded} now={now} full onAnswered={onChanged} />
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: FONT_SIZE.small }}>
                  {card.ownerElsewhere !== null ? `Its owner runs on ${card.ownerElsewhere}.` : "No Paseo agent is working this ticket."}
                </Text>
              </KeyboardScrollView>
            ) : shown === null && specChangeable ? (
              <KeyboardScrollView contentContainerStyle={{ padding: SPACE.lg, gap: SPACE.md }}>
                <Text style={{ color: theme.colors.foregroundMuted, fontSize: FONT_SIZE.body, lineHeight: lineHeightFor(FONT_SIZE.body) }}>
                  {card.id} is queued: no owner has started yet. To change what it should do, tell the manager, and it updates the ticket before an owner starts.
                </Text>
                <SpecChangeBox project={project} ticket={card.id} theme={theme} compact={compact} onSent={onChanged} />
              </KeyboardScrollView>
            ) : shown === null ? (
              <Text style={{ color: theme.colors.foregroundMuted, padding: SPACE.lg }}>
                {card.ownerElsewhere !== null ? `Its owner runs on ${card.ownerElsewhere}.` : "No owner is running for this ticket."}
              </Text>
            ) : shown.live ? (
              <AgentChat
                key={shown.id}
                asker={{ kind: "ticket", ticket: card.id, role: shown.role }}
                agent={{ id: shown.id, updatedAt: shown.brief.updatedAt, pendingPermissions: shown.brief.pendingPermissions, status: shown.brief.status, turnStartedAt: shown.brief.turnStartedAt }}
                theme={theme}
                compact={compact}
                placeholder={`Talk to ${card.id}'s ${paneAgentJob(shown.role)}…`}
                picks={{ project }}
                onSend={(text, attachments, messageId, answersRequest) => tell({ agentId: shown.id, text, ...attachments, messageId, answersRequest })}
                transformText={withoutDecisionBlocks}
                onStatus={(status) => setChatStatus({ agentId: shown.id, status })}
                asks={{ decisions: shownAsks, onAnswered: onChanged }}
                records={shown.role === "owner" ? { project, ticket: card.id, plans: records?.plans ?? null, deliveries: records?.deliveries ?? NO_RECORDS, settling } : undefined}
                delivery={accepting ? deliveryOf() : undefined}
                context={{ used: shown.brief.contextUsedTokens, max: shown.brief.contextMaxTokens, cache: cacheViewOf(shown.brief) }}
                identity={shown.brief}
                actions={
                  elsewhere === null && closeRoundLine === null ? undefined : (
                    // Stacked when both apply: Close round on top, under its tooltip, then the question asked elsewhere.
                    <View style={{ width: "100%", alignItems: "flex-start", gap: SPACE.sm }}>
                      {closeRoundLine}
                      {elsewhere === null ? null : (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setChosen({ card: openKey, agent: elsewhere.agent.id })}
                          style={{ width: "100%", flexDirection: "row", alignItems: "center", gap: SPACE.sm }}
                        >
                          <Icon name={elsewhere.permission ? "KeyRound" : "Hand"} size={13} color={elsewhere.blocking ? theme.colors.statusWarning : theme.colors.foregroundMuted} />
                          <Text style={{ flex: 1, color: theme.colors.foreground, fontSize: FONT_SIZE.caption }} numberOfLines={1}>
                            {elsewhere.text}
                          </Text>
                          <View style={rowButtonStyle(theme.colors)}>
                            <Text style={{ color: theme.colors.accent, fontSize: FONT_SIZE.caption, lineHeight: labelLineHeightFor(FONT_SIZE.caption), fontWeight: "600" }}>Open {paneAgentJob(elsewhere.agent.role)}</Text>
                          </View>
                        </Pressable>
                      )}
                    </View>
                  )
                }
                actionsTip={closable && closeTipOpen ? TIPS.closeRound : null}
              />
            ) : (
              <AgentChat
                key={shown.id}
                asker={{ kind: "ticket", ticket: card.id, role: shown.role }}
                agent={{ id: shown.id, updatedAt: shown.brief.updatedAt, pendingPermissions: 0, status: shown.brief.status, turnStartedAt: shown.brief.turnStartedAt }}
                theme={theme}
                compact={compact}
                // Nothing is open on a finished agent, but what it asked and delivered keeps its finished cards (TR-149).
                transformText={withoutDecisionBlocks}
                asks={{ decisions: NO_DECISIONS, onAnswered: onChanged }}
                records={shown.role === "owner" ? { project, ticket: card.id, plans: records?.plans ?? null, deliveries: records?.deliveries ?? NO_RECORDS, settling } : undefined}
                readOnly={{ note: ARCHIVED_NOTE }}
                delivery={accepting ? deliveryOf() : undefined}
                context={{ used: shown.brief.contextUsedTokens, max: shown.brief.contextMaxTokens }}
              />
            )}
          </KeptPane>
        )}
      </View>
    </View>
  );
}
