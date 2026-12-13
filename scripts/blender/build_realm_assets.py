#!/usr/bin/env python3
"""
Blender 4.0.2 Headless AAA Asset Sculpting Pipeline for Explore Satellite Realms
Generates 5 beveled, smooth-shaded, UV-mapped studio .glb meshes into public/models/
and optimizes them with KHR_mesh_quantization ONLY (no Draco/Meshopt).

Coordinate convention (Blender -> glTF export_yup=True):
  Blender +X -> glTF +X (width)
  Blender +Z -> glTF +Y (up)
  Blender -Y -> glTF +Z (forward)
  Blender +Y -> glTF -Z (rear)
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

# Exact named material slots matching build_aaa_models.py / AssetLibrary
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


def apply_modifiers_and_finish(
    obj,
    bevel_width=0.0,
    bevel_segments=2,
    bevel_angle_deg=30.0,
    subsurf=0,
    smooth=True,
    smart_uv=True,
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

    if len(obj.modifiers) > 0:
        bpy.ops.object.convert(target="MESH")

    if smooth and len(obj.data.polygons) > 0:
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))

    if smart_uv or not obj.data.uv_layers:
        ensure_uvs(obj)
    return obj


def join_objects(objs, name, parent=None):
    objs = [o for o in objs if o is not None and o.type == "MESH" and len(o.data.polygons) > 0]
    if not objs:
        return None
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


def create_lathe(
    name,
    profile_rz,
    segments=12,
    axis="Z",
    mat_name="Mat_Stone",
    closed_ring=False,
    parent=None,
    smooth=True,
    bevel_width=0.0,
    bevel_segments=2,
    bevel_angle_deg=48.0,
):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    n_prof = len(profile_rz)
    rings = []
    for s in range(segments):
        ang = (2.0 * math.pi * s) / segments
        ca, sa = math.cos(ang), math.sin(ang)
        ring = []
        for r, h in profile_rz:
            if axis == "X":
                co = Vector((h, ca * r, sa * r))
            elif axis == "Y":
                co = Vector((ca * r, h, sa * r))
            else:
                co = Vector((ca * r, sa * r, h))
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
    obj = make_mesh_object(name, bm, mat_name=mat_name, parent=parent, smooth=smooth)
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
    obj = make_mesh_object(name, bm, mat_name=mat_name, parent=parent, smooth=smooth)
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


def create_tube(name, points, radii, segments=6, mat_name="Mat_Frame", closed_caps=True, parent=None, closed_loop=False):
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
    bevel=0.03,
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
    apply_modifiers_and_finish(obj, bevel_width=bevel, bevel_segments=segments, bevel_angle_deg=30.0, smooth=True, smart_uv=False)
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
):
    bm = bmesh.new()
    bot_ring = []
    top_ring = []
    for s in range(n_sides):
        ang = (2.0 * math.pi * s) / n_sides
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
            ang = (2.0 * math.pi * s) / n_sides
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


# ==============================================================================
# 1. realm_shrine_temple.glb
#    Ornate stepped stone pavilion pedestal, 4 fluted beveled columns,
#    arched crown lintel, and floating crystal cradle
#    Materials: Mat_Stone, Mat_Accent, Mat_Gold | ~3.8m wide, ~4.6m tall
# ==============================================================================

def build_realm_shrine_temple():
    stone_parts = []
    gold_parts = []
    accent_parts = []

    # Stepped ceremonial stone pavilion pedestal (~3.8m wide at bottom tier)
    stone_parts.append(create_beveled_box("Step1", (3.80, 3.80, 0.24), center=(0.0, 0.0, 0.12), bevel=0.04, segments=2, mat_name="Mat_Stone"))
    stone_parts.append(create_beveled_box("Step2", (3.24, 3.24, 0.22), center=(0.0, 0.0, 0.35), bevel=0.04, segments=2, mat_name="Mat_Stone"))
    stone_parts.append(create_beveled_box("Step3", (2.68, 2.68, 0.20), center=(0.0, 0.0, 0.56), bevel=0.04, segments=2, mat_name="Mat_Stone"))

    # Central stepped octagonal altar plinth
    stone_parts.append(
        create_lathe(
            "CenterAltar",
            [(0.64, 0.64), (0.64, 0.80), (0.50, 0.84), (0.48, 1.06), (0.01, 1.06)],
            segments=8,
            axis="Z",
            mat_name="Mat_Stone",
            bevel_width=0.02,
            bevel_segments=2,
            bevel_angle_deg=50.0,
        )
    )

    # Sanctum inlay ring (Mat_Accent)
    sanctum_ring_pts = [
        (math.cos(2.0 * math.pi * i / 12) * 0.92, math.sin(2.0 * math.pi * i / 12) * 0.92, 0.68)
        for i in range(12)
    ]
    accent_parts.append(create_tube("SanctumRing", sanctum_ring_pts, 0.042, segments=4, mat_name="Mat_Accent", closed_loop=True))

    # 4 Fluted Columns at corners (±1.04, ±1.04)
    col_coords = [(-1.04, -1.04), (1.04, -1.04), (1.04, 1.04), (-1.04, 1.04)]
    for idx, (cx, cy) in enumerate(col_coords):
        col_base = create_lathe(
            f"ColBase_{idx}",
            [(0.28, 0.66), (0.26, 0.80), (0.20, 0.96), (0.01, 0.96)],
            segments=6,
            axis="Z",
            mat_name="Mat_Gold",
        )
        col_base.location = (cx, cy, 0.0)
        bpy.context.view_layer.objects.active = col_base
        bpy.ops.object.transform_apply(location=True)
        gold_parts.append(col_base)

        stone_parts.append(
            create_beveled_prism(
                f"ColShaft_{idx}",
                n_sides=10,
                r_bottom=0.185,
                r_top=0.155,
                height=1.96,
                center=(cx, cy, 0.96),
                bevel=0.0,
                mat_name="Mat_Stone",
                flute_ratio=0.86,
            )
        )

        col_cap = create_lathe(
            f"ColCap_{idx}",
            [(0.16, 2.92), (0.27, 3.04), (0.26, 3.16), (0.01, 3.16)],
            segments=6,
            axis="Z",
            mat_name="Mat_Gold",
        )
        col_cap.location = (cx, cy, 0.0)
        bpy.context.view_layer.objects.active = col_cap
        bpy.ops.object.transform_apply(location=True)
        gold_parts.append(col_cap)

    # 4 Arched Crown Lintels connecting the columns
    arch_sides = [
        ("Front", (0.0, -1.04), 0.0),
        ("Right", (1.04, 0.0), math.pi * 0.5),
        ("Back", (0.0, 1.04), math.pi),
        ("Left", (-1.04, 0.0), -math.pi * 0.5),
    ]
    for s_name, (ax, ay), rot_z in arch_sides:
        secs = []
        n_arch = 5
        for i in range(n_arch):
            u = (i / (n_arch - 1)) * 2.0 - 1.0
            lx = u * 0.96
            arch_curve = math.sqrt(max(0.0, 1.0 - u * u))
            z_bot = 3.14 + 0.38 * arch_curve
            z_top = 3.68
            hw = 0.16
            secs.append([
                (lx, -hw, z_bot),
                (lx, hw, z_bot),
                (lx, hw, z_top),
                (lx, -hw, z_top),
            ])
        arch = create_loft(f"ArchLintel_{s_name}", secs, mat_name="Mat_Stone", bevel_width=0.0, bevel_segments=2)
        arch.location = (ax, ay, 0.0)
        arch.rotation_euler = (0.0, 0.0, rot_z)
        bpy.context.view_layer.objects.active = arch
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        stone_parts.append(arch)

        kx = ax + (0.0 if abs(ax) < 0.1 else (0.06 if ax > 0 else -0.06))
        ky = ay + (0.0 if abs(ay) < 0.1 else (0.06 if ay > 0 else -0.06))
        accent_parts.append(
            create_beveled_prism(
                f"Keystone_{s_name}",
                n_sides=3,
                r_bottom=0.20,
                r_top=0.14,
                height=0.20,
                center=(kx, ky, 3.48),
                rot=(0.0, 0.0, rot_z + math.pi * 0.5),
                bevel=0.015,
                segments=2,
                bevel_angle_deg=45.0,
                mat_name="Mat_Accent",
            )
        )

    # Ornate Stepped Pavilion Crown & Gold Finial (~4.6m tall)
    stone_parts.append(create_beveled_box("CrownCornice", (2.78, 2.78, 0.20), center=(0.0, 0.0, 3.76), bevel=0.035, segments=2, mat_name="Mat_Stone"))
    stone_parts.append(
        create_beveled_prism(
            "CrownCupola",
            n_sides=4,
            r_bottom=1.68,
            r_top=0.82,
            height=0.34,
            center=(0.0, 0.0, 3.86),
            rot=(0.0, 0.0, math.pi * 0.25),
            bevel=0.035,
            segments=2,
            bevel_angle_deg=35.0,
            mat_name="Mat_Stone",
        )
    )
    gold_parts.append(create_beveled_box("CrownGoldTrim", (1.28, 1.28, 0.12), center=(0.0, 0.0, 4.24), bevel=0.025, segments=2, mat_name="Mat_Gold"))
    gold_parts.append(
        create_beveled_prism(
            "CrownFinial",
            n_sides=6,
            r_bottom=0.34,
            r_top=0.14,
            height=0.22,
            tip_height=0.10,
            center=(0.0, 0.0, 4.28),
            bevel=0.015,
            segments=2,
            bevel_angle_deg=60.0,
            mat_name="Mat_Gold",
        )
    )

    # Floating Crystal Cradle (Mat_Gold prongs & gyro ring + Mat_Accent faceted crystal)
    for idx in range(4):
        ang = (2.0 * math.pi * idx) / 4.0 + math.pi * 0.25
        ca, sa = math.cos(ang), math.sin(ang)
        prong = create_tube(
            f"CradleProng_{idx}",
            [
                (ca * 0.30, sa * 0.30, 1.05),
                (ca * 0.44, sa * 0.44, 1.24),
                (ca * 0.46, sa * 0.46, 1.46),
                (ca * 0.34, sa * 0.34, 1.56),
            ],
            [0.038, 0.034, 0.028, 0.020],
            segments=4,
            mat_name="Mat_Gold",
        )
        gold_parts.append(prong)

    halo_pts = []
    tilt_m = Euler((0.42, -0.28, 0.0), "XYZ").to_matrix()
    for i in range(12):
        a = (2.0 * math.pi * i) / 12.0
        p = tilt_m @ Vector((math.cos(a) * 0.56, math.sin(a) * 0.56, 0.0))
        halo_pts.append((p.x, p.y, 2.04 + p.z))
    gold_parts.append(create_tube("CrystalCradleHalo", halo_pts, 0.032, segments=4, mat_name="Mat_Gold", closed_loop=True))

    # Floating double-pointed faceted crystal centered at (0, 0, 2.04)
    bm_crys = bmesh.new()
    n_c = 6
    c_mid = [bm_crys.verts.new(Vector((math.cos(2 * math.pi * i / n_c) * 0.25, math.sin(2 * math.pi * i / n_c) * 0.25, 0.0))) for i in range(n_c)]
    c_top = [bm_crys.verts.new(Vector((math.cos(2 * math.pi * i / n_c) * 0.02, math.sin(2 * math.pi * i / n_c) * 0.02, 0.46))) for i in range(n_c)]
    c_bot = [bm_crys.verts.new(Vector((math.cos(2 * math.pi * i / n_c) * 0.02, math.sin(2 * math.pi * i / n_c) * 0.02, -0.42))) for i in range(n_c)]
    for i in range(n_c):
        inext = (i + 1) % n_c
        bm_crys.faces.new((c_mid[i], c_mid[inext], c_top[inext], c_top[i]))
        bm_crys.faces.new((c_bot[i], c_bot[inext], c_mid[inext], c_mid[i]))
    bm_crys.faces.new(tuple(c_top))
    bm_crys.faces.new(tuple(reversed(c_bot)))
    bmesh.ops.recalc_face_normals(bm_crys, faces=bm_crys.faces)
    crystal = make_mesh_object("FloatingCrystal", bm_crys, mat_name="Mat_Accent", location=(0.0, 0.0, 2.04), smooth=True)
    apply_modifiers_and_finish(crystal, bevel_width=0.018, bevel_segments=2, bevel_angle_deg=28.0, smooth=True, smart_uv=True)

    stone_obj = join_objects(stone_parts, "StonePavilion")
    gold_obj = join_objects(gold_parts, "GoldCradleTrim")
    accent_obj = join_objects(accent_parts, "ShrineAccent")
    ensure_uvs(stone_obj)
    ensure_uvs(gold_obj)
    ensure_uvs(accent_obj)
    ground_scene_meshes(0.0)


# ==============================================================================
# 2. realm_lantern_post.glb
#    Stylized curved park/causeway lamp post with stone plinth,
#    iron scrollwork bracket, and glowing warm lantern globe
#    Materials: Mat_Frame, Mat_Stone, Mat_Headlight | ~3.6m tall
# ==============================================================================

def build_realm_lantern_post():
    stone_parts = []
    frame_parts = []

    # Stepped beveled stone plinth (0.0 -> 0.68m)
    stone_parts.append(create_beveled_box("PlinthBase", (0.78, 0.78, 0.22), center=(0.0, 0.0, 0.11), bevel=0.04, segments=2, mat_name="Mat_Stone"))
    stone_parts.append(
        create_beveled_prism(
            "PlinthShaft",
            n_sides=8,
            r_bottom=0.34,
            r_top=0.25,
            height=0.34,
            center=(0.0, 0.0, 0.22),
            rot=(0.0, 0.0, math.pi / 8.0),
            bevel=0.025,
            segments=2,
            bevel_angle_deg=50.0,
            mat_name="Mat_Stone",
        )
    )
    stone_parts.append(create_beveled_box("PlinthCap", (0.58, 0.58, 0.12), center=(0.0, 0.0, 0.62), bevel=0.025, segments=2, mat_name="Mat_Stone"))

    # Cast-iron decorative base boot & shaft collars (bevel only horizontal lip edges >= 48 deg)
    frame_parts.append(
        create_lathe(
            "IronBaseBoot",
            [(0.22, 0.66), (0.22, 0.76), (0.17, 0.84), (0.14, 0.98), (0.10, 1.08)],
            segments=10,
            axis="Z",
            mat_name="Mat_Frame",
            bevel_width=0.010,
            bevel_segments=2,
            bevel_angle_deg=48.0,
        )
    )
    for cz, cr in [(1.55, 0.105), (2.28, 0.095)]:
        frame_parts.append(
            create_lathe(
                f"Collar_{cz}",
                [(0.06, cz - 0.04), (cr, cz - 0.02), (cr, cz + 0.02), (0.06, cz + 0.04)],
                segments=10,
                axis="Z",
                mat_name="Mat_Frame",
                closed_ring=True,
            )
        )

    # Main tapered post + gracefully curved gooseneck arm (peaking at z=3.60m, hanging toward -Y / glTF +Z)
    post_pts = [
        (0.0, 0.0, 0.96),
        (0.0, 0.0, 1.65),
        (0.0, 0.0, 2.38),
        (0.0, -0.05, 2.86),
        (0.0, -0.20, 3.24),
        (0.0, -0.46, 3.50),
        (0.0, -0.74, 3.57),
        (0.0, -0.94, 3.44),
        (0.0, -0.96, 3.24),
    ]
    post_rads = [0.095, 0.082, 0.072, 0.065, 0.058, 0.052, 0.048, 0.044, 0.040]
    frame_parts.append(create_tube("GooseneckPost", post_pts, post_rads, segments=8, mat_name="Mat_Frame"))

    # Finial spire tip atop gooseneck shoulder
    frame_parts.append(
        create_beveled_prism(
            "NeckFinial",
            n_sides=8,
            r_bottom=0.065,
            r_top=0.035,
            height=0.14,
            tip_height=0.08,
            center=(0.0, -0.68, 3.40),
            bevel=0.008,
            segments=2,
            bevel_angle_deg=50.0,
            mat_name="Mat_Frame",
        )
    )

    # Ornate wrought-iron scrollwork bracket curling under the gooseneck
    scroll_main = create_tube(
        "ScrollBracketMain",
        [
            (0.0, -0.05, 2.28),
            (0.0, -0.22, 2.48),
            (0.0, -0.40, 2.80),
            (0.0, -0.34, 3.04),
            (0.0, -0.52, 3.26),
            (0.0, -0.74, 3.48),
        ],
        [0.028, 0.026, 0.025, 0.024, 0.025, 0.028],
        segments=6,
        mat_name="Mat_Frame",
    )
    scroll_curl = create_tube(
        "ScrollCurlInner",
        [
            (0.0, -0.06, 2.68),
            (0.0, -0.24, 2.72),
            (0.0, -0.30, 2.90),
            (0.0, -0.18, 2.98),
            (0.0, -0.14, 2.86),
        ],
        [0.024, 0.022, 0.020, 0.018, 0.015],
        segments=6,
        mat_name="Mat_Frame",
    )
    scroll_back = create_tube(
        "ScrollCounterCurl",
        [
            (0.0, 0.05, 2.44),
            (0.0, 0.22, 2.60),
            (0.0, 0.24, 2.82),
            (0.0, 0.12, 2.90),
            (0.0, 0.08, 2.76),
        ],
        [0.024, 0.022, 0.020, 0.018, 0.014],
        segments=6,
        mat_name="Mat_Frame",
    )
    frame_parts.extend([scroll_main, scroll_curl, scroll_back])

    # Hanging lantern pagoda hood, bottom finial cup, and 4 curved cage ribs around globe (center at y=-0.96)
    ly = -0.96
    hood = create_lathe(
        "LanternHood",
        [(0.01, 3.26), (0.08, 3.20), (0.14, 3.08), (0.28, 2.96), (0.28, 2.92), (0.16, 2.92)],
        segments=10,
        axis="Z",
        mat_name="Mat_Frame",
        bevel_width=0.008,
        bevel_segments=2,
        bevel_angle_deg=48.0,
    )
    hood.location = (0.0, ly, 0.0)
    bpy.context.view_layer.objects.active = hood
    bpy.ops.object.transform_apply(location=True)
    frame_parts.append(hood)

    cup = create_lathe(
        "LanternCup",
        [(0.15, 2.54), (0.17, 2.50), (0.09, 2.44), (0.03, 2.34), (0.005, 2.30)],
        segments=10,
        axis="Z",
        mat_name="Mat_Frame",
        bevel_width=0.006,
        bevel_segments=2,
        bevel_angle_deg=48.0,
    )
    cup.location = (0.0, ly, 0.0)
    bpy.context.view_layer.objects.active = cup
    bpy.ops.object.transform_apply(location=True)
    frame_parts.append(cup)

    for r_idx in range(4):
        ang = (2.0 * math.pi * r_idx) / 4.0 + math.pi * 0.25
        ca, sa = math.cos(ang), math.sin(ang)
        rib = create_tube(
            f"CageRib_{r_idx}",
            [
                (ca * 0.23, ly + sa * 0.23, 2.93),
                (ca * 0.24, ly + sa * 0.24, 2.74),
                (ca * 0.15, ly + sa * 0.15, 2.53),
            ],
            [0.015, 0.014, 0.015],
            segments=5,
            mat_name="Mat_Frame",
        )
        frame_parts.append(rib)

    # Glowing warm lantern globe (Mat_Headlight)
    globe = create_lathe(
        "LanternGlobe",
        [
            (0.01, 2.53),
            (0.11, 2.56),
            (0.18, 2.66),
            (0.19, 2.76),
            (0.16, 2.87),
            (0.10, 2.93),
            (0.01, 2.94),
        ],
        segments=12,
        axis="Z",
        mat_name="Mat_Headlight",
    )
    globe.location = (0.0, ly, 0.0)
    bpy.context.view_layer.objects.active = globe
    bpy.ops.object.transform_apply(location=True)

    stone_obj = join_objects(stone_parts, "StonePlinth")
    frame_obj = join_objects(frame_parts, "IronScrollPost")
    ensure_uvs(stone_obj)
    ensure_uvs(frame_obj)
    ensure_uvs(globe)
    ground_scene_meshes(0.0)


# ==============================================================================
# 3. realm_gazebo_tent.glb
#    Sculpted scalloped big-top / festival canopy with ribbed spire and
#    striped fabric folds
#    Materials: Mat_Body, Mat_Stripe, Mat_Gold, Mat_Wood | ~9.5m dia, ~8.2m tall
# ==============================================================================

def _build_canopy_gore(name, a0, a1, mat_name):
    """Build a solid, double-faced scalloped fabric gore with concave catenary sag & valance folds."""
    bm = bmesh.new()
    u_steps = 2  # left seam, center fold, right seam (2 quads wide -> ~52 tris/gore)
    outer_prof = [
        (0.56, 7.05, 0.00, 0.00, 0.00),
        (1.78, 5.76, -0.09, -0.10, 0.00),
        (3.30, 4.62, -0.08, -0.14, 0.00),
        (4.75, 3.84, 0.08, -0.04, 0.00),
        (4.70, 3.58, 0.04, 0.00, -0.32),
    ]
    thickness = 0.055

    outer_grid = []
    inner_grid = []
    for r_base, z_base, sag_r, sag_z, drop in outer_prof:
        row_o = []
        row_i = []
        for ui in range(u_steps + 1):
            u = ui / u_steps
            ang = a0 + (a1 - a0) * u
            ca, sa = math.cos(ang), math.sin(ang)
            fold = math.sin(math.pi * u)
            r = r_base + sag_r * fold
            z = z_base + sag_z * fold + drop * fold
            row_o.append(bm.verts.new(Vector((ca * r, sa * r, z))))
            r_in = max(0.45, r - (thickness if drop == 0.0 else 0.045))
            z_in = z - thickness if drop == 0.0 else z + 0.015
            row_i.append(bm.verts.new(Vector((ca * r_in, sa * r_in, z_in))))
        outer_grid.append(row_o)
        inner_grid.append(row_i)

    n_p = len(outer_prof)
    for pi in range(n_p - 1):
        for ui in range(u_steps):
            bm.faces.new((outer_grid[pi][ui], outer_grid[pi + 1][ui], outer_grid[pi + 1][ui + 1], outer_grid[pi][ui + 1]))
            bm.faces.new((inner_grid[pi][ui], inner_grid[pi][ui + 1], inner_grid[pi + 1][ui + 1], inner_grid[pi + 1][ui]))

    for ui in range(u_steps):
        bm.faces.new((outer_grid[-1][ui], inner_grid[-1][ui], inner_grid[-1][ui + 1], outer_grid[-1][ui + 1]))
        bm.faces.new((inner_grid[0][ui], outer_grid[0][ui], outer_grid[0][ui + 1], inner_grid[0][ui + 1]))

    for pi in range(n_p - 1):
        bm.faces.new((outer_grid[pi][0], inner_grid[pi][0], inner_grid[pi + 1][0], outer_grid[pi + 1][0]))
        bm.faces.new((inner_grid[pi][-1], outer_grid[pi][-1], outer_grid[pi + 1][-1], inner_grid[pi + 1][-1]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make_mesh_object(name, bm, mat_name=mat_name, smooth=True)


def build_realm_gazebo_tent():
    wood_parts = []
    gold_parts = []
    body_gores = []
    stripe_gores = []

    # Circular wooden pavilion floor deck (diameter ~9.3m)
    wood_parts.append(
        create_lathe(
            "WoodDeck",
            [(0.01, 0.0), (4.65, 0.0), (4.65, 0.26), (0.01, 0.26)],
            segments=12,
            axis="Z",
            mat_name="Mat_Wood",
            bevel_width=0.025,
            bevel_segments=2,
            bevel_angle_deg=55.0,
        )
    )

    # 6 Beveled Wooden Perimeter Posts, Diagonal Eaves Braces & Gold Collars
    n_posts = 6
    post_r = 4.02
    for i in range(n_posts):
        ang = (2.0 * math.pi * i) / n_posts
        ca, sa = math.cos(ang), math.sin(ang)
        px, py = ca * post_r, sa * post_r

        # Gold base boot (smooth lathe collar)
        boot = create_lathe(
            f"PostBoot_{i}",
            [(0.22, 0.26), (0.22, 0.38), (0.17, 0.46), (0.01, 0.46)],
            segments=6,
            axis="Z",
            mat_name="Mat_Gold",
        )
        boot.location = (px, py, 0.0)
        bpy.context.view_layer.objects.active = boot
        bpy.ops.object.transform_apply(location=True)
        gold_parts.append(boot)

        # Beveled wooden column (6-sided, bevel only top/bottom cap edges >= 68 deg)
        wood_parts.append(
            create_beveled_prism(
                f"WoodPost_{i}",
                n_sides=6,
                r_bottom=0.165,
                r_top=0.145,
                height=3.38,
                center=(px, py, 0.46),
                bevel=0.012,
                segments=2,
                bevel_angle_deg=68.0,
                mat_name="Mat_Wood",
            )
        )

        # Gold capital ring
        cap = create_lathe(
            f"PostCap_{i}",
            [(0.15, 3.82), (0.22, 3.88), (0.22, 3.96), (0.01, 3.96)],
            segments=6,
            axis="Z",
            mat_name="Mat_Gold",
        )
        cap.location = (px, py, 0.0)
        bpy.context.view_layer.objects.active = cap
        bpy.ops.object.transform_apply(location=True)
        gold_parts.append(cap)

        # Wooden interior eaves strut supporting canopy ribs
        wood_parts.append(
            create_tube(
                f"WoodBrace_{i}",
                [(px * 0.98, py * 0.98, 3.05), (ca * 3.12, sa * 3.12, 4.42)],
                [0.085, 0.075],
                segments=4,
                mat_name="Mat_Wood",
            )
        )

        # Gold perimeter finial drop at eave peak
        gold_parts.append(
            create_beveled_prism(
                f"EaveFinial_{i}",
                n_sides=4,
                r_bottom=0.09,
                r_top=0.04,
                height=0.16,
                tip_height=0.08,
                center=(ca * 4.74, sa * 4.74, 3.74),
                bevel=0.0,
                mat_name="Mat_Gold",
            )
        )

    # Wooden hexagonal eave tie-beam ring connecting all 6 post capitals
    beam_pts = [
        (math.cos(2.0 * math.pi * i / n_posts) * post_r, math.sin(2.0 * math.pi * i / n_posts) * post_r, 3.88)
        for i in range(n_posts)
    ]
    wood_parts.append(create_tube("WoodEaveBeamRing", beam_pts, 0.11, segments=4, mat_name="Mat_Wood", closed_loop=True))

    # 12 Sculpted Scalloped Big-Top Gores (6 Mat_Body alternating with 6 Mat_Stripe), dia ~9.5m
    n_gores = 12
    for g in range(n_gores):
        a0 = (2.0 * math.pi * g) / n_gores
        a1 = (2.0 * math.pi * (g + 1)) / n_gores
        if g % 2 == 0:
            body_gores.append(_build_canopy_gore(f"GoreBody_{g}", a0, a1, "Mat_Body"))
        else:
            stripe_gores.append(_build_canopy_gore(f"GoreStripe_{g}", a0, a1, "Mat_Stripe"))

    # Ribbed Gold Spire & Crown Collar (z=6.96..8.20m)
    gold_parts.append(
        create_lathe(
            "SpireCollar",
            [(0.40, 6.96), (0.76, 6.98), (0.74, 7.16), (0.56, 7.26), (0.38, 7.36), (0.01, 7.38)],
            segments=10,
            axis="Z",
            mat_name="Mat_Gold",
        )
    )
    gold_parts.append(
        create_beveled_prism(
            "RibbedSpire",
            n_sides=8,
            r_bottom=0.34,
            r_top=0.08,
            height=0.64,
            tip_height=0.22,
            center=(0.0, 0.0, 7.34),
            bevel=0.010,
            segments=2,
            bevel_angle_deg=72.0,
            mat_name="Mat_Gold",
            flute_ratio=0.74,
        )
    )

    wood_obj = join_objects(wood_parts, "GazeboWood")
    gold_obj = join_objects(gold_parts, "GazeboGold")
    body_obj = join_objects(body_gores, "CanopyBody")
    stripe_obj = join_objects(stripe_gores, "CanopyStripe")
    ensure_uvs(wood_obj)
    ensure_uvs(gold_obj)
    ensure_uvs(body_obj)
    ensure_uvs(stripe_obj)
    ground_scene_meshes(0.0)


# ==============================================================================
# 4. realm_crystal_spire.glb
#    Clustered beveled hexagonal prism crystals emerging from faceted rock base
#    Materials: Mat_Accent, Mat_Rock, Mat_Gold | ~2.8m wide, ~4.8m tall
# ==============================================================================

def _create_faceted_rock(name, center, scale_xyz, rot_euler, seed=1.0):
    """Build a crisp stylized low-poly faceted rock outcrop with 2-segment beveled edges."""
    bm = bmesh.new()
    n_s = 6
    rings_spec = [
        (0.0, 0.94),
        (0.50, 1.00),
        (0.95, 0.48),
    ]
    rings = []
    for z_t, r_t in rings_spec:
        ring = []
        for s in range(n_s):
            ang = (2.0 * math.pi * s) / n_s + z_t * 0.25
            jitter = 1.0 + 0.18 * math.sin(s * 2.3 + seed + z_t * 3.1)
            px = math.cos(ang) * r_t * jitter * scale_xyz[0]
            py = math.sin(ang) * r_t * jitter * scale_xyz[1]
            pz = z_t * scale_xyz[2]
            ring.append(bm.verts.new(Vector((px, py, pz))))
        rings.append(ring)

    for i in range(len(rings) - 1):
        for s in range(n_s):
            sn = (s + 1) % n_s
            bm.faces.new((rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]))
    bm.faces.new(tuple(reversed(rings[0])))
    bm.faces.new(tuple(rings[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    obj = make_mesh_object(name, bm, mat_name="Mat_Rock", location=center, smooth=True)
    obj.rotation_euler = rot_euler
    apply_modifiers_and_finish(
        obj,
        bevel_width=0.042,
        bevel_segments=2,
        bevel_angle_deg=34.0,
        smooth=True,
        smart_uv=False,
    )
    return obj


def build_realm_crystal_spire():
    rock_parts = []
    crystal_parts = []
    gold_parts = []

    # Faceted stylized rock base (~2.8m wide footprint)
    rock_specs = [
        ("RockCore", (0.0, 0.0, 0.0), (1.16, 1.06, 1.18), (0.0, 0.0, 0.15), 1.1),
        ("RockFlankL", (-0.74, 0.28, 0.0), (0.78, 0.72, 0.90), (0.08, -0.14, 0.85), 2.4),
        ("RockFlankR", (0.72, -0.26, 0.0), (0.78, 0.72, 0.84), (-0.10, 0.12, 1.95), 3.7),
    ]
    for r_name, loc, scl, rot, seed in rock_specs:
        rock_parts.append(_create_faceted_rock(r_name, loc, scl, rot, seed=seed))

    # Clustered beveled hexagonal prism crystals emerging from the rock base (peak ~4.8m)
    crystals_spec = [
        ("CrystalHero", (0.0, 0.0, 0.56), (0.04, -0.05, 0.22), 0.40, 0.34, 3.16, 1.08),
        ("CrystalNorthW", (-0.34, 0.28, 0.50), (-0.24, -0.26, 0.62), 0.28, 0.23, 2.32, 0.76),
        ("CrystalSouthE", (0.38, -0.26, 0.44), (0.26, 0.28, -0.45), 0.26, 0.21, 1.96, 0.66),
        ("CrystalWest", (-0.58, -0.18, 0.34), (0.18, -0.46, 0.90), 0.22, 0.18, 1.42, 0.54),
        ("CrystalNorthE", (0.34, 0.46, 0.38), (-0.38, 0.22, -0.82), 0.21, 0.17, 1.32, 0.52),
        ("CrystalSouth", (0.04, -0.60, 0.28), (0.48, 0.06, 0.12), 0.18, 0.14, 0.94, 0.42),
    ]
    for c_name, loc, rot, rb, rt, sh, th in crystals_spec:
        crystal_parts.append(
            create_beveled_prism(
                c_name,
                n_sides=6,
                r_bottom=rb,
                r_top=rt,
                height=sh,
                tip_height=th,
                center=loc,
                rot=rot,
                bevel=0.020,
                segments=2,
                bevel_angle_deg=48.0,
                mat_name="Mat_Accent",
            )
        )

    # Golden rune root collar & faceted gold ore nugget nestled in rock socket
    gold_parts.append(
        create_beveled_prism(
            "GoldRootCollar",
            n_sides=6,
            r_bottom=0.66,
            r_top=0.52,
            height=0.22,
            center=(0.0, 0.0, 0.88),
            rot=(0.04, -0.05, 0.22),
            bevel=0.022,
            segments=2,
            bevel_angle_deg=48.0,
            mat_name="Mat_Gold",
        )
    )
    gold_parts.append(
        create_beveled_prism(
            "GoldOre_0",
            n_sides=6,
            r_bottom=0.16,
            r_top=0.11,
            height=0.20,
            tip_height=0.11,
            center=(0.46, 0.24, 0.72),
            rot=(0.3, -0.4, 0.6),
            bevel=0.015,
            segments=2,
            bevel_angle_deg=48.0,
            mat_name="Mat_Gold",
        )
    )

    rock_obj = join_objects(rock_parts, "RockBase")
    crystals_obj = join_objects(crystal_parts, "CrystalSpireCluster")
    gold_obj = join_objects(gold_parts, "CrystalGoldTrim")
    ensure_uvs(rock_obj)
    ensure_uvs(crystals_obj)
    ensure_uvs(gold_obj)
    ground_scene_meshes(0.0)


# ==============================================================================
# 5. realm_flower_cluster.glb
#    Lush stylized 3D blooming flowerbed cluster with beveled petals,
#    centers, and broad leaves
#    Materials: Mat_Canopy, Mat_Accent, Mat_Gold | ~1.6m diameter
# ==============================================================================

def _create_broad_leaf(name, angle_z, length=0.78, width=0.26, pitch=0.18):
    """Build a solid, arched broad leaf with a folded V-midrib and 2-segment beveled edges."""
    bm = bmesh.new()
    prof = [
        (0.06, 0.03, 0.06),
        (0.40, width, 0.16),
        (length, 0.02, 0.07),
    ]
    top_rows = []
    bot_rows = []
    ca, sa = math.cos(angle_z), math.sin(angle_z)
    fwd = Vector((ca, sa, 0.0))
    side = Vector((-sa, ca, 0.0))

    for r_d, hw, z_h in prof:
        z_arch = z_h + r_d * pitch * 0.35
        thick = 0.026
        p_l = fwd * r_d - side * hw + Vector((0, 0, z_arch + 0.03))
        p_c = fwd * r_d + Vector((0, 0, z_arch))
        p_r = fwd * r_d + side * hw + Vector((0, 0, z_arch + 0.03))
        top_rows.append([bm.verts.new(p_l), bm.verts.new(p_c), bm.verts.new(p_r)])
        bot_rows.append([
            bm.verts.new(p_l - Vector((0, 0, thick))),
            bm.verts.new(p_c - Vector((0, 0, thick))),
            bm.verts.new(p_r - Vector((0, 0, thick))),
        ])

    for i in range(len(prof) - 1):
        for j in range(2):
            bm.faces.new((top_rows[i][j], top_rows[i + 1][j], top_rows[i + 1][j + 1], top_rows[i][j + 1]))
            bm.faces.new((bot_rows[i][j], bot_rows[i][j + 1], bot_rows[i + 1][j + 1], bot_rows[i + 1][j]))
        bm.faces.new((top_rows[i][0], bot_rows[i][0], bot_rows[i + 1][0], top_rows[i + 1][0]))
        bm.faces.new((bot_rows[i][2], top_rows[i][2], top_rows[i + 1][2], bot_rows[i + 1][2]))

    for j in range(2):
        bm.faces.new((bot_rows[0][j], top_rows[0][j], top_rows[0][j + 1], bot_rows[0][j + 1]))
        bm.faces.new((top_rows[-1][j], bot_rows[-1][j], bot_rows[-1][j + 1], top_rows[-1][j + 1]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = make_mesh_object(name, bm, mat_name="Mat_Canopy", smooth=True)
    apply_modifiers_and_finish(obj, bevel_width=0.009, bevel_segments=2, bevel_angle_deg=65.0, smooth=True, smart_uv=False)
    return obj


def _create_flower_bloom(name, head_pos, tilt_euler, radius=0.25, n_petals=5):
    """Build a cupped ring of beveled 3D teardrop petals (Mat_Accent) + golden center (Mat_Gold)."""
    rot_m = Euler(tilt_euler, "XYZ").to_matrix()
    center_v = Vector(head_pos)
    petal_objs = []

    for p in range(n_petals):
        ang = (2.0 * math.pi * p) / n_petals
        bm = bmesh.new()
        r0 = radius * 0.24
        r2 = radius * 0.98
        w0 = radius * 0.36
        thick = radius * 0.14

        # Plump 3-corner teardrop wedge: 2-segment bevel rounds the base & tip into smooth petals (~64 tris/petal)
        pts_top = [
            Vector((r0, -w0, 0.01)),
            Vector((r0, w0, 0.01)),
            Vector((r2, 0.0, 0.07)),
        ]
        pts_bot = [
            Vector((r0, -w0, -thick)),
            Vector((r0, w0, -thick)),
            Vector((r2, 0.0, 0.07 - thick * 0.85)),
        ]
        vt = [bm.verts.new(v) for v in pts_top]
        vb = [bm.verts.new(v) for v in pts_bot]

        bm.faces.new((vt[0], vt[2], vt[1]))
        bm.faces.new((vb[0], vb[1], vb[2]))
        bm.faces.new((vt[0], vb[0], vb[2], vt[2]))
        bm.faces.new((vt[2], vb[2], vb[1], vt[1]))
        bm.faces.new((vb[0], vt[0], vt[1], vb[1]))

        p_rot = Matrix.Rotation(ang, 4, "Z")
        full_xform = Matrix.Translation(center_v) @ rot_m.to_4x4() @ p_rot
        bmesh.ops.transform(bm, matrix=full_xform, verts=bm.verts)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

        pet = make_mesh_object(f"{name}_P{p}", bm, mat_name="Mat_Accent", smooth=True)
        apply_modifiers_and_finish(pet, bevel_width=radius * 0.055, bevel_segments=2, bevel_angle_deg=45.0, smooth=True, smart_uv=False)
        petal_objs.append(pet)

    # Plump golden flower dome center (Mat_Gold)
    gold_r = radius * 0.34
    gold_center = create_lathe(
        f"{name}_Center",
        [
            (0.005, -0.02),
            (gold_r * 0.92, -0.015),
            (gold_r, 0.025),
            (gold_r * 0.65, gold_r * 0.42),
            (0.005, gold_r * 0.52),
        ],
        segments=8,
        axis="Z",
        mat_name="Mat_Gold",
    )
    gold_center.location = center_v
    gold_center.rotation_euler = tilt_euler
    bpy.context.view_layer.objects.active = gold_center
    bpy.ops.object.transform_apply(location=True, rotation=True)

    return petal_objs, gold_center


def build_realm_flower_cluster():
    canopy_parts = []
    accent_parts = []
    gold_parts = []

    # Low leafy mound cushion anchoring cluster
    canopy_parts.append(
        create_lathe(
            "FoliageMound",
            [(0.01, 0.0), (0.58, 0.0), (0.52, 0.06), (0.34, 0.11), (0.01, 0.12)],
            segments=8,
            axis="Z",
            mat_name="Mat_Canopy",
            bevel_width=0.015,
            bevel_segments=2,
            bevel_angle_deg=55.0,
        )
    )

    # 5 broad radiating stylized leaves (~1.60m outer diameter)
    n_leaves = 5
    for i in range(n_leaves):
        ang = (2.0 * math.pi * i) / n_leaves + (0.14 if i % 2 else -0.08)
        leaf_len = 0.80 if i % 2 == 0 else 0.74
        leaf_w = 0.27 if i % 2 == 0 else 0.24
        pitch = 0.16 if i % 2 == 0 else 0.26
        canopy_parts.append(_create_broad_leaf(f"BroadLeaf_{i}", ang, length=leaf_len, width=leaf_w, pitch=pitch))

    # 3 full blooming flowers (5 + 5 + 5 = 15 petals) + 1 plump opening flower bud
    blooms_spec = [
        ("CenterHero", (0.0, 0.0, 0.08), (0.02, -0.02, 0.34), (0.0, 0.0, 0.64), (0.06, 0.05, 0.2), 0.32, 5),
        ("OuterNE", (0.09, 0.08, 0.08), (0.26, 0.22, 0.28), (0.38, 0.32, 0.48), (-0.28, 0.26, 0.5), 0.24, 5),
        ("OuterNW", (-0.10, 0.07, 0.08), (-0.28, 0.18, 0.26), (-0.42, 0.22, 0.44), (-0.20, -0.32, 1.3), 0.23, 5),
    ]
    for b_name, p0, p1, p2, tilt, rad, n_pet in blooms_spec:
        canopy_parts.append(create_tube(f"Stem_{b_name}", [p0, p1, p2], [0.036, 0.030, 0.025], segments=5, mat_name="Mat_Canopy"))
        petals, gold_c = _create_flower_bloom(b_name, p2, tilt, radius=rad, n_petals=n_pet)
        accent_parts.extend(petals)
        gold_parts.append(gold_c)

    # 4th stem topped with a sculpted beveled bud
    canopy_parts.append(create_tube("Stem_BudS", [(0.02, -0.10, 0.08), (0.08, -0.28, 0.26), (0.10, -0.38, 0.40)], [0.034, 0.028, 0.024], segments=5, mat_name="Mat_Canopy"))
    accent_parts.append(
        create_beveled_prism(
            "BudBulb",
            n_sides=4,
            r_bottom=0.09,
            r_top=0.11,
            height=0.11,
            tip_height=0.09,
            center=(0.10, -0.38, 0.39),
            rot=(0.32, 0.08, 0.0),
            bevel=0.015,
            segments=2,
            bevel_angle_deg=52.0,
            mat_name="Mat_Accent",
        )
    )

    canopy_obj = join_objects(canopy_parts, "ClusterLeavesAndStems")
    accent_obj = join_objects(accent_parts, "ClusterPetals")
    gold_obj = join_objects(gold_parts, "ClusterCenters")
    ensure_uvs(canopy_obj)
    ensure_uvs(accent_obj)
    ensure_uvs(gold_obj)
    ground_scene_meshes(0.0)


# ==============================================================================
# DISPATCH & OPTIMIZATION (KHR_mesh_quantization ONLY, no Draco/Meshopt)
# ==============================================================================

BUILDERS = {
    "realm_shrine_temple": build_realm_shrine_temple,
    "realm_lantern_post": build_realm_lantern_post,
    "realm_gazebo_tent": build_realm_gazebo_tent,
    "realm_crystal_spire": build_realm_crystal_spire,
    "realm_flower_cluster": build_realm_flower_cluster,
}


def export_and_optimize(raw_path, out_path):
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
    tmp_dir = tempfile.mkdtemp(prefix="nbr_realm_glb_")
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
            export_and_optimize(raw_path, out_path)
            size = os.path.getsize(out_path)
            total_bytes += size
            print(f"[GLB] {key:24s} -> {tris:5d} tris | {size / 1024.0:6.1f} KB")
        print(f"\nBuilt {len(BUILDERS)} quantized realm GLB models. Total: {total_bytes / 1024.0:.1f} KB")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
