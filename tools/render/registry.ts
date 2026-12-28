/** Component and fixture names with no React in them, so `tools/render.mjs --list` and its checks run in plain Node. */
import { FIXTURES as BOARD_FIXTURES } from "./fixtures/board";
import { SOURCES as CHAT_IMAGE_SOURCES } from "./fixtures/chat-images";
import { PLANS } from "./fixtures/plan";
import { FIXTURES as TICKET_CARD_FIXTURES } from "./fixtures/ticket-card";

export const FIXTURE_NAMES: Record<string, string[]> = {
  "ticket-card": Object.keys(TICKET_CARD_FIXTURES),
  board: Object.keys(BOARD_FIXTURES),
  "plan-card": Object.keys(PLANS),
  "plan-card-phone": Object.keys(PLANS),
  "ticket-view": Object.keys(PLANS),
  "plan-page": Object.keys(PLANS),
  "accept-card": Object.keys(PLANS),
  "delivery-sheet": ["long", "short"],
  "delivery-sheet-phone": ["long", "short"],
  "accept-sheet": ["before-desktop", "after-desktop", "before-phone", "after-phone"],
  "archived-footer": ["archived-owner", "archived-reviewer", "live-owner"],
  "chat-images": Object.keys(CHAT_IMAGE_SOURCES),
  "new-project": ["list", "git-only"],
  "accept-bar": ["before", "ready", "not-ready", "details"],
};
