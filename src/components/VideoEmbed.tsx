import type { Video } from '../types';
import { formatTime, toEmbed } from '../video';

export function VideoEmbed({ video }: { video: Video }) {
  const e = toEmbed(video);
  const range =
    video.start != null || video.end != null ? `${formatTime(video.start ?? 0)}${video.end ? ` – ${formatTime(video.end)}` : ''}` : '';

  if (e.kind === 'link') {
    return (
      <a className="video-link" href={e.href} target="_blank" rel="noreferrer">
        ▶ {e.platform}
        {range && <span className="muted"> （{range}）</span>}
      </a>
    );
  }

  return (
    <figure className="video">
      <div className={`video-frame ${e.aspect}`}>
        <iframe
          src={e.src}
          title={`${e.platform} 影片`}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
      <figcaption className="muted">
        {e.platform}
        {range && ` · ${range}`}
        {e.note && <div className="note">{e.note}</div>}
        {' · '}
        <a href={video.url} target="_blank" rel="noreferrer">
          開原網址
        </a>
      </figcaption>
    </figure>
  );
}
