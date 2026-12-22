"use client";

import type { LookingFor, Traffic } from "./types";

export type TenantPrefs = {
  destination: string;
  lookingFor: LookingFor;
  budget: number;
  traffic: Traffic;
};

export const BUDGET_MIN = 1500;
export const BUDGET_MAX = 20000;
export const DEFAULT_PREFS: TenantPrefs = { destination: "nuvali", lookingFor: "bedspace", budget: 5000, traffic: "normal" };

const KEY = "vouch.prefs";

export function savePrefs(p: TenantPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* private mode: prefs live in the URL anyway */
  }
}

export function prefsToQuery(p: TenantPrefs): string {
  return new URLSearchParams({
    dest: p.destination,
    kind: p.lookingFor,
    budget: String(p.budget),
    traffic: p.traffic,
  }).toString();
}
