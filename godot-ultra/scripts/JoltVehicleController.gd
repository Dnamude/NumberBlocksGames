class_name JoltVehicleController
extends RigidBody3D

## True Jolt 3D Physics vehicle controller (+Z forward) featuring 4-corner
## raycast spring-damper suspension, toddler-safe PD upright stabilization,
## Drift Mini-Turbo (3 tiers), Slipstream Drafting, On-Demand Active Power,
## AI F1 overtaking & avoidance, and real Jolt tumbling debris spawning.

signal math_bump_requested(other_vehicle: JoltVehicleController)
signal active_power_triggered(vehicle: JoltVehicleController, label: String)
signal drift_boost_triggered(vehicle: JoltVehicleController, tier: int)

@export var is_player: bool = false
@export var player_index: int = 0 # 0 = P1, 1 = P2
@export var is_friendly_helper: bool = false
@export var counts_in_standings: bool = true

var racer_id: int = 4
var kart_visual: NumberblockKart = null

# Track-relative state (O(1) incremental tracking along TrackGenerator)
var track_s: float = 0.0
var track_lane: float = 0.0
var current_speed_mps: float = 0.0
var is_grounded: bool = true
var is_airborne: bool = false
var lateral_slip: float = 0.0
var race_place: int = 10
var finished: bool = false
var finish_time: float = 0.0

# Gameplay timers & meters
var boost_timer: float = 0.0
var boost_bonus_mps: float = 9.0
var mud_timer: float = 0.0
var bump_slow_timer: float = 0.0
var bump_cooldown: float = 0.0
var sneeze_timer: float = 0.0
var celebrate_timer: float = 0.0

var drift_charge: float = 0.0
var drift_tier: int = 0
var _was_drifting: bool = false
var _drift_dir: float = 0.0

var power_charge: float = 0.55
var shield_active: bool = false
var slipstream_charge: float = 0.0
var is_slipstreaming: bool = false

# AI driver state
var ai_home_lane: float = 0.0
var ai_target_lane: float = 0.0
var ai_speed_factor: float = 1.0
var ai_lane_timer: float = 1.2
var _ai_behavior: RacerAIBehavior = null

# Suspension telemetry
var suspension_telemetry: Dictionary = {
	"pitch": 0.0,
	"roll": 0.0,
	"wheel_compressions": [0.0, 0.0, 0.0, 0.0],
	"lateral_slip": 0.0,
	"ground_clearance": 0.35,
}

var _track_ref: Node = null
var _grid_locked: bool = false
var _grid_pos: Vector3 = Vector3.ZERO
var _grid_basis: Basis = Basis.IDENTITY
var _coyote_timer: float = 0.0
var _jump_cooldown: float = 0.0
var _passive_ability_timer: float = 8.0
var _last_place: int = 10
var _prev_steer: float = 0.0
var _collision_shape: CollisionShape3D = null
var _kart_pool: Dictionary = {} # int racer_id -> NumberblockKart (instant <0.05ms transform swap!)
var _night_lights_enabled: bool = false
var _ray_query: PhysicsRayQueryParameters3D = null


func _ready() -> void:
	mass = 380.0
	linear_damp = 0.45
	angular_damp = 4.2
	continuous_cd = true
	can_sleep = false
	collision_layer = 2
	collision_mask = 1 | 2
	gravity_scale = 1.8

	var pmat := PhysicsMaterial.new()
	pmat.friction = 0.12
	pmat.bounce = 0.15
	physics_material_override = pmat

	_ray_query = PhysicsRayQueryParameters3D.new()
	_ray_query.collision_mask = 1 | 8
	_ray_query.exclude = [get_rid()]

	if _collision_shape == null:
		_collision_shape = CollisionShape3D.new()
		var box := BoxShape3D.new()
		box.size = Vector3(1.52, 1.05, 2.55)
		_collision_shape.shape = box
		_collision_shape.position = Vector3(0.0, 0.62, 0.0)
		add_child(_collision_shape)


func setup_racer(p_id: int, p_is_player: bool, p_player_index: int = 0, p_track: Node = null, p_helper: bool = false) -> void:
	racer_id = clampi(p_id, 1, 20)
	is_player = p_is_player
	player_index = p_player_index
	is_friendly_helper = p_helper
	counts_in_standings = not p_helper
	_track_ref = p_track

	if kart_visual == null:
		kart_visual = _get_or_create_pooled_kart(racer_id)
		kart_visual.visible = true
	else:
		_activate_pooled_kart(racer_id, false)

	var spec: Dictionary = _get_spec_safe(racer_id)
	var kind: String = str(spec.get("ability_kind", ""))
	shield_active = (kind == "rainbow-shield") and _abilities_enabled()
	kart_visual.set_shield_active(shield_active)
	kart_visual.set_night_lights(_night_lights_enabled)
	power_charge = 0.65 if is_player else 0.0
	ai_speed_factor = randf_range(0.90, 1.04) if not is_friendly_helper else randf_range(0.76, 0.88)


func prewarm_kart_pool(ids: Array[int]) -> void:
	for rid in ids:
		var cid: int = clampi(rid, 1, 20)
		var k: NumberblockKart = _get_or_create_pooled_kart(cid)
		k.visible = (cid == racer_id)
		k.set_night_lights(_night_lights_enabled)


func _get_or_create_pooled_kart(id: int) -> NumberblockKart:
	var cid: int = clampi(id, 1, 20)
	if _kart_pool.has(cid):
		var existing: NumberblockKart = _kart_pool[cid] as NumberblockKart
		if is_instance_valid(existing):
			return existing
	var nk := NumberblockKart.new(cid)
	nk.name = "KartVisual_%d" % cid
	nk.visible = false
	add_child(nk)
	nk.set_night_lights(_night_lights_enabled)
	_kart_pool[cid] = nk
	return nk


func _activate_pooled_kart(new_id: int, is_recoil: bool) -> void:
	var cid: int = clampi(new_id, 1, 20)
	var next_kart: NumberblockKart = _get_or_create_pooled_kart(cid)
	if is_instance_valid(kart_visual) and kart_visual != next_kart:
		kart_visual.visible = false
	kart_visual = next_kart
	kart_visual.visible = true
	kart_visual.set_night_lights(_night_lights_enabled)
	kart_visual.trigger_transform_pop(is_recoil)


static var _debris_mesh: BoxMesh = null
static var _debris_shape: BoxShape3D = null
static var _debris_pmat: PhysicsMaterial = null
static var _debris_mats: Dictionary = {}

var _visual_anim_state: String = "idle"
var _visual_boosting: bool = false


func _process(dt: float) -> void:
	if kart_visual == null:
		return
	var safe_dt: float = clampf(dt, 0.0, 0.05)
	if _grid_locked:
		kart_visual.update_visuals(safe_dt, 0.0, 0.0, suspension_telemetry, false, "idle")
		return
	kart_visual.set_boost_visual(_visual_boosting, safe_dt)
	kart_visual.set_drift_visual(drift_tier, _was_drifting)
	kart_visual.update_visuals(safe_dt, current_speed_mps, _prev_steer, suspension_telemetry, is_airborne, _visual_anim_state)


func set_racer_number(new_id: int, is_recoil: bool = false) -> void:
	var clamped: int = clampi(new_id, 1, 20)
	racer_id = clamped
	if is_player:
		# Instant O(1) pooled swap (< 0.05 ms, ZERO mid-race GLB/Label3D/particle rebuild hitch!)
		_activate_pooled_kart(clamped, is_recoil)
	elif kart_visual != null:
		kart_visual.set_driver(clamped, is_recoil)
	if kart_visual != null:
		var spec: Dictionary = _get_spec_safe(racer_id)
		var kind: String = str(spec.get("ability_kind", ""))
		shield_active = (kind == "rainbow-shield") and _abilities_enabled()
		kart_visual.set_shield_active(shield_active)


func set_night_lights(enabled: bool) -> void:
	_night_lights_enabled = enabled
	for k in _kart_pool.values():
		var nk := k as NumberblockKart
		if is_instance_valid(nk):
			nk.set_night_lights(enabled)
	if kart_visual != null:
		kart_visual.set_night_lights(enabled)


func lock_to_grid(s_val: float, lane_x: float, track: Node) -> void:
	_track_ref = track
	track_s = s_val
	track_lane = lane_x
	var world_pos: Vector3 = _sample_world_pos(track, s_val, lane_x, 0.08)
	var samp: Dictionary = _sample_track(track, s_val)
	var fwd: Vector3 = (samp.get("tangent", Vector3(0, 0, 1)) as Vector3).normalized()
	var up_v: Vector3 = (samp.get("up", Vector3.UP) as Vector3).normalized()
	var right_v: Vector3 = up_v.cross(fwd).normalized()
	var ortho_up: Vector3 = fwd.cross(right_v).normalized()
	var x_axis: Vector3 = ortho_up.cross(fwd).normalized()
	var basis := Basis(x_axis, ortho_up, fwd)

	_grid_pos = world_pos
	_grid_basis = basis
	_grid_locked = true
	global_transform = Transform3D(basis, world_pos)
	linear_velocity = Vector3.ZERO
	angular_velocity = Vector3.ZERO
	current_speed_mps = 0.0
	freeze = true
	reset_physics_interpolation()


func release_from_grid() -> void:
	_grid_locked = false
	freeze = false
	sleeping = false
	if _abilities_enabled():
		var kind: String = str(_get_spec_safe(racer_id).get("ability_kind", ""))
		if kind == "rocket-start":
			trigger_boost(2.6, 11.5)


func teleport_to_track(s_val: float, lane_x: float, track: Node) -> void:
	_track_ref = track
	track_s = s_val
	track_lane = lane_x
	var world_pos: Vector3 = _sample_world_pos(track, s_val, lane_x, 0.14)
	var samp: Dictionary = _sample_track(track, s_val)
	var fwd: Vector3 = (samp.get("tangent", Vector3(0, 0, 1)) as Vector3).normalized()
	var up_v: Vector3 = (samp.get("up", Vector3.UP) as Vector3).normalized()
	var x_axis: Vector3 = up_v.cross(fwd).normalized()
	var ortho_up: Vector3 = fwd.cross(x_axis).normalized()
	global_transform = Transform3D(Basis(x_axis, ortho_up, fwd), world_pos)
	linear_velocity = fwd * maxf(6.0, current_speed_mps * 0.6)
	angular_velocity = Vector3.ZERO
	reset_physics_interpolation()


func launch_off_ramp(launch_vy: float, smp: Dictionary) -> void:
	var tangent: Vector3 = (smp.get("tangent", Vector3(0, 0, 1)) as Vector3).normalized()
	var tan_h := Vector3(tangent.x, 0.0, tangent.z)
	tan_h = tan_h.normalized() if tan_h.length_squared() > 0.0001 else Vector3(0.0, 0.0, 1.0)
	var right_h := Vector3(-tan_h.z, 0.0, tan_h.x)
	var fwd_spd: float = maxf(linear_velocity.x * tan_h.x + linear_velocity.z * tan_h.z, maxf(18.0, current_speed_mps))
	var raw_lat: float = linear_velocity.x * right_h.x + linear_velocity.z * right_h.z
	var damped_lat: float = clampf(raw_lat * 0.22, -3.0, 3.0)
	var next_vy: float = maxf(linear_velocity.y, launch_vy)
	linear_velocity = Vector3(
		tan_h.x * fwd_spd + right_h.x * damped_lat,
		next_vy,
		tan_h.z * fwd_spd + right_h.z * damped_lat
	)
	angular_velocity = Vector3(angular_velocity.x * 0.3, angular_velocity.y * 0.15, angular_velocity.z * 0.15)
	is_grounded = false


func trigger_boost(duration: float = 1.6, bonus_mps: float = -1.0) -> void:
	boost_timer = maxf(boost_timer, duration)
	if bonus_mps > 0.0:
		boost_bonus_mps = bonus_mps
	else:
		var preset: Dictionary = _get_speed_preset()
		boost_bonus_mps = float(preset.get("boost_bonus", 9.0))
	if _abilities_enabled() and racer_id == 18:
		boost_timer *= 1.15


func trigger_mud(duration: float = 1.2) -> void:
	if _abilities_enabled():
		var kind: String = str(_get_spec_safe(racer_id).get("ability_kind", ""))
		if kind == "terrain-armor":
			return
	mud_timer = maxf(mud_timer, duration)


func trigger_bump_recovery(duration: float = 0.85) -> void:
	bump_slow_timer = maxf(bump_slow_timer, duration)
	bump_cooldown = 1.4


func try_consume_shield() -> bool:
	if shield_active:
		shield_active = false
		if kart_visual != null:
			kart_visual.set_shield_active(false)
		trigger_boost(1.4, 10.0)
		return true
	return false


func step_physics(
	dt: float,
	input: Dictionary,
	track: Node,
	all_vehicles: Array,
	player_vehicle: JoltVehicleController = null
) -> void:
	_track_ref = track
	if _grid_locked:
		global_transform = Transform3D(_grid_basis, _grid_pos)
		_visual_anim_state = "idle"
		_visual_boosting = false
		return

	# Tick timers
	boost_timer = maxf(0.0, boost_timer - dt)
	mud_timer = maxf(0.0, mud_timer - dt)
	bump_slow_timer = maxf(0.0, bump_slow_timer - dt)
	bump_cooldown = maxf(0.0, bump_cooldown - dt)
	sneeze_timer = maxf(0.0, sneeze_timer - dt)
	celebrate_timer = maxf(0.0, celebrate_timer - dt)
	_jump_cooldown = maxf(0.0, _jump_cooldown - dt)

	# Update track_s & track_lane via local track sample projection
	var samp: Dictionary = _update_track_projection(track)
	var tangent: Vector3 = (samp.get("tangent", Vector3(0, 0, 1)) as Vector3).normalized()
	var right_vec: Vector3 = (samp.get("right", Vector3(1, 0, 0)) as Vector3).normalized()
	var track_up: Vector3 = (samp.get("up", Vector3.UP) as Vector3).normalized()
	var track_pos: Vector3 = samp.get("position", Vector3.ZERO) as Vector3
	var road_half_w: float = float(samp.get("width", 22.0)) * 0.5
	var curvature: float = float(samp.get("curvature", 0.0))

	# True banked road surface position at the kart's actual lateral lane!
	var clamped_lane_for_surf: float = clampf(track_lane, -road_half_w, road_half_w)
	var surface_pos: Vector3 = track_pos + right_vec * clamped_lane_for_surf

	# 4-Corner Raycast Suspension (hitting layer 1 static track & layer 8 ramps)
	_apply_suspension_and_upright(dt, surface_pos, track_up)

	# Determine effective input (player vs AI)
	var eff_steer: float = 0.0
	var want_jump: bool = false
	var want_drift: bool = false
	var want_power: bool = false
	var speed_mult: float = 1.0

	if is_player:
		eff_steer = clampf(float(input.get("steer", 0.0)), -1.0, 1.0)
		want_jump = bool(input.get("jump", false))
		want_drift = bool(input.get("drift", false))
		want_power = bool(input.get("power", false))
		if is_grounded and _auto_steer_enabled() and absf(eff_steer) < 0.08:
			var edge_ratio: float = absf(track_lane) / maxf(2.0, road_half_w)
			if edge_ratio > 0.52:
				eff_steer = -signf(track_lane) * clampf((edge_ratio - 0.52) * 1.4, 0.0, 0.45)
	else:
		var ai_cmd: Dictionary = _compute_ai_command(dt, track, samp, curvature, road_half_w, all_vehicles, player_vehicle)
		eff_steer = float(ai_cmd.steer)
		speed_mult = float(ai_cmd.speed_mult)

	_prev_steer = lerpf(_prev_steer, eff_steer, 1.0 - exp(-14.0 * dt))

	# Pure horizontal XZ basis (prevents vertical jump velocity from leaking into lateral grip on banked curves)
	var tan_horiz := Vector3(tangent.x, 0.0, tangent.z)
	tan_horiz = tan_horiz.normalized() if tan_horiz.length_squared() > 0.0001 else Vector3(0.0, 0.0, 1.0)
	var track_right_horiz := Vector3(-tan_horiz.z, 0.0, tan_horiz.x)
	var smp_ahead: Dictionary = _sample_track(track, track_s + 1.5)
	var tan_a: Vector3 = (smp_ahead.get("tangent", tangent) as Vector3)
	var tan_a_h := Vector3(tan_a.x, 0.0, tan_a.z)
	tan_a_h = tan_a_h.normalized() if tan_a_h.length_squared() > 0.0001 else tan_horiz
	# Positive kappa_right = track curves toward +track_right_horiz; negative = curves toward -track_right_horiz
	var kappa_right: float = (tan_a_h - tan_horiz).dot(track_right_horiz) / 1.5

	var fwd_horiz := Vector3(global_basis.z.x, 0.0, global_basis.z.z)
	fwd_horiz = fwd_horiz.normalized() if fwd_horiz.length_squared() > 0.0001 else tan_horiz
	var right_horiz := Vector3(fwd_horiz.z, 0.0, -fwd_horiz.x)
	var v_fwd: float = linear_velocity.x * fwd_horiz.x + linear_velocity.z * fwd_horiz.z
	var v_lat: float = linear_velocity.x * right_horiz.x + linear_velocity.z * right_horiz.z
	current_speed_mps = maxf(0.0, v_fwd)
	lateral_slip = clampf(absf(v_lat) / maxf(6.0, absf(v_fwd)), 0.0, 1.0)
	suspension_telemetry["lateral_slip"] = lateral_slip

	# Slipstream check behind rival
	_update_slipstream(dt, all_vehicles)

	# Drift Mini-Turbo logic
	if is_player and want_drift and is_grounded and absf(eff_steer) > 0.22 and v_fwd > 8.0:
		if not _was_drifting:
			_was_drifting = true
			_drift_dir = signf(eff_steer)
		var drift_rate: float = 1.0
		if _abilities_enabled() and racer_id in [8, 12]:
			drift_rate = 1.38
		drift_charge += dt * drift_rate
		if drift_charge >= 2.05:
			drift_tier = 3
		elif drift_charge >= 1.20:
			drift_tier = 2
		elif drift_charge >= 0.52:
			drift_tier = 1
		else:
			drift_tier = 0
	else:
		if _was_drifting and drift_tier > 0:
			var d_dur: float = 0.72 if drift_tier == 1 else (1.28 if drift_tier == 2 else 1.95)
			trigger_boost(d_dur, 7.5 + float(drift_tier) * 2.0)
			power_charge = minf(1.0, power_charge + 0.14 * float(drift_tier))
			drift_boost_triggered.emit(self, drift_tier)
		_was_drifting = false
		drift_charge = 0.0
		drift_tier = 0

	# Active Power charge & trigger
	if is_player:
		power_charge = minf(1.0, power_charge + dt * 0.055)
		if want_power and power_charge >= 1.0:
			_activate_on_demand_power()
		_tick_passive_ability(dt)

	# Jump (with coyote time)
	if is_grounded:
		_coyote_timer = 0.14
	else:
		_coyote_timer = maxf(0.0, _coyote_timer - dt)

	if want_jump and _coyote_timer > 0.0 and _jump_cooldown <= 0.0:
		var jump_vel: float = 7.8
		if _abilities_enabled() and racer_id in [2, 13, 14]:
			jump_vel = 9.4
		linear_velocity.y = maxf(linear_velocity.y, jump_vel)
		_coyote_timer = 0.0
		_jump_cooldown = 0.45
		is_grounded = false

	# Target speed calculation
	var preset: Dictionary = _get_speed_preset()
	var base_cruise: float = float(preset.get("cruise", 20.5))
	var spec: Dictionary = _get_spec_safe(racer_id)
	var target_speed: float = base_cruise * speed_mult
	if not is_player:
		target_speed *= ai_speed_factor
	if boost_timer > 0.0:
		target_speed += boost_bonus_mps
	if is_slipstreaming:
		target_speed *= 1.18
	if mud_timer > 0.0:
		target_speed *= 0.68
	if bump_slow_timer > 0.0:
		target_speed *= 0.72
	if finished:
		target_speed *= 0.45

	# Apply smooth forward drive, lateral grip & steering forces (pure XZ to prevent banked jump sideways throws)
	var accel_gain: float = 4800.0 if v_fwd < target_speed else 2200.0
	var fwd_force: float = clampf(target_speed - v_fwd, -14.0, 22.0) * accel_gain * 0.12
	var grip_coeff: float = 5.4 if _was_drifting else 11.8
	if _abilities_enabled() and racer_id in [4, 8, 12, 19]:
		grip_coeff *= 1.25
	var steer_speed: float = float(preset.get("steer_speed", 10.5))

	if is_grounded:
		apply_central_force(fwd_horiz * fwd_force)
		apply_central_force(-right_horiz * clampf(v_lat, -28.0, 28.0) * mass * grip_coeff)
		if absf(eff_steer) < 0.08:
			apply_central_force(track_right_horiz * (v_fwd * v_fwd * kappa_right * mass * 0.45))
		var curve_yaw_rate: float = -v_fwd * kappa_right
		var target_yaw_rate: float = -eff_steer * (1.85 if _was_drifting else 1.48) * (steer_speed / 10.5)
		var tangent_align: float = fwd_horiz.cross(tan_horiz).y
		var heading_assist: float = tangent_align * (3.2 if is_player else 4.2)
		var desired_ang_y: float = target_yaw_rate + curve_yaw_rate + heading_assist
		var yaw_err: float = clampf(desired_ang_y - angular_velocity.dot(track_up), -8.0, 8.0)
		apply_torque(track_up * yaw_err * 920.0)
	else:
		var v_tan_air: float = linear_velocity.x * tan_horiz.x + linear_velocity.z * tan_horiz.z
		var air_fwd_force: float = clampf(target_speed - v_tan_air, -10.0, 16.0) * 320.0
		apply_central_force(tan_horiz * air_fwd_force)
		var v_track_lat: float = linear_velocity.x * track_right_horiz.x + linear_velocity.z * track_right_horiz.z
		var desired_air_lat: float = eff_steer * 5.2
		var air_lat_err: float = clampf(v_track_lat - desired_air_lat, -18.0, 18.0)
		var centripetal_air: float = v_tan_air * v_tan_air * kappa_right * mass
		apply_central_force(track_right_horiz * (centripetal_air - air_lat_err * mass * 12.0))
		var curve_yaw_rate: float = -v_tan_air * kappa_right
		var target_yaw_rate: float = -eff_steer * 0.35 * (1.48 * steer_speed / 10.5)
		var tangent_align: float = fwd_horiz.cross(tan_horiz).y
		var heading_assist: float = tangent_align * (3.2 if is_player else 4.2)
		var desired_ang_y: float = target_yaw_rate + curve_yaw_rate + heading_assist
		var yaw_err: float = clampf(desired_ang_y - angular_velocity.y, -8.0, 8.0)
		apply_torque(Vector3.UP * yaw_err * 620.0)

	# Smooth horizontal lateral cushion guard (forces + velocity damping only — NEVER mutating global_position!)
	var max_lane: float = maxf(2.0, road_half_w - 1.25)
	if absf(track_lane) > max_lane:
		var push_in: float = -signf(track_lane)
		var excess: float = minf(absf(track_lane) - max_lane, 12.0)
		apply_central_force(track_right_horiz * push_in * (2400.0 + excess * 4200.0))
		var outward_vel: float = linear_velocity.x * (track_right_horiz.x * -push_in) + linear_velocity.z * (track_right_horiz.z * -push_in)
		if outward_vel > 0.0:
			linear_velocity += track_right_horiz * push_in * outward_vel * clampf(dt * 12.0, 0.0, 0.85)

	# True banked-surface safety cushion (vertical-only lift so banked landings never kick sideways!)
	var height_above_road: float = (global_position - surface_pos).dot(track_up)
	if height_above_road < -0.15:
		var rescue_v: float = clampf((-0.05 - height_above_road) * 14.0, 1.5, 9.0)
		if linear_velocity.y < rescue_v:
			linear_velocity.y = rescue_v
		is_grounded = true
	if height_above_road < -1.8:
		# Extreme out-of-bounds fallback only (resets interpolation cleanly)
		teleport_to_track(track_s, clampf(track_lane, -max_lane * 0.7, max_lane * 0.7), track)

	# Overtake sprint ability (11)
	if is_player and _abilities_enabled() and str(spec.get("ability_kind", "")) == "overtake-sprint":
		if race_place < _last_place:
			trigger_boost(1.2, 8.5)
		_last_place = race_place

	# Visual state snapshot (rendered smoothly at display refresh rate in _process)
	is_airborne = not is_grounded and height_above_road > 0.42
	_visual_boosting = (boost_timer > 0.0 or is_slipstreaming)
	if celebrate_timer > 0.0:
		_visual_anim_state = "celebrate"
	elif sneeze_timer > 0.0:
		_visual_anim_state = "sneeze"
	elif bump_slow_timer > 0.0:
		_visual_anim_state = "bump"
	elif is_airborne:
		_visual_anim_state = "airborne"
	elif _visual_boosting:
		_visual_anim_state = "boost"
	elif _was_drifting:
		_visual_anim_state = "drift"
	else:
		_visual_anim_state = "racing"


func _apply_suspension_and_upright(_dt: float, _surface_pos: Vector3, track_up: Vector3) -> void:
	var space: PhysicsDirectSpaceState3D = get_world_3d().direct_space_state
	var corners: Array[Vector3] = [
		Vector3(-0.75, 0.55, 0.88),
		Vector3(0.75, 0.55, 0.88),
		Vector3(-0.75, 0.55, -0.88),
		Vector3(0.75, 0.55, -0.88),
	]
	var rest_len: float = 0.84
	var max_ray: float = 1.24
	var k_spring: float = 4200.0
	var d_damper: float = 1280.0
	var down_dir: Vector3 = -global_basis.y
	var comps: Array[float] = [0.0, 0.0, 0.0, 0.0]
	var hit_count: int = 0
	var min_clear: float = 1.2

	for i in range(4):
		var origin: Vector3 = global_transform * corners[i]
		_ray_query.from = origin
		_ray_query.to = origin + down_dir * max_ray
		var hit: Dictionary = space.intersect_ray(_ray_query)
		if not hit.is_empty():
			hit_count += 1
			var hit_pos: Vector3 = hit.position as Vector3
			var dist: float = origin.distance_to(hit_pos)
			min_clear = minf(min_clear, maxf(0.0, dist - 0.55))
			var comp: float = maxf(0.0, rest_len - dist)
			comps[i] = clampf(comp * 0.42, -0.11, 0.13)
			var corner_vel: Vector3 = linear_velocity + angular_velocity.cross(origin - global_position)
			var vel_along_up: float = corner_vel.y
			var f_mag: float = clampf(comp * k_spring - vel_along_up * d_damper, 0.0, 2500.0)
			apply_force(Vector3.UP * f_mag, origin - global_position)

	is_grounded = hit_count > 0
	suspension_telemetry["wheel_compressions"] = comps
	suspension_telemetry["ground_clearance"] = min_clear

	# Smooth quaternion/torque upright stabilization toward banked track_up (NO direct global_basis overwrite!)
	var target_up: Vector3 = track_up.lerp(Vector3.UP, 0.22).normalized()
	var rot_axis: Vector3 = global_basis.y.cross(target_up)
	var dot_up: float = clampf(global_basis.y.dot(target_up), -1.0, 1.0)
	var tilt_angle: float = acos(dot_up)
	if rot_axis.length_squared() > 0.00001:
		var ang_yaw: Vector3 = target_up * angular_velocity.dot(target_up)
		var ang_tilt: Vector3 = angular_velocity - ang_yaw
		var stiffness: float = 5600.0 if tilt_angle < 0.35 else 8800.0
		var torque_vec: Vector3 = rot_axis.normalized() * tilt_angle * stiffness - ang_tilt * 620.0
		torque_vec -= target_up * torque_vec.dot(target_up)
		apply_torque(torque_vec)

	# Smooth tilt angular-velocity cap (prevents rollovers cleanly without Euler gimbal snaps)
	var yaw_comp: Vector3 = target_up * angular_velocity.dot(target_up)
	var non_yaw: Vector3 = angular_velocity - yaw_comp
	if non_yaw.length() > 3.2:
		angular_velocity = yaw_comp + non_yaw.normalized() * 3.2

	# Telemetry for chassis pitch/roll visual lean
	var fwd_vel_pitch: float = clampf(-linear_velocity.y * 0.012, -0.14, 0.14)
	suspension_telemetry["pitch"] = fwd_vel_pitch
	suspension_telemetry["roll"] = clampf(-_prev_steer * 0.085, -0.13, 0.13)


func _update_track_projection(track: Node) -> Dictionary:
	if track == null or not track.has_method("sample_at"):
		return {
			"position": Vector3(0.0, 0.0, track_s),
			"tangent": Vector3(0, 0, 1),
			"right": Vector3(1, 0, 0),
			"up": Vector3(0, 1, 0),
			"width": 22.0,
			"curvature": 0.0,
		}
	var s_samp: Dictionary = track.sample_at(track_s)
	var p: Vector3 = s_samp.get("position", Vector3.ZERO) as Vector3
	var tan_v: Vector3 = (s_samp.get("tangent", Vector3(0, 0, 1)) as Vector3).normalized()
	var tan_h := Vector3(tan_v.x, 0.0, tan_v.z)
	tan_h = tan_h.normalized() if tan_h.length_squared() > 0.0001 else Vector3(0.0, 0.0, 1.0)
	var delta_prev: Vector3 = global_position - p
	var ds: float = delta_prev.x * tan_h.x + delta_prev.z * tan_h.z
	track_s = clampf(track_s + ds, 0.0, float(track.get("track_length")) + 40.0)

	var final_samp: Dictionary = track.sample_at(track_s)
	var final_p: Vector3 = final_samp.get("position", Vector3.ZERO) as Vector3
	var final_t: Vector3 = (final_samp.get("tangent", Vector3(0, 0, 1)) as Vector3).normalized()
	var final_r: Vector3 = (final_samp.get("right", Vector3(-1, 0, 0)) as Vector3).normalized()
	var f_tan_h := Vector3(final_t.x, 0.0, final_t.z)
	f_tan_h = f_tan_h.normalized() if f_tan_h.length_squared() > 0.0001 else Vector3(0.0, 0.0, 1.0)
	var f_right_h := Vector3(-f_tan_h.z, 0.0, f_tan_h.x)
	var cos_bank: float = maxf(0.5, final_r.x * f_right_h.x + final_r.z * f_right_h.z)
	var delta_fin: Vector3 = global_position - final_p
	track_lane = (delta_fin.x * f_right_h.x + delta_fin.z * f_right_h.z) / cos_bank
	return final_samp


func _compute_ai_command(
	dt: float,
	track: Node,
	_samp: Dictionary,
	curvature: float,
	road_half_w: float,
	all_vehicles: Array,
	player_vehicle: JoltVehicleController
) -> Dictionary:
	if _ai_behavior == null:
		_ai_behavior = RacerAIBehavior.new()
		_ai_behavior.configure(racer_id)
		add_child(_ai_behavior)

	var has_hazard: bool = false
	var hazard_dist: float = 999.0
	var hazard_lane: float = 0.0
	var has_boost: bool = false
	var boost_dist: float = 999.0
	var boost_lane: float = 0.0

	if track != null:
		var feats: Variant = track.get("features")
		if feats is Array:
			for f in (feats as Array):
				if not (f is Dictionary):
					continue
				var fd := f as Dictionary
				if bool(fd.get("triggered", false)):
					continue
				var ftype: String = str(fd.get("type", ""))
				var f_s: float = float(fd.get("z", fd.get("s", 0.0)))
				var ahead: float = f_s - track_s
				if ahead <= 0.5 or ahead > 34.0:
					continue
				var f_lane: float = float(fd.get("laneX", fd.get("lane_x", 0.0))) * (road_half_w - 1.5)
				if ftype in ["rock", "mud-puddle", "double-dipper"]:
					if ahead < hazard_dist:
						has_hazard = true
						hazard_dist = ahead
						hazard_lane = f_lane
				elif ftype in ["ramp", "boost", "add-gate", "combine"]:
					if ahead < boost_dist:
						has_boost = true
						boost_dist = ahead
						boost_lane = f_lane

	var has_player: bool = player_vehicle != null and is_instance_valid(player_vehicle)
	var player_gap: float = (player_vehicle.track_s - track_s) if has_player else 0.0
	var player_lane: float = player_vehicle.track_lane if has_player else 0.0
	var player_alongside: bool = has_player and absf(player_gap) < 5.5 and absf(player_lane - track_lane) < 4.4
	var player_close: bool = has_player and absf(player_gap) < 8.5

	var rival_ahead_close: bool = false
	var best_rival_dist: float = 16.0
	var ahead_lane: float = 0.0
	for v in all_vehicles:
		if v == self or not is_instance_valid(v):
			continue
		var other := v as JoltVehicleController
		if other == null or other.is_player:
			continue
		var ds_o: float = other.track_s - track_s
		var dl_o: float = other.track_lane - track_lane
		if ds_o > 0.5 and ds_o < best_rival_dist and absf(dl_o) < 2.8:
			best_rival_dist = ds_o
			rival_ahead_close = true
			ahead_lane = other.track_lane

	var sensors: Dictionary = {
		"current_lane": track_lane,
		"road_half_w": road_half_w,
		"curvature": curvature,
		"has_hazard": has_hazard,
		"hazard_dist": hazard_dist,
		"hazard_lane": hazard_lane,
		"has_boost": has_boost,
		"boost_dist": boost_dist,
		"boost_lane": boost_lane,
		"has_player": has_player,
		"player_gap": player_gap,
		"player_lane": player_lane,
		"player_alongside": player_alongside,
		"player_close": player_close,
		"rival_ahead_close": rival_ahead_close,
		"ahead_lane": ahead_lane,
		"is_helper": is_friendly_helper,
	}
	var out: Dictionary = _ai_behavior.evaluate(dt, sensors)
	ai_target_lane = _ai_behavior.smoothed_lane
	return out


func _update_slipstream(dt: float, all_vehicles: Array) -> void:
	if not is_player:
		is_slipstreaming = false
		return
	var drafting: bool = false
	for v in all_vehicles:
		if v == self or not is_instance_valid(v):
			continue
		var other := v as JoltVehicleController
		if other == null:
			continue
		var ds: float = other.track_s - track_s
		var dl: float = absf(other.track_lane - track_lane)
		if ds > 2.5 and ds < 16.5 and dl < 2.4:
			drafting = true
			break
	if drafting:
		var rate: float = 0.85 if (_abilities_enabled() and racer_id == 1) else 0.55
		slipstream_charge = minf(1.0, slipstream_charge + dt * rate)
	else:
		slipstream_charge = maxf(0.0, slipstream_charge - dt * 0.6)
	is_slipstreaming = slipstream_charge >= 0.65


func _activate_on_demand_power() -> void:
	power_charge = 0.0
	var spec: Dictionary = _get_spec_safe(racer_id)
	var kind: String = str(spec.get("ability_kind", "boost-charge"))
	var ab_name: String = str(spec.get("ability_name", "Turbo Burst!"))
	match kind:
		"rainbow-shield":
			shield_active = true
			if kart_visual != null:
				kart_visual.set_shield_active(true)
			trigger_boost(1.4, 9.5)
		"air-ace":
			linear_velocity.y = maxf(linear_velocity.y, 9.8)
			trigger_boost(1.8, 10.5)
		"sneeze-jet":
			sneeze_timer = 0.75
			trigger_boost(2.2, 12.0)
		_:
			trigger_boost(2.1, 11.2)
	celebrate_timer = 0.9
	active_power_triggered.emit(self, ab_name)


func _tick_passive_ability(dt: float) -> void:
	if not _abilities_enabled():
		return
	var kind: String = str(_get_spec_safe(racer_id).get("ability_kind", ""))
	if kind in ["lucky-dice", "sneeze-jet"]:
		_passive_ability_timer -= dt
		if _passive_ability_timer <= 0.0:
			_passive_ability_timer = 13.0
			if kind == "sneeze-jet":
				sneeze_timer = 0.75
				trigger_boost(1.6, 10.5)
				active_power_triggered.emit(self, "Ah-CHOO Jet!")
			else:
				var roll: int = randi_range(1, 6)
				trigger_boost(0.8 + float(roll) * 0.25, 8.5 + float(roll) * 0.7)
				active_power_triggered.emit(self, "Lucky Dice: %d!" % roll)


static func spawn_jolt_debris(parent_node: Node3D, origin_pos: Vector3, base_vel: Vector3, color: Color, count: int = 5) -> void:
	if parent_node == null:
		return
	if _debris_mesh == null:
		_debris_mesh = BoxMesh.new()
		_debris_mesh.size = Vector3(0.36, 0.36, 0.36)
	if _debris_shape == null:
		_debris_shape = BoxShape3D.new()
		_debris_shape.size = Vector3(0.36, 0.36, 0.36)
	if _debris_pmat == null:
		_debris_pmat = PhysicsMaterial.new()
		_debris_pmat.bounce = 0.52
		_debris_pmat.friction = 0.45

	var col_key: String = color.to_html(false)
	var debris_mat: StandardMaterial3D
	if _debris_mats.has(col_key):
		debris_mat = _debris_mats[col_key] as StandardMaterial3D
	else:
		debris_mat = StandardMaterial3D.new()
		debris_mat.albedo_color = color
		debris_mat.roughness = 0.28
		debris_mat.clearcoat_enabled = true
		debris_mat.clearcoat = 0.65
		_debris_mats[col_key] = debris_mat

	for i in range(count):
		var rb := RigidBody3D.new()
		rb.mass = 12.0
		rb.collision_layer = 4
		rb.collision_mask = 1 | 4
		rb.physics_material_override = _debris_pmat
		rb.position = origin_pos + Vector3(randf_range(-0.6, 0.6), 0.6 + float(i) * 0.25, randf_range(-0.5, 0.5))

		var mi := MeshInstance3D.new()
		mi.mesh = _debris_mesh
		mi.material_override = debris_mat
		rb.add_child(mi)

		var cs := CollisionShape3D.new()
		cs.shape = _debris_shape
		rb.add_child(cs)

		parent_node.add_child(rb)
		rb.linear_velocity = base_vel * 0.45 + Vector3(randf_range(-5.5, 5.5), randf_range(5.0, 9.5), randf_range(-4.0, 4.0))
		rb.angular_velocity = Vector3(randf_range(-9.0, 9.0), randf_range(-9.0, 9.0), randf_range(-9.0, 9.0))

		var timer: SceneTreeTimer = rb.get_tree().create_timer(2.2)
		timer.timeout.connect(func() -> void:
			if is_instance_valid(rb):
				rb.queue_free()
		)


func _sample_track(track: Node, s_val: float) -> Dictionary:
	if track != null and track.has_method("sample_at"):
		return track.sample_at(s_val)
	return {"position": Vector3(0, 0, s_val), "tangent": Vector3(0, 0, 1), "right": Vector3(1, 0, 0), "up": Vector3(0, 1, 0), "width": 22.0, "curvature": 0.0}


func _sample_world_pos(track: Node, s_val: float, lane_m: float, y_off: float) -> Vector3:
	if track != null and track.has_method("sample_at"):
		var smp: Dictionary = track.sample_at(s_val)
		return (smp["position"] as Vector3) + (smp["right"] as Vector3) * lane_m + (smp["up"] as Vector3) * y_off
	return Vector3(lane_m, y_off, s_val)


func _get_spec_safe(id: int) -> Dictionary:
	var gd = get_node_or_null("/root/GameData")
	if gd != null and gd.has_method("get_spec"):
		return gd.get_spec(id)
	return {"id": id, "ability_kind": "boost-charge", "ability_name": "Turbo Boost"}


func _get_speed_preset() -> Dictionary:
	var gd = get_node_or_null("/root/GameData")
	if gd != null and gd.has_method("get_speed_preset"):
		var key: String = str(gd.settings.get("car_speed", "normal"))
		return gd.get_speed_preset(key)
	return {"cruise": 20.5, "boost_bonus": 9.0, "steer_speed": 10.5}


func _abilities_enabled() -> bool:
	var gd = get_node_or_null("/root/GameData")
	if gd != null:
		return bool(gd.settings.get("racer_abilities", true))
	return true


func _auto_steer_enabled() -> bool:
	var gd = get_node_or_null("/root/GameData")
	if gd != null:
		return bool(gd.settings.get("auto_steer_assist", true))
	return true
