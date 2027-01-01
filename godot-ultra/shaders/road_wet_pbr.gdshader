shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

#include "res://shaders/nbr_common.gdshaderinc"

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D pbr_normal_tex : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D pbr_rough_tex : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;
uniform float wetness : hint_range(0.0, 1.0) = 0.0;
uniform vec4 road_tint : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform float normal_strength : hint_range(0.0, 2.0) = 0.85;
uniform float puddle_scale : hint_range(0.02, 1.5) = 0.22;

float fbm_puddle(vec2 p) {
	float v = 0.0;
	v += 0.55 * pcg_noise2d(p);
	v += 0.30 * pcg_noise2d(p * 2.13 + vec2(7.3, 1.9));
	v += 0.15 * pcg_noise2d(p * 4.41 - vec2(3.1, 5.4));
	return v;
}

void fragment() {
	vec4 albedo_sample = texture(albedo_tex, UV);
	float rough_sample = texture(pbr_rough_tex, UV2).r;
	vec3 normal_sample = texture(pbr_normal_tex, UV2).rgb;

	// Multi-octave procedural puddle mask in UV2 world-meter space (non-periodic PCG noise)
	float puddle_noise = fbm_puddle(UV2 * puddle_scale);
	// Keep tire grooves slightly more likely to pool water
	float groove_bias = (1.0 - abs(UV.x - 0.5) * 1.4) * 0.12;
	float puddle_raw = puddle_noise + groove_bias;
	float puddle = smoothstep(0.66 - wetness * 0.36, 0.82 - wetness * 0.24, puddle_raw) * wetness;
	float damp_mask = clamp(wetness * (0.78 + 0.22 * puddle_noise), 0.0, 1.0);

	// Independent 2D radial raindrop ripple derivatives (separate X and Y normal gradients)
	vec2 ripple_xy = vec2(0.0);
	if (puddle > 0.02) {
		vec2 grid1 = UV2 * 1.35;
		vec2 cell1 = floor(grid1);
		vec2 f1 = fract(grid1) - 0.5;
		float phase1 = fract(TIME * 0.68 + pcg_hash2d(cell1));
		float d1 = length(f1);
		float wave1 = cos((d1 - phase1 * 0.52) * 32.0) * exp(-d1 * 7.5) * (1.0 - phase1);
		vec2 dir1 = d1 > 0.0001 ? (f1 / d1) : vec2(0.0);

		vec2 grid2 = UV2 * 0.95 + vec2(17.3, 9.1);
		vec2 cell2 = floor(grid2);
		vec2 f2 = fract(grid2) - 0.5;
		float phase2 = fract(TIME * 0.54 + pcg_hash2d(cell2));
		float d2 = length(f2);
		float wave2 = cos((d2 - phase2 * 0.52) * 26.0) * exp(-d2 * 6.5) * (1.0 - phase2);
		vec2 dir2 = d2 > 0.0001 ? (f2 / d2) : vec2(0.0);

		ripple_xy = (dir1 * wave1 + dir2 * wave2) * 0.032 * puddle;
	}

	float base_rough = mix(rough_sample, rough_sample * 0.54, wetness * 0.75);
	float final_rough = mix(base_rough, 0.04, puddle);

	// Wet asphalt darkens subtly while keeping lane lines crisp
	float darken = mix(1.0, 0.64, clamp(wetness * 0.32 + puddle * 0.45, 0.0, 0.62));
	ALBEDO = albedo_sample.rgb * road_tint.rgb * darken;
	ROUGHNESS = clamp(final_rough, 0.04, 0.98);
	METALLIC = 0.0;
	SPECULAR = mix(0.48, 0.25, puddle);
	CLEARCOAT = damp_mask;
	CLEARCOAT_ROUGHNESS = 0.08;

	// Flattened mirror-like puddle normals with independent X/Y raindrop ripples
	vec3 puddle_normal = vec3(0.5 + ripple_xy.x, 0.5 + ripple_xy.y, 1.0);
	NORMAL_MAP = mix(normal_sample, puddle_normal, puddle * 0.96);
	NORMAL_MAP_DEPTH = normal_strength * (1.0 - puddle * 0.94);
}
