// 編輯模式的狀態與地圖點擊邏輯。表單與存檔 API 在 src/editor/（只在 dev 載入）。
import { getAbility } from './game';
import type { AbilityKey, Lineup, Point } from './types';

/** ability：選技能 → stand：點站位/放置位置 → targets：點落點/看守點 → form：填表單 */
export type EditStep = 'ability' | 'stand' | 'targets' | 'form';

export interface EditState {
  draft: Lineup;
  step: EditStep;
  isNew: boolean;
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
  return { ...s, step: 'stand', draft: { ...s.draft, ability: key, targets: [] } };
}

export function applyMapClick(s: EditState, p: Point): EditState {
  if (s.step === 'stand') return { ...s, step: 'targets', draft: { ...s.draft, stand: p } };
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

export function moveTarget(s: EditState, i: number, p: Point): EditState {
  const targets = s.draft.targets.slice();
  targets[i] = p;
  return { ...s, draft: { ...s.draft, targets } };
}

export function removeTarget(s: EditState, i: number): EditState {
  return { ...s, draft: { ...s.draft, targets: s.draft.targets.filter((_, j) => j !== i) } };
}

export function canFinishTargets(s: EditState): boolean {
  const kind = getAbility(s.draft.agent, s.draft.ability)?.kind;
  return kind === 'place' || s.draft.targets.length > 0;
}
