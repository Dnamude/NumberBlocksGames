class_name Main
extends Control

## Root game orchestrator for Numberblock Rally! Native Ultra.
## Manages 1P/2P Split-Screen SubViewports, Title preview, Garage showroom,
## Countdown, Jolt 3D Race loop, Collectible Blobs, Math Feature triggers,
## Photo Mode, Podium & Stickers, and --capture-qa automated visual QA.

const CLASSIC_RACER_IDS: Array[int] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
const ExploreWorldScript := preload("res://scripts/ExploreWorld.gd")

enum GameState { TITLE, GARAGE, PLAYING, PAUSED, PITSTOP, PHOTO, PODIUM, EXPLORE }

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
var _cam2_trauma: float = 0.0
var _cam1_land_dip: float = 0.0
var _cam2_land_dip: float = 0.0
var _p1_was_airborne: bool = false
var _p2_was_airborne: bool = false
var _passby_cooldowns: Dictionary = {}
var _p1_trail: KartTrailRibbon = null
var _p2_trail: KartTrailRibbon = null

var _game_state: GameState = GameState.TITLE
var _in_countdown: bool = false
var _pre_pause_state: GameState = GameState.PLAYING
var _pre_photo_state: GameState = GameState.PLAYING
var _screen: String = "title"
var _mode: String = "rally-math"
var _selected_racer: int = 4
var _paused: bool = false
var _photo_mode: bool = false
var _photo_fov: float = 54.0
var _photo_focus_dist: float = 6.0
var _photo_bokeh: float = 0.14
var _photo_yaw: float = 0.55
var _photo_pitch: float = 0.22
var _podium_cam_time: float = 0.0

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
var _active_pit_player: JoltVehicleController = null
var _player_start_num: Dictionary = {0: 4, 1: 2}
var _p1_finished: bool = false
var _p2_finished: bool = false
var _finish_grace_timer: float = 0.0
var _prev_p_pressed: bool = false
var _prev_esc_pressed: bool = false
var _prev_m_pressed: bool = false
var _prev_h_pressed: bool = false
var _title_cam_time: float = 0.0
var _last_title_course: String = ""
var _last_title_mode: String = ""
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

# Explore Numberland RPG state
var _explore_world: ExploreWorldScript = null
var _explore_actor: NumberblockBuilder = null
var _explore_kart: NumberblockKart = null
var _explore_on_foot: bool = true
var _explore_player_id: int = 4
var _explore_elapsed: float = 0.0

var _explore_actor_pos: Vector3 = Vector3(3.2, 0.0, 56.0)
var _explore_actor_vy: float = 0.0
var _explore_actor_yaw: float = PI
var _explore_walk_vel: Vector3 = Vector3.ZERO
var _explore_save_dirty: bool = false
var _explore_save_timer: float = 0.0
var _explore_kart_pos: Vector3 = Vector3(0.0, 0.0, 56.0)
var _explore_kart_vy: float = 0.0
var _explore_kart_yaw: float = PI
var _explore_kart_speed: float = 0.0
var _explore_drift_charge: float = 0.0
var _explore_drift_tier: int = 0
var _explore_boost_timer: float = 0.0

var _explore_cam_yaw: float = PI
var _explore_cam_pitch: float = 0.34
var _explore_rmb_dragging: bool = false

var _explore_hopping: bool = false
var _explore_hop_t: float = 0.0
var _explore_hop_dur: float = 0.38
var _explore_hop_start: Vector3 = Vector3.ZERO
var _explore_hop_end: Vector3 = Vector3.ZERO
var _explore_hop_into_kart: bool = false

var _explore_xp: int = 0
var _explore_xp_into: int = 0
var _explore_level: int = 1
var _explore_stars: int = 0
var _explore_blobs: int = 0
var _explore_befriended: Dictionary = {}
var _explore_opened_chests: Dictionary = {}
var _explore_activated_pads: Dictionary = {}
var _explore_transformed_districts: Dictionary = {}
var _explore_collected_blob_ids: Dictionary = {}
var _explore_pad_feedback: String = ""
var _explore_combine_cooldown: float = 0.0
var _explore_bounce_cooldown: float = 0.0
var _explore_active_cols: int = 0
var _explore_active_rows: int = 0

var _count_along_active: bool = false
var _count_along_step: int = 0
var _count_along_total: int = 0
var _count_along_timer: float = 0.0

var _explore_prompt_kind: String = ""
var _explore_prompt_target: String = ""
var _explore_prompt_label: String = ""

var _explore_active_puzzle: Dictionary = {}
var _explore_active_target_kind: String = ""
var _explore_active_target_id: String = ""
var _explore_active_realm_id: String = ""
var _explore_active_npc_pos: Vector3 = Vector3.ZERO
var _explore_active_puzzle_solved: bool = false
var _explore_puz_focus_idx: int = 0
var _explore_morph_focus_id: int = 4
var _explore_unlocked_realms: Dictionary = {}
var _explore_completed_shrines: Dictionary = {}
var _explore_asked_questions: Dictionary = {}
var _explore_opened_realm_chests: Dictionary = {}
var _explore_activated_realm_pads: Dictionary = {}
var _explore_talked_realm_hosts: Dictionary = {}
var _explore_current_realm_id: String = ""
var _explore_world_map_open: bool = false
var _prev_tab_pressed: bool = false

var _exp_prev_e: bool = false
var _exp_prev_f: bool = false
var _exp_prev_c: bool = false
var _exp_prev_x: bool = false
var _exp_prev_v: bool = false
var _exp_prev_g: bool = false
var _exp_prev_space: bool = false
var _exp_prev_1: bool = false
var _exp_prev_2: bool = false
var _exp_prev_3: bool = false
var _exp_prev_4: bool = false

# 2-Player Co-Op Split-Screen Explore state
var _explore_p2_active: bool = false
var _explore_p2_id: int = 2
var _explore_p2_on_foot: bool = true
var _explore_p2_actor: NumberblockBuilder = null
var _explore_p2_kart: NumberblockKart = null
var _explore_p2_actor_pos: Vector3 = Vector3(-3.2, 0.0, 56.0)
var _explore_p2_actor_vy: float = 0.0
var _explore_p2_actor_yaw: float = PI
var _explore_p2_walk_vel: Vector3 = Vector3.ZERO
var _explore_p2_kart_pos: Vector3 = Vector3(-4.5, 0.0, 56.0)
var _explore_p2_kart_vy: float = 0.0
var _explore_p2_kart_yaw: float = PI
var _explore_p2_kart_speed: float = 0.0
var _explore_p2_drift_charge: float = 0.0
var _explore_p2_drift_tier: int = 0
var _explore_p2_boost_timer: float = 0.0
var _explore_p2_hopping: bool = false
var _explore_p2_hop_t: float = 0.0
var _explore_p2_hop_start: Vector3 = Vector3.ZERO
var _explore_p2_hop_end: Vector3 = Vector3.ZERO
var _explore_p2_hop_into_kart: bool = false
var _explore_p2_cam_yaw: float = PI
var _explore_p2_combine_cd: float = 0.0
var _explore_p2_bounce_cd: float = 0.0
var _exp_p2_prev_hop: bool = false
var _exp_p2_prev_jump: bool = false
var _exp_p2_rctrl_down: bool = false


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
	var qa_realms_dir: String = _get_qa_realms_arg()
	var qa_dir: String = _get_qa_arg()
	if bench_mode:
		call_deferred("_run_perf_benchmark", qa_dir)
	elif not qa_realms_dir.is_empty():
		call_deferred("_run_qa_realms_capture", qa_realms_dir)
	elif not qa_dir.is_empty():
		call_deferred("_run_qa_capture", qa_dir)


func _exit_tree() -> void:
	_flush_explore_save()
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
	_cam1.far = 1150.0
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
	_cam2.far = 1000.0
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
	_drama.drama_transform_juice.connect(_on_drama_transform_juice)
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
	res.far = 1150.0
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
		_photo_bokeh = bokeh
		if is_instance_valid(_pcam_photo):
			_pcam_photo.set_fov(fov)
		else:
			_cam1.fov = fov
		_env_director.set_photo_dof(bokeh > 0.01, _photo_focus_dist, bokeh)
	)
	_hud.photo_capture_pressed.connect(_save_photo_png)
	_hud.pause_toggled.connect(_set_paused)
	_hud.quit_to_title_pressed.connect(_enter_title)
	_hud.race_again_pressed.connect(_start_race)
	_hud.pitstop_answered.connect(_on_pitstop_answered)
	_hud.explore_toggle_vehicle.connect(_on_explore_toggle_vehicle)
	_hud.explore_interact.connect(_on_explore_interact)
	_hud.explore_summon_kart.connect(_summon_explore_kart)
	_hud.explore_answer_puzzle.connect(_on_explore_answer_puzzle)
	_hud.explore_replay_puzzle.connect(_on_explore_replay_puzzle)
	_hud.explore_close_puzzle.connect(_on_explore_close_puzzle)
	_hud.explore_morph_number.connect(_on_explore_morph_number)
	_hud.explore_close_morph_pad.connect(_on_explore_close_morph_pad)
	_hud.explore_education_level_changed.connect(_on_education_level_changed)
	_hud.explore_split_requested.connect(_on_explore_split)
	_hud.explore_reshape_requested.connect(_on_explore_reshape)
	_hud.explore_speak_prompt_requested.connect(_on_explore_speak_prompt)
	_hud.explore_count_along_requested.connect(_on_explore_count_along)
	_hud.explore_team_combine_requested.connect(_on_explore_team_combine)
	_hud.explore_world_map_toggled.connect(_on_explore_world_map_toggled)
	_hud.explore_teleport_requested.connect(_on_explore_teleport)
	_hud.reset_island_progress_requested.connect(_on_reset_island_progress)

	_garage.count_step.connect(func(cur: int, tot: int, kind: String) -> void:
		if kind.ends_with("_done"):
			_hud.set_garage_tour_status("All %d counted! ★" % tot)
		else:
			var w: String = "blocks" if kind == "blocks" else "wheels"
			_hud.set_garage_tour_status("%d / %d %s!" % [cur, tot, w])
	)


func _apply_viewport_quality(quality: String, split: bool) -> void:
	var target_msaa: Viewport.MSAA = Viewport.MSAA_4X
	var target_mode: Viewport.Scaling3DMode = Viewport.SCALING_3D_MODE_BILINEAR
	var target_scale: float = 1.0
	if quality == "balanced" or split:
		target_msaa = Viewport.MSAA_2X
		target_mode = Viewport.SCALING_3D_MODE_FSR
		target_scale = 0.85
	elif quality == "high":
		target_msaa = Viewport.MSAA_2X
		target_mode = Viewport.SCALING_3D_MODE_BILINEAR
		target_scale = 1.0
	# B19: Apply identical MSAA & 3D render scaling to BOTH P1 and P2 viewports!
	for vp in [_vp1, _vp2]:
		if is_instance_valid(vp):
			vp.msaa_3d = target_msaa
			vp.scaling_3d_mode = target_mode
			vp.scaling_3d_scale = target_scale
	_vp2.render_target_update_mode = SubViewport.UPDATE_ALWAYS if split else SubViewport.UPDATE_DISABLED


func _sync_explore_world_atmosphere(atmo: String, weather: String) -> void:
	if not is_instance_valid(_explore_world):
		return
	if _explore_world.has_method("set_atmosphere"):
		var sun_dir: Vector3 = Vector3(0.5, 0.7, 0.5)
		if is_instance_valid(_env_director) and _env_director.has_method("get_sun_direction"):
			var sd_v: Variant = _env_director.call("get_sun_direction")
			if sd_v is Vector3:
				sun_dir = sd_v as Vector3
		_explore_world.call("set_atmosphere", atmo, sun_dir)
	if _explore_world.has_method("set_weather"):
		_explore_world.call("set_weather", weather)


func _apply_environment_settings() -> void:
	var s: Dictionary = _gd_settings()
	var atmo: String = str(s.get("atmosphere_theme", "morning"))
	var course: String = str(s.get("course_layout", "grand-prix"))
	var weather: String = str(s.get("weather", "clear"))
	var quality: String = str(s.get("quality_tier", "ultra"))
	var split_setting: bool = bool(s.get("split_screen", false))
	var split: bool = split_setting and (_game_state in [GameState.PLAYING, GameState.PAUSED, GameState.PITSTOP, GameState.EXPLORE])
	_apply_viewport_quality(quality, split)
	if _game_state == GameState.EXPLORE or (_game_state == GameState.PAUSED and _pre_pause_state == GameState.EXPLORE):
		_env_director.setup(atmo, "classic", weather, quality, split)
		var exp_night: bool = atmo in ["sunset", "starlight"]
		if is_instance_valid(_explore_kart):
			_explore_kart.set_night_lights(exp_night)
		if is_instance_valid(_explore_p2_kart):
			_explore_p2_kart.set_night_lights(exp_night)
		if is_instance_valid(_explore_world):
			_explore_world.set_roaming_buddy_count(int(s.get("explore_roaming_count", 12)))
			_explore_world.set_buddy_collision_mode(str(s.get("explore_buddy_collision", "combine")))
			_sync_explore_world_atmosphere(atmo, weather)
		_sync_explore_split_screen(split_setting)
		return
	_env_director.setup(atmo, course, weather, quality, split)

	# If on title screen and course layout or mode changed, rebuild the live 3D title showcase!
	if _screen == "title" and (course != _last_title_course or _hud.selected_mode != _last_title_mode):
		_rebuild_title_showcase(s)
		return

	_track_gen.set_weather(weather)
	if is_instance_valid(_track_gen) and _track_gen.has_method("set_atmosphere"):
		_track_gen.set_atmosphere(atmo)
	_sync_explore_world_atmosphere(atmo, weather)
	var night_on: bool = atmo in ["sunset", "starlight"]
	for v in _all_vehicles:
		if is_instance_valid(v):
			v.set_night_lights(night_on)
	for tk in _title_karts:
		if is_instance_valid(tk):
			tk.set_night_lights(night_on)
	if is_instance_valid(_explore_kart):
		_explore_kart.set_night_lights(night_on)


func _clear_race_entities() -> void:
	_clear_explore_entities()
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
	_flush_explore_save()
	_env_director.set_photo_dof(false)
	_in_countdown = false
	_set_game_state(GameState.TITLE)
	_clear_race_entities()
	_vp2_container.visible = false
	_vp2.render_target_update_mode = SubViewport.UPDATE_DISABLED
	_cam2.current = false
	_garage.set_active_preview(false)
	_audio.set_music_mode("menu")
	_audio.update_engine(0.0, false, false, 0.0, false)
	_audio.update_rival_engines([], Vector3.ZERO)

	var s: Dictionary = _gd_settings()
	var quality: String = str(s.get("quality_tier", "ultra"))
	_apply_viewport_quality(quality, false)
	_env_director.setup(str(s.get("atmosphere_theme", "morning")), str(s.get("course_layout", "grand-prix")), str(s.get("weather", "clear")), quality, false)
	_hud.selected_racer = _selected_racer
	_hud.show_screen("title")
	_rebuild_title_showcase(s)
	_set_active_pcam(_pcam_title)


func _rebuild_title_showcase(s: Dictionary) -> void:
	for tk in _title_karts:
		if is_instance_valid(tk):
			tk.queue_free()
	_title_karts.clear()

	_last_title_course = str(s.get("course_layout", "grand-prix"))
	_last_title_mode = _hud.selected_mode if is_instance_valid(_hud) else "rally-math"
	var night_on: bool = str(s.get("atmosphere_theme", "morning")) in ["sunset", "starlight"]

	if _last_title_mode == "explore":
		_track_gen.clear_track()
		_clear_explore_entities()
		_explore_world = ExploreWorldScript.new()
		_explore_world.name = "TitleIslandDiorama"
		_explore_world.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
		_world_root.add_child(_explore_world)
		_explore_world.build_island()
		_sync_explore_world_atmosphere(str(s.get("atmosphere_theme", "morning")), str(s.get("weather", "clear")))

		var k_pos := Vector3(
			ExploreWorldScript.KART_SPAWN_POS.x,
			_explore_world.sample_ground_height(ExploreWorldScript.KART_SPAWN_POS.x, ExploreWorldScript.KART_SPAWN_POS.z),
			ExploreWorldScript.KART_SPAWN_POS.z
		)
		_explore_kart = NumberblockKart.new(_selected_racer)
		_explore_kart.name = "TitleIslandKart"
		_explore_kart.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
		_racers_root.add_child(_explore_kart)
		_explore_kart.position = k_pos
		_explore_kart.rotation.y = PI
		_explore_kart.set_driver_occupied(false)
		_explore_kart.set_night_lights(night_on)

		var a_pos := Vector3(
			ExploreWorldScript.PLAYER_SPAWN_POS.x,
			_explore_world.sample_ground_height(ExploreWorldScript.PLAYER_SPAWN_POS.x, ExploreWorldScript.PLAYER_SPAWN_POS.z),
			ExploreWorldScript.PLAYER_SPAWN_POS.z
		)
		_explore_actor = NumberblockBuilder.new(_selected_racer, 0.50)
		_explore_actor.name = "TitleIslandActor"
		_explore_actor.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
		_racers_root.add_child(_explore_actor)
		_explore_actor.position = a_pos
		_explore_actor.rotation.y = PI
		_explore_actor.set_anim_state("wave")

		if is_instance_valid(_pcam_title):
			var eye := Vector3(sin(_title_cam_time * 0.22) * 14.0, 12.2, 76.0 + cos(_title_cam_time * 0.22) * 4.0)
			var look_t := Vector3(0.0, 2.2, 20.0)
			_pcam_title.global_transform = Transform3D(Basis.looking_at(look_t - eye, Vector3.UP), eye)
			_pcam_title.set_fov(54.0)
		return

	_clear_explore_entities()
	_track_gen.build_track("rally-math", 10, 950.0, s)

	# Spawn full 10-kart F1 staggered starting grid showcase (matches Web title screen!)
	var showcase_ids: Array[int] = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]
	for idx in range(showcase_ids.size()):
		var slot: Dictionary = _track_gen.get_f1_grid_slot(idx)
		var tk := NumberblockKart.new(showcase_ids[idx])
		_racers_root.add_child(tk)
		tk.set_night_lights(night_on)
		var smp: Dictionary = _track_gen.sample_at(float(slot.s))
		tk.position = (slot.position as Vector3) + (smp.up as Vector3) * 0.06
		tk.basis = Basis(-(smp.right as Vector3), smp.up as Vector3, smp.tangent as Vector3).orthonormalized()
		_title_karts.append(tk)

	if is_instance_valid(_pcam_title):
		var grid_mid: Vector3 = _track_gen.get_world_position(33.0, 0.0, 0.0)
		var eye: Vector3 = grid_mid + Vector3(sin(_title_cam_time * 0.28) * 1.4, 9.4 + sin(_title_cam_time * 0.45) * 0.14, -31.5 + cos(_title_cam_time * 0.28) * 0.6)
		_pcam_title.global_transform = Transform3D(Basis.looking_at((grid_mid + Vector3(0.0, 0.85, 8.0)) - eye, Vector3.UP), eye)
		_pcam_title.set_fov(50.0)


func _enter_garage() -> void:
	_flush_explore_save()
	_env_director.set_photo_dof(false)
	_in_countdown = false
	_set_game_state(GameState.GARAGE)
	_clear_race_entities()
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
	_audio.update_rival_engines([], Vector3.ZERO)


func _start_race() -> void:
	_flush_explore_save()
	_env_director.set_photo_dof(false)
	_clear_race_entities()

	_mode = _hud.selected_mode
	if _mode == "explore":
		_start_explore()
		return
	if _gd() != null:
		_gd().set_active_race_mode(_mode)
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
	_cam2_trauma = 0.0
	_cam1_land_dip = 0.0
	_cam2_land_dip = 0.0
	_p1_was_airborne = false
	_p2_was_airborne = false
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
	# B9: Per-player starting rebuild target (never hardcoded 10!)
	_player_start_num = {0: _selected_racer, 1: p2_id}
	_active_pit_player = null

	var ai_idx: int = 0
	for slot_idx in range(10):
		var slot: Dictionary = _track_gen.get_f1_grid_slot(slot_idx)
		var veh := JoltVehicleController.new()
		_racers_root.add_child(veh)
		if slot_idx == p1_slot_idx:
			veh.setup_racer(_selected_racer, true, 0, _track_gen, false)
			_player1 = veh
			veh.drift_tier_changed.connect(func(tier: int) -> void:
				if is_instance_valid(_p1_trail):
					_p1_trail.set_drift_tier(tier)
			)
		elif split and slot_idx == 9:
			veh.setup_racer(p2_id, true, 1, _track_gen, false)
			_player2 = veh
			veh.drift_tier_changed.connect(func(tier: int) -> void:
				if is_instance_valid(_p2_trail):
					_p2_trail.set_drift_tier(tier)
			)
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
	_p1_finished = false
	_p2_finished = false
	_finish_grace_timer = 0.0
	_commentary = "Ready on the starting grid!"

	_hud.set_minimap_track(_track_gen.get_minimap_points(90))
	_in_countdown = true
	_set_game_state(GameState.PLAYING)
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
	if p_down and not _prev_p_pressed:
		var can_toggle_photo: bool = (_game_state == GameState.PHOTO) or (_game_state == GameState.PLAYING and not _in_countdown) or (_game_state == GameState.PAUSED and _pre_pause_state == GameState.PLAYING)
		if can_toggle_photo and not _hud.is_settings_open():
			_set_photo_mode(_game_state != GameState.PHOTO)
	_prev_p_pressed = p_down

	var esc_down: bool = Input.is_key_pressed(KEY_ESCAPE)
	if esc_down and not _prev_esc_pressed:
		if _hud.is_stickers_open():
			_hud.close_stickers_modal()
		elif _hud.is_settings_open():
			_hud.close_settings_and_save()
		elif _game_state == GameState.PITSTOP:
			# B3: ESC during Pit-Stop NEVER unpauses the race underneath the modal!
			_audio.play_sfx("click")
		elif _game_state == GameState.PHOTO:
			# B4: Restores exact pre-photo state (PAUSED stays PAUSED!)
			_set_photo_mode(false)
		elif _game_state == GameState.PAUSED:
			_set_paused(false)
		elif _game_state == GameState.PLAYING and not _in_countdown:
			_set_paused(true)
		elif _game_state == GameState.EXPLORE:
			if _hud.is_explore_world_map_open():
				_on_explore_world_map_toggled(false)
			elif _hud.is_explore_puzzle_open():
				_on_explore_close_puzzle()
			elif _hud.is_explore_morph_open():
				_on_explore_close_morph_pad()
			else:
				_set_paused(true)
	_prev_esc_pressed = esc_down

	var m_down: bool = Input.is_key_pressed(KEY_M)
	if m_down and not _prev_m_pressed:
		if _hud.is_settings_open():
			_hud.set_settings_minimized(not _hud.is_settings_minimized())
		elif _game_state == GameState.PAUSED:
			_hud.set_pause_minimized(not _hud.is_pause_minimized())
		elif _game_state == GameState.EXPLORE:
			if _hud.is_explore_puzzle_open():
				_hud.set_explore_puzzle_minimized(not _hud.is_explore_puzzle_minimized())
			elif _hud.is_explore_morph_open():
				_hud.set_explore_morph_minimized(not _hud.is_explore_morph_minimized())
	_prev_m_pressed = m_down

	var h_down: bool = Input.is_key_pressed(KEY_H)
	if h_down and not _prev_h_pressed and _game_state == GameState.EXPLORE and not _hud.is_settings_open():
		_hud.set_explore_hud_minimized(not _hud.is_explore_hud_minimized())
	_prev_h_pressed = h_down

	var tab_down: bool = Input.is_key_pressed(KEY_TAB)
	if tab_down and not _prev_tab_pressed and _game_state == GameState.EXPLORE and not _hud.is_settings_open():
		_on_explore_world_map_toggled(not _explore_world_map_open)
	_prev_tab_pressed = tab_down

	_poll_controller_navigation(dt)

	match _game_state:
		GameState.TITLE:
			if is_instance_valid(_hud) and _hud.selected_mode != _last_title_mode:
				_rebuild_title_showcase(_gd_settings())
			_title_cam_time += dt
			if _last_title_mode == "explore" and is_instance_valid(_explore_world):
				var eye_d := Vector3(sin(_title_cam_time * 0.22) * 14.0, 12.2 + sin(_title_cam_time * 0.35) * 0.45, 76.0 + cos(_title_cam_time * 0.22) * 4.0)
				var look_d := Vector3(0.0, 2.2, 20.0)
				if is_instance_valid(_pcam_title):
					_pcam_title.global_transform = Transform3D(Basis.looking_at(look_d - eye_d, Vector3.UP), eye_d)
					_pcam_title.set_fov(54.0)
				else:
					_cam1.fov = 54.0
					_cam1.look_at_from_position(eye_d, look_d, Vector3.UP)
				_explore_world.update_world(dt, _title_cam_time, Vector3(0.0, 0.0, 56.0), {}, {})
				if is_instance_valid(_explore_actor):
					_explore_actor.update_anim(dt, 0.25, 0.0)
				if is_instance_valid(_explore_kart):
					_explore_kart.update_visuals(dt, 0.0, 0.0, {}, false, "idle")
				_env_director.update_follow_light(Vector3(0.0, 0.0, 30.0), dt)
			else:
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

		GameState.GARAGE:
			_garage.update_garage(dt)
			if is_instance_valid(_pcam_garage):
				_pcam_garage.global_transform = _garage.get_camera_transform()
			else:
				_cam1.global_transform = _garage.get_camera_transform()
			_env_director.update_follow_light(GarageController.GARAGE_ORIGIN, dt)

		GameState.PLAYING:
			if _in_countdown:
				_update_countdown(dt)
				_update_countdown_choreography(dt)
			else:
				_race_time += dt
				_update_race_gameplay(dt)
				_update_kart_trails(dt)
				_update_follow_cameras(dt)
			if is_instance_valid(_player1):
				_env_director.update_follow_light(_player1.global_position, dt)

		GameState.PAUSED:
			if _pre_pause_state == GameState.EXPLORE:
				_update_explore_camera(dt)
				_env_director.update_follow_light(_get_explore_focus_pos(), dt)
			else:
				if is_instance_valid(_player1):
					_env_director.update_follow_light(_player1.global_position, dt)

		GameState.PITSTOP:
			if is_instance_valid(_player1):
				_env_director.update_follow_light(_player1.global_position, dt)

		GameState.EXPLORE:
			_update_explore(dt)
			_update_explore_camera(dt)
			_env_director.update_follow_light(_get_explore_focus_pos(), dt)

		GameState.PHOTO:
			_update_photo_camera(dt)

		GameState.PODIUM:
			_podium_cam_time += dt
			_title_cam_time += dt
			if is_instance_valid(_player1):
				var ppos: Vector3 = _player1.global_position
				# Cinematic podium push-in (8.8m -> 4.6m over 1.7s) into golden hero orbit!
				var push_t: float = clampf(_podium_cam_time / 1.7, 0.0, 1.0)
				var ease_push: float = 1.0 - pow(1.0 - push_t, 3.0)
				var dist: float = lerpf(8.8, 4.6, ease_push)
				var height: float = lerpf(4.2, 1.95, ease_push)
				var orbit_ang: float = 0.45 + _podium_cam_time * 0.65
				var eye: Vector3 = ppos + Vector3(sin(orbit_ang) * dist, height, cos(orbit_ang) * dist)
				var look_p: Vector3 = ppos + Vector3(0.0, 1.18, 0.0)
				var pod_fov: float = lerpf(56.0, 44.0, ease_push)
				if is_instance_valid(_pcam_podium):
					_pcam_podium.global_transform = Transform3D(Basis.looking_at(look_p - eye, Vector3.UP), eye)
					_pcam_podium.set_fov(pod_fov)
				else:
					_cam1.fov = pod_fov
					_cam1.look_at_from_position(eye, look_p, Vector3.UP)
				_player1.kart_visual.update_visuals(dt, 0.0, 0.0, {}, false, "celebrate")
				if is_instance_valid(_player2) and is_instance_valid(_player2.kart_visual):
					_player2.kart_visual.update_visuals(dt, 0.0, 0.0, {}, false, "celebrate")


func _physics_process(dt: float) -> void:
	if _game_state != GameState.PLAYING:
		return
	var p_start: int = Time.get_ticks_usec()
	var p1_in: Dictionary = _read_player_input(0) if not _in_countdown else {}
	var p2_in: Dictionary = _read_player_input(1) if (not _in_countdown and _player2 != null) else {}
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
		if is_instance_valid(_player1) and not _in_countdown:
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
				_in_countdown = false
				_set_game_state(GameState.PLAYING)
				_hud.show_screen("playing")
				_hud.show_countdown("GO!", Color("#4ADE80"))
				var t := get_tree().create_timer(0.65)
				t.timeout.connect(func() -> void:
					if is_instance_valid(_hud):
						_hud.show_countdown("")
				)


func _update_countdown_choreography(dt: float) -> void:
	# 3-shot broadcast F1 countdown choreography:
	# Shot 0 ("3"): Wide sweeping grid establishing shot
	# Shot 1 ("2"): Low-angle hero 3/4 closeup on P1 kart
	# Shot 2 ("1"): Tight launch crouch behind P1 exhausts
	if not is_instance_valid(_player1):
		return
	var ppos: Vector3 = _player1.global_position
	var samp: Dictionary = _track_gen.sample_at(_player1.track_s)
	var tan_v: Vector3 = (samp.tangent as Vector3).normalized()
	var right_v: Vector3 = (samp.get("right", Vector3.RIGHT) as Vector3).normalized()
	var stage_t: float = fmod(_countdown_timer, 0.78) / 0.78
	var eye: Vector3
	var look_t: Vector3
	var fov_c: float = 52.0
	if _countdown_stage <= 0:
		var sweep: float = lerpf(-1.0, 1.0, stage_t)
		eye = ppos + tan_v * 14.5 + right_v * (6.2 + sweep * 2.5) + Vector3.UP * 5.2
		look_t = ppos + tan_v * 4.0 + Vector3.UP * 1.1
		fov_c = 50.0
	elif _countdown_stage == 1:
		var ang: float = lerpf(0.35, 0.85, stage_t)
		eye = ppos + tan_v * (cos(ang) * 4.6) + right_v * (sin(ang) * 4.6) + Vector3.UP * 1.55
		look_t = ppos + Vector3.UP * 1.05
		fov_c = 45.0
	else:
		eye = ppos - tan_v * lerpf(5.6, 7.2, stage_t) + Vector3.UP * lerpf(2.2, 3.45, stage_t)
		look_t = ppos + tan_v * 6.0 + Vector3.UP * 1.15
		fov_c = lerpf(50.0, 55.0, stage_t)

	if is_instance_valid(_pcam_chase_p1):
		var fwd_c: Vector3 = (look_t - eye).normalized() if eye.distance_squared_to(look_t) > 0.05 else tan_v
		_pcam_chase_p1.global_transform = Transform3D(Basis.looking_at(fwd_c, Vector3.UP), eye)
		_pcam_chase_p1.set_fov(fov_c)
	else:
		_cam1.fov = fov_c
		_cam1.look_at_from_position(eye, look_t, Vector3.UP)
	if _player2 != null and is_instance_valid(_player2) and _vp2_container.visible:
		_follow_kart_cam(_cam2, _player2, dt, 1)


func _update_race_gameplay(dt: float) -> void:
	# Animate & collect Numberblobs (with Magnetism slider + Wave 1 blob-surge & boost-charge!)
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
				var surge_res: Dictionary = p.on_blob_collected(0.14)
				p.trigger_boost(0.45, 5.5)
				_audio.play_sfx("blob")
				if bool(surge_res.get("surged", false)):
					_audio.play_sfx("ability")
					_stars_earned += 2
					var s_lbl: String = str(surge_res.get("label", "Blob Surge!"))
					if p == _player1:
						_commentary = "⚡ %s!" % s_lbl
						_hud.show_drama_banner("⚡ %s!" % s_lbl, "Blob Surge Bonus!", Color("#38BDF8"))
						_cam_trauma = minf(0.85, _cam_trauma + 0.25)
					else:
						_cam2_trauma = minf(0.85, _cam2_trauma + 0.25)
					_rumble_controllers(0.40, 0.35, 0.14, p.player_index)
				break

	# Check TrackGenerator features, AI ramps/boosts, & cones
	_check_features_for_player(_player1)
	if _player2 != null:
		_check_features_for_player(_player2)
	_check_ai_ramps_and_boosts()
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

	# Mark AI karts finished when crossing finish line
	var finish_s: float = _track_gen.track_length - 44.0
	for v in _all_vehicles:
		if is_instance_valid(v) and v != _player1 and v != _player2 and not v.finished and v.track_s >= finish_s:
			v.finished = true

	# Engine audio + rival spatial engines + reactive GP grass + adaptive intensity + 3D pass-bys
	if is_instance_valid(_player1):
		_track_gen.update_player_grass_position(_player1.global_position)
		var p1_boost_on: bool = _player1.boost_timer > 0.0 or _player1.is_slipstreaming
		var track_prog: float = clampf(_player1.track_s / maxf(1.0, finish_s), 0.0, 1.0)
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
		var rival_nodes: Array = []
		var now_sec: float = float(Time.get_ticks_msec()) * 0.001
		for v in _all_vehicles:
			if is_instance_valid(v) and v != _player1:
				if v != _player2:
					rivals_xz.append(Vector2(v.global_position.x, v.global_position.z))
				rival_nodes.append(v)
				var d_sq: float = v.global_position.distance_squared_to(_player1.global_position)
				var rel_s: float = absf(v.current_speed_mps - _player1.current_speed_mps)
				if v != _player2 and d_sq < 56.0 and rel_s > 3.2:
					var vid: int = v.get_instance_id()
					var prev_t: float = float(_passby_cooldowns.get(vid, -10.0))
					if now_sec - prev_t > 2.2:
						_passby_cooldowns[vid] = now_sec
						if _audio.has_method("play_passby_whoosh"):
							_audio.play_passby_whoosh(v.global_position, clampf(rel_s / 10.0, 0.5, 1.4))
		_audio.update_rival_engines(rival_nodes, _cam1.global_position)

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

		# B18: Per-player finish line tracking with 10-second split-screen grace period!
		if _player2 == null:
			if _player1.track_s >= finish_s and not _p1_finished:
				_p1_finished = true
				_player1.finished = true
				_finish_race()
		else:
			if _player1.track_s >= finish_s and not _p1_finished:
				_p1_finished = true
				_player1.finished = true
				_player1.celebrate_timer = 12.0
				_audio.play_sfx("victory")
				if not _p2_finished:
					_finish_grace_timer = 10.0
					_commentary = "P1 FINISHED! 10s for P2!"
					_hud.show_drama_banner("P1 FINISHED!", "P2 has 10 seconds to cross!", Color("#4ADE80"))
			if is_instance_valid(_player2) and _player2.track_s >= finish_s and not _p2_finished:
				_p2_finished = true
				_player2.finished = true
				_player2.celebrate_timer = 12.0
				_audio.play_sfx("victory")
				if not _p1_finished:
					_finish_grace_timer = 10.0
					_commentary = "P2 FINISHED! 10s for P1!"
					_hud.show_drama_banner("P2 FINISHED!", "P1 has 10 seconds to cross!", Color("#38BDF8"))
			if _p1_finished and _p2_finished:
				_finish_race()
			elif _p1_finished or _p2_finished:
				_finish_grace_timer -= dt
				if _finish_grace_timer <= 0.0:
					_finish_race()


func _award_non_math_bonus(p: JoltVehicleController, title: String, subtitle: String, color: Color = Color("#F59E0B"), stars: int = 2) -> void:
	_stars_earned += stars
	p.trigger_boost(1.0, 7.5)
	_audio.play_sfx("success")
	_commentary = title
	if p == _player1 or _player2 != null:
		_hud.show_drama_banner(title, subtitle, color)


func _check_ai_ramps_and_boosts() -> void:
	# B11: Run ramp launch & boost checks for ALL AI karts too!
	var half_w: float = _track_gen.road_half_width
	for v in _all_vehicles:
		if not is_instance_valid(v) or v == _player1 or v == _player2 or v.is_friendly_helper or v.finished:
			continue
		var vid: int = v.get_instance_id()
		for feat in _track_gen.features:
			var ftype: String = str(feat.get("type", ""))
			if ftype != "ramp" and ftype != "array-morph" and ftype != "boost-pad":
				continue
			var ai_trig: Dictionary = feat.get("ai_triggered", {}) as Dictionary
			if bool(ai_trig.get(vid, false)):
				continue
			var fs: float = float(feat.get("z", 0.0))
			var flane_m: float = float(feat.get("laneX", 0.0)) * half_w
			if ftype == "ramp":
				if v.track_s < fs + 0.35 or v.track_s > fs + 3.2:
					continue
				if absf(v.track_lane - flane_m) > 2.75:
					continue
				ai_trig[vid] = true
				feat["ai_triggered"] = ai_trig
				v.launch_off_ramp(11.2, _track_gen.sample_at(v.track_s))
				v.trigger_boost(1.25, 8.2)
			else:
				if absf(v.track_s - fs) > 3.0 or absf(v.track_lane - flane_m) > 2.8:
					continue
				ai_trig[vid] = true
				feat["ai_triggered"] = ai_trig
				v.trigger_boost(1.2, 8.0)


func _check_features_for_player(p: JoltVehicleController) -> void:
	if p == null or not is_instance_valid(p) or p.finished:
		return
	var split_flag: bool = (_player2 != null)
	var dramatic_ok: bool = bool(_gd_settings().get("dramatic_slow_mo", true))
	var half_w: float = _track_gen.road_half_width
	var p_idx: int = p.player_index

	for feat in _track_gen.features:
		# B10: Track triggers per player so P1 never consumes gates for P2!
		var trig_map: Dictionary = feat.get("triggered_by", {}) as Dictionary
		if bool(trig_map.get(p_idx, false)):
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

		trig_map[p_idx] = true
		feat["triggered_by"] = trig_map
		var all_players_triggered: bool = (not split_flag) or (bool(trig_map.get(0, false)) and bool(trig_map.get(1, false)))
		if all_players_triggered:
			feat["triggered"] = true

		var fid: String = str(feat.get("id", ""))
		var fval: int = int(feat.get("value", 1))

		match ftype:
			"count-gate":
				_count_progress = maxi(_count_progress, fval)
				_stars_earned += 2
				p.on_gate_passed(0.14)
				_audio.play_sfx("count")
				_audio.play_number(fval)
				var arch_beh: String = str(_gd_settings().get("count_arch_behavior", "keep"))
				if arch_beh == "step-up" or arch_beh == "transform":
					var prev_c: int = p.racer_id
					_highest_count = maxi(_highest_count, fval)
					if fval > prev_c and p == _player1:
						var res_c: Dictionary = MathOps.resolve("+", prev_c, fval - prev_c)
						if bool(res_c["valid"]) and int(res_c["result"]) == fval:
							var diff_c: int = int(res_c["right"])
							_drama.trigger_math_drama({
								"target_vehicle": p, "left": prev_c, "op": "+", "right": diff_c, "result": fval,
								"popped_id": diff_c, "is_subtraction": false, "dramatic": false, "quick": true,
								"split_screen": split_flag, "color": Color("#38BDF8"),
								"title": "%d + %d = %d!" % [prev_c, diff_c, fval],
								"subtitle": "Counted up to %d!" % fval,
							})
						else:
							p.set_racer_number(fval)
					else:
						p.set_racer_number(fval)
				_commentary = "Counted %d!" % fval
				p.trigger_boost(0.85, 6.5)

			"merge-gate":
				if all_players_triggered:
					_track_gen.hide_feature(fid)
				var old_n: int = p.racer_id
				var res_add: Dictionary = MathOps.resolve("+", old_n, fval)
				p.on_gate_passed(0.16)
				if bool(res_add["valid"]) and int(res_add["right"]) > 0:
					var add_r: int = int(res_add["right"])
					var new_n: int = int(res_add["result"])
					_equations_solved += 1
					_stars_earned += 3
					_highest_count = maxi(_highest_count, new_n)
					_combined_friend = true
					_commentary = "%d + %d = %d!" % [old_n, add_r, new_n]
					_drama.trigger_math_drama({
						"target_vehicle": p, "left": old_n, "op": "+", "right": add_r, "result": new_n,
						"popped_id": add_r, "is_subtraction": false, "dramatic": dramatic_ok,
						"split_screen": split_flag, "color": Color("#4ADE80"),
						"title": "%d + %d = %d!" % [old_n, add_r, new_n],
						"subtitle": "Numberblock Combine!",
					})
				else:
					_award_non_math_bonus(p, "FULL POWER! +2 ★", "Max Number Turbo Bonus!", Color("#4ADE80"), 2)

			"multiply-gate":
				if all_players_triggered:
					_track_gen.hide_feature(fid)
				var old_m: int = p.racer_id
				var res_mul: Dictionary = MathOps.resolve("×", old_m, fval)
				p.on_gate_passed(0.18)
				if bool(res_mul["valid"]) and int(res_mul["right"]) > 0:
					var mul_r: int = int(res_mul["right"])
					var new_m: int = int(res_mul["result"])
					_equations_solved += 1
					_stars_earned += 4
					_highest_count = maxi(_highest_count, new_m)
					_commentary = "%d × %d = %d!" % [old_m, mul_r, new_m]
					_drama.trigger_math_drama({
						"target_vehicle": p, "left": old_m, "op": "×", "right": mul_r, "result": new_m,
						"popped_id": maxi(1, new_m - old_m), "is_subtraction": false, "dramatic": dramatic_ok,
						"split_screen": split_flag, "color": Color("#C084FC"),
						"title": "%d × %d = %d!" % [old_m, mul_r, new_m],
						"subtitle": "Times Turbo!",
					})
				else:
					_award_non_math_bonus(p, "FULL POWER! +2 ★", "Super Times Speed Boost!", Color("#C084FC"), 2)

			"divide-gate":
				if all_players_triggered:
					_track_gen.hide_feature(fid)
				var old_d: int = p.racer_id
				var res_div: Dictionary = MathOps.resolve("÷", old_d, fval)
				p.on_gate_passed(0.15)
				if bool(res_div["valid"]) and int(res_div["right"]) > 0:
					var div_r: int = int(res_div["right"])
					var new_d: int = int(res_div["result"])
					_equations_solved += 1
					_stars_earned += 3
					_commentary = "%d ÷ %d = %d!" % [old_d, div_r, new_d]
					_drama.trigger_math_drama({
						"target_vehicle": p, "left": old_d, "op": "÷", "right": div_r, "result": new_d,
						"popped_id": maxi(1, old_d - new_d), "is_subtraction": true, "dramatic": dramatic_ok,
						"split_screen": split_flag, "color": Color("#22D3EE"),
						"title": "%d ÷ %d = %d!" % [old_d, div_r, new_d],
						"subtitle": "Share Fairly!",
					})
				else:
					_award_non_math_bonus(p, "TURBO PASS! +2 ★", "Keep Rolling Strong!", Color("#22D3EE"), 2)

			"rock":
				# B17: Bank-aware rock jump height measured perpendicular to banked road surface at kart's lane!
				var samp: Dictionary = _track_gen.sample_at(p.track_s)
				var road_surf_pt: Vector3 = (samp["position"] as Vector3) + (samp["right"] as Vector3) * p.track_lane
				var rock_clearance: float = (p.global_position - road_surf_pt).dot((samp["up"] as Vector3).normalized())
				if rock_clearance > 0.65:
					_stars_earned += 2
					_commentary = "Super rock jump!"
					p.trigger_boost(0.8, 7.0)
				elif p.racer_id == 16 and bool(_gd_settings().get("racer_abilities", true)):
					if all_players_triggered:
						_track_gen.hide_feature(fid)
					_stars_earned += 2
					_commentary = "Big Square Smash!"
					JoltVehicleController.spawn_jolt_debris(_world_root, p.global_position, p.linear_velocity, Color("#9E9E9E"), 5)
				elif p.try_consume_shield():
					if all_players_triggered:
						_track_gen.hide_feature(fid)
					_commentary = "Rainbow Shield blocked the boulder!"
					JoltVehicleController.spawn_jolt_debris(_world_root, p.global_position, p.linear_velocity, Color("#AB47BC"), 4)
				else:
					if all_players_triggered:
						_track_gen.hide_feature(fid)
					var old_r: int = p.racer_id
					var res_sub: Dictionary = MathOps.resolve("-", old_r, fval)
					JoltVehicleController.spawn_jolt_debris(_world_root, p.global_position, p.linear_velocity, Color("#78909C"), 5)
					if p == _player1:
						_cam_trauma = minf(0.85, _cam_trauma + 0.56)
					else:
						_cam2_trauma = minf(0.85, _cam2_trauma + 0.56)
					_rumble_controllers(0.45, 0.72, 0.22, p_idx)
					if bool(res_sub["valid"]) and int(res_sub["right"]) > 0:
						var sub_r: int = int(res_sub["right"])
						var new_r: int = int(res_sub["result"])
						_equations_solved += 1
						_commentary = "%d − %d = %d!" % [old_r, sub_r, new_r]
						_drama.trigger_math_drama({
							"target_vehicle": p, "left": old_r, "op": "-", "right": sub_r, "result": new_r,
							"popped_id": sub_r, "is_subtraction": true, "dramatic": dramatic_ok,
							"split_screen": split_flag, "color": Color("#FB7185"),
							"title": "%d − %d = %d!" % [old_r, sub_r, new_r],
							"subtitle": "Whoa! Wheel popped off!",
						})
					else:
						p.trigger_mud(0.55)
						_audio.play_sfx("bump")
						_commentary = "Boing! Bounced off the rock!"
						if p == _player1:
							_hud.show_drama_banner("BOING!", "Keep rolling, Number One!", Color("#FB7185"))

			"ramp":
				_used_ramp = true
				_stars_earned += 2
				p.launch_off_ramp(11.6, _track_gen.sample_at(p.track_s))
				p.trigger_boost(1.4, 9.5)
				_audio.play_sfx("jump")
				_audio.play_voice("super_jump", false)
				if p == _player1:
					_cam_trauma = minf(0.85, _cam_trauma + 0.30)
				else:
					_cam2_trauma = minf(0.85, _cam2_trauma + 0.30)
				_rumble_controllers(0.55, 0.35, 0.18, p_idx)
				_commentary = "Mega Ramp Launch!"

			"mud-puddle":
				p.trigger_mud(1.3)
				_audio.play_sfx("bump")
				_audio.play_voice("mud_splash", false)
				if p == _player1:
					_cam_trauma = minf(0.85, _cam_trauma + 0.34)
				else:
					_cam2_trauma = minf(0.85, _cam2_trauma + 0.34)
				_rumble_controllers(0.35, 0.45, 0.16, p_idx)
				_commentary = "Splish splash mud puddle!"

			"double-dipper":
				# B8: Port Double-Dipper Math Logic — jump/bypass earns +3★ & boost; driving through applies exact -3!
				var dd_samp: Dictionary = _track_gen.sample_at(p.track_s)
				var dd_surf: Vector3 = (dd_samp["position"] as Vector3) + (dd_samp["right"] as Vector3) * p.track_lane
				var dd_clear: float = (p.global_position - dd_surf).dot((dd_samp["up"] as Vector3).normalized())
				if dd_clear >= 1.15 or absf(p.track_lane) > 5.0:
					_stars_earned += 3
					p.trigger_boost(1.45, 9.5)
					p.on_gate_passed(0.18)
					_audio.play_sfx("success")
					_commentary = "Double-Dipper Cleared! +3 ★"
					if p == _player1 or split_flag:
						_hud.show_drama_banner("DOUBLE-DIPPER CLEARED!", "+3 Stars & Turbo Boost!", Color("#4ADE80"))
				elif p.try_consume_shield():
					_audio.play_sfx("ability")
					_commentary = "Rainbow Shield blocked the Double-Dipper!"
				else:
					var old_dd: int = p.racer_id
					var res_dd: Dictionary = MathOps.resolve("-", old_dd, 3)
					_audio.play_voice("double_dipper_warn", false)
					if p == _player1:
						_cam_trauma = minf(0.85, _cam_trauma + 0.50)
					else:
						_cam2_trauma = minf(0.85, _cam2_trauma + 0.50)
					_rumble_controllers(0.55, 0.78, 0.24, p_idx)
					if bool(res_dd["valid"]) and int(res_dd["right"]) > 0:
						var sub_dd: int = int(res_dd["right"])
						var new_dd: int = int(res_dd["result"])
						_equations_solved += 1
						_commentary = "%d − %d = %d! Double-Dipper!" % [old_dd, sub_dd, new_dd]
						JoltVehicleController.spawn_jolt_debris(_world_root, p.global_position, p.linear_velocity, Color("#F97316"), 5)
						_drama.trigger_math_drama({
							"target_vehicle": p, "left": old_dd, "op": "-", "right": sub_dd, "result": new_dd,
							"popped_id": sub_dd, "is_subtraction": true, "dramatic": dramatic_ok,
							"split_screen": split_flag, "color": Color("#F97316"),
							"title": "%d − %d = %d!" % [old_dd, sub_dd, new_dd],
							"subtitle": "Whoa! Double-Dipper Drop!",
						})
					else:
						p.trigger_mud(0.65)
						_audio.play_sfx("bump")
						_commentary = "Whoa! Bumpy Double-Dipper!"
						if p == _player1:
							_hud.show_drama_banner("BUMPY DIPPER!", "Hold on tight!", Color("#F97316"))

			"array-morph":
				var cols: int = int(feat.get("arrayCols", 3))
				var rows: int = int(feat.get("arrayRows", 4))
				if p.kart_visual != null:
					p.kart_visual.set_array_layout(cols, rows)
					p.kart_visual.trigger_transform_pop()
				p.trigger_boost(1.5, 9.5)
				p.on_gate_passed(0.16)
				_stars_earned += 3
				_audio.play_sfx("ability")
				_commentary = "Super Array %d × %d!" % [cols, rows]

			"fork-choice":
				# B2: Exact Make-10 / Target Fork validation — ONLY the winning lane gets the MAKE 10! jackpot!
				var chose_left: bool = p.track_lane < 0.0
				var lv: int = int(feat.get("forkLeftValue", 1))
				var rv: int = int(feat.get("forkRightValue", 1))
				var picked: int = lv if chose_left else rv
				var fkind: String = str(feat.get("forkKind", "bond"))
				p.on_gate_passed(0.16)
				if fkind == "subitize":
					var target_v: int = int(feat.get("forkTarget", picked))
					if picked == target_v:
						_stars_earned += 4
						p.trigger_boost(1.5, 9.5)
						_audio.play_sfx("success")
						_commentary = "Found %d! ★" % target_v
						_hud.show_drama_banner("FOUND %d! ★" % target_v, "Subitize Jackpot!", Color("#4ADE80"))
					else:
						_audio.play_sfx("bump")
						_commentary = "That lane was %d — keep looking for %d!" % [picked, target_v]
				else:
					var op_s: String = str(feat.get("forkLeftOp" if chose_left else "forkRightOp", "+"))
					var old_fk: int = p.racer_id
					var target_fk: int = int(feat.get("forkTarget", 10 if fkind == "bond" else 0))
					var res_fk: Dictionary = MathOps.resolve_make_target(old_fk, picked, target_fk) if (fkind == "bond" and op_s == "+") else MathOps.resolve_make_target_op(op_s, old_fk, picked, target_fk)
					if bool(res_fk["valid"]) and int(res_fk["right"]) > 0:
						var fk_right: int = int(res_fk["right"])
						var fk_result: int = int(res_fk["result"])
						var hit_target: bool = (target_fk > 0 and bool(res_fk.get("hit_target", false)))
						_equations_solved += 1
						_highest_count = maxi(_highest_count, fk_result)
						if hit_target:
							_stars_earned += 5
							p.trigger_boost(1.7, 10.5)
							_commentary = "MAKE %d! %d %s %d = %d! ★" % [target_fk, old_fk, op_s, fk_right, fk_result]
						else:
							_stars_earned += 2
							_commentary = "%d %s %d = %d!" % [old_fk, op_s, fk_right, fk_result]
						var sub_fk: String = ("MAKE %d! JACKPOT! +5 ★" % target_fk) if hit_target else "Nice Math Lane!"
						var col_fk: Color = Color("#4ADE80") if hit_target else Color("#38BDF8")
						_drama.trigger_math_drama({
							"target_vehicle": p, "left": old_fk, "op": op_s, "right": fk_right, "result": fk_result,
							"popped_id": maxi(1, absi(fk_result - old_fk)), "is_subtraction": (op_s == "-" or op_s == "÷"),
							"dramatic": dramatic_ok, "split_screen": split_flag, "color": col_fk,
							"title": "%d %s %d = %d!" % [old_fk, op_s, fk_right, fk_result],
							"subtitle": sub_fk,
							"boost_duration": 1.7 if hit_target else 1.1,
						})
					else:
						_award_non_math_bonus(p, "TURBO LANE! +2 ★", "Full Speed Ahead!", Color("#FBBF24"), 2)

			"rebuild-gate":
				# B9: Per-player starting rebuild target (never hardcoded 10!)
				var target_num: int = clampi(int(_player_start_num.get(p_idx, _starting_number)), 1, 20)
				var pit_quizzes_on: bool = bool(_gd_settings().get("pit_stop_quizzes", true))
				if p.racer_id < target_num:
					var missing: int = target_num - p.racer_id
					if pit_quizzes_on and _game_state != GameState.PITSTOP:
						_active_pit_player = p
						_active_pit_gate_id = fid
						_active_pit_target = target_num
						var wrong1: int = maxi(1, missing + 1)
						var wrong2: int = maxi(1, missing - 1) if missing > 1 else missing + 2
						var choices: Array = [missing, wrong1, wrong2]
						choices.shuffle()
						_set_game_state(GameState.PITSTOP)
						_pit_focus_idx = 0
						_audio.play_voice("rebuild_arch_prompt", false)
						var p_hdr: String = ("P%d REBUILD TO %d!" % [p_idx + 1, target_num]) if split_flag else ("REBUILD TO %d!" % target_num)
						_hud.show_pitstop_quiz(
							p_hdr,
							"%d + ? = %d" % [p.racer_id, target_num],
							missing,
							choices
						)
						if not Input.get_connected_joypads().is_empty():
							_hud.set_pitstop_focus(0)
					else:
						# Pit-stop quizzes disabled (or other player already in pit-stop): auto-rebuild cleanly!
						var old_auto: int = p.racer_id
						var res_auto: Dictionary = MathOps.resolve("+", old_auto, missing)
						if bool(res_auto["valid"]):
							_rebuilt_count += 1
							_equations_solved += 1
							_stars_earned += 3
							_audio.play_voice("rebuild_restored", false)
							_drama.trigger_math_drama({
								"target_vehicle": p, "left": old_auto, "op": "+", "right": int(res_auto["right"]), "result": int(res_auto["result"]),
								"popped_id": int(res_auto["right"]), "is_subtraction": false, "dramatic": false, "quick": true,
								"split_screen": split_flag, "color": Color("#4ADE80"),
								"title": "%d + %d = %d!" % [old_auto, int(res_auto["right"]), int(res_auto["result"])],
								"subtitle": "Pit-Stop Auto-Rebuild!",
							})
				else:
					_perfect_arches += 1
					_stars_earned += 4
					p.trigger_boost(1.6, 10.0)
					p.on_gate_passed(0.20)
					_audio.play_sfx("success")
					_audio.play_voice("rebuild_perfect_dodge", false)
					_commentary = "Perfect Arch! All %d blocks intact!" % target_num


func _on_pitstop_answered(choice: int) -> void:
	if _game_state != GameState.PITSTOP:
		return
	var pit_p: JoltVehicleController = _active_pit_player if is_instance_valid(_active_pit_player) else _player1
	if not is_instance_valid(pit_p):
		_set_game_state(GameState.PLAYING)
		_hud.show_screen("playing")
		return
	var old_n: int = pit_p.racer_id
	var missing: int = _active_pit_target - old_n
	if choice == missing:
		_rebuilt_count += 1
		_equations_solved += 1
		_stars_earned += 4
		_audio.play_sfx("success")
		_audio.play_voice("rebuild_restored", false)
		_set_game_state(GameState.PLAYING)
		_hud.show_screen("playing")
		_commentary = "%d + %d = %d! Rebuilt!" % [old_n, missing, _active_pit_target]
		_drama.trigger_math_drama({
			"target_vehicle": pit_p, "left": old_n, "op": "+", "right": missing, "result": _active_pit_target,
			"popped_id": missing, "is_subtraction": false,
			"dramatic": bool(_gd_settings().get("dramatic_slow_mo", true)),
			"split_screen": _player2 != null,
			"color": Color("#4ADE80"),
			"title": "%d + %d = %d!" % [old_n, missing, _active_pit_target],
			"subtitle": "Pit-Stop Blocks Flying On!",
			"boost_duration": 2.0,
		})
		_active_pit_player = null
	else:
		_audio.play_sfx("error")
		_audio.play_voice("pitstop_try_again", true)


func _spawn_flying_cone(cpos: Vector3, kart_vel: Vector3) -> void:
	# B14: Preserve real tapered orange cone geometry instead of spawning cubes!
	var body := RigidBody3D.new()
	body.collision_layer = 0
	body.collision_mask = 0
	body.mass = 0.6
	body.gravity_scale = 2.4
	body.position = cpos + Vector3(0.0, 0.35, 0.0)

	var cm := CylinderMesh.new()
	cm.top_radius = 0.06
	cm.bottom_radius = 0.28
	cm.height = 0.68
	cm.radial_segments = 10
	var cmat := StandardMaterial3D.new()
	cmat.albedo_color = Color("#FF6D00")
	cmat.roughness = 0.38
	var cone_mi := MeshInstance3D.new()
	cone_mi.mesh = cm
	cone_mi.material_override = cmat
	body.add_child(cone_mi)

	var stripe_m := CylinderMesh.new()
	stripe_m.top_radius = 0.14
	stripe_m.bottom_radius = 0.19
	stripe_m.height = 0.14
	stripe_m.radial_segments = 10
	var smat := StandardMaterial3D.new()
	smat.albedo_color = Color("#F8FAFC")
	smat.roughness = 0.32
	var stripe_mi := MeshInstance3D.new()
	stripe_mi.mesh = stripe_m
	stripe_mi.material_override = smat
	stripe_mi.position.y = 0.05
	body.add_child(stripe_mi)

	_world_root.add_child(body)
	var kick: Vector3 = kart_vel * 0.65 + Vector3(randf_range(-4.5, 4.5), randf_range(6.5, 9.5), randf_range(-4.5, 4.5))
	body.linear_velocity = kick
	body.angular_velocity = Vector3(randf_range(-10.0, 10.0), randf_range(-8.0, 8.0), randf_range(-10.0, 10.0))
	var t := get_tree().create_timer(1.5)
	t.timeout.connect(func() -> void:
		if is_instance_valid(body):
			body.queue_free()
	)


func _check_cones_and_bumps() -> void:
	# Knock down trackside cones with intact spinning cone physics!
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
				_spawn_flying_cone(cpos, p.linear_velocity)
				break

	# Co-op bump (P1 <-> P2) & friendly roaming-1 combine (both P1 and P2!)
	if is_instance_valid(_player1) and is_instance_valid(_player2):
		if _player1.bump_cooldown <= 0.0 and _player2.bump_cooldown <= 0.0:
			if _player1.global_position.distance_to(_player2.global_position) < 2.55:
				_player1.bump_cooldown = 2.5
				_player2.bump_cooldown = 2.5
				_stars_earned += 3
				_player1.trigger_boost(1.8, 10.5)
				_player2.trigger_boost(1.8, 10.5)
				_audio.play_sfx("success")
				_commentary = "2P Co-Op Team Turbo!"
				_hud.show_drama_banner("%d + %d = CO-OP TURBO!" % [_player1.racer_id, _player2.racer_id], "Teamwork Boost!", Color("#38BDF8"))

	for p in [_player1, _player2]:
		if p == null or not is_instance_valid(p) or p.bump_cooldown > 0.0:
			continue
		for v in _all_vehicles:
			if not is_instance_valid(v) or not v.is_friendly_helper or v.bump_cooldown > 0.0:
				continue
			if _mode in ["rally-math", "count-cruise"] and p.global_position.distance_to(v.global_position) < 2.55:
				v.bump_cooldown = 4.0
				p.bump_cooldown = 1.8
				v.visible = false
				v.teleport_to_track(v.track_s + 180.0, 0.0, _track_gen)
				v.visible = true
				var old_n: int = p.racer_id
				var res_h: Dictionary = MathOps.resolve("+", old_n, 1)
				p.on_gate_passed(0.14)
				if bool(res_h["valid"]) and int(res_h["right"]) > 0:
					var new_n: int = int(res_h["result"])
					_combined_friend = true
					_equations_solved += 1
					_stars_earned += 3
					_highest_count = maxi(_highest_count, new_n)
					_drama.trigger_math_drama({
						"target_vehicle": p, "left": old_n, "op": "+", "right": 1, "result": new_n,
						"popped_id": 1, "is_subtraction": false,
						"dramatic": bool(_gd_settings().get("dramatic_slow_mo", true)),
						"split_screen": _player2 != null,
						"color": Color("#4ADE80"),
						"title": "%d + 1 = %d!" % [old_n, new_n],
						"subtitle": "Picked up a Friendly One!",
					})
				else:
					_award_non_math_bonus(p, "HIGH-FIVE! +2 ★", "Friendly One Turbo Boost!", Color("#4ADE80"), 2)
				break


func _finish_race() -> void:
	if _game_state == GameState.PODIUM:
		return
	if is_instance_valid(_player1):
		_player1.finished = true
		_player1.celebrate_timer = 5.0
	if is_instance_valid(_player2):
		_player2.finished = true
		_player2.celebrate_timer = 5.0
	_in_countdown = false
	_podium_cam_time = 0.0
	_set_game_state(GameState.PODIUM)
	if is_instance_valid(_p1_trail):
		_p1_trail.clear_trails()
	if is_instance_valid(_p2_trail):
		_p2_trail.clear_trails()
	_cam_trauma = 0.0
	_cam2_trauma = 0.0
	if is_instance_valid(_pcam_chase_noise):
		_pcam_chase_noise.set_trauma(0.0)
	_set_active_pcam(_pcam_podium)
	_audio.set_music_mode("podium")
	_audio.update_engine(0.0, false, false, 0.0, false)
	_audio.update_rival_engines([], Vector3.ZERO)
	_audio.play_sfx("victory")
	if is_instance_valid(_player1) and _player1.racer_id == 1 and _player1.race_place == 1:
		_audio.play_voice("one_wins_trophy", true)
	else:
		_audio.play_voice("finish_celebrate", true)

	var newly: Array = []
	var candidate_stickers: Array[String] = ["first-rally"]
	if _highest_count >= 5:
		candidate_stickers.append("count-to-five")
	if _highest_count >= 10:
		candidate_stickers.append("count-to-ten")
	if _starting_number == 4 or (is_instance_valid(_player1) and _player1.racer_id == 4):
		candidate_stickers.append("four-wheel-drive")
	if _combined_friend:
		candidate_stickers.append("friend-combiner")
	if _used_ramp:
		candidate_stickers.append("ramp-jumper")
	if _blobs_collected >= 10:
		candidate_stickers.append("blob-collector")
	if is_instance_valid(_player1) and _player1.racer_id == 1 and _player1.race_place == 1:
		candidate_stickers.append("one-lifts-trophy")
	if is_instance_valid(_player1) and _player1.racer_id == 10:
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
		"place": _player1.race_place if is_instance_valid(_player1) else 1,
		"finisher": _player1.racer_id if is_instance_valid(_player1) else _selected_racer,
		"split_screen": _player2 != null,
		"p2_place": _player2.race_place if is_instance_valid(_player2) else 2,
		"p2_finisher": _player2.racer_id if is_instance_valid(_player2) else 2,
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
		_p1_trail.push_sample(pts[0], pts[1], up_v, skid_on, boost_on, b_col, dt, _player1.drift_tier)

	if is_instance_valid(_p2_trail):
		if _player2 != null and is_instance_valid(_player2) and _vp2_container.visible and is_instance_valid(_player2.kart_visual):
			var pts2: Array[Vector3] = _player2.kart_visual.get_rear_wheel_world_positions()
			var samp2: Dictionary = _track_gen.sample_at(_player2.track_s)
			var up2: Vector3 = samp2.get("up", Vector3.UP) as Vector3
			var skid2: bool = _player2.is_grounded and (_player2.drift_tier > 0 or _player2.lateral_slip > 0.22)
			var boost2: bool = _player2.boost_timer > 0.0 or _player2.is_slipstreaming
			var b_col2 := Color("#38BDF8")
			if _player2.drift_tier >= 3:
				b_col2 = Color("#E040FB")
			elif _player2.drift_tier == 2:
				b_col2 = Color("#FF9100")
			_p2_trail.push_sample(pts2[0], pts2[1], up2, skid2, boost2, b_col2, dt, _player2.drift_tier)


func _update_follow_cameras(dt: float) -> void:
	if _post_drama_blend > 0.0:
		_post_drama_blend = maxf(0.0, _post_drama_blend - dt)
	_cam_trauma = maxf(0.0, _cam_trauma - dt * 1.45)
	_cam2_trauma = maxf(0.0, _cam2_trauma - dt * 1.45)
	if is_instance_valid(_pcam_chase_noise):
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
	# Speed-based dynamic FOV + boost kick (applied identically to P1 and P2!)
	var speed_norm: float = clampf(veh.current_speed_mps / 40.0, 0.0, 1.0)
	var target_fov: float = 54.0 + speed_norm * 6.5 + (7.5 if boost_on else 0.0)

	# Landing dip feel when touching down from a ramp or jump
	var was_air: bool = _p1_was_airborne if cam_idx == 0 else _p2_was_airborne
	if was_air and veh.is_grounded:
		if cam_idx == 0:
			_cam1_land_dip = -0.34
		else:
			_cam2_land_dip = -0.34
	if cam_idx == 0:
		_p1_was_airborne = veh.is_airborne
		_cam1_land_dip = lerpf(_cam1_land_dip, 0.0, clampf(dt * 8.5, 0.0, 1.0))
	else:
		_p2_was_airborne = veh.is_airborne
		_cam2_land_dip = lerpf(_cam2_land_dip, 0.0, clampf(dt * 8.5, 0.0, 1.0))
	var land_dip: float = _cam1_land_dip if cam_idx == 0 else _cam2_land_dip

	# 18m curve look-ahead along the track (replaces crude curvature * 6.0!)
	var ahead_samp: Dictionary = _track_gen.sample_at(veh.track_s + 18.0)
	var curve_lat: float = ((ahead_samp["position"] as Vector3) - (samp["position"] as Vector3)).dot(right_v)
	var steer_val: float = veh.kart_visual._smoothed_steer if is_instance_valid(veh.kart_visual) else 0.0
	var look_ahead_lat: float = clampf(steer_val * 1.45 + curve_lat * 0.32, -2.8, 2.8)

	# Read Godot 4.7 interpolated visual transform so 60Hz Jolt + 120Hz ProMotion = ZERO stutter!
	var veh_pos: Vector3 = veh.get_global_transform_interpolated().origin if veh.has_method("get_global_transform_interpolated") else veh.global_position
	var desired_pos: Vector3 = veh_pos - tan_v * (7.4 + boost_pull) + up_v * (3.55 + land_dip) - right_v * (look_ahead_lat * 0.25)
	var desired_look: Vector3 = veh_pos + tan_v * 6.2 + up_v * (1.18 + land_dip * 0.4) + right_v * (look_ahead_lat * 0.72)

	# Terrain/road clearance check & physics raycast so camera never clips road/cliffs
	var back_samp: Dictionary = _track_gen.sample_at(maxf(0.0, veh.track_s - 7.4))
	var back_road_y: float = ((back_samp["position"] as Vector3) + (back_samp["right"] as Vector3) * veh.track_lane).y
	desired_pos.y = maxf(desired_pos.y, back_road_y + 1.25)
	var w3d: World3D = _world_root.get_world_3d()
	if w3d != null and w3d.direct_space_state != null:
		var ray_from: Vector3 = veh_pos + Vector3.UP * 1.25
		var rq := PhysicsRayQueryParameters3D.create(ray_from, desired_pos)
		rq.collision_mask = 1
		rq.exclude = [veh.get_rid()]
		var hit: Dictionary = w3d.direct_space_state.intersect_ray(rq)
		if not hit.is_empty():
			var hit_p: Vector3 = hit["position"] as Vector3
			var dir_r: Vector3 = (desired_pos - ray_from)
			var dist_r: float = dir_r.length()
			if dist_r > 0.5:
				var safe_d: float = maxf(2.6, ray_from.distance_to(hit_p) - 0.45)
				desired_pos = ray_from + dir_r.normalized() * safe_d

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
		var fwd2: Vector3 = (cur_look - cam.global_position).normalized()
		var cb2 := Basis.looking_at(fwd2, Vector3.UP)
		var bank_roll2: float = clampf(-steer_val * 0.042, -0.055, 0.055)
		# P2 camera trauma shake parity
		if cam_idx == 1 and _cam2_trauma > 0.01:
			var t_sq: float = _cam2_trauma * _cam2_trauma
			var now_t: float = float(Time.get_ticks_msec()) * 0.025
			bank_roll2 += sin(now_t * 1.9) * t_sq * 0.075
			cb2 = cb2.rotated(cb2.x, cos(now_t * 2.3) * t_sq * 0.045)
		cb2 = cb2.rotated(fwd2, bank_roll2)
		cam.global_transform = Transform3D(cb2, cam.global_position)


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


func _state_to_screen_name(st: GameState) -> String:
	match st:
		GameState.TITLE:
			return "title"
		GameState.GARAGE:
			return "garage"
		GameState.PLAYING:
			return "countdown" if _in_countdown else "playing"
		GameState.PAUSED:
			return "explore" if _pre_pause_state == GameState.EXPLORE else "paused"
		GameState.PITSTOP:
			return "pitstop"
		GameState.PHOTO:
			return "photo"
		GameState.PODIUM:
			return "podium"
		GameState.EXPLORE:
			return "explore"
	return "title"


func _set_game_state(next_state: GameState) -> void:
	_game_state = next_state
	_screen = _state_to_screen_name(next_state)
	_paused = (next_state == GameState.PAUSED or next_state == GameState.PITSTOP)
	_photo_mode = (next_state == GameState.PHOTO)
	get_tree().paused = (next_state == GameState.PAUSED or next_state == GameState.PITSTOP or next_state == GameState.PHOTO)


func _set_paused(paused: bool) -> void:
	# B3: Pit-Stop modal is NEVER overridden by Pause toggle!
	if _game_state == GameState.PITSTOP:
		return
	if paused:
		if _game_state == GameState.PLAYING and not _in_countdown:
			_pre_pause_state = GameState.PLAYING
			_set_game_state(GameState.PAUSED)
			if is_instance_valid(_hud):
				_hud.set_paused_modal(true, false)
		elif _game_state == GameState.EXPLORE:
			_pre_pause_state = GameState.EXPLORE
			_set_game_state(GameState.PAUSED)
			if is_instance_valid(_hud):
				_hud.set_paused_modal(true, true)
	else:
		if _game_state == GameState.PAUSED:
			_set_game_state(_pre_pause_state)
			if is_instance_valid(_hud):
				_hud.set_paused_modal(false, _pre_pause_state == GameState.EXPLORE)


func _set_photo_mode(enabled: bool) -> void:
	if enabled:
		var from_playing: bool = (_game_state == GameState.PLAYING and not _in_countdown)
		var from_race_pause: bool = (_game_state == GameState.PAUSED and _pre_pause_state == GameState.PLAYING)
		if not from_playing and not from_race_pause:
			return
		# B4: Remember exact pre-photo state (PLAYING vs PAUSED) so exit restores it cleanly!
		_pre_photo_state = _game_state
		if is_instance_valid(_hud):
			_hud.set_paused_modal(false, false)
		_set_game_state(GameState.PHOTO)
		_hud.show_screen("photo")
		if is_instance_valid(_player1) and is_instance_valid(_pcam_photo):
			var target: Vector3 = _player1.global_position + Vector3(0, 1.1, 0)
			var eye: Vector3 = target + Vector3(sin(_photo_yaw) * cos(_photo_pitch) * 5.6, sin(_photo_pitch) * 5.6 + 0.5, cos(_photo_yaw) * cos(_photo_pitch) * 5.6)
			_pcam_photo.global_transform = Transform3D(Basis.looking_at(target - eye, Vector3.UP), eye)
			_pcam_photo.set_fov(_photo_fov)
			_photo_focus_dist = maxf(2.0, eye.distance_to(target))
		_set_active_pcam(_pcam_photo, 60)
		# B20: Activate real WorldEnvironmentDirector Photo DoF!
		_env_director.set_photo_dof(true, _photo_focus_dist, _photo_bokeh)
	else:
		_env_director.set_photo_dof(false)
		if _game_state != GameState.PHOTO:
			return
		_set_active_pcam(_pcam_chase_p1, 20)
		if _pre_photo_state == GameState.PAUSED:
			_set_game_state(GameState.PAUSED)
			_hud.show_screen("playing")
			_hud.set_paused_modal(true, false)
		else:
			_set_game_state(GameState.PLAYING)
			_hud.show_screen("playing")


func _save_photo_png() -> void:
	var dir_path := "user://photos"
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(dir_path))
	var fname := "%s/rally_%d.png" % [dir_path, int(Time.get_unix_time_from_system())]
	var img: Image = _vp1.get_texture().get_image()
	if img != null:
		img.save_png(fname)
		_hud.show_photo_toast("Saved PNG to %s!" % fname)


func _input(event: InputEvent) -> void:
	if event is InputEventKey:
		var kev := event as InputEventKey
		if kev.keycode == KEY_CTRL and kev.location == KEY_LOCATION_RIGHT:
			_exp_p2_rctrl_down = kev.pressed
		if _screen == "explore" and kev.keycode == KEY_TAB and not _paused and not _hud.is_settings_open():
			get_viewport().set_input_as_handled()

	if _screen == "explore" and not _paused:
		if event is InputEventMouseButton:
			var mb := event as InputEventMouseButton
			if mb.button_index == MOUSE_BUTTON_RIGHT:
				_explore_rmb_dragging = mb.pressed
		elif event is InputEventMouseMotion and _explore_rmb_dragging:
			var mm := event as InputEventMouseMotion
			_explore_cam_yaw -= mm.relative.x * 0.0065
			_explore_cam_pitch = clampf(_explore_cam_pitch + mm.relative.y * 0.0045, 0.14, 0.72)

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

		"countdown", "playing", "paused":
			if _game_state == GameState.PAUSED:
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
				if start_just and not _in_countdown:
					_set_paused(true)
					_audio.play_sfx("click")
				elif back_just and not _in_countdown:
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

		"explore":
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
			elif _hud.is_explore_puzzle_open():
				if nav_dir == "left":
					_explore_puz_focus_idx = (_explore_puz_focus_idx + 3) % 4
					_hud.set_explore_puzzle_focus(_explore_puz_focus_idx)
					_audio.play_sfx("click")
				elif nav_dir == "right":
					_explore_puz_focus_idx = (_explore_puz_focus_idx + 1) % 4
					_hud.set_explore_puzzle_focus(_explore_puz_focus_idx)
					_audio.play_sfx("click")
				elif l1_just:
					_cycle_education_level(-1)
				elif r1_just:
					_cycle_education_level(1)
				elif a_just or start_just:
					if _explore_active_puzzle_solved:
						_on_explore_close_puzzle()
					else:
						_on_explore_answer_puzzle(_hud.get_explore_puzzle_choice_value(_explore_puz_focus_idx))
				elif b_just:
					_on_explore_close_puzzle()
			elif _hud.is_explore_morph_blocking():
				if not nav_dir.is_empty():
					var nid: int = _explore_morph_focus_id
					if nav_dir == "right": nid += 1
					elif nav_dir == "left": nid -= 1
					elif nav_dir == "down": nid += 5
					elif nav_dir == "up": nid -= 5
					if nid > 20: nid = 1
					elif nid < 1: nid = 20
					_explore_morph_focus_id = nid
					_hud.refresh_explore_morph_pad(_explore_player_id, _explore_morph_focus_id)
					_audio.play_sfx("click")
				elif a_just or start_just:
					_on_explore_morph_number(_explore_morph_focus_id)
				elif b_just:
					_on_explore_close_morph_pad()
			else:
				if absf(agg_rx) > 0.08:
					_explore_cam_yaw -= agg_rx * dt * 2.2
				if absf(agg_ry) > 0.08:
					_explore_cam_pitch = clampf(_explore_cam_pitch + agg_ry * dt * 1.2, 0.14, 0.72)
				if start_just:
					_set_paused(true)
					_audio.play_sfx("click")
				elif a_just:
					if not _explore_prompt_kind.is_empty():
						_on_explore_interact()
					else:
						_explore_trigger_jump()
				elif y_just:
					_on_explore_toggle_vehicle()
				elif x_just:
					_summon_explore_kart()
				elif r1_just:
					_cycle_education_level(1)


func _rumble_controllers(weak: float, strong: float, duration: float, player_idx: int = 0) -> void:
	# Strictly scope haptic rumble to the triggering player's joypad device ID!
	var pads: Array[int] = Input.get_connected_joypads()
	if pads.is_empty():
		return
	var split_active: bool = (_player2 != null) or _explore_p2_active
	var target_dev: int = -1
	if split_active:
		if player_idx >= 0 and player_idx < pads.size():
			target_dev = pads[player_idx]
	else:
		target_dev = pads[0]
	if target_dev >= 0:
		Input.start_joy_vibration(target_dev, clampf(weak, 0.0, 1.0), clampf(strong, 0.0, 1.0), clampf(duration, 0.04, 0.6))


func _on_drama_started(info: Dictionary) -> void:
	_hud.show_equation_drama(info)


func _on_drama_transformed(veh: JoltVehicleController, res_id: int, info: Dictionary) -> void:
	_hud.show_equation_drama(info)
	if veh == _player1:
		_commentary = "Transformed into %d!" % res_id


func _on_drama_transform_juice(_racer_id: int, _new_value: int, world_pos: Vector3) -> void:
	# Wave 1 DramaDirector transform juice: punchy camera kick + scoped rumble!
	var is_p2: bool = is_instance_valid(_player2) and is_instance_valid(_player1) and (world_pos.distance_squared_to(_player2.global_position) < world_pos.distance_squared_to(_player1.global_position))
	if is_p2:
		_cam2_trauma = minf(0.85, _cam2_trauma + 0.36)
		_rumble_controllers(0.48, 0.55, 0.16, 1)
	else:
		_cam_trauma = minf(0.85, _cam_trauma + 0.36)
		_rumble_controllers(0.48, 0.55, 0.16, 0)


func _on_drama_finished() -> void:
	# Smoothly glide camera back into chase view instead of abruptly snapping!
	_post_drama_blend = 0.45


func _on_vehicle_active_power(veh: JoltVehicleController, label: String) -> void:
	_audio.play_sfx("ability")
	if veh == _player1:
		_cam_trauma = minf(0.85, _cam_trauma + 0.34)
		_rumble_controllers(0.55, 0.40, 0.18, 0)
		_commentary = "⚡ %s!" % label
		_hud.show_drama_banner("⚡ %s!" % label, "Active Car Power!", Color("#F59E0B"))
	elif veh == _player2:
		_cam2_trauma = minf(0.85, _cam2_trauma + 0.34)
		_rumble_controllers(0.55, 0.40, 0.18, 1)


func _on_vehicle_drift_boost(veh: JoltVehicleController, tier: int) -> void:
	_audio.play_sfx("boost")
	if veh == _player1:
		_cam_trauma = minf(0.85, _cam_trauma + 0.18 + float(tier) * 0.08)
		_rumble_controllers(0.35 + float(tier) * 0.12, 0.30, 0.14, 0)
		_commentary = "Mini-Turbo Level %d!" % tier
	elif veh == _player2:
		_cam2_trauma = minf(0.85, _cam2_trauma + 0.18 + float(tier) * 0.08)
		_rumble_controllers(0.35 + float(tier) * 0.12, 0.30, 0.14, 1)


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


func _get_str_arg(flag: String) -> String:
	var prefix: String = flag + "="
	for arg_list in [OS.get_cmdline_user_args(), OS.get_cmdline_args()]:
		for i in range(arg_list.size()):
			var a: String = str(arg_list[i])
			if a.begins_with(prefix):
				return a.substr(prefix.length())
			if a == flag and i + 1 < arg_list.size():
				return str(arg_list[i + 1])
	return ""


func _get_qa_arg() -> String:
	return _get_str_arg("--capture-qa")


func _get_qa_realms_arg() -> String:
	return _get_str_arg("--qa-realms")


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
	# RenderingServer draw-call & VRAM telemetry
	var draw_calls: int = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME)
	var prims: int = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)
	var objects_in_frame: int = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_OBJECTS_IN_FRAME)
	var vram_bytes: int = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED)
	var tex_bytes: int = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TEXTURE_MEM_USED)
	var buf_bytes: int = RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_BUFFER_MEM_USED)
	st["draw_calls"] = draw_calls
	st["primitives"] = prims
	st["objects_in_frame"] = objects_in_frame
	st["video_mem_mb"] = snappedf(float(vram_bytes) / 1048576.0, 0.1)
	st["texture_mem_mb"] = snappedf(float(tex_bytes) / 1048576.0, 0.1)
	st["buffer_mem_mb"] = snappedf(float(buf_bytes) / 1048576.0, 0.1)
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

	# Phase 6: Explore Numberland Archipelago Island (Indexed Terrain + Ring Ocean + MultiMesh Blobs)
	_selected_racer = 4
	_start_explore()
	for _we in range(8):
		await get_tree().process_frame
	_bench_begin_phase()
	for _i in range(race_frames):
		_explore_cam_yaw += 0.012
		await get_tree().process_frame
	results["06_explore_island_ultra"] = _bench_end_phase()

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


func _run_qa_realms_capture(out_dir: String) -> void:
	DirAccess.make_dir_recursive_absolute(out_dir)
	if DisplayServer.get_name() != "headless":
		DisplayServer.window_set_size(Vector2i(1280, 720))
	await get_tree().process_frame
	await get_tree().process_frame

	_selected_racer = 4
	_start_explore()
	for _i in range(6):
		await get_tree().process_frame

	if is_instance_valid(_explore_world):
		for rm in _explore_world.realms:
			var rid: String = str(rm.get("id", ""))
			if not rid.is_empty():
				_explore_unlocked_realms[rid] = true
				_explore_world.set_realm_unlocked(rid, true, false)
		_push_explore_hud()

	# 01) Hub Island overview
	_on_explore_teleport("hub-fountain")
	for _f in range(6):
		await get_tree().process_frame
	_save_root_png(out_dir.path_join("01_hub_island.png"))

	# 02..05) Unlocked Realms 1, 4, 5, 7
	var realm_shots: Array[Array] = [
		[1, "02_ones_meadow_isle.png"],
		[4, "03_fours_square_fortress.png"],
		[5, "04_fives_starlight_atoll.png"],
		[7, "05_sevens_rainbow_sanctuary.png"],
	]
	var realm1_id: String = ""
	if is_instance_valid(_explore_world):
		for shot in realm_shots:
			var target_num: int = int(shot[0])
			var fname: String = str(shot[1])
			var found_rid: String = ""
			for rm in _explore_world.realms:
				if int(rm.get("number_id", -1)) == target_num:
					found_rid = str(rm.get("id", ""))
					break
			if target_num == 1:
				realm1_id = found_rid
			if not found_rid.is_empty():
				_on_explore_teleport(found_rid)
				for _f in range(6):
					await get_tree().process_frame
				_save_root_png(out_dir.path_join(fname))

	# 06) World Map modal showing R=178m archipelago
	_on_explore_world_map_toggled(true)
	for _f in range(4):
		await get_tree().process_frame
	_save_root_png(out_dir.path_join("06_world_map.png"))
	_on_explore_world_map_toggled(false)
	await get_tree().process_frame
	await get_tree().process_frame

	# 07) Open a Counting Shrine puzzle modal (and trigger spoken prompt telemetry)
	if is_instance_valid(_explore_world) and _explore_world.shrines.size() > 0:
		var target_sid: String = ""
		for sh in _explore_world.shrines:
			var sid_c: String = str(sh.get("id", ""))
			var rid_c: String = str(sh.get("realm_id", ""))
			var tag_c: String = str(sh.get("topic_tag", "")).to_lower()
			if (realm1_id.is_empty() or rid_c == realm1_id) and ("count" in tag_c):
				target_sid = sid_c
				break
		if target_sid.is_empty():
			for sh in _explore_world.shrines:
				if not realm1_id.is_empty() and str(sh.get("realm_id", "")) == realm1_id:
					target_sid = str(sh.get("id", ""))
					break
		if target_sid.is_empty():
			target_sid = str(_explore_world.shrines[0].get("id", ""))
		if not target_sid.is_empty():
			_on_explore_teleport(target_sid)
			for _f in range(3):
				await get_tree().process_frame
			_update_explore_proximity(_get_explore_focus_pos())
			_on_explore_interact()
			for _f in range(5):
				await get_tree().process_frame
			_save_root_png(out_dir.path_join("07_counting_shrine_puzzle.png"))

	print("QA_REALMS_COMPLETE:", out_dir)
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


# ---------------------------------------------------------------------------
# Explore Numberland RPG Mode Controller (Wave 4 Complete)
# ---------------------------------------------------------------------------

func _clear_explore_entities() -> void:
	_flush_explore_save()
	if is_instance_valid(_drama):
		_drama.abort()
	_explore_hopping = false
	_explore_p2_hopping = false
	_explore_rmb_dragging = false
	_explore_walk_vel = Vector3.ZERO
	_explore_p2_walk_vel = Vector3.ZERO
	_count_along_active = false
	_explore_active_puzzle = {}
	_explore_active_target_kind = ""
	_explore_active_target_id = ""
	_explore_active_npc_pos = Vector3.ZERO
	_explore_active_puzzle_solved = false
	_explore_pad_feedback = ""
	_explore_current_realm_id = ""
	if is_instance_valid(_explore_world):
		_explore_world.clear_dialogue_blocks()
		_explore_world.clear_world()
		_explore_world.queue_free()
		_explore_world = null
	if is_instance_valid(_explore_actor):
		_explore_actor.queue_free()
		_explore_actor = null
	if is_instance_valid(_explore_kart):
		_explore_kart.queue_free()
		_explore_kart = null
	_clear_explore_p2_entities()


func _clear_explore_p2_entities() -> void:
	_explore_p2_active = false
	_explore_p2_hopping = false
	if is_instance_valid(_explore_p2_actor):
		_explore_p2_actor.queue_free()
		_explore_p2_actor = null
	if is_instance_valid(_explore_p2_kart):
		_explore_p2_kart.queue_free()
		_explore_p2_kart = null


func _start_explore() -> void:
	var s: Dictionary = _gd_settings()
	_in_countdown = false
	_set_game_state(GameState.EXPLORE)
	_garage.set_active_preview(false)
	_track_gen.clear_track()

	var quality: String = str(s.get("quality_tier", "ultra"))
	var atmo: String = str(s.get("atmosphere_theme", "morning"))
	var weather: String = str(s.get("weather", "clear"))
	var split_on: bool = bool(s.get("split_screen", false))
	_apply_viewport_quality(quality, split_on)
	_env_director.setup(atmo, "classic", weather, quality, split_on)

	_explore_world = ExploreWorldScript.new()
	_explore_world.name = "ExploreWorld"
	# B14: Explore moves actors in _process(), so disable physics interpolation on Explore roots!
	_explore_world.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	_world_root.add_child(_explore_world)
	_explore_world.build_island()
	_explore_world.set_roaming_buddy_count(int(s.get("explore_roaming_count", 12)))
	_explore_world.set_buddy_collision_mode(str(s.get("explore_buddy_collision", "combine")))
	_sync_explore_world_atmosphere(atmo, weather)

	_explore_player_id = clampi(_selected_racer, 1, 20)
	_explore_on_foot = true
	_explore_elapsed = 0.0
	_explore_hopping = false
	_explore_walk_vel = Vector3.ZERO
	_explore_p2_walk_vel = Vector3.ZERO
	_explore_save_dirty = false
	_explore_save_timer = 0.0
	_explore_combine_cooldown = 0.0
	_explore_bounce_cooldown = 0.0
	_explore_active_cols = 0
	_explore_active_rows = 0

	_explore_xp = 0
	_explore_xp_into = 0
	_explore_level = 1
	_explore_stars = 0
	_explore_blobs = 0
	_explore_befriended.clear()
	_explore_opened_chests.clear()
	_explore_opened_realm_chests.clear()
	_explore_activated_pads.clear()
	_explore_activated_realm_pads.clear()
	_explore_talked_realm_hosts.clear()
	_explore_transformed_districts.clear()
	_explore_collected_blob_ids.clear()
	_explore_unlocked_realms.clear()
	_explore_completed_shrines.clear()
	_explore_asked_questions.clear()
	_explore_current_realm_id = ""
	_explore_world_map_open = false
	_hud.set_explore_world_map_open(false)

	# Load persistent Island Save if available!
	var saved: Dictionary = _gd().load_island_progress() if _gd() != null else {}
	if not saved.is_empty():
		_explore_xp = maxi(0, int(saved.get("xp", 0)))
		_explore_xp_into = maxi(0, int(saved.get("xp_into", 0)))
		_explore_level = maxi(1, int(saved.get("level", 1)))
		_explore_stars = maxi(0, int(saved.get("stars", 0)))
		if saved.has("player_id"):
			_explore_player_id = clampi(int(saved.get("player_id", _explore_player_id)), 1, 20)
			_selected_racer = _explore_player_id
		_restore_dict_flags(saved.get("befriended", {}), _explore_befriended)
		_restore_dict_flags(saved.get("opened_chests", {}), _explore_opened_chests)
		_restore_dict_flags(saved.get("opened_realm_chests", {}), _explore_opened_realm_chests)
		_restore_dict_flags(saved.get("activated_pads", {}), _explore_activated_pads)
		_restore_dict_flags(saved.get("activated_realm_pads", {}), _explore_activated_realm_pads)
		_restore_dict_flags(saved.get("talked_realm_hosts", {}), _explore_talked_realm_hosts)
		_restore_dict_flags(saved.get("transformed_districts", {}), _explore_transformed_districts)
		_restore_dict_flags(saved.get("collected_blobs", {}), _explore_collected_blob_ids)
		_restore_dict_flags(saved.get("unlocked_realms", {}), _explore_unlocked_realms)
		_restore_dict_flags(saved.get("completed_shrines", {}), _explore_completed_shrines)
		_restore_asked_questions(saved.get("asked_questions", {}))
		for nid in _explore_befriended.keys():
			var rm_n: Dictionary = _explore_world.get_realm_by_npc(str(nid))
			if not rm_n.is_empty():
				_explore_unlocked_realms[str(rm_n["id"])] = true

		for bid in _explore_collected_blob_ids.keys():
			_explore_world.mark_blob_collected_by_id(str(bid))
		_explore_blobs = _explore_collected_blob_ids.size()
		for pid in _explore_activated_pads.keys():
			_explore_world.set_pad_activated(str(pid), true)
		for rpid in _explore_activated_realm_pads.keys():
			if bool(_explore_activated_realm_pads[rpid]):
				_explore_world.set_realm_pad_activated(str(rpid), true, false)
		for rcid in _explore_opened_realm_chests.keys():
			if bool(_explore_opened_realm_chests[rcid]):
				_explore_world.set_realm_chest_opened(str(rcid), true)
		for did in _explore_transformed_districts.keys():
			_explore_world.apply_district_transform(str(did), false)
		for rid in _explore_unlocked_realms.keys():
			if bool(_explore_unlocked_realms[rid]):
				_explore_world.set_realm_unlocked(str(rid), true, false)
		for sid in _explore_completed_shrines.keys():
			if bool(_explore_completed_shrines[sid]):
				_explore_world.set_shrine_completed(str(sid), true)

	_explore_kart_pos = Vector3(
		ExploreWorldScript.KART_SPAWN_POS.x,
		_explore_world.sample_ground_height(ExploreWorldScript.KART_SPAWN_POS.x, ExploreWorldScript.KART_SPAWN_POS.z),
		ExploreWorldScript.KART_SPAWN_POS.z
	)
	_explore_kart_yaw = PI
	_explore_kart_vy = 0.0
	_explore_kart_speed = 0.0
	_explore_drift_charge = 0.0
	_explore_drift_tier = 0
	_explore_boost_timer = 0.0

	var night_on: bool = atmo in ["sunset", "starlight"]
	_explore_kart = NumberblockKart.new(_explore_player_id)
	_explore_kart.name = "ExploreParkedKart"
	_explore_kart.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	_racers_root.add_child(_explore_kart)
	_explore_kart.position = _explore_kart_pos
	_explore_kart.rotation.y = _explore_kart_yaw
	_explore_kart.set_driver_occupied(false)
	_explore_kart.set_night_lights(night_on)

	_explore_actor_pos = Vector3(
		ExploreWorldScript.PLAYER_SPAWN_POS.x,
		_explore_world.sample_ground_height(ExploreWorldScript.PLAYER_SPAWN_POS.x, ExploreWorldScript.PLAYER_SPAWN_POS.z),
		ExploreWorldScript.PLAYER_SPAWN_POS.z
	)
	_explore_actor_yaw = PI
	_explore_actor_vy = 0.0
	_explore_actor = NumberblockBuilder.new(_explore_player_id, 0.50)
	_explore_actor.name = "ExplorePlayerActor"
	_explore_actor.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	_racers_root.add_child(_explore_actor)
	_explore_actor.position = _explore_actor_pos
	_explore_actor.rotation.y = _explore_actor_yaw

	_explore_prompt_kind = ""
	_explore_prompt_target = ""
	_explore_prompt_label = ""
	_explore_pad_feedback = ""
	_explore_cam_yaw = PI
	_explore_cam_pitch = 0.34

	_sync_explore_split_screen(split_on)

	_cam1_look_init = false
	_cam2_look_init = false
	_set_active_pcam(_pcam_chase_p1)
	_update_explore_camera(0.0)

	_hud.show_screen("explore")
	_push_explore_hud()
	_audio.set_music_mode("menu")
	_audio.update_engine(0.0, false, false, 0.0, false)
	_audio.play_catchphrase(_explore_player_id)
	_unlock_explore_sticker("numberland-explorer", "Island Explorer Unlocked!", "Walk around Numberland & meet your friends!")


func _restore_dict_flags(raw_val: Variant, target: Dictionary) -> void:
	if raw_val is Dictionary:
		for k in (raw_val as Dictionary).keys():
			if bool((raw_val as Dictionary)[k]):
				target[str(k)] = true
	elif raw_val is Array:
		for item in (raw_val as Array):
			target[str(item)] = true


func _restore_asked_questions(raw: Variant) -> void:
	_explore_asked_questions.clear()
	if raw is Dictionary:
		for k in (raw as Dictionary).keys():
			var v_arr: Variant = (raw as Dictionary)[k]
			if v_arr is Array:
				var cleaned: Array = []
				for item in (v_arr as Array):
					var s: String = str(item)
					if not s.is_empty():
						cleaned.append(s)
				if not cleaned.is_empty():
					_explore_asked_questions[str(k)] = cleaned


func _get_asked_ids(source_key: String) -> Array:
	if _explore_asked_questions.has(source_key):
		return (_explore_asked_questions[source_key] as Array).duplicate()
	return []


func _record_asked_id(source_key: String, puzzle: Dictionary) -> void:
	var qid: String = str(puzzle.get("id", ""))
	if qid.is_empty() or source_key.is_empty():
		return
	var arr: Array = (_explore_asked_questions.get(source_key, []) as Array).duplicate()
	if not (qid in arr):
		arr.append(qid)
	if arr.size() > 24:
		arr.pop_front()
	_explore_asked_questions[source_key] = arr


func _get_combined_chests() -> Dictionary:
	var out: Dictionary = _explore_opened_chests.duplicate()
	for k in _explore_opened_realm_chests.keys():
		if bool(_explore_opened_realm_chests[k]):
			out[str(k)] = true
	return out


func _get_combined_pads() -> Dictionary:
	var out: Dictionary = _explore_activated_pads.duplicate()
	for k in _explore_activated_realm_pads.keys():
		if bool(_explore_activated_realm_pads[k]):
			out[str(k)] = true
	return out


func _save_explore_progress(immediate: bool = false) -> void:
	# B14: Debounce frequent Explore saves (at most every 3.0s) while allowing immediate flush on exit/realm/puzzle!
	if _gd() == null:
		return
	if not immediate:
		_explore_save_dirty = true
		if _explore_save_timer <= 0.0:
			_explore_save_timer = 3.0
		return
	_explore_save_dirty = false
	_explore_save_timer = 0.0
	_gd().save_island_progress({
		"xp": _explore_xp,
		"xp_into": _explore_xp_into,
		"level": _explore_level,
		"stars": _explore_stars,
		"player_id": _explore_player_id,
		"befriended": _explore_befriended.duplicate(true),
		"opened_chests": _explore_opened_chests.duplicate(true),
		"opened_realm_chests": _explore_opened_realm_chests.duplicate(true),
		"activated_pads": _explore_activated_pads.duplicate(true),
		"activated_realm_pads": _explore_activated_realm_pads.duplicate(true),
		"talked_realm_hosts": _explore_talked_realm_hosts.duplicate(true),
		"transformed_districts": _explore_transformed_districts.duplicate(true),
		"collected_blobs": _explore_collected_blob_ids.duplicate(true),
		"unlocked_realms": _explore_unlocked_realms.duplicate(true),
		"completed_shrines": _explore_completed_shrines.duplicate(true),
		"asked_questions": _explore_asked_questions.duplicate(true),
	})


func _flush_explore_save() -> void:
	if _explore_save_dirty:
		_save_explore_progress(true)


func _on_reset_island_progress() -> void:
	if _gd() != null:
		_gd().reset_island_progress()
	if _screen == "explore":
		_start_explore()
		_hud.show_explore_toast("Island Progress Reset!", "Ready for a fresh Numberland adventure!", Color("#F59E0B"))


func _sync_explore_split_screen(split_on: bool) -> void:
	if _screen != "explore" or not is_instance_valid(_explore_world):
		return
	_vp2_container.visible = split_on
	_vp2.render_target_update_mode = SubViewport.UPDATE_ALWAYS if split_on else SubViewport.UPDATE_DISABLED
	_cam2.current = split_on

	if split_on and not _explore_p2_active:
		_explore_p2_active = true
		_explore_p2_id = 2 if _explore_player_id != 2 else 1
		_explore_p2_on_foot = true
		_explore_p2_hopping = false
		_explore_p2_combine_cd = 0.0
		_explore_p2_bounce_cd = 0.0

		var k2_x: float = _explore_kart_pos.x - 4.2
		var k2_z: float = _explore_kart_pos.z
		_explore_p2_kart_pos = Vector3(k2_x, _explore_world.sample_ground_height(k2_x, k2_z), k2_z)
		_explore_p2_kart_yaw = PI
		_explore_p2_kart_vy = 0.0
		_explore_p2_kart_speed = 0.0
		_explore_p2_drift_charge = 0.0
		_explore_p2_drift_tier = 0
		_explore_p2_boost_timer = 0.0
		_explore_p2_walk_vel = Vector3.ZERO

		var night_on: bool = str(_gd_settings().get("atmosphere_theme", "morning")) in ["sunset", "starlight"]
		_explore_p2_kart = NumberblockKart.new(_explore_p2_id)
		_explore_p2_kart.name = "ExploreP2ParkedKart"
		_explore_p2_kart.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
		_racers_root.add_child(_explore_p2_kart)
		_explore_p2_kart.position = _explore_p2_kart_pos
		_explore_p2_kart.rotation.y = _explore_p2_kart_yaw
		_explore_p2_kart.set_driver_occupied(false)
		_explore_p2_kart.set_night_lights(night_on)

		var a2_x: float = _explore_actor_pos.x - 4.2
		var a2_z: float = _explore_actor_pos.z
		_explore_p2_actor_pos = Vector3(a2_x, _explore_world.sample_ground_height(a2_x, a2_z), a2_z)
		_explore_p2_actor_yaw = PI
		_explore_p2_actor_vy = 0.0
		_explore_p2_cam_yaw = PI
		_explore_p2_actor = NumberblockBuilder.new(_explore_p2_id, 0.50)
		_explore_p2_actor.name = "ExploreP2Actor"
		_explore_p2_actor.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
		_racers_root.add_child(_explore_p2_actor)
		_explore_p2_actor.position = _explore_p2_actor_pos
		_explore_p2_actor.rotation.y = _explore_p2_actor_yaw
		_cam2_look_init = false
		_update_explore_p2_camera(0.0)
	elif not split_on and _explore_p2_active:
		_clear_explore_p2_entities()


func _on_education_level_changed(level: String) -> void:
	if _gd() != null:
		_gd().settings["education_level"] = level
		_gd().save_settings()
	_hud.sync_from_settings()
	if _screen != "explore" or not is_instance_valid(_explore_world):
		return
	if _hud.is_explore_puzzle_open() and not _explore_active_puzzle_solved and not _explore_active_target_id.is_empty():
		var weakest: String = _gd().get_weakest_skill(level) if _gd() != null else ""
		var skey: String = ""
		if _explore_active_target_kind == "npc":
			skey = "npc:%s" % _explore_active_target_id
			_explore_active_puzzle = _explore_world.pick_adaptive_npc_puzzle(_explore_active_target_id, level, weakest, _get_asked_ids(skey))
		elif _explore_active_target_kind == "chest":
			_explore_active_puzzle = _explore_world.get_chest_puzzle(_explore_active_target_id, level)
		elif _explore_active_target_kind == "realm-chest":
			_explore_active_puzzle = _explore_world.get_realm_chest_puzzle(_explore_active_target_id, level)
		elif _explore_active_target_kind == "realm-host" and not _explore_active_realm_id.is_empty():
			skey = "realm-host:%s" % _explore_active_realm_id
			_explore_active_puzzle = _explore_world.get_realm_host_puzzle(_explore_active_realm_id, level, _get_asked_ids(skey))
		elif _explore_active_target_kind == "shrine":
			skey = "shrine:%s" % _explore_active_target_id
			_explore_active_puzzle = _explore_world.get_shrine_puzzle(_explore_active_target_id, level, _get_asked_ids(skey))
		_explore_active_puzzle["can_replay"] = (_explore_active_target_kind in ["npc", "shrine", "realm-host"])
		if not skey.is_empty():
			_record_asked_id(skey, _explore_active_puzzle)
		_explore_puz_focus_idx = 0
		_count_along_active = false
		_hud.set_explore_count_along_step(0, 0)
		_speak_active_puzzle_prompt(_explore_active_puzzle)
		_hud.show_explore_puzzle(_explore_active_puzzle, false, "", 0)
		if _explore_active_npc_pos != Vector3.ZERO:
			var mid_p: Vector3 = (_get_explore_focus_pos() + _explore_active_npc_pos) * 0.5
			_explore_world.show_dialogue_blocks(mid_p, _explore_active_puzzle)
	_push_explore_hud()


func _cycle_education_level(dir: int) -> void:
	const ORDER: Array[String] = ["explorer-2-4", "builder-4-6", "master-6-8"]
	var cur: String = str(_gd_settings().get("education_level", "builder-4-6"))
	var idx: int = maxi(0, ORDER.find(cur))
	var next_lvl: String = ORDER[(idx + dir + ORDER.size()) % ORDER.size()]
	_audio.play_sfx("click")
	_on_education_level_changed(next_lvl)


func _read_explore_move_vector() -> Vector2:
	# In 2P Split-Screen Explore, P1 uses WASD + Joy0 ONLY (leaving Arrow keys + Joy1 exclusively for P2!)
	var kx: float = 0.0
	var ky: float = 0.0
	if _explore_p2_active:
		if Input.is_key_pressed(KEY_A): kx -= 1.0
		if Input.is_key_pressed(KEY_D): kx += 1.0
		if Input.is_key_pressed(KEY_W): ky += 1.0
		if Input.is_key_pressed(KEY_S): ky -= 1.0
	else:
		if Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT): kx -= 1.0
		if Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT): kx += 1.0
		if Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP): ky += 1.0
		if Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN): ky -= 1.0

	var out := Vector2(kx, ky)
	var pads: Array[int] = Input.get_connected_joypads()
	var target_pads: Array[int] = [pads[0]] if (_explore_p2_active and not pads.is_empty()) else pads
	for dev_id in target_pads:
		var js: Dictionary = _read_joy_state_for_device(dev_id)
		var lx: float = float(js["lx"])
		var ly: float = float(js["ly"])
		if bool(js["d_left"]): lx = clampf(lx - 1.0, -1.0, 1.0)
		if bool(js["d_right"]): lx = clampf(lx + 1.0, -1.0, 1.0)
		if bool(js["d_up"]): ly = clampf(ly - 1.0, -1.0, 1.0)
		if bool(js["d_down"]): ly = clampf(ly + 1.0, -1.0, 1.0)
		if absf(lx) > absf(out.x): out.x = lx
		if absf(ly) > absf(out.y): out.y = -ly
	if out.length() > 1.0:
		out = out.normalized()
	return out


func _read_explore_p2_move_vector() -> Vector2:
	var kx: float = 0.0
	var ky: float = 0.0
	if Input.is_key_pressed(KEY_LEFT): kx -= 1.0
	if Input.is_key_pressed(KEY_RIGHT): kx += 1.0
	if Input.is_key_pressed(KEY_UP): ky += 1.0
	if Input.is_key_pressed(KEY_DOWN): ky -= 1.0

	var out := Vector2(kx, ky)
	var pads: Array[int] = Input.get_connected_joypads()
	if pads.size() >= 2:
		var js: Dictionary = _read_joy_state_for_device(pads[1])
		var lx: float = float(js["lx"])
		var ly: float = float(js["ly"])
		if bool(js["d_left"]): lx = clampf(lx - 1.0, -1.0, 1.0)
		if bool(js["d_right"]): lx = clampf(lx + 1.0, -1.0, 1.0)
		if bool(js["d_up"]): ly = clampf(ly - 1.0, -1.0, 1.0)
		if bool(js["d_down"]): ly = clampf(ly + 1.0, -1.0, 1.0)
		if absf(lx) > absf(out.x): out.x = lx
		if absf(ly) > absf(out.y): out.y = -ly
	if out.length() > 1.0:
		out = out.normalized()
	return out


func _update_explore(dt: float) -> void:
	if not is_instance_valid(_explore_world):
		return
	_explore_elapsed += dt
	_explore_combine_cooldown = maxf(0.0, _explore_combine_cooldown - dt)
	_explore_bounce_cooldown = maxf(0.0, _explore_bounce_cooldown - dt)
	_explore_p2_combine_cd = maxf(0.0, _explore_p2_combine_cd - dt)
	_explore_p2_bounce_cd = maxf(0.0, _explore_p2_bounce_cd - dt)
	if _explore_save_dirty:
		_explore_save_timer -= dt
		if _explore_save_timer <= 0.0:
			_save_explore_progress(true)

	_handle_explore_hotkeys()
	_update_count_along(dt)

	var modal_open: bool = _hud.is_explore_puzzle_open() or _hud.is_explore_morph_blocking() or _explore_world_map_open
	var move_v: Vector2 = Vector2.ZERO if modal_open else _read_explore_move_vector()

	if _explore_hopping:
		_explore_hop_t += dt
		var u: float = clampf(_explore_hop_t / _explore_hop_dur, 0.0, 1.0)
		if is_instance_valid(_explore_actor):
			var arc_y: float = sin(u * PI) * 2.15
			_explore_actor.global_position = _explore_hop_start.lerp(_explore_hop_end, u) + Vector3(0.0, arc_y, 0.0)
			_explore_actor.set_anim_state("hop")
			_explore_actor.update_anim(dt, 0.85, 0.0)
		if u >= 1.0:
			_explore_hopping = false
			if _explore_hop_into_kart:
				_explore_on_foot = false
				if is_instance_valid(_explore_actor):
					_explore_actor.visible = false
				if is_instance_valid(_explore_kart):
					_explore_kart.set_driver_occupied(true)
					_explore_kart.trigger_transform_pop()
			else:
				_explore_on_foot = true
				_explore_actor_pos = _explore_hop_end
				if is_instance_valid(_explore_actor):
					_explore_actor.visible = true
					_explore_actor.position = _explore_actor_pos
					_explore_actor.set_anim_state("idle")
	elif _explore_on_foot:
		_step_explore_on_foot(dt, move_v, modal_open)
	else:
		_step_explore_kart(dt, move_v, modal_open)

	if _explore_p2_active:
		_update_explore_p2(dt, modal_open)
		_update_explore_p2_camera(dt)

	var p_pos: Vector3 = _get_explore_focus_pos()
	_explore_world.update_world(dt, _explore_elapsed, p_pos, _explore_befriended, _get_combined_chests(), _explore_completed_shrines, _get_combined_pads())
	_check_explore_blob_collection(p_pos)
	_check_explore_buddy_combine()
	_check_explore_weight_pads()
	_update_explore_proximity(p_pos)
	_update_explore_realm_arrival(p_pos)
	_push_explore_hud()


func _speak_active_puzzle_prompt(puzzle: Dictionary) -> void:
	if puzzle.is_empty() or not is_instance_valid(_audio):
		return
	var speaker_num: int = clampi(int(puzzle.get("speaker_number", 4)), 1, 20)
	var greeting: String = str(puzzle.get("greeting", "")).strip_edges()
	var prompt_txt: String = str(puzzle.get("prompt", "")).strip_edges()
	var full_speech: String = prompt_txt if greeting.is_empty() else ("%s %s" % [greeting, prompt_txt])
	_audio.speak_character_prompt(speaker_num, full_speech)


func _update_count_along(dt: float) -> void:
	if not _count_along_active or not is_instance_valid(_explore_world):
		return
	_count_along_timer -= dt
	if _count_along_timer > 0.0:
		return
	if _count_along_step < _count_along_total:
		_count_along_step += 1
		_count_along_timer = 0.56
		_audio.play_number(clampi(_count_along_step, 1, 20))
		_hud.set_explore_count_along_step(_count_along_step, _count_along_total)
		_explore_world.highlight_dialogue_block(_count_along_step - 1)
	else:
		_count_along_active = false
		_count_along_step = 0
		_hud.set_explore_count_along_step(0, 0)
		_explore_world.highlight_dialogue_block(-1)


func _on_explore_speak_prompt() -> void:
	if _screen != "explore" or _explore_active_puzzle.is_empty():
		return
	var speaker_num: int = clampi(int(_explore_active_puzzle.get("speaker_number", 4)), 1, 20)
	if not _explore_active_puzzle_solved:
		_speak_active_puzzle_prompt(_explore_active_puzzle)
		return
	var lnum: int = int(_explore_active_puzzle.get("left_num", 1))
	var rnum: int = int(_explore_active_puzzle.get("right_num", 0))
	var tot: int = int(_explore_active_puzzle.get("total_num", 1))
	var vkind: String = str(_explore_active_puzzle.get("visual_kind", "combine"))
	if vkind in ["combine", "place-value"] and rnum > 0:
		_audio.play_equation_voice(clampi(lnum, 1, 20), "+", clampi(rnum, 1, 20), clampi(tot, 1, 20))
	elif vkind == "take-away" and rnum > 0:
		_audio.play_equation_voice(clampi(lnum, 1, 20), "-", clampi(rnum, 1, 20), clampi(int(_explore_active_puzzle.get("correct_choice", 1)), 1, 20))
	else:
		_audio.speak_character_celebration(speaker_num, str(_explore_active_puzzle.get("celebration", "Awesome!")))


func _on_explore_count_along() -> void:
	if _screen != "explore" or _explore_active_puzzle.is_empty():
		return
	var tot: int = int(_explore_active_puzzle.get("manipulative_target", _explore_active_puzzle.get("total_num", 5)))
	var vkind: String = str(_explore_active_puzzle.get("visual_kind", "combine"))
	if vkind == "ten-frame":
		tot = 10
	elif vkind == "dice-dots":
		tot = int(_explore_active_puzzle.get("left_num", 6))
	elif vkind == "fair-share":
		tot = int(_explore_active_puzzle.get("right_num", 3))
	_count_along_total = clampi(tot, 1, 16)
	_count_along_step = 0
	_count_along_timer = 0.05
	_count_along_active = true


func _handle_explore_hotkeys() -> void:
	var e_down: bool = Input.is_key_pressed(KEY_E) or Input.is_key_pressed(KEY_ENTER) or Input.is_key_pressed(KEY_KP_ENTER)
	var f_down: bool = Input.is_key_pressed(KEY_F)
	var c_down: bool = Input.is_key_pressed(KEY_C)
	var x_down: bool = Input.is_key_pressed(KEY_X)
	var v_down: bool = Input.is_key_pressed(KEY_V)
	var g_down: bool = Input.is_key_pressed(KEY_G)
	var sp_down: bool = Input.is_key_pressed(KEY_SPACE)
	var k1: bool = Input.is_key_pressed(KEY_1)
	var k2: bool = Input.is_key_pressed(KEY_2)
	var k3: bool = Input.is_key_pressed(KEY_3)
	var k4: bool = Input.is_key_pressed(KEY_4)

	var e_just: bool = e_down and not _exp_prev_e
	var f_just: bool = f_down and not _exp_prev_f
	var c_just: bool = c_down and not _exp_prev_c
	var x_just: bool = x_down and not _exp_prev_x
	var v_just: bool = v_down and not _exp_prev_v
	var g_just: bool = g_down and not _exp_prev_g
	var sp_just: bool = sp_down and not _exp_prev_space

	if _hud.is_explore_puzzle_open():
		if _explore_active_puzzle_solved:
			if e_just or sp_just:
				_on_explore_close_puzzle()
		elif not _hud.is_explore_puzzle_minimized():
			if k1 and not _exp_prev_1:
				_on_explore_answer_puzzle(_hud.get_explore_puzzle_choice_value(0))
			elif k2 and not _exp_prev_2:
				_on_explore_answer_puzzle(_hud.get_explore_puzzle_choice_value(1))
			elif k3 and not _exp_prev_3:
				_on_explore_answer_puzzle(_hud.get_explore_puzzle_choice_value(2))
			elif k4 and not _exp_prev_4:
				_on_explore_answer_puzzle(_hud.get_explore_puzzle_choice_value(3))
	elif _hud.is_explore_morph_blocking() or _explore_world_map_open:
		pass
	else:
		if e_just:
			_on_explore_interact()
		if f_just:
			_on_explore_toggle_vehicle()
		if c_just:
			_summon_explore_kart()
		if x_just:
			_on_explore_split()
		if v_just:
			_on_explore_reshape(0, 0)
		if g_just:
			_on_explore_team_combine()
		if sp_just:
			_explore_trigger_jump()

	_exp_prev_e = e_down
	_exp_prev_f = f_down
	_exp_prev_c = c_down
	_exp_prev_x = x_down
	_exp_prev_v = v_down
	_exp_prev_g = g_down
	_exp_prev_space = sp_down
	_exp_prev_1 = k1
	_exp_prev_2 = k2
	_exp_prev_3 = k3
	_exp_prev_4 = k4

	if _explore_p2_active and not _hud.is_explore_puzzle_open() and not _hud.is_explore_morph_blocking() and not _explore_world_map_open:
		var pads: Array[int] = Input.get_connected_joypads()
		var j2_a: bool = false
		var j2_b: bool = false
		if pads.size() >= 2:
			var js2: Dictionary = _read_joy_state_for_device(pads[1])
			j2_a = bool(js2["a"])
			j2_b = bool(js2["b"])
		var p2_hop_down: bool = Input.is_key_pressed(KEY_SLASH) or _exp_p2_rctrl_down or j2_a
		var p2_jump_down: bool = Input.is_key_pressed(KEY_PERIOD) or j2_b
		if p2_hop_down and not _exp_p2_prev_hop:
			_on_explore_p2_toggle_vehicle()
		if p2_jump_down and not _exp_p2_prev_jump:
			_explore_p2_trigger_jump()
		_exp_p2_prev_hop = p2_hop_down
		_exp_p2_prev_jump = p2_jump_down


func _explore_trigger_jump() -> void:
	if _explore_hopping or not is_instance_valid(_explore_world):
		return
	if _explore_on_foot:
		var gy: float = _explore_world.sample_ground_height(_explore_actor_pos.x, _explore_actor_pos.z)
		if _explore_actor_pos.y <= gy + 0.14:
			_explore_actor_vy = 9.6
			_audio.play_sfx("jump")
	else:
		var gy: float = _explore_world.sample_ground_height(_explore_kart_pos.x, _explore_kart_pos.z)
		if _explore_kart_pos.y <= gy + 0.14:
			_explore_kart_vy = 8.8
			_audio.play_sfx("jump")


func _explore_p2_trigger_jump() -> void:
	if not _explore_p2_active or _explore_p2_hopping or not is_instance_valid(_explore_world):
		return
	if _explore_p2_on_foot:
		var gy: float = _explore_world.sample_ground_height(_explore_p2_actor_pos.x, _explore_p2_actor_pos.z)
		if _explore_p2_actor_pos.y <= gy + 0.14:
			_explore_p2_actor_vy = 9.6
			_audio.play_sfx("jump")
	else:
		var gy: float = _explore_world.sample_ground_height(_explore_p2_kart_pos.x, _explore_p2_kart_pos.z)
		if _explore_p2_kart_pos.y <= gy + 0.14:
			_explore_p2_kart_vy = 8.8
			_audio.play_sfx("jump")


func _compute_nearby_look_yaw(actor_pos: Vector3, actor_yaw: float) -> float:
	if not is_instance_valid(_explore_world):
		return 0.0
	var best_d: float = 9.5
	var best_pos: Vector3 = Vector3.ZERO
	var found: bool = false
	for e in _explore_world.npcs:
		var np: Vector3 = e["pos"] as Vector3
		var d: float = Vector2(actor_pos.x - np.x, actor_pos.z - np.z).length()
		if d < best_d:
			best_d = d
			best_pos = np
			found = true
	for c in _explore_world.chests:
		var cp: Vector3 = c["pos"] as Vector3
		var d: float = Vector2(actor_pos.x - cp.x, actor_pos.z - cp.z).length()
		if d < best_d:
			best_d = d
			best_pos = cp
			found = true
	for b in _explore_world.buddies:
		var bn: Node3D = b.get("node") as Node3D
		if not is_instance_valid(bn):
			continue
		var bp: Vector3 = bn.position
		var d: float = Vector2(actor_pos.x - bp.x, actor_pos.z - bp.z).length()
		if d < best_d:
			best_d = d
			best_pos = bp
			found = true
	if not found:
		return 0.0
	var to_target: float = atan2(best_pos.x - actor_pos.x, best_pos.z - actor_pos.z)
	return angle_difference(actor_yaw, to_target)


func _step_explore_on_foot(dt: float, move_v: Vector2, modal_open: bool) -> void:
	var cam_fwd := Vector3(sin(_explore_cam_yaw), 0.0, cos(_explore_cam_yaw)).normalized()
	var cam_right := cam_fwd.cross(Vector3.UP).normalized()
	var sprint: bool = Input.is_key_pressed(KEY_SHIFT)
	var max_walk: float = 12.6 if sprint else 9.0

	# B14: Smooth acceleration & deceleration ramp instead of jerky instant start/stop!
	var move_len: float = move_v.length()
	var target_vel := Vector3.ZERO
	if move_len > 0.06 and not modal_open:
		var wish: Vector3 = (cam_right * move_v.x + cam_fwd * move_v.y).normalized()
		target_vel = wish * (max_walk * minf(1.0, move_len))
		_explore_walk_vel = _explore_walk_vel.move_toward(target_vel, 38.0 * dt)
	else:
		_explore_walk_vel = _explore_walk_vel.move_toward(Vector3.ZERO, 30.0 * dt)

	var cur_speed: float = Vector2(_explore_walk_vel.x, _explore_walk_vel.z).length()
	if cur_speed > 0.05:
		_explore_actor_pos.x += _explore_walk_vel.x * dt
		_explore_actor_pos.z += _explore_walk_vel.z * dt
		_explore_actor_pos = _clamp_island_xz(_explore_actor_pos)
		var move_dir := Vector3(_explore_walk_vel.x, 0.0, _explore_walk_vel.z).normalized()
		_explore_actor_yaw = lerp_angle(_explore_actor_yaw, atan2(move_dir.x, move_dir.z), clampf(dt * 13.0, 0.0, 1.0))

		var ramp_info: Dictionary = _explore_world.check_ramp_boost(_explore_actor_pos.x, _explore_actor_pos.z, move_dir, cur_speed)
		if bool(ramp_info.get("at_lip", false)) and _explore_actor_vy <= 0.5:
			_explore_actor_vy = 9.2
			_audio.play_sfx("jump")

	var gy: float = _explore_world.sample_ground_height(_explore_actor_pos.x, _explore_actor_pos.z)
	var bounce_v: float = _explore_world.check_bounce_pad_at(_explore_actor_pos.x, _explore_actor_pos.z)
	if bounce_v > 0.0 and _explore_bounce_cooldown <= 0.0 and _explore_actor_vy <= 0.6 and _explore_actor_pos.y <= gy + 0.35:
		_explore_actor_vy = bounce_v
		_explore_bounce_cooldown = 0.45
		_audio.play_sfx("jump")

	_explore_actor_vy -= 26.0 * dt
	_explore_actor_pos.y += _explore_actor_vy * dt
	var airborne: bool = false
	if _explore_actor_pos.y <= gy:
		_explore_actor_pos.y = gy
		_explore_actor_vy = 0.0
	else:
		airborne = true

	if is_instance_valid(_explore_actor):
		_explore_actor.position = _explore_actor_pos
		_explore_actor.rotation.y = _explore_actor_yaw
		var anim: String = "idle"
		if airborne:
			anim = "hop"
		elif cur_speed > 0.5:
			anim = "walk"
		elif _explore_prompt_kind == "talk-npc":
			anim = "wave"
		_explore_actor.set_anim_state(anim)
		_explore_actor.set_look_yaw(_compute_nearby_look_yaw(_explore_actor_pos, _explore_actor_yaw))
		_explore_actor.update_anim(dt, cur_speed / 9.0, 0.0)

	if is_instance_valid(_explore_kart):
		_explore_kart.set_boost_visual(false, dt)
		_explore_kart.set_drift_visual(0, false)
		_explore_kart.update_visuals(dt, 0.0, 0.0, {}, false, "idle")
	_audio.update_engine(0.0, false, false, 0.0, false)


func _step_explore_kart(dt: float, move_v: Vector2, modal_open: bool) -> void:
	var throttle: float = 0.0 if modal_open else move_v.y
	var steer: float = 0.0 if modal_open else move_v.x
	var drift_held: bool = false
	if not modal_open:
		drift_held = Input.is_key_pressed(KEY_SHIFT)
		var pads: Array[int] = Input.get_connected_joypads()
		var t_pads: Array[int] = [pads[0]] if (_explore_p2_active and not pads.is_empty()) else pads
		for dev_id in t_pads:
			var js: Dictionary = _read_joy_state_for_device(dev_id)
			if bool(js["b"]) or bool(js["r1"]) or bool(js["r2"]):
				drift_held = true
				break

	if _explore_boost_timer > 0.0:
		_explore_boost_timer = maxf(0.0, _explore_boost_timer - dt)

	var boosting: bool = _explore_boost_timer > 0.0
	var target_max: float = 31.5 if boosting else 22.5
	if throttle > 0.08:
		_explore_kart_speed = move_toward(_explore_kart_speed, target_max * throttle, (24.0 if boosting else 16.5) * dt)
	elif throttle < -0.08:
		_explore_kart_speed = move_toward(_explore_kart_speed, -9.5 * absf(throttle), 24.0 * dt)
	else:
		_explore_kart_speed = move_toward(_explore_kart_speed, 0.0, 12.5 * dt)

	var is_drifting: bool = drift_held and absf(steer) > 0.22 and _explore_kart_speed > 7.5
	if is_drifting:
		_explore_drift_charge += dt
		if _explore_drift_charge > 2.0:
			_explore_drift_tier = 3
		elif _explore_drift_charge > 1.1:
			_explore_drift_tier = 2
		elif _explore_drift_charge > 0.42:
			_explore_drift_tier = 1
		else:
			_explore_drift_tier = 0
	else:
		if _explore_drift_tier > 0:
			_explore_boost_timer = maxf(_explore_boost_timer, 0.9 + float(_explore_drift_tier) * 0.45)
			_audio.play_sfx("boost")
		_explore_drift_charge = 0.0
		_explore_drift_tier = 0

	var turn_factor: float = clampf(absf(_explore_kart_speed) / 4.5, 0.35, 1.0)
	if _explore_kart_speed < -0.5:
		turn_factor = -turn_factor
	var drift_mult: float = 1.28 if is_drifting else 1.0
	_explore_kart_yaw -= steer * 2.25 * turn_factor * drift_mult * dt

	var kfwd := Vector3(sin(_explore_kart_yaw), 0.0, cos(_explore_kart_yaw)).normalized()
	_explore_kart_pos.x += kfwd.x * _explore_kart_speed * dt
	_explore_kart_pos.z += kfwd.z * _explore_kart_speed * dt
	_explore_kart_pos = _clamp_island_xz(_explore_kart_pos)

	var gy: float = _explore_world.sample_ground_height(_explore_kart_pos.x, _explore_kart_pos.z)
	var ramp_info: Dictionary = _explore_world.check_ramp_boost(_explore_kart_pos.x, _explore_kart_pos.z, kfwd, _explore_kart_speed)
	if bool(ramp_info.get("at_lip", false)) and _explore_kart_vy <= 1.0 and _explore_kart_pos.y <= gy + 0.45:
		_explore_kart_vy = 11.4
		_explore_boost_timer = maxf(_explore_boost_timer, 1.5)
		_audio.play_sfx("jump")

	var bounce_v: float = _explore_world.check_bounce_pad_at(_explore_kart_pos.x, _explore_kart_pos.z)
	if bounce_v > 0.0 and _explore_bounce_cooldown <= 0.0 and _explore_kart_vy <= 1.0 and _explore_kart_pos.y <= gy + 0.45:
		_explore_kart_vy = bounce_v * 0.92
		_explore_boost_timer = maxf(_explore_boost_timer, 1.2)
		_explore_bounce_cooldown = 0.45
		_audio.play_sfx("jump")

	_explore_kart_vy -= 24.0 * dt
	_explore_kart_pos.y += _explore_kart_vy * dt
	var airborne: bool = false
	if _explore_kart_pos.y <= gy:
		_explore_kart_pos.y = gy
		_explore_kart_vy = 0.0
	else:
		airborne = true

	var ahead := Vector3(_explore_kart_pos.x + kfwd.x * 1.1, 0.0, _explore_kart_pos.z + kfwd.z * 1.1)
	var ahead_y: float = _explore_world.sample_ground_height(ahead.x, ahead.z)
	var slope_pitch: float = -atan2(ahead_y - gy, 1.1) if not airborne else clampf(-_explore_kart_vy * 0.028, -0.25, 0.25)

	_explore_actor_pos = _explore_kart_pos
	_explore_actor_yaw = _explore_kart_yaw

	if is_instance_valid(_explore_kart):
		_explore_kart.position = _explore_kart_pos
		_explore_kart.rotation.y = _explore_kart_yaw
		var anim_s: String = "boost" if boosting else ("drift" if is_drifting else ("airborne" if airborne else ("racing" if absf(_explore_kart_speed) > 0.6 else "idle")))
		_explore_kart.set_boost_visual(boosting, dt)
		_explore_kart.set_drift_visual(_explore_drift_tier, is_drifting)
		_explore_kart.update_visuals(dt, _explore_kart_speed, steer, {"pitch": slope_pitch}, airborne, anim_s)

	if not _explore_rmb_dragging and absf(_explore_kart_speed) > 1.2:
		_explore_cam_yaw = lerp_angle(_explore_cam_yaw, _explore_kart_yaw, clampf(dt * 4.2, 0.0, 1.0))

	_audio.update_engine(absf(_explore_kart_speed), boosting, airborne, 0.55 if is_drifting else 0.0, absf(_explore_kart_speed) > 0.6)


func _update_explore_p2(dt: float, modal_open: bool) -> void:
	var move_v: Vector2 = Vector2.ZERO if modal_open else _read_explore_p2_move_vector()
	if _explore_p2_hopping:
		_explore_p2_hop_t += dt
		var u: float = clampf(_explore_p2_hop_t / _explore_hop_dur, 0.0, 1.0)
		if is_instance_valid(_explore_p2_actor):
			var arc_y: float = sin(u * PI) * 2.15
			_explore_p2_actor.global_position = _explore_p2_hop_start.lerp(_explore_p2_hop_end, u) + Vector3(0.0, arc_y, 0.0)
			_explore_p2_actor.set_anim_state("hop")
			_explore_p2_actor.update_anim(dt, 0.85, 0.0)
		if u >= 1.0:
			_explore_p2_hopping = false
			if _explore_p2_hop_into_kart:
				_explore_p2_on_foot = false
				if is_instance_valid(_explore_p2_actor):
					_explore_p2_actor.visible = false
				if is_instance_valid(_explore_p2_kart):
					_explore_p2_kart.set_driver_occupied(true)
					_explore_p2_kart.trigger_transform_pop()
			else:
				_explore_p2_on_foot = true
				_explore_p2_actor_pos = _explore_p2_hop_end
				if is_instance_valid(_explore_p2_actor):
					_explore_p2_actor.visible = true
					_explore_p2_actor.position = _explore_p2_actor_pos
					_explore_p2_actor.set_anim_state("idle")
		return

	if _explore_p2_on_foot:
		var cam_fwd := Vector3(sin(_explore_p2_cam_yaw), 0.0, cos(_explore_p2_cam_yaw)).normalized()
		var cam_right := cam_fwd.cross(Vector3.UP).normalized()
		var move_len: float = move_v.length()
		var target_v2 := Vector3.ZERO
		if move_len > 0.06 and not modal_open:
			var wish: Vector3 = (cam_right * move_v.x + cam_fwd * move_v.y).normalized()
			target_v2 = wish * (9.2 * minf(1.0, move_len))
			_explore_p2_walk_vel = _explore_p2_walk_vel.move_toward(target_v2, 38.0 * dt)
		else:
			_explore_p2_walk_vel = _explore_p2_walk_vel.move_toward(Vector3.ZERO, 30.0 * dt)
		var cur_speed: float = Vector2(_explore_p2_walk_vel.x, _explore_p2_walk_vel.z).length()
		if cur_speed > 0.05:
			_explore_p2_actor_pos.x += _explore_p2_walk_vel.x * dt
			_explore_p2_actor_pos.z += _explore_p2_walk_vel.z * dt
			_explore_p2_actor_pos = _clamp_island_xz(_explore_p2_actor_pos)
			var mdir2 := Vector3(_explore_p2_walk_vel.x, 0.0, _explore_p2_walk_vel.z).normalized()
			_explore_p2_actor_yaw = lerp_angle(_explore_p2_actor_yaw, atan2(mdir2.x, mdir2.z), clampf(dt * 13.0, 0.0, 1.0))
			var p2_ramp_f: Dictionary = _explore_world.check_ramp_boost(_explore_p2_actor_pos.x, _explore_p2_actor_pos.z, mdir2, cur_speed)
			if bool(p2_ramp_f.get("at_lip", false)) and _explore_p2_actor_vy <= 0.5:
				_explore_p2_actor_vy = 9.2
				_audio.play_sfx("jump")

		var gy: float = _explore_world.sample_ground_height(_explore_p2_actor_pos.x, _explore_p2_actor_pos.z)
		var bounce_v: float = _explore_world.check_bounce_pad_at(_explore_p2_actor_pos.x, _explore_p2_actor_pos.z)
		if bounce_v > 0.0 and _explore_p2_bounce_cd <= 0.0 and _explore_p2_actor_vy <= 0.6 and _explore_p2_actor_pos.y <= gy + 0.35:
			_explore_p2_actor_vy = bounce_v
			_explore_p2_bounce_cd = 0.45
			_audio.play_sfx("jump")

		_explore_p2_actor_vy -= 26.0 * dt
		_explore_p2_actor_pos.y += _explore_p2_actor_vy * dt
		var airborne: bool = false
		if _explore_p2_actor_pos.y <= gy:
			_explore_p2_actor_pos.y = gy
			_explore_p2_actor_vy = 0.0
		else:
			airborne = true

		if is_instance_valid(_explore_p2_actor):
			_explore_p2_actor.position = _explore_p2_actor_pos
			_explore_p2_actor.rotation.y = _explore_p2_actor_yaw
			var anim: String = "hop" if airborne else ("walk" if cur_speed > 0.5 else "idle")
			_explore_p2_actor.set_anim_state(anim)
			_explore_p2_actor.set_look_yaw(_compute_nearby_look_yaw(_explore_p2_actor_pos, _explore_p2_actor_yaw))
			_explore_p2_actor.update_anim(dt, cur_speed / 9.0, 0.0)
		if is_instance_valid(_explore_p2_kart):
			_explore_p2_kart.set_boost_visual(false, dt)
			_explore_p2_kart.set_drift_visual(0, false)
			_explore_p2_kart.update_visuals(dt, 0.0, 0.0, {}, false, "idle")
	else:
		# P2 Explore Kart full parity: 3-tier drift mini-turbo, ramp launch, & slope pitch!
		var throttle: float = 0.0 if modal_open else move_v.y
		var steer: float = 0.0 if modal_open else move_v.x
		var p2_drift_held: bool = false
		if not modal_open:
			p2_drift_held = Input.is_key_pressed(KEY_COMMA) or Input.is_key_pressed(KEY_K)
			var pads2: Array[int] = Input.get_connected_joypads()
			if pads2.size() >= 2:
				var js2_d: Dictionary = _read_joy_state_for_device(pads2[1])
				if bool(js2_d["b"]) or bool(js2_d["r1"]) or bool(js2_d["r2"]):
					p2_drift_held = true

		if _explore_p2_boost_timer > 0.0:
			_explore_p2_boost_timer = maxf(0.0, _explore_p2_boost_timer - dt)
		var boosting: bool = _explore_p2_boost_timer > 0.0
		var target_max: float = 31.5 if boosting else 22.5
		if throttle > 0.08:
			_explore_p2_kart_speed = move_toward(_explore_p2_kart_speed, target_max * throttle, (24.0 if boosting else 16.5) * dt)
		elif throttle < -0.08:
			_explore_p2_kart_speed = move_toward(_explore_p2_kart_speed, -9.5 * absf(throttle), 24.0 * dt)
		else:
			_explore_p2_kart_speed = move_toward(_explore_p2_kart_speed, 0.0, 12.5 * dt)

		var p2_drifting: bool = p2_drift_held and absf(steer) > 0.22 and _explore_p2_kart_speed > 7.5
		if p2_drifting:
			_explore_p2_drift_charge += dt
			if _explore_p2_drift_charge > 2.0:
				_explore_p2_drift_tier = 3
			elif _explore_p2_drift_charge > 1.1:
				_explore_p2_drift_tier = 2
			elif _explore_p2_drift_charge > 0.42:
				_explore_p2_drift_tier = 1
			else:
				_explore_p2_drift_tier = 0
		else:
			if _explore_p2_drift_tier > 0:
				_explore_p2_boost_timer = maxf(_explore_p2_boost_timer, 0.9 + float(_explore_p2_drift_tier) * 0.45)
				_audio.play_sfx("boost")
				_rumble_controllers(0.35 + float(_explore_p2_drift_tier) * 0.10, 0.25, 0.14, 1)
			_explore_p2_drift_charge = 0.0
			_explore_p2_drift_tier = 0

		var tf: float = clampf(absf(_explore_p2_kart_speed) / 4.5, 0.35, 1.0)
		if _explore_p2_kart_speed < -0.5:
			tf = -tf
		var drift_mult2: float = 1.28 if p2_drifting else 1.0
		_explore_p2_kart_yaw -= steer * 2.25 * tf * drift_mult2 * dt
		var kfwd := Vector3(sin(_explore_p2_kart_yaw), 0.0, cos(_explore_p2_kart_yaw)).normalized()
		_explore_p2_kart_pos.x += kfwd.x * _explore_p2_kart_speed * dt
		_explore_p2_kart_pos.z += kfwd.z * _explore_p2_kart_speed * dt
		_explore_p2_kart_pos = _clamp_island_xz(_explore_p2_kart_pos)

		var gy: float = _explore_world.sample_ground_height(_explore_p2_kart_pos.x, _explore_p2_kart_pos.z)
		var ramp_p2: Dictionary = _explore_world.check_ramp_boost(_explore_p2_kart_pos.x, _explore_p2_kart_pos.z, kfwd, _explore_p2_kart_speed)
		if bool(ramp_p2.get("at_lip", false)) and _explore_p2_kart_vy <= 1.0 and _explore_p2_kart_pos.y <= gy + 0.45:
			_explore_p2_kart_vy = 11.4
			_explore_p2_boost_timer = maxf(_explore_p2_boost_timer, 1.5)
			_audio.play_sfx("jump")

		var bounce_v: float = _explore_world.check_bounce_pad_at(_explore_p2_kart_pos.x, _explore_p2_kart_pos.z)
		if bounce_v > 0.0 and _explore_p2_bounce_cd <= 0.0 and _explore_p2_kart_vy <= 1.0 and _explore_p2_kart_pos.y <= gy + 0.45:
			_explore_p2_kart_vy = bounce_v * 0.92
			_explore_p2_boost_timer = maxf(_explore_p2_boost_timer, 1.2)
			_explore_p2_bounce_cd = 0.45
			_audio.play_sfx("jump")

		_explore_p2_kart_vy -= 24.0 * dt
		_explore_p2_kart_pos.y += _explore_p2_kart_vy * dt
		var airborne: bool = false
		if _explore_p2_kart_pos.y <= gy:
			_explore_p2_kart_pos.y = gy
			_explore_p2_kart_vy = 0.0
		else:
			airborne = true

		var ahead2 := Vector3(_explore_p2_kart_pos.x + kfwd.x * 1.1, 0.0, _explore_p2_kart_pos.z + kfwd.z * 1.1)
		var ahead2_y: float = _explore_world.sample_ground_height(ahead2.x, ahead2.z)
		var slope_pitch2: float = -atan2(ahead2_y - gy, 1.1) if not airborne else clampf(-_explore_p2_kart_vy * 0.028, -0.25, 0.25)

		_explore_p2_actor_pos = _explore_p2_kart_pos
		_explore_p2_actor_yaw = _explore_p2_kart_yaw
		if is_instance_valid(_explore_p2_kart):
			_explore_p2_kart.position = _explore_p2_kart_pos
			_explore_p2_kart.rotation.y = _explore_p2_kart_yaw
			var anim_s: String = "boost" if boosting else ("drift" if p2_drifting else ("airborne" if airborne else ("racing" if absf(_explore_p2_kart_speed) > 0.6 else "idle")))
			_explore_p2_kart.set_boost_visual(boosting, dt)
			_explore_p2_kart.set_drift_visual(_explore_p2_drift_tier, p2_drifting)
			_explore_p2_kart.update_visuals(dt, _explore_p2_kart_speed, steer, {"pitch": slope_pitch2}, airborne, anim_s)
		if absf(_explore_p2_kart_speed) > 1.2:
			_explore_p2_cam_yaw = lerp_angle(_explore_p2_cam_yaw, _explore_p2_kart_yaw, clampf(dt * 4.2, 0.0, 1.0))

	# P2 Golden Blob collection
	var p2_pos: Vector3 = _explore_p2_actor_pos if _explore_p2_on_foot else _explore_p2_kart_pos
	_check_explore_blob_collection(p2_pos)


func _on_explore_p2_toggle_vehicle() -> void:
	if _screen != "explore" or not _explore_p2_active or not is_instance_valid(_explore_world) or _explore_p2_hopping:
		return
	if _explore_p2_on_foot:
		var kd: float = Vector2(_explore_p2_actor_pos.x - _explore_p2_kart_pos.x, _explore_p2_actor_pos.z - _explore_p2_kart_pos.z).length()
		if kd > 6.5:
			var right_v := Vector3(cos(_explore_p2_actor_yaw), 0.0, -sin(_explore_p2_actor_yaw)).normalized()
			var target_p: Vector3 = _clamp_island_xz(_explore_p2_actor_pos + right_v * 3.0)
			target_p.y = _explore_world.sample_ground_height(target_p.x, target_p.z)
			_explore_p2_kart_pos = target_p
			_explore_p2_kart_yaw = _explore_p2_actor_yaw
			if is_instance_valid(_explore_p2_kart):
				_explore_p2_kart.position = _explore_p2_kart_pos
				_explore_p2_kart.rotation.y = _explore_p2_kart_yaw
		_explore_p2_hopping = true
		_explore_p2_hop_t = 0.0
		_explore_p2_hop_into_kart = true
		_explore_p2_hop_start = _explore_p2_actor_pos
		_explore_p2_hop_end = _explore_p2_kart_pos + Vector3(0.0, 0.75, 0.0)
		_audio.play_sfx("jump")
	else:
		_explore_p2_kart_speed = 0.0
		_explore_p2_boost_timer = 0.0
		if is_instance_valid(_explore_p2_kart):
			_explore_p2_kart.set_driver_occupied(false)
			_explore_p2_kart.set_boost_visual(false, 0.016)
		var side_v := Vector3(cos(_explore_p2_kart_yaw), 0.0, -sin(_explore_p2_kart_yaw)).normalized()
		var land_p: Vector3 = _clamp_island_xz(_explore_p2_kart_pos + side_v * 2.6)
		land_p.y = _explore_world.sample_ground_height(land_p.x, land_p.z)
		_explore_p2_actor_pos = _explore_p2_kart_pos + Vector3(0.0, 0.7, 0.0)
		_explore_p2_actor_yaw = _explore_p2_kart_yaw
		if is_instance_valid(_explore_p2_actor):
			_explore_p2_actor.position = _explore_p2_actor_pos
			_explore_p2_actor.rotation.y = _explore_p2_actor_yaw
			_explore_p2_actor.visible = true
		_explore_p2_hopping = true
		_explore_p2_hop_t = 0.0
		_explore_p2_hop_into_kart = false
		_explore_p2_hop_start = _explore_p2_actor_pos
		_explore_p2_hop_end = land_p
		_audio.play_sfx("jump")


func _clamp_island_xz(pos: Vector3) -> Vector3:
	if is_instance_valid(_explore_world) and _explore_world.realms.size() > 0:
		var res: Dictionary = _explore_world.clamp_playable_position(pos, _explore_unlocked_realms)
		var br: Dictionary = res.get("blocked_realm", {}) as Dictionary
		if not br.is_empty():
			_explore_pad_feedback = "Help Numberblock %d on Hub Island to unlock %s!" % [int(br["number_id"]), str(br["name"])]
		return res.get("pos", pos) as Vector3
	var r: float = sqrt(pos.x * pos.x + pos.z * pos.z)
	if r > ExploreWorldScript.MAX_PLAYABLE_RADIUS and r > 0.001:
		var scale_f: float = ExploreWorldScript.MAX_PLAYABLE_RADIUS / r
		return Vector3(pos.x * scale_f, pos.y, pos.z * scale_f)
	return pos


func _check_explore_blob_collection(p_pos: Vector3) -> void:
	for i in range(_explore_world.blobs.size()):
		var b: Dictionary = _explore_world.blobs[i]
		if bool(b.get("collected", false)):
			continue
		var rid: String = str(b.get("realm_id", ""))
		if not rid.is_empty() and not bool(_explore_unlocked_realms.get(rid, false)):
			continue
		var bp: Vector3 = b.get("base_pos", Vector3.ZERO) as Vector3
		if Vector2(p_pos.x - bp.x, p_pos.z - bp.z).length() < 2.6:
			_explore_world.collect_blob(i)
			var bid: String = str(b.get("blob_id", "blob-%d" % i))
			_explore_collected_blob_ids[bid] = true
			_explore_blobs = _explore_collected_blob_ids.size()
			_explore_stars += 1
			_grant_explore_xp(15)
			_audio.play_sfx("blob")
			_save_explore_progress()


func _trigger_explore_buddy_combine(buddy_idx: int) -> void:
	if _screen != "explore" or not is_instance_valid(_explore_world):
		return
	var b_entry: Dictionary = _explore_world.buddies[buddy_idx] if (buddy_idx >= 0 and buddy_idx < _explore_world.buddies.size()) else {}
	if b_entry.is_empty():
		return
	var add_n: int = int(b_entry.get("number_id", 1))
	if _explore_player_id + add_n > 20:
		return
	var res_d: Dictionary = _explore_world.consume_buddy(buddy_idx)
	if res_d.is_empty():
		return

	var old_id: int = _explore_player_id
	var new_id: int = old_id + add_n
	_explore_combine_cooldown = 0.95
	_explore_stars += 2
	_grant_explore_xp(25)
	_hud.show_explore_toast("%d + %d = %d!" % [old_id, add_n, new_id], "Combined with a Numberblock friend! +25 XP", Color("#22C55E"))
	_unlock_explore_sticker("friend-combiner", "Friend Combiner Unlocked!", "You combined with a friend on Numberland Island!")

	var apply_morph := func(res_id: int) -> void:
		_explore_player_id = res_id
		_selected_racer = res_id
		_explore_active_cols = 0
		_explore_active_rows = 0
		if is_instance_valid(_explore_actor):
			_explore_actor.build(res_id, 0.50)
		if is_instance_valid(_explore_kart):
			_explore_kart.set_driver(res_id)
		_save_explore_progress()
		_push_explore_hud()

	var use_dramatic: bool = bool(_gd_settings().get("dramatic_slow_mo", true))
	var target_n: Node3D = _explore_actor if _explore_on_foot else _explore_kart
	if use_dramatic and is_instance_valid(_drama) and is_instance_valid(target_n):
		var col: Color = _gd().get_spec(new_id).get("primary_color", Color("#22C55E")) as Color if _gd() != null else Color("#22C55E")
		_drama.trigger_explore_drama({
			"target_node": target_n,
			"left": old_id,
			"right": add_n,
			"result": new_id,
			"buddy_pos": res_d.get("pos", Vector3.ZERO),
			"dramatic": true,
			"split_screen": _explore_p2_active,
			"color": col,
			"title": "%d + %d = %d!" % [old_id, add_n, new_id],
			"subtitle": "Buddy Combine!",
			"on_transform": apply_morph,
		})
	else:
		apply_morph.call(new_id)
		_audio.play_sfx("success")
		_audio.play_equation_voice(old_id, "+", add_n, new_id)


func _check_explore_buddy_combine() -> void:
	if not is_instance_valid(_explore_world):
		return
	if is_instance_valid(_drama) and _drama.is_active():
		return
	var mode: String = str(_gd_settings().get("explore_buddy_collision", "combine"))
	var p1_pos: Vector3 = _get_explore_focus_pos()
	var hit_rad: float = 2.15 if _explore_on_foot else 2.75

	if not _explore_hopping and _explore_combine_cooldown <= 0.0:
		for i in range(_explore_world.buddies.size()):
			var b: Dictionary = _explore_world.buddies[i]
			if bool(b.get("consumed", false)) or not bool(b.get("active", true)) or float(b.get("cooldown", 0.0)) > 0.0:
				continue
			var bn: Node3D = b.get("node") as Node3D
			if not is_instance_valid(bn) or not bn.visible:
				continue
			if Vector2(p1_pos.x - bn.position.x, p1_pos.z - bn.position.z).length() < hit_rad:
				var add_n: int = int(b.get("number_id", 1))
				if mode == "combine":
					if _explore_player_id + add_n <= 20:
						_trigger_explore_buddy_combine(i)
						break
				elif mode == "ask":
					break
				elif mode == "bounce":
					if _explore_world.bounce_buddy(i, bn.position - p1_pos):
						_explore_combine_cooldown = 0.5
						if _explore_on_foot:
							_explore_actor_vy = maxf(_explore_actor_vy, 7.2)
						else:
							var dir_s: float = signf(_explore_kart_speed) if absf(_explore_kart_speed) > 0.2 else 1.0
							_explore_kart_speed = -dir_s * maxf(5.5, absf(_explore_kart_speed) * 0.45)
							_explore_kart_vy = maxf(_explore_kart_vy, 5.2)
						_audio.play_sfx("jump")
						_hud.show_explore_toast("Boing!", "Bounced off Numberblock %d!" % add_n, Color("#38BDF8"))
						break
				elif mode == "wave":
					b["cooldown"] = 2.0
					if bn.has_method("set_anim_state"):
						bn.set_anim_state("wave")
					_explore_combine_cooldown = 0.5
					_audio.play_sfx("count")
					_audio.play_number(add_n)
					_hud.show_explore_toast("Hello Friend!", "Numberblock %d waved hello!" % add_n, Color("#FDE047"))
					break

	var p2_pos: Vector3 = _explore_p2_actor_pos if _explore_p2_on_foot else _explore_p2_kart_pos
	var p2_hit_rad: float = 2.15 if _explore_p2_on_foot else 2.75
	if _explore_p2_active and not _explore_p2_hopping and _explore_p2_combine_cd <= 0.0:
		for i in range(_explore_world.buddies.size()):
			var b2: Dictionary = _explore_world.buddies[i]
			if bool(b2.get("consumed", false)) or not bool(b2.get("active", true)) or float(b2.get("cooldown", 0.0)) > 0.0:
				continue
			var bn2: Node3D = b2.get("node") as Node3D
			if not is_instance_valid(bn2) or not bn2.visible:
				continue
			if Vector2(p2_pos.x - bn2.position.x, p2_pos.z - bn2.position.z).length() < p2_hit_rad:
				var add2: int = int(b2.get("number_id", 1))
				if mode == "combine":
					if _explore_p2_id + add2 <= 20:
						var res2: Dictionary = _explore_world.consume_buddy(i)
						if not res2.is_empty():
							var old2: int = _explore_p2_id
							_explore_p2_id = old2 + add2
							_explore_p2_combine_cd = 0.85
							if is_instance_valid(_explore_p2_actor):
								_explore_p2_actor.build(_explore_p2_id, 0.50)
							if is_instance_valid(_explore_p2_kart):
								_explore_p2_kart.set_driver(_explore_p2_id)
							_explore_stars += 2
							_grant_explore_xp(20)
							_audio.play_sfx("success")
							_hud.show_explore_toast("P2: %d + %d = %d!" % [old2, add2, _explore_p2_id], "Player 2 powered up!", Color("#38BDF8"))
							_save_explore_progress()
							break
				elif mode == "bounce":
					if _explore_world.bounce_buddy(i, bn2.position - p2_pos):
						_explore_p2_combine_cd = 0.5
						if _explore_p2_on_foot:
							_explore_p2_actor_vy = maxf(_explore_p2_actor_vy, 7.2)
						else:
							var dir_s2: float = signf(_explore_p2_kart_speed) if absf(_explore_p2_kart_speed) > 0.2 else 1.0
							_explore_p2_kart_speed = -dir_s2 * maxf(5.5, absf(_explore_p2_kart_speed) * 0.45)
							_explore_p2_kart_vy = maxf(_explore_p2_kart_vy, 5.2)
						_audio.play_sfx("jump")
						break
				elif mode == "wave":
					b2["cooldown"] = 2.0
					if bn2.has_method("set_anim_state"):
						bn2.set_anim_state("wave")
					_explore_p2_combine_cd = 0.5
					_audio.play_sfx("count")
					_audio.play_number(add2)
					break
				elif mode == "ask":
					break


func _on_explore_split() -> void:
	if _screen != "explore" or not is_instance_valid(_explore_world) or _explore_hopping:
		return
	if not _explore_on_foot or _explore_player_id <= 1:
		return
	if _hud.is_explore_puzzle_open() or _hud.is_explore_morph_blocking():
		return
	var old_id: int = _explore_player_id
	var new_id: int = old_id - 1
	_explore_player_id = new_id
	_selected_racer = new_id
	_explore_active_cols = 0
	_explore_active_rows = 0
	_explore_combine_cooldown = 0.9

	var fwd_dir := Vector3(-sin(_explore_actor_yaw), 0.0, -cos(_explore_actor_yaw)).normalized()
	_explore_world.spawn_split_buddy(1, _explore_actor_pos, fwd_dir)
	if is_instance_valid(_explore_actor):
		_explore_actor.build(new_id, 0.50)
	if is_instance_valid(_explore_kart):
		_explore_kart.set_driver(new_id)
	_audio.play_sfx("split")
	_audio.play_equation_voice(old_id, "-", 1, new_id)
	_hud.show_explore_toast("Split! %d − 1 = %d" % [old_id, new_id], "A +1 buddy popped out beside you!", Color("#F97316"))
	_save_explore_progress()
	_push_explore_hud()


func _on_explore_reshape(cols: int = 0, rows: int = 0) -> void:
	if _screen != "explore" or not is_instance_valid(_explore_actor):
		return
	var layouts: Array[Vector2i] = _explore_actor.get_array_layouts()
	if layouts.size() <= 1:
		return
	var target_c: int = cols
	var target_r: int = rows
	if target_c <= 0 or target_r <= 0 or target_c * target_r != _explore_player_id:
		var cur_idx: int = -1
		for i in range(layouts.size()):
			if layouts[i].x == _explore_active_cols and layouts[i].y == _explore_active_rows:
				cur_idx = i
				break
		var next_v: Vector2i = layouts[(cur_idx + 1) % layouts.size()]
		target_c = next_v.x
		target_r = next_v.y
	_explore_active_cols = target_c
	_explore_active_rows = target_r
	_explore_actor.set_array_layout(target_c, target_r)
	if is_instance_valid(_explore_kart):
		_explore_kart.set_array_layout(target_c, target_r)
	_audio.play_sfx("ability")
	_hud.show_explore_toast("Super Rectangle %d × %d = %d!" % [target_c, target_r, _explore_player_id], "Reshaped array layout!", Color("#8B5CF6"))
	_unlock_explore_sticker("super-shaper", "Super Shaper Unlocked!", "Reshaped a Numberblock into a new rectangle!")
	_push_explore_hud()


func _on_explore_team_combine() -> void:
	if _screen != "explore" or not _explore_p2_active or not is_instance_valid(_explore_world):
		return
	var p1_p: Vector3 = _get_explore_focus_pos()
	var p2_p: Vector3 = _explore_p2_actor_pos if _explore_p2_on_foot else _explore_p2_kart_pos
	if Vector2(p1_p.x - p2_p.x, p1_p.z - p2_p.z).length() > 5.8:
		return
	var sum_id: int = _explore_player_id + _explore_p2_id
	if sum_id > 20:
		_hud.show_explore_toast("Too Big Together!", "%d + %d = %d (Max 20!)" % [_explore_player_id, _explore_p2_id, sum_id], Color("#F59E0B"))
		return
	var old_p1: int = _explore_player_id
	var old_p2: int = _explore_p2_id
	_explore_player_id = sum_id
	_selected_racer = sum_id
	_explore_p2_id = 1
	_explore_active_cols = 0
	_explore_active_rows = 0
	if is_instance_valid(_explore_actor):
		_explore_actor.build(_explore_player_id, 0.50)
	if is_instance_valid(_explore_kart):
		_explore_kart.set_driver(_explore_player_id)
	if is_instance_valid(_explore_p2_actor):
		_explore_p2_actor.build(1, 0.50)
	if is_instance_valid(_explore_p2_kart):
		_explore_p2_kart.set_driver(1)
	_explore_stars += 3
	_grant_explore_xp(30)
	_audio.play_sfx("victory")
	_audio.play_equation_voice(old_p1, "+", old_p2, sum_id)
	_hud.show_explore_toast("CO-OP COMBINE! %d + %d = %d!" % [old_p1, old_p2, sum_id], "2P Teamwork Power! +30 XP", Color("#7C3AED"))
	_unlock_explore_sticker("split-screen-team", "Co-Op Team Turbo Unlocked!", "Combined forces in 2-Player Co-Op!")
	_unlock_explore_sticker("friend-combiner", "Friend Combiner Unlocked!", "You combined with a friend!")
	_save_explore_progress()
	_push_explore_hud()


func _check_explore_weight_pads() -> void:
	_explore_pad_feedback = ""
	if not is_instance_valid(_explore_world):
		return
	var p1_pos: Vector3 = _get_explore_focus_pos()
	var p2_pos: Vector3 = _explore_p2_actor_pos if _explore_p2_on_foot else _explore_p2_kart_pos
	for pspec in ExploreWorldScript.WEIGHT_PAD_SPECS:
		var pid: String = str(pspec["id"])
		var wpos: Vector3 = pspec["pos"] as Vector3
		var d1: float = Vector2(p1_pos.x - wpos.x, p1_pos.z - wpos.z).length()
		var d2: float = Vector2(p2_pos.x - wpos.x, p2_pos.z - wpos.z).length() if _explore_p2_active else 999.0
		var on_pad_1: bool = d1 < 3.6
		var on_pad_2: bool = _explore_p2_active and d2 < 3.6
		if not on_pad_1 and not on_pad_2:
			continue

		if bool(_explore_activated_pads.get(pid, false)):
			_explore_pad_feedback = "✓ %s Unlocked!" % str(pspec["title"])
			continue

		var valid_nums: Array = pspec["valid_numbers"] as Array
		var matched: bool = false
		var coop_matched: bool = false
		if on_pad_1 and (_explore_player_id in valid_nums):
			matched = true
		elif on_pad_2 and (_explore_p2_id in valid_nums):
			matched = true
		elif on_pad_1 and on_pad_2 and ((_explore_player_id + _explore_p2_id) in valid_nums):
			matched = true
			coop_matched = true

		if matched:
			_explore_activated_pads[pid] = true
			_explore_world.set_pad_activated(pid, true)
			var did: String = str(pspec["district_id"])
			_explore_transformed_districts[did] = true
			_explore_world.apply_district_transform(did, true)
			var rxp: int = int(pspec["reward_xp"])
			var rst: int = int(pspec["reward_stars"])
			_explore_stars += rst
			_grant_explore_xp(rxp)
			_audio.play_sfx("victory")
			_audio.speak_character_celebration(_explore_player_id, str(pspec["unlock_msg"]))
			_hud.show_explore_toast(
				"★ %s!" % str(pspec["title"]),
				str(pspec["unlock_msg"]) + " (+%d XP)" % rxp,
				Color("#06B6D4")
			)
			_unlock_explore_sticker("pad-master", "Weight Pad Master Unlocked!", "Unlocked a Weight Pad with the exact Numberblock!")
			if coop_matched:
				_unlock_explore_sticker("split-screen-team", "Co-Op Team Turbo Unlocked!", "Activated a Weight Pad together in 2P!")
			if _explore_transformed_districts.size() >= 3:
				_unlock_explore_sticker("world-builder", "World Builder Unlocked!", "Transformed 3 districts on Numberland Island!")
			_save_explore_progress()
		else:
			_explore_pad_feedback = str(pspec["hint_prompt"])

	for rpad in _explore_world.realm_weight_pads:
		var rpid: String = str(rpad.get("id", ""))
		var rrid: String = str(rpad.get("realm_id", ""))
		if not rrid.is_empty() and not bool(_explore_unlocked_realms.get(rrid, false)):
			continue
		var rwpos: Vector3 = rpad.get("pos", Vector3.ZERO) as Vector3
		var rd1: float = Vector2(p1_pos.x - rwpos.x, p1_pos.z - rwpos.z).length()
		var rd2: float = Vector2(p2_pos.x - rwpos.x, p2_pos.z - rwpos.z).length() if _explore_p2_active else 999.0
		var ron_1: bool = rd1 < 3.8
		var ron_2: bool = _explore_p2_active and rd2 < 3.8
		if not ron_1 and not ron_2:
			continue

		if bool(_explore_activated_realm_pads.get(rpid, false)):
			_explore_pad_feedback = "✓ %s Unlocked!" % str(rpad.get("title", "Realm Pad"))
			continue

		var rvalid: Array = rpad.get("valid_numbers", []) as Array
		var rmatched: bool = false
		var rcoop: bool = false
		if ron_1 and (_explore_player_id in rvalid):
			rmatched = true
		elif ron_2 and (_explore_p2_id in rvalid):
			rmatched = true
		elif ron_1 and ron_2 and ((_explore_player_id + _explore_p2_id) in rvalid):
			rmatched = true
			rcoop = true

		if rmatched:
			_explore_activated_realm_pads[rpid] = true
			_explore_world.set_realm_pad_activated(rpid, true, true)
			var r_xp: int = int(rpad.get("reward_xp", 40))
			var r_st: int = int(rpad.get("reward_stars", 3))
			_explore_stars += r_st
			_grant_explore_xp(r_xp)
			_audio.play_sfx("victory")
			_audio.speak_character_celebration(_explore_player_id, str(rpad.get("unlock_msg", "Realm Weight Pad Activated!")))
			_hud.show_explore_toast(
				"★ %s!" % str(rpad.get("title", "Realm Pad")),
				str(rpad.get("unlock_msg", "")) + " (+%d XP)" % r_xp,
				Color("#EC4899")
			)
			_unlock_explore_sticker("pad-master", "Weight Pad Master Unlocked!", "Unlocked a Weight Pad with the exact Numberblock!")
			if rcoop:
				_unlock_explore_sticker("split-screen-team", "Co-Op Team Turbo Unlocked!", "Activated a Weight Pad together in 2P!")
			_save_explore_progress()
		else:
			_explore_pad_feedback = str(rpad.get("hint_prompt", "Morph to match this Realm Weight Pad!"))


func _update_explore_proximity(p_pos: Vector3) -> void:
	_explore_prompt_kind = ""
	_explore_prompt_target = ""
	_explore_prompt_label = ""
	if _explore_world_map_open:
		return
	var best_d: float = 999.0

	# 1. Nearest Hub NPC (within 5.2m)
	for n_entry in _explore_world.npcs:
		var np: Vector3 = n_entry["pos"] as Vector3
		var d: float = Vector2(p_pos.x - np.x, p_pos.z - np.z).length()
		if d < 5.2 and d < best_d:
			best_d = d
			_explore_prompt_kind = "talk-npc"
			_explore_prompt_target = str(n_entry["id"])
			_explore_prompt_label = "[E] Talk to %s" % str(n_entry["name"])

	# 2. Nearest unopened Hub Chest (within 4.6m)
	if _explore_prompt_kind.is_empty():
		for c_entry in _explore_world.chests:
			var cid: String = str(c_entry["id"])
			if bool(_explore_opened_chests.get(cid, false)):
				continue
			var cp: Vector3 = c_entry["pos"] as Vector3
			var d: float = Vector2(p_pos.x - cp.x, p_pos.z - cp.z).length()
			if d < 4.6 and d < best_d:
				best_d = d
				_explore_prompt_kind = "open-chest"
				_explore_prompt_target = cid
				_explore_prompt_label = "[E] Open %s" % str(c_entry["title"])

	# 3. Magic Morph Pad (within 5.4m)
	if _explore_prompt_kind.is_empty():
		var md: float = Vector2(p_pos.x - ExploreWorldScript.MORPH_PAD_POS.x, p_pos.z - ExploreWorldScript.MORPH_PAD_POS.z).length()
		if md < 5.4:
			_explore_prompt_kind = "morph-pad"
			_explore_prompt_target = "morph"
			_explore_prompt_label = "[E] Open Morph Pad (1–20)"

	# 3a. Unlocked Realm Interactables (Shrines — including completed for practice — Realm Hosts, & Realm Chests)
	if _explore_prompt_kind.is_empty():
		var best_realm_d: float = 5.4
		for sh in _explore_world.shrines:
			var sid: String = str(sh["id"])
			var rid: String = str(sh["realm_id"])
			if not bool(_explore_unlocked_realms.get(rid, false)):
				continue
			var sp: Vector3 = sh["pos"] as Vector3
			var sd: float = Vector2(p_pos.x - sp.x, p_pos.z - sp.z).length()
			if sd < best_realm_d:
				best_realm_d = sd
				_explore_prompt_kind = "solve-shrine"
				_explore_prompt_target = sid
				var is_done_sh: bool = bool(_explore_completed_shrines.get(sid, false))
				_explore_prompt_label = ("[E] Practice %s (New Q!)" if is_done_sh else "[E] Solve %s") % str(sh["title"])

		for rh in _explore_world.realm_hosts:
			var rh_id: String = str(rh["id"])
			var rid: String = str(rh["realm_id"])
			if not bool(_explore_unlocked_realms.get(rid, false)):
				continue
			var rp: Vector3 = rh["pos"] as Vector3
			var rhd: float = Vector2(p_pos.x - rp.x, p_pos.z - rp.z).length()
			if rhd < 5.2 and rhd < best_realm_d:
				best_realm_d = rhd
				_explore_prompt_kind = "talk-realm-host"
				_explore_prompt_target = rh_id
				_explore_prompt_label = "[E] Talk to %s" % str(rh["name"])

		for rc in _explore_world.realm_chests:
			var rcid: String = str(rc["id"])
			var rid: String = str(rc["realm_id"])
			if not bool(_explore_unlocked_realms.get(rid, false)):
				continue
			if bool(_explore_opened_realm_chests.get(rcid, false)):
				continue
			var rcp: Vector3 = rc["pos"] as Vector3
			var rcd: float = Vector2(p_pos.x - rcp.x, p_pos.z - rcp.z).length()
			if rcd < 4.6 and rcd < best_realm_d:
				best_realm_d = rcd
				_explore_prompt_kind = "open-realm-chest"
				_explore_prompt_target = rcid
				_explore_prompt_label = "[E] Open %s" % str(rc["title"])

	# 3b. Combine Buddy prompt (in combine or ask modes)
	if _explore_prompt_kind.is_empty() and str(_gd_settings().get("explore_buddy_collision", "combine")) in ["combine", "ask"]:
		var buddy_range: float = 3.8 if _explore_on_foot else 4.4
		var best_b_idx: int = -1
		var best_b_d: float = buddy_range
		var best_b_n: int = 1
		for i in range(_explore_world.buddies.size()):
			var b: Dictionary = _explore_world.buddies[i]
			if bool(b.get("consumed", false)) or not bool(b.get("active", true)) or float(b.get("cooldown", 0.0)) > 0.0:
				continue
			var bn: Node3D = b.get("node") as Node3D
			if not is_instance_valid(bn) or not bn.visible:
				continue
			var add_n: int = int(b.get("number_id", 1))
			if _explore_player_id + add_n > 20:
				continue
			var d: float = Vector2(p_pos.x - bn.position.x, p_pos.z - bn.position.z).length()
			if d < best_b_d:
				best_b_d = d
				best_b_idx = i
				best_b_n = add_n
		if best_b_idx >= 0:
			_explore_prompt_kind = "combine-buddy"
			_explore_prompt_target = str(best_b_idx)
			_explore_prompt_label = "[E] Combine +%d (%d + %d = %d)" % [best_b_n, _explore_player_id, best_b_n, _explore_player_id + best_b_n]

	# 3c. Locked Realm Shoreline Gate
	if _explore_prompt_kind.is_empty():
		for rm in _explore_world.realms:
			var rid: String = str(rm["id"])
			if bool(_explore_unlocked_realms.get(rid, false)):
				continue
			var sin_a: float = sin(float(rm["angle_rad"]))
			var cos_a: float = cos(float(rm["angle_rad"]))
			var along: float = p_pos.x * sin_a + p_pos.z * cos_a
			var across: float = -p_pos.x * cos_a + p_pos.z * sin_a
			if along >= 85.2 and along <= 90.5 and absf(across) <= 5.0:
				_explore_prompt_kind = "locked-realm"
				_explore_prompt_target = rid
				_explore_prompt_label = "🔒 Help #%d to Unlock %s" % [int(rm["number_id"]), str(rm["name"])]
				break

	# 4. Parked Kart (when on foot within 4.6m)
	if _explore_prompt_kind.is_empty() and _explore_on_foot:
		var kd: float = Vector2(p_pos.x - _explore_kart_pos.x, p_pos.z - _explore_kart_pos.z).length()
		if kd < 4.6:
			_explore_prompt_kind = "hop-in"
			_explore_prompt_target = "kart"
			_explore_prompt_label = "[E] Hop in Kart"


func _on_explore_interact() -> void:
	if _screen != "explore" or not is_instance_valid(_explore_world) or _explore_hopping or _explore_world_map_open:
		return
	if is_instance_valid(_drama) and _drama.is_active():
		return
	if _hud.is_explore_puzzle_open():
		if _explore_active_puzzle_solved:
			_on_explore_close_puzzle()
		return
	if _hud.is_explore_morph_blocking():
		_on_explore_close_morph_pad()
		return

	var edu_lvl: String = str(_gd_settings().get("education_level", "builder-4-6"))
	var weakest: String = _gd().get_weakest_skill(edu_lvl) if _gd() != null else ""
	match _explore_prompt_kind:
		"talk-npc":
			_explore_active_target_kind = "npc"
			_explore_active_target_id = _explore_prompt_target
			_explore_active_realm_id = ""
			_explore_active_puzzle_solved = false
			_explore_active_npc_pos = Vector3.ZERO
			for n_entry in _explore_world.npcs:
				if str(n_entry["id"]) == _explore_prompt_target:
					_explore_active_npc_pos = n_entry["pos"] as Vector3
					break
			var npc_key: String = "npc:%s" % _explore_prompt_target
			_explore_active_puzzle = _explore_world.pick_adaptive_npc_puzzle(_explore_prompt_target, edu_lvl, weakest, _get_asked_ids(npc_key))
			if _explore_active_puzzle.is_empty():
				return
			_explore_active_puzzle["can_replay"] = true
			_record_asked_id(npc_key, _explore_active_puzzle)
			_explore_puz_focus_idx = 0
			_count_along_active = false
			_audio.play_sfx("click")
			_speak_active_puzzle_prompt(_explore_active_puzzle)
			_hud.show_explore_puzzle(_explore_active_puzzle, false, "", 0)
			if _explore_active_npc_pos != Vector3.ZERO:
				var mid_npc: Vector3 = (_get_explore_focus_pos() + _explore_active_npc_pos) * 0.5
				_explore_world.show_dialogue_blocks(mid_npc, _explore_active_puzzle)

		"solve-shrine":
			var sh_d: Dictionary = _explore_world.get_shrine_by_id(_explore_prompt_target)
			if sh_d.is_empty():
				return
			_explore_active_target_kind = "shrine"
			_explore_active_target_id = _explore_prompt_target
			_explore_active_realm_id = str(sh_d.get("realm_id", ""))
			_explore_active_puzzle_solved = false
			_explore_active_npc_pos = sh_d.get("pos", Vector3.ZERO) as Vector3
			var sh_key: String = "shrine:%s" % _explore_prompt_target
			_explore_active_puzzle = _explore_world.get_shrine_puzzle(_explore_prompt_target, edu_lvl, _get_asked_ids(sh_key))
			if _explore_active_puzzle.is_empty():
				return
			_explore_active_puzzle["can_replay"] = true
			_record_asked_id(sh_key, _explore_active_puzzle)
			_explore_puz_focus_idx = 0
			_count_along_active = false
			_audio.play_sfx("click")
			_speak_active_puzzle_prompt(_explore_active_puzzle)
			_hud.show_explore_puzzle(_explore_active_puzzle, false, "", 0)
			if _explore_active_npc_pos != Vector3.ZERO:
				var mid_sh: Vector3 = (_get_explore_focus_pos() + _explore_active_npc_pos) * 0.5
				_explore_world.show_dialogue_blocks(mid_sh, _explore_active_puzzle)

		"talk-realm-host":
			var rh_d: Dictionary = {}
			for rh in _explore_world.realm_hosts:
				if str(rh.get("id", "")) == _explore_prompt_target:
					rh_d = rh
					break
			if rh_d.is_empty():
				return
			_explore_active_target_kind = "realm-host"
			_explore_active_target_id = _explore_prompt_target
			_explore_active_realm_id = str(rh_d.get("realm_id", ""))
			_explore_active_puzzle_solved = false
			_explore_active_npc_pos = rh_d.get("pos", Vector3.ZERO) as Vector3
			var rh_key: String = "realm-host:%s" % _explore_active_realm_id
			_explore_active_puzzle = _explore_world.get_realm_host_puzzle(_explore_active_realm_id, edu_lvl, _get_asked_ids(rh_key))
			if _explore_active_puzzle.is_empty():
				return
			_explore_active_puzzle["can_replay"] = true
			_record_asked_id(rh_key, _explore_active_puzzle)
			_explore_puz_focus_idx = 0
			_count_along_active = false
			_audio.play_sfx("click")
			_speak_active_puzzle_prompt(_explore_active_puzzle)
			_hud.show_explore_puzzle(_explore_active_puzzle, false, "", 0)
			if _explore_active_npc_pos != Vector3.ZERO:
				var mid_rh: Vector3 = (_get_explore_focus_pos() + _explore_active_npc_pos) * 0.5
				_explore_world.show_dialogue_blocks(mid_rh, _explore_active_puzzle)

		"locked-realm":
			var rm_d: Dictionary = _explore_world.get_realm_by_id(_explore_prompt_target)
			if not rm_d.is_empty():
				_explore_pad_feedback = "Help Numberblock %d on Hub Island to unlock %s!" % [int(rm_d["number_id"]), str(rm_d["name"])]
				_audio.play_sfx("error")
				_push_explore_hud()

		"open-chest":
			_explore_active_target_kind = "chest"
			_explore_active_target_id = _explore_prompt_target
			_explore_active_realm_id = ""
			_explore_active_puzzle_solved = false
			_explore_active_npc_pos = Vector3.ZERO
			for c_entry in _explore_world.chests:
				if str(c_entry["id"]) == _explore_prompt_target:
					_explore_active_npc_pos = c_entry["pos"] as Vector3
					break
			_explore_active_puzzle = _explore_world.get_chest_puzzle(_explore_prompt_target, edu_lvl)
			if _explore_active_puzzle.is_empty():
				return
			_explore_active_puzzle["can_replay"] = false
			_explore_puz_focus_idx = 0
			_count_along_active = false
			_audio.play_sfx("click")
			_speak_active_puzzle_prompt(_explore_active_puzzle)
			_hud.show_explore_puzzle(_explore_active_puzzle, false, "", 0)
			if _explore_active_npc_pos != Vector3.ZERO:
				var mid_ch: Vector3 = (_get_explore_focus_pos() + _explore_active_npc_pos) * 0.5
				_explore_world.show_dialogue_blocks(mid_ch, _explore_active_puzzle)

		"open-realm-chest":
			var rc_d: Dictionary = {}
			for rc in _explore_world.realm_chests:
				if str(rc.get("id", "")) == _explore_prompt_target:
					rc_d = rc
					break
			if rc_d.is_empty():
				return
			_explore_active_target_kind = "realm-chest"
			_explore_active_target_id = _explore_prompt_target
			_explore_active_realm_id = str(rc_d.get("realm_id", ""))
			_explore_active_puzzle_solved = false
			_explore_active_npc_pos = rc_d.get("pos", Vector3.ZERO) as Vector3
			_explore_active_puzzle = _explore_world.get_realm_chest_puzzle(_explore_prompt_target, edu_lvl)
			if _explore_active_puzzle.is_empty():
				return
			_explore_active_puzzle["can_replay"] = false
			_explore_puz_focus_idx = 0
			_count_along_active = false
			_audio.play_sfx("click")
			_speak_active_puzzle_prompt(_explore_active_puzzle)
			_hud.show_explore_puzzle(_explore_active_puzzle, false, "", 0)
			if _explore_active_npc_pos != Vector3.ZERO:
				var mid_rc: Vector3 = (_get_explore_focus_pos() + _explore_active_npc_pos) * 0.5
				_explore_world.show_dialogue_blocks(mid_rc, _explore_active_puzzle)

		"morph-pad":
			_explore_morph_focus_id = _explore_player_id
			_audio.play_sfx("ability")
			_hud.open_explore_morph_pad(_explore_player_id)

		"combine-buddy":
			_trigger_explore_buddy_combine(int(_explore_prompt_target))

		"hop-in":
			_on_explore_toggle_vehicle()


func _on_explore_replay_puzzle() -> void:
	if _screen != "explore" or not is_instance_valid(_explore_world) or _explore_active_target_id.is_empty():
		return
	var edu_lvl: String = str(_gd_settings().get("education_level", "builder-4-6"))
	var weakest: String = _gd().get_weakest_skill(edu_lvl) if _gd() != null else ""
	var new_puz: Dictionary = {}
	var skey: String = ""
	if _explore_active_target_kind == "npc":
		skey = "npc:%s" % _explore_active_target_id
		new_puz = _explore_world.pick_adaptive_npc_puzzle(_explore_active_target_id, edu_lvl, weakest, _get_asked_ids(skey))
	elif _explore_active_target_kind == "shrine":
		skey = "shrine:%s" % _explore_active_target_id
		new_puz = _explore_world.get_shrine_puzzle(_explore_active_target_id, edu_lvl, _get_asked_ids(skey))
	elif _explore_active_target_kind == "realm-host" and not _explore_active_realm_id.is_empty():
		skey = "realm-host:%s" % _explore_active_realm_id
		new_puz = _explore_world.get_realm_host_puzzle(_explore_active_realm_id, edu_lvl, _get_asked_ids(skey))
	if new_puz.is_empty():
		return
	new_puz["can_replay"] = true
	_explore_active_puzzle = new_puz
	_explore_active_puzzle_solved = false
	_explore_puz_focus_idx = 0
	_count_along_active = false
	if not skey.is_empty():
		_record_asked_id(skey, _explore_active_puzzle)
	_hud.set_explore_count_along_step(0, 0)
	_audio.play_sfx("click")
	_speak_active_puzzle_prompt(_explore_active_puzzle)
	_hud.show_explore_puzzle(_explore_active_puzzle, false, "", 0)
	if _explore_active_npc_pos != Vector3.ZERO:
		var mid_p: Vector3 = (_get_explore_focus_pos() + _explore_active_npc_pos) * 0.5
		_explore_world.show_dialogue_blocks(mid_p, _explore_active_puzzle)


func _on_explore_toggle_vehicle() -> void:
	if _screen != "explore" or not is_instance_valid(_explore_world) or _explore_hopping:
		return
	if _explore_on_foot:
		var kd: float = Vector2(_explore_actor_pos.x - _explore_kart_pos.x, _explore_actor_pos.z - _explore_kart_pos.z).length()
		if kd > 6.5:
			_summon_explore_kart()
		_explore_hopping = true
		_explore_hop_t = 0.0
		_explore_hop_into_kart = true
		_explore_hop_start = _explore_actor_pos
		_explore_hop_end = _explore_kart_pos + Vector3(0.0, 0.75, 0.0)
		_audio.play_sfx("jump")
	else:
		_explore_kart_speed = 0.0
		_explore_boost_timer = 0.0
		_explore_drift_charge = 0.0
		_explore_drift_tier = 0
		if is_instance_valid(_explore_kart):
			_explore_kart.set_driver_occupied(false)
			_explore_kart.set_boost_visual(false, 0.016)
			_explore_kart.set_drift_visual(0, false)
		var side_v := Vector3(cos(_explore_kart_yaw), 0.0, -sin(_explore_kart_yaw)).normalized()
		var land_p: Vector3 = _clamp_island_xz(_explore_kart_pos + side_v * 2.8)
		land_p.y = _explore_world.sample_ground_height(land_p.x, land_p.z)
		_explore_actor_pos = _explore_kart_pos + Vector3(0.0, 0.7, 0.0)
		_explore_actor_yaw = _explore_kart_yaw
		if is_instance_valid(_explore_actor):
			_explore_actor.position = _explore_actor_pos
			_explore_actor.rotation.y = _explore_actor_yaw
			_explore_actor.visible = true
		_explore_hopping = true
		_explore_hop_t = 0.0
		_explore_hop_into_kart = false
		_explore_hop_start = _explore_actor_pos
		_explore_hop_end = land_p
		_audio.play_sfx("jump")


func _summon_explore_kart() -> void:
	if _screen != "explore" or not is_instance_valid(_explore_world) or not is_instance_valid(_explore_kart):
		return
	if not _explore_on_foot:
		_explore_kart.trigger_transform_pop()
		_audio.play_sfx("ability")
		return
	var right_v := Vector3(cos(_explore_actor_yaw), 0.0, -sin(_explore_actor_yaw)).normalized()
	var target_p: Vector3 = _clamp_island_xz(_explore_actor_pos + right_v * 3.2)
	target_p.y = _explore_world.sample_ground_height(target_p.x, target_p.z)
	_explore_kart_pos = target_p
	_explore_kart_yaw = _explore_actor_yaw
	_explore_kart_vy = 0.0
	_explore_kart_speed = 0.0
	_explore_kart.position = _explore_kart_pos
	_explore_kart.rotation.y = _explore_kart_yaw
	_explore_kart.trigger_transform_pop()
	_audio.play_sfx("ability")
	_hud.show_explore_toast("Kart Summoned!", "Right beside you — press [F] or [E] to hop in!", Color("#0284C7"))


func _on_explore_answer_puzzle(choice: int) -> void:
	if _screen != "explore" or _explore_active_puzzle.is_empty() or _explore_active_puzzle_solved:
		return
	var correct: int = int(_explore_active_puzzle.get("correct_choice", 0))
	var skill_key: String = str(_explore_active_puzzle.get("skill_key", "counting"))
	var is_right: bool = (choice == correct)
	if _gd() != null:
		_gd().record_math_attempt(skill_key, is_right)

	if is_right:
		_explore_active_puzzle_solved = true
		_count_along_active = false
		_hud.set_explore_count_along_step(0, 0)
		if is_instance_valid(_explore_world):
			_explore_world.highlight_dialogue_block(-1)
		var xp_r: int = int(_explore_active_puzzle.get("xp_reward", 50))
		var star_r: int = int(_explore_active_puzzle.get("star_reward", 4))
		var first_clear: bool = true
		var newly_opened_realm: String = ""
		if _explore_active_target_kind == "npc":
			first_clear = not bool(_explore_befriended.get(_explore_active_target_id, false))
			_explore_befriended[_explore_active_target_id] = true
			if _explore_active_target_id in ["npc-three", "npc-four", "npc-five", "npc-seven", "npc-ten", "npc-twelve"]:
				_explore_transformed_districts[_explore_active_target_id] = true
				_explore_world.apply_district_transform(_explore_active_target_id, true)
			var realm_d: Dictionary = _explore_world.get_realm_by_npc(_explore_active_target_id)
			if not realm_d.is_empty():
				var rid: String = str(realm_d["id"])
				if not bool(_explore_unlocked_realms.get(rid, false)):
					_explore_unlocked_realms[rid] = true
					_explore_world.set_realm_unlocked(rid, true, true)
					newly_opened_realm = str(realm_d["name"])
		elif _explore_active_target_kind == "chest":
			first_clear = not bool(_explore_opened_chests.get(_explore_active_target_id, false))
			_explore_opened_chests[_explore_active_target_id] = true
		elif _explore_active_target_kind == "realm-chest":
			first_clear = not bool(_explore_opened_realm_chests.get(_explore_active_target_id, false))
			_explore_opened_realm_chests[_explore_active_target_id] = true
			_explore_world.set_realm_chest_opened(_explore_active_target_id, true)
		elif _explore_active_target_kind == "realm-host":
			first_clear = not bool(_explore_talked_realm_hosts.get(_explore_active_target_id, false))
			_explore_talked_realm_hosts[_explore_active_target_id] = true
		elif _explore_active_target_kind == "shrine":
			first_clear = not bool(_explore_completed_shrines.get(_explore_active_target_id, false))
			_explore_completed_shrines[_explore_active_target_id] = true
			_explore_world.set_shrine_completed(_explore_active_target_id, true)

		var mult_xp: int = xp_r if first_clear else maxi(15, xp_r / 3)
		var mult_stars: int = star_r if first_clear else 1
		_explore_stars += mult_stars
		_grant_explore_xp(mult_xp)
		_audio.play_sfx("success")
		var speaker_num: int = clampi(int(_explore_active_puzzle.get("speaker_number", clampi(correct, 1, 20))), 1, 20)
		var cele_speech: String = str(_explore_active_puzzle.get("celebration", "Awesome!"))
		if not newly_opened_realm.is_empty():
			cele_speech = "%s %s is now unlocked!" % [cele_speech, newly_opened_realm]
		_audio.speak_character_celebration(speaker_num, cele_speech)
		_hud.show_explore_puzzle(_explore_active_puzzle, true, "", _explore_puz_focus_idx)
		if not newly_opened_realm.is_empty():
			_hud.show_explore_toast(
				"NEW REALM OPENED: %s!" % newly_opened_realm,
				"+%d XP  •  Cross the bridge or press TAB for Map!" % mult_xp,
				Color("#F59E0B")
			)
		else:
			_hud.show_explore_toast(
				"Quest Complete! +%d XP" % mult_xp,
				"%s  •  ★ +%d" % [str(_explore_active_puzzle.get("title", "")), mult_stars],
				Color("#10B981")
			)
		if _explore_befriended.size() >= 1:
			_unlock_explore_sticker("numberland-explorer", "Island Explorer Unlocked!", "You made a Numberblock friend on the island!")
		if _explore_befriended.size() >= 3:
			_unlock_explore_sticker("quest-hero", "Math Quest Hero Unlocked!", "Helped 3 Numberblock friends on Numberland Island!")
		if _explore_transformed_districts.size() >= 3:
			_unlock_explore_sticker("world-builder", "World Builder Unlocked!", "Transformed 3 districts on Numberland Island!")
		_save_explore_progress(true)
		_push_explore_hud()
	else:
		_audio.play_sfx("error")
		var speaker_num: int = clampi(int(_explore_active_puzzle.get("speaker_number", 4)), 1, 20)
		var hint: String = str(_explore_active_puzzle.get("hint", "Count carefully and try again!"))
		_audio.speak_character_hint(speaker_num, hint)
		_hud.mark_explore_choice_missed(choice)
		_hud.show_explore_puzzle(_explore_active_puzzle, false, hint, _explore_puz_focus_idx)


func _on_explore_close_puzzle() -> void:
	_count_along_active = false
	_audio.stop_voice()
	_hud.close_explore_puzzle()
	if is_instance_valid(_explore_world):
		_explore_world.clear_dialogue_blocks()
	_explore_active_puzzle = {}
	_explore_active_target_kind = ""
	_explore_active_target_id = ""
	_explore_active_realm_id = ""
	_explore_active_npc_pos = Vector3.ZERO
	_explore_active_puzzle_solved = false


func _on_explore_morph_number(num_id: int) -> void:
	var cid: int = clampi(num_id, 1, 20)
	_explore_player_id = cid
	_selected_racer = cid
	_explore_active_cols = 0
	_explore_active_rows = 0
	if is_instance_valid(_explore_actor):
		_explore_actor.build(cid, 0.50)
	if is_instance_valid(_explore_kart):
		_explore_kart.set_driver(cid)
	_audio.play_sfx("ability")
	_audio.play_catchphrase(cid)
	_hud.close_explore_morph_pad()
	var spec: Dictionary = _gd().get_spec(cid) if _gd() != null else {}
	_hud.show_explore_toast("Morphed into #%d %s!" % [cid, str(spec.get("name", str(cid)))], "Ready to explore Numberland!", Color("#A855F7"))
	_save_explore_progress()
	_push_explore_hud()


func _on_explore_close_morph_pad() -> void:
	_hud.close_explore_morph_pad()


func _grant_explore_xp(amount: int) -> void:
	_explore_xp += amount
	_explore_xp_into += amount
	while is_instance_valid(_explore_world) and _explore_xp_into >= _explore_world.xp_for_level(_explore_level):
		_explore_xp_into -= _explore_world.xp_for_level(_explore_level)
		_explore_level += 1
		_audio.play_sfx("victory")
		_hud.show_explore_toast(
			"LEVEL UP! Lv.%d %s" % [_explore_level, _explore_world.get_rank_title(_explore_level)],
			"Keep exploring Numberland Island!",
			Color("#F59E0B")
		)


func _unlock_explore_sticker(sid: String, toast_title: String, toast_sub: String) -> void:
	if _gd() != null and _gd().unlock_sticker(sid):
		_hud.show_explore_toast("★ " + toast_title, toast_sub, Color("#FACC15"))


func _get_explore_focus_pos() -> Vector3:
	if _explore_on_foot:
		if is_instance_valid(_explore_actor) and _explore_hopping:
			return _explore_actor.global_position
		return _explore_actor_pos
	return _explore_kart_pos


func _update_explore_camera(dt: float) -> void:
	if is_instance_valid(_drama) and _drama.is_camera_hijacked():
		return
	var focus: Vector3 = _get_explore_focus_pos()
	var desired_pos: Vector3
	var desired_look: Vector3
	var target_fov: float = 56.0

	if _hud.is_explore_puzzle_open() and _explore_active_npc_pos != Vector3.ZERO:
		# Cozy 3/4 portrait dialogue framing keeping top 60% clear for 3D scene + floating blocks!
		var mid: Vector3 = (focus + _explore_active_npc_pos) * 0.5
		var span: Vector3 = _explore_active_npc_pos - focus
		var side_dir := Vector3(-span.z, 0.0, span.x).normalized() if span.length() > 0.2 else Vector3.RIGHT
		var back_dir := -span.normalized() if span.length() > 0.2 else Vector3(0.0, 0.0, 1.0)
		desired_pos = mid + side_dir * 4.4 + back_dir * 4.0 + Vector3(0.0, 2.25, 0.0)
		desired_look = mid + Vector3(0.0, 1.35, 0.0)
		target_fov = 48.0
	else:
		var fwd := Vector3(sin(_explore_cam_yaw), 0.0, cos(_explore_cam_yaw)).normalized()
		var dist: float = 6.2 if _explore_on_foot else (7.8 if _explore_boost_timer > 0.0 else 7.2)
		var height: float = 2.85 if _explore_on_foot else 3.35
		target_fov = 64.0 if (not _explore_on_foot and _explore_boost_timer > 0.0) else 56.0
		desired_pos = focus - fwd * cos(_explore_cam_pitch) * dist + Vector3(0.0, sin(_explore_cam_pitch) * dist + height * 0.55, 0.0)
		desired_look = focus + fwd * 3.6 + Vector3(0.0, 1.25, 0.0)

	var pos_alpha: float = 1.0 - exp(-9.5 * maxf(0.001, dt))
	var look_alpha: float = 1.0 - exp(-12.0 * maxf(0.001, dt))
	var fov_alpha: float = 1.0 - exp(-6.5 * maxf(0.001, dt))

	if is_instance_valid(_pcam_chase_p1):
		var cur_fov: float = lerpf(_pcam_chase_p1.get_fov(), target_fov, fov_alpha)
		_pcam_chase_p1.set_fov(cur_fov)
		var cur_pos: Vector3 = _pcam_chase_p1.global_position
		if dt <= 0.0 or not _cam1_look_init or cur_pos.distance_to(desired_pos) > 36.0:
			cur_pos = desired_pos
			_cam1_look_smooth = desired_look
			_cam1_look_init = true
		else:
			cur_pos = cur_pos.lerp(desired_pos, pos_alpha)
			_cam1_look_smooth = _cam1_look_smooth.lerp(desired_look, look_alpha)
		var f_cam: Vector3 = (_cam1_look_smooth - cur_pos).normalized() if cur_pos.distance_squared_to(_cam1_look_smooth) > 0.05 else Vector3(0.0, 0.0, -1.0)
		_pcam_chase_p1.global_transform = Transform3D(Basis.looking_at(f_cam, Vector3.UP), cur_pos)


func _update_explore_p2_camera(dt: float) -> void:
	if not _explore_p2_active or not is_instance_valid(_cam2):
		return
	var focus2: Vector3 = _explore_p2_actor_pos if _explore_p2_on_foot else _explore_p2_kart_pos
	if _explore_p2_on_foot and _explore_p2_hopping and is_instance_valid(_explore_p2_actor):
		focus2 = _explore_p2_actor.global_position
	var fwd := Vector3(sin(_explore_p2_cam_yaw), 0.0, cos(_explore_p2_cam_yaw)).normalized()
	var dist: float = 6.2 if _explore_p2_on_foot else (7.8 if _explore_p2_boost_timer > 0.0 else 7.2)
	var height: float = 2.85 if _explore_p2_on_foot else 3.35
	var desired_pos: Vector3 = focus2 - fwd * cos(0.34) * dist + Vector3(0.0, sin(0.34) * dist + height * 0.55, 0.0)
	var desired_look: Vector3 = focus2 + fwd * 3.6 + Vector3(0.0, 1.25, 0.0)
	var pos_alpha: float = 1.0 - exp(-9.5 * maxf(0.001, dt))
	var look_alpha: float = 1.0 - exp(-12.0 * maxf(0.001, dt))
	if dt <= 0.0 or not _cam2_look_init or _cam2.global_position.distance_to(desired_pos) > 36.0:
		_cam2.global_position = desired_pos
		_cam2_look_smooth = desired_look
		_cam2_look_init = true
	else:
		_cam2.global_position = _cam2.global_position.lerp(desired_pos, pos_alpha)
		_cam2_look_smooth = _cam2_look_smooth.lerp(desired_look, look_alpha)
	if _cam2.global_position.distance_squared_to(_cam2_look_smooth) > 0.05:
		_cam2.look_at(_cam2_look_smooth, Vector3.UP)


func _update_explore_realm_arrival(p_pos: Vector3) -> void:
	if not is_instance_valid(_explore_world) or not is_instance_valid(_hud):
		return
	var matched_rm: Dictionary = {}
	var in_any_hysteresis: bool = false
	for rm in _explore_world.realms:
		var cx: float = float(rm.get("center_x", 0.0))
		var cz: float = float(rm.get("center_z", 0.0))
		var rad: float = float(rm.get("island_radius", 48.0))
		var d: float = Vector2(p_pos.x - cx, p_pos.z - cz).length()
		if d <= rad + 1.5:
			matched_rm = rm
			in_any_hysteresis = true
			break
		if str(rm.get("id", "")) == _explore_current_realm_id and d <= rad + 5.0:
			in_any_hysteresis = true
	if not matched_rm.is_empty():
		var rid: String = str(matched_rm.get("id", ""))
		if rid != _explore_current_realm_id:
			_explore_current_realm_id = rid
			_flush_explore_save()
			var rname: String = str(matched_rm.get("name", ""))
			var acol: Color = Color(str(matched_rm.get("accent_hex", "#F59E0B")))
			_hud.show_realm_arrival_banner(rname, acol)
	elif not in_any_hysteresis:
		if not _explore_current_realm_id.is_empty():
			_explore_current_realm_id = ""
			_flush_explore_save()


func _push_explore_hud() -> void:
	if not is_instance_valid(_explore_world):
		return
	var p_pos: Vector3 = _get_explore_focus_pos()
	var p_yaw: float = _explore_actor_yaw if _explore_on_foot else _explore_kart_yaw
	var edu_lvl: String = str(_gd_settings().get("education_level", "builder-4-6"))
	var combined_chests: Dictionary = _get_combined_chests()
	var combined_pads: Dictionary = _get_combined_pads()
	var map_snap: Dictionary = _explore_world.get_minimap_snapshot(
		p_pos,
		p_yaw,
		_explore_kart_pos,
		_explore_befriended,
		combined_chests,
		combined_pads,
		_explore_unlocked_realms,
		_explore_completed_shrines
	)
	map_snap["player_pos"] = Vector2(p_pos.x, p_pos.z)
	map_snap["heading_rad"] = p_yaw
	map_snap["kart_pos"] = Vector2(_explore_kart_pos.x, _explore_kart_pos.z)

	var p2_pos: Vector3 = _explore_p2_actor_pos if _explore_p2_on_foot else _explore_p2_kart_pos
	var can_team: bool = _explore_p2_active and Vector2(p_pos.x - p2_pos.x, p_pos.z - p2_pos.z).length() <= 5.5 and (_explore_player_id + _explore_p2_id <= 20)
	if _explore_p2_active:
		map_snap["has_p2"] = true
		map_snap["p2_pos"] = Vector2(p2_pos.x, p2_pos.z)
		var p2_spec: Dictionary = _gd().get_spec(_explore_p2_id) if _gd() != null else {}
		map_snap["p2_color"] = p2_spec.get("primary_color", Color("#29B6F6"))
	else:
		map_snap["has_p2"] = false

	var avail_layouts: Array[Vector2i] = _explore_actor.get_array_layouts() if is_instance_valid(_explore_actor) else []

	_hud.update_explore_hud({
		"player_id": _explore_player_id,
		"on_foot": _explore_on_foot,
		"level": _explore_level,
		"rank": _explore_world.get_rank_title(_explore_level),
		"xp_into": _explore_xp_into,
		"xp_next": _explore_world.xp_for_level(_explore_level),
		"stars": _explore_stars,
		"quests_done": _explore_befriended.size(),
		"quests_total": _explore_world.npcs.size(),
		"chests_done": combined_chests.size(),
		"chests_total": _explore_world.chests.size() + _explore_world.realm_chests.size(),
		"blobs_done": _explore_blobs,
		"blobs_total": _explore_world.blobs.size(),
		"pads_done": combined_pads.size(),
		"pads_total": ExploreWorldScript.WEIGHT_PAD_SPECS.size() + _explore_world.realm_weight_pads.size(),
		"biome": _explore_world.get_biome_name(p_pos.x, p_pos.z),
		"kart_dist": Vector2(p_pos.x - _explore_kart_pos.x, p_pos.z - _explore_kart_pos.z).length(),
		"speed_kmh": absf(_explore_kart_speed) * 3.6,
		"prompt_label": _explore_prompt_label,
		"education_level": edu_lvl,
		"can_split": _explore_on_foot and _explore_player_id > 1,
		"available_layouts": avail_layouts,
		"active_cols": _explore_active_cols,
		"active_rows": _explore_active_rows,
		"split_screen": _explore_p2_active,
		"p2_id": _explore_p2_id,
		"p2_on_foot": _explore_p2_on_foot,
		"can_team_combine": can_team,
		"pad_feedback": _explore_pad_feedback,
		"unlocked_realms": _explore_unlocked_realms,
		"completed_shrines": _explore_completed_shrines,
		"world_map_open": _explore_world_map_open,
		"teleport_points": _build_explore_teleport_points(),
		"map": map_snap,
	})


func _on_explore_world_map_toggled(open_flag: bool) -> void:
	if _screen != "explore" or not is_instance_valid(_explore_world):
		return
	if open_flag and _hud.is_explore_morph_open():
		_hud.close_explore_morph_pad()
	_explore_world_map_open = open_flag
	_hud.set_explore_world_map_open(open_flag)
	_audio.play_sfx("click")
	_push_explore_hud()


func _build_explore_teleport_points() -> Array[Dictionary]:
	var pts: Array[Dictionary] = [
		{
			"id": "hub-welcome",
			"kind": "hub",
			"label": "Welcome Plaza",
			"subtitle": "Hub Island Spawn • Kart Bay",
			"canvas_pos": Vector2(3.2, 56.0),
			"yaw": PI,
			"unlocked": true,
			"num": 4,
			"color": Color("#43A047"),
		},
		{
			"id": "hub-fountain",
			"kind": "hub",
			"label": "Number Fountain",
			"subtitle": "Hub Island Center",
			"canvas_pos": Vector2(0.0, 12.0),
			"yaw": PI,
			"unlocked": true,
			"num": 0,
			"color": Color("#29B6F6"),
		},
		{
			"id": "hub-morph",
			"kind": "hub",
			"label": "Magic Morph Pad",
			"subtitle": "Transform 1–20",
			"canvas_pos": Vector2(ExploreWorldScript.MORPH_PAD_POS.x, ExploreWorldScript.MORPH_PAD_POS.z + 3.6),
			"yaw": atan2(0.0, -3.6),
			"unlocked": true,
			"num": 0,
			"color": Color("#AB47BC"),
		},
	]
	if not is_instance_valid(_explore_world):
		return pts

	for n_entry in _explore_world.npcs:
		var nid: String = str(n_entry["id"])
		var np: Vector3 = n_entry["pos"] as Vector3
		var num_v: int = int(n_entry["num"])
		var to_center := Vector2(-np.x, -np.z)
		var dir_in := to_center.normalized() if to_center.length() > 0.1 else Vector2(0.0, 1.0)
		var land_xz := Vector2(np.x, np.z) + dir_in * 3.6
		var face_yaw: float = atan2(np.x - land_xz.x, np.z - land_xz.y)
		pts.append({
			"id": "hub-%s" % nid,
			"kind": "npc",
			"label": "%s (%d)" % [str(n_entry["name"]), num_v],
			"subtitle": str(n_entry.get("biome", "Hub Friend")),
			"canvas_pos": land_xz,
			"yaw": face_yaw,
			"unlocked": true,
			"done": bool(_explore_befriended.get(nid, false)),
			"num": num_v,
			"color": n_entry.get("color", Color("#FACC15")),
		})

	for rm in _explore_world.realms:
		var rid: String = str(rm["id"])
		var npc_id: String = str(rm["npc_id"])
		var num_v: int = int(rm["number_id"])
		var is_unl: bool = bool(_explore_unlocked_realms.get(rid, false))
		var solved_c: int = 0
		for sh in _explore_world.shrines:
			if str(sh["realm_id"]) == rid and bool(_explore_completed_shrines.get(str(sh["id"]), false)):
				solved_c += 1
		var tp_xz := Vector2(float(rm["teleport_x"]), float(rm["teleport_z"]))
		var face_yaw: float = atan2(float(rm["center_x"]) - tp_xz.x, float(rm["center_z"]) - tp_xz.y)
		pts.append({
			"id": rid,
			"kind": "realm",
			"label": str(rm["name"]),
			"subtitle": str(rm["subtitle"]),
			"canvas_pos": tp_xz,
			"yaw": face_yaw,
			"unlocked": is_unl,
			"done": is_unl and solved_c >= 3,
			"solved_count": solved_c,
			"num": num_v,
			"color": Color(str(rm["accent_hex"])),
			"unlock_npc_tp": "hub-%s" % npc_id,
			"locked_hint": "Help Numberblock %d on Hub Island to unlock %s!" % [num_v, str(rm["name"])],
		})

	for rh in _explore_world.realm_hosts:
		var rh_id: String = str(rh["id"])
		var rid: String = str(rh["realm_id"])
		var rm: Dictionary = _explore_world.get_realm_by_id(rid)
		var is_unl: bool = bool(_explore_unlocked_realms.get(rid, false))
		var rpos: Vector3 = rh["pos"] as Vector3
		var tp_v: Vector3 = rh.get("teleport_pos", rpos) as Vector3
		var r_xz := Vector2(rpos.x, rpos.z)
		var txz := Vector2(tp_v.x, tp_v.z)
		var diff_h: Vector2 = r_xz - txz
		if diff_h.length() > 3.8 or diff_h.length() < 1.8:
			var rm_c := Vector2(float(rm.get("center_x", rpos.x)), float(rm.get("center_z", rpos.z)))
			var dir_c := (rm_c - r_xz).normalized() if (rm_c - r_xz).length() > 0.2 else Vector2(0.0, 1.0)
			txz = r_xz + dir_c * 3.4
		var face_yaw: float = atan2(rpos.x - txz.x, rpos.z - txz.y)
		var num_v: int = int(rh.get("num", 1))
		pts.append({
			"id": rh_id,
			"kind": "realm-host",
			"realm_id": rid,
			"label": "%s Guide" % str(rh.get("name", "Host")),
			"short_label": "Host #%d" % num_v,
			"subtitle": "%s • Island Guide" % str(rm.get("name", rid)),
			"canvas_pos": txz,
			"yaw": face_yaw,
			"unlocked": is_unl,
			"done": bool(_explore_talked_realm_hosts.get(rh_id, false)),
			"num": num_v,
			"color": Color(str(rh.get("accent_hex", "#38BDF8"))),
			"unlock_npc_tp": "hub-%s" % str(rm.get("npc_id", "npc-one")),
			"locked_hint": "Unlock %s first by helping #%d on Hub!" % [str(rm.get("name", rid)), num_v],
		})

	for sh in _explore_world.shrines:
		var sid: String = str(sh["id"])
		var rid: String = str(sh["realm_id"])
		var rm: Dictionary = _explore_world.get_realm_by_id(rid)
		var is_unl: bool = bool(_explore_unlocked_realms.get(rid, false))
		var spos: Vector3 = sh["pos"] as Vector3
		var tpos: Vector3 = sh["teleport_pos"] as Vector3
		var sp_xz := Vector2(spos.x, spos.z)
		var txz := Vector2(tpos.x, tpos.z)
		var diff_s: Vector2 = sp_xz - txz
		if diff_s.length() > 4.0 or diff_s.length() < 1.8:
			var rm_c := Vector2(float(rm.get("center_x", spos.x)), float(rm.get("center_z", spos.z)))
			var dir_c := (rm_c - sp_xz).normalized() if (rm_c - sp_xz).length() > 0.2 else Vector2(0.0, 1.0)
			txz = sp_xz + dir_c * 3.5
		var face_yaw: float = atan2(spos.x - txz.x, spos.z - txz.y)
		var num_v: int = int(sh["number_id"])
		pts.append({
			"id": sid,
			"kind": "shrine",
			"realm_id": rid,
			"label": str(sh["title"]),
			"subtitle": "%s • %s" % [str(rm.get("name", rid)), str(sh["topic_tag"])],
			"canvas_pos": txz,
			"yaw": face_yaw,
			"unlocked": is_unl,
			"done": bool(_explore_completed_shrines.get(sid, false)),
			"num": num_v,
			"color": Color(str(sh["accent_hex"])),
			"unlock_npc_tp": "hub-%s" % str(rm.get("npc_id", "npc-one")),
			"locked_hint": "Unlock %s first by helping #%d on Hub!" % [str(rm.get("name", rid)), num_v],
		})

	for rc in _explore_world.realm_chests:
		var cid: String = str(rc["id"])
		var rid: String = str(rc["realm_id"])
		var rm: Dictionary = _explore_world.get_realm_by_id(rid)
		var is_unl: bool = bool(_explore_unlocked_realms.get(rid, false))
		var cpos: Vector3 = rc["pos"] as Vector3
		var cp_xz := Vector2(cpos.x, cpos.z)
		var rm_c := Vector2(float(rm.get("center_x", cpos.x)), float(rm.get("center_z", cpos.z)))
		var dir_c := (rm_c - cp_xz).normalized() if (rm_c - cp_xz).length() > 0.2 else Vector2(0.0, 1.0)
		var txz: Vector2 = cp_xz + dir_c * 3.2
		var face_yaw: float = atan2(cpos.x - txz.x, cpos.z - txz.y)
		var rnum: int = int(rm.get("number_id", 1))
		pts.append({
			"id": cid,
			"kind": "realm-chest",
			"realm_id": rid,
			"label": str(rc["title"]),
			"short_label": "Chest",
			"subtitle": "%s • Realm Treasure" % str(rm.get("name", rid)),
			"canvas_pos": txz,
			"yaw": face_yaw,
			"unlocked": is_unl,
			"done": bool(_explore_opened_realm_chests.get(cid, false)),
			"num": rnum,
			"color": Color(str(rc.get("accent_hex", "#FACC15"))),
			"unlock_npc_tp": "hub-%s" % str(rm.get("npc_id", "npc-one")),
			"locked_hint": "Unlock %s first by helping #%d on Hub!" % [str(rm.get("name", rid)), rnum],
		})

	for rp in _explore_world.realm_weight_pads:
		var pid: String = str(rp["id"])
		var rid: String = str(rp["realm_id"])
		var rm: Dictionary = _explore_world.get_realm_by_id(rid)
		var is_unl: bool = bool(_explore_unlocked_realms.get(rid, false))
		var wpos: Vector3 = rp["pos"] as Vector3
		var wp_xz := Vector2(wpos.x, wpos.z)
		var rm_c := Vector2(float(rm.get("center_x", wpos.x)), float(rm.get("center_z", wpos.z)))
		var face_yaw: float = atan2(rm_c.x - wp_xz.x, rm_c.y - wp_xz.y)
		var rnum: int = int(rm.get("number_id", 1))
		pts.append({
			"id": pid,
			"kind": "pad",
			"realm_id": rid,
			"label": str(rp["title"]),
			"short_label": "Pad",
			"subtitle": str(rp.get("hint_prompt", "Step on the pad as the matching Numberblock!")),
			"canvas_pos": wp_xz,
			"yaw": face_yaw,
			"unlocked": is_unl,
			"done": bool(_explore_activated_realm_pads.get(pid, false)),
			"num": rnum,
			"color": Color(str(rm.get("accent_hex", "#F472B6"))),
			"unlock_npc_tp": "hub-%s" % str(rm.get("npc_id", "npc-one")),
			"locked_hint": "Unlock %s first by helping #%d on Hub!" % [str(rm.get("name", rid)), rnum],
		})
	return pts


func _on_explore_teleport(target_id: String) -> bool:
	if _screen != "explore" or not is_instance_valid(_explore_world):
		return false
	var target: Dictionary = {}
	for pt in _build_explore_teleport_points():
		if str(pt.get("id", "")) == target_id:
			target = pt
			break
	if target.is_empty():
		return false
	if not bool(target.get("unlocked", false)):
		_explore_pad_feedback = str(target.get("locked_hint", "Locked! Help that Numberblock first!"))
		_audio.play_sfx("error")
		_push_explore_hud()
		return false

	_on_explore_close_puzzle()
	_on_explore_close_morph_pad()
	_explore_hopping = false
	_explore_world_map_open = false
	_hud.set_explore_world_map_open(false)

	var txz: Vector2 = target["canvas_pos"] as Vector2
	var tyaw: float = float(target.get("yaw", PI))
	var gy: float = _explore_world.sample_ground_height(txz.x, txz.y)
	var dest_p := Vector3(txz.x, gy, txz.y)

	var side_v := Vector3(cos(tyaw), 0.0, -sin(tyaw)).normalized()
	var kart_dest: Vector3 = _clamp_island_xz(dest_p + side_v * 3.4)
	kart_dest.y = _explore_world.sample_ground_height(kart_dest.x, kart_dest.z)

	if _explore_on_foot:
		_explore_actor_pos = dest_p
		_explore_actor_yaw = tyaw
		_explore_actor_vy = 0.0
		if is_instance_valid(_explore_actor):
			_explore_actor.position = _explore_actor_pos
			_explore_actor.rotation.y = _explore_actor_yaw
		_explore_kart_pos = kart_dest
		_explore_kart_yaw = tyaw
		_explore_kart_speed = 0.0
		_explore_kart_vy = 0.0
		if is_instance_valid(_explore_kart):
			_explore_kart.position = _explore_kart_pos
			_explore_kart.rotation.y = _explore_kart_yaw
	else:
		_explore_kart_pos = dest_p
		_explore_kart_yaw = tyaw
		_explore_kart_speed = 0.0
		_explore_kart_vy = 0.0
		if is_instance_valid(_explore_kart):
			_explore_kart.position = _explore_kart_pos
			_explore_kart.rotation.y = _explore_kart_yaw

	_explore_cam_yaw = tyaw
	_cam1_look_init = false
	_update_explore_camera(0.0)
	_explore_pad_feedback = ""
	_audio.play_sfx("ability")
	_hud.show_explore_toast("Teleported to %s!" % str(target.get("label", "Destination")), str(target.get("subtitle", "")), Color("#38BDF8"))
	var arrived_p: Vector3 = _get_explore_focus_pos()
	_update_explore_proximity(arrived_p)
	_update_explore_realm_arrival(arrived_p)
	_push_explore_hud()
	return true
