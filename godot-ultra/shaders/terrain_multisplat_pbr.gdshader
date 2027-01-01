shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

#include "res://shaders/nbr_common.gdshaderinc"

uniform sampler2D grass_albedo : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D grass_normal : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D grass_rough : hint_default_white, filter_linear_mipmap, repeat_enable;

uniform sampler2D rock_albedo : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D rock_normal : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D rock_rough : hint_default_white, filter_linear_mipmap, repeat_enable;

uniform sampler2D stone_albedo : source_color, filter_linear_mipmap, repeat_enable;

uniform float grass_scale = 0.085;
uniform float rock_scale = 0.055;
uniform float stone_scale = 0.115;
uniform float is_canyon = 0.0;
uniform float is_alpine = 0.0;
uniform float snow_height = 24.0;
uniform float wetness = 0.0;
uniform float enable_cloud_shadows = 1.0;
uniform float water_level = -999.0;
uniform vec3 ground_tint : source_color = vec3(0.76, 1.05, 0.72);
uniform vec3 canyon_sand_tint : source_color = vec3(1.18, 0.68, 0.42);
uniform vec3 canyon_strata_tint : source_color = vec3(0.86, 0.40, 0.24);

varying vec3 world_pos;
varying vec3 world_norm;

vec3 sample_triplanar_color(sampler2D tex, vec3 wp, vec3 w_blend, float sc) {
	vec3 cx = texture(tex, wp.zy * sc).rgb;
	vec3 cy = texture(tex, wp.xz * sc).rgb;
	vec3 cz = texture(tex, wp.xy * sc).rgb;
	return cx * w_blend.x + cy * w_blend.y + cz * w_blend.z;
}

float sample_triplanar_float(sampler2D tex, vec3 wp, vec3 w_blend, float sc) {
	float rx = texture(tex, wp.zy * sc).r;
	float ry = texture(tex, wp.xz * sc).r;
	float rz = texture(tex, wp.xy * sc).r;
	return rx * w_blend.x + ry * w_blend.y + rz * w_blend.z;
}

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	world_norm = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

void fragment() {
	vec3 wn = normalize(world_norm);
	vec3 n_abs = pow(abs(wn), vec3(4.0));
	vec3 w_blend = n_abs / max(n_abs.x + n_abs.y + n_abs.z, 0.001);

	vec2 xz_grass = world_pos.xz * grass_scale;
	mat2 rot_macro = mat2(vec2(0.8, -0.6), vec2(0.6, 0.8));
	mat2 rot_macro_inv = mat2(vec2(0.8, 0.6), vec2(-0.6, 0.8));
	vec2 xz_grass_macro = (rot_macro * xz_grass) * 0.27;
	vec2 xz_stone = world_pos.xz * stone_scale;

	float macro = pcg_noise2d(world_pos.xz * 0.018);
	float micro = pcg_noise2d(world_pos.xz * 0.095);
	float macro_blend = smoothstep(0.20, 0.80, macro);

	// Dual-octave rotated grass sampling eliminates visible repetition at mid/far distance
	vec3 g_alb_near = texture(grass_albedo, xz_grass).rgb;
	vec3 g_alb_macro = texture(grass_albedo, xz_grass_macro).rgb;
	vec3 g_col = mix(g_alb_near, g_alb_macro, 0.36 + macro_blend * 0.28) * ground_tint;
	g_col *= mix(0.86, 1.14, macro * 0.7 + micro * 0.3);

	// Properly decode tangent-space [0,1] grass normals BEFORE blending, then Whiteout to world-space
	vec3 g_nrm_near = decode_normal_xy_scaled(texture(grass_normal, xz_grass).rgb, 0.65);
	vec3 g_nrm_macro = decode_normal_xy_scaled(texture(grass_normal, xz_grass_macro).rgb, 0.65);
	g_nrm_macro.xy = rot_macro_inv * g_nrm_macro.xy;
	vec3 g_tan = normalize(mix(g_nrm_near, g_nrm_macro, 0.34 + macro_blend * 0.22));
	vec3 g_norm_w = normalize(vec3(g_tan.x + wn.x, abs(g_tan.z) * wn.y, g_tan.y + wn.z));

	float g_rgh_near = texture(grass_rough, xz_grass).r;
	float g_rgh_macro = texture(grass_rough, xz_grass_macro).r;
	float g_rough = clamp(mix(g_rgh_near, g_rgh_macro, 0.42) * 0.92, 0.55, 0.96);

	vec3 r_col = g_col;
	vec3 r_norm_w = g_norm_w;
	float r_rough = g_rough;

	vec3 s_col = texture(stone_albedo, xz_stone).rgb;

	// Vertex color COLOR.r encodes shoulder-to-valley transition (0 at curb edge -> 1 outside)
	float shoulder_mix = 1.0 - smoothstep(0.06, 0.68, COLOR.r);
	float cliff_mask = 1.0 - smoothstep(0.50, 0.80, clamp(wn.y, -1.0, 1.0));

	if (cliff_mask > 0.015 || is_canyon > 0.5) {
		r_col = sample_triplanar_color(rock_albedo, world_pos, w_blend, rock_scale);
		r_norm_w = triplanar_normal_whiteout(rock_normal, world_pos, wn, w_blend, rock_scale, 0.72);
		r_rough = clamp(sample_triplanar_float(rock_rough, world_pos, w_blend, rock_scale), 0.52, 0.95);
	}

	if (is_canyon > 0.5) {
		float strata_wave = sin(world_pos.y * 0.85 + sin(world_pos.x * 0.035 + world_pos.z * 0.03) * 1.6);
		vec3 sand_ground = s_col * canyon_sand_tint * mix(0.88, 1.12, macro);
		vec3 cliff_sand = r_col * mix(canyon_sand_tint, canyon_strata_tint, strata_wave * 0.5 + 0.5) * 1.05;
		g_col = mix(sand_ground, cliff_sand * 0.95, 0.25);
		r_col = cliff_sand;
	}

	vec3 surf_col = mix(g_col, r_col, cliff_mask);
	float surf_rough = mix(g_rough, r_rough, cliff_mask);
	vec3 surf_norm_w = normalize(mix(g_norm_w, r_norm_w, cliff_mask));

	// Road shoulder crushed stone & gravel with derived stone roughness + procedural micro-normal
	if (shoulder_mix > 0.005) {
		float stone_luma = dot(s_col, vec3(0.299, 0.587, 0.114));
		float stone_rough = clamp(0.76 + (0.50 - stone_luma) * 0.30 + (micro - 0.5) * 0.12, 0.62, 0.94);
		float eps_s = 0.08;
		float sh0 = pcg_noise2d(world_pos.xz * 2.1);
		float shx = pcg_noise2d((world_pos.xz + vec2(eps_s, 0.0)) * 2.1);
		float shz = pcg_noise2d((world_pos.xz + vec2(0.0, eps_s)) * 2.1);
		vec3 stone_norm_w = normalize(vec3(wn.x + (sh0 - shx) * 0.42, wn.y, wn.z + (sh0 - shz) * 0.42));

		vec3 gravel_col = s_col * (is_canyon > 0.5 ? vec3(0.95, 0.78, 0.64) : vec3(0.76, 0.76, 0.78));
		surf_col = mix(surf_col, gravel_col, shoulder_mix * 0.82);
		surf_rough = mix(surf_rough, stone_rough, shoulder_mix * 0.88);
		surf_norm_w = normalize(mix(surf_norm_w, stone_norm_w, shoulder_mix * 0.75));
	}

	// Alpine snowcaps above snow_height on upward faces
	if (is_alpine > 0.5) {
		float h_snow = smoothstep(snow_height - 4.5, snow_height + 6.5, world_pos.y);
		float slope_snow = smoothstep(0.36, 0.76, wn.y);
		float snow_mask = clamp(h_snow * slope_snow, 0.0, 1.0);
		vec3 snow_col = vec3(0.95, 0.97, 1.00) * mix(0.94, 1.04, micro);
		surf_col = mix(surf_col, snow_col, snow_mask);
		surf_rough = mix(surf_rough, 0.42, snow_mask);
		surf_norm_w = normalize(mix(surf_norm_w, wn, snow_mask * 0.55));
	}

	// Optional darkened glossy wet shoreline sand band (active when water_level > -900)
	float shore_wet = 0.0;
	if (water_level > -900.0) {
		float h_above = world_pos.y - water_level;
		float swash_jitter = (micro - 0.5) * 0.08;
		float wet_lin = 1.0 - smoothstep(0.0, 0.79, h_above + swash_jitter);
		shore_wet = pow(clamp(wet_lin, 0.0, 1.0), 1.5);
		float sand_tint_mask = shore_wet * (1.0 - cliff_mask * 0.65);
		vec3 wet_sand_albedo = mix(vec3(0.76, 0.64, 0.45), vec3(0.46, 0.37, 0.25), shore_wet) * mix(0.92, 1.06, micro);
		surf_col = mix(surf_col, wet_sand_albedo, sand_tint_mask * 0.78);
		surf_col *= mix(1.0, 0.64, shore_wet);
		surf_rough = mix(surf_rough, 0.16, shore_wet * 0.86);
		surf_norm_w = normalize(mix(surf_norm_w, wn, shore_wet * 0.50));
	}

	// Wet weather darkening & subtle damp specular
	surf_col *= mix(1.0, 0.82, wetness * 0.48);
	surf_rough = mix(surf_rough, 0.26, wetness * 0.58);

	// Soft cool-tinted drifting overhead cloud shadow modulation (avoids harsh albedo blackening)
	if (enable_cloud_shadows > 0.5) {
		vec2 cloud_uv = world_pos.xz * 0.0055 + vec2(TIME * 0.010, TIME * 0.0042);
		float c1 = pcg_noise2d(cloud_uv);
		float c2 = pcg_noise2d(cloud_uv * 2.15 - vec2(TIME * 0.006, -TIME * 0.003));
		float cloud_light = 1.0 - smoothstep(0.50, 0.82, c1 * 0.65 + c2 * 0.35);
		vec3 cloud_tint = mix(vec3(0.91, 0.94, 0.99), vec3(1.0), cloud_light);
		surf_col *= cloud_tint;
	}

	ALBEDO = surf_col;
	ROUGHNESS = clamp(surf_rough, 0.16, 0.96);
	METALLIC = 0.0;
	SPECULAR = clamp(0.42 + wetness * 0.16 + shore_wet * 0.22, 0.0, 0.85);
	// Direct view-space NORMAL output eliminates undefined tangent-frame bugs on tangentless terrain meshes
	NORMAL = normalize((VIEW_MATRIX * vec4(surf_norm_w, 0.0)).xyz);
}
