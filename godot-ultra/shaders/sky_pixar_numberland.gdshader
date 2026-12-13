shader_type sky;

// Maximalist procedural Pixar sky for Numberblock Rally (Godot 4.7.2 Forward+)
// Drives BOTH crisp infinite-resolution camera visuals AND silky-clean IBL/SDFGI/SSR cubemaps.

uniform vec3 sky_top_color : source_color = vec3(0.059, 0.435, 0.847);
uniform vec3 sky_mid_color : source_color = vec3(0.220, 0.741, 0.973);
uniform vec3 sky_horizon_color : source_color = vec3(0.769, 0.933, 1.000);
uniform vec3 ground_horizon_color : source_color = vec3(0.420, 0.650, 0.620);
uniform vec3 ground_bottom_color : source_color = vec3(0.133, 0.416, 0.290);

uniform vec3 sun_color : source_color = vec3(1.000, 0.969, 0.875);
uniform vec3 cloud_lit_color : source_color = vec3(1.000, 0.992, 0.973);
uniform vec3 cloud_shadow_color : source_color = vec3(0.608, 0.761, 0.871);
uniform vec3 aurora_color_a : source_color = vec3(0.114, 0.914, 0.714);
uniform vec3 aurora_color_b : source_color = vec3(0.725, 0.302, 1.000);

uniform vec3 sun_dir = vec3(0.402, 0.695, 0.596);
uniform float starlight_mix : hint_range(0.0, 1.0) = 0.0;
uniform float sunset_mix : hint_range(0.0, 1.0) = 0.0;
uniform float cloud_coverage : hint_range(0.0, 1.0) = 0.56;
uniform float sky_energy : hint_range(0.1, 3.0) = 1.0;

float hash21(vec2 p) {
	p = fract(p * vec2(234.34, 435.345));
	p += dot(p, p + 34.23);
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

float fbm3(vec2 p) {
	mat2 rot = mat2(vec2(0.80, 0.60), vec2(-0.60, 0.80));
	float v = 0.0;
	float a = 0.54;
	for (int i = 0; i < 3; i++) {
		v += a * value_noise(p);
		p = rot * p * 2.04 + vec2(11.7, 27.3);
		a *= 0.48;
	}
	return v;
}

float fbm4(vec2 p) {
	mat2 rot = mat2(vec2(0.80, 0.60), vec2(-0.60, 0.80));
	float v = 0.0;
	float a = 0.52;
	for (int i = 0; i < 4; i++) {
		v += a * value_noise(p);
		p = rot * p * 2.02 + vec2(17.1, 31.7);
		a *= 0.49;
	}
	return v;
}

// Reconstructs a normalized 3D direction on a cube face from (uv, face_id)
vec3 cube_uv_to_dir(vec2 uv, float face_id) {
	if (face_id < 0.5) {
		return normalize(vec3(uv.x, 1.0, uv.y));
	} else if (face_id < 1.5) {
		return normalize(vec3(uv.x, -1.0, uv.y));
	} else if (face_id < 2.5) {
		return normalize(vec3(1.0, uv.x, uv.y));
	} else if (face_id < 3.5) {
		return normalize(vec3(-1.0, uv.x, uv.y));
	} else if (face_id < 4.5) {
		return normalize(vec3(uv.x, uv.y, 1.0));
	}
	return normalize(vec3(uv.x, uv.y, -1.0));
}

// Anti-aliased spherical circular starfield layer (zero square pixels, zero pole distortion)
vec3 star_layer(vec3 dir, float grid_scale, float density_thresh, float base_radius, float time_val, float seed_off) {
	vec3 ad = abs(dir);
	vec2 uv;
	float face_id;
	if (ad.y >= ad.x && ad.y >= ad.z) {
		uv = dir.xz / max(ad.y, 0.0001);
		face_id = dir.y >= 0.0 ? 0.0 : 1.0;
	} else if (ad.x >= ad.z) {
		uv = dir.yz / max(ad.x, 0.0001);
		face_id = dir.x >= 0.0 ? 2.0 : 3.0;
	} else {
		uv = dir.xy / max(ad.z, 0.0001);
		face_id = dir.z >= 0.0 ? 4.0 : 5.0;
	}

	vec2 uv_scaled = uv * grid_scale;
	vec2 cell_id = floor(uv_scaled);
	vec2 local_f = fract(uv_scaled) - 0.5;
	vec2 rnd = hash22(cell_id + vec2(face_id * 37.17 + seed_off, face_id * 19.43 - seed_off));
	float presence = hash21(cell_id * 1.37 + vec2(face_id * 53.7 + seed_off, seed_off * 13.1));
	if (presence < density_thresh) {
		return vec3(0.0);
	}

	float mag = clamp((presence - density_thresh) / max(1.0 - density_thresh, 0.001), 0.0, 1.0);
	vec2 jitter = (rnd - 0.5) * 0.42;
	vec2 star_uv = (cell_id + 0.5 + jitter) / grid_scale;
	vec3 star_dir = cube_uv_to_dir(star_uv, face_id);

	// Cell-edge smooth envelope guarantees ZERO square tile clipping on star halos
	float cell_edge = max(abs(local_f.x), abs(local_f.y));
	float cell_fade = smoothstep(0.47, 0.16, cell_edge);

	// True spherical angular distance guarantees perfectly circular anti-aliased pinpoint discs
	float ang = length(dir - star_dir);
	float r = base_radius * mix(0.62, 1.40, mag);
	float core = smoothstep(r * 1.35, r * 0.18, ang);
	float halo = exp(-ang / max(r * 1.45, 0.00025)) * 0.20 * mag * cell_fade;

	// Subtle warm/cool blackbody star color palette
	float temp = fract(rnd.x * 7.31 + rnd.y * 3.17);
	vec3 star_tint = mix(vec3(0.74, 0.88, 1.00), vec3(1.00, 0.90, 0.74), smoothstep(0.25, 0.85, temp));
	star_tint = mix(star_tint, vec3(0.96, 0.98, 1.00), 0.34);

	// Gentle independent twinkle
	float twinkle = 0.78 + 0.22 * sin(time_val * (1.2 + rnd.x * 2.4) + rnd.y * 6.2831853);
	float lum = mix(0.35, 1.15, mag * mag) * twinkle;
	return star_tint * (core + halo) * lum;
}

void sky() {
	vec3 dir = normalize(EYEDIR);
	vec3 sdir = normalize(sun_dir);
	float sun_dot = max(dot(dir, sdir), 0.0);

	// 1. Smooth Rayleigh-style zenith -> mid -> horizon -> ground gradient
	float y_up = clamp(dir.y, 0.0, 1.0);
	float h_to_m = smoothstep(0.0, 0.30, pow(y_up, 0.72));
	float m_to_t = smoothstep(0.16, 0.88, pow(y_up, 0.62));
	vec3 sky_grad = mix(sky_horizon_color, sky_mid_color, h_to_m);
	sky_grad = mix(sky_grad, sky_top_color, m_to_t);

	// Subtle atmospheric horizon warmth / directional scatter near sun_dir
	float horizon_band = pow(1.0 - y_up, 3.2);
	float scatter_strength = mix(0.24, 0.58, sunset_mix) * (1.0 - starlight_mix * 0.68);
	sky_grad += sun_color * pow(sun_dot, 3.0) * horizon_band * scatter_strength;

	// Lower hemisphere ground/ocean gradient + seamless horizon blend
	float y_dn = clamp(-dir.y, 0.0, 1.0);
	vec3 ground_grad = mix(ground_horizon_color, ground_bottom_color, pow(y_dn, 0.45));
	float sky_mask = smoothstep(-0.045, 0.028, dir.y);
	vec3 base_sky = mix(ground_grad, sky_grad, sky_mask);

	// Soft horizon atmospheric mist ribbon so ground meets sky with zero hard seam
	float horizon_seam = exp(-abs(dir.y) * 24.0);
	vec3 seam_tint = mix(ground_horizon_color, sky_horizon_color, 0.58);
	base_sky = mix(base_sky, seam_tint, horizon_seam * 0.22);

	// 2. CRITICAL AT_CUBEMAP_PASS: static, smooth, flicker-free studio HDR IBL (<= 4.0 linear)
	if (AT_CUBEMAP_PASS) {
		float lobe_broad = pow(sun_dot, 18.0) * mix(0.45, 0.22, starlight_mix);
		float lobe_core = pow(sun_dot, 96.0) * mix(2.35, 0.90, starlight_mix);
		vec3 studio_lobe = min(sun_color * (lobe_broad + lobe_core), vec3(3.15)) * smoothstep(-0.06, 0.08, dir.y);
		vec3 cube_col = (base_sky + studio_lobe) * sky_energy;
		COLOR = min(cube_col, vec3(4.0));
	} else {
		// 3. VISIBLE CAMERA PASS
		vec3 col = base_sky;
		float day_weight = 1.0 - starlight_mix;
		float above_horizon = smoothstep(-0.015, 0.035, dir.y);

		// 3A. Starlight Cosmos: multi-layer circular stars, Milky Way band, Full Moon & dual-curtain Aurora
		if (starlight_mix > 0.01 && dir.y > -0.02) {
			float sky_vis = smoothstep(0.01, 0.20, dir.y);

			// Faint diagonal Milky Way stardust nebula band
			vec3 mw_axis = normalize(vec3(0.42, 0.52, -0.74));
			vec3 mw_u = normalize(cross(vec3(0.0, 1.0, 0.0), mw_axis));
			vec3 mw_v = cross(mw_axis, mw_u);
			float mw_plane = 1.0 - abs(dot(dir, mw_axis));
			float mw_band = pow(clamp(mw_plane, 0.0, 1.0), 7.0);
			vec2 mw_uv = vec2(dot(dir, mw_u), dot(dir, mw_v)) * 2.8;
			float mw_cloud = fbm3(mw_uv + vec2(1.4, -0.7));
			float mw_rift = smoothstep(0.42, 0.72, fbm3(mw_uv * 2.2 + vec2(4.2, 1.9)));
			vec3 mw_col = mix(vec3(0.12, 0.21, 0.46), vec3(0.30, 0.24, 0.56), mw_cloud);
			col += mw_col * mw_band * (0.45 + 0.55 * mw_cloud) * (1.0 - mw_rift * 0.42) * 0.24 * sky_vis * starlight_mix;

			// Crisp 2-layer anti-aliased pinpoint starfield (dimmed slightly inside full moon glare)
			float moon_glare_mask = 1.0 - smoothstep(0.985, 0.9985, sun_dot);
			vec3 stars_hero = star_layer(dir, 68.0, 0.938, 0.00145, TIME, 1.0);
			vec3 stars_fine = star_layer(dir, 142.0, 0.908, 0.00082, TIME, 17.3);
			col += (stars_hero + stars_fine * 0.72) * sky_vis * moon_glare_mask * starlight_mix;

			// Luminous Full Moon disc with subtle lunar maria mottling & silver halo
			vec3 m_ref = abs(sdir.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
			vec3 moon_right = normalize(cross(m_ref, sdir));
			vec3 moon_up = cross(sdir, moon_right);
			vec2 moon_uv = vec2(dot(dir - sdir, moon_right), dot(dir - sdir, moon_up)) / 0.044;
			float moon_r = length(moon_uv);
			float moon_disc = (1.0 - smoothstep(0.92, 1.02, moon_r)) * step(0.0, dot(dir, sdir));
			float moon_halo = (pow(sun_dot, 22.0) * 0.34 + pow(sun_dot, 5.5) * 0.11) * above_horizon;
			col += sun_color * moon_halo * starlight_mix;
			if (moon_disc > 0.001) {
				float maria = smoothstep(0.38, 0.74, fbm3(moon_uv * 2.3 + vec2(1.8, -0.9)));
				float limb = sqrt(clamp(1.0 - moon_r * moon_r, 0.0, 1.0));
				vec3 moon_surf = sun_color * mix(0.76, 1.08, 1.0 - maria * 0.42) * mix(0.78, 1.0, limb) * 1.58;
				col = mix(col, moon_surf, moon_disc * above_horizon * starlight_mix);
			}

			// Dual-curtain undulating vertical-ray Aurora Borealis (emerald-cyan -> electric-violet, ~1.22 peak)
			if (dir.y > 0.05) {
				float p_scale = 1.0 / (dir.y + 0.18);
				vec2 sky_p = dir.xz * p_scale;
				float vert_env = smoothstep(0.06, 0.22, dir.y) * smoothstep(0.84, 0.26, dir.y);
				float height_grad = smoothstep(0.14, 0.56, dir.y);

				// Curtain A
				float wave_a = sin(sky_p.x * 0.85 + TIME * 0.14) * 0.72
					+ sin(sky_p.x * 1.85 - TIME * 0.20) * 0.28
					+ (value_noise(sky_p * 0.42 + vec2(TIME * 0.04, 0.0)) - 0.5) * 0.82;
				float ribbon_a = exp(-abs(sky_p.y - 0.58 - wave_a * 0.52) * 2.65);
				float ray_n_a = 0.38 + 0.62 * value_noise(vec2(sky_p.x * 6.8 + wave_a * 2.2 + TIME * 0.16, dir.y * 1.6 - TIME * 0.11));
				float rays_a = pow(clamp(ray_n_a, 0.0, 1.0), 1.45);
				vec3 a_col = mix(aurora_color_a, aurora_color_b, clamp(height_grad * 1.15, 0.0, 1.0));

				// Curtain B
				float wave_b = cos(sky_p.x * 0.68 - sky_p.y * 0.32 - TIME * 0.12) * 0.76
					+ sin(sky_p.x * 1.48 + TIME * 0.16) * 0.30;
				float ribbon_b = exp(-abs(sky_p.y + 0.86 - wave_b * 0.48) * 2.45);
				float ray_n_b = 0.38 + 0.62 * value_noise(vec2((sky_p.x + sky_p.y * 0.38) * 6.0 - TIME * 0.14, dir.y * 1.8 + TIME * 0.09));
				float rays_b = pow(clamp(ray_n_b, 0.0, 1.0), 1.45);
				vec3 b_col = mix(aurora_color_a * 0.86, aurora_color_b * 1.08, clamp(height_grad * 0.95 + 0.16, 0.0, 1.0));

				vec3 aurora = (a_col * ribbon_a * rays_a + b_col * ribbon_b * rays_b * 0.80) * vert_env * 1.24;
				aurora = min(aurora, vec3(1.24));
				col += aurora * starlight_mix;
			}
		}

		// 3B. Morning & Sunset Crisp Sun Disc + Directional Mie Corona
		if (day_weight > 0.01 && dir.y > -0.02) {
			float sun_disc = pow(sun_dot, 384.0) * 2.8;
			float mie_inner = pow(sun_dot, 24.0) * mix(0.30, 0.52, sunset_mix);
			float mie_outer = pow(sun_dot, 5.0) * mix(0.11, 0.24, sunset_mix);
			col += sun_color * (sun_disc + mie_inner + mie_outer) * above_horizon * day_weight;
		}

		// 3C. High Wispy Cirrus Deck + 4-Octave Volumetric-Style FBM Cumulus Cloud Deck
		if (dir.y > 0.015 && cloud_coverage > 0.01) {
			float horizon_fade = smoothstep(0.018, 0.16, dir.y);
			vec2 dome_uv = dir.xz / (dir.y + 0.14);

			// High wispy cirrus layer
			vec2 cirrus_uv = dome_uv * vec2(0.46, 0.82) + vec2(TIME * 0.0042, TIME * 0.0016);
			float warp = fbm3(cirrus_uv * 1.3 + vec2(3.1, -1.7));
			float cirrus_n = fbm3(cirrus_uv + vec2(warp * 0.55, -warp * 0.35));
			float cirrus_alpha = smoothstep(0.56, 0.84, cirrus_n) * 0.30 * horizon_fade * (1.0 - starlight_mix * 0.55);
			vec3 cirrus_col = mix(cloud_shadow_color, cloud_lit_color, 0.75 + 0.25 * pow(sun_dot, 2.0));
			float cir_lum = dot(cirrus_col, vec3(0.2126, 0.7152, 0.0722));
			if (cir_lum > 0.90) {
				cirrus_col *= 0.90 / cir_lum;
			}
			col = mix(col, min(cirrus_col, vec3(0.90)), cirrus_alpha);

			// 4-octave volumetric-style FBM cumulus cloud deck with sun-stepped self-shadowing
			vec2 wind = vec2(TIME * 0.010, TIME * 0.0042);
			vec2 c_uv = dome_uv * 0.68 + wind;
			float n_base = fbm4(c_uv);
			float n_billow = 1.0 - abs(value_noise(c_uv * 2.15 + vec2(7.3, -4.1)) * 2.0 - 1.0);
			float cloud_shape = n_base * 0.82 + n_billow * 0.18;

			float cov_thresh = mix(0.76, 0.34, clamp(cloud_coverage, 0.0, 1.0));
			float density = smoothstep(cov_thresh, cov_thresh + 0.26, cloud_shape);
			density = smoothstep(0.04, 0.86, density);

			if (density > 0.002) {
				// Step toward sun_dir.xz to evaluate directional cloud self-shadowing
				vec2 sun_horiz = sdir.xz;
				float sun_hlen = length(sun_horiz);
				vec2 sun_step = (sun_hlen > 0.001 ? sun_horiz / sun_hlen : vec2(0.7071, 0.7071)) * 0.14;
				float s1 = fbm4(c_uv + sun_step);
				float s2 = fbm4(c_uv + sun_step * 2.25);
				float sun_occ = clamp((s1 * 0.62 + s2 * 0.38 - n_base + 0.16) * 2.55, 0.0, 1.0);

				// Combine directional shadowing with fluffy underside darkening
				float top_lift = smoothstep(0.06, 0.45, dir.y) * 0.16;
				float lit_factor = clamp(1.0 - sun_occ * 0.80 + top_lift, 0.12, 1.0);

				// Warm Mie silver-lining rim along sunlit cloud edges
				float edge_thin = (1.0 - density * 0.65) * smoothstep(0.04, 0.46, density);
				float silver_rim = pow(sun_dot, 5.5) * edge_thin * mix(0.42, 0.68, sunset_mix) * (1.0 - starlight_mix * 0.75);

				vec3 cloud_col = mix(cloud_shadow_color, cloud_lit_color, lit_factor);
				cloud_col += sun_color * silver_rim;

				// Strict <= 0.92 linear luminance cap so clouds NEVER bloom into milky glare under AgX
				float c_lum = dot(cloud_col, vec3(0.2126, 0.7152, 0.0722));
				if (c_lum > 0.92) {
					cloud_col *= 0.92 / c_lum;
				}
				cloud_col = min(cloud_col, vec3(0.92));

				float cloud_alpha = density * horizon_fade * mix(0.90, 0.62, starlight_mix);
				col = mix(col, cloud_col, cloud_alpha);
			}
		}

		COLOR = col * sky_energy;
	}
}
