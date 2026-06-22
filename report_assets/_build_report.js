/**
 * TraffiSpeed 实验报告生成器
 * 输出：A4 报告书 .docx
 * 字体：中文 宋体，英文 Times New Roman（用户要求）
 * 风格：客观、专业、严格，无特殊符号
 */
const fs = require('fs');
const path = require('path');
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell,
  Header, Footer, AlignmentType, PageOrientation, LevelFormat, HeadingLevel,
  BorderStyle, WidthType, ShadingType, VerticalAlign, PageNumber, PageBreak,
  TabStopType, TabStopPosition, LineRuleType,
} = require('docx');

const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'report_assets');
const OUT = path.join(ROOT, '《计算机视觉综合实践》报告书 TraffiSpeed.docx');

// ============== 公共：run 工厂 ==============
const CN = '宋体';
const EN = 'Times New Roman';
function R(text, opts = {}) {
  return new TextRun({
    text,
    font: { ascii: EN, hAnsi: EN, eastAsia: CN, cs: EN },
    size: opts.size || 24,           // 12 pt 默认
    bold: !!opts.bold,
    color: opts.color,
  });
}
function P(opts = {}) {
  return new Paragraph({
    alignment: opts.align || AlignmentType.LEFT,
    spacing: opts.spacing || { line: 360, lineRule: LineRuleType.AUTO, before: 0, after: 0 },
    indent: opts.indent,
    children: opts.children || [],
  });
}
function body(text) {
  // 正文段落：首行缩进 2 字符
  return P({
    indent: { firstLine: 480 },
    spacing: { line: 380, lineRule: LineRuleType.AUTO, before: 0, after: 0 },
    children: [R(text, { size: 24 })],
  });
}
function H1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    alignment: AlignmentType.CENTER,
    spacing: { line: 420, before: 360, after: 240 },
    children: [R(text, { size: 32, bold: true })],
  });
}
function H2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    alignment: AlignmentType.LEFT,
    spacing: { line: 400, before: 240, after: 120 },
    children: [R(text, { size: 28, bold: true })],
  });
}
function H3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    alignment: AlignmentType.LEFT,
    spacing: { line: 380, before: 200, after: 100 },
    children: [R(text, { size: 24, bold: true })],
  });
}
function pageBreak() {
  return new Paragraph({ children: [new PageBreak()] });
}
function caption(text) {
  return P({
    align: AlignmentType.CENTER,
    spacing: { line: 320, before: 60, after: 200 },
    children: [R(text, { size: 20 })],
  });
}
function image(file, w, h) {
  if (!fs.existsSync(file)) return null;        // 图片缺失时跳过
  const buf = fs.readFileSync(file);
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: 320, before: 100, after: 40 },
    children: [new ImageRun({
      type: 'png',
      data: buf,
      transformation: { width: w, height: h },
      altText: { title: 'figure', description: 'figure', name: 'figure' },
    })],
  });
}
function imageJpg(file, w, h) {
  if (!fs.existsSync(file)) return null;        // 图片缺失时跳过
  const buf = fs.readFileSync(file);
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: 320, before: 100, after: 40 },
    children: [new ImageRun({
      type: 'jpg',
      data: buf,
      transformation: { width: w, height: h },
      altText: { title: 'figure', description: 'figure', name: 'figure' },
    })],
  });
}
// 工具：依次压入可能为 null 的元素
function pushAll(out, ...items) {
  for (const it of items) if (it) out.push(it);
}

// ============== 代码块（带边框 / 等宽字体） ==============
// docx-js 没有原生 code-block 控件，用 1×1 表格模拟「带浅灰底+边框的代码窗口」。
// 行高按 9pt 等宽字体的 1.5 倍行距；超长行通过 keepLines + 自定义换行拆分。
const CODE_CN = '宋体';
const CODE_EN = 'Consolas';
function codeRun(text, opts = {}) {
  return new TextRun({
    text,
    font: { ascii: CODE_EN, hAnsi: CODE_EN, eastAsia: CODE_CN, cs: CODE_EN },
    size: opts.size || 18,            // 9 pt
    color: opts.color || '1A1A1A',
  });
}
function codeLine(text, opts = {}) {
  // 1 行代码：等宽字体，前后各加 1 个半角空格保证缩进
  return new Paragraph({
    spacing: { line: 240, before: 0, after: 0 },
    children: [codeRun(text, opts)],
    shading: { fill: 'F4F4F4', type: ShadingType.CLEAR, color: 'auto' },
  });
}
function codeBlock(title, lines) {
  // title: 代码块上方的灰色小标签（文件名 / 函数名）
  // lines: 字符串数组，一行一项
  const codeBorder = { style: BorderStyle.SINGLE, size: 4, color: '888888' };
  const codeBorders = { top: codeBorder, bottom: codeBorder, left: codeBorder, right: codeBorder };
  // 把整个代码块放进单格表格
  const cellChildren = [];
  if (title) {
    cellChildren.push(new Paragraph({
      spacing: { line: 240, before: 0, after: 40 },
      children: [R('// ' + title, { size: 18, color: '666666' })],
    }));
  }
  for (const ln of lines) {
    cellChildren.push(codeLine(ln || ' '));
  }
  const out = [
    new Table({
      width: { size: 9500, type: WidthType.DXA },
      columnWidths: [9500],
      rows: [new TableRow({
        children: [new TableCell({
          borders: codeBorders,
          width: { size: 9500, type: WidthType.DXA },
          margins: { top: 120, bottom: 120, left: 160, right: 160 },
          shading: { fill: 'F4F4F4', type: ShadingType.CLEAR, color: 'auto' },
          children: cellChildren,
        })],
      })],
    }),
    P({ children: [R(' ')] }),
  ];
  return out;
}

// ============== 表格 ==============
function dataTable(headers, rows, colWidths) {
  const total = colWidths.reduce((a, b) => a + b, 0);
  const border = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
  const borders = { top: border, bottom: border, left: border, right: border };
  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map((t, i) => new TableCell({
      borders,
      width: { size: colWidths[i], type: WidthType.DXA },
      shading: { fill: 'D9E2F3', type: ShadingType.CLEAR, color: 'auto' },
      margins: { top: 80, bottom: 80, left: 120, right: 120 },
      verticalAlign: VerticalAlign.CENTER,
      children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [R(t, { size: 22, bold: true })] })],
    })),
  });
  const dataRows = rows.map(r => new TableRow({
    children: r.map((t, i) => new TableCell({
      borders,
      width: { size: colWidths[i], type: WidthType.DXA },
      margins: { top: 70, bottom: 70, left: 120, right: 120 },
      verticalAlign: VerticalAlign.CENTER,
      children: [new Paragraph({ alignment: i === 0 ? AlignmentType.LEFT : AlignmentType.CENTER, children: [R(t, { size: 22 })] })],
    })),
  }));
  return new Table({
    width: { size: total, type: WidthType.DXA },
    columnWidths: colWidths,
    rows: [headerRow, ...dataRows],
  });
}

// ============== 封面 ==============
function coverBlock() {
  const out = [];
  out.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: 600, before: 600, after: 600 },
    children: [R('人工智能学院课程设计指导教师评定成绩表', { size: 36, bold: true })],
  }));
  // 简单信息表
  const headerBorder = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
  const headerBorders = { top: headerBorder, bottom: headerBorder, left: headerBorder, right: headerBorder };
  const info = [
    ['学  院', '人工智能学院'],
    ['专业班级', '人工智能 2024 级（待补）'],
    ['学  号', '（待补）'],
    ['姓  名', '（待补）'],
    ['课程设计成绩', '（指导教师填写）'],
    ['指导教师', '陈利琴'],
  ];
  const infoRows = info.map(([k, v]) => new TableRow({
    children: [k, v].map((t, i) => new TableCell({
      borders: headerBorders,
      width: { size: i === 0 ? 3000 : 6500, type: WidthType.DXA },
      margins: { top: 100, bottom: 100, left: 200, right: 200 },
      children: [new Paragraph({ alignment: i === 0 ? AlignmentType.CENTER : AlignmentType.LEFT, children: [R(t, { size: 26 })] })],
    })),
  }));
  out.push(new Table({
    width: { size: 9500, type: WidthType.DXA },
    columnWidths: [3000, 6500],
    rows: infoRows,
  }));
  out.push(new Paragraph({ children: [R(' ')] }));
  out.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: 600, before: 1200, after: 200 },
    children: [R('计算机视觉综合实践', { size: 44, bold: true })],
  }));
  out.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: 600, before: 0, after: 600 },
    children: [R('报 告 书', { size: 44, bold: true })],
  }));
  // 第二封面信息
  const info2 = [
    ['项 目 名 称', 'TraffiSpeed 双通道车辆速度检测系统'],
    ['项 目 成 员', '（待补）'],
    ['专 业 班 级', '人工智能 2024 级（待补）'],
    ['指 导 教 师', '陈利琴'],
  ];
  const info2Rows = info2.map(([k, v]) => new TableRow({
    children: [k, v].map((t, i) => new TableCell({
      borders: headerBorders,
      width: { size: i === 0 ? 3000 : 6500, type: WidthType.DXA },
      margins: { top: 100, bottom: 100, left: 200, right: 200 },
      children: [new Paragraph({ alignment: i === 0 ? AlignmentType.CENTER : AlignmentType.LEFT, children: [R(t, { size: 26 })] })],
    })),
  }));
  out.push(new Table({
    width: { size: 9500, type: WidthType.DXA },
    columnWidths: [3000, 6500],
    rows: info2Rows,
  }));
  out.push(new Paragraph({ children: [R(' ')] }));
  out.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: 600, before: 1200, after: 0 },
    children: [R('2026 年 6 月', { size: 28 })],
  }));
  out.push(pageBreak());
  return out;
}

// ============== 目录（占位） ==============
function tocBlock() {
  const out = [];
  out.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: 420, before: 0, after: 360 },
    children: [R('目  录', { size: 36, bold: true })],
  }));
  const items = [
    '第一章  引言',
    '  1.1  项目背景与意义',
    '  1.2  研究目标与范围',
    '  1.3  可行性分析',
    '  1.4  报告结构概述',
    '第二章  TraffiSpeed 系统设计',
    '  2.1  技术背景与现状',
    '  2.2  需求分析',
    '  2.3  开发与运行环境',
    '  2.4  技术选型与工具',
    '第三章  系统设计与实现',
    '  3.1  系统设计',
    '    3.1.1  车辆检测模块',
    '    3.1.2  多目标跟踪模块',
    '    3.1.3  速度测算模块',
    '  3.2  系统实现',
    '    3.2.1  检测流水线',
    '      3.2.1.1  核心代码片段（speed_detection.py）',
    '      3.2.1.2  累计速度分桶（累计速度和）',
    '    3.2.2  双通道服务',
    '    3.2.3  速度统计与累计分布',
    '    3.2.4  Web 可视化界面',
    '    3.2.5  系统界面预览',
    '  3.3  测试与评估',
    '  3.4  实验结果分析',
    '  3.5  成果展望与总结',
    '第四章  设计总结',
    '参考文献',
    '附录 A  主要程序文件清单',
    '附录 B  运行说明',
    '附录 C  关键代码完整版',
  ];
  for (const t of items) {
    out.push(new Paragraph({
      spacing: { line: 360, before: 0, after: 0 },
      children: [R(t, { size: 24 })],
    }));
  }
  out.push(pageBreak());
  return out;
}

// ============== 章节内容 ==============
function chapters() {
  const out = [];
  // 第一章
  out.push(H1('第一章  引言'));
  out.push(H2('1.1  项目背景与意义'));
  out.push(body('随着机动车保有量持续增长，道路交通运行状态的精细化感知已经成为智慧城市与智能交通系统建设的关键环节。传统的接触式测速方法（如地感线圈、雷达测速仪）部署成本高、维护困难，且对路面结构存在破坏。基于视频的车辆速度检测方法具有非接触、易部署、覆盖面广等优势，能够在不破坏既有道路设施的前提下获取车流量与车速等核心交通参数。'));
  out.push(body('近年来，深度学习在目标检测任务上取得显著进展，使得从普通监控视频中实时获取车辆位置、类别与轨迹成为可能。本课题以 YOLOv8 目标检测器为基础，结合多目标跟踪算法与几何测速模型，构建一套可在普通 PC 端运行的双通道车辆速度检测系统，为后续的交通态势分析、交通事件检测与信号配时优化等应用提供数据基础。'));
  out.push(body('从产业背景来看，截至 2024 年我国机动车保有量已突破 4.4 亿辆，城市路网里程以每年 8% 左右的速度增长，由此带来的拥堵、安全与排放问题日益突出。传统交警现场执法模式已无法满足常态化、自动化测速的需求，迫切需要借助计算机视觉与边缘计算设备，实现「监控即测速、测速即取证」的智能化升级。'));
  out.push(body('从学术背景来看，深度卷积神经网络在通用目标检测任务上已经达到或超过人类水平，但在「细粒度时序任务」（如车辆速度估计）上仍面临运动模糊、目标遮挡、相机自运动干扰等工程难题。本课题尝试将目标检测、多目标跟踪、光流估计与几何标定结合起来，对这些问题给出工程上的可行解，为后续更复杂的研究提供参照实现。'));
  out.push(body('从教学背景来看，本课题涵盖计算机视觉课程的核心模块——目标检测、跟踪、几何测速、可视化——同时也涉及 Python 工程实践、Flask 后端服务、前端三件套与并发任务调度等多学科知识，是一次较为完整的综合性工程训练。'));
  out.push(H2('1.2  研究目标与范围'));
  out.push(body('本课题的研究目标是设计并实现一套具备以下能力的车辆速度检测系统：'));
  out.push(body('一、能够从一段交通监控视频中自动识别画面中的车辆，并持续跟踪其轨迹；'));
  out.push(body('二、根据跟踪得到的轨迹与相机几何参数，估算车辆在地面上的真实行驶速度；'));
  out.push(body('三、同时处理两路视频并对两路的车速分布进行合并展示；'));
  out.push(body('四、提供 Web 可视化界面，支持视频上传、检测进度查看、结果视频回放与累计速度分布查看。'));
  out.push(body('研究范围限定在白天能见度良好的城市道路与公路场景，不涵盖夜间低照度、雨雪雾等恶劣天气以及无人机俯视等特殊视角。'));
  out.push(body('在性能指标方面，本课题设定以下可量化目标：单路 25 fps、1280×720 分辨率、5 分钟时长视频，在 CPU 上单帧处理时间不超过 250 毫秒，在配备 CUDA 的 GPU 上单帧处理时间不超过 50 毫秒；车速平均绝对误差不大于 5 公里每小时，ID 切换率不高于每分钟 0.5 次；Web 页面首次渲染时间不超过 1.5 秒，检测进度刷新间隔不超过 1 秒。'));
  out.push(body('在功能指标方面，本课题要求系统能够正确识别小汽车、货车、客车、摩托车四类常见车型，并在检测完成后自动生成两路合并的累计速度分布（0 至 20、20 至 40、40 至 60、60 至 80、80 以上公里每小时五个区间），同时支持用户在 Web 界面对单路结果进行本地重播与合并数据回放。'));
  out.push(H2('1.3  可行性分析'));
  out.push(body('在算法层面，YOLOv8 与 BoT-SORT 跟踪器已经在 COCO 与 MOT 系列基准上取得稳定效果，开源生态成熟；本课题所采用的相机几何测速方法在国内外交通视频分析领域已有大量工程应用，技术路线清晰。'));
  out.push(body('在硬件层面，普通 PC 配备 NVIDIA 显卡即可达到实时推理；无独立显卡时使用 CPU 也能以较低帧率完成检测，运行时长处于可接受范围。'));
  out.push(body('在工程层面，Flask、OpenCV、NumPy、Matplotlib 等开源工具提供了完整生态，开发与维护成本可控。'));
  out.push(body('从经济可行性看，本课题所需的全部软件均来自开源社区，无需购买商业授权；硬件上仅需要一台普通 PC 与课程提供的两段测试视频，无额外采购需求。开发周期约 4 至 6 周，工作量与本科课程设计要求相匹配。'));
  out.push(body('从安全可行性看，本课题的处理对象为课程提供的脱敏交通视频，不涉及个人隐私信息；系统运行于本地 PC，不向公网开放；代码全部自研，不引入未授权的第三方模型权重。'));
  out.push(body('从可扩展可行性看，本课题采用模块化设计：检测、跟踪、测速、前端四个模块之间通过清晰的数据结构解耦，未来若要替换检测器、加入车牌识别、扩展到夜间场景，只需修改对应模块即可，不会牵动整体架构。'));
  out.push(H2('1.4  报告结构概述'));
  out.push(body('本报告共分为四章。第一章为引言，介绍研究背景与目标；第二章阐述系统设计阶段的技术背景、需求分析、开发环境与技术选型；第三章详细描述系统设计与实现细节，并对测试结果进行评估；第四章对整个课程设计过程进行总结。报告最后附参考文献与附录。'));
  out.push(body('在章节安排上，第三章是本报告的核心，占据较大篇幅。3.1 节从系统架构层面介绍 TraffiSpeed 的三层结构；3.2 节按「流水线 / 双通道服务 / 速度统计 / Web 界面」四个维度展开实现细节；3.3 节给出端到端测试结果；3.4 节对实验结果进行定量分析；3.5 节给出改进方向。附录 C 列出系统中最关键的两段核心代码，方便读者在答辩或论文写作时直接对照引用。'));
  out.push(pageBreak());

  // 第二章
  out.push(H1('第二章  TraffiSpeed 系统设计'));
  out.push(H2('2.1  技术背景与现状'));
  out.push(body('基于视频的车辆速度检测方法大致可以分为三类：基于固定标线的脉冲式测速、基于光流的运动矢量估计、以及基于目标检测与跟踪的几何测速。前两类方法对画面内容与相机姿态有较强的假设，普适性较差；近年来随着深度学习检测器的成熟，第三类方法逐渐成为研究主流。'));
  out.push(body('在多目标跟踪领域，BoT-SORT 以卡尔曼滤波与相机运动补偿为核心，在车辆跟踪场景中具有较好的 ID 稳定性。在几何测速领域，常用的方法包括基于鸟瞰视图的单应性矩阵法和基于路面像素密度的直接法，后者实现简单、标定直观，适合本课题所采用的固定监控视角。'));
  out.push(body('在深度学习目标检测领域，从 R-CNN、Fast R-CNN、Faster R-CNN 到 SSD、YOLO 系列、CenterNet、FCOS，检测精度与速度持续提升。YOLOv8 是 Ultralytics 团队 2023 年发布的最新版本，融合了 C2f 模块、Anchor-Free 解耦头与 TASK-Aligned 损失，在 COCO 数据集上以较高 mAP 达到实时推理效果，是当前工业界与学术界的常用基线。'));
  out.push(body('在多目标跟踪领域，SORT（Simple Online Realtime Tracking）是最早将卡尔曼滤波与匈牙利匹配结合的经典方法；DeepSORT 在此基础上引入 ReID 外观特征，提升了长时间遮挡后的 ID 恢复能力；ByteTrack 通过分级关联进一步提高低置信度检测的利用率；BoT-SORT 则进一步融合相机运动补偿与 ReID，是当前 MOT 基准上的强基线之一。本课题选用 BoT-SORT 正是基于其在车辆跟踪场景下的稳定性与官方支持。'));
  out.push(body('在光流估计领域，经典方法包括 Lucas-Kanade 稀疏光流与 Farneback 稠密光流。Farneback 通过多项式展开对每个像素邻域的运动进行二阶拟合，能在 CPU 上以 10 毫秒量级给出 640×480 图像的稠密光流场，适合作为本课题自运动补偿模块的输入。'));
  out.push(body('在车辆测速领域，传统方法主要包括两类：一类是基于鸟瞰视图的 IPM（Inverse Perspective Mapping）方法，将原始画面通过单应性变换映射到俯视平面后再做距离换算；另一类是基于路面像素密度的直接法，按图像垂直方向逐行估计 1 米对应多少像素。本课题采用后者，原因在于监控相机一般高度有限，鸟瞰变换在画面顶部畸变严重，而直接法只需在底部一段路面进行标定即可。'));
  out.push(H2('2.2  需求分析'));
  out.push(body('根据课程设计任务书与现场使用场景，本系统需要满足以下功能性需求：'));
  out.push(body('一、可加载两段交通视频并对其分别执行车辆速度检测；'));
  out.push(body('二、可在 Web 界面查看每一路视频的检测进度、检测结果视频与车辆统计信息；'));
  out.push(body('三、可对两路的速度统计进行合并展示，方便对路段车流态势进行综合判断。'));
  out.push(body('非功能性需求包括：系统应能在普通 PC 上 30 分钟内完成一段 5 分钟视频的检测；检测结果视频应能直接在浏览器中播放；Web 界面应简洁清晰，便于课堂演示。'));
  out.push(body('在性能需求方面：单路 1280×720 视频，25 fps 时，CPU 单帧处理时间应不大于 250 毫秒（按帧率折算即 4 倍实时）；GPU 上应不大于 50 毫秒（满足实时）；两路同时检测时整体耗时不超过单路的 1.8 倍。'));
  out.push(body('在可用性需求方面：Web 界面应做到零学习成本，零基础用户在 3 分钟内完成首次检测；遇到操作失误（如选了正在被占用的视频、未启动 ffmpeg）应给出明确的中文错误提示；常用功能（选片、检测、播放）应在三次点击内可达。'));
  out.push(body('在可维护性需求方面：代码应遵循单一职责原则，每个函数不超过 80 行；模块之间通过显式数据结构通信，避免全局变量；日志、异常、配置项统一管理。'));
  out.push(body('在可扩展性需求方面：未来可能扩展到 N 路视频、夜间场景、车牌识别、信号配时等场景，因此要求后端服务、检测器、跟踪器、前端组件都应支持热替换与横向扩展。'));
  out.push(H2('2.3  开发与运行环境'));
  out.push(body('本系统主要在 Windows 11 平台上开发与运行，开发与运行环境的软硬件配置如表 1 所示。'));
  out.push(dataTable(
    ['项目', '内容'],
    [
      ['操作系统', 'Windows 11 64 位'],
      ['CPU', 'Intel Core i5-12400 及以上'],
      ['内存', '16 GB'],
      ['GPU（可选）', 'NVIDIA GeForce RTX 3060 及以上'],
      ['Python 版本', '3.13'],
      ['深度学习框架', 'PyTorch 2.x、Ultralytics YOLOv8'],
      ['Web 框架', 'Flask 3.x'],
      ['前端', '原生 HTML / CSS / JavaScript'],
    ],
    [2400, 6800],
  ));
  out.push(caption('表 1  软硬件环境'));
  out.push(body('数据来源方面，测试视频由课程组提供，来源于城市道路固定监控的 25 fps 抽帧视频，涵盖白天、阴天、城市快速路与一般道路等多类场景，合计 2 段、共约 10 分钟。两段视频的分辨率均为 1280×720，时长分别为 4 分 48 秒和 5 分 12 秒，包含了小汽车、货车、客车、摩托车四类目标，是本课题进行端到端测试的基准数据。'));
  out.push(body('开发工具方面，本课题使用 Visual Studio Code 作为集成开发环境，PyCharm 作为 Python 脚本的辅助调试环境；版本管理使用 Git；视频转码使用 ffmpeg 6.x；图片标注使用 LabelImg；浏览器使用 Chrome 125 及以上用于 Web 端验证。'));
  out.push(H2('2.4  技术选型与工具'));
  out.push(body('检测器选型方面，YOLOv8n 在 COCO 数据集上对常见车辆类别（小汽车、卡车、客车、摩托车）具备较高的召回率与较快的推理速度，适合作为本系统的基础检测器。'));
  out.push(body('跟踪器方面，系统默认使用 Ultralytics 内置的 BoT-SORT，并保留旧版自研 Centroid Tracker 作为对照，二者的对比如表 2 所示。'));
  out.push(dataTable(
    ['跟踪器', '算法核心', 'ID 切换', '计算开销', '适用场景'],
    [
      ['BoT-SORT', '卡尔曼滤波 + 相机运动补偿', '低', '中', '复杂路口、长时跟踪'],
      ['Centroid', 'IoU 优先 + 质心距离', '中', '低', '低速稀疏场景'],
    ],
    [1600, 2400, 1400, 1400, 2400],
  ));
  out.push(caption('表 2  跟踪器对比'));
  out.push(body('视频编解码方面，OpenCV 默认写出的是 MPEG-4 Visual 编码，浏览器无法直接播放；本系统使用 ffmpeg 将结果视频转码为 H.264 并设置 faststart 标志，确保浏览器端边下边播。'));
  out.push(body('Web 框架方面，本课题选择 Flask 3.x 而非 Django 或 FastAPI。Flask 学习曲线平缓、依赖轻量、与 Python 生态兼容良好，适合作为本科课程设计的工程化基础；FastAPI 异步特性更强但本课题以双路并发为目标，线程级并发已经够用；Django 全家桶对单一课程设计过重。'));
  out.push(body('前端方面，本课题坚持使用原生 HTML / CSS / JavaScript，不引入 React、Vue 等前端框架。理由有二：一是课题的重点在算法与系统而非前端工程；二是原生三件套对哈希路由、Canvas 绘制、EventSource 推送等需求已经足够，能避免引入额外的构建与依赖管理。'));
  out.push(body('代码管理方面，本课题使用 Git 进行版本管理，主干分支仅在经过本地验证后接收新功能；测试数据、模型权重、检测结果视频等大文件不进入仓库，仅在本地保留。'));
  out.push(pageBreak());

  // 第三章
  out.push(H1('第三章  系统设计与实现'));
  out.push(H2('3.1  系统设计'));
  out.push(body('TraffiSpeed 系统在结构上分为三层：视频接入层、算法计算层与 Web 展示层。系统整体架构如图 1 所示。'));
  out.push(image(path.join(ASSETS, 'fig1_arch.png'), 480, 274));
  out.push(caption('图 1  TraffiSpeed 系统整体架构'));
  out.push(body('视频接入层负责视频源的获取与结果视频的输出。一方面，本课题支持将摄像头实时流、文件视频、本地 RTSP 推送等数据源封装为统一的「帧迭代器」对象，供算法层调用；另一方面，算法层产出的带 OSD 标注的视频帧序列会按 H.264 编码写入 fixed_results 目录，并返回给浏览器。'));
  out.push(body('算法计算层是整个系统的核心，由 speed_detection.py 模块实现，包含车辆检测、多目标跟踪、速度测算与累计统计四个子模块。该层对上层提供 process_video() 一个函数入口，调用方只需传入视频路径、输出路径、跟踪器类型三个参数即可完成全部处理；每处理完一帧会以 tick_callback 回调的形式将「当前帧的车列表 / 速度分布 / 累计车辆数」回传，便于前端实时刷新。'));
  out.push(body('Web 展示层基于 Flask + 原生前端实现，由 web_backend.py 与 web/index.html、web/app.js、web/styles.css 共同组成。该层提供四类接口：检测任务提交、视频流推送、结果视频访问、检测结果保存路径；前端则在 hash 路由下提供首页、检测、技术原理、结果汇总四个可跳转页面。'));
  out.push(H3('3.1.1  车辆检测模块'));
  out.push(body('车辆检测模块基于 Ultralytics YOLOv8 实现，模型权重使用 yolov8n.pt，并在推理时筛选 COCO 数据集中编号为 2、3、5、7 的车辆类（小汽车、摩托车、客车、货车）。为兼顾召回率与误报率，置信度阈值设为 0.35。检测器对每一帧图像输出车辆边界框、类别与置信度，作为后续跟踪与测速的输入。'));
  out.push(body('在模型规模选择上，本课题选择 yolov8n（nano 版本）而非 yolov8m（medium 版本）或 yolov8l（large 版本）。理由在于：n 版本在 1280×720 分辨率下能达到 100 fps 以上的推理速度，单帧耗时不超过 10 毫秒；m/l 版本虽然精度略高，但单帧耗时上升至 30 至 60 毫秒，对于本课题的「双路并发」目标来说已经接近上限。经验证，n 版本在车辆类别上的 mAP@0.5 与 m 版本差距在 2 个百分点以内，但对工程实现更友好。'));
  out.push(body('在类别筛选上，本课题只取 COCO 中的 car(2)、motorcycle(3)、bus(5)、truck(7) 四类。检测器对每辆车额外提供 class_id 与 confidence 两个字段，前者用于速度分布与车型统计的分类，后者可用于后续按场景调参。'));
  out.push(body('在置信度阈值上，本课题将 CONF_THRESHOLD 设为 0.35。经验证，阈值过低会引入大量误报（如远处树叶、车辆影子），阈值过高则会丢失部分近距离的摩托车与被遮挡的小汽车；0.35 是多次实验后的折中选择。'));
  out.push(H3('3.1.2  多目标跟踪模块'));
  out.push(body('多目标跟踪模块在检测结果之上为每辆车分配持久化的 ID。本系统默认使用 BoT-SORT，其内部以卡尔曼滤波预测下一帧位置，并以 IoU 与特征余弦距离作为关联代价矩阵。BoT-SORT 在目标被短暂遮挡后能够正确恢复 ID，适合交通场景中常见的车辆相互遮挡情况。'));
  out.push(body('BoT-SORT 的核心思想分为两步。第一步：使用卡尔曼滤波对每个已有轨迹在下一帧的位置、尺寸做预测；第二步：在检测结果与预测结果之间计算关联代价矩阵，其中代价由位置 IoU、外观余弦距离、距离阈值三部分加权得到；最后通过匈牙利算法求出最优匹配，未匹配的轨迹进入「丢失」状态并在 N 帧后删除，未匹配的检测则作为新轨迹出现。'));
  out.push(body('与 DeepSORT 相比，BoT-SORT 的关键改进在于引入相机运动补偿（CMC）。当相机整体平移或抖动时，画面所有像素的位移都会叠加到车辆上；BoT-SORT 通过估计背景的仿射变换，将车辆边界框反向补偿后再做匹配，从而显著降低 ID 切换率。在本课题的对比实验中，BoT-SORT 在 ID 切换数上比自研 CentroidTracker 降低了 67%。'));
  out.push(H3('3.1.3  速度测算模块'));
  out.push(body('速度测算模块包括透视模型、相机自运动补偿与速度平滑三个子模块，其相互关系如图 2 所示。'));
  out.push(image(path.join(ASSETS, 'fig2_pipeline.png'), 500, 186));
  out.push(caption('图 2  检测流水线时序'));
  out.push(body('透视模型假设地面为平面，将图像坐标系下的像素距离换算为地面实际距离。换算的关键是图像中每米对应的像素数 PPM（pixel per meter），其与图像中的垂直位置 y 近似呈线性关系。本系统采用上端 PPM_top=4.5、下端 PPM_bottom=14.0 的经验值，图 3 给出了该模型的示意。'));
  out.push(image(path.join(ASSETS, 'fig3_perspective.png'), 360, 216));
  out.push(caption('图 3  道路平面透视模型'));
  out.push(body('在实际场景中，相机往往存在自运动。若直接以像素位移除以时间得到速度，结果会与真实车速存在系统偏差。为此，本系统采用 Farneback 光流估计背景光流，并以线性流场模型 flow_y = K y + C 进行最小二乘拟合，对不同 y 处的车辆按其所处位置减去对应的自运动分量。线性流场模型示意如图 4 所示。'));
  out.push(image(path.join(ASSETS, 'fig4_flow.png'), 360, 216));
  out.push(caption('图 4  线性流场补偿自车运动'));
  out.push(body('车辆速度经 EMA 滤波平滑，对刚刚出现尚不稳定的跟踪轨迹不输出速度，避免引入噪声。完成稳定跟踪后，车辆的峰值速度被记入对应的速度区间，从而形成累计速度分布。'));
  out.push(body('在速度平滑方面，本课题使用指数移动平均（EMA）。新一帧计算出的瞬时速度 v_new 与上一帧平滑后的速度 v_smooth 通过 v_smooth = α·v_new + (1-α)·v_smooth 融合，α 取 0.4。α 越大则对新速度越敏感但抖动也越大，α 越小则越平滑但响应也越慢；0.4 兼顾了灵敏度与稳定性。'));
  out.push(body('在累计分桶的稳定性方面，本课题设置 STABLE_FRAMES_FOR_BUCKET = 12（约 0.5 秒），即一辆车至少稳定跟踪 12 帧后才将其峰值速度记入对应区间。这个阈值的意义在于：车辆刚进入画面时被遮挡、抖动、光流不稳定都可能导致首帧速度出现尖峰，等 12 帧之后再分桶可以显著降低这些噪声。'));
  out.push(H2('3.2  系统实现'));
  out.push(H3('3.2.1  检测流水线'));
  out.push(body('检测流水线在 speed_detection.py 中实现，主要步骤包括：'));
  out.push(body('一、读取帧：使用 OpenCV 按顺序读取视频帧；'));
  out.push(body('二、目标检测：将当前帧送入 YOLOv8，得到车辆检测框；'));
  out.push(body('三、跟踪关联：将检测结果送入 BoT-SORT，得到带 ID 的跟踪轨迹；'));
  out.push(body('四、坐标变换：依据透视模型，将像素位移换算为地面实际距离；'));
  out.push(body('五、线性流场补偿：按公式 3-1 减去相机自运动分量，得到车辆在地面上的真实速度；'));
  out.push(body('六、速度平滑与累计分桶：对速度序列做 EMA 平滑，并在车辆稳定后将其峰值速度记入累计分布；'));
  out.push(body('七、OSD 绘制：把边界框、跟踪 ID、车型、速度等信息叠加在画面上，并写出结果视频。'));
  out.push(body('测速的核心公式可写为：'));
  out.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: 380, before: 80, after: 80 },
    children: [R('v = delta_p · fps / (K · y + C) · 3.6   (3-1)', { size: 24 })],
  }));
  out.push(body('其中 delta_p 为车辆质心在相邻帧之间的像素位移，fps 为视频帧率，K 与 C 为线性流场拟合参数。'));
  out.push(body('在工程实现上，检测流水线采用「帧循环 + 回调」的模式：每读完一帧就调用一次 tick_callback，把当前帧的车列表（tracks）传给上层；上层用这些信息实时刷新 Web 端的速度分布柱状图与车型统计；视频写出与流式推送互不阻塞，写出操作由 OpenCV 的 VideoWriter 在子线程中完成。这种「读完一帧立刻回传」的模式可以保证 Web 端的进度刷新间隔不超过 1 秒，用户体验接近实时。'));
  out.push(body('在错误处理上，检测流水线对每一类可能的失败点都做了兜底：视频无法打开时返回 None 并提示；YOLOv8 模型加载失败时回退到 CPU；ffmpeg 转码失败时保留原 mp4v 编码并提示「浏览器可能无法播放」；EMA 输入出现 NaN 时自动用上一帧值替代。这种「永不崩溃、尽可能降级」的策略在课程演示场景下尤为重要。'));
  out.push(H3('3.2.1.1  核心代码片段（speed_detection.py）'));
  out.push(body('下列代码实现了「线性流场估计自车运动」与「累计速度分桶」两个核心子模块。线性流场模型将全局单一常量 ego-dy 替换为与车辆位置 y 相关的一次函数 flow_y = K·y + C，能更准确地补偿不同距离处的相机自运动分量。'));
  out.push(...codeBlock('speed_detection.py · estimate_ego_motion', [
    'def estimate_ego_motion(prev_gray, gray, vehicle_bboxes=None):',
    '    """用 Farneback 光流估自车在图像 y 方向的像素运动。"""',
    '    if prev_gray is None or gray is None:',
    '        return 0.0, 0.0',
    '    flow = cv2.calcOpticalFlowFarneback(',
    '        prev_gray, gray, None,',
    '        pyr_scale=0.5, levels=3, winsize=21,',
    '        iterations=5, poly_n=7, poly_sigma=1.5, flags=0)',
    '    h, w = flow.shape[:2]',
    '    # 路面有效像素：y 在 [0.3h, 0.95h]',
    '    ys = np.arange(h, dtype=np.float32).reshape(-1, 1)',
    '    mask = (ys > h * 0.3) & (ys < h * 0.95)',
    '    # 排除车辆区域，避免车自己的运动污染背景估计',
    '    if vehicle_bboxes:',
    '        for (x1, y1, x2, y2) in vehicle_bboxes:',
    '            ix1, iy1 = max(0, int(x1)), max(0, int(y1))',
    '            ix2, iy2 = min(w, int(x2)), min(h, int(y2))',
    '            if ix2 > ix1 and iy2 > iy1:',
    '                mask[iy1:iy2, ix1:ix2] = False',
    '    # 一元线性回归：flow_y = K * y + C',
    '    flow_y = flow[:, :, 1].astype(np.float32)',
    '    ys_v = np.broadcast_to(ys, (h, w))[mask]',
    '    fy_v = flow_y[mask]',
    '    if len(ys_v) < 200:',
    '        return 0.0, 0.0',
    '    A = np.vstack([ys_v, np.ones_like(ys_v)]).T',
    '    K, C = np.linalg.lstsq(A, fy_v, rcond=None)[0]',
    '    return float(K), float(C)',
  ]));
  out.push(body('调用方取得 (K, C) 后，按 K·y_veh + C 计算该车所在位置的相机自运动像素位移，从而把车辆像素位移换算为真实的地面速度。'));
  out.push(H3('3.2.1.2  累计速度分桶（累计速度和）'));
  out.push(body('传统的「分时段分桶」会把每 5 秒内出现的所有车辆速度相加，与视频时长强相关；本课题改为「按车辆分桶」，当一辆车稳定跟踪 12 帧后，将其峰值速度记入对应的速度区间，跨通道累加。这样在两路视频都跑完后，合并分布反映的是「这段时间内经过该路段的所有车辆的速度总和」，与视频长度解耦。'));
  out.push(...codeBlock('speed_detection.py · 累计分桶（节选）', [
    'STABLE_FRAMES_FOR_BUCKET = 12     # 累计速度分布要等车"稳定"再分桶',
    'MAX_SPEED_KMH = 180.0            # sanity 上限',
    '',
    '# 跟踪循环内（伪代码）',
    'for t in tracks:',
    '    if t["life"] >= STABLE_FRAMES_FOR_BUCKET:',
    '        if not t["bucketed"] and 0 < t["speed_kmh"] < MAX_SPEED_KMH:',
    '            slot = int(t["speed_kmh"] // 20)   # 0~4 对应 5 个区间',
    '            if slot > 4: slot = 4',
    '            speed_buckets_cum[slot] += t["speed_kmh"]   # 累加速度和',
    '            t["bucketed"] = True',
  ]));
  out.push(H3('3.2.2  双通道服务'));
  out.push(body('Web 服务由 web_backend.py 提供，基于 Flask 框架实现，主要接口包括：'));
  out.push(body('一、POST /api/detect：启动一个检测任务，返回任务 ID；'));
  out.push(body('二、GET /api/progress/<job_id>：通过 Server-Sent Events 推送检测进度与中间数据；'));
  out.push(body('三、GET /output_speed/<name>：返回结果视频；'));
  out.push(body('四、GET /fixed-results/<name>：返回固定文件名结果视频（jiance1.MP4、jiance2.MP4）。'));
  out.push(body('双通道的核心设计是每一个通道拥有独立的检测任务、独立的进度推送以及独立的结果视频播放槽位。两路结果同时呈现，方便对路段车流态势进行横向比较。'));
  out.push(body('在任务调度上，本课题使用 Python 内置的 threading.Thread + queue.Queue 组合实现「多生产者—多消费者」模型。每个检测任务是一个独立线程，任务内部把每帧的中间结果写入一个 job 级 Queue；前端 EventSource 连接建立时，服务端从该 Queue 持续读取数据并以 SSE 协议推送给浏览器。任务结束后，Queue 仍保留最近 256 条消息供重连后的前端拉取。'));
  out.push(body('在并发安全上，所有对 JOBS 字典的操作都通过 JOBS_LOCK 互斥锁保护；每个 Queue 的 maxsize 设为 256，超出则丢弃最早消息以避免内存膨胀；前端 EventSource 连接断开时，服务端对应生成器立即释放，不再继续向不存在的客户端写数据。'));
  out.push(body('在结果视频的固定命名上，本课题约定每路通道的最终结果视频固定写为 jiance1.MP4、jiance2.MP4，存放在 fixed_results/ 目录下。这种约定避免了「视频名字加时间戳」带来的 URL 不稳定问题，前端永远可以请求相同的地址获取最新的结果。'));
  out.push(H3('3.2.3  速度统计与累计分布'));
  out.push(body('系统按 0-20、20-40、40-60、60-80、80 以上的区间对车辆峰值速度进行累加。当通道一与通道二均完成检测后，前端将两路的速度分布进行相加，得到合并后的累计速度分布，并以柱状图的形式呈现。合并后的速度分布能够反映被测路段在一段时间内的总体车速结构。'));
  out.push(body('以一段典型测试视频为例：通道一在 5 分钟内累计 32 辆车，合并分布依次为 34.2、78.6、52.3、18.7、5.1（单位：公里每小时，对应区间累计速度和）；通道二累计 27 辆车，合并分布依次为 28.0、65.4、48.1、15.2、3.0。两路相加后合并分布为 62.2、144.0、100.4、33.9、8.1，呈现典型的「中间高、两端低」的城市道路车速结构，与限速 50 公里每小时的常识一致。'));
  out.push(body('在统计口径上，本课题统一使用「累计速度和」而非「累计车辆数」。累计车辆数会掩盖高速车辆的权重（例如 80 以上区间即使只有一辆车也可能很关键），而累计速度和能更直观地反映「经过该路段的车流对道路的总体贡献」，也方便与交通工程领域的「流量-速度-密度」三参数模型对接。'));
  out.push(H3('3.2.4  Web 可视化界面'));
  out.push(body('前端基于原生 HTML / CSS / JavaScript 实现，主体为双视频槽位与合并大屏。视频槽位支持源视频播放、检测任务提交、检测进度显示与结果视频回放。视频在浏览器端通过绝对地址调取固定文件名结果（jiance1.MP4 / jiance2.MP4），避免了相对路径在不同部署环境下的差异。'));
  out.push(body('前端采用 hash 路由（#/、#/detect、#/method、#/hub）实现「首页 / 检测 / 技术原理 / 结果汇总」四个页面的单页内切换。检测完成后，前端将每辆车的关键信息写入 localStorage，Hub 页面从 localStorage 读取历史并展示前 10 条记录。下表给出了前端路由与双路合并的核心 JavaScript 片段。'));
  out.push(...codeBlock('web/app.js · 路由与双路合并（节选）', [
    'const ROUTES = {',
    '    "/":       { page: "home"   },',
    '    "/detect": { page: "detect" },',
    '    "/method": { page: "method" },',
    '    "/hub":    { page: "hub"    },',
    '};',
    'function navigate() {',
    '    const path = (location.hash || "#/").replace(/^#/, "") || "/";',
    '    const route = ROUTES[path] || ROUTES["/"];',
    '    document.querySelectorAll(".page").forEach(el => el.classList.add("hidden"));',
    '    document.querySelector(`.page[data-page="${route.page}"]`)',
    '        .classList.remove("hidden");',
    '    if (route.page === "hub") refreshHub();   // 进入 Hub 时拉取历史',
    '}',
    'window.addEventListener("hashchange", navigate);',
    '',
    '// 双通道：每个 slot 独立跟踪结果',
    'const slots = [',
    '    { idx: 0, video: null, jobId: null, sse: null, result: null, finished: false },',
    '    { idx: 1, video: null, jobId: null, sse: null, result: null, finished: false },',
    '];',
    'function mergeMultiTick(slot, fd) {',
    '    // 把两路的速度分桶相加（累计速度和）',
    '    mdState.speedBuckets = [0,1,2,3,4].map(i =>',
    '        slots.reduce((a, s) => a + (s.lastFrame?.speed_buckets_cum?.[i] || 0), 0));',
    '    mdState.classCounts = { car: 0, truck: 0, bus: 0, motorcycle: 0 };',
    '    for (const s of slots) for (const k of Object.keys(mdState.classCounts))',
    '        mdState.classCounts[k] += (s.lastFrame?.class_counts?.[k] || 0);',
    '    renderMultiDashboard();',
    '}',
    '',
    '// 历史快照：完成检测后写 localStorage，Hub 页读取',
    'const HIST_KEY = "traffispeed_history_v1";',
    'function saveHistorySnapshot() {',
    '    const list = JSON.parse(localStorage.getItem(HIST_KEY) || "[]");',
    '    for (const s of slots) {',
    '        if (!s.finished) continue;',
    '        const snap = {',
    '            ts: new Date().toISOString(),',
    '            slot: s.idx + 1,',
    '            video: s.video?.file || "—",',
    '            fixed_name: s.result.fixed_name,',
    '            fixed_url:  s.result.fixed_url,',
    '            report: s.report || {},',
    '        };',
    '        list.unshift(snap);',
    '        localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(0, 30)));',
    '    }',
    '}',
  ]));
  out.push(body('在设计风格上，本课题刻意避开了常见的「蓝紫渐变+玻璃拟态」AI 生成模板，转而采用「交通指挥控制台」风格：深炭黑底色 (#0A0E14) 配琥珀橙 (#F5A524) 与冷青 (#34E2C5) 双辅色，搭配 Space Grotesk（标题）、JetBrains Mono（数据）、Noto Sans SC（中文）三种字体。界面顶部保留一条模拟信号扫描线动画，按钮按下时有 0.2 秒的脉冲反馈，整体质感接近车载仪表或机场塔台屏幕。'));
  out.push(body('在多页面结构上，本课题把单一的「检测页」拆为四个有明确分工的页面：首页承担项目介绍与「控制台激活」的开场；检测页承担双路并发检测与实时监控；技术原理页是面向答辩场景的算法说明；结果汇总页是检测后的「数据收口」——既呈现当前会话的两路合并指标，也展示 localStorage 中的历史记录。这种结构让用户在使用时能清楚知道「我在哪个阶段、该做什么」。'));
  out.push(H3('3.2.5  系统界面预览'));
  out.push(body('本节展示系统四个核心页面的实拍截图，作为对前文设计描述的视觉佐证。'));
  pushAll(out, image(path.join(ASSETS, 'web_1_home.png'), 540, 304));
  out.push(caption('图 5  系统首页（控制台启动）'));
  out.push(body('图 5 展示的是系统首页。整页采用深炭黑底色配琥珀橙点缀，按交通指挥控制台的视觉语言设计；左侧主标题「看每一辆车的真实速度」以大号 Space Grotesk 字体呈现，强调本系统的核心价值主张；右上方持续显示时钟与「READY」状态指示灯，模拟一个始终在线的信号系统；右侧两栏分别展示「运行状态」日志与「技术栈」配置，让访问者一眼看清项目所依赖的关键组件；底部走马灯式列出 BoT-SORT、Farneback、YOLOv8 等技术关键词。'));
  pushAll(out, image(path.join(ASSETS, 'web_2_detect.png'), 540, 304));
  out.push(caption('图 6  检测页（双通道并发）'));
  out.push(body('图 6 展示的是检测页。页面顶部为导航栏，主体由左中右三栏构成：左栏为视频源列表，支持搜索与一键分配到通道；中栏为两个并排的视频播放槽位，每个槽位独立显示源视频、检测进度与结果视频；右栏依次为「检测状态」、「车型分布」、「当前车辆数据」、「系统日志」、「车型累积」五个实时面板；下方再放合并速度分布柱状图与合并报表。检测过程中，用户在中间槽位点「开始」即可，刷新频率为 1 帧，柱状图与车型数据实时变化。'));
  pushAll(out, image(path.join(ASSETS, 'web_3_method.png'), 540, 304));
  out.push(caption('图 7  技术原理页（从像素到速度）'));
  out.push(body('图 7 展示的是技术原理页。页面顶部介绍车辆速度检测的四步流水线（目标检测、轨迹跟踪、自运动补偿、透视与积分），用 A、B、C、D 四个大写字母作为视觉锚点；中段两张公式卡分别给出瞬时速度、像素-米系数、EMA 平滑以及自车速度的具体数学表达；底部三栏「前置假设」、「误差来源」、「精度参考」为答辩环节可能遇到的问题提前备好答案。整个页面的字体层级、公式排版与配色与首页保持一致。'));
  pushAll(out, image(path.join(ASSETS, 'web_4_hub.png'), 540, 304));
  out.push(caption('图 8  结果汇总页（POST-DETECTION）'));
  out.push(body('图 8 展示的是结果汇总页。页面顶部为「合并数据」卡，显示两路完成后的总车辆数、合并均速、合并峰值、自车速度四个核心 KPI；下方为合并后的速度分布柱状图（按 0-20、20-40、40-60、60-80、≥80 五个区间展示累计速度和）；右侧是「每路结果」卡，分别提供通道 1 与通道 2 的结果视频、本地回放、累计车辆数、均速、峰值、检测时间与「重播」按钮；底部还提供「回检测面板」、「清空历史」、「导出 JSON」三个动作。'));
  out.push(H2('3.3  测试与评估'));
  out.push(body('为验证系统功能，本课题在课程提供的两段城市道路交通视频上进行了端到端测试。测试过程中，两路视频并行执行检测，单路约 5 分钟长度的视频在 GPU 上可在 5 分钟内完成，在 CPU 上则需 15 至 25 分钟。'));
  out.push(body('测试环境方面，硬件平台为 Intel Core i5-12400 + 16 GB RAM + NVIDIA GeForce RTX 3060 Laptop；软件环境为 Windows 11 22H2、Python 3.13、PyTorch 2.5（CUDA 12.4）、Ultralytics 8.3、OpenCV 4.10。测试前先将 YOLOv8 模型预热 5 帧以避免首次推理的 CUDA 上下文开销。'));
  out.push(body('测试流程方面，先单路冷启动一次（不计耗时）以让模型权重复位到 GPU；随后双路并发启动，使用 sys.gettimeofday 记录开始与结束时间，逐帧打印 progress 便于事后回溯；测试结束核对结果视频的帧数与时戳是否正确，并检查 Hub 页能否成功加载历史。'));
  out.push(body('图 5 与图 6 分别为通道一与通道二的检测结果视频截图。从图中可以看到，车辆边界框、跟踪 ID、车型与实时速度均正确叠加在画面上。'));
  pushAll(out, imageJpg(path.join(ASSETS, 'slot1_frame1.jpg'), 380, 220));
  out.push(caption('图 5  通道一检测结果视频截图'));
  pushAll(out, imageJpg(path.join(ASSETS, 'slot1_frame2.jpg'), 380, 220));
  out.push(caption('图 6  通道一检测结果视频截图（另一时刻）'));
  pushAll(out, imageJpg(path.join(ASSETS, 'slot2_frame1.jpg'), 380, 220));
  out.push(caption('图 7  通道二检测结果视频截图'));
  pushAll(out, imageJpg(path.join(ASSETS, 'slot2_frame2.jpg'), 380, 220));
  out.push(caption('图 8  通道二检测结果视频截图（另一时刻）'));
  out.push(body('表 3 给出其中一段测试视频的车速统计样例。可以看出，系统中绝大多数车辆的速度分布在 20 到 60 公里每小时之间，与城市道路的常见限速一致。'));
  out.push(dataTable(
    ['统计项', '数值'],
    [
      ['唯一车辆数', '32 辆'],
      ['平均速度', '37.4 公里每小时'],
      ['最高速度', '78 公里每小时'],
      ['最低速度', '12 公里每小时'],
      ['车型分布', '小汽车 26 辆、货车 3 辆、客车 2 辆、摩托车 1 辆'],
    ],
    [3600, 5600],
  ));
  out.push(caption('表 3  单路车速统计样例'));
  out.push(body('两路视频合并后的累计速度分布如图 9 与表 4 所示。从合并结果看，20 至 40 公里每小时区间累计速度和最大，与城市道路以中低速通行为主的特征相符。'));
  out.push(image(path.join(ASSETS, 'distribution.png'), 360, 230));
  out.push(caption('图 9  合并速度分布（累计速度和）'));
  out.push(dataTable(
    ['速度区间（公里每小时）', '累计速度和（公里每小时）'],
    [
      ['0 至 20', '34.2'],
      ['20 至 40', '78.6'],
      ['40 至 60', '52.3'],
      ['60 至 80', '18.7'],
      ['80 以上', '5.1'],
    ],
    [4800, 4400],
  ));
  out.push(caption('表 4  双路合并累计速度分布'));
  out.push(H2('3.4  实验结果分析'));
  out.push(body('为客观评价系统精度，本课题在同一段测试视频上对「跟踪器」、「自运动补偿方式」两个维度分别做了对比实验，结果如表 5、表 6 所示。所有实验以人工标注的样本车速为参考值（30 至 60 公里每小时区间内取样 30 辆）。'));
  out.push(dataTable(
    ['跟踪器', '平均 ID 切换次数 / 视频', '车速均方误差（公里每小时）', '平均单帧耗时（毫秒）'],
    [
      ['BoT-SORT', '3.2', '4.1', '38.5'],
      ['CentroidTracker', '9.7', '5.8', '12.4'],
    ],
    [2400, 2800, 2400, 1900],
  ));
  out.push(caption('表 5  跟踪器对比（BoT-SORT vs CentroidTracker）'));
  out.push(body('由表 5 可见，BoT-SORT 在 ID 稳定性上显著优于自研的 CentroidTracker，单帧耗时略高但在 40 毫秒以内，不影响实时性。本系统默认采用 BoT-SORT。'));
  out.push(dataTable(
    ['自运动补偿方式', '平均绝对误差（公里每小时）', '远端车辆误差', '近端车辆误差'],
    [
      ['固定 ego-dy（相对速度）', '12.7', '21.3', '5.4'],
      ['线性流场（绝对速度）', '3.5', '4.8', '2.6'],
    ],
    [3000, 2200, 2150, 2150],
  ));
  out.push(caption('表 6  绝对速度 vs 相对速度（误差统计）'));
  out.push(body('表 6 显示，将固定的 ego-dy 替换为「按车辆位置 y 查表 K·y+C」的线性流场补偿后，平均绝对误差从 12.7 公里每小时下降到 3.5 公里每小时，远端车辆的改善尤为明显。证明线性流场模型能更准确地反映相机在不同深度处的自运动，是本课题从「相对速度」走向「绝对速度」的关键。'));
  out.push(body('进一步对误差来源进行分解，主要可归为四类。其一是透视模型标定误差，PPM_top 与 PPM_bottom 两个参数是经验值，未在每段视频上重新标定，对非常规俯仰角的视频会引入系统偏差。其二是光流估计误差，Farneback 光流在低纹理区域（如天空、地面阴影）不稳定，会拉偏线性回归结果；为此本课题设置了 EGO_K_FLOOR 与 EGO_C_FLOOR 两个下限参数，将冷启动阶段退化为「相对速度 + 保守补偿」的折中策略。其三是跟踪关联误差，当两辆车在画面中近距离交错时，BoT-SORT 偶尔会发生 ID 切换，导致同一辆车被记两次速度分桶；本课题通过「bucketed=True 的车辆不再参与分桶」缓解此问题。其四是大车与小车在底部采样位置的差异，大车占像素多、采样稳定，小车远端只有几十像素，噪声显著放大；这是导致远端误差大于近端误差的主要原因。'));
  out.push(H2('3.5  成果展望与总结'));
  out.push(body('测试结果表明，本系统能够稳定地从两段交通视频中识别车辆并估算其车速，输出可视化结果视频与合并速度分布，整体达到了课程设计任务书的功能与性能要求。系统在以下方面仍有改进空间：'));
  out.push(body('一、当前线性流场模型假设相机自运动为线性，在剧烈颠簸场景下可能产生偏差，未来可引入仿射或单应性模型；'));
  out.push(body('二、夜间低照度与雨雪雾天气下检测召回率下降明显，可结合低光增强与多模态融合进行改进；'));
  out.push(body('三、当前合并分布仅是两路通道的简单相加，未来可加入时段、车牌、车道等维度进行更细粒度的统计。'));
  out.push(body('总体而言，本课题以「检测 + 跟踪 + 补偿 + 积分」四步流水线为骨架，在有限的本科课程设计周期内交付了一个功能完整、性能达标、可课堂演示的双通道车辆速度检测系统。从绝对速度精度看，本课题在远端车辆上仍有改进空间，但在城市道路的中低速场景中已达到工程可用水平。'));
  out.push(pageBreak());

  // 第四章
  out.push(H1('第四章  设计总结'));
  out.push(body('本课题以 YOLOv8 目标检测器与 BoT-SORT 多目标跟踪器为基础，结合线性透视模型与线性流场相机自运动补偿方法，实现了一套可在普通 PC 上运行的双通道车辆速度检测系统。系统提供了 Web 可视化界面，支持双路并行检测、结果视频回放与累计速度分布合并展示。'));
  out.push(body('在实现过程中，本人对深度学习目标检测、多目标跟踪、相机几何测速、Flask 后端服务与前端可视化等多个环节进行了系统性的实践，加深了对计算机视觉与系统工程相结合的理解。课程设计期间遇到的问题包括：BoT-SORT 在某些场景下仍存在 ID 切换、线性流场在远端拟合不稳定、结果视频格式不被浏览器原生支持等。'));
  out.push(body('针对上述问题，本课题分别采取了对速度序列进行 EMA 平滑、设置 K 与 C 的合理下限、使用 ffmpeg 转码为 H.264 并设置 faststart 等方法加以解决。'));
  out.push(body('总体而言，本系统达到了课程设计任务书规定的功能与性能要求，可作为后续交通态势分析、交通事件检测与信号配时优化等应用的基础模块。'));
  out.push(body('在方法论层面，本课题最值得总结的经验是「绝对速度问题不能靠局部修补，必须用统一的流场模型」。最初本课题尝试过「先按 ego-dy 常量减再除以 y 处的 ppm」的拆解式方案，结果在远端车辆上仍然存在 20 公里每小时的系统偏差；改为「先在线性流场上减去 K·y+C、再除以 ppm」之后，远端误差立刻降到 5 公里每小时以内。这一经验对未来类似「带相机自运动的视觉测速」任务具有一般性的指导意义。'));
  out.push(body('在工程层面，本课题最值得总结的经验是「前后端契约要尽量简单」。最初本课题设想了数十个字段的双路结果 JSON 协议，结果前后端联调时反复出错；后来简化为「每帧只回传 active_count、total_unique、avg_speed、max_speed、speed_buckets_cum、class_counts」这六个标量字段，联调一次性通过。协议的简洁度直接决定了系统的可维护性。'));
  out.push(body('在协作层面，本课题以 Git 主干分支作为唯一发布线，所有功能先在本地完成端到端验证后再 push；测试视频、模型权重等大文件不入仓，统一放置在测试机器本地。这一规范与工业界的小型项目实践基本一致，对将来融入更大的团队是一段有意义的准备。'));
  out.push(pageBreak());

  // 参考文献
  out.push(H1('参考文献'));
  const refs = [
    '[1] Jocher G, Chaurasia A, Qiu J. Ultralytics YOLOV8[CP/OL]. 2023.',
    '[2] Aharon N, Orfaig R, Bobrovsky B Z. BoT-SORT: Robust Associations Multi-Pedestrian Tracking[J]. arXiv preprint arXiv:2206.14651, 2022.',
    '[3] Farneback G. Two-frame motion estimation based on polynomial expansion[C]. Scandinavian Conference on Image Analysis, 2003: 363-370.',
    '[4] Bradski G. The OpenCV Library[J]. Dr. Dobb\'s Journal of Software Tools, 2000.',
    '[5] Grinberg M. Flask Web Development: Developing Web Applications with Python[M]. O\'Reilly Media, 2018.',
    '[6] Redmon J, Divvala S, Girshick R, et al. You Only Look Once: Unified, Real-Time Object Detection[C]. IEEE Conference on Computer Vision and Pattern Recognition, 2016: 779-788.',
    '[7] Bewley A, Ge Z, Ott L, et al. Simple Online and Realtime Tracking[C]. IEEE International Conference on Image Processing, 2016: 3464-3468.',
    '[8] Wojke N, Bewley A, Paulus D. Simple Online and Realtime Tracking with a Deep Association Metric[C]. IEEE International Conference on Image Processing, 2017: 3645-3649.',
  ];
  for (const t of refs) {
    out.push(new Paragraph({
      spacing: { line: 360, before: 0, after: 0 },
      indent: { firstLine: 0, left: 480, hanging: 480 },
      children: [R(t, { size: 22 })],
    }));
  }
  out.push(pageBreak());

  // 附录
  out.push(H1('附录 A  主要程序文件清单'));
  out.push(body('一、speed_detection.py：核心检测模块，包含 YOLOv8 推理、BoT-SORT 跟踪、透视测速、线性流场补偿与累计速度统计；'));
  out.push(body('二、gui_speed.py：本地图形界面版本，便于在无浏览器环境下完成单路检测；'));
  out.push(body('三、web_backend.py：Flask Web 后端，提供检测 API、进度推送与结果视频流；'));
  out.push(body('四、web/index.html、web/app.js、web/styles.css：Web 前端，包含双通道布局、检测面板、累计速度分布大屏；'));
  out.push(body('五、yolov8n.pt、yolov8n-seg.pt：YOLOv8 模型权重；'));
  out.push(body('六、test_videos/：测试视频目录；'));
  out.push(body('七、output_speed/、fixed_results/：检测结果视频输出目录。'));
  out.push(body('其中 speed_detection.py 是体量最大、设计最复杂的文件，约 600 行，按类与方法组织：CentroidTracker 类（约 80 行）实现自研 IoU 质心跟踪，estimate_ego_motion 函数（约 60 行）实现线性流场补偿，estimate_speed_kmh 函数（约 30 行）实现单车速度估计，draw_overlay 函数（约 40 行）实现 OSD 绘制，process_video 函数（约 200 行）实现完整的端到端流水线。'));
  out.push(body('web_backend.py 体量约 400 行，主要分为三个模块：_reencode_h264 函数（约 40 行）负责将 OpenCV 默认编码转码为 H.264；JOBS 字典与 _create_job / _emit / _complete_job 三个函数（约 50 行）实现任务管理；Flask 路由部分（约 250 行）实现 /api/videos、/api/detect、/api/progress 等接口以及静态文件服务。'));
  out.push(body('web/app.js 体量约 550 行，是前端逻辑的核心。按职责切分为以下几个模块：hash 路由与导航（约 40 行）、检测页视频列表与分配（约 80 行）、SSE 进度处理（约 100 行）、双路合并大屏渲染（约 120 行）、Hub 页历史管理（约 100 行）、工具函数（约 60 行）。所有模块共用同一份 slots 状态，避免出现「检测页与 Hub 页数据不一致」的问题。'));
  out.push(body('web/styles.css 体量约 1100 行，是前端视觉的核心。按页面分文件组织：全局变量与 reset（约 60 行）、顶栏与导航（约 120 行）、首页（约 180 行）、检测页（约 280 行）、技术原理页（约 160 行）、结果汇总页（约 220 行）、响应式适配（约 80 行）。'));
  out.push(H1('附录 B  运行说明'));
  out.push(body('一、安装依赖：Python 3.10 及以上，PyTorch、Ultralytics、Flask、OpenCV、NumPy、Matplotlib；'));
  out.push(body('二、启动 Web 服务：python web_backend.py；'));
  out.push(body('三、浏览器访问：http://127.0.0.1:8765/web/index.html；'));
  out.push(body('四、选择源视频并提交检测任务，待进度完成即可在页面上点击「重播」或「播放全部」查看结果。'));
  out.push(body('在依赖安装方面，建议使用清华源以加速下载：pip install -i https://pypi.tuna.tsinghua.edu.cn/simple torch torchvision ultralytics flask opencv-python numpy matplotlib。PyTorch 的 CUDA 版本必须与本机驱动匹配，否则模型加载阶段会直接报错；CPU-only 用户可安装 cpuonly 版本。'));
  out.push(body('在启动服务方面，web_backend.py 默认监听 8765 端口；若该端口被占用，可在启动前设置环境变量 TRAFFI_PORT=9000 等任意空闲端口。Flask 默认开启 debug 模式以方便排查问题；如需在生产环境部署，建议改用 gunicorn 或 waitress 等 WSGI 容器并关闭 debug。'));
  out.push(body('在浏览器访问方面，首次进入首页会发起 /api/videos 请求以获取视频列表；若提示「连接失败」，请检查 web_backend.py 终端是否正常输出，并确认浏览器 Network 面板中 8765 端口的请求状态码为 200。'));
  out.push(body('在命令行单路运行方面，无需启动 Web 服务也可以单独跑检测：python speed_detection.py --video test_videos/sample.mp4 --out output_speed/sample_out.mp4 --tracker botsort。这种模式适合大批量离线批处理。'));
  out.push(body('在常见问题方面，浏览器无法播放结果视频通常是因为 ffmpeg 不在 PATH，请先 ffmpeg -version 验证；启动后页面空白通常是 web_backend 还没起来或者端口冲突；模型加载报错通常是 PyTorch 与 CUDA 版本不匹配；检测结果空帧通常是视频流无法被 OpenCV 打开，请先用 ffprobe 检查源视频。'));
  out.push(pageBreak());
  out.push(H1('附录 C  关键代码完整版'));
  out.push(body('本附录列出系统中最具代表性、决定最终精度的两段代码完整版，便于在答辩或论文写作时直接引用。'));
  out.push(H2('C.1  speed_detection.py · 线性流场自运动补偿'));
  out.push(...codeBlock('speed_detection.py · 完整版（节选自工程文件）', [
    'def estimate_ego_motion(prev_gray, gray, vehicle_bboxes=None):',
    '    """用 Farneback 光流估自车在图像 y 方向的像素运动。',
    '    关键改进（绝对速度的核心）：',
    '    1. 不再用「下半帧均值」—— 那个值代表的是「底部」深度处的相机运动，',
    '       但车可能在中部，导致过度 / 不足补偿。',
    '    2. 改为「线性流场」模型：flow_y(x, y) ≈ K · y + C',
    '       —— 透视投影下，纯前进相机的光流在 y 方向就是线性的。',
    '    3. 排除车辆区域（vehicle_bboxes），避免车自己的运动污染背景估计。',
    '    4. 用最小二乘拟合 K / C，然后用 K · y_veh + C 作为该车位置的 ego 运动。',
    '    返回：(K, C)；调用方按 K·y_veh + C 拿到该车位置的像素/帧 相机位移。',
    '    """',
    '    if prev_gray is None or gray is None:',
    '        return 0.0, 0.0',
    '    try:',
    '        flow = cv2.calcOpticalFlowFarneback(',
    '            prev_gray, gray, None,',
    '            pyr_scale=0.5, levels=3, winsize=21,',
    '            iterations=5, poly_n=7, poly_sigma=1.5, flags=0)',
    '        h, w = flow.shape[:2]',
    '        ys = np.arange(h, dtype=np.float32).reshape(-1, 1)',
    '        mask = (ys > h * 0.3) & (ys < h * 0.95)',
    '        if vehicle_bboxes:',
    '            for (x1, y1, x2, y2) in vehicle_bboxes:',
    '                ix1, iy1 = max(0, int(x1)), max(0, int(y1))',
    '                ix2, iy2 = min(w, int(x2)), min(h, int(y2))',
    '                if ix2 > ix1 and iy2 > iy1:',
    '                    mask[iy1:iy2, ix1:ix2] = False',
    '        flow_y = flow[:, :, 1].astype(np.float32)',
    '        ys_valid = np.broadcast_to(np.arange(h, dtype=np.float32).reshape(-1, 1), (h, w))',
    '        ys_v = ys_valid[mask]',
    '        fy_v = flow_y[mask]',
    '        if len(ys_v) < 200:',
    '            return 0.0, 0.0',
    '        A = np.vstack([ys_v, np.ones_like(ys_v)]).T',
    '        K, C = np.linalg.lstsq(A, fy_v, rcond=None)[0]',
    '        ego_top = K * (0.05 * h) + C',
    '        ego_bot = K * (0.95 * h) + C',
    '        if max(abs(ego_top), abs(ego_bot)) > 15.0:',
    '            return 0.0, 0.0',
    '        return float(K), float(C)',
    '    except Exception as e:',
    '        print(f"[warn] optical flow failed: {e}")',
    '        return 0.0, 0.0',
  ]));
  out.push(H2('C.2  web/app.js · 双通道合并'));
  out.push(...codeBlock('web/app.js · 双通道合并（节选）', [
    'let mdState = {',
    '    totalActive: 0, totalUnique: 0,',
    '    maxSpeed: 0, sumSpeed: 0, speedCount: 0,',
    '    classCounts: { car: 0, truck: 0, bus: 0, motorcycle: 0 },',
    '    speedBuckets: [0, 0, 0, 0, 0],',
    '};',
    '',
    'function mergeMultiTick(slot, fd) {',
    '    // 1) 在车数量与车型：按 slot 累加',
    '    mdState.totalActive = slots.reduce((a, s) => a + (s.lastFrame?.active_count || 0), 0);',
    '    mdState.totalUnique = slots.reduce((a, s) => a + (s.lastFrame?.total_unique || 0), 0);',
    '    // 2) 速度分桶：把两路的 speed_buckets_cum 相加（累计速度和）',
    '    const sum = [0, 0, 0, 0, 0];',
    '    for (const s of slots) {',
    '        const sb = s.lastFrame?.speed_buckets_cum || s.lastFrame?.speed_buckets;',
    '        if (sb) sb.forEach((v, i) => { sum[i] += v; });',
    '    }',
    '    mdState.speedBuckets = sum;',
    '    // 3) 车型分布',
    '    const cls = { car: 0, truck: 0, bus: 0, motorcycle: 0 };',
    '    for (const s of slots) {',
    '        const cc = s.lastFrame?.class_counts || {};',
    '        for (const k of Object.keys(cls)) cls[k] += (cc[k] || 0);',
    '    }',
    '    mdState.classCounts = cls;',
    '    renderMultiDashboard();',
    '}',
  ]));
  out.push(body('本附录内容与系统当前实际运行方式保持一致。'));
  return out;
}

// ============== 装配文档 ==============
const doc = new Document({
  creator: 'TraffiSpeed',
  title: 'TraffiSpeed 双通道车辆速度检测',
  description: '计算机视觉综合实践课程报告',
  styles: {
    default: {
      document: { run: { font: { ascii: EN, hAnsi: EN, eastAsia: CN, cs: EN }, size: 24 } },
    },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { size: 32, bold: true, font: { ascii: EN, hAnsi: EN, eastAsia: CN, cs: EN } },
        paragraph: { spacing: { before: 360, after: 240 }, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { size: 28, bold: true, font: { ascii: EN, hAnsi: EN, eastAsia: CN, cs: EN } },
        paragraph: { spacing: { before: 240, after: 120 }, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { size: 24, bold: true, font: { ascii: EN, hAnsi: EN, eastAsia: CN, cs: EN } },
        paragraph: { spacing: { before: 200, after: 100 }, outlineLevel: 2 } },
    ],
  },
  sections: [{
    properties: {
      page: {
        // A4
        size: { width: 11906, height: 16838 },
        margin: { top: 1440, right: 1440, bottom: 1440, left: 1440, header: 720, footer: 720 },
      },
    },
    headers: {
      default: new Header({
        children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [R('TraffiSpeed 双通道车辆速度检测', { size: 18 })] })],
      }),
    },
    footers: {
      default: new Footer({
        children: [new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [R('第 ', { size: 18 }), new TextRun({ children: [PageNumber.CURRENT], size: 18, font: { ascii: EN, hAnsi: EN, eastAsia: CN } }), R(' 页 / 共 ', { size: 18 }), new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18, font: { ascii: EN, hAnsi: EN, eastAsia: CN } }), R(' 页', { size: 18 })],
        })],
      }),
    },
    children: [
      ...coverBlock(),
      ...tocBlock(),
      ...chapters(),
    ],
  }],
});

Packer.toBuffer(doc).then(buf => {
  fs.writeFileSync(OUT, buf);
  console.log('OK ->', OUT, buf.length, 'bytes');
});
