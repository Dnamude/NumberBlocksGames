#!/usr/bin/env python3
"""
Blender 4.0.2 Headless AAA Asset Sculpting Pipeline for Numberblock Rally v3.7.0
Builds 11 sculpted Hero & 360-degree Horizon GLB assets into public/models/
with KHR_mesh_quantization ONLY (NO Draco, NO Meshopt).

Coordinate convention (Blender -> glTF export_yup=True):
  Blender +X -> glTF +X (width)
  Blender +Z -> glTF +Y (up / height)
  Blender -Y -> glTF +Z (forward / front)
  Blender +Y -> glTF -Z (rear / back)

CRITICAL HINGE CONTRACT (treasure_chest.glb):
  - Keeps two separate named root mesh objects: ChestBase (0, 0, 0) and ChestLid.
  - ChestLid object origin sits at exact rear hinge axis:
      Blender (0.0, +0.52, 0.80) -> glTF (0.0, 0.80, -0.52).
  - Optimized ONLY with dedup + non-POSITION quantization (so ChestLid translation
    remains exact [0, 0.80, -0.52] and scale [1, 1, 1] in both Web & Godot GLBs).
"""

import math
import os
import shutil
import subprocess
import tempfile

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(PROJECT_ROOT, "public", "models")

# Named PBR materials matching build_realm_assets.py + v3.7.0 maximalist palette
MATERIAL_DEFS = {
    "Mat_Body": {"color": (0.90, 0.22, 0.21, 1.0), "roughness": 0.24, "metallic": 0.15},
    "Mat_Stripe": {"color": (0.97, 0.97, 0.98, 1.0), "roughness": 0.22, "metallic": 0.10},
    "Mat_Accent": {"color": (0.99, 0.78, 0.18, 1.0), "roughness": 0.26, "metallic": 0.20},
    "Mat_Frame": {"color": (0.12, 0.14, 0.17, 1.0), "roughness": 0.55, "metallic": 0.25},
    "Mat_Headlight": {
        "color": (1.00, 0.97, 0.84, 1.0),
        "roughness": 0.10,
        "metallic": 0.05,
        "emissive": (1.0, 0.95, 0.78),
        "emissive_strength": 2.0,
    },
    "Mat_Canopy": {"color": (0.20, 0.58, 0.22, 1.0), "roughness": 0.80, "metallic": 0.00},
    "Mat_Rock": {"color": (0.45, 0.43, 0.41, 1.0), "roughness": 0.88, "metallic": 0.02},
    "Mat_Wood": {"color": (0.58, 0.36, 0.18, 1.0), "roughness": 0.74, "metallic": 0.00},
    "Mat_Stone": {"color": (0.72, 0.70, 0.66, 1.0), "roughness": 0.82, "metallic": 0.00},
    "Mat_Gold": {"color": (0.98, 0.78, 0.20, 1.0), "roughness": 0.18, "metallic": 0.92},
    # v3.7.0 Extended Hero & Horizon Materials
    "Mat_DarkMetal": {"color": (0.16, 0.18, 0.22, 1.0), "roughness": 0.36, "metallic": 0.86},
    "Mat_Glow": {
        "color": (0.34, 0.92, 1.00, 1.0),
        "roughness": 0.12,
        "metallic": 0.05,
        "emissive": (0.28, 0.86, 1.00),
        "emissive_strength": 2.1,
    },
    "Mat_Gem": {
        "color": (0.14, 0.76, 0.98, 1.0),
        "roughness": 0.08,
        "metallic": 0.12,
        "emissive": (0.12, 0.66, 0.98),
        "emissive_strength": 1.8,
    },
    "Mat_Snow": {"color": (0.95, 0.97, 1.00, 1.0), "roughness": 0.68, "metallic": 0.00},
    "Mat_Sail": {"color": (0.98, 0.95, 0.88, 1.0), "roughness": 0.86, "metallic": 0.00},
    "Mat_Cloud": {"color": (0.99, 0.98, 0.96, 1.0), "roughness": 0.96, "metallic": 0.00},
}

_MAT_CACHE = {}


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    _MAT_CACHE.clear()
    return scene


def get_mat(name):
    if name in _MAT_CACHE:
        return _MAT_CACHE[name]
    if name in bpy.data.materials:
        _MAT_CACHE[name] = bpy.data.materials[name]
        return _MAT_CACHE[name]
    spec = MATERIAL_DEFS[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = spec["color"]
        bsdf.inputs["Roughness"].default_value = spec["roughness"]
        bsdf.inputs["Metallic"].default_value = spec["metallic"]
        if "emissive" in spec and "Emission Color" in bsdf.inputs:
            r, g, b = spec["emissive"]
            bsdf.inputs["Emission Color"].default_value = (r, g, b, 1.0)
            bsdf.inputs["Emission Strength"].default_value = spec.get("emissive_strength", 2.0)
    _MAT_CACHE[name] = mat
    return mat


def make_mesh_object(name, bm, mat_name=None, parent=None, location=(0.0, 0.0, 0.0), smooth=True):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    if smooth and len(mesh.polygons) > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    bpy.context.scene.collection.objects.link(obj)
    if mat_name is not None:
        obj.data.materials.append(get_mat(mat_name))
    if parent is not None:
        obj.parent = parent
    return obj


def ensure_uvs(obj, angle_limit=1.15, island_margin=0.02):
    if obj is None or obj.type != "MESH" or len(obj.data.polygons) == 0:
        return
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=angle_limit,
        island_margin=island_margin,
        area_weight=0.0,
        correct_aspect=True,
        scale_to_bounds=False,
    )
    bpy.ops.object.mode_set(mode="OBJECT")


def apply_weighted_normals(obj, auto_smooth_deg=60.0):
    if obj is None or obj.type != "MESH" or len(obj.data.polygons) == 0:
        return obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    obj.data.use_auto_smooth = True
    obj.data.auto_smooth_angle = math.radians(auto_smooth_deg)
    mod = obj.modifiers.new(name="WeightedNormal", type="WEIGHTED_NORMAL")
    mod.weight = 50
    mod.keep_sharp = True
    bpy.ops.object.convert(target="MESH")
    return obj


def apply_modifiers_and_finish(
    obj,
    bevel_width=0.0,
    bevel_segments=2,
    bevel_angle_deg=30.0,
    subsurf=0,
    smooth=True,
    smart_uv=False,
    weighted_normal=False,
    auto_smooth_deg=60.0,
):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    if bevel_width > 0.0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel_width
        mod.segments = bevel_segments
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(bevel_angle_deg)
        mod.use_clamp_overlap = True
        mod.harden_normals = False

    if subsurf > 0:
        mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf

    if weighted_normal:
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
        obj.data.use_auto_smooth = True
        obj.data.auto_smooth_angle = math.radians(auto_smooth_deg)
        wn = obj.modifiers.new(name="WeightedNormal", type="WEIGHTED_NORMAL")
        wn.weight = 50
        wn.keep_sharp = True

    if len(obj.modifiers) > 0:
        bpy.ops.object.convert(target="MESH")

    if smooth and len(obj.data.polygons) > 0:
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))

    if smart_uv or not obj.data.uv_layers:
        ensure_uvs(obj)
    return obj


def bake_transform(obj):
    if obj is None:
        return obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return obj


def join_objects(objs, name, parent=None, bake_all_origin=False, weighted_normal=False, auto_smooth_deg=60.0):
    objs = [o for o in objs if o is not None and o.type == "MESH" and len(o.data.polygons) > 0]
    if not objs:
        return None
    if bake_all_origin:
        for o in objs:
            bake_transform(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    joined.data.name = name
    if parent is not None:
        joined.parent = parent
    ensure_uvs(joined)
    if weighted_normal:
        apply_weighted_normals(joined, auto_smooth_deg=auto_smooth_deg)
    return joined


def ground_scene_meshes(target_z=0.0):
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        return
    min_z = float("inf")
    for obj in meshes:
        mat = obj.matrix_world
        for v in obj.data.vertices:
            wz = (mat @ v.co).z
            if wz < min_z:
                min_z = wz
    if math.isfinite(min_z):
        dz = target_z - min_z
        if abs(dz) > 1e-6:
            for obj in bpy.context.scene.objects:
                if obj.parent is None:
                    obj.location.z += dz


# ==============================================================================
# PROCEDURAL GEOMETRY PRIMITIVE HELPERS
# ==============================================================================

def create_lathe(
    name,
    profile_rz,
    segments=16,
    axis="Z",
    mat_name="Mat_Stone",
    closed_ring=False,
    parent=None,
    smooth=True,
    bevel_width=0.0,
    bevel_segments=2,
    bevel_angle_deg=48.0,
    phase_angle=0.0,
    location=(0.0, 0.0, 0.0),
    rot=(0.0, 0.0, 0.0),
    scale_xyz=(1.0, 1.0, 1.0),
):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    n_prof = len(profile_rz)
    rings = []
    for s in range(segments):
        ang = phase_angle + (2.0 * math.pi * s) / segments
        ca, sa = math.cos(ang), math.sin(ang)
        ring = []
        for r, h in profile_rz:
            if axis == "X":
                co = Vector((h * scale_xyz[0], ca * r * scale_xyz[1], sa * r * scale_xyz[2]))
            elif axis == "Y":
                co = Vector((ca * r * scale_xyz[0], h * scale_xyz[1], sa * r * scale_xyz[2]))
            else:
                co = Vector((ca * r * scale_xyz[0], sa * r * scale_xyz[1], h * scale_xyz[2]))
            ring.append(bm.verts.new(co))
        rings.append(ring)

    bm.verts.ensure_lookup_table()
    p_count = n_prof if closed_ring else n_prof - 1
    for s in range(segments):
        s_next = (s + 1) % segments
        u0 = s / segments
        u1 = (s + 1) / segments
        for p in range(p_count):
            p_next = (p + 1) % n_prof
            v0 = p / max(1, p_count)
            v1 = (p + 1) / max(1, p_count)
            v_a = rings[s][p]
            v_b = rings[s_next][p]
            v_c = rings[s_next][p_next]
            v_d = rings[s][p_next]
            if len({v_a, v_b, v_c, v_d}) < 3:
                continue
            try:
                f = bm.faces.new((v_a, v_b, v_c, v_d))
                f.loops[0][uv_layer].uv = (u0, v0)
                f.loops[1][uv_layer].uv = (u1, v0)
                f.loops[2][uv_layer].uv = (u1, v1)
                f.loops[3][uv_layer].uv = (u0, v1)
            except ValueError:
                pass

    if not closed_ring:
        if profile_rz[0][0] > 1e-4:
            try:
                bm.faces.new(tuple(reversed([rings[s][0] for s in range(segments)])))
            except ValueError:
                pass
        if profile_rz[-1][0] > 1e-4:
            try:
                bm.faces.new(tuple([rings[s][-1] for s in range(segments)]))
            except ValueError:
                pass

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = make_mesh_object(name, bm, mat_name=mat_name, parent=parent, location=location, smooth=smooth)
    obj.rotation_euler = rot
    if bevel_width > 0.0:
        apply_modifiers_and_finish(
            obj,
            bevel_width=bevel_width,
            bevel_segments=bevel_segments,
            bevel_angle_deg=bevel_angle_deg,
            smooth=smooth,
            smart_uv=False,
        )
    return obj


def create_loft(
    name,
    sections,
    mat_name="Mat_Stone",
    closed_caps=True,
    parent=None,
    smooth=True,
    bevel_width=0.0,
    bevel_segments=2,
    bevel_angle_deg=35.0,
    location=(0.0, 0.0, 0.0),
    rot=(0.0, 0.0, 0.0),
):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    n_sec = len(sections)
    n_pts = len(sections[0])
    rings = []
    for sec in sections:
        rings.append([bm.verts.new(Vector(p)) for p in sec])

    for i in range(n_sec - 1):
        v0 = i / max(1, n_sec - 1)
        v1 = (i + 1) / max(1, n_sec - 1)
        for j in range(n_pts):
            jn = (j + 1) % n_pts
            u0 = j / n_pts
            u1 = (j + 1) / n_pts
            try:
                f = bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
                f.loops[0][uv_layer].uv = (u0, v0)
                f.loops[1][uv_layer].uv = (u1, v0)
                f.loops[2][uv_layer].uv = (u1, v1)
                f.loops[3][uv_layer].uv = (u0, v1)
            except ValueError:
                pass

    if closed_caps and n_pts >= 3:
        try:
            bm.faces.new(tuple(reversed(rings[0])))
        except ValueError:
            pass
        try:
            bm.faces.new(tuple(rings[-1]))
        except ValueError:
            pass

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = make_mesh_object(name, bm, mat_name=mat_name, parent=parent, location=location, smooth=smooth)
    obj.rotation_euler = rot
    if bevel_width > 0.0:
        apply_modifiers_and_finish(
            obj,
            bevel_width=bevel_width,
            bevel_segments=bevel_segments,
            bevel_angle_deg=bevel_angle_deg,
            smooth=smooth,
            smart_uv=False,
        )
    return obj


def create_tube(name, points, radii, segments=8, mat_name="Mat_Frame", closed_caps=True, parent=None, closed_loop=False):
    pts = [Vector(p) for p in points]
    if isinstance(radii, (int, float)):
        r_list = [float(radii)] * len(pts)
    else:
        r_list = [float(r) for r in radii]

    sections = []
    prev_t = None
    normal = None
    n_pts = len(pts)
    for i, p in enumerate(pts):
        if closed_loop:
            t = (pts[(i + 1) % n_pts] - pts[(i - 1) % n_pts]).normalized()
        elif i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == n_pts - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        if t.length < 1e-6:
            t = Vector((0, 0, 1))

        if normal is None:
            ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            normal = t.cross(ref).normalized()
        else:
            rot = prev_t.rotation_difference(t)
            normal = (rot @ normal).normalized()
        prev_t = t
        binormal = t.cross(normal).normalized()

        r = r_list[i]
        ring = []
        for s in range(segments):
            ang = (2.0 * math.pi * s) / segments
            offset = (normal * math.cos(ang) + binormal * math.sin(ang)) * r
            ring.append(p + offset)
        sections.append(ring)

    if closed_loop:
        sections.append(sections[0])
        closed_caps = False

    return create_loft(name, sections, mat_name=mat_name, closed_caps=closed_caps, parent=parent, smooth=True)


def create_beveled_box(
    name,
    size,
    center=(0.0, 0.0, 0.0),
    bevel=0.025,
    segments=2,
    mat_name="Mat_Stone",
    rot=(0.0, 0.0, 0.0),
    parent=None,
):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = make_mesh_object(name, bm, mat_name=mat_name, parent=parent, location=center, smooth=True)
    obj.rotation_euler = rot
    if bevel > 0.0:
        apply_modifiers_and_finish(
            obj,
            bevel_width=bevel,
            bevel_segments=segments,
            bevel_angle_deg=30.0,
            smooth=True,
            smart_uv=False,
        )
    return obj


def create_beveled_prism(
    name,
    n_sides,
    r_bottom,
    r_top,
    height,
    tip_height=0.0,
    center=(0.0, 0.0, 0.0),
    rot=(0.0, 0.0, 0.0),
    bevel=0.02,
    segments=2,
    bevel_angle_deg=48.0,
    mat_name="Mat_Accent",
    flute_ratio=1.0,
    phase_angle=0.0,
):
    bm = bmesh.new()
    bot_ring = []
    top_ring = []
    for s in range(n_sides):
        ang = phase_angle + (2.0 * math.pi * s) / n_sides
        flute = flute_ratio if (s % 2 == 1) else 1.0
        ca, sa = math.cos(ang), math.sin(ang)
        bot_ring.append(bm.verts.new(Vector((ca * r_bottom * flute, sa * r_bottom * flute, 0.0))))
        top_ring.append(bm.verts.new(Vector((ca * r_top * flute, sa * r_top * flute, height))))

    for s in range(n_sides):
        sn = (s + 1) % n_sides
        bm.faces.new((bot_ring[s], bot_ring[sn], top_ring[sn], top_ring[s]))

    bm.faces.new(tuple(reversed(bot_ring)))
    if tip_height > 1e-4:
        apex_r = max(0.012, r_top * 0.08)
        apex_ring = []
        for s in range(n_sides):
            ang = phase_angle + (2.0 * math.pi * s) / n_sides
            apex_ring.append(
                bm.verts.new(Vector((math.cos(ang) * apex_r, math.sin(ang) * apex_r, height + tip_height)))
            )
        for s in range(n_sides):
            sn = (s + 1) % n_sides
            bm.faces.new((top_ring[s], top_ring[sn], apex_ring[sn], apex_ring[s]))
        bm.faces.new(tuple(apex_ring))
    else:
        bm.faces.new(tuple(top_ring))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = make_mesh_object(name, bm, mat_name=mat_name, location=center, smooth=True)
    obj.rotation_euler = rot
    if bevel > 0.0:
        apply_modifiers_and_finish(
            obj,
            bevel_width=bevel,
            bevel_segments=segments,
            bevel_angle_deg=bevel_angle_deg,
            smooth=True,
            smart_uv=False,
        )
    return obj


def create_sculpted_puff(
    name,
    center,
    radii_xyz,
    subdivisions=2,
    mat_name="Mat_Canopy",
    seed=1.0,
    lump_amp=0.09,
    flatten_bottom=0.0,
    rot=(0.0, 0.0, 0.0),
):
    """Organic Pixar geodesic puff with gentle harmonic lobes and optional flat-ish underside."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    rx, ry, rz = radii_xyz
    for v in bm.verts:
        p = v.co
        # Smooth organic harmonic lobing (no noisy spikes)
        lobe = 1.0 + lump_amp * (
            math.sin(p.x * 3.1 + seed) * math.cos(p.y * 2.7 - seed * 0.6)
            + 0.55 * math.cos(p.z * 3.4 + seed * 1.3)
        )
        x = p.x * rx * lobe
        y = p.y * ry * lobe
        z = p.z * rz * lobe
        if flatten_bottom > 0.0 and z < 0.0:
            z *= (1.0 - flatten_bottom)
        v.co = Vector((x, y, z))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = make_mesh_object(name, bm, mat_name=mat_name, location=center, smooth=True)
    obj.rotation_euler = rot
    return obj


def create_double_sided_grid(name, grid_pts, thickness, mat_name="Mat_Sail", smooth=True):
    """Turn an (m x n) grid of 3D Vector points into a solid, watertight, thick sculpted sheet."""
    bm = bmesh.new()
    rows = len(grid_pts)
    cols = len(grid_pts[0])

    front_v = [[None] * cols for _ in range(rows)]
    back_v = [[None] * cols for _ in range(rows)]

    # Compute local surface normals at each grid vertex for clean offset
    for i in range(rows):
        for j in range(cols):
            p = Vector(grid_pts[i][j])
            p_u0 = Vector(grid_pts[max(0, i - 1)][j])
            p_u1 = Vector(grid_pts[min(rows - 1, i + 1)][j])
            p_v0 = Vector(grid_pts[i][max(0, j - 1)])
            p_v1 = Vector(grid_pts[i][min(cols - 1, j + 1)])
            du = p_u1 - p_u0
            dv = p_v1 - p_v0
            n = du.cross(dv)
            if n.length < 1e-6:
                n = Vector((1.0, 0.0, 0.0))
            else:
                n.normalize()
            half_t = thickness * 0.5
            front_v[i][j] = bm.verts.new(p + n * half_t)
            back_v[i][j] = bm.verts.new(p - n * half_t)

    for i in range(rows - 1):
        for j in range(cols - 1):
            try:
                bm.faces.new((front_v[i][j], front_v[i + 1][j], front_v[i + 1][j + 1], front_v[i][j + 1]))
            except ValueError:
                pass
            try:
                bm.faces.new((back_v[i][j], back_v[i][j + 1], back_v[i + 1][j + 1], back_v[i + 1][j]))
            except ValueError:
                pass

    # Stitch all 4 boundary edges cleanly
    for i in range(rows - 1):
        try:
            bm.faces.new((front_v[i][0], back_v[i][0], back_v[i + 1][0], front_v[i + 1][0]))
        except ValueError:
            pass
        try:
            bm.faces.new((back_v[i][-1], front_v[i][-1], front_v[i + 1][-1], back_v[i + 1][-1]))
        except ValueError:
            pass
    for j in range(cols - 1):
        try:
            bm.faces.new((back_v[0][j], front_v[0][j], front_v[0][j + 1], back_v[0][j + 1]))
        except ValueError:
            pass
        try:
            bm.faces.new((front_v[-1][j], back_v[-1][j], back_v[-1][j + 1], front_v[-1][j + 1]))
        except ValueError:
            pass

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make_mesh_object(name, bm, mat_name=mat_name, smooth=smooth)


def create_helical_spring(name, center_xy, z0, z1, helix_r, wire_r, turns=3.25, steps=44, tube_segs=6, mat_name="Mat_Gold"):
    pts = []
    cx, cy = center_xy
    for i in range(steps + 1):
        t = i / steps
        ang = t * turns * 2.0 * math.pi
        px = cx + math.cos(ang) * helix_r
        py = cy + math.sin(ang) * helix_r
        pz = z0 + (z1 - z0) * t
        pts.append((px, py, pz))
    return create_tube(name, pts, wire_r, segments=tube_segs, mat_name=mat_name, closed_caps=True)


# ==============================================================================
# 1. treasure_chest.glb  (CRITICAL HINGE CONTRACT!)
#    Overall: 1.60m (W, X) x 1.25m (H, glTF Y / Blender Z) x 1.12m (D, glTF Z / Blender -Y)
#    Bottom at Z = 0.0. Front lock clasp at Blender Y = -0.55 (glTF +Z).
#    Rear hinges at Blender Y = +0.52, Z = 0.80 (glTF Z = -0.52, Y = 0.80).
#    EXACTLY TWO root mesh objects: ChestBase (0,0,0) and ChestLid (0, +0.52, 0.80).
# ==============================================================================

def _create_rivet_stud(name, center, normal_rot, radius=0.022, height=0.014, mat_name="Mat_Gold"):
    return create_lathe(
        name,
        [
            (radius, 0.0),
            (radius * 0.84, height * 0.58),
            (0.003, height),
        ],
        segments=6,
        axis="Z",
        mat_name=mat_name,
        location=center,
        rot=normal_rot,
    )


def _create_arched_band(name, x_center, width_x, y_span, arch_h, thickness, y_steps=10, mat_name="Mat_Gold", y_offset=0.0):
    """Build a solid arched lid plank/strap spanning local Y in [-y_span, 0] with peak Z = arch_h."""
    bm = bmesh.new()
    x0 = x_center - width_x * 0.5
    x1 = x_center + width_x * 0.5
    rings = []
    for i in range(y_steps + 1):
        u = i / y_steps  # 0 at rear hinge (y=0), 1 at front lip (y=-y_span)
        theta = u * math.pi  # 0..pi
        cy = -y_span * 0.5 + (y_span * 0.5) * math.cos(theta) + y_offset
        cz = arch_h * math.sin(theta)
        dy = (y_span * 0.5) * math.cos(theta)
        dz = arch_h * math.sin(theta)
        a = y_span * 0.5
        b = max(0.05, arch_h)
        ny = dy / (a * a)
        nz = dz / (b * b)
        nlen = math.hypot(ny, nz)
        if nlen < 1e-6:
            ny, nz = 0.0, 1.0
        else:
            ny /= nlen
            nz /= nlen
        iy, iz = cy, cz
        oy, oz = cy + ny * thickness, cz + nz * thickness
        if i == 0 or i == y_steps:
            oz = max(0.0, oz)
            iz = max(0.0, iz)
        rings.append([
            bm.verts.new(Vector((x0, iy, iz))),
            bm.verts.new(Vector((x1, iy, iz))),
            bm.verts.new(Vector((x1, oy, oz))),
            bm.verts.new(Vector((x0, oy, oz))),
        ])

    for i in range(y_steps):
        for j in range(4):
            jn = (j + 1) % 4
            bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
    bm.faces.new(tuple(reversed(rings[0])))
    bm.faces.new(tuple(rings[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = make_mesh_object(name, bm, mat_name=mat_name, smooth=True)
    apply_modifiers_and_finish(obj, bevel_width=min(0.008, thickness * 0.25), bevel_segments=1, bevel_angle_deg=38.0)
    return obj


def build_treasure_chest():
    base_parts = []
    lid_parts = []

    # --- CHEST BASE (world space, bottom on Z=0.0, top rim at Z=0.80, rear wall at Y=+0.52, front at Y=-0.52) ---
    # 4 sturdy corner brass feet (Z = 0.00..0.06) so chest grounds cleanly at Z=0.0
    foot_coords = [(-0.65, -0.43), (0.65, -0.43), (0.65, 0.43), (-0.65, 0.43)]
    for idx, (fx, fy) in enumerate(foot_coords):
        base_parts.append(
            create_beveled_box(
                f"BaseFoot_{idx}",
                (0.18, 0.16, 0.06),
                center=(fx, fy, 0.03),
                bevel=0.012,
                segments=1,
                mat_name="Mat_Gold",
            )
        )

    # Bottom oak floor slab (Z = 0.05..0.15)
    base_parts.append(
        create_beveled_box("BaseFloor", (1.46, 0.98, 0.10), center=(0.0, 0.0, 0.10), bevel=0.012, segments=1, mat_name="Mat_Wood")
    )

    # Hollow 4 beveled oak perimeter walls (outer W=1.52, D=1.02, H=0.75 from Z=0.05 to Z=0.80; wall thickness=0.11)
    base_parts.append(
        create_beveled_box("WallFront", (1.52, 0.11, 0.74), center=(0.0, -0.455, 0.43), bevel=0.016, segments=2, mat_name="Mat_Wood")
    )
    base_parts.append(
        create_beveled_box("WallRear", (1.52, 0.11, 0.74), center=(0.0, 0.455, 0.43), bevel=0.016, segments=2, mat_name="Mat_Wood")
    )
    base_parts.append(
        create_beveled_box("WallLeft", (0.11, 0.86, 0.74), center=(-0.705, 0.0, 0.43), bevel=0.016, segments=2, mat_name="Mat_Wood")
    )
    base_parts.append(
        create_beveled_box("WallRight", (0.11, 0.86, 0.74), center=(0.705, 0.0, 0.43), bevel=0.016, segments=2, mat_name="Mat_Wood")
    )

    # Raised horizontal oak plank ribs (3 tactile slatted timber courses around all 4 sides)
    for p_idx, pz in enumerate([0.22, 0.44, 0.66]):
        base_parts.append(
            create_beveled_box(f"PlankFront_{p_idx}", (1.48, 0.026, 0.155), center=(0.0, -0.508, pz), bevel=0.008, segments=1, mat_name="Mat_Wood")
        )
        base_parts.append(
            create_beveled_box(f"PlankRear_{p_idx}", (1.48, 0.026, 0.155), center=(0.0, 0.508, pz), bevel=0.008, segments=1, mat_name="Mat_Wood")
        )
        base_parts.append(
            create_beveled_box(f"PlankLeft_{p_idx}", (0.026, 0.96, 0.155), center=(-0.758, 0.0, pz), bevel=0.008, segments=1, mat_name="Mat_Wood")
        )
        base_parts.append(
            create_beveled_box(f"PlankRight_{p_idx}", (0.026, 0.96, 0.155), center=(0.758, 0.0, pz), bevel=0.008, segments=1, mat_name="Mat_Wood")
        )

    # Recessed dark velvet/shadow interior lining (visible when lid swings open!)
    base_parts.append(
        create_beveled_box("InnerFloorVelvet", (1.29, 0.79, 0.03), center=(0.0, 0.0, 0.16), bevel=0.0, segments=1, mat_name="Mat_Frame")
    )
    base_parts.append(
        create_beveled_box("InnerWallF", (1.29, 0.024, 0.60), center=(0.0, -0.392, 0.47), bevel=0.0, segments=1, mat_name="Mat_Frame")
    )
    base_parts.append(
        create_beveled_box("InnerWallB", (1.29, 0.024, 0.60), center=(0.0, 0.392, 0.47), bevel=0.0, segments=1, mat_name="Mat_Frame")
    )
    base_parts.append(
        create_beveled_box("InnerWallL", (0.024, 0.77, 0.60), center=(-0.642, 0.0, 0.47), bevel=0.0, segments=1, mat_name="Mat_Frame")
    )
    base_parts.append(
        create_beveled_box("InnerWallR", (0.024, 0.77, 0.60), center=(0.642, 0.0, 0.47), bevel=0.0, segments=1, mat_name="Mat_Frame")
    )

    # Gleaming gold rim lip framing the hollow opening at Z = 0.785
    base_parts.append(create_beveled_box("GoldRimF", (1.54, 0.12, 0.036), center=(0.0, -0.458, 0.782), bevel=0.007, segments=1, mat_name="Mat_Gold"))
    base_parts.append(create_beveled_box("GoldRimB", (1.54, 0.12, 0.036), center=(0.0, 0.458, 0.782), bevel=0.007, segments=1, mat_name="Mat_Gold"))
    base_parts.append(create_beveled_box("GoldRimL", (0.12, 0.86, 0.036), center=(-0.708, 0.0, 0.782), bevel=0.007, segments=1, mat_name="Mat_Gold"))
    base_parts.append(create_beveled_box("GoldRimR", (0.12, 0.86, 0.036), center=(0.708, 0.0, 0.782), bevel=0.007, segments=1, mat_name="Mat_Gold"))

    # Bottom brass skirting frame
    base_parts.append(create_beveled_box("GoldSkirtF", (1.55, 0.038, 0.08), center=(0.0, -0.514, 0.095), bevel=0.007, segments=1, mat_name="Mat_Gold"))
    base_parts.append(create_beveled_box("GoldSkirtB", (1.55, 0.038, 0.08), center=(0.0, 0.514, 0.095), bevel=0.007, segments=1, mat_name="Mat_Gold"))
    base_parts.append(create_beveled_box("GoldSkirtL", (0.038, 1.05, 0.08), center=(-0.764, 0.0, 0.095), bevel=0.007, segments=1, mat_name="Mat_Gold"))
    base_parts.append(create_beveled_box("GoldSkirtR", (0.038, 1.05, 0.08), center=(0.764, 0.0, 0.095), bevel=0.007, segments=1, mat_name="Mat_Gold"))

    # 4 corner L-brass brackets + 4 front/back vertical hammered brass straps + domed rivets
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            base_parts.append(
                create_beveled_box(
                    f"CornerStrapX_{sx}_{sy}",
                    (0.105, 0.030, 0.73),
                    center=(sx * 0.722, sy * 0.516, 0.435),
                    bevel=0.006,
                    segments=1,
                    mat_name="Mat_Gold",
                )
            )
            base_parts.append(
                create_beveled_box(
                    f"CornerStrapY_{sx}_{sy}",
                    (0.030, 0.105, 0.73),
                    center=(sx * 0.766, sy * 0.474, 0.435),
                    bevel=0.006,
                    segments=1,
                    mat_name="Mat_Gold",
                )
            )
            for rz in (0.20, 0.44, 0.68):
                rot_r = (math.pi * 0.5, 0.0, 0.0) if sy < 0 else (-math.pi * 0.5, 0.0, 0.0)
                base_parts.append(
                    _create_rivet_stud(f"CRivet_{sx}_{sy}_{rz}", (sx * 0.722, sy * 0.530, rz), rot_r)
                )

    for bx in (-0.41, 0.41):
        for sy in (-1.0, 1.0):
            base_parts.append(
                create_beveled_box(
                    f"VertStrap_{bx}_{sy}",
                    (0.100, 0.030, 0.73),
                    center=(bx, sy * 0.516, 0.435),
                    bevel=0.006,
                    segments=1,
                    mat_name="Mat_Gold",
                )
            )
            for rz in (0.20, 0.44, 0.68):
                rot_r = (math.pi * 0.5, 0.0, 0.0) if sy < 0 else (-math.pi * 0.5, 0.0, 0.0)
                base_parts.append(
                    _create_rivet_stud(f"VRivet_{bx}_{sy}_{rz}", (bx, sy * 0.530, rz), rot_r)
                )

    # Side carry rings tucked neatly flush with 1.60m overall width (outer X = ±0.80m!)
    for sx in (-1.0, 1.0):
        rot_side = (0.0, math.pi * 0.5, 0.0) if sx > 0 else (0.0, -math.pi * 0.5, 0.0)
        base_parts.append(
            create_lathe(
                f"RingRosette_{sx}",
                [(0.10, 0.0), (0.10, 0.016), (0.068, 0.028), (0.005, 0.030)],
                segments=8,
                axis="Z",
                mat_name="Mat_Gold",
                location=(sx * 0.762, 0.0, 0.48),
                rot=rot_side,
            )
        )
        ring_pts = []
        for k in range(10):
            a = (2.0 * math.pi * k) / 10.0
            ry = math.sin(a) * 0.115
            rz = 0.375 + math.cos(a) * 0.115
            rx = sx * (0.778 + 0.010 * (1.0 - math.cos(a)) * 0.5)
            ring_pts.append((rx, ry, rz))
        base_parts.append(create_tube(f"CarryRing_{sx}", ring_pts, 0.019, segments=5, mat_name="Mat_Gold", closed_loop=True))

    # Rear brass hinge knuckles (base half, centered right on axis Y=+0.52, Z=0.80)
    for hx in (-0.41, 0.41):
        for seg_dx in (-0.062, 0.062):
            base_parts.append(
                create_lathe(
                    f"BaseHingeKnuckle_{hx}_{seg_dx}",
                    [(0.032, -0.022), (0.032, 0.022)],
                    segments=8,
                    axis="X",
                    mat_name="Mat_Gold",
                    location=(hx + seg_dx, 0.52, 0.80),
                )
            )
        base_parts.append(
            create_lathe(
                f"BaseHingePin_{hx}",
                [(0.016, -0.100), (0.016, 0.100)],
                segments=6,
                axis="X",
                mat_name="Mat_DarkMetal",
                location=(hx, 0.52, 0.80),
            )
        )

    # Ornate Front Lockplate at Blender Y = -0.55 (glTF +Z) with glowing Mat_Gem jewel!
    base_parts.append(
        create_beveled_prism(
            "LockEscutcheon",
            n_sides=6,
            r_bottom=0.160,
            r_top=0.148,
            height=0.036,
            center=(0.0, -0.514, 0.64),
            rot=(math.pi * 0.5, 0.0, math.pi / 6.0),
            bevel=0.010,
            segments=2,
            bevel_angle_deg=35.0,
            mat_name="Mat_Gold",
        )
    )
    base_parts.append(
        create_beveled_box("LockKeyhole", (0.034, 0.018, 0.070), center=(0.0, -0.546, 0.565), bevel=0.004, segments=1, mat_name="Mat_DarkMetal")
    )
    base_parts.append(
        create_beveled_prism(
            "LockGemJewel",
            n_sides=8,
            r_bottom=0.068,
            r_top=0.044,
            height=0.024,
            tip_height=0.018,
            center=(0.0, -0.542, 0.665),
            rot=(math.pi * 0.5, 0.0, math.pi / 8.0),
            bevel=0.005,
            segments=2,
            bevel_angle_deg=30.0,
            mat_name="Mat_Gem",
        )
    )

    chest_base = join_objects(base_parts, "ChestBase", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    chest_base.location = (0.0, 0.0, 0.0)

    # --- CHEST LID (built in LOCAL HINGE SPACE where (0,0,0) = hinge axis!) ---
    # Local Y spans 0.0 (rear hinge) to -1.03 (front lip).
    # Local Z spans 0.0 (sealing rim) up to +0.45 (dome apex -> world Z = 1.25m!).
    # Rotating ChestLid.rotation.x = -1.55 in glTF opens lid cleanly backward with ZERO clipping!
    lid_span_y = 1.03
    dome_inner_h = 0.375

    lid_parts.append(
        _create_arched_band(
            "LidOakShell",
            x_center=0.0,
            width_x=1.48,
            y_span=lid_span_y,
            arch_h=dome_inner_h,
            thickness=0.046,
            y_steps=10,
            mat_name="Mat_Wood",
        )
    )

    for stave_i in range(5):
        u_s = (stave_i + 1) / 6.0
        th = u_s * math.pi
        sy = -lid_span_y * 0.5 + (lid_span_y * 0.52) * math.cos(th)
        sz = (dome_inner_h + 0.044) * math.sin(th)
        pitch = -(th - math.pi * 0.5)
        lid_parts.append(
            create_beveled_box(
                f"LidStaveRib_{stave_i}",
                (1.44, 0.130, 0.020),
                center=(0.0, sy, sz),
                bevel=0.006,
                segments=1,
                mat_name="Mat_Wood",
                rot=(pitch, 0.0, 0.0),
            )
        )

    for sx in (-1.0, 1.0):
        bm_end = bmesh.new()
        n_arc = 10
        x_in = sx * 0.68
        x_out = sx * 0.755
        if sx < 0:
            x_in, x_out = x_out, x_in
        inner_v = []
        outer_v = []
        for k in range(n_arc + 1):
            th = (k / n_arc) * math.pi
            ay = -lid_span_y * 0.5 + (lid_span_y * 0.5) * math.cos(th)
            az = (dome_inner_h + 0.042) * math.sin(th)
            inner_v.append(bm_end.verts.new(Vector((x_in, ay, max(0.0, az)))))
            outer_v.append(bm_end.verts.new(Vector((x_out, ay, max(0.0, az)))))
        bm_end.faces.new(tuple(outer_v))
        bm_end.faces.new(tuple(reversed(inner_v)))
        for k in range(n_arc):
            bm_end.faces.new((inner_v[k], outer_v[k], outer_v[k + 1], inner_v[k + 1]))
        bm_end.faces.new((inner_v[-1], outer_v[-1], outer_v[0], inner_v[0]))
        bmesh.ops.recalc_face_normals(bm_end, faces=bm_end.faces)
        end_obj = make_mesh_object(f"LidGable_{sx}", bm_end, mat_name="Mat_Wood", smooth=True)
        apply_modifiers_and_finish(end_obj, bevel_width=0.010, bevel_segments=1, bevel_angle_deg=35.0)
        lid_parts.append(end_obj)

    lid_parts.append(
        _create_arched_band(
            "LidInnerVelvet",
            x_center=0.0,
            width_x=1.32,
            y_span=lid_span_y - 0.14,
            arch_h=dome_inner_h - 0.032,
            thickness=0.022,
            y_steps=8,
            mat_name="Mat_Frame",
            y_offset=-0.07,
        )
    )
    lid_parts.append(create_beveled_box("LidGoldLipF", (1.54, 0.080, 0.034), center=(0.0, -1.005, 0.018), bevel=0.006, segments=1, mat_name="Mat_Gold"))
    lid_parts.append(create_beveled_box("LidGoldLipB", (1.54, 0.080, 0.034), center=(0.0, -0.025, 0.018), bevel=0.006, segments=1, mat_name="Mat_Gold"))
    lid_parts.append(create_beveled_box("LidGoldLipL", (0.080, 0.98, 0.034), center=(-0.725, -0.515, 0.018), bevel=0.006, segments=1, mat_name="Mat_Gold"))
    lid_parts.append(create_beveled_box("LidGoldLipR", (0.080, 0.98, 0.034), center=(0.725, -0.515, 0.018), bevel=0.006, segments=1, mat_name="Mat_Gold"))

    # 4 Curved Hammered Brass End-Straps & Inner Arch Bands (peaking at local Z = +0.445 -> world 1.245m!)
    for strap_x, strap_w in [(-0.725, 0.110), (-0.41, 0.100), (0.41, 0.100), (0.725, 0.110)]:
        lid_parts.append(
            _create_arched_band(
                f"LidBrassBand_{strap_x}",
                x_center=strap_x,
                width_x=strap_w,
                y_span=lid_span_y + 0.020,
                arch_h=dome_inner_h + 0.040,
                thickness=0.026,
                y_steps=10,
                mat_name="Mat_Gold",
                y_offset=0.010,
            )
        )
        for r_idx in range(1, 5):
            th = (r_idx / 5.0) * math.pi
            ry = -lid_span_y * 0.5 + (lid_span_y * 0.5 + 0.030) * math.cos(th)
            rz = (dome_inner_h + 0.062) * math.sin(th)
            tilt_x = -(th - math.pi * 0.5)
            lid_parts.append(
                _create_rivet_stud(f"LidRivet_{strap_x}_{r_idx}", (strap_x, ry, rz), (tilt_x, 0.0, 0.0), radius=0.019, height=0.012)
            )

    for hx in (-0.41, 0.41):
        lid_parts.append(
            create_lathe(
                f"LidHingeKnuckle_{hx}",
                [(0.033, -0.034), (0.033, 0.034)],
                segments=8,
                axis="X",
                mat_name="Mat_Gold",
                location=(hx, 0.0, 0.0),
            )
        )

    # Upper lock hasp curving down proudly over front brow (world Y = -0.545 -> glTF Z = +0.545!)
    lid_parts.append(
        create_beveled_box("LidLockHaspUpper", (0.135, 0.034, 0.155), center=(0.0, -1.045, 0.088), bevel=0.007, segments=1, mat_name="Mat_Gold")
    )
    lid_parts.append(
        create_beveled_prism(
            "LidLockHaspTip",
            n_sides=6,
            r_bottom=0.064,
            r_top=0.052,
            height=0.032,
            center=(0.0, -1.044, -0.005),
            rot=(math.pi * 0.5, 0.0, math.pi / 6.0),
            bevel=0.007,
            segments=1,
            bevel_angle_deg=35.0,
            mat_name="Mat_Gold",
        )
    )
    lid_parts.append(
        _create_rivet_stud("LidHaspStud", (0.0, -1.074, 0.08), (math.pi * 0.5, 0.0, 0.0), radius=0.022, height=0.012)
    )

    chest_lid = join_objects(lid_parts, "ChestLid", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    # CRITICAL HINGE PIVOT: Blender (0.0, +0.52, 0.80) -> glTF (0.0, 0.80, -0.52)
    chest_lid.location = (0.0, 0.52, 0.80)


# ==============================================================================
# 2. lush_bush_cluster.glb
#    Pixar botanical bush cluster (~2.4m W x 1.45m H x 2.1m D, bottom Y = -0.05m)
#    5-7 sculpted overlapping foliage puffs, mossy pebbles, berry & blossom buds
# ==============================================================================

def _create_bush_leaf_tuft(name, center, rot_euler, length=0.42, width=0.16):
    bm = bmesh.new()
    pts_top = [
        Vector((0.0, -width * 0.35, 0.02)),
        Vector((0.0, width * 0.35, 0.02)),
        Vector((length * 0.55, width * 0.52, 0.08)),
        Vector((length, 0.0, 0.02)),
        Vector((length * 0.55, -width * 0.52, 0.08)),
    ]
    thick = 0.024
    vt = [bm.verts.new(p) for p in pts_top]
    vb = [bm.verts.new(p - Vector((0.0, 0.0, thick))) for p in pts_top]
    bm.faces.new(tuple(vt))
    bm.faces.new(tuple(reversed(vb)))
    for i in range(len(vt)):
        inext = (i + 1) % len(vt)
        bm.faces.new((vt[i], vb[i], vb[inext], vt[inext]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = make_mesh_object(name, bm, mat_name="Mat_Canopy", location=center, smooth=True)
    obj.rotation_euler = rot_euler
    apply_modifiers_and_finish(obj, bevel_width=0.008, bevel_segments=1, bevel_angle_deg=50.0)
    return obj


def build_lush_bush_cluster():
    canopy_parts = []
    rock_parts = []
    accent_parts = []
    body_parts = []

    # 7 organically overlapping sculpted rounded Pixar foliage puffs (~2.4m W x 1.45m H x 2.1m D)
    puffs = [
        ("PuffCenterHero", (0.02, -0.04, 0.62), (0.68, 0.62, 0.66), 1.1, 0.08),
        ("PuffCrownTop", (-0.12, 0.08, 0.94), (0.48, 0.45, 0.48), 2.3, 0.07),
        ("PuffLeftMain", (-0.68, -0.06, 0.46), (0.56, 0.52, 0.50), 3.7, 0.09),
        ("PuffRightMain", (0.66, 0.05, 0.48), (0.58, 0.54, 0.52), 4.9, 0.08),
        ("PuffFrontLow", (-0.10, -0.60, 0.36), (0.52, 0.46, 0.42), 6.2, 0.09),
        ("PuffRearHigh", (0.20, 0.52, 0.56), (0.54, 0.48, 0.50), 7.5, 0.08),
        ("PuffSideAccent", (0.76, -0.44, 0.30), (0.40, 0.38, 0.36), 8.8, 0.08),
    ]
    for p_name, pos, rad, seed, amp in puffs:
        canopy_parts.append(
            create_sculpted_puff(p_name, pos, rad, subdivisions=2, mat_name="Mat_Canopy", seed=seed, lump_amp=amp, flatten_bottom=0.28)
        )

    # 8 stylized broad leaf tufts poking out to break silhouette
    leaf_specs = [
        ((-0.92, -0.35, 0.24), (0.15, -0.35, 2.65), 0.44, 0.16),
        ((0.92, -0.28, 0.26), (0.12, -0.30, 0.35), 0.42, 0.16),
        ((0.05, -0.90, 0.22), (0.10, -0.38, -1.55), 0.40, 0.15),
        ((-0.45, 0.72, 0.32), (0.10, -0.28, 2.05), 0.42, 0.15),
        ((0.62, 0.65, 0.34), (-0.12, -0.32, 0.95), 0.42, 0.15),
        ((-0.28, -0.20, 1.24), (0.20, -0.75, 2.2), 0.32, 0.13),
        ((0.18, 0.04, 1.22), (-0.15, -0.70, 0.65), 0.30, 0.12),
        ((-0.88, 0.30, 0.34), (0.08, -0.26, 2.95), 0.38, 0.14),
    ]
    for i, (pos, rot, ln, wd) in enumerate(leaf_specs):
        canopy_parts.append(_create_bush_leaf_tuft(f"LeafTuft_{i}", pos, rot, length=ln, width=wd))

    # 4 Tucked mossy beveled garden pebbles around base skirt
    pebble_specs = [
        ((-0.86, -0.62, 0.08), (0.28, 0.22, 0.16), (0.05, 0.08, 0.4)),
        ((0.64, -0.76, 0.06), (0.24, 0.19, 0.14), (-0.06, 0.04, 1.2)),
        ((-0.44, 0.80, 0.07), (0.25, 0.20, 0.15), (0.04, -0.05, 2.1)),
        ((0.96, 0.28, 0.07), (0.22, 0.18, 0.14), (-0.05, -0.06, 0.8)),
    ]
    for i, (pos, rad, rot) in enumerate(pebble_specs):
        rock_parts.append(
            create_sculpted_puff(f"MossPebble_{i}", pos, rad, subdivisions=1, mat_name="Mat_Rock", seed=10.0 + i * 1.7, lump_amp=0.14, flatten_bottom=0.35, rot=rot)
        )

    # Bright stylized berry clusters (Mat_Body) & sunny blossom buds (Mat_Accent)
    berries = [
        (-0.56, -0.52, 0.72), (-0.49, -0.55, 0.75), (-0.54, -0.58, 0.66),
        (0.58, -0.44, 0.78), (0.65, -0.40, 0.74), (0.60, -0.48, 0.70),
        (0.18, 0.66, 0.92), (0.25, 0.62, 0.88),
        (-0.88, 0.12, 0.66), (-0.84, 0.19, 0.62),
    ]
    for i, bpos in enumerate(berries):
        body_parts.append(
            create_sculpted_puff(f"Berry_{i}", bpos, (0.058, 0.058, 0.058), subdivisions=1, mat_name="Mat_Body", seed=i * 0.9, lump_amp=0.04)
        )

    blossoms = [
        (0.14, -0.48, 1.02),
        (-0.34, -0.18, 1.26),
        (0.84, 0.18, 0.78),
        (-0.76, -0.22, 0.78),
        (0.08, 0.42, 1.12),
        (0.46, -0.68, 0.56),
    ]
    for i, fpos in enumerate(blossoms):
        accent_parts.append(
            create_beveled_prism(
                f"BlossomBud_{i}",
                n_sides=5,
                r_bottom=0.068,
                r_top=0.095,
                height=0.055,
                tip_height=0.032,
                center=fpos,
                rot=(0.35 * math.sin(i * 1.4), 0.35 * math.cos(i * 1.7), i * 0.9),
                bevel=0.012,
                segments=1,
                bevel_angle_deg=42.0,
                mat_name="Mat_Accent",
            )
        )

    join_objects(canopy_parts, "BushFoliage", bake_all_origin=True, weighted_normal=False)
    join_objects(rock_parts, "BushPebbles", bake_all_origin=True, weighted_normal=True)
    join_objects(body_parts, "BushBerries", bake_all_origin=True, weighted_normal=False)
    join_objects(accent_parts, "BushBlossoms", bake_all_origin=True, weighted_normal=False)
    ground_scene_meshes(-0.05)


# ==============================================================================
# 3. golden_fountain_hero.glb
#    10.2m dia outer octagonal/circular carved Mat_Stone + Mat_Gold fountain basin,
#    ~3.8m tall tiered central pedestal & ornate upper overflow bowls, decorative spouts,
#    -0.08m embedded base skirt; water/crystal/splashes left empty!
# ==============================================================================

def build_golden_fountain_hero():
    stone_parts = []
    gold_parts = []

    # Outer carved circular/16-gon stepped stone basin with -0.08m embedded skirt (outer dia = 10.2m -> R = 5.10m)
    # Hollow real pool basin (inner floor Z = 0.20, inner wall R = 4.35, outer lip Z = 0.86)
    basin_profile = [
        (0.02, -0.08),
        (5.10, -0.08),
        (5.10, 0.14),
        (4.96, 0.18),
        (4.90, 0.72),
        (5.04, 0.78),
        (5.04, 0.88),
        (4.86, 0.92),
        (4.42, 0.92),
        (4.32, 0.86),
        (4.32, 0.24),
        (1.62, 0.20),
        (0.02, 0.20),
    ]
    stone_parts.append(
        create_lathe(
            "OuterFountainBasin",
            basin_profile,
            segments=20,
            axis="Z",
            mat_name="Mat_Stone",
            bevel_width=0.022,
            bevel_segments=1,
            bevel_angle_deg=44.0,
        )
    )

    # Gleaming Gold outer rim collar + inner basin dado ring
    gold_parts.append(
        create_lathe(
            "BasinGoldLip",
            [(4.48, 0.91), (4.82, 0.91), (4.84, 0.945), (4.46, 0.945)],
            segments=20,
            axis="Z",
            mat_name="Mat_Gold",
            closed_ring=True,
        )
    )
    gold_parts.append(
        create_lathe(
            "BasinGoldSkirtBand",
            [(4.91, 0.24), (4.98, 0.26), (4.98, 0.34), (4.91, 0.36)],
            segments=20,
            axis="Z",
            mat_name="Mat_Gold",
            closed_ring=True,
        )
    )

    # 8 Radial Carved Buttress Piers + Golden Ornamental Medallions around outer wall
    for i in range(8):
        ang = (2.0 * math.pi * i) / 8.0
        ca, sa = math.cos(ang), math.sin(ang)
        stone_parts.append(
            create_beveled_box(
                f"ButtressPier_{i}",
                (0.56, 0.44, 0.96),
                center=(ca * 4.86, sa * 4.86, 0.44),
                bevel=0.032,
                segments=2,
                mat_name="Mat_Stone",
                rot=(0.0, 0.0, ang + math.pi * 0.5),
            )
        )
        # Gold crest cap atop each pier
        gold_parts.append(
            create_beveled_box(
                f"PierGoldCap_{i}",
                (0.62, 0.50, 0.08),
                center=(ca * 4.86, sa * 4.86, 0.94),
                bevel=0.018,
                segments=2,
                mat_name="Mat_Gold",
                rot=(0.0, 0.0, ang + math.pi * 0.5),
            )
        )
        # Gold round medallion on outer face
        gold_parts.append(
            create_lathe(
                f"PierMedallion_{i}",
                [(0.18, 0.0), (0.18, 0.03), (0.12, 0.06), (0.005, 0.07)],
                segments=10,
                axis="Z",
                mat_name="Mat_Gold",
                location=(ca * 5.08, sa * 5.08, 0.54),
                rot=(math.pi * 0.5, 0.0, ang - math.pi * 0.5),
            )
        )

    # Tiered Central Carved Pedestal (Z = 0.18..1.72)
    stone_parts.append(
        create_lathe(
            "CentralPedestalPlinth",
            [
                (1.66, 0.18),
                (1.62, 0.48),
                (1.36, 0.56),
                (1.28, 0.88),
                (0.98, 0.98),
                (0.84, 1.12),
                (0.02, 1.12),
            ],
            segments=8,
            axis="Z",
            mat_name="Mat_Stone",
            bevel_width=0.022,
            bevel_segments=2,
            bevel_angle_deg=44.0,
            phase_angle=math.pi / 8.0,
        )
    )
    # Fluted lower marble column shaft (Z = 1.08..1.74)
    stone_parts.append(
        create_beveled_prism(
            "PedestalFlutedLower",
            n_sides=16,
            r_bottom=0.76,
            r_top=0.64,
            height=0.68,
            center=(0.0, 0.0, 1.08),
            bevel=0.0,
            mat_name="Mat_Stone",
            flute_ratio=0.88,
        )
    )
    gold_parts.append(
        create_lathe(
            "PedestalGoldCollar1",
            [(0.64, 1.04), (0.86, 1.07), (0.86, 1.16), (0.64, 1.19)],
            segments=16,
            axis="Z",
            mat_name="Mat_Gold",
            closed_ring=True,
        )
    )

    # Lower Ornate Overflow Bowl (R = 2.15m, hollow concave top at Z = 1.70..2.18, empty for water!)
    lower_bowl_prof = [
        (0.62, 1.66),
        (1.05, 1.72),
        (1.68, 1.84),
        (2.14, 2.04),
        (2.18, 2.16),
        (2.04, 2.18),
        (1.94, 2.10),
        (1.42, 1.94),
        (0.54, 1.92),
    ]
    stone_parts.append(
        create_lathe(
            "LowerOverflowBowl",
            lower_bowl_prof,
            segments=20,
            axis="Z",
            mat_name="Mat_Stone",
            bevel_width=0.018,
            bevel_segments=2,
            bevel_angle_deg=45.0,
        )
    )
    gold_parts.append(
        create_lathe(
            "LowerBowlGoldRim",
            [(2.03, 2.15), (2.21, 2.14), (2.22, 2.20), (2.02, 2.21)],
            segments=20,
            axis="Z",
            mat_name="Mat_Gold",
            closed_ring=True,
        )
    )

    # Upper Fluted Pedestal Column (Z = 1.90..2.94)
    stone_parts.append(
        create_beveled_prism(
            "PedestalFlutedUpper",
            n_sides=14,
            r_bottom=0.52,
            r_top=0.40,
            height=1.04,
            center=(0.0, 0.0, 1.90),
            bevel=0.0,
            mat_name="Mat_Stone",
            flute_ratio=0.87,
        )
    )
    gold_parts.append(
        create_lathe(
            "PedestalGoldCollar2",
            [(0.40, 2.02), (0.58, 2.06), (0.58, 2.14), (0.40, 2.18)],
            segments=16,
            axis="Z",
            mat_name="Mat_Gold",
            closed_ring=True,
        )
    )

    # Upper Ornate Overflow Bowl (R = 1.26m, Z = 2.88..3.28, hollow top empty for water!)
    upper_bowl_prof = [
        (0.38, 2.86),
        (0.76, 2.94),
        (1.24, 3.12),
        (1.28, 3.26),
        (1.16, 3.28),
        (1.08, 3.20),
        (0.72, 3.08),
        (0.32, 3.06),
    ]
    stone_parts.append(
        create_lathe(
            "UpperOverflowBowl",
            upper_bowl_prof,
            segments=18,
            axis="Z",
            mat_name="Mat_Stone",
            bevel_width=0.014,
            bevel_segments=2,
            bevel_angle_deg=45.0,
        )
    )
    gold_parts.append(
        create_lathe(
            "UpperBowlGoldRim",
            [(1.15, 3.25), (1.30, 3.24), (1.31, 3.30), (1.14, 3.30)],
            segments=18,
            axis="Z",
            mat_name="Mat_Gold",
            closed_ring=True,
        )
    )

    # Crown Finial Pedestal Cradle (Z = 3.05..3.80m — open lotus cradle at summit for procedural crystal!)
    stone_parts.append(
        create_lathe(
            "CrownPedestal",
            [(0.34, 3.05), (0.30, 3.38), (0.44, 3.52), (0.38, 3.60), (0.02, 3.58)],
            segments=12,
            axis="Z",
            mat_name="Mat_Stone",
        )
    )
    gold_parts.append(
        create_lathe(
            "CrownLotusCup",
            [(0.28, 3.52), (0.48, 3.62), (0.52, 3.78), (0.44, 3.80), (0.34, 3.66), (0.16, 3.58)],
            segments=12,
            axis="Z",
            mat_name="Mat_Gold",
            closed_ring=True,
        )
    )
    # 6 upward curving lotus cradle petals peaking at ~3.80m
    for k in range(6):
        ang = (2.0 * math.pi * k) / 6.0
        ca, sa = math.cos(ang), math.sin(ang)
        gold_parts.append(
            create_tube(
                f"CrownPetal_{k}",
                [
                    (ca * 0.30, sa * 0.30, 3.54),
                    (ca * 0.44, sa * 0.44, 3.68),
                    (ca * 0.48, sa * 0.48, 3.80),
                ],
                [0.055, 0.045, 0.026],
                segments=6,
                mat_name="Mat_Gold",
            )
        )

    # 8 Ornate Curved Golden Decorative Water Spouts (4 lower + 4 upper)
    for k in range(4):
        ang = (2.0 * math.pi * k) / 4.0 + math.pi * 0.25
        ca, sa = math.cos(ang), math.sin(ang)
        gold_parts.append(
            create_tube(
                f"LowerSpout_{k}",
                [
                    (ca * 0.68, sa * 0.68, 1.56),
                    (ca * 1.18, sa * 1.18, 1.54),
                    (ca * 1.48, sa * 1.48, 1.42),
                    (ca * 1.58, sa * 1.58, 1.30),
                ],
                [0.10, 0.085, 0.072, 0.058],
                segments=8,
                mat_name="Mat_Gold",
            )
        )
        # Upper spout staggered by 45 deg
        ang_u = (2.0 * math.pi * k) / 4.0
        cau, sau = math.cos(ang_u), math.sin(ang_u)
        gold_parts.append(
            create_tube(
                f"UpperSpout_{k}",
                [
                    (cau * 0.42, sau * 0.42, 2.74),
                    (cau * 0.78, sau * 0.78, 2.72),
                    (cau * 0.98, sau * 0.98, 2.62),
                ],
                [0.072, 0.060, 0.048],
                segments=7,
                mat_name="Mat_Gold",
            )
        )

    join_objects(stone_parts, "FountainMarble", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    join_objects(gold_parts, "FountainGoldTrim", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)


# ==============================================================================
# 4. morph_pad_hero.glb
#    9.4m diameter (R=4.70m), 0.42m tall stepped beveled stone platform with -0.08m skirt,
#    7 crisp recessed concentric rainbow ring grooves accented with Mat_Gold inlay pins,
#    and 4 low sculpted rune-corner bolsters.
# ==============================================================================

def build_morph_pad_hero():
    stone_parts = []
    gold_parts = []
    glow_parts = []

    # Build stepped dais profile with 7 crisp recessed concentric ring grooves!
    # Outer skirt: R=4.70 at Z=-0.08 -> step1 R=4.55..4.28 at Z=0.22 -> upper deck R=4.18 at Z=0.42
    # 7 grooves centered at radii: 3.68, 3.24, 2.80, 2.36, 1.92, 1.48, 1.04 (width 0.14m, depth 0.038m)
    prof = [
        (0.02, -0.08),
        (4.70, -0.08),
        (4.70, 0.08),
        (4.56, 0.14),
        (4.52, 0.24),
        (4.28, 0.26),
        (4.18, 0.40),
        (4.12, 0.42),
    ]
    groove_radii = [3.68, 3.24, 2.80, 2.36, 1.92, 1.48, 1.04]
    hw = 0.075
    g_depth = 0.038
    for gr in groove_radii:
        prof.extend([
            (gr + hw + 0.025, 0.42),
            (gr + hw, 0.42 - g_depth),
            (gr - hw, 0.42 - g_depth),
            (gr - hw - 0.025, 0.42),
        ])
    prof.append((0.02, 0.42))

    stone_parts.append(
        create_lathe(
            "MorphDaisStone",
            prof,
            segments=24,
            axis="Z",
            mat_name="Mat_Stone",
            bevel_width=0.0,
        )
    )

    # Outer beveled gold curb ring + 7 concentric recessed gold inlay trim lips inside grooves
    gold_parts.append(
        create_lathe(
            "DaisOuterGoldRing",
            [(4.14, 0.405), (4.22, 0.405), (4.22, 0.430), (4.14, 0.430)],
            segments=24,
            axis="Z",
            mat_name="Mat_Gold",
            closed_ring=True,
        )
    )
    for g_idx, gr in enumerate(groove_radii):
        # Subtle recessed glowing ring bar nestled cleanly in the bottom of each of the 7 grooves
        glow_parts.append(
            create_lathe(
                f"GrooveBar_{g_idx}",
                [(gr - 0.052, 0.384), (gr + 0.052, 0.384), (gr + 0.046, 0.406), (gr - 0.046, 0.406)],
                segments=24,
                axis="Z",
                mat_name="Mat_Glow",
                closed_ring=True,
            )
        )
        # Radial Mat_Gold inlay pins bridging each concentric stone band (8 compass rays)
        n_pins = 8 if g_idx < 4 else 4
        for p in range(n_pins):
            ang = (2.0 * math.pi * p) / n_pins + (math.pi / 8.0 if g_idx % 2 else 0.0)
            ca, sa = math.cos(ang), math.sin(ang)
            gold_parts.append(
                create_beveled_box(
                    f"GoldPin_{g_idx}_{p}",
                    (0.11, 0.21, 0.032),
                    center=(ca * gr, sa * gr, 0.415),
                    bevel=0.006,
                    segments=1,
                    mat_name="Mat_Gold",
                    rot=(0.0, 0.0, ang + math.pi * 0.5),
                )
            )

    # Central sculpted arcane gold + glow medallion flush on dais center
    gold_parts.append(
        create_lathe(
            "CenterMedallionRing",
            [(0.52, 0.41), (0.72, 0.41), (0.70, 0.445), (0.54, 0.445)],
            segments=16,
            axis="Z",
            mat_name="Mat_Gold",
            closed_ring=True,
        )
    )
    glow_parts.append(
        create_beveled_prism(
            "CenterMedallionCore",
            n_sides=8,
            r_bottom=0.50,
            r_top=0.42,
            height=0.030,
            center=(0.0, 0.0, 0.412),
            bevel=0.008,
            segments=1,
            bevel_angle_deg=40.0,
            mat_name="Mat_Glow",
        )
    )

    # 4 Low Sculpted Rune-Corner Bolsters at 45°, 135°, 225°, 315° (drivable low shoulders)
    for i in range(4):
        ang = math.pi * 0.25 + i * math.pi * 0.5
        ca, sa = math.cos(ang), math.sin(ang)
        rot_z = ang + math.pi * 0.5
        # Low sloped beveled stone bolster
        stone_parts.append(
            create_beveled_box(
                f"RuneBolsterBase_{i}",
                (1.12, 0.68, 0.56),
                center=(ca * 4.24, sa * 4.24, 0.22),
                bevel=0.045,
                segments=2,
                mat_name="Mat_Stone",
                rot=(0.0, 0.0, rot_z),
            )
        )
        stone_parts.append(
            create_beveled_box(
                f"RuneBolsterCap_{i}",
                (0.86, 0.48, 0.14),
                center=(ca * 4.28, sa * 4.28, 0.52),
                bevel=0.032,
                segments=2,
                mat_name="Mat_Stone",
                rot=(0.0, 0.0, rot_z),
            )
        )
        # Gold corner trim brackets + inlaid luminous rune bar
        gold_parts.append(
            create_beveled_box(
                f"BolsterGoldTrim_{i}",
                (0.94, 0.54, 0.055),
                center=(ca * 4.28, sa * 4.28, 0.46),
                bevel=0.012,
                segments=2,
                mat_name="Mat_Gold",
                rot=(0.0, 0.0, rot_z),
            )
        )
        glow_parts.append(
            create_beveled_box(
                f"BolsterRuneInlay_{i}",
                (0.56, 0.18, 0.036),
                center=(ca * 4.28, sa * 4.28, 0.59),
                bevel=0.008,
                segments=1,
                mat_name="Mat_Glow",
                rot=(0.0, 0.0, rot_z),
            )
        )

    join_objects(stone_parts, "MorphPadStone", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=50.0)
    join_objects(gold_parts, "MorphPadGold", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    join_objects(glow_parts, "MorphPadGlow", bake_all_origin=True, weighted_normal=False)


# ==============================================================================
# 5. weight_pad_hero.glb
#    6.8m outer diameter (R=3.40m matching 3.4m trigger radius),
#    beveled octagonal Mat_Stone & Mat_Gold frame, inner recessed rune scale ring,
#    4 glowing Mat_Gem / Mat_Headlight crystal corner sconces, -0.06m base skirt.
# ==============================================================================

def build_weight_pad_hero():
    stone_parts = []
    gold_parts = []
    dark_parts = []
    gem_parts = []
    headlight_parts = []

    # Octagonal stepped beveled stone frame with -0.06m base skirt (exact 6.80m outer diameter -> R=3.40m)
    stone_parts.append(
        create_lathe(
            "WeightOctagonFrame",
            [
                (0.02, -0.06),
                (3.40, -0.06),
                (3.40, 0.05),
                (3.04, 0.22),
                (2.44, 0.22),
                (2.38, 0.14),
                (0.02, 0.14),
            ],
            segments=8,
            axis="Z",
            mat_name="Mat_Stone",
            bevel_width=0.022,
            bevel_segments=2,
            bevel_angle_deg=42.0,
            phase_angle=0.0,
        )
    )

    # Heavy bolted octagonal Mat_Gold bezel collar framing the recessed weighing platen
    gold_parts.append(
        create_lathe(
            "WeightGoldBezel",
            [(2.42, 0.20), (2.90, 0.20), (2.86, 0.255), (2.46, 0.255)],
            segments=8,
            axis="Z",
            mat_name="Mat_Gold",
            closed_ring=True,
            bevel_width=0.012,
            bevel_segments=2,
            bevel_angle_deg=40.0,
            phase_angle=0.0,
        )
    )

    # Dark mechanical shadow groove / scale piston gap ring around inner platen
    dark_parts.append(
        create_lathe(
            "WeightHydraulicGap",
            [(2.14, 0.14), (2.38, 0.14), (2.38, 0.195), (2.14, 0.195)],
            segments=16,
            axis="Z",
            mat_name="Mat_DarkMetal",
            closed_ring=True,
        )
    )

    # Inner recessed beveled stone scale platen with carved concentric rune scale ring groove
    stone_parts.append(
        create_lathe(
            "WeightInnerPlaten",
            [
                (0.02, 0.14),
                (2.16, 0.14),
                (2.16, 0.215),
                (2.10, 0.235),
                (1.74, 0.235),
                (1.70, 0.195),
                (1.48, 0.195),
                (1.44, 0.235),
                (0.02, 0.235),
            ],
            segments=24,
            axis="Z",
            mat_name="Mat_Stone",
        )
    )

    # Inner recessed rune scale gold ring + 8 compass scale ticks + center balance medallion
    gold_parts.append(
        create_lathe(
            "RuneScaleRing",
            [(1.50, 0.20), (1.68, 0.20), (1.66, 0.228), (1.52, 0.228)],
            segments=24,
            axis="Z",
            mat_name="Mat_Gold",
            closed_ring=True,
        )
    )
    for k in range(8):
        ang = (2.0 * math.pi * k) / 8.0
        ca, sa = math.cos(ang), math.sin(ang)
        gold_parts.append(
            create_beveled_box(
                f"ScaleTick_{k}",
                (0.11, 0.34, 0.032),
                center=(ca * 1.90, sa * 1.90, 0.232),
                bevel=0.007,
                segments=1,
                mat_name="Mat_Gold",
                rot=(0.0, 0.0, ang + math.pi * 0.5),
            )
        )
    gold_parts.append(
        create_lathe(
            "CenterScaleHub",
            [(0.02, 0.23), (0.64, 0.23), (0.58, 0.265), (0.02, 0.265)],
            segments=12,
            axis="Z",
            mat_name="Mat_Gold",
        )
    )
    gem_parts.append(
        create_beveled_prism(
            "CenterScaleGem",
            n_sides=8,
            r_bottom=0.34,
            r_top=0.22,
            height=0.038,
            center=(0.0, 0.0, 0.258),
            bevel=0.008,
            segments=1,
            bevel_angle_deg=38.0,
            mat_name="Mat_Gem",
        )
    )

    # 4 Glowing Mat_Gem / Mat_Headlight Crystal Corner Sconces at 45°, 135°, 225°, 315°
    for i in range(4):
        ang = math.pi * 0.25 + i * math.pi * 0.5
        ca, sa = math.cos(ang), math.sin(ang)
        sx, sy = ca * 2.94, sa * 2.94
        # Stone + Gold sconce pedestal
        stone_parts.append(
            create_beveled_prism(
                f"SconceBase_{i}",
                n_sides=6,
                r_bottom=0.34,
                r_top=0.25,
                height=0.28,
                center=(sx, sy, 0.04),
                bevel=0.018,
                segments=2,
                bevel_angle_deg=42.0,
                mat_name="Mat_Stone",
            )
        )
        gold_parts.append(
            create_lathe(
                f"SconceCradle_{i}",
                [(0.26, 0.28), (0.28, 0.34), (0.18, 0.38), (0.02, 0.36)],
                segments=6,
                axis="Z",
                mat_name="Mat_Gold",
                location=(sx, sy, 0.0),
            )
        )
        # Main faceted glowing crystal prism (Mat_Gem) + inner beacon tip (Mat_Headlight)
        gem_parts.append(
            create_beveled_prism(
                f"SconceCrystal_{i}",
                n_sides=6,
                r_bottom=0.14,
                r_top=0.12,
                height=0.18,
                tip_height=0.11,
                center=(sx, sy, 0.35),
                bevel=0.012,
                segments=2,
                bevel_angle_deg=35.0,
                mat_name="Mat_Gem",
            )
        )
        headlight_parts.append(
            create_beveled_prism(
                f"SconceBeacon_{i}",
                n_sides=6,
                r_bottom=0.072,
                r_top=0.055,
                height=0.09,
                tip_height=0.065,
                center=(sx, sy, 0.51),
                bevel=0.006,
                segments=1,
                bevel_angle_deg=38.0,
                mat_name="Mat_Headlight",
            )
        )

    join_objects(stone_parts, "WeightPadStone", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=50.0)
    join_objects(gold_parts, "WeightPadGold", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    join_objects(dark_parts, "WeightPadMechanism", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    join_objects(gem_parts, "WeightPadGems", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=40.0)
    join_objects(headlight_parts, "WeightPadBeacons", bake_all_origin=True, weighted_normal=False)


# ==============================================================================
# 6. bounce_pad_hero.glb
#    Musical spring cushion (3.8m dia -> R=1.90m, 0.85m tall):
#    sturdy beveled Mat_DarkMetal / Mat_Gold ring base, coiled Pixar helical spring struts,
#    cushioned bouncy Mat_Body rim, raised beveled 5-point Mat_Accent star medallion on top.
# ==============================================================================

def _create_5_point_star(name, r_outer, r_inner, z_base, z_edge, z_peak, mat_name="Mat_Accent"):
    """Build a crisp raised beveled 5-point 3D faceted star medallion."""
    bm = bmesh.new()
    n_pts = 10
    bot_ring = []
    top_ring = []
    for k in range(n_pts):
        ang = (2.0 * math.pi * k) / n_pts - math.pi * 0.5
        r = r_outer if (k % 2 == 0) else r_inner
        ca, sa = math.cos(ang), math.sin(ang)
        bot_ring.append(bm.verts.new(Vector((ca * r, sa * r, z_base))))
        top_ring.append(bm.verts.new(Vector((ca * r * 0.94, sa * r * 0.94, z_edge))))

    # Center raised apex ring (small 5-gon plateau so bevel works smoothly without pinch)
    peak_ring = []
    for k in range(n_pts):
        ang = (2.0 * math.pi * k) / n_pts - math.pi * 0.5
        r = 0.08 if (k % 2 == 0) else 0.05
        peak_ring.append(bm.verts.new(Vector((math.cos(ang) * r, math.sin(ang) * r, z_peak))))

    for k in range(n_pts):
        kn = (k + 1) % n_pts
        bm.faces.new((bot_ring[k], bot_ring[kn], top_ring[kn], top_ring[k]))
        bm.faces.new((top_ring[k], top_ring[kn], peak_ring[kn], peak_ring[k]))

    bm.faces.new(tuple(reversed(bot_ring)))
    bm.faces.new(tuple(peak_ring))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = make_mesh_object(name, bm, mat_name=mat_name, smooth=True)
    apply_modifiers_and_finish(obj, bevel_width=0.018, bevel_segments=2, bevel_angle_deg=28.0)
    return obj


def build_bounce_pad_hero():
    dark_parts = []
    gold_parts = []
    body_parts = []
    accent_parts = []

    # Sturdy beveled Mat_DarkMetal anchor ring base (R=1.90m -> 3.8m dia, Z=0.0..0.22m)
    dark_parts.append(
        create_lathe(
            "BounceBasePlate",
            [
                (0.02, 0.0),
                (1.90, 0.0),
                (1.90, 0.08),
                (1.74, 0.16),
                (1.62, 0.22),
                (0.02, 0.22),
            ],
            segments=24,
            axis="Z",
            mat_name="Mat_DarkMetal",
            bevel_width=0.018,
            bevel_segments=2,
            bevel_angle_deg=44.0,
        )
    )
    # Gleaming gold base ring collar + 8 perimeter bolted anchor lugs
    gold_parts.append(
        create_lathe(
            "BounceBaseGoldCollar",
            [(1.52, 0.18), (1.72, 0.18), (1.70, 0.24), (1.54, 0.24)],
            segments=24,
            axis="Z",
            mat_name="Mat_Gold",
            closed_ring=True,
        )
    )
    for k in range(8):
        ang = (2.0 * math.pi * k) / 8.0
        ca, sa = math.cos(ang), math.sin(ang)
        dark_parts.append(
            create_beveled_box(
                f"BaseLug_{k}",
                (0.28, 0.24, 0.15),
                center=(ca * 1.78, sa * 1.78, 0.075),
                bevel=0.018,
                segments=2,
                mat_name="Mat_DarkMetal",
                rot=(0.0, 0.0, ang),
            )
        )
        gold_parts.append(
            _create_rivet_stud(f"LugBolt_{k}", (ca * 1.80, sa * 1.80, 0.15), (0.0, 0.0, 0.0), radius=0.052, height=0.032)
        )

    # Coiled Pixar Helical Spring Struts (1 chunky hero central coil + 4 outer satellite coils)
    gold_parts.append(
        create_helical_spring(
            "CenterHeroSpring",
            center_xy=(0.0, 0.0),
            z0=0.20,
            z1=0.56,
            helix_r=0.58,
            wire_r=0.068,
            turns=3.0,
            steps=32,
            tube_segs=6,
            mat_name="Mat_Gold",
        )
    )
    for k in range(4):
        ang = (2.0 * math.pi * k) / 4.0 + math.pi * 0.25
        sx, sy = math.cos(ang) * 1.18, math.sin(ang) * 1.18
        gold_parts.append(
            create_helical_spring(
                f"SatelliteSpring_{k}",
                center_xy=(sx, sy),
                z0=0.20,
                z1=0.56,
                helix_r=0.22,
                wire_r=0.044,
                turns=3.0,
                steps=22,
                tube_segs=5,
                mat_name="Mat_Gold",
            )
        )
        # Spring socket cups top & bottom
        dark_parts.append(
            create_lathe(
                f"SpringCupBot_{k}",
                [(0.28, 0.20), (0.28, 0.25), (0.02, 0.25)],
                segments=10,
                axis="Z",
                mat_name="Mat_DarkMetal",
                location=(sx, sy, 0.0),
            )
        )

    # Cushioned bouncy Mat_Body drum rim & trampoline top (R=1.74m, Z=0.52..0.77m)
    cushion_prof = [
        (0.02, 0.52),
        (1.48, 0.52),
        (1.68, 0.56),
        (1.76, 0.64),
        (1.74, 0.72),
        (1.58, 0.77),
        (1.22, 0.775),
        (0.02, 0.785),
    ]
    body_parts.append(
        create_lathe(
            "BounceCushionDrum",
            cushion_prof,
            segments=24,
            axis="Z",
            mat_name="Mat_Body",
        )
    )
    # Glossy golden belt ring wrapping the cushion bumper equator + inner star halo ring
    gold_parts.append(
        create_lathe(
            "CushionGoldBelt",
            [(1.73, 0.61), (1.79, 0.625), (1.79, 0.675), (1.73, 0.69)],
            segments=24,
            axis="Z",
            mat_name="Mat_Gold",
            closed_ring=True,
        )
    )
    gold_parts.append(
        create_lathe(
            "StarHaloRing",
            [(1.16, 0.765), (1.26, 0.765), (1.24, 0.798), (1.18, 0.798)],
            segments=24,
            axis="Z",
            mat_name="Mat_Gold",
            closed_ring=True,
        )
    )

    # Raised beveled 5-point Mat_Accent star medallion on top (peaking right at Z = 0.85m!)
    accent_parts.append(
        _create_5_point_star(
            "BounceTopStar",
            r_outer=1.10,
            r_inner=0.46,
            z_base=0.765,
            z_edge=0.815,
            z_peak=0.850,
            mat_name="Mat_Accent",
        )
    )

    join_objects(dark_parts, "BouncePadBase", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    join_objects(gold_parts, "BouncePadSprings", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=60.0)
    join_objects(body_parts, "BouncePadCushion", bake_all_origin=True, weighted_normal=False)
    join_objects(accent_parts, "BouncePadStar", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=45.0)
    ground_scene_meshes(0.0)


# ==============================================================================
# 7. numberblob_hero.glb
#    Adorable chubby Pixar Numberblob (~0.85m tall, bottom Y = 0, front = Blender -Y / glTF +Z):
#    soft rounded bean/pear silhouette, cute sculpted ear tufts, tiny stubby feet,
#    smiling sculpted dimples (Mat_Body + subtle glossy Mat_Accent cheek/eye bases).
# ==============================================================================

def build_numberblob_hero():
    body_parts = []
    accent_parts = []

    # Chubby Pixar bean/pear body silhouette (Z = 0.11..0.75m, slightly fuller belly & soft oval head)
    pear_prof = [
        (0.015, 0.11),
        (0.16, 0.125),
        (0.28, 0.185),
        (0.34, 0.295),
        (0.345, 0.405),
        (0.315, 0.510),
        (0.270, 0.605),
        (0.205, 0.685),
        (0.115, 0.735),
        (0.015, 0.750),
    ]
    body_parts.append(
        create_lathe(
            "BlobPearBody",
            pear_prof,
            segments=20,
            axis="Z",
            mat_name="Mat_Body",
            scale_xyz=(1.0, 0.90, 1.0),
        )
    )

    # Two adorable sculpted ear tufts / perky droplet antennas peaking at ~0.85m
    for sx in (-1.0, 1.0):
        ear = create_lathe(
            f"BlobEarTuft_{sx}",
            [
                (0.055, 0.0),
                (0.075, 0.045),
                (0.068, 0.115),
                (0.044, 0.165),
                (0.008, 0.185),
            ],
            segments=12,
            axis="Z",
            mat_name="Mat_Body",
            location=(sx * 0.145, 0.015, 0.675),
            rot=(-0.10, sx * 0.36, 0.0),
        )
        body_parts.append(ear)

    # Tiny stubby cute bean-feet planted flat at Z = 0.0
    for sx in (-1.0, 1.0):
        foot = create_sculpted_puff(
            f"BlobFoot_{sx}",
            center=(sx * 0.145, -0.055, 0.065),
            radii_xyz=(0.092, 0.115, 0.078),
            subdivisions=2,
            mat_name="Mat_Body",
            seed=2.0 + sx,
            lump_amp=0.02,
            flatten_bottom=0.22,
            rot=(0.0, 0.0, sx * -0.18),
        )
        body_parts.append(foot)

    # Tiny cheerful side arm nubs
    for sx in (-1.0, 1.0):
        arm = create_sculpted_puff(
            f"BlobArm_{sx}",
            center=(sx * 0.335, -0.02, 0.38),
            radii_xyz=(0.078, 0.064, 0.064),
            subdivisions=2,
            mat_name="Mat_Body",
            seed=5.0 + sx,
            lump_amp=0.02,
            rot=(0.0, sx * -0.35, 0.0),
        )
        body_parts.append(arm)

    # Smiling sculpted dimples (subtle raised happy cheek dimples in Mat_Body)
    for sx in (-1.0, 1.0):
        body_parts.append(
            create_sculpted_puff(
                f"SmileDimple_{sx}",
                center=(sx * 0.11, -0.285, 0.435),
                radii_xyz=(0.032, 0.022, 0.026),
                subdivisions=1,
                mat_name="Mat_Body",
                seed=8.0 + sx,
                lump_amp=0.0,
            )
        )

    # Glossy Mat_Accent eye bases, rosy cheek puffs, and happy bean-smile arc (front face = Blender -Y!)
    for sx in (-1.0, 1.0):
        # Glossy cute oval eye cabochon
        accent_parts.append(
            create_sculpted_puff(
                f"BlobEye_{sx}",
                center=(sx * 0.092, -0.268, 0.538),
                radii_xyz=(0.044, 0.028, 0.056),
                subdivisions=2,
                mat_name="Mat_Accent",
                seed=1.0,
                lump_amp=0.0,
                rot=(0.18, 0.0, sx * -0.22),
            )
        )
        # Cute rosy glossy cheek blush button
        accent_parts.append(
            create_sculpted_puff(
                f"BlobCheek_{sx}",
                center=(sx * 0.165, -0.262, 0.460),
                radii_xyz=(0.042, 0.022, 0.028),
                subdivisions=1,
                mat_name="Mat_Accent",
                seed=3.0,
                lump_amp=0.0,
                rot=(0.08, 0.0, sx * -0.45),
            )
        )

    # Curved happy smile ribbon nestled between the dimples
    smile_pts = []
    for k in range(7):
        u = (k / 6.0) * 2.0 - 1.0  # -1..+1
        sx_p = u * 0.095
        sz_p = 0.422 + (u * u) * 0.026
        sy_p = -0.302 + (u * u) * 0.020
        smile_pts.append((sx_p, sy_p, sz_p))
    accent_parts.append(create_tube("BlobSmileArc", smile_pts, [0.011, 0.015, 0.018, 0.019, 0.018, 0.015, 0.011], segments=6, mat_name="Mat_Accent"))

    join_objects(body_parts, "NumberblobBody", bake_all_origin=True, weighted_normal=False)
    join_objects(accent_parts, "NumberblobFaceAccent", bake_all_origin=True, weighted_normal=False)
    ground_scene_meshes(0.0)


# ==============================================================================
# 8. horizon_mountain.glb
#    Grand stylized Pixar multi-peak archipelago mountain / alpine sea-stack
#    (~85m W x 62m H x 70m D) with -8.0m underwater base skirt:
#    terraced green foothills (Mat_Canopy), dramatic faceted-beveled coastal rock cliffs
#    (Mat_Rock), and bright snow-dusted alpine twin peaks (Mat_Snow).
# ==============================================================================

def _create_stylized_peak(name, center_xy, z_bottom, z_peak, rx_base, ry_base, n_sides=10, levels=6, seed=1.0, mat_name="Mat_Rock", bevel_w=0.55):
    """Build a dramatic stylized faceted-beveled alpine peak or sea-stack massif."""
    bm = bmesh.new()
    cx, cy = center_xy
    rings = []
    for lv in range(levels):
        t = lv / (levels - 1)  # 0 at base skirt, 1 near summit
        # Sculpted coastal cliff profile: broad submerged skirt, steep dramatic cliffs, tapered alpine spire
        if t < 0.18:
            r_scale = 1.02 - t * 0.25
        elif t < 0.72:
            u = (t - 0.18) / 0.54
            r_scale = 0.975 - u * 0.62
        else:
            u = (t - 0.72) / 0.28
            r_scale = 0.355 * (1.0 - u * 0.88)
        z = z_bottom + (z_peak - z_bottom) * (t ** 1.05)
        ring = []
        for s in range(n_sides):
            ang = (2.0 * math.pi * s) / n_sides + t * 0.24
            # Faceted ridge spurs & gullies
            ridge = 1.0 + 0.16 * math.sin(s * 2.0 + seed + t * 2.2) + 0.08 * math.cos(s * 3.0 - seed * 1.4)
            px = cx + math.cos(ang) * rx_base * r_scale * ridge
            py = cy + math.sin(ang) * ry_base * r_scale * ridge
            ring.append(bm.verts.new(Vector((px, py, z))))
        rings.append(ring)

    for lv in range(levels - 1):
        for s in range(n_sides):
            sn = (s + 1) % n_sides
            bm.faces.new((rings[lv][s], rings[lv][sn], rings[lv + 1][sn], rings[lv + 1][s]))
    bm.faces.new(tuple(reversed(rings[0])))
    bm.faces.new(tuple(rings[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    obj = make_mesh_object(name, bm, mat_name=mat_name, smooth=True)
    if bevel_w > 0.0:
        apply_modifiers_and_finish(obj, bevel_width=bevel_w, bevel_segments=1, bevel_angle_deg=26.0)
    return obj


def _create_snow_cap(name, center_xy, z_snowline, z_peak, rx_line, ry_line, n_sides=10, seed=1.0):
    """Build a sculpted scalloped alpine snow cap draping cleanly over a mountain peak."""
    bm = bmesh.new()
    cx, cy = center_xy
    rings = []
    specs = [
        (0.00, 1.05, True),
        (0.34, 0.76, False),
        (0.68, 0.42, False),
        (0.98, 0.06, False),
    ]
    for t, r_f, scalloped in specs:
        ring = []
        for s in range(n_sides):
            ang = (2.0 * math.pi * s) / n_sides + (0.72 + t * 0.28) * 0.24
            ridge = 1.0 + 0.15 * math.sin(s * 2.0 + seed + (0.72 + t * 0.28) * 2.2) + 0.07 * math.cos(s * 3.0 - seed * 1.4)
            # Scalloped snowline fingers dipping down gullies
            dip = -2.4 * (0.5 + 0.5 * math.sin(s * 3.0 + seed)) if scalloped else 0.0
            px = cx + math.cos(ang) * rx_line * r_f * ridge
            py = cy + math.sin(ang) * ry_line * r_f * ridge
            pz = z_snowline + (z_peak - z_snowline) * t + dip
            ring.append(bm.verts.new(Vector((px, py, pz))))
        rings.append(ring)

    for lv in range(len(rings) - 1):
        for s in range(n_sides):
            sn = (s + 1) % n_sides
            bm.faces.new((rings[lv][s], rings[lv][sn], rings[lv + 1][sn], rings[lv + 1][s]))
    bm.faces.new(tuple(reversed(rings[0])))
    bm.faces.new(tuple(rings[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = make_mesh_object(name, bm, mat_name="Mat_Snow", smooth=True)
    apply_modifiers_and_finish(obj, bevel_width=0.45, bevel_segments=1, bevel_angle_deg=28.0)
    return obj


def _create_terraced_foothill(name, center_xy, z_bot, z_top, rx, ry, n_sides=12, seed=1.0):
    """Build sweeping Pixar terraced emerald coastal foothill shoulder."""
    bm = bmesh.new()
    cx, cy = center_xy
    tiers = [
        (0.00, 1.06),
        (0.32, 0.94),
        (0.46, 0.78),
        (0.76, 0.68),
        (0.92, 0.42),
        (1.00, 0.18),
    ]
    rings = []
    for t, r_f in tiers:
        ring = []
        for s in range(n_sides):
            ang = (2.0 * math.pi * s) / n_sides
            wobble = 1.0 + 0.14 * math.sin(s * 2.0 + seed) + 0.07 * math.cos(s * 3.0 - seed)
            px = cx + math.cos(ang) * rx * r_f * wobble
            py = cy + math.sin(ang) * ry * r_f * wobble
            pz = z_bot + (z_top - z_bot) * t
            ring.append(bm.verts.new(Vector((px, py, pz))))
        rings.append(ring)

    for lv in range(len(rings) - 1):
        for s in range(n_sides):
            sn = (s + 1) % n_sides
            bm.faces.new((rings[lv][s], rings[lv][sn], rings[lv + 1][sn], rings[lv + 1][s]))
    bm.faces.new(tuple(reversed(rings[0])))
    bm.faces.new(tuple(rings[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = make_mesh_object(name, bm, mat_name="Mat_Canopy", smooth=True)
    apply_modifiers_and_finish(obj, bevel_width=0.55, bevel_segments=1, bevel_angle_deg=32.0)
    return obj


def build_horizon_mountain():
    rock_parts = []
    canopy_parts = []
    snow_parts = []

    # 1. Primary Hero Alpine Peak (peaking at Z = +61.5m, anchored down to -8.0m underwater skirt!)
    rock_parts.append(
        _create_stylized_peak(
            "MainAlpinePeak",
            center_xy=(-6.5, 2.0),
            z_bottom=-8.0,
            z_peak=61.2,
            rx_base=28.0,
            ry_base=25.5,
            n_sides=10,
            levels=6,
            seed=1.2,
            bevel_w=0.65,
        )
    )
    # 2. Secondary Twin Peak (peaking at Z = +46.8m, anchored to -8.0m)
    rock_parts.append(
        _create_stylized_peak(
            "TwinAlpinePeak",
            center_xy=(18.5, -4.5),
            z_bottom=-8.0,
            z_peak=46.8,
            rx_base=21.5,
            ry_base=19.5,
            n_sides=10,
            levels=6,
            seed=3.7,
            bevel_w=0.55,
        )
    )
    # 3. Dramatic Coastal Sea-Stack Shoulder Crag (left flank, anchored to -8.0m)
    rock_parts.append(
        _create_stylized_peak(
            "WestSeaStackCrag",
            center_xy=(-26.5, -8.5),
            z_bottom=-8.0,
            z_peak=29.0,
            rx_base=14.5,
            ry_base=14.0,
            n_sides=8,
            levels=5,
            seed=5.4,
            bevel_w=0.50,
        )
    )
    # 4. Rear Saddle Cliff Buttress linking twin peaks firmly down to -8.0m
    rock_parts.append(
        _create_stylized_peak(
            "NorthSaddleButtress",
            center_xy=(5.0, 14.0),
            z_bottom=-8.0,
            z_peak=34.0,
            rx_base=19.0,
            ry_base=16.0,
            n_sides=8,
            levels=5,
            seed=7.1,
            bevel_w=0.50,
        )
    )

    # Sweeping Terraced Green Foothills draping lower slopes (Z = -4.0m .. +24.0m)
    canopy_parts.append(_create_terraced_foothill("FoothillSouth", (-2.0, -14.5), -4.5, 22.0, 26.0, 18.0, n_sides=12, seed=1.8))
    canopy_parts.append(_create_terraced_foothill("FoothillEast", (24.0, 6.5), -4.5, 19.5, 17.5, 16.0, n_sides=10, seed=4.2))
    canopy_parts.append(_create_terraced_foothill("FoothillWest", (-24.0, 10.5), -4.5, 20.5, 17.0, 15.5, n_sides=10, seed=6.5))

    # Bright Snow-Dusted Alpine Twin Peaks (crisp scalloped caps topping both hero summits!)
    snow_parts.append(_create_snow_cap("MainSnowCap", (-6.5, 2.0), 43.0, 62.2, 12.2, 11.2, n_sides=10, seed=1.2))
    snow_parts.append(_create_snow_cap("TwinSnowCap", (18.5, -4.5), 34.5, 47.8, 9.4, 8.6, n_sides=10, seed=3.7))

    join_objects(rock_parts, "HorizonMountainCliffs", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=42.0)
    join_objects(canopy_parts, "HorizonMountainFoothills", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    join_objects(snow_parts, "HorizonMountainSnow", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=48.0)
    # Anchor exact underwater skirt bottom at Blender Z = -8.0m (glTF Y = -8.0m)
    ground_scene_meshes(-8.0)


# ==============================================================================
# 9. pixar_cloud.glb
#    Sculpted fluffy stylized 3D cumulus cloud (~28m W x 11m H x 18m D):
#    8 softly overlapping plump puffs with flat-ish soft underside & billowy sunlit upper domes
#    Material: Mat_Cloud (warm-white low-specular matte)
# ==============================================================================

def build_pixar_cloud():
    cloud_parts = []

    # 8 plump Pixar cumulus domes arranged asymmetrically (~28m W x 11m H x 18m D)
    # flatten_bottom=0.62 produces the signature flat-ish cumulus base with billowy rounded tops!
    puffs = [
        ("CloudCrownCenter", (-0.8, 0.2, 4.4), (6.8, 5.8, 7.1), 3, 1.1, 0.06),
        ("CloudCrownRight", (5.2, -0.6, 3.8), (5.6, 5.0, 5.6), 3, 2.4, 0.06),
        ("CloudCrownLeft", (-6.2, 0.8, 3.4), (5.4, 4.8, 5.1), 3, 3.8, 0.06),
        ("CloudTailRight", (10.2, 0.5, 2.3), (4.2, 3.8, 3.4), 2, 5.1, 0.05),
        ("CloudTailLeft", (-10.6, -0.8, 2.1), (3.8, 3.5, 3.1), 2, 6.5, 0.05),
        ("CloudFrontBelly", (1.4, -4.6, 2.7), (5.4, 4.6, 4.2), 2, 7.9, 0.06),
        ("CloudRearBelly", (-1.8, 4.8, 2.9), (5.8, 4.6, 4.4), 2, 9.2, 0.06),
        ("CloudFrontLeft", (-4.8, -4.2, 2.1), (4.2, 3.8, 3.2), 2, 10.6, 0.05),
    ]
    for p_name, pos, rad, subdiv, seed, amp in puffs:
        cloud_parts.append(
            create_sculpted_puff(
                p_name,
                pos,
                rad,
                subdivisions=subdiv,
                mat_name="Mat_Cloud",
                seed=seed,
                lump_amp=amp,
                flatten_bottom=0.62,
            )
        )

    join_objects(cloud_parts, "PixarCumulusCloud", bake_all_origin=True, weighted_normal=False)
    ground_scene_meshes(0.0)


# ==============================================================================
# 10. horizon_lighthouse.glb
#     Storybook coastal lighthouse (~14m tall above waterline, rocky islet base with -3.0m
#     underwater skirt): rocky outcrop (Mat_Rock), tapered red-and-white candy-striped tower
#     (Mat_Body & Mat_Stripe), balcony gallery rail (Mat_DarkMetal), glowing glass lantern
#     room (Mat_Headlight), pointed finial roof (Mat_Body).
# ==============================================================================

def build_horizon_lighthouse():
    rock_parts = []
    stone_parts = []
    body_parts = []
    stripe_parts = []
    wood_parts = []
    dark_parts = []
    headlight_parts = []
    gold_parts = []

    # 1. Rocky coastal sea-islet base descending cleanly to -3.0m underwater skirt!
    rock_parts.append(
        _create_stylized_peak(
            "LighthouseIsletCore",
            center_xy=(0.0, 0.0),
            z_bottom=-3.0,
            z_peak=1.65,
            rx_base=4.35,
            ry_base=4.05,
            n_sides=10,
            levels=4,
            seed=2.2,
            mat_name="Mat_Rock",
            bevel_w=0.14,
        )
    )
    rock_parts.append(
        _create_stylized_peak(
            "IsletCragEast",
            center_xy=(2.75, 1.05),
            z_bottom=-3.0,
            z_peak=1.20,
            rx_base=1.85,
            ry_base=1.65,
            n_sides=7,
            levels=3,
            seed=4.8,
            mat_name="Mat_Rock",
            bevel_w=0.12,
        )
    )
    rock_parts.append(
        _create_stylized_peak(
            "IsletCragWest",
            center_xy=(-2.65, -0.95),
            z_bottom=-3.0,
            z_peak=1.05,
            rx_base=1.75,
            ry_base=1.60,
            n_sides=7,
            levels=3,
            seed=6.3,
            mat_name="Mat_Rock",
            bevel_w=0.12,
        )
    )

    # Carved circular stone foundation terrace (Z = 1.25..1.85)
    stone_parts.append(
        create_lathe(
            "LighthouseFoundation",
            [(2.45, 1.25), (2.35, 1.65), (2.05, 1.85), (0.02, 1.85)],
            segments=16,
            axis="Z",
            mat_name="Mat_Stone",
            bevel_width=0.03,
            bevel_segments=2,
            bevel_angle_deg=45.0,
        )
    )

    # 2. Tapered Red-and-White Candy-Striped Lighthouse Tower (Z = 1.80..10.50, 5 alternating bands!)
    # Smooth linear taper from R = 1.72 at Z = 1.80 to R = 1.12 at Z = 10.50
    z_bands = [1.80, 3.54, 5.28, 7.02, 8.76, 10.50]
    for b_idx in range(5):
        z0 = z_bands[b_idx]
        z1 = z_bands[b_idx + 1]
        t0 = (z0 - 1.80) / (10.50 - 1.80)
        t1 = (z1 - 1.80) / (10.50 - 1.80)
        r0 = 1.72 + (1.12 - 1.72) * t0
        r1 = 1.72 + (1.12 - 1.72) * t1
        is_red = (b_idx % 2 == 0)
        mat = "Mat_Body" if is_red else "Mat_Stripe"
        band_obj = create_lathe(
            f"TowerBand_{b_idx}",
            [(r0, z0), (r0 + 0.022, z0 + 0.04), (r1 + 0.022, z1 - 0.04), (r1, z1)],
            segments=18,
            axis="Z",
            mat_name=mat,
        )
        if is_red:
            body_parts.append(band_obj)
        else:
            stripe_parts.append(band_obj)

    # Cozy arched wooden keeper's door facing front (Blender -Y / glTF +Z)
    stone_parts.append(
        create_beveled_box("DoorFrameStone", (0.98, 0.36, 1.56), center=(0.0, -1.62, 2.58), bevel=0.035, segments=2, mat_name="Mat_Stone")
    )
    wood_parts.append(
        create_beveled_box("DoorLeafWood", (0.72, 0.14, 1.38), center=(0.0, -1.78, 2.50), bevel=0.020, segments=2, mat_name="Mat_Wood")
    )
    gold_parts.append(
        _create_rivet_stud("DoorKnob", (0.24, -1.86, 2.46), (math.pi * 0.5, 0.0, 0.0), radius=0.045, height=0.035)
    )

    # Two warm cozy circular porthole windows on tower shaft
    for w_idx, (wz, wang) in enumerate([(5.0, -math.pi * 0.5), (7.8, math.pi * 0.25)]):
        t_w = (wz - 1.80) / (10.50 - 1.80)
        rw = 1.72 + (1.12 - 1.72) * t_w
        ca, sa = math.cos(wang), math.sin(wang)
        rot_w = (math.pi * 0.5, 0.0, wang - math.pi * 0.5)
        dark_parts.append(
            create_lathe(
                f"WindowFrame_{w_idx}",
                [(0.34, 0.0), (0.34, 0.12), (0.24, 0.14), (0.24, 0.02)],
                segments=12,
                axis="Z",
                mat_name="Mat_DarkMetal",
                closed_ring=True,
                location=(ca * rw, sa * rw, wz),
                rot=rot_w,
            )
        )
        headlight_parts.append(
            create_lathe(
                f"WindowGlow_{w_idx}",
                [(0.01, 0.02), (0.24, 0.02), (0.24, 0.10), (0.01, 0.10)],
                segments=12,
                axis="Z",
                mat_name="Mat_Headlight",
                location=(ca * rw, sa * rw, wz),
                rot=rot_w,
            )
        )

    # 3. Corbeled Gallery Balcony Deck & DarkMetal Railing (Z = 10.42..11.68)
    stone_parts.append(
        create_lathe(
            "GalleryDeck",
            [(1.10, 10.35), (1.32, 10.52), (1.70, 10.68), (1.72, 10.90), (0.02, 10.90)],
            segments=18,
            axis="Z",
            mat_name="Mat_Stone",
            bevel_width=0.022,
            bevel_segments=2,
            bevel_angle_deg=44.0,
        )
    )
    # Top & mid dark-metal balcony rails
    for rail_z in (11.28, 11.66):
        r_pts = [(math.cos(2.0 * math.pi * i / 16) * 1.62, math.sin(2.0 * math.pi * i / 16) * 1.62, rail_z) for i in range(16)]
        dark_parts.append(create_tube(f"GalleryRail_{rail_z}", r_pts, 0.042, segments=6, mat_name="Mat_DarkMetal", closed_loop=True))
    # 12 vertical balcony stanchions
    for k in range(12):
        ang = (2.0 * math.pi * k) / 12.0
        px, py = math.cos(ang) * 1.62, math.sin(ang) * 1.62
        dark_parts.append(create_tube(f"RailPost_{k}", [(px, py, 10.88), (px, py, 11.68)], 0.036, segments=6, mat_name="Mat_DarkMetal"))

    # 4. Bright Glowing Glass Lantern Room (Z = 10.90..12.66) + DarkMetal Knee-Wall & Storm Mullions
    dark_parts.append(
        create_lathe(
            "LanternKneeWall",
            [(1.06, 10.88), (1.06, 11.28), (0.98, 11.32), (0.02, 11.32)],
            segments=16,
            axis="Z",
            mat_name="Mat_DarkMetal",
        )
    )
    headlight_parts.append(
        create_lathe(
            "LanternGlassGlow",
            [(0.94, 11.28), (0.94, 12.64), (0.02, 12.64)],
            segments=16,
            axis="Z",
            mat_name="Mat_Headlight",
        )
    )
    for k in range(6):
        ang = (2.0 * math.pi * k) / 6.0
        mx, my = math.cos(ang) * 0.99, math.sin(ang) * 0.99
        dark_parts.append(create_tube(f"LanternMullion_{k}", [(mx, my, 11.25), (mx, my, 12.68)], 0.042, segments=6, mat_name="Mat_DarkMetal"))

    # 5. Pointed Cupola Finial Roof (Mat_Body + Mat_Gold orb/spire peaking at Z = 14.30m)
    body_parts.append(
        create_lathe(
            "LanternRoofDome",
            [
                (1.18, 12.60),
                (1.20, 12.74),
                (1.06, 12.90),
                (0.76, 13.24),
                (0.38, 13.62),
                (0.10, 13.86),
                (0.015, 13.90),
            ],
            segments=16,
            axis="Z",
            mat_name="Mat_Body",
        )
    )
    gold_parts.append(
        create_lathe(
            "RoofFinialOrbSpire",
            [
                (0.08, 13.84),
                (0.16, 13.94),
                (0.16, 14.04),
                (0.07, 14.12),
                (0.04, 14.24),
                (0.006, 14.40),
            ],
            segments=10,
            axis="Z",
            mat_name="Mat_Gold",
        )
    )

    join_objects(rock_parts, "LighthouseIslet", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=42.0)
    join_objects(stone_parts, "LighthouseStone", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    join_objects(body_parts, "LighthouseRedBands", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    join_objects(stripe_parts, "LighthouseWhiteBands", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    join_objects(wood_parts, "LighthouseDoor", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    join_objects(dark_parts, "LighthouseIronwork", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    join_objects(headlight_parts, "LighthouseLanternGlow", bake_all_origin=True, weighted_normal=False)
    join_objects(gold_parts, "LighthouseGoldFinial", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    # Anchor underwater rocky islet base skirt cleanly at Z = -3.0m
    ground_scene_meshes(-3.0)


# ==============================================================================
# 11. horizon_sailboat.glb
#     Storybook sailboat (~7.5m L x 8.5m H, waterline at Y=0 / Blender Z=0, keel down to -0.8m):
#     curved beveled wooden hull (Mat_Wood + Mat_Stripe trim), wooden mast & boom,
#     billowed wind-filled main & jib sails (Mat_Sail + Mat_Accent pennant at masthead).
#     Bow faces Blender -Y (glTF +Z), stern at Blender +Y (glTF -Z).
# ==============================================================================

def build_horizon_sailboat():
    wood_parts = []
    stripe_parts = []
    sail_parts = []
    accent_parts = []
    gold_parts = []

    # 1. Curved Multi-Station Lofted Wooden Yacht Hull (L = 7.5m, Y from -3.75 bow to +3.75 stern)
    # Waterline at Z = 0.0, keel bottom at Z = -0.80, sheerline rising gracefully at bow & stern!
    stations = [
        # (y_pos, half_beam, z_sheer, z_bilge, z_keel)
        (-3.75, 0.06, 1.18, 0.65, 0.35),
        (-3.05, 0.56, 1.04, 0.16, -0.32),
        (-2.05, 1.02, 0.92, -0.08, -0.58),
        (-0.85, 1.24, 0.84, -0.16, -0.68),
        (0.45, 1.26, 0.82, -0.15, -0.64),
        (1.75, 1.14, 0.86, -0.06, -0.45),
        (2.85, 0.94, 0.94, 0.14, -0.18),
        (3.65, 0.72, 1.02, 0.36, 0.12),
    ]
    hull_sections = []
    for y_p, hb, zs, zb, zk in stations:
        # 8-point cross section (starboard gunwale -> starboard bilge -> keel -> port bilge -> port gunwale -> deck)
        sec = [
            (hb, y_p, zs),
            (hb * 0.96, y_p, (zs + zb) * 0.50),
            (hb * 0.64, y_p, zb),
            (hb * 0.12, y_p, zk),
            (-hb * 0.12, y_p, zk),
            (-hb * 0.64, y_p, zb),
            (-hb * 0.96, y_p, (zs + zb) * 0.50),
            (-hb, y_p, zs),
        ]
        hull_sections.append(sec)
    wood_parts.append(create_loft("SailboatHullWood", hull_sections, mat_name="Mat_Wood", closed_caps=True, smooth=True))

    # Deep weighted fin keel reaching cleanly down to Z = -0.80m + stern rudder blade
    wood_parts.append(
        create_loft(
            "WeightedFinKeel",
            [
                [(0.09, -1.20, -0.45), (0.09, 1.10, -0.45), (-0.09, 1.10, -0.45), (-0.09, -1.20, -0.45)],
                [(0.07, -0.85, -0.80), (0.07, 0.95, -0.80), (-0.07, 0.95, -0.80), (-0.07, -0.85, -0.80)],
            ],
            mat_name="Mat_Wood",
            closed_caps=True,
            bevel_width=0.025,
            bevel_segments=1,
        )
    )
    wood_parts.append(
        create_beveled_box("SternRudder", (0.09, 0.48, 0.76), center=(0.0, 3.22, -0.12), bevel=0.018, segments=1, mat_name="Mat_Wood")
    )

    # Crisp Mat_Stripe painted sheer trim band hugging both port & starboard upper hull rails
    for sx in (-1.0, 1.0):
        rail_pts = [(sx * (hb + 0.03), y_p, zs - 0.06) for (y_p, hb, zs, _, _) in stations]
        stripe_parts.append(create_tube(f"SheerStripe_{sx}", rail_pts, 0.075, segments=6, mat_name="Mat_Stripe"))
        # Waterline crisp white boot-top stripe
        wl_pts = [(sx * (hb * 0.88 + 0.03), y_p, max(0.08, zb + 0.24)) for (y_p, hb, zs, zb, _) in stations[1:-1]]
        stripe_parts.append(create_tube(f"BootStripe_{sx}", wl_pts, 0.045, segments=5, mat_name="Mat_Stripe"))

    # Storybook rounded cabin coachroof on mid-deck (Mat_Stripe body + Mat_Wood cap + 4 Mat_Gold portholes)
    stripe_parts.append(
        create_beveled_box("CabinCoachroof", (1.28, 2.05, 0.42), center=(0.0, 0.35, 0.98), bevel=0.09, segments=2, mat_name="Mat_Stripe")
    )
    wood_parts.append(
        create_beveled_box("CabinRoofCap", (1.22, 1.98, 0.08), center=(0.0, 0.35, 1.20), bevel=0.03, segments=2, mat_name="Mat_Wood")
    )
    for sx in (-1.0, 1.0):
        rot_p = (0.0, math.pi * 0.5, 0.0) if sx > 0 else (0.0, -math.pi * 0.5, 0.0)
        for py in (-0.15, 0.78):
            gold_parts.append(
                create_lathe(
                    f"CabinPort_{sx}_{py}",
                    [(0.11, 0.0), (0.11, 0.025), (0.07, 0.03), (0.07, 0.0)],
                    segments=10,
                    axis="Z",
                    mat_name="Mat_Gold",
                    closed_ring=True,
                    location=(sx * 0.64, py, 1.02),
                    rot=rot_p,
                )
            )

    # Bowsprit spar projecting playfully forward past bow
    wood_parts.append(
        create_tube("Bowsprit", [(0.0, -2.95, 1.08), (0.0, -4.35, 1.32)], [0.075, 0.045], segments=8, mat_name="Mat_Wood")
    )

    # 2. Tapered Wooden Main Mast (Z = 0.80..8.50m), Boom, Crosstree & Gold Masthead Truck
    mast_y = -0.55
    wood_parts.append(
        create_tube(
            "MainMast",
            [(0.0, mast_y, 0.78), (0.0, mast_y, 4.65), (0.0, mast_y, 8.42)],
            [0.125, 0.098, 0.056],
            segments=10,
            mat_name="Mat_Wood",
        )
    )
    wood_parts.append(
        create_tube(
            "MainBoom",
            [(0.0, mast_y + 0.06, 2.02), (0.0, 3.25, 2.08)],
            [0.082, 0.058],
            segments=8,
            mat_name="Mat_Wood",
        )
    )
    wood_parts.append(
        create_tube("MastSpreader", [(-0.78, mast_y, 5.45), (0.78, mast_y, 5.45)], 0.036, segments=6, mat_name="Mat_Wood")
    )
    gold_parts.append(
        create_lathe(
            "MastheadTruck",
            [(0.05, 8.38), (0.11, 8.44), (0.10, 8.52), (0.01, 8.56)],
            segments=10,
            axis="Z",
            mat_name="Mat_Gold",
        )
    )

    # 3. Billowed Wind-Filled Mainsail (solid double-sided catenary puff bulging toward +X!)
    n_u = 8  # vertical along mast
    n_v = 7  # horizontal along boom
    main_grid = []
    for i in range(n_u):
        u = i / (n_u - 1)  # 0 at boom, 1 at masthead
        z_cur = 2.08 + u * 6.02  # Z = 2.08 .. 8.10
        y_luff = mast_y + 0.14
        # Smooth triangular mainsail tapering gracefully to a slightly rounded head at top
        chord = 3.55 * (1.0 - 0.88 * (u ** 0.92))
        row = []
        for j in range(n_v):
            v = j / (n_v - 1)  # 0 at mast luff, 1 at trailing leech
            y_cur = y_luff + v * chord
            # Wind-filled starboard belly curve peaking around mid-sail!
            belly = 0.62 * math.sin(math.pi * v) * math.sin(math.pi * (0.12 + 0.82 * u))
            row.append((belly, y_cur, z_cur))
        main_grid.append(row)
    sail_parts.append(create_double_sided_grid("BillowedMainsail", main_grid, thickness=0.042, mat_name="Mat_Sail", smooth=True))

    # 4. Billowed Wind-Filled Jib / Foresail stretching from bowsprit to upper mast!
    jib_grid = []
    n_ju = 7
    n_jv = 6
    for i in range(n_ju):
        u = i / (n_ju - 1)  # 0 at foot, 1 at forestay head
        # Front forestay edge runs from (0, -4.22, 1.38) up to (0, mast_y - 0.12, 7.65)
        y_front = -4.22 + u * ((mast_y - 0.12) - (-4.22))
        z_front = 1.38 + u * (7.65 - 1.38)
        # Rear leech edge runs from (0, mast_y - 0.25, 1.75) up to (0, mast_y - 0.12, 7.65)
        y_back = (mast_y - 0.28) + u * ((mast_y - 0.12) - (mast_y - 0.28))
        z_back = 1.78 + u * (7.65 - 1.78)
        row = []
        for j in range(n_jv):
            v = j / (n_jv - 1)
            y_cur = y_front + (y_back - y_front) * v
            z_cur = z_front + (z_back - z_front) * v
            # Pull slight leeward fullness matching mainsail wind direction (+X)
            belly = 0.44 * math.sin(math.pi * v) * math.sin(math.pi * (0.10 + 0.82 * u)) * (1.0 - 0.45 * u)
            row.append((belly, y_cur, z_cur))
        jib_grid.append(row)
    sail_parts.append(create_double_sided_grid("BillowedJibSail", jib_grid, thickness=0.038, mat_name="Mat_Sail", smooth=True))

    # 5. Fluttering Colorful Mat_Accent Swallowtail Pennant at Masthead (Z = 8.18..8.50)
    pen_grid = []
    for i in range(4):
        u = i / 3.0  # vertical height along pennant
        row = []
        for j in range(7):
            v = j / 6.0  # 0 at mast -> 1 at streaming tip (+Y)
            py = mast_y + 0.08 + v * 1.32
            half_h = 0.18 * (1.0 - 0.72 * v)
            pz = 8.34 + (u - 0.5) * 2.0 * half_h
            px = 0.14 * math.sin(v * math.pi * 1.65) * v
            row.append((px, py, pz))
        pen_grid.append(row)
    accent_parts.append(create_double_sided_grid("MastheadPennant", pen_grid, thickness=0.024, mat_name="Mat_Accent", smooth=True))

    join_objects(wood_parts, "SailboatWoodHullAndSpar", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    join_objects(stripe_parts, "SailboatWhiteTrim", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    join_objects(sail_parts, "SailboatSails", bake_all_origin=True, weighted_normal=False)
    join_objects(accent_parts, "SailboatPennant", bake_all_origin=True, weighted_normal=False)
    join_objects(gold_parts, "SailboatBrassFittings", bake_all_origin=True, weighted_normal=True, auto_smooth_deg=55.0)
    # Keel lowest point anchored at exact Z = -0.80m (waterline at Z = 0.0m!)
    ground_scene_meshes(-0.80)


# ==============================================================================
# DISPATCH & OPTIMIZATION (KHR_mesh_quantization ONLY, no Draco/Meshopt)
# ==============================================================================

BUILDERS = {
    "treasure_chest": build_treasure_chest,
    "lush_bush_cluster": build_lush_bush_cluster,
    "golden_fountain_hero": build_golden_fountain_hero,
    "morph_pad_hero": build_morph_pad_hero,
    "weight_pad_hero": build_weight_pad_hero,
    "bounce_pad_hero": build_bounce_pad_hero,
    "numberblob_hero": build_numberblob_hero,
    "horizon_mountain": build_horizon_mountain,
    "pixar_cloud": build_pixar_cloud,
    "horizon_lighthouse": build_horizon_lighthouse,
    "horizon_sailboat": build_horizon_sailboat,
}


def optimize_hinged_glb_preserve_pivots(raw_path, out_path):
    """
    For multi-part hinged assets (treasure_chest.glb):
    Runs ONLY dedup + quantization of non-POSITION attributes (NORMAL, TEXCOORD_0)
    and declares KHR_mesh_quantization, so node hierarchy (ChestBase, ChestLid)
    and exact ChestLid hinge pivot translation [0, 0.80, -0.52] are 100% preserved
    in both Web and dequantized Godot GLBs!
    """
    node_code = """
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, quantize, weld } from '@gltf-transform/functions';

const [rawPath, outPath] = process.argv.slice(1);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(rawPath);
await doc.transform(
  weld(),
  dedup({ keepUniqueNames: true }),
  quantize({ pattern: /^(?!POSITION$)/i, cleanup: false }),
  prune({ propertyTypes: [PropertyType.ACCESSOR], keepAttributes: true, keepIndices: true, keepLeaves: true })
);
doc.createExtension(KHRMeshQuantization).setRequired(true);
await io.write(outPath, doc);
"""
    subprocess.run(
        ["node", "--input-type=module", "-e", node_code, raw_path, out_path],
        cwd=PROJECT_ROOT,
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )


def export_and_optimize(key, raw_path, out_path):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=raw_path,
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
    )
    if key == "treasure_chest":
        optimize_hinged_glb_preserve_pivots(raw_path, out_path)
    else:
        cmd = [
            "npx",
            "--no-install",
            "gltf-transform",
            "optimize",
            raw_path,
            out_path,
            "--compress",
            "quantize",
            "--flatten",
            "false",
            "--join",
            "false",
            "--palette",
            "false",
            "--prune-attributes",
            "false",
            "--simplify",
            "false",
            "--texture-compress",
            "false",
        ]
        subprocess.run(cmd, cwd=PROJECT_ROOT, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    tmp_dir = tempfile.mkdtemp(prefix="nbr_v370_glb_")
    total_bytes = 0
    try:
        for key, fn in BUILDERS.items():
            reset_scene()
            fn()
            tris = sum(
                max(0, len(p.vertices) - 2)
                for obj in bpy.context.scene.objects
                if obj.type == "MESH"
                for p in obj.data.polygons
            )
            raw_path = os.path.join(tmp_dir, f"{key}.raw.glb")
            out_path = os.path.join(OUT_DIR, f"{key}.glb")
            export_and_optimize(key, raw_path, out_path)
            size = os.path.getsize(out_path)
            total_bytes += size
            print(f"[GLB] {key:24s} -> {tris:5d} tris | {size / 1024.0:6.1f} KB")
        print(f"\nBuilt {len(BUILDERS)} v3.7.0 maximalist GLB models. Total: {total_bytes / 1024.0:.1f} KB")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
