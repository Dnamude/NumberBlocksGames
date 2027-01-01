// Shared PCG hashing, value noise, FBM, and normal-decoding utilities for Numberblock Rally Ultra.
// Eliminates periodic sin/fract hash tiling (10-cell repeat) and
// provides tangent-free whiteout triplanar normal blending for Reverse-Z Forward+ shaders.

uint pcg_hash1u(uint v) {
	uint state = v * 747796405u + 2891336453u;
	uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
	return (word >> 22u) ^ word;
}

float pcg_hash2d(vec2 p) {
	uvec2 q = uvec2(ivec2(floor(p)));
	uint h = pcg_hash1u(q.x ^ pcg_hash1u(q.y + 0x9e3779b9u));
	return float(h) * (1.0 / 4294967295.0);
}

vec2 pcg_hash22(vec2 p) {
	uvec2 q = uvec2(ivec2(floor(p)));
	uint hx = pcg_hash1u(q.x ^ pcg_hash1u(q.y + 0x9e3779b9u));
	uint hy = pcg_hash1u(q.y ^ pcg_hash1u(q.x + 0x85ebca6bu));
	return vec2(float(hx), float(hy)) * (1.0 / 4294967295.0);
}

float pcg_noise2d(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	float a = pcg_hash2d(i);
	float b = pcg_hash2d(i + vec2(1.0, 0.0));
	float c = pcg_hash2d(i + vec2(0.0, 1.0));
	float d = pcg_hash2d(i + vec2(1.0, 1.0));
	return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float pcg_fbm3(vec2 p) {
	mat2 rot = mat2(vec2(0.80, 0.60), vec2(-0.60, 0.80));
	float v = 0.0;
	float a = 0.54;
	for (int i = 0; i < 3; i++) {
		v += a * pcg_noise2d(p);
		p = rot * p * 2.04 + vec2(11.7, 27.3);
		a *= 0.48;
	}
	return v;
}

float pcg_fbm4(vec2 p) {
	mat2 rot = mat2(vec2(0.80, 0.60), vec2(-0.60, 0.80));
	float v = 0.0;
	float a = 0.52;
	for (int i = 0; i < 4; i++) {
		v += a * pcg_noise2d(p);
		p = rot * p * 2.02 + vec2(17.1, 31.7);
		a *= 0.49;
	}
	return v;
}

// Decodes a [0, 1] tangent-space normal map texel into a unit [-1, 1] normal.
// Flat texel (0.5, 0.5, 1.0) decodes exactly to (0.0, 0.0, 1.0).
vec3 decode_normal_xy(vec3 encoded) {
	vec3 n = vec3(encoded.xy * 2.0 - 1.0, 0.0);
	n.z = sqrt(max(1.0 - dot(n.xy, n.xy), 0.0001));
	return normalize(n);
}

vec3 decode_normal_xy_scaled(vec3 encoded, float strength) {
	vec3 n = vec3((encoded.xy * 2.0 - 1.0) * strength, 0.0);
	n.z = sqrt(max(1.0 - dot(n.xy, n.xy), 0.0001));
	return normalize(n);
}

// Tangent-free world-space triplanar normal mapping using Whiteout blending.
// Guarantees a flat normal map (0.5, 0.5, 1.0) returns wn identically.
vec3 triplanar_normal_whiteout(sampler2D tex, vec3 wp, vec3 wn, vec3 w_blend, float sc, float strength) {
	vec3 tx = decode_normal_xy_scaled(texture(tex, wp.zy * sc).rgb, strength);
	vec3 ty = decode_normal_xy_scaled(texture(tex, wp.xz * sc).rgb, strength);
	vec3 tz = decode_normal_xy_scaled(texture(tex, wp.xy * sc).rgb, strength);
	tx = vec3(tx.xy + wn.zy, abs(tx.z) * wn.x);
	ty = vec3(ty.xy + wn.xz, abs(ty.z) * wn.y);
	tz = vec3(tz.xy + wn.xy, abs(tz.z) * wn.z);
	return normalize(tx.zyx * w_blend.x + ty.xzy * w_blend.y + tz.xyz * w_blend.z);
}
