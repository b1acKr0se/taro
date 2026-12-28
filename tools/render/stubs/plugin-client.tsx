/** Stand-in for `@getpaseo/plugin/client`: `useRpc` answers from the fixture's handlers instead of a daemon. */
import type { PluginRpcContract, RpcInput, RpcOutput } from "@getpaseo/plugin";
import { useCallback } from "react";

export type RpcHandlers = Record<string, (input: unknown) => unknown>;

const slot = globalThis as { __renderRpc?: RpcHandlers };

export function useRpc<Contract extends PluginRpcContract<any, any>>(contract: Contract) {
  return useCallback(
    async (input: RpcInput<Contract>): Promise<RpcOutput<Contract>> => {
      const handler = slot.__renderRpc?.[contract.name];
      if (!handler) throw new Error(`render harness: the fixture has no answer for RPC ${contract.name}`);
      return contract.output.parseAsync(await handler(await contract.input.parseAsync(input)));
    },
    [contract],
  );
}

export function usePaseo(): never {
  throw new Error("render harness: usePaseo is not faked; this component needs the daemon path (see tools/render/README.md)");
}

export function useWorkspace(): null {
  return null;
}

export function useAgent(): null {
  return null;
}

export function openExternalUrl(url: string): void {
  console.log(`openExternalUrl ${url}`);
}
