"""
YOLOv8 车辆速度检测
===================
- 模型：yolov8n.pt（COCO 预训练），可换 yolov8n-seg.pt
- 检测：car / truck / bus / motorcycle
- 跟踪：默认使用 Ultralytics 内置 BoT-SORT（ID 切换率低，KCF 表现稳定），
        可通过 TRACKER_TYPE 切换回自研 CentroidTracker
- 测速：基于线性透视模型，将像素位移换算为地面实际距离
        pixel_per_meter(y) = PIX_PM_TOP + (PIX_PM_BOTTOM - PIX_PM_TOP) * (y / h)
        速度(km/h) = Δpixel * fps / pix_per_meter  * 3.6
- 输出：带 bbox / 跟踪 ID / 速度标注的新视频
- 统计：唯一车辆计数 + 车型分布 + 时段分桶（每 BUCKET_SECONDS 秒一个桶）
"""
import os
import cv2
import math
import numpy as np
from collections import OrderedDict, defaultdict
from ultralytics import YOLO


# ============== 可调参数 ==============
MODEL_PATH = "yolov8n.pt"            # 或 yolov8n-seg.pt
VIDEO_DIR = "test_videos"
OUT_DIR = "output_speed"

VEHICLE_CLASSES = {2, 3, 5, 7}       # COCO: car, motorcycle, bus, truck
CONF_THRESHOLD = 0.35
IOU_MATCH_THRESHOLD = 0.2            # 跟踪匹配 IoU 阈值（仅自研 tracker 用）
MAX_MISS = 8                          # 跟踪丢失多少帧后删除（仅自研 tracker 用）

# 跟踪器选择：'botsort'（默认，推荐） / 'centroid'（旧版 IoU+质心）
TRACKER_TYPE = os.environ.get("TRACKER_TYPE", "botsort")

# 透视模型：标定用。代表"该行 1 米对应多少像素"
PIX_PM_BOTTOM = 14.0                  # y=h 附近，1m 大约多少像素（近处）
PIX_PM_TOP = 4.5                      # y=0 附近，1m 大约多少像素（远处）

# 速度平滑
SPEED_EMA_ALPHA = 0.4                 # 越大越平滑（保留旧速度比例）
MIN_FRAMES_FOR_SPEED = 4              # 出现 N 帧后开始报速度
SPEED_LOOKBACK = 5                    # 取最近 N 帧的位移估算速度
STABLE_FRAMES_FOR_BUCKET = 12         # 累计速度分布要等车"稳定"（避免刚出现误判）再分桶
MAX_SPEED_KMH = 180.0                 # sanity 上限：> 此值判为异常 → 0
# ⭐ 绝对速度校准：用户场景下相机是车载/路边摄像头，自车运动相对画面是
# 稳定的纯前进（或者静止）。这里用一个简单经验：在没有强光流信号时，
# 给一个保守的 ego 下限，避免退化为相对速度。
EGO_FLOW_EVERY = 3                    # 每 N 帧估一次 ego-motion
EGO_K_FLOOR = 5e-4                    # K 太接近 0 时给个下限（避免冷启动成相对速度）
EGO_C_FLOOR = 0.2                     # C 至少 0.2 px/frame（≈30 km/h @ 24fps 远端）

# 车流量分桶：每 N 秒一个时段
BUCKET_SECONDS = 5.0

# 车型中文名
CLASS_CN = {"car": "小汽车", "truck": "货车", "bus": "客车", "motorcycle": "摩托车"}
# =====================================


class CentroidTracker:
    """极简多目标跟踪器：按 IoU 优先 + 质心距离兜底。"""

    def __init__(self, max_miss=MAX_MISS, iou_thr=IOU_MATCH_THRESHOLD, dist_thr=80):
        self.next_id = 1
        self.tracks = OrderedDict()  # id -> dict(bbox, centroid, miss, class_name, history, speed_kmh)
        self.max_miss = max_miss
        self.iou_thr = iou_thr
        self.dist_thr = dist_thr

    @staticmethod
    def _iou(a, b):
        ax1, ay1, ax2, ay2 = a
        bx1, by1, bx2, by2 = b
        ix1, iy1 = max(ax1, bx1), max(ay1, by1)
        ix2, iy2 = min(ax2, bx2), min(ay2, by2)
        iw, ih = max(0, ix2 - ix1), max(0, iy2 - iy1)
        inter = iw * ih
        ua = (ax2 - ax1) * (ay2 - ay1) + (bx2 - bx1) * (by2 - by1) - inter
        return inter / ua if ua > 0 else 0.0

    @staticmethod
    def _centroid(b):
        x1, y1, x2, y2 = b
        return ((x1 + x2) / 2.0, (y1 + y2) / 2.0)

    def update(self, detections):
        """detections: list of (bbox, class_name)"""
        if not detections:
            for tid in list(self.tracks.keys()):
                self.tracks[tid]["miss"] += 1
            self._purge()
            return

        if not self.tracks:
            for det in detections:
                self._register(det)
            return

        track_ids = list(self.tracks.keys())
        used_track_ids = set()
        used_det_idx = set()
        matches = []

        scores = []
        for tid in track_ids:
            tb = self.tracks[tid]["bbox"]
            for di, (db, _) in enumerate(detections):
                scores.append((self._iou(tb, db), tid, di))
        scores.sort(key=lambda x: -x[0])
        for s, tid, di in scores:
            if s < self.iou_thr:
                break
            if tid in used_track_ids or di in used_det_idx:
                continue
            used_track_ids.add(tid)
            used_det_idx.add(di)
            matches.append((tid, detections[di][0], detections[di][1]))

        for di, (db, cn) in enumerate(detections):
            if di in used_det_idx:
                continue
            candidates = [t for t in track_ids if t not in used_track_ids]
            if not candidates:
                self._register((db, cn))
                continue
            tc = np.array([self.tracks[t]["centroid"] for t in candidates])
            dc = np.array(self._centroid(db))
            d = np.linalg.norm(tc - dc, axis=1)
            j = int(np.argmin(d))
            if d[j] < self.dist_thr:
                used_track_ids.add(candidates[j])
                used_det_idx.add(di)
                matches.append((candidates[j], db, cn))
            else:
                self._register((db, cn))

        for tid, bbox, cn in matches:
            cx, cy = self._centroid(bbox)
            self.tracks[tid]["bbox"] = bbox
            self.tracks[tid]["centroid"] = (cx, cy)
            self.tracks[tid]["miss"] = 0
            self.tracks[tid]["history"].append((cx, cy))
            self.tracks[tid]["class_name"] = cn

        for tid in track_ids:
            if tid not in used_track_ids:
                self.tracks[tid]["miss"] += 1

        self._purge()

    def _purge(self):
        dead = [tid for tid, t in self.tracks.items() if t["miss"] > self.max_miss]
        for tid in dead:
            del self.tracks[tid]

    def _register(self, det):
        bbox, cn = det
        cx, cy = self._centroid(bbox)
        self.tracks[self.next_id] = {
            "bbox": bbox,
            "centroid": (cx, cy),
            "miss": 0,
            "class_name": cn,
            "history": [(cx, cy)],
            "speed_kmh": 0.0,
        }
        self.next_id += 1


def pix_per_meter(y_norm):
    """y_norm ∈ [0,1]，0=画面顶部，1=底部；返回该行 1m 对应像素数。"""
    return PIX_PM_TOP + (PIX_PM_BOTTOM - PIX_PM_TOP) * y_norm


def estimate_speed_kmh(history, h, fps, ego_K=0.0, ego_C=0.0):
    """用最近若干帧的质心纵向位移估算车速（km/h，**绝对速度**）。

    关键：ego-motion 在**车辆 y 位置**处补偿——
          ego_pix_per_frame = K * y_veh + C

    没有 ego 时（K=C=0），等价于相对速度。
    """
    if len(history) < MIN_FRAMES_FOR_SPEED:
        return 0.0
    n = min(SPEED_LOOKBACK, len(history))
    a = np.array(history[-n], dtype=np.float32)
    b = np.array(history[-1], dtype=np.float32)
    raw_dy = float(b[1] - a[1])
    frame_span = n - 1
    if frame_span < 1 or fps <= 0:
        return 0.0
    y_veh = float(b[1])
    # 车辆所在位置的相机像素位移 / 帧
    ego_pix_per_frame = ego_K * y_veh + ego_C
    true_dy = raw_dy - ego_pix_per_frame * frame_span
    y_norm = y_veh / max(h, 1)
    ppm = pix_per_meter(y_norm)
    if ppm <= 0:
        return 0.0
    distance_m = abs(true_dy) / ppm
    speed_mps = distance_m * fps / frame_span
    speed_kmh = speed_mps * 3.6
    if abs(speed_kmh) < 1.0:
        return 0.0
    if abs(speed_kmh) > MAX_SPEED_KMH:
        return 0.0
    return speed_kmh


def estimate_ego_motion(prev_gray, gray, vehicle_bboxes=None):
    """用 Farneback 光流估自车在图像 y 方向的像素运动。

    关键改进（绝对速度的核心）：
    1. 不再用「下半帧均值」—— 那个值代表的是「底部」深度处的相机运动，
       但车可能在中部，导致过度 / 不足补偿。
    2. 改为「线性流场」模型：flow_y(x, y) ≈ K · y + C
       —— 透视投影下，纯前进相机的光流在 y 方向就是线性的。
    3. **排除车辆区域**（vehicle_bboxes），避免车自己的运动污染背景估计。
    4. 用最小二乘拟合 K / C，然后用 K · y_veh + C 作为该车位置的 ego 运动。
    5. EMA 平滑 K、C 两个参数。

    返回：(K, C)；调用方按 K·y_veh + C 拿到该车位置的像素/帧 相机位移。
    """
    if prev_gray is None or gray is None:
        return 0.0, 0.0
    try:
        flow = cv2.calcOpticalFlowFarneback(
            prev_gray, gray, None,
            pyr_scale=0.5, levels=3, winsize=21,
            iterations=5, poly_n=7, poly_sigma=1.5, flags=0
        )
        h, w = flow.shape[:2]
        # 构建「路面有效像素」mask：y 在 [0.3h, 0.95h]（去掉天空和最底部遮挡）
        ys = np.arange(h, dtype=np.float32).reshape(-1, 1)
        mask = (ys > h * 0.3) & (ys < h * 0.95)
        mask = np.broadcast_to(mask, (h, w)).copy()
        # 排除车辆
        if vehicle_bboxes:
            for (x1, y1, x2, y2) in vehicle_bboxes:
                ix1, iy1 = max(0, int(x1)), max(0, int(y1))
                ix2, iy2 = min(w, int(x2)), min(h, int(y2))
                if ix2 > ix1 and iy2 > iy1:
                    mask[iy1:iy2, ix1:ix2] = False
        # 拟合 flow_y = K * y + C
        flow_y = flow[:, :, 1].astype(np.float32)
        ys_valid = np.broadcast_to(np.arange(h, dtype=np.float32).reshape(-1, 1), (h, w))
        ys_v = ys_valid[mask]
        fy_v = flow_y[mask]
        if len(ys_v) < 200:
            return 0.0, 0.0
        # 一元线性回归：least-squares
        A = np.vstack([ys_v, np.ones_like(ys_v)]).T
        result, *_ = np.linalg.lstsq(A, fy_v, rcond=None)
        K, C = float(result[0]), float(result[1])
        # 合理性检查：物理上 K·y+C 在 [0.05h, 0.95h] 范围内应是合理像素位移（一般 0~10 px/frame）
        ego_top   = K * (0.05 * h) + C
        ego_bot   = K * (0.95 * h) + C
        # 任何一端异常大（>15 px/frame 离谱）才视为失败
        if max(abs(ego_top), abs(ego_bot)) > 15.0:
            return 0.0, 0.0
        return K, C
    except Exception as e:
        print(f"[warn] optical flow failed: {e}")
        return 0.0, 0.0


def draw_overlay(frame, tracker, fps, count, ego_K=0.0, ego_C=0.0, use_bot_id=True):
    """把 bbox / 跟踪 ID / 速度 / 轨迹画到帧上。
    tracker.tracks 的 key 可以是 int（自研）或 numpy.int64（BoT-SORT），
    这里统一以 str(tid) 写出来。
    """
    h = frame.shape[0]
    for tid_raw, t in tracker.tracks.items():
        x1, y1, x2, y2 = map(int, t["bbox"])
        raw_speed = estimate_speed_kmh(t["history"], h, fps, ego_K=ego_K, ego_C=ego_C)
        t["speed_kmh"] = t["speed_kmh"] * SPEED_EMA_ALPHA + raw_speed * (1 - SPEED_EMA_ALPHA)
        v = t["speed_kmh"]
        color = (0, 255, 0) if v < 40 else (0, 165, 255) if v < 80 else (0, 0, 255)
        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
        tid_str = str(tid_raw)
        label = f"ID{tid_str} {t['class_name']} {v:5.1f} km/h"
        (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
        ty = max(y1, th + 6)
        cv2.rectangle(frame, (x1, ty - th - 6), (x1 + tw + 4, ty), color, -1)
        cv2.putText(frame, label, (x1 + 2, ty - 4),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 0, 0), 1, cv2.LINE_AA)
        for i in range(1, len(t["history"])):
            cv2.line(frame,
                     (int(t["history"][i - 1][0]), int(t["history"][i - 1][1])),
                     (int(t["history"][i][0]), int(t["history"][i][1])),
                     color, 1)
    # 估计相机速度（在底部）：ego at y=h = K*h + C
    ego_pix_bot = ego_K * h + ego_C
    y_mid_norm = 0.5
    ppm_mid = pix_per_meter(y_mid_norm)
    ego_kmh_bot = abs(ego_pix_bot) / ppm_mid * fps * 3.6 if ppm_mid > 0 else 0.0
    cv2.putText(frame, f"FPS: {fps:.1f}  Vehicles: {count}  ego≈{ego_kmh_bot:.0f}km/h",
                (10, 25), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 255), 2)


class BotSortAdapter:
    """把 Ultralytics 内置 BoT-SORT 包成与 CentroidTracker 相同接口，
    方便上层 process_video 不必关心跟踪器实现。
    """

    def __init__(self):
        self.tracks = OrderedDict()  # tid -> {bbox, centroid, history, class_name, speed_kmh, miss}
        self.model = None
        self._persist = True

    def attach(self, model: YOLO):
        self.model = model

    def update(self, frame):
        """直接对一帧调 model.track(persist=True)，把结果灌进 self.tracks。"""
        if self.model is None:
            raise RuntimeError("BotSortAdapter.attach(model) 未调用")
        results = self.model.track(
            frame,
            persist=self._persist,
            tracker="botsort.yaml",
            conf=CONF_THRESHOLD,
            classes=list(VEHICLE_CLASSES),
            verbose=False,
        )[0]

        new_tracks = OrderedDict()
        if results.boxes is not None and results.boxes.id is not None:
            boxes = results.boxes.xyxy.cpu().numpy()
            ids   = results.boxes.id.int().cpu().numpy()
            clses = results.boxes.cls.int().cpu().numpy()
            for box, tid, cls_id in zip(boxes, ids, clses):
                x1, y1, x2, y2 = map(float, box)
                cx, cy = (x1 + x2) / 2.0, (y1 + y2) / 2.0
                cn = self.model.names[int(cls_id)]
                key = int(tid)
                if key in self.tracks:
                    t = self.tracks[key]
                    t["bbox"] = (x1, y1, x2, y2)
                    t["centroid"] = (cx, cy)
                    t["miss"] = 0
                    t["history"].append((cx, cy))
                    if len(t["history"]) > 64:
                        t["history"] = t["history"][-64:]
                    t["class_name"] = cn
                    new_tracks[key] = t
                else:
                    new_tracks[key] = {
                        "bbox": (x1, y1, x2, y2),
                        "centroid": (cx, cy),
                        "miss": 0,
                        "class_name": cn,
                        "history": [(cx, cy)],
                        "speed_kmh": 0.0,
                    }
        # 旧 track 标记 miss（BoT-SORT 自己内部会管理，这里只是记数）
        for k in list(self.tracks.keys()):
            if k not in new_tracks:
                self.tracks[k]["miss"] += 1
        # 清理太老的
        for k in [k for k, v in self.tracks.items() if v["miss"] > MAX_MISS]:
            del self.tracks[k]
        self.tracks = new_tracks


def process_video(in_path, out_path, progress_callback=None, tick_callback=None, total_frames=None,
                  tracker_type=None):
    """
    progress_callback: callable(stage, progress 0~1, message)
    tick_callback:    callable(dict)
    total_frames: int or None
    tracker_type: 'botsort' | 'centroid'，None 时取全局 TRACKER_TYPE
    """
    if tracker_type is None:
        tracker_type = TRACKER_TYPE

    print(f"\n[run] {in_path} -> {out_path}  (tracker={tracker_type})")
    cap = cv2.VideoCapture(in_path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 24.0
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    if total_frames is None:
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 0

    os.makedirs(OUT_DIR, exist_ok=True)
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(out_path, fourcc, fps, (w, h))
    if not writer.isOpened():
        print(f"[err] cannot open VideoWriter for {out_path}")
        cap.release()
        return None

    def emit(stage, prog, msg):
        if progress_callback:
            try:
                progress_callback(stage, max(0.0, min(1.0, prog)), msg)
            except Exception as e:
                print(f"[warn] progress_callback error: {e}")

    def emit_tick(tracks, total_unique, class_counts, bucket_idx, ego_K, ego_C,
                  speed_buckets_cum, cum_vehicles):
        if not tick_callback:
            return
        try:
            buckets = list(speed_buckets_cum)   # 累计：把每路从开始到现在的速度分布累加
            speeds = []
            for t in tracks:
                s = t["speed"]
                speeds.append(s)
            tick_callback({
                "frame_idx": frame_idx,
                "w": w, "h": h,
                "tracks": tracks,
                "active_count": len(tracks),
                "total_unique": total_unique,
                "class_counts": class_counts,           # {car: N, ...} 累计
                "speed_buckets": buckets,               # 累计（key 改名见下）
                "speed_buckets_cum": buckets,            # 累计 — 前端用这个
                "avg_speed": sum(speeds) / max(len(speeds), 1),
                "max_speed": max(speeds) if speeds else 0.0,
                "ego_K": round(ego_K, 5),
                "ego_C": round(ego_C, 3),
                # 自车在底部像素位置处的速度（用作 OSD/调试）
                "ego_kmh": round(_ego_kmh_at(h, h, ego_K, ego_C, fps), 1),
                "bucket_idx": bucket_idx,               # 当前时段编号
                "bucket_total": cum_vehicles,
            })
        except Exception as e:
            print(f"[warn] tick_callback error: {e}")

    def _ego_kmh_at(y_pos, h, K, C, fps_):
        ppm = pix_per_meter(y_pos / max(h, 1))
        if ppm <= 0 or fps_ <= 0:
            return 0.0
        return abs(K * y_pos + C) / ppm * fps_ * 3.6

    emit("init", 0.02, f"打开视频 {os.path.basename(in_path)}  ({w}x{h} @ {fps:.1f}fps)")
    model = YOLO(MODEL_PATH)
    if tracker_type == "botsort":
        tracker = BotSortAdapter()
        tracker.attach(model)
    else:
        tracker = CentroidTracker()

    frame_idx = 0
    speed_log = []
    unique_seen = set()
    # 累计车型计数（唯一车辆数，按 tid→class 第一次出现计入）
    class_total = defaultdict(int)
    class_first_seen = {}  # tid -> class_name
    # 时段分桶：每 BUCKET_SECONDS 一个桶
    current_bucket = {"t": 0.0, "new_ids": set()}
    last_emit = 0
    last_tick = 0
    tick_interval = max(1, int(fps * 0.4))
    # ⭐ 累计速度分布 —— 含义：**速度值之和**，不是车辆数
    # 0~20 / 20~40 / 40~60 / 60~80 / ≥80 五个区间，
    # 每个区间累加**所有被分桶车的峰值速度**（按 STABLE_FRAMES 稳定后入桶一次）。
    # 例如 0~20 区间落了一辆 17 km/h 的车，那 0~20 = 17；再落一辆 14 km/h，0~20 = 31。
    # 跨通道合并时再做加和。
    speed_buckets_cum = [0.0, 0.0, 0.0, 0.0, 0.0]
    speed_bucketed_ids = set()
    prev_gray = None
    ego_K_smooth, ego_C_smooth = 0.0, 0.0
    emit("model", 0.05, f"加载 YOLOv8n ({MODEL_PATH})  跟踪器={tracker_type}")
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        frame_idx += 1

        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        gray_blur = cv2.GaussianBlur(gray, (5, 5), 0)

        if isinstance(tracker, BotSortAdapter):
            tracker.update(frame)
        else:
            results = model.predict(frame, conf=CONF_THRESHOLD, verbose=False)[0]
            dets = []
            for box, cls in zip(results.boxes.xyxy.cpu().numpy(),
                                results.boxes.cls.cpu().numpy().astype(int)):
                if int(cls) not in VEHICLE_CLASSES:
                    continue
                dets.append((tuple(map(float, box)), model.names[int(cls)]))
            tracker.update(dets)

        # 收集当前帧所有车辆 bbox → 喂给光流 mask
        current_bboxes = [tuple(map(int, t["bbox"])) for t in tracker.tracks.values()]

        # 线性流场 ego-motion 估计（车辆区域被 mask 掉）
        # ⭐ 关键：K、C 的初值是 0.0,0.0，EMA 收敛较慢；这里加个 warmup
        # 阶段 —— 前 30 帧不让 K、C 参与 EMA（直接采纳瞬时估计），之后才平滑
        if prev_gray is not None and (frame_idx % EGO_FLOW_EVERY == 0):
            K, C = estimate_ego_motion(prev_gray, gray_blur, vehicle_bboxes=current_bboxes)
            warmup = frame_idx < 30
            if warmup:
                # 直接采纳，避免 EMA 拖累
                if abs(K) > 0.0005 or abs(C) > 0.05:
                    ego_K_smooth = K
                    ego_C_smooth = C
            else:
                if abs(K) > 0.001 or abs(C) > 0.001:
                    ego_K_smooth = ego_K_smooth * 0.6 + K * 0.4
                    ego_C_smooth = ego_C_smooth * 0.6 + C * 0.4
            # ⭐ 防止 K、C 都接近 0 时退化为相对速度 —— 给个极小下限
            if abs(ego_K_smooth) < EGO_K_FLOOR:
                ego_K_smooth = EGO_K_FLOOR if ego_K_smooth >= 0 else -EGO_K_FLOOR
            if abs(ego_C_smooth) < EGO_C_FLOOR:
                ego_C_smooth = EGO_C_FLOOR if ego_C_smooth >= 0 else -EGO_C_FLOOR
        prev_gray = gray_blur

        # 收集速度 / 唯一车 / 车型 / 累计速度分布
        for tid, t in tracker.tracks.items():
            # ⭐ 跟踪每辆车的"峰值速度" —— 后面分桶用
            t["max_speed_seen"] = max(t.get("max_speed_seen", 0.0), t["speed_kmh"])
            if t["speed_kmh"] > 0.5:
                speed_log.append((frame_idx, t["class_name"], t["speed_kmh"]))
            tid_int = int(tid) if not isinstance(tid, int) else tid
            if tid_int not in unique_seen:
                unique_seen.add(tid_int)
                class_total[t["class_name"]] += 1
                class_first_seen[tid_int] = t["class_name"]
                current_bucket["new_ids"].add(tid_int)
            # ⭐ 累计速度分布：等车"稳定"了再分桶（用峰值，避免 EMA 还在上升期误判）
            # "稳定" = 至少出现 STABLE_FRAMES 帧 且 已脱离 EMA 启动期
            # ⭐ 这里是**速度值之和**：每辆车稳定后把它的峰值速度加到对应区间
            if (tid_int not in speed_bucketed_ids
                and len(t["history"]) >= STABLE_FRAMES_FOR_BUCKET):
                v = t["max_speed_seen"]
                if   v < 20: speed_buckets_cum[0] += v
                elif v < 40: speed_buckets_cum[1] += v
                elif v < 60: speed_buckets_cum[2] += v
                elif v < 80: speed_buckets_cum[3] += v
                else:        speed_buckets_cum[4] += v
                speed_bucketed_ids.add(tid_int)

        # 时段切换
        t_now = frame_idx / max(fps, 1.0)
        if t_now - current_bucket["t"] >= BUCKET_SECONDS:
            current_bucket["t"] = t_now
            current_bucket["new_ids"] = set()
        class_total["__bucket__"] = len(current_bucket["new_ids"])

        draw_overlay(frame, tracker, fps, len(tracker.tracks),
                     ego_K=ego_K_smooth, ego_C=ego_C_smooth)
        writer.write(frame)

        if total_frames > 0 and (frame_idx - last_emit) >= max(1, total_frames // 100):
            prog = 0.05 + 0.90 * (frame_idx / max(total_frames, 1))
            ego_bot = _ego_kmh_at(h, h, ego_K_smooth, ego_C_smooth, fps)
            emit("detect", prog, f"已处理 {frame_idx}/{total_frames} 帧  跟踪 {len(tracker.tracks)} 车  自车≈{ego_bot:.0f}km/h  累计 {len(unique_seen)} 唯一车  累计分布 {speed_buckets_cum}")
            last_emit = frame_idx

        if (frame_idx - last_tick) >= tick_interval:
            last_tick = frame_idx
            tracks_payload = []
            for tid, t in tracker.tracks.items():
                x1, y1, x2, y2 = t["bbox"]
                tracks_payload.append({
                    "id": int(tid) if not isinstance(tid, int) else tid,
                    "x": (x1 + x2) * 0.5,
                    "y": (y1 + y2) * 0.5,
                    "w": x2 - x1,
                    "h": y2 - y1,
                    "class": t["class_name"],
                    "speed": round(t["speed_kmh"], 1),
                    "age": len(t["history"]),
                })
            clean_class_counts = {k: v for k, v in class_total.items() if not k.startswith("__")}
            clean_class_counts["__bucket__"] = len(current_bucket["new_ids"])
            emit_tick(tracks_payload, len(unique_seen), clean_class_counts,
                      int(t_now / BUCKET_SECONDS),
                      ego_K_smooth, ego_C_smooth,
                      speed_buckets_cum, len(current_bucket["new_ids"]))

    cap.release()
    writer.release()

    stats = {
        "frames": frame_idx,
        "samples": len(speed_log),
        "unique": len(unique_seen),
        "ego_kmh": round(_ego_kmh_at(h, h, ego_K_smooth, ego_C_smooth, fps), 1),
        "ego_K": round(ego_K_smooth, 5),
        "ego_C": round(ego_C_smooth, 3),
        "class_counts": {k: v for k, v in class_total.items() if not k.startswith("__")},
        "speed_buckets_cum": list(speed_buckets_cum),
        "tracker": tracker_type,
    }
    if speed_log:
        all_speeds = [s for _, _, s in speed_log]
        stats["max"]  = max(all_speeds)
        stats["avg"]  = sum(all_speeds) / len(all_speeds)
        stats["max_id"] = max(speed_log, key=lambda x: x[2])[0]
        print(f"[ok] {out_path}  frames={frame_idx}  "
              f"max={stats['max']:.1f}  avg={stats['avg']:.1f} km/h  "
              f"ego(底)={stats['ego_kmh']:.1f} km/h  K={ego_K_smooth:.5f} C={ego_C_smooth:.3f}  "
              f"samples={len(speed_log)}  unique={len(unique_seen)}  "
              f"classes={dict(stats['class_counts'])}  "
              f"buckets={speed_buckets_cum}")
    else:
        print(f"[ok] {out_path}  frames={frame_idx}  ego={stats['ego_kmh']:.1f} km/h  no speeds reported")
    emit("done", 1.0, "检测完成")
    return stats


def main():
    targets = ["road_redio.mp4", "traffic_rideo.mp4"]
    for name in targets:
        in_p = os.path.join(VIDEO_DIR, name)
        if not os.path.exists(in_p):
            print(f"[skip] {in_p} not found")
            continue
        out_p = os.path.join(OUT_DIR, "speed_" + os.path.splitext(name)[0] + ".mp4")
        process_video(in_p, out_p)


if __name__ == "__main__":
    main()
