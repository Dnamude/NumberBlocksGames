shader_type spatial;
render_mode blend_mix, depth_draw_never, cull_back, diffuse_burley, specular_schlick_ggx;

// Reverse-Z PBR Archipelago Ocean Shader for Godot 4.7.2 Forward+
// Features 3 analytical Gerstner waves, Reverse-Z depth reconstruction, anti-bleed shallow
// refraction with Beer-Lambert absorption & world-projected Voronoi caustics, contact foam,
// analytical Schlick Fresnel sky reflection, and GGX sun/moon glitter.

uniform sampler2D depth_tex : hint_depth_texture, filter_linear_mipmap;
uniform sampler2D screen_tex : hint_screen_texture, filter_linear;

uniform vec3 deep_color : source_color = vec3(0.012, 0.215, 0.480);
uniform vec3 shallow_color : source_color = vec3(0.055, 0.695, 0.790);
uniform vec3 foam_color : source_color = vec3(0.945, 0.988, 1.000);
uniform vec3 sky_reflect_color : source_color = vec3(0.450, 0.775, 0.975);
uniform vec3 sun_glint_color : source_color = vec3(1.000, 0.955, 0.840);
uniform vec3 sun_dir = vec3(0.402, 0.695, 0.596);
uniform float wave_amp : hint_range(0.0, 0.25) = 0.11;
uniform float water_clarity : hint_range(0.25, 3.0) = 1.0;
uniform float glitter_intensity : hint_range(0.0, 3.0) = 1.15;

varying vec3 world_pos;
varying vec3 world_normal;
varying float wave_crest;

float hash21(vec2 p) {
	p = fract(p * vec2(127.1, 311.7));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
	vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
	p3 += dot(p3, p3.yzx + 33.33);
	return fract((p3.xx + p3.yz) * p3.zy);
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

float ripple_height(vec2 xz, float t) {
	mat2 rot_b = mat2(vec2(0.80, -0.60), vec2(0.60, 0.80));
	vec2 p1 = xz * 0.42 + vec2(t * 0.58, -t * 0.36);
	vec2 p2 = (rot_b * xz) * 0.78 + vec2(-t * 0.44, t * 0.64);
	float n1 = value_noise(p1);
	float n2 = value_noise(p2);
	return n1 * 0.58 + n2 * 0.42;
}

float voronoi_ridge(vec2 p, float t) {
	vec2 n = floor(p);
	vec2 f = fract(p);
	float f1 = 8.0;
	float f2 = 8.0;
	for (int j = -1; j <= 1; j++) {
		for (int i = -1; i <= 1; i++) {
			vec2 g = vec2(float(i), float(j));
			vec2 o = hash22(n + g);
			o = 0.5 + 0.42 * sin(t + 6.2831853 * o);
			vec2 r = g + o - f;
			float d = dot(r, r);
			if (d < f1) {
				f2 = f1;
				f1 = d;
			} else if (d < f2) {
				f2 = d;
			}
		}
	}
	float edge = sqrt(f2) - sqrt(f1);
	return 1.0 - smoothstep(0.02, 0.24, edge);
}

float voronoi_caustics(vec2 xz, float t) {
	float c1 = voronoi_ridge(xz * 0.46 + vec2(t * 0.16, t * 0.11), t * 1.15);
	float c2 = voronoi_ridge(xz * 0.64 - vec2(t * 0.13, -t * 0.18), t * 0.92 + 2.1);
	return clamp(c1 * 0.65 + c2 * 0.55, 0.0, 1.0);
}

void gerstner_wave(
	vec2 xz,
	vec2 dir,
	float k,
	float a,
	float q,
	float speed,
	inout vec3 disp,
	inout vec3 tang,
	inout vec3 binorm
) {
	float phi = k * dot(dir, xz) - speed * TIME;
	float s = sin(phi);
	float c = cos(phi);
	float ka = k * a;
	float qka = q * ka;

	disp.x += dir.x * (q * a) * c;
	disp.y += a * s;
	disp.z += dir.y * (q * a) * c;

	tang.x -= dir.x * dir.x * qka * s;
	tang.y += dir.x * ka * c;
	tang.z -= dir.x * dir.y * qka * s;

	binorm.x -= dir.x * dir.y * qka * s;
	binorm.y += dir.y * ka * c;
	binorm.z -= dir.y * dir.y * qka * s;
}

void vertex() {
	vec3 wp_base = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float r_hub = length(wp_base.xz);

	// Smoothly dampen wave amplitude near the hub shore (r < 92m) and satellite ring (r ~ 178m)
	// while strictly keeping max crest <= wave_amp (0.11m) everywhere so beaches never clip.
	float hub_damp = mix(0.32, 1.0, smoothstep(82.0, 108.0, r_hub));
	float sat_damp = mix(0.56, 1.0, smoothstep(26.0, 56.0, abs(r_hub - 178.0)));
	float amp = min(wave_amp, 0.11) * hub_damp * sat_damp;

	vec3 disp = vec3(0.0);
	vec3 tang = vec3(1.0, 0.0, 0.0);
	vec3 binorm = vec3(0.0, 0.0, 1.0);

	// 3 harmonious directional Gerstner waves (sum of weights = 1.0 -> max crest <= amp <= 0.11m)
	gerstner_wave(wp_base.xz, normalize(vec2(0.84, 0.54)), 0.1745, amp * 0.46, 0.26, 1.32, disp, tang, binorm);
	gerstner_wave(wp_base.xz, normalize(vec2(-0.42, 0.91)), 0.2417, amp * 0.34, 0.24, 1.56, disp, tang, binorm);
	gerstner_wave(wp_base.xz, normalize(vec2(0.28, -0.96)), 0.3307, amp * 0.20, 0.20, 1.84, disp, tang, binorm);

	VERTEX += disp;
	vec3 n_local = normalize(cross(binorm, tang));
	NORMAL = n_local;
	TANGENT = normalize(tang);
	BINORMAL = normalize(binorm);

	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	world_normal = normalize((MODEL_MATRIX * vec4(n_local, 0.0)).xyz);
	wave_crest = clamp(disp.y / max(amp, 0.001), -1.0, 1.0);
}

void fragment() {
	// 1. GODOT 4.7.2 REVERSE-Z DEPTH RECONSTRUCTION (NO * 2.0 - 1.0 on depth_raw!)
	float depth_raw = texture(depth_tex, SCREEN_UV).x;
	float water_depth = 40.0;
	vec3 view_scene_pos = vec3(0.0, 0.0, -40.0);
	bool has_seabed = false;

	if (depth_raw > 0.00001) {
		vec4 view_scene = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, depth_raw, 1.0);
		view_scene.xyz /= view_scene.w;
		view_scene_pos = view_scene.xyz;
		water_depth = clamp(VERTEX.z - view_scene.z, 0.0, 40.0);
		has_seabed = true;
	}

	// 2. 2-Layer Scrolling Ripple Normals
	float eps = 0.18;
	float h0 = ripple_height(world_pos.xz, TIME);
	float hx = ripple_height(world_pos.xz + vec2(eps, 0.0), TIME);
	float hz = ripple_height(world_pos.xz + vec2(0.0, eps), TIME);
	vec3 ripple_normal = normalize(vec3((h0 - hx) * 2.1, (h0 - hz) * 2.1, 1.0));

	NORMAL_MAP = ripple_normal * 0.5 + 0.5;
	NORMAL_MAP_DEPTH = 0.54;

	vec3 n_w = normalize(world_normal + vec3(ripple_normal.x, 0.0, ripple_normal.y) * 0.34);
	vec3 view_w = normalize((INV_VIEW_MATRIX * vec4(VIEW, 0.0)).xyz);
	vec3 sdir = normalize(sun_dir);
	float sun_above = smoothstep(0.0, 0.12, sdir.y);

	// 3. Analytical Schlick Fresnel (F0 = 0.02 for water)
	float ndotv = clamp(dot(n_w, view_w), 0.0, 1.0);
	float fresnel = 0.02 + 0.98 * pow(1.0 - ndotv, 5.0);

	// 4. Beer-Lambert Water Body Color + Shallow Refraction with Anti-Bleed Guard & Voronoi Caustics
	float eff_depth = water_depth / max(water_clarity, 0.25);
	vec3 beer_trans = exp(-eff_depth * vec3(0.42, 0.14, 0.065));
	float depth_mix = 1.0 - exp(-eff_depth * 0.26);
	vec3 body_col = mix(shallow_color, deep_color, depth_mix);

	// Subtle deep-water wave trough & crest tinting
	body_col *= mix(0.88, 1.10, wave_crest * 0.5 + 0.5);

	vec3 transmitted_light = vec3(0.0);
	float shallow_vis = 0.0;

	if (water_depth < 6.5) {
		shallow_vis = 1.0 - smoothstep(4.6, 6.5, water_depth);
		float refract_str = clamp(water_depth * 0.011, 0.002, 0.026) * shallow_vis;
		vec2 refract_uv = clamp(SCREEN_UV + ripple_normal.xy * refract_str, vec2(0.002), vec2(0.998));

		// Anti-bleed depth verification: revert to SCREEN_UV if sample hits an object IN FRONT of water
		float depth_raw_r = texture(depth_tex, refract_uv).x;
		float refract_depth = 40.0;
		vec3 view_r_pos = view_scene_pos;
		if (depth_raw_r > 0.00001) {
			vec4 view_r = INV_PROJECTION_MATRIX * vec4(refract_uv * 2.0 - 1.0, depth_raw_r, 1.0);
			view_r.xyz /= view_r.w;
			refract_depth = VERTEX.z - view_r.z;
			view_r_pos = view_r.xyz;
		}
		if (refract_depth <= 0.02) {
			refract_uv = SCREEN_UV;
			refract_depth = water_depth;
			view_r_pos = view_scene_pos;
		}

		float eff_refract_d = clamp(refract_depth, 0.0, 40.0) / max(water_clarity, 0.25);
		vec3 refract_trans = exp(-eff_refract_d * vec3(0.42, 0.14, 0.065));
		vec3 scene_col = texture(screen_tex, refract_uv).rgb;

		// World-projected animated Voronoi caustics anchored onto the submerged seabed
		vec2 caustic_xz = has_seabed
			? (INV_VIEW_MATRIX * vec4(view_r_pos, 1.0)).xz
			: world_pos.xz;
		float caustics = voronoi_caustics(caustic_xz, TIME);
		float caustic_fade = exp(-eff_refract_d * 0.40) * smoothstep(0.06, 0.42, eff_refract_d) * shallow_vis;
		vec3 caustic_light = sun_glint_color * caustics * caustic_fade * 0.42 * sun_above * clamp(glitter_intensity, 0.35, 1.6);

		transmitted_light = (scene_col * refract_trans + caustic_light) * shallow_vis;
		beer_trans = mix(vec3(0.0), refract_trans, shallow_vis);
	} else {
		beer_trans = vec3(0.0);
	}

	// 5. Contact Shoreline Foam + Lapping Wash + Subtle Wave Crest Tips
	float shore_contact = 1.0 - smoothstep(0.0, 0.78, water_depth);
	float fn1 = value_noise(world_pos.xz * 1.15 + vec2(TIME * 0.34, -TIME * 0.22));
	float fn2 = value_noise(world_pos.xz * 2.55 - vec2(TIME * 0.46, TIME * 0.29));
	float foam_noise = fn1 * 0.60 + fn2 * 0.40;
	float lap_wave = sin(water_depth * 10.0 - TIME * 2.5 + foam_noise * 3.4) * 0.5 + 0.5;
	float shore_foam = shore_contact * smoothstep(0.18, 0.70, shore_contact + (foam_noise - 0.40) * 0.52 + lap_wave * 0.24);
	float contact_lip = (1.0 - smoothstep(0.0, 0.22, water_depth)) * smoothstep(0.16, 0.56, foam_noise);
	float crest_foam = smoothstep(0.62, 0.96, wave_crest) * smoothstep(0.56, 0.84, foam_noise) * 0.28;
	float foam = clamp(max(max(shore_foam * 1.25, contact_lip), crest_foam), 0.0, 1.0);

	// 6. Analytical Fresnel Sky Reflection & Subsurface Sunlit Turquoise Scatter
	float refl_blend = clamp(fresnel * 0.76, 0.0, 0.80) * (1.0 - foam * 0.85);
	vec3 opaque_water_albedo = mix(body_col, sky_reflect_color, refl_blend);

	// Weight scattered body albedo by absorption (1 - transmittance) so refracted seabed is never double-lit
	float avg_trans = dot(beer_trans, vec3(0.3333)) * shallow_vis;
	vec3 water_albedo = opaque_water_albedo * mix(1.0 - avg_trans * 0.82, 1.0, refl_blend);
	water_albedo = mix(water_albedo, foam_color, foam);

	// Subtle backlit subsurface turquoise glow on raised wave crests facing the sun
	float sss_back = pow(clamp(dot(view_w, -sdir + n_w * 0.45), 0.0, 1.0), 3.0);
	float crest_lift = clamp(wave_crest * 0.5 + 0.5, 0.0, 1.0);
	vec3 subsurface_glow = shallow_color * (sss_back * 0.22 * crest_lift + 0.05 * crest_lift) * (1.0 - foam) * sun_above;

	// 7. Crisp GGX Sun/Moon Specular Glitter Path
	vec3 half_v = normalize(sdir + view_w);
	float ndoth = max(dot(n_w, half_v), 0.0);
	float alpha_g = 0.062;
	float a2 = alpha_g * alpha_g;
	float denom = ndoth * ndoth * (a2 - 1.0) + 1.0;
	float ggx_lobe = a2 / (3.14159265 * denom * denom + 0.0001);

	float sp1 = value_noise(world_pos.xz * 3.6 + vec2(TIME * 1.05, -TIME * 0.82));
	float sp2 = value_noise(world_pos.xz * 6.4 - vec2(TIME * 0.88, TIME * 1.24));
	float sparkle_mask = smoothstep(0.26, 0.62, sp1 * sp2);
	float micro_glint = pow(ndoth, 320.0) * (0.40 + 2.40 * sparkle_mask);

	vec3 glitter = sun_glint_color
		* (min(ggx_lobe * 0.042, 0.58) + min(micro_glint * 1.30, 1.38))
		* glitter_intensity
		* (1.0 - foam * 0.90)
		* sun_above;

	// Transmitted refracted seabed enters via EMISSION (already lit in screen_tex, scaled by 1-foam & 1-refl)
	vec3 refracted_emission = transmitted_light * (1.0 - foam) * (1.0 - refl_blend * 0.82);

	ALBEDO = water_albedo;
	ROUGHNESS = mix(0.05, 0.38, foam);
	METALLIC = 0.02;
	SPECULAR = 0.92;
	EMISSION = refracted_emission + glitter + subsurface_glow;
	ALPHA = clamp(smoothstep(0.0, 0.30, water_depth), 0.0, 1.0);
}
