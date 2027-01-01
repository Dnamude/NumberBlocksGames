shader_type spatial;
render_mode blend_mix, depth_draw_never, cull_back, diffuse_burley, specular_schlick_ggx;

#include "res://shaders/nbr_common.gdshaderinc"

// Physically based Alpine River Shader with Reverse-Z depth tinting, shallow refraction,
// Schlick Fresnel reflection, PCG non-periodic flow ripples, and depth-driven piling/bank foam.

uniform sampler2D depth_tex : hint_depth_texture, filter_nearest;
uniform sampler2D screen_tex : hint_screen_texture, filter_linear;

uniform vec4 deep_color : source_color = vec4(0.008, 0.440, 0.720, 1.0);
uniform vec4 shallow_color : source_color = vec4(0.149, 0.776, 0.855, 1.0);
uniform vec4 foam_color : source_color = vec4(0.935, 0.988, 1.000, 1.0);
uniform float flow_speed : hint_range(0.1, 3.0) = 0.65;
// Retained for material-parameter compatibility; contact foam now uses true scene depth instead of hardcoded coordinates.
uniform float piling_offset = 12.0;

varying vec3 world_pos;

float ripple_height(vec2 uv, float t) {
	float a = pcg_noise2d(uv * vec2(28.0, 9.0) - vec2(t * 1.4, t * 0.35));
	float b = pcg_noise2d(uv * vec2(19.0, 13.0) - vec2(t * 0.9, -t * 0.45));
	return a * 0.55 + b * 0.45;
}

void vertex() {
	float wave = sin(UV.x * 38.0 + TIME * 2.2) * 0.042 + cos(UV.y * 14.0 - TIME * 1.7) * 0.030;
	VERTEX.y += wave;
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float t = TIME * flow_speed;

	// 1. Reverse-Z depth reconstruction for automatic bridge-piling & riverbed contact foam
	float depth_raw = texture(depth_tex, SCREEN_UV).x;
	float water_depth = 6.0;
	if (depth_raw > 0.00001) {
		vec4 view_scene = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, depth_raw, 1.0);
		view_scene.xyz /= view_scene.w;
		water_depth = clamp(VERTEX.z - view_scene.z, 0.0, 20.0);
	}

	// 2. Non-periodic PCG flowing turbulence & surface ripples
	vec2 flow_a = vec2(UV.x * 16.0 - t * 0.85, UV.y * 4.5 + sin(UV.x * 10.0 + t) * 0.12);
	vec2 flow_b = vec2(UV.x * 12.0 - t * 0.52, UV.y * 6.0 - t * 0.25);
	float n_a = pcg_noise2d(flow_a);
	float n_b = pcg_noise2d(flow_b);
	float caustic = smoothstep(0.58, 0.88, n_a * 0.58 + n_b * 0.52);

	float eps = 0.004;
	float h0 = ripple_height(UV, t);
	float hx = ripple_height(UV + vec2(eps, 0.0), t);
	float hy = ripple_height(UV + vec2(0.0, eps), t);
	vec3 n_tan = normalize(vec3((h0 - hx) * 2.1, (h0 - hy) * 2.1, 1.0));
	NORMAL_MAP = n_tan * 0.5 + 0.5;
	NORMAL_MAP_DEPTH = 0.46;

	// 3. Schlick Fresnel (F0 = 0.02 for water)
	float ndotv = clamp(dot(normalize(NORMAL), normalize(VIEW)), 0.0, 1.0);
	float fresnel = 0.02 + 0.98 * pow(1.0 - ndotv, 5.0);

	// 4. Depth-based Beer-Lambert tinting + bank shallowness
	float bank_dist = min(UV.y, 1.0 - UV.y);
	float bank_shallow = 1.0 - smoothstep(0.0, 0.34, bank_dist);
	float depth_t = 1.0 - exp(-water_depth * 0.42);
	float shallow_factor = clamp(max(bank_shallow * 0.65, 1.0 - depth_t), 0.0, 1.0);
	vec3 body_col = mix(deep_color.rgb, shallow_color.rgb, clamp(shallow_factor * 0.82 + n_a * 0.18, 0.0, 1.0));

	// 5. Anti-bleed shallow refraction of riverbed & submerged pilings
	vec3 beer_trans = exp(-water_depth * vec3(0.52, 0.18, 0.09));
	float refract_str = clamp(water_depth * 0.008, 0.002, 0.018);
	vec2 refract_uv = clamp(SCREEN_UV + n_tan.xy * refract_str, vec2(0.002), vec2(0.998));
	float depth_raw_r = texture(depth_tex, refract_uv).x;
	if (depth_raw_r > 0.00001) {
		vec4 view_r = INV_PROJECTION_MATRIX * vec4(refract_uv * 2.0 - 1.0, depth_raw_r, 1.0);
		view_r.xyz /= view_r.w;
		if ((VERTEX.z - view_r.z) <= 0.02) {
			refract_uv = SCREEN_UV;
		}
	}
	vec3 scene_col = texture(screen_tex, refract_uv).rgb;

	// 6. Physical contact foam (wraps around banks AND any submerged pilings automatically from scene depth!)
	float shore_wave = sin(UV.x * 48.0 - t * 3.2 + n_b * 4.0) * 0.014;
	float bank_foam = 1.0 - smoothstep(0.016, 0.070, bank_dist + shore_wave);
	float contact_foam = (1.0 - smoothstep(0.0, 0.65, water_depth)) * smoothstep(0.24, 0.68, n_a * 0.6 + n_b * 0.4 + 0.18);
	float current_foam = caustic * 0.24 * (1.0 - bank_foam);
	float foam = clamp(max(bank_foam * 0.85, max(contact_foam * 1.15, current_foam)), 0.0, 1.0);

	float avg_trans = dot(beer_trans, vec3(0.3333)) * (1.0 - smoothstep(3.5, 6.0, water_depth));
	vec3 water_albedo = body_col * (1.0 - avg_trans * 0.78) * (1.0 - fresnel * 0.30);
	water_albedo = mix(water_albedo, foam_color.rgb, foam);

	vec3 refracted_emission = (scene_col * beer_trans + shallow_color.rgb * caustic * 0.16 * exp(-water_depth * 0.45)) * (1.0 - foam) * (1.0 - fresnel * 0.85);

	ALBEDO = water_albedo;
	ROUGHNESS = mix(0.05, 0.36, foam);
	METALLIC = 0.0;
	SPECULAR = 0.25; // Physical water F0 = 0.02
	EMISSION = refracted_emission;
	ALPHA = clamp(smoothstep(0.0, 0.22, water_depth), 0.0, 1.0);
}
