// 編輯模式的狀態與地圖點擊邏輯。表單與存檔 API 在 src/editor/（只在 dev 載入）。
import { getAbility } from './game';
import type { AbilityKey, Lineup, Point } from './types';

/**
 * ability：選技能 → stand：點站位/放置位置 → targets：點落點/看守點 → form：填表單
 * bounce：在表單中為某個落點依序點反彈點
 */
export type EditStep = 'ability' | 'stand' | 'targets' | 'form' | 'bounce';

export interface EditState {
  draft: Lineup;
  step: EditStep;
  isNew: boolean;
  /** step 為 bounce 時，正在加反彈點的落點 index */
  bounceTarget?: number;
}

const today = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function newEditState(agent: string, map: string, defaults: Partial<Lineup> = {}): EditState {
  return {
    isNew: true,
    step: 'ability',
    draft: {
      id: Math.random().toString(36).slice(2, 10),
      agent,
      ability: 'C',
      map,
      title: '',
      description: '',
      side: 'attack',
      site: 'A',
      tags: [],
      stand: { x: 0.5, y: 0.5 },
      targets: [],
      videos: [],
      screenshots: [],
      createdAt: today(),
      ...defaults,
    },
  };
}

export function chooseAbility(s: EditState, key: AbilityKey): EditState {
  return { ...s, step: 'stand', draft: { ...s.draft, ability: key, targets: [], bounces: [] } };
}

export function applyMapClick(s: EditState, p: Point): EditState {
  if (s.step === 'stand') return { ...s, step: 'targets', draft: { ...s.draft, stand: p } };
  if (s.step === 'bounce' && s.bounceTarget != null) {
    const bounces = bouncesOf(s.draft);
    bounces[s.bounceTarget] = [...bounces[s.bounceTarget], p];
    return { ...s, draft: { ...s.draft, bounces } };
  }
  if (s.step === 'targets') {
    const next = { ...s, draft: { ...s.draft, targets: [...s.draft.targets, p] } };
    // 放置型（Q）目前只需要一個看守點，點完直接進表單
    return getAbility(s.draft.agent, s.draft.ability)?.kind === 'place' ? { ...next, step: 'form' } : next;
  }
  return s;
}

export function moveStand(s: EditState, p: Point): EditState {
  return { ...s, draft: { ...s.draft, stand: p } };
}

/** 重新點選位置時，落點和反彈點一起清掉 */
export function resetPositions(s: EditState): EditState {
  return { ...s, step: 'stand', draft: { ...s.draft, targets: [], bounces: [] } };
}

export function moveTarget(s: EditState, i: number, p: Point): EditState {
  const targets = s.draft.targets.slice();
  targets[i] = p;
  return { ...s, draft: { ...s.draft, targets } };
}

export function removeTarget(s: EditState, i: number): EditState {
  const bounces = bouncesOf(s.draft).filter((_, j) => j !== i);
  return { ...s, draft: { ...s.draft, targets: s.draft.targets.filter((_, j) => j !== i), bounces } };
}

/** 跟 targets 等長的反彈點陣列（複本，可直接修改） */
export function bouncesOf(l: Lineup): Point[][] {
  return l.targets.map((_, i) => [...(l.bounces?.[i] ?? [])]);
}

export function startBounce(s: EditState, i: number): EditState {
  return { ...s, step: 'bounce', bounceTarget: i };
}

export function moveBounce(s: EditState, i: number, j: number, p: Point): EditState {
  const bounces = bouncesOf(s.draft);
  bounces[i][j] = p;
  return { ...s, draft: { ...s.draft, bounces } };
}

export function removeLastBounce(s: EditState, i: number): EditState {
  const bounces = bouncesOf(s.draft);
  bounces[i] = bounces[i].slice(0, -1);
  return { ...s, draft: { ...s.draft, bounces } };
}

export function clearBounces(s: EditState, i: number): EditState {
  const bounces = bouncesOf(s.draft);
  bounces[i] = [];
  return { ...s, draft: { ...s.draft, bounces } };
}

export function canFinishTargets(s: EditState): boolean {
  const kind = getAbility(s.draft.agent, s.draft.ability)?.kind;
  return kind === 'place' || s.draft.targets.length > 0;
}
