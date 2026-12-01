/// <reference lib="dom" />
/** Runs in the browser: mounts the component named by `window.__render` with the fixture's RPC answers. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { View } from "react-native";

import { COMPONENTS } from "./components";
import { THEMES, type ThemeName } from "./theme";

const request = (window as unknown as { __render: { component: string; fixture: string; theme: ThemeName } }).__render;
const component = COMPONENTS[request.component];
if (!component) throw new Error(`no component ${request.component}`);
const { element, rpc } = component.mount(request.fixture, request.theme);
(globalThis as { __renderRpc?: unknown }).__renderRpc = rpc;
const root = document.getElementById("root") as HTMLElement;
root.style.cssText = `width:${component.width}px;${component.height === undefined ? "" : `height:${component.height}px;display:flex;flex-direction:column;`}padding:16px;box-sizing:border-box;background:${THEMES[request.theme].colors.surface1}`;
createRoot(root).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <View>{element}</View>
  </QueryClientProvider>,
);
(window as unknown as { __rendered: boolean }).__rendered = true;
