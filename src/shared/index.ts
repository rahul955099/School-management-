/**
 * Shared, framework-free code: the seed of packages/shared in the planned monorepo
 * (apps/web, apps/api, apps/mobile). Nothing here may import React, the DOM or app code
 * ("@/..."); ESLint enforces this so the folder can move without edits.
 *
 * Existing app imports are unchanged: @/lib/validation and @/constants re-export from here.
 */
export * from "./validation/primitives";
export * from "./constants/phone";
export * from "./schemas/pagination";
export * from "./schemas/auth";
export * from "./constants/permissions";
