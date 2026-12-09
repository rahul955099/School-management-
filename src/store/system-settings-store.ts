import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * School-wide configuration (non-secret).
 * DEVELOPMENT ONLY: persisted in this browser so the screen is usable without a backend.
 * In production these values live on the server, which is the only place they are enforced.
 */
export interface SystemSettings {
  attendanceThreshold: number;
  lateAfter: string;
  workingSaturdays: "none" | "alternate" | "all";
  lateFeePercent: number;
  graceDays: number;
  receiptPrefix: string;
  sessionTimeoutMins: number;
  maxLoginAttempts: number;
  minPasswordLength: number;
  require2faForAdmins: boolean;
  aiForStudents: boolean;
  aiForParents: boolean;
  aiChatRetentionDays: number;
  dateFormat: "dd MMM yyyy" | "dd/MM/yyyy";
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  attendanceThreshold: 75,
  lateAfter: "08:15",
  workingSaturdays: "alternate",
  lateFeePercent: 2,
  graceDays: 7,
  receiptPrefix: "RCPT",
  sessionTimeoutMins: 30,
  maxLoginAttempts: 5,
  minPasswordLength: 8,
  require2faForAdmins: true,
  aiForStudents: true,
  aiForParents: true,
  aiChatRetentionDays: 90,
  dateFormat: "dd MMM yyyy",
};

interface State {
  settings: SystemSettings;
  updatedAt?: string;
  updatedBy?: string;
  save: (s: SystemSettings, by: string) => void;
}

export const useSystemSettings = create<State>()(
  persist(
    (set) => ({
      settings: DEFAULT_SYSTEM_SETTINGS,
      save: (settings, by) => set({ settings, updatedAt: new Date().toISOString(), updatedBy: by }),
    }),
    { name: "acharya-system-settings", storage: createJSONStorage(() => localStorage), version: 1 },
  ),
);
