import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { MockTest, MockTestResult } from "@/types";

/**
 * Holds the in-progress mock test and the latest result. Persisted to
 * sessionStorage (non-sensitive practice data) so a refresh does not lose
 * the attempt.
 */
interface MockTestState {
  test: MockTest | null;
  answers: (number | null)[];
  flagged: number[];
  current: number;
  startedAt: number | null;
  result: MockTestResult | null;
  resultTest: MockTest | null;
  start: (test: MockTest) => void;
  answer: (q: number, option: number | null) => void;
  toggleFlag: (q: number) => void;
  go: (q: number) => void;
  finish: (result: MockTestResult) => void;
  reset: () => void;
}

export const useMockTestStore = create<MockTestState>()(
  persist(
    (set, get) => ({
      test: null,
      answers: [],
      flagged: [],
      current: 0,
      startedAt: null,
      result: null,
      resultTest: null,
      start: (test) => set({ test, answers: test.questions.map(() => null), flagged: [], current: 0, startedAt: Date.now(), result: null, resultTest: null }),
      answer: (q, option) => set({ answers: get().answers.map((a, i) => (i === q ? option : a)) }),
      toggleFlag: (q) => set({ flagged: get().flagged.includes(q) ? get().flagged.filter((f) => f !== q) : [...get().flagged, q] }),
      go: (q) => set({ current: q }),
      finish: (result) => set({ result, resultTest: get().test, test: null, startedAt: null }),
      reset: () => set({ test: null, answers: [], flagged: [], current: 0, startedAt: null }),
    }),
    { name: "acharya-mock-test", storage: createJSONStorage(() => sessionStorage) },
  ),
);
