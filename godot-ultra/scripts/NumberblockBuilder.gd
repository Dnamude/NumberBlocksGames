class_name NumberblockBuilder
extends Node3D

## Builds glossy, beveled Pixar-grade 3D Numberblocks (1..20) with procedural
## seam-AO / ten-frame / dice-pip textures, blinking 3D eyes, expressive mouths,
## signature accessories, animated limbs, floating Label3D numberling, and
## Array Shape-Shift support for Garage & Super-Rectangle moments.

const RAINBOW_COLORS: Array[Color] = [
	Color("#E53935"),
	Color("#FB8C00"),
	Color("#FDD835"),
	Color("#43A047"),
	Color("#29B6F6"),
	Color("#5C6BC0"),
	Color("#AB47BC"),
]

static var _mesh_cache: Dictionary = {}
static var _tex_cache: Dictionary = {}
static var _shared_pixar_shader: Shader = null
static var _prewarmed: bool = false

@export var numberblock_id: int = 4
@export var block_size: float = 0.42

var total_height: float = 1.0
var span_cols: int = 1
var anim_state: String = "idle"
var anim_mode: String = "idle"
var array_cols: int = 0
var array_rows: int = 0

var _base_block_size: float = 0.42
var _body_root: Node3D
var _face_root: Node3D
var _accessory_root: Node3D
var _back_root: Node3D
var _left_arm: Node3D
var _right_arm: Node3D
var _left_leg: Node3D
var _right_leg: Node3D
var _numberling: Label3D

var _block_meshes: Array[MeshInstance3D] = []
var _block_materials: Array[Material] = []
var _block_base_colors: Array[Color] = []
var _block_base_borders: Array[Color] = []
var _block_has_borders: Array[bool] = []
var _eyelids: Array[MeshInstance3D] = []
var _pupils: Array[Dictionary] = [] # {node: MeshInstance3D, base_x: float}
var _mouth_smile: Node3D
var _mouth_open: Node3D
var _mouth_grin: Node3D
var _brows: Array[Dictionary] = []
var _tentacles: Array[Dictionary] = [] # {pivot: Node3D, side: float, index: int}
var _speed_wings: Array[Node3D] = []

var _phase: float = 0.0
var _blink_timer: float = 2.1
var _blink_duration: float = 0.0
var _steer_look: float = 0.0
var _look_yaw: float = 0.0
var _smoothed_look_yaw: float = 0.0
var _face_base_pos: Vector3 = Vector3.ZERO
var _highlighted_idx: int = -1
var _base_numberling_y: float = 1.2
var _pixar_shader: Shader = null


static func prewarm_caches() -> void:
	if _prewarmed:
		return
	_prewarmed = true
	if _shared_pixar_shader == null and ResourceLoader.exists("res://shaders/pixar_block_sss.gdshader"):
		_shared_pixar_shader = load("res://shaders/pixar_block_sss.gdshader") as Shader
	var sizes: Array[float] = [0.54, 0.48, 0.46, 0.44, 0.42, 0.38, 0.36, 0.34, 0.33, 0.32, 0.31, 0.29, 0.28, 0.27]
	for s in sizes:
		_get_rounded_cube_mesh(s * 0.96, s * 0.14)
	# Pre-generate Six's dice pip textures once so transforming to 6 never runs CPU pixel loops mid-race
	var dice_colors: Array[Color] = [Color("#7E57C2"), Color("#5C6BC0")]
	for dc in dice_colors:
		for dots in range(1, 7):
			_get_dice_texture_static(dc, dots)


static func clear_caches() -> void:
	_mesh_cache.clear()
	_tex_cache.clear()
	_shared_pixar_shader = null
	_prewarmed = false


func _init(p_id: int = 4, p_block_size: float = 0.42) -> void:
	numberblock_id = clampi(p_id, 1, 20)
	block_size = p_block_size
	_base_block_size = p_block_size
	_phase = float(numberblock_id) * 0.93


func _ready() -> void:
	if _body_root == null:
		build(numberblock_id, block_size)


func build(p_id: int, p_block_size: float = -1.0) -> void:
	numberblock_id = clampi(p_id, 1, 20)
	if p_block_size > 0.0:
		_base_block_size = p_block_size
		block_size = p_block_size
	array_cols = 0
	array_rows = 0
	_phase = float(numberblock_id) * 0.93
	if _shared_pixar_shader == null and ResourceLoader.exists("res://shaders/pixar_block_sss.gdshader"):
		_shared_pixar_shader = load("res://shaders/pixar_block_sss.gdshader") as Shader
	_pixar_shader = _shared_pixar_shader
	_rebuild()


func set_array_layout(cols: int, rows: int) -> void:
	if cols <= 0 or rows <= 0 or cols * rows != numberblock_id:
		if array_cols == 0 and array_rows == 0:
			return
		array_cols = 0
		array_rows = 0
		_rebuild()
		return
	if array_cols == cols and array_rows == rows:
		return
	array_cols = cols
	array_rows = rows
	_rebuild()


func get_array_layouts() -> Array[Vector2i]:
	var layouts: Array[Vector2i] = []
	var seen: Dictionary = {}
	var spec: Dictionary = _get_spec_safe(numberblock_id)
	var default_cols: int = int(spec.get("columns", 1))
	var default_rows: int = int(spec.get("rows", numberblock_id))
	if default_cols * default_rows == numberblock_id:
		var def_v := Vector2i(default_cols, default_rows)
		layouts.append(def_v)
		seen[def_v] = true
	for r in range(1, numberblock_id + 1):
		if numberblock_id % r == 0:
			var c: int = numberblock_id / r
			if c <= 10 and r <= 10:
				var v := Vector2i(c, r)
				if not seen.has(v):
					layouts.append(v)
					seen[v] = true
	if layouts.is_empty():
		layouts.append(Vector2i(1, numberblock_id))
	return layouts


func set_anim_state(state: String) -> void:
	if anim_state == state and anim_mode == state:
		return
	anim_state = state
	anim_mode = state
	_update_mouth_expression()
	_update_brow_pose(_steer_look)


func set_look_yaw(rel_yaw: float) -> void:
	_look_yaw = clampf(rel_yaw, -0.85, 0.85)


func _update_brow_pose(steer_norm: float) -> void:
	for b in _brows:
		var node: MeshInstance3D = b.get("node") as MeshInstance3D
		if not is_instance_valid(node):
			continue
		var base_y: float = float(b.get("base_y", node.position.y))
		var base_rot: float = float(b.get("base_rot", 0.0))
		var side: float = float(b.get("side", 0.0))
		var dy: float = 0.0
		var drot: float = 0.0
		match anim_state:
			"airborne", "bump", "sneeze", "hop":
				dy = block_size * 0.070
				drot = side * 0.24
			"boost":
				dy = -block_size * 0.024
				drot = -side * 0.26
			"drift":
				dy = -block_size * 0.015
				drot = -side * 0.16 + steer_norm * 0.14
			"celebrate", "happy", "wave":
				dy = block_size * 0.042
				drot = side * 0.14
		node.position.y = lerpf(node.position.y, base_y + dy, 0.28)
		node.rotation.z = lerpf(node.rotation.z, base_rot + drot, 0.28)


func highlight_block(idx: int) -> void:
	_highlighted_idx = idx
	for i in range(_block_materials.size()):
		var mat: Material = _block_materials[i]
		if mat == null:
			continue
		if mat is ShaderMaterial:
			var sm := mat as ShaderMaterial
			var base_c: Color = _block_base_colors[i] if i < _block_base_colors.size() else Color.WHITE
			if i == idx:
				sm.set_shader_parameter("albedo_color", base_c.lerp(Color("#FFD54F"), 0.55))
				sm.set_shader_parameter("rim_strength", 0.48)
			else:
				sm.set_shader_parameter("albedo_color", base_c)
				sm.set_shader_parameter("rim_strength", 0.16)
		elif mat is StandardMaterial3D:
			var std := mat as StandardMaterial3D
			if i == idx:
				std.emission_enabled = true
				std.emission = Color("#FFD54F")
				std.emission_energy_multiplier = 1.65
			else:
				std.emission_enabled = false
				std.emission_energy_multiplier = 0.0


func get_block_count() -> int:
	return _block_meshes.size()


func update_anim(dt: float, speed_norm: float = 0.0, steer_norm: float = 0.0) -> void:
	_phase += dt * (2.6 + speed_norm * 7.5)
	_steer_look = lerpf(_steer_look, clampf(steer_norm, -1.0, 1.0), clampf(dt * 9.0, 0.0, 1.0))
	_smoothed_look_yaw = lerpf(_smoothed_look_yaw, _look_yaw, clampf(dt * 8.5, 0.0, 1.0))

	# Blinking logic
	_blink_timer -= dt
	if _blink_timer <= 0.0:
		_blink_duration = 0.14
		_blink_timer = randf_range(2.2, 4.6)

	var lid_scale_y: float = 0.05
	if _blink_duration > 0.0:
		_blink_duration -= dt
		var b_t: float = clampf(1.0 - absf(_blink_duration / 0.07 - 1.0), 0.0, 1.0)
		lid_scale_y = lerpf(0.05, 1.02, b_t)
	elif anim_state == "sneeze":
		lid_scale_y = 0.85
	elif anim_state == "boost":
		lid_scale_y = 0.18
	elif anim_state in ["celebrate", "happy", "wave"]:
		lid_scale_y = 0.12

	for lid in _eyelids:
		if is_instance_valid(lid):
			lid.scale.y = lid_scale_y

	_update_brow_pose(_steer_look)

	# Eye steer & nearby look-at tracking
	var pupil_look: float = clampf(_steer_look + _smoothed_look_yaw * 1.15, -1.25, 1.25)
	for entry in _pupils:
		var p_node: MeshInstance3D = entry.get("node") as MeshInstance3D
		if is_instance_valid(p_node):
			var base_x: float = float(entry.get("base_x", 0.0))
			p_node.position.x = base_x + pupil_look * block_size * 0.044

	if is_instance_valid(_face_root):
		var look_damp: float = clampf(dt * 8.5, 0.0, 1.0)
		_face_root.rotation.y = lerpf(_face_root.rotation.y, _smoothed_look_yaw * 0.16, look_damp)
		_face_root.position.x = lerpf(_face_root.position.x, _face_base_pos.x + _smoothed_look_yaw * block_size * 0.045, look_damp)

	# Body & limb animation
	if is_instance_valid(_body_root):
		var bounce_y: float = 0.0
		var tilt_x: float = 0.0
		var tilt_z: float = -_steer_look * 0.12
		if anim_state == "racing":
			bounce_y = absf(sin(_phase * 1.4)) * block_size * 0.08 * (0.35 + speed_norm)
			tilt_x = 0.06 * speed_norm
		elif anim_state == "walk":
			var stride_amp: float = clampf(0.35 + speed_norm, 0.25, 1.2)
			bounce_y = absf(sin(_phase * 1.85)) * block_size * 0.14 * stride_amp
			tilt_x = 0.07 * clampf(speed_norm, 0.2, 1.0)
			tilt_z = sin(_phase * 1.85) * 0.055 * stride_amp
		elif anim_state == "wave":
			bounce_y = absf(sin(_phase * 1.35)) * block_size * 0.06
			tilt_z = sin(_phase * 0.9) * 0.05
		elif anim_state == "hop":
			bounce_y = absf(sin(_phase * 2.2)) * block_size * 0.30 + block_size * 0.08
			tilt_x = -0.10
		elif anim_state == "drift":
			bounce_y = absf(sin(_phase * 1.6)) * block_size * 0.06
			tilt_x = 0.04
			tilt_z = -_steer_look * 0.24
		elif anim_state == "boost":
			bounce_y = absf(sin(_phase * 2.0)) * block_size * 0.05
			tilt_x = -0.11
			tilt_z = -_steer_look * 0.14
		elif anim_state == "airborne":
			bounce_y = sin(_phase * 1.5) * block_size * 0.06 + block_size * 0.08
			tilt_x = -0.14
			tilt_z = -_steer_look * 0.10
		elif anim_state in ["celebrate", "happy"]:
			bounce_y = absf(sin(_phase * 2.2)) * block_size * 0.24
			tilt_z = sin(_phase * 1.1) * 0.12
		elif anim_state == "sneeze":
			tilt_x = -0.26 + sin(_phase * 12.0) * 0.06
			bounce_y = absf(sin(_phase * 6.0)) * block_size * 0.06
		elif anim_state == "bump":
			tilt_x = -0.18
			tilt_z = sin(_phase * 9.0) * 0.18
		else:
			bounce_y = sin(_phase * 0.85) * block_size * 0.03

		_body_root.position.y = bounce_y
		_body_root.rotation.x = lerpf(_body_root.rotation.x, tilt_x, clampf(dt * 12.0, 0.0, 1.0))
		_body_root.rotation.z = lerpf(_body_root.rotation.z, tilt_z, clampf(dt * 12.0, 0.0, 1.0))

	# Arms
	var damp_arm: float = clampf(dt * 14.0, 0.0, 1.0)
	if is_instance_valid(_left_arm) and is_instance_valid(_right_arm):
		if anim_state == "celebrate":
			_left_arm.rotation.z = lerpf(_left_arm.rotation.z, 2.35 + sin(_phase * 3.0) * 0.28, damp_arm)
			_right_arm.rotation.z = lerpf(_right_arm.rotation.z, -2.35 - sin(_phase * 3.0) * 0.28, damp_arm)
			_left_arm.rotation.x = 0.15
			_right_arm.rotation.x = 0.15
		elif anim_state == "happy":
			_left_arm.rotation.z = lerpf(_left_arm.rotation.z, -2.25 - sin(_phase * 3.0) * 0.28, damp_arm)
			_right_arm.rotation.z = lerpf(_right_arm.rotation.z, 2.25 + sin(_phase * 3.0) * 0.28, damp_arm)
			_left_arm.rotation.x = 0.18
			_right_arm.rotation.x = 0.18
		elif anim_state == "wave":
			_left_arm.rotation.z = lerpf(_left_arm.rotation.z, -0.18, damp_arm)
			_left_arm.rotation.x = lerpf(_left_arm.rotation.x, sin(_phase * 0.9) * 0.08, damp_arm)
			_right_arm.rotation.z = lerpf(_right_arm.rotation.z, 2.22 + sin(_phase * 3.8) * 0.34, damp_arm)
			_right_arm.rotation.x = lerpf(_right_arm.rotation.x, 0.28, damp_arm)
		elif anim_state == "hop":
			_left_arm.rotation.z = lerpf(_left_arm.rotation.z, -1.95 - absf(sin(_phase * 2.2)) * 0.30, damp_arm)
			_right_arm.rotation.z = lerpf(_right_arm.rotation.z, 1.95 + absf(sin(_phase * 2.2)) * 0.30, damp_arm)
			_left_arm.rotation.x = lerpf(_left_arm.rotation.x, 0.22, damp_arm)
			_right_arm.rotation.x = lerpf(_right_arm.rotation.x, 0.22, damp_arm)
		elif anim_state == "walk":
			var swing_amp: float = clampf(0.35 + speed_norm, 0.25, 1.15)
			_left_arm.rotation.z = lerpf(_left_arm.rotation.z, -0.22, damp_arm)
			_right_arm.rotation.z = lerpf(_right_arm.rotation.z, 0.22, damp_arm)
			_left_arm.rotation.x = lerpf(_left_arm.rotation.x, sin(_phase * 1.85) * 0.68 * swing_amp, damp_arm)
			_right_arm.rotation.x = lerpf(_right_arm.rotation.x, -sin(_phase * 1.85) * 0.68 * swing_amp, damp_arm)
		elif anim_state == "airborne":
			_left_arm.rotation.z = lerpf(_left_arm.rotation.z, 1.95 + sin(_phase * 2.2) * 0.18, damp_arm)
			_right_arm.rotation.z = lerpf(_right_arm.rotation.z, -1.95 - sin(_phase * 2.2) * 0.18, damp_arm)
			_left_arm.rotation.x = 0.22
			_right_arm.rotation.x = 0.22
		elif anim_state == "bump":
			_left_arm.rotation.z = 1.65 + sin(_phase * 8.0) * 0.4
			_right_arm.rotation.z = -1.65 - sin(_phase * 8.0) * 0.4
		elif anim_state in ["racing", "drift", "boost"]:
			# Hands reaching forward toward steering wheel / handlebars!
			_left_arm.rotation.z = 0.36
			_right_arm.rotation.z = -0.36
			_left_arm.rotation.x = 0.52 + _steer_look * 0.24
			_right_arm.rotation.x = 0.52 - _steer_look * 0.24
		else:
			_left_arm.rotation.z = lerpf(_left_arm.rotation.z, 0.42 + sin(_phase * 0.9) * 0.08, damp_arm)
			_right_arm.rotation.z = lerpf(_right_arm.rotation.z, -0.42 - sin(_phase * 0.9) * 0.08, damp_arm)
			_left_arm.rotation.x = lerpf(_left_arm.rotation.x, sin(_phase * 0.8) * 0.08, damp_arm)
			_right_arm.rotation.x = lerpf(_right_arm.rotation.x, -sin(_phase * 0.8) * 0.08, damp_arm)

	# Legs (pedaling / walking / hopping motion)
	if is_instance_valid(_left_leg) and is_instance_valid(_right_leg):
		var base_leg_y: float = block_size * 0.06
		if anim_state in ["racing", "drift", "boost"]:
			_left_leg.rotation.x = sin(_phase * 2.1) * 0.48
			_right_leg.rotation.x = -sin(_phase * 2.1) * 0.48
			_left_leg.position.y = base_leg_y
			_right_leg.position.y = base_leg_y
		elif anim_state == "walk":
			var leg_amp: float = clampf(0.35 + speed_norm, 0.25, 1.15)
			_left_leg.rotation.x = lerpf(_left_leg.rotation.x, -sin(_phase * 1.85) * 0.64 * leg_amp, damp_arm)
			_right_leg.rotation.x = lerpf(_right_leg.rotation.x, sin(_phase * 1.85) * 0.64 * leg_amp, damp_arm)
			_left_leg.position.y = base_leg_y + maxf(0.0, -sin(_phase * 1.85)) * block_size * 0.08
			_right_leg.position.y = base_leg_y + maxf(0.0, sin(_phase * 1.85)) * block_size * 0.08
		elif anim_state == "hop":
			var tuck: float = absf(sin(_phase * 2.2))
			_left_leg.rotation.x = lerpf(_left_leg.rotation.x, -0.58 * tuck, damp_arm)
			_right_leg.rotation.x = lerpf(_right_leg.rotation.x, -0.58 * tuck, damp_arm)
			_left_leg.position.y = base_leg_y + block_size * 0.14 * tuck
			_right_leg.position.y = base_leg_y + block_size * 0.14 * tuck
		elif anim_state in ["celebrate", "happy"]:
			_left_leg.rotation.x = sin(_phase * 2.8) * 0.28
			_right_leg.rotation.x = -sin(_phase * 2.8) * 0.28
			_left_leg.position.y = base_leg_y
			_right_leg.position.y = base_leg_y
		elif anim_state == "wave":
			_left_leg.rotation.x = lerpf(_left_leg.rotation.x, sin(_phase * 1.2) * 0.10, clampf(dt * 8.0, 0.0, 1.0))
			_right_leg.rotation.x = lerpf(_right_leg.rotation.x, -sin(_phase * 1.2) * 0.10, clampf(dt * 8.0, 0.0, 1.0))
			_left_leg.position.y = base_leg_y
			_right_leg.position.y = base_leg_y
		else:
			_left_leg.rotation.x = lerpf(_left_leg.rotation.x, 0.0, clampf(dt * 8.0, 0.0, 1.0))
			_right_leg.rotation.x = lerpf(_right_leg.rotation.x, 0.0, clampf(dt * 8.0, 0.0, 1.0))
			_left_leg.position.y = lerpf(_left_leg.position.y, base_leg_y, clampf(dt * 8.0, 0.0, 1.0))
			_right_leg.position.y = lerpf(_right_leg.position.y, base_leg_y, clampf(dt * 8.0, 0.0, 1.0))

	# Eight's tentacles wave!
	for t_entry in _tentacles:
		var piv: Node3D = t_entry.get("pivot") as Node3D
		if is_instance_valid(piv):
			var side: float = float(t_entry.get("side", 1.0))
			var idx: int = int(t_entry.get("index", 0))
			piv.rotation.z = side * (0.45 + 0.25 * sin(_phase * 1.8 + float(idx) * 0.8))

	# Eighteen's speed bolt wings flutter
	for w_i in range(_speed_wings.size()):
		var w_node: Node3D = _speed_wings[w_i]
		if is_instance_valid(w_node):
			var side_sign: float = -1.0 if w_i == 0 else 1.0
			w_node.rotation.y = side_sign * (0.25 + 0.14 * sin(_phase * 2.4))

	# Floating numberling gentle bob
	if is_instance_valid(_numberling):
		_numberling.position.y = _base_numberling_y + sin(_phase * 1.1) * block_size * 0.07


func _clear_children() -> void:
	for c in get_children():
		remove_child(c)
		c.queue_free()
	_block_meshes.clear()
	_block_materials.clear()
	_block_base_colors.clear()
	_block_base_borders.clear()
	_block_has_borders.clear()
	_eyelids.clear()
	_pupils.clear()
	_tentacles.clear()
	_speed_wings.clear()
	_brows.clear()
	_body_root = null
	_face_root = null
	_accessory_root = null
	_back_root = null
	_left_arm = null
	_right_arm = null
	_left_leg = null
	_right_leg = null
	_numberling = null
	_mouth_smile = null
	_mouth_open = null
	_mouth_grin = null
	_face_base_pos = Vector3.ZERO


func _rebuild() -> void:
	_clear_children()

	var spec: Dictionary = _get_spec_safe(numberblock_id)
	var primary_color: Color = _to_color(spec.get("primary_color", Color("#E53935")))
	var accent_color: Color = _to_color(spec.get("accent_color", Color("#FFFFFF")))
	var accessory: String = _resolve_accessory(numberblock_id, str(spec.get("accessory", "")))

	var blocks: Array = _resolve_blocks(spec)
	if array_cols > 0 and array_rows > 0 and (array_cols >= 5 or array_rows >= 6):
		block_size = minf(_base_block_size, 0.34)
	else:
		block_size = _base_block_size

	var min_x: float = 0.0
	var max_x: float = 0.0
	var min_y: float = 0.0
	var max_y: float = 0.0
	var min_z: float = 0.0
	var max_z: float = 0.0
	if not blocks.is_empty():
		min_x = float(blocks[0].x)
		max_x = float(blocks[0].x)
		min_y = float(blocks[0].y)
		max_y = float(blocks[0].y)
		min_z = float(blocks[0].z)
		max_z = float(blocks[0].z)
		for b in blocks:
			min_x = minf(min_x, float(b.x))
			max_x = maxf(max_x, float(b.x))
			min_y = minf(min_y, float(b.y))
			max_y = maxf(max_y, float(b.y))
			min_z = minf(min_z, float(b.z))
			max_z = maxf(max_z, float(b.z))

	var center_offset_x: float = (min_x + max_x) * 0.5
	span_cols = maxi(1, roundi(max_x - min_x + 1.0))
	var row_count: int = maxi(1, roundi(max_y - min_y + 1.0))
	total_height = float(row_count) * block_size

	_body_root = Node3D.new()
	_body_root.name = "BodyRoot"
	add_child(_body_root)

	var cube_extent: float = block_size * 0.96
	var cube_radius: float = block_size * 0.14
	var cube_mesh: ArrayMesh = _get_rounded_cube_mesh(cube_extent, cube_radius)

	var block_colors: Array = spec.get("block_colors", [])
	for i in range(blocks.size()):
		var b: Dictionary = blocks[i]
		var col_c: Color = _to_color(b.get("color", primary_color))
		if i < block_colors.size() and array_cols == 0:
			col_c = _to_color(block_colors[i])
		var border_c: Color = _to_color(b.get("border_color", Color(0, 0, 0, 0)))
		var has_border: bool = bool(b.get("has_border", b.has("border_color") and border_c.a > 0.05))
		var dice_dots: int = int(b.get("dice_dots", 0))

		var mat: Material = _create_block_material(col_c, has_border, border_c, dice_dots)
		var mi := MeshInstance3D.new()
		mi.mesh = cube_mesh
		mi.material_override = mat
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		mi.position = Vector3(
			(float(b.x) - center_offset_x) * block_size,
			(float(b.y) - min_y + 0.5) * block_size,
			float(b.z) * block_size
		)
		_body_root.add_child(mi)
		_block_meshes.append(mi)
		_block_materials.append(mat)
		_block_base_colors.append(col_c)
		_block_base_borders.append(border_c)
		_block_has_borders.append(has_border)

	# Compute top-row geometry for face & hat placement
	var top_blocks: Array = []
	for b in blocks:
		if absf(float(b.y) - max_y) < 0.05:
			top_blocks.append(b)

	var min_top_x: float = 0.0
	var max_top_x: float = 0.0
	var top_front_z: float = 0.0
	if not top_blocks.is_empty():
		min_top_x = float(top_blocks[0].x) - center_offset_x
		max_top_x = min_top_x
		top_front_z = float(top_blocks[0].z)
		for tb in top_blocks:
			var tx: float = float(tb.x) - center_offset_x
			min_top_x = minf(min_top_x, tx)
			max_top_x = maxf(max_top_x, tx)
			top_front_z = maxf(top_front_z, float(tb.z))

	var top_center_x: float = (min_top_x + max_top_x) * 0.5
	var top_span_cols: int = maxi(1, roundi(max_top_x - min_top_x + 1.0))

	var face_x: float = top_center_x * block_size
	var face_z: float = (top_front_z + 0.495) * block_size
	var face_y: float = 0.0
	if row_count == 1:
		face_y = block_size * 0.5
	elif row_count == 2:
		face_y = block_size * 1.46
	elif top_span_cols == 1 and row_count >= 4:
		face_y = (max_y - min_y + 0.48) * block_size
	else:
		face_y = (max_y - min_y + 0.38) * block_size

	_face_root = Node3D.new()
	_face_root.name = "FaceRoot"
	_face_base_pos = Vector3(face_x, face_y, face_z)
	_face_root.position = _face_base_pos
	_body_root.add_child(_face_root)
	_build_face(numberblock_id, top_span_cols, primary_color)

	_accessory_root = Node3D.new()
	_accessory_root.name = "AccessoryRoot"
	_body_root.add_child(_accessory_root)
	_build_accessory(
		numberblock_id,
		accessory,
		top_span_cols,
		span_cols,
		top_center_x * block_size,
		face_y,
		face_z,
		(max_z + 0.495) * block_size,
		primary_color,
		accent_color
	)

	_back_root = Node3D.new()
	_back_root.name = "BackRoot"
	_body_root.add_child(_back_root)
	_build_back_details(
		numberblock_id,
		span_cols,
		(min_z - 0.492) * block_size,
		primary_color,
		accent_color
	)

	_build_arms(numberblock_id, span_cols, primary_color)
	_build_legs(numberblock_id, span_cols, primary_color)

	# Floating 3D Numberling above head
	var headroom: float = block_size * 0.62
	if accessory == "top-hat":
		headroom = block_size * 1.32
	elif accessory in ["jester-hat", "big-square", "crazy-shapes", "rainbow"]:
		headroom = block_size * 1.05
	elif accessory in ["skater-helmet", "painter-beret", "soccer-fan"]:
		headroom = block_size * 0.92

	_base_numberling_y = total_height + headroom
	_numberling = Label3D.new()
	_numberling.name = "Numberling"
	_numberling.text = str(numberblock_id)
	_numberling.font_size = roundi(clampf(block_size * 185.0, 54.0, 92.0))
	_numberling.outline_size = 14
	_numberling.outline_modulate = Color("#1B2234")
	_numberling.modulate = Color("#FFFFFF") if primary_color.get_luminance() > 0.78 else primary_color.lightened(0.18)
	_numberling.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	_numberling.pixel_size = 0.0052
	_numberling.position = Vector3(top_center_x * block_size, _base_numberling_y, 0.0)
	add_child(_numberling)

	_update_mouth_expression()
	if _highlighted_idx >= 0:
		highlight_block(_highlighted_idx)


func _build_face(id: int, cols: int, primary_color: Color) -> void:
	_brows.clear()
	_mouth_grin = null
	var s: float = block_size
	var white_mat := _make_glossy_mat(Color("#FFFFFF"), 0.14, 0.7)
	var pupil_mat := _make_glossy_mat(Color("#1A1E29"), 0.08, 0.85)
	var shine_mat := StandardMaterial3D.new()
	shine_mat.albedo_color = Color("#FFFFFF")
	shine_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	var rim_mat := _make_glossy_mat(Color("#E53935") if id == 10 else Color("#1E2430"), 0.35, 0.25)
	var lid_color: Color = Color("#E53935") if id == 10 else primary_color
	var lid_mat := _make_glossy_mat(lid_color, 0.28, 0.45)

	if id == 1:
		var eye_g := Node3D.new()
		eye_g.position = Vector3(0.0, s * 0.08, 0.0)
		_face_root.add_child(eye_g)
		_add_eye_assembly(eye_g, s * 0.19, 0.0, white_mat, pupil_mat, shine_mat, rim_mat, lid_mat)
	else:
		var spread: float = s * 0.21
		if cols >= 4:
			spread = s * 0.42
		elif cols == 3:
			spread = s * 0.34
		elif cols == 2:
			spread = s * 0.25
		var eye_r: float = s * (0.145 if cols >= 3 else 0.132)
		var eye_y: float = s * 0.095
		for side in [-1.0, 1.0]:
			var eye_g := Node3D.new()
			eye_g.position = Vector3(side * spread, eye_y, 0.0)
			_face_root.add_child(eye_g)
			_add_eye_assembly(eye_g, eye_r, -side * s * 0.01, white_mat, pupil_mat, shine_mat, rim_mat, lid_mat)

	# Eyebrows (Four gets iconic thick green square eyebrows)
	var brow_color: Color = Color("#1B5E20") if id == 4 else Color("#232938")
	var brow_mat := _make_glossy_mat(brow_color, 0.35, 0.2)
	if id == 1:
		var brow := _make_box_mesh(Vector3(s * 0.32, s * 0.065, s * 0.045), brow_mat)
		brow.position = Vector3(0.0, s * 0.31, s * 0.025)
		_face_root.add_child(brow)
		_brows.append({"node": brow, "base_y": brow.position.y, "base_rot": 0.0, "side": 0.0})
	else:
		var b_spread: float = s * (0.38 if cols >= 3 else 0.24)
		var b_thick: float = s * (0.095 if id == 4 else 0.052)
		for side in [-1.0, 1.0]:
			var brow := _make_box_mesh(Vector3(s * 0.24, b_thick, s * 0.045), brow_mat)
			brow.position = Vector3(side * b_spread, s * 0.28, s * 0.025)
			var b_rot: float = side * (-0.08 if id == 4 else 0.12)
			brow.rotation.z = b_rot
			_face_root.add_child(brow)
			_brows.append({"node": brow, "base_y": brow.position.y, "base_rot": b_rot, "side": side})

	# Smile mouth (made of small glossy capsules along an arc)
	var smile_r: float = s * (0.145 if id == 1 else (0.20 if cols >= 3 else 0.155))
	var smile_y: float = -s * 0.115
	var mouth_mat := _make_glossy_mat(Color("#2B1B24"), 0.32, 0.25)
	var tongue_mat := _make_glossy_mat(Color("#FF6B8B"), 0.25, 0.35)

	_mouth_smile = Node3D.new()
	_mouth_smile.position = Vector3(0.0, smile_y, s * 0.018)
	_face_root.add_child(_mouth_smile)

	var arc_segs: int = 7
	for k in range(arc_segs + 1):
		var t: float = float(k) / float(arc_segs)
		var ang: float = lerpf(PI * 0.15, PI * 0.85, t)
		var dot := _make_sphere_mesh(s * 0.028, mouth_mat)
		dot.position = Vector3(cos(ang) * smile_r, -sin(ang) * smile_r * 0.72, 0.0)
		_mouth_smile.add_child(dot)

	var tongue := _make_sphere_mesh(s * 0.044, tongue_mat)
	tongue.scale = Vector3(1.2, 0.65, 0.5)
	tongue.position = Vector3(0.0, -smile_r * 0.56, s * 0.012)
	_mouth_smile.add_child(tongue)

	# Open / surprised / airborne O-mouth
	_mouth_open = Node3D.new()
	_mouth_open.position = Vector3(0.0, smile_y - s * 0.04, s * 0.022)
	_face_root.add_child(_mouth_open)
	var open_cavity := _make_sphere_mesh(s * 0.095, mouth_mat)
	open_cavity.scale = Vector3(1.15, 0.92, 0.45)
	_mouth_open.add_child(open_cavity)
	var open_tongue := _make_sphere_mesh(s * 0.055, tongue_mat)
	open_tongue.scale = Vector3(1.1, 0.65, 0.5)
	open_tongue.position = Vector3(0.0, -s * 0.036, s * 0.022)
	_mouth_open.add_child(open_tongue)
	_mouth_open.visible = false

	# Wide ecstatic grin mouth (for boost / drift / celebrate)
	_mouth_grin = Node3D.new()
	_mouth_grin.position = Vector3(0.0, smile_y - s * 0.02, s * 0.022)
	_face_root.add_child(_mouth_grin)
	var grin_w: float = smile_r * 1.18
	var grin_backing := _make_sphere_mesh(s * 0.085, mouth_mat)
	grin_backing.scale = Vector3(1.65, 0.85, 0.36)
	_mouth_grin.add_child(grin_backing)
	var grin_teeth := _make_box_mesh(Vector3(grin_w * 1.15, s * 0.048, s * 0.032), white_mat)
	grin_teeth.position = Vector3(0.0, s * 0.026, s * 0.018)
	_mouth_grin.add_child(grin_teeth)
	var grin_tongue := _make_sphere_mesh(s * 0.052, tongue_mat)
	grin_tongue.scale = Vector3(1.25, 0.6, 0.45)
	grin_tongue.position = Vector3(0.0, -s * 0.032, s * 0.020)
	_mouth_grin.add_child(grin_tongue)
	_mouth_grin.visible = false

	# Rosy cheeks
	var cheek_color: Color = Color("#FF8A80") if (id == 1 or id == 8) else Color("#FF7EB6")
	var cheek_mat := StandardMaterial3D.new()
	cheek_mat.albedo_color = Color(cheek_color.r, cheek_color.g, cheek_color.b, 0.82)
	cheek_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	cheek_mat.roughness = 0.4
	var cheek_spread: float = s * 0.29
	if cols >= 4:
		cheek_spread = s * 0.60
	elif cols == 3:
		cheek_spread = s * 0.48
	elif cols >= 2:
		cheek_spread = s * 0.36
	for side in [-1.0, 1.0]:
		var cheek := _make_sphere_mesh(s * 0.052, cheek_mat)
		cheek.scale = Vector3(1.25, 0.8, 0.32)
		cheek.position = Vector3(side * cheek_spread, -s * 0.13, s * 0.014)
		_face_root.add_child(cheek)


func _add_eye_assembly(
	parent_node: Node3D,
	eye_r: float,
	pupil_base_x: float,
	white_mat: Material,
	pupil_mat: Material,
	shine_mat: Material,
	rim_mat: Material,
	lid_mat: Material
) -> void:
	var rim_mesh := TorusMesh.new()
	rim_mesh.inner_radius = eye_r * 0.92
	rim_mesh.outer_radius = eye_r * 1.12
	rim_mesh.rings = 18
	rim_mesh.ring_segments = 8
	var rim := MeshInstance3D.new()
	rim.mesh = rim_mesh
	rim.material_override = rim_mat
	rim.rotation.x = PI * 0.5
	parent_node.add_child(rim)

	var eyeball := _make_sphere_mesh(eye_r, white_mat)
	eyeball.scale = Vector3(0.96, 1.06, 0.42)
	parent_node.add_child(eyeball)

	var pupil := _make_sphere_mesh(eye_r * 0.52, pupil_mat)
	pupil.scale = Vector3(1.0, 1.0, 0.45)
	pupil.position = Vector3(pupil_base_x, -eye_r * 0.05, eye_r * 0.36)
	parent_node.add_child(pupil)
	_pupils.append({"node": pupil, "base_x": pupil_base_x})

	var shine1 := _make_sphere_mesh(eye_r * 0.17, shine_mat)
	shine1.position = Vector3(eye_r * 0.20, eye_r * 0.19, eye_r * 0.52)
	parent_node.add_child(shine1)

	var shine2 := _make_sphere_mesh(eye_r * 0.09, shine_mat)
	shine2.position = Vector3(-eye_r * 0.15, -eye_r * 0.16, eye_r * 0.52)
	parent_node.add_child(shine2)

	var lid := _make_sphere_mesh(eye_r * 1.07, lid_mat)
	lid.scale = Vector3(1.02, 0.05, 0.52)
	lid.position = Vector3(0.0, eye_r * 0.12, eye_r * 0.08)
	parent_node.add_child(lid)
	_eyelids.append(lid)


func _update_mouth_expression() -> void:
	if _mouth_smile == null or _mouth_open == null:
		return
	var show_open: bool = anim_state in ["bump", "sneeze", "airborne"]
	var show_grin: bool = anim_state in ["celebrate", "boost", "drift", "happy", "wave", "hop"] and _mouth_grin != null
	_mouth_open.visible = show_open
	if _mouth_grin != null:
		_mouth_grin.visible = show_grin and not show_open
	_mouth_smile.visible = not show_open and not show_grin


func _build_accessory(
	id: int,
	accessory: String,
	top_cols: int,
	overall_cols: int,
	top_cx: float,
	face_y: float,
	face_z: float,
	front_z: float,
	primary_color: Color,
	accent_color: Color
) -> void:
	var s: float = block_size
	var top_y: float = total_height

	match accessory:
		"glasses":
			var purple_mat := _make_glossy_mat(Color("#8E24AA"), 0.18, 0.7)
			var lens_mat := StandardMaterial3D.new()
			lens_mat.albedo_color = Color(0.78, 0.95, 1.0, 0.45)
			lens_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			lens_mat.roughness = 0.08
			var spread: float = s * 0.22
			for side in [-1.0, 1.0]:
				var torus := TorusMesh.new()
				torus.inner_radius = s * 0.13
				torus.outer_radius = s * 0.185
				var frame := MeshInstance3D.new()
				frame.mesh = torus
				frame.material_override = purple_mat
				frame.rotation.x = PI * 0.5
				frame.position = Vector3(top_cx + side * spread, face_y + s * 0.095, face_z + s * 0.055)
				_accessory_root.add_child(frame)
				var lens := _make_sphere_mesh(s * 0.135, lens_mat)
				lens.scale = Vector3(1.0, 1.0, 0.12)
				lens.position = frame.position
				_accessory_root.add_child(lens)
			var bridge := _make_box_mesh(Vector3(s * 0.14, s * 0.04, s * 0.04), purple_mat)
			bridge.position = Vector3(top_cx, face_y + s * 0.10, face_z + s * 0.055)
			_accessory_root.add_child(bridge)

		"jester-hat":
			var red_mat := _make_glossy_mat(Color("#E53935"), 0.2, 0.65)
			var gold_mat := _make_glossy_mat(Color("#FFD54F"), 0.18, 0.85, 0.35)
			var band := _make_box_mesh(Vector3(s * 0.94, s * 0.14, s * 0.94), red_mat)
			band.position = Vector3(top_cx, top_y + s * 0.04, 0.0)
			_accessory_root.add_child(band)
			var prongs: Array = [
				{"x": -s * 0.32, "rz": 0.44, "h": s * 0.56},
				{"x": 0.0, "rz": 0.0, "h": s * 0.68},
				{"x": s * 0.32, "rz": -0.44, "h": s * 0.56},
			]
			for p in prongs:
				var piv := Node3D.new()
				piv.position = Vector3(top_cx + float(p.x), top_y + s * 0.08, 0.0)
				piv.rotation.z = float(p.rz)
				_accessory_root.add_child(piv)
				var cone_m := CylinderMesh.new()
				cone_m.top_radius = 0.01
				cone_m.bottom_radius = s * 0.13
				cone_m.height = float(p.h)
				var cone := MeshInstance3D.new()
				cone.mesh = cone_m
				cone.material_override = red_mat
				cone.position.y = float(p.h) * 0.5
				piv.add_child(cone)
				var bell := _make_sphere_mesh(s * 0.08, gold_mat)
				bell.position.y = float(p.h) + s * 0.04
				piv.add_child(bell)

		"star-eye":
			var red_mat := _make_glossy_mat(Color("#E53935"), 0.22, 0.7)
			var star := _make_star_node(s * 0.22, s * 0.05, red_mat)
			star.position = Vector3(top_cx + s * 0.22, face_y + s * 0.10, face_z + s * 0.04)
			_accessory_root.add_child(star)
			# Five's iconic blue star glove!
			var glove := _make_star_node(s * 0.18, s * 0.06, _make_glossy_mat(Color("#1565C0"), 0.2, 0.6))
			glove.position = Vector3(-(float(overall_cols) * 0.5 + 0.36) * s, total_height * 0.48, s * 0.15)
			_accessory_root.add_child(glove)

		"rainbow":
			var arch := Node3D.new()
			arch.position = Vector3(top_cx, top_y + s * 0.02, -s * 0.05)
			_accessory_root.add_child(arch)
			for idx in range(7):
				var r_mat := _make_glossy_mat(RAINBOW_COLORS[idx], 0.18, 0.6)
				var dot := _make_sphere_mesh(s * 0.10, r_mat)
				var a: float = lerpf(0.22, PI - 0.22, float(idx) / 6.0)
				dot.position = Vector3(-cos(a) * s * 0.44, sin(a) * s * 0.44, 0.0)
				arch.add_child(dot)

		"octo-mask":
			var mask_mat := _make_glossy_mat(Color("#880E4F"), 0.2, 0.6)
			var mask_w: float = s * (0.86 if top_cols >= 2 else 0.72)
			var mask_bar := _make_box_mesh(Vector3(mask_w, s * 0.30, s * 0.06), mask_mat)
			mask_bar.position = Vector3(top_cx, face_y + s * 0.095, face_z + s * 0.03)
			_accessory_root.add_child(mask_bar)
			# 8 wiggly tentacles on sides
			var tent_mat := _make_glossy_mat(Color("#EC407A"), 0.22, 0.55)
			var half_w: float = float(overall_cols) * 0.5 * s
			for i in range(4):
				for side in [-1.0, 1.0]:
					var piv := Node3D.new()
					piv.position = Vector3(side * half_w, s * (0.45 + float(i) * 0.52), 0.0)
					_body_root.add_child(piv)
					var seg := _make_capsule_mesh(s * 0.075, s * 0.34, tent_mat)
					seg.rotation.z = PI * 0.5
					seg.position.x = side * s * 0.20
					piv.add_child(seg)
					_tentacles.append({"pivot": piv, "side": side, "index": i})

		"rocket-stars":
			var red_mat := _make_glossy_mat(Color("#E53935"), 0.18, 0.7)
			var gold_mat := _make_glossy_mat(Color("#FFD54F"), 0.18, 0.85, 0.3)
			var star_b := _make_star_node(s * 0.20, s * 0.05, red_mat)
			star_b.position = Vector3(top_cx, top_y - s * 0.55, front_z + s * 0.04)
			_accessory_root.add_child(star_b)
			var crest := _make_star_node(s * 0.16, s * 0.05, gold_mat)
			crest.position = Vector3(top_cx, top_y + s * 0.18, 0.0)
			_accessory_root.add_child(crest)

		"soccer-fan":
			var band_mat := _make_glossy_mat(Color("#E53935"), 0.22, 0.6)
			var band := _make_box_mesh(Vector3(float(top_cols) * s * 0.98, s * 0.16, s * 1.02), band_mat)
			band.position = Vector3(top_cx, top_y - s * 0.12, 0.0)
			_accessory_root.add_child(band)
			var ball := _make_sphere_mesh(s * 0.22, _make_glossy_mat(Color("#FFFFFF"), 0.2, 0.45))
			ball.position = Vector3(top_cx + s * 0.35, top_y + s * 0.20, 0.0)
			_accessory_root.add_child(ball)

		"super-rectangle":
			var ray_mat := _make_glossy_mat(Color("#FB8C00"), 0.2, 0.7, 0.25)
			var badge := _make_star_node(s * 0.22, s * 0.05, ray_mat)
			badge.position = Vector3(top_cx, top_y + s * 0.20, 0.0)
			_accessory_root.add_child(badge)

		"skater-helmet":
			var helm_mat := _make_glossy_mat(Color("#1B5E20"), 0.16, 0.85)
			var dome := _make_sphere_mesh(s * 0.56, helm_mat)
			dome.scale = Vector3(maxf(1.0, float(top_cols) * 0.95), 0.72, 1.05)
			dome.position = Vector3(top_cx, top_y - s * 0.04, 0.0)
			_accessory_root.add_child(dome)
			var visor := _make_box_mesh(Vector3(s * 0.88, s * 0.08, s * 0.32), _make_glossy_mat(Color("#FDD835"), 0.2, 0.6))
			visor.position = Vector3(top_cx, top_y + s * 0.04, s * 0.44)
			_accessory_root.add_child(visor)

		"step-mask":
			var blue_mat := _make_glossy_mat(Color("#0277BD"), 0.18, 0.65)
			var mask_bar := _make_box_mesh(Vector3(s * 0.92, s * 0.26, s * 0.06), blue_mat)
			mask_bar.position = Vector3(top_cx, face_y + s * 0.095, face_z + s * 0.03)
			_accessory_root.add_child(mask_bar)

		"big-square":
			var crown_mat := _make_glossy_mat(Color("#7E57C2"), 0.18, 0.75)
			var sq := _make_box_mesh(Vector3(s * 0.64, s * 0.28, s * 0.64), crown_mat)
			sq.position = Vector3(top_cx, top_y + s * 0.14, 0.0)
			_accessory_root.add_child(sq)

		"painter-beret":
			var beret_mat := _make_glossy_mat(Color("#5C6BC0"), 0.28, 0.45)
			var cap := _make_sphere_mesh(s * 0.54, beret_mat)
			cap.scale = Vector3(1.18, 0.42, 1.15)
			cap.position = Vector3(top_cx + s * 0.08, top_y + s * 0.14, 0.0)
			cap.rotation.z = -0.18
			_accessory_root.add_child(cap)
			var stem := _make_box_mesh(Vector3(s * 0.08, s * 0.14, s * 0.08), beret_mat)
			stem.position = Vector3(top_cx + s * 0.12, top_y + s * 0.34, 0.0)
			_accessory_root.add_child(stem)

		"speed-bolts":
			var bolt_mat := _make_glossy_mat(Color("#FDD835"), 0.16, 0.8, 0.35)
			var half_w: float = float(overall_cols) * 0.5 * s
			for side in [-1.0, 1.0]:
				var wing_piv := Node3D.new()
				wing_piv.position = Vector3(side * (half_w + s * 0.08), total_height * 0.72, 0.0)
				_accessory_root.add_child(wing_piv)
				var bolt := _make_box_mesh(Vector3(s * 0.42, s * 0.16, s * 0.08), bolt_mat)
				bolt.position = Vector3(side * s * 0.20, 0.0, 0.0)
				bolt.rotation.z = side * 0.32
				wing_piv.add_child(bolt)
				_speed_wings.append(wing_piv)

		"top-hat":
			var hat_mat := _make_glossy_mat(Color("#1A1E29"), 0.22, 0.65)
			var band_mat := _make_glossy_mat(Color("#FB8C00"), 0.2, 0.7)
			var brim_m := CylinderMesh.new()
			brim_m.top_radius = s * 0.72
			brim_m.bottom_radius = s * 0.72
			brim_m.height = s * 0.08
			var brim := MeshInstance3D.new()
			brim.mesh = brim_m
			brim.material_override = hat_mat
			brim.position = Vector3(top_cx, top_y + s * 0.04, 0.0)
			_accessory_root.add_child(brim)

			var ribbon_m := CylinderMesh.new()
			ribbon_m.top_radius = s * 0.46
			ribbon_m.bottom_radius = s * 0.46
			ribbon_m.height = s * 0.14
			var ribbon := MeshInstance3D.new()
			ribbon.mesh = ribbon_m
			ribbon.material_override = band_mat
			ribbon.position = Vector3(top_cx, top_y + s * 0.14, 0.0)
			_accessory_root.add_child(ribbon)

			var crown_m := CylinderMesh.new()
			crown_m.top_radius = s * 0.50
			crown_m.bottom_radius = s * 0.45
			crown_m.height = s * 0.56
			var crown := MeshInstance3D.new()
			crown.mesh = crown_m
			crown.material_override = hat_mat
			crown.position = Vector3(top_cx, top_y + s * 0.46, 0.0)
			_accessory_root.add_child(crown)

		_:
			if id == 1 and accent_color.a > 0.0:
				pass


func _build_back_details(
	id: int,
	overall_cols: int,
	back_z: float,
	primary_color: Color,
	accent_color: Color
) -> void:
	if not is_instance_valid(_back_root):
		return
	var s: float = block_size
	var top_y: float = total_height
	var plate_y: float = clampf(top_y * 0.56, s * 0.50, maxf(s * 0.50, top_y - s * 0.45))
	var plate_z: float = back_z - s * 0.025

	match id:
		3:
			# Red circus scarf collar + 2 trailing scarf ribbons + glossy buttons
			var red_mat := _make_glossy_mat(Color("#E53935"), 0.20, 0.72)
			var gold_mat := _make_glossy_mat(Color("#FFD54F"), 0.16, 0.85, 0.25)
			var scarf_y: float = maxf(s * 0.90, top_y - s * 0.42)
			var scarf := _make_box_mesh(Vector3(s * 1.06, s * 0.20, s * 1.06), red_mat)
			scarf.position = Vector3(0.0, scarf_y, 0.0)
			_back_root.add_child(scarf)
			for side in [-1.0, 1.0]:
				var tail := _make_box_mesh(Vector3(s * 0.20, s * 0.58, s * 0.06), red_mat)
				tail.position = Vector3(side * s * 0.22, scarf_y - s * 0.34, back_z - s * 0.03)
				tail.rotation.z = -side * 0.24
				_back_root.add_child(tail)
			for bi in range(2):
				var btn := _make_sphere_mesh(s * 0.095, gold_mat if bi == 0 else red_mat)
				btn.scale = Vector3(1.0, 1.0, 0.45)
				btn.position = Vector3(0.0, s * (0.42 + float(bi) * 0.46), back_z - s * 0.035)
				_back_root.add_child(btn)
			plate_y = scarf_y - s * 0.18
			plate_z = back_z - s * 0.065

		4:
			# Sturdy square green backpack + shoulder straps + golden buckle
			var pack_mat := _make_glossy_mat(Color("#2E7D32"), 0.26, 0.55)
			var flap_mat := _make_glossy_mat(Color("#1B5E20"), 0.24, 0.65)
			var buckle_mat := _make_glossy_mat(Color("#FDD835"), 0.16, 0.85, 0.2)
			var pack_w: float = maxf(s * 1.32, float(overall_cols) * s * 0.72)
			var pack_h: float = minf(s * 1.24, top_y * 0.68)
			var pack_d: float = s * 0.38
			var pack_y: float = top_y * 0.48
			var pack := _make_box_mesh(Vector3(pack_w, pack_h, pack_d), pack_mat)
			pack.position = Vector3(0.0, pack_y, back_z - pack_d * 0.48)
			_back_root.add_child(pack)
			var flap := _make_box_mesh(Vector3(pack_w * 1.04, pack_h * 0.34, pack_d * 1.06), flap_mat)
			flap.position = Vector3(0.0, pack_y + pack_h * 0.34, back_z - pack_d * 0.50)
			_back_root.add_child(flap)
			var buckle := _make_box_mesh(Vector3(s * 0.26, s * 0.18, s * 0.08), buckle_mat)
			buckle.position = Vector3(0.0, pack_y + pack_h * 0.18, back_z - pack_d - s * 0.02)
			_back_root.add_child(buckle)
			for side in [-1.0, 1.0]:
				var strap := _make_box_mesh(Vector3(s * 0.16, pack_h * 0.96, s * 1.06), flap_mat)
				strap.position = Vector3(side * (pack_w * 0.38), pack_y + s * 0.04, -s * 0.04)
				_back_root.add_child(strap)
			plate_y = pack_y - pack_h * 0.14
			plate_z = back_z - pack_d - s * 0.025

		5:
			# Sky-blue star capelet + golden star emblem
			var cape_mat := _make_glossy_mat(Color("#0288D1"), 0.24, 0.60)
			var trim_mat := _make_glossy_mat(Color("#81D4FA"), 0.20, 0.70)
			var star_mat := _make_glossy_mat(Color("#FFD54F"), 0.15, 0.88, 0.32)
			var cape_piv := Node3D.new()
			cape_piv.position = Vector3(0.0, top_y * 0.86, back_z - s * 0.04)
			cape_piv.rotation.x = 0.14
			_back_root.add_child(cape_piv)
			var cape_body := _make_box_mesh(Vector3(s * 1.18, minf(s * 2.2, top_y * 0.62), s * 0.06), cape_mat)
			cape_body.position = Vector3(0.0, -minf(s * 1.1, top_y * 0.31), -s * 0.02)
			cape_piv.add_child(cape_body)
			var collar := _make_box_mesh(Vector3(s * 1.26, s * 0.18, s * 0.10), trim_mat)
			cape_piv.add_child(collar)
			var star_em := _make_star_node(s * 0.24, s * 0.05, star_mat)
			star_em.position = Vector3(0.0, -minf(s * 0.95, top_y * 0.28), -s * 0.06)
			cape_piv.add_child(star_em)
			plate_y = top_y * 0.42
			plate_z = back_z - s * 0.14

		7:
			# Vertical 7-color rainbow stripe cascading down -Z
			var seg_h: float = (top_y * 0.86) / 7.0
			for ri in range(7):
				var r_mat := _make_glossy_mat(RAINBOW_COLORS[ri], 0.18, 0.72)
				var bar := _make_box_mesh(Vector3(s * 0.46, seg_h * 0.90, s * 0.06), r_mat)
				bar.position = Vector3(0.0, s * 0.35 + (float(ri) + 0.5) * seg_h, back_z - s * 0.03)
				_back_root.add_child(bar)
			plate_y = top_y * 0.62
			plate_z = back_z - s * 0.075

		10:
			# Twin red/white rocket thrusters on -Z
			var white_mat := _make_glossy_mat(Color("#FFFFFF"), 0.18, 0.82)
			var red_mat := _make_glossy_mat(Color("#E53935"), 0.18, 0.80)
			var nozzle_mat := _make_glossy_mat(Color("#37474F"), 0.35, 0.45)
			var glow_mat := _make_glossy_mat(Color("#FFAB00"), 0.14, 0.60, 1.3)
			var pod_y: float = top_y * 0.36
			var pod_z: float = back_z - s * 0.22
			for side in [-1.0, 1.0]:
				var px: float = side * s * 0.44
				var cyl_m := CylinderMesh.new()
				cyl_m.top_radius = s * 0.21
				cyl_m.bottom_radius = s * 0.23
				cyl_m.height = s * 0.92
				var barrel := MeshInstance3D.new()
				barrel.mesh = cyl_m
				barrel.material_override = white_mat
				barrel.position = Vector3(px, pod_y, pod_z)
				_back_root.add_child(barrel)

				var cone_m := CylinderMesh.new()
				cone_m.top_radius = 0.02
				cone_m.bottom_radius = s * 0.22
				cone_m.height = s * 0.40
				var cone := MeshInstance3D.new()
				cone.mesh = cone_m
				cone.material_override = red_mat
				cone.position = Vector3(px, pod_y + s * 0.66, pod_z)
				_back_root.add_child(cone)

				var noz_m := CylinderMesh.new()
				noz_m.top_radius = s * 0.16
				noz_m.bottom_radius = s * 0.25
				noz_m.height = s * 0.22
				var noz := MeshInstance3D.new()
				noz.mesh = noz_m
				noz.material_override = nozzle_mat
				noz.position = Vector3(px, pod_y - s * 0.56, pod_z)
				_back_root.add_child(noz)

				var flame := _make_sphere_mesh(s * 0.14, glow_mat)
				flame.scale = Vector3(1.0, 1.4, 1.0)
				flame.position = Vector3(px, pod_y - s * 0.70, pod_z)
				_back_root.add_child(flame)
			plate_y = top_y * 0.78
			plate_z = back_z - s * 0.03

		12:
			# Golden Array Emblem plaque matching active or 3x4 rectangle factors
			var gold_mat := _make_glossy_mat(Color("#FACC15"), 0.16, 0.88, 0.28)
			var orange_mat := _make_glossy_mat(Color("#FB8C00"), 0.18, 0.78)
			var cols_e: int = array_cols if array_cols > 0 else 3
			var rows_e: int = array_rows if array_rows > 0 else 4
			var em_y: float = top_y * 0.46
			var em_z: float = back_z - s * 0.045
			var tile_step: float = s * 0.22
			var frame_w: float = float(cols_e) * tile_step + s * 0.18
			var frame_h: float = float(rows_e) * tile_step + s * 0.18
			var bezel := _make_box_mesh(Vector3(frame_w, frame_h, s * 0.05), gold_mat)
			bezel.position = Vector3(0.0, em_y, em_z)
			_back_root.add_child(bezel)
			for r in range(rows_e):
				for c in range(cols_e):
					var gx: float = (float(c) - float(cols_e - 1) * 0.5) * tile_step
					var gy: float = (float(r) - float(rows_e - 1) * 0.5) * tile_step
					var pip := _make_box_mesh(Vector3(tile_step * 0.76, tile_step * 0.76, s * 0.04), orange_mat)
					pip.position = Vector3(gx, em_y + gy, em_z - s * 0.032)
					_back_root.add_child(pip)
			plate_y = top_y * 0.80
			plate_z = back_z - s * 0.035

	# Rear Numberling Decal Plate on -Z (for all 1..20)
	var plate_bg_col: Color = Color("#FFFFFF") if primary_color.get_luminance() < 0.78 else Color("#1E293B")
	var plate_rim_col: Color = Color("#E53935") if id in [10, 11] else (accent_color if accent_color.a > 0.2 else primary_color.darkened(0.25))
	var plate_mat := _make_glossy_mat(plate_bg_col, 0.18, 0.75)
	var rim_mat := _make_glossy_mat(plate_rim_col, 0.20, 0.70)

	var plate_rim := _make_box_mesh(Vector3(s * 0.66, s * 0.54, s * 0.035), rim_mat)
	plate_rim.position = Vector3(0.0, plate_y, plate_z)
	_back_root.add_child(plate_rim)

	var plate_face := _make_box_mesh(Vector3(s * 0.56, s * 0.44, s * 0.04), plate_mat)
	plate_face.position = Vector3(0.0, plate_y, plate_z - s * 0.012)
	_back_root.add_child(plate_face)

	var rear_lbl := Label3D.new()
	rear_lbl.name = "RearNumberling"
	rear_lbl.text = str(id)
	rear_lbl.font_size = roundi(clampf(s * 135.0, 42.0, 68.0))
	rear_lbl.outline_size = 8
	rear_lbl.outline_modulate = Color("#0F172A")
	var txt_col: Color = Color("#FFFFFF") if plate_bg_col.get_luminance() < 0.4 else (Color("#E53935") if id in [10, 11] else primary_color.darkened(0.18))
	if txt_col.get_luminance() > 0.72 and plate_bg_col.get_luminance() > 0.72:
		txt_col = Color("#1E293B")
	rear_lbl.modulate = txt_col
	rear_lbl.pixel_size = 0.0036
	rear_lbl.rotation.y = PI
	rear_lbl.position = Vector3(0.0, plate_y, plate_z - s * 0.038)
	_back_root.add_child(rear_lbl)


func _build_arms(id: int, cols: int, primary_color: Color) -> void:
	var s: float = block_size
	var arm_color: Color = Color("#E53935") if id == 10 else primary_color
	var arm_mat := _make_glossy_mat(arm_color, 0.24, 0.55)
	var hand_mat := _make_glossy_mat(Color("#FFFFFF") if id == 10 else arm_color.lightened(0.15), 0.2, 0.6)
	var half_w: float = float(cols) * 0.5 * s
	var arm_y: float = total_height * 0.48 if total_height > s * 1.4 else s * 0.45

	_left_arm = Node3D.new()
	_left_arm.position = Vector3(-half_w - s * 0.04, arm_y, 0.0)
	_body_root.add_child(_left_arm)
	var l_limb := _make_capsule_mesh(s * 0.09, s * 0.30, arm_mat)
	l_limb.position = Vector3(-s * 0.10, -s * 0.12, 0.0)
	l_limb.rotation.z = 0.42
	_left_arm.add_child(l_limb)
	var l_hand := _make_sphere_mesh(s * 0.11, hand_mat)
	l_hand.position = Vector3(-s * 0.20, -s * 0.26, 0.0)
	_left_arm.add_child(l_hand)

	_right_arm = Node3D.new()
	_right_arm.position = Vector3(half_w + s * 0.04, arm_y, 0.0)
	_body_root.add_child(_right_arm)
	var r_limb := _make_capsule_mesh(s * 0.09, s * 0.30, arm_mat)
	r_limb.position = Vector3(s * 0.10, -s * 0.12, 0.0)
	r_limb.rotation.z = -0.42
	_right_arm.add_child(r_limb)
	var r_hand := _make_sphere_mesh(s * 0.11, hand_mat)
	r_hand.position = Vector3(s * 0.20, -s * 0.26, 0.0)
	_right_arm.add_child(r_hand)


func _build_legs(id: int, cols: int, primary_color: Color) -> void:
	var s: float = block_size
	var leg_mat := _make_glossy_mat(primary_color, 0.24, 0.55)
	var shoe_color: Color = Color("#FB8C00") if id == 2 else (Color("#E53935") if id == 10 else Color("#232938"))
	var shoe_mat := _make_glossy_mat(shoe_color, 0.18, 0.72)
	var leg_spread: float = s * (0.36 if cols >= 2 else 0.20)

	_left_leg = Node3D.new()
	_left_leg.position = Vector3(-leg_spread, s * 0.06, 0.0)
	_body_root.add_child(_left_leg)
	var l_boot := _make_box_mesh(Vector3(s * 0.22, s * 0.14, s * 0.30), shoe_mat)
	l_boot.position = Vector3(0.0, -s * 0.14, s * 0.06)
	_left_leg.add_child(l_boot)
	var l_shin := _make_capsule_mesh(s * 0.075, s * 0.16, leg_mat)
	l_shin.position = Vector3(0.0, -s * 0.06, 0.0)
	_left_leg.add_child(l_shin)

	_right_leg = Node3D.new()
	_right_leg.position = Vector3(leg_spread, s * 0.06, 0.0)
	_body_root.add_child(_right_leg)
	var r_boot := _make_box_mesh(Vector3(s * 0.22, s * 0.14, s * 0.30), shoe_mat)
	r_boot.position = Vector3(0.0, -s * 0.14, s * 0.06)
	_right_leg.add_child(r_boot)
	var r_shin := _make_capsule_mesh(s * 0.075, s * 0.16, leg_mat)
	r_shin.position = Vector3(0.0, -s * 0.06, 0.0)
	_right_leg.add_child(r_shin)


func _resolve_blocks(spec: Dictionary) -> Array:
	var spec_blocks: Array = spec.get("block_offsets", [])
	var block_colors: Array = spec.get("block_colors", [])
	var block_borders: Array = spec.get("block_borders", [])
	var primary_c: Color = _to_color(spec.get("primary_color", Color("#E53935")))

	if array_cols > 0 and array_rows > 0 and array_cols * array_rows == numberblock_id:
		var arr: Array = []
		var half_c: float = float(array_cols - 1) * 0.5
		var idx: int = 0
		for r in range(array_rows):
			for c in range(array_cols):
				var bc: Color = primary_c
				if idx < block_colors.size():
					bc = _to_color(block_colors[idx])
				var d: Dictionary = {
					"x": float(c) - half_c,
					"y": float(r),
					"z": 0.0,
					"color": bc,
					"has_border": false,
				}
				if idx < block_borders.size():
					var brd: Color = _to_color(block_borders[idx])
					if brd.a > 0.05:
						d["border_color"] = brd
						d["has_border"] = true
				elif numberblock_id >= 10 and numberblock_id <= 19 and idx < 10:
					d["color"] = Color("#FFFFFF")
					d["border_color"] = Color("#E53935")
					d["has_border"] = true
				elif numberblock_id == 20:
					d["color"] = Color("#FFCC80")
					d["border_color"] = Color("#FB8C00")
					d["has_border"] = true
				if numberblock_id == 6:
					d["dice_dots"] = idx + 1
				arr.append(d)
				idx += 1
		return arr

	if not spec_blocks.is_empty():
		var out: Array = []
		for i in range(spec_blocks.size()):
			var v = spec_blocks[i]
			var bx: float = 0.0
			var by: float = float(i)
			var bz: float = 0.0
			if v is Vector3:
				bx = v.x
				by = v.y
				bz = v.z
			elif v is Vector2:
				bx = v.x
				by = v.y
			elif v is Dictionary:
				bx = float(v.get("x", 0.0))
				by = float(v.get("y", float(i)))
				bz = float(v.get("z", 0.0))
			var col_c: Color = primary_c
			if i < block_colors.size():
				col_c = _to_color(block_colors[i])
			elif numberblock_id == 7:
				col_c = RAINBOW_COLORS[i % 7]
			var entry := {"x": bx, "y": by, "z": bz, "color": col_c, "has_border": false}
			if i < block_borders.size():
				var brd2: Color = _to_color(block_borders[i])
				if brd2.a > 0.05:
					entry["border_color"] = brd2
					entry["has_border"] = true
			elif numberblock_id >= 10 and numberblock_id <= 19 and i < 10:
				entry["color"] = Color("#FFFFFF")
				entry["border_color"] = Color("#E53935")
				entry["has_border"] = true
			elif numberblock_id == 20:
				entry["color"] = Color("#FFCC80")
				entry["border_color"] = Color("#FB8C00")
				entry["has_border"] = true
			if numberblock_id == 6:
				entry["dice_dots"] = i + 1
			out.append(entry)
		return out

	# Fallback builder if spec has empty block_offsets
	var fallback: Array = []
	var cols: int = maxi(1, int(spec.get("columns", 1 if numberblock_id in [1, 2, 3, 5, 7] else 2)))
	var half_cols: float = float(cols - 1) * 0.5
	for i in range(numberblock_id):
		var r: int = i / cols
		var c: int = i % cols
		var col_f: Color = primary_c
		if numberblock_id == 7:
			col_f = RAINBOW_COLORS[i % 7]
		var entry_f := {"x": float(c) - half_cols, "y": float(r), "z": 0.0, "color": col_f}
		if numberblock_id >= 10 and numberblock_id <= 19 and i < 10:
			entry_f["color"] = Color("#FFFFFF")
			entry_f["border_color"] = Color("#E53935")
		elif numberblock_id == 20:
			entry_f["color"] = Color("#FFCC80")
			entry_f["border_color"] = Color("#FB8C00")
		elif numberblock_id == 6:
			entry_f["dice_dots"] = i + 1
		fallback.append(entry_f)
	return fallback


func _create_block_material(base_col: Color, has_border: bool, border_col: Color, dice_dots: int) -> Material:
	if _pixar_shader != null and dice_dots <= 0:
		var sm := ShaderMaterial.new()
		sm.shader = _pixar_shader
		sm.set_shader_parameter("albedo_color", base_col)
		sm.set_shader_parameter("border_color", border_col if has_border else base_col)
		sm.set_shader_parameter("has_border", 1.0 if has_border else 0.0)
		sm.set_shader_parameter("border_width", 0.09)
		sm.set_shader_parameter("ao_strength", 0.22)
		sm.set_shader_parameter("rim_strength", 0.16)
		sm.set_shader_parameter("sss_strength", 0.35)
		return sm

	var mat := StandardMaterial3D.new()
	mat.roughness = 0.24
	mat.metallic = 0.04
	mat.clearcoat_enabled = true
	mat.clearcoat = 0.72
	mat.clearcoat_roughness = 0.16
	mat.subsurf_scatter_enabled = true
	mat.subsurf_scatter_strength = 0.35
	mat.rim_enabled = true
	mat.rim = 0.24
	mat.rim_tint = 0.25

	if dice_dots > 0:
		mat.albedo_color = Color("#FFFFFF")
		mat.albedo_texture = _get_dice_texture(base_col, dice_dots)
	elif has_border:
		mat.albedo_color = Color("#FFFFFF")
		mat.albedo_texture = _get_bordered_texture(base_col, border_col)
	else:
		mat.albedo_color = Color("#FFFFFF")
		mat.albedo_texture = _get_seam_texture(base_col)
	return mat


func _get_seam_texture(fill_col: Color) -> ImageTexture:
	var key: String = "seam_%s" % fill_col.to_html(false)
	if _tex_cache.has(key):
		return _tex_cache[key] as ImageTexture
	var size: int = 96
	var img := Image.create(size, size, false, Image.FORMAT_RGBA8)
	var edge_col: Color = fill_col.darkened(0.24)
	for y in range(size):
		for x in range(size):
			var dx: float = float(mini(x, size - 1 - x)) / 9.0
			var dy: float = float(mini(y, size - 1 - y)) / 9.0
			var edge_t: float = clampf(minf(dx, dy), 0.0, 1.0)
			img.set_pixel(x, y, edge_col.lerp(fill_col, edge_t))
	var tex := ImageTexture.create_from_image(img)
	_tex_cache[key] = tex
	return tex


func _get_bordered_texture(fill_col: Color, border_col: Color) -> ImageTexture:
	var key: String = "border_%s_%s" % [fill_col.to_html(false), border_col.to_html(false)]
	if _tex_cache.has(key):
		return _tex_cache[key] as ImageTexture
	var size: int = 96
	var img := Image.create(size, size, false, Image.FORMAT_RGBA8)
	var border_px: int = 10
	for y in range(size):
		for x in range(size):
			var d: int = mini(mini(x, size - 1 - x), mini(y, size - 1 - y))
			if d < border_px:
				img.set_pixel(x, y, border_col)
			elif d < border_px + 3:
				img.set_pixel(x, y, border_col.lerp(fill_col, float(d - border_px) / 3.0))
			else:
				img.set_pixel(x, y, fill_col)
	var tex := ImageTexture.create_from_image(img)
	_tex_cache[key] = tex
	return tex


func _get_dice_texture(fill_col: Color, dots: int) -> ImageTexture:
	return _get_dice_texture_static(fill_col, dots)


static func _get_dice_texture_static(fill_col: Color, dots: int) -> ImageTexture:
	var key: String = "dice_%s_%d" % [fill_col.to_html(false), dots]
	if _tex_cache.has(key):
		return _tex_cache[key] as ImageTexture
	var size: int = 96
	var img := Image.create(size, size, false, Image.FORMAT_RGBA8)
	var seam_col: Color = fill_col.darkened(0.22)
	for y in range(size):
		for x in range(size):
			var d: float = clampf(float(mini(mini(x, size - 1 - x), mini(y, size - 1 - y))) / 7.0, 0.0, 1.0)
			img.set_pixel(x, y, seam_col.lerp(fill_col, d))

	var pip_coords: Array = []
	match clampi(dots, 1, 6):
		1:
			pip_coords = [Vector2(0.5, 0.5)]
		2:
			pip_coords = [Vector2(0.28, 0.28), Vector2(0.72, 0.72)]
		3:
			pip_coords = [Vector2(0.26, 0.26), Vector2(0.5, 0.5), Vector2(0.74, 0.74)]
		4:
			pip_coords = [Vector2(0.28, 0.28), Vector2(0.72, 0.28), Vector2(0.28, 0.72), Vector2(0.72, 0.72)]
		5:
			pip_coords = [Vector2(0.26, 0.26), Vector2(0.74, 0.26), Vector2(0.5, 0.5), Vector2(0.26, 0.74), Vector2(0.74, 0.74)]
		6:
			pip_coords = [Vector2(0.28, 0.24), Vector2(0.72, 0.24), Vector2(0.28, 0.5), Vector2(0.72, 0.5), Vector2(0.28, 0.76), Vector2(0.72, 0.76)]

	var pip_r: float = float(size) * 0.095
	for p in pip_coords:
		var cx: float = p.x * float(size)
		var cy: float = p.y * float(size)
		for py in range(maxi(0, int(cy - pip_r - 1)), mini(size, int(cy + pip_r + 2))):
			for px in range(maxi(0, int(cx - pip_r - 1)), mini(size, int(cx + pip_r + 2))):
				var dist: float = Vector2(float(px) - cx, float(py) - cy).length()
				if dist <= pip_r:
					img.set_pixel(px, py, Color("#FFFFFF"))
	var tex := ImageTexture.create_from_image(img)
	_tex_cache[key] = tex
	return tex


static func _get_rounded_cube_mesh(extent: float, radius: float) -> ArrayMesh:
	var key: String = "%.3f_%.3f" % [extent, radius]
	if _mesh_cache.has(key):
		return _mesh_cache[key] as ArrayMesh

	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var half: float = extent * 0.5
	var r: float = minf(radius, half * 0.42)
	var inner: float = maxf(0.001, half - r)
	var segs: int = 5

	var faces: Array = [
		{"n": Vector3(0, 0, 1), "u": Vector3(1, 0, 0), "v": Vector3(0, 1, 0)},
		{"n": Vector3(0, 0, -1), "u": Vector3(-1, 0, 0), "v": Vector3(0, 1, 0)},
		{"n": Vector3(1, 0, 0), "u": Vector3(0, 0, -1), "v": Vector3(0, 1, 0)},
		{"n": Vector3(-1, 0, 0), "u": Vector3(0, 0, 1), "v": Vector3(0, 1, 0)},
		{"n": Vector3(0, 1, 0), "u": Vector3(1, 0, 0), "v": Vector3(0, 0, -1)},
		{"n": Vector3(0, -1, 0), "u": Vector3(1, 0, 0), "v": Vector3(0, 0, 1)},
	]

	for f in faces:
		var fn: Vector3 = f.n
		var fu: Vector3 = f.u
		var fv: Vector3 = f.v
		for iy in range(segs):
			for ix in range(segs):
				var u0: float = float(ix) / float(segs)
				var u1: float = float(ix + 1) / float(segs)
				var v0: float = float(iy) / float(segs)
				var v1: float = float(iy + 1) / float(segs)
				var p00 := _round_box_pt(fn, fu, fv, u0, v0, half, inner, r)
				var p10 := _round_box_pt(fn, fu, fv, u1, v0, half, inner, r)
				var p11 := _round_box_pt(fn, fu, fv, u1, v1, half, inner, r)
				var p01 := _round_box_pt(fn, fu, fv, u0, v1, half, inner, r)

				_emit_rb_vert(st, p00, Vector2(u0, 1.0 - v0))
				_emit_rb_vert(st, p11, Vector2(u1, 1.0 - v1))
				_emit_rb_vert(st, p10, Vector2(u1, 1.0 - v0))

				_emit_rb_vert(st, p00, Vector2(u0, 1.0 - v0))
				_emit_rb_vert(st, p01, Vector2(u0, 1.0 - v1))
				_emit_rb_vert(st, p11, Vector2(u1, 1.0 - v1))

	var mesh: ArrayMesh = st.commit()
	_mesh_cache[key] = mesh
	return mesh


static func _round_box_pt(
	fn: Vector3, fu: Vector3, fv: Vector3,
	u: float, v: float, half: float, inner: float, r: float
) -> Dictionary:
	var raw: Vector3 = (fn + fu * (u * 2.0 - 1.0) + fv * (v * 2.0 - 1.0)) * half
	var clamped := Vector3(
		clampf(raw.x, -inner, inner),
		clampf(raw.y, -inner, inner),
		clampf(raw.z, -inner, inner)
	)
	var diff: Vector3 = raw - clamped
	var normal: Vector3 = diff.normalized() if diff.length_squared() > 0.000001 else fn
	return {"pos": clamped + normal * r, "normal": normal}


static func _emit_rb_vert(st: SurfaceTool, pt: Dictionary, uv: Vector2) -> void:
	st.set_normal(pt.normal as Vector3)
	st.set_uv(uv)
	st.add_vertex(pt.pos as Vector3)


func _make_glossy_mat(col: Color, rough: float = 0.22, clearcoat_val: float = 0.7, emission_val: float = 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.roughness = rough
	m.clearcoat_enabled = true
	m.clearcoat = clearcoat_val
	m.clearcoat_roughness = 0.14
	if emission_val > 0.0:
		m.emission_enabled = true
		m.emission = col
		m.emission_energy_multiplier = emission_val
	return m


func _make_box_mesh(sz: Vector3, mat: Material) -> MeshInstance3D:
	var bm := BoxMesh.new()
	bm.size = sz
	var mi := MeshInstance3D.new()
	mi.mesh = bm
	mi.material_override = mat
	return mi


func _make_sphere_mesh(r: float, mat: Material) -> MeshInstance3D:
	var sm := SphereMesh.new()
	sm.radius = r
	sm.height = r * 2.0
	sm.radial_segments = 16
	sm.rings = 10
	var mi := MeshInstance3D.new()
	mi.mesh = sm
	mi.material_override = mat
	return mi


func _make_capsule_mesh(r: float, h: float, mat: Material) -> MeshInstance3D:
	var cm := CapsuleMesh.new()
	cm.radius = r
	cm.height = h
	var mi := MeshInstance3D.new()
	mi.mesh = cm
	mi.material_override = mat
	return mi


func _make_star_node(radius: float, thickness: float, mat: Material) -> Node3D:
	var root := Node3D.new()
	for i in range(5):
		var prong := _make_box_mesh(Vector3(radius * 0.42, radius * 1.15, thickness), mat)
		var ang: float = float(i) * TAU / 5.0
		prong.rotation.z = ang
		prong.position = Vector3(-sin(ang) * radius * 0.42, cos(ang) * radius * 0.42, 0.0)
		root.add_child(prong)
	var center := _make_sphere_mesh(radius * 0.36, mat)
	center.scale = Vector3(1.0, 1.0, 0.35)
	root.add_child(center)
	return root


func _resolve_accessory(id: int, raw: String) -> String:
	if not raw.is_empty():
		return raw
	match id:
		2: return "glasses"
		3, 13: return "jester-hat"
		5: return "star-eye"
		7: return "rainbow"
		8: return "octo-mask"
		10: return "rocket-stars"
		11: return "soccer-fan"
		12: return "super-rectangle"
		14: return "skater-helmet"
		15: return "step-mask"
		16: return "big-square"
		17: return "painter-beret"
		18: return "speed-bolts"
		20: return "top-hat"
		_: return "none"


func _get_spec_safe(id: int) -> Dictionary:
	var gd = get_node_or_null("/root/GameData")
	if gd != null and gd.has_method("get_spec"):
		return gd.get_spec(id)
	var fallback_colors: Array[String] = [
		"#E53935", "#FB8C00", "#FDD835", "#43A047", "#29B6F6",
		"#7E57C2", "#AB47BC", "#EC407A", "#9E9E9E", "#FFFFFF",
	]
	var c_str: String = fallback_colors[(id - 1) % fallback_colors.size()]
	return {
		"id": id,
		"name": str(id),
		"primary_color": c_str,
		"accent_color": "#E53935" if id >= 10 else "#FFFFFF",
		"columns": 1 if id in [1, 2, 3, 5, 7] else 2,
	}


func _to_color(val) -> Color:
	if val is Color:
		return val as Color
	if val is String:
		return Color(val as String)
	return Color("#FFFFFF")
