/** The components the harness can mount: each lists its fixtures and draws one of them. Add a component here with a fixtures file. */
import type { ReactElement } from "react";

import { TicketCard } from "../../client/ticket-card";
import type { Card } from "../../shared/contracts";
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
};
