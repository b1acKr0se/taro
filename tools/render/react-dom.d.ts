/** @types/react-dom is not installed; the harness uses only createRoot. */
declare module "react-dom/client" {
  export function createRoot(container: Element): { render(node: import("react").ReactNode): void };
}
