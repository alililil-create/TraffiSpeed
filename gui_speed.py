"""
YOLOv8 车辆速度检测 —— Tkinter 简易界面
========================================
- 左：test_videos/ 下所有 .mp4 / .avi 列表
- 中：检测进度 / 当前结果路径
- 右：检测后视频播放区（带 播放/暂停/停止 按钮）
"""
import os
import threading
import time
import tkinter as tk
from tkinter import filedialog, messagebox

import cv2
from PIL import Image, ImageTk

# 复用 speed_detection 的核心函数
from speed_detection import process_video, MODEL_PATH, VIDEO_DIR, OUT_DIR


# ================= GUI =================
class SpeedGUI:
    def __init__(self, root):
        self.root = root
        self.root.title("YOLOv8 车辆速度检测")
        self.root.geometry("1100x650")
        self.root.configure(bg="#1e1e1e")

        # 状态
        self.video_list = []
        self.current_video = tk.StringVar()
        self.status = tk.StringVar(value="就绪")
        self.selected_path = None
        self.result_path = None
        self.playing = False
        self.paused = False
        self.cap = None
        self.play_thread = None
        self.detect_thread = None

        self._build_ui()
        self._refresh_video_list()

    # ---------- UI ----------
    def _build_ui(self):
        # 顶部标题
        tk.Label(self.root, text="YOLOv8 车辆速度检测",
                 font=("Microsoft YaHei", 16, "bold"),
                 fg="white", bg="#1e1e1e").pack(pady=8)

        body = tk.Frame(self.root, bg="#1e1e1e")
        body.pack(fill=tk.BOTH, expand=True, padx=10, pady=5)

        # === 左侧：视频列表 ===
        left = tk.Frame(body, bg="#2b2b2b", width=260)
        left.pack(side=tk.LEFT, fill=tk.Y, padx=(0, 8))
        left.pack_propagate(False)

        tk.Label(left, text=f"待检测视频 ({VIDEO_DIR})",
                 font=("Microsoft YaHei", 10, "bold"),
                 fg="white", bg="#2b2b2b").pack(pady=6)

        list_frame = tk.Frame(left, bg="#2b2b2b")
        list_frame.pack(fill=tk.BOTH, expand=True, padx=6, pady=4)

        self.lb = tk.Listbox(list_frame, bg="#1e1e1e", fg="white",
                             selectbackground="#0078d4", font=("Consolas", 10),
                             highlightthickness=0, borderwidth=0)
        self.lb.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        sb = tk.Scrollbar(list_frame, command=self.lb.yview)
        sb.pack(side=tk.RIGHT, fill=tk.Y)
        self.lb.config(yscrollcommand=sb.set)
        self.lb.bind("<<ListboxSelect>>", self._on_select)

        # 左侧底部操作按钮
        btns = tk.Frame(left, bg="#2b2b2b")
        btns.pack(fill=tk.X, padx=6, pady=6)
        tk.Button(btns, text="刷新", width=8,
                  command=self._refresh_video_list).pack(side=tk.LEFT, padx=2)
        tk.Button(btns, text="选择其他文件", width=14,
                  command=self._pick_file).pack(side=tk.LEFT, padx=2)

        # === 中间：操作 + 状态 ===
        mid = tk.Frame(body, bg="#2b2b2b", width=240)
        mid.pack(side=tk.LEFT, fill=tk.Y, padx=(0, 8))
        mid.pack_propagate(False)

        tk.Label(mid, text="已选择", font=("Microsoft YaHei", 10, "bold"),
                 fg="white", bg="#2b2b2b").pack(pady=6)
        self.lbl_sel = tk.Label(mid, text="(无)", fg="#cccccc", bg="#2b2b2b",
                                font=("Consolas", 9), wraplength=210, justify="left")
        self.lbl_sel.pack(padx=8, anchor="w")

        tk.Label(mid, text="检测结果", font=("Microsoft YaHei", 10, "bold"),
                 fg="white", bg="#2b2b2b").pack(pady=(12, 6))
        self.lbl_res = tk.Label(mid, text="(无)", fg="#cccccc", bg="#2b2b2b",
                                font=("Consolas", 9), wraplength=210, justify="left")
        self.lbl_res.pack(padx=8, anchor="w")

        # 检测 / 播放
        tk.Label(mid, text=f"模型: {MODEL_PATH}", fg="#888888", bg="#2b2b2b",
                 font=("Consolas", 8)).pack(pady=(20, 4))

        self.btn_detect = tk.Button(mid, text="▶  开始检测", font=("Microsoft YaHei", 11, "bold"),
                                    bg="#0078d4", fg="white", activebackground="#106ebe",
                                    relief="flat", height=2, command=self._start_detect)
        self.btn_detect.pack(fill=tk.X, padx=10, pady=(8, 4))

        self.btn_play = tk.Button(mid, text="🎬  播放结果", font=("Microsoft YaHei", 11, "bold"),
                                  bg="#107c10", fg="white", activebackground="#0b5a0b",
                                  relief="flat", height=2, state="disabled",
                                  command=self._start_play)
        self.btn_play.pack(fill=tk.X, padx=10, pady=4)

        # 进度条
        self.progress = tk.Canvas(mid, height=18, bg="#1e1e1e", highlightthickness=0)
        self.progress.pack(fill=tk.X, padx=10, pady=12)
        self._progress_bg = None
        self._progress_fg = None

        # 状态
        self.lbl_status = tk.Label(mid, textvariable=self.status, fg="#ffd166",
                                   bg="#2b2b2b", font=("Consolas", 9), wraplength=210,
                                   justify="left")
        self.lbl_status.pack(padx=8, pady=4, anchor="w")

        # === 右侧：视频显示 ===
        right = tk.Frame(body, bg="black")
        right.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        self.canvas = tk.Label(right, bg="black", text="（选择视频并点击“开始检测”）",
                               fg="#666666", font=("Microsoft YaHei", 12))
        self.canvas.pack(fill=tk.BOTH, expand=True)

        # 底部播放控制
        ctrl = tk.Frame(self.root, bg="#1e1e1e")
        ctrl.pack(fill=tk.X, padx=10, pady=4)
        self.btn_pause = tk.Button(ctrl, text="⏸ 暂停", width=10, command=self._toggle_pause)
        self.btn_pause.pack(side=tk.LEFT, padx=4)
        self.btn_stop = tk.Button(ctrl, text="⏹ 停止", width=10, command=self._stop_play)
        self.btn_stop.pack(side=tk.LEFT, padx=4)
        tk.Button(ctrl, text="✕ 退出", width=10, command=self._quit).pack(side=tk.RIGHT, padx=4)

    # ---------- 列表 / 选择 ----------
    def _refresh_video_list(self):
        self.lb.delete(0, tk.END)
        self.video_list = []
        if os.path.isdir(VIDEO_DIR):
            for f in sorted(os.listdir(VIDEO_DIR)):
                if f.lower().endswith((".mp4", ".avi", ".mov", ".mkv")):
                    self.video_list.append(os.path.join(VIDEO_DIR, f))
                    self.lb.insert(tk.END, f)
        if not self.video_list:
            self.lb.insert(tk.END, "(未找到视频)")

    def _pick_file(self):
        path = filedialog.askopenfilename(
            title="选择视频文件",
            filetypes=[("Video", "*.mp4 *.avi *.mov *.mkv"), ("All", "*.*")])
        if path:
            if path not in self.video_list:
                self.video_list.append(path)
                self.lb.insert(tk.END, os.path.basename(path))
            idx = self.video_list.index(path)
            self.lb.selection_clear(0, tk.END)
            self.lb.selection_set(idx)
            self._on_select(None)

    def _on_select(self, _evt):
        sel = self.lb.curselection()
        if not sel:
            return
        self.selected_path = self.video_list[sel[0]]
        self.lbl_sel.config(text=self.selected_path)
        self.status.set(f"已选择：{os.path.basename(self.selected_path)}")

    # ---------- 检测 ----------
    def _start_detect(self):
        if not self.selected_path:
            messagebox.showwarning("提示", "请先在左侧选择要检测的视频")
            return
        if self.detect_thread and self.detect_thread.is_alive():
            return
        self.btn_detect.config(state="disabled", text="检测中…")
        self.btn_play.config(state="disabled")
        self.status.set("开始检测…")
        self.detect_thread = threading.Thread(target=self._detect_worker, daemon=True)
        self.detect_thread.start()
        self._poll_progress()

    def _detect_worker(self):
        try:
            os.makedirs(OUT_DIR, exist_ok=True)
            base = os.path.splitext(os.path.basename(self.selected_path))[0]
            out_path = os.path.join(OUT_DIR, f"speed_{base}.mp4")
            # 用 speed_detection 里的 process_video
            process_video(self.selected_path, out_path)
            self.result_path = out_path
            self.root.after(0, lambda: self._on_detect_done(out_path))
        except Exception as e:
            err = str(e)
            self.root.after(0, lambda: self._on_detect_error(err))

    def _on_detect_done(self, out_path):
        self.lbl_res.config(text=out_path)
        self.status.set(f"检测完成：{os.path.basename(out_path)}")
        self.btn_detect.config(state="normal", text="▶  开始检测")
        self.btn_play.config(state="normal")
        self._start_play()

    def _on_detect_error(self, msg):
        self.btn_detect.config(state="normal", text="▶  开始检测")
        self.status.set("检测失败")
        messagebox.showerror("检测出错", msg)

    def _poll_progress(self):
        # 检测线程在工作就一直轮询
        if self.detect_thread and self.detect_thread.is_alive():
            self.status.set("检测中…（请稍候）")
            self.root.after(500, self._poll_progress)

    # ---------- 播放 ----------
    def _start_play(self):
        if not self.result_path or not os.path.exists(self.result_path):
            messagebox.showwarning("提示", "暂无检测结果")
            return
        self._stop_play()  # 先停掉之前的
        self.cap = cv2.VideoCapture(self.result_path)
        if not self.cap.isOpened():
            messagebox.showerror("错误", f"无法打开：{self.result_path}")
            return
        self.playing = True
        self.paused = False
        self.btn_pause.config(text="⏸ 暂停")
        self.status.set("正在播放…")
        self.play_thread = threading.Thread(target=self._play_loop, daemon=True)
        self.play_thread.start()

    def _play_loop(self):
        fps = self.cap.get(cv2.CAP_PROP_FPS) or 24.0
        delay = max(1, int(1000 / fps))
        while self.playing:
            if self.paused:
                time.sleep(0.05)
                continue
            ok, frame = self.cap.read()
            if not ok:
                break
            # 缩放到 canvas 尺寸
            cw = self.canvas.winfo_width() or 640
            ch = self.canvas.winfo_height() or 480
            h, w = frame.shape[:2]
            scale = min(cw / w, ch / h)
            if scale < 1.0:
                frame = cv2.resize(frame, (int(w * scale), int(h * scale)))
            frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            img = Image.fromarray(frame)
            imgtk = ImageTk.PhotoImage(image=img)
            # Tkinter 更新必须在主线程
            self.root.after(0, self._update_canvas, imgtk)
            time.sleep(delay / 1000.0)
        self.root.after(0, self._on_play_end)

    def _update_canvas(self, imgtk):
        if self.playing:
            self.canvas.imgtk = imgtk
            self.canvas.config(image=imgtk, text="")

    def _on_play_end(self):
        self.playing = False
        self.status.set("播放结束")
        if self.cap:
            self.cap.release()
            self.cap = None

    def _toggle_pause(self):
        if not self.playing:
            return
        self.paused = not self.paused
        self.btn_pause.config(text="▶ 继续" if self.paused else "⏸ 暂停")
        self.status.set("已暂停" if self.paused else "正在播放…")

    def _stop_play(self):
        self.playing = False
        if self.cap:
            try:
                self.cap.release()
            except Exception:
                pass
            self.cap = None
        self.canvas.config(image="", text="（已停止）", fg="#666666")
        self.btn_pause.config(text="⏸ 暂停")
        self.status.set("已停止")

    def _quit(self):
        self._stop_play()
        self.root.destroy()


# ================= main =================
def main():
    root = tk.Tk()
    SpeedGUI(root)
    root.mainloop()


if __name__ == "__main__":
    main()
