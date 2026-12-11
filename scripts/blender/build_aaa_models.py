#!/usr/bin/env python3
"""
Blender 4.0.2 Headless AAA Asset Sculpting Pipeline for Numberblock Rally!
Generates 26 beveled, smooth-shaded, UV-mapped studio .glb meshes into public/models/
and optimizes them with KHR_mesh_quantization (no Draco/Meshopt).

Coordinate convention (Blender -> glTF export_yup=True):
  Blender +X -> glTF +X (width / wheel axle)
  Blender +Z -> glTF +Y (up)
  Blender -Y -> glTF +Z (forward)
  Blender +Y -> glTF -Z (rear)
"""

import math
import os
import shutil
import subprocess
import sys
import tempfile

import bmesh
import bpy
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(PROJECT_ROOT, "public", "models")

# Exact 17 named material slots used by AssetLibrary / RallyKartMesh
MATERIAL_DEFS = {
    "Mat_Body": {"color": (0.90, 0.22, 0.21, 1.0), "roughness": 0.24, "metallic": 0.15},
    "Mat_Stripe": {"color": (0.97, 0.97, 0.98, 1.0), "roughness": 0.22, "metallic": 0.10},
    "Mat_Accent": {"color": (0.99, 0.78, 0.18, 1.0), "roughness": 0.26, "metallic": 0.20},
    "Mat_Frame": {"color": (0.12, 0.14, 0.17, 1.0), "roughness": 0.55, "metallic": 0.25},
    "Mat_Chrome": {"color": (0.85, 0.88, 0.92, 1.0), "roughness": 0.16, "metallic": 0.92},
    "Mat_Cushion": {"color": (0.18, 0.20, 0.24, 1.0), "roughness": 0.78, "metallic": 0.00},
    "Mat_Tire": {"color": (0.10, 0.11, 0.13, 1.0), "roughness": 0.82, "metallic": 0.00},
    "Mat_Rim": {"color": (0.82, 0.85, 0.90, 1.0), "roughness": 0.20, "metallic": 0.85},
    "Mat_Spoke": {"color": (0.92, 0.94, 0.97, 1.0), "roughness": 0.18, "metallic": 0.88},
    "Mat_Caliper": {"color": (0.92, 0.16, 0.16, 1.0), "roughness": 0.28, "metallic": 0.35},
    "Mat_Headlight": {"color": (1.00, 0.97, 0.84, 1.0), "roughness": 0.10, "metallic": 0.05, "emissive": (1.0, 0.95, 0.78)},
    "Mat_Trunk": {"color": (0.36, 0.22, 0.13, 1.0), "roughness": 0.88, "metallic": 0.00},
    "Mat_Canopy": {"color": (0.20, 0.58, 0.22, 1.0), "roughness": 0.80, "metallic": 0.00},
    "Mat_Rock": {"color": (0.45, 0.43, 0.41, 1.0), "roughness": 0.88, "metallic": 0.02},
    "Mat_Wood": {"color": (0.58, 0.36, 0.18, 1.0), "roughness": 0.74, "metallic": 0.00},
    "Mat_Stone": {"color": (0.72, 0.70, 0.66, 1.0), "roughness": 0.82, "metallic": 0.00},
    "Mat_Gold": {"color": (0.98, 0.78, 0.20, 1.0), "roughness": 0.18, "metallic": 0.92},
    "Mat_Water": {"color": (0.12, 0.72, 0.98, 1.0), "roughness": 0.08, "metallic": 0.04, "emissive": (0.10, 0.56, 0.95), "emissive_strength": 0.55},
    "Mat_Spring": {"color": (0.14, 0.68, 0.98, 1.0), "roughness": 0.24, "metallic": 0.74},
    "Mat_Afterburner": {"color": (1.00, 0.58, 0.14, 1.0), "roughness": 0.14, "metallic": 0.05, "emissive": (1.00, 0.48, 0.08), "emissive_strength": 2.4},
    "Mat_Rainbow_R": {"color": (0.96, 0.18, 0.20, 1.0), "roughness": 0.28, "metallic": 0.04, "emissive": (0.96, 0.18, 0.20), "emissive_strength": 0.85},
    "Mat_Rainbow_O": {"color": (0.99, 0.48, 0.12, 1.0), "roughness": 0.28, "metallic": 0.04, "emissive": (0.99, 0.48, 0.12), "emissive_strength": 0.85},
    "Mat_Rainbow_Y": {"color": (0.99, 0.86, 0.14, 1.0), "roughness": 0.28, "metallic": 0.04, "emissive": (0.99, 0.86, 0.14), "emissive_strength": 0.85},
    "Mat_Rainbow_G": {"color": (0.16, 0.82, 0.34, 1.0), "roughness": 0.28, "metallic": 0.04, "emissive": (0.16, 0.82, 0.34), "emissive_strength": 0.85},
    "Mat_Rainbow_B": {"color": (0.14, 0.56, 0.98, 1.0), "roughness": 0.28, "metallic": 0.04, "emissive": (0.14, 0.56, 0.98), "emissive_strength": 0.85},
    "Mat_Rainbow_P": {"color": (0.64, 0.24, 0.94, 1.0), "roughness": 0.28, "metallic": 0.04, "emissive": (0.64, 0.24, 0.94), "emissive_strength": 0.85},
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


def make_empty(name, parent=None, location=(0.0, 0.0, 0.0)):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.2
    obj.location = location
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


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
    if obj.type != "MESH" or len(obj.data.polygons) == 0:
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
    bevel_angle_deg=32.0,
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
    depsgraph = bpy.context.evaluated_depsgraph_get()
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
    segments=28,
    axis="Z",
    mat_name="Mat_Body",
    closed_ring=False,
    parent=None,
    smooth=True,
):
    """Revolve profile [(r, z), ...] around Z (or X if axis=='X' where profile is [(r, x), ...])."""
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
    return make_mesh_object(name, bm, mat_name=mat_name, parent=parent, smooth=smooth)


def create_loft(
    name,
    sections,
    mat_name="Mat_Body",
    closed_caps=True,
    parent=None,
    smooth=True,
):
    """Loft a list of vertex rings [[Vector, ...], ...] with identical ring length."""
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
    return make_mesh_object(name, bm, mat_name=mat_name, parent=parent, smooth=smooth)


def rounded_rect_ring(cx, cy, cz, rx, rz, n_per_corner=3, pinch_top=1.0, corner_r=0.35):
    """Generate a smooth rounded-rectangle cross-section in XZ at Y=cy."""
    pts = []
    # Build 4 corners in CCW order looking from -Y
    cr = min(rx, rz) * corner_r
    ax = max(0.001, rx - cr)
    az = max(0.001, rz - cr)
    corners = [
        (ax, az, 0.0, math.pi * 0.5),
        (-ax, az, math.pi * 0.5, math.pi),
        (-ax, -az, math.pi, math.pi * 1.5),
        (ax, -az, math.pi * 1.5, math.pi * 2.0),
    ]
    for ox, oz, a0, a1 in corners:
        for k in range(n_per_corner):
            t = k / max(1, n_per_corner - 1)
            ang = a0 + (a1 - a0) * t
            px = ox + math.cos(ang) * cr
            pz = oz + math.sin(ang) * cr
            if pz > 0:
                px *= 1.0 - (1.0 - pinch_top) * (pz / max(1e-4, rz))
            pts.append((cx + px, cy, cz + pz))
    return pts


def create_tube(name, points, radii, segments=12, mat_name="Mat_Chrome", closed_caps=True, parent=None):
    """Sweep a circular cross-section along 3D polyline points with parallel transport."""
    pts = [Vector(p) for p in points]
    if isinstance(radii, (int, float)):
        r_list = [float(radii)] * len(pts)
    else:
        r_list = [float(r) for r in radii]

    sections = []
    prev_t = None
    normal = None
    for i, p in enumerate(pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
            if t.length < 1e-6:
                t = (pts[i + 1] - pts[i]).normalized()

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

    return create_loft(name, sections, mat_name=mat_name, closed_caps=closed_caps, parent=parent, smooth=True)


def create_beveled_box(
    name,
    size,
    center=(0.0, 0.0, 0.0),
    bevel=0.03,
    segments=2,
    mat_name="Mat_Body",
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
    apply_modifiers_and_finish(obj, bevel_width=bevel, bevel_segments=segments, smart_uv=True)
    return obj


# ==============================================================================
# 1. WHEELS (Radius 0.5, Width 0.3 along X, centered at (0,0,0), forward -Y/glTF+Z)
# ==============================================================================

def build_wheel_base(variant):
    spin_group = make_empty("SpinGroup")
    knuckle = make_empty("StaticKnuckle")

    # Profile radii & widths
    if variant == "offroad":
        tire_r_outer = 0.475
        tire_r_rim = 0.285
        half_w = 0.150
        rim_lip_r = 0.295
        spoke_count = 6
        disc_r = 0.20
    elif variant == "f1":
        tire_r_outer = 0.50
        tire_r_rim = 0.325
        half_w = 0.150
        rim_lip_r = 0.335
        spoke_count = 10
        disc_r = 0.24
    elif variant == "mono":
        tire_r_outer = 0.50
        tire_r_rim = 0.300
        half_w = 0.150
        rim_lip_r = 0.310
        spoke_count = 6
        disc_r = 0.21
    else:  # sport
        tire_r_outer = 0.50
        tire_r_rim = 0.315
        half_w = 0.150
        rim_lip_r = 0.325
        spoke_count = 5
        disc_r = 0.215

    # Tire profile (r, x) revolved around X
    if variant == "f1":
        prof = [
            (tire_r_rim, -half_w * 0.82),
            (tire_r_rim + 0.045, -half_w * 0.96),
            (tire_r_outer - 0.025, -half_w),
            (tire_r_outer, -half_w * 0.80),
            (tire_r_outer, half_w * 0.80),
            (tire_r_outer - 0.025, half_w),
            (tire_r_rim + 0.045, half_w * 0.96),
            (tire_r_rim, half_w * 0.82),
            (tire_r_rim - 0.015, half_w * 0.65),
            (tire_r_rim - 0.015, -half_w * 0.65),
        ]
    elif variant == "mono":
        prof = [
            (tire_r_rim, -half_w * 0.72),
            (tire_r_rim + 0.06, -half_w * 0.94),
            (tire_r_outer - 0.055, -half_w),
            (tire_r_outer - 0.012, -half_w * 0.52),
            (tire_r_outer, 0.0),
            (tire_r_outer - 0.012, half_w * 0.52),
            (tire_r_outer - 0.055, half_w),
            (tire_r_rim + 0.06, half_w * 0.94),
            (tire_r_rim, half_w * 0.72),
            (tire_r_rim - 0.015, half_w * 0.55),
            (tire_r_rim - 0.015, -half_w * 0.55),
        ]
    else:
        prof = [
            (tire_r_rim, -half_w * 0.78),
            (tire_r_rim + 0.05, -half_w * 0.96),
            (tire_r_outer - 0.035, -half_w),
            (tire_r_outer - 0.006, -half_w * 0.68),
            (tire_r_outer, -half_w * 0.28),
            (tire_r_outer - 0.006, -half_w * 0.16),  # tread groove
            (tire_r_outer, -half_w * 0.04),
            (tire_r_outer, half_w * 0.04),
            (tire_r_outer - 0.006, half_w * 0.16),
            (tire_r_outer, half_w * 0.28),
            (tire_r_outer - 0.006, half_w * 0.68),
            (tire_r_outer - 0.035, half_w),
            (tire_r_rim + 0.05, half_w * 0.96),
            (tire_r_rim, half_w * 0.78),
            (tire_r_rim - 0.015, half_w * 0.60),
            (tire_r_rim - 0.015, -half_w * 0.60),
        ]

    tire_obj = create_lathe("Tire", prof, segments=28, axis="X", mat_name="Mat_Tire", closed_ring=True, parent=spin_group)

    if variant == "offroad":
        # Add 14 staggered chevron knobby tread blocks around perimeter up to r=0.50
        lug_objs = [tire_obj]
        n_lugs = 14
        for i in range(n_lugs):
            ang = (2.0 * math.pi * i) / n_lugs
            for side in (-1, 1):
                a = ang + (0.11 if side > 0 else 0.0)
                r_mid = 0.483
                cy = math.cos(a) * r_mid
                cz = math.sin(a) * r_mid
                lug = create_beveled_box(
                    f"Lug_{i}_{side}",
                    size=(0.11, 0.075, 0.035),
                    center=(side * 0.068, cy, cz),
                    bevel=0.008,
                    segments=1,
                    mat_name="Mat_Tire",
                    rot=(a + math.pi * 0.5, 0.0, side * 0.28),
                )
                lug_objs.append(lug)
        tire_obj = join_objects(lug_objs, "Tire", parent=spin_group)

    ensure_uvs(tire_obj)

    # Rim barrel (Mat_Rim)
    rim_prof = [
        (rim_lip_r - 0.025, -half_w * 0.76),
        (rim_lip_r, -half_w * 0.78),
        (rim_lip_r, -half_w * 0.65),
        (rim_lip_r - 0.032, -half_w * 0.55),
        (rim_lip_r - 0.032, half_w * 0.55),
        (rim_lip_r, half_w * 0.65),
        (rim_lip_r, half_w * 0.78),
        (rim_lip_r - 0.025, half_w * 0.76),
    ]
    rim_barrel = create_lathe("RimBarrel", rim_prof, segments=24, axis="X", mat_name="Mat_Rim", closed_ring=True)

    rim_parts = [rim_barrel]

    # Sculpted spokes (Mat_Spoke)
    sides = (-1, 1) if variant == "mono" else (1,)
    for side in sides:
        x_hub = side * (half_w * 0.48 if variant == "mono" else half_w * 0.42)
        x_tip = side * (half_w * 0.70 if variant == "mono" else half_w * 0.66)
        spoke_r_outer = rim_lip_r - 0.028
        for i in range(spoke_count):
            ang = (2.0 * math.pi * i) / spoke_count
            ca, sa = math.cos(ang), math.sin(ang)
            if variant == "sport":
                # Y-split sculpted spoke
                for branch in (-0.14, 0.14):
                    ba = ang + branch
                    p0 = Vector((x_hub, ca * 0.07, sa * 0.07))
                    p1 = Vector((x_hub * 0.8 + x_tip * 0.2, math.cos(ang + branch * 0.4) * 0.16, math.sin(ang + branch * 0.4) * 0.16))
                    p2 = Vector((x_tip, math.cos(ba) * spoke_r_outer, math.sin(ba) * spoke_r_outer))
                    sp = create_tube(f"Spoke_{side}_{i}_{branch}", [p0, p1, p2], [0.022, 0.019, 0.016], segments=6, mat_name="Mat_Spoke")
                    rim_parts.append(sp)
            else:
                p0 = Vector((x_hub, ca * 0.075, sa * 0.075))
                p1 = Vector(((x_hub + x_tip) * 0.5, ca * (spoke_r_outer * 0.55), sa * (spoke_r_outer * 0.55)))
                p2 = Vector((x_tip, ca * spoke_r_outer, sa * spoke_r_outer))
                r_sp = 0.017 if variant == "f1" else 0.024
                sp = create_tube(f"Spoke_{side}_{i}", [p0, p1, p2], [r_sp * 1.15, r_sp, r_sp * 0.88], segments=6, mat_name="Mat_Spoke")
                rim_parts.append(sp)

        if variant == "offroad":
            # 12 beadlock bolts around outer lip
            for b in range(12):
                ba = (2.0 * math.pi * b) / 12
                bolt = create_beveled_box(
                    f"BeadBolt_{b}",
                    size=(0.018, 0.018, 0.018),
                    center=(side * half_w * 0.76, math.cos(ba) * (rim_lip_r - 0.012), math.sin(ba) * (rim_lip_r - 0.012)),
                    bevel=0.004,
                    segments=1,
                    mat_name="Mat_Spoke",
                    rot=(ba, 0, 0),
                )
                rim_parts.append(bolt)

    rim_obj = join_objects(rim_parts, "Rim", parent=spin_group)
    ensure_uvs(rim_obj)

    # BrakeDisc (Mat_Chrome) with slotted cooling vents (Mat_Frame)
    disc_x = 0.0 if variant == "mono" else -0.028
    disc_prof = [
        (0.06, disc_x - 0.012),
        (disc_r, disc_x - 0.012),
        (disc_r, disc_x + 0.012),
        (0.06, disc_x + 0.012),
    ]
    disc_base = create_lathe("BrakeDiscBase", disc_prof, segments=22, axis="X", mat_name="Mat_Chrome", closed_ring=True)
    disc_parts = [disc_base]
    slot_r = disc_r * 0.72
    slot_len = disc_r * 0.36
    for v in range(10):
        va = (2.0 * math.pi * v) / 10.0
        slot = create_beveled_box(
            f"RotorSlot_{v}",
            size=(0.028, slot_len, 0.014),
            center=(disc_x, math.cos(va) * slot_r, math.sin(va) * slot_r),
            bevel=0.002,
            segments=1,
            mat_name="Mat_Frame",
            rot=(va + 0.42, 0.0, 0.0),
        )
        disc_parts.append(slot)
    disc_obj = join_objects(disc_parts, "BrakeDisc", parent=spin_group)
    ensure_uvs(disc_obj)

    # Hub (Mat_Chrome) + 5 lug nuts
    if variant == "mono":
        hub_prof = [
            (0.0, -half_w * 0.62),
            (0.068, -half_w * 0.56),
            (0.088, -half_w * 0.35),
            (0.088, half_w * 0.35),
            (0.068, half_w * 0.56),
            (0.0, half_w * 0.62),
        ]
    else:
        hub_prof = [
            (0.0, -half_w * 0.35),
            (0.075, -half_w * 0.35),
            (0.092, half_w * 0.35),
            (0.075, half_w * 0.54),
            (0.042, half_w * 0.64),
            (0.0, half_w * 0.66),
        ]
    hub_base = create_lathe("HubBase", hub_prof, segments=16, axis="X", mat_name="Mat_Chrome", closed_ring=False)
    hub_parts = [hub_base]
    for side in sides:
        x_lug = side * (half_w * 0.50 if variant == "mono" else half_w * 0.54)
        for l_idx in range(5):
            la = (2.0 * math.pi * l_idx) / 5.0
            lug = create_beveled_box(
                f"LugNut_{side}_{l_idx}",
                size=(0.024, 0.020, 0.020),
                center=(x_lug, math.cos(la) * 0.056, math.sin(la) * 0.056),
                bevel=0.004,
                segments=1,
                mat_name="Mat_Chrome",
                rot=(la, 0.0, 0.0),
            )
            hub_parts.append(lug)
    hub_obj = join_objects(hub_parts, "Hub", parent=spin_group)
    ensure_uvs(hub_obj)

    # StaticKnuckle -> Caliper (Mat_Caliper) positioned at glTF +Z / +Y => Blender -Y / +Z
    cal_h = 0.115 if variant == "f1" else 0.095
    cal_len = 0.135 if variant == "f1" else 0.115
    caliper = create_beveled_box(
        "Caliper",
        size=(0.062, cal_len, cal_h),
        center=(disc_x, -disc_r * 0.64, disc_r * 0.64),
        bevel=0.012,
        segments=2,
        mat_name="Mat_Caliper",
        rot=(-math.pi * 0.25, 0.0, 0.0),
        parent=knuckle,
    )
    ensure_uvs(caliper)


# ==============================================================================
# 2. 8 SCULPTED CHASSIS SHELLS (Grounded y=0 / Blender z=0, Forward -Y / glTF +Z)
# ==============================================================================

def build_chassis_unicycle():
    # Sleek arched aerodynamic fork + curved nose fairing & mudguard
    # Blender Y: nose at -1.05, rear at +1.05
    fork_l = create_tube(
        "ForkL",
        [(-0.24, 0.02, 0.28), (-0.23, -0.04, 0.62), (-0.15, 0.10, 0.88), (0.0, 0.22, 0.96)],
        [0.055, 0.065, 0.058, 0.052],
        segments=10,
        mat_name="Mat_Body",
    )
    fork_r = create_tube(
        "ForkR",
        [(0.24, 0.02, 0.28), (0.23, -0.04, 0.62), (0.15, 0.10, 0.88), (0.0, 0.22, 0.96)],
        [0.055, 0.065, 0.058, 0.052],
        segments=10,
        mat_name="Mat_Body",
    )
    # Curved aero nose fairing & wrapped mudguard
    fairing_secs = [
        rounded_rect_ring(0, -1.02, 0.42, 0.16, 0.10, pinch_top=0.7),
        rounded_rect_ring(0, -0.78, 0.56, 0.34, 0.19, pinch_top=0.75),
        rounded_rect_ring(0, -0.40, 0.68, 0.44, 0.22, pinch_top=0.8),
        rounded_rect_ring(0, 0.10, 0.72, 0.46, 0.20, pinch_top=0.85),
        rounded_rect_ring(0, 0.58, 0.66, 0.38, 0.16, pinch_top=0.8),
        rounded_rect_ring(0, 0.95, 0.58, 0.22, 0.10, pinch_top=0.7),
    ]
    fairing = create_loft("Fairing", fairing_secs, mat_name="Mat_Body")
    apply_modifiers_and_finish(fairing, subsurf=1)

    stripe = create_beveled_box("Stripe", (0.16, 1.35, 0.07), center=(0.0, -0.22, 0.84), bevel=0.02, mat_name="Mat_Stripe", rot=(-0.18, 0, 0))
    accent_l = create_beveled_box("SideFinL", (0.07, 0.88, 0.18), center=(-0.44, 0.05, 0.64), bevel=0.02, mat_name="Mat_Accent")
    accent_r = create_beveled_box("SideFinR", (0.07, 0.88, 0.18), center=(0.44, 0.05, 0.64), bevel=0.02, mat_name="Mat_Accent")

    # Lower pedal frame + chrome footpegs
    skid = create_beveled_box("Skid", (0.54, 1.15, 0.10), center=(0.0, 0.05, 0.14), bevel=0.03, mat_name="Mat_Frame")
    pegs = create_tube("Footpegs", [(-0.56, -0.10, 0.24), (0.56, -0.10, 0.24)], 0.038, segments=10, mat_name="Mat_Chrome")
    stanchion_l = create_tube("StanchionL", [(-0.24, 0.0, 0.14), (-0.23, -0.03, 0.45)], 0.032, segments=10, mat_name="Mat_Chrome")
    stanchion_r = create_tube("StanchionR", [(0.24, 0.0, 0.14), (0.23, -0.03, 0.45)], 0.032, segments=10, mat_name="Mat_Chrome")

    body = join_objects([fork_l, fork_r, fairing], "Body")
    accent = join_objects([accent_l, accent_r], "Accent")
    chrome = join_objects([pegs, stanchion_l, stanchion_r], "Chrome")
    ensure_uvs(body)
    ensure_uvs(accent)
    ensure_uvs(chrome)
    ground_scene_meshes(0.0)


def build_chassis_moto():
    # Café-racer teardrop fuel tank, sweeping side fairings, rear tail cowl, front fork shroud
    tank_secs = [
        rounded_rect_ring(0, -0.78, 0.56, 0.18, 0.14, pinch_top=0.72),
        rounded_rect_ring(0, -0.45, 0.72, 0.34, 0.22, pinch_top=0.78),
        rounded_rect_ring(0, -0.08, 0.76, 0.38, 0.23, pinch_top=0.80),
        rounded_rect_ring(0, 0.32, 0.62, 0.28, 0.16, pinch_top=0.85),
        rounded_rect_ring(0, 0.78, 0.60, 0.30, 0.15, pinch_top=0.82),
        rounded_rect_ring(0, 1.24, 0.72, 0.24, 0.14, pinch_top=0.72),
    ]
    tank = create_loft("TankAndTail", tank_secs, mat_name="Mat_Body")
    apply_modifiers_and_finish(tank, subsurf=1)

    # Sweeping side fairings
    fair_secs = [
        rounded_rect_ring(0, -1.10, 0.42, 0.22, 0.15, pinch_top=0.75),
        rounded_rect_ring(0, -0.72, 0.46, 0.46, 0.22, pinch_top=0.82),
        rounded_rect_ring(0, -0.15, 0.42, 0.50, 0.20, pinch_top=0.88),
        rounded_rect_ring(0, 0.45, 0.40, 0.42, 0.17, pinch_top=0.88),
    ]
    side_fairing = create_loft("SideFairing", fair_secs, mat_name="Mat_Body")
    apply_modifiers_and_finish(side_fairing, subsurf=1)

    stripe = create_beveled_box("Stripe", (0.16, 1.55, 0.06), center=(0.0, -0.15, 0.94), bevel=0.02, mat_name="Mat_Stripe", rot=(-0.05, 0, 0))
    cowl_accent = create_beveled_box("NoseCowl", (0.44, 0.46, 0.26), center=(0.0, -0.96, 0.58), bevel=0.05, mat_name="Mat_Accent", rot=(0.35, 0, 0))
    belly = create_beveled_box("BellyPan", (0.58, 1.48, 0.18), center=(0.0, 0.05, 0.18), bevel=0.04, mat_name="Mat_Frame")
    fork_l = create_tube("ForkL", [(-0.18, -1.06, 0.16), (-0.16, -0.78, 0.74)], 0.036, segments=10, mat_name="Mat_Chrome")
    fork_r = create_tube("ForkR", [(0.18, -1.06, 0.16), (0.16, -0.78, 0.74)], 0.036, segments=10, mat_name="Mat_Chrome")
    swingarm = create_tube("Swingarm", [(-0.22, 0.45, 0.22), (-0.22, 1.12, 0.22), (0.22, 1.12, 0.22), (0.22, 0.45, 0.22)], 0.032, segments=8, mat_name="Mat_Chrome", closed_caps=False)

    body = join_objects([tank, side_fairing], "Body")
    chrome = join_objects([fork_l, fork_r, swingarm], "Chrome")
    ensure_uvs(body)
    ensure_uvs(chrome)
    ground_scene_meshes(0.0)


def build_chassis_trike():
    # Sleek delta tapered nosecone + sculpted twin rear wheel haunches & contoured cockpit tub
    nose_secs = [
        rounded_rect_ring(0, -1.32, 0.24, 0.16, 0.09, pinch_top=0.68),
        rounded_rect_ring(0, -0.95, 0.34, 0.36, 0.16, pinch_top=0.75),
        rounded_rect_ring(0, -0.45, 0.42, 0.58, 0.20, pinch_top=0.84),
        rounded_rect_ring(0, 0.25, 0.44, 0.76, 0.22, pinch_top=0.88),
        rounded_rect_ring(0, 0.95, 0.46, 0.80, 0.22, pinch_top=0.88),
        rounded_rect_ring(0, 1.28, 0.40, 0.62, 0.18, pinch_top=0.82),
    ]
    hull = create_loft("DeltaHull", nose_secs, mat_name="Mat_Body")
    apply_modifiers_and_finish(hull, subsurf=1)

    # Twin sculpted rear wheel haunches
    haunches = []
    for side in (-1, 1):
        h_secs = [
            rounded_rect_ring(side * 0.68, 0.22, 0.34, 0.18, 0.16, pinch_top=0.82),
            rounded_rect_ring(side * 0.72, 0.68, 0.46, 0.22, 0.22, pinch_top=0.80),
            rounded_rect_ring(side * 0.68, 1.18, 0.40, 0.20, 0.18, pinch_top=0.78),
        ]
        h = create_loft(f"Haunch_{side}", h_secs, mat_name="Mat_Body")
        apply_modifiers_and_finish(h, subsurf=1)
        haunches.append(h)

    body = join_objects([hull] + haunches, "Body")
    ensure_uvs(body)

    tub = create_beveled_box("CockpitTub", (0.98, 1.35, 0.26), center=(0.0, 0.20, 0.38), bevel=0.05, mat_name="Mat_Frame")
    stripe = create_beveled_box("Stripe", (0.22, 1.25, 0.06), center=(0.0, -0.68, 0.56), bevel=0.02, mat_name="Mat_Stripe", rot=(-0.16, 0, 0))
    vent_l = create_beveled_box("VentL", (0.14, 0.55, 0.14), center=(-0.74, 0.58, 0.56), bevel=0.03, mat_name="Mat_Accent")
    vent_r = create_beveled_box("VentR", (0.14, 0.55, 0.14), center=(0.74, 0.58, 0.56), bevel=0.03, mat_name="Mat_Accent")
    fork_bridge = create_tube("ForkBridge", [(-0.22, -1.16, 0.18), (-0.18, -0.96, 0.54), (0.18, -0.96, 0.54), (0.22, -1.16, 0.18)], 0.034, segments=10, mat_name="Mat_Chrome", closed_caps=False)
    accent = join_objects([vent_l, vent_r], "Accent")
    ensure_uvs(accent)
    ensure_uvs(fork_bridge)
    ground_scene_meshes(0.0)


def build_chassis_jeep():
    # Beveled boxy-but-smooth Pixar 4x4 tub, flared wheel arches, vented hood louver, chrome bullbar & side steps
    tub_main = create_beveled_box("JeepTub", (1.44, 2.75, 0.52), center=(0.0, 0.0, 0.48), bevel=0.09, segments=2, mat_name="Mat_Body")
    hood = create_beveled_box("JeepHood", (1.26, 0.92, 0.24), center=(0.0, -0.88, 0.72), bevel=0.07, segments=2, mat_name="Mat_Body")
    rear_deck = create_beveled_box("RearDeck", (1.34, 0.65, 0.22), center=(0.0, 1.02, 0.74), bevel=0.06, segments=2, mat_name="Mat_Body")

    # 4 Flared sculpted wheel arches
    arches = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            arch = create_beveled_box(
                f"Arch_{sx}_{sy}",
                size=(0.24, 0.76, 0.22),
                center=(sx * 0.78, sy * 0.88, 0.56),
                bevel=0.05,
                segments=2,
                mat_name="Mat_Accent",
            )
            arches.append(arch)

    hood_louver = create_beveled_box("HoodLouver", (0.68, 0.42, 0.07), center=(0.0, -0.78, 0.85), bevel=0.02, mat_name="Mat_Stripe")
    hood_slat_l = create_beveled_box("HoodSlatL", (0.22, 0.34, 0.045), center=(-0.20, -0.78, 0.88), bevel=0.012, mat_name="Mat_Frame")
    hood_slat_r = create_beveled_box("HoodSlatR", (0.22, 0.34, 0.045), center=(0.20, -0.78, 0.88), bevel=0.012, mat_name="Mat_Frame")
    grille = create_beveled_box("Grille", (0.94, 0.10, 0.30), center=(0.0, -1.36, 0.56), bevel=0.025, mat_name="Mat_Frame")
    step_l = create_beveled_box("StepL", (0.18, 1.15, 0.08), center=(-0.82, 0.0, 0.22), bevel=0.02, mat_name="Mat_Frame")
    step_r = create_beveled_box("StepR", (0.18, 1.15, 0.08), center=(0.82, 0.0, 0.22), bevel=0.02, mat_name="Mat_Frame")
    skid = create_beveled_box("Skid", (1.10, 2.55, 0.14), center=(0.0, 0.0, 0.16), bevel=0.04, mat_name="Mat_Frame")
    tow_l = create_beveled_box("TowShackleL", (0.08, 0.10, 0.08), center=(-0.40, -1.44, 0.30), bevel=0.015, mat_name="Mat_Accent")
    tow_r = create_beveled_box("TowShackleR", (0.08, 0.10, 0.08), center=(0.40, -1.44, 0.30), bevel=0.015, mat_name="Mat_Accent")

    # Tubular chrome front bullbar & rear roll cage brace
    bullbar = create_tube(
        "Bullbar",
        [(-0.56, -1.36, 0.24), (-0.54, -1.48, 0.58), (0.0, -1.50, 0.62), (0.54, -1.48, 0.58), (0.56, -1.36, 0.24)],
        0.038,
        segments=10,
        mat_name="Mat_Chrome",
        closed_caps=False,
    )
    rollhoop = create_tube(
        "RollHoop",
        [(-0.58, 0.72, 0.78), (-0.52, 0.78, 1.12), (0.52, 0.78, 1.12), (0.58, 0.72, 0.78)],
        0.042,
        segments=10,
        mat_name="Mat_Chrome",
        closed_caps=False,
    )
    roll_diag = create_tube(
        "RollCageBrace",
        [(-0.46, 0.78, 1.10), (0.0, 1.08, 0.80), (0.46, 0.78, 1.10)],
        0.030,
        segments=8,
        mat_name="Mat_Chrome",
        closed_caps=False,
    )

    body = join_objects([tub_main, hood, rear_deck], "Body")
    accent = join_objects(arches + [tow_l, tow_r], "Accent")
    frame = join_objects([hood_slat_l, hood_slat_r, grille, step_l, step_r, skid], "Frame")
    chrome = join_objects([bullbar, rollhoop, roll_diag], "Chrome")
    ensure_uvs(body)
    ensure_uvs(hood_louver)
    ensure_uvs(accent)
    ensure_uvs(frame)
    ensure_uvs(chrome)
    ground_scene_meshes(0.0)


def build_chassis_cruiser():
    # Hero Mario-Kart / Formula-Rally chassis: tapered F1 nosecone, sweeping sidepods with air scoops, central stripe, rear engine cowl & diffuser
    nose_secs = [
        rounded_rect_ring(0, -1.62, 0.24, 0.20, 0.10, pinch_top=0.65),
        rounded_rect_ring(0, -1.20, 0.34, 0.34, 0.16, pinch_top=0.74),
        rounded_rect_ring(0, -0.60, 0.44, 0.52, 0.22, pinch_top=0.80),
        rounded_rect_ring(0, 0.10, 0.46, 0.58, 0.24, pinch_top=0.84),
        rounded_rect_ring(0, 0.85, 0.54, 0.54, 0.26, pinch_top=0.76),
        rounded_rect_ring(0, 1.48, 0.46, 0.36, 0.18, pinch_top=0.74),
    ]
    mono_hull = create_loft("MonoHull", nose_secs, mat_name="Mat_Body")
    apply_modifiers_and_finish(mono_hull, subsurf=1)

    # Sweeping sculpted sidepods (left & right)
    sidepods = []
    intakes = []
    for side in (-1, 1):
        pod_secs = [
            rounded_rect_ring(side * 0.64, -0.52, 0.30, 0.22, 0.16, pinch_top=0.78),
            rounded_rect_ring(side * 0.72, -0.10, 0.34, 0.26, 0.20, pinch_top=0.82),
            rounded_rect_ring(side * 0.70, 0.52, 0.34, 0.24, 0.20, pinch_top=0.80),
            rounded_rect_ring(side * 0.56, 1.15, 0.32, 0.16, 0.15, pinch_top=0.75),
        ]
        pod = create_loft(f"Sidepod_{side}", pod_secs, mat_name="Mat_Body")
        apply_modifiers_and_finish(pod, subsurf=1)
        sidepods.append(pod)
        intake = create_beveled_box(
            f"Intake_{side}",
            size=(0.30, 0.18, 0.22),
            center=(side * 0.66, -0.50, 0.32),
            bevel=0.03,
            mat_name="Mat_Frame",
        )
        intakes.append(intake)

    # Front wing, aero bargeboards & sidepod trim
    front_wing = create_beveled_box("FrontWing", (1.68, 0.34, 0.08), center=(0.0, -1.46, 0.14), bevel=0.025, mat_name="Mat_Accent")
    wing_end_l = create_beveled_box("WingEndL", (0.06, 0.42, 0.20), center=(-0.84, -1.46, 0.20), bevel=0.018, mat_name="Mat_Accent")
    wing_end_r = create_beveled_box("WingEndR", (0.06, 0.42, 0.20), center=(0.84, -1.46, 0.20), bevel=0.018, mat_name="Mat_Accent")
    barge_l = create_beveled_box("AeroPodL", (0.06, 0.46, 0.22), center=(-0.60, -0.78, 0.26), bevel=0.016, mat_name="Mat_Accent", rot=(0.0, 0.0, -0.22))
    barge_r = create_beveled_box("AeroPodR", (0.06, 0.46, 0.22), center=(0.60, -0.78, 0.26), bevel=0.016, mat_name="Mat_Accent", rot=(0.0, 0.0, 0.22))

    stripe = create_beveled_box("CenterStripe", (0.24, 2.25, 0.07), center=(0.0, -0.30, 0.63), bevel=0.02, mat_name="Mat_Stripe", rot=(-0.10, 0, 0))
    airbox = create_beveled_box("AirboxScoop", (0.26, 0.48, 0.24), center=(0.0, 0.72, 0.80), bevel=0.04, mat_name="Mat_Body")
    t_cam = create_beveled_box("TCamPod", (0.34, 0.10, 0.055), center=(0.0, 0.64, 0.94), bevel=0.015, mat_name="Mat_Frame")
    floor_plank = create_beveled_box("FloorPlank", (1.38, 2.85, 0.09), center=(0.0, 0.05, 0.12), bevel=0.03, mat_name="Mat_Frame")
    diffuser = create_beveled_box("Diffuser", (0.96, 0.42, 0.16), center=(0.0, 1.42, 0.18), bevel=0.025, mat_name="Mat_Frame", rot=(0.24, 0, 0))
    roll_trim = create_tube("RollTrim", [(-0.24, 0.48, 0.62), (0.0, 0.62, 0.86), (0.24, 0.48, 0.62)], 0.032, segments=10, mat_name="Mat_Chrome", closed_caps=False)

    body = join_objects([mono_hull, airbox] + sidepods, "Body")
    accent = join_objects([front_wing, wing_end_l, wing_end_r, barge_l, barge_r], "Accent")
    frame = join_objects(intakes + [t_cam, floor_plank, diffuser], "Frame")
    ensure_uvs(body)
    ensure_uvs(stripe)
    ensure_uvs(accent)
    ensure_uvs(frame)
    ensure_uvs(roll_trim)
    ground_scene_meshes(0.0)


def build_chassis_rocket():
    # Aerodynamic needle nosecone, curved swept delta fuselage wings, rear vertical stabilizer strakes & brushed metallic trim
    fuselage_secs = [
        rounded_rect_ring(0, -1.78, 0.34, 0.08, 0.08, pinch_top=0.85, corner_r=0.48),
        rounded_rect_ring(0, -1.35, 0.38, 0.24, 0.18, pinch_top=0.82, corner_r=0.45),
        rounded_rect_ring(0, -0.75, 0.44, 0.44, 0.25, pinch_top=0.84, corner_r=0.42),
        rounded_rect_ring(0, 0.05, 0.46, 0.56, 0.27, pinch_top=0.84, corner_r=0.40),
        rounded_rect_ring(0, 0.95, 0.46, 0.50, 0.26, pinch_top=0.84, corner_r=0.42),
        rounded_rect_ring(0, 1.62, 0.44, 0.34, 0.22, pinch_top=0.86, corner_r=0.46),
    ]
    fuselage = create_loft("Fuselage", fuselage_secs, mat_name="Mat_Body")
    apply_modifiers_and_finish(fuselage, subsurf=1)

    # Swept delta fuselage wings
    wings = []
    strakes = []
    for side in (-1, 1):
        w_secs = [
            rounded_rect_ring(side * 0.48, -0.25, 0.32, 0.12, 0.07),
            rounded_rect_ring(side * 0.72, 0.38, 0.30, 0.24, 0.06),
            rounded_rect_ring(side * 0.88, 1.08, 0.28, 0.18, 0.05),
        ]
        w = create_loft(f"Wing_{side}", w_secs, mat_name="Mat_Body")
        apply_modifiers_and_finish(w, subsurf=1)
        wings.append(w)

        fin = create_beveled_box(
            f"Stabilizer_{side}",
            size=(0.07, 0.78, 0.42),
            center=(side * 0.86, 1.05, 0.50),
            bevel=0.02,
            mat_name="Mat_Accent",
            rot=(0.25, side * -0.18, 0.0),
        )
        strakes.append(fin)

    stripe = create_beveled_box("RocketStripe", (0.20, 2.30, 0.06), center=(0.0, -0.45, 0.68), bevel=0.02, mat_name="Mat_Stripe", rot=(-0.06, 0, 0))
    coaming = create_beveled_box("CockpitCoaming", (0.76, 1.12, 0.18), center=(0.0, 0.12, 0.48), bevel=0.04, mat_name="Mat_Frame")
    dorsal_intake = create_beveled_box("DorsalIntake", (0.14, 0.72, 0.22), center=(0.0, 1.04, 0.68), bevel=0.03, mat_name="Mat_Frame", rot=(-0.08, 0, 0))
    turbine_ring = create_lathe("TurbineRing", [(0.24, 1.54), (0.34, 1.54), (0.36, 1.70), (0.26, 1.70)], segments=20, axis="Y", mat_name="Mat_Chrome", closed_ring=True)
    ab_core = create_lathe("AfterburnerCore", [(0.16, 1.56), (0.23, 1.56), (0.23, 1.68), (0.16, 1.68)], segments=18, axis="Y", mat_name="Mat_Afterburner", closed_ring=True)
    nose_collar = create_lathe("NoseCollar", [(0.14, -1.62), (0.20, -1.62), (0.23, -1.48), (0.17, -1.48)], segments=16, axis="Y", mat_name="Mat_Chrome", closed_ring=True)

    body = join_objects([fuselage] + wings, "Body")
    accent = join_objects(strakes, "Accent")
    frame = join_objects([coaming, dorsal_intake], "Frame")
    chrome = join_objects([turbine_ring, nose_collar], "Chrome")
    ensure_uvs(body)
    ensure_uvs(stripe)
    ensure_uvs(accent)
    ensure_uvs(frame)
    ensure_uvs(chrome)
    ensure_uvs(ab_core)
    ground_scene_meshes(0.0)


def build_chassis_skate_deck():
    # Concave skateboard cruiser deck with curved kicknose & kicktail, bevelled edges, racing stripe, CNC aluminum hanger brackets
    # Profile from nose (-1.40) to tail (+1.40)
    deck_secs = []
    spine = [
        (-1.38, 0.46, 0.24, 0.045),
        (-1.12, 0.34, 0.56, 0.048),
        (-0.78, 0.27, 0.68, 0.050),
        (0.00, 0.25, 0.70, 0.050),
        (0.78, 0.27, 0.68, 0.050),
        (1.12, 0.34, 0.56, 0.048),
        (1.38, 0.46, 0.24, 0.045),
    ]
    for y, z, rx, rz in spine:
        ring = rounded_rect_ring(0, y, z, rx, rz, n_per_corner=3, pinch_top=1.0, corner_r=0.38)
        # Concave dish on middle deck
        concave_ring = []
        for px, py, pz in ring:
            if abs(y) < 0.9 and pz > z:
                pz += 0.025 * (abs(px) / max(0.1, rx)) ** 2
            concave_ring.append((px, py, pz))
        deck_secs.append(concave_ring)

    deck = create_loft("Deck", deck_secs, mat_name="Mat_Body")
    apply_modifiers_and_finish(deck, subsurf=1)

    grip = create_beveled_box("GripPad", (1.16, 1.80, 0.03), center=(0.0, 0.0, 0.305), bevel=0.01, mat_name="Mat_Frame")
    stripe = create_beveled_box("DeckStripe", (0.24, 2.38, 0.035), center=(0.0, 0.0, 0.312), bevel=0.01, mat_name="Mat_Stripe")
    rail_l = create_beveled_box("RailL", (0.06, 1.65, 0.055), center=(-0.66, 0.0, 0.25), bevel=0.018, mat_name="Mat_Accent")
    rail_r = create_beveled_box("RailR", (0.06, 1.65, 0.055), center=(0.66, 0.0, 0.25), bevel=0.018, mat_name="Mat_Accent")

    # CNC aluminum truck hanger brackets front & rear
    trucks = []
    for ty in (-0.86, 0.86):
        baseplate = create_beveled_box(f"Baseplate_{ty}", (0.36, 0.30, 0.05), center=(0.0, ty, 0.19), bevel=0.012, mat_name="Mat_Chrome")
        hanger = create_tube(f"Hanger_{ty}", [(-0.66, ty, 0.10), (-0.18, ty, 0.13), (0.18, ty, 0.13), (0.66, ty, 0.10)], 0.042, segments=10, mat_name="Mat_Chrome")
        trucks.extend([baseplate, hanger])

    accent = join_objects([rail_l, rail_r], "Accent")
    chrome = join_objects(trucks, "Chrome")
    ensure_uvs(deck)
    ensure_uvs(accent)
    ensure_uvs(chrome)
    ground_scene_meshes(0.0)


def build_chassis_limo():
    # Stretched grand-touring aero shell, prominent front splitter, sculpted flank vents, sweeping rear deck
    limo_secs = [
        rounded_rect_ring(0, -1.86, 0.26, 0.62, 0.12, pinch_top=0.80),
        rounded_rect_ring(0, -1.30, 0.42, 0.84, 0.24, pinch_top=0.85),
        rounded_rect_ring(0, -0.45, 0.48, 0.90, 0.28, pinch_top=0.86),
        rounded_rect_ring(0, 0.45, 0.48, 0.90, 0.28, pinch_top=0.86),
        rounded_rect_ring(0, 1.30, 0.48, 0.86, 0.26, pinch_top=0.84),
        rounded_rect_ring(0, 1.86, 0.38, 0.72, 0.18, pinch_top=0.80),
    ]
    shell = create_loft("LimoShell", limo_secs, mat_name="Mat_Body")
    apply_modifiers_and_finish(shell, subsurf=1)

    splitter = create_beveled_box("FrontSplitter", (1.68, 0.46, 0.08), center=(0.0, -1.72, 0.12), bevel=0.025, mat_name="Mat_Frame")
    floor = create_beveled_box("Undertray", (1.58, 3.45, 0.10), center=(0.0, 0.0, 0.12), bevel=0.03, mat_name="Mat_Frame")
    diffuser = create_beveled_box("RearDiffuser", (1.36, 0.36, 0.14), center=(0.0, 1.76, 0.16), bevel=0.025, mat_name="Mat_Frame", rot=(0.20, 0, 0))
    hood_vent = create_beveled_box("HoodVent", (0.58, 0.36, 0.05), center=(0.0, -1.16, 0.66), bevel=0.014, mat_name="Mat_Frame", rot=(-0.10, 0, 0))

    stripe_l = create_beveled_box("StripeL", (0.14, 3.25, 0.05), center=(-0.18, -0.05, 0.73), bevel=0.015, mat_name="Mat_Stripe")
    stripe_r = create_beveled_box("StripeR", (0.14, 3.25, 0.05), center=(0.18, -0.05, 0.73), bevel=0.015, mat_name="Mat_Stripe")

    flank_l = create_beveled_box("FlankVentL", (0.10, 1.45, 0.18), center=(-0.89, 0.10, 0.44), bevel=0.025, mat_name="Mat_Accent")
    flank_r = create_beveled_box("FlankVentR", (0.10, 1.45, 0.18), center=(0.89, 0.10, 0.44), bevel=0.025, mat_name="Mat_Accent")
    gill_parts = []
    for side in (-1, 1):
        for g in range(3):
            gill = create_beveled_box(
                f"FlankGill_{side}_{g}",
                size=(0.05, 0.16, 0.14),
                center=(side * 0.92, -0.22 + g * 0.28, 0.44),
                bevel=0.01,
                mat_name="Mat_Frame",
                rot=(0.0, 0.0, side * 0.16),
            )
            gill_parts.append(gill)
    belt_l = create_tube("BeltL", [(-0.86, -1.25, 0.64), (-0.88, 0.0, 0.66), (-0.82, 1.35, 0.64)], 0.024, segments=8, mat_name="Mat_Chrome")
    belt_r = create_tube("BeltR", [(0.86, -1.25, 0.64), (0.88, 0.0, 0.66), (0.82, 1.35, 0.64)], 0.024, segments=8, mat_name="Mat_Chrome")

    frame = join_objects([splitter, floor, diffuser, hood_vent] + gill_parts, "Frame")
    stripe = join_objects([stripe_l, stripe_r], "Stripe")
    accent = join_objects([flank_l, flank_r], "Accent")
    chrome = join_objects([belt_l, belt_r], "Chrome")
    ensure_uvs(shell)
    ensure_uvs(frame)
    ensure_uvs(stripe)
    ensure_uvs(accent)
    ensure_uvs(chrome)
    ground_scene_meshes(0.0)


# ==============================================================================
# 3. 7 COCKPIT & AERO MODULES
# ==============================================================================

def build_seat_bucket():
    # Bolstered racing bucket seat shell (Mat_Body / Mat_Frame) + plush headrest & ribbed cushion (Mat_Cushion)
    shell_base = create_beveled_box("SeatBase", (0.58, 0.56, 0.12), center=(0.0, 0.0, 0.08), bevel=0.04, mat_name="Mat_Body")
    back_shell = create_beveled_box("BackShell", (0.56, 0.12, 0.78), center=(0.0, 0.24, 0.48), bevel=0.045, mat_name="Mat_Body", rot=(-0.18, 0, 0))
    bolster_l = create_beveled_box("BolsterL", (0.10, 0.50, 0.22), center=(-0.27, -0.02, 0.18), bevel=0.03, mat_name="Mat_Frame")
    bolster_r = create_beveled_box("BolsterR", (0.10, 0.50, 0.22), center=(0.27, -0.02, 0.18), bevel=0.03, mat_name="Mat_Frame")
    wing_l = create_beveled_box("WingL", (0.11, 0.24, 0.58), center=(-0.27, 0.18, 0.48), bevel=0.03, mat_name="Mat_Frame", rot=(-0.18, 0, 0.10))
    wing_r = create_beveled_box("WingR", (0.11, 0.24, 0.58), center=(0.27, 0.18, 0.48), bevel=0.03, mat_name="Mat_Frame", rot=(-0.18, 0, -0.10))

    cush_seat = create_beveled_box("CushSeat", (0.42, 0.46, 0.10), center=(0.0, -0.02, 0.15), bevel=0.03, mat_name="Mat_Cushion")
    cush_back = create_beveled_box("CushBack", (0.40, 0.10, 0.50), center=(0.0, 0.18, 0.42), bevel=0.03, mat_name="Mat_Cushion", rot=(-0.18, 0, 0))
    headrest = create_beveled_box("Headrest", (0.32, 0.12, 0.22), center=(0.0, 0.24, 0.78), bevel=0.045, mat_name="Mat_Cushion", rot=(-0.10, 0, 0))

    body = join_objects([shell_base, back_shell], "SeatShell")
    frame = join_objects([bolster_l, bolster_r, wing_l, wing_r], "SeatBolsters")
    cushion = join_objects([cush_seat, cush_back, headrest], "SeatCushion")
    ensure_uvs(body)
    ensure_uvs(frame)
    ensure_uvs(cushion)
    ground_scene_meshes(0.0)


def build_steering_gt():
    # Flat-bottom GT steering wheel centered at (0,0,0), wheel plane in XZ facing driver (+Y / glTF -Z)
    n = 28
    r = 0.21
    pts = []
    radii = []
    for i in range(n):
        ang = (2.0 * math.pi * i) / n
        x = math.cos(ang) * r
        z = math.sin(ang) * r
        if z < -0.135:
            z = -0.135  # Flat bottom!
        pts.append((x, 0.0, z))
        # Slightly thicker ergonomic grips at 9 and 3 o'clock
        grip = 0.028 if abs(math.cos(ang)) > 0.72 else 0.023
        radii.append(grip)
    pts.append(pts[0])
    radii.append(radii[0])
    rim = create_tube("GripRim", pts, radii, segments=10, mat_name="Mat_Frame", closed_caps=False)

    spoke_l = create_beveled_box("SpokeL", (0.16, 0.024, 0.044), center=(-0.10, 0.015, 0.0), bevel=0.008, mat_name="Mat_Chrome")
    spoke_r = create_beveled_box("SpokeR", (0.16, 0.024, 0.044), center=(0.10, 0.015, 0.0), bevel=0.008, mat_name="Mat_Chrome")
    spoke_b = create_beveled_box("SpokeB", (0.048, 0.024, 0.12), center=(0.0, 0.015, -0.075), bevel=0.008, mat_name="Mat_Chrome")
    boss = create_lathe("CenterBoss", [(0.0, -0.025), (0.062, -0.025), (0.068, 0.03), (0.0, 0.035)], segments=18, axis="Y", mat_name="Mat_Accent")

    chrome = join_objects([spoke_l, spoke_r, spoke_b], "Spokes")
    ensure_uvs(rim)
    ensure_uvs(chrome)
    ensure_uvs(boss)


def build_handlebar_rally():
    # Swept rally handlebars centered at stem clamp (0,0,0)
    bar = create_tube(
        "HandlebarTube",
        [(-0.24, 0.04, 0.02), (-0.14, 0.0, 0.04), (0.0, -0.01, 0.04), (0.14, 0.0, 0.04), (0.24, 0.04, 0.02)],
        0.022,
        segments=10,
        mat_name="Mat_Chrome",
    )
    stem = create_tube("Stem", [(0.0, -0.01, -0.10), (0.0, -0.01, 0.04)], 0.028, segments=10, mat_name="Mat_Chrome")
    clamp = create_beveled_box("StemClamp", (0.10, 0.07, 0.06), center=(0.0, -0.01, 0.045), bevel=0.014, mat_name="Mat_Accent")

    grip_l = create_tube("GripL", [(-0.23, 0.038, 0.02), (-0.39, 0.095, 0.00)], [0.034, 0.032], segments=10, mat_name="Mat_Frame")
    grip_r = create_tube("GripR", [(0.23, 0.038, 0.02), (0.39, 0.095, 0.00)], [0.034, 0.032], segments=10, mat_name="Mat_Frame")
    flange_l = create_lathe("FlangeL", [(0.02, -0.24), (0.046, -0.24), (0.046, -0.22), (0.02, -0.22)], segments=14, axis="X", mat_name="Mat_Frame")
    flange_r = create_lathe("FlangeR", [(0.02, 0.22), (0.046, 0.22), (0.046, 0.24), (0.02, 0.24)], segments=14, axis="X", mat_name="Mat_Frame")

    chrome = join_objects([bar, stem], "Handlebar")
    grips = join_objects([grip_l, grip_r, flange_l, flange_r], "Grips")
    ensure_uvs(chrome)
    ensure_uvs(grips)
    ensure_uvs(clamp)


def build_spoiler_aero():
    # Cambered racing airfoil wing (width ~1.45m), aerodynamic endplates, twin swan-neck struts, grounded y=0
    wing_secs = []
    for x in (-0.70, -0.35, 0.0, 0.35, 0.70):
        camber = 0.03 * (1.0 - (x / 0.70) ** 2)
        ring = [
            (x, -0.18, 0.42 + camber),
            (x, -0.02, 0.46 + camber),
            (x, 0.18, 0.50 + camber),
            (x, 0.20, 0.46 + camber),
            (x, 0.00, 0.41 + camber),
            (x, -0.17, 0.39 + camber),
        ]
        wing_secs.append(ring)
    wing = create_loft("AirfoilWing", wing_secs, mat_name="Mat_Body")
    apply_modifiers_and_finish(wing, subsurf=1)

    end_l = create_beveled_box("EndplateL", (0.05, 0.46, 0.28), center=(-0.72, 0.02, 0.44), bevel=0.015, mat_name="Mat_Accent")
    end_r = create_beveled_box("EndplateR", (0.05, 0.46, 0.28), center=(0.72, 0.02, 0.44), bevel=0.015, mat_name="Mat_Accent")
    strut_l = create_beveled_box("StrutL", (0.05, 0.18, 0.44), center=(-0.34, 0.02, 0.22), bevel=0.012, mat_name="Mat_Frame", rot=(-0.22, 0, 0))
    strut_r = create_beveled_box("StrutR", (0.05, 0.18, 0.44), center=(0.34, 0.02, 0.22), bevel=0.012, mat_name="Mat_Frame", rot=(-0.22, 0, 0))

    accent = join_objects([end_l, end_r], "Endplates")
    frame = join_objects([strut_l, strut_r], "Struts")
    ensure_uvs(wing)
    ensure_uvs(accent)
    ensure_uvs(frame)
    ground_scene_meshes(0.0)


def build_exhaust_twin():
    # Dual curved header pipes sweeping up into twin flared chrome/titanium exhaust tips with inner afterburner rings
    parts_frame = []
    parts_chrome = []
    parts_ab = []
    for side in (-1, 1):
        hdr = create_tube(
            f"Header_{side}",
            [(side * 0.16, -0.18, 0.06), (side * 0.19, 0.04, 0.10), (side * 0.20, 0.22, 0.24)],
            [0.042, 0.044, 0.048],
            segments=12,
            mat_name="Mat_Frame",
        )
        tip = create_tube(
            f"Tip_{side}",
            [(side * 0.20, 0.20, 0.22), (side * 0.20, 0.36, 0.36), (side * 0.20, 0.48, 0.44)],
            [0.052, 0.064, 0.072],
            segments=14,
            mat_name="Mat_Chrome",
        )
        ab_ring = create_tube(
            f"Afterburner_{side}",
            [(side * 0.20, 0.37, 0.368), (side * 0.20, 0.472, 0.434)],
            [0.042, 0.048],
            segments=12,
            mat_name="Mat_Afterburner",
        )
        parts_frame.append(hdr)
        parts_chrome.append(tip)
        parts_ab.append(ab_ring)

    headers = join_objects(parts_frame, "Headers")
    tips = join_objects(parts_chrome, "Tips")
    afterburners = join_objects(parts_ab, "Afterburners")
    ensure_uvs(headers)
    ensure_uvs(tips)
    ensure_uvs(afterburners)
    ground_scene_meshes(0.0)


def build_headlight_round():
    # Beveled circular chrome bezel housing + domed glowing lens facing glTF +Z (Blender -Y)
    bezel = create_lathe(
        "Bezel",
        [(0.11, -0.03), (0.155, -0.03), (0.165, 0.02), (0.13, 0.09), (0.0, 0.11)],
        segments=22,
        axis="Y",
        mat_name="Mat_Chrome",
    )
    lens = create_lathe(
        "Lens",
        [(0.0, -0.085), (0.08, -0.075), (0.125, -0.04), (0.132, 0.0), (0.0, 0.0)],
        segments=22,
        axis="Y",
        mat_name="Mat_Headlight",
    )
    ensure_uvs(bezel)
    ensure_uvs(lens)


def build_headlight_square():
    # Sleek beveled trapezoidal LED headlight housing + faceted crystal lens facing glTF +Z (Blender -Y)
    housing_secs = [
        rounded_rect_ring(0, -0.04, 0.0, 0.175, 0.092, n_per_corner=2, pinch_top=0.88, corner_r=0.25),
        rounded_rect_ring(0, 0.04, 0.0, 0.165, 0.085, n_per_corner=2, pinch_top=0.88, corner_r=0.25),
        rounded_rect_ring(0, 0.10, 0.0, 0.120, 0.062, n_per_corner=2, pinch_top=0.88, corner_r=0.25),
    ]
    housing = create_loft("Housing", housing_secs, mat_name="Mat_Chrome")
    lens = create_beveled_box("Lens", (0.28, 0.045, 0.13), center=(0.0, -0.042, 0.0), bevel=0.015, segments=2, mat_name="Mat_Headlight")
    ensure_uvs(housing)
    ensure_uvs(lens)


# ==============================================================================
# 4. 7 WORLD HERO PROPS (Grounded y=0 / Blender z=0)
# ==============================================================================

def build_tree_oak():
    # STRICTLY 2 meshes: Trunk (Mat_Trunk) and Canopy (Mat_Canopy), height ~5.2m, ~900-1400 tris
    # Flared-root tapered trunk
    trunk_secs = []
    trunk_rings = [
        (0.0, 0.0, 0.54),
        (0.0, 0.25, 0.40),
        (0.0, 0.60, 0.32),
        (0.02, 1.30, 0.27),
        (0.03, 2.15, 0.24),
        (0.0, 2.85, 0.22),
    ]
    for ox, z, r in trunk_rings:
        ring = []
        for s in range(14):
            ang = (2.0 * math.pi * s) / 14
            flute = 1.16 if (z < 0.65 and s % 2 == 0) else 1.0
            ring.append((ox + math.cos(ang) * r * flute, math.sin(ang) * r * flute, z))
        trunk_secs.append(ring)
    main_trunk = create_loft("MainTrunk", trunk_secs, mat_name="Mat_Trunk")

    # 3 forked upper boughs
    bough1 = create_tube("Bough1", [(0.0, 0.0, 2.55), (-0.42, 0.18, 3.10), (-0.78, 0.30, 3.65), (-0.98, 0.38, 3.95)], [0.16, 0.13, 0.10, 0.07], segments=10, mat_name="Mat_Trunk")
    bough2 = create_tube("Bough2", [(0.0, 0.0, 2.60), (0.45, -0.15, 3.15), (0.82, -0.24, 3.70), (1.02, -0.32, 4.00)], [0.16, 0.13, 0.10, 0.07], segments=10, mat_name="Mat_Trunk")
    bough3 = create_tube("Bough3", [(0.0, 0.0, 2.65), (0.06, 0.38, 3.25), (0.10, 0.65, 3.85), (0.12, 0.80, 4.18)], [0.15, 0.12, 0.09, 0.07], segments=10, mat_name="Mat_Trunk")
    trunk = join_objects([main_trunk, bough1, bough2, bough3], "Trunk")
    ensure_uvs(trunk)

    # 5 overlapping sculpted organic canopy puffs merged into single Canopy mesh (~800 tris + ~350 trunk = ~1150 tris)
    bm_canopy = bmesh.new()
    puffs = [
        (Vector((0.0, 0.0, 4.30)), Vector((1.42, 1.38, 1.08)), 0.11, 1.0),
        (Vector((-1.08, 0.36, 3.68)), Vector((1.08, 1.02, 0.88)), 0.12, 2.1),
        (Vector((1.10, -0.32, 3.75)), Vector((1.05, 0.98, 0.86)), 0.12, 3.2),
        (Vector((0.16, 0.96, 3.82)), Vector((0.98, 1.00, 0.84)), 0.11, 4.3),
        (Vector((-0.26, -0.92, 3.64)), Vector((0.96, 0.94, 0.80)), 0.11, 5.4),
    ]
    for center, rad, amp, seed in puffs:
        # UV-sphere 12x10 gives ~216 tris per puff * 5 = ~1080 -> keep 10x8 = 140 tris * 5 = 700 tris!
        res = bmesh.ops.create_uvsphere(bm_canopy, u_segments=12, v_segments=8, radius=1.0)
        for v in res["verts"]:
            p = v.co
            wave = (
                math.sin(p.x * 3.1 + seed) * math.cos(p.y * 2.7 - seed)
                + 0.5 * math.sin(p.z * 3.7 + seed * 1.7)
            )
            scale_mod = 1.0 + amp * wave
            v.co = Vector((
                center.x + p.x * rad.x * scale_mod,
                center.y + p.y * rad.y * scale_mod,
                center.z + p.z * rad.z * scale_mod,
            ))
    bmesh.ops.recalc_face_normals(bm_canopy, faces=bm_canopy.faces)
    canopy = make_mesh_object("Canopy", bm_canopy, mat_name="Mat_Canopy")
    ensure_uvs(canopy)
    ground_scene_meshes(0.0)


def build_tree_pine():
    # STRICTLY 2 meshes: Trunk (Mat_Trunk) and Canopy (Mat_Canopy), height ~6.0m, ~700-1200 tris
    trunk_prof = [
        (0.38, 0.0),
        (0.28, 0.35),
        (0.24, 0.80),
        (0.20, 1.60),
        (0.15, 3.20),
        (0.08, 4.80),
        (0.0, 5.20),
    ]
    trunk = create_lathe("Trunk", trunk_prof, segments=14, axis="Z", mat_name="Mat_Trunk")
    ensure_uvs(trunk)

    # 4 stacked sculpted scalloped bough tiers with mid-flare fold merged into single Canopy mesh
    bm_canopy = bmesh.new()
    tiers = [
        (1.25, 2.75, 1.52, 20, 0.0),
        (2.32, 3.85, 1.26, 20, 0.24),
        (3.38, 4.92, 0.98, 18, 0.52),
        (4.44, 6.00, 0.66, 16, 0.85),
    ]
    for z_bot, z_top, r_bot, segs, phase in tiers:
        ring_bot = []
        ring_flare = []
        ring_upper = []
        z_flare = z_bot * 0.65 + z_top * 0.35
        z_upper = z_bot * 0.30 + z_top * 0.70
        r_flare = r_bot * 0.72
        r_upper = r_bot * 0.36
        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs + phase
            scallop = 1.0 + 0.15 * math.sin(s * 4.0 + phase * 5.0)
            droop = -0.11 * (1.0 if s % 2 == 0 else -0.45)
            ring_bot.append(bm_canopy.verts.new(Vector((
                math.cos(ang) * r_bot * scallop,
                math.sin(ang) * r_bot * scallop,
                z_bot + droop,
            ))))
            ring_flare.append(bm_canopy.verts.new(Vector((
                math.cos(ang) * r_flare * (1.0 + 0.06 * math.sin(s * 4.0 + phase * 5.0)),
                math.sin(ang) * r_flare * (1.0 + 0.06 * math.sin(s * 4.0 + phase * 5.0)),
                z_flare,
            ))))
            ring_upper.append(bm_canopy.verts.new(Vector((
                math.cos(ang) * r_upper,
                math.sin(ang) * r_upper,
                z_upper,
            ))))
        v_top = bm_canopy.verts.new(Vector((0.0, 0.0, z_top)))
        v_ctr = bm_canopy.verts.new(Vector((0.0, 0.0, z_bot + 0.22)))
        for s in range(segs):
            sn = (s + 1) % segs
            bm_canopy.faces.new((ring_bot[s], ring_bot[sn], ring_flare[sn], ring_flare[s]))
            bm_canopy.faces.new((ring_flare[s], ring_flare[sn], ring_upper[sn], ring_upper[s]))
            bm_canopy.faces.new((ring_upper[s], ring_upper[sn], v_top))
            bm_canopy.faces.new((ring_bot[sn], ring_bot[s], v_ctr))

    bmesh.ops.recalc_face_normals(bm_canopy, faces=bm_canopy.faces)
    canopy = make_mesh_object("Canopy", bm_canopy, mat_name="Mat_Canopy")
    ensure_uvs(canopy)
    ground_scene_meshes(0.0)


def build_boulder_split():
    # Layered chiseled stylized Pixar cliff boulder with beveled rock facets, radius ~1.0m, grounded y=0
    bm = bmesh.new()
    # Main boulder + 2 interlocking rocky outcrops
    specs = [
        (Vector((0.0, 0.0, 0.66)), Vector((0.96, 0.88, 0.72)), 1.3),
        (Vector((-0.44, 0.28, 0.42)), Vector((0.55, 0.52, 0.46)), 3.7),
        (Vector((0.46, -0.24, 0.38)), Vector((0.52, 0.48, 0.42)), 6.1),
    ]
    for center, rad, seed in specs:
        res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        for v in res["verts"]:
            p = v.co
            # Chiseled planar quantization + organic variation
            facet = 1.0 + 0.16 * math.sin(p.x * 2.5 + seed) * math.cos(p.y * 2.9 - seed)
            pz = p.z * (0.72 if p.z < 0 else 1.05)
            v.co = Vector((
                center.x + p.x * rad.x * facet,
                center.y + p.y * rad.y * facet,
                max(0.0, center.z + pz * rad.z * facet),
            ))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    boulder = make_mesh_object("Boulder", bm, mat_name="Mat_Rock", smooth=False)
    apply_modifiers_and_finish(boulder, bevel_width=0.035, bevel_segments=2, bevel_angle_deg=24.0, smooth=True, smart_uv=True)
    ground_scene_meshes(0.0)


def build_arch_pillar():
    # Stepped ceremonial stone plinth (Mat_Stone) + fluted tapered pillar (Mat_Body) + decorative gold collar (Mat_Gold), height ~4.0m
    plinth = create_lathe(
        "Plinth",
        [
            (0.68, 0.0), (0.68, 0.24),
            (0.56, 0.28), (0.56, 0.54),
            (0.46, 0.58), (0.0, 0.58),
        ],
        segments=12,
        axis="Z",
        mat_name="Mat_Stone",
    )
    # Fluted tapered column
    bm = bmesh.new()
    segs = 20
    levels = [(0.56, 0.40), (1.80, 0.36), (3.15, 0.31), (3.42, 0.34)]
    rings = []
    for z, r in levels:
        ring = []
        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs
            flute = 0.93 if (0.7 < z < 3.3 and s % 2 == 1) else 1.0
            ring.append(bm.verts.new(Vector((math.cos(ang) * r * flute, math.sin(ang) * r * flute, z))))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[i][s], rings[i][sn], rings[i + 1][sn], rings[i + 1][s]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    column = make_mesh_object("Column", bm, mat_name="Mat_Body")

    cap = create_lathe(
        "CapCollar",
        [
            (0.32, 3.40), (0.44, 3.48), (0.46, 3.62),
            (0.40, 3.68), (0.54, 3.82), (0.54, 4.00), (0.0, 4.00),
        ],
        segments=16,
        axis="Z",
        mat_name="Mat_Gold",
    )
    ensure_uvs(plinth)
    ensure_uvs(column)
    ensure_uvs(cap)
    ground_scene_meshes(0.0)


def build_barrier_curb():
    # Beveled racing safety barrier block (Mat_Body + Mat_Stripe) with recessed bumper groove, width 2.2m, height 0.75m
    # Profile in YZ extruded along X (-1.10 to +1.10)
    secs = []
    xs = [-1.08, -0.95, 0.0, 0.95, 1.08]
    for x in xs:
        taper = 0.92 if abs(x) > 1.0 else 1.0
        ring = [
            (x, -0.32 * taper, 0.02),
            (x, -0.32 * taper, 0.22),
            (x, -0.22 * taper, 0.26),  # recessed bumper groove
            (x, -0.22 * taper, 0.44),
            (x, -0.30 * taper, 0.48),
            (x, -0.24 * taper, 0.73),
            (x, 0.24 * taper, 0.73),
            (x, 0.30 * taper, 0.48),
            (x, 0.22 * taper, 0.44),
            (x, 0.22 * taper, 0.26),
            (x, 0.32 * taper, 0.22),
            (x, 0.32 * taper, 0.02),
        ]
        secs.append(ring)
    body = create_loft("BarrierBody", secs, mat_name="Mat_Body")
    apply_modifiers_and_finish(body, bevel_width=0.02, bevel_segments=2, smart_uv=True)

    stripe_c = create_beveled_box("StripeCenter", (0.72, 0.50, 0.22), center=(0.0, 0.0, 0.35), bevel=0.02, mat_name="Mat_Stripe")
    stripe_l = create_beveled_box("StripeEndL", (0.28, 0.62, 0.22), center=(-0.82, 0.0, 0.60), bevel=0.02, mat_name="Mat_Stripe")
    stripe_r = create_beveled_box("StripeEndR", (0.28, 0.62, 0.22), center=(0.82, 0.0, 0.60), bevel=0.02, mat_name="Mat_Stripe")
    stripe = join_objects([stripe_c, stripe_l, stripe_r], "BarrierStripe")
    ensure_uvs(stripe)
    ground_scene_meshes(0.0)


def build_ramp_wedge():
    # Concave curved launch kicker ramp (Mat_Wood deck + Mat_Body underbody) + raised chamfered side stringers (Mat_Accent)
    # Length 6.0m (Blender Y +3.0 rear entry -> -3.0 front launch lip), width 3.6m, peak height 1.25m
    # Wait: car drives toward glTF +Z (= Blender -Y)! So entry at Y=+3.0 (z=0.0), launch lip at Y=-3.0 (z=1.25)!
    n_len = 12
    deck_secs = []
    body_secs = []
    for i in range(n_len + 1):
        t = i / n_len  # 0 at rear entry (+3.0) -> 1 at front launch lip (-3.0)
        y = 3.0 - t * 6.0
        # Smooth concave launch curve: z(t) = 1.25 * t^1.55
        z_top = 1.25 * (t ** 1.55)
        z_bot = max(0.0, z_top - 0.14) if t > 0.12 else 0.0
        deck_secs.append([
            (-1.66, y, max(0.01, z_top - 0.08)),
            (1.66, y, max(0.01, z_top - 0.08)),
            (1.66, y, max(0.03, z_top)),
            (-1.66, y, max(0.03, z_top)),
        ])
        body_secs.append([
            (-1.64, y, 0.0),
            (1.64, y, 0.0),
            (1.64, y, max(0.02, z_top - 0.06)),
            (-1.64, y, max(0.02, z_top - 0.06)),
        ])

    deck = create_loft("RampDeck", deck_secs, mat_name="Mat_Wood")
    under = create_loft("RampBody", body_secs, mat_name="Mat_Body")

    stringers = []
    for side in (-1, 1):
        s_secs = []
        for i in range(n_len + 1):
            t = i / n_len
            y = 3.0 - t * 6.0
            z_top = 1.25 * (t ** 1.55) + 0.11
            sx = side * 1.73
            s_secs.append([
                (sx - 0.09, y, 0.0),
                (sx + 0.09, y, 0.0),
                (sx + 0.07, y, max(0.08, z_top)),
                (sx - 0.07, y, max(0.08, z_top)),
            ])
        st = create_loft(f"Stringer_{side}", s_secs, mat_name="Mat_Accent")
        apply_modifiers_and_finish(st, bevel_width=0.015, bevel_segments=1, smart_uv=True)
        stringers.append(st)

    accent = join_objects(stringers, "SideStringers")
    ensure_uvs(deck)
    ensure_uvs(under)
    ensure_uvs(accent)
    ground_scene_meshes(0.0)


def build_trophy_cup():
    # Sculpted Pixar championship chalice (Mat_Gold) on tiered pedestal (Mat_Stone), curved twin scroll handles, height ~3.2m
    pedestal = create_lathe(
        "Pedestal",
        [
            (0.95, 0.0), (0.95, 0.30),
            (0.76, 0.34), (0.76, 0.64),
            (0.62, 0.68), (0.62, 0.90),
            (0.0, 0.90),
        ],
        segments=16,
        axis="Z",
        mat_name="Mat_Stone",
    )

    chalice = create_lathe(
        "Chalice",
        [
            (0.54, 0.90), (0.48, 1.02), (0.24, 1.15),
            (0.18, 1.38), (0.26, 1.55), (0.19, 1.70),
            (0.32, 1.88), (0.58, 2.25), (0.74, 2.75),
            (0.84, 3.08), (0.90, 3.16), (0.82, 3.20),
            (0.72, 3.14), (0.62, 2.72), (0.42, 2.20), (0.0, 2.02),
        ],
        segments=28,
        axis="Z",
        mat_name="Mat_Gold",
    )

    # Twin curved scroll handles
    handles = []
    for side in (-1, 1):
        h = create_tube(
            f"Handle_{side}",
            [
                (side * 0.56, 0.0, 2.22),
                (side * 0.94, 0.0, 2.38),
                (side * 1.12, 0.0, 2.72),
                (side * 0.98, 0.0, 3.02),
                (side * 0.78, 0.0, 2.94),
            ],
            [0.062, 0.068, 0.072, 0.065, 0.056],
            segments=10,
            mat_name="Mat_Gold",
        )
        handles.append(h)

    gold = join_objects([chalice] + handles, "TrophyGold")
    ensure_uvs(pedestal)
    ensure_uvs(gold)
    ground_scene_meshes(0.0)


# ==============================================================================
# 5. ARTICULATED SUSPENSION & ALIVE TRACKSIDE HERO PROPS
# ==============================================================================

def build_suspension_coil():
    # Articulated coil-over strut assembly (height 1.0m along Blender +Z / glTF +Y)
    # Bottom mount centered at z=0.0, top reservoir mount at z=1.0 for clean live Y-compression scaling
    lower_clevis = create_beveled_box("LowerClevis", (0.14, 0.14, 0.10), center=(0.0, 0.0, 0.05), bevel=0.02, mat_name="Mat_Frame")
    lower_perch = create_lathe("LowerPerch", [(0.04, 0.12), (0.125, 0.12), (0.125, 0.16), (0.04, 0.16)], segments=16, axis="Z", mat_name="Mat_Chrome")
    piston = create_lathe("DamperPiston", [(0.0, 0.08), (0.036, 0.08), (0.036, 0.90), (0.0, 0.90)], segments=16, axis="Z", mat_name="Mat_Chrome", closed_ring=False)
    upper_body = create_lathe("UpperBody", [(0.055, 0.56), (0.068, 0.56), (0.068, 0.88), (0.055, 0.88)], segments=16, axis="Z", mat_name="Mat_Frame")
    upper_cap = create_lathe("UpperCap", [(0.0, 0.86), (0.125, 0.86), (0.125, 0.94), (0.085, 1.00), (0.0, 1.00)], segments=16, axis="Z", mat_name="Mat_Accent", closed_ring=False)

    # Continuous 5.5-turn helical coil spring around damper
    pts = []
    n_pts = 80
    turns = 5.5
    z0, z1 = 0.16, 0.84
    coil_r = 0.102
    for i in range(n_pts):
        t = i / (n_pts - 1)
        ang = turns * 2.0 * math.pi * t
        z = z0 + (z1 - z0) * t
        pts.append((math.cos(ang) * coil_r, math.sin(ang) * coil_r, z))
    coil = create_tube("CoilSpring", pts, 0.024, segments=10, mat_name="Mat_Spring", closed_caps=True)

    chrome = join_objects([lower_perch, piston], "Chrome")
    frame = join_objects([lower_clevis, upper_body], "Frame")
    ensure_uvs(chrome)
    ensure_uvs(frame)
    ensure_uvs(upper_cap)
    ensure_uvs(coil)
    ground_scene_meshes(0.0)


def build_grandstand_crowd():
    # Pixar stadium grandstand (~5.6m wide X, ~3.0m deep Y, ~3.8m tall Z), front faces Blender -Y / glTF +Z
    step0 = create_beveled_box("Step0", (5.40, 2.70, 0.42), center=(0.0, 0.15, 0.21), bevel=0.04, mat_name="Mat_Stone")
    step1 = create_beveled_box("Step1", (5.36, 1.85, 0.44), center=(0.0, 0.55, 0.64), bevel=0.04, mat_name="Mat_Stone")
    step2 = create_beveled_box("Step2", (5.32, 1.00, 0.44), center=(0.0, 0.96, 1.08), bevel=0.04, mat_name="Mat_Stone")
    stone = join_objects([step0, step1, step2], "Bleachers")

    # Steel pillars, roof trusses, safety rail
    frame_parts = []
    for sx in (-2.55, 0.0, 2.55):
        col = create_beveled_box(f"Post_{sx}", (0.16, 0.18, 3.45), center=(sx, 1.32, 1.725), bevel=0.02, mat_name="Mat_Frame")
        beam = create_beveled_box(f"RoofArm_{sx}", (0.14, 2.85, 0.16), center=(sx, 0.15, 3.42), bevel=0.02, mat_name="Mat_Frame", rot=(0.08, 0.0, 0.0))
        frame_parts.extend([col, beam])
    rail = create_tube("FrontRail", [(-2.62, -1.08, 0.72), (2.62, -1.08, 0.72)], 0.036, segments=8, mat_name="Mat_Chrome")
    frame = join_objects(frame_parts, "SteelFrame")

    # Cheerful striped stadium awning
    canopy = create_beveled_box("Canopy", (5.75, 2.95, 0.14), center=(0.0, 0.10, 3.55), bevel=0.04, mat_name="Mat_Body", rot=(0.08, 0.0, 0.0))
    valance = create_beveled_box("CanopyTrim", (5.78, 0.22, 0.30), center=(0.0, -1.32, 3.30), bevel=0.03, mat_name="Mat_Accent")
    stripe_banner = create_beveled_box("CanopyStripe", (4.80, 0.12, 0.16), center=(0.0, -1.40, 3.32), bevel=0.02, mat_name="Mat_Stripe")

    # Stylized spectator fans across two tiers + waving pennants
    fan_buckets = {"Mat_Body": [canopy], "Mat_Accent": [valance], "Mat_Gold": [], "Mat_Rainbow_B": [], "Mat_Rainbow_G": [], "Mat_Stripe": [stripe_banner]}
    fan_colors = ["Mat_Accent", "Mat_Rainbow_B", "Mat_Gold", "Mat_Rainbow_G", "Mat_Body"]
    rows = [
        (-0.55, 0.68),
        (0.45, 1.12),
    ]
    for r_idx, (ry, rz) in enumerate(rows):
        for c in range(5):
            fx = -2.0 + c * 1.0 + (0.18 if r_idx == 1 else -0.10)
            c_mat = fan_colors[(c + r_idx * 2) % len(fan_colors)]
            torso = create_beveled_box(f"Fan_{r_idx}_{c}", (0.42, 0.36, 0.56), center=(fx, ry, rz + 0.28), bevel=0.06, segments=2, mat_name=c_mat)
            fan_buckets[c_mat].append(torso)
            # Smiling toy cap/helmet
            cap = create_beveled_box(f"FanCap_{r_idx}_{c}", (0.34, 0.34, 0.22), center=(fx, ry - 0.02, rz + 0.64), bevel=0.06, mat_name="Mat_Stripe")
            fan_buckets["Mat_Stripe"].append(cap)
            if (c + r_idx) % 2 == 0:
                flag = create_beveled_box(f"Flag_{r_idx}_{c}", (0.38, 0.06, 0.24), center=(fx + 0.28, ry - 0.10, rz + 0.88), bevel=0.012, mat_name="Mat_Gold", rot=(0.0, 0.22, 0.0))
                fan_buckets["Mat_Gold"].append(flag)

    ensure_uvs(stone)
    ensure_uvs(frame)
    ensure_uvs(rail)
    for k, objs in fan_buckets.items():
        if objs:
            joined = join_objects(objs, f"Grandstand_{k}")
            ensure_uvs(joined)
    ground_scene_meshes(0.0)


def build_hot_air_balloon():
    # Classic Pixar striped hot-air balloon (height ~5.8m, envelope radius ~1.88m)
    basket_box = create_beveled_box("Basket", (1.02, 1.02, 0.78), center=(0.0, 0.0, 0.40), bevel=0.06, segments=2, mat_name="Mat_Wood")
    basket_rim = create_beveled_box("BasketRim", (1.12, 1.12, 0.14), center=(0.0, 0.0, 0.80), bevel=0.04, segments=2, mat_name="Mat_Cushion")

    # 4 corner suspension ropes & chrome burner assembly
    ropes = []
    for sx in (-0.42, 0.42):
        for sy in (-0.42, 0.42):
            rope = create_tube(f"Rope_{sx}_{sy}", [(sx, sy, 0.82), (sx * 0.88, sy * 0.88, 1.62)], 0.020, segments=6, mat_name="Mat_Chrome")
            ropes.append(rope)
    burner_ring = create_lathe("BurnerRing", [(0.24, 1.46), (0.30, 1.46), (0.30, 1.54), (0.24, 1.54)], segments=16, axis="Z", mat_name="Mat_Chrome", closed_ring=True)
    chrome = join_objects(ropes + [burner_ring], "Rigging")
    burner_flame = create_lathe("BurnerFlame", [(0.0, 1.42), (0.14, 1.56), (0.09, 1.78), (0.0, 1.92)], segments=12, axis="Z", mat_name="Mat_Afterburner", closed_ring=False)

    # Plump sculpted envelope base (Mat_Stripe)
    env_prof = [
        (0.32, 1.58),
        (0.56, 1.92),
        (1.08, 2.48),
        (1.60, 3.12),
        (1.86, 3.78),
        (1.88, 4.35),
        (1.66, 4.92),
        (1.16, 5.38),
        (0.52, 5.66),
        (0.0, 5.74),
    ]
    envelope = create_lathe("EnvelopeBase", env_prof, segments=24, axis="Z", mat_name="Mat_Stripe", closed_ring=False)

    # 8 protruding sculpted meridian color stripes along envelope
    stripe_mats = ["Mat_Body", "Mat_Rainbow_B", "Mat_Gold", "Mat_Accent"]
    stripe_groups = {m: [] for m in stripe_mats}
    for g in range(8):
        ang = (2.0 * math.pi * g) / 8.0
        ca, sa = math.cos(ang), math.sin(ang)
        pts = []
        rads = []
        for r_e, z_e in env_prof[:-1]:
            pts.append((ca * (r_e + 0.02), sa * (r_e + 0.02), z_e))
            rads.append(max(0.065, r_e * 0.14))
        rib = create_tube(f"Gore_{g}", pts, rads, segments=8, mat_name=stripe_mats[g % len(stripe_mats)], closed_caps=True)
        stripe_groups[stripe_mats[g % len(stripe_mats)]].append(rib)

    belt = create_lathe("EquatorialBelt", [(1.87, 3.92), (1.94, 3.96), (1.94, 4.18), (1.87, 4.22)], segments=24, axis="Z", mat_name="Mat_Gold", closed_ring=True)
    stripe_groups["Mat_Gold"].append(belt)

    ensure_uvs(basket_box)
    ensure_uvs(basket_rim)
    ensure_uvs(chrome)
    ensure_uvs(burner_flame)
    ensure_uvs(envelope)
    for k, objs in stripe_groups.items():
        if objs:
            j = join_objects(objs, f"Balloon_{k}")
            ensure_uvs(j)
    ground_scene_meshes(0.0)


def build_rainbow_arch_prop():
    # Iconic 6-band Toy-Box Rainbow Arch spanning X = -6.8..+6.8m resting on fluffy marshmallow clouds
    cloud_parts = []
    cloud_puffs = [
        (-7.3, 0.0, 0.72, 1.35, 1.15, 0.78),
        (-8.2, 0.25, 0.58, 1.05, 0.95, 0.65),
        (-6.2, -0.25, 0.56, 1.05, 0.95, 0.62),
        (-7.2, 0.0, 1.32, 1.05, 0.90, 0.68),
        (7.3, 0.0, 0.72, 1.35, 1.15, 0.78),
        (8.2, 0.25, 0.58, 1.05, 0.95, 0.65),
        (6.2, -0.25, 0.56, 1.05, 0.95, 0.62),
        (7.2, 0.0, 1.32, 1.05, 0.90, 0.68),
    ]
    for idx, (cx, cy, cz, sx, sy, sz) in enumerate(cloud_puffs):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        puff = make_mesh_object(f"CloudPuff_{idx}", bm, mat_name="Mat_Stripe", location=(cx, cy, cz), smooth=True)
        cloud_parts.append(puff)
    clouds = join_objects(cloud_parts, "CloudBases")
    ensure_uvs(clouds)

    # Gold cloud medallions facing oncoming racers
    med_l = create_lathe("MedL", [(0.0, -0.95), (0.48, -0.95), (0.52, -1.08), (0.0, -1.08)], segments=12, axis="Y", mat_name="Mat_Gold", closed_ring=False)
    med_l.location = (-7.3, 0.0, 0.78)
    med_r = create_lathe("MedR", [(0.0, -0.95), (0.48, -0.95), (0.52, -1.08), (0.0, -1.08)], segments=12, axis="Y", mat_name="Mat_Gold", closed_ring=False)
    med_r.location = (7.3, 0.0, 0.78)
    medallions = join_objects([med_l, med_r], "CloudMedallions")
    ensure_uvs(medallions)

    # 6 glowing rainbow bands arcing over X
    bands = [
        ("Mat_Rainbow_R", 7.80, 7.65),
        ("Mat_Rainbow_O", 7.52, 7.37),
        ("Mat_Rainbow_Y", 7.24, 7.09),
        ("Mat_Rainbow_G", 6.96, 6.81),
        ("Mat_Rainbow_B", 6.68, 6.53),
        ("Mat_Rainbow_P", 6.40, 6.25),
    ]
    for b_mat, rx, rz in bands:
        pts = []
        n_seg = 28
        for i in range(n_seg):
            ang = math.pi * (i / (n_seg - 1))
            px = math.cos(ang) * rx
            pz = 0.72 + math.sin(ang) * rz
            pts.append((px, 0.0, pz))
        arch_tube = create_tube(f"Rainbow_{b_mat}", pts, 0.145, segments=10, mat_name=b_mat, closed_caps=True)
        ensure_uvs(arch_tube)
    ground_scene_meshes(0.0)


def build_waterfall_cliff():
    # Dramatic cliffside waterfall (~7.5m wide X, ~4.8m deep Y, ~9.8m tall Z), cascade flows toward Blender -Y / glTF +Z
    cliff_specs = [
        ("CliffCoreL", (2.6, 3.4, 9.4), (-2.1, 0.5, 4.7), (0.0, 0.0, 0.08)),
        ("CliffCoreR", (2.6, 3.4, 9.2), (2.1, 0.5, 4.6), (0.0, 0.0, -0.08)),
        ("CliffBack", (4.6, 2.4, 9.6), (0.0, 1.3, 4.8), (0.0, 0.0, 0.0)),
        ("CliffButtressL", (1.6, 2.2, 5.4), (-2.7, -0.6, 2.7), (-0.06, 0.05, 0.18)),
        ("CliffButtressR", (1.6, 2.2, 5.8), (2.7, -0.6, 2.9), (-0.06, -0.05, -0.18)),
    ]
    rock_parts = [create_beveled_box(n, s, center=c, bevel=0.32, segments=2, mat_name="Mat_Rock", rot=r) for n, s, c, r in cliff_specs]
    cliff = join_objects(rock_parts, "CliffMassif")
    ensure_uvs(cliff)

    # Stepped rock ledges & pool basin stones
    stone_parts = [
        create_beveled_box("BasinRimL", (1.4, 2.0, 0.9), center=(-2.2, -1.6, 0.45), bevel=0.22, mat_name="Mat_Stone", rot=(0, 0, 0.25)),
        create_beveled_box("BasinRimR", (1.4, 2.0, 0.9), center=(2.2, -1.6, 0.45), bevel=0.22, mat_name="Mat_Stone", rot=(0, 0, -0.25)),
        create_beveled_box("TopNotchSill", (2.7, 1.2, 1.0), center=(0.0, 0.1, 8.7), bevel=0.20, mat_name="Mat_Stone"),
    ]
    stones = join_objects(stone_parts, "StoneLedges")
    ensure_uvs(stones)

    # Mossy cap overhangs
    moss_parts = [
        create_beveled_box("MossL", (2.8, 3.6, 0.55), center=(-2.1, 0.4, 9.45), bevel=0.18, mat_name="Mat_Canopy", rot=(0.05, -0.04, 0.08)),
        create_beveled_box("MossR", (2.8, 3.6, 0.55), center=(2.1, 0.4, 9.25), bevel=0.18, mat_name="Mat_Canopy", rot=(0.05, 0.04, -0.08)),
        create_beveled_box("MossBack", (3.6, 2.0, 0.50), center=(0.0, 1.5, 9.55), bevel=0.18, mat_name="Mat_Canopy"),
    ]
    moss = join_objects(moss_parts, "MossCanopy")
    ensure_uvs(moss)

    # Continuous curved waterfall chute (Mat_Water) + splash pool disc (v runs 0->1 for animated UV scroll)
    chute_sections = []
    curve_pts = [
        (0.35, 9.25, 1.15),
        (-0.20, 9.15, 1.22),
        (-0.85, 8.45, 1.26),
        (-1.32, 6.80, 1.32),
        (-1.60, 4.40, 1.40),
        (-1.82, 2.00, 1.48),
        (-2.02, 0.42, 1.62),
        (-2.60, 0.18, 2.25),
    ]
    for cy, cz, hw in curve_pts:
        ring = [
            (-hw, cy, cz),
            (-hw * 0.5, cy - 0.10, cz),
            (0.0, cy - 0.14, cz),
            (hw * 0.5, cy - 0.10, cz),
            (hw, cy, cz),
            (hw, cy + 0.24, cz),
            (0.0, cy + 0.18, cz),
            (-hw, cy + 0.24, cz),
        ]
        chute_sections.append(ring)
    chute = create_loft("WaterfallChute", chute_sections, mat_name="Mat_Water", closed_caps=True)
    pool = create_lathe("SplashPool", [(0.0, 0.04), (2.55, 0.04), (2.65, 0.16), (0.0, 0.16)], segments=20, axis="Z", mat_name="Mat_Water", closed_ring=False)
    pool.location = (0.0, -2.05, 0.0)
    water = join_objects([chute, pool], "WaterCascade")
    ensure_uvs(water)

    # Frothy white splash foam clouds around base (Mat_Stripe)
    foam_parts = []
    for i in range(7):
        ang = -0.95 + (1.90 * i) / 6.0
        fx = math.sin(ang) * 1.95
        fy = -1.95 - math.cos(ang) * 0.55
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
        bmesh.ops.scale(bm, vec=(0.68, 0.58, 0.34), verts=bm.verts)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        puff = make_mesh_object(f"Foam_{i}", bm, mat_name="Mat_Stripe", location=(fx, fy, 0.26), smooth=True)
        foam_parts.append(puff)
    foam = join_objects(foam_parts, "SplashFoam")
    ensure_uvs(foam)
    ground_scene_meshes(0.0)


# ==============================================================================
# DISPATCH & OPTIMIZATION
# ==============================================================================

BUILDERS = {
    "wheel_sport": lambda: build_wheel_base("sport"),
    "wheel_offroad": lambda: build_wheel_base("offroad"),
    "wheel_f1": lambda: build_wheel_base("f1"),
    "wheel_mono": lambda: build_wheel_base("mono"),
    "chassis_unicycle": build_chassis_unicycle,
    "chassis_moto": build_chassis_moto,
    "chassis_trike": build_chassis_trike,
    "chassis_jeep": build_chassis_jeep,
    "chassis_cruiser": build_chassis_cruiser,
    "chassis_rocket": build_chassis_rocket,
    "chassis_skate_deck": build_chassis_skate_deck,
    "chassis_limo": build_chassis_limo,
    "seat_bucket": build_seat_bucket,
    "steering_gt": build_steering_gt,
    "handlebar_rally": build_handlebar_rally,
    "spoiler_aero": build_spoiler_aero,
    "exhaust_twin": build_exhaust_twin,
    "headlight_round": build_headlight_round,
    "headlight_square": build_headlight_square,
    "tree_oak": build_tree_oak,
    "tree_pine": build_tree_pine,
    "boulder_split": build_boulder_split,
    "arch_pillar": build_arch_pillar,
    "barrier_curb": build_barrier_curb,
    "ramp_wedge": build_ramp_wedge,
    "trophy_cup": build_trophy_cup,
    "suspension_coil": build_suspension_coil,
    "grandstand_crowd": build_grandstand_crowd,
    "hot_air_balloon": build_hot_air_balloon,
    "rainbow_arch_prop": build_rainbow_arch_prop,
    "waterfall_cliff": build_waterfall_cliff,
}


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
    cmd = [
        "npx",
        "--no-install",
        "gltf-transform",
        "optimize",
        raw_path,
        out_path,
        "--compress",
        "meshopt",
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
    tmp_dir = tempfile.mkdtemp(prefix="nbr_glb_")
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
            print(f"[GLB] {key:20s} -> {tris:5d} tris | {size / 1024.0:6.1f} KB")
        print(f"\nBuilt {len(BUILDERS)} quantized GLB models. Total: {total_bytes / 1024.0:.1f} KB ({total_bytes / (1024.0 * 1024.0):.3f} MB)")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
