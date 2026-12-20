import { useState } from 'react';
import { ABILITY_COLOR, SIDE_LABEL, asset, getAbility, siteLabel } from '../game';
import type { Lineup } from '../types';
import { VideoEmbed } from './VideoEmbed';

interface Props {
  lineup: Lineup;
  onClose: () => void;
  /** 只在本機編輯模式傳入 */
  onEdit?: () => void;
}

export function LineupDetail({ lineup: l, onClose, onEdit }: Props) {
  const ab = getAbility(l.agent, l.ability);
  const [zoomed, setZoomed] = useState<string | null>(null);

  return (
    <div className="detail">
      <header className="detail-head">
        {ab && (
          <img className="ability-badge" src={asset(ab.icon)} alt="" style={{ borderColor: ABILITY_COLOR[l.ability] }} />
        )}
        <div className="detail-title">
          <h2>{l.title || '（未命名）'}</h2>
          {ab && (
            <div className="muted">
              {l.ability} · {ab.name.zh} {ab.name.en}
            </div>
          )}
        </div>
        {onEdit && (
          <button className="btn" onClick={onEdit}>
            編輯
          </button>
        )}
        <button className="icon-btn" onClick={onClose} aria-label="關閉">
          ✕
        </button>
      </header>

      <div className="chips">
        <span className={`chip side-${l.side}`}>{SIDE_LABEL[l.side]}</span>
        <span className="chip">{siteLabel(l.site)}</span>
        {l.bounces?.some((b) => b.length) && (
          <span className="chip bounce">反彈 {Math.max(...l.bounces.map((b) => b.length))} 次</span>
        )}
        {l.tags.map((t) => (
          <span key={t} className="chip tag">
            #{t}
          </span>
        ))}
      </div>

      {l.description && <p className="description">{l.description}</p>}

      {l.screenshots.length > 0 && (
        <section>
          <h3>截圖</h3>
          <div className="shots">
            {l.screenshots.map((s) => (
              <figure key={s.src} className="shot">
                <img src={asset(s.src)} alt={s.caption} loading="lazy" onClick={() => setZoomed(s.src)} />
                {s.caption && <figcaption>{s.caption}</figcaption>}
              </figure>
            ))}
          </div>
        </section>
      )}

      {l.videos.length > 0 && (
        <section>
          <h3>影片</h3>
          {l.videos.map((v, i) => (
            <VideoEmbed key={i} video={v} />
          ))}
        </section>
      )}

      <footer className="muted small">
        建立於 {l.createdAt}
        {l.patch && ` · 版本 ${l.patch}`}
      </footer>

      {zoomed && (
        <div className="lightbox" onClick={() => setZoomed(null)}>
          <img src={asset(zoomed)} alt="" />
        </div>
      )}
    </div>
  );
}
