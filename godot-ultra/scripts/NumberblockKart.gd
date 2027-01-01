class_name NumberblockKart
extends Node3D

## Assembles bespoke N-wheeled 3D Numberblock rally karts (+Z forward) using
## Blender-sculpted .glb chassis, seats, steering, spoilers, exhausts, and
## wheels, clearcoat metallic PBR materials, SpotLight3D headlights, iridescent
## Rainbow Shield, drift spark & turbo flame GPUParticles3D, and NumberblockBuilder driver.

static var _model_scene_cache: Dictionary = {}
static var _model_bounds_cache: Dictionary = {}

@export var numberblock_id: int = 4

var driver: NumberblockBuilder = null
var driver_occupied: bool = true

var _chassis_root: Node3D
var _wheels_root: Node3D
var _driver_mount: Node3D
var _steering_pivot: Node3D
var _shield_mesh: MeshInstance3D
var _shield_mat: ShaderMaterial = null
var _shield_ripple_t: float = 0.0
var _shield_ripple_active: bool = false
var _headlights: Array[SpotLight3D] = []
var _taillight_mats: Array[StandardMaterial3D] = []
var _drift_particles_l: GPUParticles3D
var _drift_particles_r: GPUParticles3D
var _drift_smoke_l: GPUParticles3D
var _drift_smoke_r: GPUParticles3D
var _drift_mat: StandardMaterial3D
var _turbo_particles: GPUParticles3D
var _afterburner_cones: Array[MeshInstance3D] = []
var _afterburner_mat: StandardMaterial3D
var _suspension_struts: Array[Dictionary] = []
var _underglow_mesh: MeshInstance3D
var _underglow_mat: StandardMaterial3D

var _wheel_pivots: Array[Node3D] = []
var _wheel_spin_pivots: Array[Node3D] = []
var _wheel_front_pivots: Array[Node3D] = []
var _wheel_rest_y: Array[float] = []
var _wheel_is_front: Array[bool] = []
var _wheel_side_signs: Array[float] = []
var _wheel_radii: Array[float] = []
var _wheel_rim_mats: Array[StandardMaterial3D] = []

var _smoothed_steer: float = 0.0
var _smoothed_pitch: float = 0.0
var _smoothed_roll: float = 0.0
var weight_shift_pitch: float = 0.0
var _squash_pos: float = 0.0
var _squash_vel: float = 0.0
var _prev_airborne: bool = false
var _prev_speed_mps: float = 0.0
var _pop_timer: float = 0.0
var _night_lights_on: bool = false
var _shield_active: bool = false
var _highlighted_wheel: int = -1
var _turbo_pulse: float = 0.0


func _init(p_id: int = 4) -> void:
	numberblock_id = clampi(p_id, 1, 20)


func _ready() -> void:
	if _chassis_root == null:
		build_kart(numberblock_id)


func build_kart(id: int) -> void:
	numberblock_id = clampi(id, 1, 20)
	_clear_all()

	var spec: Dictionary = _get_spec_safe(numberblock_id)
	var primary_c: Color = _to_color(spec.get("primary_color", Color("#E53935")))
	var accent_c: Color = _to_color(spec.get("accent_color", Color("#FFFFFF")))
	var kart_c: Color = _to_color(spec.get("kart_color", primary_c))
	var stripe_c: Color = Color("#FFFFFF") if kart_c != Color("#FFFFFF") else Color("#E53935")
	if numberblock_id == 2:
		stripe_c = Color("#8E24AA")
	elif numberblock_id == 3 or numberblock_id == 13:
		stripe_c = Color("#E53935")
	elif numberblock_id == 7 or numberblock_id == 17:
		stripe_c = Color("#FDD835")

	var mats: Dictionary = _create_car_materials(kart_c, stripe_c, accent_c)

	_chassis_root = Node3D.new()
	_chassis_root.name = "ChassisRoot"
	add_child(_chassis_root)

	_wheels_root = Node3D.new()
	_wheels_root.name = "WheelsRoot"
	add_child(_wheels_root)

	_steering_pivot = Node3D.new()
	_steering_pivot.name = "SteeringPivot"
	_chassis_root.add_child(_steering_pivot)

	_driver_mount = Node3D.new()
	_driver_mount.name = "DriverMount"
	_chassis_root.add_child(_driver_mount)

	# Underglow disc
	_underglow_mat = StandardMaterial3D.new()
	_underglow_mat.albedo_color = Color(primary_c.r, primary_c.g, primary_c.b, 0.0)
	_underglow_mat.emission_enabled = true
	_underglow_mat.emission = primary_c
	_underglow_mat.emission_energy_multiplier = 1.6
	_underglow_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_underglow_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	var ug_ring := TorusMesh.new()
	ug_ring.inner_radius = 0.72
	ug_ring.outer_radius = 1.15
	_underglow_mesh = MeshInstance3D.new()
	_underglow_mesh.mesh = ug_ring
	_underglow_mesh.material_override = _underglow_mat
	_underglow_mesh.scale = Vector3(1.0, 0.12, 1.32)
	_underglow_mesh.position = Vector3(0.0, 0.04, 0.0)
	_underglow_mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_underglow_mesh.visible = false
	add_child(_underglow_mesh)

	# Build vehicle chassis, wheels, cockpit & lights
	_assemble_vehicle(numberblock_id, spec, mats, primary_c, kart_c)

	# Mount Numberblock driver (_ready builds it once on add_child)
	var drv_block_size: float = _get_driver_block_size(numberblock_id)
	driver = NumberblockBuilder.new(numberblock_id, drv_block_size)
	driver.name = "Driver"
	driver.visible = driver_occupied
	_driver_mount.add_child(driver)

	# Rainbow Shield (7 / 17 or shield powerup)
	_build_shield()

	# Drift Sparks + Turbo Flame GPUParticles3D
	_build_particles(kart_c)

	# Apply night headlight state & ensure ALL kart + driver meshes use GI_MODE_DYNAMIC
	set_night_lights(_night_lights_on)
	set_shield_active(_shield_active)
	_set_dynamic_gi_recursive(self)


var _pop_is_recoil: bool = false


func set_driver_occupied(occupied: bool) -> void:
	driver_occupied = occupied
	if is_instance_valid(driver):
		driver.visible = occupied


func set_driver(id: int, is_recoil: bool = false) -> void:
	var clamped: int = clampi(id, 1, 20)
	if clamped == numberblock_id:
		if is_instance_valid(driver):
			driver.visible = driver_occupied
		trigger_transform_pop(is_recoil)
		return
	build_kart(clamped)
	if is_instance_valid(driver):
		driver.visible = driver_occupied
	trigger_transform_pop(is_recoil)


func set_array_layout(cols: int, rows: int) -> void:
	if driver != null:
		driver.set_array_layout(cols, rows)


func trigger_transform_pop(is_recoil: bool = false) -> void:
	_pop_is_recoil = is_recoil
	_pop_timer = 0.52


func get_driver_top_local_y() -> float:
	var base_y: float = _driver_mount.position.y if is_instance_valid(_driver_mount) else 0.6
	var h: float = driver.total_height if is_instance_valid(driver) else 1.2
	return base_y + h


func set_night_lights(enabled: bool) -> void:
	_night_lights_on = enabled
	for sl in _headlights:
		if is_instance_valid(sl):
			sl.visible = enabled
			sl.light_energy = 4.5 if enabled else 0.0
	for tm in _taillight_mats:
		if is_instance_valid(tm):
			tm.emission_energy_multiplier = 2.4 if enabled else 0.65


func set_shield_active(active: bool) -> void:
	_shield_active = active
	if is_instance_valid(_shield_mesh):
		_shield_mesh.visible = active or _shield_ripple_active


func trigger_shield_impact(local_hit: Vector3 = Vector3(0.0, 0.0, 1.85)) -> void:
	_shield_ripple_active = true
	_shield_ripple_t = 0.001
	if is_instance_valid(_shield_mesh):
		_shield_mesh.visible = true
	if _shield_mat != null:
		_shield_mat.set_shader_parameter("impact_point", local_hit)
		_shield_mat.set_shader_parameter("impact_ripple", _shield_ripple_t)


func set_boost_visual(boosting: bool, dt: float = 0.016) -> void:
	if boosting:
		_turbo_pulse = minf(1.0, _turbo_pulse + dt * 6.0)
	else:
		_turbo_pulse = maxf(0.0, _turbo_pulse - dt * 4.0)

	if is_instance_valid(_turbo_particles):
		_turbo_particles.emitting = _turbo_pulse > 0.12

	var ab_on: bool = _turbo_pulse > 0.08
	for c_i in range(_afterburner_cones.size()):
		var cone: MeshInstance3D = _afterburner_cones[c_i]
		if not is_instance_valid(cone):
			continue
		cone.visible = ab_on
		if ab_on:
			var pulse_w: float = 0.90 + 0.14 * sin(Time.get_ticks_msec() * 0.025 + float(c_i) * 1.5)
			cone.scale = Vector3(pulse_w * (0.72 + 0.44 * _turbo_pulse), 0.55 + 0.85 * _turbo_pulse, pulse_w * (0.72 + 0.44 * _turbo_pulse))
	if is_instance_valid(_afterburner_mat):
		_afterburner_mat.albedo_color.a = _turbo_pulse * 0.82
		_afterburner_mat.emission_energy_multiplier = 2.2 + _turbo_pulse * 2.6

	if is_instance_valid(_underglow_mesh) and is_instance_valid(_underglow_mat):
		var show_ug: bool = _turbo_pulse > 0.08 or _night_lights_on
		_underglow_mesh.visible = show_ug
		if show_ug:
			var alpha: float = maxf(0.32 if _night_lights_on else 0.0, _turbo_pulse * 0.68)
			_underglow_mat.albedo_color.a = alpha
			_underglow_mat.emission_energy_multiplier = 1.4 + _turbo_pulse * 1.8


func set_drift_visual(tier: int, slipping: bool) -> void:
	var active: bool = slipping and tier >= 0
	var col: Color = Color("#90CAF9")
	if tier == 1:
		col = Color("#29B6F6") # Tier 1: Electric Blue sparks
	elif tier == 2:
		col = Color("#FF9100") # Tier 2: Blazing Orange sparks
	elif tier >= 3:
		# Tier 3: Dazzling Rainbow Gold ultra-mini-turbo sparks!
		var t_hue: float = fmod(float(Time.get_ticks_msec()) * 0.0018, 1.0)
		col = Color.from_hsv(t_hue, 0.72, 1.0).lerp(Color("#FFD54F"), 0.50)

	if is_instance_valid(_drift_mat):
		_drift_mat.albedo_color = col
		_drift_mat.emission = col
		_drift_mat.emission_energy_multiplier = 1.8 + float(tier) * 0.7

	if is_instance_valid(_drift_particles_l):
		_drift_particles_l.emitting = active and tier > 0
	if is_instance_valid(_drift_particles_r):
		_drift_particles_r.emitting = active and tier > 0
	if is_instance_valid(_drift_smoke_l):
		_drift_smoke_l.emitting = active
	if is_instance_valid(_drift_smoke_r):
		_drift_smoke_r.emitting = active


func highlight_wheel(idx: int) -> void:
	_highlighted_wheel = idx
	for i in range(_wheel_rim_mats.size()):
		var mat: StandardMaterial3D = _wheel_rim_mats[i]
		if mat == null:
			continue
		if i == idx:
			mat.emission_enabled = true
			mat.emission = Color("#FFD54F")
			mat.emission_energy_multiplier = 2.4
			if i < _wheel_pivots.size() and is_instance_valid(_wheel_pivots[i]):
				_wheel_pivots[i].scale = Vector3.ONE * 1.18
		else:
			mat.emission_enabled = false
			mat.emission_energy_multiplier = 0.0
			if i < _wheel_pivots.size() and is_instance_valid(_wheel_pivots[i]):
				_wheel_pivots[i].scale = Vector3.ONE


func get_wheel_count() -> int:
	return _wheel_pivots.size()


func update_visuals(
	dt: float,
	speed_mps: float,
	steer_norm: float,
	suspension: Dictionary = {},
	is_airborne: bool = false,
	anim_state: String = "racing"
) -> void:
	var damp_fast: float = 1.0 - exp(-14.0 * dt)
	var damp_med: float = 1.0 - exp(-11.0 * dt)
	_smoothed_steer = lerpf(_smoothed_steer, clampf(steer_norm, -1.0, 1.0), damp_fast)

	# Spin all wheels proportionally to forward speed
	for i in range(_wheel_spin_pivots.size()):
		var sp: Node3D = _wheel_spin_pivots[i]
		if is_instance_valid(sp):
			var r: float = maxf(0.2, _wheel_radii[i])
			sp.rotate_x((speed_mps / r) * dt)

	# Turn front wheels
	for fp in _wheel_front_pivots:
		if is_instance_valid(fp):
			fp.rotation.y = -_smoothed_steer * 0.36

	# Steering wheel rotation
	if is_instance_valid(_steering_pivot):
		_steering_pivot.rotation.z = -_smoothed_steer * 0.65

	# Per-wheel suspension compression & chassis pitch/roll + brake/boost weight shift
	var safe_dt: float = clampf(dt, 0.001, 0.05)
	var target_pitch: float = float(suspension.get("pitch", 0.0))
	var target_roll: float = float(suspension.get("roll", -_smoothed_steer * 0.065))
	_smoothed_pitch = lerpf(_smoothed_pitch, clampf(target_pitch, -0.22, 0.22), damp_med)
	_smoothed_roll = lerpf(_smoothed_roll, clampf(target_roll, -0.24, 0.24), damp_med)

	# Longitudinal weight-shift pitch: nose squats/lifts on boost/accel (-X), dives forward on brake (+X)
	var long_accel: float = float(suspension.get("longitudinal_accel", (speed_mps - _prev_speed_mps) / safe_dt))
	_prev_speed_mps = speed_mps
	var boost_flag: bool = bool(suspension.get("boost_active", anim_state == "boost"))
	var brake_amt: float = float(suspension.get("brake_amount", 0.0))
	var target_ws_pitch: float = clampf(-long_accel * 0.0065, -0.075, 0.085)
	if boost_flag:
		target_ws_pitch = minf(target_ws_pitch, -0.062)
	if brake_amt > 0.05:
		target_ws_pitch += brake_amt * 0.078
	weight_shift_pitch = lerpf(weight_shift_pitch, clampf(target_ws_pitch, -0.11, 0.12), 1.0 - exp(-10.0 * safe_dt))

	# Spring-driven squash-and-stretch from vertical acceleration (stretch on launch, squash on landing!)
	var vert_accel: float = float(suspension.get("vertical_accel", 0.0))
	if is_airborne and not _prev_airborne:
		_squash_vel += 2.35
	elif not is_airborne and _prev_airborne:
		_squash_vel -= 3.25
	_prev_airborne = is_airborne
	_squash_vel += clampf(vert_accel * 0.042, -1.8, 1.8) * safe_dt * 15.0
	var spring_acc: float = -140.0 * _squash_pos - 13.0 * _squash_vel
	_squash_vel += spring_acc * safe_dt
	_squash_pos = clampf(_squash_pos + _squash_vel * safe_dt, -0.24, 0.24)

	# Animate shield impact shockwave ripple when triggered
	if _shield_ripple_active:
		_shield_ripple_t += safe_dt * 1.85
		if _shield_ripple_t >= 1.0:
			_shield_ripple_active = false
			_shield_ripple_t = 0.0
			if _shield_mat != null:
				_shield_mat.set_shader_parameter("impact_ripple", 0.0)
			if is_instance_valid(_shield_mesh):
				_shield_mesh.visible = _shield_active
		elif _shield_mat != null:
			_shield_mat.set_shader_parameter("impact_ripple", _shield_ripple_t)

	var compressions: Array = suspension.get("wheel_compressions", [])
	for i in range(_wheel_pivots.size()):
		var wp: Node3D = _wheel_pivots[i]
		if not is_instance_valid(wp):
			continue
		var comp: float = 0.0
		if not compressions.is_empty():
			var idx: int = 0 if _wheel_is_front[i] else 2
			if _wheel_side_signs[i] > 0.0:
				idx += 1
			if idx < compressions.size():
				comp = float(compressions[idx])
		if is_airborne:
			comp = -0.09
		wp.position.y = lerpf(wp.position.y, _wheel_rest_y[i] + clampf(comp, -0.14, 0.14), damp_fast)

	# Animate visible 3D coil-over suspension struts in sync with wheel travel
	for strut in _suspension_struts:
		var sp_node: Node3D = strut.get("node") as Node3D
		if not is_instance_valid(sp_node):
			continue
		var base_h: float = float(strut.get("base_h", 0.48))
		var is_f: bool = bool(strut.get("is_front", true))
		var side_s: float = float(strut.get("side", 1.0))
		var s_comp: float = -0.12 if is_airborne else 0.0
		if not is_airborne and not compressions.is_empty():
			var s_idx: int = (0 if is_f else 2) + (1 if side_s > 0.0 else 0)
			if s_idx < compressions.size():
				s_comp = float(compressions[s_idx])
		var target_sy: float = base_h * clampf(1.0 - s_comp * 1.45, 0.66, 1.24)
		sp_node.scale.y = lerpf(sp_node.scale.y, target_sy, damp_fast)

	# Combine continuous spring squash-and-stretch with transformation pop!
	var sy_spring: float = 1.0 + _squash_pos * 0.55
	var sxz_spring: float = 1.0 / sqrt(maxf(0.72, sy_spring))
	var scale_vec := Vector3(sxz_spring, sy_spring, sxz_spring)
	var recoil_pitch: float = 0.0
	if _pop_timer > 0.0:
		_pop_timer = maxf(0.0, _pop_timer - dt)
		var u: float = 1.0 - (_pop_timer / 0.52)
		var decay: float = exp(-u * 4.5)
		if _pop_is_recoil:
			var sq: float = sin(u * PI * 2.5) * decay * 0.22
			scale_vec *= Vector3(1.0 + sq, 1.0 - sq * 1.15, 1.0 + sq)
			recoil_pitch = -sin(u * PI * 2.0) * decay * 0.20
		else:
			var bounce: float = sin(u * PI * 2.6) * decay * 0.26
			scale_vec *= Vector3(1.0 - bounce * 0.55, 1.0 + bounce * 1.15, 1.0 - bounce * 0.55)

	if is_instance_valid(_chassis_root):
		_chassis_root.rotation.x = _smoothed_pitch + weight_shift_pitch + recoil_pitch
		_chassis_root.rotation.z = _smoothed_roll
		_chassis_root.scale = scale_vec

	if is_instance_valid(driver) and driver_occupied:
		driver.set_anim_state(anim_state)
		driver.update_anim(dt, clampf(speed_mps / 25.0, 0.0, 1.4), _smoothed_steer)
		driver.apply_stack_motion(_squash_pos, -_smoothed_steer * 0.20, weight_shift_pitch)


func _clear_all() -> void:
	for c in get_children():
		remove_child(c)
		c.queue_free()
	_wheel_pivots.clear()
	_wheel_spin_pivots.clear()
	_wheel_front_pivots.clear()
	_wheel_rest_y.clear()
	_wheel_is_front.clear()
	_wheel_side_signs.clear()
	_wheel_radii.clear()
	_wheel_rim_mats.clear()
	_suspension_struts.clear()
	_afterburner_cones.clear()
	_afterburner_mat = null
	_drift_smoke_l = null
	_drift_smoke_r = null
	_shield_mat = null
	_shield_ripple_t = 0.0
	_shield_ripple_active = false
	_squash_pos = 0.0
	_squash_vel = 0.0
	weight_shift_pitch = 0.0
	_prev_airborne = false
	_prev_speed_mps = 0.0
	_headlights.clear()
	_taillight_mats.clear()
	driver = null


func _assemble_vehicle(id: int, spec: Dictionary, mats: Dictionary, primary_c: Color, kart_c: Color) -> void:
	var chassis_key: String = str(spec.get("chassis_key", "chassis_cruiser"))
	var wheel_key: String = str(spec.get("wheel_key", "wheel_sport"))

	# Target chassis dimensions & seat/wheel layout tailored by archetype
	var target_w: float = 1.48
	var target_h: float = 0.56
	var target_l: float = 2.65
	var y_base: float = 0.22
	var z_center: float = 0.0
	var seat_pos := Vector3(0.0, 0.48, -0.22)
	var steer_pos := Vector3(0.0, 0.86, 0.42)
	var driver_pos := Vector3(0.0, 0.56, -0.22)
	var use_handlebars: bool = false
	var square_lights: bool = false
	var headlight_positions: Array[Vector3] = [
		Vector3(-0.46, 0.56, 1.24),
		Vector3(0.46, 0.56, 1.24),
	]

	match id:
		1:
			target_w = 0.78; target_h = 0.68; target_l = 1.32; y_base = 0.52; z_center = 0.08
			seat_pos = Vector3(0.0, 1.15, -0.14)
			steer_pos = Vector3(0.0, 1.38, 0.30)
			driver_pos = Vector3(0.0, 1.22, -0.14)
			use_handlebars = true
			headlight_positions = [Vector3(0.0, 1.02, 0.78)]
		2:
			target_w = 0.66; target_h = 0.54; target_l = 1.92; y_base = 0.34; z_center = 0.04
			seat_pos = Vector3(0.0, 0.70, -0.12)
			steer_pos = Vector3(0.0, 1.06, 0.34)
			driver_pos = Vector3(0.0, 0.76, -0.12)
			use_handlebars = true
			headlight_positions = [Vector3(0.0, 0.66, 1.02)]
		3:
			target_w = 1.34; target_h = 0.48; target_l = 2.02; y_base = 0.30; z_center = -0.04
			seat_pos = Vector3(0.0, 0.62, -0.22)
			steer_pos = Vector3(0.0, 1.00, 0.28)
			driver_pos = Vector3(0.0, 0.68, -0.22)
			use_handlebars = true
			headlight_positions = [Vector3(-0.28, 0.52, 0.90), Vector3(0.28, 0.52, 0.90)]
		4, 16:
			target_w = 1.62; target_h = 0.72; target_l = 2.68; y_base = 0.26; z_center = 0.0
			seat_pos = Vector3(0.0, 0.64, -0.24)
			steer_pos = Vector3(0.0, 0.98, 0.42)
			driver_pos = Vector3(0.0, 0.72, -0.24)
			square_lights = true
			headlight_positions = [Vector3(-0.52, 0.66, 1.32), Vector3(0.52, 0.66, 1.32)]
		10, 18:
			target_w = 1.56; target_h = 0.60; target_l = 2.95; y_base = 0.22; z_center = 0.02
			seat_pos = Vector3(0.0, 0.52, -0.20)
			steer_pos = Vector3(0.0, 0.88, 0.48)
			driver_pos = Vector3(0.0, 0.60, -0.20)
			headlight_positions = [Vector3(-0.42, 0.50, 1.44), Vector3(0.42, 0.50, 1.44)]
		14:
			target_w = 1.36; target_h = 0.42; target_l = 2.72; y_base = 0.22; z_center = 0.0
			seat_pos = Vector3(0.0, 0.46, -0.18)
			steer_pos = Vector3(0.0, 0.90, 0.42)
			driver_pos = Vector3(0.0, 0.54, -0.18)
			headlight_positions = [Vector3(-0.40, 0.44, 1.32), Vector3(0.40, 0.44, 1.32)]
		11, 12, 20:
			target_w = 1.72; target_h = 0.58; target_l = 3.28; y_base = 0.22; z_center = 0.0
			seat_pos = Vector3(0.0, 0.54, -0.28)
			steer_pos = Vector3(0.0, 0.90, 0.48)
			driver_pos = Vector3(0.0, 0.62, -0.28)
			headlight_positions = [Vector3(-0.58, 0.52, 1.60), Vector3(0.58, 0.52, 1.60)]
		_:
			target_w = 1.54; target_h = 0.56; target_l = 2.78; y_base = 0.22; z_center = 0.0
			seat_pos = Vector3(0.0, 0.48, -0.22)
			steer_pos = Vector3(0.0, 0.86, 0.44)
			driver_pos = Vector3(0.0, 0.56, -0.22)
			headlight_positions = [Vector3(-0.48, 0.50, 1.36), Vector3(0.48, 0.50, 1.36)]

	# Load Blender sculpted chassis (or crisp procedural fallback)
	if not _try_add_glb(chassis_key, _chassis_root, Vector3(0.0, y_base, z_center), Vector3(target_w, target_h, target_l), mats):
		var fb := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(target_w * 0.78, target_h * 0.72, target_l * 0.9)
		fb.mesh = bm
		fb.material_override = mats["Mat_Body"]
		fb.position = Vector3(0.0, y_base + target_h * 0.36, z_center)
		_chassis_root.add_child(fb)

	# Bucket seat
	if id >= 4:
		_try_add_glb("seat_bucket", _chassis_root, seat_pos, Vector3(0.68, 0.52, 0.66), mats)
	else:
		var saddle := MeshInstance3D.new()
		var sm := BoxMesh.new()
		sm.size = Vector3(0.54, 0.14, 0.56)
		saddle.mesh = sm
		saddle.material_override = mats["Mat_Cushion"]
		saddle.position = seat_pos
		_chassis_root.add_child(saddle)

	# Steering wheel or handlebars
	_steering_pivot.position = steer_pos
	_steering_pivot.rotation.x = 0.35 if use_handlebars else -0.32
	if use_handlebars:
		_try_add_glb("handlebar_rally", _steering_pivot, Vector3.ZERO, Vector3(0.72, 0.22, 0.24), mats, true)
	else:
		_try_add_glb("steering_gt", _steering_pivot, Vector3.ZERO, Vector3(0.36, 0.36, 0.14), mats, true)

	# Rear spoiler & twin exhaust for sports/rocket/limo karts
	if id >= 5 and id != 14:
		_try_add_glb("spoiler_aero", _chassis_root, Vector3(0.0, y_base + target_h + 0.16, -target_l * 0.44), Vector3(target_w * 0.92, 0.42, 0.42), mats)
	if id >= 4:
		_try_add_glb("exhaust_twin", _chassis_root, Vector3(0.0, y_base + 0.12, -target_l * 0.48), Vector3(0.58, 0.22, 0.44), mats)

	# Headlights + SpotLight3D + Taillights
	var hl_key: String = "headlight_square" if square_lights else "headlight_round"
	for hp in headlight_positions:
		_try_add_glb(hl_key, _chassis_root, hp, Vector3(0.22, 0.20, 0.12), mats, true)
		var spot := SpotLight3D.new()
		spot.position = hp + Vector3(0.0, 0.0, 0.12)
		# SpotLight3D shines along -Z locally; rotate PI around Y so it shines +Z forward!
		spot.rotation = Vector3(-0.12, PI, 0.0)
		spot.light_color = Color("#FFF4D6")
		spot.light_energy = 4.2
		spot.spot_range = 24.0
		spot.spot_angle = 36.0
		spot.spot_attenuation = 1.25
		spot.shadow_enabled = false
		spot.visible = false
		_chassis_root.add_child(spot)
		_headlights.append(spot)

	# Emissive brake taillights at rear
	var tail_mat := StandardMaterial3D.new()
	tail_mat.albedo_color = Color("#FF1744")
	tail_mat.emission_enabled = true
	tail_mat.emission = Color("#FF1744")
	tail_mat.emission_energy_multiplier = 0.75
	tail_mat.roughness = 0.15
	_taillight_mats.append(tail_mat)
	var tail_z: float = z_center - target_l * 0.48
	for side in [-1.0, 1.0]:
		var tl := MeshInstance3D.new()
		var t_box := BoxMesh.new()
		t_box.size = Vector3(0.24, 0.10, 0.08)
		tl.mesh = t_box
		tl.material_override = tail_mat
		tl.position = Vector3(side * (target_w * 0.28), y_base + 0.26, tail_z)
		_chassis_root.add_child(tl)

	# Driver mount + floating number medallion on nose
	_driver_mount.position = driver_pos
	var badge := Label3D.new()
	badge.text = str(id)
	badge.font_size = 76
	badge.outline_size = 12
	badge.outline_modulate = Color("#1B2234")
	badge.modulate = primary_c.lightened(0.2) if primary_c.get_luminance() < 0.7 else Color("#1B2234")
	badge.position = Vector3(0.0, y_base + target_h * 0.78, z_center + target_l * 0.34)
	badge.rotation = Vector3(-PI * 0.36, 0.0, 0.0)
	_chassis_root.add_child(badge)

	# Build exact wheels!
	var wheel_configs: Array = _get_wheel_configs(id, kart_c)
	for wcfg in wheel_configs:
		_add_wheel(wcfg, wheel_key, mats)


func _get_wheel_configs(id: int, kart_c: Color) -> Array:
	var cfgs: Array = []
	var rim_c: Color = kart_c if kart_c != Color("#FFFFFF") else Color("#E53935")
	match id:
		1:
			cfgs.append({"pos": Vector3(0.0, 0.50, 0.0), "r": 0.50, "w": 0.44, "front": true, "center": true, "rim": Color("#E53935")})
		2:
			cfgs.append({"pos": Vector3(0.0, 0.38, 0.80), "r": 0.38, "w": 0.24, "front": true, "center": true, "rim": Color("#8E24AA")})
			cfgs.append({"pos": Vector3(0.0, 0.40, -0.78), "r": 0.40, "w": 0.28, "front": false, "center": true, "rim": Color("#8E24AA")})
		3:
			cfgs.append({"pos": Vector3(0.0, 0.38, 0.88), "r": 0.38, "w": 0.28, "front": true, "center": true, "rim": Color("#E53935")})
			for side in [-1.0, 1.0]:
				cfgs.append({"pos": Vector3(side * 0.80, 0.42, -0.74), "r": 0.42, "w": 0.34, "front": false, "center": false, "rim": Color("#E53935")})
		4:
			for z_s in [0.78, -0.78]:
				for x_s in [-0.90, 0.90]:
					cfgs.append({"pos": Vector3(x_s, 0.45, z_s), "r": 0.45, "w": 0.38, "front": z_s > 0.0, "center": false, "rim": Color("#43A047")})
		5:
			cfgs.append({"pos": Vector3(0.0, 0.38, 1.08), "r": 0.38, "w": 0.26, "front": true, "center": true, "rim": Color("#29B6F6")})
			for z_s in [0.18, -0.82]:
				for x_s in [-0.84, 0.84]:
					cfgs.append({"pos": Vector3(x_s, 0.40, z_s), "r": 0.40, "w": 0.30, "front": false, "center": false, "rim": Color("#29B6F6")})
		6:
			for z_s in [0.86, 0.0, -0.86]:
				for x_s in [-0.86, 0.86]:
					cfgs.append({"pos": Vector3(x_s, 0.36, z_s), "r": 0.36, "w": 0.28, "front": z_s > 0.4, "center": false, "rim": Color("#7E57C2")})
		7:
			cfgs.append({"pos": Vector3(0.0, 0.36, 1.12), "r": 0.36, "w": 0.26, "front": true, "center": true, "rim": Color("#E53935")})
			var r_cols: Array[Color] = [Color("#FB8C00"), Color("#FDD835"), Color("#43A047"), Color("#29B6F6"), Color("#5C6BC0"), Color("#AB47BC")]
			var z_vals: Array[float] = [0.46, -0.22, -0.90]
			var ci: int = 0
			for z_s in z_vals:
				for x_s in [-0.86, 0.86]:
					cfgs.append({"pos": Vector3(x_s, 0.36, z_s), "r": 0.36, "w": 0.26, "front": z_s > 0.2, "center": false, "rim": r_cols[ci]})
					ci += 1
		8:
			for z_s in [0.96, 0.32, -0.32, -0.96]:
				for x_s in [-0.88, 0.88]:
					cfgs.append({"pos": Vector3(x_s, 0.31, z_s), "r": 0.31, "w": 0.24, "front": z_s > 0.5, "center": false, "rim": Color("#EC407A")})
		9:
			cfgs.append({"pos": Vector3(0.0, 0.34, 1.14), "r": 0.34, "w": 0.24, "front": true, "center": true, "rim": Color("#9E9E9E")})
			for z_s in [0.70, 0.14, -0.42, -0.98]:
				for x_s in [-0.88, 0.88]:
					cfgs.append({"pos": Vector3(x_s, 0.31, z_s), "r": 0.31, "w": 0.22, "front": z_s > 0.4, "center": false, "rim": Color("#78909C")})
		10:
			for z_s in [1.14, 0.57, 0.0, -0.57, -1.14]:
				for x_s in [-0.88, 0.88]:
					cfgs.append({"pos": Vector3(x_s, 0.28, z_s), "r": 0.28, "w": 0.22, "front": z_s > 0.8, "center": false, "rim": Color("#E53935")})
		_:
			# 11..20: crisp multi-axle + dually pairs so all N wheels are individually countable!
			var remaining: int = id
			var axles: int = 4 if id <= 16 else 5
			var has_center_nose: bool = (remaining % 2 == 1)
			if has_center_nose:
				cfgs.append({"pos": Vector3(0.0, 0.32, 1.38), "r": 0.32, "w": 0.24, "front": true, "center": true, "rim": rim_c})
				remaining -= 1
			var pair_count: int = remaining / 2
			var dually_axles: int = maxi(0, pair_count - axles)
			var base_axles: int = mini(axles, pair_count)
			var z_span: float = 2.40
			for a in range(base_axles):
				var t: float = float(a) / float(maxi(1, base_axles - 1))
				var z_p: float = lerpf(1.05, -1.25, t)
				var is_f: bool = a == 0
				for x_s in [-0.84, 0.84]:
					cfgs.append({"pos": Vector3(x_s, 0.30, z_p), "r": 0.30, "w": 0.20, "front": is_f, "center": false, "rim": rim_c})
				if a >= base_axles - dually_axles:
					for x_s in [-1.08, 1.08]:
						cfgs.append({"pos": Vector3(x_s, 0.30, z_p), "r": 0.30, "w": 0.20, "front": is_f, "center": false, "rim": rim_c})
			var _unused := z_span
	return cfgs


func _add_wheel(cfg: Dictionary, wheel_key: String, mats: Dictionary) -> void:
	var pos: Vector3 = cfg.get("pos", Vector3.ZERO) as Vector3
	var radius: float = float(cfg.get("r", 0.36))
	var width: float = float(cfg.get("w", 0.28))
	var is_front: bool = bool(cfg.get("front", false))
	var is_center: bool = bool(cfg.get("center", false))
	var rim_col: Color = cfg.get("rim", Color("#ECEFF1")) as Color

	var pivot := Node3D.new()
	pivot.position = pos
	_wheels_root.add_child(pivot)

	var spin_pivot := Node3D.new()
	pivot.add_child(spin_pivot)

	var rim_mat := StandardMaterial3D.new()
	rim_mat.albedo_color = rim_col
	rim_mat.metallic = 0.85
	rim_mat.roughness = 0.20
	rim_mat.clearcoat_enabled = true
	rim_mat.clearcoat = 0.85

	var wheel_mats: Dictionary = mats.duplicate()
	wheel_mats["Mat_Rim"] = rim_mat

	var chosen_key: String = "wheel_mono" if is_center else wheel_key
	var path: String = "res://assets/models/%s.glb" % chosen_key
	var added_glb: bool = false
	if ResourceLoader.exists(path):
		var packed := _load_model_packed(path)
		if packed != null:
			var inst := packed.instantiate()
			_apply_materials_recursive(inst, wheel_mats)
			var sx: float = width / 0.30
			var syz: float = radius / 0.50
			var yaw_flip: float = PI if (not is_center and pos.x < -0.05) else 0.0
			inst.scale = Vector3(sx, syz, syz)
			inst.rotation.y = yaw_flip
			# Keep wheel centered in spin_pivot
			var bounds: Dictionary = _get_model_bounds(path, packed)
			var center_v: Vector3 = bounds.get("center", Vector3.ZERO) as Vector3
			inst.position = Vector3(-center_v.x * sx * (-1.0 if yaw_flip > 1.0 else 1.0), -center_v.y * syz, -center_v.z * syz)
			spin_pivot.add_child(inst)
			added_glb = true

	if not added_glb:
		var tire_m := CylinderMesh.new()
		tire_m.top_radius = radius
		tire_m.bottom_radius = radius
		tire_m.height = width
		var tire_mi := MeshInstance3D.new()
		tire_mi.mesh = tire_m
		tire_mi.material_override = mats["Mat_Tire"]
		tire_mi.rotation.z = PI * 0.5
		spin_pivot.add_child(tire_mi)

		var rim_m := CylinderMesh.new()
		rim_m.top_radius = radius * 0.58
		rim_m.bottom_radius = radius * 0.58
		rim_m.height = width + 0.02
		var rim_mi := MeshInstance3D.new()
		rim_mi.mesh = rim_m
		rim_mi.material_override = rim_mat
		rim_mi.rotation.z = PI * 0.5
		spin_pivot.add_child(rim_mi)

	_wheel_pivots.append(pivot)
	_wheel_spin_pivots.append(spin_pivot)
	_wheel_rest_y.append(pos.y)
	_wheel_is_front.append(is_front)
	_wheel_side_signs.append(0.0 if is_center else signf(pos.x))
	_wheel_radii.append(radius)
	_wheel_rim_mats.append(rim_mat)
	if is_front:
		_wheel_front_pivots.append(pivot)

	# Articulated coil-over suspension strut on up to 4 corner wheels for visible compression bounce
	if not is_center and _suspension_struts.size() < 4:
		var spring_path := "res://assets/models/suspension_coil.glb"
		if ResourceLoader.exists(spring_path):
			var sp_packed := _load_model_packed(spring_path)
			if sp_packed != null:
				var sp_inst := sp_packed.instantiate() as Node3D
				if sp_inst != null:
					var sp_mats: Dictionary = mats.duplicate()
					var spring_mat := StandardMaterial3D.new()
					var body_mat: StandardMaterial3D = mats.get("Mat_Body", null) as StandardMaterial3D
					spring_mat.albedo_color = body_mat.albedo_color.lightened(0.18) if body_mat != null else Color("#29B6F6")
					spring_mat.metallic = 0.72
					spring_mat.roughness = 0.22
					spring_mat.clearcoat_enabled = true
					spring_mat.clearcoat = 0.85
					sp_mats["Mat_Spring"] = spring_mat
					_apply_materials_recursive(sp_inst, sp_mats)
					var strut_base_h: float = 0.48
					var inner_x: float = pos.x - signf(pos.x) * 0.14
					sp_inst.position = Vector3(inner_x, pos.y + 0.04, pos.z)
					sp_inst.rotation.z = -signf(pos.x) * 0.26
					sp_inst.scale = Vector3(0.75, strut_base_h, 0.75)
					_wheels_root.add_child(sp_inst)
					_suspension_struts.append({
						"node": sp_inst,
						"base_h": strut_base_h,
						"is_front": is_front,
						"side": signf(pos.x),
					})


func _build_shield() -> void:
	_shield_mesh = MeshInstance3D.new()
	var sm := SphereMesh.new()
	sm.radius = 1.85
	sm.height = 3.7
	sm.radial_segments = 28
	sm.rings = 16
	_shield_mesh.mesh = sm
	_shield_mesh.scale = Vector3(1.05, 1.15, 1.28)
	_shield_mesh.position = Vector3(0.0, 1.25, 0.0)
	_shield_mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	_shield_mat = null
	if ResourceLoader.exists("res://shaders/rainbow_shield.gdshader"):
		var sh := load("res://shaders/rainbow_shield.gdshader") as Shader
		if sh != null:
			var smat := ShaderMaterial.new()
			smat.shader = sh
			_shield_mat = smat
			_shield_mesh.material_override = smat
	else:
		var fb := StandardMaterial3D.new()
		fb.albedo_color = Color(0.55, 0.85, 1.0, 0.28)
		fb.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		fb.emission_enabled = true
		fb.emission = Color("#AB47BC")
		fb.emission_energy_multiplier = 0.8
		_shield_mesh.material_override = fb

	_shield_mesh.visible = false
	add_child(_shield_mesh)


func _build_particles(kart_c: Color) -> void:
	_drift_mat = StandardMaterial3D.new()
	_drift_mat.albedo_color = Color(0.25, 0.78, 1.0, 0.88)
	_drift_mat.emission_enabled = true
	_drift_mat.emission = Color("#29B6F6")
	_drift_mat.emission_energy_multiplier = 2.8
	_drift_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_drift_mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	_drift_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED

	var spark_mesh := SphereMesh.new()
	spark_mesh.radius = 0.042
	spark_mesh.height = 0.084
	spark_mesh.material = _drift_mat

	var spark_proc := ParticleProcessMaterial.new()
	spark_proc.direction = Vector3(0.0, 0.35, -1.0)
	spark_proc.spread = 28.0
	spark_proc.initial_velocity_min = 4.0
	spark_proc.initial_velocity_max = 8.0
	spark_proc.gravity = Vector3(0.0, -9.8, 0.0)
	spark_proc.scale_min = 0.4
	spark_proc.scale_max = 0.95

	_drift_particles_l = GPUParticles3D.new()
	_drift_particles_l.amount = 18
	_drift_particles_l.lifetime = 0.24
	_drift_particles_l.emitting = false
	_drift_particles_l.process_material = spark_proc
	_drift_particles_l.draw_pass_1 = spark_mesh
	_drift_particles_l.position = Vector3(-0.78, 0.14, -0.82)
	add_child(_drift_particles_l)

	_drift_particles_r = GPUParticles3D.new()
	_drift_particles_r.amount = 18
	_drift_particles_r.lifetime = 0.24
	_drift_particles_r.emitting = false
	_drift_particles_r.process_material = spark_proc
	_drift_particles_r.draw_pass_1 = spark_mesh
	_drift_particles_r.position = Vector3(0.78, 0.14, -0.82)
	add_child(_drift_particles_r)

	# Soft translucent tire smoke puffs on drift / lateral slip
	var smoke_mat := StandardMaterial3D.new()
	smoke_mat.albedo_color = Color(0.92, 0.95, 1.0, 0.34)
	smoke_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	smoke_mat.roughness = 0.95
	var smoke_mesh := SphereMesh.new()
	smoke_mesh.radius = 0.14
	smoke_mesh.height = 0.24
	smoke_mesh.material = smoke_mat
	var smoke_proc := ParticleProcessMaterial.new()
	smoke_proc.direction = Vector3(0.0, 0.55, -1.0)
	smoke_proc.spread = 32.0
	smoke_proc.initial_velocity_min = 1.8
	smoke_proc.initial_velocity_max = 4.2
	smoke_proc.gravity = Vector3(0.0, 1.4, 0.0)
	smoke_proc.scale_min = 0.55
	smoke_proc.scale_max = 1.45

	_drift_smoke_l = GPUParticles3D.new()
	_drift_smoke_l.amount = 12
	_drift_smoke_l.lifetime = 0.34
	_drift_smoke_l.emitting = false
	_drift_smoke_l.process_material = smoke_proc
	_drift_smoke_l.draw_pass_1 = smoke_mesh
	_drift_smoke_l.position = Vector3(-0.80, 0.16, -0.86)
	add_child(_drift_smoke_l)

	_drift_smoke_r = GPUParticles3D.new()
	_drift_smoke_r.amount = 12
	_drift_smoke_r.lifetime = 0.34
	_drift_smoke_r.emitting = false
	_drift_smoke_r.process_material = smoke_proc
	_drift_smoke_r.draw_pass_1 = smoke_mesh
	_drift_smoke_r.position = Vector3(0.80, 0.16, -0.86)
	add_child(_drift_smoke_r)

	# Sleek additive turbo exhaust glow
	var flame_mat := StandardMaterial3D.new()
	flame_mat.albedo_color = Color(1.0, 0.65, 0.15, 0.75)
	flame_mat.emission_enabled = true
	flame_mat.emission = kart_c.lerp(Color("#FF9100"), 0.72)
	flame_mat.emission_energy_multiplier = 3.0
	flame_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	flame_mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	flame_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED

	var flame_mesh := SphereMesh.new()
	flame_mesh.radius = 0.065
	flame_mesh.height = 0.14
	flame_mesh.material = flame_mat

	var flame_proc := ParticleProcessMaterial.new()
	flame_proc.direction = Vector3(0.0, 0.08, -1.0)
	flame_proc.spread = 12.0
	flame_proc.initial_velocity_min = 5.5
	flame_proc.initial_velocity_max = 9.5
	flame_proc.gravity = Vector3(0.0, 1.0, 0.0)
	flame_proc.scale_min = 0.35
	flame_proc.scale_max = 0.85

	_turbo_particles = GPUParticles3D.new()
	_turbo_particles.amount = 22
	_turbo_particles.lifetime = 0.18
	_turbo_particles.emitting = false
	_turbo_particles.process_material = flame_proc
	_turbo_particles.draw_pass_1 = flame_mesh
	_turbo_particles.position = Vector3(0.0, 0.42, -1.42)
	add_child(_turbo_particles)

	# Twin translucent HDR afterburner cones behind rear exhaust outlets
	_afterburner_mat = StandardMaterial3D.new()
	_afterburner_mat.albedo_color = Color(0.28, 0.82, 1.0, 0.78)
	_afterburner_mat.emission_enabled = true
	_afterburner_mat.emission = kart_c.lerp(Color("#29B6F6"), 0.65)
	_afterburner_mat.emission_energy_multiplier = 3.4
	_afterburner_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_afterburner_mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	_afterburner_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_afterburner_mat.cull_mode = BaseMaterial3D.CULL_DISABLED

	var cone_m := CylinderMesh.new()
	cone_m.top_radius = 0.012
	cone_m.bottom_radius = 0.11
	cone_m.height = 0.72
	cone_m.radial_segments = 14
	for side_x in [-0.24, 0.24]:
		var cone := MeshInstance3D.new()
		cone.mesh = cone_m
		cone.material_override = _afterburner_mat
		cone.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		cone.rotation.x = -PI * 0.5
		cone.position = Vector3(side_x, 0.46, -1.62)
		cone.visible = false
		add_child(cone)
		_afterburner_cones.append(cone)


func _create_car_materials(kart_c: Color, stripe_c: Color, accent_c: Color) -> Dictionary:
	var body := StandardMaterial3D.new()
	body.albedo_color = kart_c
	body.clearcoat_enabled = true
	body.clearcoat = 1.0
	body.clearcoat_roughness = 0.08
	body.metallic = 0.22
	body.roughness = 0.20

	var stripe := StandardMaterial3D.new()
	stripe.albedo_color = stripe_c
	stripe.clearcoat_enabled = true
	stripe.clearcoat = 1.0
	stripe.clearcoat_roughness = 0.08
	stripe.metallic = 0.14
	stripe.roughness = 0.20

	var accent := StandardMaterial3D.new()
	accent.albedo_color = accent_c
	accent.clearcoat_enabled = true
	accent.clearcoat = 0.92
	accent.clearcoat_roughness = 0.10
	accent.metallic = 0.24
	accent.roughness = 0.22

	var chrome := StandardMaterial3D.new()
	chrome.albedo_color = Color("#ECEFF1")
	chrome.metallic = 0.94
	chrome.roughness = 0.14
	chrome.clearcoat_enabled = true
	chrome.clearcoat = 0.65

	var frame := StandardMaterial3D.new()
	frame.albedo_color = Color("#263238")
	frame.metallic = 0.28
	frame.roughness = 0.46

	var cushion := StandardMaterial3D.new()
	cushion.albedo_color = Color("#37474F")
	cushion.roughness = 0.62

	var tire := StandardMaterial3D.new()
	tire.albedo_color = Color("#1F232B")
	tire.roughness = 0.84
	tire.metallic = 0.02

	var caliper := StandardMaterial3D.new()
	caliper.albedo_color = Color("#E53935") if kart_c == Color("#FFFFFF") else kart_c
	caliper.metallic = 0.32
	caliper.roughness = 0.26
	caliper.clearcoat_enabled = true
	caliper.clearcoat = 0.75

	var headlight := StandardMaterial3D.new()
	headlight.albedo_color = Color("#FFFDE7")
	headlight.emission_enabled = true
	headlight.emission = Color("#FFF59D")
	headlight.emission_energy_multiplier = 1.65
	headlight.roughness = 0.10

	return {
		"Mat_Body": body,
		"Mat_Paint": body,
		"Mat_Chassis": body,
		"Mat_Stripe": stripe,
		"Mat_Accent": accent,
		"Mat_Chrome": chrome,
		"Mat_Frame": frame,
		"Mat_DarkFrame": frame,
		"Mat_Cushion": cushion,
		"Mat_Tire": tire,
		"Mat_Spoke": chrome,
		"Mat_Caliper": caliper,
		"Mat_Headlight": headlight,
	}


func _try_add_glb(
	model_key: String,
	parent_node: Node3D,
	target_pos: Vector3,
	target_size: Vector3,
	mat_map: Dictionary,
	center_y: bool = false
) -> bool:
	var path: String = "res://assets/models/%s.glb" % model_key
	if not ResourceLoader.exists(path):
		return false
	var packed := _load_model_packed(path)
	if packed == null:
		return false
	var inst := packed.instantiate()
	_apply_materials_recursive(inst, mat_map)
	var bounds: Dictionary = _get_model_bounds(path, packed)
	var bsize: Vector3 = bounds.get("size", Vector3.ONE) as Vector3
	var bcenter: Vector3 = bounds.get("center", Vector3.ZERO) as Vector3
	var bmin_y: float = float(bounds.get("min_y", 0.0))

	var sx: float = target_size.x / maxf(0.15, bsize.x)
	var sy: float = target_size.y / maxf(0.12, bsize.y)
	var sz: float = target_size.z / maxf(0.15, bsize.z)
	inst.scale = Vector3(sx, sy, sz)
	var py: float = (target_pos.y - bcenter.y * sy) if center_y else (target_pos.y - bmin_y * sy)
	inst.position = Vector3(
		target_pos.x - bcenter.x * sx,
		py,
		target_pos.z - bcenter.z * sz
	)
	parent_node.add_child(inst)
	return true


func _apply_materials_recursive(node: Node, mat_map: Dictionary) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		mi.gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC
		if mi.mesh != null:
			var sc: int = mi.mesh.get_surface_count()
			for i in range(sc):
				var existing: Material = mi.mesh.surface_get_material(i)
				if existing != null and not existing.resource_name.is_empty():
					var mname: String = existing.resource_name
					for key in mat_map.keys():
						if mname.begins_with(str(key)):
							mi.set_surface_override_material(i, mat_map[key] as Material)
							break
	for child in node.get_children():
		_apply_materials_recursive(child, mat_map)


func _set_dynamic_gi_recursive(node: Node) -> void:
	if node is GeometryInstance3D:
		(node as GeometryInstance3D).gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC
	for child in node.get_children():
		_set_dynamic_gi_recursive(child)


static var _prewarmed: bool = false

static func prewarm_assets() -> void:
	if _prewarmed:
		return
	_prewarmed = true
	var keys: Array[String] = [
		"chassis_unicycle", "chassis_moto", "chassis_trike", "chassis_jeep",
		"chassis_cruiser", "chassis_rocket", "chassis_limo", "chassis_skate_deck",
		"wheel_mono", "wheel_sport", "wheel_offroad", "wheel_f1",
		"seat_bucket", "steering_gt", "handlebar_rally", "spoiler_aero",
		"exhaust_twin", "headlight_round", "headlight_square", "suspension_coil",
	]
	for k in keys:
		var path: String = "res://assets/models/%s.glb" % k
		if ResourceLoader.exists(path):
			var packed := _load_model_packed(path)
			if packed != null:
				_get_model_bounds(path, packed)


func get_rear_wheel_world_positions() -> Array[Vector3]:
	var left_pos: Vector3 = to_global(Vector3(-0.78, 0.04, -0.82))
	var right_pos: Vector3 = to_global(Vector3(0.78, 0.04, -0.82))
	var best_l_z: float = 999.0
	var best_r_z: float = 999.0
	for i in range(_wheel_pivots.size()):
		if i >= _wheel_is_front.size() or _wheel_is_front[i]:
			continue
		var wp: Node3D = _wheel_pivots[i]
		if not is_instance_valid(wp):
			continue
		var r: float = _wheel_radii[i] if i < _wheel_radii.size() else 0.32
		var bottom_local: Vector3 = wp.position - Vector3(0.0, r, 0.0)
		var side: float = _wheel_side_signs[i] if i < _wheel_side_signs.size() else 0.0
		if side <= 0.0 and wp.position.z < best_l_z:
			best_l_z = wp.position.z
			left_pos = to_global(bottom_local)
		if side >= 0.0 and wp.position.z < best_r_z:
			best_r_z = wp.position.z
			right_pos = to_global(bottom_local)
	return [left_pos, right_pos]


static func clear_caches() -> void:
	_model_scene_cache.clear()
	_model_bounds_cache.clear()
	_prewarmed = false


static func _load_model_packed(path: String) -> PackedScene:
	if _model_scene_cache.has(path):
		return _model_scene_cache[path] as PackedScene
	var res := load(path)
	if res is PackedScene:
		_model_scene_cache[path] = res
		return res as PackedScene
	return null


static func _get_model_bounds(path: String, packed: PackedScene) -> Dictionary:
	if _model_bounds_cache.has(path):
		return _model_bounds_cache[path] as Dictionary
	var temp := packed.instantiate()
	var aabb_acc: Array = [false, AABB()]
	_collect_aabb(temp, Transform3D.IDENTITY, aabb_acc)
	temp.free()
	var out: Dictionary = {"size": Vector3.ONE, "center": Vector3.ZERO, "min_y": 0.0}
	if bool(aabb_acc[0]):
		var box: AABB = aabb_acc[1] as AABB
		out = {
			"size": box.size,
			"center": box.position + box.size * 0.5,
			"min_y": box.position.y,
		}
	_model_bounds_cache[path] = out
	return out


static func _collect_aabb(node: Node, parent_xf: Transform3D, acc: Array) -> void:
	var xf: Transform3D = parent_xf
	if node is Node3D:
		xf = parent_xf * (node as Node3D).transform
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh != null:
			var local_box: AABB = mi.mesh.get_aabb()
			var world_box: AABB = xf * local_box
			if not bool(acc[0]):
				acc[0] = true
				acc[1] = world_box
			else:
				acc[1] = (acc[1] as AABB).merge(world_box)
	for c in node.get_children():
		_collect_aabb(c, xf, acc)


func _get_driver_block_size(id: int) -> float:
	match id:
		1: return 0.54
		2: return 0.48
		3: return 0.42
		4: return 0.44
		5: return 0.33
		6: return 0.38
		7: return 0.27
		8: return 0.34
		9: return 0.33
		10: return 0.31
		11, 18, 19: return 0.29
		12, 16: return 0.34
		20: return 0.32
		_: return 0.28


func _get_spec_safe(id: int) -> Dictionary:
	var gd: Node = get_node_or_null("/root/GameData")
	if gd != null and gd.has_method("get_spec"):
		return gd.call("get_spec", id) as Dictionary
	return {"id": id, "primary_color": Color("#E53935"), "accent_color": Color("#FFFFFF"), "kart_color": Color("#EF5350"), "chassis_key": "chassis_cruiser", "wheel_key": "wheel_sport"}


func _to_color(val: Variant) -> Color:
	if val is Color:
		return val as Color
	if val is String:
		return Color(val as String)
	return Color("#FFFFFF")
