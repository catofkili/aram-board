"""把 client/ 打成 client.zip。改了 client/ 里的东西就跑一次：python3 tools/pack.py"""
import zipfile
from pathlib import Path
root = Path(__file__).parent.parent
# 用 zipfile 不用 mac 自带的压缩：后者不标 UTF-8，中文文件名到 Windows 上是乱码
with zipfile.ZipFile(root / 'client.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for f in sorted((root / 'client').iterdir()):
        if f.suffix in ('.ps1', '.cmd', '.txt'): z.writestr(zipfile.ZipInfo('海克斯备用工具/' + f.name, (2026, 1, 1, 0, 0, 0)), f.read_bytes(), zipfile.ZIP_DEFLATED)
