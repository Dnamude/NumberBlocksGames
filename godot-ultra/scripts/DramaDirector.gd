class_name DramaDirector
extends Node

## Choreographs crystal-clear Pixar-style 3D Math & Collision Animations:
## - ADDITION / COMBINE / PIT-STOP REBUILD: Exact incoming 3D Numberblock + floating "+N" badge
##   + glowing trail arcs across the open frame and physically snaps ONTO the top of the driver;
##   ONLY at exact contact (t = 1.0) does a golden fusion flash + confetti morph the racer!
## - SUBTRACTION / BOULDER HIT: At impact (t = 0.04), the kart immediately recoils to the
##   remaining smaller Numberblock while the exact detached Numberblock(s) + floating "-N" badge
##   + loose spinning tire pop OFF the top of the kart in a clear high arc across the frame
##   with a road bounce!
## - MULTIPLICATION (×N): (N-1) glowing copies swoop in and fuse together.
## - DIVISION (÷N): Kart keeps 1 share while (N-1) equal shares leap cheerfully to the side.

signal drama_started(info: Dictionary)
signal drama_transformed(vehicle: JoltVehicleController, result_id: int, info: Dictionary)
signal drama_transform_juice(racer_id: int, new_value: int, world_pos: Vector3)
signal drama_finished()

var _world_root: Node3D = null
var _hero_cam: Camera3D = null
var _pcam_drama: PhantomCamera3D = null
var _env_director: WorldEnvironmentDirector = null
var _audio: AudioDirector = null

var _active: bool = false
var _hijack_camera: bool = false
var _use_slowmo: bool = true
var _real_elapsed: float = 0.0
var _real_duration: float = 1.85
var _transform_at: float = 0.54
var _transformed: bool = false

var _target_vehicle: JoltVehicleController = null
var _target_node: Node3D = null
var _on_transform_cb: Callable = Callable()
var _left_id: int = 4
var _right_id: int = 1
var _result_id: int = 5
var _op_str: String = "+"
var _is_sub: bool = false
var _cam_side: float = 1.0
var _grant_boost: bool = true
var _boost_dur: float = 1.8
var _drama_color: Color = Color("#FFD54F")
var _current_info: Dictionary = {}

# Each actor: {node, kind, start_off, end_off, arc_h, spin, bounce_road, trail_nodes, trail_timer}
var _actors: Array[Dictionary] = []
var _trail_orbs: Array[Dictionary] = [] # {node, age, max_age}
var _shockwave: MeshInstance3D = null
var _shockwave_mat: StandardMaterial3D = null
var _flash_sphere: MeshInstance3D = null
var _flash_mat: StandardMaterial3D = null
var _confetti: GPUParticles3D = null
var _burst_spawned: bool = false
var _last_usec: int = 0
var _hit_stop_frames: int = 0
var _cam_kick_timer: float = 0.0

static var _trail_mesh: SphereMesh = null
static var _ring_mesh: TorusMesh = null
static var _flash_mesh: SphereMesh = null
static var _shockwave_mesh: TorusMesh = null
static var _confetti_mesh: BoxMesh = null
static var _loose_wheel_packed: PackedScene = null
var _warmup_root: Node3D = null
var _warmup_frames_left: int = 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_last_usec = Time.get_ticks_usec()


func _exit_tree() -> void:
	Engine.time_scale = 1.0
	if is_instance_valid(_warmup_root):
		_warmup_root.queue_free()
		_warmup_root = null
	_trail_mesh = null
	_ring_mesh = null
	_flash_mesh = null
	_shockwave_mesh = null
	_confetti_mesh = null
	_loose_wheel_packed = null


func setup(
	world_root: Node3D,
	hero_cam: Camera3D,
	env_director: WorldEnvironmentDirector,
	audio: AudioDirector,
	pcam_drama: PhantomCamera3D = null
) -> void:
	_world_root = world_root
	_hero_cam = hero_cam
	_pcam_drama = pcam_drama
	_env_director = env_director
	_audio = audio


func prewarm_fx() -> void:
	if _world_root == null:
		return
	if _shockwave_mesh == null:
		_shockwave_mesh = TorusMesh.new()
		_shockwave_mesh.inner_radius = 0.72
		_shockwave_mesh.outer_radius = 1.02
	if _flash_mesh == null:
		_flash_mesh = SphereMesh.new()
		_flash_mesh.radius = 0.65
		_flash_mesh.height = 1.30
	if _trail_mesh == null:
		_trail_mesh = SphereMesh.new()
		_trail_mesh.radius = 0.16
		_trail_mesh.height = 0.32
	if _confetti_mesh == null:
		_confetti_mesh = BoxMesh.new()
		_confetti_mesh.size = Vector3(0.20, 0.20, 0.20)
	if _loose_wheel_packed == null and ResourceLoader.exists("res://assets/models/wheel_sport.glb"):
		_loose_wheel_packed = load("res://assets/models/wheel_sport.glb") as PackedScene

	if is_instance_valid(_warmup_root):
		_warmup_root.queue_free()
	_warmup_root = Node3D.new()
	_warmup_root.name = "DramaFXWarmup"
	_world_root.add_child(_warmup_root)
	# Place far below terrain at tiny scale for 3 frames so Metal/Vulkan compiles FX pipelines during boot!
	_warmup_root.global_position = Vector3(0.0, -60.0, 20.0)
	_warmup_root.scale = Vector3.ONE * 0.01

	var unshaded_alpha := StandardMaterial3D.new()
	unshaded_alpha.albedo_color = Color(1.0, 0.9, 0.4, 0.05)
	unshaded_alpha.emission_enabled = true
	unshaded_alpha.emission = Color("#FFD54F")
	unshaded_alpha.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	unshaded_alpha.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED

	var sw := MeshInstance3D.new()
	sw.mesh = _shockwave_mesh
	sw.material_override = unshaded_alpha
	_warmup_root.add_child(sw)

	var fl := MeshInstance3D.new()
	fl.mesh = _flash_mesh
	fl.material_override = unshaded_alpha
	_warmup_root.add_child(fl)

	var cmat := StandardMaterial3D.new()
	cmat.albedo_color = Color("#4ADE80")
	cmat.emission_enabled = true
	cmat.emission = Color("#4ADE80")
	cmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	var pmesh := BoxMesh.new()
	pmesh.size = Vector3(0.18, 0.18, 0.18)
	pmesh.material = cmat
	var proc := ParticleProcessMaterial.new()
	proc.direction = Vector3(0.0, 1.0, 0.0)
	proc.spread = 45.0
	proc.initial_velocity_min = 2.0
	proc.initial_velocity_max = 4.0
	var gp := GPUParticles3D.new()
	gp.amount = 4
	gp.lifetime = 0.15
	gp.one_shot = true
	gp.process_material = proc
	gp.draw_pass_1 = pmesh
	gp.emitting = true
	_warmup_root.add_child(gp)

	# Pre-rasterize all 128px drama badge glyphs (+ − × ÷ 0..9) at boot so first drama frame has 0 font-atlas stall!
	var warm_lbl := Label3D.new()
	warm_lbl.text = "+−×÷0123456789"
	warm_lbl.font_size = 128
	warm_lbl.pixel_size = 0.0074
	warm_lbl.outline_size = 26
	warm_lbl.outline_modulate = Color("#0F172A")
	_warmup_root.add_child(warm_lbl)

	_warmup_frames_left = 4


func is_active() -> bool:
	return _active


func is_camera_hijacked() -> bool:
	return _active and _hijack_camera


func _get_target_node() -> Node3D:
	if is_instance_valid(_target_vehicle):
		return _target_vehicle
	if is_instance_valid(_target_node):
		return _target_node
	return null


func abort() -> void:
	_clear_drama_nodes()
	_active = false
	_hijack_camera = false
	_hit_stop_frames = 0
	_cam_kick_timer = 0.0
	_target_vehicle = null
	_target_node = null
	_on_transform_cb = Callable()
	if is_instance_valid(_pcam_drama) and _pcam_drama.priority != 0:
		_pcam_drama.priority = 0
	Engine.time_scale = 1.0
	if is_instance_valid(_env_director):
		_env_director.set_dof_drama(false)
		_env_director.set_bloom_boost(false)
	if is_instance_valid(_audio):
		_audio.set_drama_duck(false)


func trigger_explore_drama(payload: Dictionary) -> void:
	var tnode: Node3D = payload.get("target_node") as Node3D
	if tnode == null or not is_instance_valid(tnode):
		return

	if _active:
		if not _transformed:
			if is_instance_valid(_target_vehicle):
				_target_vehicle.set_racer_number(_result_id, _is_sub)
			elif _on_transform_cb.is_valid():
				_on_transform_cb.call(_result_id)
		_clear_drama_nodes()

	var split_screen: bool = bool(payload.get("split_screen", false))
	var dramatic_setting: bool = bool(payload.get("dramatic", true))
	var left_v: int = clampi(int(payload.get("left", 4)), 1, 20)
	var right_v: int = clampi(int(payload.get("right", 1)), 1, 20)
	var res_v: int = clampi(int(payload.get("result", left_v + right_v)), 1, 20)
	var color: Color = payload.get("color", Color("#22C55E")) as Color
	var cb_v: Variant = payload.get("on_transform", Callable())

	_target_vehicle = null
	_target_node = tnode
	_on_transform_cb = cb_v if cb_v is Callable else Callable()
	_left_id = left_v
	_right_id = right_v
	_result_id = res_v
	_op_str = "+"
	_is_sub = false
	_cam_side = -_cam_side
	_grant_boost = false
	_boost_dur = 0.0
	_drama_color = color
	_transformed = false
	_burst_spawned = false
	_hit_stop_frames = 0
	_cam_kick_timer = 0.0
	_real_elapsed = 0.0
	_last_usec = Time.get_ticks_usec()

	_use_slowmo = dramatic_setting and (not split_screen)
	_hijack_camera = _use_slowmo and (_hero_cam != null)
	_real_duration = 1.85 if _use_slowmo else 1.05
	_transform_at = 0.56
	_active = true

	if _use_slowmo:
		Engine.time_scale = 0.18
		if is_instance_valid(_env_director):
			_env_director.set_dof_drama(true, 16.0, 0.032)
			_env_director.set_bloom_boost(true)
	else:
		Engine.time_scale = 1.0

	if is_instance_valid(_audio):
		_audio.set_drama_duck(_use_slowmo)
		_audio.play_sfx("count")
		_audio.play_equation_voice(left_v, "+", right_v, res_v)

	if _world_root != null:
		var top_y: float = 1.35
		if "total_height" in tnode:
			top_y = clampf(float(tnode.get("total_height")), 1.0, 2.5)
		var open_side: float = -_cam_side
		var start_p := Vector3(open_side * 3.25, 0.95, 1.35)
		var end_p := Vector3(0.0, top_y, 0.0)
		_add_flying_numberblock(right_v, start_p, end_p, 1.05, "+%d" % right_v, Color("#22C55E"), false, false)

	_current_info = {
		"left": left_v,
		"op": "+",
		"right": right_v,
		"result": res_v,
		"title": str(payload.get("title", "%d + %d = %d!" % [left_v, right_v, res_v])),
		"subtitle": str(payload.get("subtitle", "")),
		"color": color,
		"is_subtraction": false,
		"resolved": false,
	}

	if _hijack_camera:
		if is_instance_valid(_pcam_drama) and _pcam_drama.priority != 50:
			_pcam_drama.priority = 50
		_update_hero_camera(0.0)
	_update_actors(0.0, 0.0)
	drama_started.emit(_current_info)


func trigger_math_drama(payload: Dictionary) -> void:
	var veh: JoltVehicleController = payload.get("target_vehicle") as JoltVehicleController
	if veh == null or not is_instance_valid(veh):
		return

	if _active:
		if not _transformed:
			if is_instance_valid(_target_vehicle):
				_target_vehicle.set_racer_number(_result_id, _is_sub)
			elif _on_transform_cb.is_valid():
				_on_transform_cb.call(_result_id)
		_clear_drama_nodes()
	_target_node = null
	_on_transform_cb = Callable()

	var split_screen: bool = bool(payload.get("split_screen", false))
	var dramatic_setting: bool = bool(payload.get("dramatic", true))
	var quick_mode: bool = bool(payload.get("quick", false))
	var is_sub: bool = bool(payload.get("is_subtraction", false))
	var left_v: int = clampi(int(payload.get("left", veh.racer_id)), 1, 20)
	var op_str: String = str(payload.get("op", "-" if is_sub else "+"))
	var right_v: int = maxi(1, int(payload.get("right", 1)))
	var res_v: int = clampi(int(payload.get("result", left_v)), 1, 20)
	var popped_id: int = clampi(int(payload.get("popped_id", right_v)), 1, 20)
	var color: Color = payload.get("color", Color("#FB7185") if is_sub else Color("#4ADE80")) as Color

	_target_vehicle = veh
	_left_id = left_v
	_right_id = right_v
	_result_id = res_v
	_op_str = op_str
	_is_sub = is_sub
	_cam_side = -_cam_side
	_grant_boost = bool(payload.get("grant_boost", not is_sub))
	_boost_dur = float(payload.get("boost_duration", 1.8))
	_drama_color = color
	_transformed = false
	_burst_spawned = false
	_hit_stop_frames = 0
	_cam_kick_timer = 0.0
	_real_elapsed = 0.0
	_last_usec = Time.get_ticks_usec()

	# 2P Split-Screen & Quick mode guard: keep Engine.time_scale = 1.0 and don't hijack camera,
	# while STILL playing the full 3D flying block on/off animation clearly over the kart!
	_use_slowmo = dramatic_setting and (not split_screen) and (not quick_mode)
	_hijack_camera = _use_slowmo and (_hero_cam != null)

	if is_sub:
		_real_duration = 1.75 if _use_slowmo else 1.10
		_transform_at = 0.0
	else:
		_real_duration = 1.85 if _use_slowmo else 1.05
		# On addition/combine/multiply, flying block arcs all the way to contact (t = 1.0 at 0.56)
		# and ONLY transforms at the exact millisecond of snap-in!
		_transform_at = 0.56

	_active = true

	if _use_slowmo:
		Engine.time_scale = 0.18
		if is_instance_valid(_env_director):
			_env_director.set_dof_drama(true, 18.0, 0.035)
			_env_director.set_bloom_boost(true)
	else:
		Engine.time_scale = 1.0

	if is_instance_valid(_audio):
		_audio.set_drama_duck(_use_slowmo)
		_audio.play_sfx("split" if is_sub else "count")
		_audio.play_equation_voice(left_v, op_str, right_v, res_v)

	_spawn_drama_actors(left_v, op_str, right_v, res_v, popped_id, is_sub, color)

	_current_info = {
		"left": left_v,
		"op": op_str,
		"right": right_v,
		"result": res_v,
		"title": str(payload.get("title", "%d %s %d = %d!" % [left_v, op_str, right_v, res_v])),
		"subtitle": str(payload.get("subtitle", "")),
		"color": color,
		"is_subtraction": is_sub,
		"resolved": is_sub,
	}

	# On subtraction/collision, split immediately at impact so the remaining smaller kart
	# and the popping-off block are instantly distinct from frame 0!
	if is_sub:
		_transformed = true
		_target_vehicle.set_racer_number(_result_id, true)
		_target_vehicle.trigger_bump_recovery(0.85)
		_emit_transform_moment(true)

	# Immediately place hero camera & flying actors on frame 0 so nothing ever flashes at (0,0,0)!
	if _hijack_camera:
		if is_instance_valid(_pcam_drama) and _pcam_drama.priority != 50:
			_pcam_drama.priority = 50
		_update_hero_camera(0.0)
	_update_actors(0.0, 0.0)

	drama_started.emit(_current_info)


func _emit_transform_moment(is_sub_event: bool) -> void:
	var xf: Transform3D = _get_vehicle_xform()
	var burst_world_pos: Vector3 = xf.origin + Vector3(0.0, 1.15, 0.0)

	# Synchronized 3-4 frame hit-stop + burst + chime + camera kick + pad rumble
	if _use_slowmo:
		_hit_stop_frames = 4
		Engine.time_scale = 0.02
	_cam_kick_timer = 0.20

	if not _burst_spawned:
		_burst_spawned = true
		_spawn_impact_burst(_drama_color, is_sub_event)

	if is_instance_valid(_audio) and not is_sub_event:
		_audio.play_sfx("success")

	# Target ONLY the affected player's joypad (avoid vibrating P2 on P1 hits)
	if is_instance_valid(_target_vehicle) and _target_vehicle.is_player:
		var pads: Array[int] = Input.get_connected_joypads()
		if _target_vehicle.player_index < pads.size():
			var pad_id: int = pads[_target_vehicle.player_index]
			Input.start_joy_vibration(
				pad_id,
				0.60 if is_sub_event else 0.38,
				0.72 if is_sub_event else 0.45,
				0.18 if is_sub_event else 0.14
			)

	_current_info["resolved"] = true
	_current_info["racer_id"] = _left_id
	_current_info["new_value"] = _result_id
	_current_info["world_pos"] = burst_world_pos
	_current_info["hit_stop_frames"] = _hit_stop_frames
	drama_transformed.emit(_target_vehicle, _result_id, _current_info)
	drama_transform_juice.emit(_left_id, _result_id, burst_world_pos)


func _process(_delta: float) -> void:
	var now_usec: int = Time.get_ticks_usec()
	# Never advance slow-motion envelopes, hit-stop, or drama animations while game is paused / photo mode!
	if get_tree() != null and get_tree().paused:
		_last_usec = now_usec
		return

	var real_dt: float = clampf(float(now_usec - _last_usec) / 1000000.0, 0.0, 0.05)
	_last_usec = now_usec

	if _warmup_frames_left > 0:
		_warmup_frames_left -= 1
		if _warmup_frames_left == 0 and is_instance_valid(_warmup_root):
			_warmup_root.queue_free()
			_warmup_root = null

	if not _active:
		return

	var tnode: Node3D = _get_target_node()
	if not is_instance_valid(tnode):
		abort()
		return

	# Crisp 3-4 frame hit-stop hold right at exact contact before resuming slow-mo envelope
	if _hit_stop_frames > 0:
		_hit_stop_frames -= 1
		if _use_slowmo:
			Engine.time_scale = 0.02
		if _hijack_camera and is_instance_valid(_hero_cam):
			_update_hero_camera(clampf(_real_elapsed / _real_duration, 0.0, 1.0))
		return

	_cam_kick_timer = maxf(0.0, _cam_kick_timer - real_dt)
	_real_elapsed += real_dt
	var progress: float = clampf(_real_elapsed / _real_duration, 0.0, 1.0)

	# Smooth bullet-time envelope
	if _use_slowmo:
		if progress < 0.72:
			Engine.time_scale = lerpf(Engine.time_scale, 0.18, 1.0 - exp(-16.0 * real_dt))
		else:
			var ramp: float = (progress - 0.72) / 0.28
			Engine.time_scale = lerpf(0.18, 1.0, ramp * ramp * (3.0 - 2.0 * ramp))

	# Exact contact transformation moment for addition/multiply/rebuild!
	if not _transformed and progress >= _transform_at:
		_transformed = true
		if is_instance_valid(_target_vehicle):
			_target_vehicle.set_racer_number(_result_id, _is_sub)
			if _grant_boost:
				_target_vehicle.trigger_boost(_boost_dur, 10.5)
				_target_vehicle.celebrate_timer = 1.25
			else:
				_target_vehicle.trigger_bump_recovery(0.85)
		elif _on_transform_cb.is_valid():
			_on_transform_cb.call(_result_id)
		_emit_transform_moment(_is_sub)

	# Hero 3/4 side-angle camera framing BOTH the character/kart and the full flight arc!
	if _hijack_camera and is_instance_valid(_hero_cam):
		_update_hero_camera(progress)

	_update_actors(real_dt, progress)
	_update_trail_orbs(real_dt)
	_update_impact_fx(progress)

	if progress >= 1.0:
		_finish_drama()


func _get_vehicle_xform() -> Transform3D:
	var tnode: Node3D = _get_target_node()
	if not is_instance_valid(tnode):
		return Transform3D.IDENTITY
	if is_instance_valid(_target_vehicle) and _target_vehicle.has_method("get_global_transform_interpolated"):
		return _target_vehicle.get_global_transform_interpolated()
	return tnode.global_transform


func _update_hero_camera(progress: float) -> void:
	var xf: Transform3D = _get_vehicle_xform()
	var basis: Basis = xf.basis.orthonormalized()
	var pos: Vector3 = xf.origin
	var fwd: Vector3 = basis.z.normalized()
	var right_v: Vector3 = basis.x.normalized()
	var up_v: Vector3 = Vector3.UP

	# Camera sits on +_cam_side in crisp front-3/4 view while the flying block arcs cleanly
	# across -_cam_side in the open mid-screen band (below the top equation banner!).
	var sweep: float = lerpf(-0.12, 0.16, progress)
	var cam_offset: Vector3 = (
		fwd * (5.25 - progress * 0.25)
		+ right_v * (_cam_side * (5.45 + sin(sweep) * 0.45))
		+ up_v * (2.85 + sin(progress * PI) * 0.20)
	)
	var look_target: Vector3 = (
		pos
		+ up_v * 1.40
		- right_v * (_cam_side * 1.15)
		+ fwd * 0.30
	)
	var cam_pos: Vector3 = pos + cam_offset
	var kick_env: float = clampf(_cam_kick_timer / 0.20, 0.0, 1.0)
	if kick_env > 0.001:
		var kick_shake: float = sin(kick_env * PI * 4.0) * kick_env * 0.16
		cam_pos += up_v * kick_shake + right_v * (kick_shake * 0.65)
	var cam_fov: float = lerpf(55.0, 48.0, sin(progress * PI)) - kick_env * 3.2
	if is_instance_valid(_pcam_drama):
		_pcam_drama.global_transform = Transform3D(Basis.looking_at(look_target - cam_pos, Vector3.UP), cam_pos)
		_pcam_drama.set_fov(cam_fov)
	elif is_instance_valid(_hero_cam):
		_hero_cam.look_at_from_position(cam_pos, look_target, Vector3.UP)
		_hero_cam.fov = cam_fov


func _spawn_drama_actors(
	left_v: int,
	op_str: String,
	right_v: int,
	res_v: int,
	popped_id: int,
	is_sub: bool,
	color: Color
) -> void:
	if _world_root == null or not is_instance_valid(_target_vehicle):
		return

	var top_y: float = 1.45
	if _target_vehicle.kart_visual != null and _target_vehicle.kart_visual.has_method("get_driver_top_local_y"):
		top_y = clampf(_target_vehicle.kart_visual.get_driver_top_local_y(), 1.10, 2.25)

	var open_side: float = -_cam_side

	if op_str == "×" and not is_sub:
		var copies: int = clampi(right_v - 1, 1, 4)
		for idx in range(copies):
			var spread: float = float(idx) * 0.85
			var start_p := Vector3(open_side * (3.4 + spread), 1.35 + float(idx) * 0.22, 0.85 - float(idx) * 0.35)
			var end_p := Vector3(0.0, top_y * 0.82, -0.10)
			var badge_txt: String = "×%d" % right_v if idx == 0 else "+%d" % left_v
			_add_flying_numberblock(left_v, start_p, end_p, 0.85 + float(idx) * 0.15, badge_txt, color, false, false)
	elif op_str == "÷" and is_sub:
		var shares: int = clampi(right_v - 1, 1, 4)
		for idx in range(shares):
			var start_p := Vector3(open_side * 0.35, top_y * 0.90, 0.15)
			var end_p := Vector3(open_side * (3.3 + float(idx) * 1.05), 0.32, 0.45 - float(idx) * 0.55)
			var badge_txt: String = "÷%d" % right_v if idx == 0 else str(res_v)
			_add_flying_numberblock(res_v, start_p, end_p, 0.95 + float(idx) * 0.15, badge_txt, color, true, true)
	elif is_sub:
		# SUBTRACTION / BOULDER SPLIT: Exact lost Numberblock pops right off the top of the kart
		# and arcs cleanly across the open middle of the frame with a bold red "−N" badge + road bounce!
		var start_p := Vector3(open_side * 0.35, top_y, 0.25)
		var end_p := Vector3(open_side * 4.05, 0.32, 0.55)
		_add_flying_numberblock(popped_id, start_p, end_p, 0.95, "−%d" % popped_id, Color("#EF4444"), true, true)

		# Loose spinning tire popping off the axle on the same open side!
		var tire := _build_loose_tire_node(color)
		_world_root.add_child(tire)
		_actors.append({
			"node": tire,
			"is_nb": false,
			"start_off": Vector3(open_side * 0.85, 0.45, 0.65),
			"end_off": Vector3(open_side * 3.65, 0.32, 1.85),
			"arc_h": 1.05,
			"spin": Vector3(11.5, 4.8, 7.2 * open_side),
			"bounce_road": true,
			"trail_timer": 0.0,
			"trail_color": Color("#F97316"),
		})
	else:
		# ADDITION / COMBINE / PIT-STOP REBUILD:
		# Incoming exact Numberblock flies across the wide-open mid-screen arc straight ONTO the driver top!
		var start_p := Vector3(open_side * 3.85, 1.35, 0.75)
		var end_p := Vector3(0.0, top_y, -0.10)
		_add_flying_numberblock(popped_id, start_p, end_p, 0.90, "+%d" % popped_id, Color("#22C55E"), false, false)


func _add_flying_numberblock(
	nb_id: int,
	start_off: Vector3,
	end_off: Vector3,
	arc_h: float,
	badge_text: String,
	badge_color: Color,
	is_fly_off: bool,
	bounce_road: bool
) -> void:
	var holder := Node3D.new()
	holder.name = "DramaFlyingHolder_%d" % nb_id
	_world_root.add_child(holder)

	var bsize: float = 0.46 if nb_id <= 6 else (0.36 if nb_id <= 10 else 0.28)
	var nb := NumberblockBuilder.new(nb_id, bsize)
	nb.name = "DramaNumberblock"
	holder.add_child(nb)
	nb.set_anim_state("bump" if is_fly_off else "celebrate")

	# Big glossy floating operation badge ("+1", "−2", "×2", "÷2") directly above the flying block!
	var op_lbl := Label3D.new()
	op_lbl.text = badge_text
	op_lbl.font_size = 128
	op_lbl.pixel_size = 0.0074
	op_lbl.outline_size = 26
	op_lbl.outline_modulate = Color("#0F172A")
	op_lbl.modulate = badge_color.lightened(0.20)
	op_lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	op_lbl.no_depth_test = true
	op_lbl.position = Vector3(0.0, nb.total_height + bsize * 1.45, 0.0)
	holder.add_child(op_lbl)

	# Glowing halo ring beneath the flying block so kids instantly track it in motion!
	if _ring_mesh == null:
		_ring_mesh = TorusMesh.new()
		_ring_mesh.inner_radius = 0.48
		_ring_mesh.outer_radius = 0.64
	var halo_mat := StandardMaterial3D.new()
	halo_mat.albedo_color = Color(badge_color.r, badge_color.g, badge_color.b, 0.85)
	halo_mat.emission_enabled = true
	halo_mat.emission = badge_color
	halo_mat.emission_energy_multiplier = 2.6
	halo_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	halo_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	var halo := MeshInstance3D.new()
	halo.mesh = _ring_mesh
	halo.material_override = halo_mat
	halo.scale = Vector3(1.0, 0.35, 1.0)
	halo.position = Vector3(0.0, 0.06, 0.0)
	holder.add_child(halo)

	_actors.append({
		"node": holder,
		"nb": nb,
		"is_nb": true,
		"start_off": start_off,
		"end_off": end_off,
		"arc_h": arc_h,
		"spin": Vector3(0.0, 3.8 * _cam_side, 2.8 * (-_cam_side) if is_fly_off else 0.0),
		"bounce_road": bounce_road,
		"trail_timer": 0.0,
		"trail_color": badge_color,
	})


func _spawn_impact_burst(color: Color, is_sub: bool) -> void:
	var tnode: Node3D = _get_target_node()
	if _world_root == null or not is_instance_valid(tnode):
		return
	var xf: Transform3D = _get_vehicle_xform()
	var top_y: float = 1.45
	if is_instance_valid(_target_vehicle) and _target_vehicle.kart_visual != null and _target_vehicle.kart_visual.has_method("get_driver_top_local_y"):
		top_y = clampf(_target_vehicle.kart_visual.get_driver_top_local_y(), 1.1, 2.5)
	elif is_instance_valid(_target_node) and "total_height" in _target_node:
		top_y = clampf(float(_target_node.get("total_height")), 1.0, 2.5)
	var burst_pos: Vector3 = xf * Vector3(0.0, top_y * 0.85, -0.1)

	# 1) Expanding Shockwave Ring (add_child BEFORE setting global_position!)
	_shockwave_mat = StandardMaterial3D.new()
	_shockwave_mat.albedo_color = Color(color.r, color.g, color.b, 0.90)
	_shockwave_mat.emission_enabled = true
	_shockwave_mat.emission = color
	_shockwave_mat.emission_energy_multiplier = 3.0
	_shockwave_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_shockwave_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED

	if _shockwave_mesh == null:
		_shockwave_mesh = TorusMesh.new()
		_shockwave_mesh.inner_radius = 0.72
		_shockwave_mesh.outer_radius = 1.02
	_shockwave = MeshInstance3D.new()
	_shockwave.mesh = _shockwave_mesh
	_shockwave.material_override = _shockwave_mat
	_world_root.add_child(_shockwave)
	_shockwave.global_position = xf.origin + Vector3(0.0, 0.65, 0.0)

	# 2) Bright Fusion / Impact Flash Sphere
	if _flash_mesh == null:
		_flash_mesh = SphereMesh.new()
		_flash_mesh.radius = 0.65
		_flash_mesh.height = 1.30
	_flash_mat = StandardMaterial3D.new()
	var flash_col: Color = Color("#FF6B6B") if is_sub else Color("#FFF59D")
	_flash_mat.albedo_color = Color(flash_col.r, flash_col.g, flash_col.b, 0.88)
	_flash_mat.emission_enabled = true
	_flash_mat.emission = flash_col
	_flash_mat.emission_energy_multiplier = 3.4
	_flash_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_flash_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_flash_sphere = MeshInstance3D.new()
	_flash_sphere.mesh = _flash_mesh
	_flash_sphere.material_override = _flash_mat
	_world_root.add_child(_flash_sphere)
	_flash_sphere.global_position = burst_pos

	# 3) Star / Cube Confetti Burst
	var cmat := StandardMaterial3D.new()
	cmat.albedo_color = color.lightened(0.2)
	cmat.emission_enabled = true
	cmat.emission = color
	cmat.emission_energy_multiplier = 2.2
	cmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED

	var quad := BoxMesh.new()
	quad.size = Vector3(0.20, 0.20, 0.20) if not is_sub else Vector3(0.16, 0.16, 0.16)
	quad.material = cmat

	var proc := ParticleProcessMaterial.new()
	proc.direction = Vector3(0.0, 1.0, 0.0)
	proc.spread = 88.0
	proc.initial_velocity_min = 5.5
	proc.initial_velocity_max = 12.0
	proc.gravity = Vector3(0.0, -9.5, 0.0)
	proc.angular_velocity_min = -220.0
	proc.angular_velocity_max = 220.0

	_confetti = GPUParticles3D.new()
	_confetti.amount = 34 if not is_sub else 22
	_confetti.lifetime = 0.95
	_confetti.one_shot = true
	_confetti.explosiveness = 0.95
	_confetti.process_material = proc
	_confetti.draw_pass_1 = quad
	_world_root.add_child(_confetti)
	_confetti.global_position = burst_pos
	_confetti.emitting = true


func _spawn_trail_orb(world_pos: Vector3, col: Color) -> void:
	if _world_root == null:
		return
	if _trail_mesh == null:
		_trail_mesh = SphereMesh.new()
		_trail_mesh.radius = 0.16
		_trail_mesh.height = 0.32
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(col.r, col.g, col.b, 0.85)
	mat.emission_enabled = true
	mat.emission = col
	mat.emission_energy_multiplier = 2.4
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED

	var mi := MeshInstance3D.new()
	mi.mesh = _trail_mesh
	mi.material_override = mat
	_world_root.add_child(mi)
	mi.global_position = world_pos
	_trail_orbs.append({"node": mi, "mat": mat, "age": 0.0, "max_age": 0.45})


func _update_trail_orbs(real_dt: float) -> void:
	var kept: Array[Dictionary] = []
	for o in _trail_orbs:
		var node: MeshInstance3D = o.get("node") as MeshInstance3D
		if not is_instance_valid(node):
			continue
		var age: float = float(o.get("age", 0.0)) + real_dt
		var max_a: float = float(o.get("max_age", 0.45))
		if age >= max_a:
			node.queue_free()
			continue
		o["age"] = age
		var u: float = age / max_a
		node.scale = Vector3.ONE * lerpf(1.15, 0.12, u)
		var mat: StandardMaterial3D = o.get("mat") as StandardMaterial3D
		if is_instance_valid(mat):
			mat.albedo_color.a = (1.0 - u) * 0.85
		kept.append(o)
	_trail_orbs = kept


func _update_actors(real_dt: float, progress: float) -> void:
	if not is_instance_valid(_get_target_node()):
		return
	var xf: Transform3D = _get_vehicle_xform()
	var basis: Basis = xf.basis.orthonormalized()
	var origin: Vector3 = xf.origin
	var clean_xf := Transform3D(basis, origin)

	for a in _actors:
		var node: Node3D = a.get("node") as Node3D
		if not is_instance_valid(node):
			continue
		var s_off: Vector3 = a.get("start_off") as Vector3
		var e_off: Vector3 = a.get("end_off") as Vector3
		var arc_h: float = float(a.get("arc_h", 1.7))
		var is_nb: bool = bool(a.get("is_nb", false))
		var bounce_road: bool = bool(a.get("bounce_road", false))

		var local_p: Vector3
		if not _is_sub:
			# FLY-ON: visible across 100% of flight and lands right on driver top at _transform_at!
			if progress >= _transform_at:
				node.visible = false
				continue
			var t_raw: float = clampf(progress / maxf(0.05, _transform_at), 0.0, 1.0)
			var t_fly: float = t_raw * t_raw * (3.0 - 2.0 * t_raw)
			local_p = s_off.lerp(e_off, t_fly)
			local_p.y += sin(t_fly * PI) * arc_h
			var sc_pulse: float = 1.15 + sin(t_fly * PI) * 0.18
			node.scale = Vector3.ONE * sc_pulse
		else:
			# FLY-OFF: launches immediately from kart top at progress = 0.0, arcs high across screen!
			var t_raw: float = clampf(progress / 0.88, 0.0, 1.0)
			local_p = s_off.lerp(e_off, t_raw)
			if bounce_road and t_raw > 0.72:
				var bt: float = (t_raw - 0.72) / 0.28
				local_p.y = maxf(0.28, e_off.y + sin(bt * PI) * 0.85)
			else:
				var arc_u: float = clampf(t_raw / 0.72, 0.0, 1.0) if bounce_road else t_raw
				local_p.y += sin(arc_u * PI) * arc_h
			var fade_s: float = 1.15 if progress <= 0.88 else lerpf(1.15, 0.25, (progress - 0.88) / 0.12)
			node.scale = Vector3.ONE * fade_s

		var world_p: Vector3 = clean_xf * local_p
		node.global_position = world_p

		if real_dt > 0.0:
			var t_timer: float = float(a.get("trail_timer", 0.0)) + real_dt
			if t_timer >= 0.042:
				t_timer = 0.0
				_spawn_trail_orb(world_p + Vector3(0.0, 0.35, 0.0), a.get("trail_color", _drama_color) as Color)
			a["trail_timer"] = t_timer

		if is_nb:
			var nb_node: NumberblockBuilder = a.get("nb") as NumberblockBuilder
			if _is_sub:
				var spin_v: Vector3 = a.get("spin") as Vector3
				node.rotation += spin_v * real_dt
			else:
				var look_p: Vector3 = _hero_cam.global_position if is_instance_valid(_hero_cam) else (origin + basis.z * 6.0)
				var flat_look := Vector3(look_p.x, world_p.y, look_p.z)
				if flat_look.distance_squared_to(world_p) > 0.05:
					node.look_at(flat_look, Vector3.UP)
					node.rotate_y(PI)
			if is_instance_valid(nb_node):
				nb_node.update_anim(real_dt, 0.8, 0.0)
		else:
			var spin_v: Vector3 = a.get("spin") as Vector3
			node.rotation += spin_v * real_dt


func _update_impact_fx(progress: float) -> void:
	# Fix B15: Gate on target node (_target_vehicle OR Explore _target_node) so Explore shockwaves & flashes animate!
	var tnode: Node3D = _get_target_node()
	if not _burst_spawned or not is_instance_valid(tnode):
		return
	var xf: Transform3D = _get_vehicle_xform()
	var since_burst: float = clampf((progress - _transform_at) / 0.42, 0.0, 1.0)

	if is_instance_valid(_shockwave):
		_shockwave.global_position = xf.origin + Vector3(0.0, 0.55, 0.0)
		var sc: float = lerpf(0.65, 5.2, since_burst)
		_shockwave.scale = Vector3(sc, 1.0, sc)
		if is_instance_valid(_shockwave_mat):
			_shockwave_mat.albedo_color.a = (1.0 - since_burst) * 0.88
		if since_burst >= 1.0:
			_shockwave.visible = false

	if is_instance_valid(_flash_sphere):
		var flash_u: float = clampf((progress - _transform_at) / 0.24, 0.0, 1.0)
		var fsc: float = lerpf(0.5, 2.8, flash_u)
		_flash_sphere.scale = Vector3.ONE * fsc
		if is_instance_valid(_flash_mat):
			_flash_mat.albedo_color.a = (1.0 - flash_u) * 0.86
		if flash_u >= 1.0:
			_flash_sphere.visible = false


func _finish_drama() -> void:
	_clear_drama_nodes()
	_active = false
	_hijack_camera = false
	_hit_stop_frames = 0
	_cam_kick_timer = 0.0
	_target_vehicle = null
	_target_node = null
	_on_transform_cb = Callable()
	if is_instance_valid(_pcam_drama) and _pcam_drama.priority != 0:
		_pcam_drama.priority = 0
	Engine.time_scale = 1.0
	if is_instance_valid(_env_director):
		_env_director.set_dof_drama(false)
		_env_director.set_bloom_boost(false)
	if is_instance_valid(_audio):
		_audio.set_drama_duck(false)
	drama_finished.emit()


func _clear_drama_nodes() -> void:
	for a in _actors:
		var node: Node3D = a.get("node") as Node3D
		if is_instance_valid(node):
			node.queue_free()
	_actors.clear()
	for o in _trail_orbs:
		var onode: Node3D = o.get("node") as Node3D
		if is_instance_valid(onode):
			onode.queue_free()
	_trail_orbs.clear()
	if is_instance_valid(_shockwave):
		_shockwave.queue_free()
		_shockwave = null
	if is_instance_valid(_flash_sphere):
		_flash_sphere.queue_free()
		_flash_sphere = null
	if is_instance_valid(_confetti):
		_confetti.queue_free()
		_confetti = null


func _build_loose_tire_node(accent: Color) -> Node3D:
	var root := Node3D.new()
	if _loose_wheel_packed == null and ResourceLoader.exists("res://assets/models/wheel_sport.glb"):
		_loose_wheel_packed = load("res://assets/models/wheel_sport.glb") as PackedScene
	if _loose_wheel_packed != null:
		var inst := _loose_wheel_packed.instantiate()
		inst.scale = Vector3.ONE * 0.72
		root.add_child(inst)
		return root
	var tire_m := CylinderMesh.new()
	tire_m.top_radius = 0.38
	tire_m.bottom_radius = 0.38
	tire_m.height = 0.28
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#21252D")
	var mi := MeshInstance3D.new()
	mi.mesh = tire_m
	mi.material_override = mat
	mi.rotation.z = PI * 0.5
	root.add_child(mi)
	var rim_m := CylinderMesh.new()
	rim_m.top_radius = 0.22
	rim_m.bottom_radius = 0.22
	rim_m.height = 0.30
	var rmat := StandardMaterial3D.new()
	rmat.albedo_color = accent
	var rmi := MeshInstance3D.new()
	rmi.mesh = rim_m
	rmi.material_override = rmat
	rmi.rotation.z = PI * 0.5
	root.add_child(rmi)
	return root
