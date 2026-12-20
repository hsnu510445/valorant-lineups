import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  bouncesOf,
  canFinishTargets,
  chooseAbility,
  clearBounces,
  removeLastBounce,
  removeTarget,
  resetPositions,
  startBounce,
  type EditState,
} from '../editState';
import { ABILITY_COLOR, SIDE_LABEL, asset, getAbility, getAgent, siteLabel, sitesOf } from '../game';
import type { GameMap, Lineup, Side, Video } from '../types';
import { formatTime, parseTime, startFromUrl, toEmbed } from '../video';
import { saveLineups, uploadScreenshot } from './api';

interface Props {
  state: EditState;
  setState: Dispatch<SetStateAction<EditState | null>>;
  map: GameMap;
  lineups: Lineup[];
  onSaved: (lineups: Lineup[], savedId: string | null) => void;
  onCancel: () => void;
}

export default function Editor({ state, setState, map, lineups, onSaved, onCancel }: Props) {
  const d = state.draft;
  const agent = getAgent(d.agent)!;
  const ab = getAbility(d.agent, d.ability);
  const isPlace = ab?.kind === 'place';
  const update = (patch: Partial<Lineup>) => setState((s) => s && { ...s, draft: { ...s.draft, ...patch } });

  const cancel = () => {
    if (state.step === 'form' && !confirm('放棄這次的修改？')) return;
    onCancel();
  };

  if (state.step === 'ability') {
    return (
      <div className="editor">
        <h2>新增點位</h2>
        <p className="muted">選擇技能</p>
        <div className="ability-pick">
          {agent.abilities.map((a) => (
            <button
              key={a.key}
              className="ability-pick-btn"
              style={{ ['--c' as string]: ABILITY_COLOR[a.key] }}
              onClick={() => setState((s) => s && chooseAbility(s, a.key))}
            >
              <img src={asset(a.icon)} alt="" />
              <strong>{a.key}</strong>
              <span>{a.name.zh}</span>
              <span className="muted small">{a.name.en}</span>
            </button>
          ))}
        </div>
        <div className="row">
          <button className="btn" onClick={cancel}>
            取消
          </button>
        </div>
      </div>
    );
  }

  if (state.step === 'bounce' && state.bounceTarget != null) {
    const i = state.bounceTarget;
    const n = bouncesOf(d)[i].length;
    return (
      <div className="editor placing-panel">
        <div className="step-title">
          <img className="ability-badge sm" src={ab && asset(ab.icon)} alt="" style={{ borderColor: ABILITY_COLOR[d.ability] }} />
          <strong>
            {d.targets.length > 1 ? `落點 ${i + 1}：` : ''}從站位往落點的方向，依序點選反彈點（已點 {n} 個）
          </strong>
        </div>
        <div className="row">
          {n > 0 && (
            <button className="btn" onClick={() => setState((s) => s && removeLastBounce(s, i))}>
              復原上一個
            </button>
          )}
          <button className="btn primary" onClick={() => setState((s) => s && { ...s, step: 'form', bounceTarget: undefined })}>
            完成
          </button>
        </div>
      </div>
    );
  }

  if (state.step === 'stand' || state.step === 'targets') {
    const n = d.targets.length;
    return (
      <div className="editor placing-panel">
        <div className="step-title">
          <img className="ability-badge sm" src={ab && asset(ab.icon)} alt="" style={{ borderColor: ABILITY_COLOR[d.ability] }} />
          <strong>
            {state.step === 'stand'
              ? isPlace
                ? '在地圖上點選「放置位置」'
                : '在地圖上點選「站位」（釋放位置）'
              : isPlace
                ? '點選「看守點」（選填）'
                : `點選「落點」，可以點多個（已點 ${n} 個）`}
          </strong>
        </div>
        <div className="row">
          {state.step === 'targets' && !isPlace && n > 0 && (
            <button className="btn" onClick={() => setState((s) => s && removeTarget(s, n - 1))}>
              復原上一個
            </button>
          )}
          {state.step === 'targets' && (
            <button
              className="btn primary"
              disabled={!canFinishTargets(state)}
              onClick={() => setState((s) => s && { ...s, step: 'form' })}
            >
              {isPlace ? '略過' : '完成'}
            </button>
          )}
          {state.isNew && state.step === 'stand' && (
            <button className="btn" onClick={() => setState((s) => s && { ...s, step: 'ability' })}>
              換技能
            </button>
          )}
          {!state.isNew && (
            <button className="btn" onClick={() => setState((s) => s && { ...s, step: 'form' })}>
              回到表單
            </button>
          )}
          <button className="btn" onClick={cancel}>
            取消
          </button>
        </div>
      </div>
    );
  }

  return <LineupForm state={state} update={update} setState={setState} map={map} lineups={lineups} onSaved={onSaved} onCancel={cancel} />;
}

function LineupForm({
  state,
  update,
  setState,
  map,
  lineups,
  onSaved,
  onCancel,
}: {
  state: EditState;
  update: (p: Partial<Lineup>) => void;
  setState: Props['setState'];
  map: GameMap;
  lineups: Lineup[];
  onSaved: Props['onSaved'];
  onCancel: () => void;
}) {
  const d = state.draft;
  const ab = getAbility(d.agent, d.ability);
  const isPlace = ab?.kind === 'place';
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [tagInput, setTagInput] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const allTags = useMemo(() => [...new Set(lineups.flatMap((l) => l.tags))].sort(), [lineups]);
  const tagSuggestions = allTags.filter((t) => !d.tags.includes(t) && (!tagInput || t.includes(tagInput)));

  const addTag = (raw: string) => {
    const t = raw.trim().replace(/^#/, '');
    if (t && !d.tags.includes(t)) update({ tags: [...d.tags, t] });
    setTagInput('');
  };

  const addImages = async (files: Blob[]) => {
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (!images.length) return;
    setUploading((n) => n + images.length);
    for (const f of images) {
      try {
        const src = await uploadScreenshot(f);
        setState((s) => s && { ...s, draft: { ...s.draft, screenshots: [...s.draft.screenshots, { src, caption: '' }] } });
      } catch (e) {
        alert(`截圖上傳失敗：${e instanceof Error ? e.message : e}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  // 整個表單期間都接受 Ctrl+V 貼上圖片
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      addImages(files);
    };
    addEventListener('paste', onPaste);
    return () => removeEventListener('paste', onPaste);
  });

  const setVideo = (i: number, patch: Partial<Video>) =>
    update({ videos: d.videos.map((v, j) => (j === i ? { ...v, ...patch } : v)) });

  const save = async () => {
    if (!d.title.trim()) return alert('請填標題');
    if (!isPlace && d.targets.length === 0) return alert('至少要有一個落點');
    const r4 = (n: number) => Math.round(n * 10000) / 10000;
    const rp = (p: { x: number; y: number }) => ({ x: r4(p.x), y: r4(p.y) });
    const clean: Lineup = {
      ...d,
      stand: rp(d.stand),
      targets: d.targets.map(rp),
      bounces: isPlace ? undefined : bouncesOf(d).map((list) => list.map(rp)),
      title: d.title.trim(),
      description: d.description.trim(),
      videos: d.videos.filter((v) => v.url.trim()).map((v) => ({ ...v, url: v.url.trim() })),
      patch: d.patch?.trim() || undefined,
    };
    // 沒有任何反彈就不存這個欄位，JSON 保持乾淨
    if (!clean.bounces?.some((b) => b.length)) delete clean.bounces;
    const next = state.isNew ? [...lineups, clean] : lineups.map((l) => (l.id === d.id ? clean : l));
    setSaving(true);
    try {
      await saveLineups(next);
      onSaved(next, clean.id);
    } catch (e) {
      alert(`儲存失敗：${e instanceof Error ? e.message : e}`);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!confirm(`確定刪除「${d.title}」？`)) return;
    const next = lineups.filter((l) => l.id !== d.id);
    try {
      await saveLineups(next);
      onSaved(next, null);
    } catch (e) {
      alert(`刪除失敗：${e instanceof Error ? e.message : e}`);
    }
  };

  return (
    <div
      className="editor form"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        addImages([...e.dataTransfer.files]);
      }}
    >
      <div className="step-title">
        <img className="ability-badge sm" src={ab && asset(ab.icon)} alt="" style={{ borderColor: ABILITY_COLOR[d.ability] }} />
        <strong>
          {state.isNew ? '新增' : '編輯'}：{d.ability} {ab?.name.zh}
        </strong>
      </div>

      <div className="hint">
        {isPlace ? '放置位置' : '站位'} + {d.targets.length} 個{isPlace ? '看守點' : '落點'}，可以直接在地圖上拖曳調整
        <div className="row">
          <button className="btn sm" onClick={() => setState((s) => s && resetPositions(s))}>
            重新點選位置
          </button>
          {(!isPlace || d.targets.length === 0) && (
            <button className="btn sm" onClick={() => setState((s) => s && { ...s, step: 'targets' })}>
              ＋ {isPlace ? '看守點' : '落點'}
            </button>
          )}
          {d.targets.length > (isPlace ? 0 : 1) && (
            <button className="btn sm" onClick={() => setState((s) => s && removeTarget(s, s.draft.targets.length - 1))}>
              移除最後一個{isPlace ? '看守點' : '落點'}
            </button>
          )}
        </div>
        {!isPlace && d.targets.length > 0 && (
          <div className="bounce-edit">
            <div>反彈路徑（大招、投擲物撞牆反彈時用）</div>
            {d.targets.map((_, i) => {
              const n = bouncesOf(d)[i].length;
              return (
                <div key={i} className="row">
                  <span>
                    {d.targets.length > 1 ? `落點 ${i + 1}：` : ''}
                    {n ? `反彈 ${n} 次` : '直線'}
                  </span>
                  <button className="btn sm" onClick={() => setState((s) => s && startBounce(s, i))}>
                    ＋ 反彈點
                  </button>
                  {n > 0 && (
                    <button className="btn sm" onClick={() => setState((s) => s && clearBounces(s, i))}>
                      清除
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <label className="field">
        <span>標題 *</span>
        <input value={d.title} onChange={(e) => update({ title: e.target.value })} placeholder="例：A 主道 → A 點車後 重力網" autoFocus />
      </label>

      <label className="field">
        <span>說明</span>
        <textarea
          rows={4}
          value={d.description}
          onChange={(e) => update({ description: e.target.value })}
          placeholder="怎麼瞄、跳投還是走投、什麼時機用…"
        />
      </label>

      <div className="field">
        <span>攻守</span>
        <div className="seg">
          {(['attack', 'defense'] as Side[]).map((s) => (
            <button key={s} className={d.side === s ? 'on' : ''} onClick={() => update({ side: s })}>
              {SIDE_LABEL[s]}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span>包點</span>
        <div className="seg">
          {sitesOf(map).map((s) => (
            <button key={s} className={d.site === s ? 'on' : ''} onClick={() => update({ site: s })}>
              {siteLabel(s)}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span>標籤</span>
        <div className="chips">
          {d.tags.map((t) => (
            <button key={t} className="chip tag removable" onClick={() => update({ tags: d.tags.filter((x) => x !== t) })}>
              #{t} ✕
            </button>
          ))}
        </div>
        <input
          value={tagInput}
          onChange={(e) => {
            const v = e.target.value;
            if (/[,，]$/.test(v)) addTag(v.slice(0, -1));
            else setTagInput(v);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addTag(tagInput);
            }
          }}
          placeholder="輸入後按 Enter，例：回防、延遲進攻"
        />
        {tagSuggestions.length > 0 && (
          <div className="chips suggestions">
            {tagSuggestions.slice(0, 12).map((t) => (
              <button key={t} className="chip" onClick={() => addTag(t)}>
                ＋{t}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="field">
        <span>影片</span>
        {d.videos.map((v, i) => {
          const embed = v.url ? toEmbed(v) : null;
          return (
            <div key={i} className="video-edit">
              <input
                value={v.url}
                placeholder="YouTube / Bilibili / TikTok / X 網址"
                onChange={(e) => {
                  const url = e.target.value;
                  // 起始秒數若是從網址自動帶入的（或還沒填），跟著網址更新；手動改過就保留
                  const auto = v.start === undefined || !v.url.trim() || v.start === startFromUrl(v.url);
                  setVideo(i, { url, start: auto ? startFromUrl(url) : v.start });
                }}
              />
              <div className="row">
                <TimeInput label="開始" value={v.start} onChange={(start) => setVideo(i, { start })} />
                <TimeInput label="結束" value={v.end} onChange={(end) => setVideo(i, { end })} />
                <button className="btn sm" onClick={() => update({ videos: d.videos.filter((_, j) => j !== i) })}>
                  移除
                </button>
              </div>
              {embed && <div className="muted small">辨識為：{embed.kind === 'iframe' ? `${embed.platform}（嵌入）` : '一般連結'}</div>}
            </div>
          );
        })}
        <button className="btn sm" onClick={() => update({ videos: [...d.videos, { url: '' }] })}>
          ＋ 影片
        </button>
      </div>

      <div className="field">
        <span>截圖</span>
        <div className="drop-zone" onClick={() => fileRef.current?.click()}>
          Ctrl+V 貼上、拖曳圖片到這裡，或點這裡選檔
          {uploading > 0 && <div className="muted">上傳中…（{uploading}）</div>}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            addImages([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
        {d.screenshots.map((s, i) => (
          <div key={s.src} className="shot-edit">
            <img src={asset(s.src)} alt="" />
            <div className="shot-edit-body">
              <input
                value={s.caption}
                placeholder="說明，例：準心對齊塔頂左邊角"
                onChange={(e) =>
                  update({ screenshots: d.screenshots.map((x, j) => (j === i ? { ...x, caption: e.target.value } : x)) })
                }
              />
              <div className="row">
                <button
                  className="btn sm"
                  disabled={i === 0}
                  onClick={() => {
                    const arr = d.screenshots.slice();
                    [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
                    update({ screenshots: arr });
                  }}
                >
                  ↑
                </button>
                <button
                  className="btn sm"
                  disabled={i === d.screenshots.length - 1}
                  onClick={() => {
                    const arr = d.screenshots.slice();
                    [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
                    update({ screenshots: arr });
                  }}
                >
                  ↓
                </button>
                <button className="btn sm" onClick={() => update({ screenshots: d.screenshots.filter((_, j) => j !== i) })}>
                  移除
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <label className="field">
        <span>遊戲版本（選填）</span>
        <input value={d.patch ?? ''} onChange={(e) => update({ patch: e.target.value })} placeholder="例：10.05" />
      </label>

      <div className="row sticky-actions">
        <button className="btn primary" onClick={save} disabled={saving || uploading > 0}>
          {saving ? '儲存中…' : '儲存'}
        </button>
        <button className="btn" onClick={onCancel}>
          取消
        </button>
        {!state.isNew && (
          <button className="btn danger" onClick={remove}>
            刪除
          </button>
        )}
      </div>
    </div>
  );
}

function TimeInput({ label, value, onChange }: { label: string; value?: number; onChange: (v?: number) => void }) {
  const [text, setText] = useState(formatTime(value));
  useEffect(() => setText(formatTime(value)), [value]);
  const bad = text.trim() !== '' && parseTime(text) == null;
  return (
    <label className={`time-input ${bad ? 'bad' : ''}`}>
      {label}
      <input
        value={text}
        placeholder="1:23"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          const v = parseTime(text);
          onChange(v);
          setText(formatTime(v));
        }}
      />
    </label>
  );
}
