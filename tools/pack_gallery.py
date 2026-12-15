"""Prepare deterministic GitHub source archives of the static WebP gallery."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo
from hashlib import sha256

root = Path(__file__).resolve().parents[1]
art = root / 'assets'
dest = root / 'resources'
dest.mkdir(exist_ok=True)
groups = ('bosses', 'enemies', 'equipment', 'operators', 'skins', 'strategies')
images = sorted(f for kind in groups for f in (art / kind).glob('*.webp'))
if not images:
    raise SystemExit('Run build.ps1 to restore the local gallery first.')
packed = {}
chunks = []
size = 0
for path in images:
    if not chunks or size + path.stat().st_size > 2300000:
        chunks.append([])
        size = 0
    chunks[-1].append(path)
    size += path.stat().st_size
for index, chunk in enumerate(chunks, 1):
    out = dest / f'gallery-{index:02d}.zip'
    with ZipFile(out, 'w') as z:
        for path in chunk:
            name = path.relative_to(art).as_posix()
            content = path.read_bytes()
            z.writestr(ZipInfo(name), content)
            packed[name] = sha256(content).hexdigest()
restored = {}
for path in sorted(dest.glob('gallery-*.zip')):
    with ZipFile(path) as z:
        for name in z.namelist():
            if name in restored:
                raise ValueError('Duplicate gallery entry: ' + name)
            restored[name] = sha256(z.read(name)).hexdigest()
assert packed == restored
print(len(restored), 'WebP files checked in', len(chunks), 'archives')
