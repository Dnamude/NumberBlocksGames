shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

#include "res://shaders/nbr_common.gdshaderinc"

uniform vec4 albedo_color : source_color = vec4(0.898, 0.224, 0.208, 1.0);
uniform vec4 border_color : source_color = vec4(0.898, 0.224, 0.208, 1.0);
uniform float has_border : hint_range(0.0, 1.0) = 0.0;
uniform float border_width : hint_range(0.02, 0.25) = 0.085;
uniform float ao_strength : hint_range(0.0, 0.6) = 0.22;
uniform float rim_strength : hint_range(0.0, 0.5) = 0.16;
uniform float sss_strength : hint_range(0.0, 1.0) = 0.35;
uniform float use_instance_colors : hint_range(0.0, 1.0) = 0.0;

// Per-instance uniforms allow multi-block characters (up to 20 blocks) to share ONE material!
instance uniform vec3 block_color : source_color = vec3(0.898, 0.224, 0.208);
instance uniform vec3 block_border_color : source_color = vec3(0.898, 0.224, 0.208);
instance uniform float block_has_border = 0.0;
instance uniform float block_highlight = 0.0;
instance uniform float dice_pips = 0.0;

float pip_circle(vec2 uv, vec2 center, float radius) {
	float d = length(uv - center);
	return 1.0 - smoothstep(radius * 0.86, radius * 1.04, d);
}

float eval_dice_pips(vec2 uv, float count) {
	int n = int(round(count));
	if (n <= 0) {
		return 0.0;
	}
	float r = 0.095;
	float m = 0.0;
	if (n == 1) {
		m = max(m, pip_circle(uv, vec2(0.50, 0.50), r));
	} else if (n == 2) {
		m = max(m, pip_circle(uv, vec2(0.28, 0.28), r));
		m = max(m, pip_circle(uv, vec2(0.72, 0.72), r));
	} else if (n == 3) {
		m = max(m, pip_circle(uv, vec2(0.26, 0.26), r));
		m = max(m, pip_circle(uv, vec2(0.50, 0.50), r));
		m = max(m, pip_circle(uv, vec2(0.74, 0.74), r));
	} else if (n == 4) {
		m = max(m, pip_circle(uv, vec2(0.28, 0.28), r));
		m = max(m, pip_circle(uv, vec2(0.72, 0.28), r));
		m = max(m, pip_circle(uv, vec2(0.28, 0.72), r));
		m = max(m, pip_circle(uv, vec2(0.72, 0.72), r));
	} else if (n == 5) {
		m = max(m, pip_circle(uv, vec2(0.26, 0.26), r));
		m = max(m, pip_circle(uv, vec2(0.74, 0.26), r));
		m = max(m, pip_circle(uv, vec2(0.50, 0.50), r));
		m = max(m, pip_circle(uv, vec2(0.26, 0.74), r));
		m = max(m, pip_circle(uv, vec2(0.74, 0.74), r));
	} else {
		m = max(m, pip_circle(uv, vec2(0.28, 0.24), r));
		m = max(m, pip_circle(uv, vec2(0.72, 0.24), r));
		m = max(m, pip_circle(uv, vec2(0.28, 0.50), r));
		m = max(m, pip_circle(uv, vec2(0.72, 0.50), r));
		m = max(m, pip_circle(uv, vec2(0.28, 0.76), r));
		m = max(m, pip_circle(uv, vec2(0.72, 0.76), r));
	}
	return m;
}

void fragment() {
	float edge_x = min(UV.x, 1.0 - UV.x);
	float edge_y = min(UV.y, 1.0 - UV.y);
	float edge_dist = min(edge_x, edge_y);

	// Soft molded edge-seam ambient occlusion routed to AO output (NOT multiplied into ALBEDO)
	float seam_ao = mix(1.0 - ao_strength, 1.0, smoothstep(0.0, 0.14, edge_dist));

	float use_inst = step(0.5, use_instance_colors);
	vec3 eff_albedo = mix(albedo_color.rgb, block_color, use_inst);
	vec3 eff_border = mix(border_color.rgb, block_border_color, use_inst);
	float eff_has_border = mix(has_border, block_has_border, use_inst);

	// Optional crisp toy-plastic colored border (used on white Ten-block & Twenty-block)
	float border_mask = eff_has_border * (1.0 - smoothstep(border_width * 0.75, border_width, edge_dist));
	vec3 base_col = mix(eff_albedo, eff_border, border_mask);

	// Crisp anti-aliased procedural dice pips for Six's blocks under full Pixar SSS shading
	if (dice_pips > 0.5) {
		float pip_mask = eval_dice_pips(UV, dice_pips);
		base_col = mix(base_col, vec3(0.97, 0.98, 1.0), pip_mask);
	}

	// Highlight blend used only during interactive Garage block counting
	if (block_highlight > 0.001) {
		base_col = mix(base_col, vec3(1.0, 0.84, 0.31), clamp(block_highlight * 0.55, 0.0, 0.65));
	}

	// High-frequency non-periodic PCG micro-satin breakup for authentic molded vinyl sheen
	float m1 = pcg_noise2d(UV * 34.0);
	float m2 = pcg_noise2d((mat2(vec2(0.8, -0.6), vec2(0.6, 0.8)) * UV) * 76.0);
	float micro = m1 * 0.62 + m2 * 0.38;

	ALBEDO = base_col;
	ROUGHNESS = clamp(0.22 + (micro - 0.5) * 0.044, 0.16, 0.30);
	METALLIC = 0.0;
	SPECULAR = 0.5;
	CLEARCOAT = 0.38;
	CLEARCOAT_ROUGHNESS = 0.14;
	AO = seam_ao;
	AO_LIGHT_AFFECT = 0.35;
	SSS_STRENGTH = sss_strength;
	BACKLIGHT = base_col * (0.24 * sss_strength);
	// ZERO rim lighting in EMISSION so blocks NEVER glow in shadow; only interactive highlight pulses
	EMISSION = vec3(1.0, 0.88, 0.42) * clamp(block_highlight, 0.0, 1.0) * 0.22;
}

void light() {
	vec3 n = normalize(NORMAL);
	vec3 v = normalize(VIEW);
	vec3 l = normalize(LIGHT);
	vec3 h = normalize(v + l);

	float ndotl = max(dot(n, l), 0.0);
	float ndotv = max(dot(n, v), 0.001);
	float ndoth = max(dot(n, h), 0.0);
	float ldoth = max(dot(l, h), 0.0);

	// Soft toy-vinyl wrap diffuse with subsurface scatter lift
	float wrap_k = 0.22 * sss_strength;
	float wrap_ndotl = clamp((dot(n, l) + wrap_k) / (1.0 + wrap_k), 0.0, 1.0);
	float diff_term = mix(ndotl, wrap_ndotl, 0.32);
	vec3 light_rad = LIGHT_COLOR * ATTENUATION;
	DIFFUSE_LIGHT += diff_term * (light_rad / PI);

	// Schlick-GGX dielectric specular (F0 = 0.04 from SPECULAR = 0.5) respecting light_specular (SPECULAR_AMOUNT)
	float a = max(ROUGHNESS * ROUGHNESS, 0.004);
	float a2 = a * a;
	float d_denom = ndoth * ndoth * (a2 - 1.0) + 1.0;
	float D = a2 / (PI * d_denom * d_denom + 0.0001);
	float k = (ROUGHNESS + 1.0);
	k = (k * k) * 0.125;
	float G = (ndotv / (ndotv * (1.0 - k) + k)) * (ndotl / (ndotl * (1.0 - k) + k));
	float F = 0.04 + 0.96 * pow(1.0 - ldoth, 5.0);
	float base_spec = (D * G * F) / max(4.0 * ndotv * ndotl, 0.001);

	// Clearcoat GGX highlight (CLEARCOAT = 0.38, CLEARCOAT_ROUGHNESS = 0.14)
	float ca = 0.14 * 0.14;
	float ca2 = ca * ca;
	float cd_denom = ndoth * ndoth * (ca2 - 1.0) + 1.0;
	float cD = ca2 / (PI * cd_denom * cd_denom + 0.0001);
	float cF = 0.04 + 0.96 * pow(1.0 - ldoth, 5.0);
	float coat_spec = cD * cF * 0.25 * 0.38;

	// Shadow-attenuated warm Fresnel rim inside light() (respects ATTENUATION & SPECULAR_AMOUNT)
	float rim_fresnel = pow(1.0 - ndotv, 3.2);
	float rim_gate = smoothstep(0.04, 0.42, ndotl);
	vec3 rim_col = vec3(1.0, 0.95, 0.86) * rim_fresnel * rim_gate * rim_strength * 0.80;

	SPECULAR_LIGHT += (vec3((base_spec + coat_spec) * ndotl) + rim_col) * light_rad * SPECULAR_AMOUNT;
}
