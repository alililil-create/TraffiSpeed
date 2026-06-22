"""
TraffiSpeed · 双通道车辆速度检测
==================================
- 静态服务：/web/, /test_videos/, /output_speed/, /fixed-results/
- 检测 API：POST /api/detect  →  返回 job_id
- 进度推送：GET  /api/progress/<job_id>  →  Server-Sent Events
- 固定结果：jiance1.MP4 / jiance2.MP4（绝对地址播放）
"""
import os
import json
import time
import queue
import uuid
import shutil
import threading
import traceback
from queue import Queue, Empty

from flask import Flask, request, jsonify, Response, send_from_directory, abort, stream_with_context, make_response, send_file

from speed_detection import process_video, VIDEO_DIR, OUT_DIR


# ============== 路径 ==============
ROOT = os.path.dirname(os.path.abspath(__file__))


def _reencode_h264(mp4_path, progress_cb=None):
    """
    OpenCV 写的 mp4 是 mp4v (MPEG-4 Visual)，浏览器不支持。
    这里用 ffmpeg 转一次 H.264 + faststart，浏览器就能直接播了。
    返回最终可用文件的路径。
    """
    if not os.path.exists(mp4_path):
        return mp4_path
    # 检查是否已经 H.264（用 ffprobe 太重，直接看文件大小或后缀）
    h264_path = os.path.splitext(mp4_path)[0] + "_h264.mp4"
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-i", mp4_path,
        "-c:v", "libx264", "-preset", "fast", "-crf", "23",
        "-pix_fmt", "yuv420p",         # 兼容性最好
        "-movflags", "+faststart",      # moov 前移，边下边播
        "-an",                          # 我们没音频
        h264_path,
    ]
    if progress_cb:
        progress_cb("encode", 0.95, "正在转码 H.264 (浏览器兼容)...")
    import subprocess
    try:
        r = subprocess.run(cmd, capture_output=True, timeout=600)
        if r.returncode == 0 and os.path.exists(h264_path) and os.path.getsize(h264_path) > 0:
            # 用 h264 版本覆盖原文件
            os.replace(h264_path, mp4_path)
            if progress_cb:
                progress_cb("encode", 0.99, "H.264 转码完成")
            return mp4_path
    except FileNotFoundError:
        print("[warn] ffmpeg 不在 PATH，跳过转码（浏览器可能无法播放）")
    except Exception as e:
        print(f"[warn] ffmpeg 转码失败: {e}")
    return mp4_path


# ============== Flask ==============
app = Flask(__name__, static_folder=None)


# ===== 任务管理：每个 job 一个事件队列 =====
JOBS = {}  # job_id -> {"queue": Queue, "status": str, "result": dict|None, "error": str|None}
JOBS_LOCK = threading.Lock()


def _create_job():
    jid = uuid.uuid4().hex[:12]
    with JOBS_LOCK:
        JOBS[jid] = {
            "queue": Queue(maxsize=256),
            "status": "running",
            "result": None,
            "error": None,
        }
    return jid


def _emit(job_id, stage, progress, message, extra=None):
    with JOBS_LOCK:
        job = JOBS.get(job_id)
    if not job:
        return
    payload = {
        "stage": stage,
        "progress": (round(float(progress), 4) if progress is not None else None),
        "message": message,
    }
    if extra:
        payload.update(extra)
    try:
        job["queue"].put_nowait(payload)
    except Exception:
        pass


TRACKER_TYPES = {"botsort", "centroid"}


def _worker(job_id, in_path, out_path, tracker_type="botsort", slot_idx=None):
    """在子线程跑检测，通过 _emit 推进度 + tick。
    slot_idx: 通道索引 0/1。如果提供，检测完成后会把 out_path 复制为
    jiance1.MP4 / jiance2.MP4 到 fixed_results 目录，前端用绝对地址播放。
    """
    def cb(stage, prog, msg):
        _emit(job_id, stage, prog, msg)
    def tick(payload):
        _emit(job_id, "tick", None, "", extra={"frame_data": payload})
    try:
        stats = process_video(in_path, out_path,
                              progress_callback=cb,
                              tick_callback=tick,
                              tracker_type=tracker_type)
        # OpenCV 写的是 mp4v，浏览器不能播；用 ffmpeg 转 H.264
        out_path = _reencode_h264(out_path, progress_cb=cb)
        # ⭐ 复制到固定文件名（jiance1.MP4 / jiance2.MP4），让前端用绝对地址调取
        fixed_name = None
        if slot_idx is not None:
            try:
                fixed_dir = os.path.join(ROOT, "fixed_results")
                os.makedirs(fixed_dir, exist_ok=True)
                fixed_name = f"jiance{slot_idx + 1}.MP4"
                fixed_path = os.path.join(fixed_dir, fixed_name)
                shutil.copyfile(out_path, fixed_path)
                cb("model", 0.99, f"已固化到 {fixed_name} ({os.path.getsize(fixed_path)//1024} KB)")
            except Exception as e:
                cb("warn", 0.99, f"固定命名失败: {e}")
        with JOBS_LOCK:
            JOBS[job_id]["result"] = {
                "out_path": out_path,
                "rel_url":  f"/output_speed/{os.path.basename(out_path)}",
                "fixed_name": fixed_name,
                "fixed_url":  f"/fixed-results/{fixed_name}" if fixed_name else None,
                "stats":    stats or {},
            }
            JOBS[job_id]["status"] = "done"
        _emit(job_id, "done", 1.0, "检测完成", extra=JOBS[job_id]["result"])
    except Exception as e:
        err = str(e)
        traceback.print_exc()
        with JOBS_LOCK:
            JOBS[job_id]["error"] = err
            JOBS[job_id]["status"] = "error"
        _emit(job_id, "error", 1.0, f"错误: {err}")


# ============== 路由 ==============
@app.route("/")
def index():
    return send_from_directory(os.path.join(ROOT, "web"), "index.html")


@app.route("/web/<path:p>")
def web_static(p):
    return send_from_directory(os.path.join(ROOT, "web"), p)


@app.route("/test_videos/<path:p>")
def test_videos(p):
    return send_from_directory(os.path.join(ROOT, "test_videos"), p)


@app.route("/output_speed/<path:p>")
def output_speed(p):
    """给结果视频：H.264 + range 支持 + 合理 cache。
    Chrome/Edge 对视频元素的关键：
      1) Content-Type: video/mp4
      2) Accept-Ranges: bytes （否则 Range 请求被拒，ERR_ABORTED）
      3) 允许浏览器缓存（用 ETag 校验） —— 避免每次都重新拉
    """
    # ⭐ send_from_directory/send_file 都会强制设 Cache-Control: no-store
    # 并发 Pragma: no-cache，这会**阻止浏览器缓存视频**，每次都重拉。
    # 这里完全自己实现 Range 响应 + 控制头部。
    full = os.path.join(ROOT, "output_speed", p)
    if not os.path.isfile(full):
        abort(404)
    file_size = os.path.getsize(full)
    range_header = request.headers.get("Range", None)
    if range_header and range_header.startswith("bytes="):
        try:
            spec = range_header.split("=", 1)[1]
            s, e = spec.split("-", 1)
            start = int(s) if s else 0
            end   = int(e) if e else file_size - 1
            if end >= file_size:
                end = file_size - 1
            if start < 0 or start > end:
                raise ValueError("bad range")
            length = end - start + 1
            with open(full, "rb") as f:
                f.seek(start)
                data = f.read(length)
            resp = make_response(data, 206)
            resp.headers["Content-Type"]   = "video/mp4"
            resp.headers["Content-Length"]  = str(length)
            resp.headers["Content-Range"]   = f"bytes {start}-{end}/{file_size}"
            resp.headers["Accept-Ranges"]   = "bytes"
            resp.headers["Cache-Control"]   = "public, max-age=3600, must-revalidate"
            return resp
        except Exception:
            pass
    # 完整文件
    with open(full, "rb") as f:
        data = f.read()
    resp = make_response(data, 200)
    resp.headers["Content-Type"]   = "video/mp4"
    resp.headers["Content-Length"]  = str(file_size)
    resp.headers["Accept-Ranges"]   = "bytes"
    resp.headers["Cache-Control"]   = "public, max-age=3600, must-revalidate"
    return resp


# ⭐ 固定文件名结果：jiance1.MP4 / jiance2.MP4
# 绝对地址播放：window.location.origin + /fixed-results/jiance1.MP4
@app.route("/fixed-results/<path:p>")
def fixed_results(p):
    """固定文件名视频服务（绝对地址播放）。"""
    full = os.path.join(ROOT, "fixed_results", p)
    if not os.path.isfile(full):
        abort(404)
    file_size = os.path.getsize(full)
    range_header = request.headers.get("Range", None)
    if range_header and range_header.startswith("bytes="):
        try:
            spec = range_header.split("=", 1)[1]
            s, e = spec.split("-", 1)
            start = int(s) if s else 0
            end   = int(e) if e else file_size - 1
            if end >= file_size:
                end = file_size - 1
            if start < 0 or start > end:
                raise ValueError("bad range")
            length = end - start + 1
            with open(full, "rb") as f:
                f.seek(start)
                data = f.read(length)
            resp = make_response(data, 206)
            resp.headers["Content-Type"]   = "video/mp4"
            resp.headers["Content-Length"]  = str(length)
            resp.headers["Content-Range"]   = f"bytes {start}-{end}/{file_size}"
            resp.headers["Accept-Ranges"]   = "bytes"
            resp.headers["Cache-Control"]   = "public, max-age=3600, must-revalidate"
            return resp
        except Exception:
            pass
    with open(full, "rb") as f:
        data = f.read()
    resp = make_response(data, 200)
    resp.headers["Content-Type"]   = "video/mp4"
    resp.headers["Content-Length"]  = str(file_size)
    resp.headers["Accept-Ranges"]   = "bytes"
    resp.headers["Cache-Control"]   = "public, max-age=3600, must-revalidate"
    return resp


@app.route("/api/videos")
def api_videos():
    """列出可选视频。"""
    items = []
    if os.path.isdir(os.path.join(ROOT, "test_videos")):
        for f in sorted(os.listdir(os.path.join(ROOT, "test_videos"))):
            if f.lower().endswith((".mp4", ".avi", ".mov", ".mkv")):
                items.append({"file": f, "url": f"/test_videos/{f}"})
    return jsonify({"videos": items})


@app.route("/api/detect", methods=["POST"])
def api_detect():
    """启动一个检测任务。"""
    data = request.get_json(silent=True) or request.form or {}
    video = (data.get("video") or "").strip()
    if not video:
        return jsonify({"ok": False, "error": "缺少 video 参数"}), 400
    # 防穿越
    video = os.path.basename(video)
    in_path  = os.path.join(ROOT, "test_videos", video)
    if not os.path.exists(in_path):
        return jsonify({"ok": False, "error": f"视频不存在: {video}"}), 404

    tracker_type = (data.get("tracker") or "botsort").strip().lower()
    if tracker_type not in TRACKER_TYPES:
        tracker_type = "botsort"

    # ⭐ 通道索引 0/1 —— 用于把结果固化到 jiance1.MP4 / jiance2.MP4
    try:
        slot_idx = data.get("slot_idx")
        slot_idx = int(slot_idx) if slot_idx is not None else None
    except (ValueError, TypeError):
        slot_idx = None

    os.makedirs(os.path.join(ROOT, "output_speed"), exist_ok=True)
    base = os.path.splitext(video)[0]
    out_name = f"speed_{base}.mp4"
    out_path = os.path.join(ROOT, "output_speed", out_name)

    job_id = _create_job()
    th = threading.Thread(target=_worker,
                         args=(job_id, in_path, out_path, tracker_type, slot_idx),
                         daemon=True)
    th.start()
    fixed_name = f"jiance{(slot_idx or 0) + 1}.MP4" if slot_idx is not None else None
    return jsonify({
        "ok": True,
        "job_id": job_id,
        "result_url": f"/output_speed/{out_name}",
        "result_name": out_name,
        "fixed_name": fixed_name,
        "fixed_url":  f"/fixed-results/{fixed_name}" if fixed_name else None,
        "tracker": tracker_type,
    })


@app.route("/api/progress/<job_id>")
def api_progress(job_id):
    """SSE 进度流。"""
    with JOBS_LOCK:
        job = JOBS.get(job_id)
    if not job:
        return jsonify({"ok": False, "error": "job 不存在"}), 404

    @stream_with_context
    def gen():
        # 先发一个 hello
        yield f"data: {json.dumps({'stage':'open','progress':0,'message':'已建立SSE连接'})}\n\n"
        last_ping = time.time()
        try:
            while True:
                with JOBS_LOCK:
                    status = job["status"]
                # 非阻塞取一条
                try:
                    evt = job["queue"].get(timeout=1.0)
                    yield f"data: {json.dumps(evt, ensure_ascii=False)}\n\n"
                    if evt.get("stage") in ("done", "error"):
                        break
                except Empty:
                    # 心跳防代理超时
                    if time.time() - last_ping > 5:
                        yield ": ping\n\n"
                        last_ping = time.time()
                    if status in ("done", "error"):
                        break
        except GeneratorExit:
            pass

    return Response(gen(), mimetype="text/event-stream",
                    headers={"Cache-Control": "no-cache",
                             "X-Accel-Buffering": "no",
                             "Connection": "keep-alive"})


@app.route("/api/health")
def api_health():
    return jsonify({"ok": True, "model": "yolov8n.pt"})


# ============== main ==============
if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8765"))
    print("=" * 60)
    print("  TraffiSpeed · 双通道车辆速度检测")
    print(f"  http://127.0.0.1:{port}/web/index.html")
    print("=" * 60)
    app.run(host="127.0.0.1", port=port, debug=False, threaded=True)
