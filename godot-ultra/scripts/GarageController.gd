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
var _cam_dist: float = 6.2
var _auto_spin: bool = true

var _tour_active: bool = false
var _tour_kind: String = ""
var _tour_idx: int = 0
var _tour_total: int = 0
var _tour_timer: float = 0.0
var _array_idx: int = 0
var _expr_timer: float = 0.0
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
		if is_instance_valid(kart.driver):
			kart.driver.set_facial_pose(0.0, 1.0, 0.22, 0.45)
			_expr_timer = 1.35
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
			if _expr_timer <= 0.0:
				kart.driver.clear_expression_override()


func preview_expression(expr_name: String, weight: float = 0.85, duration: float = 1.2) -> void:
	if kart != null and is_instance_valid(kart.driver):
		kart.driver.set_expression(expr_name, weight)
		_expr_timer = maxf(_expr_timer, duration)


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
	if is_instance_valid(kart.driver):
		kart.driver.set_facial_pose(0.0, 0.85, 0.55, 0.60)
		_expr_timer = 1.15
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
			var ang: float = Time.get_ticks_msec() * 0.001 * 0.45 + float(i) * TAU / float(_orbit_stars.size())
			st.position = Vector3(cos(ang) * 6.8, 3.0 + sin(ang * 2.0) * 0.35, sin(ang) * 6.8)
			st.rotate_y(dt * 1.1)

	if _expr_timer > 0.0:
		_expr_timer = maxf(0.0, _expr_timer - dt)
		if _expr_timer <= 0.0 and not _tour_active and is_instance_valid(kart) and is_instance_valid(kart.driver):
			kart.driver.clear_expression_override()

	if is_instance_valid(kart):
		kart.update_visuals(dt, 0.0, 0.0, {}, false, "celebrate" if (_tour_active or _expr_timer > 0.7) else "idle")

	if _tour_active:
		_tour_timer -= dt
		if _tour_timer <= 0.0:
			if _tour_idx >= _tour_total:
				stop_tour()
				if is_instance_valid(kart) and is_instance_valid(kart.driver):
					kart.driver.set_facial_pose(0.0, 1.0, 0.35, 0.55)
					_expr_timer = 1.5
				count_step.emit(_tour_total, _tour_total, _tour_kind + "_done")
				if is_instance_valid(_audio):
					_audio.play_sfx("success")
					_audio.play_voice("cheer_hooray", false)
			else:
				if _tour_kind == "blocks" and kart != null and kart.driver != null:
					kart.driver.highlight_block(_tour_idx)
				elif _tour_kind == "wheels" and kart != null:
					kart.highlight_wheel(_tour_idx)
				if is_instance_valid(kart) and is_instance_valid(kart.driver):
					kart.driver.set_expression("oh", 0.60 if (_tour_idx % 2 == 0) else 0.25)
					kart.driver.set_expression("brows", 0.50)
					_expr_timer = 0.55
				var num_spoken: int = _tour_idx + 1
				if is_instance_valid(_audio):
					_audio.play_sfx("blob")
					if num_spoken <= 20:
						_audio.play_number(num_spoken)
				count_step.emit(num_spoken, _tour_total, _tour_kind)
				_tour_idx += 1
				_tour_timer = 0.42 if _tour_total <= 10 else 0.28


func _build_studio() -> void:
	for c in get_children():
		remove_child(c)
		c.queue_free()
	_orbit_stars.clear()

	# Bright sunny pastel studio floor (matches Online Garage showroom!)
	var floor_m := CylinderMesh.new()
	floor_m.top_radius = 18.0
	floor_m.bottom_radius = 18.0
	floor_m.height = 0.35
	var floor_mat := StandardMaterial3D.new()
	floor_mat.albedo_color = Color("#4B94C8")
	floor_mat.roughness = 0.55
	floor_mat.metallic = 0.02
	var floor_mi := MeshInstance3D.new()
	floor_mi.mesh = floor_m
	floor_mi.material_override = floor_mat
	floor_mi.position = Vector3(0.0, -0.32, 0.0)
	add_child(floor_mi)

	# Outer golden trim ring around turntable pit
	var outer_ring_m := TorusMesh.new()
	outer_ring_m.inner_radius = 3.25
	outer_ring_m.outer_radius = 3.48
	var outer_ring_mat := StandardMaterial3D.new()
	outer_ring_mat.albedo_color = Color("#F5B83D")
	outer_ring_mat.roughness = 0.28
	outer_ring_mat.metallic = 0.22
	var outer_ring := MeshInstance3D.new()
	outer_ring.mesh = outer_ring_m
	outer_ring.material_override = outer_ring_mat
	outer_ring.scale = Vector3(1.0, 0.35, 1.0)
	outer_ring.position = Vector3(0.0, -0.04, 0.0)
	add_child(outer_ring)

	# Rotating pastel rainbow-pie showroom turntable
	_turntable_spin = Node3D.new()
	_turntable_spin.name = "TurntableSpin"
	add_child(_turntable_spin)

	var ped_m := CylinderMesh.new()
	ped_m.top_radius = 3.22
	ped_m.bottom_radius = 3.40
	ped_m.height = 0.28
	var ped_mat := StandardMaterial3D.new()
	ped_mat.albedo_color = Color("#CBDDE9")
	ped_mat.roughness = 0.30
	ped_mat.metallic = 0.05
	var ped_mi := MeshInstance3D.new()
	ped_mi.mesh = ped_m
	ped_mi.material_override = ped_mat
	ped_mi.position = Vector3(0.0, -0.14, 0.0)
	_turntable_spin.add_child(ped_mi)

	# 7 cheerful pastel color wedges on top of the turntable!
	var wedge_colors: Array[Color] = [
		Color("#E57373"), Color("#FFB74D"), Color("#FFF176"),
		Color("#81C784"), Color("#4FC3F7"), Color("#7986CB"), Color("#BA68C8"),
	]
	var wedge_count: int = wedge_colors.size()
	for wi in range(wedge_count):
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		var a0: float = float(wi) * TAU / float(wedge_count)
		var a1: float = float(wi + 1) * TAU / float(wedge_count)
		var r_w: float = 3.16
		var c_pt := Vector3(0.0, 0.015, 0.0)
		var segs := 6
		for si in range(segs):
			var sa0: float = lerpf(a0, a1, float(si) / float(segs))
			var sa1: float = lerpf(a0, a1, float(si + 1) / float(segs))
			var p0 := Vector3(cos(sa0) * r_w, 0.015, sin(sa0) * r_w)
			var p1 := Vector3(cos(sa1) * r_w, 0.015, sin(sa1) * r_w)
			st.add_vertex(c_pt)
			st.add_vertex(p1)
			st.add_vertex(p0)
		st.generate_normals()
		var w_mat := StandardMaterial3D.new()
		w_mat.albedo_color = wedge_colors[wi]
		w_mat.roughness = 0.42
		var w_mi := MeshInstance3D.new()
		w_mi.mesh = st.commit()
		w_mi.material_override = w_mat
		_turntable_spin.add_child(w_mi)

	var ring_m := TorusMesh.new()
	ring_m.inner_radius = 2.10
	ring_m.outer_radius = 2.20
	var ring_mat := StandardMaterial3D.new()
	ring_mat.albedo_color = Color("#F5B83D")
	ring_mat.roughness = 0.25
	var ring_mi := MeshInstance3D.new()
	ring_mi.mesh = ring_m
	ring_mi.material_override = ring_mat
	ring_mi.scale = Vector3(1.0, 0.35, 1.0)
	ring_mi.position = Vector3(0.0, 0.025, 0.0)
	_turntable_spin.add_child(ring_mi)

	# Kart on turntable
	kart = NumberblockKart.new(selected_id)
	kart.name = "GarageKart"
	_turntable_spin.add_child(kart)
	kart.build_kart(selected_id)

	# Balanced studio lighting (works harmoniously with WorldEnvironment sun without washing out!)
	var key_light := SpotLight3D.new()
	key_light.position = Vector3(4.5, 6.2, 5.4)
	key_light.look_at_from_position(key_light.position, Vector3(0, 1.0, 0), Vector3.UP)
	key_light.light_color = Color("#FFF9EB")
	key_light.light_energy = 2.8
	key_light.spot_range = 20.0
	key_light.spot_angle = 52.0
	key_light.shadow_enabled = true
	add_child(key_light)

	var rim_light := SpotLight3D.new()
	rim_light.position = Vector3(-4.8, 4.6, -4.5)
	rim_light.look_at_from_position(rim_light.position, Vector3(0, 1.0, 0), Vector3.UP)
	rim_light.light_color = Color("#B3E5FC")
	rim_light.light_energy = 2.2
	rim_light.spot_range = 20.0
	rim_light.spot_angle = 56.0
	add_child(rim_light)

	var fill_omni := OmniLight3D.new()
	fill_omni.position = Vector3(0.0, 5.2, 2.0)
	fill_omni.light_color = Color("#FFFFFF")
	fill_omni.light_energy = 0.85
	fill_omni.light_specular = 0.30
	fill_omni.omni_range = 18.0
	add_child(fill_omni)

	# Warm low-front bevel glint light to highlight the 3-segment rounded toy plastic & SSS glow
	var bevel_fill := SpotLight3D.new()
	bevel_fill.position = Vector3(-3.6, 2.4, 5.2)
	bevel_fill.look_at_from_position(bevel_fill.position, Vector3(0, 1.15, 0), Vector3.UP)
	bevel_fill.light_color = Color("#FFE8C8")
	bevel_fill.light_energy = 1.15
	bevel_fill.light_specular = 0.55
	bevel_fill.spot_range = 16.0
	bevel_fill.spot_angle = 48.0
	add_child(bevel_fill)

	# Floating playful pastel Numberblock cubes gently orbiting well behind the turntable!
	var cube_m := BoxMesh.new()
	cube_m.size = Vector3(0.60, 0.60, 0.60)
	var cube_cols: Array[Color] = [
		Color("#EF5350"), Color("#FFA726"), Color("#FFEE58"),
		Color("#66BB6A"), Color("#42A5F5"), Color("#AB47BC"),
	]
	for i in range(6):
		var cmat := StandardMaterial3D.new()
		cmat.albedo_color = cube_cols[i]
		cmat.roughness = 0.25
		cmat.clearcoat_enabled = true
		cmat.clearcoat = 0.65
		var s_mi := MeshInstance3D.new()
		s_mi.mesh = cube_m
		s_mi.material_override = cmat
		add_child(s_mi)
		_orbit_stars.append(s_mi)


func _get_spec_safe(id: int) -> Dictionary:
	var gd = get_node_or_null("/root/GameData")
	if gd != null and gd.has_method("get_spec"):
		return gd.get_spec(id)
	return {"id": id, "name": str(id)}
