import type { Services } from "./contracts";

/**
 * Single entry point for data access. UI code imports `services` from here and never
 * reaches into ./mock or ./api directly.
 *
 * The implementation is loaded with a dynamic import, so a production build with
 * VITE_USE_MOCK_API=false never ships the sample database or mock auth.
 */
export const USE_MOCK_API = (import.meta.env.VITE_USE_MOCK_API ?? "true") !== "false";

export const services: Services = USE_MOCK_API
  ? (await import("./mock")).mockServices
  : (await import("./api")).apiServices;

export * from "./contracts";
