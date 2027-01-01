class_name KartTrailRibbon
extends Node3D

## Zero-allocation tri-ribbon renderer for tire drift skid marks, 3-tier drift spark
## ribbons (Tier 1 Blue -> Tier 2 Orange -> Tier 3 Rainbow Gold), and HDR boost trails.
## Uses per-point vertex colors with clean alpha-only fading (never darkening RGB to black!).

const CAP: int = 44
const SKID_MAX_AGE: float = 1.65
const DRIFT_MAX_AGE: float = 0.46
const BOOST_MAX_AGE: float = 0.58
const MIN_STEP_SQ: float = 0.20
const MAX_CONNECT_SQ: float = 20.0

var _skid_mesh_inst: MeshInstance3D = null
var _drift_mesh_inst: MeshInstance3D = null
var _boost_mesh_inst: MeshInstance3D = null
var _skid_mesh: ImmediateMesh = null
var _drift_mesh: ImmediateMesh = null
var _boost_mesh: ImmediateMesh = null
var _skid_mat: StandardMaterial3D = null
var _drift_mat: StandardMaterial3D = null
var _boost_mat: StandardMaterial3D = null

# Dual left/right ring buffers (index 0 = left rear wheel, index 1 = right rear wheel)
var _skid_pts: Array[PackedVector3Array] = []
var _skid_axes: Array[PackedVector3Array] = []
var _skid_ages: Array[PackedFloat32Array] = []
var _skid_on: Array[PackedByteArray] = []
var _skid_cols: Array[PackedColorArray] = []
var _skid_head: Array[int] = [0, 0]
var _skid_count: Array[int] = [0, 0]
var _skid_last_pos: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO]
var _skid_has_last: Array[bool] = [false, false]

var _drift_pts: Array[PackedVector3Array] = []
var _drift_axes: Array[PackedVector3Array] = []
var _drift_ages: Array[PackedFloat32Array] = []
var _drift_on: Array[PackedByteArray] = []
var _drift_cols: Array[PackedColorArray] = []
var _drift_head: Array[int] = [0, 0]
var _drift_count: Array[int] = [0, 0]
var _drift_last_pos: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO]
var _drift_has_last: Array[bool] = [false, false]

var _boost_pts: Array[PackedVector3Array] = []
var _boost_axes: Array[PackedVector3Array] = []
var _boost_ages: Array[PackedFloat32Array] = []
var _boost_on: Array[PackedByteArray] = []
var _boost_cols: Array[PackedColorArray] = []
var _boost_head: Array[int] = [0, 0]
var _boost_count: Array[int] = [0, 0]
var _boost_last_pos: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO]
var _boost_has_last: Array[bool] = [false, false]

var _active_drift_tier: int = 0
var _rainbow_time: float = 0.0


## Returns the distinct visual spark/ribbon color for drift tiers 1..3:
## Tier 1 = Sky Blue, Tier 2 = Blazing Orange, Tier 3 = Rainbow Gold shimmer.
static func get_drift_tier_color(tier: int, time_sec: float = 0.0) -> Color:
	if tier <= 1:
		return Color("#29B6F6")
	if tier == 2:
		return Color("#FF9100")
	var hue: float = fmod(time_sec * 1.45, 1.0)
	var rainbow: Color = Color.from_hsv(hue, 0.72, 1.0)
	return rainbow.lerp(Color("#FFD54F"), 0.48)


func _init() -> void:
	name = "KartTrailRibbon"
	for _side in range(2):
		var sp := PackedVector3Array(); sp.resize(CAP); _skid_pts.append(sp)
		var sa := PackedVector3Array(); sa.resize(CAP); _skid_axes.append(sa)
		var sg := PackedFloat32Array(); sg.resize(CAP); _skid_ages.append(sg)
		var so := PackedByteArray(); so.resize(CAP); _skid_on.append(so)
		var sc := PackedColorArray(); sc.resize(CAP); _skid_cols.append(sc)

		var dp := PackedVector3Array(); dp.resize(CAP); _drift_pts.append(dp)
		var da := PackedVector3Array(); da.resize(CAP); _drift_axes.append(da)
		var dg := PackedFloat32Array(); dg.resize(CAP); _drift_ages.append(dg)
		var do_b := PackedByteArray(); do_b.resize(CAP); _drift_on.append(do_b)
		var dc := PackedColorArray(); dc.resize(CAP); _drift_cols.append(dc)

		var bp := PackedVector3Array(); bp.resize(CAP); _boost_pts.append(bp)
		var ba := PackedVector3Array(); ba.resize(CAP); _boost_axes.append(ba)
		var bg := PackedFloat32Array(); bg.resize(CAP); _boost_ages.append(bg)
		var bo := PackedByteArray(); bo.resize(CAP); _boost_on.append(bo)
		var bc := PackedColorArray(); bc.resize(CAP); _boost_cols.append(bc)

	_skid_mat = StandardMaterial3D.new()
	_skid_mat.vertex_color_use_as_albedo = true
	_skid_mat.albedo_color = Color(1.0, 1.0, 1.0, 1.0)
	_skid_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_skid_mat.roughness = 0.92
	_skid_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_skid_mat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	_skid_mat.no_depth_test = false

	_drift_mat = StandardMaterial3D.new()
	_drift_mat.vertex_color_use_as_albedo = true
	_drift_mat.albedo_color = Color(1.0, 1.0, 1.0, 1.0)
	_drift_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_drift_mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	_drift_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_drift_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	_drift_mat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED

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
	_skid_mesh_inst.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	_skid_mesh_inst.visible = false
	add_child(_skid_mesh_inst)

	_drift_mesh = ImmediateMesh.new()
	_drift_mesh_inst = MeshInstance3D.new()
	_drift_mesh_inst.name = "DriftSparkRibbons"
	_drift_mesh_inst.mesh = _drift_mesh
	_drift_mesh_inst.material_override = _drift_mat
	_drift_mesh_inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_drift_mesh_inst.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	_drift_mesh_inst.visible = false
	add_child(_drift_mesh_inst)

	_boost_mesh = ImmediateMesh.new()
	_boost_mesh_inst = MeshInstance3D.new()
	_boost_mesh_inst.name = "BoostRibbons"
	_boost_mesh_inst.mesh = _boost_mesh
	_boost_mesh_inst.material_override = _boost_mat
	_boost_mesh_inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_boost_mesh_inst.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	_boost_mesh_inst.visible = false
	add_child(_boost_mesh_inst)


func set_drift_tier(tier: int) -> void:
	_active_drift_tier = clampi(tier, 0, 3)


func clear_trails() -> void:
	_active_drift_tier = 0
	for s in range(2):
		_skid_head[s] = 0
		_skid_count[s] = 0
		_skid_has_last[s] = false
		_drift_head[s] = 0
		_drift_count[s] = 0
		_drift_has_last[s] = false
		_boost_head[s] = 0
		_boost_count[s] = 0
		_boost_has_last[s] = false
	if _skid_mesh != null:
		_skid_mesh.clear_surfaces()
	if _drift_mesh != null:
		_drift_mesh.clear_surfaces()
	if _boost_mesh != null:
		_boost_mesh.clear_surfaces()
	if _skid_mesh_inst != null:
		_skid_mesh_inst.visible = false
	if _drift_mesh_inst != null:
		_drift_mesh_inst.visible = false
	if _boost_mesh_inst != null:
		_boost_mesh_inst.visible = false


func push_sample(
	left_pos: Vector3,
	right_pos: Vector3,
	up_vec: Vector3,
	skid_active: bool,
	boost_active: bool,
	boost_color: Color,
	dt: float,
	drift_tier: int = -1
) -> void:
	var safe_dt: float = maxf(0.0, dt)
	_rainbow_time += safe_dt

	var eff_tier: int = drift_tier if drift_tier >= 0 else _active_drift_tier
	# Auto-detect tier from legacy Main.gd boost_color conventions when optional drift_tier is omitted
	if drift_tier < 0 and eff_tier == 0 and skid_active:
		if boost_color.is_equal_approx(Color("#E040FB")):
			eff_tier = 3
		elif boost_color.is_equal_approx(Color("#FF9100")):
			eff_tier = 2
		else:
			eff_tier = 1

	var eff_boost_col: Color = boost_color
	if eff_tier >= 3 or boost_color.is_equal_approx(Color("#E040FB")):
		eff_boost_col = get_drift_tier_color(3, _rainbow_time)
	var drift_col: Color = get_drift_tier_color(eff_tier, _rainbow_time)
	var skid_col := Color(0.11, 0.12, 0.15, 0.62)

	var lateral: Vector3 = right_pos - left_pos
	if lateral.length_squared() < 0.001:
		lateral = Vector3.RIGHT
	else:
		lateral = lateral.normalized()

	var up_n: Vector3 = up_vec.normalized() if up_vec.length_squared() > 0.001 else Vector3.UP
	var positions: Array[Vector3] = [left_pos + up_n * 0.035, right_pos + up_n * 0.035]
	var drift_positions: Array[Vector3] = [left_pos + up_n * 0.12, right_pos + up_n * 0.12]
	var boost_positions: Array[Vector3] = [left_pos + up_n * 0.30, right_pos + up_n * 0.30]
	var spark_active: bool = skid_active and eff_tier > 0

	for s in range(2):
		_age_ring(_skid_ages[s], _skid_count[s], _skid_head[s], safe_dt)
		_age_ring(_drift_ages[s], _drift_count[s], _drift_head[s], safe_dt)
		_age_ring(_boost_ages[s], _boost_count[s], _boost_head[s], safe_dt)

		var sp: Vector3 = positions[s]
		var should_add_skid: bool = not _skid_has_last[s] or sp.distance_squared_to(_skid_last_pos[s]) >= MIN_STEP_SQ
		if not skid_active:
			_skid_has_last[s] = false
		elif should_add_skid:
			_push_ring_point(s, sp, lateral * 0.145, true, skid_col, _skid_pts, _skid_axes, _skid_ages, _skid_on, _skid_cols, _skid_head, _skid_count)
			_skid_last_pos[s] = sp
			_skid_has_last[s] = true

		var dp: Vector3 = drift_positions[s]
		var should_add_drift: bool = not _drift_has_last[s] or dp.distance_squared_to(_drift_last_pos[s]) >= MIN_STEP_SQ
		if not spark_active:
			_drift_has_last[s] = false
		elif should_add_drift:
			var spark_w: float = 0.095 + float(eff_tier) * 0.025
			_push_ring_point(s, dp, lateral * spark_w, true, drift_col, _drift_pts, _drift_axes, _drift_ages, _drift_on, _drift_cols, _drift_head, _drift_count)
			_drift_last_pos[s] = dp
			_drift_has_last[s] = true

		var bp: Vector3 = boost_positions[s]
		var should_add_boost: bool = not _boost_has_last[s] or bp.distance_squared_to(_boost_last_pos[s]) >= MIN_STEP_SQ
		if not boost_active:
			_boost_has_last[s] = false
		elif should_add_boost:
			_push_ring_point(s, bp, lateral * 0.115, true, eff_boost_col, _boost_pts, _boost_axes, _boost_ages, _boost_on, _boost_cols, _boost_head, _boost_count)
			_boost_last_pos[s] = bp
			_boost_has_last[s] = true

	_rebuild_mesh(_skid_mesh, _skid_mesh_inst, _skid_pts, _skid_axes, _skid_ages, _skid_on, _skid_cols, _skid_head, _skid_count, SKID_MAX_AGE, false)
	_rebuild_mesh(_drift_mesh, _drift_mesh_inst, _drift_pts, _drift_axes, _drift_ages, _drift_on, _drift_cols, _drift_head, _drift_count, DRIFT_MAX_AGE, true)
	_rebuild_mesh(_boost_mesh, _boost_mesh_inst, _boost_pts, _boost_axes, _boost_ages, _boost_on, _boost_cols, _boost_head, _boost_count, BOOST_MAX_AGE, true)


func _age_ring(ages: PackedFloat32Array, count: int, head: int, dt: float) -> void:
	for k in range(count):
		var idx: int = (head - 1 - k + CAP) % CAP
		ages[idx] += dt


func _push_ring_point(
	s: int,
	p: Vector3,
	half_axis: Vector3,
	active: bool,
	pt_col: Color,
	pts_arr: Array[PackedVector3Array],
	axes_arr: Array[PackedVector3Array],
	ages_arr: Array[PackedFloat32Array],
	on_arr: Array[PackedByteArray],
	cols_arr: Array[PackedColorArray],
	heads: Array[int],
	counts: Array[int]
) -> void:
	var h: int = heads[s]
	pts_arr[s][h] = p
	axes_arr[s][h] = half_axis
	ages_arr[s][h] = 0.0
	on_arr[s][h] = 1 if active else 0
	cols_arr[s][h] = pt_col
	heads[s] = (h + 1) % CAP
	counts[s] = mini(counts[s] + 1, CAP)


func _rebuild_mesh(
	imm: ImmediateMesh,
	inst: MeshInstance3D,
	pts_arr: Array[PackedVector3Array],
	axes_arr: Array[PackedVector3Array],
	ages_arr: Array[PackedFloat32Array],
	on_arr: Array[PackedByteArray],
	cols_arr: Array[PackedColorArray],
	heads: Array[int],
	counts: Array[int],
	max_age: float,
	hdr_additive: bool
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
	var hdr_gain: float = 1.85 if hdr_additive else 1.0
	for s in range(2):
		var c: int = counts[s]
		if c < 2:
			continue
		var pts: PackedVector3Array = pts_arr[s]
		var axes: PackedVector3Array = axes_arr[s]
		var ages: PackedFloat32Array = ages_arr[s]
		var ons: PackedByteArray = on_arr[s]
		var cols: PackedColorArray = cols_arr[s]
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
			var smooth0: float = t0 * t0 * (3.0 - 2.0 * t0)
			var smooth1: float = t1 * t1 * (3.0 - 2.0 * t1)
			var w0: Vector3 = axes[i0] * (0.30 + 0.70 * smooth0 if hdr_additive else 0.90)
			var w1: Vector3 = axes[i1] * (0.30 + 0.70 * smooth1 if hdr_additive else 0.90)

			# Clean alpha-only fade: preserve true RGB hue so ribbons NEVER fade to murky black!
			var bc0: Color = cols[i0]
			var bc1: Color = cols[i1]
			var c0 := Color(bc0.r * hdr_gain, bc0.g * hdr_gain, bc0.b * hdr_gain, bc0.a * smooth0)
			var c1 := Color(bc1.r * hdr_gain, bc1.g * hdr_gain, bc1.b * hdr_gain, bc1.a * smooth1)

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
