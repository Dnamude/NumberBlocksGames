shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D pbr_normal_tex : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D pbr_rough_tex : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;
uniform float wetness : hint_range(0.0, 1.0) = 0.0;
uniform vec4 road_tint : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform float normal_strength : hint_range(0.0, 2.0) = 0.85;
uniform float puddle_scale : hint_range(0.02, 1.5) = 0.22;

float hash21(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}

float vnoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	float a = hash21(i);
	float b = hash21(i + vec2(1.0, 0.0));
	float c = hash21(i + vec2(0.0, 1.0));
	float d = hash21(i + vec2(1.0, 1.0));
	return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm_puddle(vec2 p) {
	float v = 0.0;
	v += 0.55 * vnoise(p);
	v += 0.30 * vnoise(p * 2.13 + vec2(7.3, 1.9));
	v += 0.15 * vnoise(p * 4.41 - vec2(3.1, 5.4));
	return v;
}

void fragment() {
	vec4 albedo_sample = texture(albedo_tex, UV);
	float rough_sample = texture(pbr_rough_tex, UV2).r;
	vec3 normal_sample = texture(pbr_normal_tex, UV2).rgb;

	// Multi-octave procedural puddle mask in UV2 world-meter space
	float puddle_noise = fbm_puddle(UV2 * puddle_scale);
	// Keep tire grooves slightly more likely to pool water
	float groove_bias = (1.0 - abs(UV.x - 0.5) * 1.4) * 0.12;
	float puddle_raw = puddle_noise + groove_bias;
	float puddle = smoothstep(0.66 - wetness * 0.36, 0.82 - wetness * 0.24, puddle_raw) * wetness;

	// Micro raindrop ripples inside puddles when wet
	float ripple = 0.0;
	if (puddle > 0.02) {
		float r1 = sin(length(fract(UV2 * 1.35) - 0.5) * 28.0 - TIME * 7.5);
		float r2 = sin(length(fract(UV2 * 0.95 + 0.37) - 0.5) * 22.0 - TIME * 6.2 + 1.8);
		ripple = (r1 + r2) * 0.018 * puddle;
	}

	float base_rough = mix(rough_sample, rough_sample * 0.54, wetness * 0.75);
	float final_rough = mix(base_rough, 0.04, puddle);

	// Wet asphalt darkens subtly while keeping lane lines crisp
	float darken = mix(1.0, 0.64, clamp(wetness * 0.32 + puddle * 0.45, 0.0, 0.62));
	ALBEDO = albedo_sample.rgb * road_tint.rgb * darken;
	ROUGHNESS = clamp(final_rough, 0.03, 0.98);
	METALLIC = mix(0.03, 0.12, puddle);
	SPECULAR = mix(0.50, 0.88, puddle);

	vec3 puddle_normal = vec3(0.5 + ripple, 0.5 - ripple, 1.0);
	NORMAL_MAP = mix(normal_sample, puddle_normal, puddle * 0.94);
	NORMAL_MAP_DEPTH = normal_strength * (1.0 - puddle * 0.92);
}
