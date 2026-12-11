class_name KartTrailRibbon
extends Node3D

## Zero-allocation dual-ribbon renderer for tire drift skid marks and HDR boost energy trails.

const CAP: int = 40
const SKID_MAX_AGE: float = 1.65
const BOOST_MAX_AGE: float = 0.58
const MIN_STEP_SQ: float = 0.22
const MAX_CONNECT_SQ: float = 20.0

var _skid_mesh_inst: MeshInstance3D = null
var _boost_mesh_inst: MeshInstance3D = null
var _skid_mesh: ImmediateMesh = null
var _boost_mesh: ImmediateMesh = null
var _skid_mat: StandardMaterial3D = null
var _boost_mat: StandardMaterial3D = null

# Dual left/right ring buffers (index 0 = left rear wheel, index 1 = right rear wheel)
var _skid_pts: Array[PackedVector3Array] = []
var _skid_axes: Array[PackedVector3Array] = []
var _skid_ages: Array[PackedFloat32Array] = []
var _skid_on: Array[PackedByteArray] = []
var _skid_head: Array[int] = [0, 0]
var _skid_count: Array[int] = [0, 0]
var _skid_last_pos: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO]
var _skid_has_last: Array[bool] = [false, false]

var _boost_pts: Array[PackedVector3Array] = []
var _boost_axes: Array[PackedVector3Array] = []
var _boost_ages: Array[PackedFloat32Array] = []
var _boost_on: Array[PackedByteArray] = []
var _boost_cols: Array[Color] = [Color("#29B6F6"), Color("#29B6F6")]
var _boost_head: Array[int] = [0, 0]
var _boost_count: Array[int] = [0, 0]
var _boost_last_pos: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO]
var _boost_has_last: Array[bool] = [false, false]


func _init() -> void:
	name = "KartTrailRibbon"
	for _side in range(2):
		var sp := PackedVector3Array()
		sp.resize(CAP)
		_skid_pts.append(sp)
		var sa := PackedVector3Array()
		sa.resize(CAP)
		_skid_axes.append(sa)
		var sg := PackedFloat32Array()
		sg.resize(CAP)
		_skid_ages.append(sg)
		var so := PackedByteArray()
		so.resize(CAP)
		_skid_on.append(so)

		var bp := PackedVector3Array()
		bp.resize(CAP)
		_boost_pts.append(bp)
		var ba := PackedVector3Array()
		ba.resize(CAP)
		_boost_axes.append(ba)
		var bg := PackedFloat32Array()
		bg.resize(CAP)
		_boost_ages.append(bg)
		var bo := PackedByteArray()
		bo.resize(CAP)
		_boost_on.append(bo)

	_skid_mat = StandardMaterial3D.new()
	_skid_mat.vertex_color_use_as_albedo = true
	_skid_mat.albedo_color = Color(0.08, 0.09, 0.12, 0.72)
	_skid_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_skid_mat.roughness = 0.92
	_skid_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_skid_mat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	_skid_mat.no_depth_test = false

	_boost_mat = StandardMaterial3D.new()
	_boost_mat.vertex_color_use_as_albedo = true
	_boost_mat.albedo_color = Color(1.0, 1.0, 1.0, 1.0)
	_boost_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_boost_mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	_boost_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_boost_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_boost_mat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED

	_skid_mesh = ImmediateMesh.new()
	_skid_mesh_inst = MeshInstance3D.new()
	_skid_mesh_inst.name = "SkidRibbons"
	_skid_mesh_inst.mesh = _skid_mesh
	_skid_mesh_inst.material_override = _skid_mat
	_skid_mesh_inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_skid_mesh_inst.visible = false
	add_child(_skid_mesh_inst)

	_boost_mesh = ImmediateMesh.new()
	_boost_mesh_inst = MeshInstance3D.new()
	_boost_mesh_inst.name = "BoostRibbons"
	_boost_mesh_inst.mesh = _boost_mesh
	_boost_mesh_inst.material_override = _boost_mat
	_boost_mesh_inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_boost_mesh_inst.visible = false
	add_child(_boost_mesh_inst)


func clear_trails() -> void:
	for s in range(2):
		_skid_head[s] = 0
		_skid_count[s] = 0
		_skid_has_last[s] = false
		_boost_head[s] = 0
		_boost_count[s] = 0
		_boost_has_last[s] = false
	if _skid_mesh != null:
		_skid_mesh.clear_surfaces()
	if _boost_mesh != null:
		_boost_mesh.clear_surfaces()
	if _skid_mesh_inst != null:
		_skid_mesh_inst.visible = false
	if _boost_mesh_inst != null:
		_boost_mesh_inst.visible = false


func push_sample(
	left_pos: Vector3,
	right_pos: Vector3,
	up_vec: Vector3,
	skid_active: bool,
	boost_active: bool,
	boost_color: Color,
	dt: float
) -> void:
	var lateral: Vector3 = (right_pos - left_pos)
	if lateral.length_squared() < 0.001:
		lateral = Vector3.RIGHT
	else:
		lateral = lateral.normalized()

	var up_n: Vector3 = up_vec.normalized() if up_vec.length_squared() > 0.001 else Vector3.UP
	var positions: Array[Vector3] = [left_pos + up_n * 0.035, right_pos + up_n * 0.035]
	var boost_positions: Array[Vector3] = [left_pos + up_n * 0.30, right_pos + up_n * 0.30]

	for s in range(2):
		_age_ring(_skid_ages[s], _skid_count[s], _skid_head[s], dt)
		_age_ring(_boost_ages[s], _boost_count[s], _boost_head[s], dt)

		var sp: Vector3 = positions[s]
		var should_add_skid: bool = not _skid_has_last[s] or sp.distance_squared_to(_skid_last_pos[s]) >= MIN_STEP_SQ
		if not skid_active:
			_skid_has_last[s] = false
		elif should_add_skid:
			_push_ring_point(s, sp, lateral * 0.145, skid_active, _skid_pts, _skid_axes, _skid_ages, _skid_on, _skid_head, _skid_count)
			_skid_last_pos[s] = sp
			_skid_has_last[s] = true

		var bp: Vector3 = boost_positions[s]
		var should_add_boost: bool = not _boost_has_last[s] or bp.distance_squared_to(_boost_last_pos[s]) >= MIN_STEP_SQ
		if not boost_active:
			_boost_has_last[s] = false
		elif should_add_boost:
			_boost_cols[s] = boost_color
			_push_ring_point(s, bp, lateral * 0.115, boost_active, _boost_pts, _boost_axes, _boost_ages, _boost_on, _boost_head, _boost_count)
			_boost_last_pos[s] = bp
			_boost_has_last[s] = true

	_rebuild_mesh(_skid_mesh, _skid_mesh_inst, _skid_pts, _skid_axes, _skid_ages, _skid_on, _skid_head, _skid_count, SKID_MAX_AGE, Color(0.08, 0.09, 0.12, 0.68), false)
	_rebuild_mesh(_boost_mesh, _boost_mesh_inst, _boost_pts, _boost_axes, _boost_ages, _boost_on, _boost_head, _boost_count, BOOST_MAX_AGE, _boost_cols[0], true)


func _age_ring(ages: PackedFloat32Array, count: int, head: int, dt: float) -> void:
	for k in range(count):
		var idx: int = (head - 1 - k + CAP) % CAP
		ages[idx] += dt


func _push_ring_point(
	s: int,
	p: Vector3,
	half_axis: Vector3,
	active: bool,
	pts_arr: Array[PackedVector3Array],
	axes_arr: Array[PackedVector3Array],
	ages_arr: Array[PackedFloat32Array],
	on_arr: Array[PackedByteArray],
	heads: Array[int],
	counts: Array[int]
) -> void:
	var h: int = heads[s]
	pts_arr[s][h] = p
	axes_arr[s][h] = half_axis
	ages_arr[s][h] = 0.0
	on_arr[s][h] = 1 if active else 0
	heads[s] = (h + 1) % CAP
	counts[s] = mini(counts[s] + 1, CAP)


func _rebuild_mesh(
	imm: ImmediateMesh,
	inst: MeshInstance3D,
	pts_arr: Array[PackedVector3Array],
	axes_arr: Array[PackedVector3Array],
	ages_arr: Array[PackedFloat32Array],
	on_arr: Array[PackedByteArray],
	heads: Array[int],
	counts: Array[int],
	max_age: float,
	base_col: Color,
	hdr_boost: bool
) -> void:
	imm.clear_surfaces()
	var has_quads: bool = false
	for s in range(2):
		if counts[s] >= 2:
			for k in range(counts[s] - 1):
				var i0: int = (heads[s] - counts[s] + k + CAP) % CAP
				var i1: int = (i0 + 1) % CAP
				if on_arr[s][i0] == 1 and on_arr[s][i1] == 1 and ages_arr[s][i0] < max_age and pts_arr[s][i0].distance_squared_to(pts_arr[s][i1]) < MAX_CONNECT_SQ:
					has_quads = true
					break
		if has_quads:
			break

	if not has_quads:
		inst.visible = false
		return

	inst.visible = true
	imm.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	for s in range(2):
		var c: int = counts[s]
		if c < 2:
			continue
		var pts: PackedVector3Array = pts_arr[s]
		var axes: PackedVector3Array = axes_arr[s]
		var ages: PackedFloat32Array = ages_arr[s]
		var ons: PackedByteArray = on_arr[s]
		for k in range(c - 1):
			var i0: int = (heads[s] - c + k + CAP) % CAP
			var i1: int = (i0 + 1) % CAP
			if ons[i0] == 0 or ons[i1] == 0:
				continue
			var a0: float = ages[i0]
			var a1: float = ages[i1]
			if a0 >= max_age:
				continue
			var p0: Vector3 = pts[i0]
			var p1: Vector3 = pts[i1]
			if p0.distance_squared_to(p1) >= MAX_CONNECT_SQ:
				continue

			var t0: float = clampf(1.0 - a0 / max_age, 0.0, 1.0)
			var t1: float = clampf(1.0 - a1 / max_age, 0.0, 1.0)
			var w0: Vector3 = axes[i0] * (0.35 + 0.65 * t0 if hdr_boost else 0.90)
			var w1: Vector3 = axes[i1] * (0.35 + 0.65 * t1 if hdr_boost else 0.90)
			var lum0: float = (2.1 if hdr_boost else 1.0) * t0
			var lum1: float = (2.1 if hdr_boost else 1.0) * t1
			var c0 := Color(base_col.r * lum0, base_col.g * lum0, base_col.b * lum0, base_col.a * t0)
			var c1 := Color(base_col.r * lum1, base_col.g * lum1, base_col.b * lum1, base_col.a * t1)

			var l0: Vector3 = p0 - w0
			var r0: Vector3 = p0 + w0
			var l1: Vector3 = p1 - w1
			var r1: Vector3 = p1 + w1

			imm.surface_set_color(c0)
			imm.surface_add_vertex(l0)
			imm.surface_set_color(c0)
			imm.surface_add_vertex(r0)
			imm.surface_set_color(c1)
			imm.surface_add_vertex(r1)

			imm.surface_set_color(c0)
			imm.surface_add_vertex(l0)
			imm.surface_set_color(c1)
			imm.surface_add_vertex(r1)
			imm.surface_set_color(c1)
			imm.surface_add_vertex(l1)
	imm.surface_end()
