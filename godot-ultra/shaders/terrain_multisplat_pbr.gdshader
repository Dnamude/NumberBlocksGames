shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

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
uniform vec3 ground_tint : source_color = vec3(0.76, 1.05, 0.72);
uniform vec3 canyon_sand_tint : source_color = vec3(1.18, 0.68, 0.42);
uniform vec3 canyon_strata_tint : source_color = vec3(0.86, 0.40, 0.24);

varying vec3 world_pos;
varying vec3 world_norm;

float hash21(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}

float value_noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	float a = hash21(i);
	float b = hash21(i + vec2(1.0, 0.0));
	float c = hash21(i + vec2(0.0, 1.0));
	float d = hash21(i + vec2(1.0, 1.0));
	return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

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
	vec3 n_abs = pow(abs(world_norm), vec3(4.0));
	vec3 w_blend = n_abs / max(n_abs.x + n_abs.y + n_abs.z, 0.001);

	vec2 xz_grass = world_pos.xz * grass_scale;
	vec2 xz_stone = world_pos.xz * stone_scale;

	float macro = value_noise(world_pos.xz * 0.018);
	float micro = value_noise(world_pos.xz * 0.095);

	vec3 g_col = texture(grass_albedo, xz_grass).rgb * ground_tint;
	g_col *= mix(0.86, 1.14, macro * 0.7 + micro * 0.3);
	vec3 g_norm = texture(grass_normal, xz_grass).xyz;
	float g_rough = clamp(texture(grass_rough, xz_grass).r * 0.92, 0.55, 0.96);

	vec3 r_col = g_col;
	vec3 r_norm = g_norm;
	float r_rough = g_rough;

	vec3 s_col = texture(stone_albedo, xz_stone).rgb;

	// Vertex color COLOR.r encodes shoulder-to-valley transition (0 at curb edge -> 1 outside)
	float shoulder_mix = 1.0 - smoothstep(0.06, 0.68, COLOR.r);
	float cliff_mask = 1.0 - smoothstep(0.50, 0.80, clamp(world_norm.y, -1.0, 1.0));

	if (cliff_mask > 0.015 || is_canyon > 0.5) {
		r_col = sample_triplanar_color(rock_albedo, world_pos, w_blend, rock_scale);
		r_norm = sample_triplanar_color(rock_normal, world_pos, w_blend, rock_scale);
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
	vec3 surf_norm = normalize(mix(g_norm, r_norm, cliff_mask));

	// Road shoulder crushed stone & gravel blend
	vec3 gravel_col = s_col * (is_canyon > 0.5 ? vec3(0.95, 0.78, 0.64) : vec3(0.76, 0.76, 0.78));
	surf_col = mix(surf_col, gravel_col, shoulder_mix * 0.82);
	surf_rough = mix(surf_rough, 0.84, shoulder_mix);

	// Alpine snowcaps above snow_height on upward faces
	if (is_alpine > 0.5) {
		float h_snow = smoothstep(snow_height - 4.5, snow_height + 6.5, world_pos.y);
		float slope_snow = smoothstep(0.36, 0.76, world_norm.y);
		float snow_mask = clamp(h_snow * slope_snow, 0.0, 1.0);
		vec3 snow_col = vec3(0.95, 0.97, 1.00) * mix(0.94, 1.04, micro);
		surf_col = mix(surf_col, snow_col, snow_mask);
		surf_rough = mix(surf_rough, 0.42, snow_mask);
	}

	// Wet weather darkening & subtle damp specular
	surf_col *= mix(1.0, 0.80, wetness * 0.50);
	surf_rough = mix(surf_rough, 0.26, wetness * 0.60);

	ALBEDO = surf_col;
	ROUGHNESS = clamp(surf_rough, 0.18, 0.96);
	METALLIC = 0.02;
	SPECULAR = 0.45 + wetness * 0.25;
	NORMAL_MAP = surf_norm;
	NORMAL_MAP_DEPTH = 0.65;
}
