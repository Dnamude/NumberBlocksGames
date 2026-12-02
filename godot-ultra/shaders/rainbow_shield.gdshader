shader_type spatial;
render_mode blend_mix, cull_disabled, depth_draw_opaque;

uniform float speed : hint_range(0.2, 4.0) = 1.35;
uniform float opacity_base : hint_range(0.05, 0.6) = 0.16;
uniform float rim_power : hint_range(1.0, 5.0) = 2.2;
uniform float emission_boost : hint_range(0.2, 1.8) = 0.95;

vec3 hsv2rgb(vec3 c) {
	vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
	vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
	return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

void fragment() {
	float ndotv = clamp(dot(normalize(NORMAL), normalize(VIEW)), 0.0, 1.0);
	float fresnel = pow(1.0 - ndotv, rim_power);

	float hue = fract(UV.y * 1.4 + UV.x * 0.45 - TIME * speed * 0.28 + fresnel * 0.35);
	vec3 rainbow = hsv2rgb(vec3(hue, 0.86, 1.0));

	float shimmer = 0.5 + 0.5 * sin(UV.y * 26.0 - TIME * speed * 3.8 + UV.x * 12.0);
	vec3 final_col = mix(rainbow, vec3(1.0), fresnel * 0.32 + shimmer * 0.12);

	ALBEDO = final_col;
	ROUGHNESS = 0.06;
	METALLIC = 0.1;
	SPECULAR = 0.92;
	EMISSION = rainbow * emission_boost * (0.45 + fresnel * 0.85);
	ALPHA = clamp(opacity_base + fresnel * 0.72 + shimmer * 0.06, 0.14, 0.88);
}
