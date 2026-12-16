"""Build ver3.2.5 archives from staged Git blobs and two compiled files.

Stage the reviewed source, run build.ps1, then run
python -B -X utf8 tools/release.py --stage
"""
import argparse
import hashlib
import io
import os
from pathlib import Path
import re
import subprocess
import tempfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
APP = '棘刺是一直在C的'
VERSION = '3.2.5'
EXE = APP + '.exe'
ICON = 'assets/thorns.ico'
DLLS = {'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll',
        'WebView2Loader.dll'}
DOCS = {'使用说明.md', '注意事项.md', '致谢.md', '来源与验证.md', 'README.md'}
REQUIRED = DLLS | DOCS | {
    '.gitattributes', 'build.ps1', 'tools/release.py', 'src/Thorns.cs',
    'src/Gallery.cs', 'src/WindowCapture.cs', 'src/Sharing.cs',
    'docs/images/thorns-original.png', 'assets/thorns.png',
    'web/index.html', 'web/author.json', 'web/themes.js', 'web/insight.js',
    'web/dashboard.js', 'web/live.js', 'web/app.js', 'web/db.js',
    'web/meta.js', 'web/meta.css', 'web/boss.js', 'web/boss.css', 'tools/meta.md', 'tools/boss.md',
    'data/damage.json', 'data/maps.json', 'data/opening.png',
    'vision/sprite-model.onnx', 'vision/sprite-model-classes.json',
    'vision/portraits.json', 'vision/maps.json', 'vision/layers.json',
    'vision/names.json', 'vision/intel.json', 'tests/ui.js',
    'tests/Vision-field-411-m06-duplicates.png', 'credits/WebView2.txt',
    'credits/Stronghold-license', 'credits/Hongxue-license'
} | {'assets/themes/' + n + '.png' for n in ('lappland', 'texas', 'yato', 'hongxue', 'thorn2')}

# Only reviewed artwork and public regression fixtures are accepted as images.
ALLOWED = re.compile(
    r'assets/(?:thorns|themes/(?:lappland|texas|yato|hongxue|thorn2))\.png|'
    r'docs/images/(?:board|home|mini|tide|themes|meta|boss|thorns-original)\.png|'
    r'credits/[^/]+|data/(?:opening\.png|[\w.-]+\.json)|'
    r'resources/gallery-\d{2}\.zip|src/[\w.-]+\.cs|'
    r'vision/[\w.-]+\.(?:json|onnx)|web/[\w.-]+\.(?:html|js|css|json)|'
    r'tools/[\w.-]+\.(?:md|py|ps1)|tests/[\w.-]+\.(?:md|py|ps1|cs|cjs|js)|'
    r'tests/Vision-[\w.-]+\.png')
PRIVATE = re.compile(
    r'(?:^|/)(?:extras|cache|dist|artifacts|预览|screenshots|__pycache__|\.env[^/]*)(?:/|$)|'
    r'(?:credential|password|secret|private[_-]?key)|\.(?:pfx|p12|pem|key|log|tmp)$', re.I)


def git(*args, payload=None):
    # Neither an archive of HEAD nor a walk through the user's home directory.
    env = dict(os.environ, GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_GLOBAL=os.devnull,
               GIT_NO_REPLACE_OBJECTS='1', GIT_NO_LAZY_FETCH='1')
    return subprocess.check_output(['git', *args], cwd=ROOT, input=payload, env=env)


def snapshot():
    """Read only the current index. Never translate CRLF or follow symlinks."""
    if not (ROOT / '.git').exists():
        raise ValueError('请在项目 Git 仓库内打包。')
    entries = {}
    for record in git('ls-files', '--stage', '-z').split(b'\0'):
        if not record:
            continue
        meta, raw_name = record.split(b'\t', 1)
        mode, oid, stage = meta.split()
        name = raw_name.decode('utf-8')
        if PRIVATE.search(name):
            continue
        if (mode not in (b'100644', b'100755') or stage != b'0' or
                any(part in ('', '.', '..') for part in name.split('/')) or
                any(ch in name for ch in '\\:\r\n') or
                not (name in DLLS | DOCS | {'.gitignore', '.gitattributes', 'build.ps1'}
                     or ALLOWED.fullmatch(name))):
            raise ValueError('请核对暂存区中的文件或白名单：' + name)
        entries[name] = oid
    if len({s.casefold() for s in entries}) != len(entries):
        raise ValueError('存在 Windows 下重名的路径。')
    # Read the exact reviewed blob IDs, not the working tree or any commits.
    data = io.BytesIO(git('cat-file', '--batch', payload=b'\n'.join(entries.values()) + b'\n'))
    source = {}
    for name, oid in entries.items():
        obj, kind, length = data.readline().split()
        content = data.read(int(length))
        if obj != oid or kind != b'blob' or len(content) != int(length) or data.read(1) != b'\n':
            raise ValueError('Git 对象不完整：' + name)
        source[name] = content
    return source


def check_source(source):
    missing = REQUIRED.difference(source)
    if missing:
        raise ValueError('暂存区缺少发布文件：' + '、'.join(sorted(missing)))
    for asset in re.findall(r'(?:href|src)="([^"]+)"', source['web/index.html'].decode('utf-8')):
        if not asset.startswith('/') and 'web/' + asset not in source:
            raise ValueError('网页依赖缺失：' + asset)
    gallery = set()
    for path, raw in source.items():
        if not path.startswith('resources/'):
            continue
        with ZipFile(io.BytesIO(raw)) as pack:
            for entry in pack.infolist():
                if (not re.fullmatch(r'(bosses|enemies|equipment|operators|skins|strategies)/[^/\\:]+\.webp',
                                     entry.filename) or entry.filename in gallery or
                        not 0 < entry.file_size <= 4194304):
                    raise ValueError('图鉴条目无效：' + entry.filename)
                gallery.add(entry.filename)
            if pack.testzip():
                raise ValueError('图鉴校验失败：' + path)
    if len(gallery) != 1402 or 'operators/棘刺.webp' not in gallery:
        raise ValueError('图鉴不完整，实际条目数 ' + str(len(gallery)))


def portable(source):
    files = {name: raw for name, raw in source.items()
             if name in DLLS | DOCS | {'.gitattributes', 'tools/damage.md', 'tools/meta.md', 'tools/boss.md'} or
             name.startswith(('assets/', 'web/', 'vision/', 'data/', 'credits/',
                              'resources/', 'docs/', 'tests/'))}
    for name in (EXE, ICON):
        path = ROOT / name
        if not path.is_file() or path.resolve() != path or path.is_symlink():
            raise ValueError('请先生成本机程序和图标：' + name)
        files[name] = path.read_bytes()
    exe = files[EXE]
    if (not exe.startswith(b'MZ') or b'WindowCapture' not in exe or
            'Windows.Graphics.Capture.GraphicsCaptureItem'.encode('utf-16-le') not in exe or
            (VERSION + '.0').encode('utf-16-le') not in exe or
            not files[ICON].startswith(b'\x00\x00\x01\x00')):
        raise ValueError('程序版本、WGC 支持或图标不符，请重新运行 build.ps1。')
    files['SHA256SUMS.txt'] = ''.join(
        hashlib.sha256(raw).hexdigest() + '  ' + name + '\n'
        for name, raw in sorted(files.items())).encode('utf-8')
    return files


def archive(path, files, stage=None):
    with ZipFile(path, 'w') as out:
        for name, raw in sorted(files.items()):
            # Fixed timestamps, permissions and order, independent of the checkout.
            info = ZipInfo('Thorns/' + name, (1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            out.writestr(info, raw, compress_type=ZIP_DEFLATED, compresslevel=6)
    with ZipFile(path) as z:
        if z.namelist() != ['Thorns/' + name for name in sorted(files)]:
            raise ValueError('归档文件清单不一致。')
        for name, raw in files.items():
            if z.read('Thorns/' + name) != raw:
                raise ValueError('归档文件内容不一致：' + name)
        if stage is not None:
            z.extractall(stage)


def publish(source, output, stage=False):
    check_source(source)
    windows = portable(source)
    cache = ROOT / 'cache'
    cache.mkdir(exist_ok=True)
    if cache.resolve() != cache:
        raise ValueError('请使用项目内普通 cache 目录。')
    dest = Path(tempfile.mkdtemp(prefix='QA-', dir=cache)) if stage else None
    with tempfile.TemporaryDirectory(prefix='release-', dir=cache) as work:
        archives = []
        for suffix, files, subdir in [('Windows-x64', windows, 'windows'), ('源码', source, 'source')]:
            path = Path(work) / f'{APP}-ver{VERSION}-{suffix}.zip'
            archive(path, files, dest / subdir if dest else None)
            archives.append((path, len(files)))
        for path, count in archives:
            target = output / path.name
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            path.replace(target)
            print(f'{target}  {count} files  SHA-256 {digest}')
    if dest:
        print('QA:', dest)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--stage', action='store_true', help='同时解压两个包到 cache/QA-*/')
    args = parser.parse_args()
    publish(snapshot(), ROOT.parent, args.stage)
