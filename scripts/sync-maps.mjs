// 從 valorant-api.com 下載地圖、區域名稱、角色技能資料，存進 repo。
// 用法：npm run sync-maps            （已存在的圖片會略過）
//       npm run sync-maps -- --force （強制重新下載所有圖片）
import { mkdir, writeFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://valorant-api.com/v1';
const FORCE = process.argv.includes('--force');

// 要收錄的角色。API 的 slot 對應遊戲按鍵：Grenade = C、Ability1 = Q、Ability2 = E、Ultimate = X。
// 注意 Deadlock 的 C/E 曾被 Riot 對調過（2023 年是 C 重力網、E 天羅地網），舊影片的按鍵要小心。
// kind: 'throw' = 站位 + 落點；'place' = 放置位置 + 選填看守點
const AGENTS = [
  {
    id: 'deadlock',
    uuid: 'cc8b64c8-4b25-4ff9-6e7f-37b4da43d235',
    abilities: {
      Grenade: { key: 'C', kind: 'throw' }, // Barrier Mesh 天羅地網
      Ability1: { key: 'Q', kind: 'place' }, // Sonic Sensor 聲波感測器
      Ability2: { key: 'E', kind: 'throw' }, // GravNet 重力網
      Ultimate: { key: 'X', kind: 'throw' }, // Annihilation 在繭難逃
    },
  },
  {
    id: 'waylay',
    uuid: 'df1cb487-4902-002e-5c17-d28e83e78588',
    abilities: {
      Grenade: { key: 'C', kind: 'throw' }, // Saturate 浸染
      Ability1: { key: 'Q', kind: 'throw' }, // Lightspeed 光速：站位 = 起跳點、落點 = 衝刺終點
      Ability2: { key: 'E', kind: 'place' }, // Refract 折射：放置位置 = 標記、看守點 = 推進後折返前的位置
      Ultimate: { key: 'X', kind: 'throw' }, // Convergent Paths 聚合之道
    },
  },
  {
    id: 'fade',
    uuid: 'dade69b4-4f5a-8528-247b-219e5a1facd6',
    abilities: {
      Grenade: { key: 'C', kind: 'throw' }, // Prowler 潛行夢魔：站位 = 放出點、落點 = 追到的位置
      Ability1: { key: 'Q', kind: 'throw' }, // Seize 咒縛夢魘
      Ability2: { key: 'E', kind: 'throw' }, // Haunt 惡夢幽魂
      Ultimate: { key: 'X', kind: 'throw' }, // Nightfall 夜幕降臨
    },
  },
  {
    id: 'sova',
    uuid: '320b2a48-4d9b-a075-30f1-1f93a9b638fa',
    abilities: {
      Grenade: { key: 'C', kind: 'throw' }, // Owl Drone 夜梟無人機：站位 = 放出點、落點 = 飛到的位置
      Ability1: { key: 'Q', kind: 'throw' }, // Shock Bolt 震波箭
      Ability2: { key: 'E', kind: 'throw' }, // Recon Bolt 偵察箭
      Ultimate: { key: 'X', kind: 'throw' }, // Hunter's Fury 獵者之怒：落點 = 射擊方向
    },
  },
  {
    id: 'brimstone',
    uuid: '9f0d8ba9-4140-b941-57d3-a7ad57c6b417',
    abilities: {
      Grenade: { key: 'C', kind: 'throw' }, // Stim Beacon 激勵信號
      Ability1: { key: 'Q', kind: 'throw' }, // Incendiary 灼人燃彈：網路上的點位幾乎都是這招
      Ability2: { key: 'E', kind: 'place' }, // Sky Smoke 垂天煙幕：從戰術地圖放，放置位置 = 煙的位置
      Ultimate: { key: 'X', kind: 'place' }, // Orbital Strike 衛星空襲
    },
  },
  {
    id: 'cypher',
    uuid: '117ed9e3-49f3-6512-3ccf-0cada7e3823b',
    abilities: {
      Grenade: { key: 'C', kind: 'place' }, // Trapwire 陷阱絆索：放置位置 = 絆索位置
      Ability1: { key: 'Q', kind: 'throw' }, // Cyber Cage 網戰牢籠：網路上多是遠丟的單向煙
      Ability2: { key: 'E', kind: 'throw' }, // Spycam 監控攝影機：站位 = 丟出位置、落點 = 相機位置
      Ultimate: { key: 'X', kind: 'place' }, // Neural Theft 神經駭客
    },
  },
  {
    id: 'killjoy',
    uuid: '1e58de9c-4950-5125-93e9-a0aee9f98746',
    abilities: {
      Grenade: { key: 'C', kind: 'throw' }, // Nanoswarm 奈米機器蟲：網路上的點位幾乎都是這招，軌跡跟 KAY/O 燃燒彈等共用
      Ability1: { key: 'Q', kind: 'place' }, // Alarmbot 電偵追擊號：放置位置 = 機器人、看守點 = 監看方向
      Ability2: { key: 'E', kind: 'place' }, // Turret 重火力砲塔：放置位置 = 砲台、看守點 = 監看方向
      Ultimate: { key: 'X', kind: 'place' }, // Lockdown 全面封鎖：放置位置 = 裝置
    },
  },
  {
    id: 'kayo',
    uuid: '601dbbe7-43ce-be57-2a40-4abd24953621',
    abilities: {
      Grenade: { key: 'C', kind: 'throw' }, // FRAG/ment 碎片/絕殺：燃燒彈類，軌跡跟 Killjoy 奈米機器蟲等共用
      Ability1: { key: 'Q', kind: 'throw' }, // FLASH/drive 閃光/驅動
      Ability2: { key: 'E', kind: 'throw' }, // ZERO/point 歸零/零點：網路上的點位大多是這招（插上去壓制範圍內的人）
      Ultimate: { key: 'X', kind: 'place' }, // NULL/cmd 無效/指令：原地施放，放置位置 = 施放點
    },
  },
];
const KEY_ORDER = ['C', 'Q', 'E', 'X'];

async function getJson(path, lang) {
  const url = `${API}${path}${path.includes('?') ? '&' : '?'}language=${lang}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return (await res.json()).data;
}

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function download(url, relPath) {
  const out = join(ROOT, 'public', relPath);
  if (!FORCE && (await exists(out))) return relPath;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, Buffer.from(await res.arrayBuffer()));
  console.log('  下載', relPath);
  return relPath;
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const round = (n) => Math.round(n * 10000) / 10000;

// 有些地圖改版後，valorant-api 的區域名稱座標跟小地圖圖片對不上（整組偏移/縮放）。
// 這裡的修正是把區域名稱對齊黃色包點、並讓它們都落在可走區域擬合出來的：
// x' = sx*(x-0.5)+0.5+tx，y' = sy*(y-0.5)+0.5+ty（2026-12 驗證）
const CALLOUT_FIX = {
  pearl: { sx: 0.94, sy: 0.84, tx: -0.04, ty: -0.03 },
  sunset: { sx: 0.92, sy: 1.07, tx: 0.1, ty: -0.08 },
  breeze: { sx: 0.96, sy: 1.02, tx: -0.02, ty: -0.06 },
  corrode: { sx: 0.97, sy: 0.98, tx: -0.02, ty: 0.04 },
};
const fixPoint = (id, x, y) => {
  const f = CALLOUT_FIX[id];
  return f ? { x: f.sx * (x - 0.5) + 0.5 + f.tx, y: f.sy * (y - 0.5) + 0.5 + f.ty } : { x, y };
};

async function syncMaps() {
  const [en, tw] = await Promise.all([getJson('/maps', 'en-US'), getJson('/maps', 'zh-TW')]);
  const twById = new Map(tw.map((m) => [m.uuid, m]));

  // 標準競技地圖：tacticalDescription 形如 "A/B Sites" / "A/B/C Sites"
  const standard = en.filter((m) => m.displayIcon && /Sites/.test(m.tacticalDescription ?? ''));
  const maps = [];
  for (const m of standard) {
    const z = twById.get(m.uuid);
    const sites = m.tacticalDescription.replace(/\s*Sites.*/, '').split('/').map((s) => s.trim());
    const id = slug(m.displayName);
    const image = await download(m.displayIcon, `game/maps/${id}.png`);

    // 世界座標 → 小地圖 0..1。注意 x/y 是交換的（valorant-api 文件的公式）
    const callouts = (m.callouts ?? []).map((c, i) => {
      const zc = z?.callouts?.[i];
      const p = fixPoint(id, c.location.y * m.xMultiplier + m.xScalarToAdd, c.location.x * m.yMultiplier + m.yScalarToAdd);
      return {
        en: `${c.superRegionName} ${c.regionName}`.trim(),
        zh: zc ? `${zc.superRegionName} ${zc.regionName}`.trim() : undefined,
        x: round(p.x),
        y: round(p.y),
      };
    });
    const outside = callouts.filter((c) => c.x < 0 || c.x > 1 || c.y < 0 || c.y > 1);
    if (outside.length) console.warn(`  ⚠ ${m.displayName} 有 ${outside.length} 個區域名稱超出地圖範圍`);

    maps.push({ id, uuid: m.uuid, name: { en: m.displayName, zh: z?.displayName ?? m.displayName }, sites, image, callouts });
  }
  maps.sort((a, b) => a.name.en.localeCompare(b.name.en));
  return maps;
}

async function syncAgents() {
  const [en, tw] = await Promise.all([
    getJson('/agents?isPlayableCharacter=true', 'en-US'),
    getJson('/agents?isPlayableCharacter=true', 'zh-TW'),
  ]);
  const agents = [];
  for (const cfg of AGENTS) {
    const a = en.find((x) => x.uuid === cfg.uuid);
    const z = tw.find((x) => x.uuid === cfg.uuid);
    if (!a) throw new Error(`找不到角色 ${cfg.id}`);
    const icon = await download(a.displayIcon, `game/agents/${cfg.id}/icon.png`);
    const abilities = [];
    for (const ab of a.abilities) {
      const conf = cfg.abilities[ab.slot];
      if (!conf) continue;
      const zab = z?.abilities.find((x) => x.slot === ab.slot);
      abilities.push({
        key: conf.key,
        kind: conf.kind,
        name: { en: ab.displayName, zh: zab?.displayName ?? ab.displayName },
        icon: await download(ab.displayIcon, `game/agents/${cfg.id}/${conf.key}.png`),
      });
    }
    abilities.sort((x, y) => KEY_ORDER.indexOf(x.key) - KEY_ORDER.indexOf(y.key));
    agents.push({ id: cfg.id, name: { en: a.displayName, zh: z?.displayName ?? a.displayName }, icon, abilities });
  }
  return agents;
}

console.log('同步地圖…');
const maps = await syncMaps();
console.log(`  ${maps.length} 張地圖：${maps.map((m) => m.name.en).join(', ')}`);
console.log('同步角色…');
const agents = await syncAgents();

const out = join(ROOT, 'src/data/game.json');
await writeFile(out, JSON.stringify({ syncedAt: new Date().toISOString().slice(0, 10), maps, agents }, null, 2) + '\n');
console.log('完成 → src/data/game.json');
