class_name WorldEnvironmentDirector
extends Node3D

var world_env: WorldEnvironment
var env: Environment
var camera_attrs: CameraAttributesPractical
var sun_light: DirectionalLight3D
var fill_light: DirectionalLight3D

var _current_atmosphere: String = "morning"
var _current_course: String = "grand-prix"
var _current_weather: String = "clear"
var _current_quality: String = "ultra"
var _is_split_screen: bool = false
var _bloom_boost: bool = false
var _base_sun_energy: float = 1.85
var _base_vol_density: float = 0.0022
var _initialized: bool = false

func _ready() -> void:
	_ensure_nodes()

func _ensure_nodes() -> void:
	if _initialized:
		return
	_initialized = true

	env = Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = Sky.new()
	env.tonemap_mode = Environment.TONE_MAPPER_AGX
	env.tonemap_white = 6.5
	env.tonemap_exposure = 1.06
	env.adjustment_enabled = true
	env.adjustment_saturation = 1.10
	env.adjustment_contrast = 1.04

	# Global illumination, ambient occlusion, reflections & glow
	env.sdfgi_enabled = true
	env.sdfgi_use_occlusion = true
	env.sdfgi_bounce_feedback = 0.56
	env.sdfgi_cascades = 4
	env.sdfgi_min_cell_size = 0.45
	env.sdfgi_energy = 1.10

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
	env.volumetric_fog_density = 0.0020
	env.volumetric_fog_anisotropy = 0.48
	env.volumetric_fog_gi_inject = 0.72

	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	env.fog_density = 0.00034
	env.fog_sky_affect = 0.30

	env.glow_enabled = true
	env.glow_hdr_threshold = 1.32
	env.glow_intensity = 0.44
	env.glow_bloom = 0.06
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
	sun_light.shadow_bias = 0.04
	sun_light.shadow_normal_bias = 1.5
	sun_light.light_angular_distance = 1.2
	add_child(sun_light)

	fill_light = DirectionalLight3D.new()
	fill_light.name = "SkyFillLight"
	fill_light.shadow_enabled = false
	fill_light.light_energy = 0.34
	fill_light.light_color = Color("#B3E5FC")
	fill_light.rotation_degrees = Vector3(-35.0, -140.0, 0.0)
	add_child(fill_light)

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

	var hdri_path := "res://assets/hdri/morning.hdr"
	var sky_top := Color("#38BDF8")
	var sky_horizon := Color("#BAE6FD")
	var ground_col := Color("#4CAF50")
	var sun_col := Color("#FFF6E5")
	var sun_rot := Vector3(-44.0, 34.0, 0.0)
	var fill_col := Color("#B3E5FC")
	var fill_energy := 0.34

	match theme:
		"sunset":
			hdri_path = "res://assets/hdri/sunset.hdr"
			sky_top = Color("#3B2D6E")
			sky_horizon = Color("#FF9E6D")
			ground_col = Color("#6D4C41")
			sun_col = Color("#FFB074")
			_base_sun_energy = 1.65
			sun_rot = Vector3(-22.0, 58.0, 0.0)
			fill_col = Color("#CE93D8")
			fill_energy = 0.38
			env.ambient_light_color = Color("#FFD6B8")
			env.ambient_light_sky_contribution = 0.85
			env.ambient_light_energy = 0.92
			env.tonemap_exposure = 1.08
		"starlight":
			hdri_path = "res://assets/hdri/starlight.hdr"
			sky_top = Color("#0D1B3E")
			sky_horizon = Color("#283E76")
			ground_col = Color("#1B2845")
			sun_col = Color("#B5D2FF")
			_base_sun_energy = 1.12
			sun_rot = Vector3(-38.0, -42.0, 0.0)
			fill_col = Color("#5C6BC0")
			fill_energy = 0.42
			env.ambient_light_color = Color("#455A9E")
			env.ambient_light_sky_contribution = 0.72
			env.ambient_light_energy = 0.88
			env.tonemap_exposure = 1.15
		_:
			# morning
			hdri_path = "res://assets/hdri/morning.hdr"
			sky_top = Color("#29B6F6")
			sky_horizon = Color("#D9F4FF")
			ground_col = Color("#66BB6A")
			sun_col = Color("#FFF6E5")
			_base_sun_energy = 1.85
			sun_rot = Vector3(-44.0, 34.0, 0.0)
			fill_col = Color("#B3E5FC")
			fill_energy = 0.34
			env.ambient_light_color = Color("#E1F5FE")
			env.ambient_light_sky_contribution = 0.92
			env.ambient_light_energy = 0.95
			env.tonemap_white = 6.5
			env.tonemap_exposure = 1.06

	_apply_sky_resource(hdri_path, sky_top, sky_horizon, ground_col)
	sun_light.light_color = sun_col
	sun_light.rotation_degrees = sun_rot
	fill_light.light_color = fill_col
	fill_light.light_energy = fill_energy

	_refresh_biome_and_weather()

func _apply_sky_resource(
	hdri_path: String,
	sky_top: Color,
	sky_horizon: Color,
	ground_col: Color
) -> void:
	if ResourceLoader.exists(hdri_path):
		var hdr_tex: Variant = ResourceLoader.load(hdri_path)
		if hdr_tex is Texture2D:
			var pano := PanoramaSkyMaterial.new()
			pano.panorama = hdr_tex
			pano.energy_multiplier = 1.18 if _current_atmosphere != "starlight" else 1.28
			env.sky.sky_material = pano
			return

	var proc := ProceduralSkyMaterial.new()
	proc.sky_top_color = sky_top
	proc.sky_horizon_color = sky_horizon
	proc.ground_bottom_color = ground_col.darkened(0.35)
	proc.ground_horizon_color = sky_horizon.lerp(ground_col, 0.45)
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
	var vol_emission_energy := 0.16
	var exp_fog_density := 0.00028

	match _current_course:
		"grand-prix":
			_base_vol_density = 0.00072
			fog_col = Color("#FFE3C2")
			vol_albedo = Color("#FFF0DB")
			vol_emission = Color("#FFCC99")
			vol_emission_energy = 0.15
			exp_fog_density = 0.00024
		"coaster":
			# Glowing cloud sea under the elevated Sky Coaster viaduct!
			_base_vol_density = 0.0068
			fog_col = Color("#E8F6FF")
			vol_albedo = Color("#FFFFFF")
			vol_emission = Color("#C8ECFF")
			vol_emission_energy = 0.62
			exp_fog_density = 0.00048
		_:
			# classic Alpine meadow / R = 178m Explore archipelago crisp atmospheric depth
			_base_vol_density = 0.00072
			fog_col = Color("#C8F2E4")
			vol_albedo = Color("#E4FFF6")
			vol_emission = Color("#A5E8D5")
			vol_emission_energy = 0.18
			exp_fog_density = 0.00034

	if _current_atmosphere == "sunset":
		fog_col = fog_col.lerp(Color("#FF9E75"), 0.55)
		vol_albedo = vol_albedo.lerp(Color("#FFB694"), 0.55)
		vol_emission = vol_emission.lerp(Color("#FF8A65"), 0.5)
	elif _current_atmosphere == "starlight":
		fog_col = fog_col.lerp(Color("#1A2A52"), 0.78)
		vol_albedo = vol_albedo.lerp(Color("#2D437D"), 0.75)
		vol_emission = vol_emission.lerp(Color("#3949AB"), 0.65)
		vol_emission_energy *= 0.7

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

	env.fog_light_color = fog_col
	env.fog_sky_affect = 0.30
	env.volumetric_fog_albedo = vol_albedo
	env.volumetric_fog_emission = vol_emission
	env.volumetric_fog_emission_energy = vol_emission_energy
	apply_quality_tier(_current_quality, _is_split_screen)

func apply_quality_tier(quality: String, is_split_screen: bool) -> void:
	_ensure_nodes()
	_current_quality = quality
	_is_split_screen = is_split_screen

	var effective := quality
	if is_split_screen:
		effective = "balanced"
	var is_wet := _current_weather == "sunshower" or _current_weather == "rain"

	match effective:
		"balanced":
			env.sdfgi_enabled = false
			env.ssr_enabled = false
			env.ssil_enabled = false
			env.ssao_enabled = true
			env.ssao_radius = 1.05
			env.ssao_intensity = 0.85
			env.volumetric_fog_enabled = (_current_course == "coaster")
			sun_light.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
			sun_light.directional_shadow_max_distance = 145.0
		"high":
			# High: crisp 3-cascade SDFGI + SSR + SSAO + Volumetric Fog + 4-split shadows
			env.sdfgi_enabled = true
			env.sdfgi_cascades = 3
			env.sdfgi_min_cell_size = 0.55
			env.sdfgi_use_occlusion = true
			env.sdfgi_bounce_feedback = 0.48
			env.sdfgi_y_scale = Environment.SDFGI_Y_SCALE_75_PERCENT
			env.ssr_enabled = true
			env.ssr_max_steps = 36 if is_wet else 28
			env.ssil_enabled = false
			env.ssao_enabled = true
			env.ssao_radius = 1.25
			env.ssao_intensity = 1.1
			env.volumetric_fog_enabled = true
			sun_light.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
			sun_light.directional_shadow_max_distance = 185.0
		_:
			# Ultra (default): max Forward+ look — 4-cascade SDFGI + SSIL + SSAO + SSR + Volumetric Fog + 260m shadows
			env.sdfgi_enabled = true
			env.sdfgi_cascades = 4
			env.sdfgi_min_cell_size = 0.45
			env.sdfgi_use_occlusion = true
			env.sdfgi_bounce_feedback = 0.56
			env.sdfgi_energy = 1.10
			env.sdfgi_y_scale = Environment.SDFGI_Y_SCALE_75_PERCENT
			env.ssr_enabled = true
			env.ssr_max_steps = 64 if is_wet else 48
			env.ssil_enabled = true
			env.ssil_radius = 4.0
			env.ssil_intensity = 0.85
			env.ssao_enabled = true
			env.ssao_radius = 1.35
			env.ssao_intensity = 1.25
			env.volumetric_fog_enabled = true
			env.fog_enabled = true
			sun_light.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
			sun_light.directional_shadow_max_distance = 260.0

func set_dof_drama(enabled: bool, focus_dist: float = 18.0, blur_amount: float = 0.035) -> void:
	_ensure_nodes()
	camera_attrs.dof_blur_far_enabled = enabled
	camera_attrs.dof_blur_far_distance = maxf(26.0, focus_dist + 12.0)
	camera_attrs.dof_blur_far_transition = 10.0
	camera_attrs.dof_blur_amount = clampf(blur_amount, 0.01, 0.045)

func set_bloom_boost(active: bool) -> void:
	_ensure_nodes()
	_bloom_boost = active
	if _bloom_boost:
		env.glow_hdr_threshold = 1.22
		env.glow_intensity = 0.62
		env.glow_bloom = 0.12
	else:
		env.glow_hdr_threshold = 1.32
		env.glow_intensity = 0.42
		env.glow_bloom = 0.06

func update_follow_light(_focus_pos: Vector3, _dt: float) -> void:
	# DirectionalLight3D lighting depends only on rotation; moving global_position
	# every frame unnecessarily dirties transforms & SDFGI light state.
	pass
