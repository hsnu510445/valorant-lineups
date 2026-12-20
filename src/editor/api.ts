import type { Lineup } from '../types';

export async function saveLineups(lineups: Lineup[]): Promise<void> {
  const res = await fetch('/__api/lineups', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(lineups),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `HTTP ${res.status}`);
}

const MAX_WIDTH = 1920;

/** 任何圖片 → webp（最寬 1920px）後上傳，回傳 public/ 底下的相對路徑 */
export async function uploadScreenshot(file: Blob): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_WIDTH / bmp.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const webp = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('瀏覽器無法轉成 webp'))), 'image/webp', 0.85),
  );
  const res = await fetch('/__api/screenshot', { method: 'POST', headers: { 'Content-Type': 'image/webp' }, body: webp });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json.src as string;
}
