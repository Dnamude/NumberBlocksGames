class_name ExploreWorld
extends Node3D

## AAA Forward+ Multi-Biome Numberland Island (220m x 220m) for Explore Mode.
## Features sculpted island terrain with Poly Haven PBR textures & shader fallback,
## cobalt/turquoise reflective ocean water, cobblestone ring road & crosspaths,
## 4 driveable 3D stunt ramps, Golden Fountain, Magic Morph Pad, iconic landmarks,
## 8 animated NumberblockBuilder NPCs with rotating quest beacons, 6 Mystery Math Chests,
## 24 spinning golden Numberblobs, 6 wandering friendly One buddies, and a full
## 3-tier math RPG curriculum generator (Ages 2-4, 4-6, 6-8).

const ISLAND_HALF: float = 110.0
const RING_RADIUS: float = 54.0
const RING_HALF_WIDTH: float = 4.6
const MAX_PLAYABLE_RADIUS: float = 90.0
const WATER_Y: float = -0.65

const FOUNTAIN_POS := Vector3(0.0, 0.0, 0.0)
const MORPH_PAD_POS := Vector3(0.0, 0.0, 30.0)
const KART_SPAWN_POS := Vector3(0.0, 0.0, 56.0)
const PLAYER_SPAWN_POS := Vector3(3.2, 0.0, 56.0)

const RAINBOW_COLORS: Array[Color] = [
	Color("#E53935"),
	Color("#FB8C00"),
	Color("#FDD835"),
	Color("#43A047"),
	Color("#29B6F6"),
	Color("#5C6BC0"),
	Color("#AB47BC"),
]

const NPC_SPECS: Array[Dictionary] = [
	{"id": "npc-one", "num": 1, "name": "One", "biome": "Welcome Meadow", "pos": Vector3(8.0, 0.0, 68.0), "color": "#E53935"},
	{"id": "npc-three", "num": 3, "name": "Three", "biome": "Juggler's Overlook", "pos": Vector3(-46.0, 0.0, 52.0), "color": "#FDD835"},
	{"id": "npc-four", "num": 4, "name": "Four", "biome": "Square Garden", "pos": Vector3(56.0, 0.0, 36.0), "color": "#43A047"},
	{"id": "npc-five", "num": 5, "name": "Five", "biome": "Starlight Stage", "pos": Vector3(-64.0, 0.0, -10.0), "color": "#29B6F6"},
	{"id": "npc-six", "num": 6, "name": "Six", "biome": "Dice Plaza", "pos": Vector3(66.0, 0.0, -24.0), "color": "#7E57C2"},
	{"id": "npc-seven", "num": 7, "name": "Seven", "biome": "Rainbow Overlook", "pos": Vector3(-52.0, 0.0, -62.0), "color": "#AB47BC"},
	{"id": "npc-ten", "num": 10, "name": "Ten", "biome": "Rocket Launchpad", "pos": Vector3(46.0, 0.0, -68.0), "color": "#FFFFFF"},
	{"id": "npc-twelve", "num": 12, "name": "Twelve", "biome": "Super Rectangle Summit", "pos": Vector3(0.0, 0.0, -76.0), "color": "#FB8C00"},
]

const CHEST_SPECS: Array[Dictionary] = [
	{"id": "chest-1", "title": "Meadow Cove Chest", "pos": Vector3(-24.0, 0.0, 44.0)},
	{"id": "chest-2", "title": "Orchard Clearing Chest", "pos": Vector3(36.0, 0.0, 18.0)},
	{"id": "chest-3", "title": "Starlight Grove Chest", "pos": Vector3(-34.0, 0.0, -28.0)},
	{"id": "chest-4", "title": "Dice Overlook Chest", "pos": Vector3(32.0, 0.0, -40.0)},
	{"id": "chest-5", "title": "Rainbow Ridge Chest", "pos": Vector3(-18.0, 0.0, -68.0)},
	{"id": "chest-6", "title": "Sunrise Beach Chest", "pos": Vector3(74.0, 0.0, 10.0)},
]

var npcs: Array[Dictionary] = []
var chests: Array[Dictionary] = []
var blobs: Array[Dictionary] = []
var buddies: Array[Dictionary] = []
var ramps: Array[Dictionary] = []

var _world_root: Node3D = null
var _pbr_cache: Dictionary = {}
var _fountain_crystal: Node3D = null
var _morph_rings: Array[MeshInstance3D] = []
var _morph_star: Node3D = null
var _beacon_gold_mat: StandardMaterial3D = null
var _beacon_emerald_mat: StandardMaterial3D = null
var _chest_gold_halo_mat: StandardMaterial3D = null
var _chest_emerald_halo_mat: StandardMaterial3D = null


func build_island() -> void:
	clear_world()
	_world_root = Node3D.new()
	_world_root.name = "ExploreIslandRoot"
	add_child(_world_root)

	_init_shared_materials()
	_define_ramps()
	_build_island_terrain()
	_build_ocean_water()
	_build_cobblestone_roads()
	_build_stunt_ramps()
	_build_golden_fountain()
	_build_morph_pad()
	_build_landmarks()
	_build_trees()
	_build_npcs()
	_build_chests()
	_build_golden_blobs()
	_build_wandering_ones()


func clear_world() -> void:
	npcs.clear()
	chests.clear()
	blobs.clear()
	buddies.clear()
	ramps.clear()
	_morph_rings.clear()
	_fountain_crystal = null
	_morph_star = null
	_pbr_cache.clear()
	if is_instance_valid(_world_root):
		remove_child(_world_root)
		_world_root.queue_free()
		_world_root = null


func _init_shared_materials() -> void:
	_beacon_gold_mat = StandardMaterial3D.new()
	_beacon_gold_mat.albedo_color = Color("#FACC15")
	_beacon_gold_mat.emission_enabled = true
	_beacon_gold_mat.emission = Color("#F59E0B")
	_beacon_gold_mat.emission_energy_multiplier = 2.0
	_beacon_gold_mat.roughness = 0.16
	_beacon_gold_mat.metallic = 0.4

	_beacon_emerald_mat = StandardMaterial3D.new()
	_beacon_emerald_mat.albedo_color = Color("#10B981")
	_beacon_emerald_mat.emission_enabled = true
	_beacon_emerald_mat.emission = Color("#34D399")
	_beacon_emerald_mat.emission_energy_multiplier = 1.9
	_beacon_emerald_mat.roughness = 0.16
	_beacon_emerald_mat.metallic = 0.3

	_chest_gold_halo_mat = StandardMaterial3D.new()
	_chest_gold_halo_mat.albedo_color = Color(0.98, 0.80, 0.15, 0.72)
	_chest_gold_halo_mat.emission_enabled = true
	_chest_gold_halo_mat.emission = Color("#FBBF24")
	_chest_gold_halo_mat.emission_energy_multiplier = 1.8
	_chest_gold_halo_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_chest_gold_halo_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED

	_chest_emerald_halo_mat = StandardMaterial3D.new()
	_chest_emerald_halo_mat.albedo_color = Color(0.08, 0.78, 0.52, 0.42)
	_chest_emerald_halo_mat.emission_enabled = true
	_chest_emerald_halo_mat.emission = Color("#10B981")
	_chest_emerald_halo_mat.emission_energy_multiplier = 1.1
	_chest_emerald_halo_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_chest_emerald_halo_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED


func _define_ramps() -> void:
	ramps.clear()
	var diag_angles: Array[float] = [PI * 0.25, PI * 0.75, PI * 1.25, PI * 1.75]
	for idx in range(diag_angles.size()):
		var ang: float = diag_angles[idx]
		var cx: float = cos(ang) * RING_RADIUS
		var cz: float = sin(ang) * RING_RADIUS
		# Tangent around the ring road (CCW direction)
		var fwd := Vector3(-sin(ang), 0.0, cos(ang)).normalized()
		var right := Vector3(cos(ang), 0.0, sin(ang)).normalized()
		ramps.append({
			"id": "ramp-%d" % idx,
			"center": Vector3(cx, 0.0, cz),
			"fwd": fwd,
			"right": right,
			"half_w": 3.4,
			"half_len": 4.8,
			"height": 2.35,
			"yaw": atan2(fwd.x, fwd.z),
		})


func _sample_terrain_base_height(x: float, z: float) -> float:
	var r: float = sqrt(x * x + z * z)
	# Beach & ocean slope outside 86m
	if r > 86.0:
		var beach_t: float = clampf((r - 86.0) / 18.0, 0.0, 1.0)
		return lerpf(0.0, -1.75, beach_t * beach_t * (3.0 - 2.0 * beach_t))

	# Compute flatness factor so central plaza, crosspaths, ring road, NPCs, chests, & ramps sit cleanly at y=0
	var flat_dist: float = 0.0
	if r < 38.0:
		flat_dist = 0.0
	else:
		flat_dist = 1.0

	# Ring road band
	var d_ring: float = absf(r - RING_RADIUS)
	if d_ring < 10.5:
		flat_dist = minf(flat_dist, clampf((d_ring - 6.0) / 4.5, 0.0, 1.0))

	# N-S and E-W crosspaths
	if absf(x) < 9.0 and z >= -82.0 and z <= 74.0:
		flat_dist = minf(flat_dist, clampf((absf(x) - 5.0) / 4.0, 0.0, 1.0))
	if absf(z) < 9.0 and absf(x) <= 66.0:
		flat_dist = minf(flat_dist, clampf((absf(z) - 5.0) / 4.0, 0.0, 1.0))

	# Flatten around NPCs, Chests, Ramps, and Spawn
	for spec in NPC_SPECS:
		var p: Vector3 = spec["pos"] as Vector3
		var dn: float = Vector2(x - p.x, z - p.z).length()
		if dn < 11.5:
			flat_dist = minf(flat_dist, clampf((dn - 6.5) / 5.0, 0.0, 1.0))
	for cspec in CHEST_SPECS:
		var cp: Vector3 = cspec["pos"] as Vector3
		var dc: float = Vector2(x - cp.x, z - cp.z).length()
		if dc < 7.5:
			flat_dist = minf(flat_dist, clampf((dc - 4.0) / 3.5, 0.0, 1.0))
	for rcfg in ramps:
		var rc: Vector3 = rcfg["center"] as Vector3
		var dr: float = Vector2(x - rc.x, z - rc.z).length()
		if dr < 10.5:
			flat_dist = minf(flat_dist, clampf((dr - 6.0) / 4.5, 0.0, 1.0))

	# Taper hills down smoothly before beach
	var outer_taper: float = 1.0 - smoothstep(74.0, 86.0, r)
	var hill_raw: float = (
		sin(x * 0.062) * cos(z * 0.058) * 1.45
		+ cos((x + z) * 0.044) * 0.95
		+ 1.05
	)
	return maxf(0.0, hill_raw) * flat_dist * outer_taper


func sample_ground_height(x: float, z: float) -> float:
	var h: float = _sample_terrain_base_height(x, z)
	for rcfg in ramps:
		var center: Vector3 = rcfg["center"] as Vector3
		var fwd: Vector3 = rcfg["fwd"] as Vector3
		var right: Vector3 = rcfg["right"] as Vector3
		var hw: float = float(rcfg["half_w"])
		var hl: float = float(rcfg["half_len"])
		var rh: float = float(rcfg["height"])
		var rel_x: float = x - center.x
		var rel_z: float = z - center.z
		var lx: float = rel_x * right.x + rel_z * right.z
		var lz: float = rel_x * fwd.x + rel_z * fwd.z
		if absf(lx) <= hw and lz >= -hl and lz <= hl:
			var u: float = clampf((lz + hl) / (hl * 2.0), 0.0, 1.0)
			var ramp_y: float = u * u * rh
			if ramp_y > h:
				h = ramp_y
	return h


func check_ramp_boost(x: float, z: float, move_dir: Vector3, speed: float) -> Dictionary:
	if speed < 6.5:
		return {"at_lip": false, "dir": Vector3.ZERO}
	for rcfg in ramps:
		var center: Vector3 = rcfg["center"] as Vector3
		var fwd: Vector3 = rcfg["fwd"] as Vector3
		var right: Vector3 = rcfg["right"] as Vector3
		var hw: float = float(rcfg["half_w"])
		var hl: float = float(rcfg["half_len"])
		var rel_x: float = x - center.x
		var rel_z: float = z - center.z
		var lx: float = rel_x * right.x + rel_z * right.z
		var lz: float = rel_x * fwd.x + rel_z * fwd.z
		if absf(lx) <= hw + 0.4 and lz >= hl - 1.35 and lz <= hl + 0.65:
			if move_dir.dot(fwd) > 0.35:
				return {"at_lip": true, "dir": fwd}
	return {"at_lip": false, "dir": Vector3.ZERO}


func get_biome_name(x: float, z: float) -> String:
	var r: float = sqrt(x * x + z * z)
	if r < 16.0:
		return "Fountain Plaza"
	if Vector2(x, z - 30.0).length() < 11.0:
		return "Magic Morph Pad"
	if r >= 84.0:
		return "Golden Beach"
	var best_name: String = "Sunny Meadow"
	var best_d: float = 28.0
	for spec in NPC_SPECS:
		var p: Vector3 = spec["pos"] as Vector3
		var d: float = Vector2(x - p.x, z - p.z).length()
		if d < best_d:
			best_d = d
			best_name = str(spec["biome"])
	if best_d < 28.0:
		return best_name
	if absf(r - RING_RADIUS) < 7.0:
		return "Cobblestone Ring Road"
	if x < -15.0 and z < -15.0:
		return "Rainbow Highlands"
	if x > 15.0 and z < -15.0:
		return "Rocket Mesa"
	if x < -15.0:
		return "Starlight Meadow"
	return "Numberland Meadow"


func xp_for_level(level: int) -> int:
	return 100 + (maxi(1, level) - 1) * 45


func get_rank_title(level: int) -> String:
	match clampi(level, 1, 8):
		1: return "Sprout Explorer"
		2: return "Pathfinder Cub"
		3: return "Number Ranger"
		4: return "Pattern Wizard"
		5: return "Array Adventurer"
		6: return "Island Champion"
		7: return "Starlight Sage"
		_: return "Grand Math Legend"


# ---------------------------------------------------------------------------
# Terrain, Water, Cobblestone Roads & Ramps
# ---------------------------------------------------------------------------

func _get_pbr_tex(surface: String, kind: String) -> Texture2D:
	var key: String = "%s_%s" % [surface, kind]
	if _pbr_cache.has(key):
		return _pbr_cache[key] as Texture2D
	var path: String = "res://assets/textures/pbr/%s/%s.jpg" % [surface, kind]
	if ResourceLoader.exists(path):
		var res: Variant = ResourceLoader.load(path)
		if res is Texture2D:
			_pbr_cache[key] = res
			return res as Texture2D
	return null


func _build_island_terrain() -> void:
	var grid_n: int = 88
	var step: float = (ISLAND_HALF * 2.0) / float(grid_n)
	var heights := PackedFloat32Array()
	heights.resize((grid_n + 1) * (grid_n + 1))

	for iz in range(grid_n + 1):
		var wz: float = -ISLAND_HALF + float(iz) * step
		for ix in range(grid_n + 1):
			var wx: float = -ISLAND_HALF + float(ix) * step
			heights[iz * (grid_n + 1) + ix] = _sample_terrain_base_height(wx, wz)

	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	for iz in range(grid_n):
		var z0: float = -ISLAND_HALF + float(iz) * step
		var z1: float = z0 + step
		for ix in range(grid_n):
			var x0: float = -ISLAND_HALF + float(ix) * step
			var x1: float = x0 + step

			var h00: float = heights[iz * (grid_n + 1) + ix]
			var h10: float = heights[iz * (grid_n + 1) + (ix + 1)]
			var h01: float = heights[(iz + 1) * (grid_n + 1) + ix]
			var h11: float = heights[(iz + 1) * (grid_n + 1) + (ix + 1)]

			var c00: Color = _terrain_biome_color(x0, z0, h00)
			var c10: Color = _terrain_biome_color(x1, z0, h10)
			var c01: Color = _terrain_biome_color(x0, z1, h01)
			var c11: Color = _terrain_biome_color(x1, z1, h11)

			var uv00 := Vector2(x0, z0) * 0.08
			var uv10 := Vector2(x1, z0) * 0.08
			var uv01 := Vector2(x0, z1) * 0.08
			var uv11 := Vector2(x1, z1) * 0.08

			st.set_color(c00); st.set_uv(uv00); st.add_vertex(Vector3(x0, h00, z0))
			st.set_color(c10); st.set_uv(uv10); st.add_vertex(Vector3(x1, h10, z0))
			st.set_color(c11); st.set_uv(uv11); st.add_vertex(Vector3(x1, h11, z1))

			st.set_color(c00); st.set_uv(uv00); st.add_vertex(Vector3(x0, h00, z0))
			st.set_color(c11); st.set_uv(uv11); st.add_vertex(Vector3(x1, h11, z1))
			st.set_color(c01); st.set_uv(uv01); st.add_vertex(Vector3(x0, h01, z1))

	st.generate_normals()
	var terrain_mesh: ArrayMesh = st.commit()

	var mi := MeshInstance3D.new()
	mi.name = "IslandTerrain"
	mi.mesh = terrain_mesh
	mi.material_override = _make_terrain_material()
	mi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	_world_root.add_child(mi)


func _terrain_biome_color(x: float, z: float, h: float) -> Color:
	var r: float = sqrt(x * x + z * z)
	# Beach sand past 85m
	var sand_col := Color("#F6D57E")
	var grass_col := Color("#5CC759")
	if x < -15.0 and z > -25.0:
		grass_col = grass_col.lerp(Color("#4CC2A8"), 0.28) # Starlight teal meadow
	elif x > 18.0 and z < -18.0:
		grass_col = grass_col.lerp(Color("#E0A95C"), 0.34) # Rocket warm savanna
	elif x < -12.0 and z < -28.0:
		grass_col = grass_col.lerp(Color("#69D164"), 0.35) # Rainbow emerald highlands

	if h > 1.2:
		grass_col = grass_col.lightened(clampf((h - 1.2) * 0.08, 0.0, 0.22))

	var beach_t: float = smoothstep(83.5, 89.5, r)
	return grass_col.lerp(sand_col, beach_t)


func _make_terrain_material() -> Material:
	var g_alb: Texture2D = _get_pbr_tex("grass", "albedo")
	var g_nrm: Texture2D = _get_pbr_tex("grass", "normal")
	var g_rgh: Texture2D = _get_pbr_tex("grass", "roughness")
	var s_alb: Texture2D = _get_pbr_tex("stone", "albedo")

	if g_alb != null and g_nrm != null:
		var sh := Shader.new()
		sh.code = """
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

uniform sampler2D grass_alb : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D grass_nrm : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D grass_rgh : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform sampler2D sand_tex : source_color, filter_linear_mipmap, repeat_enable;

varying vec3 wpos;

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float r = length(wpos.xz);
	float beach_mix = smoothstep(83.5, 89.5, r);
	vec2 uv_g = wpos.xz * 0.095;
	vec2 uv_s = wpos.xz * 0.14;

	vec3 g_samp = texture(grass_alb, uv_g).rgb;
	vec3 grass_col = COLOR.rgb * mix(0.84, 1.18, dot(g_samp, vec3(0.333)));
	vec3 s_samp = texture(sand_tex, uv_s).rgb;
	vec3 sand_col = COLOR.rgb * mix(0.90, 1.10, dot(s_samp, vec3(0.333)));

	ALBEDO = mix(grass_col, sand_col, beach_mix);
	NORMAL_MAP = mix(texture(grass_nrm, uv_g).rgb, vec3(0.5, 0.5, 1.0), beach_mix * 0.65);
	NORMAL_MAP_DEPTH = mix(0.62, 0.25, beach_mix);
	float gr = clamp(texture(grass_rgh, uv_g).r * 0.92, 0.58, 0.94);
	ROUGHNESS = mix(gr, 0.86, beach_mix);
	SPECULAR = 0.35;
}
"""
		var smat := ShaderMaterial.new()
		smat.shader = sh
		smat.set_shader_parameter("grass_alb", g_alb)
		smat.set_shader_parameter("grass_nrm", g_nrm)
		if g_rgh != null:
			smat.set_shader_parameter("grass_rgh", g_rgh)
		if s_alb != null:
			smat.set_shader_parameter("sand_tex", s_alb)
		else:
			smat.set_shader_parameter("sand_tex", g_alb)
		return smat

	var fb := StandardMaterial3D.new()
	fb.vertex_color_use_as_albedo = true
	fb.roughness = 0.86
	fb.specular = 0.28
	return fb


func _build_ocean_water() -> void:
	var plane := PlaneMesh.new()
	plane.size = Vector2(380.0, 380.0)
	plane.subdivide_width = 56
	plane.subdivide_depth = 56

	var sh := Shader.new()
	sh.code = """
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

varying vec3 wpos;

float hash21(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise2(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f);
	return mix(
		mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
		mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
		u.y
	);
}

void vertex() {
	vec3 wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float wave = sin(wp.x * 0.18 + TIME * 1.9) * 0.08 + cos(wp.z * 0.16 - TIME * 1.5) * 0.08;
	VERTEX.y += wave;
	wpos = wp;
}

void fragment() {
	float r = length(wpos.xz);
	float t = TIME * 0.55;
	float n1 = noise2(wpos.xz * 0.14 + vec2(t, t * 0.6));
	float n2 = noise2(wpos.xz * 0.24 - vec2(t * 0.7, t * 0.9));
	float caustic = smoothstep(0.56, 0.88, n1 * 0.55 + n2 * 0.50);

	vec3 deep_cobalt = vec3(0.020, 0.44, 0.80);
	vec3 shallow_turq = vec3(0.14, 0.78, 0.86);
	float shallow_t = 1.0 - smoothstep(92.0, 118.0, r);
	vec3 col = mix(deep_cobalt, shallow_turq, clamp(shallow_t * 0.82 + n1 * 0.16, 0.0, 1.0));
	col = mix(col, vec3(0.92, 0.98, 1.0), caustic * 0.25);

	float shore_band = 1.0 - smoothstep(0.0, 3.6, abs(r - 94.8 + sin(atan(wpos.z, wpos.x) * 14.0 + TIME * 2.2) * 0.85));
	col = mix(col, vec3(0.95, 0.99, 1.0), shore_band * 0.82);

	float eps = 0.25;
	float h0 = noise2(wpos.xz * 0.35 + vec2(t * 1.4, -t * 0.8));
	float hx = noise2((wpos.xz + vec2(eps, 0.0)) * 0.35 + vec2(t * 1.4, -t * 0.8));
	float hz = noise2((wpos.xz + vec2(0.0, eps)) * 0.35 + vec2(t * 1.4, -t * 0.8));
	vec3 n_tan = normalize(vec3((h0 - hx) * 1.8, (h0 - hz) * 1.8, 1.0));

	NORMAL_MAP = n_tan * 0.5 + 0.5;
	NORMAL_MAP_DEPTH = 0.42;
	ALBEDO = col;
	ROUGHNESS = mix(0.07, 0.35, shore_band);
	METALLIC = 0.06;
	SPECULAR = 0.92;
	EMISSION = shallow_turq * (caustic * 0.18 + shallow_t * 0.08);
}
"""
	var mat := ShaderMaterial.new()
	mat.shader = sh

	var mi := MeshInstance3D.new()
	mi.name = "OceanWater"
	mi.mesh = plane
	mi.material_override = mat
	mi.position = Vector3(0.0, WATER_Y, 0.0)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_world_root.add_child(mi)


func _make_cobble_material(tint: Color = Color("#D8D0C2")) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = tint
	mat.roughness = 0.74
	var alb: Texture2D = _get_pbr_tex("stone", "albedo")
	var nrm: Texture2D = _get_pbr_tex("stone", "normal")
	var rgh: Texture2D = _get_pbr_tex("stone", "roughness")
	if alb != null:
		mat.albedo_texture = alb
	if nrm != null:
		mat.normal_enabled = true
		mat.normal_texture = nrm
		mat.normal_scale = 0.75
	if rgh != null:
		mat.roughness_texture = rgh
	mat.uv1_scale = Vector3(0.32, 0.32, 0.32)
	mat.uv1_triplanar = true
	mat.uv1_world_triplanar = true
	return mat


func _build_cobblestone_roads() -> void:
	var road_mat: StandardMaterial3D = _make_cobble_material(Color("#DDD6C8"))
	var plaza_mat: StandardMaterial3D = _make_cobble_material(Color("#EFE8D8"))
	var curb_mat := StandardMaterial3D.new()
	curb_mat.albedo_color = Color("#F5EFE6")
	curb_mat.roughness = 0.55

	# Ring road mesh (radius 54m, width 9.2m)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var segs: int = 96
	var r_in: float = RING_RADIUS - RING_HALF_WIDTH
	var r_out: float = RING_RADIUS + RING_HALF_WIDTH
	for i in range(segs):
		var a0: float = TAU * float(i) / float(segs)
		var a1: float = TAU * float(i + 1) / float(segs)
		var p_in0 := Vector3(cos(a0) * r_in, 0.04, sin(a0) * r_in)
		var p_out0 := Vector3(cos(a0) * r_out, 0.04, sin(a0) * r_out)
		var p_in1 := Vector3(cos(a1) * r_in, 0.04, sin(a1) * r_in)
		var p_out1 := Vector3(cos(a1) * r_out, 0.04, sin(a1) * r_out)
		st.set_uv(Vector2(float(i), 0.0)); st.add_vertex(p_in0)
		st.set_uv(Vector2(float(i + 1), 0.0)); st.add_vertex(p_in1)
		st.set_uv(Vector2(float(i + 1), 1.0)); st.add_vertex(p_out1)
		st.set_uv(Vector2(float(i), 0.0)); st.add_vertex(p_in0)
		st.set_uv(Vector2(float(i + 1), 1.0)); st.add_vertex(p_out1)
		st.set_uv(Vector2(float(i), 1.0)); st.add_vertex(p_out0)
	st.generate_normals()
	var ring_mi := MeshInstance3D.new()
	ring_mi.name = "CobbleRingRoad"
	ring_mi.mesh = st.commit()
	ring_mi.material_override = road_mat
	ring_mi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	_world_root.add_child(ring_mi)

	# Central Fountain Plaza disc & Morph Pad Plaza disc
	var plaza_m := CylinderMesh.new()
	plaza_m.top_radius = 15.5
	plaza_m.bottom_radius = 16.0
	plaza_m.height = 0.08
	plaza_m.radial_segments = 48
	var plaza_mi := MeshInstance3D.new()
	plaza_mi.mesh = plaza_m
	plaza_mi.material_override = plaza_mat
	plaza_mi.position = Vector3(0.0, 0.02, 0.0)
	_world_root.add_child(plaza_mi)

	# Crosspaths: N-S (-74..68) & E-W (-64..64)
	_add_path_strip(Vector3(0.0, 0.0, -75.0), Vector3(0.0, 0.0, 68.0), 6.2, road_mat)
	_add_path_strip(Vector3(-64.0, 0.0, 0.0), Vector3(64.0, 0.0, 0.0), 6.2, road_mat)

	# Cobblestone spurs out to each of the 8 NPC landmarks
	for spec in NPC_SPECS:
		var np: Vector3 = spec["pos"] as Vector3
		var dir: Vector3 = Vector3(np.x, 0.0, np.z).normalized()
		var ring_edge: Vector3 = dir * RING_RADIUS
		_add_path_strip(ring_edge, np, 4.4, road_mat)
		# Cozy round stone pad under each NPC
		var pad_m := CylinderMesh.new()
		pad_m.top_radius = 4.6
		pad_m.bottom_radius = 4.9
		pad_m.height = 0.08
		var pad_mi := MeshInstance3D.new()
		pad_mi.mesh = pad_m
		pad_mi.material_override = plaza_mat
		pad_mi.position = Vector3(np.x, 0.03, np.z)
		_world_root.add_child(pad_mi)


func _add_path_strip(a: Vector3, b: Vector3, width: float, mat: Material) -> void:
	var delta := Vector3(b.x - a.x, 0.0, b.z - a.z)
	var length: float = delta.length()
	if length < 0.5:
		return
	var mid := Vector3((a.x + b.x) * 0.5, 0.035, (a.z + b.z) * 0.5)
	var bm := BoxMesh.new()
	bm.size = Vector3(width, 0.06, length)
	var mi := MeshInstance3D.new()
	mi.mesh = bm
	mi.material_override = mat
	mi.position = mid
	mi.rotation.y = atan2(delta.x, delta.z)
	mi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	_world_root.add_child(mi)


func _build_stunt_ramps() -> void:
	var deck_mat := StandardMaterial3D.new()
	deck_mat.albedo_color = Color("#FF9800")
	deck_mat.roughness = 0.35
	deck_mat.clearcoat_enabled = true
	deck_mat.clearcoat = 0.7

	var side_mat := StandardMaterial3D.new()
	side_mat.albedo_color = Color("#8D6E63")
	side_mat.roughness = 0.75
	var wood_alb: Texture2D = _get_pbr_tex("wood", "albedo")
	if wood_alb != null:
		side_mat.albedo_texture = wood_alb

	var glow_mat := StandardMaterial3D.new()
	glow_mat.albedo_color = Color("#FACC15")
	glow_mat.emission_enabled = true
	glow_mat.emission = Color("#FACC15")
	glow_mat.emission_energy_multiplier = 2.0

	for rcfg in ramps:
		var center: Vector3 = rcfg["center"] as Vector3
		var hw: float = float(rcfg["half_w"])
		var hl: float = float(rcfg["half_len"])
		var rh: float = float(rcfg["height"])
		var yaw: float = float(rcfg["yaw"])

		var ramp_node := Node3D.new()
		ramp_node.position = center
		ramp_node.rotation.y = yaw
		_world_root.add_child(ramp_node)

		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		var segs: int = 10
		for i in range(segs):
			var u0: float = float(i) / float(segs)
			var u1: float = float(i + 1) / float(segs)
			var z0: float = lerpf(-hl, hl, u0)
			var z1: float = lerpf(-hl, hl, u1)
			var y0: float = u0 * u0 * rh
			var y1: float = u1 * u1 * rh

			# Top deck
			st.add_vertex(Vector3(-hw, y0, z0))
			st.add_vertex(Vector3(hw, y0, z0))
			st.add_vertex(Vector3(hw, y1, z1))
			st.add_vertex(Vector3(-hw, y0, z0))
			st.add_vertex(Vector3(hw, y1, z1))
			st.add_vertex(Vector3(-hw, y1, z1))

			# Left & right side walls
			st.add_vertex(Vector3(-hw, 0.0, z0))
			st.add_vertex(Vector3(-hw, y0, z0))
			st.add_vertex(Vector3(-hw, y1, z1))
			st.add_vertex(Vector3(-hw, 0.0, z0))
			st.add_vertex(Vector3(-hw, y1, z1))
			st.add_vertex(Vector3(-hw, 0.0, z1))

			st.add_vertex(Vector3(hw, 0.0, z0))
			st.add_vertex(Vector3(hw, y1, z1))
			st.add_vertex(Vector3(hw, y0, z0))
			st.add_vertex(Vector3(hw, 0.0, z0))
			st.add_vertex(Vector3(hw, 0.0, z1))
			st.add_vertex(Vector3(hw, y1, z1))

		# Back vertical panel
		st.add_vertex(Vector3(-hw, 0.0, hl))
		st.add_vertex(Vector3(-hw, rh, hl))
		st.add_vertex(Vector3(hw, rh, hl))
		st.add_vertex(Vector3(-hw, 0.0, hl))
		st.add_vertex(Vector3(hw, rh, hl))
		st.add_vertex(Vector3(hw, 0.0, hl))

		st.generate_normals()
		var mi := MeshInstance3D.new()
		mi.mesh = st.commit()
		mi.material_override = deck_mat
		ramp_node.add_child(mi)

		# Glowing chevron boost stripes & lip bar
		for ci in range(3):
			var u_c: float = 0.30 + float(ci) * 0.25
			var z_c: float = lerpf(-hl, hl, u_c)
			var y_c: float = u_c * u_c * rh + 0.04
			var bar := MeshInstance3D.new()
			var bm := BoxMesh.new()
			bm.size = Vector3(hw * 1.45, 0.08, 0.45)
			bar.mesh = bm
			bar.material_override = glow_mat
			bar.position = Vector3(0.0, y_c, z_c)
			bar.rotation.x = -atan2(2.0 * u_c * rh, hl * 2.0)
			ramp_node.add_child(bar)


# ---------------------------------------------------------------------------
# Scenic Landmarks & Props
# ---------------------------------------------------------------------------

func _build_golden_fountain() -> void:
	var f_root := Node3D.new()
	f_root.name = "GoldenFountain"
	f_root.position = FOUNTAIN_POS
	_world_root.add_child(f_root)

	var stone_mat: StandardMaterial3D = _make_cobble_material(Color("#F1F5F9"))
	var gold_mat := StandardMaterial3D.new()
	gold_mat.albedo_color = Color("#FACC15")
	gold_mat.metallic = 0.85
	gold_mat.roughness = 0.18
	gold_mat.emission_enabled = true
	gold_mat.emission = Color("#F59E0B")
	gold_mat.emission_energy_multiplier = 0.45

	var pool_mat := StandardMaterial3D.new()
	pool_mat.albedo_color = Color("#38BDF8")
	pool_mat.roughness = 0.08
	pool_mat.metallic = 0.12
	pool_mat.emission_enabled = true
	pool_mat.emission = Color("#0284C7")
	pool_mat.emission_energy_multiplier = 0.55

	# Outer rim
	var rim := MeshInstance3D.new()
	var rm := TorusMesh.new()
	rm.inner_radius = 4.0
	rm.outer_radius = 5.1
	rim.mesh = rm
	rim.material_override = stone_mat
	rim.position.y = 0.42
	f_root.add_child(rim)

	# Water pool disc
	var pool := MeshInstance3D.new()
	var pm := CylinderMesh.new()
	pm.top_radius = 4.3
	pm.bottom_radius = 4.3
	pm.height = 0.55
	pool.mesh = pm
	pool.material_override = pool_mat
	pool.position.y = 0.30
	f_root.add_child(pool)

	# Tiered golden central column
	var col_m := CylinderMesh.new()
	col_m.top_radius = 0.75
	col_m.bottom_radius = 1.25
	col_m.height = 2.6
	var col := MeshInstance3D.new()
	col.mesh = col_m
	col.material_override = gold_mat
	col.position.y = 1.4
	f_root.add_child(col)

	var bowl := MeshInstance3D.new()
	var bm := CylinderMesh.new()
	bm.top_radius = 2.1
	bm.bottom_radius = 0.9
	bm.height = 0.55
	bowl.mesh = bm
	bowl.material_override = stone_mat
	bowl.position.y = 2.55
	f_root.add_child(bowl)

	# Swirling Crystal Ring & Floating Prism
	_fountain_crystal = Node3D.new()
	_fountain_crystal.position = Vector3(0.0, 4.35, 0.0)
	f_root.add_child(_fountain_crystal)

	var crystal_mat := StandardMaterial3D.new()
	crystal_mat.albedo_color = Color("#FEF08A")
	crystal_mat.emission_enabled = true
	crystal_mat.emission = Color("#FACC15")
	crystal_mat.emission_energy_multiplier = 2.4
	crystal_mat.roughness = 0.08
	crystal_mat.metallic = 0.3

	var ring := MeshInstance3D.new()
	var ring_m := TorusMesh.new()
	ring_m.inner_radius = 1.15
	ring_m.outer_radius = 1.38
	ring.mesh = ring_m
	ring.material_override = crystal_mat
	ring.rotation.x = 0.55
	_fountain_crystal.add_child(ring)

	var gem := MeshInstance3D.new()
	var gm := BoxMesh.new()
	gm.size = Vector3(0.95, 0.95, 0.95)
	gem.mesh = gm
	gem.material_override = crystal_mat
	gem.rotation = Vector3(0.7, 0.6, 0.7)
	_fountain_crystal.add_child(gem)


func _build_morph_pad() -> void:
	var m_root := Node3D.new()
	m_root.name = "MagicMorphPad"
	m_root.position = MORPH_PAD_POS
	_world_root.add_child(m_root)

	var base_mat := StandardMaterial3D.new()
	base_mat.albedo_color = Color("#1E293B")
	base_mat.roughness = 0.28
	base_mat.metallic = 0.45

	var dais := MeshInstance3D.new()
	var dm := CylinderMesh.new()
	dm.top_radius = 4.4
	dm.bottom_radius = 4.8
	dm.height = 0.24
	dais.mesh = dm
	dais.material_override = base_mat
	dais.position.y = 0.12
	m_root.add_child(dais)

	for i in range(RAINBOW_COLORS.size()):
		var col: Color = RAINBOW_COLORS[i]
		var r_mat := StandardMaterial3D.new()
		r_mat.albedo_color = col
		r_mat.emission_enabled = true
		r_mat.emission = col
		r_mat.emission_energy_multiplier = 1.8
		r_mat.roughness = 0.18

		var ring_m := TorusMesh.new()
		var rad: float = 1.0 + float(i) * 0.48
		ring_m.inner_radius = rad
		ring_m.outer_radius = rad + 0.16
		var ring_mi := MeshInstance3D.new()
		ring_mi.mesh = ring_m
		ring_mi.material_override = r_mat
		ring_mi.position.y = 0.26
		m_root.add_child(ring_mi)
		_morph_rings.append(ring_mi)

	_morph_star = Node3D.new()
	_morph_star.position = Vector3(0.0, 2.3, 0.0)
	m_root.add_child(_morph_star)

	var star_mat := StandardMaterial3D.new()
	star_mat.albedo_color = Color("#FACC15")
	star_mat.emission_enabled = true
	star_mat.emission = Color("#F59E0B")
	star_mat.emission_energy_multiplier = 2.0
	for k in range(5):
		var arm := MeshInstance3D.new()
		var am := BoxMesh.new()
		am.size = Vector3(0.32, 0.92, 0.16)
		arm.mesh = am
		arm.material_override = star_mat
		var a: float = float(k) * TAU / 5.0
		arm.rotation.z = a
		arm.position = Vector3(-sin(a) * 0.36, cos(a) * 0.36, 0.0)
		_morph_star.add_child(arm)

	var lbl := Label3D.new()
	lbl.text = "MORPH PAD (1–20)"
	lbl.font_size = 56
	lbl.outline_size = 12
	lbl.outline_modulate = Color("#0F172A")
	lbl.modulate = Color("#FFFFFF")
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.pixel_size = 0.008
	lbl.position = Vector3(0.0, 3.65, 0.0)
	m_root.add_child(lbl)


func _build_landmarks() -> void:
	# 1. Rainbow Overlook Arch near Seven (-52, -62)
	var arch_pos := Vector3(-52.0, 0.0, -68.5)
	var arch_root := Node3D.new()
	arch_root.name = "RainbowOverlookArch"
	arch_root.position = arch_pos
	arch_root.rotation.y = 0.65
	_world_root.add_child(arch_root)

	var cloud_mat := StandardMaterial3D.new()
	cloud_mat.albedo_color = Color("#FFFFFF")
	cloud_mat.roughness = 0.6
	for side in [-1.0, 1.0]:
		for s_i in range(3):
			var puff := MeshInstance3D.new()
			var sm := SphereMesh.new()
			sm.radius = 1.65 - float(s_i) * 0.24
			sm.height = sm.radius * 1.4
			puff.mesh = sm
			puff.material_override = cloud_mat
			puff.position = Vector3(side * 5.8 + float(s_i - 1) * 0.9, 1.1, float(s_i % 2) * 0.6)
			arch_root.add_child(puff)

	for b_idx in range(RAINBOW_COLORS.size()):
		var col: Color = RAINBOW_COLORS[b_idx]
		var b_mat := StandardMaterial3D.new()
		b_mat.albedo_color = col
		b_mat.emission_enabled = true
		b_mat.emission = col
		b_mat.emission_energy_multiplier = 0.65
		var rad: float = 6.8 - float(b_idx) * 0.42
		var seg_cnt: int = 16
		for s in range(seg_cnt):
			var a: float = lerpf(0.08, PI - 0.08, float(s) / float(seg_cnt - 1))
			var cube := MeshInstance3D.new()
			var bm := BoxMesh.new()
			bm.size = Vector3(0.95, 0.48, 0.95)
			cube.mesh = bm
			cube.material_override = b_mat
			cube.position = Vector3(cos(a) * rad, sin(a) * rad + 0.8, 0.0)
			cube.rotation.z = a - PI * 0.5
			arch_root.add_child(cube)

	# 2. Dice Plaza Die Sculpture near Six (66, -24)
	var dice_root := Node3D.new()
	dice_root.name = "DicePlazaSculpture"
	dice_root.position = Vector3(72.0, 0.0, -28.0)
	_world_root.add_child(dice_root)

	var plinth := MeshInstance3D.new()
	var pl_m := CylinderMesh.new()
	pl_m.top_radius = 2.6
	pl_m.bottom_radius = 3.0
	pl_m.height = 0.9
	plinth.mesh = pl_m
	plinth.material_override = _make_cobble_material(Color("#E2E8F0"))
	plinth.position.y = 0.45
	dice_root.add_child(plinth)

	var die_mat := StandardMaterial3D.new()
	die_mat.albedo_color = Color("#7E57C2")
	die_mat.clearcoat_enabled = true
	die_mat.clearcoat = 0.85
	die_mat.roughness = 0.18
	var die := MeshInstance3D.new()
	var dm := BoxMesh.new()
	dm.size = Vector3(2.8, 2.8, 2.8)
	die.mesh = dm
	die.material_override = die_mat
	die.position.y = 2.45
	die.rotation = Vector3(0.28, 0.62, 0.22)
	dice_root.add_child(die)

	var pip_mat := StandardMaterial3D.new()
	pip_mat.albedo_color = Color("#FFFFFF")
	pip_mat.emission_enabled = true
	pip_mat.emission = Color("#FFFFFF")
	pip_mat.emission_energy_multiplier = 0.5
	for px in [-0.65, 0.65]:
		for py in [-0.75, 0.0, 0.75]:
			var pip := MeshInstance3D.new()
			var pm := SphereMesh.new()
			pm.radius = 0.22
			pm.height = 0.44
			pip.mesh = pm
			pip.material_override = pip_mat
			pip.position = Vector3(px, py, 1.38)
			die.add_child(pip)

	# 3. Starlight Stage near Five (-64, -10)
	var stage_root := Node3D.new()
	stage_root.name = "StarlightStage"
	stage_root.position = Vector3(-70.0, 0.0, -10.0)
	stage_root.rotation.y = PI * 0.5
	_world_root.add_child(stage_root)

	var stage_mat := StandardMaterial3D.new()
	stage_mat.albedo_color = Color("#1E3A8A")
	stage_mat.roughness = 0.28
	stage_mat.clearcoat_enabled = true
	stage_mat.clearcoat = 0.8
	var deck := MeshInstance3D.new()
	var dkm := CylinderMesh.new()
	dkm.top_radius = 5.4
	dkm.bottom_radius = 5.8
	dkm.height = 0.6
	deck.mesh = dkm
	deck.material_override = stage_mat
	deck.position.y = 0.3
	stage_root.add_child(deck)

	var neon_mat := StandardMaterial3D.new()
	neon_mat.albedo_color = Color("#38BDF8")
	neon_mat.emission_enabled = true
	neon_mat.emission = Color("#29B6F6")
	neon_mat.emission_energy_multiplier = 2.0
	for sx in [-4.4, 4.4]:
		var pillar := MeshInstance3D.new()
		var pm := CylinderMesh.new()
		pm.top_radius = 0.26
		pm.bottom_radius = 0.34
		pm.height = 5.6
		pillar.mesh = pm
		pillar.material_override = stage_mat
		pillar.position = Vector3(sx, 2.9, -3.0)
		stage_root.add_child(pillar)

		var orb := MeshInstance3D.new()
		var om := SphereMesh.new()
		om.radius = 0.55
		om.height = 1.1
		orb.mesh = om
		orb.material_override = neon_mat
		orb.position = Vector3(sx, 5.9, -3.0)
		stage_root.add_child(orb)

	var beam := MeshInstance3D.new()
	var bmm := BoxMesh.new()
	bmm.size = Vector3(9.4, 0.5, 0.5)
	beam.mesh = bmm
	beam.material_override = neon_mat
	beam.position = Vector3(0.0, 5.7, -3.0)
	stage_root.add_child(beam)

	# 4. Rocket Launchpad near Ten (46, -68)
	var rkt_root := Node3D.new()
	rkt_root.name = "RocketLaunchpad"
	rkt_root.position = Vector3(53.0, 0.0, -73.0)
	_world_root.add_child(rkt_root)

	var pad_m := CylinderMesh.new()
	pad_m.top_radius = 4.2
	pad_m.bottom_radius = 4.6
	pad_m.height = 0.38
	pad_m.radial_segments = 8
	var pad_mi := MeshInstance3D.new()
	pad_mi.mesh = pad_m
	pad_mi.material_override = _make_cobble_material(Color("#475569"))
	pad_mi.position.y = 0.19
	rkt_root.add_child(pad_mi)

	var white_mat := StandardMaterial3D.new()
	white_mat.albedo_color = Color("#FFFFFF")
	white_mat.clearcoat_enabled = true
	white_mat.clearcoat = 0.8
	var red_mat := StandardMaterial3D.new()
	red_mat.albedo_color = Color("#E53935")
	red_mat.clearcoat_enabled = true
	red_mat.clearcoat = 0.85

	var body := MeshInstance3D.new()
	var rbm := CylinderMesh.new()
	rbm.top_radius = 1.05
	rbm.bottom_radius = 1.25
	rbm.height = 4.8
	body.mesh = rbm
	body.material_override = white_mat
	body.position.y = 2.8
	rkt_root.add_child(body)

	var nose := MeshInstance3D.new()
	var nm := CylinderMesh.new()
	nm.top_radius = 0.05
	nm.bottom_radius = 1.12
	nm.height = 2.0
	nose.mesh = nm
	nose.material_override = red_mat
	nose.position.y = 6.2
	rkt_root.add_child(nose)

	for fi in range(3):
		var fang: float = float(fi) * TAU / 3.0
		var fin := MeshInstance3D.new()
		var fm := BoxMesh.new()
		fm.size = Vector3(0.24, 1.8, 1.3)
		fin.mesh = fm
		fin.material_override = red_mat
		fin.position = Vector3(sin(fang) * 1.25, 1.3, cos(fang) * 1.25)
		fin.rotation.y = fang
		rkt_root.add_child(fin)


func _build_trees() -> void:
	var trunk_mat := StandardMaterial3D.new()
	trunk_mat.albedo_color = Color("#8D6E63")
	trunk_mat.roughness = 0.82
	var w_alb: Texture2D = _get_pbr_tex("wood", "albedo")
	if w_alb != null:
		trunk_mat.albedo_texture = w_alb

	var leaf_greens: Array[Color] = [Color("#43A047"), Color("#2E7D32"), Color("#66BB6A"), Color("#26A69A")]
	var leaf_mats: Array[StandardMaterial3D] = []
	for gc in leaf_greens:
		var lm := StandardMaterial3D.new()
		lm.albedo_color = gc
		lm.roughness = 0.62
		leaf_mats.append(lm)

	var trunk_mesh := CylinderMesh.new()
	trunk_mesh.top_radius = 0.30
	trunk_mesh.bottom_radius = 0.44
	trunk_mesh.height = 2.4

	var canopy_mesh := SphereMesh.new()
	canopy_mesh.radius = 1.75
	canopy_mesh.height = 3.1

	var placed: int = 0
	for idx in range(72):
		if placed >= 38:
			break
		var ang: float = float(idx) * 2.39996
		var rad: float = 21.0 + fmod(float(idx) * 17.3, 62.0)
		var tx: float = cos(ang) * rad
		var tz: float = sin(ang) * rad
		if not _is_spot_clear_for_prop(tx, tz, 7.5):
			continue
		var ty: float = sample_ground_height(tx, tz)
		if ty < -0.1:
			continue

		var tree := Node3D.new()
		tree.position = Vector3(tx, ty, tz)
		var sc: float = 0.88 + fmod(float(idx) * 0.37, 0.45)
		tree.scale = Vector3.ONE * sc
		_world_root.add_child(tree)

		var tr := MeshInstance3D.new()
		tr.mesh = trunk_mesh
		tr.material_override = trunk_mat
		tr.position.y = 1.2
		tree.add_child(tr)

		var lm: StandardMaterial3D = leaf_mats[placed % leaf_mats.size()]
		var c1 := MeshInstance3D.new()
		c1.mesh = canopy_mesh
		c1.material_override = lm
		c1.position.y = 3.25
		tree.add_child(c1)

		var c2 := MeshInstance3D.new()
		c2.mesh = canopy_mesh
		c2.material_override = lm
		c2.scale = Vector3(0.74, 0.78, 0.74)
		c2.position = Vector3(0.65, 4.1, -0.35)
		tree.add_child(c2)

		placed += 1


func _is_spot_clear_for_prop(x: float, z: float, min_pad: float) -> bool:
	var r: float = sqrt(x * x + z * z)
	if r < 18.0 or r > 84.0:
		return false
	if absf(r - RING_RADIUS) < RING_HALF_WIDTH + 3.2:
		return false
	if absf(x) < 6.5 and z > -78.0 and z < 70.0:
		return false
	if absf(z) < 6.5 and absf(x) < 66.0:
		return false
	for spec in NPC_SPECS:
		var p: Vector3 = spec["pos"] as Vector3
		if Vector2(x - p.x, z - p.z).length() < min_pad + 3.5:
			return false
	for cspec in CHEST_SPECS:
		var cp: Vector3 = cspec["pos"] as Vector3
		if Vector2(x - cp.x, z - cp.z).length() < min_pad:
			return false
	return true


# ---------------------------------------------------------------------------
# NPCs, Chests, Blobs & Wandering Ones
# ---------------------------------------------------------------------------

func _build_npcs() -> void:
	var prism_top := CylinderMesh.new()
	prism_top.top_radius = 0.02
	prism_top.bottom_radius = 0.42
	prism_top.height = 0.58
	prism_top.radial_segments = 4

	for spec in NPC_SPECS:
		var nid: String = str(spec["id"])
		var num_id: int = int(spec["num"])
		var pos: Vector3 = spec["pos"] as Vector3
		var gy: float = sample_ground_height(pos.x, pos.z)
		var world_p := Vector3(pos.x, gy, pos.z)

		var root := Node3D.new()
		root.name = "NPC_%s" % nid
		root.position = world_p
		var toward_center := Vector3(-pos.x, 0.0, -pos.z)
		var base_yaw: float = atan2(toward_center.x, toward_center.z) if toward_center.length() > 0.1 else 0.0
		root.rotation.y = base_yaw
		_world_root.add_child(root)

		var nb := NumberblockBuilder.new(num_id, 0.44 if num_id < 10 else 0.34)
		nb.name = "Builder"
		root.add_child(nb)

		var beacon := Node3D.new()
		beacon.name = "QuestBeacon"
		beacon.position = Vector3(0.0, nb.total_height + 1.05, 0.0)
		root.add_child(beacon)

		var top_cone := MeshInstance3D.new()
		top_cone.mesh = prism_top
		top_cone.material_override = _beacon_gold_mat
		top_cone.position.y = 0.29
		beacon.add_child(top_cone)

		var bot_cone := MeshInstance3D.new()
		bot_cone.mesh = prism_top
		bot_cone.material_override = _beacon_gold_mat
		bot_cone.rotation.x = PI
		bot_cone.position.y = -0.29
		beacon.add_child(bot_cone)

		npcs.append({
			"id": nid,
			"num": num_id,
			"name": str(spec["name"]),
			"biome": str(spec["biome"]),
			"color": Color(str(spec["color"])),
			"pos": world_p,
			"base_yaw": base_yaw,
			"root": root,
			"builder": nb,
			"beacon": beacon,
			"beacon_parts": [top_cone, bot_cone],
			"is_emerald": false,
		})


func _build_chests() -> void:
	var wood_mat := StandardMaterial3D.new()
	wood_mat.albedo_color = Color("#9A5B25")
	wood_mat.roughness = 0.55
	var w_alb: Texture2D = _get_pbr_tex("wood", "albedo")
	if w_alb != null:
		wood_mat.albedo_texture = w_alb

	var trim_mat := StandardMaterial3D.new()
	trim_mat.albedo_color = Color("#FACC15")
	trim_mat.metallic = 0.78
	trim_mat.roughness = 0.22

	var halo_m := TorusMesh.new()
	halo_m.inner_radius = 1.15
	halo_m.outer_radius = 1.52

	for i in range(CHEST_SPECS.size()):
		var cspec: Dictionary = CHEST_SPECS[i]
		var cid: String = str(cspec["id"])
		var pos: Vector3 = cspec["pos"] as Vector3
		var gy: float = sample_ground_height(pos.x, pos.z)
		var world_p := Vector3(pos.x, gy, pos.z)

		var root := Node3D.new()
		root.name = "Chest_%s" % cid
		root.position = world_p
		root.rotation.y = atan2(-pos.x, -pos.z)
		_world_root.add_child(root)

		var base_box := MeshInstance3D.new()
		var bbm := BoxMesh.new()
		bbm.size = Vector3(1.65, 0.85, 1.15)
		base_box.mesh = bbm
		base_box.material_override = wood_mat
		base_box.position.y = 0.425
		root.add_child(base_box)

		var lock := MeshInstance3D.new()
		var lm := BoxMesh.new()
		lm.size = Vector3(0.32, 0.38, 0.14)
		lock.mesh = lm
		lock.material_override = trim_mat
		lock.position = Vector3(0.0, 0.72, 0.58)
		root.add_child(lock)

		var lid_piv := Node3D.new()
		lid_piv.position = Vector3(0.0, 0.85, -0.56)
		root.add_child(lid_piv)

		var lid_box := MeshInstance3D.new()
		var lbm := BoxMesh.new()
		lbm.size = Vector3(1.70, 0.36, 1.20)
		lid_box.mesh = lbm
		lid_box.material_override = wood_mat
		lid_box.position = Vector3(0.0, 0.18, 0.56)
		lid_piv.add_child(lid_box)

		var lid_band := MeshInstance3D.new()
		var lrm := BoxMesh.new()
		lrm.size = Vector3(1.74, 0.12, 1.24)
		lid_band.mesh = lrm
		lid_band.material_override = trim_mat
		lid_band.position = Vector3(0.0, 0.06, 0.56)
		lid_piv.add_child(lid_band)

		var halo := MeshInstance3D.new()
		halo.mesh = halo_m
		halo.material_override = _chest_gold_halo_mat
		halo.position.y = 0.08
		root.add_child(halo)

		chests.append({
			"id": cid,
			"title": str(cspec["title"]),
			"pos": world_p,
			"root": root,
			"lid_pivot": lid_piv,
			"halo": halo,
			"opened_anim": 0.0,
		})


func _build_golden_blobs() -> void:
	var blob_mesh := SphereMesh.new()
	blob_mesh.radius = 0.44
	blob_mesh.height = 0.78

	var blob_mat := StandardMaterial3D.new()
	blob_mat.albedo_color = Color("#FACC15")
	blob_mat.emission_enabled = true
	blob_mat.emission = Color("#F59E0B")
	blob_mat.emission_energy_multiplier = 1.15
	blob_mat.roughness = 0.14
	blob_mat.clearcoat_enabled = true
	blob_mat.clearcoat = 0.9

	var eye_mat := StandardMaterial3D.new()
	eye_mat.albedo_color = Color("#1E293B")

	var spots: Array[Vector2] = []
	# 12 along ring road (avoiding ramp centers)
	for i in range(12):
		var a: float = TAU * (float(i) + 0.38) / 12.0
		spots.append(Vector2(cos(a) * RING_RADIUS, sin(a) * RING_RADIUS))
	# 6 along crosspaths & plaza outer ring
	spots.append_array([
		Vector2(0.0, 14.0), Vector2(0.0, -14.0), Vector2(14.0, 0.0),
		Vector2(-14.0, 0.0), Vector2(0.0, 44.0), Vector2(0.0, -44.0),
	])
	# 6 scenic meadow & beach spots
	spots.append_array([
		Vector2(-28.0, 26.0), Vector2(28.0, 26.0), Vector2(-28.0, -26.0),
		Vector2(28.0, -26.0), Vector2(40.0, 62.0), Vector2(-62.0, 30.0),
	])

	for i in range(mini(24, spots.size())):
		var pt: Vector2 = spots[i]
		var gy: float = sample_ground_height(pt.x, pt.y)
		var base_p := Vector3(pt.x, gy + 0.65, pt.y)

		var node := Node3D.new()
		node.position = base_p
		_world_root.add_child(node)

		var body := MeshInstance3D.new()
		body.mesh = blob_mesh
		body.material_override = blob_mat
		node.add_child(body)

		for sx in [-0.14, 0.14]:
			var eye := MeshInstance3D.new()
			var em := SphereMesh.new()
			em.radius = 0.075
			em.height = 0.15
			eye.mesh = em
			eye.material_override = eye_mat
			eye.position = Vector3(sx, 0.08, 0.39)
			node.add_child(eye)

		blobs.append({
			"id": i,
			"node": node,
			"base_pos": base_p,
			"collected": false,
			"phase": float(i) * 0.72,
		})


func collect_blob(idx: int) -> void:
	if idx < 0 or idx >= blobs.size():
		return
	var b: Dictionary = blobs[idx]
	b["collected"] = true
	var bn: Node3D = b.get("node") as Node3D
	if is_instance_valid(bn):
		bn.visible = false


func _build_wandering_ones() -> void:
	var anchors: Array[Vector2] = [
		Vector2(-16.0, 22.0),
		Vector2(18.0, 22.0),
		Vector2(-24.0, -14.0),
		Vector2(24.0, -14.0),
		Vector2(-14.0, 54.0),
		Vector2(16.0, 46.0),
	]
	for i in range(anchors.size()):
		var anc: Vector2 = anchors[i]
		var nb := NumberblockBuilder.new(1, 0.42)
		nb.name = "FriendlyOne_%d" % i
		var gy: float = sample_ground_height(anc.x, anc.y)
		nb.position = Vector3(anc.x, gy, anc.y)
		nb.set_anim_state("walk")
		_world_root.add_child(nb)
		buddies.append({
			"node": nb,
			"anchor": anc,
			"radius": 4.2 + float(i % 3) * 1.1,
			"speed": 0.45 + float(i % 2) * 0.14,
			"phase": float(i) * 1.05,
		})


# ---------------------------------------------------------------------------
# Per-Frame World Animation Update
# ---------------------------------------------------------------------------

func update_world(
	dt: float,
	elapsed: float,
	player_pos: Vector3,
	befriended: Dictionary,
	opened_chests: Dictionary
) -> void:
	# Fountain crystal
	if is_instance_valid(_fountain_crystal):
		_fountain_crystal.rotation.y = elapsed * 1.35
		_fountain_crystal.position.y = 4.35 + sin(elapsed * 2.2) * 0.25

	# Morph pad rainbow rings & star
	for i in range(_morph_rings.size()):
		var ring: MeshInstance3D = _morph_rings[i]
		if is_instance_valid(ring):
			ring.position.y = 0.26 + sin(elapsed * 3.0 - float(i) * 0.55) * 0.06
	if is_instance_valid(_morph_star):
		_morph_star.rotation.y = elapsed * 1.6
		_morph_star.position.y = 2.35 + sin(elapsed * 2.4) * 0.18

	# 8 NPCs: look-at player when close, friendly wave, beacon spin + color update
	for entry in npcs:
		var nid: String = str(entry["id"])
		var is_befriended: bool = bool(befriended.get(nid, false))
		var root: Node3D = entry["root"] as Node3D
		var nb: NumberblockBuilder = entry["builder"] as NumberblockBuilder
		var beacon: Node3D = entry["beacon"] as Node3D
		var np: Vector3 = entry["pos"] as Vector3
		var dist: float = Vector2(player_pos.x - np.x, player_pos.z - np.z).length()

		if is_instance_valid(root):
			var target_yaw: float = float(entry["base_yaw"])
			if dist < 13.0:
				target_yaw = atan2(player_pos.x - np.x, player_pos.z - np.z)
			root.rotation.y = lerp_angle(root.rotation.y, target_yaw, clampf(dt * 6.0, 0.0, 1.0))

		if is_instance_valid(nb):
			var mode: String = "idle"
			if dist < 11.0:
				mode = "wave"
			elif is_befriended:
				mode = "happy"
			nb.set_anim_state(mode)
			nb.update_anim(dt, 0.45 if mode == "wave" else 0.0, 0.0)

		if is_instance_valid(beacon):
			beacon.rotation.y = elapsed * 2.0
			beacon.position.y = (nb.total_height + 1.05 if is_instance_valid(nb) else 2.2) + sin(elapsed * 2.6) * 0.16
			if bool(entry["is_emerald"]) != is_befriended:
				entry["is_emerald"] = is_befriended
				var mat: StandardMaterial3D = _beacon_emerald_mat if is_befriended else _beacon_gold_mat
				var parts: Array = entry["beacon_parts"] as Array
				for p in parts:
					if is_instance_valid(p):
						(p as MeshInstance3D).material_override = mat

	# 6 Chests: lid hinge animation & glow halo
	for c_entry in chests:
		var cid: String = str(c_entry["id"])
		var is_open: bool = bool(opened_chests.get(cid, false))
		var target_a: float = 1.0 if is_open else 0.0
		var cur_a: float = lerpf(float(c_entry["opened_anim"]), target_a, clampf(dt * 7.0, 0.0, 1.0))
		c_entry["opened_anim"] = cur_a
		var lid_p: Node3D = c_entry["lid_pivot"] as Node3D
		if is_instance_valid(lid_p):
			lid_p.rotation.x = -cur_a * 1.68
		var halo: MeshInstance3D = c_entry["halo"] as MeshInstance3D
		if is_instance_valid(halo):
			halo.material_override = _chest_emerald_halo_mat if is_open else _chest_gold_halo_mat
			var pulse: float = 1.0 if is_open else (1.0 + sin(elapsed * 3.2) * 0.09)
			halo.scale = Vector3(pulse, 1.0, pulse)

	# 24 Spinning Golden Numberblobs
	for b_entry in blobs:
		if bool(b_entry["collected"]):
			continue
		var bn: Node3D = b_entry["node"] as Node3D
		if is_instance_valid(bn):
			var ph: float = float(b_entry["phase"])
			var bp: Vector3 = b_entry["base_pos"] as Vector3
			bn.rotation.y = elapsed * 2.4 + ph
			bn.position.y = bp.y + sin(elapsed * 3.0 + ph) * 0.16

	# 6 Friendly wandering Numberblock 1 buddies
	for f_entry in buddies:
		var fn: NumberblockBuilder = f_entry["node"] as NumberblockBuilder
		if not is_instance_valid(fn):
			continue
		var anc: Vector2 = f_entry["anchor"] as Vector2
		var rad: float = float(f_entry["radius"])
		var spd: float = float(f_entry["speed"])
		var ph: float = float(f_entry["phase"])
		var ang: float = elapsed * spd + ph
		var nx: float = anc.x + cos(ang) * rad
		var nz: float = anc.y + sin(ang) * rad
		var dist_p: float = Vector2(player_pos.x - nx, player_pos.z - nz).length()
		if dist_p < 5.8:
			fn.set_anim_state("wave")
			fn.rotation.y = lerp_angle(fn.rotation.y, atan2(player_pos.x - nx, player_pos.z - nz), clampf(dt * 8.0, 0.0, 1.0))
			fn.update_anim(dt, 0.25, 0.0)
		else:
			fn.set_anim_state("walk")
			fn.position = Vector3(nx, sample_ground_height(nx, nz), nz)
			var vx: float = -sin(ang) * rad * spd
			var vz: float = cos(ang) * rad * spd
			fn.rotation.y = lerp_angle(fn.rotation.y, atan2(vx, vz), clampf(dt * 8.0, 0.0, 1.0))
			fn.update_anim(dt, 0.65, 0.0)


func get_minimap_snapshot(befriended: Dictionary, opened_chests: Dictionary) -> Dictionary:
	var npc_markers: Array[Dictionary] = []
	for e in npcs:
		var nid: String = str(e["id"])
		var p: Vector3 = e["pos"] as Vector3
		npc_markers.append({
			"id": nid,
			"num": int(e["num"]),
			"pos": Vector2(p.x, p.z),
			"color": e["color"] as Color,
			"done": bool(befriended.get(nid, false)),
		})
	var chest_markers: Array[Dictionary] = []
	for c in chests:
		var cid: String = str(c["id"])
		var cp: Vector3 = c["pos"] as Vector3
		chest_markers.append({
			"id": cid,
			"pos": Vector2(cp.x, cp.z),
			"done": bool(opened_chests.get(cid, false)),
		})
	return {
		"npcs": npc_markers,
		"chests": chest_markers,
		"fountain": Vector2(FOUNTAIN_POS.x, FOUNTAIN_POS.z),
		"morph_pad": Vector2(MORPH_PAD_POS.x, MORPH_PAD_POS.z),
	}


# ---------------------------------------------------------------------------
# Full 3-Tier Curriculum & RPG Math Generator (Ages 2-4, 4-6, 6-8)
# ---------------------------------------------------------------------------

func _make_puzzle(
	p_id: String,
	title: String,
	npc_id: String,
	spk_num: int,
	spk_name: String,
	greeting: String,
	prompt: String,
	hint: String,
	celebration: String,
	xp: int,
	stars: int,
	morph_r: int,
	vis_kind: String,
	l_num: int,
	r_num: int,
	t_num: int,
	tot_num: int,
	rows_v: int,
	cols_v: int,
	choices_arr: Array[int],
	correct: int,
	edu_lvl: String,
	skill_tag: String,
	pattern_seq: Array[int] = []
) -> Dictionary:
	return {
		"id": p_id,
		"title": title,
		"npc_id": npc_id,
		"speaker_number": spk_num,
		"speaker_name": spk_name,
		"greeting": greeting,
		"prompt": prompt,
		"hint": hint,
		"celebration": celebration,
		"xp_reward": xp,
		"star_reward": stars,
		"morph_reward": morph_r,
		"visual_kind": vis_kind,
		"left_num": l_num,
		"right_num": r_num,
		"target_num": t_num,
		"total_num": tot_num,
		"rows": rows_v,
		"cols": cols_v,
		"choices": choices_arr,
		"correct_choice": correct,
		"education_level": edu_lvl,
		"skill_tag": skill_tag,
		"pattern_seq": pattern_seq,
	}


func get_npc_puzzle(npc_id: String, edu_level: String) -> Dictionary:
	var lvl: String = edu_level if edu_level in ["explorer-2-4", "builder-4-6", "master-6-8"] else "builder-4-6"
	match npc_id:
		"npc-one":
			if lvl == "explorer-2-4":
				return _make_puzzle("one-2-4", "One's Welcome Count", "npc-one", 1, "One",
					"Hello friend! I'm One! Look at my bright red block!",
					"How many red blocks am I made of?",
					"Count my shiny red block — just one!",
					"Yes! Only One! Welcome to Numberland Island!",
					40, 3, 1, "count-blocks", 1, 0, 1, 1, 1, 1, [1, 2, 3, 4], 1, lvl, "Counting to 1")
			elif lvl == "master-6-8":
				return _make_puzzle("one-6-8", "One's Place-Value Check", "npc-one", 1, "One",
					"Welcome, explorer! Let's build bigger teen numbers!",
					"One bundle of 10 plus 4 ones equals what number?",
					"Put 10 and 4 together: 10 + 4!",
					"Brilliant! 10 + 4 = 14! You're a place-value pro!",
					60, 5, 14, "place-value", 10, 4, 14, 14, 1, 1, [12, 14, 15, 16], 14, lvl, "Place Value (10 + Ones)")
			return _make_puzzle("one-4-6", "One's Bond to Five", "npc-one", 1, "One",
				"Hi there! I'm One, and I want to high-five with Five!",
				"1 + ? = 5! How many blocks join me to make 5?",
				"Count up from 1 to 5: 2, 3, 4, 5 — that's 4 more!",
				"Hooray! 1 + 4 = 5! High five!",
				50, 4, 5, "number-bond", 1, 4, 4, 5, 1, 1, [2, 3, 4, 5], 4, lvl, "Number Bond to 5")

		"npc-three":
			if lvl == "explorer-2-4":
				return _make_puzzle("three-2-4", "Three's Juggling Count", "npc-three", 3, "Three",
					"Look at me! One, two, three — everybody look at me!",
					"What number comes next: 1, 2, ... ?",
					"Count in order: one, two, ...!",
					"Ta-da! 1, 2, 3! You're a super counter!",
					40, 3, 3, "sequence", 1, 2, 3, 3, 1, 1, [2, 3, 4, 5], 3, lvl, "Number Sequence 1–3", [1, 2, -1])
			elif lvl == "master-6-8":
				return _make_puzzle("three-6-8", "Three's Juggling Array", "npc-three", 3, "Three",
					"Watch me juggle rows of blocks like a Super Rectangle!",
					"What is 3 rows × 5 columns?",
					"Count 3 groups of 5: 5, 10, 15!",
					"Magnificent! 3 × 5 = 15! Step Squad style!",
					65, 5, 15, "array-grid", 3, 5, 15, 15, 3, 5, [12, 15, 16, 18], 15, lvl, "Multiplication Array")
			return _make_puzzle("three-4-6", "Three's Skip-Count Show", "npc-three", 3, "Three",
				"Welcome to my overlook! Let's count in threes!",
				"What finishes this pattern: 3, 6, ... ?",
				"Add 3 to 6: 6 + 3 = ?",
				"Bravo! 3, 6, 9! Nine feels fine!",
				50, 4, 9, "sequence", 3, 6, 9, 9, 1, 1, [7, 8, 9, 10], 9, lvl, "Skip Counting by 3s", [3, 6, -1])

		"npc-four":
			if lvl == "explorer-2-4":
				return _make_puzzle("four-2-4", "Four's Square Garden", "npc-four", 4, "Four",
					"Hi! I'm Four! I love everything square and sturdy!",
					"Count my green blocks! How many are there?",
					"Count 1, 2 on the bottom and 3, 4 on top!",
					"Square-tastic! 4 green blocks!",
					40, 3, 4, "count-blocks", 4, 0, 4, 4, 2, 2, [2, 3, 4, 5], 4, lvl, "Counting to 4")
			elif lvl == "master-6-8":
				return _make_puzzle("four-6-8", "Four's Big Square Array", "npc-four", 4, "Four",
					"Squares are the best! What happens when 4 rows meet 4 columns?",
					"How many blocks are in a 4 × 4 square array?",
					"4 groups of 4: 4, 8, 12, ...!",
					"Four by four is Sixteen — Big Square power!",
					65, 5, 16, "array-grid", 4, 4, 16, 16, 4, 4, [12, 14, 16, 20], 16, lvl, "Square Multiplication")
			return _make_puzzle("four-4-6", "Four's Bond to Ten", "npc-four", 4, "Four",
				"Four-wheel drive! Let's power up all the way to 10!",
				"4 + ? = 10! How many more blocks make 10?",
				"Start at 4 and count up to 10 — or check 10 − 4!",
				"Awesome! 4 + 6 = 10! Full square power!",
				55, 4, 10, "number-bond", 4, 6, 6, 10, 1, 1, [4, 5, 6, 7], 6, lvl, "Number Bond to 10")

		"npc-five":
			if lvl == "explorer-2-4":
				return _make_puzzle("five-2-4", "Five's High-Five Count", "npc-five", 5, "Five",
					"Woo-hoo! Welcome to Starlight Stage! Give me a high five!",
					"Count my 5 blue star blocks! How many in all?",
					"Count up my tower: 1, 2, 3, 4, 5!",
					"High FIVE! You counted all 5 stars!",
					45, 3, 5, "count-blocks", 5, 0, 5, 5, 5, 1, [3, 4, 5, 6], 5, lvl, "Counting to 5")
			elif lvl == "master-6-8":
				return _make_puzzle("five-6-8", "Five's Concert Array", "npc-five", 5, "Five",
					"Let's light up the Starlight Stage with 5 rows of spotlights!",
					"What is 5 × 4?",
					"Count by 5s four times: 5, 10, 15, ...!",
					"Rockstar math! 5 × 4 = 20! Two tens tango!",
					65, 5, 20, "array-grid", 5, 4, 20, 20, 5, 4, [15, 18, 20, 25], 20, lvl, "Times 5 Array")
			return _make_puzzle("five-4-6", "Five's Ten-Frame Encore", "npc-five", 5, "Five",
				"Half the stage lights are glowing in our 10-frame!",
				"5 lights are ON in the 10-frame. How many empty spots left?",
				"A ten-frame has 5 on top and 5 on bottom!",
				"High Five! 5 + 5 = 10! Encore!",
				55, 4, 10, "ten-frame", 5, 5, 5, 10, 2, 5, [3, 4, 5, 6], 5, lvl, "Ten-Frame Bonds")

		"npc-six":
			if lvl == "explorer-2-4":
				return _make_puzzle("six-2-4", "Six's Lucky Dice", "npc-six", 6, "Six",
					"In the mix with Six! Let's roll the big purple die!",
					"Count the white dots on this lucky die!",
					"Three dots on the left and three on the right makes...!",
					"Roll on! 6 dots on the die! You've got eagle eyes!",
					45, 3, 6, "dice-dots", 6, 0, 6, 6, 3, 2, [3, 4, 5, 6], 6, lvl, "Dice Subitizing")
			elif lvl == "master-6-8":
				return _make_puzzle("six-6-8", "Six's Fair-Share Game", "npc-six", 6, "Six",
					"Dice Plaza loves fair games! Let's share blocks equally!",
					"Share 18 blocks fairly into 3 equal groups: 18 ÷ 3 = ?",
					"What times 3 makes 18?",
					"Fair share win! 18 ÷ 3 = 6 in every group!",
					65, 5, 6, "fair-share", 18, 3, 6, 18, 3, 6, [4, 5, 6, 9], 6, lvl, "Fair Sharing Division")
			return _make_puzzle("six-4-6", "Six's Dice Take-Away", "npc-six", 6, "Six",
				"Time for a quick subtraction trick at Dice Plaza!",
				"9 − 3 = ? How many blocks stay?",
				"Start at 9 and count back 3: 8, 7, ...!",
				"Spot on! 9 − 3 = 6! Lucky Six!",
				55, 4, 6, "take-away", 9, 3, 6, 9, 1, 1, [4, 5, 6, 7], 6, lvl, "Subtraction within 10")

		"npc-seven":
			if lvl == "explorer-2-4":
				return _make_puzzle("seven-2-4", "Seven's Rainbow Count", "npc-seven", 7, "Seven",
					"What a lucky rainbow day! Look at my colorful arch!",
					"How many rainbow blocks make Seven?",
					"Count each color from red at the bottom to violet at the top!",
					"Lucky 7! Every rainbow color shines bright!",
					45, 4, 7, "count-blocks", 7, 0, 7, 7, 7, 1, [5, 6, 7, 8], 7, lvl, "Counting to 7")
			elif lvl == "master-6-8":
				return _make_puzzle("seven-6-8", "Seven's Rainbow Place Value", "npc-seven", 7, "Seven",
					"Let's paint a big teen number at Rainbow Overlook!",
					"10 white blocks + 7 rainbow blocks = ?",
					"One Ten and 7 Ones is...",
					"Colorful! 10 + 7 = 17! Time to paint!",
					65, 5, 17, "place-value", 10, 7, 17, 17, 1, 1, [15, 16, 17, 18], 17, lvl, "Teen Place Value")
			return _make_puzzle("seven-4-6", "Seven's Ten-Frame Rainbow", "npc-seven", 7, "Seven",
				"7 blocks are in the ten-frame! Let's fill it up to 10!",
				"7 + ? = 10! How many empty slots are left?",
				"Look at the 3 empty squares in the bottom row!",
				"Lucky 7 + 3 = 10! Rainbow power!",
				55, 4, 10, "ten-frame", 7, 3, 3, 10, 2, 5, [2, 3, 4, 5], 3, lvl, "Ten-Frame to 10")

		"npc-ten":
			if lvl == "explorer-2-4":
				return _make_puzzle("ten-2-4", "Ten's Rocket Countdown", "npc-ten", 10, "Ten",
					"Ten! Ready for rocket blast-off at the Launchpad!",
					"9 blocks plus 1 more block makes what?",
					"Count one more after 9: nine, ...!",
					"10! TEN! BLAST OFF! Way to go, astronaut!",
					50, 4, 10, "combine", 9, 1, 10, 10, 1, 1, [8, 9, 10, 11], 10, lvl, "Plus One to 10")
			elif lvl == "master-6-8":
				return _make_puzzle("ten-6-8", "Ten's Twin Boosters", "npc-ten", 10, "Ten",
					"We have 20 fuel blocks to split evenly between 2 rocket boosters!",
					"20 ÷ 2 = ? How many blocks go into each booster?",
					"Two equal groups of 10 make 20!",
					"Ignition! 20 ÷ 2 = 10 blocks per booster!",
					70, 5, 10, "fair-share", 20, 2, 10, 20, 2, 10, [8, 10, 12, 15], 10, lvl, "Halving & Division")
			return _make_puzzle("ten-4-6", "Ten's Launchpad Bond", "npc-ten", 10, "Ten",
				"Mission control needs exactly 10 blocks for launch!",
				"8 + ? = 10! How many more fuel blocks do we need?",
				"Count up from 8 to 10: 9, 10!",
				"8 + 2 = 10! Ten rocket stars ready for launch!",
				55, 4, 10, "number-bond", 8, 2, 2, 10, 1, 1, [1, 2, 3, 4], 2, lvl, "Making 10")

		_: # npc-twelve
			if lvl == "explorer-2-4":
				return _make_puzzle("twelve-2-4", "Twelve's Block Party", "npc-twelve", 12, "Twelve",
					"I'm Twelve! Let's practice friendly adding together!",
					"2 orange blocks + 1 red block = ?",
					"Count 2, then 1 more: 1, 2, ...!",
					"Super! 2 + 1 = 3! Three Cheers!",
					45, 4, 3, "combine", 2, 1, 3, 3, 1, 1, [2, 3, 4, 5], 3, lvl, "Adding +1")
			elif lvl == "master-6-8":
				return _make_puzzle("twelve-6-8", "Twelve's Factor Summit", "npc-twelve", 12, "Twelve",
					"Super Rectangle power! I can arrange 12 into neat rectangles!",
					"3 rows × ? columns = 12!",
					"Count by 3s until you hit 12: 3, 6, 9, 12!",
					"Super Rectangle 3 × 4 = 12! You mastered factors!",
					75, 6, 12, "array-grid", 3, 4, 4, 12, 3, 4, [2, 3, 4, 6], 4, lvl, "Factor Puzzle")
			return _make_puzzle("twelve-4-6", "Twelve's Even Skip-Count", "npc-twelve", 12, "Twelve",
				"At Super Rectangle Summit we love counting by twos!",
				"Complete the pattern: 6, 8, 10, ... ?",
				"Add 2 more after 10: 10 + 2 = ?",
				"6, 8, 10, 12! You reached Super Rectangle Twelve!",
				60, 5, 12, "sequence", 10, 2, 12, 12, 1, 1, [11, 12, 13, 14], 12, lvl, "Skip Counting by 2s", [6, 8, 10, -1])


func get_chest_puzzle(chest_id: String, edu_level: String) -> Dictionary:
	var lvl: String = edu_level if edu_level in ["explorer-2-4", "builder-4-6", "master-6-8"] else "builder-4-6"
	match chest_id:
		"chest-1":
			if lvl == "explorer-2-4":
				return _make_puzzle("c1-2-4", "Meadow Cove Treasure", "chest-1", 3, "Treasure Chest",
					"A sparkling golden lock! Look at the dice clue!",
					"How many dots unlock the Meadow Cove Chest?",
					"Count each bright white dot: 1, 2, 3!",
					"Click! The chest pops open with golden stars!",
					35, 3, 0, "dice-dots", 3, 0, 3, 3, 1, 1, [2, 3, 4, 5], 3, lvl, "Dice Subitizing")
			elif lvl == "master-6-8":
				return _make_puzzle("c1-6-8", "Meadow Array Lock", "chest-1", 12, "Treasure Chest",
					"An enchanted array lock seals this cove chest!",
					"2 rows × 6 columns = ?",
					"Double 6 is 6 + 6!",
					"Unlocked! 2 × 6 = 12 golden treasures!",
					55, 5, 0, "array-grid", 2, 6, 12, 12, 2, 6, [10, 12, 14, 16], 12, lvl, "2× Multiplication")
			return _make_puzzle("c1-4-6", "Meadow Cove Sum", "chest-1", 7, "Treasure Chest",
				"Solve the block sum to pop open this treasure chest!",
				"3 + 4 = ?",
				"Start at 4 and count 3 more: 5, 6, 7!",
				"Pop! 3 + 4 = 7! Starlight treasure is yours!",
				45, 4, 0, "combine", 3, 4, 7, 7, 1, 1, [5, 6, 7, 8], 7, lvl, "Addition within 10")

		"chest-2":
			if lvl == "explorer-2-4":
				return _make_puzzle("c2-2-4", "Orchard Clearing Chest", "chest-2", 3, "Treasure Chest",
					"Two orange blocks meet one red block on the lock!",
					"2 + 1 = ?",
					"Count 2, and add 1 more!",
					"2 + 1 = 3! The lid swings open!",
					35, 3, 0, "combine", 2, 1, 3, 3, 1, 1, [2, 3, 4, 5], 3, lvl, "Adding +1")
			elif lvl == "master-6-8":
				return _make_puzzle("c2-6-8", "Orchard Share Lock", "chest-2", 4, "Treasure Chest",
					"Share the orchard gems evenly into 4 baskets!",
					"16 ÷ 4 = ?",
					"4 × ? = 16!",
					"16 ÷ 4 = 4! Smooth fair sharing!",
					55, 5, 0, "fair-share", 16, 4, 4, 16, 4, 4, [3, 4, 5, 8], 4, lvl, "Division by 4")
			return _make_puzzle("c2-4-6", "Orchard Take-Away Lock", "chest-2", 6, "Treasure Chest",
				"Take away 4 blocks from 10 to unlock the orchard chest!",
				"10 − 4 = ?",
				"4 + ? = 10 — remember Four and Six!",
				"10 − 4 = 6! Sparkling rewards inside!",
				45, 4, 0, "take-away", 10, 4, 6, 10, 1, 1, [4, 5, 6, 7], 6, lvl, "Subtraction from 10")

		"chest-3":
			if lvl == "explorer-2-4":
				return _make_puzzle("c3-2-4", "Starlight Sequence Chest", "chest-3", 4, "Treasure Chest",
					"Follow the stepping-stone numbers to open the chest!",
					"What comes next: 2, 3, ... ?",
					"Count along: 1, 2, 3, ...!",
					"4! You found the missing stepping stone!",
					35, 3, 0, "sequence", 2, 3, 4, 4, 1, 1, [3, 4, 5, 6], 4, lvl, "Counting Sequence", [2, 3, -1])
			elif lvl == "master-6-8":
				return _make_puzzle("c3-6-8", "Starlight Place-Value Chest", "chest-3", 19, "Treasure Chest",
					"A shimmering Ten-and-Nine lock guards the grove!",
					"10 + 9 = ?",
					"Combine 1 Ten and 9 Ones!",
					"10 + 9 = 19! Crazy-shape treasure unlocked!",
					55, 5, 0, "place-value", 10, 9, 19, 19, 1, 1, [17, 18, 19, 20], 19, lvl, "Teen Place Value")
			return _make_puzzle("c3-4-6", "Starlight Ten-Frame Chest", "chest-3", 4, "Treasure Chest",
				"Fill the ten-frame to spring open the grove chest!",
				"6 + ? = 10",
				"Count the empty boxes in the ten-frame!",
				"6 + 4 = 10! Ten-frame master!",
				45, 4, 0, "ten-frame", 6, 4, 4, 10, 2, 5, [3, 4, 5, 6], 4, lvl, "Ten-Frame Missing Addend")

		"chest-4":
			if lvl == "explorer-2-4":
				return _make_puzzle("c4-2-4", "Dice Overlook Chest", "chest-4", 5, "Treasure Chest",
					"Count the dots on the chest's golden die!",
					"How many dots are shown?",
					"Four corners plus one right in the middle!",
					"5 dots! High five!",
					35, 3, 0, "dice-dots", 5, 0, 5, 5, 2, 2, [3, 4, 5, 6], 5, lvl, "Dice Subitizing")
			elif lvl == "master-6-8":
				return _make_puzzle("c4-6-8", "Dice Overlook Factor Chest", "chest-4", 5, "Treasure Chest",
					"Find the missing width of this 20-block array!",
					"4 rows × ? columns = 20",
					"Count by 4s: 4, 8, 12, 16, 20!",
					"4 × 5 = 20! Twenty treasure unlocked!",
					60, 5, 0, "array-grid", 4, 5, 5, 20, 4, 5, [3, 4, 5, 6], 5, lvl, "Missing Factor")
			return _make_puzzle("c4-4-6", "Dice Overlook Bond Chest", "chest-4", 8, "Treasure Chest",
				"Complete the number bond to 10!",
				"2 + ? = 10",
				"10 take away 2 leaves...!",
				"2 + 8 = 10! Octoblock approves!",
				45, 4, 0, "number-bond", 2, 8, 8, 10, 1, 1, [6, 7, 8, 9], 8, lvl, "Number Bond to 10")

		"chest-5":
			if lvl == "explorer-2-4":
				return _make_puzzle("c5-2-4", "Rainbow Ridge Chest", "chest-5", 5, "Treasure Chest",
					"Four blocks plus one more opens the ridge chest!",
					"4 + 1 = ?",
					"One more after 4 is...!",
					"4 + 1 = 5! Awesome!",
					35, 3, 0, "combine", 4, 1, 5, 5, 1, 1, [3, 4, 5, 6], 5, lvl, "Adding +1")
			elif lvl == "master-6-8":
				return _make_puzzle("c5-6-8", "Rainbow Array Chest", "chest-5", 18, "Treasure Chest",
					"Three colorful rows of six blocks await!",
					"3 × 6 = ?",
					"6 + 6 = 12, plus 6 more is...!",
					"3 × 6 = 18! Super speedy rectangle!",
					60, 5, 0, "array-grid", 3, 6, 18, 18, 3, 6, [15, 16, 18, 20], 18, lvl, "3×6 Array")
			return _make_puzzle("c5-4-6", "Rainbow Skip-Count Chest", "chest-5", 8, "Treasure Chest",
				"Skip count by 2s up Rainbow Ridge!",
				"2, 4, 6, ... ?",
				"Add 2 to 6!",
				"2, 4, 6, 8! Octoblock cheer!",
				45, 4, 0, "sequence", 6, 2, 8, 8, 1, 1, [7, 8, 9, 10], 8, lvl, "Skip Counting by 2s", [2, 4, 6, -1])

		_: # chest-6
			if lvl == "explorer-2-4":
				return _make_puzzle("c6-2-4", "Sunrise Beach Chest", "chest-6", 6, "Treasure Chest",
					"Shells on the beach count up by one!",
					"4, 5, ... ? What comes next?",
					"Count 4, 5, ...!",
					"6! Sunrise Beach treasure unlocked!",
					35, 3, 0, "sequence", 4, 5, 6, 6, 1, 1, [5, 6, 7, 8], 6, lvl, "Counting Sequence", [4, 5, -1])
			elif lvl == "master-6-8":
				return _make_puzzle("c6-6-8", "Sunrise Fair-Share Chest", "chest-6", 3, "Treasure Chest",
					"Share 15 seashells evenly among 5 friends!",
					"15 ÷ 5 = ?",
					"How many 5s make 15?",
					"15 ÷ 5 = 3 shells each! Fair share star!",
					55, 5, 0, "fair-share", 15, 5, 3, 15, 5, 3, [2, 3, 4, 5], 3, lvl, "Division by 5")
			return _make_puzzle("c6-4-6", "Sunrise Subtraction Chest", "chest-6", 5, "Treasure Chest",
				"8 waves came in and 3 rolled back out!",
				"8 − 3 = ?",
				"Count back 3 from 8: 7, 6, 5!",
				"8 − 3 = 5! Sunny treasure!",
				45, 4, 0, "take-away", 8, 3, 5, 8, 1, 1, [4, 5, 6, 7], 5, lvl, "Subtraction within 10")
