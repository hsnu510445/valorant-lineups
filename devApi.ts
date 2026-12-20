// 只在 `npm run dev` 時啟用的本機 API：把編輯結果寫回 repo 裡的檔案。
// build 出來的線上版沒有這些端點，是純唯讀的靜態網站。
import type { IncomingMessage, ServerResponse } from 'node:http';
import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import type { Plugin } from 'vite';

const ROOT = process.cwd();
const LINEUPS = join(ROOT, 'data/lineups.json');
const SHOTS_DIR = join(ROOT, 'public/screenshots');
const MAX_UPLOAD = 15 * 1024 * 1024;

function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('檔案太大'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

/** 刪除沒有任何點位引用的截圖（例如上傳後又取消、或點位被刪掉） */
async function cleanupScreenshots(lineups: { screenshots?: { src: string }[] }[]) {
  const used = new Set(lineups.flatMap((l) => (l.screenshots ?? []).map((s) => s.src)));
  const files = await readdir(SHOTS_DIR).catch(() => [] as string[]);
  for (const f of files) {
    if (f.endsWith('.webp') && !used.has(`screenshots/${f}`)) await unlink(join(SHOTS_DIR, f));
  }
}

export function devApi(): Plugin {
  return {
    name: 'lineups-dev-api',
    apply: 'serve',
    config: () => ({
      // 存檔時不要觸發 HMR 重新載入，前端自己更新狀態
      server: { watch: { ignored: ['**/data/lineups.json'] } },
    }),
    configureServer(server) {
      // /valorant-lineups → /valorant-lineups/（少了結尾斜線 Vite 會回 404）
      const base = server.config.base;
      server.middlewares.use((req, res, next) => {
        if (base !== '/' && req.url === base.slice(0, -1)) {
          res.statusCode = 302;
          res.setHeader('Location', base);
          return res.end();
        }
        next();
      });

      server.middlewares.use('/__api', async (req, res) => {
        try {
          const path = (req.url ?? '').split('?')[0];

          if (path === '/lineups' && req.method === 'GET') {
            const text = await readFile(LINEUPS, 'utf8');
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            return res.end(text);
          }

          if (path === '/lineups' && req.method === 'POST') {
            const data = JSON.parse((await readBody(req, MAX_UPLOAD)).toString('utf8'));
            if (!Array.isArray(data)) return send(res, 400, { error: '格式錯誤：需要陣列' });
            const tmp = LINEUPS + '.tmp';
            await writeFile(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8');
            await rename(tmp, LINEUPS);
            await cleanupScreenshots(data);
            return send(res, 200, { ok: true, count: data.length });
          }

          if (path === '/screenshot' && req.method === 'POST') {
            if (req.headers['content-type'] !== 'image/webp') return send(res, 400, { error: '只接受 image/webp' });
            const buf = await readBody(req, MAX_UPLOAD);
            await mkdir(SHOTS_DIR, { recursive: true });
            const d = new Date();
            const name = `${d.toISOString().slice(0, 10).replace(/-/g, '')}-${randomBytes(4).toString('hex')}.webp`;
            await writeFile(join(SHOTS_DIR, name), buf);
            return send(res, 200, { src: `screenshots/${name}` });
          }

          send(res, 404, { error: 'not found' });
        } catch (e) {
          send(res, 500, { error: e instanceof Error ? e.message : String(e) });
        }
      });
    },
  };
}
