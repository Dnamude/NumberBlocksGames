shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform vec4 albedo_color : source_color = vec4(0.898, 0.224, 0.208, 1.0);
uniform vec4 border_color : source_color = vec4(0.898, 0.224, 0.208, 1.0);
uniform float has_border : hint_range(0.0, 1.0) = 0.0;
uniform float border_width : hint_range(0.02, 0.25) = 0.085;
uniform float ao_strength : hint_range(0.0, 0.6) = 0.22;
uniform float rim_strength : hint_range(0.0, 0.5) = 0.16;
uniform float sss_strength : hint_range(0.0, 1.0) = 0.35;

float hash21(vec2 p) {
	p = fract(p * vec2(127.1, 311.7));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}

float micro_noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	float a = hash21(i);
	float b = hash21(i + vec2(1.0, 0.0));
	float c = hash21(i + vec2(0.0, 1.0));
	float d = hash21(i + vec2(1.0, 1.0));
	return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

void fragment() {
	float edge_x = min(UV.x, 1.0 - UV.x);
	float edge_y = min(UV.y, 1.0 - UV.y);
	float edge_dist = min(edge_x, edge_y);

	// Soft molded edge-seam ambient occlusion
	float seam_ao = mix(1.0 - ao_strength, 1.0, smoothstep(0.0, 0.14, edge_dist));

	// Optional crisp toy-plastic colored border (used on white Ten-block)
	float border_mask = has_border * (1.0 - smoothstep(border_width * 0.75, border_width, edge_dist));
	vec3 base_col = mix(albedo_color.rgb, border_color.rgb, border_mask) * seam_ao;

	// Warm studio Fresnel rim strictly capped below bloom threshold
	float ndotv = clamp(dot(normalize(NORMAL), normalize(VIEW)), 0.0, 1.0);
	float fresnel = pow(1.0 - ndotv, 3.2);
	vec3 warm_rim = vec3(1.0, 0.94, 0.84) * fresnel * rim_strength;
	// Cap additive emission tightly so white Ten never triggers bloom blowout
	vec3 capped_emission = min(warm_rim, vec3(0.24));

	// High-frequency micro-satin breakup for authentic Pixar molded vinyl sheen
	float m1 = micro_noise(UV * 34.0);
	float m2 = micro_noise((mat2(vec2(0.8, -0.6), vec2(0.6, 0.8)) * UV) * 76.0);
	float micro = m1 * 0.62 + m2 * 0.38;

	ALBEDO = base_col;
	ROUGHNESS = clamp(0.22 + (micro - 0.5) * 0.044, 0.16, 0.30);
	METALLIC = 0.04;
	SPECULAR = 0.62;
	CLEARCOAT = 0.72;
	CLEARCOAT_ROUGHNESS = 0.12;
	SSS_STRENGTH = sss_strength;
	BACKLIGHT = albedo_color.rgb * (0.24 * sss_strength);
	EMISSION = capped_emission;
}
