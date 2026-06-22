/* =================================================================
 * TraffiSpeed · 前端（多页 + 多路 + 结果汇总）
 * =================================================================
 * 路由（hash）：
 *   #/           首页
 *   #/detect     检测面板（双通道）
 *   #/method     技术原理
 *   #/hub        结果汇总
 * =================================================================
 * 数据流：
 *  1) GET  /api/videos                拿到视频清单
 *  2) 点击列表项 → 自动塞进下一个空 slot
 *  3) POST /api/detect               每个 slot 独立起一个 job
 *  4) EventSource /api/progress/<id> 实时拉进度 + 帧数据
 *  5) 合并两路数据写入大屏 + 报表
 *  6) 完成时把结果快照写入 localStorage，Hub 页读取
 * =================================================================
 */

const $ = (id) => document.getElementById(id);

/* ================================================================
 * 路由
 * ================================================================ */
const ROUTES = {
  "/":       { page: "home",   title: "首页 · TraffiSpeed" },
  "/detect": { page: "detect", title: "检测 · TraffiSpeed" },
  "/method": { page: "method", title: "技术原理 · TraffiSpeed" },
  "/hub":    { page: "hub",    title: "结果汇总 · TraffiSpeed" },
};
let currentRoute = "/";

function navigate() {
  const hash = location.hash || "#/";
  const path = hash.replace(/^#/, "") || "/";
  const route = ROUTES[path] || ROUTES["/"];
  // 切换可见 page
  document.querySelectorAll(".page").forEach(el => el.classList.add("hidden"));
  const target = document.querySelector(`.page[data-page="${route.page}"]`);
  if (target) target.classList.remove("hidden");
  // 高亮导航
  document.querySelectorAll(".nav-link").forEach(a => {
    a.classList.toggle("active", a.dataset.route === path);
  });
  document.title = route.title;
  currentRoute = path;
  // 进入 Hub 时刷新数据
  if (route.page === "hub") refreshHub();
  // 离开 Detect 时不关闭 SSE（让它继续推数据）
}
window.addEventListener("hashchange", navigate);
// 窗口尺寸变化时重新渲染柱状图
window.addEventListener("resize", () => {
  if (mdSpeeddist && !document.querySelector('.page-detect').classList.contains('hidden'))
    renderSpeedBars(mdSpeeddist, mdState.speedBuckets);
  if (hubDist && !document.querySelector('.page-hub').classList.contains('hidden'))
    refreshHub();
});

/* ================================================================
 * 全局：时钟、状态条
 * ================================================================ */
function tickClock() {
  const el = $("clock");
  if (!el) return;
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  el.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
setInterval(tickClock, 1000); tickClock();

/* ================================================================
 * 检测页：DOM 引用 + 状态
 * ================================================================ */
const search         = $("search");
const videoCount     = $("video-count");
const videoListEl    = $("video-list");
const log            = $("log");
const connStatus     = $("conn-status");

const btnDetectAll   = $("btn-detect-all");
const btnPlayAll     = $("btn-play-all");
const btnClearSlots  = $("btn-clear-slots");
const multiSlotState = $("multi-slot-state");

const multiReportBody= $("multi-report-body");
const multiReportSum = $("multi-report-sum");
const mdSub          = $("md-sub");
const mdActive       = $("md-active");
const mdTotal        = $("md-total");
const mdAvg          = $("md-avg");
const mdMax          = $("md-max");
const mdEgo          = $("md-ego");
const mdReportBody   = $("md-report-body");
const mdSpeeddist    = $("md-speeddist");
const mdClassBars    = $("md-class-bars");

// 通道独立：idx 0/1
const slots = [
  { idx: 0, video: null, jobId: null, sse: null, result: null, busy: false, finished: false,
    lastFrame: null, report: null },
  { idx: 1, video: null, jobId: null, sse: null, result: null, busy: false, finished: false,
    lastFrame: null, report: null },
];
let mdState = {
  totalActive: 0, totalUnique: 0, maxSpeed: 0, sumSpeed: 0, speedCount: 0,
  egoSum: 0, egoCount: 0,
  classCounts: { car: 0, truck: 0, bus: 0, motorcycle: 0 },
  speedBuckets: [0, 0, 0, 0, 0],
};

/* ================================================================
 * 工具
 * ================================================================ */
function logLine(msg, level = "info") {
  if (!log) return;
  const t = new Date().toLocaleTimeString();
  log.innerHTML += `<span class="l-${level}">[${t}]</span> ${msg}\n`;
  log.scrollTop = log.scrollHeight;
}

async function api(path, opts = {}) {
  const r = await fetch(path, opts);
  if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
  return r.json();
}

function getTrackerType() {
  const sel = $("tracker-select");
  return sel ? sel.value : "botsort";
}

function roundRect(ctx, x, y, w, h, r) {
  if (h < 0.5 || w < 0.5) return;
  r = Math.min(r, Math.max(0, w/2), Math.max(0, h/2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y,     x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x,     y + h, r);
  ctx.arcTo(x,     y + h, x,     y,     r);
  ctx.arcTo(x,     y,     x + w, y,     r);
  ctx.closePath();
}

/* ================================================================
 * 视频列表
 * ================================================================ */
let allVideos = [];
async function loadVideos() {
  try {
    const data = await api("/api/videos");
    allVideos = data.videos;
    renderList(allVideos);
    logLine(`已加载 ${data.videos.length} 个视频，点击视频即分配到通道`, "ok");
  } catch (e) {
    logLine(`加载视频列表失败：${e.message}`, "err");
  }
}

function renderList(videos, filter = "") {
  if (!videoListEl) return;
  videoListEl.innerHTML = "";
  const lower = filter.toLowerCase();
  const items = videos.filter(v => v.file.toLowerCase().includes(lower));
  if (videoCount) videoCount.textContent = items.length;
  if (items.length === 0) {
    videoListEl.innerHTML = `<li style="cursor:default;color:var(--text-dim);justify-content:center;">未找到匹配视频</li>`;
    return;
  }
  for (const v of items) {
    const li = document.createElement("li");
    li.dataset.file = v.file;
    if (slots.some(s => s.video?.file === v.file)) li.classList.add("selected");
    li.innerHTML = `
      <div class="vi-icon">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="23 7 16 12 23 17 23 7"></polygon>
          <rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect>
        </svg>
      </div>
      <div class="vi-meta">
        <span class="vi-name">${v.file}</span>
        <span class="vi-sub">点击分配到通道</span>
      </div>
    `;
    li.addEventListener("click", () => {
      assignToMultiSlot(v);
      renderList(allVideos, search.value);
    });
    videoListEl.appendChild(li);
  }
}

if (search) {
  search.addEventListener("input", e => renderList(allVideos, e.target.value));
}

/* ================================================================
 * 通道分配
 * ================================================================ */
function assignToMultiSlot(v) {
  let slot = slots.find(s => !s.video);
  if (!slot) {
    slot = slots[0];
    logLine(`通道全满，替换通道 1：${slot.video?.file || "—"} → ${v.file}`, "warn");
  }
  slot.video = v;
  slot.busy = false;
  slot.finished = false;
  slot.result = null;
  slot.lastFrame = null;
  slot.report = null;
  if (slot.sse) { slot.sse.close(); slot.sse = null; }
  slot.jobId = null;

  const titleEl = $("slot-title-" + slot.idx);
  const srcEl   = $("slot-src-" + slot.idx);
  const resEl   = $("slot-res-" + slot.idx);
  const progEl  = $("slot-progress-" + slot.idx);
  if (titleEl) titleEl.textContent = v.file;
  if (srcEl) {
    srcEl.classList.remove("hidden");
    srcEl.src = v.url;
    srcEl.load();
  }
  if (resEl) {
    resEl.pause();
    resEl.classList.add("hidden");
    resEl.removeAttribute("src");
    resEl.load();
  }
  if (progEl) progEl.classList.add("hidden");
  $("slot-active-" + slot.idx).textContent = "0";
  $("slot-total-"  + slot.idx).textContent = "0";
  $("slot-avg-"    + slot.idx).textContent = "0.0";
  $("slot-max-"    + slot.idx).textContent = "0.0";
  updateMultiSlotState();
  logLine(`通道 ${slot.idx + 1} 已选：${v.file}`, "info");
}

function updateMultiSlotState() {
  const n = slots.filter(s => !!s.video).length;
  if (multiSlotState) multiSlotState.textContent = `已选 ${n}/2 路`;
  if (btnDetectAll) {
    const anyBusy = slots.some(s => s.busy);
    btnDetectAll.disabled = n === 0 || anyBusy;
  }
}

/* ================================================================
 * 检测流程
 * ================================================================ */
async function startMultiDetect() {
  const tracker = getTrackerType();
  const tasks = slots.filter(s => s.video && !s.busy && !s.finished);
  if (tasks.length === 0) {
    logLine("请先在左侧选择至少 1 路视频", "warn");
    return;
  }
  logLine(`开始 ${tasks.length} 路检测（跟踪器=${tracker}）`, "ok");
  for (const slot of tasks) {
    slot.busy = true;
    slot.finished = false;
    slot.report = null;
    const progEl = $("slot-progress-" + slot.idx);
    const textEl = $("slot-text-" + slot.idx);
    const barEl  = $("slot-bar-"   + slot.idx);
    if (progEl) progEl.classList.remove("hidden");
    if (textEl) textEl.textContent = "提交任务…";
    if (barEl)  barEl.style.width = "0%";
    try {
      const r = await api("/api/detect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ video: slot.video.file, tracker, slot_idx: slot.idx }),
      });
      if (!r.ok) throw new Error(r.error || "提交失败");
      slot.jobId = r.job_id;
      const fixedAbs = r.fixed_url
        ? (window.location.origin + r.fixed_url)
        : null;
      slot.result = {
        url:  fixedAbs || r.result_url,
        name: r.fixed_name || r.result_name,
        fixed_url: fixedAbs,
        fixed_name: r.fixed_name,
      };
      logLine(`[通道 ${slot.idx + 1}] job_id=${r.job_id} (${tracker}) → ${slot.result.name}`, "ok");
      if (fixedAbs) logLine(`[通道 ${slot.idx + 1}] 固定结果地址：${fixedAbs}`, "info");
      openMultiSSE(slot);
    } catch (e) {
      logLine(`[通道 ${slot.idx + 1}] 提交失败：${e.message}`, "err");
      if (textEl) textEl.textContent = "✕ " + e.message;
      slot.busy = false;
    }
  }
  updateMultiSlotState();
  if (mdSub) mdSub.textContent = `运行中 ${tasks.length}/2 路`;
}

function openMultiSSE(slot) {
  if (slot.sse) { slot.sse.close(); slot.sse = null; }
  const es = new EventSource(`/api/progress/${slot.jobId}`);
  slot.sse = es;
  es.onmessage = (e) => {
    let msg; try { msg = JSON.parse(e.data); } catch { return; }
    handleMultiProgress(slot, msg);
  };
  es.onerror = () => {};
}

function handleMultiProgress(slot, msg) {
  const { stage, progress, message, frame_data } = msg;
  const textEl = $("slot-text-" + slot.idx);
  const barEl  = $("slot-bar-"  + slot.idx);
  if (typeof progress === "number" && barEl) {
    barEl.style.width = `${Math.min(100, progress * 100)}%`;
  }
  if (stage === "init"   && textEl) textEl.textContent = "🔧 打开视频…";
  if (stage === "model"  && textEl) textEl.textContent = "🧠 加载模型…";
  if (stage === "detect" && textEl) textEl.textContent = "🎯 检测中…";
  if (stage === "encode" && textEl) textEl.textContent = "🎞️  转码…";
  if (stage === "done"   && textEl) textEl.textContent = "✓ 完成";
  if (stage === "error"  && textEl) textEl.textContent = "✕ 出错";

  if (stage === "tick" && frame_data) {
    slot.lastFrame = frame_data;
    $("slot-active-" + slot.idx).textContent = frame_data.active_count;
    $("slot-total-"  + slot.idx).textContent = frame_data.total_unique;
    $("slot-avg-"    + slot.idx).textContent = (frame_data.avg_speed || 0).toFixed(1);
    $("slot-max-"    + slot.idx).textContent = (frame_data.max_speed || 0).toFixed(1);
    mergeMultiTick(slot, frame_data);
  }
  if (stage === "done") {
    finishMultiSlot(slot, msg);
  } else if (stage === "error") {
    slot.busy = false;
    slot.finished = true;
    if (textEl) textEl.textContent = "✕ " + (message || "出错");
    logLine(`[通道 ${slot.idx + 1}] 检测失败：${message}`, "err");
  }
  updateMultiSlotState();
}

async function playVideoElement(resEl, idx, label) {
  if (!resEl) return false;
  if (resEl.readyState < 1) {
    logLine(`[通道 ${idx + 1}] 等待视频元数据...`, "info");
    await new Promise((resolve) => {
      let done = false;
      const ok = () => { if (!done) { done = true; resolve(); } };
      resEl.addEventListener("loadedmetadata", ok, { once: true });
      resEl.addEventListener("error", ok, { once: true });
      setTimeout(ok, 2500);
    });
  }
  if (resEl.error) {
    logLine(`[通道 ${idx + 1}] ✕ ${label}：文件错误 code=${resEl.error.code}`, "err");
    return false;
  }
  if (resEl.readyState < 1) {
    logLine(`[通道 ${idx + 1}] ✕ ${label}：视频元数据未就绪 (readyState=${resEl.readyState})`, "err");
    return false;
  }
  try { resEl.currentTime = 0; } catch (e) {
    logLine(`[通道 ${idx + 1}] ⚠ ${label}：currentTime=0 失败：${e.message}`, "warn");
  }
  try {
    await resEl.play();
    logLine(`[通道 ${idx + 1}] ▶ ${label}：${resEl.videoWidth}×${resEl.videoHeight}  ${resEl.duration.toFixed(1)}s`, "ok");
    return true;
  } catch (err) {
    logLine(`[通道 ${idx + 1}] ✕ ${label}：play() 拒绝：${err.message}`, "err");
    return false;
  }
}

function finishMultiSlot(slot, msg) {
  slot.busy = false;
  slot.finished = true;
  if (slot.sse) { slot.sse.close(); slot.sse = null; }
  const textEl = $("slot-text-" + slot.idx);
  const progEl = $("slot-progress-" + slot.idx);
  const barEl  = $("slot-bar-"  + slot.idx);
  if (barEl) barEl.style.width = "100%";
  setTimeout(() => { if (progEl) progEl.classList.add("hidden"); }, 600);

  const resEl = $("slot-res-" + slot.idx);
  const srcEl = $("slot-src-" + slot.idx);
  if (resEl) {
    resEl.classList.add("hidden");
    try { resEl.removeAttribute("src"); resEl.load(); } catch (e) {}
  }
  if (srcEl) {
    srcEl.classList.add("hidden");
  }
  const fixedUrl = slot.result?.fixed_url;
  const fixedName = slot.result?.fixed_name;
  logLine(`[通道 ${slot.idx + 1}] 检测完成：固定结果 ${fixedName}（${fixedUrl}）`, "ok");
  logLine(`[通道 ${slot.idx + 1}] ⓘ 点「播放全部」或本通道「重播」调取结果视频`, "info");

  const stats = msg?.stats || {};
  slot.report = {
    file: slot.video?.file || "—",
    uniq: stats.unique || slot.lastFrame?.total_unique || 0,
    car: stats.class_counts?.car || 0,
    truck: stats.class_counts?.truck || 0,
    bus: stats.class_counts?.bus || 0,
    motor: stats.class_counts?.motorcycle || 0,
    max: stats.max || 0,
    avg: stats.avg || 0,
  };
  if (textEl) textEl.textContent = "✓ 完成 · 累计 " + slot.report.uniq;
  logLine(`[通道 ${slot.idx + 1}] 检测完成 累计 ${slot.report.uniq} 车 峰值 ${slot.report.max?.toFixed(1)} km/h`, "ok");

  const btnReplay = $("slot-replay-" + slot.idx);
  if (btnReplay) btnReplay.disabled = false;

  const allDone = slots.every(s => !s.video || s.finished);
  if (allDone && mdSub) mdSub.textContent = "全部完成";
  if (btnPlayAll) btnPlayAll.disabled = !slots.some(s => s.finished && s.result);
  renderMultiDashboard();

  // ⭐ 写历史快照（给 Hub 页用）
  saveHistorySnapshot();
  if (currentRoute === "/hub") refreshHub();
}

async function replaySlot(idx) {
  const slot = slots[idx];
  if (!slot || !slot.finished || !slot.result) {
    logLine(`[通道 ${idx + 1}] 还没有结果可重播`, "warn");
    return;
  }
  const resEl = $("slot-res-" + idx);
  if (!resEl) return;
  const srcEl = $("slot-src-" + idx);
  if (srcEl) srcEl.classList.add("hidden");
  resEl.classList.remove("hidden");
  resEl.muted = true;
  const playUrl = slot.result.fixed_url || slot.result.url;
  logLine(`[通道 ${idx + 1}] 重播加载：${playUrl}`, "info");
  resEl.src = playUrl;
  resEl.load();
  attachVideoProbes(resEl, idx);
  await playVideoElement(resEl, idx, `重播 ${slot.result.name}`);
}

function showSlotSource(idx) {
  const slot = slots[idx];
  if (!slot || !slot.video) {
    logLine(`[通道 ${idx + 1}] 没有源视频可显示`, "warn");
    return;
  }
  const srcEl = $("slot-src-" + idx);
  const resEl = $("slot-res-" + idx);
  if (!srcEl) return;
  if (resEl && !resEl.paused) { try { resEl.pause(); } catch (e) {} }
  if (resEl) resEl.classList.add("hidden");
  if (!srcEl.src.endsWith(slot.video.url)) {
    srcEl.src = slot.video.url;
  }
  srcEl.classList.remove("hidden");
  srcEl.muted = true;
  try { srcEl.currentTime = 0; } catch (e) {}
  srcEl.play().then(() => {
    logLine(`[通道 ${idx + 1}] ▶ 源视频：${slot.video.file}`, "ok");
  }).catch(err => {
    logLine(`[通道 ${idx + 1}] ✕ 源视频播放失败：${err.message}`, "err");
  });
}

function attachVideoProbes(resEl, idx) {
  resEl.onerror = () => {
    const err = resEl.error;
    const map = { 1: "ABORTED", 2: "NETWORK", 3: "DECODE", 4: "SRC_NOT_SUPPORTED" };
    const name = err ? (map[err.code] || `code${err.code}`) : "未知";
    logLine(`[通道 ${idx + 1}] ✕ 视频错误：${name}`, "err");
  };
  resEl.onloadedmetadata = () => {
    logLine(`[通道 ${idx + 1}] 元数据就绪 ${resEl.videoWidth}×${resEl.videoHeight}  ${resEl.duration.toFixed(1)}s`, "ok");
  };
  resEl.oncanplay = () => {
    logLine(`[通道 ${idx + 1}] canplay (readyState=${resEl.readyState})`, "info");
  };
}

async function playAllResults() {
  const targets = slots.filter(s => s.finished && s.result);
  if (targets.length === 0) {
    logLine("没有可播放的结果", "warn");
    return;
  }
  if (btnPlayAll) btnPlayAll.disabled = true;
  let okCount = 0, failCount = 0;
  for (const s of targets) {
    const resEl = $("slot-res-" + s.idx);
    if (!resEl) continue;
    const srcEl = $("slot-src-" + s.idx);
    if (srcEl) srcEl.classList.add("hidden");
    resEl.classList.remove("hidden");
    resEl.muted = true;
    const playUrl = s.result.fixed_url || s.result.url;
    logLine(`[通道 ${s.idx + 1}] 播放加载：${playUrl}`, "info");
    resEl.src = playUrl;
    resEl.load();
    attachVideoProbes(resEl, s.idx);
    const ok = await playVideoElement(resEl, s.idx, `播放 ${s.result.name}`);
    if (ok) okCount++;
    else failCount++;
  }
  if (btnPlayAll) btnPlayAll.disabled = false;
  if (okCount > 0) logLine(`已播放 ${okCount} 路结果` + (failCount ? `，${failCount} 路失败` : ""), "ok");
}

function clearMultiSlots() {
  for (const s of slots) {
    if (s.sse) { s.sse.close(); s.sse = null; }
    s.video = null; s.jobId = null; s.result = null;
    s.busy = false; s.finished = false; s.lastFrame = null; s.report = null;
    const titleEl = $("slot-title-" + s.idx);
    const srcEl   = $("slot-src-"   + s.idx);
    const resEl   = $("slot-res-"   + s.idx);
    const progEl  = $("slot-progress-" + s.idx);
    if (titleEl) titleEl.textContent = "— 未选 —";
    if (srcEl) { srcEl.removeAttribute("src"); srcEl.load(); srcEl.classList.add("hidden"); }
    if (resEl) { resEl.removeAttribute("src"); resEl.load(); resEl.classList.add("hidden"); }
    if (progEl) progEl.classList.add("hidden");
    $("slot-active-" + s.idx).textContent = "0";
    $("slot-total-"  + s.idx).textContent = "0";
    $("slot-avg-"    + s.idx).textContent = "0.0";
    $("slot-max-"    + s.idx).textContent = "0.0";
  }
  resetMultiMerged();
  if (btnPlayAll) btnPlayAll.disabled = true;
  updateMultiSlotState();
  logLine("通道已清空", "info");
  if (allVideos.length) renderList(allVideos, search.value);
}

/* ================================================================
 * 合并大屏
 * ================================================================ */
function mergeMultiTick(slot, fd) {
  mdState.totalActive = slots.reduce((a, s) => a + (s.lastFrame?.active_count || 0), 0);
  mdState.totalUnique = slots.reduce((a, s) => a + (s.lastFrame?.total_unique || 0), 0);
  const sum = [0, 0, 0, 0, 0];
  for (const s of slots) {
    const sb = s.lastFrame?.speed_buckets_cum || s.lastFrame?.speed_buckets;
    if (sb) sb.forEach((v, i) => { sum[i] += v; });
  }
  mdState.speedBuckets = sum;
  const cls = { car: 0, truck: 0, bus: 0, motorcycle: 0 };
  for (const s of slots) {
    const cc = s.lastFrame?.class_counts || {};
    for (const k of Object.keys(cls)) cls[k] += (cc[k] || 0);
  }
  mdState.classCounts = cls;
  let maxV = 0, sumSpd = 0, nSpd = 0;
  for (const s of slots) {
    if (!s.lastFrame) continue;
    if (s.lastFrame.max_speed) maxV = Math.max(maxV, s.lastFrame.max_speed);
    if (s.lastFrame.avg_speed) { sumSpd += s.lastFrame.avg_speed * (s.lastFrame.active_count || 1); nSpd += (s.lastFrame.active_count || 1); }
  }
  mdState.maxSpeed = maxV;
  mdState.sumSpeed = sumSpd;
  mdState.speedCount = nSpd;
  let egoSum = 0, egoN = 0;
  for (const s of slots) {
    if (s.lastFrame?.ego_kmh != null) { egoSum += s.lastFrame.ego_kmh; egoN += 1; }
  }
  mdState.egoSum = egoSum;
  mdState.egoCount = egoN;
  renderMultiDashboard();
}

function renderMultiDashboard() {
  if (mdActive) mdActive.textContent = mdState.totalActive;
  if (mdTotal)  mdTotal.textContent  = mdState.totalUnique;
  if (mdAvg)    mdAvg.textContent    = mdState.speedCount ? (mdState.sumSpeed / mdState.speedCount).toFixed(1) : "0.0";
  if (mdMax)    mdMax.textContent    = mdState.maxSpeed.toFixed(1);
  if (mdEgo)    mdEgo.textContent    = mdState.egoCount ? (mdState.egoSum / mdState.egoCount).toFixed(1) : "0.0";
  if (mdSpeeddist) renderSpeedBars(mdSpeeddist, mdState.speedBuckets);
  if (mdClassBars) renderClassBarsInto(mdClassBars, mdState.classCounts);
  if (mdReportBody) renderMultiReport();
}

function renderSpeedBars(canvas, buckets) {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  // ⭐ 跳过尚未布局的 canvas（如隐藏的页面）
  if (rect.width < 10 || rect.height < 10) return;
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== rect.width * dpr || canvas.height !== rect.height * dpr) {
    canvas.width  = rect.width  * dpr;
    canvas.height = rect.height * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = rect.width, H = rect.height;
  ctx.clearRect(0, 0, W, H);
  const maxV = Math.max(1, ...buckets);
  const totalW = W - 50;
  const barW = totalW / buckets.length * 0.7;
  const gap  = totalW / buckets.length * 0.3;
  const labels = ["0~20", "20~40", "40~60", "60~80", "≥80"];
  const colors = ["#00e58a", "#7adf4d", "#ffb020", "#ff8a30", "#ff5577"];
  buckets.forEach((v, i) => {
    const x = 35 + i * (barW + gap);
    const bh = (H - 30) * v / maxV;
    const y = H - 20 - bh;
    const grad = ctx.createLinearGradient(0, y, 0, H - 20);
    grad.addColorStop(0, colors[i]);
    grad.addColorStop(1, colors[i] + "30");
    ctx.fillStyle = grad;
    roundRect(ctx, x, y, barW, Math.max(bh, 1), 4);
    ctx.fill();
    ctx.fillStyle = "#e6edf3";
    ctx.font = "600 12px JetBrains Mono, monospace";
    ctx.textAlign = "center";
    ctx.fillText(v, x + barW/2, y - 4);
    ctx.fillStyle = "#8b96a5";
    ctx.font = "10px Inter, sans-serif";
    ctx.fillText(labels[i], x + barW/2, H - 6);
  });
}

function renderClassBarsInto(el, counts) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (total === 0) {
    el.innerHTML = `<div class="empty">尚无数据</div>`;
    return;
  }
  const labels = { car: "car", truck: "truck", bus: "bus", motorcycle: "motor" };
  const colors = { car: "linear-gradient(90deg, #00d4ff, #00ffe1)",
                   truck: "linear-gradient(90deg, #b266ff, #ff6ad5)",
                   bus:   "linear-gradient(90deg, #ffb020, #ffea7a)",
                   motorcycle: "linear-gradient(90deg, #00e58a, #a4ff8a)" };
  let html = "";
  for (const [k, label] of Object.entries(labels)) {
    const v = counts[k] || 0;
    const pct = (v / Math.max(total, 1)) * 100;
    html += `<div class="class-row">
      <div class="class-name">${label}</div>
      <div class="class-track"><div class="class-fill" style="width:${pct.toFixed(1)}%; background:${colors[k]};"></div></div>
      <div class="class-count">${v}</div>
    </div>`;
  }
  el.innerHTML = html;
}

function renderMultiReport() {
  if (!mdReportBody) return;
  const rows = [];
  let totals = { unique: 0, car: 0, truck: 0, bus: 0, motor: 0, max: 0, sumAvg: 0, nAvg: 0 };
  for (const s of slots) {
    const last = s.lastFrame;
    const cc   = last?.class_counts || {};
    const car = cc.car || 0, truck = cc.truck || 0, bus = cc.bus || 0, motor = cc.motorcycle || 0;
    const uniq = last?.total_unique || 0;
    const mx   = last?.max_speed || 0;
    const av   = last?.avg_speed || 0;
    rows.push({ ch: s.idx + 1, name: s.video?.file || "—", uniq, car, truck, bus, motor, mx, av });
    totals.unique += uniq; totals.car += car; totals.truck += truck; totals.bus += bus; totals.motor += motor;
    totals.max = Math.max(totals.max, mx);
    if (av > 0) { totals.sumAvg += av * (last?.active_count || 1); totals.nAvg += (last?.active_count || 1); }
  }
  if (rows.every(r => r.uniq === 0)) {
    mdReportBody.innerHTML = `<tr><td colspan="9" class="muted">尚无数据</td></tr>`;
    if (multiReportSum) multiReportSum.textContent = "";
    return;
  }
  mdReportBody.innerHTML = rows.map(r => `
    <tr>
      <td>通道 ${r.ch}</td>
      <td title="${r.name}">${r.name.length > 16 ? r.name.slice(0, 16) + "…" : r.name}</td>
      <td>${r.uniq}</td>
      <td>${r.car}</td>
      <td>${r.truck}</td>
      <td>${r.bus}</td>
      <td>${r.motor}</td>
      <td>${r.mx.toFixed(1)}</td>
      <td>${r.av.toFixed(1)}</td>
    </tr>
  `).join("");
  if (multiReportSum) {
    const totAvg = totals.nAvg ? (totals.sumAvg / totals.nAvg).toFixed(1) : "0.0";
    multiReportSum.innerHTML = `合并：累计 <b>${totals.unique}</b> 车 ·  car ${totals.car} · truck ${totals.truck} · bus ${totals.bus} · motor ${totals.motor} · 峰值 <b>${totals.max.toFixed(1)}</b> km/h · 均速 <b>${totAvg}</b> km/h`;
  }
}

function resetMultiMerged() {
  mdState.totalActive = 0; mdState.totalUnique = 0;
  mdState.maxSpeed = 0; mdState.sumSpeed = 0; mdState.speedCount = 0;
  mdState.egoSum = 0; mdState.egoCount = 0;
  mdState.classCounts = { car: 0, truck: 0, bus: 0, motorcycle: 0 };
  mdState.speedBuckets = [0, 0, 0, 0, 0];
  renderMultiDashboard();
  if (mdSub) mdSub.textContent = "尚未开始";
  if (mdReportBody) mdReportBody.innerHTML = `<tr><td colspan="9" class="muted">尚无数据</td></tr>`;
  if (multiReportSum) multiReportSum.textContent = "";
}

/* ================================================================
 * Hub 页：结果汇总
 * ================================================================ */
const HIST_KEY = "traffispeed_history_v1";
const hubTime  = $("hub-time");
const hubTotal = $("hub-total");
const hubAvg   = $("hub-avg");
const hubMax   = $("hub-max");
const hubEgo   = $("hub-ego");
const hubDist  = $("hub-dist");
const hubClear = $("hub-clear");
const hubExport= $("hub-export");
const historyList = $("history-list");

function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); }
  catch { return []; }
}
function saveHistoryList(arr) {
  try { localStorage.setItem(HIST_KEY, JSON.stringify(arr.slice(0, 30))); } catch {}
}

function saveHistorySnapshot() {
  // 收集已完成的 slot 数据，写入历史
  const list = loadHistory();
  for (const s of slots) {
    if (!s.finished || !s.result) continue;
    // 用 fixed_name 做去重
    const key = s.result.fixed_name || s.result.name;
    const existing = list.find(h => h.fixed_name === key);
    const snap = {
      ts: new Date().toISOString(),
      slot: s.idx + 1,
      video: s.video?.file || "—",
      fixed_name: s.result.fixed_name || s.result.name,
      fixed_url:  s.result.fixed_url || (window.location.origin + s.result.url),
      report: s.report || {},
      buckets: (s.lastFrame?.speed_buckets_cum || s.lastFrame?.speed_buckets || [0,0,0,0,0]),
      ego: s.lastFrame?.ego_kmh || 0,
    };
    if (existing) Object.assign(existing, snap);
    else list.unshift(snap);
  }
  saveHistoryList(list);
}

function refreshHub() {
  // 当前会话结果
  let totalUnique = 0, sumSpd = 0, nSpd = 0, maxSpd = 0, egoSum = 0, egoN = 0;
  const buckets = [0, 0, 0, 0, 0];
  const finished = slots.filter(s => s.finished);
  for (const s of finished) {
    const fd = s.lastFrame || {};
    const rp = s.report || {};
    totalUnique += rp.uniq || fd.total_unique || 0;
    if (rp.avg) { sumSpd += rp.avg * Math.max(1, rp.uniq); nSpd += Math.max(1, rp.uniq); }
    if (rp.max) maxSpd = Math.max(maxSpd, rp.max);
    if (fd.ego_kmh) { egoSum += fd.ego_kmh; egoN += 1; }
    const sb = fd.speed_buckets_cum || fd.speed_buckets || [];
    sb.forEach((v, i) => { if (i < 5) buckets[i] += v; });
  }

  if (hubTime) {
    const last = finished[finished.length - 1];
    hubTime.textContent = last ? new Date().toLocaleString() : "尚无数据";
  }
  if (hubTotal) hubTotal.textContent = totalUnique;
  if (hubAvg)   hubAvg.textContent   = nSpd ? (sumSpd / nSpd).toFixed(1) : "0.0";
  if (hubMax)   hubMax.textContent   = maxSpd.toFixed(1);
  if (hubEgo)   hubEgo.textContent   = egoN ? (egoSum / egoN).toFixed(1) : "0.0";
  if (hubDist)  renderSpeedBars(hubDist, buckets);

  // 每路小卡
  for (let i = 0; i < 2; i++) {
    const slot = slots[i];
    const nameEl = $("hub-name-" + i);
    const videoEl= $("hub-video-" + i);
    const tEl    = $("hub-slot-total-" + i);
    const aEl    = $("hub-slot-avg-"   + i);
    const mEl    = $("hub-slot-max-"   + i);
    const timeEl = $("hub-slot-time-"  + i);
    const btn    = $("hub-replay-" + i);
    if (!slot || !slot.finished) {
      if (nameEl) nameEl.textContent = "— 尚未检测 —";
      if (videoEl){ videoEl.removeAttribute("src"); videoEl.load(); }
      if (tEl) tEl.textContent = "0";
      if (aEl) aEl.textContent = "0.0";
      if (mEl) mEl.textContent = "0.0";
      if (timeEl) timeEl.textContent = "--";
      if (btn) btn.disabled = true;
    } else {
      if (nameEl) nameEl.textContent = slot.video?.file || "—";
      if (videoEl){
        const playUrl = slot.result.fixed_url || slot.result.url;
        if (videoEl.src !== playUrl) {
          videoEl.src = playUrl;
          videoEl.load();
        }
      }
      const rp = slot.report || {};
      if (tEl) tEl.textContent = rp.uniq || 0;
      if (aEl) aEl.textContent = (rp.avg || 0).toFixed(1);
      if (mEl) mEl.textContent = (rp.max || 0).toFixed(1);
      if (timeEl) timeEl.textContent = new Date().toLocaleString();
      if (btn) btn.disabled = false;
    }
  }

  // 历史
  renderHistoryList();
}

function renderHistoryList() {
  if (!historyList) return;
  const list = loadHistory();
  if (list.length === 0) {
    historyList.innerHTML = `<li class="history-empty">尚无记录，去检测面板跑一段视频试试。</li>`;
    return;
  }
  historyList.innerHTML = list.slice(0, 10).map(h => {
    const t = new Date(h.ts);
    const tStr = `${String(t.getMonth()+1).padStart(2,"0")}-${String(t.getDate()).padStart(2,"0")} ${String(t.getHours()).padStart(2,"0")}:${String(t.getMinutes()).padStart(2,"0")}`;
    const rp = h.report || {};
    return `<li>
      <span class="h-time">${tStr}</span>
      <span class="h-name" title="${h.video}">通道 ${h.slot} · ${h.video.length > 28 ? h.video.slice(0,28)+"…" : h.video}</span>
      <span class="h-stat h-total">${rp.uniq || 0} 辆</span>
      <span class="h-stat h-avg">${(rp.avg || 0).toFixed(1)} km/h</span>
      <span class="h-stat h-max">${(rp.max || 0).toFixed(1)} km/h</span>
      <span><a class="hist-link" href="${h.fixed_url}" target="_blank">↗ 视频</a></span>
    </li>`;
  }).join("");
}

function clearHistory() {
  if (!confirm("确认清空所有历史记录？")) return;
  saveHistoryList([]);
  refreshHub();
}

function exportHistoryJson() {
  const data = loadHistory();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `traffispeed-history-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}

async function replayHubSlot(idx) {
  const slot = slots[idx];
  if (!slot || !slot.finished || !slot.result) {
    logLine(`[通道 ${idx + 1}] 还没有结果可重播`, "warn");
    return;
  }
  const videoEl = $("hub-video-" + idx);
  if (!videoEl) return;
  const playUrl = slot.result.fixed_url || slot.result.url;
  if (videoEl.src !== playUrl) {
    videoEl.src = playUrl;
    videoEl.load();
  }
  try { videoEl.currentTime = 0; } catch (e) {}
  try {
    await videoEl.play();
    logLine(`[通道 ${idx + 1}] ▶ Hub 重播：${slot.result.name}`, "ok");
  } catch (e) {
    logLine(`[通道 ${idx + 1}] ✕ Hub 重播失败：${e.message}`, "err");
  }
}

/* ================================================================
 * 启动
 * ================================================================ */
function bindDetectEvents() {
  if (btnDetectAll)  btnDetectAll.addEventListener("click", startMultiDetect);
  if (btnPlayAll)    btnPlayAll.addEventListener("click", playAllResults);
  if (btnClearSlots) btnClearSlots.addEventListener("click", clearMultiSlots);
  for (let i = 0; i < slots.length; i++) {
    const btnReplay = $("slot-replay-" + i);
    const btnSource = $("slot-source-" + i);
    if (btnReplay) btnReplay.addEventListener("click", () => replaySlot(i));
    if (btnSource) btnSource.addEventListener("click", () => showSlotSource(i));
  }
  const trackerSelect = $("tracker-select");
  if (trackerSelect) trackerSelect.addEventListener("change", () => {
    logLine(`跟踪器切换为：${trackerSelect.value}`, "info");
  });
}

function bindHubEvents() {
  if (hubClear)  hubClear.addEventListener("click", clearHistory);
  if (hubExport) hubExport.addEventListener("click", exportHistoryJson);
  for (let i = 0; i < 2; i++) {
    const btn = $("hub-replay-" + i);
    if (btn) btn.addEventListener("click", () => replayHubSlot(i));
  }
}

(async function init() {
  // 初始路由
  if (!location.hash) location.hash = "#/";
  bindDetectEvents();
  bindHubEvents();
  resetMultiMerged();
  await loadVideos();
  navigate();   // 触发首次路由
  logLine("前端就绪 · 通道 1/2 等待分配视频", "ok");
})();
