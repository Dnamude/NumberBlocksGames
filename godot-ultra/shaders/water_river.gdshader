shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform vec4 deep_color : source_color = vec4(0.008, 0.533, 0.820, 1.0);
uniform vec4 shallow_color : source_color = vec4(0.149, 0.776, 0.855, 1.0);
uniform vec4 foam_color : source_color = vec4(0.910, 0.984, 1.000, 1.0);
uniform float flow_speed : hint_range(0.1, 3.0) = 0.65;
uniform float piling_offset = 12.0;

float hash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(
		mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
		mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
		u.y
	);
}

float ripple_height(vec2 uv, float t) {
	float a = noise(uv * vec2(28.0, 9.0) - vec2(t * 1.4, t * 0.35));
	float b = noise(uv * vec2(19.0, 13.0) - vec2(t * 0.9, -t * 0.45));
	return a * 0.55 + b * 0.45;
}

void vertex() {
	float wave = sin(UV.x * 38.0 + TIME * 2.2) * 0.045 + cos(UV.y * 14.0 - TIME * 1.7) * 0.035;
	VERTEX.y += wave;
}

void fragment() {
	float t = TIME * flow_speed;
	vec2 flow_a = vec2(UV.x * 16.0 - t * 0.85, UV.y * 4.5 + sin(UV.x * 10.0 + t) * 0.12);
	vec2 flow_b = vec2(UV.x * 12.0 - t * 0.52, UV.y * 6.0 - t * 0.25);
	float n_a = noise(flow_a);
	float n_b = noise(flow_b);
	float caustic = smoothstep(0.56, 0.86, n_a * 0.58 + n_b * 0.52);

	// Shallow bank gradient along UV.y (0 and 1 are banks)
	float bank_dist = min(UV.y, 1.0 - UV.y);
	float shallow_mix = 1.0 - smoothstep(0.0, 0.36, bank_dist);
	vec3 col = mix(deep_color.rgb, shallow_color.rgb, clamp(shallow_mix * 0.72 + n_a * 0.28, 0.0, 1.0));
	col = mix(col, foam_color.rgb, caustic * 0.44);

	// Animated shoreline foam bands
	float shore_wave = sin(UV.x * 48.0 - t * 3.2 + n_b * 4.0) * 0.015;
	float shore_foam = 1.0 - smoothstep(0.018, 0.075, bank_dist + shore_wave);
	col = mix(col, foam_color.rgb, shore_foam * 0.85);

	// Bridge piling foam rings near center span
	float center_x = abs(UV.x - 0.5) * 160.0;
	float piling_x = abs(center_x - piling_offset);
	float piling_z = min(abs(abs(UV.y - 0.5) * 22.0 - 3.2), abs(abs(UV.y - 0.5) * 22.0 - 9.5));
	float piling_dist = length(vec2(piling_x, piling_z));
	float piling_foam = 1.0 - smoothstep(0.45, 1.45, piling_dist - sin(t * 4.2 + piling_dist * 4.0) * 0.12);
	col = mix(col, foam_color.rgb, piling_foam * 0.78);

	// Scrolling ripple normal map for crisp SSR reflections
	float eps = 0.004;
	float h0 = ripple_height(UV, t);
	float hx = ripple_height(UV + vec2(eps, 0.0), t);
	float hy = ripple_height(UV + vec2(0.0, eps), t);
	vec3 n_tan = normalize(vec3((h0 - hx) * 2.2, (h0 - hy) * 2.2, 1.0));
	NORMAL_MAP = n_tan * 0.5 + 0.5;
	NORMAL_MAP_DEPTH = 0.48;

	float fresnel = pow(1.0 - clamp(dot(normalize(NORMAL), normalize(VIEW)), 0.0, 1.0), 3.0);

	ALBEDO = col;
	ROUGHNESS = mix(0.08, 0.42, clamp(shore_foam + piling_foam * 0.6, 0.0, 1.0));
	METALLIC = 0.05;
	SPECULAR = 0.88;
	EMISSION = shallow_color.rgb * (caustic * 0.22 + fresnel * 0.14);
}
