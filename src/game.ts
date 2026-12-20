import raw from './data/game.json';
import type { Ability, Agent, GameData, GameMap, Side } from './types';

export const game = raw as GameData;

/** public/ 底下的檔案路徑 → 實際網址（處理部署的 base 路徑） */
export const asset = (path: string) => import.meta.env.BASE_URL + path;

export const getMap = (id: string): GameMap | undefined => game.maps.find((m) => m.id === id);
export const getAgent = (id: string): Agent | undefined => game.agents.find((a) => a.id === id);
export const getAbility = (agentId: string, key: string): Ability | undefined =>
  getAgent(agentId)?.abilities.find((a) => a.key === key);

export const sitesOf = (map: GameMap) => [...map.sites, 'Mid'];

export const SIDE_LABEL: Record<Side, string> = { attack: '攻方', defense: '守方' };
export const siteLabel = (s: string) => (s === 'Mid' ? '中路' : `${s} 點`);

/** 技能代表色，用在地圖標記與連線 */
export const ABILITY_COLOR: Record<string, string> = {
  C: '#4fc3f7',
  Q: '#ffd54f',
  E: '#81c784',
  X: '#f06292',
};

/** 網址沒指定角色時（包含舊網址 #ascent）顯示的角色 */
export const DEFAULT_AGENT = 'deadlock';
