class_name GarageController
extends Node3D

## Lit 3D studio turntable showroom (1..20) with interactive Count Blocks tour,
## Count Wheels tour, Array Shape-Shift cycler (e.g. 3x4 <-> 2x6 for 12),
## and drag-spin inspection.

signal count_step(current: int, total: int, kind: String)
signal racer_changed(racer_id: int, spec: Dictionary)

const GARAGE_ORIGIN := Vector3(0.0, 240.0, -180.0)

var selected_id: int = 4
var kart: NumberblockKart = null

var _turntable_spin: Node3D
var _orbit_stars: Array[Node3D] = []
var _cam_yaw: float = 0.58
var _cam_pitch: float = 0.28
var _cam_dist: float = 5.2
var _auto_spin: bool = true

var _tour_active: bool = false
var _tour_kind: String = ""
var _tour_idx: int = 0
var _tour_total: int = 0
var _tour_timer: float = 0.0
var _array_idx: int = 0
var _audio: AudioDirector = null


func _ready() -> void:
	position = GARAGE_ORIGIN
	_build_studio()


func setup(audio: AudioDirector, initial_id: int = 4) -> void:
	_audio = audio
	selected_id = clampi(initial_id, 1, 20)
	if _turntable_spin == null:
		_build_studio()
	select_racer(selected_id, false)


func select_racer(id: int, play_voice: bool = true) -> Dictionary:
	stop_tour()
	selected_id = clampi(id, 1, 20)
	_array_idx = 0
	if kart != null:
		kart.set_driver(selected_id)
		kart.set_night_lights(false)
		kart.set_shield_active(selected_id in [7, 17])
	var spec: Dictionary = _get_spec_safe(selected_id)
	if play_voice and is_instance_valid(_audio):
		_audio.play_sfx("click")
		_audio.play_catchphrase(selected_id)
	racer_changed.emit(selected_id, spec)
	return spec


func start_count_blocks_tour() -> void:
	if kart == null or kart.driver == null:
		return
	stop_tour()
	_tour_kind = "blocks"
	_tour_idx = 0
	_tour_total = kart.driver.get_block_count()
	_tour_timer = 0.01
	_tour_active = true


func start_count_wheels_tour() -> void:
	if kart == null:
		return
	stop_tour()
	_tour_kind = "wheels"
	_tour_idx = 0
	_tour_total = kart.get_wheel_count()
	_tour_timer = 0.01
	_tour_active = true


func stop_tour() -> void:
	_tour_active = false
	if kart != null:
		kart.highlight_wheel(-1)
		if kart.driver != null:
			kart.driver.highlight_block(-1)


func cycle_array_shape() -> Dictionary:
	if kart == null or kart.driver == null:
		return {"cols": 1, "rows": selected_id, "label": "1 × %d" % selected_id}
	var layouts: Array[Vector2i] = kart.driver.get_array_layouts()
	if layouts.is_empty():
		return {"cols": 1, "rows": selected_id, "label": "1 × %d" % selected_id}
	_array_idx = (_array_idx + 1) % layouts.size()
	var choice: Vector2i = layouts[_array_idx]
	kart.set_array_layout(choice.x, choice.y)
	kart.trigger_transform_pop()
	if is_instance_valid(_audio):
		_audio.play_sfx("count")
	return {"cols": choice.x, "rows": choice.y, "label": "%d × %d" % [choice.x, choice.y]}


func orbit_drag(delta_x: float, delta_y: float) -> void:
	_auto_spin = false
	_cam_yaw -= delta_x * 0.008
	_cam_pitch = clampf(_cam_pitch + delta_y * 0.006, 0.08, 0.72)


func set_active_preview(active: bool) -> void:
	visible = active
	if not active:
		stop_tour()
	else:
		_auto_spin = true


func get_camera_transform() -> Transform3D:
	var target: Vector3 = GARAGE_ORIGIN + Vector3(0.0, 1.05, 0.0)
	var cam_off := Vector3(
		sin(_cam_yaw) * cos(_cam_pitch) * _cam_dist,
		sin(_cam_pitch) * _cam_dist + 0.45,
		cos(_cam_yaw) * cos(_cam_pitch) * _cam_dist
	)
	var eye: Vector3 = target + cam_off
	var t := Transform3D(Basis.IDENTITY, eye)
	return t.looking_at(target, Vector3.UP)


func update_garage(dt: float) -> void:
	if not visible:
		return
	if is_instance_valid(_turntable_spin) and _auto_spin and not _tour_active:
		_turntable_spin.rotate_y(dt * 0.36)

	for i in range(_orbit_stars.size()):
		var st: Node3D = _orbit_stars[i]
		if is_instance_valid(st):
			var ang: float = Time.get_ticks_msec() * 0.001 * 0.7 + float(i) * TAU / float(_orbit_stars.size())
			st.position = Vector3(cos(ang) * 3.1, 2.3 + sin(ang * 2.0) * 0.24, sin(ang) * 3.1)
			st.rotate_y(dt * 1.4)

	if is_instance_valid(kart):
		kart.update_visuals(dt, 0.0, 0.0, {}, false, "celebrate" if _tour_active else "idle")

	if _tour_active:
		_tour_timer -= dt
		if _tour_timer <= 0.0:
			if _tour_idx >= _tour_total:
				stop_tour()
				count_step.emit(_tour_total, _tour_total, _tour_kind + "_done")
				if is_instance_valid(_audio):
					_audio.play_sfx("success")
					_audio.play_voice("cheer_hooray", false)
			else:
				if _tour_kind == "blocks" and kart != null and kart.driver != null:
					kart.driver.highlight_block(_tour_idx)
				elif _tour_kind == "wheels" and kart != null:
					kart.highlight_wheel(_tour_idx)
				var num_spoken: int = _tour_idx + 1
				if is_instance_valid(_audio):
					_audio.play_sfx("blob")
					if num_spoken <= 10:
						_audio.play_number(num_spoken)
				count_step.emit(num_spoken, _tour_total, _tour_kind)
				_tour_idx += 1
				_tour_timer = 0.42 if _tour_total <= 10 else 0.28


func _build_studio() -> void:
	for c in get_children():
		remove_child(c)
		c.queue_free()
	_orbit_stars.clear()

	# Studio floor disc
	var floor_m := CylinderMesh.new()
	floor_m.top_radius = 12.0
	floor_m.bottom_radius = 12.0
	floor_m.height = 0.3
	var floor_mat := StandardMaterial3D.new()
	floor_mat.albedo_color = Color("#1B263B")
	floor_mat.roughness = 0.32
	floor_mat.metallic = 0.25
	var floor_mi := MeshInstance3D.new()
	floor_mi.mesh = floor_m
	floor_mi.material_override = floor_mat
	floor_mi.position = Vector3(0.0, -0.25, 0.0)
	add_child(floor_mi)

	# Rotating glossy showroom turntable
	_turntable_spin = Node3D.new()
	_turntable_spin.name = "TurntableSpin"
	add_child(_turntable_spin)

	var ped_m := CylinderMesh.new()
	ped_m.top_radius = 2.65
	ped_m.bottom_radius = 2.85
	ped_m.height = 0.28
	var ped_mat := StandardMaterial3D.new()
	ped_mat.albedo_color = Color("#2A3B5C")
	ped_mat.roughness = 0.16
	ped_mat.metallic = 0.45
	ped_mat.clearcoat_enabled = true
	ped_mat.clearcoat = 0.9
	var ped_mi := MeshInstance3D.new()
	ped_mi.mesh = ped_m
	ped_mi.material_override = ped_mat
	ped_mi.position = Vector3(0.0, -0.14, 0.0)
	_turntable_spin.add_child(ped_mi)

	var ring_m := TorusMesh.new()
	ring_m.inner_radius = 2.62
	ring_m.outer_radius = 2.74
	var ring_mat := StandardMaterial3D.new()
	ring_mat.albedo_color = Color("#FFD54F")
	ring_mat.emission_enabled = true
	ring_mat.emission = Color("#FFD54F")
	ring_mat.emission_energy_multiplier = 1.65
	var ring_mi := MeshInstance3D.new()
	ring_mi.mesh = ring_m
	ring_mi.material_override = ring_mat
	ring_mi.scale = Vector3(1.0, 0.35, 1.0)
	ring_mi.position = Vector3(0.0, 0.01, 0.0)
	_turntable_spin.add_child(ring_mi)

	# Kart on turntable
	kart = NumberblockKart.new(selected_id)
	kart.name = "GarageKart"
	_turntable_spin.add_child(kart)
	kart.build_kart(selected_id)

	# Studio 3-point lighting
	var key_light := SpotLight3D.new()
	key_light.position = Vector3(4.2, 5.4, 4.8)
	key_light.look_at_from_position(key_light.position, Vector3(0, 0.9, 0), Vector3.UP)
	key_light.light_color = Color("#FFF6E5")
	key_light.light_energy = 8.5
	key_light.spot_range = 18.0
	key_light.spot_angle = 48.0
	key_light.shadow_enabled = true
	add_child(key_light)

	var rim_light := SpotLight3D.new()
	rim_light.position = Vector3(-4.5, 4.2, -4.5)
	rim_light.look_at_from_position(rim_light.position, Vector3(0, 1.0, 0), Vector3.UP)
	rim_light.light_color = Color("#64B5F6")
	rim_light.light_energy = 7.0
	rim_light.spot_range = 18.0
	rim_light.spot_angle = 52.0
	add_child(rim_light)

	var fill_omni := OmniLight3D.new()
	fill_omni.position = Vector3(0.0, 4.5, 0.0)
	fill_omni.light_color = Color("#E1F5FE")
	fill_omni.light_energy = 2.6
	fill_omni.omni_range = 16.0
	add_child(fill_omni)

	# Orbiting star medallions
	var star_mat := StandardMaterial3D.new()
	star_mat.albedo_color = Color("#FFD54F")
	star_mat.emission_enabled = true
	star_mat.emission = Color("#FFB300")
	star_mat.emission_energy_multiplier = 1.6
	var sm := SphereMesh.new()
	sm.radius = 0.16
	sm.height = 0.32
	for i in range(6):
		var s_mi := MeshInstance3D.new()
		s_mi.mesh = sm
		s_mi.material_override = star_mat
		add_child(s_mi)
		_orbit_stars.append(s_mi)


func _get_spec_safe(id: int) -> Dictionary:
	var gd = get_node_or_null("/root/GameData")
	if gd != null and gd.has_method("get_spec"):
		return gd.get_spec(id)
	return {"id": id, "name": str(id)}
