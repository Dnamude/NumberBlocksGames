class_name TrackGenerator
extends Node3D

const CHUNK_LENGTH_M: float = 100.0

var track_length: float = 1550.0
var road_half_width: float = 12.6
var course_layout: String = "grand-prix"
var features: Array[Dictionary] = []
var cones: Array[Dictionary] = []

var _mode: String = "rally-math"
var _max_count_target: int = 10
var _options: Dictionary = {}

var _center_min_s: int = -40
var _center_max_s: int = 1620
var _center_x_table: PackedFloat32Array = PackedFloat32Array()
var _center_y_table: PackedFloat32Array = PackedFloat32Array()

var _track_root: Node3D
var _collision_body: StaticBody3D
var _road_shader_mat: ShaderMaterial
var _cones_multimesh: MultiMeshInstance3D
var _cone_chunk_meshes: Array[MultiMeshInstance3D] = []
var _grass_shader_mat: ShaderMaterial = null
var _grass_tuft_mesh: ArrayMesh = null
var _feature_nodes: Dictionary = {}
var _gantry_lights: Dictionary = {}

var _animated_badges: Array[Dictionary] = []
var _windmills: Array[Node3D] = []
var _cloud_islands: Array[Dictionary] = []
var _finish_trophy: Node3D
var _anim_time: float = 0.0

var _pbr_cache: Dictionary = {}
var _glb_parts_cache: Dictionary = {}
var _road_albedo_tex: ImageTexture
var _checker_tex: ImageTexture
var _hazard_tex: ImageTexture
var _chevron_tex: ImageTexture

var _anim_balloons: Array[Dictionary] = []
var _anim_grandstands: Array[Dictionary] = []
var _anim_waterfalls: Array[Dictionary] = []
var _terrain_shader_mat: ShaderMaterial = null
var _coaster_cloud_mat: StandardMaterial3D = null
var _current_atmosphere: String = "morning"

const BLOB_COLORS := [
	"#FF5252", "#FF9800", "#FFEB3B", "#4CAF50",
	"#29B6F6", "#7E57C2", "#EC407A",
]

func _process(delta: float) -> void:
	_anim_time += delta
	for mill in _windmills:
		if is_instance_valid(mill):
			mill.rotate_z(-delta * 1.6)

	if is_instance_valid(_finish_trophy):
		_finish_trophy.rotate_y(delta * 1.4)
		_finish_trophy.position.y = 2.05 + sin(_anim_time * 2.6) * 0.22

	for item in _animated_badges:
		var node: Node3D = item.get("node", null)
		if not is_instance_valid(node) or not node.visible:
			continue
		var base_y: float = float(item.get("base_y", 5.0))
		var phase: float = float(item.get("phase", 0.0))
		var spin: bool = bool(item.get("spin", false))
		var pulse: float = 1.0 + sin(_anim_time * 3.4 + phase) * 0.06
		node.scale = Vector3.ONE * pulse
		node.position.y = base_y + sin(_anim_time * 2.5 + phase) * 0.18
		if spin:
			node.rotation.y = sin(_anim_time * 1.4 + phase) * 0.35

	for cloud in _cloud_islands:
		var cnode: Node3D = cloud.get("node", null)
		if not is_instance_valid(cnode):
			continue
		var base_y: float = float(cloud.get("base_y", 0.0))
		var phase: float = float(cloud.get("phase", 0.0))
		cnode.position.y = base_y + sin(_anim_time * 0.7 + phase) * 0.9

	for b_entry in _anim_balloons:
		var bn: Node3D = b_entry.get("node", null)
		if not is_instance_valid(bn):
			continue
		var b_pos: Vector3 = b_entry.get("base_pos", bn.position) as Vector3
		var b_ph: float = float(b_entry.get("phase", 0.0))
		bn.position = b_pos + Vector3(sin(_anim_time * 0.26 + b_ph) * 1.6, sin(_anim_time * 0.68 + b_ph) * 1.35, cos(_anim_time * 0.22 + b_ph) * 1.4)
		bn.rotation.y += delta * 0.14

	for g_entry in _anim_grandstands:
		var gn: Node3D = g_entry.get("node", null)
		if not is_instance_valid(gn):
			continue
		var g_ph: float = float(g_entry.get("phase", 0.0))
		var base_sy: float = float(g_entry.get("base_sy", 1.0))
		gn.scale.y = base_sy * (1.0 + absf(sin(_anim_time * 5.0 + g_ph)) * 0.028)

	for wf in _anim_waterfalls:
		var wm: StandardMaterial3D = wf.get("mat", null)
		if is_instance_valid(wm):
			var w_ph: float = float(wf.get("phase", 0.0))
			wm.emission_energy_multiplier = 0.45 + 0.28 * sin(_anim_time * 4.5 + w_ph)

func clear_track() -> void:
	features.clear()
	cones.clear()
	_feature_nodes.clear()
	_gantry_lights.clear()
	_animated_badges.clear()
	_windmills.clear()
	_cloud_islands.clear()
	_anim_balloons.clear()
	_anim_grandstands.clear()
	_anim_waterfalls.clear()
	_terrain_shader_mat = null
	_coaster_cloud_mat = null
	_grass_shader_mat = null
	_finish_trophy = null
	_cones_multimesh = null
	_cone_chunk_meshes.clear()
	_collision_body = null

	if is_instance_valid(_track_root):
		_track_root.queue_free()
		_track_root = null

func build_track(mode: String, max_count_target: int, length_m: float, options: Dictionary = {}) -> void:
	clear_track()

	_mode = mode
	_max_count_target = clampi(max_count_target, 5, 20)
	track_length = maxf(400.0, length_m)
	_options = options
	course_layout = str(options.get("course_layout", options.get("courseLayout", "grand-prix")))
	var gd := _get_game_data()
	var default_half_w: float = 11.0 if course_layout == "classic" else (11.4 if course_layout == "coaster" else 12.6)
	var course_spec: Dictionary = gd.call("get_course_spec", course_layout) if gd != null else {"road_half_width": default_half_w}
	road_half_width = float(course_spec.get("road_half_width", default_half_w))

	_track_root = Node3D.new()
	_track_root.name = "TrackRoot"
	add_child(_track_root)

	_precompute_centerline_table()
	_ensure_procedural_textures()

	_collision_body = StaticBody3D.new()
	_collision_body.name = "TrackCollision"
	_collision_body.collision_layer = 1
	_collision_body.collision_mask = 0
	_collision_body.add_to_group("track")
	_track_root.add_child(_collision_body)

	_build_road_and_biome()
	_build_start_gantry(60.0)
	_build_f1_start_grid()
	_build_finish_area(track_length - 44.0)
	_build_scenic_props()
	_build_trackside_cones()

	match _mode:
		"count-cruise":
			var arch_behavior: String = str(_options.get("count_arch_behavior", _options.get("countArchBehavior", "keep")))
			_build_count_cruise_features(_max_count_target, arch_behavior)
		"times-share":
			_build_times_share_features()
		"rebuild-rally":
			_build_rebuild_rally_features()
		_:
			_build_rally_math_features()

	var default_weather: String = str(gd.get("settings").get("weather", "clear")) if gd != null else "clear"
	var weather_str: String = str(_options.get("weather", default_weather))
	var default_atmo: String = str(gd.get("settings").get("atmosphere_theme", "morning")) if gd != null else "morning"
	var atmo_str: String = str(_options.get("atmosphere_theme", _options.get("atmosphereTheme", default_atmo)))
	set_atmosphere(atmo_str)
	set_weather(weather_str)

func _get_game_data() -> Node:
	if not is_inside_tree():
		return null
	var tree := get_tree()
	if tree == null or tree.root == null:
		return null
	return tree.root.get_node_or_null("GameData")

# ---------------------------------------------------------------------------
# Spline & Sampling
# ---------------------------------------------------------------------------

func _precompute_centerline_table() -> void:
	_center_min_s = -40
	_center_max_s = int(ceil(track_length + 60.0))
	var table_len: int = _center_max_s - _center_min_s + 1
	_center_x_table.resize(table_len)
	_center_y_table.resize(table_len)
	for i in range(table_len):
		var s: float = float(_center_min_s + i)
		var pt_data: Dictionary = _compute_track_point(s)
		var p: Vector3 = pt_data["pos"]
		_center_x_table[i] = p.x
		_center_y_table[i] = p.y

func _compute_track_point(s: float) -> Dictionary:
	var s_rel: float = maxf(0.0, s - 64.0)
	var entry_blend: float = smoothstep(64.0, 145.0, s)
	var exit_blend: float = 1.0 - smoothstep(track_length - 125.0, track_length - 48.0, s)
	var curve_mask: float = entry_blend * exit_blend

	var wave_x: float = 0.0
	if course_layout == "grand-prix":
		wave_x = (
			sin(s_rel * 0.0105) * 54.0
			+ sin(s_rel * 0.021) * 20.0
			+ sin(s_rel * 0.0048) * 24.0
		)
	elif course_layout == "coaster":
		wave_x = (
			sin(s_rel * 0.009) * 44.0
			+ sin(s_rel * 0.0185) * 18.0
			+ sin(s_rel * 0.004) * 20.0
		)
	else:
		wave_x = (
			sin(s_rel * 0.0075) * 34.0
			+ sin(s_rel * 0.017) * 14.0
			+ sin(s_rel * 0.0032) * 18.0
		)

	var x: float = wave_x * curve_mask
	var dip_height: float = 0.0
	var dip_start: float = track_length * 0.5
	var dip_end: float = track_length * 0.64
	var dip_span: float = maxf(120.0, dip_end - dip_start)
	if s >= dip_start and s <= dip_end:
		var t: float = (s - dip_start) / dip_span
		dip_height = -6.2 * 0.5 * (1.0 - cos(4.0 * PI * t))

	var coaster_y: float = 0.0
	if course_layout == "coaster":
		var river_s: float = track_length * 0.3
		var river_clear: float = smoothstep(28.0, 62.0, absf(s - river_s))
		var dip_mid: float = (dip_start + dip_end) * 0.5
		var dip_half: float = (dip_end - dip_start) * 0.5
		var dip_clear: float = smoothstep(dip_half + 8.0, dip_half + 42.0, absf(s - dip_mid))
		var coaster_mask: float = entry_blend * exit_blend * river_clear * dip_clear
		coaster_y = (sin(s_rel * 0.014) * 7.2 + sin(s_rel * 0.027) * 3.2) * coaster_mask

	var start_y: float = maxf(40.0, track_length * 0.046)
	var end_y: float = 4.0
	var progress: float = clampf(s / maxf(1.0, track_length), -0.05, 1.05)
	var y: float = lerpf(start_y, end_y, progress) + dip_height + coaster_y
	return {"pos": Vector3(x, y, s), "dip": dip_height}

func get_curvature_at(s: float) -> float:
	var tbl_size: int = _center_x_table.size()
	if tbl_size >= 4:
		var rel: float = s - float(_center_min_s)
		if rel >= 1.0 and rel <= float(tbl_size - 3):
			var i0: int = int(floor(rel))
			var frac: float = rel - float(i0)
			var d2_0: float = _center_x_table[i0 + 1] - 2.0 * _center_x_table[i0] + _center_x_table[i0 - 1]
			var d2_1: float = _center_x_table[i0 + 2] - 2.0 * _center_x_table[i0 + 1] + _center_x_table[i0]
			return lerpf(d2_0, d2_1, frac)
	var eps: float = 0.6
	var p_minus: Vector3 = _compute_track_point(s - eps)["pos"]
	var p_mid: Vector3 = _compute_track_point(s)["pos"]
	var p_plus: Vector3 = _compute_track_point(s + eps)["pos"]
	return (p_plus.x - 2.0 * p_mid.x + p_minus.x) / (eps * eps)

func sample_at(s: float) -> Dictionary:
	var clamped_s: float = clampf(s, -30.0, track_length + 50.0)
	var pt_mid: Dictionary = _compute_track_point(clamped_s)
	var position: Vector3 = pt_mid["pos"]
	var dip_height: float = pt_mid["dip"]

	var p_prev: Vector3 = _compute_track_point(clamped_s - 0.5)["pos"]
	var p_next: Vector3 = _compute_track_point(clamped_s + 0.5)["pos"]

	var tangent: Vector3 = (p_next - p_prev).normalized()
	var flat_right: Vector3 = tangent.cross(Vector3.UP).normalized()

	# Compute exact second derivative directly from p_prev / position / p_next (eps = 0.5 -> eps^2 = 0.25)
	var ddx: float = (p_next.x - 2.0 * position.x + p_prev.x) * 4.0
	var bank_gain: float = 16.0
	var max_bank: float = PI / 30.0
	if course_layout == "grand-prix":
		bank_gain = 24.0
		max_bank = PI / 17.1
	elif course_layout == "coaster":
		bank_gain = 20.0
		max_bank = PI / 22.5
	var bank: float = clampf(ddx * bank_gain, -max_bank, max_bank)

	var right_banked: Vector3 = (flat_right * cos(bank) + Vector3.UP * sin(bank)).normalized()
	var up_banked: Vector3 = right_banked.cross(tangent).normalized()

	return {
		"position": position,
		"tangent": tangent,
		"right": right_banked,
		"up": up_banked,
		"width": road_half_width * 2.0,
		"dip_height": dip_height,
		"curvature": ddx,
	}

func get_world_position(s: float, lane_offset: float, y_offset: float = 0.0) -> Vector3:
	var smp: Dictionary = sample_at(s)
	var pos: Vector3 = smp["position"]
	var right: Vector3 = smp["right"]
	var up: Vector3 = smp["up"]
	return pos + right * (lane_offset * road_half_width) + up * y_offset

func get_f1_grid_slot(slot_idx: int) -> Dictionary:
	var idx: int = clampi(slot_idx, 0, 19)
	var s: float = 53.0 - float(idx) * 4.4
	var lane_x: float = -3.6 if idx % 2 == 0 else 3.6
	var smp: Dictionary = sample_at(s)
	var pos: Vector3 = smp["position"] + smp["right"] * lane_x
	return {
		"slot": idx,
		"s": s,
		"lane_x": lane_x,
		"lane_offset": lane_x / maxf(1.0, road_half_width),
		"position": pos,
		"tangent": smp["tangent"],
		"right": smp["right"],
		"up": smp["up"],
	}

func get_minimap_points(num_points: int = 80) -> PackedVector2Array:
	var pts := PackedVector2Array()
	var count: int = maxi(2, num_points)
	for i in range(count):
		var t: float = float(i) / float(count - 1)
		var s: float = t * track_length
		var p: Vector3 = _compute_track_point(s)["pos"]
		pts.append(Vector2(p.x, p.z))
	return pts

func _get_road_clearance_xz(wx: float, wz: float) -> Dictionary:
	var approx_s: int = int(round(wz))
	var start_s: int = maxi(_center_min_s, approx_s - 72)
	var end_s: int = mini(_center_max_s, approx_s + 72)
	var min_dist_sq: float = INF
	var best_y: float = 0.0

	if start_s <= end_s:
		for s in range(start_s, end_s + 1):
			var idx: int = s - _center_min_s
			var dx: float = wx - _center_x_table[idx]
			var dz: float = wz - float(s)
			var d_sq: float = dx * dx + dz * dz
			if d_sq < min_dist_sq:
				min_dist_sq = d_sq
				best_y = _center_y_table[idx]
	else:
		var clamped_s: int = clampi(approx_s, _center_min_s, _center_max_s)
		var idx: int = clamped_s - _center_min_s
		var dx: float = wx - _center_x_table[idx]
		var dz: float = wz - float(clamped_s)
		min_dist_sq = dx * dx + dz * dz
		best_y = _center_y_table[idx]

	var center_dist: float = sqrt(min_dist_sq)
	return {
		"edge_clearance": center_dist - road_half_width,
		"center_dist": center_dist,
		"road_y": best_y,
	}

func _orient_to_track(node: Node3D, sample: Dictionary) -> void:
	var pos: Vector3 = sample["position"]
	var right: Vector3 = sample["right"]
	var up: Vector3 = sample["up"]
	var tangent: Vector3 = sample["tangent"]
	node.position = pos
	node.basis = Basis(-right, up, tangent).orthonormalized()

# ---------------------------------------------------------------------------
# Public Runtime Controls
# ---------------------------------------------------------------------------

func hide_feature(feature_id: String) -> void:
	if _feature_nodes.has(feature_id):
		var node: Node3D = _feature_nodes[feature_id]
		if is_instance_valid(node):
			node.visible = false
	for f in features:
		if str(f.get("id", "")) == feature_id:
			f["triggered"] = true
			break

func hide_cone(idx: int) -> void:
	if idx < 0 or idx >= cones.size():
		return
	cones[idx]["hit"] = true
	var hidden_xform := Transform3D(Basis.from_scale(Vector3.ZERO), Vector3(0.0, -1000.0, 0.0))
	var chunk_idx: int = int(cones[idx].get("chunk_idx", -1))
	var local_idx: int = int(cones[idx].get("instance_index", idx))
	if chunk_idx >= 0 and chunk_idx < _cone_chunk_meshes.size():
		var cmmi: MultiMeshInstance3D = _cone_chunk_meshes[chunk_idx]
		if is_instance_valid(cmmi) and cmmi.multimesh != null and local_idx >= 0 and local_idx < cmmi.multimesh.instance_count:
			cmmi.multimesh.set_instance_transform(local_idx, hidden_xform)
			return
	if is_instance_valid(_cones_multimesh) and _cones_multimesh.multimesh != null:
		if local_idx >= 0 and local_idx < _cones_multimesh.multimesh.instance_count:
			_cones_multimesh.multimesh.set_instance_transform(local_idx, hidden_xform)


func update_player_grass_position(world_pos: Vector3) -> void:
	if is_instance_valid(_grass_shader_mat):
		_grass_shader_mat.set_shader_parameter("player_world_pos", world_pos)


func _apply_visibility_range(node: Node, vis_end: float, margin: float = 20.0, fade_self: bool = true) -> void:
	if node == null or vis_end <= 0.0:
		return
	if node is GeometryInstance3D:
		var gi := node as GeometryInstance3D
		gi.visibility_range_end = vis_end
		gi.visibility_range_end_margin = margin
		gi.visibility_range_fade_mode = (
			GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF if fade_self
			else GeometryInstance3D.VISIBILITY_RANGE_FADE_DISABLED
		)
	for child in node.get_children():
		_apply_visibility_range(child, vis_end, margin, fade_self)

func _exit_tree() -> void:
	clear_track()
	_pbr_cache.clear()
	_glb_parts_cache.clear()
	_road_albedo_tex = null
	_checker_tex = null
	_hazard_tex = null
	_chevron_tex = null


func set_atmosphere(theme: String) -> void:
	_current_atmosphere = theme
	var cloud_shad_on: float = 0.0 if theme == "starlight" else 1.0
	if is_instance_valid(_terrain_shader_mat):
		_terrain_shader_mat.set_shader_parameter("enable_cloud_shadows", cloud_shad_on)
		_terrain_shader_mat.set_shader_parameter("water_level", -999.0)
	if is_instance_valid(_coaster_cloud_mat):
		match theme:
			"sunset":
				_coaster_cloud_mat.albedo_color = Color("#FFCAA3")
				_coaster_cloud_mat.emission = Color("#FF9B7A")
				_coaster_cloud_mat.emission_energy_multiplier = 0.22
			"starlight":
				_coaster_cloud_mat.albedo_color = Color("#3D518A")
				_coaster_cloud_mat.emission = Color("#24376E")
				_coaster_cloud_mat.emission_energy_multiplier = 0.16
			_:
				_coaster_cloud_mat.albedo_color = Color("#FFFDF8")
				_coaster_cloud_mat.emission = Color("#EAF6FF")
				_coaster_cloud_mat.emission_energy_multiplier = 0.14
	if is_instance_valid(_grass_shader_mat):
		var is_gp: bool = (course_layout == "grand-prix")
		var root_c: Color = Color(0.28, 0.34, 0.16) if is_gp else Color(0.14, 0.48, 0.22)
		var tip_c: Color = Color(0.76, 0.72, 0.34) if is_gp else Color(0.56, 0.90, 0.34)
		if theme == "sunset":
			root_c = root_c.lerp(Color(0.26, 0.24, 0.14), 0.45)
			tip_c = tip_c.lerp(Color(0.84, 0.66, 0.32), 0.45)
		elif theme == "starlight":
			root_c = Color(0.08, 0.20, 0.18)
			tip_c = Color(0.26, 0.56, 0.42)
		_grass_shader_mat.set_shader_parameter("root_tint", root_c)
		_grass_shader_mat.set_shader_parameter("tip_tint", tip_c)


func set_weather(weather: String) -> void:
	var is_wet: bool = (weather == "sunshower" or weather == "rain")
	var wet_val: float = 0.88 if is_wet else 0.0
	if is_instance_valid(_road_shader_mat):
		_road_shader_mat.set_shader_parameter("wetness", wet_val)
	if is_instance_valid(_terrain_shader_mat):
		_terrain_shader_mat.set_shader_parameter("wetness", wet_val)
	var gd := _get_game_data()
	if gd != null:
		var s_v: Variant = gd.get("settings")
		if s_v is Dictionary:
			set_atmosphere(str((s_v as Dictionary).get("atmosphere_theme", _current_atmosphere)))


func _get_terrain_shader_material(is_canyon: bool, is_alpine: bool) -> Material:
	var cloud_shad_on: float = 0.0 if _current_atmosphere == "starlight" else 1.0
	if is_instance_valid(_terrain_shader_mat):
		_terrain_shader_mat.set_shader_parameter("is_canyon", 1.0 if is_canyon else 0.0)
		_terrain_shader_mat.set_shader_parameter("is_alpine", 1.0 if is_alpine else 0.0)
		_terrain_shader_mat.set_shader_parameter("enable_cloud_shadows", cloud_shad_on)
		_terrain_shader_mat.set_shader_parameter("water_level", -999.0)
		return _terrain_shader_mat

	var sh_path := "res://shaders/terrain_multisplat_pbr.gdshader"
	if ResourceLoader.exists(sh_path):
		var sh := load(sh_path) as Shader
		if sh != null:
			var smat := ShaderMaterial.new()
			smat.shader = sh
			var g_alb: Texture2D = _get_pbr_tex("grass", "albedo")
			var g_nrm: Texture2D = _get_pbr_tex("grass", "normal")
			var g_rgh: Texture2D = _get_pbr_tex("grass", "roughness")
			var r_alb: Texture2D = _get_pbr_tex("rock", "albedo")
			var r_nrm: Texture2D = _get_pbr_tex("rock", "normal")
			var r_rgh: Texture2D = _get_pbr_tex("rock", "roughness")
			var s_alb: Texture2D = _get_pbr_tex("stone", "albedo")
			if g_alb != null: smat.set_shader_parameter("grass_albedo", g_alb)
			if g_nrm != null: smat.set_shader_parameter("grass_normal", g_nrm)
			if g_rgh != null: smat.set_shader_parameter("grass_rough", g_rgh)
			if r_alb != null: smat.set_shader_parameter("rock_albedo", r_alb)
			if r_nrm != null: smat.set_shader_parameter("rock_normal", r_nrm)
			if r_rgh != null: smat.set_shader_parameter("rock_rough", r_rgh)
			if s_alb != null: smat.set_shader_parameter("stone_albedo", s_alb)
			smat.set_shader_parameter("is_canyon", 1.0 if is_canyon else 0.0)
			smat.set_shader_parameter("is_alpine", 1.0 if is_alpine else 0.0)
			smat.set_shader_parameter("snow_height", 24.0)
			smat.set_shader_parameter("enable_cloud_shadows", cloud_shad_on)
			smat.set_shader_parameter("water_level", -999.0)
			var w_str: String = str(_options.get("weather", "clear"))
			smat.set_shader_parameter("wetness", 0.88 if (w_str == "sunshower" or w_str == "rain") else 0.0)
			_terrain_shader_mat = smat
			return smat

	var fb := StandardMaterial3D.new()
	fb.vertex_color_use_as_albedo = true
	fb.roughness = 0.88
	var alb_fb: Texture2D = _get_pbr_tex("rock" if is_canyon else "grass", "albedo")
	if alb_fb != null:
		fb.albedo_texture = alb_fb
	return fb


func set_gantry_light(stage: String) -> void:
	var red_mat: StandardMaterial3D = _gantry_lights.get("red", null)
	var amber_mat: StandardMaterial3D = _gantry_lights.get("amber", null)
	var green_mat: StandardMaterial3D = _gantry_lights.get("green", null)
	if red_mat != null:
		red_mat.emission_energy_multiplier = 2.6 if stage == "red" else 0.08
	if amber_mat != null:
		amber_mat.emission_energy_multiplier = 2.6 if stage == "amber" else 0.08
	if green_mat != null:
		green_mat.emission_energy_multiplier = 2.8 if stage == "green" else 0.08

# ---------------------------------------------------------------------------
# Textures & Assets Helpers
# ---------------------------------------------------------------------------

func _get_pbr_tex(surface: String, kind: String) -> Texture2D:
	var key := surface + "_" + kind
	if _pbr_cache.has(key):
		return _pbr_cache[key]
	var path := "res://assets/textures/pbr/%s/%s.jpg" % [surface, kind]
	if ResourceLoader.exists(path):
		var tex: Variant = ResourceLoader.load(path)
		if tex is Texture2D:
			_pbr_cache[key] = tex
			return tex
	return null

func _get_glb_parts(model_key: String) -> Array[Dictionary]:
	if _glb_parts_cache.has(model_key):
		return _glb_parts_cache[model_key]
	var parts: Array[Dictionary] = []
	var path := "res://assets/models/%s.glb" % model_key
	if ResourceLoader.exists(path):
		var scene_res: Variant = ResourceLoader.load(path)
		if scene_res is PackedScene:
			var inst: Node = scene_res.instantiate()
			_collect_mesh_parts(inst, Transform3D.IDENTITY, parts)
			inst.free()
	_glb_parts_cache[model_key] = parts
	return parts

func _collect_mesh_parts(node: Node, parent_xform: Transform3D, out_parts: Array[Dictionary]) -> void:
	var xform := parent_xform
	if node is Node3D:
		xform = parent_xform * (node as Node3D).transform
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh != null:
			out_parts.append({
				"name": mi.name,
				"mesh": mi.mesh,
				"xform": xform,
			})
	for child in node.get_children():
		_collect_mesh_parts(child, xform, out_parts)

func _instantiate_glb_model(model_key: String, material_overrides: Dictionary = {}) -> Node3D:
	var path := "res://assets/models/%s.glb" % model_key
	if not ResourceLoader.exists(path):
		return null
	var scene_res: Variant = ResourceLoader.load(path)
	if not (scene_res is PackedScene):
		return null
	var inst := scene_res.instantiate() as Node3D
	if inst == null:
		return null
	_apply_glb_material_overrides(inst, material_overrides)
	return inst

func _apply_glb_material_overrides(node: Node, overrides: Dictionary) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		if mi.mesh != null and not overrides.is_empty():
			for s_idx in range(mi.mesh.get_surface_count()):
				var mat: Material = mi.get_active_material(s_idx)
				var mat_name := ""
				if mat != null:
					mat_name = mat.resource_name
				if overrides.has(mat_name):
					mi.set_surface_override_material(s_idx, overrides[mat_name])
				elif overrides.has("*"):
					mi.set_surface_override_material(s_idx, overrides["*"])
	for child in node.get_children():
		_apply_glb_material_overrides(child, overrides)

func _compute_node_aabb(node: Node3D) -> AABB:
	var combined := AABB()
	var has_box := false
	var stack: Array = [[node, Transform3D.IDENTITY]]
	while not stack.is_empty():
		var pair: Array = stack.pop_back()
		var cur: Node = pair[0]
		var xf: Transform3D = pair[1]
		if cur is Node3D and cur != node:
			xf = xf * (cur as Node3D).transform
		if cur is MeshInstance3D:
			var mi := cur as MeshInstance3D
			if mi.mesh != null:
				var local_bb: AABB = mi.mesh.get_aabb()
				var world_bb: AABB = xf * local_bb
				if not has_box:
					combined = world_bb
					has_box = true
				else:
					combined = combined.merge(world_bb)
		for child in cur.get_children():
			stack.append([child, xf])
	return combined

func _ensure_procedural_textures() -> void:
	if _road_albedo_tex == null:
		_road_albedo_tex = _create_road_albedo_texture()
	if _checker_tex == null:
		_checker_tex = _create_checker_texture()
	if _hazard_tex == null:
		_hazard_tex = _create_hazard_texture()
	if _chevron_tex == null:
		_chevron_tex = _create_chevron_texture()

func _create_road_albedo_texture() -> ImageTexture:
	var w := 512
	var h := 512
	var img := Image.create(w, h, false, Image.FORMAT_RGBA8)
	var asphalt_base := Color("#2B303A")
	var groove_col := Color("#22262E")
	var white_line := Color("#F8FAFC")
	var yellow_dash := Color("#FACC15")

	for y in range(h):
		var dash_on: bool = ((y * 4) / h) % 2 == 0
		for x in range(w):
			var u: float = float(x) / float(w)
			var col := asphalt_base
			# Subtle tire groove darkening around lanes
			var d_l: float = absf(u - 0.30)
			var d_r: float = absf(u - 0.70)
			var groove: float = maxf(0.0, 1.0 - minf(d_l, d_r) * 9.0)
			col = col.lerp(groove_col, groove * 0.45)

			# Outer white shoulder lines
			if (u > 0.035 and u < 0.058) or (u > 0.942 and u < 0.965):
				col = white_line
			# Center yellow dashed racing line
			elif dash_on and absf(u - 0.5) < 0.012:
				col = yellow_dash
			# Subtle inner lane dashes
			elif dash_on and (absf(u - 0.27) < 0.006 or absf(u - 0.73) < 0.006):
				col = white_line.darkened(0.18)

			img.set_pixel(x, y, col)
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)

func _create_checker_texture() -> ImageTexture:
	var size := 256
	var cells := 8
	var cell_px := size / cells
	var img := Image.create(size, size, false, Image.FORMAT_RGBA8)
	var c_white := Color("#FFFFFF")
	var c_black := Color("#1E293B")
	for y in range(size):
		for x in range(size):
			var cx := x / cell_px
			var cy := y / cell_px
			img.set_pixel(x, y, c_white if (cx + cy) % 2 == 0 else c_black)
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)

func _create_hazard_texture() -> ImageTexture:
	var size := 256
	var img := Image.create(size, size, false, Image.FORMAT_RGBA8)
	var c_yellow := Color("#FACC15")
	var c_dark := Color("#111827")
	var c_red := Color("#EF4444")
	for y in range(size):
		for x in range(size):
			if x < 10 or x >= size - 10 or y < 10 or y >= size - 10:
				img.set_pixel(x, y, c_red)
			else:
				var stripe: int = ((x + y) / 32) % 2
				img.set_pixel(x, y, c_yellow if stripe == 0 else c_dark)
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)

func _create_chevron_texture() -> ImageTexture:
	var w := 256
	var h := 192
	var img := Image.create(w, h, false, Image.FORMAT_RGBA8)
	var bg := Color("#FACC15")
	var dark := Color("#111827")
	for y in range(h):
		var dy: float = absf(float(y) - float(h) * 0.5)
		for x in range(w):
			if x < 10 or x >= w - 10 or y < 10 or y >= h - 10:
				img.set_pixel(x, y, dark)
				continue
			var chev_x1: float = 96.0 - dy * 0.65
			var chev_x2: float = 178.0 - dy * 0.65
			var in_chev: bool = (absf(float(x) - chev_x1) < 18.0) or (absf(float(x) - chev_x2) < 18.0)
			if y < 26 or y > h - 26:
				in_chev = false
			img.set_pixel(x, y, dark if in_chev else bg)
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)

# ---------------------------------------------------------------------------
# Road Ribbon, Curbs, Collision & Biome Terrain
# ---------------------------------------------------------------------------

func _build_road_and_biome() -> void:
	var start_s: float = -28.0
	var end_s: float = track_length + 44.0
	var step: float = 2.0

	var samples: Array[Dictionary] = []
	var s: float = start_s
	while s <= end_s + 0.01:
		samples.append(sample_at(s))
		s += step

	# 1. Dual-UV Asphalt Road Ribbon chunked into ~100 m segments for Forward+ frustum culling
	var road_shader: Shader = load("res://shaders/road_wet_pbr.gdshader")
	_road_shader_mat = ShaderMaterial.new()
	_road_shader_mat.shader = road_shader
	_road_shader_mat.set_shader_parameter("albedo_tex", _road_albedo_tex)
	var asphalt_norm: Texture2D = _get_pbr_tex("asphalt", "normal")
	var asphalt_rough: Texture2D = _get_pbr_tex("asphalt", "roughness")
	if asphalt_norm != null:
		_road_shader_mat.set_shader_parameter("pbr_normal_tex", asphalt_norm)
	if asphalt_rough != null:
		_road_shader_mat.set_shader_parameter("pbr_rough_tex", asphalt_rough)
	_road_shader_mat.set_shader_parameter("wetness", 0.0)
	_road_shader_mat.set_shader_parameter("road_tint", Color("#DDE4EE") if course_layout == "coaster" else Color.WHITE)

	var chunk_segs: int = maxi(10, int(round(CHUNK_LENGTH_M / step)))
	var total_segs: int = samples.size() - 1
	var road_group := Node3D.new()
	road_group.name = "RoadChunks"
	_track_root.add_child(road_group)

	var seg_start: int = 0
	var chunk_idx: int = 0
	while seg_start < total_segs:
		var seg_end: int = mini(total_segs, seg_start + chunk_segs)
		var road_mesh: ArrayMesh = _build_road_ribbon_mesh(samples, step, seg_start, seg_end)
		var road_inst := MeshInstance3D.new()
		road_inst.name = "RoadRibbon_Chunk_%d" % chunk_idx
		road_inst.mesh = road_mesh
		road_inst.gi_mode = GeometryInstance3D.GI_MODE_STATIC
		road_inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		road_inst.material_override = _road_shader_mat
		road_group.add_child(road_inst)
		seg_start = seg_end
		chunk_idx += 1

	# 2. Red-and-White Racing Curbs chunked into ~100 m segments
	var curb_mat := StandardMaterial3D.new()
	curb_mat.vertex_color_use_as_albedo = true
	curb_mat.roughness = 0.36
	curb_mat.metallic = 0.05

	var curb_group := Node3D.new()
	curb_group.name = "CurbChunks"
	_track_root.add_child(curb_group)

	for side in [-1, 1]:
		var inner_off: float = -road_half_width - 1.25 if side == -1 else road_half_width - 0.08
		var outer_off: float = -road_half_width + 0.08 if side == -1 else road_half_width + 1.25
		var inner_y: float = 0.08 if side == -1 else 0.02
		var outer_y: float = 0.02 if side == -1 else 0.08
		var c_start: int = 0
		var c_idx: int = 0
		while c_start < total_segs:
			var c_end: int = mini(total_segs, c_start + chunk_segs)
			var curb_mesh := _build_curb_mesh(samples, inner_off, outer_off, inner_y, outer_y, step, c_start, c_end)
			var curb_inst := MeshInstance3D.new()
			curb_inst.name = "Curb%s_Chunk_%d" % ["Left" if side == -1 else "Right", c_idx]
			curb_inst.mesh = curb_mesh
			curb_inst.material_override = curb_mat
			curb_inst.gi_mode = GeometryInstance3D.GI_MODE_STATIC
			curb_inst.visibility_range_end = 480.0
			curb_group.add_child(curb_inst)
			c_start = c_end
			c_idx += 1

	# 3. Jolt 3D Road & Guardrail Static Physics
	_build_road_collision(samples)
	if course_layout != "coaster":
		_build_guardrails(samples, step)

	# 4. Biome-specific terrain / canyon / sky viaduct
	if course_layout == "coaster":
		_build_coaster_viaduct_and_clouds(samples)
	elif course_layout == "grand-prix":
		_build_valley_terrain(samples, step, true)
		_build_canyon_walls_and_mesas(samples)
	else:
		_build_valley_terrain(samples, step, false)
		_build_alpine_mountains()

func _build_road_ribbon_mesh(
	samples: Array[Dictionary],
	step: float,
	seg_start: int = 0,
	seg_end: int = -1
) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	var end_i: int = (samples.size() - 1) if seg_end < 0 else mini(seg_end, samples.size() - 1)
	var width_m: float = road_half_width * 2.0
	var u2_right: float = width_m / 4.0

	for i in range(seg_start, end_i):
		var s0: Dictionary = samples[i]
		var s1: Dictionary = samples[i + 1]

		var p0_l: Vector3 = s0["position"] - s0["right"] * road_half_width
		var p0_r: Vector3 = s0["position"] + s0["right"] * road_half_width
		var p1_l: Vector3 = s1["position"] - s1["right"] * road_half_width
		var p1_r: Vector3 = s1["position"] + s1["right"] * road_half_width

		var v0: float = (float(i) * step) / 14.0
		var v1: float = (float(i + 1) * step) / 14.0
		var v2_0: float = (float(i) * step) / 4.0
		var v2_1: float = (float(i + 1) * step) / 4.0

		var n0: Vector3 = (s0["up"] as Vector3).normalized()
		var n1: Vector3 = (s1["up"] as Vector3).normalized()

		# Clockwise from +Y: p0_l -> p1_l -> p1_r and p0_l -> p1_r -> p0_r
		st.set_normal(n0)
		st.set_uv(Vector2(0.0, v0))
		st.set_uv2(Vector2(0.0, v2_0))
		st.add_vertex(p0_l)

		st.set_normal(n1)
		st.set_uv(Vector2(0.0, v1))
		st.set_uv2(Vector2(0.0, v2_1))
		st.add_vertex(p1_l)

		st.set_normal(n1)
		st.set_uv(Vector2(1.0, v1))
		st.set_uv2(Vector2(u2_right, v2_1))
		st.add_vertex(p1_r)

		st.set_normal(n0)
		st.set_uv(Vector2(0.0, v0))
		st.set_uv2(Vector2(0.0, v2_0))
		st.add_vertex(p0_l)

		st.set_normal(n1)
		st.set_uv(Vector2(1.0, v1))
		st.set_uv2(Vector2(u2_right, v2_1))
		st.add_vertex(p1_r)

		st.set_normal(n0)
		st.set_uv(Vector2(1.0, v0))
		st.set_uv2(Vector2(u2_right, v2_0))
		st.add_vertex(p0_r)

	st.generate_tangents()
	return st.commit()

func _build_curb_mesh(
	samples: Array[Dictionary],
	inner_off: float,
	outer_off: float,
	inner_y: float,
	outer_y: float,
	step: float,
	seg_start: int = 0,
	seg_end: int = -1
) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	var red := Color("#E53935")
	var white := Color("#F8FAFC")
	var road_is_inner: bool = absf(inner_off) <= absf(outer_off)
	var r_off: float = inner_off if road_is_inner else outer_off
	var e_off: float = outer_off if road_is_inner else inner_off
	var r_y: float = inner_y if road_is_inner else outer_y
	var e_y: float = outer_y if road_is_inner else inner_y
	var top_y: float = maxf(r_y, e_y) + 0.15
	var skirt_y: float = minf(r_y, e_y) - 0.18

	var offsets := [
		r_off,
		lerpf(r_off, e_off, 0.28),
		lerpf(r_off, e_off, 0.86),
		e_off,
	]
	var heights := [
		r_y - 0.02,
		top_y,
		top_y - 0.01,
		skirt_y,
	]
	# Order cross-section strictly min_off -> max_off along track `right` so +Y/-outside normals stay CW.
	if e_off < r_off:
		offsets.reverse()
		heights.reverse()

	var end_i: int = (samples.size() - 1) if seg_end < 0 else mini(seg_end, samples.size() - 1)
	for i in range(seg_start, end_i):
		var s0: Dictionary = samples[i]
		var s1: Dictionary = samples[i + 1]
		var is_red: bool = int(floor((float(i) * step) / 4.0)) % 2 == 0
		var col: Color = red if is_red else white

		for j in range(3):
			var o_a: float = offsets[j]
			var o_b: float = offsets[j + 1]
			var y_a: float = heights[j]
			var y_b: float = heights[j + 1]
			var c_a: Color = col if (j == 1 or j == 2) else col.darkened(0.08)
			var c_b: Color = col if (j == 0 or j == 1) else col.darkened(0.16)
			if e_off < r_off:
				c_a = col if (j == 1 or j == 2) else col.darkened(0.16)
				c_b = col if (j == 0 or j == 1) else col.darkened(0.08)

			var p0_a: Vector3 = s0["position"] + s0["right"] * o_a + s0["up"] * y_a
			var p0_b: Vector3 = s0["position"] + s0["right"] * o_b + s0["up"] * y_b
			var p1_a: Vector3 = s1["position"] + s1["right"] * o_a + s1["up"] * y_a
			var p1_b: Vector3 = s1["position"] + s1["right"] * o_b + s1["up"] * y_b

			st.set_color(c_a)
			st.add_vertex(p0_a)
			st.set_color(c_a)
			st.add_vertex(p1_a)
			st.set_color(c_b)
			st.add_vertex(p1_b)

			st.set_color(c_a)
			st.add_vertex(p0_a)
			st.set_color(c_b)
			st.add_vertex(p1_b)
			st.set_color(c_b)
			st.add_vertex(p0_b)

	st.generate_normals()
	return st.commit()

func _build_guardrails(samples: Array[Dictionary], step: float) -> void:
	var rail_mat := StandardMaterial3D.new()
	rail_mat.albedo_color = Color("#CBD5E1")
	rail_mat.metallic = 0.84
	rail_mat.roughness = 0.28
	rail_mat.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX

	var post_mat := StandardMaterial3D.new()
	post_mat.albedo_color = Color("#475569")
	post_mat.metallic = 0.72
	post_mat.roughness = 0.44

	var refl_amber := StandardMaterial3D.new()
	refl_amber.albedo_color = Color("#FFA726")
	refl_amber.emission_enabled = true
	refl_amber.emission = Color("#FF8F00")
	refl_amber.emission_energy_multiplier = 1.65
	refl_amber.roughness = 0.18

	var refl_white := StandardMaterial3D.new()
	refl_white.albedo_color = Color("#F8FAFC")
	refl_white.emission_enabled = true
	refl_white.emission = Color("#E2E8F0")
	refl_white.emission_energy_multiplier = 1.35
	refl_white.roughness = 0.18

	var river_s: float = track_length * 0.3
	var rail_group := Node3D.new()
	rail_group.name = "Guardrails"
	_track_root.add_child(rail_group)

	# W-beam cross-section profile around lateral offset `road_half_width + 1.32`:
	# (lat_delta_from_center, height_y), wound CCW around solid section on right side
	var in_d: float = road_half_width + 1.24
	var mid_d: float = road_half_width + 1.29
	var out_d: float = road_half_width + 1.39
	var prof_lat: Array[float] = [in_d, mid_d, in_d, mid_d, in_d, out_d, out_d]
	var prof_y: Array[float] = [0.40, 0.48, 0.57, 0.66, 0.74, 0.74, 0.40]
	var p_count: int = prof_lat.size()

	var chunk_segs: int = maxi(10, int(round(CHUNK_LENGTH_M / step)))
	var total_segs: int = samples.size() - 1
	var post_buckets: Dictionary = {}
	var refl_buckets_r: Dictionary = {}
	var refl_buckets_l: Dictionary = {}

	for side in [-1, 1]:
		var side_f: float = float(side)
		var c_start: int = 0
		var c_idx: int = 0
		while c_start < total_segs:
			var c_end: int = mini(total_segs, c_start + chunk_segs)
			var st := SurfaceTool.new()
			st.begin(Mesh.PRIMITIVE_TRIANGLES)
			var has_verts: bool = false

			for i in range(c_start, c_end):
				var s_mid: float = (float(i) + 0.5) * step
				if course_layout == "classic" and absf(s_mid - river_s) < 11.5:
					continue

				var s0: Dictionary = samples[i]
				var s1: Dictionary = samples[i + 1]
				var u0: float = float(i) * step * 0.5
				var u1: float = float(i + 1) * step * 0.5
				has_verts = true

				for k in range(p_count):
					var kn: int = (k + 1) % p_count
					var a0: Vector3 = s0["position"] + s0["right"] * (side_f * prof_lat[k]) + s0["up"] * prof_y[k]
					var b0: Vector3 = s0["position"] + s0["right"] * (side_f * prof_lat[kn]) + s0["up"] * prof_y[kn]
					var a1: Vector3 = s1["position"] + s1["right"] * (side_f * prof_lat[k]) + s1["up"] * prof_y[k]
					var b1: Vector3 = s1["position"] + s1["right"] * (side_f * prof_lat[kn]) + s1["up"] * prof_y[kn]
					var vk: float = float(k) / float(p_count)
					var vkn: float = float(k + 1) / float(p_count)

					if side > 0:
						st.set_uv(Vector2(u0, vk))
						st.add_vertex(a0)
						st.set_uv(Vector2(u1, vk))
						st.add_vertex(a1)
						st.set_uv(Vector2(u1, vkn))
						st.add_vertex(b1)

						st.set_uv(Vector2(u0, vk))
						st.add_vertex(a0)
						st.set_uv(Vector2(u1, vkn))
						st.add_vertex(b1)
						st.set_uv(Vector2(u0, vkn))
						st.add_vertex(b0)
					else:
						st.set_uv(Vector2(u0, vk))
						st.add_vertex(a0)
						st.set_uv(Vector2(u1, vkn))
						st.add_vertex(b1)
						st.set_uv(Vector2(u1, vk))
						st.add_vertex(a1)

						st.set_uv(Vector2(u0, vk))
						st.add_vertex(a0)
						st.set_uv(Vector2(u0, vkn))
						st.add_vertex(b0)
						st.set_uv(Vector2(u1, vkn))
						st.add_vertex(b1)

				if i % 2 == 0:
					var post_pos: Vector3 = s0["position"] + s0["right"] * (side_f * (out_d + 0.06)) + s0["up"] * 0.24
					var b := Basis(s0["right"], s0["up"], -s0["tangent"]).orthonormalized()
					if not post_buckets.has(c_idx):
						post_buckets[c_idx] = []
					(post_buckets[c_idx] as Array).append(Transform3D(b, post_pos))

				if i % 5 == 0:
					var refl_pos: Vector3 = s0["position"] + s0["right"] * (side_f * (in_d - 0.03)) + s0["up"] * 0.57
					var rb := Basis(s0["right"], s0["up"], -s0["tangent"]).orthonormalized()
					if side > 0:
						if not refl_buckets_r.has(c_idx):
							refl_buckets_r[c_idx] = []
						(refl_buckets_r[c_idx] as Array).append(Transform3D(rb, refl_pos))
					else:
						if not refl_buckets_l.has(c_idx):
							refl_buckets_l[c_idx] = []
						(refl_buckets_l[c_idx] as Array).append(Transform3D(rb, refl_pos))

			if has_verts:
				st.generate_normals()
				var rail_mesh := MeshInstance3D.new()
				rail_mesh.name = "WBeamRail_%s_Chunk_%d" % ["R" if side > 0 else "L", c_idx]
				rail_mesh.mesh = st.commit()
				rail_mesh.material_override = rail_mat
				rail_mesh.gi_mode = GeometryInstance3D.GI_MODE_STATIC
				rail_mesh.visibility_range_end = 440.0
				rail_group.add_child(rail_mesh)

			c_start = c_end
			c_idx += 1

	var post_m := BoxMesh.new()
	post_m.size = Vector3(0.14, 1.15, 0.16)
	for bk in post_buckets.keys():
		var pxfs: Array = post_buckets[bk] as Array
		if pxfs.is_empty():
			continue
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = post_m
		mm.instance_count = pxfs.size()
		for idx in range(pxfs.size()):
			mm.set_instance_transform(idx, pxfs[idx] as Transform3D)
		var mmi := MultiMeshInstance3D.new()
		mmi.name = "GuardrailPosts_Chunk_%d" % int(bk)
		mmi.multimesh = mm
		mmi.material_override = post_mat
		mmi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
		mmi.visibility_range_end = 340.0
		rail_group.add_child(mmi)

	var r_m := BoxMesh.new()
	r_m.size = Vector3(0.05, 0.09, 0.22)
	for pair in [[refl_buckets_r, refl_amber, "ReflectorsR"], [refl_buckets_l, refl_white, "ReflectorsL"]]:
		var bdict: Dictionary = pair[0] as Dictionary
		for bk in bdict.keys():
			var xfs: Array = bdict[bk] as Array
			if xfs.is_empty():
				continue
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.mesh = r_m
			mm.instance_count = xfs.size()
			for idx in range(xfs.size()):
				mm.set_instance_transform(idx, xfs[idx] as Transform3D)
			var mmi := MultiMeshInstance3D.new()
			mmi.name = "%s_Chunk_%d" % [str(pair[2]), int(bk)]
			mmi.multimesh = mm
			mmi.material_override = pair[1]
			mmi.visibility_range_end = 260.0
			rail_group.add_child(mmi)

func _build_road_collision(samples: Array[Dictionary]) -> void:
	var faces := PackedVector3Array()
	var count: int = samples.size()

	# 4 columns across road + curbs for smooth banking & lateral profile
	var col_fracs := [-1.12, -0.45, 0.45, 1.12]
	var rail_out_lat: float = road_half_width + 1.35
	var rail_top_lat: float = road_half_width + 2.30 # ~20 deg outward tilt at 2.6m height
	var rail_height: float = 2.6

	for i in range(count - 1):
		var s0: Dictionary = samples[i]
		var s1: Dictionary = samples[i + 1]
		var p0: Vector3 = s0["position"]
		var r0: Vector3 = s0["right"]
		var u0: Vector3 = s0["up"]
		var p1: Vector3 = s1["position"]
		var r1: Vector3 = s1["right"]
		var u1: Vector3 = s1["up"]

		# 3 road deck strips (4 columns)
		for c in range(3):
			var lat_a: float = col_fracs[c] * road_half_width
			var lat_b: float = col_fracs[c + 1] * road_half_width
			var a0: Vector3 = p0 + r0 * lat_a
			var b0: Vector3 = p0 + r0 * lat_b
			var a1: Vector3 = p1 + r1 * lat_a
			var b1: Vector3 = p1 + r1 * lat_b

			faces.append(a0)
			faces.append(a1)
			faces.append(b1)
			faces.append(a0)
			faces.append(b1)
			faces.append(b0)

		# Left guardrail (angled 20 deg outward)
		var l_bot0: Vector3 = p0 - r0 * rail_out_lat
		var l_top0: Vector3 = p0 - r0 * rail_top_lat + u0 * rail_height
		var l_bot1: Vector3 = p1 - r1 * rail_out_lat
		var l_top1: Vector3 = p1 - r1 * rail_top_lat + u1 * rail_height
		faces.append(l_bot0)
		faces.append(l_top0)
		faces.append(l_top1)
		faces.append(l_bot0)
		faces.append(l_top1)
		faces.append(l_bot1)

		# Right guardrail (angled 20 deg outward)
		var r_bot0: Vector3 = p0 + r0 * rail_out_lat
		var r_top0: Vector3 = p0 + r0 * rail_top_lat + u0 * rail_height
		var r_bot1: Vector3 = p1 + r1 * rail_out_lat
		var r_top1: Vector3 = p1 + r1 * rail_top_lat + u1 * rail_height
		faces.append(r_bot0)
		faces.append(r_bot1)
		faces.append(r_top1)
		faces.append(r_bot0)
		faces.append(r_top1)
		faces.append(r_top0)

	var shape := ConcavePolygonShape3D.new()
	shape.backface_collision = true
	shape.set_faces(faces)

	var col_shape := CollisionShape3D.new()
	col_shape.name = "RoadMeshCollider"
	col_shape.shape = shape
	_collision_body.add_child(col_shape)

func _build_valley_terrain(samples: Array[Dictionary], step: float, is_canyon: bool) -> void:
	var terr_mat: Material = _get_terrain_shader_material(is_canyon, course_layout == "classic")

	var lat_offsets: Array[float] = [
		road_half_width + 1.15,
		road_half_width + 5.2,
		road_half_width + 12.5,
		road_half_width + 24.0,
		48.0,
		78.0,
		118.0,
		168.0,
		222.0,
		280.0,
	]
	var base_heights: Array[float] = [-0.14, -0.22, 0.75, 2.6, 6.4, 12.0, 18.5, 25.0, 31.0, 38.0]
	var ridge_amps: Array[float] = [0.0, 0.35, 1.1, 2.2, 4.2, 6.8, 9.5, 12.5, 15.0, 18.0]
	var cols: int = lat_offsets.size()
	var rows: int = samples.size()

	var chunk_rows: int = maxi(10, int(round(CHUNK_LENGTH_M / step)))
	var terrain_group := Node3D.new()
	terrain_group.name = "ValleyTerrainChunks"
	_track_root.add_child(terrain_group)

	for side_sign in [-1, 1]:
		var grid_pts: PackedVector3Array = PackedVector3Array()
		var grid_cols: PackedColorArray = PackedColorArray()
		var grid_uvs: PackedVector2Array = PackedVector2Array()
		var grid_nrms: PackedVector3Array = PackedVector3Array()
		grid_pts.resize(rows * cols)
		grid_cols.resize(rows * cols)
		grid_uvs.resize(rows * cols)
		grid_nrms.resize(rows * cols)

		for r in range(rows):
			var smp: Dictionary = samples[r]
			var s_val: float = float(r) * step
			var right_v: Vector3 = smp["right"]
			var right_sign_x: float = -1.0 if right_v.x < 0.0 else 1.0
			var world_out := Vector3(right_sign_x * float(side_sign), 0.0, 0.0)
			var side_right: Vector3 = right_v * float(side_sign)

			for c in range(cols):
				var abs_lat: float = lat_offsets[c]
				var extrude_dir: Vector3 = side_right
				if c >= 2:
					var h_blend: float = clampf(float(c - 1) / 4.0, 0.0, 1.0)
					extrude_dir = side_right.lerp(world_out, h_blend).normalized()
				var p: Vector3 = smp["position"] + extrude_dir * abs_lat

				var fbm: float = (
					sin(p.x * 0.022 + p.z * 0.017) * 0.55
					+ sin(p.x * 0.049 - p.z * 0.043 + float(side_sign) * 1.4) * 0.28
					+ cos(p.x * 0.095 + p.z * 0.088) * 0.17
				)
				var hill_y: float = base_heights[c] + fbm * ridge_amps[c]
				if is_canyon and c >= 3:
					# Stepped red-rock terraces further from canyon track
					var terrace: float = roundf((hill_y) / 6.0) * 1.8
					hill_y = hill_y * 1.48 + terrace * 0.35

				if c >= 1:
					var clr: Dictionary = _get_road_clearance_xz(p.x, p.z)
					var hill_fade: float = smoothstep(2.5, 13.0, clr["edge_clearance"])
					p.y += hill_y * hill_fade
					if clr["edge_clearance"] < 2.2:
						p.y = minf(p.y, clr["road_y"] - 0.85)
				else:
					p.y += hill_y

				# Encode COLOR.r = shoulder mask (0 at curb edge -> 1 out in valley) for terrain_multisplat_pbr
				var shoulder_r: float = 0.0 if c == 0 else (0.38 if c == 1 else 1.0)
				var final_c := Color(shoulder_r, 1.0, 1.0, 1.0)
				var idx: int = r * cols + c
				grid_pts[idx] = p
				grid_cols[idx] = final_c
				grid_uvs[idx] = Vector2(abs_lat / 14.0, s_val / 14.0)
				grid_nrms[idx] = Vector3.ZERO

		# Precompute smooth vertex normals across the whole terrain grid so 100 m chunks have ZERO seams!
		for r in range(rows - 1):
			for c in range(cols - 1):
				var a: int = r * cols + c
				var b: int = a + 1
				var d: int = (r + 1) * cols + c
				var e: int = d + 1
				var i0a: int = a
				var i1a: int = d if side_sign == 1 else b
				var i2a: int = b if side_sign == 1 else d
				var n_a: Vector3 = (grid_pts[i2a] - grid_pts[i0a]).cross(grid_pts[i1a] - grid_pts[i0a])
				grid_nrms[i0a] += n_a
				grid_nrms[i1a] += n_a
				grid_nrms[i2a] += n_a

				var i0b: int = b
				var i1b: int = d if side_sign == 1 else e
				var i2b: int = e if side_sign == 1 else d
				var n_b: Vector3 = (grid_pts[i2b] - grid_pts[i0b]).cross(grid_pts[i1b] - grid_pts[i0b])
				grid_nrms[i0b] += n_b
				grid_nrms[i1b] += n_b
				grid_nrms[i2b] += n_b

		for idx_n in range(grid_nrms.size()):
			var nv: Vector3 = grid_nrms[idx_n]
			grid_nrms[idx_n] = nv.normalized() if nv.length_squared() > 0.000001 else Vector3.UP

		# Emit indexed ~100 m valley terrain chunks so Forward+ frustum culls behind/far terrain!
		var r_start: int = 0
		var c_idx: int = 0
		while r_start < rows - 1:
			var r_end: int = mini(rows - 1, r_start + chunk_rows)
			var st := SurfaceTool.new()
			st.begin(Mesh.PRIMITIVE_TRIANGLES)
			var local_rows: int = (r_end - r_start) + 1
			for lr in range(local_rows):
				var gr: int = r_start + lr
				for c in range(cols):
					var g_idx: int = gr * cols + c
					st.set_normal(grid_nrms[g_idx])
					st.set_color(grid_cols[g_idx])
					st.set_uv(grid_uvs[g_idx])
					st.add_vertex(grid_pts[g_idx])
			for lr in range(local_rows - 1):
				for c in range(cols - 1):
					var a: int = lr * cols + c
					var b: int = a + 1
					var d: int = (lr + 1) * cols + c
					var e: int = d + 1
					if side_sign == 1:
						st.add_index(a); st.add_index(d); st.add_index(b)
						st.add_index(b); st.add_index(d); st.add_index(e)
					else:
						st.add_index(a); st.add_index(b); st.add_index(d)
						st.add_index(b); st.add_index(e); st.add_index(d)

			var mesh_inst := MeshInstance3D.new()
			mesh_inst.name = "ValleyTerrain_%s_Chunk_%d" % ["R" if side_sign == 1 else "L", c_idx]
			mesh_inst.mesh = st.commit()
			mesh_inst.material_override = terr_mat
			mesh_inst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			mesh_inst.gi_mode = GeometryInstance3D.GI_MODE_STATIC
			terrain_group.add_child(mesh_inst)
			r_start = r_end
			c_idx += 1

func _st_tri_colored(
	st: SurfaceTool,
	pts: Array,
	cols: Array,
	uvs: Array,
	i0: int,
	i1: int,
	i2: int
) -> void:
	for idx in [i0, i1, i2]:
		st.set_color(cols[idx])
		st.set_uv(uvs[idx])
		st.add_vertex(pts[idx])

func _build_sculpted_peak_mesh(
	base_r: float,
	height: float,
	radial_segs: int,
	rings: int,
	seed_val: float,
	is_mesa: bool
) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	var ring_pts: Array = []
	var ring_cols: Array = []
	for r_idx in range(rings + 1):
		var t: float = float(r_idx) / float(rings)
		var y: float = t * height
		var base_profile: float
		if is_mesa:
			if t < 0.28:
				base_profile = lerpf(1.0, 0.72, t / 0.28)
			elif t < 0.56:
				base_profile = lerpf(0.72, 0.68, (t - 0.28) / 0.28)
			elif t < 0.74:
				base_profile = lerpf(0.68, 0.54, (t - 0.56) / 0.18)
			else:
				base_profile = lerpf(0.54, 0.48, (t - 0.74) / 0.26)
		else:
			base_profile = pow(maxf(0.0, 1.0 - t * 0.96), 0.82) * lerpf(1.06, 0.14, t)

		var row_v: Array[Vector3] = []
		var row_c: Array[Color] = []
		for k in range(radial_segs):
			var ang: float = (float(k) / float(radial_segs)) * TAU
			var twist: float = ang + (t * 0.55 if not is_mesa else sin(t * 9.0) * 0.10)
			var flute: float = (
				sin(twist * 3.0 + seed_val) * 0.18
				+ sin(twist * 5.0 - seed_val * 1.37) * 0.12
				+ cos(twist * 7.0 + t * 4.2 + seed_val * 0.6) * 0.08
			)
			var rad: float = maxf(1.2, base_r * base_profile * (1.0 + flute))
			var pt := Vector3(cos(ang) * rad, y, sin(ang) * rad)
			if is_mesa:
				pt.y += sin(ang * 4.0 + seed_val) * 0.65 * (1.0 - t * 0.4)
			else:
				pt.y += sin(ang * 2.0 + seed_val) * height * 0.06 * sin(t * PI)
			row_v.append(pt)
			# COLOR.r >= 1.0 disables road-shoulder gravel mix in terrain_multisplat_pbr
			var ao_tint: float = clampf(0.84 + flute * 0.45 + t * 0.12, 0.72, 1.0)
			row_c.append(Color(1.0, ao_tint, ao_tint, 1.0))
		ring_pts.append(row_v)
		ring_cols.append(row_c)

	for r_idx in range(rings):
		for k in range(radial_segs):
			var kn: int = (k + 1) % radial_segs
			var a: Vector3 = ring_pts[r_idx][k]
			var b: Vector3 = ring_pts[r_idx][kn]
			var c: Vector3 = ring_pts[r_idx + 1][k]
			var d: Vector3 = ring_pts[r_idx + 1][kn]
			var ca: Color = ring_cols[r_idx][k]
			var cb: Color = ring_cols[r_idx][kn]
			var cc: Color = ring_cols[r_idx + 1][k]
			var cd: Color = ring_cols[r_idx + 1][kn]

			st.set_color(ca)
			st.add_vertex(a)
			st.set_color(cb)
			st.add_vertex(b)
			st.set_color(cc)
			st.add_vertex(c)

			st.set_color(cb)
			st.add_vertex(b)
			st.set_color(cd)
			st.add_vertex(d)
			st.set_color(cc)
			st.add_vertex(c)

	# Cap peak / plateau cleanly facing +Y
	var top_center := Vector3(0.0, height + (0.2 if is_mesa else 2.2), 0.0)
	var top_col := Color(1.0, 1.0, 1.0, 1.0)
	var top_ring: Array = ring_pts[rings]
	for k in range(radial_segs):
		var kn: int = (k + 1) % radial_segs
		st.set_color(top_col)
		st.add_vertex(top_center)
		st.set_color(ring_cols[rings][k])
		st.add_vertex(top_ring[k])
		st.set_color(ring_cols[rings][kn])
		st.add_vertex(top_ring[kn])

	st.generate_normals()
	return st.commit()

func _build_alpine_mountains() -> void:
	var peak_mat: Material = _get_terrain_shader_material(false, true)

	var mountain_group := Node3D.new()
	mountain_group.name = "AlpineMountains"
	_track_root.add_child(mountain_group)

	var count := 16
	for i in range(count):
		var s: float = lerpf(40.0, track_length - 40.0, float(i) / float(count - 1))
		var smp: Dictionary = sample_at(s)
		for side in [-1, 1]:
			var dist: float = 128.0 + float((i * 29 + (11 if side > 0 else 3)) % 68)
			var pos: Vector3 = smp["position"] + smp["right"] * (float(side) * dist)
			if _get_road_clearance_xz(pos.x, pos.z)["edge_clearance"] < 34.0:
				continue
			pos.y -= 10.0
			var height: float = 58.0 + float((i * 17 + (7 if side > 0 else 0)) % 48)
			var radius: float = 38.0 + float((i * 13) % 24)
			var seed_v: float = float(i * 3 + (1 if side > 0 else 2)) * 1.37

			var peak := MeshInstance3D.new()
			peak.name = "AlpinePeak_%d_%s" % [i, "R" if side > 0 else "L"]
			peak.mesh = _build_sculpted_peak_mesh(radius, height, 14, 7, seed_v, false)
			peak.material_override = peak_mat
			peak.position = pos
			peak.rotation.y = seed_v
			peak.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			peak.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
			mountain_group.add_child(peak)

	# Far-horizon sculpted Blender alpine peaks framing the finish vista & start backdrop (zero shadow/GI overhead)
	var end_smp: Dictionary = sample_at(track_length + 10.0)
	var start_smp: Dictionary = sample_at(-10.0)
	var vista_anchors: Array[Dictionary] = [
		{"pos": end_smp["position"] + end_smp["tangent"] * 220.0 - end_smp["right"] * 120.0, "sc": Vector3(1.8, 1.6, 1.8), "yaw": 0.4},
		{"pos": end_smp["position"] + end_smp["tangent"] * 265.0 + end_smp["right"] * 10.0, "sc": Vector3(2.2, 2.0, 2.2), "yaw": 1.7},
		{"pos": end_smp["position"] + end_smp["tangent"] * 230.0 + end_smp["right"] * 145.0, "sc": Vector3(1.7, 1.5, 1.7), "yaw": 2.9},
		{"pos": start_smp["position"] - start_smp["tangent"] * 210.0 - start_smp["right"] * 130.0, "sc": Vector3(1.7, 1.4, 1.7), "yaw": 0.9},
		{"pos": start_smp["position"] - start_smp["tangent"] * 240.0 + start_smp["right"] * 120.0, "sc": Vector3(1.9, 1.6, 1.9), "yaw": 2.2},
	]
	for vi in range(vista_anchors.size()):
		var va: Dictionary = vista_anchors[vi]
		var hm: Node3D = _instantiate_glb_model("horizon_mountain")
		if hm == null:
			continue
		hm.name = "HorizonAlpineVista_%d" % vi
		var vpos: Vector3 = va["pos"] as Vector3
		vpos.y -= 8.0
		hm.position = vpos
		hm.rotation.y = float(va["yaw"])
		hm.scale = va["sc"] as Vector3
		_disable_distant_shadows_recursive(hm)
		mountain_group.add_child(hm)


func _disable_distant_shadows_recursive(node: Node) -> void:
	if node is GeometryInstance3D:
		var gi := node as GeometryInstance3D
		gi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		gi.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	for child in node.get_children():
		_disable_distant_shadows_recursive(child)


func _build_canyon_walls_and_mesas(samples: Array[Dictionary]) -> void:
	var mesa_mat: Material = _get_terrain_shader_material(true, false)

	var band_mat := StandardMaterial3D.new()
	band_mat.albedo_color = Color("#F4A261")
	band_mat.roughness = 0.84

	var canyon_group := Node3D.new()
	canyon_group.name = "RedRockCanyon"
	_track_root.add_child(canyon_group)

	# Sculpted Multi-Tier Sandstone Mesas flanking Switchback GP
	var mesa_count := 18
	for i in range(mesa_count):
		var s: float = lerpf(85.0, track_length - 85.0, float(i) / float(mesa_count - 1))
		var smp: Dictionary = sample_at(s)
		var side: int = -1 if i % 2 == 0 else 1
		var lat: float = road_half_width + 42.0 + float((i * 19) % 36)
		var pos: Vector3 = smp["position"] + smp["right"] * (float(side) * lat)
		if _get_road_clearance_xz(pos.x, pos.z)["edge_clearance"] < 26.0:
			continue
		var h: float = 30.0 + float((i * 11) % 28)
		var r_bot: float = 19.0 + float((i * 7) % 13)
		var seed_v: float = float(i) * 1.91 + float(side)

		var mesa := MeshInstance3D.new()
		mesa.name = "SandstoneMesa_%d" % i
		mesa.mesh = _build_sculpted_peak_mesh(r_bot, h, 14, 7, seed_v, true)
		mesa.material_override = mesa_mat
		mesa.position = pos - Vector3(0.0, 2.5, 0.0)
		mesa.rotation.y = float(i) * 0.7
		mesa.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mesa.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
		canyon_group.add_child(mesa)

	# Instanced barrier_curb.glb apex walls along sharp GP curves
	var curb_parts: Array[Dictionary] = _get_glb_parts("barrier_curb")
	var barrier_xforms: Array[Transform3D] = []
	for i in range(40, samples.size() - 40, 4):
		var s_val: float = float(i) * 2.0 - 28.0
		var ddx: float = get_curvature_at(s_val)
		if absf(ddx) < 0.0022:
			continue
		var outer_side: float = 1.0 if ddx > 0.0 else -1.0
		var smp: Dictionary = samples[i]
		var b_pos: Vector3 = smp["position"] + smp["right"] * (outer_side * (road_half_width + 1.85))
		if _get_road_clearance_xz(b_pos.x, b_pos.z)["edge_clearance"] < 1.3:
			continue
		var basis := Basis(-smp["right"], smp["up"], smp["tangent"]).orthonormalized()
		if outer_side < 0.0:
			basis = basis.rotated(smp["up"], PI)
		barrier_xforms.append(Transform3D(basis.scaled(Vector3(1.2, 1.1, 1.35)), b_pos))

	if not barrier_xforms.is_empty():
		if not curb_parts.is_empty():
			for part in curb_parts:
				var mm := MultiMesh.new()
				mm.transform_format = MultiMesh.TRANSFORM_3D
				mm.mesh = part["mesh"]
				mm.instance_count = barrier_xforms.size()
				var sub_xf: Transform3D = part["xform"]
				for idx in range(barrier_xforms.size()):
					mm.set_instance_transform(idx, barrier_xforms[idx] * sub_xf)
				var mmi := MultiMeshInstance3D.new()
				mmi.name = "ApexBarrierCurbs"
				mmi.multimesh = mm
				mmi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
				canyon_group.add_child(mmi)
		else:
			var box_m := BoxMesh.new()
			box_m.size = Vector3(0.65, 1.1, 3.6)
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.mesh = box_m
			mm.instance_count = barrier_xforms.size()
			for idx in range(barrier_xforms.size()):
				mm.set_instance_transform(idx, barrier_xforms[idx])
			var mmi := MultiMeshInstance3D.new()
			mmi.multimesh = mm
			mmi.material_override = band_mat
			canyon_group.add_child(mmi)

func _build_coaster_viaduct_and_clouds(samples: Array[Dictionary]) -> void:
	var deck_mat := StandardMaterial3D.new()
	deck_mat.albedo_color = Color("#E2E8F0")
	deck_mat.metallic = 0.25
	deck_mat.roughness = 0.35

	var beam_mat := StandardMaterial3D.new()
	beam_mat.albedo_color = Color("#38BDF8")
	beam_mat.emission_enabled = true
	beam_mat.emission = Color("#0EA5E9")
	beam_mat.emission_energy_multiplier = 0.45
	beam_mat.roughness = 0.25

	var pylon_mat := StandardMaterial3D.new()
	pylon_mat.albedo_color = Color("#94A3B8")
	pylon_mat.metallic = 0.35
	pylon_mat.roughness = 0.42

	var viaduct_group := Node3D.new()
	viaduct_group.name = "SkyCoasterViaduct"
	_track_root.add_child(viaduct_group)

	# Side deck beams & sleek guard rails chunked into ~100 m segments along the elevated track
	var chunk_segs: int = 50
	var total_segs: int = samples.size() - 1
	var lat_edge := road_half_width + 1.45
	var c_start: int = 0
	var c_idx: int = 0
	while c_start < total_segs:
		var c_end: int = mini(total_segs, c_start + chunk_segs)
		var st_deck := SurfaceTool.new()
		st_deck.begin(Mesh.PRIMITIVE_TRIANGLES)
		for i in range(c_start, c_end):
			var s0: Dictionary = samples[i]
			var s1: Dictionary = samples[i + 1]
			var p0_l: Vector3 = s0["position"] - s0["right"] * lat_edge - s0["up"] * 0.6
			var p0_r: Vector3 = s0["position"] + s0["right"] * lat_edge - s0["up"] * 0.6
			var p1_l: Vector3 = s1["position"] - s1["right"] * lat_edge - s1["up"] * 0.6
			var p1_r: Vector3 = s1["position"] + s1["right"] * lat_edge - s1["up"] * 0.6
			st_deck.add_vertex(p0_l)
			st_deck.add_vertex(p0_r)
			st_deck.add_vertex(p1_r)
			st_deck.add_vertex(p0_l)
			st_deck.add_vertex(p1_r)
			st_deck.add_vertex(p1_l)
		st_deck.generate_normals()
		var belly := MeshInstance3D.new()
		belly.name = "ViaductBelly_Chunk_%d" % c_idx
		belly.mesh = st_deck.commit()
		belly.material_override = deck_mat
		belly.gi_mode = GeometryInstance3D.GI_MODE_STATIC
		belly.visibility_range_end = 480.0
		viaduct_group.add_child(belly)
		c_start = c_end
		c_idx += 1

	# Viaduct support pylons every 36m
	var pylon_mesh := CylinderMesh.new()
	pylon_mesh.top_radius = 1.15
	pylon_mesh.bottom_radius = 1.65
	pylon_mesh.height = 68.0
	pylon_mesh.radial_segments = 10

	var pylon_xforms: Array[Transform3D] = []
	for i in range(6, samples.size() - 6, 18):
		var smp: Dictionary = samples[i]
		for side in [-1, 1]:
			var p: Vector3 = smp["position"] + smp["right"] * (float(side) * (road_half_width - 1.2))
			p.y -= 34.6
			pylon_xforms.append(Transform3D(Basis.IDENTITY, p))
	if not pylon_xforms.is_empty():
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = pylon_mesh
		mm.instance_count = pylon_xforms.size()
		for idx in range(pylon_xforms.size()):
			mm.set_instance_transform(idx, pylon_xforms[idx])
		var mmi := MultiMeshInstance3D.new()
		mmi.name = "ViaductPylons"
		mmi.multimesh = mm
		mmi.material_override = pylon_mat
		mmi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
		viaduct_group.add_child(mmi)

	# Neon side guide rails
	var rail_mesh := BoxMesh.new()
	rail_mesh.size = Vector3(0.32, 0.55, 2.2)
	var rail_xforms: Array[Transform3D] = []
	for i in range(0, samples.size() - 1):
		var smp: Dictionary = samples[i]
		var basis := Basis(-smp["right"], smp["up"], smp["tangent"]).orthonormalized()
		for side in [-1, 1]:
			var rp: Vector3 = smp["position"] + smp["right"] * (float(side) * (road_half_width + 1.35)) + smp["up"] * 0.45
			rail_xforms.append(Transform3D(basis, rp))
	if not rail_xforms.is_empty():
		var mm_r := MultiMesh.new()
		mm_r.transform_format = MultiMesh.TRANSFORM_3D
		mm_r.mesh = rail_mesh
		mm_r.instance_count = rail_xforms.size()
		for idx in range(rail_xforms.size()):
			mm_r.set_instance_transform(idx, rail_xforms[idx])
		var mmi_r := MultiMeshInstance3D.new()
		mmi_r.name = "CoasterSideRails"
		mmi_r.multimesh = mm_r
		mmi_r.material_override = beam_mat
		viaduct_group.add_child(mmi_r)

	# Billowing Floating Cloud Islands below & beside the Sky Coaster (atmosphere-synced, zero washout!)
	_coaster_cloud_mat = StandardMaterial3D.new()
	_coaster_cloud_mat.albedo_color = Color("#FFFDF8")
	_coaster_cloud_mat.emission_enabled = true
	_coaster_cloud_mat.emission = Color("#EAF6FF")
	_coaster_cloud_mat.emission_energy_multiplier = 0.14
	_coaster_cloud_mat.roughness = 0.94

	var puff_mesh := SphereMesh.new()
	puff_mesh.radius = 1.0
	puff_mesh.height = 2.0
	puff_mesh.radial_segments = 12
	puff_mesh.rings = 8

	var cloud_count := 28
	for i in range(cloud_count):
		var s_val: float = lerpf(20.0, track_length - 20.0, float(i) / float(cloud_count - 1))
		var smp: Dictionary = sample_at(s_val)
		var side: float = -1.0 if i % 2 == 0 else 1.0
		var lat: float = 24.0 + float((i * 19) % 58)
		var pos: Vector3 = smp["position"] + smp["right"] * (side * lat)
		pos.y -= 10.0 + float((i * 7) % 14)

		var island := Node3D.new()
		island.position = pos
		var glb_cloud: Node3D = _instantiate_glb_model("pixar_cloud", {"Mat_Cloud": _coaster_cloud_mat})
		if glb_cloud != null:
			var sc_c: float = 0.95 + float((i * 13) % 8) * 0.14
			glb_cloud.scale = Vector3(sc_c, sc_c * 0.85, sc_c)
			glb_cloud.rotation.y = float(i) * 0.9
			_disable_distant_shadows_recursive(glb_cloud)
			island.add_child(glb_cloud)
		else:
			var puffs := [
				[Vector3(0, 0, 0), Vector3(11, 5.5, 9)],
				[Vector3(-7, -0.6, 2), Vector3(7.5, 4.2, 6.5)],
				[Vector3(7.5, -0.4, -1.5), Vector3(8.0, 4.4, 7.0)],
				[Vector3(1.5, 2.2, 1.0), Vector3(6.5, 4.0, 5.5)],
			]
			for pf in puffs:
				var m := MeshInstance3D.new()
				m.mesh = puff_mesh
				m.material_override = _coaster_cloud_mat
				m.position = pf[0]
				m.scale = pf[1]
				m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
				m.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
				island.add_child(m)
		viaduct_group.add_child(island)
		_cloud_islands.append({"node": island, "base_y": pos.y, "phase": float(i) * 0.75})

# ---------------------------------------------------------------------------
# Start Gantry, F1 Grid & Finish Citadel
# ---------------------------------------------------------------------------

func _build_start_gantry(s: float) -> void:
	var smp: Dictionary = sample_at(s)
	var gantry := Node3D.new()
	gantry.name = "StartGantry"
	_orient_to_track(gantry, smp)
	_track_root.add_child(gantry)

	var span: float = road_half_width + 1.5
	var red_mat := StandardMaterial3D.new()
	red_mat.albedo_color = Color("#E53935")
	red_mat.roughness = 0.28
	var white_mat := StandardMaterial3D.new()
	white_mat.albedo_color = Color("#FFFFFF")
	white_mat.roughness = 0.28
	var gold_mat := StandardMaterial3D.new()
	gold_mat.albedo_color = Color("#FFD54F")
	gold_mat.roughness = 0.24
	gold_mat.metallic = 0.45
	var dark_mat := StandardMaterial3D.new()
	dark_mat.albedo_color = Color("#263238")
	dark_mat.roughness = 0.36
	dark_mat.metallic = 0.35

	for side in [-1, 1]:
		var px: float = float(side) * span
		var pillar_node := _create_arch_pillar_node(11.0, 1.45, red_mat, white_mat, gold_mat)
		pillar_node.position = Vector3(px, 0.0, 0.0)
		gantry.add_child(pillar_node)

		var cap := MeshInstance3D.new()
		var sph := SphereMesh.new()
		sph.radius = 0.95
		sph.height = 1.9
		cap.mesh = sph
		cap.material_override = gold_mat
		cap.position = Vector3(px, 11.8, 0.0)
		gantry.add_child(cap)

	var banner_mat := StandardMaterial3D.new()
	banner_mat.albedo_texture = _checker_tex
	banner_mat.uv1_scale = Vector3(6.0, 1.5, 1.0)
	banner_mat.roughness = 0.35

	var banner := MeshInstance3D.new()
	var b_box := BoxMesh.new()
	b_box.size = Vector3(span * 2.0 + 1.6, 2.2, 0.9)
	banner.mesh = b_box
	banner.material_override = banner_mat
	banner.position = Vector3(0.0, 11.2, 0.0)
	banner.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	gantry.add_child(banner)

	# Hanging 3-Lamp Traffic Light Pod
	var pod := Node3D.new()
	pod.name = "TrafficLightPod"
	pod.position = Vector3(0.0, 8.75, 0.0)
	gantry.add_child(pod)

	var strut := MeshInstance3D.new()
	var strut_m := CylinderMesh.new()
	strut_m.top_radius = 0.14
	strut_m.bottom_radius = 0.14
	strut_m.height = 1.5
	strut.mesh = strut_m
	strut.material_override = dark_mat
	strut.position = Vector3(0.0, 1.1, 0.0)
	pod.add_child(strut)

	var housing := MeshInstance3D.new()
	var h_box := BoxMesh.new()
	h_box.size = Vector3(4.4, 1.45, 0.85)
	housing.mesh = h_box
	housing.material_override = dark_mat
	pod.add_child(housing)

	var trim := MeshInstance3D.new()
	var t_box := BoxMesh.new()
	t_box.size = Vector3(4.65, 0.22, 0.96)
	trim.mesh = t_box
	trim.material_override = gold_mat
	trim.position = Vector3(0.0, 0.72, 0.0)
	pod.add_child(trim)

	var lamp_specs := [
		{"key": "red", "x": -1.3, "col": Color("#FF5252"), "em": Color("#FF1744")},
		{"key": "amber", "x": 0.0, "col": Color("#FFD740"), "em": Color("#FFAB00")},
		{"key": "green", "x": 1.3, "col": Color("#69F0AE"), "em": Color("#00E676")},
	]
	var bulb_mesh := SphereMesh.new()
	bulb_mesh.radius = 0.42
	bulb_mesh.height = 0.84
	for ls in lamp_specs:
		var l_mat := StandardMaterial3D.new()
		l_mat.albedo_color = ls["col"]
		l_mat.emission_enabled = true
		l_mat.emission = ls["em"]
		l_mat.emission_energy_multiplier = 0.08
		l_mat.roughness = 0.15
		_gantry_lights[ls["key"]] = l_mat

		for z_side in [-1, 1]:
			var bulb := MeshInstance3D.new()
			bulb.mesh = bulb_mesh
			bulb.material_override = l_mat
			bulb.position = Vector3(float(ls["x"]), 0.0, float(z_side) * 0.36)
			bulb.scale = Vector3(1.0, 1.0, 0.65)
			pod.add_child(bulb)

	# Checkered Start Line Strip
	var strip := MeshInstance3D.new()
	var strip_m := PlaneMesh.new()
	strip_m.size = Vector2(road_half_width * 1.92, 2.0)
	strip.mesh = strip_m
	strip.material_override = banner_mat
	strip.position = Vector3(0.0, 0.08, 0.0)
	gantry.add_child(strip)

	# Major Three's Commentary Booth on right sideline
	var booth := _create_commentary_booth()
	booth.position = Vector3(road_half_width + 5.2, 0.0, -2.5)
	booth.rotation.y = -0.55
	gantry.add_child(booth)

func _create_arch_pillar_node(
	target_h: float,
	target_diam: float,
	primary_mat: Material,
	accent_mat: Material,
	glow_mat: Material
) -> Node3D:
	var overrides := {
		"Mat_Primary": primary_mat,
		"Mat_Pillar": primary_mat,
		"Mat_Body": primary_mat,
		"Mat_Stone": accent_mat,
		"Mat_Accent": accent_mat,
		"Mat_Trim": accent_mat,
		"Mat_Gold": glow_mat,
		"Mat_Ring": glow_mat,
		"Mat_Glow": glow_mat,
	}
	var glb := _instantiate_glb_model("arch_pillar", overrides)
	if glb != null:
		var bb: AABB = _compute_node_aabb(glb)
		if bb.size.y > 0.1:
			var sx: float = target_diam / maxf(0.25, bb.size.x)
			var sy: float = target_h / maxf(0.5, bb.size.y)
			var sz: float = target_diam / maxf(0.25, bb.size.z)
			var holder := Node3D.new()
			glb.scale = Vector3(sx, sy, sz)
			var center := bb.get_center()
			glb.position = Vector3(-center.x * sx, -bb.position.y * sy, -center.z * sz)
			holder.add_child(glb)
			return holder
		glb.queue_free()

	var fallback := Node3D.new()
	var cyl := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = target_diam * 0.45
	cm.bottom_radius = target_diam * 0.55
	cm.height = target_h
	cyl.mesh = cm
	cyl.material_override = primary_mat
	cyl.position = Vector3(0.0, target_h * 0.5, 0.0)
	cyl.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	fallback.add_child(cyl)
	return fallback

func _create_commentary_booth() -> Node3D:
	var booth := Node3D.new()
	var wood_red := StandardMaterial3D.new()
	wood_red.albedo_color = Color("#D32F2F")
	wood_red.roughness = 0.55
	var wood_yellow := StandardMaterial3D.new()
	wood_yellow.albedo_color = Color("#FDD835")
	wood_yellow.roughness = 0.45
	var desk_mat := StandardMaterial3D.new()
	desk_mat.albedo_color = Color("#8D6E63")
	desk_mat.roughness = 0.65

	var deck := MeshInstance3D.new()
	var deck_m := BoxMesh.new()
	deck_m.size = Vector3(5.6, 0.8, 4.4)
	deck.mesh = deck_m
	deck.material_override = desk_mat
	deck.position = Vector3(0.0, 0.4, 0.0)
	booth.add_child(deck)

	var front_wall := MeshInstance3D.new()
	var fw_m := BoxMesh.new()
	fw_m.size = Vector3(5.2, 2.2, 0.35)
	front_wall.mesh = fw_m
	front_wall.material_override = wood_red
	front_wall.position = Vector3(0.0, 1.9, -1.9)
	booth.add_child(front_wall)

	for px in [-2.3, 2.3]:
		for pz in [-1.8, 1.8]:
			var post := MeshInstance3D.new()
			var pm := CylinderMesh.new()
			pm.top_radius = 0.18
			pm.bottom_radius = 0.18
			pm.height = 4.4
			post.mesh = pm
			post.material_override = wood_yellow
			post.position = Vector3(px, 3.0, pz)
			booth.add_child(post)

	var roof_l := MeshInstance3D.new()
	var rm := BoxMesh.new()
	rm.size = Vector3(3.2, 0.28, 4.8)
	roof_l.mesh = rm
	roof_l.material_override = wood_red
	roof_l.position = Vector3(-1.3, 5.5, 0.0)
	roof_l.rotation.z = 0.35
	booth.add_child(roof_l)

	var roof_r := MeshInstance3D.new()
	roof_r.mesh = rm
	roof_r.material_override = wood_yellow
	roof_r.position = Vector3(1.3, 5.5, 0.0)
	roof_r.rotation.z = -0.35
	booth.add_child(roof_r)

	var three_lbl := Label3D.new()
	three_lbl.text = "3"
	three_lbl.font_size = 180
	three_lbl.modulate = Color("#FDD835")
	three_lbl.outline_size = 24
	three_lbl.outline_modulate = Color("#7F1D1D")
	three_lbl.position = Vector3(0.0, 2.0, -2.15)
	three_lbl.rotation.y = PI
	booth.add_child(three_lbl)

	return booth

func _build_f1_start_grid() -> void:
	var grid_mat := StandardMaterial3D.new()
	grid_mat.albedo_color = Color(1.0, 1.0, 1.0, 0.94)
	grid_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	grid_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	grid_mat.roughness = 0.4

	var front_bar_m := PlaneMesh.new()
	front_bar_m.size = Vector2(3.2, 0.28)
	var side_bar_m := PlaneMesh.new()
	side_bar_m.size = Vector2(0.28, 2.2)

	for slot in range(10):
		var slot_data: Dictionary = get_f1_grid_slot(slot)
		var grid_s: float = slot_data["s"]
		var lane_x: float = slot_data["lane_x"]
		var g_smp: Dictionary = sample_at(grid_s)

		var box_group := Node3D.new()
		_orient_to_track(box_group, g_smp)
		box_group.position += g_smp["right"] * lane_x + g_smp["up"] * 0.045
		_track_root.add_child(box_group)

		var f_bar := MeshInstance3D.new()
		f_bar.mesh = front_bar_m
		f_bar.material_override = grid_mat
		f_bar.position = Vector3(0.0, 0.0, 1.45)
		box_group.add_child(f_bar)

		for side in [-1, 1]:
			var s_bar := MeshInstance3D.new()
			s_bar.mesh = side_bar_m
			s_bar.material_override = grid_mat
			s_bar.position = Vector3(float(side) * 1.46, 0.0, 0.49)
			box_group.add_child(s_bar)

		var lbl := Label3D.new()
		lbl.text = "P%d" % (slot + 1)
		lbl.font_size = 150
		lbl.pixel_size = 0.011
		lbl.modulate = Color("#FFD54F") if slot == 0 else Color("#FFFFFF")
		lbl.outline_size = 18
		lbl.outline_modulate = Color("#0F172A")
		lbl.position = Vector3(0.0, 0.015, 0.12)
		lbl.rotation_degrees = Vector3(-90.0, 180.0, 0.0)
		box_group.add_child(lbl)

func _build_finish_area(s: float) -> void:
	var smp: Dictionary = sample_at(s)
	var finish_group := Node3D.new()
	finish_group.name = "FinishCitadel"
	_orient_to_track(finish_group, smp)
	_track_root.add_child(finish_group)

	var span: float = road_half_width + 1.8
	var checker_mat := StandardMaterial3D.new()
	checker_mat.albedo_texture = _checker_tex
	checker_mat.uv1_scale = Vector3(8.0, 2.0, 1.0)
	checker_mat.roughness = 0.35

	var gold_mat := StandardMaterial3D.new()
	gold_mat.albedo_color = Color("#FFD54F")
	gold_mat.emission_enabled = true
	gold_mat.emission = Color("#FFA000")
	gold_mat.emission_energy_multiplier = 0.35
	gold_mat.roughness = 0.22
	gold_mat.metallic = 0.65

	var red_mat := StandardMaterial3D.new()
	red_mat.albedo_color = Color("#E53935")
	red_mat.roughness = 0.3

	for side in [-1, 1]:
		var p_node := _create_arch_pillar_node(11.5, 1.9, checker_mat, gold_mat, gold_mat)
		p_node.position = Vector3(float(side) * span, 0.0, 0.0)
		finish_group.add_child(p_node)

		var star := MeshInstance3D.new()
		var st_m := SphereMesh.new()
		st_m.radius = 1.25
		st_m.height = 2.5
		st_m.radial_segments = 6
		st_m.rings = 3
		star.mesh = st_m
		star.material_override = gold_mat
		star.position = Vector3(float(side) * span, 12.2, 0.0)
		finish_group.add_child(star)

	var arch_beam := MeshInstance3D.new()
	var ab_m := BoxMesh.new()
	ab_m.size = Vector3(span * 2.0 + 2.2, 2.8, 1.2)
	arch_beam.mesh = ab_m
	arch_beam.material_override = checker_mat
	arch_beam.position = Vector3(0.0, 10.8, 0.0)
	arch_beam.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	finish_group.add_child(arch_beam)

	var crown := MeshInstance3D.new()
	var cr_m := BoxMesh.new()
	cr_m.size = Vector3(span * 2.0 + 2.6, 0.45, 1.35)
	crown.mesh = cr_m
	crown.material_override = gold_mat
	crown.position = Vector3(0.0, 12.35, 0.0)
	finish_group.add_child(crown)

	var strip := MeshInstance3D.new()
	var st_p := PlaneMesh.new()
	st_p.size = Vector2(road_half_width * 1.95, 3.4)
	strip.mesh = st_p
	strip.material_override = checker_mat
	strip.position = Vector3(0.0, 0.05, 0.0)
	finish_group.add_child(strip)

	# Stadium floodlight towers framing final 62m
	var pole_mat := StandardMaterial3D.new()
	pole_mat.albedo_color = Color("#CFD8DC")
	pole_mat.metallic = 0.6
	pole_mat.roughness = 0.32
	var lamp_mat := StandardMaterial3D.new()
	lamp_mat.albedo_color = Color("#FFFDE7")
	lamp_mat.emission_enabled = true
	lamp_mat.emission = Color("#FFF59D")
	lamp_mat.emission_energy_multiplier = 2.0

	for ts in [s - 62.0, s - 22.0]:
		var t_smp: Dictionary = sample_at(ts)
		for side in [-1, 1]:
			var tower := Node3D.new()
			tower.position = t_smp["position"] + t_smp["right"] * (float(side) * (road_half_width + 10.5))
			tower.rotation.y = atan2(t_smp["tangent"].x, t_smp["tangent"].z) + (-0.45 if side == 1 else 0.45)
			_track_root.add_child(tower)

			var mast := MeshInstance3D.new()
			var mast_m := CylinderMesh.new()
			mast_m.top_radius = 0.32
			mast_m.bottom_radius = 0.52
			mast_m.height = 16.5
			mast.mesh = mast_m
			mast.material_override = pole_mat
			mast.position = Vector3(0.0, 8.25, 0.0)
			tower.add_child(mast)

			var bank := MeshInstance3D.new()
			var bk_m := BoxMesh.new()
			bk_m.size = Vector3(4.6, 2.2, 0.75)
			bank.mesh = bk_m
			bank.material_override = lamp_mat
			bank.position = Vector3(0.0, 16.4, 0.0)
			bank.rotation.x = 0.28
			tower.add_child(bank)

	# Golden Trophy Cup on Podium Pedestal past the Finish Line
	var pod_smp: Dictionary = sample_at(s + 22.0)
	var podium_base := Node3D.new()
	_orient_to_track(podium_base, pod_smp)
	_track_root.add_child(podium_base)

	var ped := MeshInstance3D.new()
	var ped_m := CylinderMesh.new()
	ped_m.top_radius = 2.6
	ped_m.bottom_radius = 3.1
	ped_m.height = 1.8
	ped.mesh = ped_m
	ped.material_override = red_mat
	ped.position = Vector3(0.0, 0.9, 0.0)
	podium_base.add_child(ped)

	var trophy_gold := StandardMaterial3D.new()
	trophy_gold.albedo_color = Color("#FFE082")
	trophy_gold.emission_enabled = true
	trophy_gold.emission = Color("#FFC107")
	trophy_gold.emission_energy_multiplier = 1.82
	trophy_gold.roughness = 0.16
	trophy_gold.metallic = 0.72

	var trophy_crown := StandardMaterial3D.new()
	trophy_crown.albedo_color = Color("#FFF8E1")
	trophy_crown.emission_enabled = true
	trophy_crown.emission = Color("#FFD54F")
	trophy_crown.emission_energy_multiplier = 2.05

	var trophy_stone := StandardMaterial3D.new()
	trophy_stone.albedo_color = Color("#ECEFF1")
	trophy_stone.roughness = 0.32

	_finish_trophy = Node3D.new()
	_finish_trophy.name = "FinishTrophy"
	_finish_trophy.position = Vector3(0.0, 2.05, 0.0)
	podium_base.add_child(_finish_trophy)

	var cup_glb := _instantiate_glb_model("trophy_cup", {
		"Mat_Gold": trophy_gold,
		"Mat_Trophy": trophy_gold,
		"Mat_Metal": trophy_gold,
		"Mat_Stone": trophy_stone,
		"Mat_Crown": trophy_crown,
		"Mat_Star": trophy_crown,
		"Mat_Gem": trophy_crown,
	})
	if cup_glb != null:
		var bb: AABB = _compute_node_aabb(cup_glb)
		if bb.size.y > 0.1:
			var sc: float = 4.2 / maxf(0.4, bb.size.y)
			cup_glb.scale = Vector3.ONE * sc
			var center := bb.get_center()
			cup_glb.position = Vector3(-center.x * sc, -bb.position.y * sc, -center.z * sc)
		_finish_trophy.add_child(cup_glb)
	else:
		var bowl := MeshInstance3D.new()
		var bm := CylinderMesh.new()
		bm.top_radius = 1.45
		bm.bottom_radius = 0.65
		bm.height = 2.4
		bowl.mesh = bm
		bowl.material_override = trophy_gold
		bowl.position = Vector3(0.0, 1.5, 0.0)
		_finish_trophy.add_child(bowl)

# ---------------------------------------------------------------------------
# Scenic Props: Forests, Grass, River, Windmills, Chevrons, Cones
# ---------------------------------------------------------------------------

func _build_scenic_props() -> void:
	var river_s: float = track_length * 0.3

	if course_layout != "coaster":
		_build_instanced_trees(river_s)
		_build_swaying_grass(river_s)
	if course_layout == "classic":
		_build_river_and_boardwalk_bridge(river_s)
	elif course_layout == "grand-prix":
		_build_corner_chevrons(river_s)

	# Windmills along classic & grand-prix
	if course_layout != "coaster":
		var mill_specs := [
			{"frac": 0.20, "side": -1, "tower": "#FFF8E7", "accent": "#FF6B6B"},
			{"frac": 0.45, "side": 1, "tower": "#E8F7FF", "accent": "#29B6F6"},
			{"frac": 0.70, "side": -1, "tower": "#FFF3E0", "accent": "#AB47BC"},
			{"frac": 0.88, "side": 1, "tower": "#F3FCEB", "accent": "#FFA726"},
		]
		for wp in mill_specs:
			var s_val: float = track_length * float(wp["frac"])
			var smp: Dictionary = sample_at(s_val)
			var lat: float = road_half_width + 18.0
			var pos: Vector3 = smp["position"] + smp["right"] * (float(wp["side"]) * lat)
			if _get_road_clearance_xz(pos.x, pos.z)["edge_clearance"] < 9.0:
				continue
			pos.y += 1.25
			var mill := _create_windmill(wp["tower"], wp["accent"])
			mill.position = pos
			mill.rotation.y = -0.52 if int(wp["side"]) == 1 else 0.52
			_apply_visibility_range(mill, 380.0, 28.0, false)
			_track_root.add_child(mill)

	_build_alive_hero_props(river_s)

func _build_alive_hero_props(river_s: float) -> void:
	var hero_group := Node3D.new()
	hero_group.name = "AliveHeroProps"
	_track_root.add_child(hero_group)

	# 1. Floating Pixar Hot Air Balloons drifting high across all courses
	var balloon_specs := [
		{"frac": 0.16, "side": 1, "lat": 42.0, "alt": 22.0, "scale": 2.4},
		{"frac": 0.38, "side": -1, "lat": 48.0, "alt": 26.0, "scale": 2.8},
		{"frac": 0.62, "side": 1, "lat": 38.0, "alt": 19.0, "scale": 2.2},
		{"frac": 0.82, "side": -1, "lat": 52.0, "alt": 25.0, "scale": 2.6},
	]
	for idx in range(balloon_specs.size()):
		var bs: Dictionary = balloon_specs[idx]
		var smp: Dictionary = sample_at(track_length * float(bs["frac"]))
		var b_node := _instantiate_glb_model("hot_air_balloon")
		if b_node == null:
			continue
		var pos: Vector3 = smp["position"] + smp["right"] * (float(bs["side"]) * (road_half_width + float(bs["lat"])))
		pos.y += float(bs["alt"])
		var sc: float = float(bs["scale"])
		b_node.position = pos
		b_node.scale = Vector3.ONE * sc
		b_node.rotation.y = float(idx) * 1.4
		hero_group.add_child(b_node)
		_anim_balloons.append({
			"node": b_node,
			"base_pos": pos,
			"phase": float(idx) * 1.73,
		})

	# 2. Towering Rainbow Arch soaring across the scenic vista (classic & coaster)
	if course_layout != "grand-prix":
		var arch_fracs := [0.24]
		if course_layout == "coaster":
			arch_fracs.append(0.68)
		for af_idx in range(arch_fracs.size()):
			var s_arch: float = clampf(track_length * float(arch_fracs[af_idx]), 35.0, track_length - 35.0)
			if course_layout == "classic" and absf(s_arch - river_s) < 16.0:
				s_arch += 18.0
			var smp: Dictionary = sample_at(s_arch)
			var arch := _instantiate_glb_model("rainbow_arch_prop")
			if arch != null:
				# Inner clear half-span in GLB is ~5.8m; scale cleanly beyond guardrails
				var span_scale: float = maxf(2.05, (road_half_width + 3.2) / 5.6)
				arch.scale = Vector3(span_scale, span_scale * 0.92, span_scale)
				_orient_to_track(arch, smp)
				arch.position = smp["position"] - Vector3(0.0, 0.35, 0.0)
				hero_group.add_child(arch)

	if course_layout == "coaster":
		return

	# 3. Cheering Stadium Grandstands along key spectator zones
	var stand_specs := [
		{"frac": 0.055, "side": -1, "lat": road_half_width + 9.2, "scale": 2.4},
		{"frac": 0.48, "side": 1, "lat": road_half_width + 9.6, "scale": 2.6},
		{"frac": 0.87, "side": -1, "lat": road_half_width + 9.4, "scale": 2.5},
	]
	for g_idx in range(stand_specs.size()):
		var gs: Dictionary = stand_specs[g_idx]
		var s_val: float = track_length * float(gs["frac"])
		if course_layout == "classic" and absf(s_val - river_s) < 14.0:
			continue
		var smp: Dictionary = sample_at(s_val)
		var g_pos: Vector3 = smp["position"] + smp["right"] * (float(gs["side"]) * float(gs["lat"]))
		if _get_road_clearance_xz(g_pos.x, g_pos.z)["edge_clearance"] < 5.5:
			continue
		var stand := _instantiate_glb_model("grandstand_crowd")
		if stand == null:
			continue
		var sc: float = float(gs["scale"])
		var s_pos := g_pos - Vector3(0.0, 0.15, 0.0)
		var road_target := Vector3(smp["position"].x, s_pos.y, smp["position"].z)
		if s_pos.distance_squared_to(road_target) > 0.25:
			stand.look_at_from_position(s_pos, road_target, Vector3.UP)
			stand.rotate_y(PI)
		else:
			stand.position = s_pos
		stand.scale = Vector3.ONE * sc
		_apply_visibility_range(stand, 340.0, 26.0, false)
		hero_group.add_child(stand)
		_anim_grandstands.append({
			"node": stand,
			"base_sy": sc,
			"phase": float(g_idx) * 1.9,
		})

	# 4. Cliffside Cascading Waterfalls + Shimmering Foam & Mist Plumes
	var wf_specs: Array = []
	if course_layout == "classic":
		wf_specs = [
			{"s": river_s - 6.0, "side": 1, "lat": road_half_width + 19.5, "scale": 2.3},
			{"s": track_length * 0.74, "side": -1, "lat": road_half_width + 21.0, "scale": 2.5},
		]
	else:
		wf_specs = [
			{"s": track_length * 0.56, "side": 1, "lat": road_half_width + 23.0, "scale": 2.4},
		]

	for w_idx in range(wf_specs.size()):
		var ws: Dictionary = wf_specs[w_idx]
		var smp: Dictionary = sample_at(float(ws["s"]))
		var w_pos: Vector3 = smp["position"] + smp["right"] * (float(ws["side"]) * float(ws["lat"]))
		if _get_road_clearance_xz(w_pos.x, w_pos.z)["edge_clearance"] < 9.0:
			continue
		var wf_node := _instantiate_glb_model("waterfall_cliff")
		if wf_node == null:
			continue
		var sc: float = float(ws["scale"])
		var wf_pos := w_pos - Vector3(0.0, 0.45, 0.0)
		var target_pt := Vector3(smp["position"].x, wf_pos.y, smp["position"].z)
		if wf_pos.distance_squared_to(target_pt) > 0.25:
			wf_node.look_at_from_position(wf_pos, target_pt, Vector3.UP)
			wf_node.rotate_y(PI)
		else:
			wf_node.position = wf_pos
		wf_node.scale = Vector3.ONE * sc
		_apply_visibility_range(wf_node, 380.0, 28.0, false)
		hero_group.add_child(wf_node)

		var water_mat := StandardMaterial3D.new()
		water_mat.albedo_color = Color("#38BDF8")
		water_mat.roughness = 0.08
		water_mat.metallic = 0.06
		water_mat.emission_enabled = true
		water_mat.emission = Color("#7DD3FC")
		water_mat.emission_energy_multiplier = 0.48
		_apply_water_override_recursive(wf_node, water_mat)
		_anim_waterfalls.append({"mat": water_mat, "phase": float(w_idx) * 2.1})

		var mist := _create_waterfall_mist_particles()
		var fwd_toward_track: Vector3 = (target_pt - wf_node.position).normalized()
		mist.position = wf_node.position + fwd_toward_track * (2.6 * sc) + Vector3(0.0, 1.0, 0.0)
		hero_group.add_child(mist)

func _apply_water_override_recursive(node: Node, water_mat: Material) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if "Water" in mi.name or "Splash" in mi.name or "Chute" in mi.name:
			mi.material_override = water_mat
		elif mi.mesh != null:
			for s_i in range(mi.mesh.get_surface_count()):
				var sm: Material = mi.mesh.surface_get_material(s_i)
				if sm != null and "Water" in sm.resource_name:
					mi.set_surface_override_material(s_i, water_mat)
	for child in node.get_children():
		_apply_water_override_recursive(child, water_mat)

func _create_waterfall_mist_particles() -> GPUParticles3D:
	var p := GPUParticles3D.new()
	p.name = "WaterfallMist"
	p.amount = 28
	p.lifetime = 1.65
	p.preprocess = 0.8
	p.visibility_aabb = AABB(Vector3(-6.0, -2.0, -6.0), Vector3(12.0, 10.0, 12.0))

	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = Vector3(2.8, 0.4, 1.6)
	pm.direction = Vector3(0.0, 1.0, 0.0)
	pm.spread = 32.0
	pm.initial_velocity_min = 1.8
	pm.initial_velocity_max = 3.6
	pm.gravity = Vector3(0.0, -0.8, 0.0)
	pm.scale_min = 1.2
	pm.scale_max = 2.6
	pm.color = Color(0.88, 0.96, 1.0, 0.42)
	p.process_material = pm

	var sphere := SphereMesh.new()
	sphere.radius = 0.42
	sphere.height = 0.72
	sphere.radial_segments = 8
	sphere.rings = 4
	var mist_mat := StandardMaterial3D.new()
	mist_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mist_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mist_mat.albedo_color = Color(0.90, 0.97, 1.0, 0.34)
	sphere.material = mist_mat
	p.draw_pass_1 = sphere
	return p

func _build_instanced_trees(river_s: float) -> void:
	var tree_start_s: float = 30.0
	var tree_end_s: float = track_length - 54.0
	var tree_span: float = maxf(100.0, tree_end_s - tree_start_s)
	var row_count: int = 32 if course_layout == "classic" else 16
	var tree_step: float = tree_span / float(maxi(1, row_count - 1))

	var oak_buckets: Dictionary = {} # chunk_id -> {xforms, colors}
	var pine_buckets: Dictionary = {}

	var pine_palette := [Color("#2E8B3E"), Color("#48B849"), Color("#6FD956")]
	var warm_yellow := Color("#FFF59D")

	for i in range(row_count):
		for side in [-1, 1]:
			var s_val: float = tree_start_s + float(i) * tree_step + (tree_step * 0.42 if side > 0 else 0.0)
			if s_val >= tree_end_s or absf(s_val - river_s) < 22.0:
				continue
			var smp: Dictionary = sample_at(s_val)
			var extra: float = float((int(round(s_val)) * 7 + (13 if side > 0 else 3)) % 14)
			var dist: float = road_half_width + 6.5 + extra
			var pos: Vector3 = smp["position"] + smp["right"] * (float(side) * dist)
			var clr: Dictionary = _get_road_clearance_xz(pos.x, pos.z)
			if clr["edge_clearance"] < 4.5:
				continue
			pos.y += (dist - road_half_width) * 0.08
			var sc: float = 0.95 + float(i % 4) * 0.14
			var rot_y: float = fmod(s_val * 0.37 + float(side), TAU)
			var xf := Transform3D(Basis(Vector3.UP, rot_y).scaled(Vector3.ONE * sc), pos)
			var cid: int = int(floor(s_val / CHUNK_LENGTH_M))

			var is_oak: bool = (i + (1 if side > 0 else 0)) % 2 == 0 and course_layout == "classic"
			if is_oak:
				if not oak_buckets.has(cid):
					oak_buckets[cid] = {"xforms": [] as Array[Transform3D], "colors": [] as Array[Color]}
				(oak_buckets[cid]["xforms"] as Array[Transform3D]).append(xf)
				var b_col := Color.html(BLOB_COLORS[(i + (2 if side > 0 else 0)) % BLOB_COLORS.size()])
				(oak_buckets[cid]["colors"] as Array[Color]).append(b_col.lerp(warm_yellow, 0.14))
			else:
				if not pine_buckets.has(cid):
					pine_buckets[cid] = {"xforms": [] as Array[Transform3D], "colors": [] as Array[Color]}
				(pine_buckets[cid]["xforms"] as Array[Transform3D]).append(xf)
				(pine_buckets[cid]["colors"] as Array[Color]).append(pine_palette[i % pine_palette.size()])

	for cid in oak_buckets.keys():
		var b: Dictionary = oak_buckets[cid] as Dictionary
		_spawn_tree_glb_multimesh("tree_oak", b["xforms"] as Array[Transform3D], b["colors"] as Array[Color], int(cid))
	for cid in pine_buckets.keys():
		var b: Dictionary = pine_buckets[cid] as Dictionary
		_spawn_tree_glb_multimesh("tree_pine", b["xforms"] as Array[Transform3D], b["colors"] as Array[Color], int(cid))

func _spawn_tree_glb_multimesh(
	model_key: String,
	xforms: Array[Transform3D],
	canopy_colors: Array[Color],
	chunk_id: int = 0
) -> void:
	if xforms.is_empty():
		return
	var parts: Array[Dictionary] = _get_glb_parts(model_key)
	var trunk_mat := StandardMaterial3D.new()
	trunk_mat.albedo_color = Color("#84563C")
	trunk_mat.roughness = 0.74
	var canopy_mat := StandardMaterial3D.new()
	canopy_mat.albedo_color = Color("#FFFFFF")
	canopy_mat.vertex_color_use_as_albedo = true
	canopy_mat.roughness = 0.58

	if parts.is_empty():
		var cyl := CylinderMesh.new()
		cyl.top_radius = 0.35
		cyl.bottom_radius = 0.55
		cyl.height = 3.2
		var sph := SphereMesh.new()
		sph.radius = 2.1
		sph.height = 3.6
		var m_t: MultiMeshInstance3D = _add_mm_batch("%s_Trunk_C%d" % [model_key, chunk_id], cyl, trunk_mat, xforms, [], Transform3D(Basis.IDENTITY, Vector3(0.0, 1.6, 0.0)), 380.0, 28.0)
		var m_c: MultiMeshInstance3D = _add_mm_batch("%s_Canopy_C%d" % [model_key, chunk_id], sph, canopy_mat, xforms, canopy_colors, Transform3D(Basis.IDENTITY, Vector3(0.0, 4.1, 0.0)), 380.0, 28.0)
		m_t.gi_mode = GeometryInstance3D.GI_MODE_STATIC
		m_c.gi_mode = GeometryInstance3D.GI_MODE_STATIC
		return

	var empty_cols: Array[Color] = []
	for part in parts:
		var pname: String = str(part["name"])
		var is_canopy: bool = pname.to_lower().find("canopy") != -1 or pname.to_lower().find("leaf") != -1
		var mat := canopy_mat if is_canopy else trunk_mat
		var cols: Array[Color] = canopy_colors if is_canopy else empty_cols
		var mmi: MultiMeshInstance3D = _add_mm_batch("%s_%s_C%d" % [model_key, pname, chunk_id], part["mesh"], mat, xforms, cols, part["xform"], 380.0, 28.0)
		mmi.gi_mode = GeometryInstance3D.GI_MODE_STATIC

func _add_mm_batch(
	batch_name: String,
	mesh: Mesh,
	mat: Material,
	xforms: Array[Transform3D],
	colors: Array[Color],
	sub_xform: Transform3D,
	vis_end: float = 0.0,
	vis_margin: float = 20.0
) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	if not colors.is_empty():
		mm.use_colors = true
	mm.mesh = mesh
	mm.instance_count = xforms.size()
	for i in range(xforms.size()):
		mm.set_instance_transform(i, xforms[i] * sub_xform)
		if not colors.is_empty():
			mm.set_instance_color(i, colors[i])
	var mmi := MultiMeshInstance3D.new()
	mmi.name = batch_name
	mmi.multimesh = mm
	mmi.material_override = mat
	if vis_end > 0.0:
		mmi.visibility_range_end = vis_end
		mmi.visibility_range_end_margin = vis_margin
		mmi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
	_track_root.add_child(mmi)
	return mmi

func _create_grass_tuft_mesh() -> ArrayMesh:
	if _grass_tuft_mesh != null:
		return _grass_tuft_mesh
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var blade_angles: Array[float] = [0.0, 2.0944, 4.1888]
	var blade_heights: Array[float] = [0.58, 0.46, 0.52]
	var blade_leans: Array[float] = [0.10, 0.13, 0.11]
	for bi in range(3):
		var a: float = blade_angles[bi]
		var bh: float = blade_heights[bi]
		var lean: float = blade_leans[bi]
		var ox: float = cos(a) * 0.055
		var oz: float = sin(a) * 0.055
		var w_dir := Vector3(-sin(a), 0.0, cos(a))
		var out_dir := Vector3(cos(a), 0.0, sin(a))
		var nrm: Vector3 = (out_dir * 0.35 + Vector3.UP).normalized()
		var segs: int = 2
		for si in range(segs):
			var u0: float = float(si) / float(segs)
			var u1: float = float(si + 1) / float(segs)
			var hw0: float = lerpf(0.052, 0.006, u0)
			var hw1: float = lerpf(0.052, 0.006, u1)
			var c0 := Vector3(ox, bh * u0, oz) + out_dir * (lean * u0 * u0)
			var c1 := Vector3(ox, bh * u1, oz) + out_dir * (lean * u1 * u1)
			var p00: Vector3 = c0 - w_dir * hw0
			var p10: Vector3 = c0 + w_dir * hw0
			var p01: Vector3 = c1 - w_dir * hw1
			var p11: Vector3 = c1 + w_dir * hw1
			st.set_normal(nrm); st.set_uv(Vector2(0.0, u0)); st.add_vertex(p00)
			st.set_normal(nrm); st.set_uv(Vector2(1.0, u0)); st.add_vertex(p10)
			st.set_normal(nrm); st.set_uv(Vector2(1.0, u1)); st.add_vertex(p11)
			st.set_normal(nrm); st.set_uv(Vector2(0.0, u0)); st.add_vertex(p00)
			st.set_normal(nrm); st.set_uv(Vector2(1.0, u1)); st.add_vertex(p11)
			st.set_normal(nrm); st.set_uv(Vector2(0.0, u1)); st.add_vertex(p01)
	_grass_tuft_mesh = st.commit()
	return _grass_tuft_mesh

func _build_swaying_grass(river_s: float) -> void:
	# Chunked player-reactive 3-blade grass tufts on BOTH Classic Alpine & Grand Prix Canyon courses!
	var is_gp: bool = (course_layout == "grand-prix")
	var tuft_budget: int = 2400 if not is_gp else 1600
	var grass_buckets: Dictionary = {} # chunk_id -> Array[Transform3D]

	var rng := RandomNumberGenerator.new()
	rng.seed = 42077 if not is_gp else 88103

	for _i in range(tuft_budget):
		var s_val: float = rng.randf_range(16.0, track_length - 40.0)
		if not is_gp and absf(s_val - river_s) < 16.0:
			continue
		var side: float = -1.0 if rng.randf() < 0.5 else 1.0
		var lat: float = road_half_width + rng.randf_range(2.2, 24.0 if not is_gp else 18.0)
		var smp: Dictionary = sample_at(s_val)
		var pos: Vector3 = smp["position"] + smp["right"] * (side * lat)
		if _get_road_clearance_xz(pos.x, pos.z)["edge_clearance"] < 2.0:
			continue
		pos.y += maxf(0.0, (lat - road_half_width - 6.0) * 0.08)
		var xz_sc: float = rng.randf_range(0.85, 1.35)
		var h_sc: float = rng.randf_range(0.75, 1.45) if not is_gp else rng.randf_range(0.65, 1.20)
		var yaw: float = rng.randf_range(0.0, TAU)
		var cid: int = int(floor(s_val / CHUNK_LENGTH_M))
		if not grass_buckets.has(cid):
			grass_buckets[cid] = [] as Array[Transform3D]
		(grass_buckets[cid] as Array[Transform3D]).append(
			Transform3D(Basis(Vector3.UP, yaw).scaled(Vector3(xz_sc, h_sc, xz_sc)), pos)
		)

	if grass_buckets.is_empty():
		return

	var tuft_mesh: ArrayMesh = _create_grass_tuft_mesh()
	var blade_shader := Shader.new()
	blade_shader.code = """
shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_schlick_ggx;

uniform vec3 player_world_pos = vec3(0.0, -999.0, 0.0);
uniform float wind_strength = 1.0;
uniform vec3 root_tint : source_color = vec3(0.14, 0.48, 0.22);
uniform vec3 tip_tint : source_color = vec3(0.56, 0.90, 0.34);

varying float blade_h;
varying float color_var;

void vertex() {
	vec3 inst_wp = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	blade_h = clamp(UV.y, 0.0, 1.0);
	float bend_w = blade_h * blade_h;
	color_var = fract(sin(dot(inst_wp.xz, vec2(12.9898, 78.233))) * 43758.5453);

	float gust_a = sin(TIME * 2.15 + inst_wp.x * 0.26 + inst_wp.z * 0.20) * 0.12;
	float gust_b = cos(TIME * 3.35 - inst_wp.x * 0.17 + inst_wp.z * 0.32) * 0.055;
	vec2 wind_xz = vec2(gust_a + gust_b, (gust_a - gust_b) * 0.65) * wind_strength;

	vec2 to_tuft = inst_wp.xz - player_world_pos.xz;
	float dist2 = dot(to_tuft, to_tuft);
	float dist_xz = sqrt(dist2);
	float y_gate = smoothstep(3.5, 0.9, abs(inst_wp.y - player_world_pos.y));
	float push_t = (1.0 - smoothstep(0.35, 3.25, dist_xz)) * y_gate;
	vec2 push_dir = dist2 > 0.0004 ? normalize(to_tuft) : vec2(1.0, 0.0);

	vec3 w_disp = vec3(
		wind_xz.x + push_dir.x * push_t * 0.48,
		-push_t * 0.20,
		wind_xz.y + push_dir.y * push_t * 0.48
	) * bend_w;

	VERTEX += inverse(mat3(MODEL_MATRIX)) * w_disp;
}

void fragment() {
	vec3 col = mix(root_tint, tip_tint, smoothstep(0.06, 0.96, blade_h));
	col *= mix(0.88, 1.12, color_var);
	ALBEDO = col;
	ROUGHNESS = mix(0.84, 0.56, blade_h);
	SPECULAR = 0.24;
	BACKLIGHT = tip_tint * 0.28 * blade_h;
}
"""
	_grass_shader_mat = ShaderMaterial.new()
	_grass_shader_mat.shader = blade_shader
	if is_gp:
		_grass_shader_mat.set_shader_parameter("root_tint", Color(0.28, 0.34, 0.16))
		_grass_shader_mat.set_shader_parameter("tip_tint", Color(0.76, 0.72, 0.34))
	else:
		_grass_shader_mat.set_shader_parameter("root_tint", Color(0.14, 0.48, 0.22))
		_grass_shader_mat.set_shader_parameter("tip_tint", Color(0.56, 0.90, 0.34))

	for cid in grass_buckets.keys():
		var xfs: Array[Transform3D] = grass_buckets[cid] as Array[Transform3D]
		var mmi: MultiMeshInstance3D = _add_mm_batch(
			"GrassTufts_Chunk_%d" % int(cid),
			tuft_mesh,
			_grass_shader_mat,
			xfs,
			[],
			Transform3D.IDENTITY,
			135.0,
			20.0
		)
		mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mmi.gi_mode = GeometryInstance3D.GI_MODE_DISABLED

func _build_river_and_boardwalk_bridge(s: float) -> void:
	var smp: Dictionary = sample_at(s)
	var bridge_group := Node3D.new()
	bridge_group.name = "RiverBoardwalkBridge"
	_orient_to_track(bridge_group, smp)
	_track_root.add_child(bridge_group)

	var water_shader: Shader = load("res://shaders/water_river.gdshader")
	var water_mat := ShaderMaterial.new()
	water_mat.shader = water_shader
	water_mat.set_shader_parameter("piling_offset", road_half_width + 0.9)

	var river_mesh := PlaneMesh.new()
	river_mesh.size = Vector2(160.0, 22.0)
	river_mesh.subdivide_width = 48
	river_mesh.subdivide_depth = 12

	var river_inst := MeshInstance3D.new()
	river_inst.mesh = river_mesh
	river_inst.material_override = water_mat
	river_inst.position = Vector3(0.0, -1.65, 0.0)
	bridge_group.add_child(river_inst)

	var wood_mat := StandardMaterial3D.new()
	wood_mat.albedo_color = Color("#A96B31")
	wood_mat.roughness = 0.62
	var w_alb: Texture2D = _get_pbr_tex("wood", "albedo")
	var w_nrm: Texture2D = _get_pbr_tex("wood", "normal")
	if w_alb != null:
		wood_mat.albedo_texture = w_alb
	if w_nrm != null:
		wood_mat.normal_enabled = true
		wood_mat.normal_texture = w_nrm

	var bridge_len := 26.0
	var rail_x := road_half_width + 1.35
	for side in [-1, 1]:
		var girder := MeshInstance3D.new()
		var gm := BoxMesh.new()
		gm.size = Vector3(0.55, 0.52, bridge_len)
		girder.mesh = gm
		girder.material_override = wood_mat
		girder.position = Vector3(float(side) * rail_x, 0.22, 0.0)
		girder.gi_mode = GeometryInstance3D.GI_MODE_STATIC
		bridge_group.add_child(girder)

		for ry in [0.95, 1.68]:
			var rail := MeshInstance3D.new()
			var rm := BoxMesh.new()
			rm.size = Vector3(0.32, 0.20, bridge_len)
			rail.mesh = rm
			rail.material_override = wood_mat
			rail.position = Vector3(float(side) * rail_x, ry, 0.0)
			bridge_group.add_child(rail)

		for p in range(9):
			var pz: float = lerpf(-bridge_len * 0.48, bridge_len * 0.48, float(p) / 8.0)
			var post := MeshInstance3D.new()
			var pm := BoxMesh.new()
			pm.size = Vector3(0.36, 2.05, 0.36)
			post.mesh = pm
			post.material_override = wood_mat
			post.position = Vector3(float(side) * rail_x, 1.02, pz)
			bridge_group.add_child(post)

func _build_corner_chevrons(river_s: float) -> void:
	var post_xforms: Array[Transform3D] = []
	var board_xforms: Array[Transform3D] = []

	var s_val: float = 88.0
	while s_val <= track_length - 95.0:
		if absf(s_val - river_s) >= 24.0:
			var ddx: float = get_curvature_at(s_val)
			if absf(ddx) > 0.0028:
				var outer_side: float = 1.0 if ddx > 0.0 else -1.0
				var smp: Dictionary = sample_at(s_val)
				var pos: Vector3 = smp["position"] + smp["right"] * (outer_side * (road_half_width + 2.4))
				if _get_road_clearance_xz(pos.x, pos.z)["edge_clearance"] >= 1.8:
					var basis := Basis(-smp["right"], smp["up"], smp["tangent"]).orthonormalized()
					post_xforms.append(Transform3D(basis, pos + smp["up"] * 1.35))
					var b_basis := basis if outer_side > 0.0 else basis.rotated(smp["tangent"], PI)
					board_xforms.append(Transform3D(b_basis, pos + smp["up"] * 2.35))
		s_val += 18.0

	if board_xforms.is_empty():
		return

	var post_m := CylinderMesh.new()
	post_m.top_radius = 0.11
	post_m.bottom_radius = 0.14
	post_m.height = 2.7
	var post_mat := StandardMaterial3D.new()
	post_mat.albedo_color = Color("#475569")
	post_mat.metallic = 0.55
	post_mat.roughness = 0.45
	_add_mm_batch("ChevronPosts", post_m, post_mat, post_xforms, [], Transform3D.IDENTITY, 280.0, 22.0)

	var board_m := BoxMesh.new()
	board_m.size = Vector3(2.2, 1.65, 0.14)
	var board_mat := StandardMaterial3D.new()
	board_mat.albedo_texture = _chevron_tex
	board_mat.emission_enabled = true
	board_mat.emission_texture = _chevron_tex
	board_mat.emission_energy_multiplier = 0.32
	board_mat.roughness = 0.35
	_add_mm_batch("ChevronBoards", board_m, board_mat, board_xforms, [], Transform3D.IDENTITY, 280.0, 22.0)

func _create_windmill(tower_hex: String, accent_hex: String) -> Node3D:
	var mill := Node3D.new()
	var tower_mat := StandardMaterial3D.new()
	tower_mat.albedo_color = Color.html(tower_hex)
	tower_mat.roughness = 0.46
	var accent_mat := StandardMaterial3D.new()
	accent_mat.albedo_color = Color.html(accent_hex)
	accent_mat.roughness = 0.34
	var dark_mat := StandardMaterial3D.new()
	dark_mat.albedo_color = Color("#5D4037")
	dark_mat.roughness = 0.68

	var tower := MeshInstance3D.new()
	var tm := CylinderMesh.new()
	tm.top_radius = 1.35
	tm.bottom_radius = 2.25
	tm.height = 9.2
	tower.mesh = tm
	tower.material_override = tower_mat
	tower.position = Vector3(0.0, 4.6, 0.0)
	tower.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	mill.add_child(tower)

	var roof := MeshInstance3D.new()
	var rm := CylinderMesh.new()
	rm.top_radius = 0.08
	rm.bottom_radius = 1.85
	rm.height = 2.7
	roof.mesh = rm
	roof.material_override = accent_mat
	roof.position = Vector3(0.0, 10.55, 0.0)
	mill.add_child(roof)

	var pivot := Node3D.new()
	pivot.position = Vector3(0.0, 8.15, 1.65)
	mill.add_child(pivot)

	var sail_m := BoxMesh.new()
	sail_m.size = Vector3(0.95, 3.65, 0.14)
	for i in range(4):
		var arm := Node3D.new()
		arm.rotation.z = float(i) * PI * 0.5
		var sail := MeshInstance3D.new()
		sail.mesh = sail_m
		sail.material_override = accent_mat if i % 2 == 0 else tower_mat
		sail.position = Vector3(0.32, 2.45, 0.06)
		arm.add_child(sail)
		pivot.add_child(arm)

	_windmills.append(pivot)
	return mill

func _build_trackside_cones() -> void:
	_cone_chunk_meshes.clear()
	var chunk_buckets: Dictionary = {} # chunk_id -> Array[Transform3D]
	var chunk_order: Array[int] = []
	var s_val: float = 72.0
	var idx := 0
	while s_val < track_length - 65.0:
		var smp: Dictionary = sample_at(s_val)
		var cid: int = int(floor(s_val / CHUNK_LENGTH_M))
		if not chunk_buckets.has(cid):
			chunk_buckets[cid] = [] as Array[Transform3D]
			chunk_order.append(cid)
		var bucket: Array[Transform3D] = chunk_buckets[cid] as Array[Transform3D]
		var slot_idx: int = chunk_order.find(cid)
		for side in [-1, 1]:
			var pos: Vector3 = smp["position"] + smp["right"] * (float(side) * (road_half_width - 0.55)) + smp["up"] * 0.42
			var basis := Basis(-smp["right"], smp["up"], smp["tangent"]).orthonormalized()
			var local_idx: int = bucket.size()
			bucket.append(Transform3D(basis, pos))
			cones.append({
				"id": "cone-%d" % idx,
				"position": pos,
				"radius": 0.65,
				"hit": false,
				"chunk_idx": slot_idx,
				"instance_index": local_idx,
			})
			idx += 1
		s_val += 34.0

	if chunk_order.is_empty():
		return

	var cone_mesh := CylinderMesh.new()
	cone_mesh.top_radius = 0.12
	cone_mesh.bottom_radius = 0.38
	cone_mesh.height = 0.85
	cone_mesh.radial_segments = 12

	var cone_mat := StandardMaterial3D.new()
	cone_mat.albedo_color = Color("#FF6D00")
	cone_mat.roughness = 0.28
	for cid in chunk_order:
		var xfs: Array[Transform3D] = chunk_buckets[cid] as Array[Transform3D]
		var mmi: MultiMeshInstance3D = _add_mm_batch(
			"TracksideCones_Chunk_%d" % cid,
			cone_mesh,
			cone_mat,
			xfs,
			[],
			Transform3D.IDENTITY,
			220.0,
			18.0
		)
		_cone_chunk_meshes.append(mmi)
	if not _cone_chunk_meshes.is_empty():
		_cones_multimesh = _cone_chunk_meshes[0]

# ---------------------------------------------------------------------------
# Mode Features (Count Cruise, Rally Math, Times Share, Rebuild Rally)
# ---------------------------------------------------------------------------

func _register_feature(feat: Dictionary, node: Node3D) -> void:
	features.append(feat)
	if node != null:
		_apply_visibility_range(node, 360.0, 24.0, false)
		_track_root.add_child(node)
		_feature_nodes[str(feat["id"])] = node

func _build_count_cruise_features(target: int, arch_behavior: String) -> void:
	var start_s: float = 108.0
	var end_s: float = maxf(start_s + 100.0, track_length - 100.0)
	var intervals: int = maxi(1, target - 1)
	var min_spacing: float = 48.0 if target >= 20 else 60.0
	if (end_s - start_s) / float(intervals) < min_spacing:
		start_s = maxf(96.0, start_s - 12.0)
		end_s = minf(track_length - 62.0, maxf(start_s + min_spacing * float(intervals), track_length - 68.0))

	var station_pos: Array[float] = []
	for i in range(target):
		var num: int = i + 1
		var t: float = float(i) / float(intervals)
		var s: float = lerpf(start_s, end_s, t)
		station_pos.append(s)
		if arch_behavior != "off":
			var id := "count-gate-%d" % num
			var feat := {
				"id": id, "type": "count-gate", "z": s, "laneX": 0.0,
				"value": num, "label": str(num), "triggered": false,
			}
			var gate := _create_counting_gate_node(num)
			_orient_to_track(gate, sample_at(s))
			_register_feature(feat, gate)

	var desired_ramps: int = 7 if track_length >= 2200.0 else (5 if track_length >= 1400.0 else 3)
	var interval_cnt: int = maxi(1, station_pos.size() - 1)
	var ramp_cnt: int = mini(desired_ramps, interval_cnt)
	var lanes := [-0.35, 0.0, 0.35]
	for i in range(ramp_cnt):
		var gap_idx: int = mini(interval_cnt - 1, int(floor((float(i) + 0.5) * float(interval_cnt) / float(ramp_cnt))))
		var rs: float = (station_pos[gap_idx] + station_pos[gap_idx + 1]) * 0.5
		_spawn_ramp("cruise-ramp-%d" % (i + 1), rs, lanes[i % lanes.size()])

	var forks := [
		{"frac": 0.30, "dots": mini(target, 3), "dist": 2, "left": true},
		{"frac": 0.62, "dots": mini(target, 4), "dist": 5, "left": false},
		{"frac": 0.84, "dots": mini(target, 5), "dist": 3, "left": true},
	]
	for idx in range(forks.size()):
		var fk: Dictionary = forks[idx]
		var feat := {
			"id": "fork-choice-cruise-%d" % (idx + 1),
			"type": "fork-choice", "z": track_length * float(fk["frac"]), "laneX": 0.0,
			"value": fk["dots"], "label": str(fk["dots"]), "triggered": false,
			"forkKind": "subitize", "forkPrompt": "FIND %d!" % int(fk["dots"]),
			"forkTarget": fk["dots"], "forkVisualCount": fk["dots"],
			"forkLeftValue": fk["dots"] if fk["left"] else fk["dist"],
			"forkRightValue": fk["dist"] if fk["left"] else fk["dots"],
		}
		_build_fork_choice_gate(feat)

func _build_rally_math_features() -> void:
	var dip_start: float = track_length * 0.5
	var dip_end: float = track_length * 0.64
	var dip_span: float = maxf(120.0, dip_end - dip_start)
	var dip1_s: float = dip_start + dip_span * 0.22
	var dip2_s: float = dip_start + dip_span * 0.72
	var mud_s: float = track_length * 0.85

	for za in [
		{"s": maxf(126.0, track_length * 0.095), "title": "BOULDER PASS!", "col": "#FF8F00"},
		{"s": dip_start - 14.0, "title": "DOUBLE-DIPPER!", "col": "#FF5722"},
		{"s": mud_s - 20.0, "title": "MUD PUDDLE!", "col": "#8D6E63"},
	]:
		var arch := _create_zone_banner_arch(za["title"], za["col"])
		_orient_to_track(arch, sample_at(za["s"]))
		_track_root.add_child(arch)

	var is_long: bool = track_length >= 2200.0
	var is_med: bool = (not is_long) and track_length >= 1400.0
	var spawn_rocks: bool = bool(_options.get("split_obstacles", _options.get("splitObstacles", true)))
	var ops_setting: String = str(_options.get("race_math_ops", _options.get("raceMathOps", "add-sub")))
	var all_ops: bool = ops_setting in ["all", "all-ops"]

	if spawn_rocks:
		var rocks := [
			{"f": 0.145, "l": -0.45, "v": 1}, {"f": 0.22, "l": 0.48, "v": 2},
			{"f": 0.33, "l": -0.35, "v": 1}, {"f": 0.43, "l": 0.42, "v": 2},
			{"f": 0.68, "l": -0.46, "v": 3}, {"f": 0.78, "l": 0.38, "v": 2},
			{"f": 0.91, "l": -0.32, "v": 1},
		]
		for idx in range(rocks.size()):
			var rk: Dictionary = rocks[idx]
			_spawn_rock("rock-%d" % (idx + 1), maxf(142.0, track_length * float(rk["f"])), float(rk["l"]), int(rk["v"]))

	var ramps := [
		{"s": track_length * 0.22, "l": 0.35},
		{"s": track_length * 0.46, "l": -0.35},
		{"s": dip1_s, "l": 0.58},
		{"s": dip2_s, "l": -0.58},
		{"s": track_length * 0.715, "l": 0.0},
		{"s": track_length * 0.94, "l": 0.32},
	]
	for idx in range(ramps.size()):
		_spawn_ramp("rally-ramp-%d" % (idx + 1), float(ramps[idx]["s"]), float(ramps[idx]["l"]))

	var merges := [
		{"f": 0.145, "l": 0.25, "v": 1}, {"f": 0.25, "l": -0.25, "v": 2},
		{"f": 0.37, "l": 0.0, "v": 2}, {"f": 0.655, "l": 0.3, "v": 3},
		{"f": 0.74, "l": -0.25, "v": 1}, {"f": 0.885, "l": 0.2, "v": 2},
	]
	for idx in range(merges.size()):
		var mg: Dictionary = merges[idx]
		var id := "merge-gate-%d" % (idx + 1)
		var ms: float = track_length * float(mg["f"])
		var feat := {
			"id": id, "type": "merge-gate", "z": ms, "laneX": float(mg["l"]),
			"value": int(mg["v"]), "label": "+%d" % int(mg["v"]), "triggered": false,
		}
		var gate := _create_merge_gate_node(int(mg["v"]))
		var smp: Dictionary = sample_at(ms)
		_orient_to_track(gate, smp)
		gate.position += smp["right"] * (float(mg["l"]) * road_half_width)
		_register_feature(feat, gate)

	var bond_forks := [
		{"f": 0.30, "k": "bond", "p": "MAKE 10!", "t": 10, "lv": 4, "rv": 2, "lo": "+", "ro": "+"},
		{"f": 0.66, "k": "factor" if all_ops else "bond", "p": "SUPER 12!" if all_ops else "MAKE 10!", "t": 12 if all_ops else 10, "lv": 2 if all_ops else 3, "rv": 3 if all_ops else 5, "lo": "×" if all_ops else "+", "ro": "×" if all_ops else "+"},
		{"f": 0.81, "k": "bond", "p": "MAKE 10!", "t": 10, "lv": 1, "rv": 4, "lo": "+", "ro": "+"},
	]
	for idx in range(bond_forks.size()):
		var bf: Dictionary = bond_forks[idx]
		_build_fork_choice_gate({
			"id": "fork-choice-rally-%d" % (idx + 1),
			"type": "fork-choice", "z": track_length * float(bf["f"]), "laneX": 0.0,
			"value": bf["t"], "label": bf["p"], "triggered": false,
			"forkKind": bf["k"], "forkPrompt": bf["p"], "forkTarget": bf["t"],
			"forkLeftValue": bf["lv"], "forkRightValue": bf["rv"],
			"forkLeftOp": bf["lo"], "forkRightOp": bf["ro"],
		})

	if all_ops:
		for op in [
			{"f": 0.16, "t": "multiply-gate", "l": -0.46, "v": 2},
			{"f": 0.34, "t": "divide-gate", "l": 0.46, "v": 2},
			{"f": 0.74, "t": "multiply-gate", "l": -0.46, "v": 3},
		]:
			_spawn_op_gate("rally-%s-%d" % [op["t"], int(op["v"])], op["t"] == "multiply-gate", track_length * float(op["f"]), float(op["l"]), int(op["v"]), 2.8)
		if is_long or is_med:
			_spawn_op_gate("rally-div-3", false, track_length * 0.56, 0.46, 3, 2.8)

	# Double Dippers
	for idx in range(2):
		var ds: float = dip1_s if idx == 0 else dip2_s
		var id := "double-dipper-%d" % (idx + 1)
		var arch := _create_zone_banner_arch("DOUBLE DIPPER %d!" % (idx + 1), "#FF6D00")
		_orient_to_track(arch, sample_at(ds))
		_register_feature({"id": id, "type": "double-dipper", "z": ds, "laneX": 0.0, "value": 3, "label": "DOUBLE DIPPER!", "triggered": false}, arch)

	# Mud Puddle
	var mud := _create_mud_puddle_node()
	_orient_to_track(mud, sample_at(mud_s))
	_register_feature({"id": "mud-puddle-1", "type": "mud-puddle", "z": mud_s, "laneX": 0.0, "value": 1, "label": "SPLASH!", "triggered": false}, mud)

func _build_times_share_features() -> void:
	for za in [
		{"s": track_length * 0.075, "title": "TIMES TURBO!", "col": "#7C4DFF"},
		{"s": track_length * 0.44, "title": "SHARE LANES!", "col": "#00ACC1"},
		{"s": track_length * 0.77, "title": "SUPER RECTANGLE RUN!", "col": "#FF8F00"},
	]:
		var arch := _create_zone_banner_arch(za["title"], za["col"])
		_orient_to_track(arch, sample_at(za["s"]))
		_track_root.add_child(arch)

	var stations := [
		{"f": 0.13, "l_t": "multiply-gate", "l_v": 2, "r_t": "divide-gate", "r_v": 2},
		{"f": 0.25, "l_t": "divide-gate", "l_v": 3, "r_t": "multiply-gate", "r_v": 3},
		{"f": 0.50, "l_t": "multiply-gate", "l_v": 4, "r_t": "divide-gate", "r_v": 2},
		{"f": 0.64, "l_t": "divide-gate", "l_v": 4, "r_t": "multiply-gate", "r_v": 3},
		{"f": 0.78, "l_t": "multiply-gate", "l_v": 5, "r_t": "divide-gate", "r_v": 5},
		{"f": 0.90, "l_t": "divide-gate", "l_v": 3, "r_t": "multiply-gate", "r_v": 4},
	]
	for idx in range(stations.size()):
		var st: Dictionary = stations[idx]
		var s: float = track_length * float(st["f"])
		_spawn_op_gate("ts-l-%d" % idx, st["l_t"] == "multiply-gate", s, -0.46, int(st["l_v"]), 2.8)
		_spawn_op_gate("ts-r-%d" % idx, st["r_t"] == "multiply-gate", s, 0.46, int(st["r_v"]), 2.8)

	_spawn_op_gate("ts-wide-2", true, track_length * 0.37, 0.0, 2, 3.5)

	for i in range(4):
		_spawn_ramp("times-ramp-%d" % (i + 1), track_length * (0.19 + float(i) * 0.21), -0.3 if i % 2 == 0 else 0.3)

	for idx in range(3):
		var ap: Dictionary = [
			{"f": 0.24, "l": 0.0, "c": 2, "r": 6},
			{"f": 0.55, "l": -0.35, "c": 4, "r": 3},
			{"f": 0.73, "l": 0.35, "c": 3, "r": 4},
		][idx]
		var s: float = track_length * float(ap["f"])
		var pad := _create_array_morph_pad(int(ap["c"]), int(ap["r"]))
		var smp: Dictionary = sample_at(s)
		_orient_to_track(pad, smp)
		pad.position += smp["right"] * (float(ap["l"]) * road_half_width) + smp["up"] * 0.06
		_register_feature({
			"id": "array-morph-%d" % (idx + 1), "type": "array-morph", "z": s,
			"laneX": float(ap["l"]), "value": int(ap["c"]) * int(ap["r"]),
			"label": "%d x %d" % [int(ap["c"]), int(ap["r"])], "triggered": false,
			"arrayCols": int(ap["c"]), "arrayRows": int(ap["r"]),
		}, pad)

func _build_rebuild_rally_features() -> void:
	var intro := _create_zone_banner_arch("DODGE & REBUILD!", "#F59E0B")
	_orient_to_track(intro, sample_at(maxf(track_length * 0.085, 94.0)))
	_track_root.add_child(intro)

	var arch_fracs := [0.25, 0.50, 0.75, 0.92]
	var arch_s: Array[float] = []
	for idx in range(arch_fracs.size()):
		var s: float = track_length * float(arch_fracs[idx])
		arch_s.append(s)
		var gate := _create_rebuild_gate_node(idx + 1)
		_orient_to_track(gate, sample_at(s))
		_register_feature({
			"id": "rebuild-gate-%d" % (idx + 1), "type": "rebuild-gate",
			"z": s, "laneX": 0.0, "value": 1, "label": "REBUILD!", "triggered": false,
		}, gate)

	var rock_count := 16
	var slalom := [-0.52, 0.0, 0.52, -0.35, 0.35]
	var drops := [1, 2, 1, 3, 2]
	var placed := 0
	for i in range(rock_count * 2):
		if placed >= rock_count:
			break
		var cand_s: float = lerpf(78.0, track_length - 85.0, float(i) / float(rock_count * 2))
		var near_arch := false
		for a in arch_s:
			if absf(cand_s - a) < 22.0:
				near_arch = true
				break
		if near_arch:
			continue
		_spawn_rock("rebuild-rock-%d" % (placed + 1), cand_s, slalom[placed % slalom.size()], drops[placed % drops.size()])
		placed += 1

	for i in range(4):
		_spawn_ramp("rebuild-ramp-%d" % (i + 1), track_length * (0.16 + float(i) * 0.22), -0.35 if i % 2 == 0 else 0.35)

func _spawn_op_gate(id: String, is_mult: bool, s: float, lane_x: float, operand: int, half_w: float) -> void:
	var op_sym := "×" if is_mult else "÷"
	var gate := _create_op_gate_node(is_mult, operand, half_w)
	var smp: Dictionary = sample_at(s)
	_orient_to_track(gate, smp)
	gate.position += smp["right"] * (lane_x * road_half_width)
	_register_feature({
		"id": id,
		"type": "multiply-gate" if is_mult else "divide-gate",
		"z": s, "laneX": lane_x, "value": operand,
		"label": "%s%d" % [op_sym, operand], "triggered": false,
	}, gate)

func _spawn_ramp(id: String, s: float, lane_x: float) -> void:
	var smp: Dictionary = sample_at(s)
	var ramp := _create_ramp_node()
	_orient_to_track(ramp, smp)
	ramp.position += smp["right"] * (lane_x * road_half_width)
	_register_feature({
		"id": id, "type": "ramp", "z": s, "laneX": lane_x,
		"value": 1, "label": "JUMP!", "triggered": false,
	}, ramp)

	# Segmented ConvexPolygonShape3D prisms matching the exact concave ramp visual curve y(t) = deck_h * t^1.55
	# on collision_layer 8 (wheel-raycast only so chassis never clips side-walls).
	var w: float = 2.52
	var deck_h: float = 1.27
	var half_l: float = 2.60
	var seg_count: int = 6
	var ramp_body := StaticBody3D.new()
	ramp_body.name = id + "_RampBody"
	ramp_body.collision_layer = 8
	ramp_body.collision_mask = 0
	ramp_body.transform = Transform3D(ramp.basis, ramp.position)

	for seg_i in range(seg_count):
		var t0: float = float(seg_i) / float(seg_count)
		var t1: float = float(seg_i + 1) / float(seg_count)
		var z0: float = lerpf(-half_l, half_l, t0)
		var z1: float = lerpf(-half_l, half_l, t1)
		var y0: float = maxf(0.02, deck_h * pow(t0, 1.55)) if seg_i > 0 else 0.0
		var y1: float = maxf(0.04, deck_h * pow(t1, 1.55))
		var pts := PackedVector3Array([
			Vector3(-w, 0.0, z0), Vector3(w, 0.0, z0),
			Vector3(-w, 0.0, z1), Vector3(w, 0.0, z1),
			Vector3(-w, y1, z1), Vector3(w, y1, z1),
		])
		if y0 > 0.005:
			pts.append(Vector3(-w, y0, z0))
			pts.append(Vector3(w, y0, z0))
		var shape := ConvexPolygonShape3D.new()
		shape.points = pts
		var col := CollisionShape3D.new()
		col.name = "%s_Collider_Seg%d" % [id, seg_i]
		col.shape = shape
		ramp_body.add_child(col)
	_track_root.add_child(ramp_body)

func _spawn_rock(id: String, s: float, lane_x: float, subtract_val: int) -> void:
	var smp: Dictionary = sample_at(s)
	var rock := _create_rock_node(subtract_val)
	_orient_to_track(rock, smp)
	rock.position += smp["right"] * (lane_x * road_half_width)
	_register_feature({
		"id": id, "type": "rock", "z": s, "laneX": lane_x,
		"value": subtract_val, "label": "-%d" % subtract_val, "triggered": false,
	}, rock)

# ---------------------------------------------------------------------------
# Feature Visual Builders
# ---------------------------------------------------------------------------

func _create_counting_gate_node(num: int) -> Node3D:
	var gd := _get_game_data()
	var p_col := Color("#E53935")
	if gd != null:
		var spec: Dictionary = gd.call("get_spec", num)
		p_col = spec.get("primary_color", p_col)
	else:
		var fallback_hex := [
			"#E53935", "#FB8C00", "#FDD835", "#43A047", "#29B6F6",
			"#7E57C2", "#AB47BC", "#EC407A", "#9E9E9E", "#E53935",
		]
		p_col = Color.html(fallback_hex[(num - 1) % fallback_hex.size()])
	if p_col == Color.WHITE:
		p_col = Color("#E53935")
	var g := Node3D.new()
	var span: float = road_half_width - 0.6

	var pillar_mat := StandardMaterial3D.new()
	pillar_mat.albedo_color = p_col
	pillar_mat.emission_enabled = true
	pillar_mat.emission = p_col
	pillar_mat.emission_energy_multiplier = 0.25
	pillar_mat.roughness = 0.25

	var white_mat := StandardMaterial3D.new()
	white_mat.albedo_color = Color("#FFFFFF")
	white_mat.roughness = 0.25

	var halo_mat := StandardMaterial3D.new()
	halo_mat.albedo_color = Color("#FFFFFF")
	halo_mat.emission_enabled = true
	halo_mat.emission = p_col.lerp(Color.WHITE, 0.4)
	halo_mat.emission_energy_multiplier = 1.85

	for side in [-1, 1]:
		var pillar := _create_arch_pillar_node(8.2, 1.44, pillar_mat, white_mat, halo_mat)
		pillar.position = Vector3(float(side) * span, 0.0, 0.0)
		g.add_child(pillar)

	var arch := MeshInstance3D.new()
	var arch_m := TorusMesh.new()
	arch_m.inner_radius = span - 0.48
	arch_m.outer_radius = span + 0.48
	arch.mesh = arch_m
	arch.material_override = pillar_mat
	arch.position = Vector3(0.0, 7.6, 0.0)
	arch.rotation.x = PI * 0.5
	arch.scale = Vector3(1.0, 1.0, 0.42)
	arch.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	g.add_child(arch)

	var badge := _create_badge_medallion(str(num), p_col, halo_mat, 2.2)
	badge.position = Vector3(0.0, 7.6, 0.0)
	g.add_child(badge)
	_animated_badges.append({"node": badge, "base_y": 7.6, "phase": float(num) * 0.7, "spin": true})

	var road_lbl := Label3D.new()
	road_lbl.text = str(num)
	road_lbl.font_size = 240
	road_lbl.pixel_size = 0.022
	road_lbl.modulate = p_col.lerp(Color.WHITE, 0.35)
	road_lbl.outline_size = 26
	road_lbl.outline_modulate = Color("#0F172A")
	road_lbl.position = Vector3(0.0, 0.06, 0.0)
	road_lbl.rotation_degrees = Vector3(-90.0, 180.0, 0.0)
	g.add_child(road_lbl)
	return g

func _create_badge_medallion(text: String, fill_col: Color, rim_mat: Material, radius: float) -> Node3D:
	var holder := Node3D.new()
	var disc := MeshInstance3D.new()
	var dm := CylinderMesh.new()
	dm.top_radius = radius
	dm.bottom_radius = radius
	dm.height = 0.16
	disc.mesh = dm
	var disc_mat := StandardMaterial3D.new()
	disc_mat.albedo_color = fill_col
	disc_mat.roughness = 0.25
	disc.material_override = disc_mat
	disc.rotation.x = PI * 0.5
	holder.add_child(disc)

	var rim := MeshInstance3D.new()
	var rm := TorusMesh.new()
	rm.inner_radius = radius * 0.96
	rm.outer_radius = radius * 1.12
	rim.mesh = rm
	rim.material_override = rim_mat
	rim.rotation.x = PI * 0.5
	holder.add_child(rim)

	for z_dir in [-1, 1]:
		var lbl := Label3D.new()
		lbl.text = text
		lbl.font_size = 220
		lbl.pixel_size = radius * 0.0085
		lbl.modulate = Color("#FFFFFF")
		lbl.outline_size = 24
		lbl.outline_modulate = Color("#0F172A")
		lbl.position = Vector3(0.0, 0.0, float(z_dir) * 0.12)
		if z_dir < 0:
			lbl.rotation.y = PI
		holder.add_child(lbl)

	return holder

func _create_merge_gate_node(add_val: int) -> Node3D:
	var g := Node3D.new()
	var em_mat := StandardMaterial3D.new()
	em_mat.albedo_color = Color("#00E676")
	em_mat.emission_enabled = true
	em_mat.emission = Color("#00C853")
	em_mat.emission_energy_multiplier = 0.45
	var gold_mat := StandardMaterial3D.new()
	gold_mat.albedo_color = Color("#FFD54F")
	gold_mat.emission_enabled = true
	gold_mat.emission = Color("#FFD600")
	gold_mat.emission_energy_multiplier = 1.9

	var hw := 3.2
	for side in [-1, 1]:
		var post := MeshInstance3D.new()
		var pm := CylinderMesh.new()
		pm.top_radius = 0.32
		pm.bottom_radius = 0.42
		pm.height = 5.2
		post.mesh = pm
		post.material_override = em_mat
		post.position = Vector3(float(side) * hw, 2.6, 0.0)
		g.add_child(post)

	var bar := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(hw * 2.0 + 0.6, 0.48, 0.48)
	bar.mesh = bm
	bar.material_override = gold_mat
	bar.position = Vector3(0.0, 5.2, 0.0)
	g.add_child(bar)

	var badge := _create_badge_medallion("+%d" % add_val, Color("#00C853"), gold_mat, 1.35)
	badge.position = Vector3(0.0, 4.1, 0.0)
	g.add_child(badge)
	_animated_badges.append({"node": badge, "base_y": 4.1, "phase": float(add_val) * 1.1, "spin": true})
	return g

func _create_op_gate_node(is_mult: bool, operand: int, half_w: float) -> Node3D:
	var g := Node3D.new()
	var col := Color("#651FFF") if is_mult else Color("#00838F")
	var glow := Color("#FFC107") if is_mult else Color("#00E5FF")

	var p_mat := StandardMaterial3D.new()
	p_mat.albedo_color = col
	p_mat.emission_enabled = true
	p_mat.emission = glow
	p_mat.emission_energy_multiplier = 0.35

	var neon_mat := StandardMaterial3D.new()
	neon_mat.albedo_color = Color.WHITE
	neon_mat.emission_enabled = true
	neon_mat.emission = glow
	neon_mat.emission_energy_multiplier = 1.95

	for side in [-1, 1]:
		var post := MeshInstance3D.new()
		var pm := CylinderMesh.new()
		pm.top_radius = 0.32
		pm.bottom_radius = 0.42
		pm.height = 4.7
		post.mesh = pm
		post.material_override = p_mat
		post.position = Vector3(float(side) * half_w, 2.35, 0.0)
		g.add_child(post)

	var bar := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(half_w * 2.0 + 0.4, 0.36, 0.36)
	bar.mesh = bm
	bar.material_override = neon_mat
	bar.position = Vector3(0.0, 4.7, 0.0)
	g.add_child(bar)

	var op_sym := "×" if is_mult else "÷"
	var badge := _create_badge_medallion("%s%d" % [op_sym, operand], col, neon_mat, 1.35)
	var by := 4.7 + half_w * 0.55
	badge.position = Vector3(0.0, by, 0.0)
	g.add_child(badge)
	_animated_badges.append({"node": badge, "base_y": by, "phase": float(operand) * 0.9, "spin": true})
	return g

func _create_rebuild_gate_node(gate_idx: int) -> Node3D:
	var g := Node3D.new()
	var span := road_half_width - 0.6
	var em_mat := StandardMaterial3D.new()
	em_mat.albedo_color = Color("#10B981")
	em_mat.emission_enabled = true
	em_mat.emission = Color("#10B981")
	em_mat.emission_energy_multiplier = 0.55
	var gold_mat := StandardMaterial3D.new()
	gold_mat.albedo_color = Color("#FFF8E1")
	gold_mat.emission_enabled = true
	gold_mat.emission = Color("#FFB300")
	gold_mat.emission_energy_multiplier = 1.95

	for side in [-1, 1]:
		var p_node := _create_arch_pillar_node(8.2, 1.35, em_mat, gold_mat, gold_mat)
		p_node.position = Vector3(float(side) * span, 0.0, 0.0)
		g.add_child(p_node)

	var top_bar := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(span * 2.0 + 0.8, 0.65, 0.65)
	top_bar.mesh = bm
	top_bar.material_override = gold_mat
	top_bar.position = Vector3(0.0, 8.0, 0.0)
	g.add_child(top_bar)

	var badge := _create_badge_medallion("+ ?", Color("#065F46"), gold_mat, 1.8)
	badge.position = Vector3(0.0, 6.2, 0.0)
	g.add_child(badge)
	_animated_badges.append({"node": badge, "base_y": 6.2, "phase": float(gate_idx) * 0.85, "spin": true})
	return g

func _create_zone_banner_arch(title: String, accent_hex: String) -> Node3D:
	var g := Node3D.new()
	var span := road_half_width + 0.7
	var post_mat := StandardMaterial3D.new()
	post_mat.albedo_color = Color.html(accent_hex)
	post_mat.roughness = 0.32
	var white_mat := StandardMaterial3D.new()
	white_mat.albedo_color = Color("#FFFFFF")
	white_mat.roughness = 0.3

	for side in [-1, 1]:
		var post := MeshInstance3D.new()
		var pm := CylinderMesh.new()
		pm.top_radius = 0.46
		pm.bottom_radius = 0.6
		pm.height = 8.0
		post.mesh = pm
		post.material_override = post_mat
		post.position = Vector3(float(side) * span, 4.0, 0.0)
		post.gi_mode = GeometryInstance3D.GI_MODE_STATIC
		g.add_child(post)

	var bar := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(span * 2.0 + 1.0, 2.2, 0.55)
	bar.mesh = bm
	bar.material_override = post_mat
	bar.position = Vector3(0.0, 8.8, 0.0)
	g.add_child(bar)

	for z_dir in [-1, 1]:
		var lbl := Label3D.new()
		lbl.text = title
		lbl.font_size = 128
		lbl.pixel_size = 0.011
		lbl.modulate = Color.WHITE
		lbl.outline_size = 18
		lbl.outline_modulate = Color("#0F172A")
		lbl.position = Vector3(0.0, 8.8, float(z_dir) * 0.32)
		if z_dir < 0:
			lbl.rotation.y = PI
		g.add_child(lbl)

	return g

func _build_fork_choice_gate(feat: Dictionary) -> void:
	var prompt_s: float = maxf(24.0, float(feat["z"]) - 40.0)
	var prompt_arch := _create_zone_banner_arch(str(feat.get("forkPrompt", "CHOOSE!")), "#FF7043")
	_orient_to_track(prompt_arch, sample_at(prompt_s))
	_track_root.add_child(prompt_arch)

	var gate_root := Node3D.new()
	var smp: Dictionary = sample_at(float(feat["z"]))
	_orient_to_track(gate_root, smp)

	var l_val: int = int(feat.get("forkLeftValue", 2))
	var r_val: int = int(feat.get("forkRightValue", 3))
	var l_op: String = str(feat.get("forkLeftOp", ""))
	var r_op: String = str(feat.get("forkRightOp", ""))

	for p in [
		{"lane": -0.48, "lbl": l_op + str(l_val), "col": Color("#29B6F6"), "glow": Color("#00E5FF")},
		{"lane": 0.48, "lbl": r_op + str(r_val), "col": Color("#FF7043"), "glow": Color("#FFCA28")},
	]:
		var p_node := Node3D.new()
		p_node.position = Vector3(-float(p["lane"]) * road_half_width, 0.0, 0.0)
		var neon := StandardMaterial3D.new()
		neon.albedo_color = Color.WHITE
		neon.emission_enabled = true
		neon.emission = p["glow"]
		neon.emission_energy_multiplier = 1.9

		var hw := 3.6
		for side in [-1, 1]:
			var post := MeshInstance3D.new()
			var pm := CylinderMesh.new()
			pm.top_radius = 0.28
			pm.bottom_radius = 0.36
			pm.height = 5.2
			post.mesh = pm
			post.material_override = neon
			post.position = Vector3(float(side) * hw, 2.6, 0.0)
			p_node.add_child(post)

		var badge := _create_badge_medallion(p["lbl"], p["col"], neon, 1.45)
		badge.position = Vector3(0.0, 5.6, 0.0)
		p_node.add_child(badge)
		_animated_badges.append({"node": badge, "base_y": 5.6, "phase": float(feat["z"]) * 0.05, "spin": true})
		gate_root.add_child(p_node)

	_register_feature(feat, gate_root)

func _create_array_morph_pad(cols: int, rows: int) -> Node3D:
	var g := Node3D.new()
	var pad_mat := StandardMaterial3D.new()
	pad_mat.albedo_color = Color(0.0, 0.9, 1.0, 0.45)
	pad_mat.emission_enabled = true
	pad_mat.emission = Color("#00E5FF")
	pad_mat.emission_energy_multiplier = 1.6
	pad_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA

	var pad := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(6.0, 6.0)
	pad.mesh = pm
	pad.material_override = pad_mat
	g.add_child(pad)

	var lbl := Label3D.new()
	lbl.text = "%d × %d" % [cols, rows]
	lbl.font_size = 180
	lbl.pixel_size = 0.015
	lbl.modulate = Color("#FFF59D")
	lbl.outline_size = 20
	lbl.outline_modulate = Color("#0F172A")
	lbl.position = Vector3(0.0, 0.05, 0.0)
	lbl.rotation_degrees = Vector3(-90.0, 180.0, 0.0)
	g.add_child(lbl)
	return g

func _create_ramp_node() -> Node3D:
	var g := Node3D.new()
	var wood_mat := StandardMaterial3D.new()
	wood_mat.albedo_color = Color("#FFB300")
	wood_mat.roughness = 0.45
	var w_alb: Texture2D = _get_pbr_tex("wood", "albedo")
	if w_alb != null:
		wood_mat.albedo_texture = w_alb

	var glow_mat := StandardMaterial3D.new()
	glow_mat.albedo_color = Color("#FFF9C4")
	glow_mat.emission_enabled = true
	glow_mat.emission = Color("#FFC400")
	glow_mat.emission_energy_multiplier = 1.9

	var ramp_glb := _instantiate_glb_model("ramp_wedge", {
		"Mat_Wood": wood_mat, "Mat_Deck": wood_mat, "Mat_Ramp": wood_mat,
		"Mat_Accent": glow_mat, "Mat_Glow": glow_mat, "Mat_Chevron": glow_mat,
	})
	if ramp_glb != null:
		var bb: AABB = _compute_node_aabb(ramp_glb)
		if bb.size.y > 0.1:
			var sx: float = 5.0 / maxf(0.4, bb.size.x)
			var sy: float = 1.38 / maxf(0.2, bb.size.y)
			var sz: float = 5.2 / maxf(0.4, bb.size.z)
			ramp_glb.scale = Vector3(sx, sy, sz)
			var center := bb.get_center()
			ramp_glb.position = Vector3(-center.x * sx, -bb.position.y * sy, -center.z * sz)
		g.add_child(ramp_glb)
	else:
		# Concave curved procedural fallback matching ramp_wedge.glb profile y(t) = deck_h * t^1.55
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		var w: float = 2.50
		var deck_h: float = 1.27
		var l: float = 2.60
		var segs: int = 8
		for si in range(segs):
			var t0: float = float(si) / float(segs)
			var t1: float = float(si + 1) / float(segs)
			var z0: float = lerpf(-l, l, t0)
			var z1: float = lerpf(-l, l, t1)
			var y0: float = deck_h * pow(t0, 1.55)
			var y1: float = deck_h * pow(t1, 1.55)
			var fl := Vector3(-w, y0, z0)
			var fr := Vector3(w, y0, z0)
			var bl := Vector3(-w, y1, z1)
			var br := Vector3(w, y1, z1)
			st.set_uv(Vector2(0.0, t0)); st.add_vertex(fl)
			st.set_uv(Vector2(0.0, t1)); st.add_vertex(bl)
			st.set_uv(Vector2(1.0, t1)); st.add_vertex(br)
			st.set_uv(Vector2(0.0, t0)); st.add_vertex(fl)
			st.set_uv(Vector2(1.0, t1)); st.add_vertex(br)
			st.set_uv(Vector2(1.0, t0)); st.add_vertex(fr)
		st.generate_normals()
		var wedge := MeshInstance3D.new()
		wedge.mesh = st.commit()
		wedge.material_override = wood_mat
		g.add_child(wedge)

	return g

func _create_rock_node(subtract_val: int) -> Node3D:
	var g := Node3D.new()
	var pad_mat := StandardMaterial3D.new()
	pad_mat.albedo_texture = _hazard_tex
	pad_mat.roughness = 0.45
	var pad := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(4.6, 4.6)
	pad.mesh = pm
	pad.material_override = pad_mat
	pad.position = Vector3(0.0, 0.035, 0.0)
	g.add_child(pad)

	var rock_mat := StandardMaterial3D.new()
	rock_mat.albedo_color = Color("#78909C")
	rock_mat.roughness = 0.8
	var r_alb: Texture2D = _get_pbr_tex("rock", "albedo")
	var r_nrm: Texture2D = _get_pbr_tex("rock", "normal")
	if r_alb != null:
		rock_mat.albedo_texture = r_alb
	if r_nrm != null:
		rock_mat.normal_enabled = true
		rock_mat.normal_texture = r_nrm

	var bumper_mat := StandardMaterial3D.new()
	bumper_mat.albedo_color = Color("#FF8A80")
	bumper_mat.emission_enabled = true
	bumper_mat.emission = Color("#FF5252")
	bumper_mat.emission_energy_multiplier = 1.55

	var boulder := _instantiate_glb_model("boulder_split", {
		"Mat_Rock": rock_mat, "Mat_Boulder": rock_mat, "Mat_Stone": rock_mat,
		"Mat_Bumper": bumper_mat, "Mat_Glow": bumper_mat,
	})
	if boulder != null:
		var bb: AABB = _compute_node_aabb(boulder)
		if bb.size.y > 0.1:
			var sc: float = 3.5 / maxf(0.4, maxf(bb.size.x, bb.size.z))
			boulder.scale = Vector3.ONE * sc
			var center := bb.get_center()
			boulder.position = Vector3(-center.x * sc, -bb.position.y * sc, -center.z * sc)
		g.add_child(boulder)
	else:
		var sph := MeshInstance3D.new()
		var sm := SphereMesh.new()
		sm.radius = 1.65
		sm.height = 2.6
		sm.radial_segments = 8
		sm.rings = 5
		sph.mesh = sm
		sph.material_override = rock_mat
		sph.position = Vector3(0.0, 1.2, 0.0)
		g.add_child(sph)

	var badge := _create_badge_medallion("-%d" % subtract_val, Color("#E53935"), bumper_mat, 1.15)
	badge.position = Vector3(0.0, 3.85, 0.0)
	g.add_child(badge)
	_animated_badges.append({"node": badge, "base_y": 3.85, "phase": float(subtract_val) * 1.2, "spin": false})
	return g

func _create_mud_puddle_node() -> Node3D:
	var g := Node3D.new()
	var mud_mat := StandardMaterial3D.new()
	mud_mat.albedo_color = Color("#5D4037")
	mud_mat.roughness = 0.14
	mud_mat.metallic = 0.12

	var disc := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 1.0
	cm.bottom_radius = 1.0
	cm.height = 0.06
	cm.radial_segments = 24
	disc.mesh = cm
	disc.material_override = mud_mat
	disc.scale = Vector3(road_half_width * 0.88, 1.0, 6.2)
	disc.position = Vector3(0.0, 0.03, 0.0)
	g.add_child(disc)
	return g
