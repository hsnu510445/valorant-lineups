import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import type { Point } from '../types';

interface View {
  scale: number;
  tx: number;
  ty: number;
}

interface Ctx {
  scale: number;
  /** 螢幕座標 → 地圖 0..1 座標 */
  toPoint: (clientX: number, clientY: number) => Point;
}

const CanvasCtx = createContext<Ctx>({ scale: 1, toPoint: () => ({ x: 0, y: 0 }) });

const MIN_SCALE = 0.8;
const MAX_SCALE = 6;
const CLICK_SLOP = 6;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const clamp01 = (v: number) => clamp(v, 0, 1);

interface Props {
  image: string;
  /** 換地圖時重置縮放 */
  resetKey: string;
  onMapClick?: (p: Point) => void;
  /** SVG 層，viewBox 為 0 0 1 1 */
  svg?: ReactNode;
  children?: ReactNode;
  cursor?: CSSProperties['cursor'];
  /**
   * key 改變時把 points 移到畫面中央（若已在中央區域內且 always 為 false 則不動）。
   * fit 為 true 時同時縮放，讓所有 points 塞進畫面
   */
  focus?: { key: string; points: Point[]; always?: boolean; fit?: boolean } | null;
}

export function MapCanvas({ image, resetKey, onMapClick, svg, children, cursor, focus }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const sizeRef = useRef(size);
  const [view, setView] = useState<View>({ scale: 1, tx: 0, ty: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  /** 地圖在 scale=1 時的邊長（px），只在 fit 時決定，視窗改變大小時不跟著縮放 */
  const [side, setSide] = useState(0);

  const measure = () => {
    const el = viewportRef.current!;
    const s = { w: el.clientWidth, h: el.clientHeight };
    sizeRef.current = s;
    setSize(s);
    return s;
  };

  const fit = useCallback(() => {
    if (!viewportRef.current) return;
    const { w, h } = measure();
    const s = Math.min(w, h);
    setSide(s);
    setView({ scale: 1, tx: (w - s) / 2, ty: (h - s) / 2 });
  }, []);

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const prev = sizeRef.current;
      const next = measure();
      // 視窗大小改變（例如手機抽屜打開）時，保持原本的畫面中心
      if (prev.w && prev.h) setView((v) => ({ ...v, tx: v.tx + (next.w - prev.w) / 2, ty: v.ty + (next.h - prev.h) / 2 }));
    });
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);

  // 地圖切換或第一次量到尺寸時置中
  const fittedFor = useRef('');
  useLayoutEffect(() => {
    if (!size.w || !size.h) return;
    if (fittedFor.current === resetKey) return;
    fittedFor.current = resetKey;
    fit();
  }, [resetKey, size, fit]);

  useLayoutEffect(() => {
    if (!focus || !side) return;
    // 版面可能在同一次 render 改變（抽屜出現），直接量最新尺寸，並更新 sizeRef 讓 ResizeObserver 不重複位移
    const { w, h } = measure();
    const v = viewRef.current;
    const xs = focus.points.map((p) => p.x);
    const ys = focus.points.map((p) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    if (focus.fit) {
      // 讓站位到落點的範圍佔畫面約 60%，最少放大到看得清楚、最多 4 倍
      const bw = (Math.max(...xs) - Math.min(...xs)) * side;
      const bh = (Math.max(...ys) - Math.min(...ys)) * side;
      const scale = clamp(Math.min((w * 0.6) / Math.max(bw, 1), (h * 0.6) / Math.max(bh, 1)), 1.2, 4);
      setView({ scale, tx: w / 2 - cx * side * scale, ty: h / 2 - cy * side * scale });
      return;
    }
    const px = v.tx + cx * side * v.scale;
    const py = v.ty + cy * side * v.scale;
    const m = 0.2;
    const inside = px > w * m && px < w * (1 - m) && py > h * m && py < h * (1 - m);
    if (focus.always || !inside) setView({ ...v, tx: v.tx + w / 2 - px, ty: v.ty + h / 2 - py });
    // 只在 focus.key 改變時觸發，之後使用者自己拖曳不會被拉回來
  }, [focus?.key, side > 0]);

  const zoomAt = useCallback((cx: number, cy: number, factor: number) => {
    setView((v) => {
      const scale = clamp(v.scale * factor, MIN_SCALE, MAX_SCALE);
      const k = scale / v.scale;
      return { scale, tx: cx - (cx - v.tx) * k, ty: cy - (cy - v.ty) * k };
    });
  }, []);

  // 滾輪縮放需要 passive: false 才能 preventDefault
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const toPoint = useCallback((clientX: number, clientY: number): Point => {
    const r = contentRef.current!.getBoundingClientRect();
    return { x: clamp01((clientX - r.left) / r.width), y: clamp01((clientY - r.top) / r.height) };
  }, []);

  // ---- 拖曳 / 雙指縮放 ----
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ moved: 0, pinched: false, lastDist: 0, lastMid: { x: 0, y: 0 } });

  const local = (e: ReactPointerEvent) => {
    const r = viewportRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const pinchInfo = () => {
    const [a, b] = [...pointers.current.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    viewportRef.current!.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, local(e));
    if (pointers.current.size === 1) {
      gesture.current = { moved: 0, pinched: false, lastDist: 0, lastMid: { x: 0, y: 0 } };
    } else if (pointers.current.size === 2) {
      const { dist, mid } = pinchInfo();
      gesture.current.pinched = true;
      gesture.current.lastDist = dist;
      gesture.current.lastMid = mid;
    }
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = local(e);
    pointers.current.set(e.pointerId, cur);
    if (pointers.current.size === 1) {
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      gesture.current.moved += Math.abs(dx) + Math.abs(dy);
      if (gesture.current.moved > CLICK_SLOP) setView((v) => ({ ...v, tx: v.tx + dx, ty: v.ty + dy }));
    } else if (pointers.current.size === 2) {
      const { dist, mid } = pinchInfo();
      const g = gesture.current;
      const factor = g.lastDist ? dist / g.lastDist : 1;
      const dmx = mid.x - g.lastMid.x;
      const dmy = mid.y - g.lastMid.y;
      setView((v) => {
        const scale = clamp(v.scale * factor, MIN_SCALE, MAX_SCALE);
        const k = scale / v.scale;
        return { scale, tx: mid.x - (mid.x - v.tx) * k + dmx, ty: mid.y - (mid.y - v.ty) * k + dmy };
      });
      g.lastDist = dist;
      g.lastMid = mid;
    }
  };

  const onPointerUp = (e: ReactPointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size === 0 && !g.pinched && g.moved <= CLICK_SLOP && e.type === 'pointerup') {
      onMapClick?.(toPoint(e.clientX, e.clientY));
    }
  };

  return (
    <CanvasCtx.Provider value={{ scale: view.scale, toPoint }}>
      <div
        ref={viewportRef}
        className="map-viewport"
        style={{ cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {side > 0 && (
          <div
            ref={contentRef}
            className="map-content"
            style={{
              width: side,
              height: side,
              transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})`,
            }}
          >
            <img className="map-image" src={image} alt="" draggable={false} />
            <svg className="map-svg" viewBox="0 0 1 1" preserveAspectRatio="none">
              {svg}
            </svg>
            {children}
          </div>
        )}
        <div className="map-zoom" onPointerDown={(e) => e.stopPropagation()}>
          <button onClick={() => zoomAt(size.w / 2, size.h / 2, 1.4)} aria-label="放大">
            ＋
          </button>
          <button onClick={() => zoomAt(size.w / 2, size.h / 2, 1 / 1.4)} aria-label="縮小">
            －
          </button>
          <button onClick={fit} aria-label="重置視角">
            ⟲
          </button>
        </div>
      </div>
    </CanvasCtx.Provider>
  );
}

interface PinProps {
  point: Point;
  className?: string;
  style?: CSSProperties;
  title?: string;
  children?: ReactNode;
  onClick?: () => void;
  /** 傳入時可拖曳（編輯模式） */
  onDrag?: (p: Point) => void;
}

/** 釘在地圖座標上的元素，縮放時保持固定大小 */
export function Pin({ point, className, style, title, children, onClick, onDrag }: PinProps) {
  const { scale, toPoint } = useContext(CanvasCtx);
  const drag = useRef<{ id: number; moved: number; x: number; y: number } | null>(null);
  const interactive = !!(onClick || onDrag);

  return (
    <div
      className={`pin ${className ?? ''} ${interactive ? 'interactive' : ''} ${onDrag ? 'draggable' : ''}`}
      title={title}
      style={{
        ...style,
        left: `${point.x * 100}%`,
        top: `${point.y * 100}%`,
        transform: `translate(-50%, -50%) scale(${1 / scale})`,
      }}
      onPointerDown={
        interactive
          ? (e) => {
              e.stopPropagation();
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              drag.current = { id: e.pointerId, moved: 0, x: e.clientX, y: e.clientY };
            }
          : undefined
      }
      onPointerMove={
        interactive
          ? (e) => {
              const d = drag.current;
              if (!d || d.id !== e.pointerId) return;
              d.moved += Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y);
              d.x = e.clientX;
              d.y = e.clientY;
              if (onDrag && d.moved > CLICK_SLOP) onDrag(toPoint(e.clientX, e.clientY));
            }
          : undefined
      }
      onPointerUp={
        interactive
          ? (e) => {
              const d = drag.current;
              drag.current = null;
              if (d && d.moved <= CLICK_SLOP) onClick?.();
              e.stopPropagation();
            }
          : undefined
      }
      onPointerCancel={() => (drag.current = null)}
    >
      {children}
    </div>
  );
}
