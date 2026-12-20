import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devApi } from './devApi';

// GitHub Pages 的網址是 https://<帳號>.github.io/<repo 名稱>/，repo 改名時改這裡
// （也可以用環境變數 BASE_PATH 覆蓋，例如 BASE_PATH=/ 部署到自訂網域）
const REPO_NAME = 'valorant-lineups';

const base = process.env.BASE_PATH ?? `/${REPO_NAME}/`;

export default defineConfig({
  base,
  plugins: [react(), devApi()],
  server: {
    // 用 IPv4 監聽，localhost 跟 127.0.0.1 都連得到
    host: '127.0.0.1',
    // 啟動後自動用正確網址開瀏覽器
    open: base,
  },
  preview: { host: '127.0.0.1', open: base },
});
