class_name JoltVehicleController
extends RigidBody3D

## True Jolt 3D Physics vehicle controller (+Z forward) featuring 4-corner
## raycast spring-damper suspension (11 kN/m, ~0.15 m static sag), linear drag
## cancellation for 100% speed-target accuracy, Hop-Drift + 3-Tier Mini-Turbo
## (blue -> orange -> rainbow gold), Slipstream Drafting, On-Demand Active Power,
## boost-charge & blob-surge ability hooks, O(1) track/feature sensing, and
## real Jolt tumbling debris spawning.

signal math_bump_requested(other_vehicle: JoltVehicleController)
signal active_power_triggered(vehicle: JoltVehicleController, label: String)
signal drift_boost_triggered(vehicle: JoltVehicleController, tier: int)
signal drift_tier_changed(tier: int)

const HAZARD_FEATURE_TYPES: Array[String] = ["rock", "mud-puddle", "double-dipper"]
const REWARD_FEATURE_TYPES: Array[String] = ["ramp", "boost-pad", "merge-gate", "multiply-gate", "count-gate", "numberblob"]

const DRIFT_TIER1_CHARGE: float = 0.26
const DRIFT_TIER2_CHARGE: float = 0.60
const DRIFT_TIER3_CHARGE: float = 0.92


class TrackSampleState:
	extends RefCounted
	var position: Vector3 = Vector3.ZERO
	var tangent: Vector3 = Vector3(0.0, 0.0, 1.0)
	var right: Vector3 = Vector3(1.0, 0.0, 0.0)
	var up: Vector3 = Vector3.UP
	var width: float = 22.0
	var curvature: float = 0.0
	var curvature_ahead: float = 0.0
	var kappa_right: float = 0.0


@export var is_player: bool = false
@export var player_index: int = 0 # 0 = P1, 1 = P2
@export var is_friendly_helper: bool = false
@export var counts_in_standings: bool = true

var racer_id: int = 4
var kart_visual: NumberblockKart = null

# Track-relative state (O(1) single-sample projection along TrackGenerator)
var track_s: float = 0.0
var track_lane: float = 0.0
var current_speed_mps: float = 0.0
var is_grounded: bool = true
var is_airborne: bool = false
var lateral_slip: float = 0.0
var drift_angle_deg: float = 0.0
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
var _drift_hop_timer: float = 0.0

var power_charge: float = 0.55
var shield_active: bool = false
var slipstream_charge: float = 0.0
var is_slipstreaming: bool = false
var ability_blob_counter: int = 0

# AI driver state
var ai_home_lane: float = 0.0
var ai_target_lane: float = 0.0
var ai_speed_factor: float = 1.0
var ai_lane_timer: float = 1.2
var _ai_behavior: RacerAIBehavior = null

# Suspension & weight-shift telemetry
var suspension_telemetry: Dictionary = {
	"pitch": 0.0,
	"roll": 0.0,
	"wheel_compressions": [0.0, 0.0, 0.0, 0.0],
	"lateral_slip": 0.0,
	"ground_clearance": 0.16,
	"vertical_accel": 0.0,
	"longitudinal_accel": 0.0,
	"boost_active": false,
	"brake_amount": 0.0,
}

var _track_ref: Node = null
var _track_state: TrackSampleState = TrackSampleState.new()
var _grid_locked: bool = false
var _grid_pos: Vector3 = Vector3.ZERO
var _grid_basis: Basis = Basis.IDENTITY
var _coyote_timer: float = 0.0
var _jump_cooldown: float = 0.0
var _passive_ability_timer: float = 8.0
var _last_place: int = 10
var _prev_steer: float = 0.0
var _prev_vy: float = 0.0
var _prev_vfwd: float = 0.0
var _collision_shape: CollisionShape3D = null
var _kart_pool: Dictionary = {} # int racer_id -> NumberblockKart (instant <0.05ms transform swap!)
var _night_lights_enabled: bool = false
var _ray_query: PhysicsRayQueryParameters3D = null

# Amortized O(1) sorted feature cursor for AI sensing
var _cached_features_track_id: int = 0
var _cached_features_count: int = -1
var _sorted_feature_indices: PackedInt32Array = PackedInt32Array()
var _feature_scan_cursor: int = 0
var _prev_scan_s: float = -999.0


func _ready() -> void:
	mass = 380.0
	linear_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
	linear_damp = 0.45
	angular_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
	angular_damp = 1.0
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
	ability_blob_counter = 0
	_reset_feature_cursor()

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
	ai_speed_factor = randf_range(0.92, 1.04) if not is_friendly_helper else randf_range(0.76, 0.88)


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
	ability_blob_counter = 0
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
	_reset_feature_cursor()
	var samp: Dictionary = _sample_track(track, s_val)
	var fwd: Vector3 = (samp.get("tangent", Vector3(0, 0, 1)) as Vector3).normalized()
	var up_v: Vector3 = (samp.get("up", Vector3.UP) as Vector3).normalized()
	var right_v: Vector3 = (samp.get("right", Vector3(1, 0, 0)) as Vector3).normalized()
	var world_pos: Vector3 = (samp.get("position", Vector3(0, 0, s_val)) as Vector3) + right_v * lane_x + up_v * 0.04
	var x_axis: Vector3 = up_v.cross(fwd).normalized()
	var ortho_up: Vector3 = fwd.cross(x_axis).normalized()
	var basis := Basis(x_axis, ortho_up, fwd)

	_grid_pos = world_pos
	_grid_basis = basis
	_grid_locked = true
	global_transform = Transform3D(basis, world_pos)
	linear_velocity = Vector3.ZERO
	angular_velocity = Vector3.ZERO
	current_speed_mps = 0.0
	_prev_vy = 0.0
	_prev_vfwd = 0.0
	_set_drift_tier(0)
	_was_drifting = false
	drift_charge = 0.0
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
	_feature_scan_cursor = 0
	var samp: Dictionary = _sample_track(track, s_val)
	var fwd: Vector3 = (samp.get("tangent", Vector3(0, 0, 1)) as Vector3).normalized()
	var up_v: Vector3 = (samp.get("up", Vector3.UP) as Vector3).normalized()
	var right_v: Vector3 = (samp.get("right", Vector3(1, 0, 0)) as Vector3).normalized()
	var world_pos: Vector3 = (samp.get("position", Vector3(0, 0, s_val)) as Vector3) + right_v * lane_x + up_v * 0.12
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


## Fix B16: Racer 18's ×1.15 boost duration scales ONLY the incoming duration, never compounding stored boost_timer!
func trigger_boost(duration: float = 1.6, bonus_mps: float = -1.0) -> void:
	var incoming_duration: float = maxf(0.0, duration)
	if _abilities_enabled():
		var spec: Dictionary = _get_spec_safe(racer_id)
		var dur_mult: float = float(spec.get("boost_duration_multiplier", 1.15 if racer_id == 18 else 1.0))
		incoming_duration *= dur_mult

	var had_longer: bool = boost_timer > incoming_duration
	boost_timer = maxf(boost_timer, incoming_duration)
	if bonus_mps > 0.0:
		boost_bonus_mps = maxf(boost_bonus_mps, bonus_mps) if had_longer else bonus_mps
	else:
		var preset: Dictionary = _get_speed_preset()
		var preset_bonus: float = float(preset.get("boost_bonus", 9.0))
		boost_bonus_mps = maxf(boost_bonus_mps, preset_bonus) if had_longer else preset_bonus


func trigger_mud(duration: float = 1.2) -> void:
	if _abilities_enabled():
		var kind: String = str(_get_spec_safe(racer_id).get("ability_kind", ""))
		if kind == "terrain-armor":
			return
	mud_timer = maxf(mud_timer, duration)


func trigger_bump_recovery(duration: float = 0.85) -> void:
	var eff_dur: float = duration
	if _abilities_enabled() and racer_id == 19:
		eff_dur *= 0.45
	bump_slow_timer = maxf(bump_slow_timer, eff_dur)
	bump_cooldown = 1.4


func try_consume_shield() -> bool:
	if shield_active:
		shield_active = false
		if kart_visual != null:
			if kart_visual.has_method("trigger_shield_impact"):
				kart_visual.trigger_shield_impact(Vector3(0.0, 0.0, 1.85))
			kart_visual.set_shield_active(false)
		trigger_boost(1.4, 10.0)
		return true
	return false


## Returns the power-charge multiplier for boost-charge (Racer 3: 1.5x) and Step-Squad (Racer 15: 2.0x).
func get_charge_multiplier() -> float:
	if not _abilities_enabled():
		return 1.0
	var spec: Dictionary = _get_spec_safe(racer_id)
	var mult: float = float(spec.get("charge_multiplier", 1.0))
	if mult > 1.0:
		return mult
	var kind: String = str(spec.get("ability_kind", ""))
	if kind == "boost-charge":
		return 1.5
	if racer_id == 15:
		return 2.0
	return 1.0


## Adds power meter charge applying boost-charge / Step-Squad multipliers.
func add_power_charge(base_amount: float) -> void:
	if base_amount <= 0.0:
		return
	power_charge = clampf(power_charge + base_amount * get_charge_multiplier(), 0.0, 1.0)


## Hook for Numberblob pickup: applies boost-charge multiplier AND blob-surge automatic turbo
## (Racer 5 every 4 blobs, Racer 15 every 4 blobs + 2x charge, Racer 20 every 5 blobs).
func on_blob_collected(base_charge: float = 0.14) -> Dictionary:
	add_power_charge(base_charge)
	if not _abilities_enabled():
		return {"surged": false, "counter": ability_blob_counter, "threshold": 0, "label": ""}
	var spec: Dictionary = _get_spec_safe(racer_id)
	var kind: String = str(spec.get("ability_kind", ""))
	var threshold: int = int(spec.get("blob_surge_threshold", 0))
	if threshold <= 0 and kind == "blob-surge":
		threshold = 5 if racer_id == 20 else 4
	if threshold <= 0:
		return {"surged": false, "counter": ability_blob_counter, "threshold": 0, "label": ""}

	ability_blob_counter += 1
	if ability_blob_counter >= threshold:
		ability_blob_counter = 0
		var surge_dur: float = float(spec.get("blob_surge_duration", 2.2 if racer_id == 20 else (1.8 if racer_id == 15 else 1.7)))
		var surge_label: String = str(spec.get("ability_name", "Star Surge!"))
		trigger_boost(surge_dur, 10.8)
		celebrate_timer = 0.9
		active_power_triggered.emit(self, surge_label)
		return {"surged": true, "counter": 0, "threshold": threshold, "label": surge_label}
	return {"surged": false, "counter": ability_blob_counter, "threshold": threshold, "label": ""}


## Hook for passing a math or count gate (applies boost-charge multiplier).
func on_gate_passed(base_charge: float = 0.15) -> void:
	add_power_charge(base_charge)


## Human-readable ability HUD status matching Web edition.
func get_ability_status_text() -> String:
	if not _abilities_enabled():
		return ""
	var spec: Dictionary = _get_spec_safe(racer_id)
	var kind: String = str(spec.get("ability_kind", ""))
	match kind:
		"rainbow-shield":
			return "SHIELD READY" if shield_active else "SHIELD USED"
		"blob-surge":
			var target: int = int(spec.get("blob_surge_threshold", 5 if racer_id == 20 else 4))
			return "%d/%d BLOBS" % [ability_blob_counter, target]
		"boost-charge":
			return "TURBO+ 1.5x"
		"lucky-dice":
			return "ROLL %ds" % maxi(1, ceili(_passive_ability_timer))
		"sneeze-jet":
			return "JET %ds" % maxi(1, ceili(_passive_ability_timer))
		"slipstream":
			return "DRAFTING!" if is_slipstreaming else "DRAFT RIVAL"
		_:
			return str(spec.get("ability_tag", ""))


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

	var safe_dt: float = maxf(0.001, dt)

	# Tick timers
	boost_timer = maxf(0.0, boost_timer - dt)
	mud_timer = maxf(0.0, mud_timer - dt)
	bump_slow_timer = maxf(0.0, bump_slow_timer - dt)
	bump_cooldown = maxf(0.0, bump_cooldown - dt)
	sneeze_timer = maxf(0.0, sneeze_timer - dt)
	celebrate_timer = maxf(0.0, celebrate_timer - dt)
	_jump_cooldown = maxf(0.0, _jump_cooldown - dt)
	_drift_hop_timer = maxf(0.0, _drift_hop_timer - dt)

	# Single-sample track projection into reused typed TrackSampleState (1 sample_at per tick!)
	_update_track_projection(track)
	var tangent: Vector3 = _track_state.tangent
	var right_vec: Vector3 = _track_state.right
	var track_up: Vector3 = _track_state.up
	var track_pos: Vector3 = _track_state.position
	var road_half_w: float = _track_state.width * 0.5
	var curvature: float = _track_state.curvature
	var kappa_right: float = _track_state.kappa_right

	# True banked road surface position at the kart's actual lateral lane
	var clamped_lane_for_surf: float = clampf(track_lane, -road_half_w, road_half_w)
	var surface_pos: Vector3 = track_pos + right_vec * clamped_lane_for_surf

	# 4-Corner Raycast Suspension (11,000 N/m spring, 950 N*s/m damper, ~0.15 m static sag)
	_apply_suspension_and_upright(safe_dt, surface_pos, track_up)

	# Grounded vs airborne angular damping so grounded yaw reaches 100% of target cleanly
	angular_damp = 1.0 if is_grounded else 2.2

	# Determine effective input (player vs AI)
	var eff_steer: float = 0.0
	var want_jump: bool = false
	var want_drift: bool = false
	var want_power: bool = false
	var brake_amount: float = 0.0
	var speed_mult: float = 1.0

	if is_player:
		eff_steer = clampf(float(input.get("steer", 0.0)), -1.0, 1.0)
		want_jump = bool(input.get("jump", false))
		want_drift = bool(input.get("drift", false))
		want_power = bool(input.get("power", false))
		var brake_v: Variant = input.get("brake", false)
		if brake_v is bool:
			brake_amount = 1.0 if (brake_v as bool) else 0.0
		elif brake_v is float or brake_v is int:
			brake_amount = clampf(float(brake_v), 0.0, 1.0)
		if is_grounded and _auto_steer_enabled() and absf(eff_steer) < 0.08 and not _was_drifting:
			var edge_ratio: float = absf(track_lane) / maxf(2.0, road_half_w)
			if edge_ratio > 0.52:
				eff_steer = -signf(track_lane) * clampf((edge_ratio - 0.52) * 1.4, 0.0, 0.45)
	else:
		var ai_cmd: Dictionary = _compute_ai_command(safe_dt, track, curvature, road_half_w, all_vehicles, player_vehicle)
		eff_steer = float(ai_cmd.get("steer", 0.0))
		speed_mult = float(ai_cmd.get("speed_mult", 1.0))
		want_drift = bool(ai_cmd.get("want_drift", false))

	_prev_steer = lerpf(_prev_steer, eff_steer, 1.0 - exp(-14.0 * safe_dt))

	# Pure horizontal XZ basis (prevents vertical jump velocity from leaking into lateral grip on banked curves)
	var tan_horiz := Vector3(tangent.x, 0.0, tangent.z)
	tan_horiz = tan_horiz.normalized() if tan_horiz.length_squared() > 0.0001 else Vector3(0.0, 0.0, 1.0)
	var track_right_horiz := Vector3(-tan_horiz.z, 0.0, tan_horiz.x)

	var fwd_horiz := Vector3(global_basis.z.x, 0.0, global_basis.z.z)
	fwd_horiz = fwd_horiz.normalized() if fwd_horiz.length_squared() > 0.0001 else tan_horiz
	var right_horiz := Vector3(fwd_horiz.z, 0.0, -fwd_horiz.x)
	var v_fwd: float = linear_velocity.x * fwd_horiz.x + linear_velocity.z * fwd_horiz.z
	var v_lat: float = linear_velocity.x * right_horiz.x + linear_velocity.z * right_horiz.z
	current_speed_mps = maxf(0.0, v_fwd)
	lateral_slip = clampf(absf(v_lat) / maxf(5.5, absf(v_fwd)), 0.0, 1.0)
	drift_angle_deg = rad_to_deg(atan2(absf(v_lat), maxf(1.0, absf(v_fwd))))
	suspension_telemetry["lateral_slip"] = lateral_slip

	# Vertical & longitudinal accelerations for spring squash-and-stretch and weight-shift pitch
	var vert_accel: float = clampf((linear_velocity.y - _prev_vy) / safe_dt, -48.0, 48.0)
	var long_accel: float = clampf((v_fwd - _prev_vfwd) / safe_dt, -30.0, 30.0)
	_prev_vy = linear_velocity.y
	_prev_vfwd = v_fwd
	suspension_telemetry["vertical_accel"] = vert_accel
	suspension_telemetry["longitudinal_accel"] = long_accel
	suspension_telemetry["brake_amount"] = brake_amount

	# Slipstream check behind rival
	_update_slipstream(safe_dt, all_vehicles)

	# Hop-Drift + 3-Tier Mini-Turbo (Blue 0.26 -> Orange 0.60 -> Rainbow Gold 0.92)
	var can_continue_drift: bool = _was_drifting and want_drift and (is_grounded or _drift_hop_timer > 0.0) and v_fwd > 6.5
	var can_start_drift: bool = (not _was_drifting) and want_drift and is_grounded and absf(eff_steer) > 0.18 and v_fwd > 7.5
	var spec: Dictionary = _get_spec_safe(racer_id)

	if can_start_drift:
		_was_drifting = true
		_drift_dir = signf(eff_steer)
		_drift_hop_timer = 0.22
		# Mario Kart-style entry hop impulse + snappy yaw kick to initiate a genuine 15-30 deg power-slide
		if is_player:
			linear_velocity.y = maxf(linear_velocity.y, 3.6)
		angular_velocity += track_up * (-_drift_dir * 1.45)
		linear_velocity += right_horiz * (_drift_dir * 2.1)
		drift_charge = 0.0
		_set_drift_tier(0)
	elif can_continue_drift:
		var drift_rate: float = 0.44
		# Leaning into the turn charges the mini-turbo faster
		if signf(eff_steer) == _drift_dir and absf(eff_steer) > 0.25:
			drift_rate = 0.56
		if _abilities_enabled():
			var d_mult: float = float(spec.get("drift_charge_multiplier", 1.35 if racer_id == 8 else (1.45 if racer_id == 12 else 1.0)))
			drift_rate *= d_mult
		drift_charge = minf(1.25, drift_charge + safe_dt * drift_rate)
		var next_tier: int = 0
		if drift_charge >= DRIFT_TIER3_CHARGE:
			next_tier = 3
		elif drift_charge >= DRIFT_TIER2_CHARGE:
			next_tier = 2
		elif drift_charge >= DRIFT_TIER1_CHARGE:
			next_tier = 1
		_set_drift_tier(next_tier)
	else:
		if _was_drifting and drift_tier > 0:
			var released_tier: int = drift_tier
			var d_dur: float = 0.80 if released_tier == 1 else (1.35 if released_tier == 2 else 2.05)
			var d_bonus: float = 7.8 if released_tier == 1 else (10.0 if released_tier == 2 else 12.5)
			trigger_boost(d_dur, d_bonus)
			add_power_charge(0.14 * float(released_tier))
			drift_boost_triggered.emit(self, released_tier)
		_was_drifting = false
		drift_charge = 0.0
		_set_drift_tier(0)

	# Active Power charge & trigger
	if is_player:
		add_power_charge(safe_dt * 0.055)
		if want_power and power_charge >= 1.0:
			_activate_on_demand_power()
		_tick_passive_ability(safe_dt)

	# Jump (with coyote time)
	if is_grounded:
		_coyote_timer = 0.14
	else:
		_coyote_timer = maxf(0.0, _coyote_timer - safe_dt)

	if want_jump and _coyote_timer > 0.0 and _jump_cooldown <= 0.0:
		var jump_vel: float = 7.8
		if _abilities_enabled() and racer_id in [2, 13, 14]:
			jump_vel = 9.4
		linear_velocity.y = maxf(linear_velocity.y, jump_vel)
		_coyote_timer = 0.0
		_jump_cooldown = 0.45
		is_grounded = false

	# Target speed calculation (aligned with Web mode presets + per-racer base_speed)
	var preset: Dictionary = _get_speed_preset()
	var base_cruise: float = float(preset.get("cruise", 20.5))
	var racer_base_spd: float = clampf(float(spec.get("base_speed", 1.0)), 0.94, 1.12)
	var target_speed: float = base_cruise * racer_base_spd * speed_mult
	if not is_player:
		target_speed *= ai_speed_factor
	if brake_amount > 0.05:
		target_speed *= lerpf(1.0, 0.42, brake_amount)
	if boost_timer > 0.0:
		target_speed += boost_bonus_mps
	if is_slipstreaming:
		target_speed *= 1.16
	if mud_timer > 0.0:
		target_speed *= 0.68
	if bump_slow_timer > 0.0:
		target_speed *= 0.72
	if finished:
		target_speed *= 0.45

	# Apply forward drive WITH exact linear drag cancellation so karts reach 100% of target_speed!
	var accel_gain: float = 5200.0 if v_fwd < target_speed else 2800.0
	var drag_cancel_force: float = mass * linear_damp * v_fwd
	var fwd_force: float = clampf(target_speed - v_fwd, -16.0, 24.0) * accel_gain * 0.14 + drag_cancel_force

	# Lateral grip: 2.5 during drift produces authentic 15-30 deg slip angle (crosses 0.22 skid & 0.20 screech!)
	var grip_coeff: float = 2.5 if _was_drifting else 11.8
	if _abilities_enabled() and racer_id in [4, 8, 12, 19]:
		grip_coeff = 2.85 if _was_drifting else 13.8
	var steer_speed: float = float(preset.get("steer_speed", 10.5))

	if is_grounded:
		apply_central_force(fwd_horiz * fwd_force)
		apply_central_force(-right_horiz * clampf(v_lat, -28.0, 28.0) * mass * grip_coeff)
		if absf(eff_steer) < 0.08 and not _was_drifting:
			apply_central_force(track_right_horiz * (v_fwd * v_fwd * kappa_right * mass * 0.45))

		var curve_yaw_rate: float = -v_fwd * kappa_right
		var steer_for_yaw: float = eff_steer
		if _was_drifting:
			# Committed drift arc modulated cleanly by player's inside/outside counter-steer
			steer_for_yaw = clampf(_drift_dir * 0.62 + eff_steer * 0.58, -1.15, 1.15)
		var target_yaw_rate: float = -steer_for_yaw * (1.82 if _was_drifting else 1.48) * (steer_speed / 10.5)
		var tangent_align: float = fwd_horiz.cross(tan_horiz).y
		var heading_gain: float = (1.15 if _was_drifting else 2.85) if is_player else 4.0
		var heading_assist: float = tangent_align * heading_gain
		var desired_ang_y: float = target_yaw_rate + curve_yaw_rate + heading_assist
		var cur_ang_y: float = angular_velocity.dot(track_up)
		var yaw_err: float = clampf(desired_ang_y - cur_ang_y, -8.0, 8.0)
		# Cancel grounded angular_damp (1.0) so actual turn rate matches requested target_yaw_rate cleanly
		var yaw_torque: float = yaw_err * 1120.0 + cur_ang_y * 165.0
		apply_torque(track_up * yaw_torque)
	else:
		var v_tan_air: float = linear_velocity.x * tan_horiz.x + linear_velocity.z * tan_horiz.z
		var air_drag_cancel: float = mass * linear_damp * v_tan_air
		var air_fwd_force: float = clampf(target_speed - v_tan_air, -10.0, 16.0) * 320.0 + air_drag_cancel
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
		apply_torque(Vector3.UP * yaw_err * 680.0)

	# Smooth horizontal lateral cushion guard (forces + velocity damping only — NEVER mutating global_position!)
	var max_lane: float = maxf(2.0, road_half_w - 1.25)
	if absf(track_lane) > max_lane:
		var push_in: float = -signf(track_lane)
		var excess: float = minf(absf(track_lane) - max_lane, 12.0)
		apply_central_force(track_right_horiz * push_in * (2400.0 + excess * 4200.0))
		var outward_vel: float = linear_velocity.x * (track_right_horiz.x * -push_in) + linear_velocity.z * (track_right_horiz.z * -push_in)
		if outward_vel > 0.0:
			linear_velocity += track_right_horiz * push_in * outward_vel * clampf(safe_dt * 12.0, 0.0, 0.85)

	# True banked-surface safety cushion (vertical-only lift so banked landings never kick sideways!)
	var height_above_road: float = (global_position - surface_pos).dot(track_up)
	if height_above_road < -0.15:
		var rescue_v: float = clampf((-0.05 - height_above_road) * 14.0, 1.5, 9.0)
		if linear_velocity.y < rescue_v:
			linear_velocity.y = rescue_v
		is_grounded = true
	if height_above_road < -1.8:
		teleport_to_track(track_s, clampf(track_lane, -max_lane * 0.7, max_lane * 0.7), track)

	# Overtake sprint ability (11)
	if is_player and _abilities_enabled() and str(spec.get("ability_kind", "")) == "overtake-sprint":
		if race_place < _last_place:
			trigger_boost(1.2, 8.5)
		_last_place = race_place

	# Visual state snapshot (rendered smoothly at display refresh rate in _process)
	is_airborne = not is_grounded and height_above_road > 0.42
	_visual_boosting = (boost_timer > 0.0 or is_slipstreaming)
	suspension_telemetry["boost_active"] = _visual_boosting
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


func _set_drift_tier(new_tier: int) -> void:
	if drift_tier != new_tier:
		drift_tier = new_tier
		drift_tier_changed.emit(drift_tier)


func _apply_suspension_and_upright(_dt: float, _surface_pos: Vector3, track_up: Vector3) -> void:
	var space: PhysicsDirectSpaceState3D = get_world_3d().direct_space_state
	var corners: Array[Vector3] = [
		Vector3(-0.75, 0.55, 0.88),
		Vector3(0.75, 0.55, 0.88),
		Vector3(-0.75, 0.55, -0.88),
		Vector3(0.75, 0.55, -0.88),
	]
	# Tuned for 380 kg * 17.64 m/s^2 / 4 = 1675.8 N per corner -> 0.152 m static sag with real droop!
	var rest_len: float = 0.72
	var max_ray: float = 1.05
	var k_spring: float = 11000.0
	var d_damper: float = 950.0
	var max_corner_force: float = 6000.0
	var static_sag: float = 0.152
	var down_dir: Vector3 = -global_basis.y
	var comps: Array[float] = [0.0, 0.0, 0.0, 0.0]
	var hit_count: int = 0
	var min_clear: float = 1.05

	for i in range(4):
		var origin: Vector3 = global_transform * corners[i]
		_ray_query.from = origin
		_ray_query.to = origin + down_dir * max_ray
		var hit: Dictionary = space.intersect_ray(_ray_query)
		if not hit.is_empty():
			hit_count += 1
			var hit_pos: Vector3 = hit.position as Vector3
			var dist: float = origin.distance_to(hit_pos)
			min_clear = minf(min_clear, maxf(0.0, dist - 0.45))
			var comp: float = maxf(0.0, rest_len - dist)
			comps[i] = clampf((comp - static_sag) * 0.65, -0.12, 0.13)
			var corner_vel: Vector3 = linear_velocity + angular_velocity.cross(origin - global_position)
			var vel_along_up: float = corner_vel.dot(track_up)
			var f_mag: float = clampf(comp * k_spring - vel_along_up * d_damper, 0.0, max_corner_force)
			apply_force(track_up * f_mag, origin - global_position)
		else:
			comps[i] = -0.10

	is_grounded = hit_count > 0
	suspension_telemetry["wheel_compressions"] = comps
	suspension_telemetry["ground_clearance"] = min_clear

	# Smooth quaternion/torque upright stabilization toward banked track_up
	var target_up: Vector3 = track_up.lerp(Vector3.UP, 0.22).normalized()
	var rot_axis: Vector3 = global_basis.y.cross(target_up)
	var dot_up: float = clampf(global_basis.y.dot(target_up), -1.0, 1.0)
	var tilt_angle: float = acos(dot_up)
	if rot_axis.length_squared() > 0.00001:
		var ang_yaw: Vector3 = target_up * angular_velocity.dot(target_up)
		var ang_tilt: Vector3 = angular_velocity - ang_yaw
		var stiffness: float = 5600.0 if tilt_angle < 0.35 else 8800.0
		var torque_vec: Vector3 = rot_axis.normalized() * tilt_angle * stiffness - ang_tilt * 640.0
		torque_vec -= target_up * torque_vec.dot(target_up)
		apply_torque(torque_vec)

	var yaw_comp: Vector3 = target_up * angular_velocity.dot(target_up)
	var non_yaw: Vector3 = angular_velocity - yaw_comp
	if non_yaw.length() > 3.2:
		angular_velocity = yaw_comp + non_yaw.normalized() * 3.2

	# Telemetry for chassis pitch/roll visual lean (weight-shift pitch added in NumberblockKart)
	var fwd_vel_pitch: float = clampf(-linear_velocity.y * 0.012, -0.14, 0.14)
	suspension_telemetry["pitch"] = fwd_vel_pitch
	var drift_roll_extra: float = -_drift_dir * 0.045 if _was_drifting else 0.0
	suspension_telemetry["roll"] = clampf(-_prev_steer * 0.085 + drift_roll_extra, -0.16, 0.16)


## Samples track ONCE per physics tick into the reused typed TrackSampleState.
func _update_track_projection(track: Node) -> void:
	if track == null or not track.has_method("sample_at"):
		_track_state.position = Vector3(0.0, 0.0, track_s)
		_track_state.tangent = Vector3(0.0, 0.0, 1.0)
		_track_state.right = Vector3(1.0, 0.0, 0.0)
		_track_state.up = Vector3.UP
		_track_state.width = 22.0
		_track_state.curvature = 0.0
		_track_state.curvature_ahead = 0.0
		_track_state.kappa_right = 0.0
		return

	var s_samp: Dictionary = track.sample_at(track_s)
	var p: Vector3 = s_samp.get("position", Vector3.ZERO) as Vector3
	var tan_v: Vector3 = (s_samp.get("tangent", Vector3(0.0, 0.0, 1.0)) as Vector3).normalized()
	var right_v: Vector3 = (s_samp.get("right", Vector3(-1.0, 0.0, 0.0)) as Vector3).normalized()
	var up_v: Vector3 = (s_samp.get("up", Vector3.UP) as Vector3).normalized()
	var width_v: float = float(s_samp.get("width", 22.0))
	var ddx: float = float(s_samp.get("curvature", 0.0))

	var tan_h := Vector3(tan_v.x, 0.0, tan_v.z)
	tan_h = tan_h.normalized() if tan_h.length_squared() > 0.0001 else Vector3(0.0, 0.0, 1.0)
	var delta_prev: Vector3 = global_position - p
	var ds: float = delta_prev.x * tan_h.x + delta_prev.z * tan_h.z
	var track_len: float = float(track.get("track_length"))
	var next_s: float = clampf(track_s + ds, 0.0, track_len + 40.0)
	var clamped_ds: float = next_s - track_s
	track_s = next_s

	# Advance centerline position linearly along tangent (accurate to <1 mm at 60 Hz without a 2nd sample_at!)
	var proj_p: Vector3 = p + tan_v * clamped_ds
	var f_right_h := Vector3(-tan_h.z, 0.0, tan_h.x)
	var cos_bank: float = maxf(0.5, right_v.x * f_right_h.x + right_v.z * f_right_h.z)
	var delta_fin: Vector3 = global_position - proj_p
	track_lane = (delta_fin.x * f_right_h.x + delta_fin.z * f_right_h.z) / cos_bank

	# Analytical horizontal curvature toward +track_right_horiz (zero extra sample_at!)
	var cos_theta: float = clampf(absf(tan_h.z), 0.25, 1.0)
	var kappa_right: float = -ddx * (cos_theta * cos_theta * cos_theta)

	var curv_ahead: float = ddx
	if not is_player:
		if track.has_method("get_curvature_at"):
			curv_ahead = float(track.call("get_curvature_at", track_s + 14.0))
		else:
			curv_ahead = ddx

	_track_state.position = proj_p
	_track_state.tangent = tan_v
	_track_state.right = right_v
	_track_state.up = up_v
	_track_state.width = width_v
	_track_state.curvature = ddx
	_track_state.curvature_ahead = curv_ahead
	_track_state.kappa_right = kappa_right


func _reset_feature_cursor() -> void:
	_cached_features_track_id = 0
	_cached_features_count = -1
	_sorted_feature_indices = PackedInt32Array()
	_feature_scan_cursor = 0
	_prev_scan_s = -999.0


func _ensure_sorted_features(track: Node, feats: Array) -> void:
	var tid: int = track.get_instance_id()
	if tid == _cached_features_track_id and feats.size() == _cached_features_count:
		return
	_cached_features_track_id = tid
	_cached_features_count = feats.size()
	_feature_scan_cursor = 0
	_prev_scan_s = -999.0

	var pairs: Array[Dictionary] = []
	pairs.resize(feats.size())
	for i in range(feats.size()):
		var f_s: float = -9999.0
		if feats[i] is Dictionary:
			var fd: Dictionary = feats[i] as Dictionary
			f_s = float(fd.get("z", fd.get("s", 0.0)))
		pairs[i] = {"idx": i, "s": f_s}
	pairs.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return float(a["s"]) < float(b["s"])
	)
	_sorted_feature_indices.resize(pairs.size())
	for i in range(pairs.size()):
		_sorted_feature_indices[i] = int(pairs[i]["idx"])


func _compute_ai_command(
	dt: float,
	track: Node,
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
		var feats_v: Variant = track.get("features")
		if feats_v is Array:
			var feats: Array = feats_v as Array
			_ensure_sorted_features(track, feats)
			if track_s < _prev_scan_s - 2.0:
				_feature_scan_cursor = 0
			_prev_scan_s = track_s

			var n_sorted: int = _sorted_feature_indices.size()
			# Advance amortized O(1) cursor past features already behind us
			while _feature_scan_cursor < n_sorted:
				var f_idx_c: int = _sorted_feature_indices[_feature_scan_cursor]
				if not (feats[f_idx_c] is Dictionary):
					_feature_scan_cursor += 1
					continue
				var fd_c: Dictionary = feats[f_idx_c] as Dictionary
				var fs_c: float = float(fd_c.get("z", fd_c.get("s", 0.0)))
				if fs_c < track_s + 0.5:
					_feature_scan_cursor += 1
				else:
					break

			# Scan only the small lookahead window [0.5 m .. 36.0 m] ahead
			var scan_i: int = _feature_scan_cursor
			while scan_i < n_sorted:
				var f_idx: int = _sorted_feature_indices[scan_i]
				scan_i += 1
				if not (feats[f_idx] is Dictionary):
					continue
				var fd: Dictionary = feats[f_idx] as Dictionary
				var f_s: float = float(fd.get("z", fd.get("s", 0.0)))
				var ahead: float = f_s - track_s
				if ahead > 36.0:
					break
				if ahead <= 0.5 or bool(fd.get("triggered", false)):
					continue
				var ftype: String = str(fd.get("type", ""))
				var f_lane: float = float(fd.get("laneX", fd.get("lane_x", 0.0))) * (road_half_w - 1.5)
				if ftype in HAZARD_FEATURE_TYPES:
					if ahead < hazard_dist:
						has_hazard = true
						hazard_dist = ahead
						hazard_lane = f_lane
				elif ftype in REWARD_FEATURE_TYPES:
					if ahead < boost_dist:
						has_boost = true
						boost_dist = ahead
						boost_lane = f_lane

	var has_player: bool = player_vehicle != null and is_instance_valid(player_vehicle)
	var player_gap: float = (player_vehicle.track_s - track_s) if has_player else 0.0
	var player_lane: float = player_vehicle.track_lane if has_player else 0.0
	var player_alongside: bool = has_player and absf(player_gap) < 6.0 and absf(player_lane - track_lane) < 4.4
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
		if ds_o > 0.5 and ds_o < best_rival_dist and absf(dl_o) < 3.0:
			best_rival_dist = ds_o
			rival_ahead_close = true
			ahead_lane = other.track_lane

	var sensors: Dictionary = {
		"current_lane": track_lane,
		"road_half_w": road_half_w,
		"curvature": curvature,
		"curvature_ahead": _track_state.curvature_ahead,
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
		"boost-charge":
			trigger_boost(2.3, 11.8)
		"blob-surge":
			trigger_boost(2.2, 11.5)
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
		mi.gi_mode = GeometryInstance3D.GI_MODE_DYNAMIC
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
	var gd: Node = get_node_or_null("/root/GameData")
	if gd != null and gd.has_method("get_spec"):
		return gd.call("get_spec", id) as Dictionary
	return {"id": id, "ability_kind": "boost-charge", "ability_name": "Turbo Boost", "base_speed": 1.0}


func _get_speed_preset() -> Dictionary:
	var gd: Node = get_node_or_null("/root/GameData")
	if gd != null and gd.has_method("get_speed_preset"):
		var settings_v: Variant = gd.get("settings")
		var key: String = str((settings_v as Dictionary).get("car_speed", "normal")) if settings_v is Dictionary else "normal"
		return gd.call("get_speed_preset", key) as Dictionary
	return {"cruise": 20.5, "boost_bonus": 9.0, "steer_speed": 10.5}


func _abilities_enabled() -> bool:
	var gd: Node = get_node_or_null("/root/GameData")
	if gd != null:
		var settings_v: Variant = gd.get("settings")
		if settings_v is Dictionary:
			return bool((settings_v as Dictionary).get("racer_abilities", true))
	return true


func _auto_steer_enabled() -> bool:
	var gd: Node = get_node_or_null("/root/GameData")
	if gd != null:
		var settings_v: Variant = gd.get("settings")
		if settings_v is Dictionary:
			return bool((settings_v as Dictionary).get("auto_steer_assist", true))
	return true
