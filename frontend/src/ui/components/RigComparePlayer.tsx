import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Eye,
  Layers,
  Loader2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  Smile,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RigViewerConfig } from '../../domain/entities/artifact.ts';

type RigLayerMode = 'both' | 'body' | 'face';
type RigViewAngle = 'aligned' | '3d-front' | '3d-angle' | '3d-side';

interface RigFrameData {
  t: number;
  me?: number;
  ae?: number;
  p2?: [number, number, number][];
  p3?: [number, number, number, number][];
  f2?: [number, number][];
  fb?: number[];
  hp?: [number, number, number];
}

interface RigDataset {
  version: number;
  fps: number;
  frame_count: number;
  duration_sec: number;
  width: number;
  height: number;
  aspect_ratio: number;
  has_body: boolean;
  has_face: boolean;
  body_detection_rate: number;
  face_detection_rate: number;
  estimated_bpm?: number | null;
  blendshape_keys: string[];
  face_contours: Record<string, number[]>;
  frames: RigFrameData[];
}

interface InterpolatedFrame {
  frameIndex: number;
  t: number;
  p2?: [number, number, number][];
  p3?: [number, number, number, number][];
  f2?: [number, number][];
  fb?: number[];
  hp?: [number, number, number];
}

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1] as const;

// MediaPipe 33-joint pose skeleton connections grouped by anatomical region for clear color coding
const POSE_CONNECTIONS: { from: number; to: number; group: 'torso' | 'left' | 'right' | 'head' }[] = [
  // Torso
  { from: 11, to: 12, group: 'torso' },
  { from: 11, to: 23, group: 'torso' },
  { from: 12, to: 24, group: 'torso' },
  { from: 23, to: 24, group: 'torso' },
  // Head / Face orientation cues
  { from: 0, to: 2, group: 'head' },
  { from: 0, to: 5, group: 'head' },
  { from: 2, to: 7, group: 'head' },
  { from: 5, to: 8, group: 'head' },
  { from: 9, to: 10, group: 'head' },
  // Left arm & hand
  { from: 11, to: 13, group: 'left' },
  { from: 13, to: 15, group: 'left' },
  { from: 15, to: 17, group: 'left' },
  { from: 15, to: 19, group: 'left' },
  { from: 15, to: 21, group: 'left' },
  { from: 17, to: 19, group: 'left' },
  // Right arm & hand
  { from: 12, to: 14, group: 'right' },
  { from: 14, to: 16, group: 'right' },
  { from: 16, to: 18, group: 'right' },
  { from: 16, to: 20, group: 'right' },
  { from: 16, to: 22, group: 'right' },
  { from: 18, to: 20, group: 'right' },
  // Left leg & foot
  { from: 23, to: 25, group: 'left' },
  { from: 25, to: 27, group: 'left' },
  { from: 27, to: 29, group: 'left' },
  { from: 27, to: 31, group: 'left' },
  { from: 29, to: 31, group: 'left' },
  // Right leg & foot
  { from: 24, to: 26, group: 'right' },
  { from: 26, to: 28, group: 'right' },
  { from: 28, to: 30, group: 'right' },
  { from: 28, to: 32, group: 'right' },
  { from: 30, to: 32, group: 'right' },
];

const GROUP_COLORS: Record<'torso' | 'left' | 'right' | 'head', string> = {
  torso: '#f5c542',
  left: '#38bdf8',
  right: '#fb7185',
  head: '#e2e8f0',
};

const HUD_EXPRESSIONS: { key: string; label: string; color: string }[] = [
  { key: 'jawOpen', label: '입 벌림', color: '#f59e0b' },
  { key: 'mouthSmileLeft', label: '미소 (좌)', color: '#fb7185' },
  { key: 'mouthSmileRight', label: '미소 (우)', color: '#fb7185' },
  { key: 'eyeBlinkLeft', label: '윙크/깜빡 (좌)', color: '#38bdf8' },
  { key: 'eyeBlinkRight', label: '윙크/깜빡 (우)', color: '#38bdf8' },
  { key: 'browInnerUp', label: '눈썹 올림', color: '#a78bfa' },
  { key: 'mouthPucker', label: '입술 모으기', color: '#34d399' },
  { key: 'cheekPuff', label: '볼/표정', color: '#f472b6' },
];

const rigDataCache = new Map<string, Promise<RigDataset>>();

function fetchRigDataset(url: string): Promise<RigDataset> {
  const cached = rigDataCache.get(url);
  if (cached) return cached;
  const req = fetch(url, { credentials: 'same-origin' })
    .then(async (res) => {
      if (!res.ok) throw new Error(`리깅 데이터를 불러오지 못했습니다 (HTTP ${res.status})`);
      return (await res.json()) as RigDataset;
    })
    .catch((err) => {
      rigDataCache.delete(url);
      throw err;
    });
  if (rigDataCache.size >= 6) {
    const oldest = rigDataCache.keys().next().value;
    if (oldest) rigDataCache.delete(oldest);
  }
  rigDataCache.set(url, req);
  return req;
}

function formatTimecode(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${secs.toFixed(2).padStart(5, '0')}`;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function sampleRigFrame(data: RigDataset, timeSec: number): InterpolatedFrame | null {
  const frames = data.frames;
  if (!frames || frames.length === 0) return null;
  const fps = data.fps || 24;
  const exactIdx = Math.max(0, Math.min(frames.length - 1, timeSec * fps));
  const i0 = Math.floor(exactIdx);
  const i1 = Math.min(frames.length - 1, i0 + 1);
  const alpha = exactIdx - i0;
  const f0 = frames[i0];
  const f1 = frames[i1];

  if (!f0) return null;
  if (i0 === i1 || alpha < 0.001 || !f1) {
    return {
      frameIndex: i0,
      t: f0.t,
      p2: f0.p2,
      p3: f0.p3,
      f2: f0.f2,
      fb: f0.fb,
      hp: f0.hp,
    };
  }

  const p2 =
    f0.p2 && f1.p2 && f0.p2.length === f1.p2.length
      ? f0.p2.map((pt, i): [number, number, number] => [
          lerp(pt[0], f1.p2![i][0], alpha),
          lerp(pt[1], f1.p2![i][1], alpha),
          lerp(pt[2], f1.p2![i][2], alpha),
        ])
      : f0.p2;

  const p3 =
    f0.p3 && f1.p3 && f0.p3.length === f1.p3.length
      ? f0.p3.map((pt, i): [number, number, number, number] => [
          lerp(pt[0], f1.p3![i][0], alpha),
          lerp(pt[1], f1.p3![i][1], alpha),
          lerp(pt[2], f1.p3![i][2], alpha),
          lerp(pt[3], f1.p3![i][3], alpha),
        ])
      : f0.p3;

  const f2 =
    f0.f2 && f1.f2 && f0.f2.length === f1.f2.length
      ? f0.f2.map((pt, i): [number, number] => [
          lerp(pt[0], f1.f2![i][0], alpha),
          lerp(pt[1], f1.f2![i][1], alpha),
        ])
      : f0.f2;

  const fb =
    f0.fb && f1.fb && f0.fb.length === f1.fb.length
      ? f0.fb.map((v, i) => lerp(v, f1.fb![i], alpha))
      : f0.fb;

  const hp: [number, number, number] | undefined =
    f0.hp && f1.hp
      ? [
          lerp(f0.hp[0], f1.hp[0], alpha),
          lerp(f0.hp[1], f1.hp[1], alpha),
          lerp(f0.hp[2], f1.hp[2], alpha),
        ]
      : f0.hp;

  return {
    frameIndex: Math.round(exactIdx),
    t: timeSec,
    p2,
    p3,
    f2,
    fb,
    hp,
  };
}

function drawStudioBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, is3d: boolean) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.65, '#111827');
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  if (is3d) {
    // Perspective ground grid
    const horizonY = h * 0.78;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = horizonY + ((h - horizonY) * (i * i)) / 25;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    const cx = w * 0.5;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * (w * 0.06), horizonY);
      ctx.lineTo(cx + i * (w * 0.24), h);
      ctx.stroke();
    }
  } else {
    // Calibrated 2D alignment grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    ctx.lineWidth = 1;
    const cols = 6;
    const rows = 10;
    for (let i = 1; i < cols; i++) {
      const x = (w * i) / cols;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let j = 1; j < rows; j++) {
      const y = (h * j) / rows;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawFaceContours(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  contours: Record<string, number[]>,
  mapX: (x: number) => number,
  mapY: (y: number) => number,
  scale = 1,
) {
  const styles: Record<string, { color: string; width: number }> = {
    oval: { color: 'rgba(148, 163, 184, 0.72)', width: 1.4 * scale },
    leftEyebrow: { color: '#38bdf8', width: 1.8 * scale },
    rightEyebrow: { color: '#fb7185', width: 1.8 * scale },
    leftEye: { color: '#7dd3fc', width: 1.6 * scale },
    rightEye: { color: '#fda4af', width: 1.6 * scale },
    leftIris: { color: '#fde047', width: 1.5 * scale },
    rightIris: { color: '#fde047', width: 1.5 * scale },
    noseBridge: { color: '#cbd5e1', width: 1.4 * scale },
    noseBottom: { color: '#cbd5e1', width: 1.4 * scale },
    lipsOuter: { color: '#f472b6', width: 1.9 * scale },
    lipsInner: { color: '#fbbf24', width: 1.4 * scale },
  };

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const [name, indices] of Object.entries(contours)) {
    if (!indices || indices.length < 2) continue;
    const style = styles[name] ?? { color: '#e2e8f0', width: 1.2 * scale };
    ctx.strokeStyle = style.color;
    ctx.lineWidth = style.width;

    if (name === 'leftIris' || name === 'rightIris') {
      const center = pts[indices[0]];
      if (center) {
        ctx.fillStyle = style.color;
        ctx.beginPath();
        ctx.arc(mapX(center[0]), mapY(center[1]), Math.max(1.8, 2.4 * scale), 0, Math.PI * 2);
        ctx.fill();
      }
      continue;
    }

    ctx.beginPath();
    let started = false;
    for (const idx of indices) {
      const pt = pts[idx];
      if (!pt) continue;
      const x = mapX(pt[0]);
      const y = mapY(pt[1]);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawSkeleton2D(
  ctx: CanvasRenderingContext2D,
  p2: [number, number, number][],
  w: number,
  h: number,
  isOverlay = false,
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Spine helper (mid-shoulder to mid-hip, nose to mid-shoulder)
  const ls = p2[11];
  const rs = p2[12];
  const lh = p2[23];
  const rh = p2[24];
  const nose = p2[0];
  if (ls && rs && lh && rh && Math.min(ls[2], rs[2], lh[2], rh[2]) > 0.25) {
    const msx = ((ls[0] + rs[0]) / 2) * w;
    const msy = ((ls[1] + rs[1]) / 2) * h;
    const mhx = ((lh[0] + rh[0]) / 2) * w;
    const mhy = ((lh[1] + rh[1]) / 2) * h;
    ctx.strokeStyle = isOverlay ? 'rgba(245, 197, 66, 0.78)' : '#f5c542';
    ctx.lineWidth = isOverlay ? 2.5 : 3.2;
    ctx.beginPath();
    ctx.moveTo(msx, msy);
    ctx.lineTo(mhx, mhy);
    ctx.stroke();

    if (nose && nose[2] > 0.25) {
      ctx.strokeStyle = isOverlay ? 'rgba(226, 232, 240, 0.72)' : '#e2e8f0';
      ctx.lineWidth = isOverlay ? 2 : 2.6;
      ctx.beginPath();
      ctx.moveTo(msx, msy);
      ctx.lineTo(nose[0] * w, nose[1] * h);
      ctx.stroke();
    }
  }

  for (const conn of POSE_CONNECTIONS) {
    const a = p2[conn.from];
    const b = p2[conn.to];
    if (!a || !b) continue;
    const vis = Math.min(a[2], b[2]);
    if (vis < 0.22) continue;
    ctx.globalAlpha = Math.max(0.3, Math.min(1, vis)) * (isOverlay ? 0.82 : 1);
    ctx.strokeStyle = GROUP_COLORS[conn.group];
    ctx.lineWidth = conn.group === 'head' ? (isOverlay ? 1.5 : 1.8) : (isOverlay ? 2.6 : 3.4);
    ctx.beginPath();
    ctx.moveTo(a[0] * w, a[1] * h);
    ctx.lineTo(b[0] * w, b[1] * h);
    ctx.stroke();
  }

  // Draw joint nodes
  const keyJoints = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32];
  for (const idx of keyJoints) {
    const pt = p2[idx];
    if (!pt || pt[2] < 0.25) continue;
    const x = pt[0] * w;
    const y = pt[1] * h;
    ctx.globalAlpha = Math.max(0.4, Math.min(1, pt[2]));
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(x, y, isOverlay ? 3.5 : 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle =
      idx === 0
        ? '#f8fafc'
        : idx % 2 === 1
          ? '#38bdf8'
          : '#fb7185';
    ctx.beginPath();
    ctx.arc(x, y, isOverlay ? 2.3 : 3.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSkeleton3D(
  ctx: CanvasRenderingContext2D,
  p3: [number, number, number, number][],
  w: number,
  h: number,
  yawRad: number,
) {
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);
  const camDist = 2.6;
  const focal = Math.min(w, h) * 1.08;
  const cx = w * 0.5;
  const cy = h * 0.49;

  const project = (pt: [number, number, number, number]): [number, number, number] => {
    const rx = pt[0] * cosY + pt[2] * sinY;
    const ry = pt[1];
    const rz = -pt[0] * sinY + pt[2] * cosY;
    const denom = Math.max(0.6, camDist + rz);
    return [cx + (rx / denom) * focal, cy + (ry / denom) * focal, pt[3]];
  };

  const proj = p3.map(project);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Spine
  const ls = proj[11];
  const rs = proj[12];
  const lh = proj[23];
  const rh = proj[24];
  const nose = proj[0];
  if (ls && rs && lh && rh) {
    const msx = (ls[0] + rs[0]) / 2;
    const msy = (ls[1] + rs[1]) / 2;
    const mhx = (lh[0] + rh[0]) / 2;
    const mhy = (lh[1] + rh[1]) / 2;
    ctx.strokeStyle = '#f5c542';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(msx, msy);
    ctx.lineTo(mhx, mhy);
    ctx.stroke();
    if (nose) {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(msx, msy);
      ctx.lineTo(nose[0], nose[1]);
      ctx.stroke();
      // Stylized head ring in 3D view
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(nose[0], nose[1] - 6, 16, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  for (const conn of POSE_CONNECTIONS) {
    const a = proj[conn.from];
    const b = proj[conn.to];
    if (!a || !b) continue;
    const vis = Math.min(a[2], b[2]);
    if (vis < 0.2) continue;
    ctx.globalAlpha = Math.max(0.35, Math.min(1, vis));
    ctx.strokeStyle = GROUP_COLORS[conn.group];
    ctx.lineWidth = conn.group === 'head' ? 1.8 : 3.6;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }

  const keyJoints = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32];
  for (const idx of keyJoints) {
    const pt = proj[idx];
    if (!pt || pt[2] < 0.22) continue;
    ctx.globalAlpha = Math.max(0.45, Math.min(1, pt[2]));
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(pt[0], pt[1], 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = idx === 0 ? '#f8fafc' : idx % 2 === 1 ? '#38bdf8' : '#fb7185';
    ctx.beginPath();
    ctx.arc(pt[0], pt[1], 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFaceZoomed(
  ctx: CanvasRenderingContext2D,
  f2: [number, number][],
  contours: Record<string, number[]>,
  srcWidth: number,
  srcHeight: number,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  lineScale = 1,
) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of f2) {
    const px = x * srcWidth;
    const py = y * srcHeight;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  const fw = Math.max(10, maxX - minX);
  const fh = Math.max(10, maxY - minY);
  const fcx = (minX + maxX) / 2;
  const fcy = (minY + maxY) / 2;
  const fitScale = Math.min((boxW * 0.78) / fw, (boxH * 0.78) / fh);
  const targetCx = boxX + boxW / 2;
  const targetCy = boxY + boxH / 2;

  drawFaceContours(
    ctx,
    f2,
    contours,
    (x) => targetCx + (x * srcWidth - fcx) * fitScale,
    (y) => targetCy + (y * srcHeight - fcy) * fitScale,
    lineScale,
  );
}

export function RigComparePlayer({ config }: { config: RigViewerConfig }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const isScrubbingRef = useRef(false);
  const lastRenderedTimeRef = useRef<number>(-1);
  const lastHudUpdateRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(0);

  const [rigData, setRigData] = useState<RigDataset | null>(null);
  const [rigLoading, setRigLoading] = useState(true);
  const [rigError, setRigError] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(config.durationSec || 0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isLoop, setIsLoop] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.9);
  const [syncOffset, setSyncOffset] = useState(0);

  const [layerMode, setLayerMode] = useState<RigLayerMode>(config.defaultRigMode);
  const [viewAngle, setViewAngle] = useState<RigViewAngle>('aligned');
  const [overlayOnVideo, setOverlayOnVideo] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [liveFrameIdx, setLiveFrameIdx] = useState(0);
  const [liveHeadPose, setLiveHeadPose] = useState<[number, number, number] | null>(null);
  const [liveBlendshapes, setLiveBlendshapes] = useState<Record<string, number>>({});

  // Load rig_data.json
  useEffect(() => {
    let cancelled = false;
    setRigLoading(true);
    setRigError(null);
    setRigData(null);

    void fetchRigDataset(config.rigDataUrl).then(
      (data) => {
        if (cancelled) return;
        setRigData(data);
        setRigLoading(false);
        if (data.duration_sec > 0) {
          setDuration((prev) => (prev > 0 ? prev : data.duration_sec));
        }
      },
      (err: unknown) => {
        if (cancelled) return;
        setRigLoading(false);
        setRigError(err instanceof Error ? err.message : '리깅 데이터를 불러오지 못했습니다.');
      },
    );

    return () => {
      cancelled = true;
    };
  }, [config.rigDataUrl]);

  // Downsample audio & motion energy bars for the progress bar background (max 96 bars)
  const energyBars = useMemo(() => {
    if (!rigData?.frames?.length) return [];
    const total = rigData.frames.length;
    const buckets = Math.min(96, total);
    const out: { ae: number; me: number }[] = [];
    for (let i = 0; i < buckets; i++) {
      const start = Math.floor((i * total) / buckets);
      const end = Math.max(start + 1, Math.floor(((i + 1) * total) / buckets));
      let maxAe = 0;
      let maxMe = 0;
      for (let j = start; j < end; j++) {
        const f = rigData.frames[j];
        if ((f.ae ?? 0) > maxAe) maxAe = f.ae ?? 0;
        if ((f.me ?? 0) > maxMe) maxMe = f.me ?? 0;
      }
      out.push({ ae: maxAe, me: maxMe });
    }
    return out;
  }, [rigData]);

  const drawAtTime = useCallback(
    (timeSec: number, forceHud = false) => {
      const rigCanvas = rigCanvasRef.current;
      const overlayCanvas = overlayCanvasRef.current;
      const sampleTime = Math.max(0, timeSec + syncOffset);
      const sampled = rigData ? sampleRigFrame(rigData, sampleTime) : null;

      // Throttle React HUD state updates while keeping canvas at 60fps
      const nowMs = performance.now();
      if (sampled && (forceHud || nowMs - lastHudUpdateRef.current >= 45)) {
        lastHudUpdateRef.current = nowMs;
        setLiveFrameIdx(sampled.frameIndex);
        setLiveHeadPose(sampled.hp ?? null);
        if (sampled.fb && rigData?.blendshape_keys) {
          const map: Record<string, number> = {};
          for (let i = 0; i < rigData.blendshape_keys.length; i++) {
            map[rigData.blendshape_keys[i]] = sampled.fb[i] ?? 0;
          }
          setLiveBlendshapes(map);
        } else {
          setLiveBlendshapes({});
        }
      }

      // Draw Right Pane (Rig Canvas)
      if (rigCanvas) {
        const rect = rigCanvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.max(1, Math.round(rect.width * dpr));
        const targetH = Math.max(1, Math.round(rect.height * dpr));
        if (rigCanvas.width !== targetW || rigCanvas.height !== targetH) {
          rigCanvas.width = targetW;
          rigCanvas.height = targetH;
        }
        const ctx = rigCanvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const w = rect.width;
          const h = rect.height;
          const is3d = layerMode !== 'face' && viewAngle !== 'aligned';
          drawStudioBackdrop(ctx, w, h, is3d);

          if (sampled && rigData) {
            if (layerMode === 'face') {
              if (sampled.f2) {
                drawFaceZoomed(ctx, sampled.f2, rigData.face_contours, rigData.width, rigData.height, 0, 0, w, h, 1.35);
              } else {
                ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
                ctx.font = '12px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('이 프레임에서 얼굴 미감지', w / 2, h / 2);
              }
            } else {
              // Body layer
              if (viewAngle === 'aligned') {
                if (sampled.p2) {
                  drawSkeleton2D(ctx, sampled.p2, w, h, false);
                }
                if (layerMode === 'both' && sampled.f2) {
                  // Draw aligned face rig on skeleton head
                  drawFaceContours(ctx, sampled.f2, rigData.face_contours, (x) => x * w, (y) => y * h, 0.85);
                  // Draw zoomed face PiP box in top-right corner for crisp expression inspection
                  const pipSize = Math.min(w * 0.34, h * 0.24, 128);
                  const pipX = w - pipSize - 8;
                  const pipY = 34;
                  ctx.save();
                  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
                  ctx.strokeStyle = 'rgba(245, 197, 66, 0.45)';
                  ctx.lineWidth = 1;
                  ctx.beginPath();
                  ctx.roundRect(pipX, pipY, pipSize, pipSize, 8);
                  ctx.fill();
                  ctx.stroke();
                  drawFaceZoomed(
                    ctx,
                    sampled.f2,
                    rigData.face_contours,
                    rigData.width,
                    rigData.height,
                    pipX,
                    pipY,
                    pipSize,
                    pipSize,
                    0.85,
                  );
                  ctx.fillStyle = 'rgba(245, 197, 66, 0.85)';
                  ctx.font = '600 9px sans-serif';
                  ctx.fillText('FACE RIG', pipX + 6, pipY + 12);
                  ctx.restore();
                }
              } else if (sampled.p3) {
                const yaw =
                  viewAngle === '3d-side' ? Math.PI / 2 : viewAngle === '3d-angle' ? 0.56 : 0;
                drawSkeleton3D(ctx, sampled.p3, w, h, yaw);
                if (layerMode === 'both' && sampled.f2) {
                  const pipSize = Math.min(w * 0.34, h * 0.24, 128);
                  const pipX = w - pipSize - 8;
                  const pipY = 34;
                  ctx.save();
                  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
                  ctx.strokeStyle = 'rgba(245, 197, 66, 0.45)';
                  ctx.lineWidth = 1;
                  ctx.beginPath();
                  ctx.roundRect(pipX, pipY, pipSize, pipSize, 8);
                  ctx.fill();
                  ctx.stroke();
                  drawFaceZoomed(
                    ctx,
                    sampled.f2,
                    rigData.face_contours,
                    rigData.width,
                    rigData.height,
                    pipX,
                    pipY,
                    pipSize,
                    pipSize,
                    0.85,
                  );
                  ctx.fillStyle = 'rgba(245, 197, 66, 0.85)';
                  ctx.font = '600 9px sans-serif';
                  ctx.fillText('FACE RIG', pipX + 6, pipY + 12);
                  ctx.restore();
                }
              }
            }
          }
        }
      }

      // Draw optional overlay canvas on Left Video Pane
      if (overlayCanvas) {
        const rect = overlayCanvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const targetW = Math.max(1, Math.round(rect.width * dpr));
        const targetH = Math.max(1, Math.round(rect.height * dpr));
        if (overlayCanvas.width !== targetW || overlayCanvas.height !== targetH) {
          overlayCanvas.width = targetW;
          overlayCanvas.height = targetH;
        }
        const ctx = overlayCanvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, rect.width, rect.height);
          if (overlayOnVideo && sampled && rigData) {
            if (layerMode !== 'face' && sampled.p2) {
              drawSkeleton2D(ctx, sampled.p2, rect.width, rect.height, true);
            }
            if (layerMode !== 'body' && sampled.f2) {
              drawFaceContours(
                ctx,
                sampled.f2,
                rigData.face_contours,
                (x) => x * rect.width,
                (y) => y * rect.height,
                0.85,
              );
            }
          }
        }
      }
    },
    [rigData, syncOffset, layerMode, viewAngle, overlayOnVideo],
  );

  // Sync video volume / mute / rate / loop
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = playbackRate;
    v.loop = isLoop;
    v.muted = isMuted;
    v.volume = volume;
  }, [playbackRate, isLoop, isMuted, volume]);

  // Redraw immediately whenever visual mode or rig data changes
  useEffect(() => {
    lastRenderedTimeRef.current = -1;
    const t = videoRef.current ? videoRef.current.currentTime : currentTimeRef.current;
    drawAtTime(t, true);
  }, [drawAtTime]);

  // Render loop synced to video clock (only redraws when playback advances)
  useEffect(() => {
    const tick = () => {
      const v = videoRef.current;
      if (v && !isScrubbingRef.current) {
        const t = v.currentTime;
        if (Math.abs(t - lastRenderedTimeRef.current) > 0.0005) {
          lastRenderedTimeRef.current = t;
          currentTimeRef.current = t;
          setCurrentTime(t);
          drawAtTime(t, false);
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [drawAtTime]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) {
      if (v.ended) v.currentTime = 0;
      void v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, []);

  const seekTo = useCallback(
    (nextSec: number) => {
      const maxDur = duration || rigData?.duration_sec || 0;
      const clamped = Math.max(0, Math.min(maxDur, nextSec));
      const v = videoRef.current;
      if (v) {
        v.currentTime = clamped;
      }
      lastRenderedTimeRef.current = clamped;
      currentTimeRef.current = clamped;
      setCurrentTime(clamped);
      drawAtTime(clamped, true);
    },
    [duration, rigData?.duration_sec, drawAtTime],
  );

  const stepFrame = useCallback(
    (deltaFrames: number) => {
      const v = videoRef.current;
      if (v && !v.paused) v.pause();
      const fps = rigData?.fps || config.fps || 24;
      const base = v ? v.currentTime : currentTimeRef.current;
      seekTo(base + deltaFrames / fps);
    },
    [rigData?.fps, config.fps, seekTo],
  );

  const aspectRatio = useMemo(() => {
    const w = rigData?.width || config.width || 540;
    const h = rigData?.height || config.height || 960;
    return Math.max(0.45, Math.min(1.9, w / h));
  }, [rigData?.width, rigData?.height, config.width, config.height]);

  const bodyPct = Math.round((rigData?.body_detection_rate ?? config.bodyDetectionRate) * 100);
  const facePct = Math.round((rigData?.face_detection_rate ?? config.faceDetectionRate) * 100);
  const totalFrames = rigData?.frame_count || config.frameCount || 0;
  const displayDuration = duration || rigData?.duration_sec || config.durationSec || 0;
  const progressPct = displayDuration > 0 ? Math.min(100, (currentTime / displayDuration) * 100) : 0;
  const hasCustomAdvancedState =
    layerMode !== config.defaultRigMode ||
    viewAngle !== 'aligned' ||
    overlayOnVideo ||
    playbackRate !== 1 ||
    !isLoop ||
    isMuted ||
    syncOffset !== 0;

  return (
    <section className="rounded-xl overflow-hidden border border-white/15 bg-[#0b101d] text-paper shadow-lg">
      {/* Side-by-Side Stage: Original Video+Sound (Left) | Live Skeleton & Face Rig (Right) */}
      <div className="p-2.5 sm:p-3 bg-[#080c16]">
        <div className="grid grid-cols-2 gap-2 sm:gap-3 items-center justify-items-center">
          {/* Left Pane: Original Video + Sound */}
          <div
            onClick={togglePlay}
            style={{ aspectRatio: String(aspectRatio) }}
            className="relative w-full max-h-[520px] rounded-lg overflow-hidden border border-white/12 bg-black cursor-pointer select-none"
          >
            <video
              ref={videoRef}
              src={config.videoUrl}
              poster={config.thumbnailUrl}
              playsInline
              preload="auto"
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (Number.isFinite(v.duration) && v.duration > 0) {
                  setDuration(v.duration);
                }
                v.playbackRate = playbackRate;
                v.loop = isLoop;
                v.muted = isMuted;
                v.volume = volume;
                drawAtTime(v.currentTime);
              }}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
              onSeeked={(e) => {
                setCurrentTime(e.currentTarget.currentTime);
                drawAtTime(e.currentTarget.currentTime);
              }}
              className="w-full h-full object-contain block"
            />
            <canvas
              ref={overlayCanvasRef}
              className="pointer-events-none absolute inset-0 w-full h-full"
            />
            <div className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-semibold text-white/90 backdrop-blur-xs">
              <span>원본</span>
              {isMuted && <VolumeX className="w-3 h-3 text-clay-line" />}
            </div>
            {!isPlaying && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15">
                <span className="w-11 h-11 rounded-full bg-black/65 border border-white/25 flex items-center justify-center text-white shadow-lg">
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                </span>
              </div>
            )}
          </div>

          {/* Right Pane: Synchronized Skeleton & Face Rig Canvas */}
          <div
            onClick={togglePlay}
            style={{ aspectRatio: String(aspectRatio) }}
            className="relative w-full max-h-[520px] rounded-lg overflow-hidden border border-white/12 bg-[#0f172a] cursor-pointer select-none"
          >
            <canvas ref={rigCanvasRef} className="w-full h-full block" />

            <div className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-semibold text-gold backdrop-blur-xs">
              <span>
                {layerMode === 'face'
                  ? '얼굴 리깅'
                  : layerMode === 'body'
                    ? `뼈대 리깅${viewAngle === 'aligned' ? '' : ` (${viewAngle.replace('3d-', '3D ')})`}`
                    : `리깅${viewAngle === 'aligned' ? '' : ` (${viewAngle.replace('3d-', '3D ')})`}`}
              </span>
            </div>

            {rigLoading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 text-xs text-paper/80">
                <Loader2 className="w-5 h-5 animate-spin text-gold" />
                <span>리깅 프레임 데이터 불러오는 중...</span>
              </div>
            )}

            {rigError && (
              <div className="absolute inset-0 flex items-center justify-center p-4 text-center bg-black/70 text-xs text-clay-line">
                {rigError}
              </div>
            )}

            {showAdvanced && (
              <div className="pointer-events-none absolute bottom-2 left-2 right-2 flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono text-paper/75">
                <span className="px-1.5 py-0.5 rounded bg-black/65">
                  F {liveFrameIdx + 1}/{totalFrames || '-'} ({rigData?.fps || config.fps}fps)
                </span>
                {liveHeadPose && (
                  <span className="px-1.5 py-0.5 rounded bg-black/65 text-sky-300">
                    P {liveHeadPose[0].toFixed(0)}° · Y {liveHeadPose[1].toFixed(0)}° · R {liveHeadPose[2].toFixed(0)}°
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Essential Bar: Play Button + Synchronized Progress Bar + Advanced Toggle */}
      <div className="px-3 py-2.5 sm:px-3.5 bg-[#111827] border-t border-white/10">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? '일시정지' : '재생'}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gold text-ink text-xs font-bold hover:opacity-90 transition-opacity"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span className="hidden sm:inline">{isPlaying ? '일시정지' : '재생'}</span>
          </button>

          {/* Scrubbable Progress Bar with Beat & Motion Energy Strip */}
          <div className="flex-1 min-w-0">
            <div className="relative h-7 flex items-center">
              <div className="pointer-events-none absolute inset-x-0 bottom-2 top-0.5 flex items-end gap-[1px] opacity-80">
                {energyBars.map((bar, i) => {
                  const barPct = ((i + 0.5) / energyBars.length) * 100;
                  const played = barPct <= progressPct;
                  return (
                    <div key={i} className="flex-1 h-full flex items-end gap-[0.5px]">
                      <div
                        style={{ height: `${Math.max(8, Math.round(bar.ae * 100))}%` }}
                        className={`w-1/2 rounded-t-[1px] ${played ? 'bg-gold' : 'bg-gold/30'}`}
                      />
                      <div
                        style={{ height: `${Math.max(6, Math.round(bar.me * 100))}%` }}
                        className={`w-1/2 rounded-t-[1px] ${played ? 'bg-sky-400' : 'bg-sky-400/25'}`}
                      />
                    </div>
                  );
                })}
              </div>

              <input
                type="range"
                aria-label="영상 및 리깅 재생 위치"
                min={0}
                max={displayDuration || 1}
                step={0.005}
                value={Math.min(displayDuration || 1, currentTime)}
                onPointerDown={() => {
                  isScrubbingRef.current = true;
                }}
                onPointerUp={() => {
                  isScrubbingRef.current = false;
                }}
                onPointerCancel={() => {
                  isScrubbingRef.current = false;
                }}
                onChange={(e) => {
                  seekTo(Number(e.target.value));
                }}
                className="relative z-10 w-full h-6 accent-gold cursor-pointer bg-transparent"
              />
            </div>

            <div className="flex items-center justify-between text-[10px] font-mono text-paper/65 -mt-0.5">
              <span>{formatTimecode(currentTime)}</span>
              <span>{formatTimecode(displayDuration)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
              showAdvanced
                ? 'bg-gold/15 text-gold border-gold/40'
                : 'bg-white/6 text-paper/75 border-white/10 hover:bg-white/12 hover:text-paper'
            }`}
            title={showAdvanced ? '고급 옵션 접기' : '고급 옵션 펼치기'}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>고급</span>
            <span className="hidden sm:inline">옵션</span>
            {hasCustomAdvancedState && !showAdvanced && (
              <span className="w-1.5 h-1.5 rounded-full bg-gold" aria-hidden="true" />
            )}
            {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Collapsible Advanced Options */}
      {showAdvanced && (
        <div className="bg-[#0d1322] border-t border-white/10 divide-y divide-white/8">
          {/* Meta Badges & Display Layer / View Controls */}
          <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gold/20 text-gold text-[11px] font-bold">
                <Activity className="w-3 h-3" />
                원본 ↔ 리깅
              </span>
              <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 text-[11px] font-semibold">
                뼈대 {bodyPct}%
              </span>
              <span className="px-2 py-0.5 rounded-full bg-pink-500/15 text-pink-300 text-[11px] font-semibold">
                얼굴 {facePct}%
              </span>
              {config.estimatedBpm && (
                <span className="px-2 py-0.5 rounded-full bg-[#ffd60a]/12 text-[#ffd60a] text-[11px] font-semibold">
                  ~{config.estimatedBpm} BPM
                </span>
              )}
              {config.sourceUrl && (
                <a
                  href={config.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/8 hover:bg-white/15 text-paper/80 text-[11px] transition-colors"
                >
                  원본 쇼츠
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center rounded-md bg-black/40 p-0.5 border border-white/10">
                {(
                  [
                    { id: 'both', label: '뼈대+얼굴', icon: <Layers className="w-3 h-3" /> },
                    { id: 'body', label: '뼈대', icon: <User className="w-3 h-3" /> },
                    { id: 'face', label: '얼굴', icon: <Smile className="w-3 h-3" /> },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLayerMode(opt.id)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                      layerMode === opt.id
                        ? 'bg-gold text-ink'
                        : 'text-paper/70 hover:text-paper'
                    }`}
                  >
                    {opt.icon}
                    {opt.label}
                  </button>
                ))}
              </div>

              {layerMode !== 'face' && (
                <div className="inline-flex items-center rounded-md bg-black/40 p-0.5 border border-white/10">
                  {(
                    [
                      { id: 'aligned', label: '2D 정렬' },
                      { id: '3d-front', label: '3D 정면' },
                      { id: '3d-angle', label: '3D 3/4' },
                      { id: '3d-side', label: '3D 측면' },
                    ] as const
                  ).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setViewAngle(v.id)}
                      className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                        viewAngle === v.id
                          ? 'bg-sky-400/25 text-sky-200 border border-sky-400/40'
                          : 'text-paper/65 hover:text-paper'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setOverlayOnVideo((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                  overlayOnVideo
                    ? 'bg-gold/20 text-gold border-gold/40'
                    : 'bg-white/5 text-paper/70 border-white/10 hover:bg-white/10'
                }`}
                title="원본 영상 위에 뼈대·얼굴 와이어프레임 겹쳐보기"
              >
                <Eye className="w-3 h-3" />
                영상 오버레이
              </button>
            </div>
          </div>

          {/* Fine Transport, Speed, Audio & Sync Offset Controls */}
          <div className="px-3.5 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => seekTo(0)}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-paper/80 text-[11px] font-medium transition-colors"
                  title="처음으로 (00:00)"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  처음
                </button>

                <button
                  type="button"
                  onClick={() => stepFrame(-1)}
                  className="inline-flex items-center gap-0.5 px-2 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-paper/80 text-[11px] font-medium transition-colors"
                  title="이전 프레임 (-1f)"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  -1f
                </button>

                <button
                  type="button"
                  onClick={() => stepFrame(1)}
                  className="inline-flex items-center gap-0.5 px-2 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-paper/80 text-[11px] font-medium transition-colors"
                  title="다음 프레임 (+1f)"
                >
                  +1f
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsLoop((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                    isLoop
                      ? 'bg-gold/20 text-gold border-gold/40'
                      : 'bg-white/5 text-paper/65 border-white/10 hover:bg-white/10'
                  }`}
                  title="반복 재생 토글"
                >
                  <Repeat className="w-3.5 h-3.5" />
                  반복
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-md bg-black/40 p-0.5 border border-white/10">
                  {SPEED_OPTIONS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setPlaybackRate(spd)}
                      className={`px-1.5 py-0.5 rounded text-[11px] font-mono transition-colors ${
                        playbackRate === spd
                          ? 'bg-gold text-ink font-bold'
                          : 'text-paper/65 hover:text-paper'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>

                <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/5 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    className="text-paper/80 hover:text-gold transition-colors"
                    title={isMuted ? '음소거 해제' : '음소거'}
                  >
                    {isMuted || volume === 0 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                  <input
                    type="range"
                    aria-label="볼륨"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setVolume(next);
                      if (next > 0 && isMuted) setIsMuted(false);
                    }}
                    className="w-14 sm:w-16 accent-gold cursor-pointer"
                  />
                </div>

                <label
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-[10px] text-paper/65"
                  title="리깅 프레임 싱크 미세 보정"
                >
                  <span>싱크</span>
                  <input
                    type="range"
                    aria-label="리깅 싱크 오프셋"
                    min={-0.3}
                    max={0.3}
                    step={0.02}
                    value={syncOffset}
                    onChange={(e) => setSyncOffset(Number(e.target.value))}
                    className="w-14 accent-sky-400 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setSyncOffset(0)}
                    className="font-mono text-paper/80 hover:text-gold min-w-[38px] text-right"
                    title="클릭 시 0ms 초기화"
                  >
                    {syncOffset >= 0 ? `+${Math.round(syncOffset * 1000)}` : Math.round(syncOffset * 1000)}ms
                  </button>
                </label>
              </div>
            </div>

            <div className="text-[10px] text-paper/45">
              노랑: 사운드 비트 · 하늘: 모션 에너지 (프로그레스 바를 드래그해 프레임 단위 비교)
            </div>
          </div>

          {/* Live Facial BlendShape Rigging Meters */}
          {config.hasFace && (
            <div className="px-3.5 py-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-1.5">
                {HUD_EXPRESSIONS.map((item) => {
                  const val = Math.max(0, Math.min(1, liveBlendshapes[item.key] ?? 0));
                  const pct = Math.round(val * 100);
                  return (
                    <div key={item.key} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-paper/70 truncate">{item.label}</span>
                        <span className="font-mono text-paper/55">{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          style={{ width: `${pct}%`, backgroundColor: item.color }}
                          className="h-full rounded-full transition-[width] duration-75"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
