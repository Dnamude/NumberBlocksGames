class_name Main
extends Control

## Root game orchestrator for Numberblock Rally! Native Ultra.
## Manages 1P/2P Split-Screen SubViewports, Title preview, Garage showroom,
## Countdown, Jolt 3D Race loop, Collectible Blobs, Math Feature triggers,
## Photo Mode, Podium & Stickers, and --capture-qa automated visual QA.

const CLASSIC_RACER_IDS: Array[int] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

var _split_hbox: HBoxContainer
var _vp1_container: SubViewportContainer
var _vp1: SubViewport
var _vp2_container: SubViewportContainer
var _vp2: SubViewport

var _world_root: Node3D
var _env_director: WorldEnvironmentDirector
var _track_gen: TrackGenerator
var _garage: GarageController
var _drama: DramaDirector
var _audio: AudioDirector
var _hud: HUD
var _racers_root: Node3D
var _blobs_root: Node3D
var _cam1: Camera3D
var _cam2: Camera3D
var _pcam_host: PhantomCameraHost
var _pcam_title: PhantomCamera3D
var _pcam_garage: PhantomCamera3D
var _pcam_chase_p1: PhantomCamera3D
var _pcam_drama: PhantomCamera3D
var _pcam_podium: PhantomCamera3D
var _pcam_photo: PhantomCamera3D
var _pcam_chase_noise: PhantomCameraNoise3D
var _cam_trauma: float = 0.0
var _passby_cooldowns: Dictionary = {}
var _p1_trail: KartTrailRibbon = null
var _p2_trail: KartTrailRibbon = null

var _screen: String = "title"
var _mode: String = "rally-math"
var _selected_racer: int = 4
var _paused: bool = false
var _photo_mode: bool = false
var _photo_fov: float = 54.0
var _photo_yaw: float = 0.55
var _photo_pitch: float = 0.22

var _player1: JoltVehicleController = null
var _player2: JoltVehicleController = null
var _all_vehicles: Array[JoltVehicleController] = []
var _title_karts: Array[NumberblockKart] = []
var _blobs: Array[Dictionary] = [] # {node, s, lane_x, collected}

var _countdown_timer: float = 0.0
var _countdown_stage: int = -1
var _race_time: float = 0.0
var _stars_earned: int = 0
var _blobs_collected: int = 0
var _equations_solved: int = 0
var _count_progress: int = 0
var _highest_count: int = 1
var _starting_number: int = 4
var _commentary: String = "Ready, steady, pedal!"
var _used_ramp: bool = false
var _combined_friend: bool = false
var _rebuilt_count: int = 0
var _perfect_arches: int = 0
var _active_pit_gate_id: String = ""
var _active_pit_target: int = 10
var _prev_p_pressed: bool = false
var _prev_esc_pressed: bool = false
var _title_cam_time: float = 0.0
var _last_title_course: String = ""
var _cam1_look_smooth: Vector3 = Vector3.ZERO
var _cam2_look_smooth: Vector3 = Vector3.ZERO
var _cam1_look_init: bool = false
var _cam2_look_init: bool = false
var _post_drama_blend: float = 0.0

# Live FPS & Stutter telemetry (rolling 120-frame window)
var _perf_last_usec: int = 0
var _perf_frame_ms: Array[float] = []
var _perf_phys_ms: Array[float] = []
var _perf_ui_accum: float = 0.0
var _bench_capture_active: bool = false
var _bench_frame_ms: Array[float] = []
var _bench_phys_ms: Array[float] = []
var _bench_max_y_snap: float = 0.0
var _bench_prev_rel_y: float = 0.0
var _bench_has_prev_y: bool = false

# Universal Gamepad & Google Stadia Controller state
var _joy_prev_a: bool = false
var _joy_prev_b: bool = false
var _joy_prev_x: bool = false
var _joy_prev_y: bool = false
var _joy_prev_l1: bool = false
var _joy_prev_r1: bool = false
var _joy_prev_start: bool = false
var _joy_prev_back: bool = false
var _joy_nav_dir_prev: String = ""
var _joy_nav_repeat_t: float = 0.0
var _joy_last_action_label: String = "Ready"
var _joy_last_steer: float = 0.0
var _raw_joy_axes: Dictionary = {} # dev_id -> {axis_idx: float}
var _raw_joy_buttons: Dictionary = {} # dev_id -> {btn_idx: bool}
var _pit_focus_idx: int = 0


func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	process_mode = Node.PROCESS_MODE_ALWAYS
	_perf_last_usec = Time.get_ticks_usec()
	_register_stadia_controller_mappings()
	if not Input.joy_connection_changed.is_connected(_on_joy_connection_changed):
		Input.joy_connection_changed.connect(_on_joy_connection_changed)
	for dev_id in Input.get_connected_joypads():
		_ensure_stadia_mapping_for_device(dev_id)
	# Pre-warm all GLB karts, rounded block meshes, and dice textures once during boot
	# so mid-race transformations & collisions have ZERO disk I/O or CPU texture hitches!
	NumberblockKart.prewarm_assets()
	NumberblockBuilder.prewarm_caches()
	_build_scene_hierarchy()
	_connect_hud_signals()
	_enter_title()
	_drama.prewarm_fx()

	var bench_mode: bool = _has_cli_flag("--bench-perf")
	var qa_dir: String = _get_qa_arg()
	if bench_mode:
		call_deferred("_run_perf_benchmark", qa_dir)
	elif not qa_dir.is_empty():
		call_deferred("_run_qa_capture", qa_dir)


func _exit_tree() -> void:
	if Input.joy_connection_changed.is_connected(_on_joy_connection_changed):
		Input.joy_connection_changed.disconnect(_on_joy_connection_changed)
	NumberblockKart.clear_caches()
	NumberblockBuilder.clear_caches()


func _build_scene_hierarchy() -> void:
	_split_hbox = HBoxContainer.new()
	_split_hbox.name = "SplitViewportBox"
	_split_hbox.set_anchors_preset(Control.PRESET_FULL_RECT)
	_split_hbox.add_theme_constant_override("separation", 4)
	add_child(_split_hbox)

	_vp1_container = SubViewportContainer.new()
	_vp1_container.name = "VP1Container"
	_vp1_container.stretch = true
	_vp1_container.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_vp1_container.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_split_hbox.add_child(_vp1_container)

	_vp1 = SubViewport.new()
	_vp1.name = "VP1"
	_vp1.audio_listener_enable_3d = true
	_vp1.handle_input_locally = false
	_vp1.msaa_3d = Viewport.MSAA_4X
	_vp1_container.add_child(_vp1)

	_world_root = Node3D.new()
	_world_root.name = "WorldRoot"
	_vp1.add_child(_world_root)

	_env_director = WorldEnvironmentDirector.new()
	_env_director.name = "WorldEnvironmentDirector"
	_world_root.add_child(_env_director)

	_track_gen = TrackGenerator.new()
	_track_gen.name = "TrackGenerator"
	_world_root.add_child(_track_gen)

	_racers_root = Node3D.new()
	_racers_root.name = "RacersRoot"
	_world_root.add_child(_racers_root)

	_blobs_root = Node3D.new()
	_blobs_root.name = "BlobsRoot"
	_world_root.add_child(_blobs_root)

	_cam1 = Camera3D.new()
	_cam1.name = "Camera1"
	_cam1.fov = 56.0
	_cam1.far = 900.0
	_cam1.current = true
	_world_root.add_child(_cam1)

	_pcam_host = PhantomCameraHost.new()
	_pcam_host.name = "PhantomCameraHost"
	_pcam_host.process_mode = Node.PROCESS_MODE_ALWAYS
	_cam1.add_child(_pcam_host)

	_pcam_title = _create_pcam("PCamTitle", 0.65, PhantomCameraTween.TransitionType.CUBIC, PhantomCameraTween.EaseType.EASE_IN_OUT)
	_pcam_title.tween_on_load = false
	_pcam_garage = _create_pcam("PCamGarage", 0.55, PhantomCameraTween.TransitionType.CUBIC, PhantomCameraTween.EaseType.EASE_OUT)
	_pcam_chase_p1 = _create_pcam("PCamChaseP1", 0.45, PhantomCameraTween.TransitionType.CUBIC, PhantomCameraTween.EaseType.EASE_OUT)
	_pcam_drama = _create_pcam("PCamDrama", 0.28, PhantomCameraTween.TransitionType.QUINT, PhantomCameraTween.EaseType.EASE_OUT, true)
	_pcam_podium = _create_pcam("PCamPodium", 0.75, PhantomCameraTween.TransitionType.CUBIC, PhantomCameraTween.EaseType.EASE_IN_OUT)
	_pcam_photo = _create_pcam("PCamPhoto", 0.22, PhantomCameraTween.TransitionType.CUBIC, PhantomCameraTween.EaseType.EASE_OUT, true)

	_pcam_chase_noise = PhantomCameraNoise3D.new()
	_pcam_chase_noise.amplitude = 4.2
	_pcam_chase_noise.frequency = 0.42
	_pcam_chase_noise.rotational_noise = true
	_pcam_chase_noise.positional_noise = false
	_pcam_chase_noise.rotational_multiplier_x = 0.45
	_pcam_chase_noise.rotational_multiplier_y = 0.28
	_pcam_chase_noise.rotational_multiplier_z = 0.62
	_pcam_chase_p1.set_noise(_pcam_chase_noise)
	_pcam_chase_noise.set_trauma(0.0)

	_p1_trail = KartTrailRibbon.new()
	_p1_trail.name = "P1TrailRibbon"
	_world_root.add_child(_p1_trail)

	_p2_trail = KartTrailRibbon.new()
	_p2_trail.name = "P2TrailRibbon"
	_world_root.add_child(_p2_trail)

	# 2P Split-Screen right viewport (disabled in 1P mode so it costs ZERO GPU time!)
	_vp2_container = SubViewportContainer.new()
	_vp2_container.name = "VP2Container"
	_vp2_container.stretch = true
	_vp2_container.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_vp2_container.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_vp2_container.visible = false
	_split_hbox.add_child(_vp2_container)

	_vp2 = SubViewport.new()
	_vp2.name = "VP2"
	_vp2.world_3d = _vp1.find_world_3d()
	_vp2.msaa_3d = Viewport.MSAA_2X
	_vp2.render_target_update_mode = SubViewport.UPDATE_DISABLED
	_vp2_container.add_child(_vp2)

	_cam2 = Camera3D.new()
	_cam2.name = "Camera2"
	_cam2.fov = 58.0
	_cam2.far = 750.0
	_cam2.current = false
	_vp2.add_child(_cam2)

	_audio = AudioDirector.new()
	_audio.name = "AudioDirector"
	add_child(_audio)
	_audio.attach_3d_audio_parent(_world_root)

	_garage = GarageController.new()
	_garage.name = "GarageController"
	_world_root.add_child(_garage)
	_garage.setup(_audio, _selected_racer)

	_drama = DramaDirector.new()
	_drama.name = "DramaDirector"
	add_child(_drama)
	_drama.setup(_world_root, _cam1, _env_director, _audio, _pcam_drama)
	_drama.drama_started.connect(_on_drama_started)
	_drama.drama_transformed.connect(_on_drama_transformed)
	_drama.drama_finished.connect(_on_drama_finished)

	_hud = HUD.new()
	_hud.name = "HUD"
	add_child(_hud)


func _create_pcam(
	p_name: String,
	dur: float,
	trans: int,
	ease_t: int,
	always_proc: bool = false
) -> PhantomCamera3D:
	var pcam := PhantomCamera3D.new()
	pcam.name = p_name
	if pcam.priority != 0:
		pcam.priority = 0
	if always_proc:
		pcam.process_mode = Node.PROCESS_MODE_ALWAYS
	var res := Camera3DResource.new()
	res.fov = 56.0
	res.near = 0.08
	res.far = 900.0
	pcam.set_camera_3d_resource(res)
	var tw := PhantomCameraTween.new()
	tw.duration = dur
	tw.transition = trans as PhantomCameraTween.TransitionType
	tw.ease = ease_t as PhantomCameraTween.EaseType
	pcam.tween_resource = tw
	_world_root.add_child(pcam)
	return pcam


func _set_active_pcam(target: PhantomCamera3D, active_prio: int = 20) -> void:
	for p in [_pcam_title, _pcam_garage, _pcam_chase_p1, _pcam_podium, _pcam_photo]:
		if is_instance_valid(p) and p != target and p.priority != 0:
			p.priority = 0
	if is_instance_valid(target) and target.priority != active_prio:
		target.priority = active_prio


func _connect_hud_signals() -> void:
	_hud.play_pressed.connect(_start_race)
	_hud.garage_pressed.connect(_enter_garage)
	_hud.garage_racer_selected.connect(func(rid: int) -> void:
		_selected_racer = rid
		var spec: Dictionary = _garage.select_racer(rid, true)
		_hud.update_garage_info(rid, spec)
		_hud.set_garage_tour_status("")
	)
	_hud.garage_count_blocks_pressed.connect(func() -> void: _garage.start_count_blocks_tour())
	_hud.garage_count_wheels_pressed.connect(func() -> void: _garage.start_count_wheels_tour())
	_hud.garage_array_shift_pressed.connect(func() -> void:
		var info: Dictionary = _garage.cycle_array_shape()
		var spec_arr: Dictionary = _gd().get_spec(_selected_racer) if _gd() != null else {}
		_hud.update_garage_info(_selected_racer, spec_arr, str(info.get("label", "")))
	)
	_hud.garage_back_pressed.connect(_enter_title)
	_hud.garage_dragged.connect(func(dx: float, dy: float) -> void: _garage.orbit_drag(dx, dy))
	_hud.settings_changed.connect(_apply_environment_settings)
	_hud.test_sound_pressed.connect(func() -> void:
		if is_instance_valid(_audio):
			_audio.play_test_sound()
	)
	if is_instance_valid(_audio):
		_hud.set_voice_clip_status(_audio.get_loaded_voice_count())
	_hud.active_power_clicked.connect(func() -> void:
		if is_instance_valid(_player1) and _player1.power_charge >= 1.0:
			_player1._activate_on_demand_power()
	)
	_hud.photo_mode_toggled.connect(_set_photo_mode)
	_hud.photo_params_changed.connect(func(fov: float, bokeh: float) -> void:
		_photo_fov = fov
		if is_instance_valid(_pcam_photo):
			_pcam_photo.set_fov(fov)
		else:
			_cam1.fov = fov
		_env_director.set_dof_drama(bokeh > 0.01, 6.0, bokeh)
	)
	_hud.photo_capture_pressed.connect(_save_photo_png)
	_hud.pause_toggled.connect(_set_paused)
	_hud.quit_to_title_pressed.connect(_enter_title)
	_hud.race_again_pressed.connect(_start_race)
	_hud.pitstop_answered.connect(_on_pitstop_answered)

	_garage.count_step.connect(func(cur: int, tot: int, kind: String) -> void:
		if kind.ends_with("_done"):
			_hud.set_garage_tour_status("All %d counted! ★" % tot)
		else:
			var w: String = "blocks" if kind == "blocks" else "wheels"
			_hud.set_garage_tour_status("%d / %d %s!" % [cur, tot, w])
	)


func _apply_viewport_quality(quality: String, split: bool) -> void:
	if quality == "balanced" or split:
		_vp1.msaa_3d = Viewport.MSAA_2X
		_vp1.scaling_3d_mode = Viewport.SCALING_3D_MODE_FSR
		_vp1.scaling_3d_scale = 0.85
	elif quality == "high":
		_vp1.msaa_3d = Viewport.MSAA_2X
		_vp1.scaling_3d_mode = Viewport.SCALING_3D_MODE_BILINEAR
		_vp1.scaling_3d_scale = 1.0
	else:
		# Ultra (default): 100% native Retina resolution + 4X MSAA (zero bilinear blur!)
		_vp1.msaa_3d = Viewport.MSAA_4X
		_vp1.scaling_3d_mode = Viewport.SCALING_3D_MODE_BILINEAR
		_vp1.scaling_3d_scale = 1.0
	_vp2.render_target_update_mode = SubViewport.UPDATE_ALWAYS if split else SubViewport.UPDATE_DISABLED


func _apply_environment_settings() -> void:
	var s: Dictionary = _gd_settings()
	var atmo: String = str(s.get("atmosphere_theme", "morning"))
	var course: String = str(s.get("course_layout", "grand-prix"))
	var weather: String = str(s.get("weather", "clear"))
	var quality: String = str(s.get("quality_tier", "ultra"))
	var split: bool = bool(s.get("split_screen", false)) and _screen in ["countdown", "playing"]
	_apply_viewport_quality(quality, split)
	_env_director.setup(atmo, course, weather, quality, split)

	# If on title screen and course layout changed, rebuild the live 3D title track & showcase grid!
	if _screen == "title" and course != _last_title_course:
		_rebuild_title_showcase(s)
		return

	_track_gen.set_weather(weather)
	var night_on: bool = atmo in ["sunset", "starlight"]
	for v in _all_vehicles:
		if is_instance_valid(v):
			v.set_night_lights(night_on)
	for tk in _title_karts:
		if is_instance_valid(tk):
			tk.set_night_lights(night_on)


func _clear_race_entities() -> void:
	_drama.abort()
	_cam_trauma = 0.0
	_passby_cooldowns.clear()
	if is_instance_valid(_pcam_chase_noise):
		_pcam_chase_noise.set_trauma(0.0)
	if is_instance_valid(_p1_trail):
		_p1_trail.clear_trails()
	if is_instance_valid(_p2_trail):
		_p2_trail.clear_trails()
	for v in _all_vehicles:
		if is_instance_valid(v):
			v.queue_free()
	_all_vehicles.clear()
	_player1 = null
	_player2 = null
	for tk in _title_karts:
		if is_instance_valid(tk):
			tk.queue_free()
	_title_karts.clear()
	for b in _blobs:
		var bn: Node3D = b.get("node") as Node3D
		if is_instance_valid(bn):
			bn.queue_free()
	_blobs.clear()


func _enter_title() -> void:
	_set_paused(false)
	_set_photo_mode(false)
	_clear_race_entities()
	_screen = "title"
	_vp2_container.visible = false
	_vp2.render_target_update_mode = SubViewport.UPDATE_DISABLED
	_cam2.current = false
	_garage.set_active_preview(false)
	_audio.set_music_mode("menu")
	_audio.update_engine(0.0, false, false, 0.0, false)

	var s: Dictionary = _gd_settings()
	var quality: String = str(s.get("quality_tier", "ultra"))
	_apply_viewport_quality(quality, false)
	_env_director.setup(str(s.get("atmosphere_theme", "morning")), str(s.get("course_layout", "grand-prix")), str(s.get("weather", "clear")), quality, false)
	_rebuild_title_showcase(s)

	if is_instance_valid(_pcam_title):
		var grid_mid: Vector3 = _track_gen.get_world_position(33.0, 0.0, 0.0)
		var eye: Vector3 = grid_mid + Vector3(sin(_title_cam_time * 0.28) * 1.4, 9.4 + sin(_title_cam_time * 0.45) * 0.14, -31.5 + cos(_title_cam_time * 0.28) * 0.6)
		_pcam_title.global_transform = Transform3D(Basis.looking_at((grid_mid + Vector3(0.0, 0.85, 8.0)) - eye, Vector3.UP), eye)
		_pcam_title.set_fov(50.0)
	_set_active_pcam(_pcam_title)

	_hud.selected_racer = _selected_racer
	_hud.show_screen("title")


func _rebuild_title_showcase(s: Dictionary) -> void:
	for tk in _title_karts:
		if is_instance_valid(tk):
			tk.queue_free()
	_title_karts.clear()

	_last_title_course = str(s.get("course_layout", "grand-prix"))
	_track_gen.build_track("rally-math", 10, 950.0, s)

	# Spawn full 10-kart F1 staggered starting grid showcase (matches Web title screen!)
	var showcase_ids: Array[int] = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]
	var night_on: bool = str(s.get("atmosphere_theme", "morning")) in ["sunset", "starlight"]
	for idx in range(showcase_ids.size()):
		var slot: Dictionary = _track_gen.get_f1_grid_slot(idx)
		var tk := NumberblockKart.new(showcase_ids[idx])
		_racers_root.add_child(tk)
		tk.set_night_lights(night_on)
		var smp: Dictionary = _track_gen.sample_at(float(slot.s))
		tk.position = (slot.position as Vector3) + (smp.up as Vector3) * 0.06
		tk.basis = Basis(-(smp.right as Vector3), smp.up as Vector3, smp.tangent as Vector3).orthonormalized()
		_title_karts.append(tk)


func _enter_garage() -> void:
	_set_paused(false)
	_clear_race_entities()
	_screen = "garage"
	_vp2_container.visible = false
	_garage.set_active_preview(true)
	_garage.select_racer(_selected_racer, true)
	if is_instance_valid(_pcam_garage):
		_pcam_garage.global_transform = _garage.get_camera_transform()
		_pcam_garage.set_fov(52.0)
	_set_active_pcam(_pcam_garage)
	var g_spec: Dictionary = _gd().get_spec(_selected_racer) if _gd() != null else {}
	_hud.update_garage_info(_selected_racer, g_spec)
	_hud.set_garage_tour_status("")
	_hud.show_screen("garage")
	_audio.set_music_mode("menu")
	_audio.update_engine(0.0, false, false, 0.0, false)


func _start_race() -> void:
	_set_paused(false)
	_set_photo_mode(false)
	_clear_race_entities()

	_mode = _hud.selected_mode
	var s: Dictionary = _gd_settings()
	var split: bool = bool(s.get("split_screen", false))
	var length_m: float = float(_gd().get_track_length(str(s.get("race_length", "medium")))) if _gd() != null else 1550.0
	var target_max: int = int(s.get("max_count_target", 10))
	if _mode == "count-cruise":
		_selected_racer = 1
	_starting_number = _selected_racer

	var quality: String = str(s.get("quality_tier", "ultra"))
	_apply_viewport_quality(quality, split)
	_env_director.setup(
		str(s.get("atmosphere_theme", "morning")),
		str(s.get("course_layout", "grand-prix")),
		str(s.get("weather", "clear")),
		quality,
		split
	)
	_track_gen.build_track(_mode, target_max, length_m, s)
	_garage.set_active_preview(false)

	# 2P Split-Screen viewport visibility & update mode
	_vp2_container.visible = split
	_vp2.render_target_update_mode = SubViewport.UPDATE_ALWAYS if split else SubViewport.UPDATE_DISABLED
	_cam2.current = split
	_cam1_look_init = false
	_cam2_look_init = false
	_post_drama_blend = 0.0

	# Build F1 Grid: 10 competitors (and optional roaming 1s helpers)
	var night_on: bool = str(s.get("atmosphere_theme", "morning")) in ["sunset", "starlight"]
	var racer_ids: Array[int] = CLASSIC_RACER_IDS.duplicate()
	if not racer_ids.has(_selected_racer):
		racer_ids[9] = _selected_racer

	# Put P1 in slot 9 (back row so kids enjoy overtaking everyone!) or slot 8 if 2P
	var p1_slot_idx: int = 8 if split else 9
	var ai_pool: Array[int] = []
	for id_val in racer_ids:
		if id_val != _selected_racer:
			ai_pool.append(id_val)

	var p2_id: int = 2 if _selected_racer != 2 else 4
	if split:
		ai_pool.erase(p2_id)

	var ai_idx: int = 0
	for slot_idx in range(10):
		var slot: Dictionary = _track_gen.get_f1_grid_slot(slot_idx)
		var veh := JoltVehicleController.new()
		_racers_root.add_child(veh)
		if slot_idx == p1_slot_idx:
			veh.setup_racer(_selected_racer, true, 0, _track_gen, false)
			_player1 = veh
		elif split and slot_idx == 9:
			veh.setup_racer(p2_id, true, 1, _track_gen, false)
			_player2 = veh
		else:
			var aid: int = ai_pool[ai_idx % ai_pool.size()]
			ai_idx += 1
			veh.setup_racer(aid, false, 0, _track_gen, false)
		veh.set_night_lights(night_on)
		veh.lock_to_grid(float(slot.s), float(slot.lane_x), _track_gen)
		veh.active_power_triggered.connect(_on_vehicle_active_power)
		veh.drift_boost_triggered.connect(_on_vehicle_drift_boost)
		_all_vehicles.append(veh)

	# Pre-populate player kart visual pool (1..10 + key upper numbers) at race load
	# so mid-race +N / -N transformations swap in <0.05ms with ZERO stutter!
	var pool_ids: Array[int] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
	if target_max > 10:
		pool_ids.append_array([11, 12, 14, 15, 16, 18, 20])
	if is_instance_valid(_player1):
		_player1.prewarm_kart_pool(pool_ids)
	if is_instance_valid(_player2):
		_player2.prewarm_kart_pool(pool_ids)

	# Friendly Roaming Ones helpers (only in Rally Math / Count Cruise if configured)
	var roam_cnt: int = int(s.get("roaming_ones_count", 3))
	if _mode in ["rally-math", "count-cruise"] and roam_cnt > 0:
		for r_i in range(mini(8, roam_cnt)):
			var rs: float = lerpf(130.0, length_m * 0.85, float(r_i + 1) / float(roam_cnt + 1))
			var rl: float = randf_range(-_track_gen.road_half_width * 0.45, _track_gen.road_half_width * 0.45)
			var helper := JoltVehicleController.new()
			_racers_root.add_child(helper)
			helper.setup_racer(1, false, 0, _track_gen, true)
			helper.set_night_lights(night_on)
			helper.lock_to_grid(rs, rl, _track_gen)
			_all_vehicles.append(helper)

	_spawn_collectible_blobs(length_m)

	# Reset stats
	_race_time = 0.0
	_stars_earned = 0
	_blobs_collected = 0
	_equations_solved = 0
	_count_progress = 0
	_highest_count = _selected_racer
	_used_ramp = false
	_combined_friend = false
	_rebuilt_count = 0
	_perfect_arches = 0
	_commentary = "Ready on the starting grid!"

	_hud.set_minimap_track(_track_gen.get_minimap_points(90))
	_screen = "countdown"
	_countdown_timer = 0.0
	_countdown_stage = -1
	_cam_trauma = 0.0
	if is_instance_valid(_pcam_chase_noise):
		_pcam_chase_noise.set_trauma(0.0)
	_set_active_pcam(_pcam_chase_p1)
	if is_instance_valid(_player1):
		_follow_kart_cam(_cam1, _player1, 0.0, 0)
	_hud.show_screen("countdown")
	_audio.set_music_mode("race")
	_audio.play_catchphrase(_selected_racer)


func _spawn_collectible_blobs(length_m: float) -> void:
	var blob_mesh := SphereMesh.new()
	blob_mesh.radius = 0.42
	blob_mesh.height = 0.76
	var colors: Array[Color] = [
		Color("#FF5252"), Color("#FF9800"), Color("#FFEB3B"),
		Color("#4CAF50"), Color("#29B6F6"), Color("#AB47BC"),
	]
	var total_blobs: int = 44
	for i in range(total_blobs):
		var frac: float = lerpf(0.06, 0.94, float(i) / float(total_blobs - 1))
		var bs: float = length_m * frac
		var lane_norm: float = sin(float(i) * 0.95) * 0.52
		var lane_m: float = lane_norm * (_track_gen.road_half_width - 1.8)
		var pos: Vector3 = _track_gen.get_world_position(bs, lane_norm, 0.55)

		var col: Color = colors[i % colors.size()]
		var mat := StandardMaterial3D.new()
		mat.albedo_color = col
		mat.emission_enabled = true
		mat.emission = col
		mat.emission_energy_multiplier = 0.85
		mat.roughness = 0.16
		mat.clearcoat_enabled = true
		mat.clearcoat = 0.9

		var mi := MeshInstance3D.new()
		mi.mesh = blob_mesh
		mi.material_override = mat
		mi.position = pos
		_blobs_root.add_child(mi)
		_blobs.append({"node": mi, "s": bs, "lane_m": lane_m, "collected": false})


func _process(dt: float) -> void:
	var now_usec: int = Time.get_ticks_usec()
	if _perf_last_usec > 0:
		var frame_ms: float = float(now_usec - _perf_last_usec) / 1000.0
		if frame_ms > 0.0 and frame_ms < 5000.0:
			_perf_frame_ms.append(frame_ms)
			if _perf_frame_ms.size() > 120:
				_perf_frame_ms.pop_front()
		if _bench_capture_active and frame_ms > 0.0 and frame_ms < 60000.0:
			_bench_frame_ms.append(frame_ms)
	_perf_last_usec = now_usec

	_perf_ui_accum += dt
	if _perf_ui_accum >= 0.25:
		_perf_ui_accum = 0.0
		if bool(_gd_settings().get("show_fps_overlay", false)) and _perf_frame_ms.size() >= 8:
			var st: Dictionary = _compute_perf_stats(_perf_frame_ms, _perf_phys_ms)
			_hud.update_perf_overlay(
				float(st.get("avg_fps", 60.0)),
				float(st.get("avg_ms", 16.6)),
				float(st.get("p1_low_fps", 60.0)),
				float(st.get("max_ms", 16.6)),
				int(st.get("stutters_gt_33ms", 0)),
				str(_gd_settings().get("quality_tier", "ultra"))
			)

	var p_down: bool = Input.is_key_pressed(KEY_P)
	if p_down and not _prev_p_pressed and _screen in ["playing", "photo"]:
		_set_photo_mode(not _photo_mode)
	_prev_p_pressed = p_down

	var esc_down: bool = Input.is_key_pressed(KEY_ESCAPE)
	if esc_down and not _prev_esc_pressed and _screen in ["playing", "photo"]:
		if _photo_mode:
			_set_photo_mode(false)
		else:
			_set_paused(not _paused)
	_prev_esc_pressed = esc_down

	_poll_controller_navigation(dt)

	if _screen == "title":
		_title_cam_time += dt
		var grid_mid: Vector3 = _track_gen.get_world_position(33.0, 0.0, 0.0)
		var eye: Vector3 = grid_mid + Vector3(sin(_title_cam_time * 0.28) * 1.4, 9.4 + sin(_title_cam_time * 0.45) * 0.14, -31.5 + cos(_title_cam_time * 0.28) * 0.6)
		var look_t: Vector3 = grid_mid + Vector3(0.0, 0.85, 8.0)
		if is_instance_valid(_pcam_title):
			_pcam_title.global_transform = Transform3D(Basis.looking_at(look_t - eye, Vector3.UP), eye)
			_pcam_title.set_fov(50.0)
		else:
			_cam1.fov = 50.0
			_cam1.look_at_from_position(eye, look_t, Vector3.UP)
		for i in range(_title_karts.size()):
			if is_instance_valid(_title_karts[i]):
				_title_karts[i].update_visuals(dt, 0.0, 0.0, {}, false, "celebrate" if i == 6 else "idle")
		_env_director.update_follow_light(grid_mid, dt)
	elif _screen == "garage":
		_garage.update_garage(dt)
		if is_instance_valid(_pcam_garage):
			_pcam_garage.global_transform = _garage.get_camera_transform()
		else:
			_cam1.global_transform = _garage.get_camera_transform()
		_env_director.update_follow_light(GarageController.GARAGE_ORIGIN, dt)
	elif _screen == "countdown":
		_update_countdown(dt)
		_update_follow_cameras(dt)
		if is_instance_valid(_player1):
			_env_director.update_follow_light(_player1.global_position, dt)
	elif _screen == "playing":
		if not _paused:
			_race_time += dt
			_update_race_gameplay(dt)
			_update_kart_trails(dt)
		_update_follow_cameras(dt)
		if is_instance_valid(_player1):
			_env_director.update_follow_light(_player1.global_position, dt)
	elif _screen == "photo":
		_update_photo_camera(dt)
	elif _screen == "podium":
		_title_cam_time += dt
		if is_instance_valid(_player1):
			var ppos: Vector3 = _player1.global_position
			var eye: Vector3 = ppos + Vector3(sin(_title_cam_time * 0.8) * 5.4, 2.5, cos(_title_cam_time * 0.8) * 5.4)
			var look_p: Vector3 = ppos + Vector3(0.0, 1.1, 0.0)
			if is_instance_valid(_pcam_podium):
				_pcam_podium.global_transform = Transform3D(Basis.looking_at(look_p - eye, Vector3.UP), eye)
			else:
				_cam1.look_at_from_position(eye, look_p, Vector3.UP)
			_player1.kart_visual.update_visuals(dt, 0.0, 0.0, {}, false, "celebrate")


func _physics_process(dt: float) -> void:
	if _paused or _photo_mode:
		return
	if _screen in ["countdown", "playing"]:
		var p_start: int = Time.get_ticks_usec()
		var p1_in: Dictionary = _read_player_input(0) if _screen == "playing" else {}
		var p2_in: Dictionary = _read_player_input(1) if (_screen == "playing" and _player2 != null) else {}
		for v in _all_vehicles:
			if not is_instance_valid(v):
				continue
			var cmd: Dictionary = p1_in if v == _player1 else (p2_in if v == _player2 else {})
			v.step_physics(dt, cmd, _track_gen, _all_vehicles, _player1)
		var p_ms: float = float(Time.get_ticks_usec() - p_start) / 1000.0
		_perf_phys_ms.append(p_ms)
		if _perf_phys_ms.size() > 120:
			_perf_phys_ms.pop_front()
		if _bench_capture_active:
			_bench_phys_ms.append(p_ms)
			if is_instance_valid(_player1) and _screen == "playing":
				var smp: Dictionary = _track_gen.sample_at(_player1.track_s)
				var surf_y: float = ((smp["position"] as Vector3) + (smp["right"] as Vector3) * _player1.track_lane).y
				var rel_y: float = _player1.global_position.y - surf_y
				if _bench_has_prev_y:
					_bench_max_y_snap = maxf(_bench_max_y_snap, absf(rel_y - _bench_prev_rel_y))
				_bench_prev_rel_y = rel_y
				_bench_has_prev_y = true


func _update_countdown(dt: float) -> void:
	_countdown_timer += dt
	var stage: int = int(floor(_countdown_timer / 0.78))
	if stage != _countdown_stage:
		_countdown_stage = stage
		match stage:
			0:
				_track_gen.set_gantry_light("red")
				_hud.show_countdown("3", Color("#FF5252"))
				_audio.play_sfx("countdown_tick")
				_audio.play_voice("countdown_ready", false)
			1:
				_track_gen.set_gantry_light("amber")
				_hud.show_countdown("2", Color("#FFAB40"))
				_audio.play_sfx("countdown_tick")
			2:
				_track_gen.set_gantry_light("amber")
				_hud.show_countdown("1", Color("#FFD54F"))
				_audio.play_sfx("countdown_tick")
			3:
				_track_gen.set_gantry_light("green")
				_hud.show_countdown("GO!", Color("#4ADE80"))
				_audio.play_sfx("countdown_go")
				_audio.play_voice("countdown_go", false)
				for v in _all_vehicles:
					if is_instance_valid(v):
						v.release_from_grid()
				_screen = "playing"
				_hud.show_screen("playing")
				_hud.show_countdown("GO!", Color("#4ADE80"))
				var t := get_tree().create_timer(0.65)
				t.timeout.connect(func() -> void:
					if is_instance_valid(_hud):
						_hud.show_countdown("")
				)


func _update_race_gameplay(dt: float) -> void:
	# Animate & collect Numberblobs (with Magnetism slider!)
	var mag_strength: float = float(_gd_settings().get("number_magnet_strength", 70)) / 100.0
	var mag_radius: float = 2.4 + mag_strength * 5.2
	var spin_ang: float = Time.get_ticks_msec() * 0.003

	for b in _blobs:
		if bool(b.collected):
			continue
		var bn: Node3D = b.node as Node3D
		if not is_instance_valid(bn):
			continue
		bn.rotation.y = spin_ang
		for p in [_player1, _player2]:
			if p == null or not is_instance_valid(p):
				continue
			var dist: float = bn.global_position.distance_to(p.global_position + Vector3(0, 0.7, 0))
			if dist < mag_radius and dist > 2.2 and mag_strength > 0.02:
				bn.global_position = bn.global_position.lerp(p.global_position + Vector3(0, 0.7, 0), clampf(dt * (2.5 + mag_strength * 5.5), 0.0, 1.0))
			if dist <= 2.25:
				b.collected = true
				bn.visible = false
				_blobs_collected += 1
				_stars_earned += 1
				p.power_charge = minf(1.0, p.power_charge + 0.14)
				p.trigger_boost(0.45, 5.5)
				_audio.play_sfx("blob")
				break

	# Check TrackGenerator features & cones for P1 and P2
	_check_features_for_player(_player1)
	if _player2 != null:
		_check_features_for_player(_player2)
	_check_cones_and_bumps()

	# Standings sort
	var contenders: Array[JoltVehicleController] = []
	for v in _all_vehicles:
		if is_instance_valid(v) and v.counts_in_standings:
			contenders.append(v)
	contenders.sort_custom(func(a: JoltVehicleController, b: JoltVehicleController) -> bool:
		return a.track_s > b.track_s
	)
	for idx in range(contenders.size()):
		contenders[idx].race_place = idx + 1

	# Engine audio + adaptive AudioStreamSynchronized intensity + 3D Doppler pass-bys
	if is_instance_valid(_player1):
		var p1_boost_on: bool = _player1.boost_timer > 0.0 or _player1.is_slipstreaming
		var track_prog: float = clampf(_player1.track_s / maxf(1.0, _track_gen.track_length - 44.0), 0.0, 1.0)
		_audio.update_engine(
			_player1.current_speed_mps,
			p1_boost_on,
			_player1.is_airborne,
			_player1.lateral_slip,
			true
		)
		if _audio.has_method("set_race_intensity"):
			_audio.set_race_intensity(p1_boost_on, track_prog > 0.75, _audio.is_voice_playing())

		var rivals_xz: Array[Vector2] = []
		var now_sec: float = float(Time.get_ticks_msec()) * 0.001
		for v in _all_vehicles:
			if is_instance_valid(v) and v != _player1 and v != _player2:
				rivals_xz.append(Vector2(v.global_position.x, v.global_position.z))
				var d_sq: float = v.global_position.distance_squared_to(_player1.global_position)
				var rel_s: float = absf(v.current_speed_mps - _player1.current_speed_mps)
				if d_sq < 56.0 and rel_s > 3.2:
					var vid: int = v.get_instance_id()
					var prev_t: float = float(_passby_cooldowns.get(vid, -10.0))
					if now_sec - prev_t > 2.2:
						_passby_cooldowns[vid] = now_sec
						if _audio.has_method("play_passby_whoosh"):
							_audio.play_passby_whoosh(v.global_position, clampf(rel_s / 10.0, 0.5, 1.4))
		var p2_xz := Vector2(_player2.global_position.x, _player2.global_position.z) if is_instance_valid(_player2) else Vector2.ZERO
		_hud.update_race_hud({
			"p1_id": _player1.racer_id,
			"p2_id": _player2.racer_id if is_instance_valid(_player2) else 2,
			"p2_place": _player2.race_place if is_instance_valid(_player2) else 2,
			"split_screen": _player2 != null,
			"blobs": _blobs_collected,
			"place": _player1.race_place,
			"total_racers": contenders.size(),
			"stars": _stars_earned,
			"commentary": _commentary,
			"progress": track_prog,
			"speed_kmh": _player1.current_speed_mps * 3.6,
			"boost_active": p1_boost_on,
			"dt": dt,
			"power_charge": _player1.power_charge,
			"drift_tier": _player1.drift_tier,
			"p1_xz": Vector2(_player1.global_position.x, _player1.global_position.z),
			"p2_xz": p2_xz,
			"rivals_xz": rivals_xz,
		})

		# Check Finish Line!
		if _player1.track_s >= _track_gen.track_length - 44.0 and not _player1.finished:
			_finish_race()


func _check_features_for_player(p: JoltVehicleController) -> void:
	if p == null or not is_instance_valid(p):
		return
	var split_flag: bool = (_player2 != null)
	var dramatic_ok: bool = bool(_gd_settings().get("dramatic_slow_mo", true))
	var half_w: float = _track_gen.road_half_width

	for feat in _track_gen.features:
		if bool(feat.get("triggered", false)):
			continue
		var fs: float = float(feat.get("z", 0.0))
		var ftype: String = str(feat.get("type", ""))
		var flane_norm: float = float(feat.get("laneX", 0.0))
		var flane_m: float = flane_norm * half_w
		if ftype == "ramp":
			if p.track_s < fs + 0.35 or p.track_s > fs + 3.2:
				continue
			if absf(p.track_lane - flane_m) > 2.65:
				continue
		else:
			if absf(p.track_s - fs) > 3.2:
				continue
			# Full-width gates vs lane-specific gates/obstacles
			var is_wide: bool = ftype in ["count-gate", "rebuild-gate", "double-dipper", "mud-puddle", "fork-choice"]
			if not is_wide and absf(p.track_lane - flane_m) > 2.8:
				continue

		var fid: String = str(feat.get("id", ""))
		var fval: int = int(feat.get("value", 1))

		match ftype:
			"count-gate":
				feat["triggered"] = true
				_count_progress = maxi(_count_progress, fval)
				_stars_earned += 2
				_audio.play_sfx("count")
				_audio.play_number(fval)
				var arch_beh: String = str(_gd_settings().get("count_arch_behavior", "keep"))
				if arch_beh == "step-up" or arch_beh == "transform":
					var prev_c: int = p.racer_id
					_highest_count = maxi(_highest_count, fval)
					if fval > prev_c and p == _player1:
						var diff_c: int = clampi(fval - prev_c, 1, 20)
						_drama.trigger_math_drama({
							"target_vehicle": p, "left": prev_c, "op": "+", "right": diff_c, "result": fval,
							"popped_id": diff_c, "is_subtraction": false, "dramatic": false, "quick": true,
							"split_screen": split_flag, "color": Color("#38BDF8"),
							"title": "%d + %d = %d!" % [prev_c, diff_c, fval],
							"subtitle": "Counted up to %d!" % fval,
						})
					else:
						p.set_racer_number(fval)
				_commentary = "Counted %d!" % fval
				p.trigger_boost(0.85, 6.5)

			"merge-gate":
				feat["triggered"] = true
				_track_gen.hide_feature(fid)
				var old_n: int = p.racer_id
				var new_n: int = clampi(old_n + fval, 1, 20)
				_equations_solved += 1
				_stars_earned += 3
				_highest_count = maxi(_highest_count, new_n)
				_combined_friend = true
				_commentary = "%d + %d = %d!" % [old_n, fval, new_n]
				_drama.trigger_math_drama({
					"target_vehicle": p, "left": old_n, "op": "+", "right": fval, "result": new_n,
					"popped_id": fval, "is_subtraction": false, "dramatic": dramatic_ok,
					"split_screen": split_flag, "color": Color("#4ADE80"),
					"title": "%d + %d = %d!" % [old_n, fval, new_n],
					"subtitle": "Numberblock Combine!",
				})

			"multiply-gate":
				feat["triggered"] = true
				_track_gen.hide_feature(fid)
				var old_m: int = p.racer_id
				var new_m: int = clampi(old_m * fval, 1, 20)
				_equations_solved += 1
				_stars_earned += 4
				_highest_count = maxi(_highest_count, new_m)
				_commentary = "%d × %d = %d!" % [old_m, fval, new_m]
				_drama.trigger_math_drama({
					"target_vehicle": p, "left": old_m, "op": "×", "right": fval, "result": new_m,
					"popped_id": maxi(1, new_m - old_m), "is_subtraction": false, "dramatic": dramatic_ok,
					"split_screen": split_flag, "color": Color("#C084FC"),
					"title": "%d × %d = %d!" % [old_m, fval, new_m],
					"subtitle": "Times Turbo!",
				})

			"divide-gate":
				feat["triggered"] = true
				_track_gen.hide_feature(fid)
				var old_d: int = p.racer_id
				var new_d: int = clampi(maxi(1, old_d / maxi(1, fval)), 1, 20)
				_equations_solved += 1
				_commentary = "%d ÷ %d = %d!" % [old_d, fval, new_d]
				_drama.trigger_math_drama({
					"target_vehicle": p, "left": old_d, "op": "÷", "right": fval, "result": new_d,
					"popped_id": maxi(1, old_d - new_d), "is_subtraction": true, "dramatic": dramatic_ok,
					"split_screen": split_flag, "color": Color("#22D3EE"),
					"title": "%d ÷ %d = %d!" % [old_d, fval, new_d],
					"subtitle": "Share Fairly!",
				})

			"rock":
				feat["triggered"] = true
				var samp: Dictionary = _track_gen.sample_at(fs)
				var road_y: float = (samp.position as Vector3).y
				if p.global_position.y > road_y + 0.65:
					_stars_earned += 2
					_commentary = "Super rock jump!"
					p.trigger_boost(0.8, 7.0)
				elif p.racer_id == 16 and bool(_gd_settings().get("racer_abilities", true)):
					_track_gen.hide_feature(fid)
					_stars_earned += 2
					_commentary = "Big Square Smash!"
					JoltVehicleController.spawn_jolt_debris(_world_root, p.global_position, p.linear_velocity, Color("#9E9E9E"), 5)
				elif p.try_consume_shield():
					_track_gen.hide_feature(fid)
					_commentary = "Rainbow Shield blocked the boulder!"
					JoltVehicleController.spawn_jolt_debris(_world_root, p.global_position, p.linear_velocity, Color("#AB47BC"), 4)
				else:
					_track_gen.hide_feature(fid)
					var old_r: int = p.racer_id
					var new_r: int = clampi(old_r - fval, 1, 20)
					_equations_solved += 1
					_commentary = "%d − %d = %d!" % [old_r, fval, new_r]
					JoltVehicleController.spawn_jolt_debris(_world_root, p.global_position, p.linear_velocity, Color("#78909C"), 5)
					if p == _player1:
						_cam_trauma = minf(0.85, _cam_trauma + 0.56)
						_rumble_controllers(0.45, 0.72, 0.22)
					_drama.trigger_math_drama({
						"target_vehicle": p, "left": old_r, "op": "-", "right": fval, "result": new_r,
						"popped_id": fval, "is_subtraction": true, "dramatic": dramatic_ok,
						"split_screen": split_flag, "color": Color("#FB7185"),
						"title": "%d − %d = %d!" % [old_r, fval, new_r],
						"subtitle": "Whoa! Wheel popped off!",
					})

			"ramp":
				feat["triggered"] = true
				_used_ramp = true
				_stars_earned += 2
				p.launch_off_ramp(11.6, _track_gen.sample_at(p.track_s))
				p.trigger_boost(1.4, 9.5)
				_audio.play_sfx("jump")
				_audio.play_voice("super_jump", false)
				if p == _player1:
					_cam_trauma = minf(0.85, _cam_trauma + 0.30)
					_rumble_controllers(0.55, 0.35, 0.18)
				_commentary = "Mega Ramp Launch!"

			"mud-puddle":
				feat["triggered"] = true
				p.trigger_mud(1.3)
				_audio.play_sfx("bump")
				_audio.play_voice("mud_splash", false)
				if p == _player1:
					_cam_trauma = minf(0.85, _cam_trauma + 0.34)
					_rumble_controllers(0.35, 0.45, 0.16)
				_commentary = "Splish splash mud puddle!"

			"double-dipper":
				feat["triggered"] = true
				_stars_earned += 2
				_audio.play_voice("double_dipper_warn", false)
				_commentary = "Hold on! Double-Dipper!"

			"array-morph":
				feat["triggered"] = true
				var cols: int = int(feat.get("arrayCols", 3))
				var rows: int = int(feat.get("arrayRows", 4))
				if p.kart_visual != null:
					p.kart_visual.set_array_layout(cols, rows)
					p.kart_visual.trigger_transform_pop()
				p.trigger_boost(1.5, 9.5)
				_stars_earned += 3
				_audio.play_sfx("ability")
				_commentary = "Super Array %d × %d!" % [cols, rows]

			"fork-choice":
				feat["triggered"] = true
				var chose_left: bool = p.track_lane < 0.0
				var lv: int = int(feat.get("forkLeftValue", 1))
				var rv: int = int(feat.get("forkRightValue", 1))
				var picked: int = lv if chose_left else rv
				var fkind: String = str(feat.get("forkKind", "bond"))
				if fkind == "subitize":
					var target_v: int = int(feat.get("forkTarget", picked))
					if picked == target_v:
						_stars_earned += 4
						p.trigger_boost(1.5, 9.5)
						_audio.play_sfx("success")
						_commentary = "Found %d! ★" % target_v
					else:
						_audio.play_sfx("bump")
				else:
					var op_s: String = str(feat.get("forkLeftOp" if chose_left else "forkRightOp", "+"))
					var old_fk: int = p.racer_id
					var res_fk: int = clampi(old_fk * picked if op_s == "×" else old_fk + picked, 1, 20)
					_equations_solved += 1
					_stars_earned += 3
					_highest_count = maxi(_highest_count, res_fk)
					_drama.trigger_math_drama({
						"target_vehicle": p, "left": old_fk, "op": op_s, "right": picked, "result": res_fk,
						"popped_id": picked, "is_subtraction": false, "dramatic": dramatic_ok,
						"split_screen": split_flag, "color": Color("#FBBF24"),
						"title": "%d %s %d = %d!" % [old_fk, op_s, picked, res_fk],
						"subtitle": str(feat.get("forkPrompt", "Choice Gate!")),
					})

			"rebuild-gate":
				feat["triggered"] = true
				if p.racer_id < 10 and p == _player1:
					_active_pit_gate_id = fid
					_active_pit_target = 10
					var missing: int = 10 - p.racer_id
					var wrong1: int = maxi(1, missing + 1)
					var wrong2: int = maxi(1, missing - 1) if missing > 1 else missing + 2
					var choices: Array = [missing, wrong1, wrong2]
					choices.shuffle()
					_set_paused(true)
					_pit_focus_idx = 0
					_hud.show_pitstop_quiz(
						"REBUILD TO 10!",
						"%d + ? = 10" % p.racer_id,
						missing,
						choices
					)
					if not Input.get_connected_joypads().is_empty():
						_hud.set_pitstop_focus(0)
				else:
					_perfect_arches += 1
					_stars_earned += 4
					p.trigger_boost(1.6, 10.0)
					_audio.play_sfx("success")
					_commentary = "Perfect Arch! All blocks intact!"


func _on_pitstop_answered(choice: int) -> void:
	if _player1 == null:
		return
	var old_n: int = _player1.racer_id
	var missing: int = _active_pit_target - old_n
	if choice == missing:
		_rebuilt_count += 1
		_equations_solved += 1
		_stars_earned += 4
		_audio.play_sfx("success")
		_set_paused(false)
		_hud.show_screen("playing")
		_commentary = "%d + %d = %d! Rebuilt!" % [old_n, missing, _active_pit_target]
		_drama.trigger_math_drama({
			"target_vehicle": _player1, "left": old_n, "op": "+", "right": missing, "result": _active_pit_target,
			"popped_id": missing, "is_subtraction": false,
			"dramatic": bool(_gd_settings().get("dramatic_slow_mo", true)),
			"split_screen": _player2 != null,
			"color": Color("#4ADE80"),
			"title": "%d + %d = %d!" % [old_n, missing, _active_pit_target],
			"subtitle": "Pit-Stop Blocks Flying On!",
			"boost_duration": 2.0,
		})
	else:
		_audio.play_sfx("error")
		_audio.play_voice("pitstop_try_again", true)


func _check_cones_and_bumps() -> void:
	# Knock down trackside cones with Jolt debris!
	for i in range(_track_gen.cones.size()):
		var cone: Dictionary = _track_gen.cones[i]
		if bool(cone.get("hit", false)):
			continue
		var cpos: Vector3 = cone.get("position", Vector3.ZERO) as Vector3
		for p in [_player1, _player2]:
			if p == null or not is_instance_valid(p):
				continue
			if p.global_position.distance_squared_to(cpos) < 3.4:
				_track_gen.hide_cone(i)
				_audio.play_sfx("bump")
				JoltVehicleController.spawn_jolt_debris(_world_root, cpos, p.linear_velocity, Color("#FF6D00"), 2)
				break

	# Co-op bump & friendly roaming-1 combine!
	if is_instance_valid(_player1):
		for v in _all_vehicles:
			if not is_instance_valid(v) or v == _player1:
				continue
			if _player1.bump_cooldown > 0.0 or v.bump_cooldown > 0.0:
				continue
			if _player1.global_position.distance_to(v.global_position) < 2.55:
				if v == _player2:
					_player1.bump_cooldown = 2.5
					_player2.bump_cooldown = 2.5
					_stars_earned += 3
					_player1.trigger_boost(1.8, 10.5)
					_player2.trigger_boost(1.8, 10.5)
					_audio.play_sfx("success")
					_commentary = "2P Co-Op Team Turbo!"
					_hud.show_drama_banner("%d + %d = CO-OP TURBO!" % [_player1.racer_id, _player2.racer_id], "Teamwork Boost!", Color("#38BDF8"))
				elif v.is_friendly_helper and _mode in ["rally-math", "count-cruise"]:
					v.bump_cooldown = 4.0
					_player1.bump_cooldown = 1.8
					v.visible = false
					v.teleport_to_track(v.track_s + 180.0, 0.0, _track_gen)
					v.visible = true
					var old_n: int = _player1.racer_id
					var new_n: int = clampi(old_n + 1, 1, 20)
					_combined_friend = true
					_equations_solved += 1
					_stars_earned += 3
					_highest_count = maxi(_highest_count, new_n)
					_drama.trigger_math_drama({
						"target_vehicle": _player1, "left": old_n, "op": "+", "right": 1, "result": new_n,
						"popped_id": 1, "is_subtraction": false,
						"dramatic": bool(_gd_settings().get("dramatic_slow_mo", true)),
						"split_screen": _player2 != null,
						"color": Color("#4ADE80"),
						"title": "%d + 1 = %d!" % [old_n, new_n],
						"subtitle": "Picked up a Friendly One!",
					})


func _finish_race() -> void:
	_player1.finished = true
	_player1.celebrate_timer = 5.0
	_screen = "podium"
	if is_instance_valid(_p1_trail):
		_p1_trail.clear_trails()
	if is_instance_valid(_p2_trail):
		_p2_trail.clear_trails()
	_cam_trauma = 0.0
	if is_instance_valid(_pcam_chase_noise):
		_pcam_chase_noise.set_trauma(0.0)
	_set_active_pcam(_pcam_podium)
	_audio.set_music_mode("podium")
	_audio.update_engine(0.0, false, false, 0.0, false)
	_audio.play_sfx("victory")
	if _player1.racer_id == 1 and _player1.race_place == 1:
		_audio.play_voice("one_wins_trophy", true)
	else:
		_audio.play_voice("finish_celebrate", true)

	var newly: Array = []
	var candidate_stickers: Array[String] = ["first-rally"]
	if _highest_count >= 5:
		candidate_stickers.append("count-to-five")
	if _highest_count >= 10:
		candidate_stickers.append("count-to-ten")
	if _starting_number == 4 or _player1.racer_id == 4:
		candidate_stickers.append("four-wheel-drive")
	if _combined_friend:
		candidate_stickers.append("friend-combiner")
	if _used_ramp:
		candidate_stickers.append("ramp-jumper")
	if _blobs_collected >= 10:
		candidate_stickers.append("blob-collector")
	if _player1.racer_id == 1 and _player1.race_place == 1:
		candidate_stickers.append("one-lifts-trophy")
	if _player1.racer_id == 10:
		candidate_stickers.append("ten-rocket-star")
	if _highest_count >= 12:
		candidate_stickers.append("super-rectangle-twelve")
	if _highest_count >= 20:
		candidate_stickers.append("twenty-champion")
	if _rebuilt_count > 0:
		candidate_stickers.append("rebuild-hero")
	if _perfect_arches > 0:
		candidate_stickers.append("perfect-dodger")
	if _player2 != null:
		candidate_stickers.append("split-screen-team")

	for sid in candidate_stickers:
		if _gd() != null and _gd().unlock_sticker(sid):
			newly.append(sid)

	_hud.show_podium({
		"place": _player1.race_place,
		"finisher": _player1.racer_id,
		"stars": _stars_earned,
		"blobs": _blobs_collected,
		"equations": _equations_solved,
		"new_stickers": newly,
	})


func _update_kart_trails(dt: float) -> void:
	if is_instance_valid(_p1_trail) and is_instance_valid(_player1) and is_instance_valid(_player1.kart_visual):
		var pts: Array[Vector3] = _player1.kart_visual.get_rear_wheel_world_positions()
		var samp: Dictionary = _track_gen.sample_at(_player1.track_s)
		var up_v: Vector3 = samp.get("up", Vector3.UP) as Vector3
		var skid_on: bool = _player1.is_grounded and (_player1.drift_tier > 0 or _player1.lateral_slip > 0.22)
		var boost_on: bool = _player1.boost_timer > 0.0 or _player1.is_slipstreaming
		var b_col := Color("#29B6F6")
		if _player1.drift_tier >= 3:
			b_col = Color("#E040FB")
		elif _player1.drift_tier == 2:
			b_col = Color("#FF9100")
		_p1_trail.push_sample(pts[0], pts[1], up_v, skid_on, boost_on, b_col, dt)

	if is_instance_valid(_p2_trail):
		if _player2 != null and is_instance_valid(_player2) and _vp2_container.visible and is_instance_valid(_player2.kart_visual):
			var pts2: Array[Vector3] = _player2.kart_visual.get_rear_wheel_world_positions()
			var samp2: Dictionary = _track_gen.sample_at(_player2.track_s)
			var up2: Vector3 = samp2.get("up", Vector3.UP) as Vector3
			var skid2: bool = _player2.is_grounded and (_player2.drift_tier > 0 or _player2.lateral_slip > 0.22)
			var boost2: bool = _player2.boost_timer > 0.0 or _player2.is_slipstreaming
			_p2_trail.push_sample(pts2[0], pts2[1], up2, skid2, boost2, Color("#38BDF8"), dt)


func _update_follow_cameras(dt: float) -> void:
	if _post_drama_blend > 0.0:
		_post_drama_blend = maxf(0.0, _post_drama_blend - dt)
	if is_instance_valid(_pcam_chase_noise):
		_cam_trauma = maxf(0.0, _cam_trauma - dt * 1.45)
		_pcam_chase_noise.set_trauma(clampf(_cam_trauma, 0.0, 0.85))
	if not _drama.is_camera_hijacked() and is_instance_valid(_player1):
		_follow_kart_cam(_cam1, _player1, dt, 0)
	if _player2 != null and is_instance_valid(_player2) and _vp2_container.visible:
		_follow_kart_cam(_cam2, _player2, dt, 1)


func _follow_kart_cam(cam: Camera3D, veh: JoltVehicleController, dt: float, cam_idx: int) -> void:
	var samp: Dictionary = _track_gen.sample_at(veh.track_s)
	var tan_v: Vector3 = (samp.tangent as Vector3).normalized()
	var right_v: Vector3 = (samp.get("right", Vector3.RIGHT) as Vector3).normalized()
	var up_v: Vector3 = Vector3.UP
	var boost_on: bool = veh.boost_timer > 0.0 or veh.is_slipstreaming
	var boost_pull: float = 0.95 if boost_on else 0.0
	var target_fov: float = 65.0 if boost_on else 55.0

	var steer_val: float = veh.kart_visual._smoothed_steer if is_instance_valid(veh.kart_visual) else 0.0
	var look_ahead_lat: float = clampf(steer_val * 1.45 - float(samp.get("curvature", 0.0)) * 6.0, -2.2, 2.2)

	# Read Godot 4.7 interpolated visual transform so 60Hz Jolt + 120Hz ProMotion = ZERO stutter!
	var veh_pos: Vector3 = veh.get_global_transform_interpolated().origin if veh.has_method("get_global_transform_interpolated") else veh.global_position
	var desired_pos: Vector3 = veh_pos - tan_v * (7.4 + boost_pull) + up_v * 3.55 - right_v * (look_ahead_lat * 0.28)
	var desired_look: Vector3 = veh_pos + tan_v * 5.8 + up_v * 1.18 + right_v * (look_ahead_lat * 0.65)

	var smooth_speed: float = 6.2 if (cam_idx == 0 and _post_drama_blend > 0.0) else 10.5
	var pos_alpha: float = 1.0 - exp(-smooth_speed * maxf(0.001, dt))
	var look_alpha: float = 1.0 - exp(-12.0 * maxf(0.001, dt))
	var fov_alpha: float = 1.0 - exp(-6.5 * maxf(0.001, dt))

	var initialized: bool = _cam1_look_init if cam_idx == 0 else _cam2_look_init
	if cam_idx == 0 and is_instance_valid(_pcam_chase_p1):
		var cur_fov: float = lerpf(_pcam_chase_p1.get_fov(), target_fov, fov_alpha)
		_pcam_chase_p1.set_fov(cur_fov)
		var cur_pos: Vector3 = _pcam_chase_p1.global_position
		if dt <= 0.0 or not initialized or cur_pos.distance_to(desired_pos) > 36.0:
			cur_pos = desired_pos
			_cam1_look_smooth = desired_look
			_cam1_look_init = true
		else:
			cur_pos = cur_pos.lerp(desired_pos, pos_alpha)
			_cam1_look_smooth = _cam1_look_smooth.lerp(desired_look, look_alpha)
		var fwd_cam: Vector3 = (_cam1_look_smooth - cur_pos).normalized() if cur_pos.distance_squared_to(_cam1_look_smooth) > 0.05 else tan_v
		var cam_b := Basis.looking_at(fwd_cam, Vector3.UP)
		var bank_roll: float = clampf(-steer_val * 0.042, -0.055, 0.055)
		cam_b = cam_b.rotated(fwd_cam, bank_roll)
		_pcam_chase_p1.global_transform = Transform3D(cam_b, cur_pos)
		return

	cam.fov = lerpf(cam.fov, target_fov, fov_alpha)
	if dt <= 0.0 or not initialized or cam.global_position.distance_to(desired_pos) > 36.0:
		cam.global_position = desired_pos
		if cam_idx == 0:
			_cam1_look_smooth = desired_look
			_cam1_look_init = true
		else:
			_cam2_look_smooth = desired_look
			_cam2_look_init = true
	else:
		cam.global_position = cam.global_position.lerp(desired_pos, pos_alpha)
		if cam_idx == 0:
			_cam1_look_smooth = _cam1_look_smooth.lerp(desired_look, look_alpha)
		else:
			_cam2_look_smooth = _cam2_look_smooth.lerp(desired_look, look_alpha)

	var cur_look: Vector3 = _cam1_look_smooth if cam_idx == 0 else _cam2_look_smooth
	if cam.global_position.distance_squared_to(cur_look) > 0.05:
		cam.look_at(cur_look, Vector3.UP)


func _update_photo_camera(dt: float) -> void:
	if not is_instance_valid(_player1):
		return
	if Input.is_key_pressed(KEY_LEFT) or Input.is_key_pressed(KEY_A):
		_photo_yaw -= dt * 1.4
	if Input.is_key_pressed(KEY_RIGHT) or Input.is_key_pressed(KEY_D):
		_photo_yaw += dt * 1.4
	if Input.is_key_pressed(KEY_UP) or Input.is_key_pressed(KEY_W):
		_photo_pitch = clampf(_photo_pitch + dt * 0.9, 0.06, 0.75)
	if Input.is_key_pressed(KEY_DOWN) or Input.is_key_pressed(KEY_S):
		_photo_pitch = clampf(_photo_pitch - dt * 0.9, 0.06, 0.75)

	var target: Vector3 = _player1.global_position + Vector3(0, 1.1, 0)
	var eye: Vector3 = target + Vector3(sin(_photo_yaw) * cos(_photo_pitch) * 5.6, sin(_photo_pitch) * 5.6 + 0.5, cos(_photo_yaw) * cos(_photo_pitch) * 5.6)
	if is_instance_valid(_pcam_photo):
		_pcam_photo.global_transform = Transform3D(Basis.looking_at(target - eye, Vector3.UP), eye)
		_pcam_photo.set_fov(_photo_fov)
	else:
		_cam1.look_at_from_position(eye, target, Vector3.UP)


func _set_paused(paused: bool) -> void:
	_paused = paused
	get_tree().paused = paused
	if is_instance_valid(_hud):
		_hud.set_paused_modal(paused)


func _set_photo_mode(enabled: bool) -> void:
	if _screen not in ["playing", "photo"] and enabled:
		return
	_photo_mode = enabled
	get_tree().paused = enabled
	_screen = "photo" if enabled else "playing"
	_hud.show_screen(_screen)
	if enabled:
		if is_instance_valid(_player1) and is_instance_valid(_pcam_photo):
			var target: Vector3 = _player1.global_position + Vector3(0, 1.1, 0)
			var eye: Vector3 = target + Vector3(sin(_photo_yaw) * cos(_photo_pitch) * 5.6, sin(_photo_pitch) * 5.6 + 0.5, cos(_photo_yaw) * cos(_photo_pitch) * 5.6)
			_pcam_photo.global_transform = Transform3D(Basis.looking_at(target - eye, Vector3.UP), eye)
			_pcam_photo.set_fov(_photo_fov)
		_set_active_pcam(_pcam_photo, 60)
		_env_director.set_dof_drama(true, 6.0, 0.14)
	else:
		_set_active_pcam(_pcam_chase_p1, 20)
		_env_director.set_dof_drama(false)


func _save_photo_png() -> void:
	var dir_path := "user://photos"
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(dir_path))
	var fname := "%s/rally_%d.png" % [dir_path, int(Time.get_unix_time_from_system())]
	var img: Image = _vp1.get_texture().get_image()
	if img != null:
		img.save_png(fname)
		_hud.show_photo_toast("Saved PNG to %s!" % fname)


func _input(event: InputEvent) -> void:
	if event is InputEventJoypadMotion:
		var jm: InputEventJoypadMotion = event as InputEventJoypadMotion
		var dev: int = jm.device
		if not _raw_joy_axes.has(dev):
			_raw_joy_axes[dev] = {}
		(_raw_joy_axes[dev] as Dictionary)[jm.axis] = jm.axis_value
	elif event is InputEventJoypadButton:
		var jb: InputEventJoypadButton = event as InputEventJoypadButton
		var dev: int = jb.device
		if not _raw_joy_buttons.has(dev):
			_raw_joy_buttons[dev] = {}
		(_raw_joy_buttons[dev] as Dictionary)[jb.button_index] = jb.pressed


func _register_stadia_controller_mappings() -> void:
	# Official SDL_GameControllerDB mappings for Google Stadia Controller (18d1:9400)
	# covering macOS USB-C, macOS Bluetooth HID, macOS SDL3 CRC, Windows USB/BT, and Linux USB/BT.
	var stadia_mappings: Array[String] = [
		"03000000d11800000094000000010000,Google Stadia Controller,a:b0,b:b1,back:b6,dpdown:h0.4,dpleft:h0.8,dpright:h0.2,dpup:h0.1,guide:b8,leftshoulder:b4,leftstick:b9,lefttrigger:a5,leftx:a0,lefty:a1,rightshoulder:b5,rightstick:b10,righttrigger:a4,rightx:a2,righty:a3,start:b7,x:b2,y:b3,platform:Mac OS X,",
		"05000000d11800000094000000010000,Google Stadia Controller,a:b0,b:b1,back:b6,dpdown:h0.4,dpleft:h0.8,dpright:h0.2,dpup:h0.1,guide:b8,leftshoulder:b4,leftstick:b9,lefttrigger:a5,leftx:a0,lefty:a1,rightshoulder:b5,rightstick:b10,righttrigger:a4,rightx:a2,righty:a3,start:b7,x:b2,y:b3,platform:Mac OS X,",
		"030068bad11800000094000000016800,Google Stadia Controller,a:b0,b:b1,back:b4,dpdown:b12,dpleft:b13,dpright:b14,dpup:b11,guide:b5,leftshoulder:b9,leftstick:b7,lefttrigger:a4,leftx:a0,lefty:a1,rightshoulder:b10,rightstick:b8,righttrigger:a5,rightx:a2,righty:a3,start:b6,x:b2,y:b3,misc1:b15,platform:Mac OS X,",
		"03000000d11800000094000000000000,Google Stadia Controller,a:b0,b:b1,back:b8,dpdown:h0.4,dpleft:h0.8,dpright:h0.2,dpup:h0.1,guide:b10,leftshoulder:b4,leftstick:b6,lefttrigger:b12,leftx:a0,lefty:a1,rightshoulder:b5,rightstick:b7,righttrigger:b11,rightx:a3,righty:a4,start:b9,x:b2,y:b3,platform:Windows,",
		"05000000d11800000094000000010000,Google Stadia Controller,a:b0,b:b1,back:b6,dpdown:h0.4,dpleft:h0.8,dpright:h0.2,dpup:h0.1,guide:b8,leftshoulder:b4,leftstick:b9,lefttrigger:a5,leftx:a0,lefty:a1,rightshoulder:b5,rightstick:b10,righttrigger:a4,rightx:a2,righty:a3,start:b7,x:b2,y:b3,platform:Windows,",
		"03000000d11800000094000011010000,Google Stadia Controller,a:b0,b:b1,back:b6,dpdown:h0.4,dpleft:h0.8,dpright:h0.2,dpup:h0.1,guide:b8,leftshoulder:b4,leftstick:b9,lefttrigger:a5,leftx:a0,lefty:a1,rightshoulder:b5,rightstick:b10,righttrigger:a4,rightx:a2,righty:a3,start:b7,x:b2,y:b3,platform:Linux,",
		"05000000d11800000094000000010000,Google Stadia Controller,a:b0,b:b1,back:b6,dpdown:h0.4,dpleft:h0.8,dpright:h0.2,dpup:h0.1,guide:b8,leftshoulder:b4,leftstick:b9,lefttrigger:a5,leftx:a0,lefty:a1,rightshoulder:b5,rightstick:b10,righttrigger:a4,rightx:a2,righty:a3,start:b7,x:b2,y:b3,platform:Linux,",
	]
	for m in stadia_mappings:
		Input.add_joy_mapping(m, true)


func _on_joy_connection_changed(device_id: int, connected: bool) -> void:
	if connected:
		_ensure_stadia_mapping_for_device(device_id)
		_joy_last_action_label = "Connected!"
	else:
		_raw_joy_axes.erase(device_id)
		_raw_joy_buttons.erase(device_id)


func _ensure_stadia_mapping_for_device(device_id: int) -> void:
	var jname: String = Input.get_joy_name(device_id).to_lower()
	var jguid: String = Input.get_joy_guid(device_id).to_lower()
	var is_stadia: bool = jname.contains("stadia") or jguid.contains("d118") or jguid.contains("18d1")
	if is_stadia and not Input.is_joy_known(device_id) and not jguid.is_empty():
		var os_n: String = OS.get_name()
		var plat: String = "Mac OS X" if os_n == "macOS" else ("Windows" if os_n == "Windows" else "Linux")
		var dyn_map: String
		if plat == "Windows":
			dyn_map = "%s,Google Stadia Controller,a:b0,b:b1,back:b8,dpdown:h0.4,dpleft:h0.8,dpright:h0.2,dpup:h0.1,guide:b10,leftshoulder:b4,leftstick:b6,lefttrigger:b12,leftx:a0,lefty:a1,rightshoulder:b5,rightstick:b7,righttrigger:b11,rightx:a3,righty:a4,start:b9,x:b2,y:b3,platform:Windows," % jguid
		else:
			dyn_map = "%s,Google Stadia Controller,a:b0,b:b1,back:b6,dpdown:h0.4,dpleft:h0.8,dpright:h0.2,dpup:h0.1,guide:b8,leftshoulder:b4,leftstick:b9,lefttrigger:a5,leftx:a0,lefty:a1,rightshoulder:b5,rightstick:b10,righttrigger:a4,rightx:a2,righty:a3,start:b7,x:b2,y:b3,platform:%s," % [jguid, plat]
		Input.add_joy_mapping(dyn_map, true)


func _get_friendly_joy_name(device_id: int) -> String:
	var raw_n: String = Input.get_joy_name(device_id)
	var lower: String = raw_n.to_lower()
	var guid: String = Input.get_joy_guid(device_id).to_lower()
	if lower.contains("stadia") or guid.contains("d118") or guid.contains("18d1"):
		return "Google Stadia Controller"
	if lower.contains("dualsense") or lower.contains("ps5"):
		return "PlayStation DualSense"
	if lower.contains("dualshock") or lower.contains("ps4"):
		return "PlayStation Controller"
	if lower.contains("xbox") or lower.contains("xinput"):
		return "Xbox Controller"
	if lower.contains("pro controller") or lower.contains("nintendo"):
		return "Switch Pro Controller"
	if raw_n.strip_edges().is_empty():
		return "Game Controller #%d" % (device_id + 1)
	return raw_n.strip_edges().left(32)


func _apply_joy_deadzone(v: float, dz: float = 0.16) -> float:
	if absf(v) <= dz:
		return 0.0
	var sgn: float = -1.0 if v < 0.0 else 1.0
	return sgn * clampf((absf(v) - dz) / (1.0 - dz), 0.0, 1.0)


func _read_joy_state_for_device(dev_id: int) -> Dictionary:
	var lx: float = _apply_joy_deadzone(Input.get_joy_axis(dev_id, JOY_AXIS_LEFT_X))
	var ly: float = _apply_joy_deadzone(Input.get_joy_axis(dev_id, JOY_AXIS_LEFT_Y))
	var rx: float = _apply_joy_deadzone(Input.get_joy_axis(dev_id, JOY_AXIS_RIGHT_X))
	var ry: float = _apply_joy_deadzone(Input.get_joy_axis(dev_id, JOY_AXIS_RIGHT_Y))
	var lt: float = Input.get_joy_axis(dev_id, JOY_AXIS_TRIGGER_LEFT)
	var rt: float = Input.get_joy_axis(dev_id, JOY_AXIS_TRIGGER_RIGHT)

	var d_left: bool = Input.is_joy_button_pressed(dev_id, JOY_BUTTON_DPAD_LEFT)
	var d_right: bool = Input.is_joy_button_pressed(dev_id, JOY_BUTTON_DPAD_RIGHT)
	var d_up: bool = Input.is_joy_button_pressed(dev_id, JOY_BUTTON_DPAD_UP)
	var d_down: bool = Input.is_joy_button_pressed(dev_id, JOY_BUTTON_DPAD_DOWN)

	var btn_a: bool = Input.is_joy_button_pressed(dev_id, JOY_BUTTON_A)
	var btn_b: bool = Input.is_joy_button_pressed(dev_id, JOY_BUTTON_B)
	var btn_x: bool = Input.is_joy_button_pressed(dev_id, JOY_BUTTON_X)
	var btn_y: bool = Input.is_joy_button_pressed(dev_id, JOY_BUTTON_Y)
	var btn_l1: bool = Input.is_joy_button_pressed(dev_id, JOY_BUTTON_LEFT_SHOULDER)
	var btn_r1: bool = Input.is_joy_button_pressed(dev_id, JOY_BUTTON_RIGHT_SHOULDER)
	var btn_l2: bool = lt > 0.30
	var btn_r2: bool = rt > 0.30
	var btn_start: bool = Input.is_joy_button_pressed(dev_id, JOY_BUTTON_START)
	var btn_back: bool = Input.is_joy_button_pressed(dev_id, JOY_BUTTON_BACK) or Input.is_joy_button_pressed(dev_id, JOY_BUTTON_MISC1)

	# Raw unmapped HID fallback (in case an unknown firmware/USB bridge bypasses SDL virtual map)
	if not Input.is_joy_known(dev_id):
		var ra: Dictionary = _raw_joy_axes.get(dev_id, {}) as Dictionary
		var rb: Dictionary = _raw_joy_buttons.get(dev_id, {}) as Dictionary
		if absf(lx) < 0.01:
			lx = _apply_joy_deadzone(float(ra.get(0, 0.0)))
		if absf(ly) < 0.01:
			ly = _apply_joy_deadzone(float(ra.get(1, 0.0)))
		if absf(rx) < 0.01:
			rx = _apply_joy_deadzone(float(ra.get(2, 0.0)))
		if absf(ry) < 0.01:
			ry = _apply_joy_deadzone(float(ra.get(3, 0.0)))
		btn_a = btn_a or bool(rb.get(0, false))
		btn_b = btn_b or bool(rb.get(1, false))
		btn_x = btn_x or bool(rb.get(2, false))
		btn_y = btn_y or bool(rb.get(3, false))
		btn_l1 = btn_l1 or bool(rb.get(4, false))
		btn_r1 = btn_r1 or bool(rb.get(5, false))
		btn_back = btn_back or bool(rb.get(6, false)) or bool(rb.get(8, false))
		btn_start = btn_start or bool(rb.get(7, false)) or bool(rb.get(9, false))
		d_up = d_up or bool(rb.get(11, false))
		d_down = d_down or bool(rb.get(12, false))
		d_left = d_left or bool(rb.get(13, false))
		d_right = d_right or bool(rb.get(14, false))

	var steer: float = lx
	if d_left:
		steer = clampf(steer - 1.0, -1.0, 1.0)
	if d_right:
		steer = clampf(steer + 1.0, -1.0, 1.0)

	return {
		"steer": steer, "lx": lx, "ly": ly, "rx": rx, "ry": ry,
		"d_left": d_left, "d_right": d_right, "d_up": d_up, "d_down": d_down,
		"a": btn_a, "b": btn_b, "x": btn_x, "y": btn_y,
		"l1": btn_l1, "r1": btn_r1, "l2": btn_l2, "r2": btn_r2,
		"start": btn_start, "back": btn_back,
	}


func _read_player_input(p_idx: int) -> Dictionary:
	var steer: float = 0.0
	var jump: bool = false
	var drift: bool = false
	var power: bool = false
	var split: bool = (_player2 != null)

	if p_idx == 0:
		if Input.is_key_pressed(KEY_A) or (not split and Input.is_key_pressed(KEY_LEFT)):
			steer -= 1.0
		if Input.is_key_pressed(KEY_D) or (not split and Input.is_key_pressed(KEY_RIGHT)):
			steer += 1.0
		jump = Input.is_key_pressed(KEY_SPACE)
		drift = Input.is_key_pressed(KEY_SHIFT)
		power = Input.is_key_pressed(KEY_E)
	else:
		if Input.is_key_pressed(KEY_J) or Input.is_key_pressed(KEY_LEFT):
			steer -= 1.0
		if Input.is_key_pressed(KEY_L) or Input.is_key_pressed(KEY_RIGHT):
			steer += 1.0
		jump = Input.is_key_pressed(KEY_I) or Input.is_key_pressed(KEY_UP)
		drift = Input.is_key_pressed(KEY_K)
		power = Input.is_key_pressed(KEY_U)

	# Poll actual connected joypad device IDs (never hardcode device ID 0!)
	# In 1P mode, ANY connected controller controls Player 1; in 2P, pads[0] -> P1 and pads[1] -> P2.
	var pads: Array[int] = Input.get_connected_joypads()
	var target_pads: Array[int] = []
	if not split:
		target_pads = pads
	elif p_idx < pads.size():
		target_pads = [pads[p_idx]]

	for dev_id in target_pads:
		var js: Dictionary = _read_joy_state_for_device(dev_id)
		var j_steer: float = float(js["steer"])
		if absf(j_steer) > 0.01:
			steer = clampf(steer + j_steer, -1.0, 1.0)
		jump = jump or bool(js["a"]) or bool(js["x"])
		drift = drift or bool(js["b"]) or bool(js["r1"]) or bool(js["r2"])
		power = power or bool(js["y"]) or bool(js["l1"]) or bool(js["l2"])

	return {"steer": clampf(steer, -1.0, 1.0), "jump": jump, "drift": drift, "power": power}


func _poll_controller_navigation(dt: float) -> void:
	var pads: Array[int] = Input.get_connected_joypads()
	if pads.is_empty():
		_joy_prev_a = false
		_joy_prev_b = false
		_joy_prev_x = false
		_joy_prev_y = false
		_joy_prev_l1 = false
		_joy_prev_r1 = false
		_joy_prev_start = false
		_joy_prev_back = false
		_joy_nav_dir_prev = ""
		_joy_nav_repeat_t = 0.0
		_joy_last_steer = 0.0
		if is_instance_valid(_hud):
			_hud.update_controller_status({"connected": false, "name": "", "count": 0, "steer": 0.0, "last_input": "Ready"})
		return

	# Aggregate all connected controllers so whichever slot macOS/Windows assigned to Stadia works seamlessly!
	var agg_steer: float = 0.0
	var agg_lx: float = 0.0
	var agg_ly: float = 0.0
	var agg_rx: float = 0.0
	var agg_ry: float = 0.0
	var a_down: bool = false
	var b_down: bool = false
	var x_down: bool = false
	var y_down: bool = false
	var l1_down: bool = false
	var r1_down: bool = false
	var start_down: bool = false
	var back_down: bool = false
	var d_left: bool = false
	var d_right: bool = false
	var d_up: bool = false
	var d_down: bool = false
	var primary_dev: int = pads[0]

	for dev_id in pads:
		var js: Dictionary = _read_joy_state_for_device(dev_id)
		var st: float = float(js["steer"])
		if absf(st) > absf(agg_steer):
			agg_steer = st
			primary_dev = dev_id
		if absf(float(js["lx"])) > absf(agg_lx):
			agg_lx = float(js["lx"])
		if absf(float(js["ly"])) > absf(agg_ly):
			agg_ly = float(js["ly"])
		if absf(float(js["rx"])) > absf(agg_rx):
			agg_rx = float(js["rx"])
		if absf(float(js["ry"])) > absf(agg_ry):
			agg_ry = float(js["ry"])
		var any_btn: bool = bool(js["a"]) or bool(js["b"]) or bool(js["x"]) or bool(js["y"]) or bool(js["l1"]) or bool(js["r1"]) or bool(js["start"]) or bool(js["back"])
		if any_btn:
			primary_dev = dev_id
		a_down = a_down or bool(js["a"])
		b_down = b_down or bool(js["b"])
		x_down = x_down or bool(js["x"])
		y_down = y_down or bool(js["y"])
		l1_down = l1_down or bool(js["l1"]) or bool(js["l2"])
		r1_down = r1_down or bool(js["r1"]) or bool(js["r2"])
		start_down = start_down or bool(js["start"])
		back_down = back_down or bool(js["back"])
		d_left = d_left or bool(js["d_left"])
		d_right = d_right or bool(js["d_right"])
		d_up = d_up or bool(js["d_up"])
		d_down = d_down or bool(js["d_down"])

	var a_just: bool = a_down and not _joy_prev_a
	var b_just: bool = b_down and not _joy_prev_b
	var x_just: bool = x_down and not _joy_prev_x
	var y_just: bool = y_down and not _joy_prev_y
	var l1_just: bool = l1_down and not _joy_prev_l1
	var r1_just: bool = r1_down and not _joy_prev_r1
	var start_just: bool = start_down and not _joy_prev_start
	var back_just: bool = back_down and not _joy_prev_back

	_joy_prev_a = a_down
	_joy_prev_b = b_down
	_joy_prev_x = x_down
	_joy_prev_y = y_down
	_joy_prev_l1 = l1_down
	_joy_prev_r1 = r1_down
	_joy_prev_start = start_down
	_joy_prev_back = back_down

	# Debounced 4-way menu navigation (Stick + D-Pad)
	var cur_dir: String = ""
	if d_left or agg_lx < -0.52:
		cur_dir = "left"
	elif d_right or agg_lx > 0.52:
		cur_dir = "right"
	elif d_up or agg_ly < -0.52:
		cur_dir = "up"
	elif d_down or agg_ly > 0.52:
		cur_dir = "down"

	var nav_dir: String = ""
	if cur_dir.is_empty():
		_joy_nav_dir_prev = ""
		_joy_nav_repeat_t = 0.0
	elif cur_dir != _joy_nav_dir_prev:
		nav_dir = cur_dir
		_joy_nav_dir_prev = cur_dir
		_joy_nav_repeat_t = 0.34
	else:
		_joy_nav_repeat_t -= dt
		if _joy_nav_repeat_t <= 0.0:
			nav_dir = cur_dir
			_joy_nav_repeat_t = 0.14

	if a_just:
		_joy_last_action_label = "A (Select / Jump)"
	elif b_just:
		_joy_last_action_label = "B (Back / Drift)"
	elif x_just:
		_joy_last_action_label = "X (Boost / Settings)"
	elif y_just:
		_joy_last_action_label = "Y (Garage / Power)"
	elif l1_just:
		_joy_last_action_label = "L1 / L2"
	elif r1_just:
		_joy_last_action_label = "R1 / R2"
	elif start_just:
		_joy_last_action_label = "Menu (Start)"
	elif back_just:
		_joy_last_action_label = "Options / Capture"
	elif not nav_dir.is_empty():
		_joy_last_action_label = "Move " + nav_dir.capitalize()
	_joy_last_steer = agg_steer

	if is_instance_valid(_hud):
		_hud.update_controller_status({
			"connected": true,
			"name": _get_friendly_joy_name(primary_dev),
			"count": pads.size(),
			"steer": agg_steer,
			"last_input": _joy_last_action_label,
		})

	# 1. Modal overlays take top priority
	if is_instance_valid(_hud) and _hud.is_stickers_open():
		if b_just or start_just:
			_hud.close_stickers_modal()
			_audio.play_sfx("click")
		return

	if is_instance_valid(_hud) and _hud.is_settings_open():
		if l1_just:
			_hud.cycle_settings_tab(-1)
			_audio.play_sfx("click")
		elif r1_just:
			_hud.cycle_settings_tab(1)
			_audio.play_sfx("click")
		elif b_just or start_just or back_just:
			_hud.close_settings_and_save()
			_audio.play_sfx("click")
		return

	if is_instance_valid(_hud) and _hud.is_pitstop_open():
		var cnt: int = _hud.get_pitstop_choice_count()
		if cnt > 0:
			if nav_dir == "left":
				_pit_focus_idx = (_pit_focus_idx - 1 + cnt) % cnt
				_hud.set_pitstop_focus(_pit_focus_idx)
				_audio.play_sfx("click")
			elif nav_dir == "right":
				_pit_focus_idx = (_pit_focus_idx + 1) % cnt
				_hud.set_pitstop_focus(_pit_focus_idx)
				_audio.play_sfx("click")
			elif l1_just:
				_pit_focus_idx = 0
				_hud.set_pitstop_focus(0)
				_on_pitstop_answered(_hud.get_pitstop_choice_value(0))
			elif r1_just:
				_pit_focus_idx = cnt - 1
				_hud.set_pitstop_focus(_pit_focus_idx)
				_on_pitstop_answered(_hud.get_pitstop_choice_value(_pit_focus_idx))
			elif a_just or start_just:
				_on_pitstop_answered(_hud.get_pitstop_choice_value(_pit_focus_idx))
		return

	# 2. Screen-specific controller navigation
	match _screen:
		"title":
			if nav_dir == "left":
				_hud.cycle_mode(-1)
				_audio.play_sfx("click")
			elif nav_dir == "right":
				_hud.cycle_mode(1)
				_audio.play_sfx("click")
			elif l1_just or nav_dir == "up":
				_hud.cycle_course(-1)
				_audio.play_sfx("click")
			elif r1_just or nav_dir == "down":
				_hud.cycle_course(1)
				_audio.play_sfx("click")
			if a_just or start_just:
				_start_race()
			elif y_just:
				_enter_garage()
			elif x_just or back_just:
				_hud.open_settings_drawer(true)
				_audio.play_sfx("click")

		"garage":
			if absf(agg_rx) > 0.05 or absf(agg_ry) > 0.05:
				_garage.orbit_drag(agg_rx * dt * 260.0, agg_ry * dt * 180.0)
			if not nav_dir.is_empty():
				var next_id: int = _selected_racer
				if nav_dir == "right":
					next_id += 1
				elif nav_dir == "left":
					next_id -= 1
				elif nav_dir == "down":
					next_id += 5
				elif nav_dir == "up":
					next_id -= 5
				if next_id > 20:
					next_id = 1
				elif next_id < 1:
					next_id = 20
				_selected_racer = next_id
				var gspec: Dictionary = _garage.select_racer(next_id, true)
				_hud.update_garage_info(next_id, gspec)
				_hud.set_garage_tour_status("")
			if a_just or start_just:
				_start_race()
			elif x_just:
				_garage.start_count_blocks_tour()
			elif y_just:
				var info: Dictionary = _garage.cycle_array_shape()
				var spec_arr: Dictionary = _gd().get_spec(_selected_racer) if _gd() != null else {}
				_hud.update_garage_info(_selected_racer, spec_arr, str(info.get("label", "")))
			elif l1_just or r1_just:
				_garage.start_count_wheels_tour()
			elif b_just:
				_enter_title()

		"countdown", "playing":
			if _paused:
				if a_just or b_just or start_just:
					_set_paused(false)
					_audio.play_sfx("click")
				elif y_just:
					_set_paused(false)
					_enter_title()
				elif x_just:
					_hud.open_settings_drawer(true)
					_audio.play_sfx("click")
			else:
				if start_just:
					_set_paused(true)
					_audio.play_sfx("click")
				elif back_just and _screen == "playing":
					_set_photo_mode(true)
					_audio.play_sfx("click")

		"photo":
			if absf(agg_lx) > 0.05 or absf(agg_rx) > 0.05:
				var ox: float = agg_rx if absf(agg_rx) > absf(agg_lx) else agg_lx
				_photo_yaw += ox * dt * 1.6
			if absf(agg_ly) > 0.05 or absf(agg_ry) > 0.05:
				var oy: float = agg_ry if absf(agg_ry) > absf(agg_ly) else agg_ly
				_photo_pitch = clampf(_photo_pitch - oy * dt * 1.0, 0.06, 0.75)
			if a_just:
				_save_photo_png()
			elif b_just or back_just or start_just:
				_set_photo_mode(false)
				_audio.play_sfx("click")

		"podium":
			if a_just or start_just:
				_start_race()
			elif b_just:
				_enter_title()
			elif y_just:
				_enter_garage()


func _rumble_controllers(weak: float, strong: float, duration: float) -> void:
	for dev_id in Input.get_connected_joypads():
		Input.start_joy_vibration(dev_id, clampf(weak, 0.0, 1.0), clampf(strong, 0.0, 1.0), clampf(duration, 0.04, 0.6))


func _on_drama_started(info: Dictionary) -> void:
	_hud.show_equation_drama(info)


func _on_drama_transformed(veh: JoltVehicleController, res_id: int, info: Dictionary) -> void:
	_hud.show_equation_drama(info)
	if veh == _player1:
		_commentary = "Transformed into %d!" % res_id


func _on_drama_finished() -> void:
	# Smoothly glide camera back into chase view instead of abruptly snapping!
	_post_drama_blend = 0.45


func _on_vehicle_active_power(veh: JoltVehicleController, label: String) -> void:
	_audio.play_sfx("ability")
	if veh == _player1:
		_cam_trauma = minf(0.85, _cam_trauma + 0.34)
		_rumble_controllers(0.55, 0.40, 0.18)
		_commentary = "⚡ %s!" % label
		_hud.show_drama_banner("⚡ %s!" % label, "Active Car Power!", Color("#F59E0B"))


func _on_vehicle_drift_boost(veh: JoltVehicleController, tier: int) -> void:
	_audio.play_sfx("boost")
	if veh == _player1:
		_cam_trauma = minf(0.85, _cam_trauma + 0.18 + float(tier) * 0.08)
		_rumble_controllers(0.35 + float(tier) * 0.12, 0.30, 0.14)
		_commentary = "Mini-Turbo Level %d!" % tier


func _has_cli_flag(flag: String) -> bool:
	for arg_list in [OS.get_cmdline_user_args(), OS.get_cmdline_args()]:
		for a in arg_list:
			if a == flag:
				return true
	return false


func _get_int_arg(flag: String, default_val: int) -> int:
	for arg_list in [OS.get_cmdline_user_args(), OS.get_cmdline_args()]:
		for i in range(arg_list.size() - 1):
			if arg_list[i] == flag:
				return maxi(5, int(arg_list[i + 1]))
	return default_val


func _get_qa_arg() -> String:
	var all_args: PackedStringArray = OS.get_cmdline_user_args()
	for arg_list in [all_args, OS.get_cmdline_args()]:
		for i in range(arg_list.size() - 1):
			if arg_list[i] == "--capture-qa":
				return arg_list[i + 1]
	return ""


func _compute_perf_stats(frames: Array[float], phys: Array[float]) -> Dictionary:
	if frames.is_empty():
		return {
			"frames": 0, "avg_fps": 0.0, "p1_low_fps": 0.0, "median_ms": 0.0,
			"avg_ms": 0.0, "p95_ms": 0.0, "p99_ms": 0.0, "max_ms": 0.0,
			"stutters_gt_33ms": 0, "stutters_gt_50ms": 0, "hitches_gt_2x_median": 0,
			"avg_phys_ms": 0.0, "max_phys_ms": 0.0,
		}
	var sorted: Array[float] = frames.duplicate()
	sorted.sort()
	var n: int = sorted.size()
	var sum_ms: float = 0.0
	for v in sorted:
		sum_ms += v
	var avg_ms: float = sum_ms / float(n)
	var median_ms: float = sorted[n / 2]
	var p95_ms: float = sorted[mini(n - 1, int(floor(float(n) * 0.95)))]
	var p99_ms: float = sorted[mini(n - 1, int(floor(float(n) * 0.99)))]
	var max_ms: float = sorted[n - 1]

	var stut_33: int = 0
	var stut_50: int = 0
	var hitches_2x: int = 0
	var hitch_thresh: float = maxf(24.0, median_ms * 2.0)
	for v in sorted:
		if v > 33.4:
			stut_33 += 1
		if v > 50.0:
			stut_50 += 1
		if v > hitch_thresh:
			hitches_2x += 1

	var avg_phys: float = 0.0
	var max_phys: float = 0.0
	if not phys.is_empty():
		var psum: float = 0.0
		for pv in phys:
			psum += pv
			max_phys = maxf(max_phys, pv)
		avg_phys = psum / float(phys.size())

	return {
		"frames": n,
		"avg_fps": snappedf(1000.0 / maxf(0.01, avg_ms), 0.1),
		"p1_low_fps": snappedf(1000.0 / maxf(0.01, p99_ms), 0.1),
		"median_ms": snappedf(median_ms, 0.01),
		"avg_ms": snappedf(avg_ms, 0.01),
		"p95_ms": snappedf(p95_ms, 0.01),
		"p99_ms": snappedf(p99_ms, 0.01),
		"max_ms": snappedf(max_ms, 0.01),
		"stutters_gt_33ms": stut_33,
		"stutters_gt_50ms": stut_50,
		"hitches_gt_2x_median": hitches_2x,
		"avg_phys_ms": snappedf(avg_phys, 0.001),
		"max_phys_ms": snappedf(max_phys, 0.001),
	}


func _bench_begin_phase() -> void:
	_bench_frame_ms.clear()
	_bench_phys_ms.clear()
	_bench_max_y_snap = 0.0
	_bench_has_prev_y = false
	_perf_last_usec = Time.get_ticks_usec()
	_bench_capture_active = true


func _bench_end_phase() -> Dictionary:
	_bench_capture_active = false
	var st: Dictionary = _compute_perf_stats(_bench_frame_ms, _bench_phys_ms)
	st["max_banked_y_snap_m"] = snappedf(_bench_max_y_snap, 0.0001)
	return st


func _run_perf_benchmark(qa_dir: String = "") -> void:
	var race_frames: int = _get_int_arg("--bench-frames", 60)
	var title_frames: int = maxi(6, race_frames / 2)
	var drama_frames: int = maxi(6, race_frames / 3)

	# Ensure Ultra quality & Switchback GP active
	if _gd() != null:
		_gd().settings["quality_tier"] = "ultra"
		_gd().settings["course_layout"] = "grand-prix"
		_gd().settings["atmosphere_theme"] = "morning"
		_gd().settings["weather"] = "clear"
	_apply_environment_settings()

	# Warmup 8 frames so boot & DramaFXWarmup settle cleanly
	for _w in range(8):
		await get_tree().process_frame

	var results: Dictionary = {}

	# Phase 1: Title Screen (10-Kart F1 Grid, Full Ultra SDFGI + 4K Shadows + 4X MSAA)
	_bench_begin_phase()
	for _i in range(title_frames):
		await get_tree().process_frame
	results["01_title_10kart_ultra"] = _bench_end_phase()

	# Phase 2: Active Jolt 3D Race (Straightaway + 10 Karts + 3 Roaming 1s + Boost)
	_selected_racer = 4
	_start_race()
	_countdown_timer = 2.6
	_update_countdown(0.1)
	if is_instance_valid(_player1):
		_player1.trigger_boost(3.0, 9.5)
	for _w2 in range(5):
		await get_tree().process_frame
	_bench_begin_phase()
	for _i in range(race_frames):
		await get_tree().process_frame
	results["02_race_straight_ultra"] = _bench_end_phase()

	# Phase 3: Banked Switchback Curve Physics & Vertical Stability Check (s = 230, outer bank lane)
	if is_instance_valid(_player1):
		_player1.teleport_to_track(230.0, 5.2, _track_gen)
		_player1.trigger_boost(3.0, 9.5)
	for _w3 in range(4):
		await get_tree().process_frame
	_bench_begin_phase()
	for _i in range(race_frames):
		await get_tree().process_frame
	results["03_race_banked_curve_ultra"] = _bench_end_phase()

	# Measure raw CPU cost of prewarmed mid-race kart rebuild (4 -> 5 and 5 -> 4)
	var rebuild_4_to_5_ms: float = 0.0
	var rebuild_5_to_4_ms: float = 0.0
	if is_instance_valid(_player1):
		var t0: int = Time.get_ticks_usec()
		_player1.set_racer_number(5, false)
		rebuild_4_to_5_ms = float(Time.get_ticks_usec() - t0) / 1000.0
		var t1: int = Time.get_ticks_usec()
		_player1.set_racer_number(4, true)
		rebuild_5_to_4_ms = float(Time.get_ticks_usec() - t1) / 1000.0

	# Phase 4: Mid-Race Addition Fly-On Animation (4 + 1 = 5, including live transform & confetti!)
	if is_instance_valid(_player1):
		await get_tree().process_frame
		_bench_begin_phase()
		_drama.trigger_math_drama({
			"target_vehicle": _player1, "left": 4, "op": "+", "right": 1, "result": 5,
			"popped_id": 1, "is_subtraction": false, "dramatic": true, "split_screen": false,
			"color": Color("#22C55E"), "title": "4 + 1 = 5!", "subtitle": "Numberblock Combine!",
		})
		for _i in range(drama_frames):
			await get_tree().process_frame
		results["04_drama_fly_on_ultra"] = _bench_end_phase()
		_drama.abort()

	# Phase 5: Mid-Race Subtraction Fly-Off Animation (5 - 1 = 4, recoil + detached block + loose wheel)
	if is_instance_valid(_player1):
		_player1.set_racer_number(5, false)
		await get_tree().process_frame
		_bench_begin_phase()
		_drama.trigger_math_drama({
			"target_vehicle": _player1, "left": 5, "op": "-", "right": 1, "result": 4,
			"popped_id": 1, "is_subtraction": true, "dramatic": true, "split_screen": false,
			"color": Color("#EF4444"), "title": "5 − 1 = 4!", "subtitle": "Whoa! Block popped off!",
		})
		for _i in range(drama_frames):
			await get_tree().process_frame
		results["05_drama_fly_off_ultra"] = _bench_end_phase()
		_drama.abort()

	var adapter_name: String = RenderingServer.get_video_adapter_name() if DisplayServer.get_name() != "headless" else "headless_cpu_only"
	var report: Dictionary = {
		"display_driver": DisplayServer.get_name(),
		"gpu_adapter": adapter_name,
		"viewport_size": "%dx%d" % [_vp1.size.x, _vp1.size.y],
		"scaling_3d_scale": _vp1.scaling_3d_scale,
		"msaa_3d": _vp1.msaa_3d,
		"quality_tier": str(_gd_settings().get("quality_tier", "ultra")),
		"sdfgi_enabled": _env_director.env.sdfgi_enabled,
		"ssil_enabled": _env_director.env.ssil_enabled,
		"ssr_enabled": _env_director.env.ssr_enabled,
		"ssao_enabled": _env_director.env.ssao_enabled,
		"volumetric_fog_enabled": _env_director.env.volumetric_fog_enabled,
		"physics_interpolation": ProjectSettings.get_setting("physics/common/physics_interpolation"),
		"rebuild_4_to_5_cpu_ms": snappedf(rebuild_4_to_5_ms, 0.01),
		"rebuild_5_to_4_cpu_ms": snappedf(rebuild_5_to_4_ms, 0.01),
		"phases": results,
	}
	print("PERF_BENCH_JSON:", JSON.stringify(report))

	if not qa_dir.is_empty():
		_enter_title()
		await _run_qa_capture(qa_dir)
		return

	if is_instance_valid(_audio):
		_audio.shutdown()
	await get_tree().process_frame
	await get_tree().process_frame
	get_tree().quit(0)


func _run_qa_capture(out_dir: String) -> void:
	DirAccess.make_dir_recursive_absolute(out_dir)
	await get_tree().process_frame
	await get_tree().process_frame
	await get_tree().process_frame

	# 1) New Toy-Box Title Screen with 10-Kart F1 Grid
	_save_root_png(out_dir.path_join("01_title_morning.png"))

	# 2) New Right-Side Bright White Settings Drawer
	_hud.open_settings_drawer(true)
	await get_tree().process_frame
	await get_tree().process_frame
	_save_root_png(out_dir.path_join("02_settings_drawer.png"))
	_hud.open_settings_drawer(false)

	# 3) Sunny 3D Garage Showroom (Numberblock 7)
	_selected_racer = 7
	_enter_garage()
	await get_tree().create_timer(0.25).timeout
	_save_root_png(out_dir.path_join("03_garage_showroom.png"))

	# 4) Active Jolt Race with Clean White Race HUD
	_selected_racer = 4
	_start_race()
	_countdown_timer = 2.6
	_update_countdown(0.1)
	if is_instance_valid(_player1):
		_player1.trigger_boost(1.5, 10.0)
	await get_tree().create_timer(0.75).timeout
	_save_root_png(out_dir.path_join("04_active_jolt_race.png"))

	# 5) Mid-Flight ADDITION Block Fly-On Animation (4 + 1 = ?)
	if is_instance_valid(_player1):
		_drama.trigger_math_drama({
			"target_vehicle": _player1, "left": 4, "op": "+", "right": 1, "result": 5,
			"popped_id": 1, "is_subtraction": false, "dramatic": true, "split_screen": false,
			"color": Color("#22C55E"), "title": "4 + 1 = 5!", "subtitle": "Numberblock Combine!",
		})
		# Advance ~11 rendered frames (~0.55s real_elapsed -> t_fly ≈ 0.53 right over the kart!)
		for _f1 in range(11):
			await get_tree().process_frame
		_save_root_png(out_dir.path_join("05_drama_fly_on.png"))

		# Finish addition cleanly, set up 5, then trigger SUBTRACTION Fly-Off (5 - 1 = 4)
		_drama.abort()
		_player1.set_racer_number(5, false)
		await get_tree().process_frame
		_drama.trigger_math_drama({
			"target_vehicle": _player1, "left": 5, "op": "-", "right": 1, "result": 4,
			"popped_id": 1, "is_subtraction": true, "dramatic": true, "split_screen": false,
			"color": Color("#EF4444"), "title": "5 − 1 = 4!", "subtitle": "Whoa! Block popped off!",
		})
		# Advance ~12 rendered frames (~0.60s -> detached -1 block + loose wheel clearly airborne!)
		for _f2 in range(12):
			await get_tree().process_frame
		_save_root_png(out_dir.path_join("06_drama_fly_off.png"))

	print("QA_CAPTURE_COMPLETE:", out_dir)
	if is_instance_valid(_audio):
		_audio.shutdown()
	await get_tree().process_frame
	await get_tree().process_frame
	get_tree().quit(0)


func _save_root_png(file_path: String) -> void:
	var img: Image = get_viewport().get_texture().get_image()
	if img != null:
		img.save_png(file_path)


func _gd() -> Node:
	return get_node_or_null("/root/GameData")


func _gd_settings() -> Dictionary:
	var g := _gd()
	if g != null:
		return g.settings as Dictionary
	return {}
