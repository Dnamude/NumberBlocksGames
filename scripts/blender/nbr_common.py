#!/usr/bin/env python3
"""
Numberblock Rally! — Shared Blender 4.0+ Studio Asset Pipeline Helpers (`nbr_common.py`)

Consolidates materials, lathe/loft/tube/prism/puff geometry builders,
version-safe auto-smooth (Blender 4.0 `use_auto_smooth` AND Blender 4.1+
`Smooth by Angle` modifier), weighted normals, authored-UV preservation,
procedural AO/curvature/ORM baking, LOD1 (50%) / LOD2 (20%) generation,
triangle-budget assertions (from `shared/assets/manifest.json`), and
dual-target `--target=web|godot|both` GLB export.

Coordinate convention (Blender -> glTF export_yup=True):
  Blender +X -> glTF +X (width / wheel axle)
  Blender +Z -> glTF +Y (up / height)
  Blender -Y -> glTF +Z (forward / front)
  Blender +Y -> glTF -Z (rear / back)
"""

import argparse
import json
import math
import os
import shutil
import subprocess
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(PROJECT_ROOT, "public", "models")
GODOT_OUT_DIR = os.path.join(PROJECT_ROOT, "godot-ultra", "assets", "models")
ORM_OUT_DIR = os.path.join(PROJECT_ROOT, "public", "textures", "baked")
SHARED_MANIFEST_PATH = os.path.join(PROJECT_ROOT, "shared", "assets", "manifest.json")

# Consolidated named PBR material slots across kart, track, realm, and hero/horizon scripts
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
    "Mat_Headlight": {
        "color": (1.00, 0.97, 0.84, 1.0),
        "roughness": 0.10,
        "metallic": 0.05,
        "emissive": (1.0, 0.95, 0.78),
        "emissive_strength": 2.0,
    },
    "Mat_Trunk": {"color": (0.36, 0.22, 0.13, 1.0), "roughness": 0.88, "metallic": 0.00},
    "Mat_Canopy": {"color": (0.20, 0.58, 0.22, 1.0), "roughness": 0.80, "metallic": 0.00},
    "Mat_Canopy_Highlight": {"color": (0.34, 0.72, 0.24, 1.0), "roughness": 0.76, "metallic": 0.00},
    "Mat_Canopy_Shadow": {"color": (0.12, 0.42, 0.16, 1.0), "roughness": 0.84, "metallic": 0.00},
    "Mat_Rock": {"color": (0.45, 0.43, 0.41, 1.0), "roughness": 0.88, "metallic": 0.02},
    "Mat_Wood": {"color": (0.58, 0.36, 0.18, 1.0), "roughness": 0.74, "metallic": 0.00},
    "Mat_Stone": {"color": (0.72, 0.70, 0.66, 1.0), "roughness": 0.82, "metallic": 0.00},
    "Mat_Gold": {"color": (0.98, 0.78, 0.20, 1.0), "roughness": 0.18, "metallic": 0.92},
    "Mat_Water": {
        "color": (0.12, 0.72, 0.98, 1.0),
        "roughness": 0.08,
        "metallic": 0.04,
        "emissive": (0.10, 0.56, 0.95),
        "emissive_strength": 0.55,
    },
    "Mat_Spring": {"color": (0.14, 0.68, 0.98, 1.0), "roughness": 0.24, "metallic": 0.74},
    "Mat_Afterburner": {
        "color": (1.00, 0.58, 0.14, 1.0),
        "roughness": 0.14,
        "metallic": 0.05,
        "emissive": (1.00, 0.48, 0.08),
        "emissive_strength": 2.4,
    },
    "Mat_Rainbow_R": {
        "color": (0.96, 0.18, 0.20, 1.0),
        "roughness": 0.28,
        "metallic": 0.04,
        "emissive": (0.96, 0.18, 0.20),
        "emissive_strength": 0.85,
    },
    "Mat_Rainbow_O": {
        "color": (0.99, 0.48, 0.12, 1.0),
        "roughness": 0.28,
        "metallic": 0.04,
        "emissive": (0.99, 0.48, 0.12),
        "emissive_strength": 0.85,
    },
    "Mat_Rainbow_Y": {
        "color": (0.99, 0.86, 0.14, 1.0),
        "roughness": 0.28,
        "metallic": 0.04,
        "emissive": (0.99, 0.86, 0.14),
        "emissive_strength": 0.85,
    },
    "Mat_Rainbow_G": {
        "color": (0.16, 0.82, 0.34, 1.0),
        "roughness": 0.28,
        "metallic": 0.04,
        "emissive": (0.16, 0.82, 0.34),
        "emissive_strength": 0.85,
    },
    "Mat_Rainbow_B": {
        "color": (0.14, 0.56, 0.98, 1.0),
        "roughness": 0.28,
        "metallic": 0.04,
        "emissive": (0.14, 0.56, 0.98),
        "emissive_strength": 0.85,
    },
    "Mat_Rainbow_P": {
        "color": (0.64, 0.24, 0.94, 1.0),
        "roughness": 0.28,
        "metallic": 0.04,
        "emissive": (0.64, 0.24, 0.94),
        "emissive_strength": 0.85,
    },
    # v3.7.0+ Extended Hero & Horizon Materials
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
_TRI_BUDGET_CACHE = None


# ==============================================================================
# STARTUP VERSION CHECK & CLI PARSING
# ==============================================================================

def assert_blender_version(min_version=(4, 0, 0)):
    """Fail fast at startup if Blender is older than 4.0 and report auto-smooth path."""
    ver = tuple(bpy.app.version)
    if ver < min_version:
        raise RuntimeError(
            f"Numberblock Rally Blender pipeline requires Blender >= {min_version[0]}.{min_version[1]}.{min_version[2]}, "
            f"found {ver[0]}.{ver[1]}.{ver[2]}"
        )
    mode = "4.1+ Smooth by Angle modifier" if ver >= (4, 1, 0) else "4.0 legacy use_auto_smooth"
    print(f"[nbr_common] Blender {ver[0]}.{ver[1]}.{ver[2]} verified ({mode})")
    return ver


def is_blender_41_plus():
    return tuple(bpy.app.version) >= (4, 1, 0)


def parse_pipeline_args(argv=None):
    """Parse pipeline CLI flags passed after `--` to Blender scripts."""
    if argv is None:
        argv = sys.argv
    if "--" in argv:
        cli_args = argv[argv.index("--") + 1:]
    else:
        cli_args = []

    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument(
        "--target",
        choices=("web", "godot", "both"),
        default="web",
        help="Export target: web (meshopt/quantize), godot (plain GLB), or both.",
    )
    parser.add_argument(
        "--emit-lods",
        action="store_true",
        default=False,
        help="Also generate and export LOD1 (50%) and LOD2 (20%) GLB variants.",
    )
    parser.add_argument(
        "--bake-orm",
        action="store_true",
        default=False,
        help="Bake procedural AO/Curvature/Metallic ORM 2K atlas per asset.",
    )
    parser.add_argument(
        "--only",
        type=str,
        default="",
        help="Comma-separated asset IDs to build.",
    )
    parsed, _unknown = parser.parse_known_args(cli_args)
    parsed.only_set = {s.strip() for s in parsed.only.split(",") if s.strip()} if parsed.only else None
    return parsed


# ==============================================================================
# SCENE, MATERIALS & TRANSFORM HELPERS
# ==============================================================================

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


def bake_transform(obj):
    if obj is None:
        return obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return obj


# ==============================================================================
# AUTHORED-UV PRESERVATION, VERSION-SAFE AUTO-SMOOTH & WEIGHTED NORMALS
# ==============================================================================

def has_authored_uvs(obj):
    """
    Returns True if `obj` already contains a UV layer with non-degenerate authored
    coordinates (such as lathe/loft UVs), so Smart UV Project will NOT overwrite them.
    """
    if obj is None or obj.type != "MESH" or not obj.data.uv_layers:
        return False
    uv_layer = obj.data.uv_layers.active or obj.data.uv_layers[0]
    uv_data = uv_layer.data
    if len(uv_data) == 0:
        return False
    min_u = float("inf")
    max_u = float("-inf")
    min_v = float("inf")
    max_v = float("-inf")
    step = max(1, len(uv_data) // 256)
    for idx in range(0, len(uv_data), step):
        u, v = uv_data[idx].uv
        if u < min_u:
            min_u = u
        if u > max_u:
            max_u = u
        if v < min_v:
            min_v = v
        if v > max_v:
            max_v = v
    return (max_u - min_u) > 1e-4 or (max_v - min_v) > 1e-4


def ensure_uvs(obj, angle_limit=1.15, island_margin=0.02, force=False):
    """
    Guarantees a valid UVMap exists on `obj`.
    Preserves authored lathe/loft UVs unless `force=True` or the mesh lacks valid UVs.
    """
    if obj is None or obj.type != "MESH" or len(obj.data.polygons) == 0:
        return
    if not force and has_authored_uvs(obj):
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


def apply_smooth_by_angle(obj, angle_deg=60.0):
    """
    Version-safe auto-smooth across Blender 4.0 and Blender 4.1+:
      - Blender 4.0: sets `mesh.use_auto_smooth = True` and `mesh.auto_smooth_angle`.
      - Blender 4.1+: uses `bpy.ops.object.shade_auto_smooth` / Smooth by Angle
        modifier, falling back to sharp-edge tagging via bmesh so headless
        builds without the Essentials asset bundle always succeed cleanly.
    """
    if obj is None or obj.type != "MESH" or len(obj.data.polygons) == 0:
        return obj

    angle_rad = math.radians(angle_deg)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))

    if hasattr(obj.data, "use_auto_smooth"):
        obj.data.use_auto_smooth = True
        obj.data.auto_smooth_angle = angle_rad
        return obj

    # Blender 4.1+ path: try built-in Smooth by Angle operator/modifier first
    applied_modifier = False
    try:
        if hasattr(bpy.ops.object, "modifier_add_node_group"):
            res = bpy.ops.object.shade_auto_smooth(use_auto_smooth=True, angle=angle_rad)
            applied_modifier = "FINISHED" in res
    except Exception:
        applied_modifier = False

    if not applied_modifier:
        # Deterministic bmesh fallback: mark edges sharper than angle_deg as sharp
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.edges.ensure_lookup_table()
        for edge in bm.edges:
            if len(edge.link_faces) == 2:
                edge.smooth = edge.calc_face_angle(0.0) <= angle_rad
            else:
                edge.smooth = False
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()

    return obj


def add_weighted_normals(obj, auto_smooth_deg=60.0, weight=50, keep_sharp=True, apply_mod=True):
    """
    Applies version-safe Smooth by Angle + Weighted Normal modifier so flat
    kart/hard-surface panels render with crisp studio highlights and zero shading gradients.
    """
    if obj is None or obj.type != "MESH" or len(obj.data.polygons) == 0:
        return obj

    apply_smooth_by_angle(obj, angle_deg=auto_smooth_deg)

    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    mod = obj.modifiers.new(name="WeightedNormal", type="WEIGHTED_NORMAL")
    mod.weight = weight
    mod.keep_sharp = keep_sharp

    if apply_mod:
        bpy.ops.object.convert(target="MESH")
    return obj


# Backwards-compatible alias used by build_v370_maximalist_assets.py
apply_weighted_normals = add_weighted_normals


def apply_kart_studio_shading(objs=None, auto_smooth_deg=55.0):
    """
    Applies Weighted Normals + Smooth by Angle across kart chassis & hard-surface parts
    so beveled flat panels have crisp, distortion-free studio specular highlights.
    """
    targets = objs if objs is not None else [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for obj in targets:
        if obj is not None and obj.type == "MESH" and len(obj.data.polygons) > 0:
            add_weighted_normals(obj, auto_smooth_deg=auto_smooth_deg, weight=50, keep_sharp=True, apply_mod=True)


def apply_modifiers_and_finish(
    obj,
    bevel_width=0.0,
    bevel_segments=2,
    bevel_angle_deg=32.0,
    subsurf=0,
    smooth=True,
    smart_uv=False,
    weighted_normal=False,
    harden_normals=False,
    auto_smooth_deg=60.0,
):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    if harden_normals or weighted_normal:
        apply_smooth_by_angle(obj, angle_deg=auto_smooth_deg)

    if bevel_width > 0.0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel_width
        mod.segments = bevel_segments
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(bevel_angle_deg)
        mod.use_clamp_overlap = True
        mod.harden_normals = bool(harden_normals)

    if subsurf > 0:
        mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf

    if weighted_normal:
        wn = obj.modifiers.new(name="WeightedNormal", type="WEIGHTED_NORMAL")
        wn.weight = 50
        wn.keep_sharp = True

    if len(obj.modifiers) > 0:
        bpy.ops.object.convert(target="MESH")

    if smooth and len(obj.data.polygons) > 0 and not (harden_normals or weighted_normal):
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))

    if smart_uv or not has_authored_uvs(obj):
        ensure_uvs(obj, force=bool(smart_uv and not has_authored_uvs(obj)))
    return obj


def join_objects(
    objs,
    name,
    parent=None,
    bake_all_origin=False,
    weighted_normal=False,
    auto_smooth_deg=60.0,
):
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
    # Preserve authored lathe/loft UVs — only unwrap when UVs are absent/degenerate
    ensure_uvs(joined, force=False)
    if weighted_normal:
        add_weighted_normals(joined, auto_smooth_deg=auto_smooth_deg)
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
# SHARED PROCEDURAL GEOMETRY PRIMITIVES
# ==============================================================================

def create_lathe(
    name,
    profile_rz,
    segments=28,
    axis="Z",
    mat_name="Mat_Body",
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
    """Revolve profile [(r, z), ...] around Z (or X/Y) with authored cylindrical UVs."""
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
    mat_name="Mat_Body",
    closed_caps=True,
    parent=None,
    smooth=True,
    bevel_width=0.0,
    bevel_segments=2,
    bevel_angle_deg=35.0,
    location=(0.0, 0.0, 0.0),
    rot=(0.0, 0.0, 0.0),
):
    """Loft a list of vertex rings [[Vector, ...], ...] with authored grid UVs."""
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


def rounded_rect_ring(cx, cy, cz, rx, rz, n_per_corner=3, pinch_top=1.0, corner_r=0.35):
    """Generate a smooth rounded-rectangle cross-section in XZ at Y=cy."""
    pts = []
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


def create_tube(
    name,
    points,
    radii,
    segments=12,
    mat_name="Mat_Chrome",
    closed_caps=True,
    parent=None,
    closed_loop=False,
):
    """Sweep a circular cross-section along 3D polyline points with parallel transport."""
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
                t = (pts[i + 1] - pts[i]).normalized()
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
    mat_name="Mat_Body",
    rot=(0.0, 0.0, 0.0),
    parent=None,
    harden_normals=True,
    weighted_normal=True,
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
            harden_normals=harden_normals,
            weighted_normal=weighted_normal,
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
    harden_normals=True,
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
            harden_normals=harden_normals,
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
    """Turn an (m x n) grid of 3D points into a watertight, thick sculpted sheet with authored UVs."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    rows = len(grid_pts)
    cols = len(grid_pts[0])

    front_v = [[None] * cols for _ in range(rows)]
    back_v = [[None] * cols for _ in range(rows)]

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
        u0 = i / max(1, rows - 1)
        u1 = (i + 1) / max(1, rows - 1)
        for j in range(cols - 1):
            v0 = j / max(1, cols - 1)
            v1 = (j + 1) / max(1, cols - 1)
            try:
                f = bm.faces.new((front_v[i][j], front_v[i + 1][j], front_v[i + 1][j + 1], front_v[i][j + 1]))
                f.loops[0][uv_layer].uv = (u0, v0)
                f.loops[1][uv_layer].uv = (u1, v0)
                f.loops[2][uv_layer].uv = (u1, v1)
                f.loops[3][uv_layer].uv = (u0, v1)
            except ValueError:
                pass
            try:
                b = bm.faces.new((back_v[i][j], back_v[i][j + 1], back_v[i + 1][j + 1], back_v[i + 1][j]))
                b.loops[0][uv_layer].uv = (u0, v0)
                b.loops[1][uv_layer].uv = (u0, v1)
                b.loops[2][uv_layer].uv = (u1, v1)
                b.loops[3][uv_layer].uv = (u1, v0)
            except ValueError:
                pass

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
# PROCEDURAL AO / CURVATURE / ORM BAKER
# ==============================================================================

def bake_procedural_orm_atlas(key, objs=None, out_dir=ORM_OUT_DIR, resolution=2048, samples=16):
    """
    Bakes a studio procedural ORM (R=Ambient Occlusion, G=Curvature-modulated Roughness,
    B=Metallic) 2K PNG atlas for the current scene meshes via Cycles CPU.
    Returns the output PNG path (or None if Cycles engine is unavailable).
    """
    mesh_objs = objs if objs is not None else [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not mesh_objs:
        return None

    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, f"{key}_orm.png")

    scene = bpy.context.scene
    prev_engine = scene.render.engine
    try:
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = samples
    except Exception:
        print(f"[nbr_common] Cycles unavailable; skipping ORM bake for {key}")
        return None

    orm_img = bpy.data.images.new(name=f"{key}_ORM", width=resolution, height=resolution, alpha=False)
    orm_img.colorspace_settings.name = "Non-Color"

    # Build temporary emit-pack node graph (R=AO, G=Roughness+Curvature wear, B=Metallic)
    saved_materials = {}
    temp_mats = []
    for obj in mesh_objs:
        ensure_uvs(obj, force=False)
        saved_materials[obj.name] = list(obj.data.materials)
        base_rough = 0.5
        base_metal = 0.0
        if obj.data.materials and obj.data.materials[0] and obj.data.materials[0].name in MATERIAL_DEFS:
            spec = MATERIAL_DEFS[obj.data.materials[0].name]
            base_rough = spec.get("roughness", 0.5)
            base_metal = spec.get("metallic", 0.0)

        bake_mat = bpy.data.materials.new(name=f"_BakeORM_{obj.name}")
        bake_mat.use_nodes = True
        nt = bake_mat.node_tree
        nt.nodes.clear()

        out_node = nt.nodes.new("ShaderNodeOutputMaterial")
        emit_node = nt.nodes.new("ShaderNodeEmission")
        comb_node = nt.nodes.new("ShaderNodeCombineColor")
        ao_node = nt.nodes.new("ShaderNodeAmbientOcclusion")
        ao_node.samples = 8
        ao_node.inputs["Distance"].default_value = 0.45

        geom_node = nt.nodes.new("ShaderNodeNewGeometry")
        curv_map = nt.nodes.new("ShaderNodeMapRange")
        curv_map.inputs["From Min"].default_value = 0.46
        curv_map.inputs["From Max"].default_value = 0.58
        curv_map.inputs["To Min"].default_value = min(1.0, base_rough + 0.08)
        curv_map.inputs["To Max"].default_value = max(0.05, base_rough - 0.14)

        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = orm_img
        tex_node.select = True
        nt.nodes.active = tex_node

        nt.links.new(ao_node.outputs["AO"], comb_node.inputs["Red"])
        nt.links.new(geom_node.outputs["Pointiness"], curv_map.inputs["Value"])
        nt.links.new(curv_map.outputs["Result"], comb_node.inputs["Green"])
        comb_node.inputs["Blue"].default_value = base_metal
        nt.links.new(comb_node.outputs["Color"], emit_node.inputs["Color"])
        nt.links.new(emit_node.outputs["Emission"], out_node.inputs["Surface"])

        obj.data.materials.clear()
        obj.data.materials.append(bake_mat)
        temp_mats.append(bake_mat)

    try:
        bpy.ops.object.select_all(action="DESELECT")
        for obj in mesh_objs:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = mesh_objs[0]
        bpy.ops.object.bake(type="EMIT", use_clear=True, margin=4)
        orm_img.filepath_raw = out_path
        orm_img.file_format = "PNG"
        orm_img.save()
        print(f"[ORM] {key:24s} -> {os.path.relpath(out_path, PROJECT_ROOT)} ({resolution}x{resolution})")
    finally:
        for obj in mesh_objs:
            obj.data.materials.clear()
            for mat in saved_materials.get(obj.name, []):
                obj.data.materials.append(mat)
        for mat in temp_mats:
            bpy.data.materials.remove(mat, do_unlink=True)
        bpy.data.images.remove(orm_img, do_unlink=True)
        scene.render.engine = prev_engine

    return out_path


# ==============================================================================
# LOD1 (50%) / LOD2 (20%) GENERATOR & TRIANGLE-BUDGET VALIDATION
# ==============================================================================

def count_mesh_triangles(objs):
    return sum(
        max(0, len(p.vertices) - 2)
        for obj in objs
        if obj is not None and obj.type == "MESH"
        for p in obj.data.polygons
    )


def count_scene_triangles():
    return count_mesh_triangles(bpy.context.scene.objects)


def load_tri_budgets():
    global _TRI_BUDGET_CACHE
    if _TRI_BUDGET_CACHE is not None:
        return _TRI_BUDGET_CACHE
    budgets = {}
    if os.path.exists(SHARED_MANIFEST_PATH):
        with open(SHARED_MANIFEST_PATH, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        for entry in data.get("models", []):
            budgets[entry["id"]] = int(entry["triBudget"])
    _TRI_BUDGET_CACHE = budgets
    return budgets


def assert_tri_budget(key, tris, max_tris=None):
    """Fail the build hard if a prop exceeds its LOD0 triangle budget."""
    budget = max_tris
    if budget is None:
        budget = load_tri_budgets().get(key)
    if budget is not None and tris > budget:
        raise ValueError(
            f"[BUDGET EXCEEDED] Model '{key}' produced {tris} triangles (max budget: {budget}). "
            f"Reduce tessellation or update shared/assets/manifest.json intentionally."
        )
    return budget


def generate_lods(objs=None, ratios=(0.50, 0.20)):
    """
    Creates decimated LOD duplicates (LOD1 at 50%, LOD2 at 20%) for `objs`.
    Returns a dict mapping lod_label ('LOD1', 'LOD2') -> list of cloned Blender objects.
    """
    src_objs = objs if objs is not None else [o for o in bpy.context.scene.objects if o.type == "MESH"]
    lod_groups = {}
    for idx, ratio in enumerate(ratios, start=1):
        label = f"LOD{idx}"
        clones = []
        for src in src_objs:
            dup_mesh = src.data.copy()
            dup = bpy.data.objects.new(f"{src.name}_{label}", dup_mesh)
            dup.matrix_world = src.matrix_world.copy()
            bpy.context.scene.collection.objects.link(dup)

            bpy.ops.object.select_all(action="DESELECT")
            dup.select_set(True)
            bpy.context.view_layer.objects.active = dup

            dec = dup.modifiers.new(name=f"Decimate_{label}", type="DECIMATE")
            dec.decimate_type = "COLLAPSE"
            dec.ratio = float(ratio)
            dec.use_collapse_triangulate = False
            bpy.ops.object.convert(target="MESH")
            clones.append(dup)
        lod_groups[label] = clones
    return lod_groups


# ==============================================================================
# DUAL-TARGET GLB EXPORT (WEB MESHOPT/QUANTIZE + GODOT PLAIN GLB)
# ==============================================================================

def optimize_hinged_glb_preserve_pivots(raw_path, out_path):
    """
    For multi-part hinged assets (treasure_chest.glb):
    Runs ONLY dedup + non-POSITION quantization (NORMAL, TEXCOORD_0) so ChestBase
    and ChestLid exact hinge pivot translation [0, 0.80, -0.52] are 100% preserved.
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


def _optimize_web_glb(raw_path, out_path, web_compress="meshopt", preserve_pivots=False):
    if preserve_pivots:
        optimize_hinged_glb_preserve_pivots(raw_path, out_path)
        return
    cmd = [
        "npx",
        "--no-install",
        "gltf-transform",
        "optimize",
        raw_path,
        out_path,
        "--compress",
        web_compress,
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


def _export_selected_raw_glb(raw_path, objs=None):
    bpy.ops.object.select_all(action="DESELECT")
    if objs is None:
        bpy.ops.object.select_all(action="SELECT")
    else:
        for obj in objs:
            obj.select_set(True)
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


def export_glb_targets(
    key,
    tmp_dir,
    target="web",
    web_compress="meshopt",
    preserve_pivots=False,
    emit_lods=False,
    bake_orm=False,
):
    """
    Exports the current scene to:
      - `web`:   public/models/<key>.glb (meshopt or quantize optimized)
      - `godot`: godot-ultra/assets/models/<key>.glb (plain uncompressed GLB, no meshopt/quantize)
      - `both`:  both web and godot outputs in one build pass
    Enforces triangle budget from shared/assets/manifest.json and optionally emits LOD1/LOD2.
    """
    lod0_objs = [o for o in bpy.context.scene.objects if o.type in ("MESH", "EMPTY")]
    tris = count_scene_triangles()
    budget = assert_tri_budget(key, tris)

    if bake_orm:
        bake_procedural_orm_atlas(key)

    raw_path = os.path.join(tmp_dir, f"{key}.raw.glb")
    _export_selected_raw_glb(raw_path, objs=lod0_objs)

    outputs = {}
    if target in ("web", "both"):
        os.makedirs(OUT_DIR, exist_ok=True)
        web_out = os.path.join(OUT_DIR, f"{key}.glb")
        _optimize_web_glb(raw_path, web_out, web_compress=web_compress, preserve_pivots=preserve_pivots)
        outputs["web"] = os.path.getsize(web_out)

    if target in ("godot", "both"):
        os.makedirs(GODOT_OUT_DIR, exist_ok=True)
        godot_out = os.path.join(GODOT_OUT_DIR, f"{key}.glb")
        shutil.copyfile(raw_path, godot_out)
        outputs["godot"] = os.path.getsize(godot_out)

    lod_stats = {}
    if emit_lods:
        mesh_only = [o for o in lod0_objs if o.type == "MESH"]
        lod_groups = generate_lods(mesh_only, ratios=(0.50, 0.20))
        for label, clones in lod_groups.items():
            suffix = label.lower()
            lod_tris = count_mesh_triangles(clones)
            lod_stats[label] = lod_tris
            lod_raw = os.path.join(tmp_dir, f"{key}_{suffix}.raw.glb")
            _export_selected_raw_glb(lod_raw, objs=clones)
            if target in ("web", "both"):
                lod_web = os.path.join(OUT_DIR, f"{key}_{suffix}.glb")
                _optimize_web_glb(lod_raw, lod_web, web_compress=web_compress, preserve_pivots=False)
            if target in ("godot", "both"):
                lod_godot = os.path.join(GODOT_OUT_DIR, f"{key}_{suffix}.glb")
                shutil.copyfile(lod_raw, lod_godot)
            for c in clones:
                mesh_data = c.data
                bpy.data.objects.remove(c, do_unlink=True)
                if mesh_data and mesh_data.users == 0:
                    bpy.data.meshes.remove(mesh_data)

    return {
        "tris": tris,
        "budget": budget,
        "outputs": outputs,
        "lods": lod_stats,
    }
