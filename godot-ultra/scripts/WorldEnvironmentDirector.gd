class_name WorldEnvironmentDirector
extends Node3D

const SKY_SHADER_PATH := "res://shaders/sky_pixar_numberland.gdshader"

var world_env: WorldEnvironment
var env: Environment
var camera_attrs: CameraAttributesPractical
var sun_light: DirectionalLight3D
var fill_light: DirectionalLight3D

var _sky_shader: Shader = null
var _sky_mat: ShaderMaterial = null

var _current_atmosphere: String = "morning"
var _current_course: String = "grand-prix"
var _current_weather: String = "clear"
var _current_quality: String = "ultra"
var _is_split_screen: bool = false
var _bloom_boost: bool = false
var _base_sun_energy: float = 1.75
var _base_vol_density: float = 0.0012
var _initialized: bool = false

# Theme-owned anti-washout clobber guards (preserved across quality/weather/biome refreshes)
var _theme_sdfgi_energy: float = 0.82
var _theme_fog_sky_affect: float = 0.04
var _theme_vol_sky_affect: float = 0.05
var _theme_vol_density: float = 0.0012
var _theme_vol_anisotropy: float = 0.55
var _theme_contrast: float = 1.07
var _theme_saturation: float = 1.14
var _sky_refresh_frames: int = 0
var _photo_dof_active: bool = false

func _ready() -> void:
	_ensure_nodes()

func _process(_delta: float) -> void:
	if _sky_refresh_frames > 0:
		_sky_refresh_frames -= 1
		if _sky_refresh_frames == 0 and is_instance_valid(env) and is_instance_valid(env.sky):
			env.sky.process_mode = Sky.PROCESS_MODE_INCREMENTAL

func _ensure_nodes() -> void:
	if _initialized:
		return
	_initialized = true

	env = Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = Sky.new()
	env.sky.process_mode = Sky.PROCESS_MODE_INCREMENTAL
	env.sky.radiance_size = Sky.RADIANCE_SIZE_256

	env.tonemap_mode = Environment.TONE_MAPPER_AGX
	env.tonemap_white = 6.2
	env.tonemap_exposure = 1.00
	env.adjustment_enabled = true
	env.adjustment_saturation = _theme_saturation
	env.adjustment_contrast = _theme_contrast

	# Global illumination, ambient occlusion, reflections & glow
	env.sdfgi_enabled = true
	env.sdfgi_use_occlusion = true
	env.sdfgi_bounce_feedback = 0.56
	env.sdfgi_cascades = 4
	env.sdfgi_min_cell_size = 0.45
	env.sdfgi_energy = _theme_sdfgi_energy

	env.ssao_enabled = true
	env.ssao_radius = 1.35
	env.ssao_intensity = 1.25

	env.ssil_enabled = true
	env.ssil_radius = 4.0
	env.ssil_intensity = 0.85

	env.ssr_enabled = true
	env.ssr_max_steps = 48
	env.ssr_fade_in = 0.15
	env.ssr_fade_out = 2.0
	env.ssr_depth_tolerance = 0.25

	env.volumetric_fog_enabled = true
	env.volumetric_fog_density = _theme_vol_density
	env.volumetric_fog_anisotropy = _theme_vol_anisotropy
	env.volumetric_fog_gi_inject = 0.52
	env.volumetric_fog_detail_spread = 1.6
	env.volumetric_fog_sky_affect = _theme_vol_sky_affect

	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	env.fog_density = 0.00030
	env.fog_sky_affect = _theme_fog_sky_affect

	env.glow_enabled = true
	env.glow_hdr_threshold = 1.22
	env.glow_intensity = 0.55
	env.glow_bloom = 0.08
	env.glow_blend_mode = Environment.GLOW_BLEND_MODE_SCREEN

	camera_attrs = CameraAttributesPractical.new()
	camera_attrs.dof_blur_far_enabled = false
	camera_attrs.dof_blur_near_enabled = false
	camera_attrs.dof_blur_far_distance = 12.0
	camera_attrs.dof_blur_far_transition = 8.0
	camera_attrs.dof_blur_amount = 0.08
	camera_attrs.exposure_multiplier = 1.0

	world_env = WorldEnvironment.new()
	world_env.name = "WorldEnvironment"
	world_env.environment = env
	world_env.camera_attributes = camera_attrs
	add_child(world_env)

	sun_light = DirectionalLight3D.new()
	sun_light.name = "SunLight"
	sun_light.shadow_enabled = true
	sun_light.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sun_light.directional_shadow_max_distance = 260.0
	sun_light.directional_shadow_blend_splits = true
	sun_light.directional_shadow_split_1 = 0.07
	sun_light.directional_shadow_split_2 = 0.21
	sun_light.directional_shadow_split_3 = 0.50
	sun_light.shadow_bias = 0.025
	sun_light.shadow_normal_bias = 0.85
	sun_light.light_angular_distance = 1.0
	add_child(sun_light)

	fill_light = DirectionalLight3D.new()
	fill_light.name = "SkyFillLight"
	fill_light.shadow_enabled = false
	fill_light.light_specular = 0.0
	fill_light.light_energy = 0.32
	fill_light.light_color = Color("#9DD8FF")
	fill_light.rotation_degrees = Vector3(-35.0, -140.0, 0.0)
	add_child(fill_light)

	_ensure_sky_material()

func _ensure_sky_material() -> ShaderMaterial:
	if _sky_shader == null and ResourceLoader.exists(SKY_SHADER_PATH):
		_sky_shader = ResourceLoader.load(SKY_SHADER_PATH) as Shader
	if _sky_mat == null and _sky_shader != null:
		_sky_mat = ShaderMaterial.new()
		_sky_mat.shader = _sky_shader
	if _sky_mat != null and env != null and env.sky != null:
		env.sky.sky_material = _sky_mat
	return _sky_mat

func get_sun_direction() -> Vector3:
	_ensure_nodes()
	# Godot DirectionalLight3D emits along -Z, so +basis.z points TOWARD the sun/moon
	if sun_light.is_inside_tree():
		return sun_light.global_transform.basis.z.normalized()
	return sun_light.transform.basis.z.normalized()

func setup(
	atmosphere: String,
	course_layout: String,
	weather: String,
	quality: String,
	is_split_screen: bool
) -> void:
	_ensure_nodes()
	_current_atmosphere = atmosphere
	_current_course = course_layout
	_current_weather = weather
	_current_quality = quality
	_is_split_screen = is_split_screen

	set_atmosphere(atmosphere)
	set_course_biome(course_layout)
	set_weather(weather)
	apply_quality_tier(quality, is_split_screen)

func set_atmosphere(theme: String) -> void:
	_ensure_nodes()
	_current_atmosphere = theme

	var sky_top := Color("#0F6FD8")
	var sky_mid := Color("#38BDF8")
	var sky_horizon := Color("#C4EEFF")
	var ground_col := Color("#226A4A")
	var sky_sun_col := Color("#FFF7DF")
	var cloud_lit := Color("#FFFDF8")
	var cloud_shadow := Color("#9BC2DE")
	var aurora_a := Color("#1DE9B6")
	var aurora_b := Color("#B94DFF")
	var starlight_mix := 0.0
	var sunset_mix := 0.0
	var cloud_coverage := 0.56

	var sun_col := Color("#FFF6E0")
	var sun_rot := Vector3(-44.0, 34.0, 0.0)
	var fill_col := Color("#9DD8FF")
	var fill_energy := 0.32

	env.tonemap_mode = Environment.TONE_MAPPER_AGX

	match theme:
		"sunset":
			sky_top = Color("#1E1B5E")
			sky_mid = Color("#B8426B")
			sky_horizon = Color("#FF9A52")
			ground_col = Color("#3A293B")
			sky_sun_col = Color("#FFE194")
			cloud_lit = Color("#FFD2A6")
			cloud_shadow = Color("#6D4573")
			starlight_mix = 0.0
			sunset_mix = 1.0
			cloud_coverage = 0.62

			sun_col = Color("#FF9F5A")
			_base_sun_energy = 1.68
			sun_rot = Vector3(-20.0, 56.0, 0.0)
			fill_col = Color("#8E7CE6")
			fill_energy = 0.34
			env.ambient_light_color = Color("#FFC9A6")
			env.ambient_light_sky_contribution = 0.78
			env.ambient_light_energy = 0.46

			env.tonemap_white = 6.0
			env.tonemap_exposure = 0.98
			_theme_sdfgi_energy = 0.78
			_theme_fog_sky_affect = 0.05
			_theme_vol_sky_affect = 0.06
			_theme_vol_density = 0.0020
			_theme_vol_anisotropy = 0.72
			_theme_contrast = 1.09
			_theme_saturation = 1.18
		"starlight":
			sky_top = Color("#050B1F")
			sky_mid = Color("#0E1F4D")
			sky_horizon = Color("#1F3973")
			ground_col = Color("#09132B")
			sky_sun_col = Color("#DCEBFF")
			cloud_lit = Color("#364D87")
			cloud_shadow = Color("#14214A")
			aurora_a = Color("#1DE9B6")
			aurora_b = Color("#B94DFF")
			starlight_mix = 1.0
			sunset_mix = 0.0
			cloud_coverage = 0.28

			sun_col = Color("#A4CCFF")
			_base_sun_energy = 0.92
			sun_rot = Vector3(-36.0, -44.0, 0.0)
			fill_col = Color("#5E6AE8")
			fill_energy = 0.30
			env.ambient_light_color = Color("#364B8A")
			env.ambient_light_sky_contribution = 0.65
			env.ambient_light_energy = 0.42

			env.tonemap_white = 5.8
			env.tonemap_exposure = 1.02
			_theme_sdfgi_energy = 0.72
			_theme_fog_sky_affect = 0.03
			_theme_vol_sky_affect = 0.05
			_theme_vol_density = 0.0018
			_theme_vol_anisotropy = 0.50
			_theme_contrast = 1.10
			_theme_saturation = 1.14
		_:
			# morning
			sky_top = Color("#0F6FD8")
			sky_mid = Color("#38BDF8")
			sky_horizon = Color("#C4EEFF")
			ground_col = Color("#226A4A")
			sky_sun_col = Color("#FFF7DF")
			cloud_lit = Color("#FFFDF8")
			cloud_shadow = Color("#9BC2DE")
			starlight_mix = 0.0
			sunset_mix = 0.0
			cloud_coverage = 0.56

			sun_col = Color("#FFF6E0")
			_base_sun_energy = 1.75
			sun_rot = Vector3(-44.0, 34.0, 0.0)
			fill_col = Color("#9DD8FF")
			fill_energy = 0.32
			env.ambient_light_color = Color("#CDEFFF")
			env.ambient_light_sky_contribution = 0.88
			env.ambient_light_energy = 0.56

			env.tonemap_white = 6.2
			env.tonemap_exposure = 1.00
			_theme_sdfgi_energy = 0.82
			_theme_fog_sky_affect = 0.04
			_theme_vol_sky_affect = 0.05
			_theme_vol_density = 0.0012
			_theme_vol_anisotropy = 0.55
			_theme_contrast = 1.07
			_theme_saturation = 1.14

	# Apply directional light orientation BEFORE sampling get_sun_direction() for sky_dir sync
	sun_light.light_color = sun_col
	sun_light.rotation_degrees = sun_rot
	fill_light.light_color = fill_col
	fill_light.light_energy = fill_energy

	env.adjustment_contrast = _theme_contrast
	env.adjustment_saturation = _theme_saturation
	env.sdfgi_energy = _theme_sdfgi_energy
	env.fog_sky_affect = _theme_fog_sky_affect
	env.volumetric_fog_sky_affect = _theme_vol_sky_affect
	env.volumetric_fog_anisotropy = _theme_vol_anisotropy
	env.volumetric_fog_detail_spread = 1.6

	_apply_pixar_sky(
		sky_top,
		sky_mid,
		sky_horizon,
		ground_col,
		sky_sun_col,
		cloud_lit,
		cloud_shadow,
		aurora_a,
		aurora_b,
		get_sun_direction(),
		starlight_mix,
		sunset_mix,
		cloud_coverage
	)

	_refresh_biome_and_weather()

func _apply_pixar_sky(
	sky_top: Color,
	sky_mid: Color,
	sky_horizon: Color,
	ground_col: Color,
	sky_sun_col: Color,
	cloud_lit: Color,
	cloud_shadow: Color,
	aurora_a: Color,
	aurora_b: Color,
	sun_dir: Vector3,
	starlight_mix: float,
	sunset_mix: float,
	cloud_coverage: float
) -> void:
	var mat: ShaderMaterial = _ensure_sky_material()
	if mat != null:
		mat.set_shader_parameter("sky_top_color", sky_top)
		mat.set_shader_parameter("sky_mid_color", sky_mid)
		mat.set_shader_parameter("sky_horizon_color", sky_horizon)
		mat.set_shader_parameter("ground_horizon_color", sky_horizon.lerp(ground_col, 0.58))
		mat.set_shader_parameter("ground_bottom_color", ground_col.darkened(0.28))
		mat.set_shader_parameter("sun_color", sky_sun_col)
		mat.set_shader_parameter("cloud_lit_color", cloud_lit)
		mat.set_shader_parameter("cloud_shadow_color", cloud_shadow)
		mat.set_shader_parameter("aurora_color_a", aurora_a)
		mat.set_shader_parameter("aurora_color_b", aurora_b)
		mat.set_shader_parameter("sun_dir", sun_dir)
		mat.set_shader_parameter("starlight_mix", starlight_mix)
		mat.set_shader_parameter("sunset_mix", sunset_mix)
		mat.set_shader_parameter("cloud_coverage", cloud_coverage)
		mat.set_shader_parameter("sky_energy", 1.0)
		env.sky.sky_material = mat
		env.sky.process_mode = Sky.PROCESS_MODE_REALTIME
		_sky_refresh_frames = 1
		return

	# Last-resort fallback only if sky shader file is missing (never PanoramaSkyMaterial)
	var proc := ProceduralSkyMaterial.new()
	proc.sky_top_color = sky_top
	proc.sky_horizon_color = sky_horizon
	proc.ground_bottom_color = ground_col.darkened(0.28)
	proc.ground_horizon_color = sky_horizon.lerp(ground_col, 0.58)
	proc.sun_angle_max = 18.0
	env.sky.sky_material = proc

func set_course_biome(course_layout: String) -> void:
	_ensure_nodes()
	_current_course = course_layout
	_refresh_biome_and_weather()

func set_weather(weather: String) -> void:
	_ensure_nodes()
	_current_weather = weather
	_refresh_biome_and_weather()

func _refresh_biome_and_weather() -> void:
	var fog_col := Color("#CBEFFF")
	var vol_albedo := Color("#E3F7FF")
	var vol_emission := Color("#90D8F5")
	var vol_emission_energy := 0.04 if _current_atmosphere == "starlight" else 0.08
	var exp_fog_density := 0.00028

	match _current_course:
		"grand-prix":
			_base_vol_density = _theme_vol_density
			fog_col = Color("#FFE3C2")
			vol_albedo = Color("#FFF0DB")
			vol_emission = Color("#FFCC99")
			exp_fog_density = 0.00024
		"coaster":
			# Glowing cloud sea under the elevated Sky Coaster viaduct!
			_base_vol_density = 0.0068
			fog_col = Color("#E8F6FF")
			vol_albedo = Color("#FFFFFF")
			vol_emission = Color("#C8ECFF")
			vol_emission_energy = 0.50
			exp_fog_density = 0.00048
		_:
			# classic Alpine meadow / R = 178m Explore archipelago crisp atmospheric depth
			_base_vol_density = _theme_vol_density
			fog_col = Color("#C8F2E4")
			vol_albedo = Color("#E4FFF6")
			vol_emission = Color("#A5E8D5")
			exp_fog_density = 0.00032

	if _current_atmosphere == "sunset":
		fog_col = fog_col.lerp(Color("#FF9E75"), 0.55)
		vol_albedo = vol_albedo.lerp(Color("#FFB694"), 0.55)
		vol_emission = vol_emission.lerp(Color("#FF8A65"), 0.50)
	elif _current_atmosphere == "starlight":
		fog_col = fog_col.lerp(Color("#1A2A52"), 0.78)
		vol_albedo = vol_albedo.lerp(Color("#2D437D"), 0.75)
		vol_emission = vol_emission.lerp(Color("#3949AB"), 0.65)

	var is_wet := _current_weather == "sunshower" or _current_weather == "rain"
	if is_wet:
		sun_light.light_energy = _base_sun_energy * 0.85
		env.volumetric_fog_density = _base_vol_density * 1.45
		env.fog_density = exp_fog_density * 1.4
		env.ssr_max_steps = 64
	else:
		sun_light.light_energy = _base_sun_energy
		env.volumetric_fog_density = _base_vol_density
		env.fog_density = exp_fog_density
		env.ssr_max_steps = 48

	# Restore theme-owned clobber-guarded fog, GI & color grading parameters
	env.fog_light_color = fog_col
	env.fog_sky_affect = _theme_fog_sky_affect
	env.volumetric_fog_albedo = vol_albedo
	env.volumetric_fog_emission = vol_emission
	env.volumetric_fog_emission_energy = vol_emission_energy
	env.volumetric_fog_sky_affect = _theme_vol_sky_affect
	env.volumetric_fog_anisotropy = _theme_vol_anisotropy
	env.volumetric_fog_detail_spread = 1.6
	env.adjustment_contrast = _theme_contrast
	env.adjustment_saturation = _theme_saturation
	env.sdfgi_energy = _theme_sdfgi_energy
	apply_quality_tier(_current_quality, _is_split_screen)

func apply_quality_tier(quality: String, is_split_screen: bool) -> void:
	_ensure_nodes()
	_current_quality = quality
	_is_split_screen = is_split_screen

	var effective := quality
	if is_split_screen:
		effective = "balanced"
	var is_wet := _current_weather == "sunshower" or _current_weather == "rain"

	var shadow_atlas_size: int = 4096
	match effective:
		"balanced":
			shadow_atlas_size = 1024
			env.sdfgi_enabled = false
			env.ssr_enabled = false
			env.ssil_enabled = false
			env.ssao_enabled = true
			env.ssao_radius = 1.05
			env.ssao_intensity = 0.85
			env.volumetric_fog_enabled = (_current_course == "coaster")
			env.sky.radiance_size = Sky.RADIANCE_SIZE_128
			sun_light.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
			sun_light.directional_shadow_max_distance = 140.0
		"high":
			# High: balanced 3-cascade SDFGI + moderate SSR + SSAO + 2048px 4-split shadows
			shadow_atlas_size = 2048
			env.sdfgi_enabled = true
			env.sdfgi_cascades = 3
			env.sdfgi_min_cell_size = 0.60
			env.sdfgi_use_occlusion = true
			env.sdfgi_bounce_feedback = 0.45
			env.sdfgi_energy = _theme_sdfgi_energy
			env.sdfgi_y_scale = Environment.SDFGI_Y_SCALE_75_PERCENT
			env.ssr_enabled = true
			env.ssr_max_steps = 32 if is_wet else 24
			env.ssil_enabled = false
			env.ssao_enabled = true
			env.ssao_radius = 1.20
			env.ssao_intensity = 1.05
			env.volumetric_fog_enabled = true
			env.sky.radiance_size = Sky.RADIANCE_SIZE_256
			sun_light.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
			sun_light.directional_shadow_max_distance = 185.0
		_:
			# Ultra (default): max Forward+ look — 4-cascade SDFGI + SSIL + SSAO + SSR + Volumetric Fog + 4096px 260m shadows
			shadow_atlas_size = 4096
			env.sdfgi_enabled = true
			env.sdfgi_cascades = 4
			env.sdfgi_min_cell_size = 0.45
			env.sdfgi_use_occlusion = true
			env.sdfgi_bounce_feedback = 0.56
			env.sdfgi_energy = _theme_sdfgi_energy
			env.sdfgi_y_scale = Environment.SDFGI_Y_SCALE_75_PERCENT
			env.ssr_enabled = true
			env.ssr_max_steps = 56 if is_wet else 44
			env.ssil_enabled = true
			env.ssil_radius = 4.0
			env.ssil_intensity = 0.85
			env.ssao_enabled = true
			env.ssao_radius = 1.35
			env.ssao_intensity = 1.25
			env.volumetric_fog_enabled = true
			env.fog_enabled = true
			env.sky.radiance_size = Sky.RADIANCE_SIZE_256
			sun_light.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
			sun_light.directional_shadow_max_distance = 260.0

	RenderingServer.directional_shadow_atlas_set_size(shadow_atlas_size, true)

	# Enforce theme-owned clobber guards after quality tier adjustments
	env.fog_sky_affect = _theme_fog_sky_affect
	env.volumetric_fog_sky_affect = _theme_vol_sky_affect
	env.volumetric_fog_anisotropy = _theme_vol_anisotropy
	env.volumetric_fog_detail_spread = 1.6
	env.adjustment_contrast = _theme_contrast
	env.adjustment_saturation = _theme_saturation

func set_dof_drama(enabled: bool, focus_dist: float = 18.0, blur_amount: float = 0.035) -> void:
	_ensure_nodes()
	_photo_dof_active = false
	camera_attrs.dof_blur_near_enabled = false
	camera_attrs.dof_blur_far_enabled = enabled
	camera_attrs.dof_blur_far_distance = maxf(26.0, focus_dist + 12.0)
	camera_attrs.dof_blur_far_transition = 10.0
	camera_attrs.dof_blur_amount = clampf(blur_amount, 0.01, 0.045)


## Dedicated Photo Mode Depth-of-Field path that bypasses gameplay DoF distance/blur clamps (fixes B20).
func set_photo_dof(enabled: bool, focus_distance: float = 6.0, blur_amount: float = 0.14) -> void:
	_ensure_nodes()
	_photo_dof_active = enabled
	if not enabled:
		camera_attrs.dof_blur_far_enabled = false
		camera_attrs.dof_blur_near_enabled = false
		camera_attrs.dof_blur_amount = 0.0
		return
	var dist: float = clampf(focus_distance, 1.2, 80.0)
	var blur: float = clampf(blur_amount, 0.0, 0.35)
	camera_attrs.dof_blur_far_enabled = blur > 0.002
	camera_attrs.dof_blur_far_distance = dist + maxf(1.4, dist * 0.28)
	camera_attrs.dof_blur_far_transition = clampf(dist * 0.65, 2.0, 14.0)
	camera_attrs.dof_blur_near_enabled = blur > 0.002 and dist > 2.6
	camera_attrs.dof_blur_near_distance = maxf(0.8, dist * 0.42)
	camera_attrs.dof_blur_near_transition = maxf(0.8, dist * 0.30)
	camera_attrs.dof_blur_amount = blur

func set_bloom_boost(active: bool) -> void:
	_ensure_nodes()
	_bloom_boost = active
	if _bloom_boost:
		env.glow_hdr_threshold = 1.16
		env.glow_intensity = 0.68
		env.glow_bloom = 0.12
	else:
		env.glow_hdr_threshold = 1.22
		env.glow_intensity = 0.55
		env.glow_bloom = 0.08

func update_follow_light(_focus_pos: Vector3, _dt: float) -> void:
	# DirectionalLight3D lighting depends only on rotation; moving global_position
	# every frame unnecessarily dirties transforms & SDFGI light state.
	pass
