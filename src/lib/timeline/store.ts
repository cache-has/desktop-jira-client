import { create } from "zustand";
import { load, type Store } from "@tauri-apps/plugin-store";
import type { Project, Stage, Activity } from "../../types/timeline";

/**
 * Local planning metadata for the timeline feature, persisted to timeline.json.
 * Hierarchy: Project → Stage → Activity, all account-scoped. Mirrors the accounts
 * store pattern (manual save). The work itself stays in Jira; only this structure
 * and the planning fields live here.
 */

const STORE_FILE = "timeline.json";
let storePromise: Promise<Store> | null = null;
function getStore(): Promise<Store> {
  if (!storePromise) storePromise = load(STORE_FILE, { autoSave: false, defaults: {} });
  return storePromise;
}

const PROJECT_PALETTE = ["#0052cc", "#00875a", "#6554c0", "#ff8b00", "#de350b", "#008da6"];
const STAGE_PALETTE = ["#4c9aff", "#57d9a3", "#998dd9", "#ffc400", "#ff7452", "#79e2f2"];

let seq = 0;
function newId(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}-${seq * 2654435761}`;
}

const DEFAULT_STAGE_NAMES = ["Discovery", "Delivery", "Release"];
function seedStages(projectId: string): Stage[] {
  return DEFAULT_STAGE_NAMES.map((name, i) => ({
    id: newId("stage"),
    projectId,
    name,
    color: STAGE_PALETTE[i % STAGE_PALETTE.length],
    order: i,
  }));
}

type ProjectsByAccount = Record<string, Project[]>;
type StagesByAccount = Record<string, Stage[]>;
type ActivitiesByAccount = Record<string, Activity[]>;

interface TimelineState {
  projects: ProjectsByAccount;
  stages: StagesByAccount;
  activities: ActivitiesByAccount;
  loaded: boolean;
  init: () => Promise<void>;
  /** Ensure the account has at least one project (seeds a default with stages). */
  ensureSeed: (accountId: string) => Promise<void>;
  addProject: (accountId: string, name: string) => Promise<string>;
  updateProject: (accountId: string, id: string, patch: Partial<Omit<Project, "id">>) => Promise<void>;
  removeProject: (accountId: string, id: string) => Promise<void>;
  toggleProjectCollapsed: (accountId: string, id: string) => Promise<void>;
  addStage: (accountId: string, projectId: string, name: string) => Promise<void>;
  updateStage: (accountId: string, id: string, patch: Partial<Omit<Stage, "id" | "projectId">>) => Promise<void>;
  removeStage: (accountId: string, id: string) => Promise<void>;
  addActivity: (accountId: string, projectId: string, partial?: Partial<Omit<Activity, "id" | "projectId">>) => Promise<string>;
  updateActivity: (accountId: string, id: string, patch: Partial<Omit<Activity, "id" | "projectId">>) => Promise<void>;
  removeActivity: (accountId: string, id: string) => Promise<void>;
}

export const useTimelineStore = create<TimelineState>((set, get) => {
  async function persist(): Promise<void> {
    const store = await getStore();
    await store.set("projects", get().projects);
    await store.set("stages", get().stages);
    await store.set("activities", get().activities);
    await store.save();
  }

  function makeProject(accountId: string, name: string): { project: Project; stages: Stage[] } {
    const existing = get().projects[accountId] ?? [];
    const id = newId("project");
    const project: Project = {
      id,
      name,
      color: PROJECT_PALETTE[existing.length % PROJECT_PALETTE.length],
      order: existing.length,
    };
    return { project, stages: seedStages(id) };
  }

  return {
    projects: {},
    stages: {},
    activities: {},
    loaded: false,

    init: async () => {
      if (get().loaded) return;
      const store = await getStore();
      const projects = (await store.get<ProjectsByAccount>("projects")) ?? {};
      const stages = (await store.get<StagesByAccount>("stages")) ?? {};
      const activities = (await store.get<ActivitiesByAccount>("activities")) ?? {};
      // Drop keys left by earlier builds so the file doesn't accumulate cruft.
      let pruned = false;
      for (const legacy of ["tasks", "items"]) {
        if ((await store.get(legacy)) !== undefined) {
          await store.delete(legacy);
          pruned = true;
        }
      }
      if (pruned) await store.save();
      const count =
        Object.values(projects).reduce((n, p) => n + p.length, 0) +
        Object.values(stages).reduce((n, s) => n + s.length, 0) +
        Object.values(activities).reduce((n, a) => n + a.length, 0);
      seq = Math.max(seq, count);
      set({ projects, stages, activities, loaded: true });
    },

    ensureSeed: async (accountId) => {
      // Must run only after init() has loaded from disk, otherwise we'd seed a
      // fresh project over saved data (load-vs-seed race).
      if (!get().loaded) return;
      if ((get().projects[accountId] ?? []).length) return;
      const { project, stages } = makeProject(accountId, "New Project");
      set({
        projects: { ...get().projects, [accountId]: [project] },
        stages: { ...get().stages, [accountId]: [...(get().stages[accountId] ?? []), ...stages] },
      });
      await persist();
    },

    addProject: async (accountId, name) => {
      const { project, stages } = makeProject(accountId, name);
      set({
        projects: { ...get().projects, [accountId]: [...(get().projects[accountId] ?? []), project] },
        stages: { ...get().stages, [accountId]: [...(get().stages[accountId] ?? []), ...stages] },
      });
      await persist();
      return project.id;
    },

    updateProject: async (accountId, id, patch) => {
      const next = (get().projects[accountId] ?? []).map((p) => (p.id === id ? { ...p, ...patch, id } : p));
      set({ projects: { ...get().projects, [accountId]: next } });
      await persist();
    },

    removeProject: async (accountId, id) => {
      const projects = (get().projects[accountId] ?? []).filter((p) => p.id !== id);
      const stages = (get().stages[accountId] ?? []).filter((s) => s.projectId !== id);
      const activities = (get().activities[accountId] ?? []).filter((a) => a.projectId !== id);
      set({
        projects: { ...get().projects, [accountId]: projects },
        stages: { ...get().stages, [accountId]: stages },
        activities: { ...get().activities, [accountId]: activities },
      });
      await persist();
    },

    toggleProjectCollapsed: async (accountId, id) => {
      const next = (get().projects[accountId] ?? []).map((p) =>
        p.id === id ? { ...p, collapsed: !p.collapsed } : p,
      );
      set({ projects: { ...get().projects, [accountId]: next } });
      await persist();
    },

    addStage: async (accountId, projectId, name) => {
      const current = get().stages[accountId] ?? [];
      const siblings = current.filter((s) => s.projectId === projectId);
      const stage: Stage = {
        id: newId("stage"),
        projectId,
        name,
        color: STAGE_PALETTE[siblings.length % STAGE_PALETTE.length],
        order: siblings.length,
      };
      set({ stages: { ...get().stages, [accountId]: [...current, stage] } });
      await persist();
    },

    updateStage: async (accountId, id, patch) => {
      const next = (get().stages[accountId] ?? []).map((s) => (s.id === id ? { ...s, ...patch } : s));
      set({ stages: { ...get().stages, [accountId]: next } });
      await persist();
    },

    removeStage: async (accountId, id) => {
      const stages = (get().stages[accountId] ?? []).filter((s) => s.id !== id);
      const activities = (get().activities[accountId] ?? []).map((a) =>
        a.stageId === id ? { ...a, stageId: undefined } : a,
      );
      set({
        stages: { ...get().stages, [accountId]: stages },
        activities: { ...get().activities, [accountId]: activities },
      });
      await persist();
    },

    addActivity: async (accountId, projectId, partial) => {
      const id = newId("activity");
      const activity: Activity = { id, projectId, name: partial?.name ?? "New activity", ...partial };
      set({ activities: { ...get().activities, [accountId]: [...(get().activities[accountId] ?? []), activity] } });
      await persist();
      return id;
    },

    updateActivity: async (accountId, id, patch) => {
      const next = (get().activities[accountId] ?? []).map((a) => (a.id === id ? { ...a, ...patch, id } : a));
      set({ activities: { ...get().activities, [accountId]: next } });
      await persist();
    },

    removeActivity: async (accountId, id) => {
      const next = (get().activities[accountId] ?? []).filter((a) => a.id !== id);
      set({ activities: { ...get().activities, [accountId]: next } });
      await persist();
    },
  };
});
