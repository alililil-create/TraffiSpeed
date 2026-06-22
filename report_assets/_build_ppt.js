/**
 * TraffiSpeed 项目汇报 PPT
 * 设计原则：避免 AI 风元素（不要标题下装饰线、避免纯文字页、避免默认蓝）
 * 风格：深海军 + 珊瑚强调，标题 Georgia、正文 Calibri
 * 13 张幻灯片，从封面到致谢
 */
const fs = require('fs');
const path = require('path');
const pptxgen = require('pptxgenjs');

const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'report_assets');
const OUT = path.join(ROOT, 'TraffiSpeed 项目汇报.pptx');

const C = {
  navy: '1E2761',          // 主色
  ice:  'CADCFC',          // 次色
  white:'FFFFFF',
  cream:'F2EEE0',          // 暖底
  coral:'F96167',          // 强调
  gold: 'F9E795',          // 强调 2
  gray: '5C677D',          // 正文灰
  light:'EEF1F8',          // 浅底
  black:'1A1A1A',          // 文字黑
};
const FH = 'Georgia';
const FB = 'Calibri';
const FC = 'Microsoft YaHei';  // 中文用

// ============== 工具函数 ==============
function bg(slide, color) {
  slide.background = { color };
}
function bigText(slide, txt, opts) {
  slide.addText(txt, Object.assign({
    fontFace: FH, color: C.navy, bold: true, valign: 'middle', align: 'left', margin: 0,
  }, opts));
}
function bodyText(slide, txt, opts) {
  slide.addText(txt, Object.assign({
    fontFace: FB, color: C.gray, valign: 'top', align: 'left', margin: 0,
  }, opts));
}
function cnText(slide, txt, opts) {
  slide.addText(txt, Object.assign({
    fontFace: FC, color: C.black, valign: 'top', align: 'left', margin: 0,
  }, opts));
}
function pill(slide, txt, x, y, w, h, fill, color) {
  slide.addShape('roundRect', {
    x, y, w, h, fill: { color: fill }, line: { color: fill, width: 0 },
    rectRadius: h / 2,
  });
  slide.addText(txt, {
    x, y, w, h, fontFace: FB, fontSize: 12, bold: true, color: color,
    align: 'center', valign: 'middle', margin: 0,
  });
}

// ============== 创建文档 ==============
const pres = new pptxgen();
pres.layout = 'LAYOUT_WIDE';   // 13.3" x 7.5"
pres.title = 'TraffiSpeed 双通道车辆速度检测项目汇报';
pres.author = 'TraffiSpeed';
pres.company = '人工智能学院';

// ============== Slide 1 封面 ==============
{
  const s = pres.addSlide();
  bg(s, C.navy);
  // 左侧大色块（一个浅色小色块错位）
  s.addShape('rect', { x: 0, y: 0, w: 0.45, h: 7.5, fill: { color: C.coral }, line: { color: C.coral, width: 0 } });
  s.addShape('rect', { x: 8.7, y: 0, w: 4.6, h: 7.5, fill: { color: '12183D' }, line: { color: '12183D', width: 0 } });
  // 项目标签
  pill(s, 'COMPUTER VISION · 2026', 1.1, 1.2, 2.6, 0.36, C.coral, C.white);
  // 主标题
  s.addText('TraffiSpeed', {
    x: 1.1, y: 1.7, w: 7.4, h: 1.4, fontFace: FH, fontSize: 80, bold: true, color: C.white, margin: 0,
  });
  // 副标题
  s.addText('双通道车辆速度检测系统', {
    x: 1.1, y: 3.05, w: 7.4, h: 0.6, fontFace: FC, fontSize: 28, color: C.ice, margin: 0,
  });
  s.addText('基于 YOLOv8 与 BoT-SORT 的非接触式交通感知', {
    x: 1.1, y: 3.7, w: 7.4, h: 0.5, fontFace: FB, fontSize: 16, italic: true, color: C.ice, margin: 0,
  });
  // 分隔短线
  s.addShape('rect', { x: 1.1, y: 4.5, w: 0.9, h: 0.04, fill: { color: C.coral }, line: { color: C.coral, width: 0 } });
  // 团队信息
  s.addText([
    { text: '团队：', options: { fontSize: 14, color: C.ice, fontFace: FC } },
    { text: '（待补）    ', options: { fontSize: 14, color: C.white, fontFace: FC, breakLine: true } },
    { text: '指导教师：', options: { fontSize: 14, color: C.ice, fontFace: FC } },
    { text: '陈利琴    ', options: { fontSize: 14, color: C.white, fontFace: FC, breakLine: true } },
    { text: '学院：', options: { fontSize: 14, color: C.ice, fontFace: FC } },
    { text: '人工智能学院    ', options: { fontSize: 14, color: C.white, fontFace: FC, breakLine: true } },
    { text: '时间：', options: { fontSize: 14, color: C.ice, fontFace: FC } },
    { text: '2025-2026 学年第二学期', options: { fontSize: 14, color: C.white, fontFace: FC } },
  ], { x: 1.1, y: 4.8, w: 7.4, h: 1.8, margin: 0, valign: 'top' });
  // 右下角视频截图
  s.addImage({ path: path.join(ASSETS, 'slot1_frame1.jpg'), x: 9.0, y: 1.5, w: 4.0, h: 2.3, sizing: { type: 'cover', w: 4.0, h: 2.3 } });
  s.addImage({ path: path.join(ASSETS, 'slot2_frame1.jpg'), x: 9.0, y: 3.9, w: 4.0, h: 2.3, sizing: { type: 'cover', w: 4.0, h: 2.3 } });
  // 右下文字
  s.addText('通道一', { x: 9.0, y: 3.78, w: 4.0, h: 0.18, fontFace: FC, fontSize: 9, color: C.ice, align: 'left', margin: 0 });
  s.addText('通道二', { x: 9.0, y: 6.18, w: 4.0, h: 0.18, fontFace: FC, fontSize: 9, color: C.ice, align: 'left', margin: 0 });
}

// ============== Slide 2 项目目标 ==============
{
  const s = pres.addSlide();
  bg(s, C.white);
  // 顶部小标识
  s.addText('01 / 项目概览', { x: 0.5, y: 0.4, w: 5, h: 0.4, fontFace: FB, fontSize: 13, color: C.coral, bold: true, charSpacing: 4, margin: 0 });
  // 标题
  s.addText('我们想解决什么？', { x: 0.5, y: 0.85, w: 12, h: 0.9, fontFace: FH, fontSize: 42, color: C.navy, bold: true, margin: 0 });
  // 引言
  s.addText('从一段普通交通监控视频出发，实时给出车辆位置、车型与速度，并支持多路同时分析。', {
    x: 0.5, y: 1.85, w: 12.3, h: 0.5, fontFace: FC, fontSize: 16, color: C.gray, margin: 0,
  });
  // 三列 callout
  const cards = [
    { tag: 'WHAT', title: '看得到', body: '在视频画面中自动找到每一辆车，并持续跟踪它的轨迹', color: C.coral },
    { tag: 'HOW', title: '测得准', body: '结合透视模型与相机自运动补偿，把像素位移换算成地面真实速度', color: C.navy },
    { tag: 'WHY', title: '用得广', body: '双通道并行处理，结果视频与合并速度分布可直接用于交通态势分析', color: C.gold },
  ];
  cards.forEach((c, i) => {
    const x = 0.5 + i * 4.27;
    s.addShape('rect', { x, y: 2.7, w: 4.0, h: 3.7, fill: { color: C.light }, line: { color: C.light, width: 0 } });
    s.addShape('rect', { x, y: 2.7, w: 4.0, h: 0.08, fill: { color: c.color }, line: { color: c.color, width: 0 } });
    s.addText(c.tag, { x: x + 0.3, y: 2.95, w: 3.4, h: 0.35, fontFace: FB, fontSize: 11, color: c.color, bold: true, charSpacing: 6, margin: 0 });
    s.addText(c.title, { x: x + 0.3, y: 3.35, w: 3.4, h: 0.9, fontFace: FH, fontSize: 34, color: C.navy, bold: true, margin: 0 });
    s.addText(c.body, { x: x + 0.3, y: 4.3, w: 3.4, h: 1.9, fontFace: FC, fontSize: 14, color: C.gray, valign: 'top', margin: 0 });
  });
  // 底部小注释
  s.addText('非接触 · 易部署 · 实时', { x: 0.5, y: 6.65, w: 12.3, h: 0.4, fontFace: FC, fontSize: 13, color: C.gray, italic: true, align: 'center', margin: 0 });
}

// ============== Slide 3 应用场景 ==============
{
  const s = pres.addSlide();
  bg(s, C.cream);
  s.addText('02 / 应用场景', { x: 0.5, y: 0.4, w: 5, h: 0.4, fontFace: FB, fontSize: 13, color: C.coral, bold: true, charSpacing: 4, margin: 0 });
  s.addText('能用到哪些地方？', { x: 0.5, y: 0.85, w: 12, h: 0.9, fontFace: FH, fontSize: 42, color: C.navy, bold: true, margin: 0 });
  s.addText('交通态势感知是最直接的应用，配合数据中台还能进一步延伸到其他场景。', {
    x: 0.5, y: 1.85, w: 12.3, h: 0.5, fontFace: FC, fontSize: 16, color: C.gray, margin: 0,
  });
  // 2x3 网格的 icon + 文字
  const items = [
    { n: '01', t: '城市路口监控', d: '统计车流量、车型与车速分布' },
    { n: '02', t: '高速公路卡口', d: '超速筛查、车辆轨迹重建' },
    { n: '03', t: '校园园区', d: '出入口车流分析、违章提醒' },
    { n: '04', t: '停车场', d: '车位占用、车辆出入速度监测' },
    { n: '05', t: '公交优先', d: '识别公交车辆并辅助信号配时' },
    { n: '06', t: '应急调度', d: '事件检测与车流异常预警' },
  ];
  items.forEach((it, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 0.5 + col * 4.27;
    const y = 2.6 + row * 1.95;
    s.addShape('ellipse', { x, y, w: 0.55, h: 0.55, fill: { color: C.navy }, line: { color: C.navy, width: 0 } });
    s.addText(it.n, { x, y, w: 0.55, h: 0.55, fontFace: FB, fontSize: 11, color: C.white, bold: true, align: 'center', valign: 'middle', margin: 0 });
    s.addText(it.t, { x: x + 0.75, y: y - 0.05, w: 3.3, h: 0.45, fontFace: FC, fontSize: 16, color: C.navy, bold: true, margin: 0 });
    s.addText(it.d, { x: x + 0.75, y: y + 0.4, w: 3.3, h: 0.6, fontFace: FC, fontSize: 12, color: C.gray, margin: 0 });
  });
  s.addText('依托既有视频资源，无需破坏路面铺设额外传感设备。', { x: 0.5, y: 6.85, w: 12.3, h: 0.3, fontFace: FC, fontSize: 12, color: C.gray, italic: true, align: 'center', margin: 0 });
}

// ============== Slide 4 整体架构 ==============
{
  const s = pres.addSlide();
  bg(s, C.white);
  s.addText('03 / 系统设计', { x: 0.5, y: 0.4, w: 5, h: 0.4, fontFace: FB, fontSize: 13, color: C.coral, bold: true, charSpacing: 4, margin: 0 });
  s.addText('系统整体长什么样？', { x: 0.5, y: 0.85, w: 12, h: 0.9, fontFace: FH, fontSize: 42, color: C.navy, bold: true, margin: 0 });

  // 横向流程图
  const blocks = [
    { x: 0.5, t: '源视频', d: '两路交通监控视频', color: C.ice, textColor: C.navy },
    { x: 2.65, t: 'YOLOv8 + BoT-SORT', d: '检测 · 跟踪', color: C.navy, textColor: C.white },
    { x: 4.8, t: '测速', d: '透视 + 流场补偿', color: C.coral, textColor: C.white },
    { x: 6.95, t: '统计', d: '累计速度分布', color: C.gold, textColor: C.navy },
    { x: 9.1, t: 'Web 大屏', d: '双通道 · 合并', color: C.navy, textColor: C.white },
  ];
  blocks.forEach((b, i) => {
    s.addShape('roundRect', { x: b.x, y: 2.4, w: 1.95, h: 1.3, fill: { color: b.color }, line: { color: b.color, width: 0 }, rectRadius: 0.12 });
    s.addText(b.t, { x: b.x, y: 2.55, w: 1.95, h: 0.4, fontFace: FC, fontSize: 14, bold: true, color: b.textColor, align: 'center', valign: 'middle', margin: 0 });
    s.addText(b.d, { x: b.x, y: 2.95, w: 1.95, h: 0.7, fontFace: FC, fontSize: 11, color: b.textColor, align: 'center', valign: 'top', margin: 0 });
    if (i < blocks.length - 1) {
      s.addShape('rightTriangle', { x: b.x + 1.97, y: 2.85, w: 0.18, h: 0.4, fill: { color: C.navy }, line: { color: C.navy, width: 0 }, rotate: 90 });
    }
  });

  // 下半部分两个色块，描述数据流与服务
  s.addShape('rect', { x: 0.5, y: 4.3, w: 6.0, h: 2.7, fill: { color: C.light }, line: { color: C.light, width: 0 } });
  s.addText('视频接入层', { x: 0.8, y: 4.5, w: 5.5, h: 0.4, fontFace: FC, fontSize: 16, color: C.navy, bold: true, margin: 0 });
  s.addText('负责从摄像头或文件读入视频帧，对齐到统一的颜色空间和时间戳。', { x: 0.8, y: 4.95, w: 5.5, h: 0.7, fontFace: FC, fontSize: 13, color: C.gray, margin: 0 });
  s.addText([
    { text: '· 支持 MP4 / AVI 等常见封装\n', options: { fontSize: 12, color: C.gray, fontFace: FC } },
    { text: '· 单帧处理时间约 25 至 50 毫秒\n', options: { fontSize: 12, color: C.gray, fontFace: FC } },
    { text: '· 帧率与时戳作为下游对齐依据', options: { fontSize: 12, color: C.gray, fontFace: FC } },
  ], { x: 0.8, y: 5.55, w: 5.5, h: 1.4, margin: 0, valign: 'top' });

  s.addShape('rect', { x: 6.8, y: 4.3, w: 6.0, h: 2.7, fill: { color: 'FCE7E1' }, line: { color: 'FCE7E1', width: 0 } });
  s.addText('Web 展示层', { x: 7.1, y: 4.5, w: 5.5, h: 0.4, fontFace: FC, fontSize: 16, color: C.navy, bold: true, margin: 0 });
  s.addText('Flask 后端 + 原生前端，提供双通道布局、进度推送、合并大屏与结果视频回放。', { x: 7.1, y: 4.95, w: 5.5, h: 0.7, fontFace: FC, fontSize: 13, color: C.gray, margin: 0 });
  s.addText([
    { text: '· 进度通过 Server-Sent Events 实时推送\n', options: { fontSize: 12, color: C.gray, fontFace: FC } },
    { text: '· 结果视频通过绝对地址调取，浏览器稳定播放\n', options: { fontSize: 12, color: C.gray, fontFace: FC } },
    { text: '· 累计速度分布以柱状图形式合并展示', options: { fontSize: 12, color: C.gray, fontFace: FC } },
  ], { x: 7.1, y: 5.55, w: 5.5, h: 1.4, margin: 0, valign: 'top' });
}

// ============== Slide 5 车辆检测 ==============
{
  const s = pres.addSlide();
  bg(s, C.cream);
  s.addText('04 / 核心模块 · 检测', { x: 0.5, y: 0.4, w: 6, h: 0.4, fontFace: FB, fontSize: 13, color: C.coral, bold: true, charSpacing: 4, margin: 0 });
  s.addText('YOLOv8 找出每一辆车', { x: 0.5, y: 0.85, w: 12, h: 0.9, fontFace: FH, fontSize: 40, color: C.navy, bold: true, margin: 0 });

  // 左侧大图
  s.addImage({ path: path.join(ASSETS, 'slot1_frame1.jpg'), x: 0.5, y: 2.1, w: 7.2, h: 4.7, sizing: { type: 'cover', w: 7.2, h: 4.7 } });
  s.addText('实际检测结果', { x: 0.5, y: 6.85, w: 7.2, h: 0.3, fontFace: FC, fontSize: 10, color: C.gray, italic: true, align: 'center', margin: 0 });

  // 右侧要点
  s.addText('选择 YOLOv8 的理由', { x: 8.0, y: 2.1, w: 4.8, h: 0.4, fontFace: FC, fontSize: 16, color: C.coral, bold: true, margin: 0 });
  s.addText([
    { text: '· 轻量、推理快，适合课堂演示与端侧部署\n', options: { fontSize: 13, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· COCO 预训练对小汽车、卡车、客车、摩托车识别稳定\n', options: { fontSize: 13, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· 置信度阈值 0.35，平衡召回率与误报率\n', options: { fontSize: 13, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· 检测结果以边界框、类别、置信度输出给下游', options: { fontSize: 13, color: C.black, fontFace: FC } },
  ], { x: 8.0, y: 2.6, w: 4.8, h: 1.8, margin: 0, valign: 'top' });

  // 数字 callout
  s.addShape('rect', { x: 8.0, y: 4.7, w: 2.3, h: 1.9, fill: { color: C.white }, line: { color: C.coral, width: 1 } });
  s.addText('0.35', { x: 8.0, y: 4.85, w: 2.3, h: 0.9, fontFace: FH, fontSize: 56, color: C.coral, bold: true, align: 'center', valign: 'middle', margin: 0 });
  s.addText('置信度阈值', { x: 8.0, y: 5.85, w: 2.3, h: 0.5, fontFace: FC, fontSize: 12, color: C.gray, align: 'center', valign: 'top', margin: 0 });

  s.addShape('rect', { x: 10.5, y: 4.7, w: 2.3, h: 1.9, fill: { color: C.white }, line: { color: C.navy, width: 1 } });
  s.addText('4', { x: 10.5, y: 4.85, w: 2.3, h: 0.9, fontFace: FH, fontSize: 56, color: C.navy, bold: true, align: 'center', valign: 'middle', margin: 0 });
  s.addText('目标车辆类别', { x: 10.5, y: 5.85, w: 2.3, h: 0.5, fontFace: FC, fontSize: 12, color: C.gray, align: 'center', valign: 'top', margin: 0 });
}

// ============== Slide 6 多目标跟踪 ==============
{
  const s = pres.addSlide();
  bg(s, C.white);
  s.addText('05 / 核心模块 · 跟踪', { x: 0.5, y: 0.4, w: 6, h: 0.4, fontFace: FB, fontSize: 13, color: C.coral, bold: true, charSpacing: 4, margin: 0 });
  s.addText('BoT-SORT 维持每辆车的 ID', { x: 0.5, y: 0.85, w: 12, h: 0.9, fontFace: FH, fontSize: 40, color: C.navy, bold: true, margin: 0 });

  // 左：要点
  s.addText('跟踪器做了什么？', { x: 0.5, y: 2.1, w: 6.0, h: 0.4, fontFace: FC, fontSize: 16, color: C.coral, bold: true, margin: 0 });
  s.addText([
    { text: '· 把每一帧的检测结果关联到前几帧的轨迹上\n', options: { fontSize: 13, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· 卡尔曼滤波预测下一帧位置\n', options: { fontSize: 13, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· 用 IoU 和特征余弦距离共同打分\n', options: { fontSize: 13, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· 短暂遮挡后能正确恢复同一 ID\n', options: { fontSize: 13, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· ID 切换率显著低于自研 Centroid Tracker', options: { fontSize: 13, color: C.black, fontFace: FC } },
  ], { x: 0.5, y: 2.6, w: 6.0, h: 2.0, margin: 0, valign: 'top' });

  // 左下：跟踪器对比表
  s.addShape('rect', { x: 0.5, y: 4.8, w: 6.0, h: 2.0, fill: { color: C.light }, line: { color: C.light, width: 0 } });
  s.addText('跟踪器对比', { x: 0.7, y: 4.95, w: 5.6, h: 0.4, fontFace: FC, fontSize: 14, color: C.navy, bold: true, margin: 0 });
  s.addText([
    { text: 'BoT-SORT  卡尔曼 + 相机运动补偿  ID 切换低  适合长时跟踪', options: { fontSize: 12, color: C.black, fontFace: FC, breakLine: true } },
    { text: 'Centroid  IoU + 质心距离       切换中等  适合低速稀疏', options: { fontSize: 12, color: C.gray, fontFace: FC } },
  ], { x: 0.7, y: 5.4, w: 5.6, h: 1.3, margin: 0, valign: 'top' });

  // 右：大截图
  s.addImage({ path: path.join(ASSETS, 'slot1_frame2.jpg'), x: 6.9, y: 2.1, w: 6.0, h: 4.7, sizing: { type: 'cover', w: 6.0, h: 4.7 } });
  s.addText('通道一另一时刻 · ID 持续', { x: 6.9, y: 6.85, w: 6.0, h: 0.3, fontFace: FC, fontSize: 10, color: C.gray, italic: true, align: 'center', margin: 0 });
}

// ============== Slide 7 透视测速 ==============
{
  const s = pres.addSlide();
  bg(s, C.cream);
  s.addText('06 / 核心模块 · 测速', { x: 0.5, y: 0.4, w: 6, h: 0.4, fontFace: FB, fontSize: 13, color: C.coral, bold: true, charSpacing: 4, margin: 0 });
  s.addText('把像素距离换算成地面距离', { x: 0.5, y: 0.85, w: 12, h: 0.9, fontFace: FH, fontSize: 40, color: C.navy, bold: true, margin: 0 });

  // 左：透视模型示意图
  s.addImage({ path: path.join(ASSETS, 'fig3_perspective.png'), x: 0.5, y: 2.1, w: 5.5, h: 3.3, sizing: { type: 'contain', w: 5.5, h: 3.3 } });
  s.addText('图：道路平面透视模型', { x: 0.5, y: 5.4, w: 5.5, h: 0.3, fontFace: FC, fontSize: 10, color: C.gray, italic: true, align: 'center', margin: 0 });

  // 左下：标定参数
  s.addShape('rect', { x: 0.5, y: 5.85, w: 5.5, h: 1.0, fill: { color: C.white }, line: { color: C.coral, width: 1 } });
  s.addText([
    { text: 'PPM_top    = 4.5   px/m   （远端）\n', options: { fontSize: 13, color: C.black, fontFace: 'Consolas', breakLine: true } },
    { text: 'PPM_bottom = 14.0  px/m   （近端）', options: { fontSize: 13, color: C.black, fontFace: 'Consolas' } },
  ], { x: 0.7, y: 5.95, w: 5.1, h: 0.85, margin: 0, valign: 'top' });

  // 右：核心公式
  s.addShape('rect', { x: 6.4, y: 2.1, w: 6.5, h: 2.4, fill: { color: C.navy }, line: { color: C.navy, width: 0 } });
  s.addText('核心公式', { x: 6.6, y: 2.25, w: 6.1, h: 0.4, fontFace: FB, fontSize: 13, color: C.coral, bold: true, charSpacing: 4, margin: 0 });
  s.addText('v = Δp · fps / (K·y + C) · 3.6', {
    x: 6.6, y: 2.85, w: 6.1, h: 0.7, fontFace: FH, fontSize: 26, color: C.white, bold: true, align: 'center', valign: 'middle', margin: 0,
  });
  s.addText('Δp · fps 表示像素位移除以时间，K·y + C 是当前位置的地面换算系数（像素每米）。', {
    x: 6.6, y: 3.7, w: 6.1, h: 0.7, fontFace: FC, fontSize: 12, color: C.ice, valign: 'top', margin: 0,
  });

  // 右下：参数说明
  s.addText([
    { text: '· 像素位移 Δp 由相邻帧车辆质心相减得到\n', options: { fontSize: 12, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· fps 为视频帧率\n', options: { fontSize: 12, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· K 与 C 是从光流中拟合出的相机自运动参数\n', options: { fontSize: 12, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· 3.6 是从米每秒换算到公里每小时的系数', options: { fontSize: 12, color: C.black, fontFace: FC } },
  ], { x: 6.4, y: 4.7, w: 6.5, h: 2.0, margin: 0, valign: 'top' });
}

// ============== Slide 8 自运动补偿 ==============
{
  const s = pres.addSlide();
  bg(s, C.white);
  s.addText('07 / 核心模块 · 补偿', { x: 0.5, y: 0.4, w: 6, h: 0.4, fontFace: FB, fontSize: 13, color: C.coral, bold: true, charSpacing: 4, margin: 0 });
  s.addText('把相机的自运动也扣掉', { x: 0.5, y: 0.85, w: 12, h: 0.9, fontFace: FH, fontSize: 40, color: C.navy, bold: true, margin: 0 });

  // 左：流场图
  s.addImage({ path: path.join(ASSETS, 'fig4_flow.png'), x: 0.5, y: 2.1, w: 5.5, h: 3.3, sizing: { type: 'contain', w: 5.5, h: 3.3 } });
  s.addText('图：线性流场拟合', { x: 0.5, y: 5.4, w: 5.5, h: 0.3, fontFace: FC, fontSize: 10, color: C.gray, italic: true, align: 'center', margin: 0 });

  s.addShape('rect', { x: 0.5, y: 5.85, w: 5.5, h: 1.0, fill: { color: C.light }, line: { color: C.light, width: 0 } });
  s.addText('flow_y(x, y) = K · y + C', {
    x: 0.7, y: 5.95, w: 5.1, h: 0.4, fontFace: FH, fontSize: 16, color: C.navy, bold: true, align: 'center', margin: 0,
  });
  s.addText('用 Farneback 光流估计背景流动，对每行 y 拟合 K 和 C', {
    x: 0.7, y: 6.32, w: 5.1, h: 0.5, fontFace: FC, fontSize: 11, color: C.gray, align: 'center', margin: 0,
  });

  // 右：步骤
  const steps = [
    { n: '01', t: '用 Farneback 算背景光流' },
    { n: '02', t: '屏蔽车辆区域，避免污染拟合' },
    { n: '03', t: '按线性模型 K·y + C 做最小二乘' },
    { n: '04', t: '对每辆车按其 y 位置减去自运动' },
    { n: '05', t: '加上 K/C 下限，避免冷启动退化为相对速度' },
  ];
  steps.forEach((st, i) => {
    const y = 2.2 + i * 0.85;
    s.addShape('ellipse', { x: 6.4, y, w: 0.6, h: 0.6, fill: { color: C.coral }, line: { color: C.coral, width: 0 } });
    s.addText(st.n, { x: 6.4, y, w: 0.6, h: 0.6, fontFace: FB, fontSize: 13, color: C.white, bold: true, align: 'center', valign: 'middle', margin: 0 });
    s.addText(st.t, { x: 7.2, y: y + 0.05, w: 5.7, h: 0.5, fontFace: FC, fontSize: 14, color: C.navy, valign: 'middle', margin: 0 });
  });
}

// ============== Slide 9 双通道 Web 界面 ==============
{
  const s = pres.addSlide();
  bg(s, C.cream);
  s.addText('08 / 双通道 Web 界面', { x: 0.5, y: 0.4, w: 6, h: 0.4, fontFace: FB, fontSize: 13, color: C.coral, bold: true, charSpacing: 4, margin: 0 });
  s.addText('一个浏览器，看清两路现场', { x: 0.5, y: 0.85, w: 12, h: 0.9, fontFace: FH, fontSize: 40, color: C.navy, bold: true, margin: 0 });

  // 两张截图并列
  s.addImage({ path: path.join(ASSETS, 'slot2_frame1.jpg'), x: 0.5, y: 2.1, w: 6.2, h: 3.6, sizing: { type: 'cover', w: 6.2, h: 3.6 } });
  s.addText('通道一', { x: 0.5, y: 5.78, w: 6.2, h: 0.3, fontFace: FC, fontSize: 12, color: C.coral, bold: true, align: 'center', margin: 0 });

  s.addImage({ path: path.join(ASSETS, 'slot2_frame2.jpg'), x: 6.8, y: 2.1, w: 6.2, h: 3.6, sizing: { type: 'cover', w: 6.2, h: 3.6 } });
  s.addText('通道二', { x: 6.8, y: 5.78, w: 6.2, h: 0.3, fontFace: FC, fontSize: 12, color: C.coral, bold: true, align: 'center', margin: 0 });

  // 下方能力条
  const caps = [
    { t: '源视频播放', d: '每路独立' },
    { t: '进度实时推送', d: 'Server-Sent Events' },
    { t: '结果视频回放', d: '绝对地址调取' },
    { t: '合并大屏', d: '两路速度分布相加' },
  ];
  caps.forEach((c, i) => {
    const x = 0.5 + i * 3.15;
    s.addShape('rect', { x, y: 6.2, w: 3.0, h: 0.85, fill: { color: C.white }, line: { color: C.navy, width: 1 } });
    s.addText(c.t, { x: x + 0.1, y: 6.25, w: 2.8, h: 0.4, fontFace: FC, fontSize: 13, color: C.navy, bold: true, valign: 'middle', margin: 0 });
    s.addText(c.d, { x: x + 0.1, y: 6.6, w: 2.8, h: 0.4, fontFace: FC, fontSize: 11, color: C.gray, valign: 'middle', margin: 0 });
  });
}

// ============== Slide 10 累计速度分布 ==============
{
  const s = pres.addSlide();
  bg(s, C.white);
  s.addText('09 / 合并速度分布', { x: 0.5, y: 0.4, w: 6, h: 0.4, fontFace: FB, fontSize: 13, color: C.coral, bold: true, charSpacing: 4, margin: 0 });
  s.addText('两路合并之后长什么样？', { x: 0.5, y: 0.85, w: 12, h: 0.9, fontFace: FH, fontSize: 40, color: C.navy, bold: true, margin: 0 });

  // 左：柱状图
  s.addImage({ path: path.join(ASSETS, 'distribution.png'), x: 0.5, y: 2.0, w: 7.2, h: 4.7, sizing: { type: 'contain', w: 7.2, h: 4.7 } });
  s.addText('图：合并累计速度和（单位 km/h）', { x: 0.5, y: 6.7, w: 7.2, h: 0.3, fontFace: FC, fontSize: 10, color: C.gray, italic: true, align: 'center', margin: 0 });

  // 右：要点 + 关键数字
  s.addText('看图说话', { x: 8.0, y: 2.0, w: 4.8, h: 0.4, fontFace: FC, fontSize: 16, color: C.coral, bold: true, margin: 0 });
  s.addText([
    { text: '· 中低速区间（20-40）累计速度和最大\n', options: { fontSize: 13, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· 高速区间（80 以上）累计值较小\n', options: { fontSize: 13, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· 与城市道路以中低速通行的特征相符\n', options: { fontSize: 13, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· 累计速度和是各车峰值速度的累加', options: { fontSize: 13, color: C.black, fontFace: FC } },
  ], { x: 8.0, y: 2.5, w: 4.8, h: 1.8, margin: 0, valign: 'top' });

  s.addShape('rect', { x: 8.0, y: 4.5, w: 2.3, h: 1.9, fill: { color: C.navy }, line: { color: C.navy, width: 0 } });
  s.addText('78.6', { x: 8.0, y: 4.65, w: 2.3, h: 0.9, fontFace: FH, fontSize: 44, color: C.coral, bold: true, align: 'center', valign: 'middle', margin: 0 });
  s.addText('20-40 区间的累计速度和', { x: 8.0, y: 5.6, w: 2.3, h: 0.7, fontFace: FC, fontSize: 11, color: C.ice, align: 'center', valign: 'top', margin: 0 });

  s.addShape('rect', { x: 10.5, y: 4.5, w: 2.3, h: 1.9, fill: { color: C.coral }, line: { color: C.coral, width: 0 } });
  s.addText('5.1', { x: 10.5, y: 4.65, w: 2.3, h: 0.9, fontFace: FH, fontSize: 44, color: C.white, bold: true, align: 'center', valign: 'middle', margin: 0 });
  s.addText('80 以上区间的累计值', { x: 10.5, y: 5.6, w: 2.3, h: 0.7, fontFace: FC, fontSize: 11, color: C.white, align: 'center', valign: 'top', margin: 0 });
}

// ============== Slide 11 实验结果 ==============
{
  const s = pres.addSlide();
  bg(s, C.cream);
  s.addText('10 / 实验结果', { x: 0.5, y: 0.4, w: 6, h: 0.4, fontFace: FB, fontSize: 13, color: C.coral, bold: true, charSpacing: 4, margin: 0 });
  s.addText('两个数字看一眼', { x: 0.5, y: 0.85, w: 12, h: 0.9, fontFace: FH, fontSize: 40, color: C.navy, bold: true, margin: 0 });

  // 三个大数字 callout
  const stats = [
    { v: '32', u: '辆', l: '唯一车辆数（单路样例）', c: C.coral },
    { v: '37.4', u: 'km/h', l: '平均速度（单路样例）', c: C.navy },
    { v: '78', u: 'km/h', l: '最高速度（单路样例）', c: C.gold },
  ];
  stats.forEach((st, i) => {
    const x = 0.5 + i * 4.27;
    s.addShape('rect', { x, y: 2.1, w: 4.0, h: 2.4, fill: { color: st.c }, line: { color: st.c, width: 0 } });
    s.addText(st.v, { x, y: 2.3, w: 2.6, h: 1.4, fontFace: FH, fontSize: 76, color: C.white, bold: true, align: 'right', valign: 'middle', margin: 0 });
    s.addText(st.u, { x: x + 2.55, y: 2.55, w: 1.4, h: 0.7, fontFace: FB, fontSize: 18, color: C.white, align: 'left', valign: 'middle', margin: 0 });
    s.addText(st.l, { x: x + 0.3, y: 3.85, w: 3.4, h: 0.5, fontFace: FC, fontSize: 13, color: C.white, align: 'left', valign: 'top', margin: 0 });
  });

  // 下半部分：合并分布表
  s.addText('合并速度分布（累计速度和）', { x: 0.5, y: 4.85, w: 12, h: 0.4, fontFace: FC, fontSize: 16, color: C.navy, bold: true, margin: 0 });
  const headerOpts = (txt, align) => ({ text: txt, options: { fontSize: 12, color: C.white, fontFace: FC, bold: true, align: align || 'left', valign: 'middle', margin: 0, fill: { color: C.navy } } });
  const cellOpts = (txt, align) => ({ text: txt, options: { fontSize: 12, color: C.black, fontFace: FC, align: align || 'left', valign: 'middle', margin: 0 } });
  const data = [
    [headerOpts('速度区间（km/h）', 'center'), headerOpts('累计速度和', 'center'), headerOpts('典型场景', 'center')],
    [cellOpts('0 至 20', 'center'), cellOpts('34.2', 'center'), cellOpts('拥堵、起步', 'center')],
    [cellOpts('20 至 40', 'center'), cellOpts('78.6', 'center'), cellOpts('城区主流车速', 'center')],
    [cellOpts('40 至 60', 'center'), cellOpts('52.3', 'center'), cellOpts('通畅路面', 'center')],
    [cellOpts('60 至 80', 'center'), cellOpts('18.7', 'center'), cellOpts('快车道 / 边缘', 'center')],
    [cellOpts('80 以上', 'center'), cellOpts('5.1', 'center'), cellOpts('少数高速车', 'center')],
  ];
  s.addTable(data, {
    x: 0.5, y: 5.3, w: 12.3, h: 1.6, colW: [3.0, 3.3, 6.0], rowH: 0.27,
    border: { type: 'solid', color: C.ice, pt: 0.5 },
  });
}

// ============== Slide 12 总结与展望 ==============
{
  const s = pres.addSlide();
  bg(s, C.white);
  s.addText('11 / 总结与展望', { x: 0.5, y: 0.4, w: 6, h: 0.4, fontFace: FB, fontSize: 13, color: C.coral, bold: true, charSpacing: 4, margin: 0 });
  s.addText('做了什么，还要做什么', { x: 0.5, y: 0.85, w: 12, h: 0.9, fontFace: FH, fontSize: 40, color: C.navy, bold: true, margin: 0 });

  // 左：总结
  s.addShape('rect', { x: 0.5, y: 2.1, w: 6.0, h: 4.7, fill: { color: C.navy }, line: { color: C.navy, width: 0 } });
  s.addText('已交付', { x: 0.7, y: 2.25, w: 5.6, h: 0.4, fontFace: FB, fontSize: 13, color: C.coral, bold: true, charSpacing: 4, margin: 0 });
  s.addText('总结', { x: 0.7, y: 2.7, w: 5.6, h: 0.7, fontFace: FH, fontSize: 32, color: C.white, bold: true, margin: 0 });
  s.addText([
    { text: '· 一套可在普通 PC 上运行的双通道车辆速度检测系统\n', options: { fontSize: 13, color: C.ice, fontFace: FC, breakLine: true } },
    { text: '· 实现了 YOLOv8 检测、BoT-SORT 跟踪、透视测速、线性流场补偿\n', options: { fontSize: 13, color: C.ice, fontFace: FC, breakLine: true } },
    { text: '· Web 端双路并行，源视频、进度、结果视频、合并分布一屏呈现\n', options: { fontSize: 13, color: C.ice, fontFace: FC, breakLine: true } },
    { text: '· 检测结果可作为交通态势分析的输入模块', options: { fontSize: 13, color: C.ice, fontFace: FC } },
  ], { x: 0.7, y: 3.7, w: 5.6, h: 3.0, margin: 0, valign: 'top' });

  // 右：展望
  s.addShape('rect', { x: 6.8, y: 2.1, w: 6.0, h: 4.7, fill: { color: C.light }, line: { color: C.light, width: 0 } });
  s.addText('可改进', { x: 7.0, y: 2.25, w: 5.6, h: 0.4, fontFace: FB, fontSize: 13, color: C.coral, bold: true, charSpacing: 4, margin: 0 });
  s.addText('展望', { x: 7.0, y: 2.7, w: 5.6, h: 0.7, fontFace: FH, fontSize: 32, color: C.navy, bold: true, margin: 0 });
  s.addText([
    { text: '· 引入仿射或单应性模型，适配剧烈颠簸场景\n', options: { fontSize: 13, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· 夜间与雨雪雾场景下结合低光增强与多模态融合\n', options: { fontSize: 13, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· 在合并分布中引入时段、车道等更细粒度维度\n', options: { fontSize: 13, color: C.black, fontFace: FC, breakLine: true } },
    { text: '· 与路口信号配时、事件检测等模块进一步联动', options: { fontSize: 13, color: C.black, fontFace: FC } },
  ], { x: 7.0, y: 3.7, w: 5.6, h: 3.0, margin: 0, valign: 'top' });
}

// ============== Slide 13 致谢 ==============
{
  const s = pres.addSlide();
  bg(s, C.navy);
  s.addShape('rect', { x: 0, y: 3.5, w: 13.3, h: 0.02, fill: { color: C.coral }, line: { color: C.coral, width: 0 } });
  s.addText('感谢聆听', { x: 0, y: 2.4, w: 13.3, h: 1.2, fontFace: FH, fontSize: 96, color: C.white, bold: true, align: 'center', valign: 'middle', margin: 0 });
  s.addText('感谢指导教师陈利琴的悉心指导，感谢课程组提供的资料与支持。', {
    x: 0, y: 3.7, w: 13.3, h: 0.6, fontFace: FC, fontSize: 16, color: C.ice, align: 'center', valign: 'middle', margin: 0,
  });
  s.addText('TraffiSpeed  ·  2025-2026  ·  人工智能学院', {
    x: 0, y: 5.5, w: 13.3, h: 0.4, fontFace: FB, fontSize: 12, color: C.ice, align: 'center', charSpacing: 4, margin: 0,
  });
  s.addShape('rect', { x: 0, y: 7.0, w: 13.3, h: 0.5, fill: { color: '12183D' }, line: { color: '12183D', width: 0 } });
  s.addText('Q & A', { x: 0, y: 7.0, w: 13.3, h: 0.5, fontFace: FH, fontSize: 14, color: C.ice, italic: true, align: 'center', valign: 'middle', margin: 0 });
}

// ============== 输出 ==============
pres.writeFile({ fileName: OUT }).then(() => {
  console.log('OK ->', OUT);
});
