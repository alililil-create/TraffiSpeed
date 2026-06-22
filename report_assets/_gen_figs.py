"""生成示意图：图1 架构、图2 流水线、图3 透视、图4 流场。"""
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as patches
import numpy as np
import os

plt.rcParams['font.sans-serif'] = ['SimHei']
plt.rcParams['axes.unicode_minus'] = False

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)))
os.makedirs(OUT, exist_ok=True)

# ============== 图1 系统整体架构 ==============
fig, ax = plt.subplots(figsize=(7, 4.0), dpi=160)
ax.set_xlim(0, 10); ax.set_ylim(0, 6); ax.axis('off')
ax.set_title('图1  TraffiSpeed 系统整体架构', fontsize=11)
boxes = [
    (0.3, 4.2, 2.0, 1.0, '源视频 A'),
    (0.3, 2.8, 2.0, 1.0, '源视频 B'),
    (3.5, 4.5, 2.4, 1.2, 'YOLOv8 检测器\nBoT-SORT 跟踪器'),
    (3.5, 2.3, 2.4, 1.2, '速度测算\n（透视 + 流场补偿）'),
    (3.5, 0.6, 2.4, 1.2, '速度统计\n累计分布'),
    (6.7, 4.5, 2.8, 1.2, 'Web 通道一'),
    (6.7, 2.7, 2.8, 1.2, 'Web 通道二'),
    (6.7, 0.9, 2.8, 1.2, '合并大屏'),
]
for (x, y, w, h, t) in boxes:
    ax.add_patch(patches.FancyBboxPatch((x, y), w, h, boxstyle='round,pad=0.05',
                                        facecolor='#dbe8f6', edgecolor='#3a78c0'))
    ax.text(x + w / 2, y + h / 2, t, ha='center', va='center', fontsize=9)
for sx, sy, ex, ey in [(2.3, 4.7, 3.5, 5.0), (2.3, 3.3, 3.5, 2.9),
                       (5.9, 5.0, 6.7, 5.0), (5.9, 2.9, 6.7, 3.3),
                       (5.9, 1.1, 6.7, 1.4)]:
    ax.annotate('', xy=(ex, ey), xytext=(sx, sy),
                arrowprops=dict(arrowstyle='->', color='#1c3f6b', lw=1.2))
fig.tight_layout(); fig.savefig(os.path.join(OUT, 'fig1_arch.png'), dpi=160); plt.close()

# ============== 图2 流水线 ==============
fig, ax = plt.subplots(figsize=(7, 2.6), dpi=160)
ax.set_xlim(0, 10); ax.set_ylim(0, 3.2); ax.axis('off')
ax.set_title('图2  检测流水线时序', fontsize=11)
steps = ['读取帧', 'YOLOv8\n目标检测', 'BoT-SORT\n跟踪关联',
         '坐标变换\n像素转地面', '线性流场\n补偿自车', '速度平滑\n累计分桶',
         'OSD 绘制\n写帧']
x = 0.3
for i, t in enumerate(steps):
    w = 1.25
    y = 0.9
    ax.add_patch(patches.FancyBboxPatch((x, y), w, 0.9, boxstyle='round,pad=0.04',
                                        facecolor='#e9eef7', edgecolor='#3a78c0'))
    ax.text(x + w / 2, y + 0.45, t, ha='center', va='center', fontsize=8)
    if x > 0.3:
        ax.annotate('', xy=(x, 1.35), xytext=(x - 0.1, 1.35),
                    arrowprops=dict(arrowstyle='->', color='#1c3f6b', lw=1.1))
    x += w + 0.1
fig.tight_layout(); fig.savefig(os.path.join(OUT, 'fig2_pipeline.png'), dpi=160); plt.close()

# ============== 图3 透视模型 ==============
fig, ax = plt.subplots(figsize=(5, 3.0), dpi=160)
ax.set_xlim(-0.5, 10.5); ax.set_ylim(-0.5, 5.5); ax.axis('off')
ax.set_title('图3  道路平面透视模型', fontsize=11)
ax.add_patch(patches.Polygon([(1, 4.5), (9, 4.5), (8, 0.2), (2, 0.2)],
                             facecolor='#cfd9e7', edgecolor='#3a78c0'))
for y in np.linspace(0.2, 4.5, 9):
    width = 8.0 if y < 2.35 else 8.0 - 0.4 * (y - 2.35) * 6
    x0 = 5 - width / 2; x1 = 5 + width / 2
    ax.plot([x0, x1], [y, y], color='#7a8db0', lw=0.5)
ax.add_patch(patches.Rectangle((4.2, 0.6), 1.6, 0.5, facecolor='#ff8b3d', edgecolor='black'))
ax.text(5, 0.85, '车', ha='center', va='center', fontsize=8)
ax.annotate('远端 PPM_top ≈ 4.5', xy=(8.6, 3.6), fontsize=8, color='#1c3f6b')
ax.annotate('近端 PPM_bottom ≈ 14.0', xy=(8.6, 0.6), fontsize=8, color='#1c3f6b')
ax.annotate('', xy=(5, 0.4), xytext=(5, 0.1), arrowprops=dict(arrowstyle='<->', color='red'))
ax.text(5.2, 0.25, 'delta p', color='red', fontsize=9)
fig.tight_layout(); fig.savefig(os.path.join(OUT, 'fig3_perspective.png'), dpi=160); plt.close()

# ============== 图4 流场补偿 ==============
fig, ax = plt.subplots(figsize=(5, 3.0), dpi=160)
ax.set_xlim(0, 10); ax.set_ylim(0, 6); ax.axis('off')
ax.set_title('图4  线性流场补偿自车运动', fontsize=11)
ax.add_patch(patches.Rectangle((1, 1), 8, 4, fill=False, edgecolor='black'))
ys = np.linspace(1.2, 4.8, 11)
for y in ys:
    f = 0.05 * y + 0.4
    ax.annotate('', xy=(9, y + f), xytext=(1, y),
                arrowprops=dict(arrowstyle='->', color='#3a78c0', lw=0.6))
ax.plot([1, 9], [1, 5.8], 'r--', lw=1.2)
ax.text(8.4, 5.6, 'flow_y = K y + C', color='red', fontsize=9)
ax.text(0.7, 1, '顶', fontsize=8); ax.text(0.7, 5, '底', fontsize=8)
ax.set_xlabel('x (像素)'); ax.set_ylabel('y (像素)')
fig.tight_layout(); fig.savefig(os.path.join(OUT, 'fig4_flow.png'), dpi=160); plt.close()

print('OK 4 figures generated')
for f in sorted(os.listdir(OUT)):
    if f.startswith('fig'):
        print(' ', f, os.path.getsize(os.path.join(OUT, f)))
