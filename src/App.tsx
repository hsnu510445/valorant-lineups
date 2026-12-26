import { Fragment, lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import initialLineups from '../data/lineups.json';
import { LineupDetail } from './components/LineupDetail';
import { MapCanvas, Pin } from './components/MapCanvas';
import {
  applyMapClick,
  moveStand,
  moveBounce,
  moveTarget,
  newEditState,
  type EditState,
} from './editState';
import { ABILITY_COLOR, DEFAULT_AGENT, SIDE_LABEL, asset, game, getAbility, getAgent, sitesOf, siteLabel } from './game';
import type { Lineup, Point, Side } from './types';

// 編輯器只在 `npm run dev` 時載入；build 時這個分支被移除，線上版不含編輯程式碼
const Editor = import.meta.env.DEV ? lazy(() => import('./editor/Editor')) : null;

type ViewMode = 'target' | 'stand';

interface Filters {
  sites: string[];
  abilities: string[];
  tags: string[];
}
const EMPTY_FILTERS: Filters = { sites: [], abilities: [], tags: [] };
const SIDES: Side[] = ['attack', 'defense'];

const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

/** 網址 #<角色>/<地圖>，例如 #waylay/ascent；舊網址 #ascent 視為 Deadlock */
function routeFromHash() {
  const parts = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
  const agentId = parts.length > 1 && getAgent(parts[0]) ? parts[0] : DEFAULT_AGENT;
  const id = parts[parts.length - 1];
  const mapId = game.maps.find((m) => m.id === id)?.id ?? game.maps.find((m) => m.id === 'ascent')?.id ?? game.maps[0].id;
  return { agentId, mapId };
}

function loadPref<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
}
function savePref(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* 無痕模式等情況，忽略 */
  }
}

export default function App() {
  const [route, setRoute] = useState(routeFromHash);
  const { mapId } = route;
  const agent = getAgent(route.agentId)!;
  const [lineups, setLineups] = useState<Lineup[]>(initialLineups as Lineup[]);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  // 攻守分開看，一次只顯示一邊
  const [side, setSide] = useState<Side>(() => loadPref('side', 'defense'));
  const [mode, setMode] = useState<ViewMode>(() => loadPref('viewMode', 'target'));
  const [showCallouts, setShowCallouts] = useState(() => loadPref('showCallouts', true));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [edit, setEdit] = useState<EditState | null>(null);
  // 手機上說明面板可以收起，只留標題列，讓地圖幾乎全螢幕
  const [sheetCollapsed, setSheetCollapsed] = useState(false);
  useEffect(() => setSheetCollapsed(false), [selectedId]);

  const map = game.maps.find((m) => m.id === mapId)!;

  // dev：從磁碟讀最新資料（存檔後不重新載入頁面）
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    fetch('/__api/lineups')
      .then((r) => r.json())
      .then(setLineups)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash());
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => savePref('viewMode', mode), [mode]);
  useEffect(() => savePref('side', side), [side]);

  const selectSide = (s: Side) => {
    setSide(s);
    setSelectedId(null);
    setFilters((f) => ({ ...f, tags: [] }));
  };
  useEffect(() => savePref('showCallouts', showCallouts), [showCallouts]);

  const go = (agentId: string, id: string) => {
    if (edit && !confirm('正在編輯中，切換會放棄未儲存的內容，確定嗎？')) return;
    setEdit(null);
    setRoute({ agentId, mapId: id });
    setSelectedId(null);
    setFilters((f) => (agentId === agent.id ? { ...f, sites: [], tags: [] } : EMPTY_FILTERS));
    history.replaceState(null, '', `#${agentId}/${id}`);
  };
  const selectMap = (id: string) => go(agent.id, id);

  const onMap = useMemo(() => lineups.filter((l) => l.map === mapId && l.agent === agent.id), [lineups, mapId, agent.id]);
  const countByMap = useMemo(() => {
    const c: Record<string, number> = {};
    for (const l of lineups) if (l.agent === agent.id) c[l.map] = (c[l.map] ?? 0) + 1;
    return c;
  }, [lineups, agent.id]);
  const countBySide = useMemo(() => {
    const c: Record<Side, number> = { attack: 0, defense: 0 };
    for (const l of onMap) c[l.side]++;
    return c;
  }, [onMap]);
  // 這一邊沒有點位、另一邊有時自動切過去（例如 Waylay 只整理了進攻點位）
  useEffect(() => {
    const other: Side = side === 'attack' ? 'defense' : 'attack';
    if (!edit && countBySide[side] === 0 && countBySide[other] > 0) setSide(other);
  }, [countBySide, side, edit]);
  const onSide = useMemo(() => onMap.filter((l) => l.side === side), [onMap, side]);
  const tagsOnSide = useMemo(() => [...new Set(onSide.flatMap((l) => l.tags))].sort(), [onSide]);

  const visible = useMemo(
    () =>
      onSide.filter(
        (l) =>
          (!filters.sites.length || filters.sites.includes(l.site)) &&
          (!filters.abilities.length || filters.abilities.includes(l.ability)) &&
          (!filters.tags.length || l.tags.some((t) => filters.tags.includes(t))),
      ),
    [onSide, filters],
  );

  const selected = visible.find((l) => l.id === selectedId) ?? null;
  const filterActive = filters.sites.length || filters.abilities.length || filters.tags.length;

  // ---- 地圖上的標記 ----
  let svg: ReactNode = null;
  let pins: ReactNode = null;
  if (edit) {
    const d = edit.draft;
    const kind = getAbility(d.agent, d.ability)?.kind;
    const showStand = edit.step !== 'ability' && edit.step !== 'stand';
    svg = showStand && <Lines lineup={d} />;
    pins = showStand && (
      <>
        <StandPin lineup={d} onDrag={(p) => setEdit((s) => s && moveStand(s, p))} />
        {d.targets.map((t, i) => (
          <TargetPin
            key={i}
            lineup={d}
            point={t}
            watch={kind === 'place'}
            onDrag={(p) => setEdit((s) => s && moveTarget(s, i, p))}
          />
        ))}
        {bouncePins(d, (i, j, p) => setEdit((s) => s && moveBounce(s, i, j, p)))}
      </>
    );
  } else {
    svg = selected && <Lines lineup={selected} />;
    pins = (
      <>
        {visible.map((l) => {
          const isSel = l.id === selectedId;
          const dim = !!selectedId && !isSel;
          const kind = getAbility(l.agent, l.ability)?.kind;
          const open = () => setSelectedId(isSel ? null : l.id);
          // 落點模式：投擲型顯示每個落點，放置型顯示放置位置；站位模式：一律顯示站位
          const anchors: Point[] = mode === 'stand' || kind === 'place' ? [l.stand] : l.targets;
          return (
            <Fragment key={l.id}>
              {!isSel &&
                anchors.map((p, i) => <AbilityPin key={i} lineup={l} point={p} dim={dim} onClick={open} />)}
              {isSel && (
                <>
                  {kind === 'place' ? (
                    <AbilityPin lineup={l} point={l.stand} selected onClick={open} />
                  ) : (
                    <StandPin lineup={l} onClick={open} />
                  )}
                  {l.targets.map((t, i) =>
                    kind === 'place' ? (
                      <TargetPin key={i} lineup={l} point={t} watch />
                    ) : (
                      <AbilityPin key={i} lineup={l} point={t} selected onClick={open} />
                    ),
                  )}
                  {bouncePins(l)}
                </>
              )}
            </Fragment>
          );
        })}
      </>
    );
  }

  const placing = edit && (edit.step === 'stand' || edit.step === 'targets' || edit.step === 'bounce');

  return (
    <div className={`app ${selected || edit ? 'panel-open' : ''}`}>
      <header className="topbar">
        <nav className="agent-tabs" aria-label="角色">
          {game.agents.map((a) => (
            <button
              key={a.id}
              className={`agent-tab ${a.id === agent.id ? 'active' : ''}`}
              aria-current={a.id === agent.id ? 'page' : undefined}
              onClick={() => a.id !== agent.id && go(a.id, mapId)}
            >
              <img src={asset(a.icon)} alt="" />
              <div>
                <strong>{a.name.zh}</strong> <span className="muted">{a.name.en}</span>
                <div className="muted small">{AGENT_SUBTITLE[a.id] ?? '技能點位筆記'}</div>
              </div>
            </button>
          ))}
        </nav>
        <div className="agent-select">
          <img src={asset(agent.icon)} alt="" />
          <select aria-label="角色" value={agent.id} onChange={(e) => go(e.target.value, mapId)}>
            {game.agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name.zh} {a.name.en}
              </option>
            ))}
          </select>
        </div>
        <nav className="map-tabs">
          {game.maps.map((m) => (
            <button key={m.id} className={`map-tab ${m.id === mapId ? 'active' : ''}`} onClick={() => selectMap(m.id)}>
              {m.name.zh}
              <span className="muted small"> {m.name.en}</span>
              {countByMap[m.id] ? <span className="count">{countByMap[m.id]}</span> : null}
            </button>
          ))}
        </nav>
      </header>

      <main className={`layout ${selected || edit ? 'has-panel' : ''} ${placing ? 'placing' : ''}`}>
        <section className="map-area">
          {!edit && (
            <div className="toolbar">
              <div className="side-tabs" role="tablist">
                {SIDES.map((s) => (
                  <button
                    key={s}
                    role="tab"
                    aria-selected={side === s}
                    className={`side-tab side-${s} ${side === s ? 'on' : ''}`}
                    onClick={() => selectSide(s)}
                  >
                    {SIDE_LABEL[s]}
                    <span className="side-count">{countBySide[s]}</span>
                  </button>
                ))}
              </div>
              <div className="seg">
                {sitesOf(map).map((s) => (
                  <button
                    key={s}
                    className={filters.sites.includes(s) ? 'on' : ''}
                    onClick={() => setFilters((f) => ({ ...f, sites: toggle(f.sites, s) }))}
                  >
                    {s === 'Mid' ? '中' : s}
                  </button>
                ))}
              </div>
              <div className="seg">
                {agent.abilities.map((a) => (
                  <button
                    key={a.key}
                    className={`ability-btn ${filters.abilities.includes(a.key) ? 'on' : ''}`}
                    title={`${a.key} · ${a.name.zh} ${a.name.en}`}
                    style={{ ['--c' as string]: ABILITY_COLOR[a.key] }}
                    onClick={() => setFilters((f) => ({ ...f, abilities: toggle(f.abilities, a.key) }))}
                  >
                    <img src={asset(a.icon)} alt={a.name.zh} />
                    <span>{a.key}</span>
                  </button>
                ))}
              </div>
              {tagsOnSide.length > 0 && (
                <div className="seg tags">
                  {tagsOnSide.map((t) => (
                    <button
                      key={t}
                      className={filters.tags.includes(t) ? 'on' : ''}
                      onClick={() => setFilters((f) => ({ ...f, tags: toggle(f.tags, t) }))}
                    >
                      #{t}
                    </button>
                  ))}
                </div>
              )}
              {filterActive ? (
                <button className="link-btn" onClick={() => setFilters(EMPTY_FILTERS)}>
                  清除篩選
                </button>
              ) : null}
              <div className="toolbar-right">
                <div className="seg">
                  <button className={mode === 'target' ? 'on' : ''} onClick={() => setMode('target')} title="依落點顯示">
                    落點
                  </button>
                  <button className={mode === 'stand' ? 'on' : ''} onClick={() => setMode('stand')} title="依站位顯示">
                    站位
                  </button>
                </div>
                <label className="toggle">
                  <input type="checkbox" checked={showCallouts} onChange={(e) => setShowCallouts(e.target.checked)} />
                  區域名稱
                </label>
                {Editor && (
                  <button
                    className="btn primary"
                    onClick={() => {
                      setSelectedId(null);
                      setEdit(
                        newEditState(agent.id, map.id, {
                          side,
                          site: filters.sites[0] ?? map.sites[0],
                        }),
                      );
                    }}
                  >
                    ＋ 新增點位
                  </button>
                )}
              </div>
            </div>
          )}

          <MapCanvas
            image={asset(map.image)}
            resetKey={map.id}
            svg={svg}
            cursor={placing ? 'crosshair' : undefined}
            focus={
              selected && !edit
                ? {
                    key: selected.id,
                    points: [selected.stand, ...selected.targets],
                    // 手機上地圖區很小，一律置中並放大到點位
                    always: isMobile(),
                    fit: isMobile(),
                  }
                : null
            }
            onMapClick={(p) => {
              if (edit) setEdit(applyMapClick(edit, p));
              else setSelectedId(null);
            }}
          >
            {showCallouts &&
              map.callouts.map((c, i) => (
                <Pin key={i} point={c} className="callout">
                  {c.zh ?? c.en}
                </Pin>
              ))}
            {pins}
          </MapCanvas>

          {!edit && onMap.length === 0 && (
            <div className="empty-hint">
              這張地圖還沒有 {agent.name.zh} 的點位
              {Editor ? '，按右上角「新增點位」開始記錄' : ''}
            </div>
          )}
          {!edit && onMap.length > 0 && onSide.length === 0 && (
            <div className="empty-hint">這張地圖還沒有{SIDE_LABEL[side]}的點位</div>
          )}
          {!edit && onSide.length > 0 && visible.length === 0 && <div className="empty-hint">沒有符合篩選條件的點位</div>}
        </section>

        <aside
          className={`panel ${selected && !edit && sheetCollapsed ? 'collapsed' : ''}`}
          key={edit ? `edit-${edit.draft.id}` : (selectedId ?? 'list')}
        >
          {selected && !edit && (
            <button className="sheet-toggle" onClick={() => setSheetCollapsed((c) => !c)}>
              {sheetCollapsed ? '▲ 展開說明' : '▼ 收起說明，看地圖'}
            </button>
          )}
          {edit && Editor ? (
            <Suspense fallback={<div className="muted">載入編輯器…</div>}>
              <Editor
                state={edit}
                setState={setEdit}
                map={map}
                lineups={lineups}
                onSaved={(next, savedId) => {
                  setLineups(next);
                  setEdit(null);
                  setSelectedId(savedId);
                  // 存檔時改了攻守，切到那一邊才看得到
                  const saved = next.find((l) => l.id === savedId);
                  if (saved && saved.side !== side) setSide(saved.side);
                }}
                onCancel={() => setEdit(null)}
              />
            </Suspense>
          ) : selected ? (
            <LineupDetail
              lineup={selected}
              onClose={() => setSelectedId(null)}
              onEdit={Editor ? () => setEdit({ draft: structuredClone(selected), step: 'form', isNew: false }) : undefined}
            />
          ) : (
            <LineupList lineups={visible} onSelect={setSelectedId} />
          )}
        </aside>
      </main>
    </div>
  );
}

/** 各角色頁面的副標題 */
const AGENT_SUBTITLE: Record<string, string> = {
  deadlock: '技能點位筆記',
  waylay: '進攻突破點位',
  fade: '惡夢幽魂偵查點位',
  brimstone: '燃彈點位',
  sova: '偵察箭・震波箭點位',
  killjoy: '奈米機器蟲點位',
  kayo: '飛刀・閃光・燃彈點位',
  cypher: '絆索・牢籠・攝影機點位',
};

const isMobile = () => matchMedia('(max-width: 820px)').matches;

// ---- 標記元件 ----

/** 站位 → 反彈點… → 落點 的折線 */
function Lines({ lineup }: { lineup: Lineup }) {
  const color = ABILITY_COLOR[lineup.ability];
  return (
    <g>
      {lineup.targets.map((t, i) => {
        const pts = [lineup.stand, ...(lineup.bounces?.[i] ?? []), t];
        return (
          <polyline
            key={i}
            points={pts.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={color}
            strokeWidth={2.5}
            strokeDasharray="6 4"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </g>
  );
}

/** 反彈點：小菱形 */
function BouncePin({ lineup, point, n, onDrag }: { lineup: Lineup; point: Point; n: number; onDrag?: (p: Point) => void }) {
  return (
    <Pin point={point} className="bounce-pin" style={{ ['--c' as string]: ABILITY_COLOR[lineup.ability] }} title={`第 ${n} 次反彈`} onDrag={onDrag}>
      <span>彈</span>
    </Pin>
  );
}

const bouncePins = (l: Lineup, onDrag?: (i: number, j: number, p: Point) => void) =>
  (l.bounces ?? []).flatMap((list, i) =>
    list.map((b, j) => (
      <BouncePin key={`b${i}-${j}`} lineup={l} point={b} n={j + 1} onDrag={onDrag && ((p) => onDrag(i, j, p))} />
    )),
  );

function AbilityPin({
  lineup,
  point,
  dim,
  selected,
  onClick,
}: {
  lineup: Lineup;
  point: Point;
  dim?: boolean;
  selected?: boolean;
  onClick?: () => void;
}) {
  const ab = getAbility(lineup.agent, lineup.ability);
  return (
    <Pin
      point={point}
      className={`ability-pin ${dim ? 'dim' : ''} ${selected ? 'selected' : ''}`}
      style={{ ['--c' as string]: ABILITY_COLOR[lineup.ability] }}
      title={lineup.title}
      onClick={onClick}
    >
      {ab && <img src={asset(ab.icon)} alt="" />}
    </Pin>
  );
}

function StandPin({ lineup, onClick, onDrag }: { lineup: Lineup; onClick?: () => void; onDrag?: (p: Point) => void }) {
  const kind = getAbility(lineup.agent, lineup.ability)?.kind;
  return (
    <Pin
      point={lineup.stand}
      className="stand-pin"
      style={{ ['--c' as string]: ABILITY_COLOR[lineup.ability] }}
      title={kind === 'place' ? '放置位置' : '站位'}
      onClick={onClick}
      onDrag={onDrag}
    >
      <span>{kind === 'place' ? '放' : '站'}</span>
    </Pin>
  );
}

function TargetPin({
  lineup,
  point,
  watch,
  onDrag,
}: {
  lineup: Lineup;
  point: Point;
  watch?: boolean;
  onDrag?: (p: Point) => void;
}) {
  const ab = getAbility(lineup.agent, lineup.ability);
  if (watch) {
    return (
      <Pin point={point} className="watch-pin" style={{ ['--c' as string]: ABILITY_COLOR[lineup.ability] }} title="看守點" onDrag={onDrag}>
        <span>看</span>
      </Pin>
    );
  }
  return (
    <Pin
      point={point}
      className="ability-pin selected"
      style={{ ['--c' as string]: ABILITY_COLOR[lineup.ability] }}
      title="落點"
      onDrag={onDrag}
    >
      {ab && <img src={asset(ab.icon)} alt="" />}
    </Pin>
  );
}

function LineupList({ lineups, onSelect }: { lineups: Lineup[]; onSelect: (id: string) => void }) {
  if (!lineups.length) return <div className="muted list-empty">點地圖上的技能圖示查看點位</div>;
  return (
    <div className="lineup-list">
      <h3>{lineups.length} 個點位</h3>
      {lineups.map((l) => {
        const ab = getAbility(l.agent, l.ability);
        return (
          <button key={l.id} className="lineup-row" onClick={() => onSelect(l.id)}>
            {ab && <img src={asset(ab.icon)} alt="" style={{ borderColor: ABILITY_COLOR[l.ability] }} />}
            <div>
              <div>{l.title || '（未命名）'}</div>
              <div className="muted small">
                {SIDE_LABEL[l.side]} · {siteLabel(l.site)}
                {l.tags.length > 0 && ` · ${l.tags.map((t) => '#' + t).join(' ')}`}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
