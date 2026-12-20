import hashlib
import json
from pathlib import Path
from urllib.request import Request, urlopen

project = Path(__file__).resolve().parents[1]
headers = {'User-Agent': 'PopotnyGameAssetPreparation/1.0'}

def read(url):
    return urlopen(Request(url, headers=headers)).read()

def download(path, entry):
    if path.exists() and hashlib.md5(path.read_bytes()).hexdigest() == entry['md5']:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    content = read(entry['url'])
    if hashlib.md5(content).hexdigest() != entry['md5']:
        raise ValueError(f'Asset checksum mismatch: {path}')
    path.write_bytes(content)
    print(path.relative_to(project), flush=True)

for asset, folder in [('tree_small_02', 'work/tree'), ('fir_sapling', 'work/fir'), ('shrub_02', 'work/foliage/shrub_02'), ('grass_medium_01', 'work/foliage/grass_medium_01')]:
    files = json.loads(read(f'https://api.polyhaven.com/files/{asset}'))
    source = files['gltf']['1k']['gltf']
    directory = project / folder
    download(directory / ('tree.gltf' if folder in ['work/tree', 'work/fir'] else 'model.gltf'), source)
    for filename, entry in source['include'].items():
        download(directory / filename, entry)

for asset, prefix in [('bark_brown_01', 'vegetation-bark'), ('stone_wall', 'viaduct-stone')]:
    files = json.loads(read(f'https://api.polyhaven.com/files/{asset}'))
    for kind, label in [('Diffuse', 'albedo'), ('nor_gl', 'normal')]:
        download(project / f'public/textures/{prefix}-{label}.jpg', files[kind]['1k']['jpg'])
