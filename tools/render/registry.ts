/** Component and fixture names with no React in them, so `tools/render.mjs --list` and its checks run in plain Node. */
import { FIXTURES as TICKET_CARD_FIXTURES } from "./fixtures/ticket-card";

export const FIXTURE_NAMES: Record<string, string[]> = {
  "ticket-card": Object.keys(TICKET_CARD_FIXTURES),
};
