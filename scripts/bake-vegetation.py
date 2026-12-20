import bpy
import json
import math
import numpy as np
from pathlib import Path
from mathutils import Vector

project = Path(__file__).resolve().parents[1]
output = project / 'public/textures/vegetation-atlas.png'
tile_size = 512
atlas_pixels = np.zeros((tile_size * 3, tile_size * 4, 4), dtype=np.float32)
tile_bounds = []

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.resolution_x = tile_size
scene.render.resolution_y = tile_size
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'AgX'
scene.world.color = (0.35, 0.35, 0.35)

bpy.ops.object.camera_add()
camera = bpy.context.object
camera.data.type = 'ORTHO'
scene.camera = camera
bpy.ops.object.light_add(type='AREA')
light = bpy.context.object

def import_meshes(path):
    for obj in scene.objects:
        if obj.type == 'MESH':
            obj.hide_render = True
    previous = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return [obj for obj in scene.objects if obj not in previous and obj.type == 'MESH']

def bake_tile(tile, mesh, angle):
    for obj in scene.objects:
        if obj.type == 'MESH':
            obj.hide_render = obj != mesh
    points = [mesh.matrix_world @ Vector(point) for point in mesh.bound_box]
    minimum = Vector(tuple(min(point[axis] for point in points) for axis in range(3)))
    maximum = Vector(tuple(max(point[axis] for point in points) for axis in range(3)))
    center = (minimum + maximum) / 2
    direction = Vector((math.sin(angle), -math.cos(angle), 0.03))
    right = Vector((math.cos(angle), math.sin(angle), 0))
    width = max(point.dot(right) for point in points) - min(point.dot(right) for point in points)
    height = maximum.z - minimum.z
    size = max(width, height) * 1.10
    camera.location = center + direction * size * 2
    camera.rotation_euler = (center - camera.location).to_track_quat('-Z', 'Y').to_euler()
    camera.data.ortho_scale = size
    light.location = center + direction * size + Vector((-size * 0.4, 0, size * 0.8))
    light.rotation_euler = (center - light.location).to_track_quat('-Z', 'Y').to_euler()
    light.data.energy = size * size * 45
    light.data.size = size * 1.5
    scene.render.filepath = str(project / f'work/foliage/tile-{tile}.png')
    bpy.ops.render.render(write_still=True)
    rendered = bpy.data.images.load(scene.render.filepath, check_existing=False)
    pixels = np.empty(tile_size * tile_size * 4, dtype=np.float32)
    rendered.pixels.foreach_get(pixels)
    row, column = divmod(tile, 4)
    tile_pixels = pixels.reshape((tile_size, tile_size, 4))
    atlas_pixels[row * tile_size:(row + 1) * tile_size, column * tile_size:(column + 1) * tile_size] = tile_pixels
    visible_y, visible_x = np.where(tile_pixels[:, :, 3] > 0.094)
    tile_bounds.append([max(0, int(visible_x.min()) - 2), max(0, int(visible_y.min()) - 2), min(tile_size, int(visible_x.max()) + 3), min(tile_size, int(visible_y.max()) + 3)])
    bpy.data.images.remove(rendered)
    print('BAKED', tile, mesh.name, round(width, 2), round(height, 2), flush=True)

tree_file = project / 'work/tree/tree.gltf'
tree = json.loads(tree_file.read_text())
leaf_material = next(index for index, material in enumerate(tree['materials']) if material['name'].endswith('_leaves'))
for mesh in tree['meshes']:
    mesh['primitives'] = [primitive for primitive in mesh['primitives'] if primitive.get('material') == leaf_material]
crown_file = tree_file.with_name('crown.gltf')
crown_file.write_text(json.dumps(tree))
crown = import_meshes(crown_file)[0]
for tile, angle in enumerate([0, 1.0, 2.1]):
    bake_tile(tile, crown, angle)

firs = import_meshes(project / 'work/fir/tree.gltf')
for index, mesh in enumerate(firs[:3]):
    bake_tile(3 + index, mesh, index * 0.55)

shrubs = import_meshes(project / 'work/foliage/shrub_02/model.gltf')
for index, mesh in enumerate(shrubs[:3]):
    bake_tile(6 + index, mesh, index * 0.75)

grasses = import_meshes(project / 'work/foliage/grass_medium_01/model.gltf')
for index, name in enumerate(['large_a', 'mid_a', 'tall_a']):
    mesh = next(obj for obj in grasses if name in obj.name)
    bake_tile(9 + index, mesh, index * 0.65)

atlas = bpy.data.images.new('Scanned vegetation atlas', width=tile_size * 4, height=tile_size * 3, alpha=True)
atlas.pixels.foreach_set(atlas_pixels.ravel())
atlas.filepath_raw = str(output)
atlas.file_format = 'PNG'
atlas.save()
output.with_suffix('.json').write_text(json.dumps({'columns': 4, 'rows': 3, 'tileSize': tile_size, 'bounds': tile_bounds}, indent=2) + '\n')
print('ATLAS', output, flush=True)
