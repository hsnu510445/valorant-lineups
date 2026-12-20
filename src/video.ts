import type { Video } from './types';

export type Embed =
  | { kind: 'iframe'; platform: string; src: string; aspect: 'wide' | 'tall' | 'tweet'; note?: string }
  | { kind: 'link'; platform: string; href: string };

/** "83"、"1:23"、"1m23s"、"1:02:03" → 秒；無法解析回傳 undefined */
export function parseTime(input: string | null | undefined): number | undefined {
  if (input == null) return undefined;
  const s = String(input).trim();
  if (!s) return undefined;
  if (/^\d+(\.\d+)?$/.test(s)) return Math.floor(Number(s));
  if (/^\d+(:\d{1,2}){1,2}$/.test(s)) return s.split(':').reduce((acc, p) => acc * 60 + Number(p), 0);
  const m = s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if (m && (m[1] || m[2] || m[3])) return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return undefined;
}

export function formatTime(sec: number | undefined): string {
  if (sec == null) return '';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function tryUrl(url: string): URL | undefined {
  try {
    return new URL(url.trim());
  } catch {
    return undefined;
  }
}

function youtubeId(u: URL): string | undefined {
  const host = u.hostname.replace(/^(www|m|music)\./, '');
  if (host === 'youtu.be') return u.pathname.slice(1).split('/')[0] || undefined;
  if (host !== 'youtube.com' && host !== 'youtube-nocookie.com') return undefined;
  if (u.pathname === '/watch') return u.searchParams.get('v') ?? undefined;
  const m = u.pathname.match(/^\/(shorts|embed|live|v)\/([^/?]+)/);
  return m?.[2];
}

/** 網址本身帶的起始秒數（YouTube ?t= / Bilibili ?t=），貼網址時用來自動填入 */
export function startFromUrl(url: string): number | undefined {
  const u = tryUrl(url);
  return u ? parseTime(u.searchParams.get('t') ?? u.searchParams.get('start')) : undefined;
}

export function toEmbed(v: Video): Embed {
  const u = tryUrl(v.url);
  if (!u) return { kind: 'link', platform: '連結', href: v.url };
  const host = u.hostname.replace(/^www\./, '');

  const yt = youtubeId(u);
  if (yt) {
    const isShort = u.pathname.startsWith('/shorts/');
    const p = new URLSearchParams({ rel: '0' });
    const start = v.start ?? startFromUrl(v.url);
    if (start) p.set('start', String(start));
    if (v.end) p.set('end', String(v.end));
    return {
      kind: 'iframe',
      platform: 'YouTube',
      src: `https://www.youtube-nocookie.com/embed/${yt}?${p}`,
      aspect: isShort ? 'tall' : 'wide',
    };
  }

  if (host.endsWith('bilibili.com')) {
    const bv = u.pathname.match(/\/video\/(BV[0-9A-Za-z]+)/)?.[1];
    const av = u.pathname.match(/\/video\/av(\d+)/i)?.[1];
    if (bv || av) {
      const p = new URLSearchParams({ autoplay: '0', high_quality: '1', danmaku: '0' });
      if (bv) p.set('bvid', bv);
      else p.set('aid', av!);
      p.set('page', u.searchParams.get('p') ?? '1');
      const start = v.start ?? startFromUrl(v.url);
      if (start) p.set('t', String(start));
      return {
        kind: 'iframe',
        platform: 'Bilibili',
        src: `https://player.bilibili.com/player.html?${p}`,
        aspect: 'wide',
        note: v.end ? `Bilibili 不支援自動停止，看到 ${formatTime(v.end)} 即可` : undefined,
      };
    }
  }

  if (host.endsWith('tiktok.com')) {
    const id = u.pathname.match(/\/video\/(\d+)/)?.[1];
    if (id) {
      const note = v.start != null ? `TikTok 不支援指定秒數，重點在 ${formatTime(v.start)}${v.end ? `–${formatTime(v.end)}` : ''}` : undefined;
      return { kind: 'iframe', platform: 'TikTok', src: `https://www.tiktok.com/embed/v2/${id}`, aspect: 'tall', note };
    }
  }

  if (host === 'x.com' || host === 'twitter.com' || host === 'mobile.twitter.com') {
    const id = u.pathname.match(/\/status\/(\d+)/)?.[1];
    if (id) {
      return {
        kind: 'iframe',
        platform: 'X',
        src: `https://platform.twitter.com/embed/Tweet.html?id=${id}&theme=dark&dnt=true`,
        aspect: 'tweet',
      };
    }
  }

  return { kind: 'link', platform: host, href: u.href };
}
