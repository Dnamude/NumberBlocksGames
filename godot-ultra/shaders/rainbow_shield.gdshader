shader_type spatial;
render_mode blend_mix, cull_disabled, depth_draw_never;

uniform sampler2D screen_tex : hint_screen_texture, filter_linear;

uniform float speed : hint_range(0.2, 4.0) = 1.35;
uniform float opacity_base : hint_range(0.05, 0.6) = 0.16;
uniform float rim_power : hint_range(1.0, 5.0) = 2.2;
uniform float emission_boost : hint_range(0.2, 1.8) = 0.95;
uniform float refraction_strength : hint_range(0.0, 0.06) = 0.016;
uniform float impact_ripple : hint_range(0.0, 1.0) = 0.0;
uniform vec3 impact_point = vec3(0.0, 0.0, 1.85);

varying vec3 local_pos;

vec3 hsv2rgb(vec3 c) {
	vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
	vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
	return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

void vertex() {
	local_pos = VERTEX;
}

void fragment() {
	vec3 n = normalize(NORMAL);
	vec3 v = normalize(VIEW);
	float ndotv = clamp(dot(n, v), 0.0, 1.0);
	float fresnel = pow(1.0 - ndotv, rim_power);

	// Expanding impact shockwave ring across the shield bubble
	float ripple_ring = 0.0;
	vec2 ripple_uv_off = vec2(0.0);
	if (impact_ripple > 0.001) {
		float wave_radius = impact_ripple * 4.2;
		float dist_to_impact = length(local_pos - impact_point);
		float ring_env = exp(-pow((dist_to_impact - wave_radius) * 3.8, 2.0));
		float fade = (1.0 - impact_ripple) * smoothstep(0.0, 0.08, impact_ripple);
		ripple_ring = ring_env * fade;
		vec3 away_local = normalize(local_pos - impact_point + vec3(0.0001));
		vec3 away_view = (MODELVIEW_MATRIX * vec4(away_local, 0.0)).xyz;
		ripple_uv_off = away_view.xy * ripple_ring * 0.036;
	}

	// Subtle screen-space refractive lens distortion + impact shockwave warp
	vec2 refract_uv = clamp(SCREEN_UV + n.xy * refraction_strength * (0.35 + fresnel * 0.65) + ripple_uv_off, vec2(0.002), vec2(0.998));
	vec3 refracted_bg = texture(screen_tex, refract_uv).rgb;

	float hue = fract(UV.y * 1.4 + UV.x * 0.45 - TIME * speed * 0.28 + fresnel * 0.35 + ripple_ring * 0.22);
	vec3 rainbow = hsv2rgb(vec3(hue, 0.86, 1.0));

	float shimmer = 0.5 + 0.5 * sin(UV.y * 26.0 - TIME * speed * 3.8 + UV.x * 12.0);
	vec3 final_col = mix(rainbow, vec3(1.0), clamp(fresnel * 0.32 + shimmer * 0.12 + ripple_ring * 0.65, 0.0, 1.0));

	float base_alpha = clamp(opacity_base + fresnel * 0.68 + shimmer * 0.06 + ripple_ring * 0.55, 0.14, 0.92);

	ALBEDO = mix(refracted_bg, final_col, clamp(fresnel * 0.55 + 0.25 + ripple_ring * 0.5, 0.0, 1.0));
	ROUGHNESS = 0.06;
	METALLIC = 0.0;
	SPECULAR = 0.5;
	EMISSION = rainbow * emission_boost * (0.38 + fresnel * 0.78) + vec3(1.0, 0.96, 0.86) * ripple_ring * 2.2 + refracted_bg * (1.0 - base_alpha) * 0.35;
	ALPHA = base_alpha;
}
