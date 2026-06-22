"""下载 anthropics/skills 仓库的 frontend-design skill 并装到 TRAE 全局。"""
import os, shutil, zipfile, urllib.request, json

ZIP = os.path.join(os.environ['TEMP'], 'anthropic-skills.zip')
EXTRACT = os.path.join(os.environ['TEMP'], 'anthropic-skills-extract')
DST = r'C:\Users\Administrator\.trae-cn\builtin\global\skills'

# 1. 解压（复用已下载的）
if not os.path.exists(EXTRACT):
    print('下载 anthropics/skills ...')
    if not os.path.exists(ZIP):
        urllib.request.urlretrieve(
            'https://codeload.github.com/anthropics/skills/zip/refs/heads/main',
            ZIP,
        )
    with zipfile.ZipFile(ZIP) as z:
        z.extractall(EXTRACT)

# 2. 找 frontend-design 子目录
print('=== 搜索 frontend-design 子目录 ===')
candidates = []
for root, dirs, files in os.walk(EXTRACT):
    for d in dirs:
        if d == 'frontend-design':
            candidates.append(os.path.join(root, d))
for c in candidates:
    files = os.listdir(c) if os.path.isdir(c) else []
    print(' ', c, '->', files[:6])

# 3. 选 candidates 中的第一个（最新的 anthropics/skills 仓库结构）
if not candidates:
    print('FAIL: 没找到 frontend-design 子目录')
    raise SystemExit(1)
src = candidates[0]
dst = os.path.join(DST, 'frontend-design')
if os.path.exists(dst):
    shutil.rmtree(dst)
shutil.copytree(src, dst)
print()
print('=== 已装到全局 ===')
print(' 源:', src)
print(' 目标:', dst)
print(' 文件:', sorted(os.listdir(dst)))
