class_name DramaDirector
extends Node

## Choreographs signature Bullet-Time Math Drama (Engine.time_scale = 0.14)
## with low-angle sweeping hero Camera3D, Depth-of-Field bokeh, 3D leaping /
## flying Numberblock + loose tire actors inside the camera frame, shockwave
## ring, confetti GPUParticles3D, and a 2P split-screen non-blocking guard.

signal drama_started(info: Dictionary)
signal drama_transformed(vehicle: JoltVehicleController, result_id: int)
signal drama_finished()

var _world_root: Node3D = null
var _hero_cam: Camera3D = null
var _env_director: WorldEnvironmentDirector = null
var _audio: AudioDirector = null

var _active: bool = false
var _hijack_camera: bool = false
var _use_slowmo: bool = true
var _real_elapsed: float = 0.0
var _real_duration: float = 1.75
var _transform_at: float = 0.44
var _transformed: bool = false

var _target_vehicle: JoltVehicleController = null
var _result_id: int = 4
var _is_sub: bool = false
var _side_sign: float = 1.0
var _grant_boost: bool = true
var _boost_dur: float = 1.8
var _drama_color: Color = Color("#FFD54F")

var _actors: Array[Dictionary] = [] # {node, kind, start_off, end_off, arc_h, spin}
var _shockwave: MeshInstance3D = null
var _shockwave_mat: StandardMaterial3D = null
var _confetti: GPUParticles3D = null
var _last_usec: int = 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_last_usec = Time.get_ticks_usec()


func _exit_tree() -> void:
	Engine.time_scale = 1.0


func setup(
	world_root: Node3D,
	hero_cam: Camera3D,
	env_director: WorldEnvironmentDirector,
	audio: AudioDirector
) -> void:
	_world_root = world_root
	_hero_cam = hero_cam
	_env_director = env_director
	_audio = audio


func is_active() -> bool:
	return _active


func is_camera_hijacked() -> bool:
	return _active and _hijack_camera


func abort() -> void:
	_clear_drama_nodes()
	_active = false
	_hijack_camera = false
	Engine.time_scale = 1.0
	if is_instance_valid(_env_director):
		_env_director.set_dof_drama(false)
		_env_director.set_bloom_boost(false)
	if is_instance_valid(_audio):
		_audio.set_drama_duck(false)


func trigger_math_drama(payload: Dictionary) -> void:
	var veh: JoltVehicleController = payload.get("target_vehicle") as JoltVehicleController
	if veh == null or not is_instance_valid(veh):
		return

	if _active:
		_clear_drama_nodes()

	var split_screen: bool = bool(payload.get("split_screen", false))
	var dramatic_setting: bool = bool(payload.get("dramatic", true))
	var is_sub: bool = bool(payload.get("is_subtraction", false))
	var left_v: int = int(payload.get("left", veh.racer_id))
	var op_str: String = str(payload.get("op", "+"))
	var right_v: int = int(payload.get("right", 1))
	var res_v: int = clampi(int(payload.get("result", left_v)), 1, 20)
	var popped_id: int = clampi(int(payload.get("popped_id", maxi(1, right_v))), 1, 20)
	var color: Color = payload.get("color", Color("#FFD54F")) as Color

	_target_vehicle = veh
	_result_id = res_v
	_is_sub = is_sub
	_side_sign = -_side_sign
	_grant_boost = bool(payload.get("grant_boost", not is_sub))
	_boost_dur = float(payload.get("boost_duration", 1.8))
	_drama_color = color
	_transformed = false
	_real_elapsed = 0.0
	_last_usec = Time.get_ticks_usec()

	# 2P Split-Screen Guard: keep Engine.time_scale = 1.0 and don't hijack camera!
	_use_slowmo = dramatic_setting and (not split_screen)
	_hijack_camera = _use_slowmo and (_hero_cam != null)
	_real_duration = 1.75 if _use_slowmo else 0.95
	_transform_at = 0.44 if _use_slowmo else 0.25
	_active = true

	if _use_slowmo:
		Engine.time_scale = 0.14
		if is_instance_valid(_env_director):
			_env_director.set_dof_drama(true, 5.2, 0.16)
			_env_director.set_bloom_boost(true)
	else:
		Engine.time_scale = 1.0

	if is_instance_valid(_audio):
		_audio.set_drama_duck(true)
		_audio.play_sfx("split" if is_sub else "count")
		_audio.play_equation_voice(left_v, op_str, right_v, res_v)

	_spawn_drama_actors(popped_id, is_sub, color)
	_spawn_shockwave_and_confetti(color, is_sub)

	drama_started.emit({
		"left": left_v,
		"op": op_str,
		"right": right_v,
		"result": res_v,
		"title": str(payload.get("title", "%d %s %d = %d!" % [left_v, op_str, right_v, res_v])),
		"subtitle": str(payload.get("subtitle", "")),
		"color": color,
		"is_subtraction": is_sub,
	})


func _process(_delta: float) -> void:
	var now_usec: int = Time.get_ticks_usec()
	var real_dt: float = clampf(float(now_usec - _last_usec) / 1000000.0, 0.0, 0.05)
	_last_usec = now_usec

	if not _active:
		return

	if not is_instance_valid(_target_vehicle):
		abort()
		return

	_real_elapsed += real_dt
	var progress: float = clampf(_real_elapsed / _real_duration, 0.0, 1.0)

	# Bullet-time time_scale envelope
	if _use_slowmo:
		if progress < 0.72:
			Engine.time_scale = lerpf(Engine.time_scale, 0.14, clampf(real_dt * 18.0, 0.0, 1.0))
		else:
			var ramp: float = (progress - 0.72) / 0.28
			Engine.time_scale = lerpf(0.14, 1.0, ramp * ramp * (3.0 - 2.0 * ramp))

	# Midpoint Numberblock transformation!
	if not _transformed and progress >= _transform_at:
		_transformed = true
		_target_vehicle.set_racer_number(_result_id)
		if _grant_boost:
			_target_vehicle.trigger_boost(_boost_dur, 10.5)
			_target_vehicle.celebrate_timer = 1.1
		else:
			_target_vehicle.trigger_bump_recovery(0.75)
		drama_transformed.emit(_target_vehicle, _result_id)

	# Sweep low-angle hero camera around kart
	if _hijack_camera and is_instance_valid(_hero_cam):
		_update_hero_camera(progress)

	# Update 3D Numberblock + loose tire flight trajectories in target kart space
	_update_actors(real_dt, progress)
	_update_shockwave(progress)

	if progress >= 1.0:
		_finish_drama()


func _update_hero_camera(progress: float) -> void:
	var basis: Basis = _target_vehicle.global_basis
	var pos: Vector3 = _target_vehicle.global_position
	var fwd: Vector3 = basis.z.normalized()
	var right_v: Vector3 = basis.x.normalized()
	var up_v: Vector3 = basis.y.normalized()

	var sweep: float = lerpf(-0.22, 0.28, progress)
	var cam_offset: Vector3 = (
		fwd * (4.1 - progress * 0.45)
		+ right_v * (_side_sign * (3.4 + sin(sweep) * 1.1))
		+ up_v * (1.42 + sin(progress * PI) * 0.35)
	)
	var look_target: Vector3 = pos + up_v * 1.15 + fwd * 0.35
	_hero_cam.global_position = pos + cam_offset
	_hero_cam.look_at(look_target, Vector3.UP)
	_hero_cam.fov = lerpf(56.0, 46.0, sin(progress * PI))


func _spawn_drama_actors(popped_id: int, is_sub: bool, color: Color) -> void:
	if _world_root == null or not is_instance_valid(_target_vehicle):
		return

	# 1) Expressive 3D Numberblock actor
	var nb := NumberblockBuilder.new(popped_id, 0.34 if popped_id < 10 else 0.26)
	nb.name = "DramaNumberblock"
	_world_root.add_child(nb)
	nb.build(popped_id, 0.34 if popped_id < 10 else 0.26)
	nb.set_anim_state("bump" if is_sub else "celebrate")

	# Keep trajectories cleanly inside the hero camera's viewport frame!
	var start_off: Vector3
	var end_off: Vector3
	if is_sub:
		start_off = Vector3(0.0, 1.35, 0.15)
		end_off = Vector3(_side_sign * 2.25, 2.35, 1.55)
	else:
		start_off = Vector3(_side_sign * 2.65, 2.15, 1.75)
		end_off = Vector3(0.0, 1.40, 0.10)

	_actors.append({
		"node": nb,
		"is_nb": true,
		"start_off": start_off,
		"end_off": end_off,
		"arc_h": 1.35,
		"spin": Vector3(0.0, 3.8 * _side_sign, 0.6 if is_sub else 0.0),
	})

	# 2) Loose spinning tire on split/sub!
	if is_sub:
		var tire := _build_loose_tire_node(color)
		_world_root.add_child(tire)
		_actors.append({
			"node": tire,
			"is_nb": false,
			"start_off": Vector3(-_side_sign * 0.5, 0.45, 0.3),
			"end_off": Vector3(-_side_sign * 2.4, 1.55, 1.85),
			"arc_h": 1.15,
			"spin": Vector3(11.0, 5.0, 7.0),
		})


func _spawn_shockwave_and_confetti(color: Color, is_sub: bool) -> void:
	if _world_root == null or not is_instance_valid(_target_vehicle):
		return

	_shockwave_mat = StandardMaterial3D.new()
	_shockwave_mat.albedo_color = Color(color.r, color.g, color.b, 0.85)
	_shockwave_mat.emission_enabled = true
	_shockwave_mat.emission = color
	_shockwave_mat.emission_energy_multiplier = 2.6
	_shockwave_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_shockwave_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED

	var ring := TorusMesh.new()
	ring.inner_radius = 0.85
	ring.outer_radius = 1.12
	_shockwave = MeshInstance3D.new()
	_shockwave.mesh = ring
	_shockwave.material_override = _shockwave_mat
	_shockwave.global_position = _target_vehicle.global_position + Vector3(0.0, 0.5, 0.0)
	_world_root.add_child(_shockwave)

	if not is_sub:
		var cmat := StandardMaterial3D.new()
		cmat.albedo_color = color
		cmat.emission_enabled = true
		cmat.emission = color
		cmat.emission_energy_multiplier = 1.8
		cmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED

		var quad := BoxMesh.new()
		quad.size = Vector3(0.18, 0.04, 0.18)
		quad.material = cmat

		var proc := ParticleProcessMaterial.new()
		proc.direction = Vector3(0.0, 1.0, 0.0)
		proc.spread = 82.0
		proc.initial_velocity_min = 5.0
		proc.initial_velocity_max = 11.0
		proc.gravity = Vector3(0.0, -7.0, 0.0)
		proc.angular_velocity_min = -180.0
		proc.angular_velocity_max = 180.0

		_confetti = GPUParticles3D.new()
		_confetti.amount = 36
		_confetti.lifetime = 1.1
		_confetti.one_shot = true
		_confetti.explosiveness = 0.92
		_confetti.process_material = proc
		_confetti.draw_pass_1 = quad
		_confetti.global_position = _target_vehicle.global_position + Vector3(0.0, 1.4, 0.0)
		_confetti.emitting = true
		_world_root.add_child(_confetti)


func _update_actors(real_dt: float, progress: float) -> void:
	if not is_instance_valid(_target_vehicle):
		return
	var basis: Basis = _target_vehicle.global_basis
	var origin: Vector3 = _target_vehicle.global_position
	var xform := Transform3D(basis, origin)

	for a in _actors:
		var node: Node3D = a.get("node") as Node3D
		if not is_instance_valid(node):
			continue
		var s_off: Vector3 = a.get("start_off") as Vector3
		var e_off: Vector3 = a.get("end_off") as Vector3
		var arc_h: float = float(a.get("arc_h", 1.2))
		var t: float = clampf(progress / 0.86, 0.0, 1.0)
		var local_p: Vector3 = s_off.lerp(e_off, t)
		local_p.y += sin(t * PI) * arc_h
		node.global_position = xform * local_p
		if bool(a.get("is_nb", false)):
			node.look_at(origin + basis.z * 5.0 + Vector3.UP * 1.2, Vector3.UP)
			(node as NumberblockBuilder).update_anim(real_dt, 0.5, 0.0)
			if not _is_sub and progress >= _transform_at:
				node.visible = false
		else:
			var spin_v: Vector3 = a.get("spin") as Vector3
			node.rotation += spin_v * real_dt


func _update_shockwave(progress: float) -> void:
	if not is_instance_valid(_shockwave) or not is_instance_valid(_target_vehicle):
		return
	_shockwave.global_position = _target_vehicle.global_position + Vector3(0.0, 0.45, 0.0)
	var u: float = clampf(progress / 0.55, 0.0, 1.0)
	var sc: float = lerpf(0.6, 4.6, u)
	_shockwave.scale = Vector3(sc, 1.0, sc)
	if is_instance_valid(_shockwave_mat):
		_shockwave_mat.albedo_color.a = (1.0 - u) * 0.85
	if u >= 1.0:
		_shockwave.visible = false


func _finish_drama() -> void:
	_clear_drama_nodes()
	_active = false
	_hijack_camera = false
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
	if is_instance_valid(_shockwave):
		_shockwave.queue_free()
		_shockwave = null
	if is_instance_valid(_confetti):
		_confetti.queue_free()
		_confetti = null


func _build_loose_tire_node(accent: Color) -> Node3D:
	var root := Node3D.new()
	if ResourceLoader.exists("res://assets/models/wheel_sport.glb"):
		var packed := load("res://assets/models/wheel_sport.glb") as PackedScene
		if packed != null:
			var inst := packed.instantiate()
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
