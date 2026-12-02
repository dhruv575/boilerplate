import { ComponentSheet } from "../../canvas/ComponentSheet";

// Dev only (not in production route config). Browser-only: rendered after hydration.
export const clientLoader = () => null;
clientLoader.hydrate = true as const;
export function HydrateFallback() {
  return null;
}

export default ComponentSheet;
