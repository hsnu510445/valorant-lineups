/** 地圖上的位置，0..1 的比例座標（相對於小地圖圖片寬高） */
export interface Point {
  x: number;
  y: number;
}

export interface Bilingual {
  en: string;
  zh: string;
}

/** throw = 站位 + 落點；place = 放置位置 + 選填看守點 */
export type AbilityKind = 'throw' | 'place';
export type AbilityKey = 'C' | 'Q' | 'E' | 'X';

export interface Ability {
  key: AbilityKey;
  kind: AbilityKind;
  name: Bilingual;
  icon: string;
}

export interface Agent {
  id: string;
  name: Bilingual;
  icon: string;
  abilities: Ability[];
}

export interface Callout {
  en: string;
  zh?: string;
  x: number;
  y: number;
}

export interface GameMap {
  id: string;
  uuid: string;
  name: Bilingual;
  sites: string[];
  image: string;
  callouts: Callout[];
}

export interface GameData {
  syncedAt: string;
  maps: GameMap[];
  agents: Agent[];
}

export type Side = 'attack' | 'defense';

export interface Video {
  url: string;
  /** 秒 */
  start?: number;
  /** 秒 */
  end?: number;
}

export interface Screenshot {
  /** 相對於網站根目錄，例如 screenshots/abc.webp */
  src: string;
  caption: string;
}

export interface Lineup {
  id: string;
  agent: string;
  ability: AbilityKey;
  map: string;
  title: string;
  description: string;
  side: Side;
  /** A / B / C / Mid */
  site: string;
  tags: string[];
  /** throw：站位；place：放置位置 */
  stand: Point;
  /** throw：落點（≥1）；place：看守點（0..n） */
  targets: Point[];
  /** 反彈路徑：bounces[i] 是從站位到 targets[i] 途中依序經過的反彈點（沒有反彈就省略或空陣列） */
  bounces?: Point[][];
  videos: Video[];
  screenshots: Screenshot[];
  /** YYYY-MM-DD */
  createdAt: string;
  patch?: string;
}
