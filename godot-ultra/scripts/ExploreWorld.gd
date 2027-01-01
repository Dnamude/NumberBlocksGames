class_name ExploreWorld
extends Node3D

## AAA Forward+ Multi-Island Numberland Archipelago for Explore Mode.
## Features sculpted 220m Hub Island + 8 unlockable Satellite Realms (R=178m, 48m islands)
## with 40x40 SurfaceTool heightfields, unified 2K Poly Haven PBR terrain shader,
## 1050x1050 archipelago ocean lagoon & surf foam shader, Blender .glb hero models &
## MultiMesh forests/boulders/flowers/grass, Forward+ distance-faded lantern OmniLights,
## 8 Hub NPCs, 6 Hub Chests, 8 Realm Hosts, 8 Realm Chests, 8 Realm Weight Pads,
## 24 Math Shrines, 20 Stunt Ramps, 19 Musical Bounce Pads, 56 Golden Blobs,
## 20 Hub + 16 gated Realm Combine Buddies, and 594 non-repeating curriculum puzzles.

const ISLAND_HALF: float = 110.0
const RING_RADIUS: float = 54.0
const RING_HALF_WIDTH: float = 4.6
const MAX_PLAYABLE_RADIUS: float = 90.0
const WATER_Y: float = -0.65

const REALM_ORBIT_RADIUS: float = 178.0
const REALM_ISLAND_RADIUS: float = 48.0
const REALM_PLAYABLE_RADIUS: float = 42.5
const REALM_BRIDGE_START_R: float = 85.0
const REALM_BRIDGE_END_R: float = 134.0
const REALM_SHRINE_RADIUS: float = 22.0
const REALM_RING_RADIUS: float = 21.0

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

const NB_COLORS := {
	1: "#E53935", 2: "#FB8C00", 3: "#FDD835", 4: "#43A047", 5: "#29B6F6",
	6: "#7E57C2", 7: "#AB47BC", 8: "#EC407A", 9: "#9E9E9E", 10: "#FFFFFF",
	11: "#E53935", 12: "#FB8C00", 13: "#FDD835", 14: "#43A047", 15: "#29B6F6",
	16: "#7E57C2", 17: "#AB47BC", 18: "#EC407A", 19: "#9E9E9E", 20: "#FFA726",
}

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

const WEIGHT_PAD_SPECS: Array[Dictionary] = [
	{
		"id": "pad-square",
		"title": "Square Garden Pad",
		"pos": Vector3(26.0, 0.0, 28.0),
		"valid_numbers": [4, 9, 16],
		"district_id": "npc-four",
		"color": "#43A047",
		"hint_prompt": "Square Pad: Step on as 4, 9, or 16!",
		"unlock_msg": "Square Stone Bridge raised across Sparkle Brook!",
		"reward_xp": 65,
		"reward_stars": 5,
	},
	{
		"id": "pad-rainbow",
		"title": "Rainbow Overlook Pad",
		"pos": Vector3(-38.0, 0.0, -50.0),
		"valid_numbers": [7],
		"district_id": "npc-seven",
		"color": "#AB47BC",
		"hint_prompt": "Rainbow Pad: Step on as Lucky Seven (7)!",
		"unlock_msg": "Rainbow Arch Bridge unlocked over Sparkle Brook!",
		"reward_xp": 65,
		"reward_stars": 5,
	},
	{
		"id": "pad-rocket",
		"title": "Rocket Launch Pad",
		"pos": Vector3(36.0, 0.0, -54.0),
		"valid_numbers": [10],
		"district_id": "npc-ten",
		"color": "#E53935",
		"hint_prompt": "Rocket Pad: Step on as Ten (10) for blast-off!",
		"unlock_msg": "Ten's Rocket boosters ignited!",
		"reward_xp": 75,
		"reward_stars": 5,
	},
	{
		"id": "pad-rectangle",
		"title": "Super Rectangle Pad",
		"pos": Vector3(0.0, 0.0, -60.0),
		"valid_numbers": [12],
		"district_id": "npc-twelve",
		"color": "#FB8C00",
		"hint_prompt": "Rectangle Pad: Step on as Super Rectangle Twelve (12)!",
		"unlock_msg": "Twelve's Conservatory bloomed with glowing array flowers!",
		"reward_xp": 80,
		"reward_stars": 6,
	},
]

const BROOK_WAYPOINTS: Array[Vector2] = [
	Vector2(-34.0, -76.0),
	Vector2(-28.0, -64.0),
	Vector2(-22.0, -49.0),
	Vector2(-11.0, -35.0),
	Vector2(0.0, -25.0),
	Vector2(14.0, -14.0),
	Vector2(26.0, 0.0),
	Vector2(38.0, 14.0),
	Vector2(49.0, 23.0),
	Vector2(68.0, 26.0),
	Vector2(98.0, 28.0),
]

var npcs: Array[Dictionary] = []
var chests: Array[Dictionary] = []
var blobs: Array[Dictionary] = []
var buddies: Array[Dictionary] = []
var ramps: Array[Dictionary] = []

var realms: Array[Dictionary] = []
var shrines: Array[Dictionary] = []
var realm_hosts: Array[Dictionary] = []
var realm_chests: Array[Dictionary] = []
var realm_weight_pads: Array[Dictionary] = []

var _configured_roaming_count: int = 12
var _buddy_collision_mode: String = "combine"
var _world_root: Node3D = null
var _pbr_cache: Dictionary = {}
var _glb_parts_cache: Dictionary = {}
var _glb_scene_cache: Dictionary = {}
var _terrain_shader_mat: Material = null
var _ocean_shader_mat: ShaderMaterial = null
var _grass_shader_mat: ShaderMaterial = null
var _grass_tuft_mesh: ArrayMesh = null
var _pixar_block_shader: Shader = null

var _current_atmosphere: String = "morning"
var _current_sun_dir: Vector3 = Vector3(0.402, 0.695, 0.596)
var _current_weather: String = "clear"

var _fountain_crystal: Node3D = null
var _morph_rings: Array[MeshInstance3D] = []
var _morph_star: Node3D = null
var _beacon_gold_mat: StandardMaterial3D = null
var _beacon_emerald_mat: StandardMaterial3D = null
var _chest_gold_halo_mat: StandardMaterial3D = null
var _chest_emerald_halo_mat: StandardMaterial3D = null

var _brook_pts: PackedVector2Array = PackedVector2Array()
var _bridges: Array[Dictionary] = []
var _bounce_pads: Array[Dictionary] = []
var _weight_pads: Array[Dictionary] = []
var _butterflies: Array[Dictionary] = []
var _lantern_lights: Array[Dictionary] = []
var _horizon_clouds: Array[Dictionary] = []
var _horizon_sailboats: Array[Dictionary] = []
var _cloud_mat: StandardMaterial3D = null
var _mtn_rock_mat: StandardMaterial3D = null
var _mtn_foot_mat: StandardMaterial3D = null
var _mtn_snow_mat: StandardMaterial3D = null
var _sky_rainbow_root: Node3D = null
var _sky_rainbow_mats: Array[ShaderMaterial] = []
var _ocean_mesh_inst: MeshInstance3D = null
var _blob_mm_entries: Array[Dictionary] = [] # [{mm: MultiMesh, sub_xform: Transform3D}]
var _slow_tick_accum: float = 0.0
var _ambient_fx_root: Node3D = null
var _pollen_particles: GPUParticles3D = null
var _pollen_mat: StandardMaterial3D = null
var _firefly_particles: GPUParticles3D = null
var _firefly_mat: StandardMaterial3D = null
var _realm_balloons: Array[Dictionary] = []
var _realm_monument_fx: Dictionary = {}
var _transformed_districts: Dictionary = {}
var _district_anim_timers: Dictionary = {}

# District transform visual refs
var _three_banners_root: Node3D = null
var _three_rings: Array[Node3D] = []
var _four_bridge_root: Node3D = null
var _five_spotlights_root: Node3D = null
var _seven_bridge_root: Node3D = null
var _ten_rocket_vessel: Node3D = null
var _ten_flames_root: Node3D = null
var _ten_launch_ring: MeshInstance3D = null
var _twelve_blooms_root: Node3D = null
var _twelve_blooms: Array[Node3D] = []
var _dice_sculpture_die: MeshInstance3D = null

# Floating 3D dialogue blocks
var _dialogue_blocks_root: Node3D = null
var _dialogue_block_items: Array[Node3D] = []
var _dialogue_highlight_idx: int = -1
var _dialogue_center: Vector3 = Vector3.ZERO

var _unlocked_realms: Dictionary = {}
var _completed_shrines: Dictionary = {}

# Curated 594-Puzzle Bank Cache
var _curated_bank_ready: bool = false
var _npc_puzzle_bank: Dictionary = {}
var _chest_puzzle_bank: Dictionary = {}
var _shrine_puzzle_bank: Dictionary = {}
var _realm_host_puzzle_bank: Dictionary = {}
var _realm_chest_puzzle_bank: Dictionary = {}


func build_island() -> void:
	clear_world()
	_world_root = Node3D.new()
	_world_root.name = "ExploreIslandRoot"
	add_child(_world_root)

	_init_shared_materials()
	_init_brook_curve()
	_define_ramps()
	_define_bridges()
	_init_realm_metadata()
	_build_island_terrain()
	_build_ocean_water()
	_build_sparkle_brook()
	_build_waterfall_cliff()
	_build_cobblestone_roads()
	_build_bridges()
	_build_stunt_ramps()
	_build_golden_fountain()
	_build_morph_pad()
	_build_landmarks()
	_build_weight_pads()
	_build_trees()
	_build_living_details()
	_build_npcs()
	_build_chests()
	_build_golden_blobs()
	_build_expanded_realms()
	_finalize_blobs_multimesh()
	_build_wandering_ones()
	_build_scenic_horizon()
	_build_ambient_particles()
	set_atmosphere(_current_atmosphere, _current_sun_dir)
	set_weather(_current_weather)


func clear_world() -> void:
	npcs.clear()
	chests.clear()
	blobs.clear()
	buddies.clear()
	realms.clear()
	shrines.clear()
	realm_hosts.clear()
	realm_chests.clear()
	realm_weight_pads.clear()
	_unlocked_realms.clear()
	_completed_shrines.clear()
	ramps.clear()
	_bridges.clear()
	_bounce_pads.clear()
	_weight_pads.clear()
	_butterflies.clear()
	_lantern_lights.clear()
	_horizon_clouds.clear()
	_horizon_sailboats.clear()
	_sky_rainbow_mats.clear()
	_realm_balloons.clear()
	_realm_monument_fx.clear()
	_transformed_districts.clear()
	_district_anim_timers.clear()
	_three_rings.clear()
	_twelve_blooms.clear()
	_dialogue_block_items.clear()
	_morph_rings.clear()
	_brook_pts = PackedVector2Array()
	_fountain_crystal = null
	_morph_star = null
	_three_banners_root = null
	_four_bridge_root = null
	_five_spotlights_root = null
	_seven_bridge_root = null
	_ten_rocket_vessel = null
	_ten_flames_root = null
	_ten_launch_ring = null
	_twelve_blooms_root = null
	_dice_sculpture_die = null
	_dialogue_blocks_root = null
	_dialogue_highlight_idx = -1
	_pbr_cache.clear()
	_glb_parts_cache.clear()
	_glb_scene_cache.clear()
	_terrain_shader_mat = null
	_ocean_shader_mat = null
	_ocean_mesh_inst = null
	_blob_mm_entries.clear()
	_slow_tick_accum = 0.0
	_grass_shader_mat = null
	_grass_tuft_mesh = null
	_cloud_mat = null
	_sky_rainbow_root = null
	_ambient_fx_root = null
	_pollen_particles = null
	_pollen_mat = null
	_firefly_particles = null
	_firefly_mat = null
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
		var fwd := Vector3(-sin(ang), 0.0, cos(ang)).normalized()
		var right := Vector3(cos(ang), 0.0, sin(ang)).normalized()
		ramps.append({
			"id": "ramp-%d" % idx,
			"center": Vector3(cx, 0.0, cz),
			"base_y": 0.0,
			"fwd": fwd,
			"right": right,
			"half_w": 3.4,
			"half_len": 4.8,
			"height": 2.35,
			"yaw": atan2(fwd.x, fwd.z),
		})


func _init_brook_curve() -> void:
	var pts := PackedVector2Array()
	var n_wp: int = BROOK_WAYPOINTS.size()
	for i in range(n_wp - 1):
		var p0: Vector2 = BROOK_WAYPOINTS[maxi(0, i - 1)]
		var p1: Vector2 = BROOK_WAYPOINTS[i]
		var p2: Vector2 = BROOK_WAYPOINTS[i + 1]
		var p3: Vector2 = BROOK_WAYPOINTS[mini(n_wp - 1, i + 2)]
		var sub: int = 5
		for s in range(sub):
			var t: float = float(s) / float(sub)
			var t2: float = t * t
			var t3: float = t2 * t
			var pt: Vector2 = 0.5 * (
				(2.0 * p1)
				+ (-p0 + p2) * t
				+ (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
				+ (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
			)
			pts.append(pt)
	pts.append(BROOK_WAYPOINTS[n_wp - 1])
	_brook_pts = pts


func _brook_sample(x: float, z: float) -> Dictionary:
	if _brook_pts.size() < 2:
		return {"dist": 999.0, "t": 0.0}
	var p := Vector2(x, z)
	var best_d2: float = 999999.0
	var best_t: float = 0.0
	var segs: int = _brook_pts.size() - 1
	for i in range(segs):
		var a: Vector2 = _brook_pts[i]
		var b: Vector2 = _brook_pts[i + 1]
		var ab: Vector2 = b - a
		var len2: float = ab.length_squared()
		var u: float = clampf((p - a).dot(ab) / maxf(0.0001, len2), 0.0, 1.0)
		var proj: Vector2 = a + ab * u
		var d2: float = p.distance_squared_to(proj)
		if d2 < best_d2:
			best_d2 = d2
			best_t = (float(i) + u) / float(segs)
	return {"dist": sqrt(best_d2), "t": best_t}


func _define_bridges() -> void:
	_bridges.clear()
	_bridges.append({
		"id": "wood-north",
		"kind": "wood",
		"center": Vector3(0.0, 0.0, -25.0),
		"fwd": Vector3(0.0, 0.0, 1.0),
		"right": Vector3(1.0, 0.0, 0.0),
		"half_w": 2.9,
		"half_len": 4.6,
		"arch_h": 0.85,
		"enabled": true,
	})
	_bridges.append({
		"id": "wood-east",
		"kind": "wood",
		"center": Vector3(26.0, 0.0, 0.0),
		"fwd": Vector3(1.0, 0.0, 0.0),
		"right": Vector3(0.0, 0.0, -1.0),
		"half_w": 2.9,
		"half_len": 4.6,
		"arch_h": 0.85,
		"enabled": true,
	})
	var f_ang: float = atan2(23.0, 49.0)
	var f_fwd := Vector3(-sin(f_ang), 0.0, cos(f_ang)).normalized()
	var f_right := Vector3(cos(f_ang), 0.0, sin(f_ang)).normalized()
	_bridges.append({
		"id": "stone-four",
		"kind": "stone-four",
		"center": Vector3(49.0, 0.0, 23.0),
		"fwd": f_fwd,
		"right": f_right,
		"half_w": 3.8,
		"half_len": 5.2,
		"arch_h": 0.92,
		"enabled": false,
	})
	var s_ang: float = atan2(-49.0, -22.0)
	var s_fwd := Vector3(-sin(s_ang), 0.0, cos(s_ang)).normalized()
	var s_right := Vector3(cos(s_ang), 0.0, sin(s_ang)).normalized()
	_bridges.append({
		"id": "rainbow-seven",
		"kind": "rainbow-seven",
		"center": Vector3(-22.0, 0.0, -49.0),
		"fwd": s_fwd,
		"right": s_right,
		"half_w": 3.9,
		"half_len": 5.5,
		"arch_h": 1.25,
		"enabled": false,
	})


func _init_realm_metadata() -> void:
	realms.clear()
	var slot_offsets: Array[float] = [-1.05, 0.0, 1.05]
	for rdef in _get_realm_definitions():
		var rid: String = str(rdef["id"])
		var num_id: int = int(rdef["number_id"])
		var angle_rad: float = deg_to_rad(float(rdef["angle_deg"]))
		var sin_a: float = sin(angle_rad)
		var cos_a: float = cos(angle_rad)
		var cx: float = REALM_ORBIT_RADIUS * sin_a
		var cz: float = REALM_ORBIT_RADIUS * cos_a
		var tp_x: float = cx - sin_a * 24.0
		var tp_z: float = cz - cos_a * 24.0
		var dir2 := Vector2(sin_a, cos_a)
		var tan2 := Vector2(cos_a, -sin_a)

		var host_x: float = snappedf(cx - dir2.x * 15.0 + tan2.x * 4.5, 0.01)
		var host_z: float = snappedf(cz - dir2.y * 15.0 + tan2.y * 4.5, 0.01)
		var pad_x: float = snappedf(cx + dir2.x * 14.5 - tan2.x * 5.0, 0.01)
		var pad_z: float = snappedf(cz + dir2.y * 14.5 - tan2.y * 5.0, 0.01)
		var chest_x: float = snappedf(cx + dir2.x * 29.5 + tan2.x * 14.5, 0.01)
		var chest_z: float = snappedf(cz + dir2.y * 29.5 + tan2.y * 14.5, 0.01)

		var flat_zones: Array[Dictionary] = [
			{"pos": Vector2(cx, cz), "inner": 9.8, "outer": 13.8},
			{"pos": Vector2(tp_x, tp_z), "inner": 5.5, "outer": 8.8},
			{"pos": Vector2(host_x, host_z), "inner": 5.0, "outer": 8.2},
			{"pos": Vector2(pad_x, pad_z), "inner": 5.0, "outer": 8.2},
			{"pos": Vector2(chest_x, chest_z), "inner": 4.8, "outer": 7.8},
		]

		var shrine_coords: Array[Dictionary] = []
		var shrine_defs: Array = rdef["shrines"] as Array
		for sidx in range(mini(3, shrine_defs.size())):
			var sdef: Dictionary = shrine_defs[sidx] as Dictionary
			var sa: float = angle_rad + slot_offsets[sidx]
			var sx_w: float = snappedf(cx + REALM_SHRINE_RADIUS * sin(sa), 0.01)
			var sz_w: float = snappedf(cz + REALM_SHRINE_RADIUS * cos(sa), 0.01)
			var tp_sx: float = snappedf(cx + 16.4 * sin(sa), 0.01)
			var tp_sz: float = snappedf(cz + 16.4 * cos(sa), 0.01)
			shrine_coords.append({
				"def": sdef,
				"sidx": sidx,
				"sa": sa,
				"x": sx_w,
				"z": sz_w,
				"tp_x": tp_sx,
				"tp_z": tp_sz,
			})
			flat_zones.append({"pos": Vector2(sx_w, sz_w), "inner": 5.4, "outer": 8.6})

		# 2 Stunt Ramps along the 21m ring road (clear of shrines and causeway)
		var ramp_angles: Array[float] = [angle_rad + 2.05, angle_rad - 2.05]
		var ramp_coords: Array[Vector2] = []
		for r_i in range(ramp_angles.size()):
			var ra: float = ramp_angles[r_i]
			var rx: float = cx + sin(ra) * REALM_RING_RADIUS
			var rz: float = cz + cos(ra) * REALM_RING_RADIUS
			var rfwd := Vector3(cos(ra), 0.0, -sin(ra)).normalized()
			if r_i == 1:
				rfwd = -rfwd
			var rright := Vector3(-rfwd.z, 0.0, rfwd.x).normalized()
			ramps.append({
				"id": "ramp-%s-%d" % [rid, r_i],
				"realm_id": rid,
				"center": Vector3(rx, 0.55, rz),
				"base_y": 0.55,
				"fwd": rfwd,
				"right": rright,
				"half_w": 2.6,
				"half_len": 4.2,
				"height": 1.95,
				"yaw": atan2(rfwd.x, rfwd.z),
			})
			ramp_coords.append(Vector2(rx, rz))
			flat_zones.append({"pos": Vector2(rx, rz), "inner": 6.4, "outer": 9.4})

		# 2 Musical Bounce Pads in scenic side pockets
		var bounce_coords: Array[Vector2] = []
		for b_sign in [-1.0, 1.0]:
			var ba: float = angle_rad + b_sign * 0.54
			var bx: float = cx + sin(ba) * 27.5
			var bz: float = cz + cos(ba) * 27.5
			bounce_coords.append(Vector2(bx, bz))
			flat_zones.append({"pos": Vector2(bx, bz), "inner": 4.2, "outer": 7.0})

		# 4 Golden Numberblobs along scenic ring segments
		var blob_offsets: Array[float] = [-2.55, -1.55, 1.55, 2.55]
		var blob_coords: Array[Vector2] = []
		for bo in blob_offsets:
			var bla: float = angle_rad + bo
			var blr: float = REALM_RING_RADIUS if absf(bo) < 2.0 else 16.5
			var blx: float = cx + sin(bla) * blr
			var blz: float = cz + cos(bla) * blr
			blob_coords.append(Vector2(blx, blz))
			flat_zones.append({"pos": Vector2(blx, blz), "inner": 2.4, "outer": 4.4})

		realms.append({
			"id": rid,
			"npc_id": str(rdef["npc_id"]),
			"number_id": num_id,
			"name": str(rdef["name"]),
			"subtitle": str(rdef["subtitle"]),
			"focus_summary": str(rdef.get("focus_summary", "")),
			"center_x": cx,
			"center_z": cz,
			"island_radius": REALM_ISLAND_RADIUS,
			"playable_radius": REALM_PLAYABLE_RADIUS,
			"angle_rad": angle_rad,
			"sin_a": sin_a,
			"cos_a": cos_a,
			"bridge_start_r": REALM_BRIDGE_START_R,
			"bridge_end_r": REALM_BRIDGE_END_R,
			"teleport_x": tp_x,
			"teleport_z": tp_z,
			"host_pos": Vector2(host_x, host_z),
			"pad_pos": Vector2(pad_x, pad_z),
			"chest_pos": Vector2(chest_x, chest_z),
			"shrine_coords": shrine_coords,
			"ramp_coords": ramp_coords,
			"bounce_coords": bounce_coords,
			"blob_coords": blob_coords,
			"flat_zones": flat_zones,
			"rdef": rdef,
			"accent_hex": str(rdef["accent_hex"]),
			"ground_hex": str(rdef["ground_hex"]),
			"unlocked": false,
			"unlock_prog": 0.0,
			"bridge_node": null,
			"gate_node": null,
			"gate_orb": null,
			"spin_node": null,
			"spin_base_y": 4.0,
		})


func _sample_satellite_terrain_height(x: float, z: float, rm: Dictionary) -> float:
	var cx: float = float(rm["center_x"])
	var cz: float = float(rm["center_z"])
	var sin_a: float = float(rm["sin_a"])
	var cos_a: float = float(rm["cos_a"])
	var num_id: int = int(rm["number_id"])
	var dx: float = x - cx
	var dz: float = z - cz
	var dv: float = sqrt(dx * dx + dz * dz)

	var along_c: float = dx * sin_a + dz * cos_a
	var across: float = -dx * cos_a + dz * sin_a

	# Causeway landing corridor keeps flat 0.55m out to bridge_end_r (dv = 44m)
	var causeway_keep: float = 0.0
	if along_c < -12.0:
		var lat_t: float = 1.0 - smoothstep(4.6, 7.6, absf(across))
		var len_t: float = smoothstep(-10.0, -18.0, along_c)
		causeway_keep = lat_t * len_t

	# Flatness factor (0.0 = flat 0.55m, 1.0 = hills/bluffs allowed)
	var flat_mask: float = 1.0
	if dv < 14.0:
		flat_mask = 0.0
	elif dv < 18.0:
		flat_mask = clampf((dv - 14.0) / 4.0, 0.0, 1.0)

	# Ring road band (r = 21.0m)
	var d_ring: float = absf(dv - REALM_RING_RADIUS)
	if d_ring < 6.8:
		flat_mask = minf(flat_mask, clampf((d_ring - 3.6) / 3.2, 0.0, 1.0))

	# Causeway radial corridor
	if along_c < 0.0 and absf(across) < 8.5:
		flat_mask = minf(flat_mask, clampf((absf(across) - 4.8) / 3.7, 0.0, 1.0))

	# Shrine radial corridors (center to 22m)
	var sh_coords: Array = rm.get("shrine_coords", []) as Array
	for sc in sh_coords:
		var sd: Dictionary = sc as Dictionary
		var sdir := Vector2(sin(float(sd["sa"])), cos(float(sd["sa"])))
		var proj: float = clampf(dx * sdir.x + dz * sdir.y, 0.0, REALM_SHRINE_RADIUS)
		var perp: float = Vector2(dx - sdir.x * proj, dz - sdir.y * proj).length()
		if perp < 5.6:
			flat_mask = minf(flat_mask, clampf((perp - 2.6) / 3.0, 0.0, 1.0))

	# Dedicated flat zones (shrines, host, pad, chest, ramps, bounce pads, blobs)
	var fzs: Array = rm.get("flat_zones", []) as Array
	for fz in fzs:
		var fzd: Dictionary = fz as Dictionary
		var fp: Vector2 = fzd["pos"] as Vector2
		var inn: float = float(fzd["inner"])
		var out: float = float(fzd["outer"])
		var d_fz: float = Vector2(x - fp.x, z - fp.y).length()
		if d_fz < out:
			flat_mask = minf(flat_mask, clampf((d_fz - inn) / maxf(0.1, out - inn), 0.0, 1.0))

	# Rolling outer meadow bluffs & ridges (0.55m -> 3.60m)
	var ridge_band: float = smoothstep(22.5, 30.5, dv) * (1.0 - smoothstep(38.5, 43.2, dv))
	var wave_h: float = (
		sin(dx * 0.14 + float(num_id) * 1.1) * cos(dz * 0.13 - float(num_id) * 0.7) * 1.18
		+ cos((dx - dz) * 0.095 + float(num_id) * 0.5) * 0.85
		+ 1.38
	)
	var back_bluff: float = smoothstep(14.0, 31.0, along_c) * (1.0 - smoothstep(37.0, 42.8, dv)) * 1.42
	var bluff_h: float = clampf(maxf(0.0, wave_h * ridge_band + back_bluff), 0.0, 3.05) * flat_mask * (1.0 - causeway_keep)

	var h: float = 0.55 + bluff_h

	# Smooth sandy beach dipping cleanly beneath ocean water (-1.55m)
	var beach_start: float = lerpf(42.5, 45.2, causeway_keep)
	var beach_end: float = lerpf(48.5, 49.4, causeway_keep)
	if dv > beach_start:
		var bt: float = smoothstep(beach_start, beach_end, dv)
		h = lerpf(h, -1.55, bt)
	return h


func _sample_terrain_base_height(x: float, z: float) -> float:
	var r2: float = x * x + z * z
	if r2 >= 6972.25: # r >= 83.5m
		for rm in realms:
			var cx: float = float(rm["center_x"])
			var cz: float = float(rm["center_z"])
			var dx: float = x - cx
			var dz: float = z - cz
			var sat_h: float = -999.0
			if dx * dx + dz * dz <= 50.5 * 50.5:
				sat_h = _sample_satellite_terrain_height(x, z, rm)
			if bool(rm.get("unlocked", false)) or bool(_unlocked_realms.get(str(rm["id"]), false)):
				var sin_a: float = float(rm["sin_a"])
				var cos_a: float = float(rm["cos_a"])
				var along: float = x * sin_a + z * cos_a
				var across: float = -x * cos_a + z * sin_a
				var b0: float = float(rm["bridge_start_r"])
				var b1: float = float(rm["bridge_end_r"])
				if along >= b0 - 1.2 and along <= b1 + 1.8 and absf(across) <= 4.35:
					var bu: float = clampf((along - b0) / maxf(1.0, b1 - b0), 0.0, 1.0)
					var br_h: float = 0.25 * (1.0 - bu) + 0.55 * bu + sin(bu * PI) * 1.45
					if br_h > sat_h:
						sat_h = br_h
			if sat_h > -900.0:
				return sat_h

	var r: float = sqrt(r2)
	if r > 86.0:
		var beach_t: float = clampf((r - 86.0) / 18.0, 0.0, 1.0)
		return lerpf(0.0, -1.75, beach_t * beach_t * (3.0 - 2.0 * beach_t))

	var flat_dist: float = 0.0 if r < 38.0 else 1.0

	var d_ring: float = absf(r - RING_RADIUS)
	if d_ring < 10.5:
		flat_dist = minf(flat_dist, clampf((d_ring - 6.0) / 4.5, 0.0, 1.0))

	if absf(x) < 9.0 and z >= -82.0 and z <= 74.0:
		flat_dist = minf(flat_dist, clampf((absf(x) - 5.0) / 4.0, 0.0, 1.0))
	if absf(z) < 9.0 and absf(x) <= 66.0:
		flat_dist = minf(flat_dist, clampf((absf(z) - 5.0) / 4.0, 0.0, 1.0))

	var arr_d: float = Vector2(x - 1.6, z - 56.0).length()
	if arr_d < 10.0:
		flat_dist = minf(flat_dist, clampf((arr_d - 6.0) / 4.0, 0.0, 1.0))
	var morph_d: float = Vector2(x - MORPH_PAD_POS.x, z - MORPH_PAD_POS.z).length()
	if morph_d < 10.0:
		flat_dist = minf(flat_dist, clampf((morph_d - 6.0) / 4.0, 0.0, 1.0))

	for spec in NPC_SPECS:
		var p: Vector3 = spec["pos"] as Vector3
		var dn: float = Vector2(x - p.x, z - p.z).length()
		if dn < 12.5:
			flat_dist = minf(flat_dist, clampf((dn - 7.5) / 5.0, 0.0, 1.0))
	for cspec in CHEST_SPECS:
		var cp: Vector3 = cspec["pos"] as Vector3
		var dc: float = Vector2(x - cp.x, z - cp.z).length()
		if dc < 8.0:
			flat_dist = minf(flat_dist, clampf((dc - 4.5) / 3.5, 0.0, 1.0))
	for pspec in WEIGHT_PAD_SPECS:
		var wp: Vector3 = pspec["pos"] as Vector3
		var dw: float = Vector2(x - wp.x, z - wp.z).length()
		if dw < 8.5:
			flat_dist = minf(flat_dist, clampf((dw - 5.0) / 3.5, 0.0, 1.0))
	for rcfg in ramps:
		if rcfg.has("realm_id"):
			continue
		var rc: Vector3 = rcfg["center"] as Vector3
		var dr: float = Vector2(x - rc.x, z - rc.z).length()
		if dr < 10.5:
			flat_dist = minf(flat_dist, clampf((dr - 6.0) / 4.5, 0.0, 1.0))

	var outer_taper: float = 1.0 - smoothstep(76.0, 86.5, r)
	var outer_boost: float = smoothstep(58.0, 74.0, r)
	var hill_raw: float = (
		sin(x * 0.062) * cos(z * 0.058) * 1.45
		+ cos((x + z) * 0.044) * 1.05
		+ 1.15
	) * (0.75 + 0.85 * outer_boost)

	var ne_d: float = Vector2(x - 71.0, z + 67.0).length()
	var ne_bluff: float = (1.0 - smoothstep(6.0, 21.0, ne_d)) * 7.2
	var nw_d: float = Vector2(x + 70.0, z + 68.0).length()
	var nw_bluff: float = (1.0 - smoothstep(6.0, 20.0, nw_d)) * 6.8
	var wf_d: float = Vector2(x + 34.0, z + 84.5).length()
	var wf_bluff: float = (1.0 - smoothstep(3.5, 13.0, wf_d)) * 8.6

	var h: float = maxf(0.0, hill_raw + ne_bluff + nw_bluff + wf_bluff) * flat_dist * outer_taper

	var bs: Dictionary = _brook_sample(x, z)
	var bd: float = float(bs["dist"])
	if bd < 3.6 and r <= 87.0:
		var bank_t: float = 1.0 - smoothstep(1.6, 3.6, bd)
		h = lerpf(h, -0.44, bank_t)
	return h


func sample_ground_height(x: float, z: float) -> float:
	var h: float = _sample_terrain_base_height(x, z)
	for rcfg in ramps:
		var center: Vector3 = rcfg["center"] as Vector3
		var dx: float = x - center.x
		var dz: float = z - center.z
		if dx * dx + dz * dz > 100.0:
			continue
		var fwd: Vector3 = rcfg["fwd"] as Vector3
		var right: Vector3 = rcfg["right"] as Vector3
		var hw: float = float(rcfg["half_w"])
		var hl: float = float(rcfg["half_len"])
		var rh: float = float(rcfg["height"])
		var base_y: float = float(rcfg.get("base_y", 0.0))
		var lx: float = dx * right.x + dz * right.z
		var lz: float = dx * fwd.x + dz * fwd.z
		if absf(lx) <= hw and lz >= -hl and lz <= hl:
			var u: float = clampf((lz + hl) / (hl * 2.0), 0.0, 1.0)
			var ramp_y: float = base_y + u * u * rh
			if ramp_y > h:
				h = ramp_y
	for bcfg in _bridges:
		if not bool(bcfg.get("enabled", false)):
			continue
		var center_b: Vector3 = bcfg["center"] as Vector3
		var rel_bx: float = x - center_b.x
		var rel_bz: float = z - center_b.z
		if rel_bx * rel_bx + rel_bz * rel_bz > 144.0:
			continue
		var fwd_b: Vector3 = bcfg["fwd"] as Vector3
		var right_b: Vector3 = bcfg["right"] as Vector3
		var hw_b: float = float(bcfg["half_w"])
		var hl_b: float = float(bcfg["half_len"])
		var ah_b: float = float(bcfg["arch_h"])
		var lbx: float = rel_bx * right_b.x + rel_bz * right_b.z
		var lbz: float = rel_bx * fwd_b.x + rel_bz * fwd_b.z
		if absf(lbx) <= hw_b and absf(lbz) <= hl_b:
			var ub: float = clampf(absf(lbz) / maxf(0.1, hl_b), 0.0, 1.0)
			var arch_y: float = (1.0 - ub * ub) * ah_b + 0.08
			if arch_y > h:
				h = arch_y
	return h


func check_ramp_boost(x: float, z: float, move_dir: Vector3, speed: float) -> Dictionary:
	if speed < 6.5:
		return {"at_lip": false, "dir": Vector3.ZERO}
	for rcfg in ramps:
		var center: Vector3 = rcfg["center"] as Vector3
		var rel_x: float = x - center.x
		var rel_z: float = z - center.z
		if rel_x * rel_x + rel_z * rel_z > 81.0:
			continue
		var fwd: Vector3 = rcfg["fwd"] as Vector3
		var right: Vector3 = rcfg["right"] as Vector3
		var hw: float = float(rcfg["half_w"])
		var hl: float = float(rcfg["half_len"])
		var lx: float = rel_x * right.x + rel_z * right.z
		var lz: float = rel_x * fwd.x + rel_z * fwd.z
		if absf(lx) <= hw + 0.4 and lz >= hl - 1.35 and lz <= hl + 0.65:
			if move_dir.dot(fwd) > 0.35:
				return {"at_lip": true, "dir": fwd}
	return {"at_lip": false, "dir": Vector3.ZERO}


func get_biome_name(x: float, z: float) -> String:
	for rm in realms:
		var cx: float = float(rm["center_x"])
		var cz: float = float(rm["center_z"])
		if Vector2(x - cx, z - cz).length() <= float(rm["island_radius"]) + 1.5:
			return str(rm["name"])
		var sin_a: float = float(rm["sin_a"])
		var cos_a: float = float(rm["cos_a"])
		var along: float = x * sin_a + z * cos_a
		var across: float = -x * cos_a + z * sin_a
		if along >= float(rm["bridge_start_r"]) - 1.0 and along <= float(rm["bridge_end_r"]) + 1.0 and absf(across) <= 5.0:
			return "%s Causeway" % str(rm["name"])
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
# PBR Textures, GLB Models & MultiMesh Batching Helpers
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


func _load_glb_scene(model_key: String) -> PackedScene:
	if _glb_scene_cache.has(model_key):
		return _glb_scene_cache[model_key] as PackedScene
	var path := "res://assets/models/%s.glb" % model_key
	if ResourceLoader.exists(path):
		var scene_res: Variant = ResourceLoader.load(path)
		if scene_res is PackedScene:
			_glb_scene_cache[model_key] = scene_res
			return scene_res as PackedScene
	return null


func _get_glb_parts(model_key: String) -> Array[Dictionary]:
	if _glb_parts_cache.has(model_key):
		return _glb_parts_cache[model_key]
	var parts: Array[Dictionary] = []
	var scene_res: PackedScene = _load_glb_scene(model_key)
	if scene_res != null:
		var inst: Node = scene_res.instantiate()
		_collect_mesh_parts(inst, Transform3D.IDENTITY, parts)
		inst.free()
	_glb_parts_cache[model_key] = parts
	return parts


func _collect_mesh_parts(node: Node, parent_xform: Transform3D, out_parts: Array[Dictionary]) -> void:
	var xform := parent_xform
	if node is Node3D:
		xform = parent_xform * (node as Node3D).transform
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		if mi.mesh != null:
			var mat_name: String = ""
			var surf_mat: Material = mi.get_active_material(0)
			if surf_mat != null:
				mat_name = surf_mat.resource_name
			out_parts.append({
				"name": mi.name,
				"mesh": mi.mesh,
				"xform": xform,
				"mat_name": mat_name,
			})
	for child in node.get_children():
		_collect_mesh_parts(child, xform, out_parts)


func _instantiate_glb_model(model_key: String, material_overrides: Dictionary = {}) -> Node3D:
	var scene_res: PackedScene = _load_glb_scene(model_key)
	if scene_res == null:
		return null
	var inst := scene_res.instantiate() as Node3D
	if inst == null:
		return null
	_apply_glb_material_overrides(inst, material_overrides)
	return inst


func _apply_glb_material_overrides(node: Node, overrides: Dictionary) -> void:
	if node is MeshInstance3D:
		var mi := node as MeshInstance3D
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		if mi.mesh != null and not overrides.is_empty():
			if overrides.has(mi.name):
				mi.material_override = overrides[mi.name]
			else:
				for s_idx in range(mi.mesh.get_surface_count()):
					var mat: Material = mi.get_active_material(s_idx)
					var mat_name := ""
					if mat != null:
						mat_name = mat.resource_name
					if overrides.has(mat_name):
						mi.set_surface_override_material(s_idx, overrides[mat_name])
					elif overrides.has("*"):
						mi.set_surface_override_material(s_idx, overrides["*"])
	for child in node.get_children():
		_apply_glb_material_overrides(child, overrides)


func _compute_node_aabb(node: Node3D) -> AABB:
	var combined := AABB()
	var has_box := false
	var stack: Array = [[node, Transform3D.IDENTITY]]
	while not stack.is_empty():
		var pair: Array = stack.pop_back()
		var cur: Node = pair[0]
		var xf: Transform3D = pair[1]
		if cur is Node3D and cur != node:
			xf = xf * (cur as Node3D).transform
		if cur is MeshInstance3D:
			var mi := cur as MeshInstance3D
			if mi.mesh != null:
				var local_bb: AABB = mi.mesh.get_aabb()
				var world_bb: AABB = xf * local_bb
				if not has_box:
					combined = world_bb
					has_box = true
				else:
					combined = combined.merge(world_bb)
		for child in cur.get_children():
			stack.append([child, xf])
	return combined


func _add_mm_batch(
	batch_name: String,
	mesh: Mesh,
	mat: Material,
	xforms: Array[Transform3D],
	colors: Array[Color],
	sub_xform: Transform3D,
	parent_node: Node3D = null,
	cast_shadows: bool = true,
	vis_end: float = 0.0,
	vis_margin: float = 16.0
) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	if not colors.is_empty():
		mm.use_colors = true
	mm.mesh = mesh
	mm.instance_count = xforms.size()
	for i in range(xforms.size()):
		mm.set_instance_transform(i, xforms[i] * sub_xform)
		if not colors.is_empty():
			mm.set_instance_color(i, colors[i])
	var mmi := MultiMeshInstance3D.new()
	mmi.name = batch_name
	mmi.multimesh = mm
	if mat != null:
		mmi.material_override = mat
	if not cast_shadows:
		mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	if vis_end > 0.0:
		mmi.visibility_range_end = vis_end
		mmi.visibility_range_end_margin = vis_margin
		mmi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
	var target_parent: Node3D = parent_node if is_instance_valid(parent_node) else _world_root
	target_parent.add_child(mmi)
	return mmi


func _spawn_glb_multimesh(
	batch_name: String,
	model_key: String,
	xforms: Array[Transform3D],
	part_materials: Dictionary = {},
	colors_by_part: Dictionary = {},
	parent_node: Node3D = null,
	cast_shadows: bool = true,
	vis_end: float = 0.0,
	vis_margin: float = 18.0
) -> Array[MultiMeshInstance3D]:
	var created: Array[MultiMeshInstance3D] = []
	if xforms.is_empty():
		return created
	var parts: Array[Dictionary] = _get_glb_parts(model_key)
	var empty_cols: Array[Color] = []
	for part in parts:
		var pname: String = str(part["name"])
		var mname: String = str(part.get("mat_name", ""))
		var mesh_res: Mesh = part["mesh"] as Mesh
		var mat: Material = null
		if part_materials.has(pname):
			mat = part_materials[pname] as Material
		elif part_materials.has(mname):
			mat = part_materials[mname] as Material
		elif part_materials.has("*"):
			mat = part_materials["*"] as Material
		elif mesh_res != null and mesh_res.get_surface_count() > 0:
			mat = mesh_res.surface_get_material(0)

		var cols: Array[Color] = empty_cols
		if colors_by_part.has(pname):
			cols = colors_by_part[pname] as Array[Color]
		elif colors_by_part.has(mname):
			cols = colors_by_part[mname] as Array[Color]
		elif colors_by_part.has("*"):
			cols = colors_by_part["*"] as Array[Color]

		var mmi: MultiMeshInstance3D = _add_mm_batch(
			"%s_%s" % [batch_name, pname],
			mesh_res,
			mat,
			xforms,
			cols,
			part["xform"] as Transform3D,
			parent_node,
			cast_shadows,
			vis_end,
			vis_margin
		)
		created.append(mmi)
	return created


func _make_tree_trunk_material() -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#8D5B3E")
	mat.roughness = 0.78
	var w_alb: Texture2D = _get_pbr_tex("wood", "albedo")
	var w_nrm: Texture2D = _get_pbr_tex("wood", "normal")
	if w_alb != null:
		mat.albedo_texture = w_alb
	if w_nrm != null:
		mat.normal_enabled = true
		mat.normal_texture = w_nrm
		mat.normal_scale = 0.65
	return mat


func _make_tree_canopy_material() -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color("#FFFFFF")
	mat.vertex_color_use_as_albedo = true
	mat.roughness = 0.58
	return mat


func _make_rock_pbr_material(tint: Color = Color("#8A96A8")) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = tint
	mat.roughness = 0.84
	var r_alb: Texture2D = _get_pbr_tex("rock", "albedo")
	var r_nrm: Texture2D = _get_pbr_tex("rock", "normal")
	var r_rgh: Texture2D = _get_pbr_tex("rock", "roughness")
	if r_alb != null:
		mat.albedo_texture = r_alb
	if r_nrm != null:
		mat.normal_enabled = true
		mat.normal_texture = r_nrm
		mat.normal_scale = 0.85
	if r_rgh != null:
		mat.roughness_texture = r_rgh
	mat.uv1_scale = Vector3(0.45, 0.45, 0.45)
	mat.uv1_triplanar = true
	mat.uv1_world_triplanar = true
	return mat


func _find_child_by_name(node: Node, target_name: String) -> Node3D:
	if node == null:
		return null
	if node.name == target_name and node is Node3D:
		return node as Node3D
	for child in node.get_children():
		var found: Node3D = _find_child_by_name(child, target_name)
		if found != null:
			return found
	return null


func _set_backdrop_flags(node: Node) -> void:
	if node == null:
		return
	if node is GeometryInstance3D:
		var gi := node as GeometryInstance3D
		gi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		gi.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	for child in node.get_children():
		_set_backdrop_flags(child)


func set_atmosphere(theme: String, sun_dir: Vector3 = Vector3(0.5, 0.7, 0.5)) -> void:
	_current_atmosphere = theme
	var sdir: Vector3 = sun_dir.normalized() if sun_dir.length_squared() > 0.0001 else Vector3(0.402, 0.695, 0.596).normalized()
	_current_sun_dir = sdir

	var deep_col := Color("#0A4D8C")
	var shallow_col := Color("#1CC2D8")
	var foam_col := Color("#F4FDFF")
	var sky_refl := Color("#70C8FF")
	var glint_col := Color("#FFF6D6")
	var glitter_val: float = 1.25
	var water_clar: float = 1.20

	var lantern_energy: float = 0.25
	var lantern_range: float = 11.0
	var globe_em: float = 1.0
	var lh_em: float = 1.4

	var cloud_alb := Color("#FFFDF7")
	var cloud_em := Color("#EAF6FF")
	var cloud_em_mult: float = 0.14
	var cloud_shad_str: float = 1.0

	var grass_tip := Color(0.56, 0.90, 0.34)
	var grass_root := Color(0.14, 0.48, 0.22)

	var show_rainbow: bool = true
	var rainbow_op: float = 0.34
	var rainbow_tint := Color(1.0, 1.0, 1.0)
	var mtn_rock_col := Color("#6E88A8")
	var mtn_foot_col := Color("#4B9474")
	var mtn_snow_col := Color("#EDF7FF")

	match theme:
		"sunset":
			deep_col = Color("#1B214D")
			shallow_col = Color("#465380")
			foam_col = Color("#FFD9BA")
			sky_refl = Color("#F5956B")
			glint_col = Color("#FFD078")
			glitter_val = 1.50
			water_clar = 1.05

			lantern_energy = 2.4
			lantern_range = 17.0
			globe_em = 3.2
			lh_em = 4.4

			cloud_alb = Color("#FFCAA3")
			cloud_em = Color("#FF9B7A")
			cloud_em_mult = 0.22
			cloud_shad_str = 0.76

			grass_tip = Color(0.70, 0.78, 0.28)
			grass_root = Color(0.18, 0.38, 0.18)

			show_rainbow = true
			rainbow_op = 0.24
			rainbow_tint = Color(1.0, 0.88, 0.76)
			mtn_rock_col = Color("#6D4E70")
			mtn_foot_col = Color("#5B4E4C")
			mtn_snow_col = Color("#FFD2BA")

		"starlight":
			deep_col = Color("#040A1E")
			shallow_col = Color("#0B1E45")
			foam_col = Color("#7EA7DE")
			sky_refl = Color("#142A5E")
			glint_col = Color("#B5DCFF")
			glitter_val = 1.30
			water_clar = 0.85

			lantern_energy = 3.4
			lantern_range = 19.0
			globe_em = 4.2
			lh_em = 5.8

			cloud_alb = Color("#34477C")
			cloud_em = Color("#1C2C5C")
			cloud_em_mult = 0.16
			cloud_shad_str = 0.20

			grass_tip = Color(0.28, 0.60, 0.42)
			grass_root = Color(0.08, 0.24, 0.20)

			show_rainbow = false
			rainbow_op = 0.0
			mtn_rock_col = Color("#182750")
			mtn_foot_col = Color("#153048")
			mtn_snow_col = Color("#6A8AC4")

	if is_instance_valid(_ocean_shader_mat):
		_ocean_shader_mat.set_shader_parameter("deep_color", deep_col)
		_ocean_shader_mat.set_shader_parameter("shallow_color", shallow_col)
		_ocean_shader_mat.set_shader_parameter("foam_color", foam_col)
		_ocean_shader_mat.set_shader_parameter("sky_reflect_color", sky_refl)
		_ocean_shader_mat.set_shader_parameter("sun_glint_color", glint_col)
		_ocean_shader_mat.set_shader_parameter("sun_dir", sdir)
		_ocean_shader_mat.set_shader_parameter("glitter_intensity", glitter_val)
		_ocean_shader_mat.set_shader_parameter("water_clarity", water_clar)

	if _terrain_shader_mat is ShaderMaterial:
		var tsmat: ShaderMaterial = _terrain_shader_mat as ShaderMaterial
		tsmat.set_shader_parameter("enable_cloud_shadows", 0.0 if theme == "starlight" else 1.0)
		var g_tint := Color(0.76, 1.05, 0.72)
		if theme == "sunset":
			g_tint = Color(0.86, 0.96, 0.68)
		elif theme == "starlight":
			g_tint = Color(0.56, 0.80, 0.74)
		tsmat.set_shader_parameter("ground_tint", g_tint)

	if is_instance_valid(_grass_shader_mat):
		_grass_shader_mat.set_shader_parameter("tip_tint", grass_tip)
		_grass_shader_mat.set_shader_parameter("root_tint", grass_root)

	for le in _lantern_lights:
		var is_lh: bool = bool(le.get("is_lighthouse", false))
		var omni: OmniLight3D = le.get("omni") as OmniLight3D
		if is_instance_valid(omni):
			omni.light_energy = lantern_energy
			omni.omni_range = lantern_range
		var gmat: StandardMaterial3D = le.get("globe_mat") as StandardMaterial3D
		if is_instance_valid(gmat):
			gmat.emission_energy_multiplier = lh_em if is_lh else globe_em
		le["base_energy"] = lantern_energy
		le["base_em"] = lh_em if is_lh else globe_em

	if is_instance_valid(_cloud_mat):
		_cloud_mat.albedo_color = cloud_alb
		_cloud_mat.emission = cloud_em
		_cloud_mat.emission_energy_multiplier = cloud_em_mult

	if is_instance_valid(_mtn_rock_mat):
		_mtn_rock_mat.albedo_color = mtn_rock_col
	if is_instance_valid(_mtn_foot_mat):
		_mtn_foot_mat.albedo_color = mtn_foot_col
	if is_instance_valid(_mtn_snow_mat):
		_mtn_snow_mat.albedo_color = mtn_snow_col

	if is_instance_valid(_sky_rainbow_root):
		_sky_rainbow_root.visible = show_rainbow
	for ri in range(_sky_rainbow_mats.size()):
		var rmat: ShaderMaterial = _sky_rainbow_mats[ri]
		if is_instance_valid(rmat):
			rmat.set_shader_parameter("opacity", rainbow_op if ri == 0 else rainbow_op * 0.48)
			rmat.set_shader_parameter("tint_color", rainbow_tint)

	if is_instance_valid(_pollen_particles) and is_instance_valid(_pollen_mat):
		if theme == "starlight":
			_pollen_particles.emitting = false
			_pollen_particles.visible = false
		elif theme == "sunset":
			_pollen_particles.visible = true
			_pollen_particles.emitting = true
			_pollen_mat.albedo_color = Color(1.0, 0.82, 0.48, 0.84)
		else:
			_pollen_particles.visible = true
			_pollen_particles.emitting = true
			_pollen_mat.albedo_color = Color(1.0, 0.96, 0.78, 0.74)

	if is_instance_valid(_firefly_particles) and is_instance_valid(_firefly_mat):
		if theme == "starlight":
			_firefly_particles.visible = true
			_firefly_particles.emitting = true
			_firefly_particles.amount_ratio = 1.0
			_firefly_mat.emission_energy_multiplier = 2.8
		elif theme == "sunset":
			_firefly_particles.visible = true
			_firefly_particles.emitting = true
			_firefly_particles.amount_ratio = 0.48
			_firefly_mat.emission_energy_multiplier = 2.1
		else:
			_firefly_particles.emitting = false
			_firefly_particles.visible = false


func set_weather(weather: String) -> void:
	_current_weather = weather
	var wet_val: float = 0.72 if (weather == "sunshower" or weather == "rain") else 0.0
	if _terrain_shader_mat is ShaderMaterial:
		(_terrain_shader_mat as ShaderMaterial).set_shader_parameter("wetness", wet_val)


func _make_lantern_post_with_light(accent_col: Color, add_omni: bool = true) -> Node3D:
	var globe_mat := StandardMaterial3D.new()
	globe_mat.albedo_color = Color("#FFFBEB")
	globe_mat.emission_enabled = true
	globe_mat.emission = Color("#FDE68A").lerp(accent_col, 0.22)
	globe_mat.emission_energy_multiplier = 1.0
	globe_mat.roughness = 0.12

	var frame_mat := StandardMaterial3D.new()
	frame_mat.albedo_color = Color("#1E293B")
	frame_mat.metallic = 0.45
	frame_mat.roughness = 0.42

	var stone_mat: StandardMaterial3D = _make_cobble_material(Color("#E2E8F0"))

	var post: Node3D = _instantiate_glb_model("realm_lantern_post", {
		"Mat_Stone": stone_mat,
		"Mat_Frame": frame_mat,
		"Mat_Headlight": globe_mat,
	})
	if post == null:
		post = Node3D.new()
		var pole := MeshInstance3D.new()
		var pm := CylinderMesh.new()
		pm.top_radius = 0.1
		pm.bottom_radius = 0.14
		pm.height = 3.2
		pole.mesh = pm
		pole.material_override = frame_mat
		pole.position.y = 1.6
		post.add_child(pole)
		var bulb := MeshInstance3D.new()
		var bm := SphereMesh.new()
		bm.radius = 0.24
		bm.height = 0.48
		bulb.mesh = bm
		bulb.material_override = globe_mat
		bulb.position = Vector3(0.0, 2.75, 0.96)
		post.add_child(bulb)

	var omni: OmniLight3D = null
	if add_omni:
		omni = OmniLight3D.new()
		omni.name = "LanternLight"
		omni.position = Vector3(0.0, 2.74, 0.96)
		omni.light_color = Color("#FDE68A").lerp(accent_col, 0.18)
		omni.light_energy = 0.25
		omni.omni_range = 11.0
		omni.omni_attenuation = 1.35
		omni.shadow_enabled = false
		omni.distance_fade_enabled = true
		omni.distance_fade_begin = 55.0
		omni.distance_fade_length = 20.0
		post.add_child(omni)

	# Distance culling on lantern geometry
	var _lstack: Array[Node] = [post]
	while not _lstack.is_empty():
		var _ln: Node = _lstack.pop_back()
		if _ln is GeometryInstance3D:
			var _lgi: GeometryInstance3D = _ln as GeometryInstance3D
			_lgi.visibility_range_end = 190.0
			_lgi.visibility_range_end_margin = 22.0
			_lgi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
		for _lc in _ln.get_children():
			_lstack.append(_lc)

	_lantern_lights.append({
		"omni": omni,
		"globe_mat": globe_mat,
		"phase": float(_lantern_lights.size()) * 1.37,
		"is_lighthouse": false,
		"base_energy": 0.25,
		"base_em": 1.0,
	})
	return post


# ---------------------------------------------------------------------------
# Terrain, Archipelago Ocean Lagoon, Sparkle Brook, Roads & Ramps
# ---------------------------------------------------------------------------

func _build_island_terrain() -> void:
	# Indexed 116x116 terrain grid: 13,689 shared vertices (down from ~80,736 unindexed!)
	var grid_n: int = 116
	var stride: int = grid_n + 1
	var step: float = (ISLAND_HALF * 2.0) / float(grid_n)

	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	for iz in range(stride):
		var wz: float = -ISLAND_HALF + float(iz) * step
		for ix in range(stride):
			var wx: float = -ISLAND_HALF + float(ix) * step
			var h: float = _sample_terrain_base_height(wx, wz)
			st.set_color(_terrain_biome_color(wx, wz, h))
			st.set_uv(Vector2(wx, wz) * 0.08)
			st.add_vertex(Vector3(wx, h, wz))

	for iz in range(grid_n):
		for ix in range(grid_n):
			var i00: int = iz * stride + ix
			var i10: int = i00 + 1
			var i01: int = i00 + stride
			var i11: int = i01 + 1

			st.add_index(i00)
			st.add_index(i10)
			st.add_index(i11)

			st.add_index(i00)
			st.add_index(i11)
			st.add_index(i01)

	st.generate_normals()
	var terrain_mesh: ArrayMesh = st.commit()

	var mi := MeshInstance3D.new()
	mi.name = "IslandTerrain"
	mi.mesh = terrain_mesh
	mi.material_override = _make_terrain_material()
	mi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	_world_root.add_child(mi)


func _terrain_biome_color(x: float, z: float, h: float) -> Color:
	# COLOR.r controls shoulder/pebble splat in terrain_multisplat_pbr.gdshader:
	# 1.0 = pure meadow/cliff/shore, lower values = Sparkle Brook pebble riverbed
	var r: float = sqrt(x * x + z * z)
	var shoulder_r: float = 1.0
	var bs: Dictionary = _brook_sample(x, z)
	var bd: float = float(bs["dist"])
	if bd < 3.4 and r <= 86.0:
		var bed_t: float = 1.0 - smoothstep(1.6, 3.4, bd)
		shoulder_r = lerpf(1.0, 0.14, bed_t)
	var g_ch: float = clampf(0.55 + h * 0.05, 0.2, 1.0)
	var b_ch: float = smoothstep(83.5, 89.5, r)
	return Color(shoulder_r, g_ch, b_ch, 1.0)


func _get_realm_centers_array() -> PackedVector2Array:
	var centers := PackedVector2Array()
	if not realms.is_empty():
		for i in range(mini(8, realms.size())):
			var rm: Dictionary = realms[i]
			centers.append(Vector2(float(rm["center_x"]), float(rm["center_z"])))
	else:
		for rdef in _get_realm_definitions():
			var a: float = deg_to_rad(float(rdef["angle_deg"]))
			centers.append(Vector2(snappedf(REALM_ORBIT_RADIUS * sin(a), 0.1), snappedf(REALM_ORBIT_RADIUS * cos(a), 0.1)))
	while centers.size() < 8:
		centers.append(Vector2(9999.0, 9999.0))
	return centers


func _make_terrain_material() -> Material:
	if _terrain_shader_mat != null:
		return _terrain_shader_mat

	var g_alb: Texture2D = _get_pbr_tex("grass", "albedo")
	var g_nrm: Texture2D = _get_pbr_tex("grass", "normal")
	var g_rgh: Texture2D = _get_pbr_tex("grass", "roughness")
	var r_alb: Texture2D = _get_pbr_tex("rock", "albedo")
	var r_nrm: Texture2D = _get_pbr_tex("rock", "normal")
	var r_rgh: Texture2D = _get_pbr_tex("rock", "roughness")
	var s_alb: Texture2D = _get_pbr_tex("stone", "albedo")

	var sh_path := "res://shaders/terrain_multisplat_pbr.gdshader"
	if g_alb != null and g_nrm != null and ResourceLoader.exists(sh_path):
		var sh: Shader = load(sh_path) as Shader
		if sh != null:
			var smat := ShaderMaterial.new()
			smat.shader = sh
			smat.set_shader_parameter("grass_albedo", g_alb)
			smat.set_shader_parameter("grass_normal", g_nrm)
			smat.set_shader_parameter("grass_rough", g_rgh if g_rgh != null else g_alb)
			smat.set_shader_parameter("rock_albedo", r_alb if r_alb != null else g_alb)
			smat.set_shader_parameter("rock_normal", r_nrm if r_nrm != null else g_nrm)
			smat.set_shader_parameter("rock_rough", r_rgh if r_rgh != null else (g_rgh if g_rgh != null else g_alb))
			smat.set_shader_parameter("stone_albedo", s_alb if s_alb != null else g_alb)
			smat.set_shader_parameter("grass_scale", 0.095)
			smat.set_shader_parameter("rock_scale", 0.085)
			smat.set_shader_parameter("stone_scale", 0.135)
			smat.set_shader_parameter("is_canyon", 0.0)
			smat.set_shader_parameter("is_alpine", 0.0)
			smat.set_shader_parameter("snow_height", 99.0)
			smat.set_shader_parameter("water_level", WATER_Y)
			smat.set_shader_parameter("wetness", 0.72 if (_current_weather == "sunshower" or _current_weather == "rain") else 0.0)
			smat.set_shader_parameter("enable_cloud_shadows", 0.0 if _current_atmosphere == "starlight" else 1.0)
			smat.set_shader_parameter("ground_tint", Color(0.76, 1.05, 0.72))
			_terrain_shader_mat = smat
			return smat

	var fb := StandardMaterial3D.new()
	fb.albedo_color = Color("#5CC759")
	fb.roughness = 0.86
	fb.specular = 0.28
	_terrain_shader_mat = fb
	return fb


func _build_ocean_water() -> void:
	# Camera-centered concentric ring / radial-LOD ocean mesh:
	# 1.8-2.0m crisp vertex resolution near the player tapering smoothly to 760m horizon!
	var rings: Array[float] = [
		1.8, 3.6, 5.6, 7.8, 10.2, 13.0, 16.2, 20.0, 24.5, 30.0,
		36.5, 44.0, 53.0, 64.0, 77.0, 93.0, 112.0, 136.0, 165.0,
		200.0, 244.0, 298.0, 364.0, 444.0, 540.0, 645.0, 760.0,
	]
	var angular_segs: int = 72
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	# Vertex 0: center
	st.set_normal(Vector3.UP)
	st.set_uv(Vector2(0.5, 0.5))
	st.add_vertex(Vector3.ZERO)

	for r_idx in range(rings.size()):
		var rad: float = rings[r_idx]
		for a_idx in range(angular_segs):
			var ang: float = TAU * float(a_idx) / float(angular_segs)
			var vx: float = cos(ang) * rad
			var vz: float = sin(ang) * rad
			st.set_normal(Vector3.UP)
			st.set_uv(Vector2(vx * 0.002 + 0.5, vz * 0.002 + 0.5))
			st.add_vertex(Vector3(vx, 0.0, vz))

	# Inner fan around center (clockwise from +Y -> +Y front face)
	for a_idx in range(angular_segs):
		var next_a: int = (a_idx + 1) % angular_segs
		st.add_index(0)
		st.add_index(1 + a_idx)
		st.add_index(1 + next_a)

	# Concentric quad strips between consecutive rings
	for r_idx in range(rings.size() - 1):
		var inner_base: int = 1 + r_idx * angular_segs
		var outer_base: int = 1 + (r_idx + 1) * angular_segs
		for a_idx in range(angular_segs):
			var next_a: int = (a_idx + 1) % angular_segs
			var i_in0: int = inner_base + a_idx
			var i_in1: int = inner_base + next_a
			var i_out0: int = outer_base + a_idx
			var i_out1: int = outer_base + next_a

			st.add_index(i_in0)
			st.add_index(i_out0)
			st.add_index(i_out1)

			st.add_index(i_in0)
			st.add_index(i_out1)
			st.add_index(i_in1)

	var ocean_mesh: ArrayMesh = st.commit()
	ocean_mesh.custom_aabb = AABB(Vector3(-800.0, -8.0, -800.0), Vector3(1600.0, 16.0, 1600.0))

	var mat: Material = null
	var sh_path := "res://shaders/water_archipelago_pbr.gdshader"
	if ResourceLoader.exists(sh_path):
		var sh: Shader = load(sh_path) as Shader
		if sh != null:
			var smat := ShaderMaterial.new()
			smat.shader = sh
			smat.set_shader_parameter("deep_color", Color("#0A4D8C"))
			smat.set_shader_parameter("shallow_color", Color("#1CC2D8"))
			smat.set_shader_parameter("foam_color", Color("#F4FDFF"))
			smat.set_shader_parameter("sky_reflect_color", Color("#70C8FF"))
			smat.set_shader_parameter("sun_glint_color", Color("#FFF6D6"))
			smat.set_shader_parameter("sun_dir", _current_sun_dir.normalized())
			smat.set_shader_parameter("wave_amp", 0.10)
			smat.set_shader_parameter("water_clarity", 1.20)
			smat.set_shader_parameter("glitter_intensity", 1.25)
			_ocean_shader_mat = smat
			mat = smat

	if mat == null:
		var fb := StandardMaterial3D.new()
		fb.albedo_color = Color("#0A4D8C")
		fb.roughness = 0.08
		fb.specular = 0.92
		mat = fb

	var mi := MeshInstance3D.new()
	mi.name = "OceanWater"
	mi.mesh = ocean_mesh
	mi.material_override = mat
	mi.position = Vector3(0.0, WATER_Y, 0.0)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	_ocean_mesh_inst = mi
	_world_root.add_child(mi)


func _build_sparkle_brook() -> void:
	if _brook_pts.size() < 2:
		return
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var half_w: float = 2.18
	var total_len: float = 0.0
	var prev_l := Vector3.ZERO
	var prev_r := Vector3.ZERO
	var prev_u: float = 0.0
	for i in range(_brook_pts.size()):
		var p: Vector2 = _brook_pts[i]
		var tangent := Vector2(1.0, 0.0)
		if i == 0:
			tangent = (_brook_pts[1] - p).normalized()
		elif i == _brook_pts.size() - 1:
			tangent = (p - _brook_pts[i - 1]).normalized()
		else:
			tangent = (_brook_pts[i + 1] - _brook_pts[i - 1]).normalized()
		if i > 0:
			total_len += p.distance_to(_brook_pts[i - 1])
		var perp := Vector2(-tangent.y, tangent.x) * half_w
		var cur_l := Vector3(p.x - perp.x, -0.15, p.y - perp.y)
		var cur_r := Vector3(p.x + perp.x, -0.15, p.y + perp.y)
		var cur_u: float = total_len * 0.25
		if i > 0:
			st.set_uv(Vector2(0.0, prev_u)); st.add_vertex(prev_l)
			st.set_uv(Vector2(1.0, prev_u)); st.add_vertex(prev_r)
			st.set_uv(Vector2(1.0, cur_u)); st.add_vertex(cur_r)

			st.set_uv(Vector2(0.0, prev_u)); st.add_vertex(prev_l)
			st.set_uv(Vector2(1.0, cur_u)); st.add_vertex(cur_r)
			st.set_uv(Vector2(0.0, cur_u)); st.add_vertex(cur_l)
		prev_l = cur_l
		prev_r = cur_r
		prev_u = cur_u
	st.generate_normals()

	var sh := Shader.new()
	sh.code = """
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_disabled, specular_schlick_ggx;

varying vec3 wpos;

void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float flow = UV.y - TIME * 1.15;
	float rip1 = sin(UV.x * 16.0 + flow * 9.0) * 0.5 + 0.5;
	float rip2 = cos(UV.x * 9.0 - flow * 13.0) * 0.5 + 0.5;
	float sparkle = smoothstep(0.84, 0.99, rip1 * rip2 * 1.15);
	float bank = smoothstep(0.36, 0.50, abs(UV.x - 0.5));
	vec3 water_col = mix(vec3(0.08, 0.72, 0.92), vec3(0.34, 0.88, 0.98), rip1 * 0.45);
	water_col = mix(water_col, vec3(0.92, 0.99, 1.0), clamp(sparkle * 0.85 + bank * 0.55, 0.0, 1.0));
	ALBEDO = water_col;
	ALPHA = 0.86;
	ROUGHNESS = 0.08;
	SPECULAR = 0.92;
	EMISSION = vec3(0.18, 0.78, 0.96) * (0.24 + sparkle * 0.65);
}
"""
	var mat := ShaderMaterial.new()
	mat.shader = sh

	var brook_mi := MeshInstance3D.new()
	brook_mi.name = "SparkleBrook"
	brook_mi.mesh = st.commit()
	brook_mi.material_override = mat
	brook_mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_world_root.add_child(brook_mi)


func _build_waterfall_cliff() -> void:
	var wf_root := Node3D.new()
	wf_root.name = "WaterfallCliff"
	wf_root.position = Vector3(-34.0, 0.0, -82.5)
	_world_root.add_child(wf_root)

	var wf_glb := _instantiate_glb_model("waterfall_cliff", {
		"Mat_Rock": _make_rock_pbr_material(Color("#7C8B9E")),
		"Mat_Stone": _make_cobble_material(Color("#CBD5E1")),
	})
	if wf_glb != null:
		wf_glb.scale = Vector3(1.15, 1.05, 1.15)
		wf_root.add_child(wf_glb)
	else:
		var rock_mat := _make_rock_pbr_material(Color("#7C8B9E"))
		var rock_specs: Array[Dictionary] = [
			{"pos": Vector3(-3.8, 3.6, -0.8), "sz": Vector3(5.2, 8.2, 4.6)},
			{"pos": Vector3(3.8, 3.8, -0.8), "sz": Vector3(5.0, 8.6, 4.6)},
			{"pos": Vector3(0.0, 4.2, -2.4), "sz": Vector3(7.6, 9.2, 4.2)},
		]
		for rs in rock_specs:
			var blk := MeshInstance3D.new()
			var bm := BoxMesh.new()
			bm.size = rs["sz"] as Vector3
			blk.mesh = bm
			blk.material_override = rock_mat
			blk.position = rs["pos"] as Vector3
			wf_root.add_child(blk)

	# Animated waterfall curtain overlay for crisp flowing water
	var wf_sh := Shader.new()
	wf_sh.code = """
shader_type spatial;
render_mode blend_mix, cull_disabled, unshaded;

void fragment() {
	float v_scroll = UV.y * 3.0 - TIME * 2.6;
	float streak = sin(UV.x * 26.0 + sin(v_scroll * 2.0) * 1.4) * 0.5 + 0.5;
	float foam = smoothstep(0.70, 1.0, UV.y) + smoothstep(0.65, 0.98, streak) * 0.55;
	vec3 col = mix(vec3(0.20, 0.78, 0.98), vec3(0.95, 0.99, 1.0), clamp(foam, 0.0, 1.0));
	ALBEDO = col;
	ALPHA = 0.82;
}
"""
	var wf_mat := ShaderMaterial.new()
	wf_mat.shader = wf_sh
	var wf_plane := PlaneMesh.new()
	wf_plane.size = Vector2(4.0, 8.2)
	var wf_mi := MeshInstance3D.new()
	wf_mi.mesh = wf_plane
	wf_mi.material_override = wf_mat
	wf_mi.position = Vector3(0.0, 4.2, 2.35)
	wf_mi.rotation.x = PI * 0.5 - 0.14
	wf_root.add_child(wf_mi)

	var pool_mat := StandardMaterial3D.new()
	pool_mat.albedo_color = Color(0.24, 0.82, 0.98, 0.86)
	pool_mat.emission_enabled = true
	pool_mat.emission = Color("#38BDF8")
	pool_mat.emission_energy_multiplier = 0.65
	pool_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	var pool_mi := MeshInstance3D.new()
	var pool_m := CylinderMesh.new()
	pool_m.top_radius = 4.6
	pool_m.bottom_radius = 4.9
	pool_m.height = 0.14
	pool_mi.mesh = pool_m
	pool_mi.material_override = pool_mat
	pool_mi.position = Vector3(0.0, -0.14, 6.2)
	wf_root.add_child(pool_mi)

	# Rising soft waterfall splash mist GPUParticles3D
	var mist := GPUParticles3D.new()
	mist.name = "WaterfallSplashMist"
	mist.position = Vector3(0.0, 0.25, 4.4)
	mist.amount = 42
	mist.lifetime = 1.85
	mist.preprocess = 1.0
	mist.visibility_aabb = AABB(Vector3(-8.0, -2.0, -8.0), Vector3(16.0, 12.0, 16.0))
	mist.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	var mist_pm := ParticleProcessMaterial.new()
	mist_pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	mist_pm.emission_box_extents = Vector3(2.8, 0.4, 1.8)
	mist_pm.direction = Vector3(0.0, 1.0, 0.35)
	mist_pm.spread = 38.0
	mist_pm.initial_velocity_min = 1.4
	mist_pm.initial_velocity_max = 3.2
	mist_pm.gravity = Vector3(0.0, -0.55, 0.0)
	mist_pm.scale_min = 1.0
	mist_pm.scale_max = 2.4
	var mist_grad := Gradient.new()
	mist_grad.add_point(0.0, Color(0.92, 0.98, 1.0, 0.0))
	mist_grad.add_point(0.22, Color(0.94, 0.99, 1.0, 0.44))
	mist_grad.add_point(1.0, Color(0.92, 0.98, 1.0, 0.0))
	var mist_gt := GradientTexture1D.new()
	mist_gt.gradient = mist_grad
	mist_pm.color_ramp = mist_gt
	mist.process_material = mist_pm

	var mist_mesh := SphereMesh.new()
	mist_mesh.radius = 0.44
	mist_mesh.height = 0.74
	mist_mesh.radial_segments = 8
	mist_mesh.rings = 4
	var mist_mat := StandardMaterial3D.new()
	mist_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mist_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mist_mat.vertex_color_use_as_albedo = true
	mist_mat.albedo_color = Color(0.94, 0.99, 1.0, 0.36)
	mist_mesh.material = mist_mat
	mist.draw_pass_1 = mist_mesh
	wf_root.add_child(mist)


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

	_add_path_strip(Vector3(0.0, 0.035, -75.0), Vector3(0.0, 0.035, 68.0), 6.2, road_mat)
	_add_path_strip(Vector3(-64.0, 0.035, 0.0), Vector3(64.0, 0.035, 0.0), 6.2, road_mat)

	for spec in NPC_SPECS:
		var np: Vector3 = spec["pos"] as Vector3
		var dir: Vector3 = Vector3(np.x, 0.0, np.z).normalized()
		var ring_edge: Vector3 = dir * RING_RADIUS
		_add_path_strip(Vector3(ring_edge.x, 0.035, ring_edge.z), Vector3(np.x, 0.035, np.z), 4.4, road_mat)
		var pad_m := CylinderMesh.new()
		pad_m.top_radius = 4.6
		pad_m.bottom_radius = 4.9
		pad_m.height = 0.08
		var pad_mi := MeshInstance3D.new()
		pad_mi.mesh = pad_m
		pad_mi.material_override = plaza_mat
		pad_mi.position = Vector3(np.x, 0.03, np.z)
		_world_root.add_child(pad_mi)


func _add_path_strip(a: Vector3, b: Vector3, width: float, mat: Material, parent_node: Node3D = null) -> void:
	var delta := Vector3(b.x - a.x, 0.0, b.z - a.z)
	var length: float = delta.length()
	if length < 0.5:
		return
	var mid := Vector3((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5)
	var bm := BoxMesh.new()
	bm.size = Vector3(width, 0.06, length)
	var mi := MeshInstance3D.new()
	mi.mesh = bm
	mi.material_override = mat
	mi.position = mid
	mi.rotation.y = atan2(delta.x, delta.z)
	mi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	var target_parent: Node3D = parent_node if is_instance_valid(parent_node) else _world_root
	target_parent.add_child(mi)


func _build_bridges() -> void:
	var wood_mat := StandardMaterial3D.new()
	wood_mat.albedo_color = Color("#B87A3D")
	wood_mat.roughness = 0.68
	var w_alb: Texture2D = _get_pbr_tex("wood", "albedo")
	if w_alb != null:
		wood_mat.albedo_texture = w_alb

	var rail_mat := StandardMaterial3D.new()
	rail_mat.albedo_color = Color("#7C4D25")
	rail_mat.roughness = 0.72

	var stone_mat := _make_cobble_material(Color("#CBD5E1"))
	var green_trim_mat := StandardMaterial3D.new()
	green_trim_mat.albedo_color = Color("#43A047")
	green_trim_mat.roughness = 0.35

	for bcfg in _bridges:
		var bid: String = str(bcfg["id"])
		var bkind: String = str(bcfg["kind"])
		var center: Vector3 = bcfg["center"] as Vector3
		var fwd: Vector3 = bcfg["fwd"] as Vector3
		var hw: float = float(bcfg["half_w"])
		var hl: float = float(bcfg["half_len"])
		var ah: float = float(bcfg["arch_h"])

		var root := Node3D.new()
		root.name = "Bridge_%s" % bid
		root.position = center
		root.rotation.y = atan2(fwd.x, fwd.z)
		_world_root.add_child(root)

		if bkind == "stone-four":
			_four_bridge_root = root
			root.visible = false
		elif bkind == "rainbow-seven":
			_seven_bridge_root = root
			root.visible = false

		var segs: int = 10
		for si in range(segs):
			var u0: float = lerpf(-1.0, 1.0, float(si) / float(segs))
			var u1: float = lerpf(-1.0, 1.0, float(si + 1) / float(segs))
			var uc: float = (u0 + u1) * 0.5
			var zc: float = uc * hl
			var yc: float = (1.0 - uc * uc) * ah + 0.02
			var seg_len: float = (hl * 2.0) / float(segs) + 0.08
			var slope_ang: float = -atan2(-2.0 * uc * ah, hl)

			var plank := MeshInstance3D.new()
			var pm := BoxMesh.new()
			pm.size = Vector3(hw * 2.0, 0.24, seg_len)
			plank.mesh = pm
			if bkind == "rainbow-seven":
				var r_col: Color = RAINBOW_COLORS[si % RAINBOW_COLORS.size()]
				var rm := StandardMaterial3D.new()
				rm.albedo_color = r_col
				rm.emission_enabled = true
				rm.emission = r_col
				rm.emission_energy_multiplier = 0.35
				rm.roughness = 0.25
				plank.material_override = rm
			elif bkind == "stone-four":
				plank.material_override = stone_mat
			else:
				plank.material_override = wood_mat
			plank.position = Vector3(0.0, yc, zc)
			plank.rotation.x = slope_ang
			root.add_child(plank)

		for side_s in [-1.0, 1.0]:
			var sx: float = side_s * (hw - 0.14)
			for pi in range(5):
				var pu: float = lerpf(-0.92, 0.92, float(pi) / 4.0)
				var py: float = (1.0 - pu * pu) * ah
				var post := MeshInstance3D.new()
				var pbm := BoxMesh.new()
				pbm.size = Vector3(0.28, 0.95, 0.28)
				post.mesh = pbm
				post.material_override = green_trim_mat if bkind == "stone-four" else rail_mat
				post.position = Vector3(sx, py + 0.45, pu * hl)
				root.add_child(post)

			var rail := MeshInstance3D.new()
			var rbm := BoxMesh.new()
			rbm.size = Vector3(0.18, 0.16, hl * 1.92)
			rail.mesh = rbm
			rail.material_override = green_trim_mat if bkind == "stone-four" else rail_mat
			rail.position = Vector3(sx, ah * 0.76 + 0.72, 0.0)
			root.add_child(rail)


func _build_stunt_ramps() -> void:
	var deck_mat := StandardMaterial3D.new()
	deck_mat.albedo_color = Color("#FF9800")
	deck_mat.roughness = 0.32
	deck_mat.clearcoat_enabled = true
	deck_mat.clearcoat = 0.75

	var glow_mat := StandardMaterial3D.new()
	glow_mat.albedo_color = Color("#FACC15")
	glow_mat.emission_enabled = true
	glow_mat.emission = Color("#FACC15")
	glow_mat.emission_energy_multiplier = 2.0

	for rcfg in ramps:
		var center: Vector3 = rcfg["center"] as Vector3
		var base_y: float = float(rcfg.get("base_y", 0.0))
		var hw: float = float(rcfg["half_w"])
		var hl: float = float(rcfg["half_len"])
		var rh: float = float(rcfg["height"])
		var yaw: float = float(rcfg["yaw"])

		var ramp_node := Node3D.new()
		ramp_node.position = Vector3(center.x, base_y, center.z)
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

			st.add_vertex(Vector3(-hw, y0, z0))
			st.add_vertex(Vector3(hw, y0, z0))
			st.add_vertex(Vector3(hw, y1, z1))
			st.add_vertex(Vector3(-hw, y0, z0))
			st.add_vertex(Vector3(hw, y1, z1))
			st.add_vertex(Vector3(-hw, y1, z1))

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
# Scenic Landmarks & Hub Props
# ---------------------------------------------------------------------------

func _build_golden_fountain() -> void:
	var f_root := Node3D.new()
	f_root.name = "GoldenFountain"
	f_root.position = FOUNTAIN_POS
	_world_root.add_child(f_root)

	var stone_mat: StandardMaterial3D = _make_cobble_material(Color("#F4F7FC"))
	stone_mat.roughness = 0.36
	var gold_mat := StandardMaterial3D.new()
	gold_mat.albedo_color = Color("#FACC15")
	gold_mat.metallic = 0.88
	gold_mat.roughness = 0.16
	gold_mat.emission_enabled = true
	gold_mat.emission = Color("#F59E0B")
	gold_mat.emission_energy_multiplier = 0.38

	var pool_mat := StandardMaterial3D.new()
	pool_mat.albedo_color = Color("#38BDF8")
	pool_mat.roughness = 0.06
	pool_mat.metallic = 0.12
	pool_mat.emission_enabled = true
	pool_mat.emission = Color("#0284C7")
	pool_mat.emission_energy_multiplier = 0.55

	var fountain_glb: Node3D = _instantiate_glb_model("golden_fountain_hero", {
		"Mat_Stone": stone_mat,
		"Mat_Gold": gold_mat,
	})
	if fountain_glb != null:
		fountain_glb.name = "GoldenFountainHeroGLB"
		f_root.add_child(fountain_glb)
	else:
		var rim := MeshInstance3D.new()
		var rm := TorusMesh.new()
		rm.inner_radius = 4.0
		rm.outer_radius = 5.1
		rim.mesh = rm
		rim.material_override = stone_mat
		rim.position.y = 0.42
		f_root.add_child(rim)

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

	# Sparkling tiered water discs inside the carved marble basins
	var pool := MeshInstance3D.new()
	var pm := CylinderMesh.new()
	pm.top_radius = 4.18
	pm.bottom_radius = 4.18
	pm.height = 0.16
	pool.mesh = pm
	pool.material_override = pool_mat
	pool.position.y = 0.56
	pool.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	f_root.add_child(pool)

	var upper_pool := MeshInstance3D.new()
	var upm := CylinderMesh.new()
	upm.top_radius = 1.92
	upm.bottom_radius = 1.92
	upm.height = 0.10
	upper_pool.mesh = upm
	upper_pool.material_override = pool_mat
	upper_pool.position.y = 2.52
	upper_pool.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	f_root.add_child(upper_pool)

	# Sparkling water-droplet fountain arc GPUParticles3D
	var f_spray := GPUParticles3D.new()
	f_spray.name = "FountainSparkleDroplets"
	f_spray.position = Vector3(0.0, 2.75, 0.0)
	f_spray.amount = 64
	f_spray.lifetime = 1.35
	f_spray.preprocess = 1.0
	f_spray.visibility_aabb = AABB(Vector3(-7.0, -3.5, -7.0), Vector3(14.0, 9.0, 14.0))
	f_spray.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	var f_pm := ParticleProcessMaterial.new()
	f_pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_RING
	f_pm.emission_ring_radius = 0.65
	f_pm.emission_ring_inner_radius = 0.18
	f_pm.emission_ring_height = 0.18
	f_pm.emission_ring_axis = Vector3(0.0, 1.0, 0.0)
	f_pm.direction = Vector3(0.0, 1.0, 0.0)
	f_pm.spread = 36.0
	f_pm.initial_velocity_min = 2.4
	f_pm.initial_velocity_max = 4.2
	f_pm.gravity = Vector3(0.0, -6.2, 0.0)
	f_pm.scale_min = 0.65
	f_pm.scale_max = 1.35
	f_spray.process_material = f_pm

	var drop_mesh := SphereMesh.new()
	drop_mesh.radius = 0.09
	drop_mesh.height = 0.16
	drop_mesh.radial_segments = 6
	drop_mesh.rings = 4
	var drop_mat := StandardMaterial3D.new()
	drop_mat.albedo_color = Color("#E0F9FF")
	drop_mat.emission_enabled = true
	drop_mat.emission = Color("#7DD3FC")
	drop_mat.emission_energy_multiplier = 1.35
	drop_mat.roughness = 0.08
	drop_mesh.material = drop_mat
	f_spray.draw_pass_1 = drop_mesh
	f_root.add_child(f_spray)

	_fountain_crystal = Node3D.new()
	_fountain_crystal.position = Vector3(0.0, 4.45, 0.0)
	f_root.add_child(_fountain_crystal)

	var crystal_mat := StandardMaterial3D.new()
	crystal_mat.albedo_color = Color("#FEF08A")
	crystal_mat.emission_enabled = true
	crystal_mat.emission = Color("#FACC15")
	crystal_mat.emission_energy_multiplier = 2.2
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
	gem.mesh = NumberblockBuilder._get_rounded_cube_mesh(0.95, 0.16)
	gem.material_override = crystal_mat
	gem.rotation = Vector3(0.7, 0.6, 0.7)
	_fountain_crystal.add_child(gem)

	# 4 Cozy Forward+ Plaza Lantern Posts flanking Fountain Plaza
	for li in range(4):
		var la: float = float(li) * PI * 0.5 + PI * 0.25
		var lpost := _make_lantern_post_with_light(Color("#FACC15"), true)
		lpost.position = Vector3(cos(la) * 14.2, 0.0, sin(la) * 14.2)
		lpost.rotation.y = atan2(-cos(la), -sin(la))
		_world_root.add_child(lpost)


func _build_morph_pad() -> void:
	var m_root := Node3D.new()
	m_root.name = "MagicMorphPad"
	m_root.position = MORPH_PAD_POS
	_world_root.add_child(m_root)

	var base_mat: StandardMaterial3D = _make_cobble_material(Color("#334155"))
	base_mat.roughness = 0.42
	base_mat.metallic = 0.22
	var gold_trim := StandardMaterial3D.new()
	gold_trim.albedo_color = Color("#FACC15")
	gold_trim.metallic = 0.86
	gold_trim.roughness = 0.18
	var arcane_glow := StandardMaterial3D.new()
	arcane_glow.albedo_color = Color("#7DD3FC")
	arcane_glow.emission_enabled = true
	arcane_glow.emission = Color("#38BDF8")
	arcane_glow.emission_energy_multiplier = 1.65
	arcane_glow.roughness = 0.12

	var morph_glb: Node3D = _instantiate_glb_model("morph_pad_hero", {
		"Mat_Stone": base_mat,
		"Mat_Gold": gold_trim,
		"Mat_Glow": arcane_glow,
	})
	if morph_glb != null:
		morph_glb.name = "MorphPadHeroGLB"
		m_root.add_child(morph_glb)
	else:
		var dais := MeshInstance3D.new()
		var dm := CylinderMesh.new()
		dm.top_radius = 4.4
		dm.bottom_radius = 4.8
		dm.height = 0.52
		dais.mesh = dm
		dais.material_override = base_mat
		dais.position.y = 0.26
		m_root.add_child(dais)

	for i in range(RAINBOW_COLORS.size()):
		var col: Color = RAINBOW_COLORS[i]
		var r_mat := StandardMaterial3D.new()
		r_mat.albedo_color = col
		r_mat.emission_enabled = true
		r_mat.emission = col
		r_mat.emission_energy_multiplier = 1.65
		r_mat.roughness = 0.18

		var ring_m := TorusMesh.new()
		var rad: float = 0.92 + float(i) * 0.45
		ring_m.inner_radius = rad
		ring_m.outer_radius = rad + 0.14
		var ring_mi := MeshInstance3D.new()
		ring_mi.mesh = ring_m
		ring_mi.material_override = r_mat
		ring_mi.position.y = 0.54
		ring_mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		m_root.add_child(ring_mi)
		_morph_rings.append(ring_mi)

	# Gentle rising rainbow sparkle GPUParticles3D on Magic Morph Pad
	var m_sparks := GPUParticles3D.new()
	m_sparks.name = "MorphPadRainbowSparkles"
	m_sparks.position = Vector3(0.0, 0.64, 0.0)
	m_sparks.amount = 54
	m_sparks.lifetime = 2.4
	m_sparks.preprocess = 1.2
	m_sparks.visibility_aabb = AABB(Vector3(-6.0, -1.0, -6.0), Vector3(12.0, 8.0, 12.0))
	m_sparks.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	var m_pm := ParticleProcessMaterial.new()
	m_pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_RING
	m_pm.emission_ring_radius = 3.55
	m_pm.emission_ring_inner_radius = 0.75
	m_pm.emission_ring_height = 0.24
	m_pm.emission_ring_axis = Vector3(0.0, 1.0, 0.0)
	m_pm.direction = Vector3(0.0, 1.0, 0.0)
	m_pm.spread = 18.0
	m_pm.initial_velocity_min = 0.65
	m_pm.initial_velocity_max = 1.55
	m_pm.gravity = Vector3(0.0, 0.15, 0.0)
	m_pm.scale_min = 0.55
	m_pm.scale_max = 1.25
	var rb_grad := Gradient.new()
	rb_grad.add_point(0.0, Color("#FF5252"))
	rb_grad.add_point(0.22, Color("#FACC15"))
	rb_grad.add_point(0.46, Color("#43A047"))
	rb_grad.add_point(0.70, Color("#29B6F6"))
	rb_grad.add_point(1.0, Color("#C084FC"))
	var rb_gt := GradientTexture1D.new()
	rb_gt.gradient = rb_grad
	m_pm.color_ramp = rb_gt
	m_sparks.process_material = m_pm

	var sp_mesh := SphereMesh.new()
	sp_mesh.radius = 0.075
	sp_mesh.height = 0.15
	sp_mesh.radial_segments = 6
	sp_mesh.rings = 4
	var sp_mat := StandardMaterial3D.new()
	sp_mat.vertex_color_use_as_albedo = true
	sp_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	sp_mat.albedo_color = Color("#FFFFFF")
	sp_mesh.material = sp_mat
	m_sparks.draw_pass_1 = sp_mesh
	m_root.add_child(m_sparks)

	_morph_star = Node3D.new()
	_morph_star.position = Vector3(0.0, 2.45, 0.0)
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
	lbl.position = Vector3(0.0, 3.85, 0.0)
	m_root.add_child(lbl)


func _build_landmarks() -> void:
	# 1. Seven's Rainbow Spire & Overlook Arch near (-52, -62)
	var arch_pos := Vector3(-52.0, 0.0, -68.5)
	var arch_root := Node3D.new()
	arch_root.name = "RainbowOverlookArch"
	arch_root.position = arch_pos
	arch_root.rotation.y = 0.65
	_world_root.add_child(arch_root)

	var rb_glb := _instantiate_glb_model("rainbow_arch_prop")
	if rb_glb != null:
		rb_glb.scale = Vector3.ONE * 0.92
		arch_root.add_child(rb_glb)
	else:
		for b_idx in range(RAINBOW_COLORS.size()):
			var col: Color = RAINBOW_COLORS[b_idx]
			var b_mat := StandardMaterial3D.new()
			b_mat.albedo_color = col
			b_mat.emission_enabled = true
			b_mat.emission = col
			b_mat.emission_energy_multiplier = 0.65
			var rad: float = 6.8 - float(b_idx) * 0.42
			for s in range(16):
				var a: float = lerpf(0.08, PI - 0.08, float(s) / 15.0)
				var cube := MeshInstance3D.new()
				var bm := BoxMesh.new()
				bm.size = Vector3(0.95, 0.48, 0.95)
				cube.mesh = bm
				cube.material_override = b_mat
				cube.position = Vector3(cos(a) * rad, sin(a) * rad + 0.8, 0.0)
				cube.rotation.z = a - PI * 0.5
				arch_root.add_child(cube)

	var spire_root := Node3D.new()
	spire_root.name = "SevenRainbowSpire"
	spire_root.position = Vector3(-60.0, sample_ground_height(-60.0, -68.0), -68.0)
	_world_root.add_child(spire_root)
	for ti in range(7):
		var sp_col: Color = RAINBOW_COLORS[ti]
		var sp_mat := StandardMaterial3D.new()
		sp_mat.albedo_color = sp_col
		sp_mat.emission_enabled = true
		sp_mat.emission = sp_col
		sp_mat.emission_energy_multiplier = 0.55
		sp_mat.roughness = 0.16
		var tier := MeshInstance3D.new()
		var tm := CylinderMesh.new()
		var tr_rad: float = 1.65 - float(ti) * 0.18
		tm.top_radius = tr_rad * 0.88
		tm.bottom_radius = tr_rad
		tm.height = 0.92
		tm.radial_segments = 6
		tier.mesh = tm
		tier.material_override = sp_mat
		tier.position.y = 0.46 + float(ti) * 0.88
		spire_root.add_child(tier)

	# 2. Six's Dice Pavilion & Giant Die near (66, -24)
	var dice_root := Node3D.new()
	dice_root.name = "DicePlazaPavilion"
	dice_root.position = Vector3(72.0, 0.0, -28.0)
	_world_root.add_child(dice_root)

	var plinth := MeshInstance3D.new()
	var pl_m := CylinderMesh.new()
	pl_m.top_radius = 4.2
	pl_m.bottom_radius = 4.6
	pl_m.height = 0.65
	pl_m.radial_segments = 8
	plinth.mesh = pl_m
	plinth.material_override = _make_cobble_material(Color("#EDE9FE"))
	plinth.position.y = 0.32
	dice_root.add_child(plinth)

	var pav_col_mat := StandardMaterial3D.new()
	pav_col_mat.albedo_color = Color("#FFFFFF")
	pav_col_mat.roughness = 0.32
	var pav_roof_mat := StandardMaterial3D.new()
	pav_roof_mat.albedo_color = Color("#7E57C2")
	pav_roof_mat.roughness = 0.28
	for pi in range(6):
		var pa: float = float(pi) * TAU / 6.0
		var col_p := MeshInstance3D.new()
		var cm := CylinderMesh.new()
		cm.top_radius = 0.22
		cm.bottom_radius = 0.26
		cm.height = 4.8
		col_p.mesh = cm
		col_p.material_override = pav_col_mat
		col_p.position = Vector3(cos(pa) * 3.7, 2.7, sin(pa) * 3.7)
		dice_root.add_child(col_p)
	var pav_dome := MeshInstance3D.new()
	var pdm := CylinderMesh.new()
	pdm.top_radius = 0.4
	pdm.bottom_radius = 4.6
	pdm.height = 1.9
	pdm.radial_segments = 6
	pav_dome.mesh = pdm
	pav_dome.material_override = pav_roof_mat
	pav_dome.position.y = 5.95
	dice_root.add_child(pav_dome)

	_dice_sculpture_die = _create_giant_die_mesh(Color("#7E57C2"))
	_dice_sculpture_die.position.y = 2.35
	_dice_sculpture_die.rotation = Vector3(0.28, 0.62, 0.22)
	dice_root.add_child(_dice_sculpture_die)

	# 3. Five's Starlight Concert Stage + 3 Luminous Musical Bounce Pads near (-64, -10)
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

	_five_spotlights_root = Node3D.new()
	_five_spotlights_root.name = "FiveSpotlights"
	_five_spotlights_root.visible = false
	stage_root.add_child(_five_spotlights_root)
	var spot_mat := StandardMaterial3D.new()
	spot_mat.albedo_color = Color(0.98, 0.85, 0.25, 0.32)
	spot_mat.emission_enabled = true
	spot_mat.emission = Color("#FACC15")
	spot_mat.emission_energy_multiplier = 1.6
	spot_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	spot_mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	for sp_x in [-3.4, 0.0, 3.4]:
		var cone_m := CylinderMesh.new()
		cone_m.top_radius = 0.25
		cone_m.bottom_radius = 2.1
		cone_m.height = 5.4
		var cone := MeshInstance3D.new()
		cone.mesh = cone_m
		cone.material_override = spot_mat
		cone.position = Vector3(sp_x, 3.1, -1.0)
		cone.rotation.x = -0.35
		_five_spotlights_root.add_child(cone)

	# 3 Luminous Musical Bounce Pads in front of Starlight Stage
	var pad_coords: Array[Vector3] = [
		Vector3(-57.5, 0.0, -15.5),
		Vector3(-55.0, 0.0, -10.0),
		Vector3(-57.5, 0.0, -4.5),
	]
	var pad_cols: Array[Color] = [Color("#29B6F6"), Color("#FACC15"), Color("#EC407A")]
	for bi in range(pad_coords.size()):
		var bp: Vector3 = pad_coords[bi]
		_spawn_bounce_pad(bp.x, bp.z, pad_cols[bi], float(bi) * 1.4, _world_root)

	# 4. Ten's Rocket Launchpad & 3D Rocket near (46, -68)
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

	_ten_rocket_vessel = Node3D.new()
	_ten_rocket_vessel.name = "RocketVessel"
	rkt_root.add_child(_ten_rocket_vessel)

	var body := MeshInstance3D.new()
	var rbm := CylinderMesh.new()
	rbm.top_radius = 1.05
	rbm.bottom_radius = 1.25
	rbm.height = 4.8
	body.mesh = rbm
	body.material_override = white_mat
	body.position.y = 2.8
	_ten_rocket_vessel.add_child(body)

	var nose := MeshInstance3D.new()
	var nm := CylinderMesh.new()
	nm.top_radius = 0.05
	nm.bottom_radius = 1.12
	nm.height = 2.0
	nose.mesh = nm
	nose.material_override = red_mat
	nose.position.y = 6.2
	_ten_rocket_vessel.add_child(nose)

	for fi in range(3):
		var fang: float = float(fi) * TAU / 3.0
		var fin := MeshInstance3D.new()
		var fm := BoxMesh.new()
		fm.size = Vector3(0.24, 1.8, 1.3)
		fin.mesh = fm
		fin.material_override = red_mat
		fin.position = Vector3(sin(fang) * 1.25, 1.3, cos(fang) * 1.25)
		fin.rotation.y = fang
		_ten_rocket_vessel.add_child(fin)

	_ten_flames_root = Node3D.new()
	_ten_flames_root.visible = false
	_ten_rocket_vessel.add_child(_ten_flames_root)
	var flame_mat := StandardMaterial3D.new()
	flame_mat.albedo_color = Color("#FF9800")
	flame_mat.emission_enabled = true
	flame_mat.emission = Color("#FACC15")
	flame_mat.emission_energy_multiplier = 3.0
	var fl_cone_m := CylinderMesh.new()
	fl_cone_m.top_radius = 0.92
	fl_cone_m.bottom_radius = 0.06
	fl_cone_m.height = 2.6
	var fl_cone := MeshInstance3D.new()
	fl_cone.mesh = fl_cone_m
	fl_cone.material_override = flame_mat
	fl_cone.position.y = -0.8
	_ten_flames_root.add_child(fl_cone)

	_ten_launch_ring = MeshInstance3D.new()
	var lrm := TorusMesh.new()
	lrm.inner_radius = 3.0
	lrm.outer_radius = 3.6
	var lrm_mat := StandardMaterial3D.new()
	lrm_mat.albedo_color = Color("#FACC15")
	lrm_mat.emission_enabled = true
	lrm_mat.emission = Color("#FF9800")
	lrm_mat.emission_energy_multiplier = 2.4
	_ten_launch_ring.mesh = lrm
	_ten_launch_ring.material_override = lrm_mat
	_ten_launch_ring.position.y = 0.45
	_ten_launch_ring.visible = false
	rkt_root.add_child(_ten_launch_ring)

	# 5. Three's Big Top Tent near (-46, 52) using realm_gazebo_tent.glb
	var tent_root := Node3D.new()
	tent_root.name = "ThreeBigTopTent"
	tent_root.position = Vector3(-55.0, 0.0, 58.0)
	_world_root.add_child(tent_root)

	var yel_mat := StandardMaterial3D.new()
	yel_mat.albedo_color = Color("#FDD835")
	yel_mat.roughness = 0.35
	var tent_glb := _instantiate_glb_model("realm_gazebo_tent", {
		"Mat_Body": red_mat,
		"Mat_Stripe": yel_mat,
	})
	if tent_glb != null:
		tent_glb.scale = Vector3.ONE * 0.92
		tent_root.add_child(tent_glb)
	else:
		var tent_base := MeshInstance3D.new()
		var tbm := CylinderMesh.new()
		tbm.top_radius = 4.4
		tbm.bottom_radius = 4.8
		tbm.height = 2.6
		tent_base.mesh = tbm
		tent_base.material_override = white_mat
		tent_base.position.y = 1.3
		tent_root.add_child(tent_base)

	_three_banners_root = Node3D.new()
	_three_banners_root.name = "ThreeBanners"
	_three_banners_root.visible = false
	tent_root.add_child(_three_banners_root)
	var ring_gold_mat := StandardMaterial3D.new()
	ring_gold_mat.albedo_color = Color("#FACC15")
	ring_gold_mat.emission_enabled = true
	ring_gold_mat.emission = Color("#F59E0B")
	ring_gold_mat.emission_energy_multiplier = 1.6
	for ri in range(3):
		var jr := MeshInstance3D.new()
		var jrm := TorusMesh.new()
		jrm.inner_radius = 0.48
		jrm.outer_radius = 0.62
		jr.mesh = jrm
		jr.material_override = ring_gold_mat
		jr.position = Vector3(cos(float(ri) * TAU / 3.0) * 3.8, 6.4, sin(float(ri) * TAU / 3.0) * 3.8)
		_three_banners_root.add_child(jr)
		_three_rings.append(jr)

	# 6. Four's Square Fort near (56, 36)
	var fort_root := Node3D.new()
	fort_root.name = "FourSquareFort"
	fort_root.position = Vector3(64.0, 0.0, 42.0)
	_world_root.add_child(fort_root)
	var green_fort_mat := StandardMaterial3D.new()
	green_fort_mat.albedo_color = Color("#43A047")
	green_fort_mat.roughness = 0.42
	var ivory_mat := _make_cobble_material(Color("#F1F5F9"))
	var fort_base := MeshInstance3D.new()
	var fbm := BoxMesh.new()
	fbm.size = Vector3(6.8, 3.2, 6.8)
	fort_base.mesh = fbm
	fort_base.material_override = ivory_mat
	fort_base.position.y = 1.6
	fort_root.add_child(fort_base)
	for cx in [-3.1, 3.1]:
		for cz in [-3.1, 3.1]:
			var tower := MeshInstance3D.new()
			var twm := BoxMesh.new()
			twm.size = Vector3(1.5, 4.8, 1.5)
			tower.mesh = twm
			tower.material_override = green_fort_mat
			tower.position = Vector3(cx, 2.4, cz)
			fort_root.add_child(tower)

	# 7. Twelve's Rectangle Conservatory near (0, -76)
	var cons_root := Node3D.new()
	cons_root.name = "TwelveConservatory"
	cons_root.position = Vector3(0.0, 0.0, -84.0)
	_world_root.add_child(cons_root)
	var orange_mat := StandardMaterial3D.new()
	orange_mat.albedo_color = Color("#FB8C00")
	orange_mat.roughness = 0.30
	var glass_mat := StandardMaterial3D.new()
	glass_mat.albedo_color = Color(0.75, 0.94, 1.0, 0.45)
	glass_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	glass_mat.roughness = 0.10
	for px in [-4.5, -1.5, 1.5, 4.5]:
		var col_c := MeshInstance3D.new()
		var ccm := BoxMesh.new()
		ccm.size = Vector3(0.72, 4.6, 0.72)
		col_c.mesh = ccm
		col_c.material_override = orange_mat if absf(px) > 2.0 else white_mat
		col_c.position = Vector3(px, 2.3, 0.0)
		cons_root.add_child(col_c)
	var roof_c := MeshInstance3D.new()
	var rcm := BoxMesh.new()
	rcm.size = Vector3(10.6, 0.55, 4.2)
	roof_c.mesh = rcm
	roof_c.material_override = orange_mat
	roof_c.position = Vector3(0.0, 4.85, 0.0)
	cons_root.add_child(roof_c)
	var glass_panel := MeshInstance3D.new()
	var gpm := BoxMesh.new()
	gpm.size = Vector3(9.4, 3.8, 3.4)
	glass_panel.mesh = gpm
	glass_panel.material_override = glass_mat
	glass_panel.position = Vector3(0.0, 2.5, 0.0)
	cons_root.add_child(glass_panel)

	_twelve_blooms_root = Node3D.new()
	_twelve_blooms_root.name = "TwelveArrayBlooms"
	_twelve_blooms_root.visible = false
	cons_root.add_child(_twelve_blooms_root)
	var bloom_mat := StandardMaterial3D.new()
	bloom_mat.albedo_color = Color("#FACC15")
	bloom_mat.emission_enabled = true
	bloom_mat.emission = Color("#FB8C00")
	bloom_mat.emission_energy_multiplier = 2.0
	for bi in range(6):
		var bx: float = lerpf(-5.2, 5.2, float(bi) / 5.0)
		var bl := Node3D.new()
		bl.position = Vector3(bx, 0.4, 2.8)
		_twelve_blooms_root.add_child(bl)
		var stem := MeshInstance3D.new()
		var stm := CylinderMesh.new()
		stm.top_radius = 0.08
		stm.bottom_radius = 0.10
		stm.height = 1.4
		stem.mesh = stm
		stem.material_override = green_fort_mat
		stem.position.y = 0.7
		bl.add_child(stem)
		var flower := MeshInstance3D.new()
		var flm := SphereMesh.new()
		flm.radius = 0.52
		flm.height = 0.52
		flower.mesh = flm
		flower.material_override = bloom_mat
		flower.position.y = 1.55
		bl.add_child(flower)
		_twelve_blooms.append(bl)


func _create_giant_die_mesh(die_col: Color) -> MeshInstance3D:
	var die_mat := StandardMaterial3D.new()
	die_mat.albedo_color = die_col
	die_mat.clearcoat_enabled = true
	die_mat.clearcoat = 0.85
	die_mat.roughness = 0.18
	var die_mi := MeshInstance3D.new()
	var dm := BoxMesh.new()
	dm.size = Vector3(2.3, 2.3, 2.3)
	die_mi.mesh = dm
	die_mi.material_override = die_mat

	var pip_mat := StandardMaterial3D.new()
	pip_mat.albedo_color = Color("#FFFFFF")
	pip_mat.emission_enabled = true
	pip_mat.emission = Color("#FFFFFF")
	pip_mat.emission_energy_multiplier = 0.55

	# Place pips on all 4 vertical faces (1, 2, 4, 6) + top (5)
	var pip_m := SphereMesh.new()
	pip_m.radius = 0.18
	pip_m.height = 0.36
	# Front (+Z): 6 pips
	for px in [-0.54, 0.54]:
		for py in [-0.62, 0.0, 0.62]:
			var p6 := MeshInstance3D.new()
			p6.mesh = pip_m; p6.material_override = pip_mat
			p6.position = Vector3(px, py, 1.14)
			die_mi.add_child(p6)
	# Back (-Z): 1 pip
	var p1 := MeshInstance3D.new()
	p1.mesh = pip_m; p1.material_override = pip_mat
	p1.position = Vector3(0.0, 0.0, -1.14)
	die_mi.add_child(p1)
	# Right (+X): 4 pips
	for py in [-0.54, 0.54]:
		for pz in [-0.54, 0.54]:
			var p4 := MeshInstance3D.new()
			p4.mesh = pip_m; p4.material_override = pip_mat
			p4.position = Vector3(1.14, py, pz)
			die_mi.add_child(p4)
	# Left (-X): 3 pips
	for k in [-0.54, 0.0, 0.54]:
		var p3 := MeshInstance3D.new()
		p3.mesh = pip_m; p3.material_override = pip_mat
		p3.position = Vector3(-1.14, k, k)
		die_mi.add_child(p3)
	# Top (+Y): 5 pips
	for px in [-0.54, 0.54]:
		for pz in [-0.54, 0.54]:
			var p5 := MeshInstance3D.new()
			p5.mesh = pip_m; p5.material_override = pip_mat
			p5.position = Vector3(px, 1.14, pz)
			die_mi.add_child(p5)
	var p5c := MeshInstance3D.new()
	p5c.mesh = pip_m; p5c.material_override = pip_mat
	p5c.position = Vector3(0.0, 1.14, 0.0)
	die_mi.add_child(p5c)
	return die_mi


func _spawn_bounce_pad(x: float, z: float, bcol: Color, phase: float, parent_node: Node3D) -> void:
	var gy: float = sample_ground_height(x, z)
	var bp_root := Node3D.new()
	bp_root.position = Vector3(x, gy, z)
	parent_node.add_child(bp_root)

	var glow_mat := StandardMaterial3D.new()
	glow_mat.albedo_color = bcol
	glow_mat.emission_enabled = true
	glow_mat.emission = bcol
	glow_mat.emission_energy_multiplier = 1.15
	glow_mat.roughness = 0.16
	glow_mat.clearcoat_enabled = true
	glow_mat.clearcoat = 0.85

	var star_mat := StandardMaterial3D.new()
	star_mat.albedo_color = Color("#FEF08A")
	star_mat.emission_enabled = true
	star_mat.emission = Color("#FACC15")
	star_mat.emission_energy_multiplier = 1.65
	star_mat.roughness = 0.14

	var brass_mat := StandardMaterial3D.new()
	brass_mat.albedo_color = Color("#F59E0B")
	brass_mat.metallic = 0.88
	brass_mat.roughness = 0.20

	var ring_mi: MeshInstance3D = null
	var glb_node: Node3D = _instantiate_glb_model("bounce_pad_hero", {
		"Mat_Body": glow_mat,
		"Mat_Accent": star_mat,
		"Mat_Gold": brass_mat,
	})
	var cushion_node: Node3D = null
	var star_node: Node3D = null
	if glb_node != null:
		glb_node.name = "BouncePadHeroGLB"
		bp_root.add_child(glb_node)
		cushion_node = _find_child_by_name(glb_node, "BouncePadCushion")
		star_node = _find_child_by_name(glb_node, "BouncePadStar")
	else:
		var base_m := CylinderMesh.new()
		base_m.top_radius = 1.75
		base_m.bottom_radius = 2.05
		base_m.height = 0.24
		var base_mi := MeshInstance3D.new()
		base_mi.mesh = base_m
		base_mi.material_override = _make_cobble_material(Color("#1E293B"))
		base_mi.position.y = 0.12
		bp_root.add_child(base_mi)

		var disc_m := CylinderMesh.new()
		disc_m.top_radius = 1.45
		disc_m.bottom_radius = 1.45
		disc_m.height = 0.14
		var disc_mi := MeshInstance3D.new()
		disc_mi.mesh = disc_m
		disc_mi.material_override = glow_mat
		disc_mi.position.y = 0.24
		bp_root.add_child(disc_mi)

		var ring_m := TorusMesh.new()
		ring_m.inner_radius = 1.50
		ring_m.outer_radius = 1.72
		ring_mi = MeshInstance3D.new()
		ring_mi.mesh = ring_m
		ring_mi.material_override = glow_mat
		ring_mi.position.y = 0.30
		bp_root.add_child(ring_mi)

	_bounce_pads.append({
		"pos": bp_root.position,
		"radius": 2.15,
		"root": bp_root,
		"glb": glb_node,
		"cushion": cushion_node,
		"cushion_base_y": cushion_node.position.y if is_instance_valid(cushion_node) else 0.65,
		"star": star_node,
		"star_base_y": star_node.position.y if is_instance_valid(star_node) else 0.81,
		"ring": ring_mi,
		"mat": glow_mat,
		"phase": phase,
		"bounce_anim": 0.0,
	})


func _attach_weight_pad_visual(root: Node3D, ring_mat: StandardMaterial3D) -> MeshInstance3D:
	var stone_mat: StandardMaterial3D = _make_cobble_material(Color("#334155"))
	stone_mat.roughness = 0.45
	var gold_mat := StandardMaterial3D.new()
	gold_mat.albedo_color = Color("#FACC15")
	gold_mat.metallic = 0.85
	gold_mat.roughness = 0.20

	var wp_glb: Node3D = _instantiate_glb_model("weight_pad_hero", {
		"Mat_Stone": stone_mat,
		"Mat_Gold": gold_mat,
		"Mat_Gem": ring_mat,
		"Mat_Headlight": ring_mat,
	})
	if wp_glb != null:
		wp_glb.name = "WeightPadHeroGLB"
		root.add_child(wp_glb)
	else:
		var socket_m := CylinderMesh.new()
		socket_m.top_radius = 3.2
		socket_m.bottom_radius = 3.55
		socket_m.height = 0.16
		var socket := MeshInstance3D.new()
		socket.mesh = socket_m
		socket.material_override = stone_mat
		socket.position.y = 0.05
		root.add_child(socket)

	var ring_m := TorusMesh.new()
	ring_m.inner_radius = 2.62
	ring_m.outer_radius = 2.92
	var ring_mi := MeshInstance3D.new()
	ring_mi.mesh = ring_m
	ring_mi.material_override = ring_mat
	ring_mi.position.y = 0.34 if wp_glb != null else 0.14
	ring_mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(ring_mi)
	return ring_mi


func _build_weight_pads() -> void:
	_weight_pads.clear()
	for pspec in WEIGHT_PAD_SPECS:
		var pid: String = str(pspec["id"])
		var pos: Vector3 = pspec["pos"] as Vector3
		var col: Color = Color(str(pspec["color"]))
		var gy: float = sample_ground_height(pos.x, pos.z)
		var world_p := Vector3(pos.x, gy, pos.z)

		var root := Node3D.new()
		root.name = "WeightPad_%s" % pid
		root.position = world_p
		_world_root.add_child(root)

		var ring_mat := StandardMaterial3D.new()
		ring_mat.albedo_color = col
		ring_mat.emission_enabled = true
		ring_mat.emission = col
		ring_mat.emission_energy_multiplier = 1.4
		ring_mat.roughness = 0.20

		var ring_mi: MeshInstance3D = _attach_weight_pad_visual(root, ring_mat)

		var valid_arr: Array = pspec["valid_numbers"] as Array
		var num_strs: Array[String] = []
		for vn in valid_arr:
			num_strs.append(str(vn))
		var lbl := Label3D.new()
		lbl.text = "%s\n[%s]" % [str(pspec["title"]), "/".join(num_strs)]
		lbl.font_size = 44
		lbl.outline_size = 10
		lbl.outline_modulate = Color("#0F172A")
		lbl.modulate = col.lightened(0.35)
		lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		lbl.pixel_size = 0.0072
		lbl.position.y = 2.25
		root.add_child(lbl)

		var crystal := MeshInstance3D.new()
		crystal.mesh = NumberblockBuilder._get_rounded_cube_mesh(0.64, 0.12)
		crystal.material_override = ring_mat
		crystal.position.y = 1.32
		crystal.rotation = Vector3(0.6, 0.7, 0.5)
		crystal.visible = false
		root.add_child(crystal)

		_weight_pads.append({
			"id": pid,
			"title": str(pspec["title"]),
			"pos": world_p,
			"valid_numbers": valid_arr,
			"district_id": str(pspec["district_id"]),
			"color": col,
			"hint_prompt": str(pspec["hint_prompt"]),
			"unlock_msg": str(pspec["unlock_msg"]),
			"reward_xp": int(pspec["reward_xp"]),
			"reward_stars": int(pspec["reward_stars"]),
			"root": root,
			"ring": ring_mi,
			"mat": ring_mat,
			"crystal": crystal,
			"activated": false,
		})


func set_pad_activated(pad_id: String, active: bool) -> void:
	for wp in _weight_pads:
		if str(wp["id"]) == pad_id:
			wp["activated"] = active
			var mat: StandardMaterial3D = wp.get("mat") as StandardMaterial3D
			var base_col: Color = wp.get("color", Color("#10B981")) as Color
			if is_instance_valid(mat):
				var target_col: Color = Color("#10B981") if active else base_col
				mat.albedo_color = target_col
				mat.emission = target_col
				mat.emission_energy_multiplier = 2.6 if active else 1.4
			var cr: MeshInstance3D = wp.get("crystal") as MeshInstance3D
			if is_instance_valid(cr):
				cr.visible = active
			return
	set_realm_pad_activated(pad_id, active, false)


func set_realm_pad_activated(pad_id: String, active: bool, celebrate: bool = false) -> void:
	for wp in realm_weight_pads:
		if str(wp["id"]) != pad_id and str(wp["realm_id"]) != pad_id:
			continue
		wp["activated"] = active
		var mat: StandardMaterial3D = wp.get("mat") as StandardMaterial3D
		var base_col: Color = wp.get("color", Color("#10B981")) as Color
		if is_instance_valid(mat):
			var target_col: Color = Color("#10B981") if active else base_col
			mat.albedo_color = target_col
			mat.emission = target_col
			mat.emission_energy_multiplier = 2.8 if active else 1.4
		var cr: MeshInstance3D = wp.get("crystal") as MeshInstance3D
		if is_instance_valid(cr):
			cr.visible = active
		var rid: String = str(wp.get("realm_id", ""))
		if _realm_monument_fx.has(rid):
			var fx_node: Node3D = _realm_monument_fx[rid] as Node3D
			if is_instance_valid(fx_node):
				fx_node.visible = active
				if active and celebrate:
					fx_node.scale = Vector3(1.28, 1.28, 1.28)
		break


func check_bounce_pad_at(x: float, z: float) -> float:
	var boost_active: bool = bool(_transformed_districts.get("npc-five", false))
	for bp in _bounce_pads:
		var pos: Vector3 = bp["pos"] as Vector3
		var dx: float = x - pos.x
		var dz: float = z - pos.z
		var rad: float = float(bp["radius"])
		if dx * dx + dz * dz <= rad * rad:
			bp["bounce_anim"] = 1.0
			if bp.has("realm_id"):
				return 13.2
			return 14.8 if boost_active else 10.8
	return 0.0


func apply_district_transform(district_id: String, animate: bool) -> void:
	if _transformed_districts.has(district_id):
		if not animate:
			return
	_transformed_districts[district_id] = true
	if animate:
		_district_anim_timers[district_id] = 1.6

	match district_id:
		"npc-four":
			for bcfg in _bridges:
				if str(bcfg["id"]) == "stone-four":
					bcfg["enabled"] = true
			if is_instance_valid(_four_bridge_root):
				_four_bridge_root.visible = true
				_four_bridge_root.scale = Vector3(1.0, 0.05, 1.0) if animate else Vector3.ONE

		"npc-seven":
			for bcfg in _bridges:
				if str(bcfg["id"]) == "rainbow-seven":
					bcfg["enabled"] = true
			if is_instance_valid(_seven_bridge_root):
				_seven_bridge_root.visible = true
				_seven_bridge_root.scale = Vector3(1.0, 0.05, 1.0) if animate else Vector3.ONE

		"npc-ten":
			if is_instance_valid(_ten_flames_root):
				_ten_flames_root.visible = true
			if is_instance_valid(_ten_launch_ring):
				_ten_launch_ring.visible = true
			if is_instance_valid(_ten_rocket_vessel) and not animate:
				_ten_rocket_vessel.position.y = 2.8

		"npc-five":
			if is_instance_valid(_five_spotlights_root):
				_five_spotlights_root.visible = true
			for bp in _bounce_pads:
				var mat: StandardMaterial3D = bp.get("mat") as StandardMaterial3D
				if is_instance_valid(mat):
					mat.emission_energy_multiplier = 2.8

		"npc-three":
			if is_instance_valid(_three_banners_root):
				_three_banners_root.visible = true

		"npc-twelve":
			if is_instance_valid(_twelve_blooms_root):
				_twelve_blooms_root.visible = true


func _create_grass_tuft_mesh() -> ArrayMesh:
	if _grass_tuft_mesh != null:
		return _grass_tuft_mesh
	# Tapered 3-blade crossed grass tuft (3 blades x 6 tris = 18 tris/tuft, rooted at y=0, UV.y=0..1)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var seg_h: Array[float] = [0.0, 0.16, 0.34, 0.49]
	var seg_w: Array[float] = [0.075, 0.060, 0.036, 0.008]
	var seg_bend: Array[float] = [0.0, 0.025, 0.075, 0.155]
	for b_i in range(3):
		var ang: float = float(b_i) * (TAU / 3.0) + 0.22
		var dir_x: float = cos(ang)
		var dir_z: float = sin(ang)
		var tan_x: float = -dir_z
		var tan_z: float = dir_x
		var off_x: float = dir_x * 0.055
		var off_z: float = dir_z * 0.055
		var nrm := Vector3(dir_x, 0.35, dir_z).normalized()
		for s_i in range(3):
			var y0: float = seg_h[s_i]
			var y1: float = seg_h[s_i + 1]
			var w0: float = seg_w[s_i]
			var w1: float = seg_w[s_i + 1]
			var b0: float = seg_bend[s_i]
			var b1: float = seg_bend[s_i + 1]
			var u0: float = float(s_i) / 3.0
			var u1: float = float(s_i + 1) / 3.0

			var p00 := Vector3(off_x + dir_x * b0 - tan_x * w0, y0, off_z + dir_z * b0 - tan_z * w0)
			var p10 := Vector3(off_x + dir_x * b0 + tan_x * w0, y0, off_z + dir_z * b0 + tan_z * w0)
			var p01 := Vector3(off_x + dir_x * b1 - tan_x * w1, y1, off_z + dir_z * b1 - tan_z * w1)
			var p11 := Vector3(off_x + dir_x * b1 + tan_x * w1, y1, off_z + dir_z * b1 + tan_z * w1)

			st.set_normal(nrm); st.set_uv(Vector2(0.0, u0)); st.add_vertex(p00)
			st.set_normal(nrm); st.set_uv(Vector2(1.0, u0)); st.add_vertex(p10)
			st.set_normal(nrm); st.set_uv(Vector2(1.0, u1)); st.add_vertex(p11)

			st.set_normal(nrm); st.set_uv(Vector2(0.0, u0)); st.add_vertex(p00)
			st.set_normal(nrm); st.set_uv(Vector2(1.0, u1)); st.add_vertex(p11)
			st.set_normal(nrm); st.set_uv(Vector2(0.0, u1)); st.add_vertex(p01)

	_grass_tuft_mesh = st.commit()
	return _grass_tuft_mesh


func _get_grass_shader_material() -> ShaderMaterial:
	if _grass_shader_mat != null:
		return _grass_shader_mat
	var grass_sh := Shader.new()
	grass_sh.code = """
shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_schlick_ggx;

uniform vec3 player_world_pos = vec3(0.0, -999.0, 0.0);
uniform float wind_strength = 1.0;
uniform vec3 root_tint : source_color = vec3(0.14, 0.48, 0.22);
uniform vec3 tip_tint : source_color = vec3(0.56, 0.90, 0.34);

varying float blade_h;
varying float color_var;

void vertex() {
	vec3 inst_wp = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	blade_h = clamp(UV.y, 0.0, 1.0);
	float bend_w = blade_h * blade_h;
	color_var = fract(sin(dot(inst_wp.xz, vec2(12.9898, 78.233))) * 43758.5453);

	// Rolling world-space wind gust waves
	float gust_a = sin(TIME * 2.15 + inst_wp.x * 0.26 + inst_wp.z * 0.20) * 0.12;
	float gust_b = cos(TIME * 3.35 - inst_wp.x * 0.17 + inst_wp.z * 0.32) * 0.055;
	vec2 wind_xz = vec2(gust_a + gust_b, (gust_a - gust_b) * 0.65) * wind_strength;

	// Player-reactive radial bend-away physics
	vec2 to_tuft = inst_wp.xz - player_world_pos.xz;
	float dist2 = dot(to_tuft, to_tuft);
	float dist_xz = sqrt(dist2);
	float y_gate = smoothstep(3.0, 0.9, abs(inst_wp.y - player_world_pos.y));
	float push_t = (1.0 - smoothstep(0.25, 2.75, dist_xz)) * y_gate;
	vec2 push_dir = dist2 > 0.0004 ? normalize(to_tuft) : vec2(1.0, 0.0);

	vec3 w_disp = vec3(
		wind_xz.x + push_dir.x * push_t * 0.46,
		-push_t * 0.18,
		wind_xz.y + push_dir.y * push_t * 0.46
	) * bend_w;

	VERTEX += inverse(mat3(MODEL_MATRIX)) * w_disp;
}

void fragment() {
	vec3 col = mix(root_tint, tip_tint, smoothstep(0.06, 0.96, blade_h));
	col *= mix(0.88, 1.12, color_var);
	ALBEDO = col;
	ROUGHNESS = mix(0.84, 0.56, blade_h);
	SPECULAR = 0.24;
	BACKLIGHT = tip_tint * 0.28 * blade_h;
}
"""
	var grass_mat := ShaderMaterial.new()
	grass_mat.shader = grass_sh
	_grass_shader_mat = grass_mat
	return _grass_shader_mat


func _build_living_details() -> void:
	# 1. 900 Hub 3-Blade Player-Reactive MultiMesh Grass Tufts (1 draw call, zero shadows)
	var tuft_mesh: ArrayMesh = _create_grass_tuft_mesh()
	var grass_mat: ShaderMaterial = _get_grass_shader_material()

	var grass_pts: Array[Transform3D] = []
	for gi in range(2100):
		if grass_pts.size() >= 900:
			break
		var ang: float = float(gi) * 2.39996 + 0.41
		var rad: float = 16.5 + fmod(float(gi) * 13.73, 66.5)
		var gx: float = cos(ang) * rad
		var gz: float = sin(ang) * rad
		if not _is_spot_clear_for_prop(gx, gz, 1.85):
			continue
		if float(_brook_sample(gx, gz)["dist"]) < 4.0:
			continue
		var gy: float = sample_ground_height(gx, gz)
		if gy < 0.04:
			continue
		var sc_xz: float = 0.82 + fmod(float(gi) * 0.17, 0.52)
		var sc_y: float = 0.78 + fmod(float(gi) * 0.29, 0.68)
		var b := Basis(Vector3.UP, fmod(float(gi) * 1.13, TAU)).scaled(Vector3(sc_xz, sc_y, sc_xz))
		grass_pts.append(Transform3D(b, Vector3(gx, gy - 0.02, gz)))

	if not grass_pts.is_empty():
		_add_mm_batch("SwayingGrassTufts", tuft_mesh, grass_mat, grass_pts, [], Transform3D.IDENTITY, _world_root, false, 95.0, 16.0)

	# 2. 12 Hub Fluttering Butterflies
	var bf_colors: Array[Color] = [Color("#FACC15"), Color("#38BDF8"), Color("#EC407A"), Color("#FB8C00"), Color("#AB47BC")]
	var wing_m := BoxMesh.new()
	wing_m.size = Vector3(0.24, 0.03, 0.18)
	for bi in range(12):
		var b_ang: float = float(bi) * TAU / 12.0
		var b_rad: float = 20.0 + float(bi % 4) * 12.0
		var b_anc := Vector2(cos(b_ang) * b_rad, sin(b_ang) * b_rad)
		_spawn_butterfly(b_anc, bf_colors[bi % bf_colors.size()], float(bi) * 0.85, wing_m)

	# 3. Soft Puddles near Sparkle Brook (cloud shadows now rendered cleanly in terrain shader!)
	var puddle_mat := StandardMaterial3D.new()
	puddle_mat.albedo_color = Color(0.18, 0.68, 0.88, 0.56)
	puddle_mat.roughness = 0.04
	puddle_mat.metallic = 0.25
	puddle_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	var puddle_spots: Array[Vector2] = [
		Vector2(-24.0, -70.0), Vector2(-6.0, -29.0), Vector2(21.0, -6.0),
		Vector2(44.0, 17.0), Vector2(58.0, 29.0),
	]
	for ps in puddle_spots:
		var pd := MeshInstance3D.new()
		var pm := CylinderMesh.new()
		pm.top_radius = 1.65
		pm.bottom_radius = 1.85
		pm.height = 0.03
		pd.mesh = pm
		pd.material_override = puddle_mat
		pd.position = Vector3(ps.x, sample_ground_height(ps.x, ps.y) + 0.025, ps.y)
		pd.scale = Vector3(1.3, 1.0, 0.85)
		pd.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		pd.visibility_range_end = 140.0
		pd.visibility_range_end_margin = 18.0
		pd.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
		_world_root.add_child(pd)


func _spawn_butterfly(anchor: Vector2, b_col: Color, phase: float, wing_m: BoxMesh) -> void:
	var b_mat := StandardMaterial3D.new()
	b_mat.albedo_color = b_col
	b_mat.emission_enabled = true
	b_mat.emission = b_col
	b_mat.emission_energy_multiplier = 0.65
	var b_root := Node3D.new()
	b_root.name = "Butterfly_%d" % _butterflies.size()
	_world_root.add_child(b_root)
	var l_wing := MeshInstance3D.new()
	l_wing.mesh = wing_m
	l_wing.material_override = b_mat
	l_wing.position.x = -0.12
	l_wing.visibility_range_end = 90.0
	l_wing.visibility_range_end_margin = 14.0
	l_wing.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
	b_root.add_child(l_wing)
	var r_wing := MeshInstance3D.new()
	r_wing.mesh = wing_m
	r_wing.material_override = b_mat
	r_wing.position.x = 0.12
	r_wing.visibility_range_end = 90.0
	r_wing.visibility_range_end_margin = 14.0
	r_wing.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
	b_root.add_child(r_wing)
	_butterflies.append({
		"root": b_root,
		"l_wing": l_wing,
		"r_wing": r_wing,
		"anchor": anchor,
		"phase": phase,
	})


func _build_trees() -> void:
	var oak_xforms: Array[Transform3D] = []
	var oak_colors: Array[Color] = []
	var pine_xforms: Array[Transform3D] = []
	var pine_colors: Array[Color] = []
	var flower_xforms: Array[Transform3D] = []
	var flower_colors: Array[Color] = []
	var rock_xforms: Array[Transform3D] = []

	var oak_palette: Array[Color] = [Color("#43A047"), Color("#66BB6A"), Color("#8BC34A"), Color("#FBC02D"), Color("#FF8A65")]
	var pine_palette: Array[Color] = [Color("#2E7D32"), Color("#388E3C"), Color("#26A69A")]
	var petal_palette: Array[Color] = [Color("#EC407A"), Color("#FACC15"), Color("#38BDF8"), Color("#AB47BC"), Color("#FF7043")]

	for idx in range(96):
		var ang: float = float(idx) * 2.39996
		var rad: float = 20.5 + fmod(float(idx) * 17.3, 63.0)
		var tx: float = cos(ang) * rad
		var tz: float = sin(ang) * rad
		if not _is_spot_clear_for_prop(tx, tz, 6.8):
			continue
		if float(_brook_sample(tx, tz)["dist"]) < 4.5:
			continue
		var ty: float = sample_ground_height(tx, tz)
		if ty < 0.0:
			continue
		var sc: float = 0.88 + fmod(float(idx) * 0.37, 0.48)
		var rot_y: float = fmod(float(idx) * 1.13, TAU)
		var xf := Transform3D(Basis(Vector3.UP, rot_y).scaled(Vector3.ONE * sc), Vector3(tx, ty, tz))
		if idx % 2 == 0 and oak_xforms.size() < 28:
			oak_xforms.append(xf)
			oak_colors.append(oak_palette[oak_xforms.size() % oak_palette.size()])
		elif pine_xforms.size() < 26:
			pine_xforms.append(xf)
			pine_colors.append(pine_palette[pine_xforms.size() % pine_palette.size()])

	# Hub flowerbeds & coastal boulders
	for fi in range(72):
		if flower_xforms.size() >= 34:
			break
		var fang: float = float(fi) * 2.39996 + 0.72
		var frad: float = 18.0 + fmod(float(fi) * 11.1, 62.0)
		var fx: float = cos(fang) * frad
		var fz: float = sin(fang) * frad
		if not _is_spot_clear_for_prop(fx, fz, 2.8):
			continue
		var fy: float = sample_ground_height(fx, fz)
		if fy < 0.0:
			continue
		var fsc: float = 0.85 + fmod(float(fi) * 0.21, 0.45)
		flower_xforms.append(Transform3D(Basis(Vector3.UP, fmod(float(fi) * 1.7, TAU)).scaled(Vector3.ONE * fsc), Vector3(fx, fy, fz)))
		flower_colors.append(petal_palette[fi % petal_palette.size()])

	for ri in range(28):
		var rang: float = float(ri) * TAU / 28.0 + 0.2
		var rrad: float = 84.5 + fmod(float(ri) * 2.3, 4.0)
		var rx: float = cos(rang) * rrad
		var rz: float = sin(rang) * rrad
		var skip: bool = false
		for rm in realms:
			var sa: float = float(rm["sin_a"])
			var ca: float = float(rm["cos_a"])
			if absf(-rx * ca + rz * sa) < 7.0 and (rx * sa + rz * ca) > 60.0:
				skip = true
				break
		if skip:
			continue
		var ry: float = sample_ground_height(rx, rz)
		var rsc: float = 0.9 + fmod(float(ri) * 0.43, 0.85)
		rock_xforms.append(Transform3D(Basis(Vector3.UP, rang).scaled(Vector3(rsc, rsc * 0.75, rsc)), Vector3(rx, ry - 0.1, rz)))

	var bush_xforms: Array[Transform3D] = []
	var bush_foliage_cols: Array[Color] = []
	var bush_blossom_cols: Array[Color] = []
	var bush_palette: Array[Color] = [Color("#2E8B44"), Color("#3FA34D"), Color("#4CB65C"), Color("#277D4E"), Color("#56B852")]

	# Curated lush berry bushes framing the rear & flanks of all 6 Hub Chests
	for ci in range(CHEST_SPECS.size()):
		var cp: Vector3 = CHEST_SPECS[ci]["pos"] as Vector3
		var out_dir := Vector2(cp.x, cp.z).normalized()
		if out_dir.length_squared() < 0.01:
			out_dir = Vector2(0.0, -1.0)
		var side_dir := Vector2(-out_dir.y, out_dir.x)
		var offsets: Array[Vector2] = [
			out_dir * 2.55 - side_dir * 1.45,
			out_dir * 2.55 + side_dir * 1.45,
			out_dir * 3.15,
		]
		for oi in range(offsets.size()):
			var bx: float = cp.x + offsets[oi].x
			var bz: float = cp.z + offsets[oi].y
			var by: float = sample_ground_height(bx, bz)
			if by < 0.0:
				continue
			var bsc: float = 0.82 + float((ci + oi) % 3) * 0.18
			bush_xforms.append(Transform3D(Basis(Vector3.UP, float(ci * 3 + oi) * 1.4).scaled(Vector3.ONE * bsc), Vector3(bx, by - 0.03, bz)))
			bush_foliage_cols.append(bush_palette[(ci + oi) % bush_palette.size()])
			bush_blossom_cols.append(petal_palette[(ci * 2 + oi) % petal_palette.size()])

	# Lush botanical bushes around NPC clearings, meadow edges, and shoreline bluffs
	for bi in range(130):
		if bush_xforms.size() >= 76:
			break
		var bang: float = float(bi) * 2.39996 + 1.12
		var brad: float = 19.0 + fmod(float(bi) * 14.9, 64.5)
		var bx: float = cos(bang) * brad
		var bz: float = sin(bang) * brad
		if not _is_spot_clear_for_prop(bx, bz, 3.0):
			continue
		if float(_brook_sample(bx, bz)["dist"]) < 4.2:
			continue
		var by: float = sample_ground_height(bx, bz)
		if by < 0.05:
			continue
		var bsc: float = 0.78 + fmod(float(bi) * 0.27, 0.62)
		bush_xforms.append(Transform3D(Basis(Vector3.UP, fmod(float(bi) * 1.9, TAU)).scaled(Vector3.ONE * bsc), Vector3(bx, by - 0.03, bz)))
		bush_foliage_cols.append(bush_palette[bi % bush_palette.size()])
		bush_blossom_cols.append(petal_palette[bi % petal_palette.size()])

	var trunk_mat := _make_tree_trunk_material()
	var canopy_mat := _make_tree_canopy_material()
	_spawn_glb_multimesh("HubOakTrees", "tree_oak", oak_xforms, {"Trunk": trunk_mat, "Mat_Trunk": trunk_mat, "Canopy": canopy_mat, "Mat_Canopy": canopy_mat}, {"Canopy": oak_colors, "Mat_Canopy": oak_colors}, null, true, 290.0, 28.0)
	_spawn_glb_multimesh("HubPineTrees", "tree_pine", pine_xforms, {"Trunk": trunk_mat, "Mat_Trunk": trunk_mat, "Canopy": canopy_mat, "Mat_Canopy": canopy_mat}, {"Canopy": pine_colors, "Mat_Canopy": pine_colors}, null, true, 290.0, 28.0)

	var petal_mat := StandardMaterial3D.new()
	petal_mat.albedo_color = Color("#FFFFFF")
	petal_mat.vertex_color_use_as_albedo = true
	petal_mat.roughness = 0.48
	var leaf_mat := StandardMaterial3D.new()
	leaf_mat.albedo_color = Color("#2E7D32")
	leaf_mat.roughness = 0.72
	_spawn_glb_multimesh("HubFlowerClusters", "realm_flower_cluster", flower_xforms, {"ClusterLeavesAndStems": leaf_mat, "Mat_Canopy": leaf_mat, "ClusterPetals": petal_mat, "Mat_Accent": petal_mat}, {"ClusterPetals": flower_colors, "Mat_Accent": flower_colors}, null, false, 125.0, 18.0)
	_spawn_glb_multimesh("HubCoastalBoulders", "boulder_split", rock_xforms, {"*": _make_rock_pbr_material(Color("#8896A6"))}, {}, null, true, 220.0, 24.0)

	var bush_rock_mat: StandardMaterial3D = _make_rock_pbr_material(Color("#7A8699"))
	var berry_mat := StandardMaterial3D.new()
	berry_mat.albedo_color = Color("#EC407A")
	berry_mat.roughness = 0.24
	berry_mat.clearcoat_enabled = true
	berry_mat.clearcoat = 0.75
	_spawn_glb_multimesh(
		"HubLushBushes",
		"lush_bush_cluster",
		bush_xforms,
		{"Mat_Canopy": canopy_mat, "Mat_Rock": bush_rock_mat, "Mat_Body": berry_mat, "Mat_Accent": petal_mat},
		{"Mat_Canopy": bush_foliage_cols, "Mat_Accent": bush_blossom_cols},
		null,
		true,
		165.0,
		20.0
	)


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
# Hub NPCs, Chests & Golden Blobs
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


func _build_chest_visual(root: Node3D, wood_mat: StandardMaterial3D, trim_mat: StandardMaterial3D) -> Dictionary:
	var lid_piv: Node3D = null
	var chest_glb: Node3D = _instantiate_glb_model("treasure_chest", {
		"Mat_Wood": wood_mat,
		"Mat_Gold": trim_mat,
	})
	if chest_glb != null:
		chest_glb.name = "TreasureChestGLB"
		root.add_child(chest_glb)
		lid_piv = _find_child_by_name(chest_glb, "ChestLid")

	if lid_piv == null:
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

		lid_piv = Node3D.new()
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

	# Golden interior treasure crystal shimmer + warm OmniLight3D that gleams when opened
	var shimmer_root := Node3D.new()
	shimmer_root.name = "TreasureInteriorGlow"
	shimmer_root.position = Vector3(0.0, 0.62, 0.02)
	shimmer_root.visible = false
	root.add_child(shimmer_root)

	var gem_gold := StandardMaterial3D.new()
	gem_gold.albedo_color = Color("#FEF08A")
	gem_gold.emission_enabled = true
	gem_gold.emission = Color("#FACC15")
	gem_gold.emission_energy_multiplier = 2.4
	gem_gold.roughness = 0.10
	gem_gold.metallic = 0.35

	var gem_cyan := StandardMaterial3D.new()
	gem_cyan.albedo_color = Color("#7DD3FC")
	gem_cyan.emission_enabled = true
	gem_cyan.emission = Color("#38BDF8")
	gem_cyan.emission_energy_multiplier = 2.2
	gem_cyan.roughness = 0.08

	var gem_mesh: ArrayMesh = NumberblockBuilder._get_rounded_cube_mesh(0.28, 0.06)
	var gem_offsets: Array[Vector3] = [
		Vector3(0.0, 0.12, 0.0),
		Vector3(-0.28, 0.05, 0.06),
		Vector3(0.28, 0.06, -0.05),
	]
	for gi in range(gem_offsets.size()):
		var g_mi := MeshInstance3D.new()
		g_mi.mesh = gem_mesh
		g_mi.material_override = gem_gold if gi != 2 else gem_cyan
		g_mi.position = gem_offsets[gi]
		g_mi.rotation = Vector3(0.45 + float(gi) * 0.3, 0.7 * float(gi), 0.35)
		g_mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		shimmer_root.add_child(g_mi)

	var glow_light := OmniLight3D.new()
	glow_light.name = "ChestTreasureOmni"
	glow_light.position = Vector3(0.0, 0.92, 0.08)
	glow_light.light_color = Color("#FDE047")
	glow_light.light_energy = 0.0
	glow_light.omni_range = 6.5
	glow_light.omni_attenuation = 1.4
	glow_light.shadow_enabled = false
	glow_light.distance_fade_enabled = true
	glow_light.distance_fade_begin = 35.0
	glow_light.distance_fade_length = 12.0
	root.add_child(glow_light)

	return {
		"lid_pivot": lid_piv,
		"shimmer": shimmer_root,
		"glow_light": glow_light,
	}


func _create_numberblob_visual(body_col: Color) -> Node3D:
	var body_mat := StandardMaterial3D.new()
	body_mat.albedo_color = body_col
	body_mat.emission_enabled = true
	body_mat.emission = body_col
	body_mat.emission_energy_multiplier = 0.68
	body_mat.roughness = 0.14
	body_mat.clearcoat_enabled = true
	body_mat.clearcoat = 0.92
	body_mat.clearcoat_roughness = 0.08

	var face_mat := StandardMaterial3D.new()
	face_mat.albedo_color = Color("#182032")
	face_mat.roughness = 0.12
	face_mat.clearcoat_enabled = true
	face_mat.clearcoat = 0.88

	var blob_glb: Node3D = _instantiate_glb_model("numberblob_hero", {
		"Mat_Body": body_mat,
		"Mat_Accent": face_mat,
	})
	if blob_glb != null:
		blob_glb.scale = Vector3.ONE * 1.12
		return blob_glb

	var fb := Node3D.new()
	var body := MeshInstance3D.new()
	var bm := SphereMesh.new()
	bm.radius = 0.44
	bm.height = 0.78
	body.mesh = bm
	body.material_override = body_mat
	body.position.y = 0.42
	fb.add_child(body)
	for sx in [-0.14, 0.14]:
		var eye := MeshInstance3D.new()
		var em := SphereMesh.new()
		em.radius = 0.075
		em.height = 0.15
		eye.mesh = em
		eye.material_override = face_mat
		eye.position = Vector3(sx, 0.50, 0.39)
		fb.add_child(eye)
	return fb


func _build_chests() -> void:
	var wood_mat := StandardMaterial3D.new()
	wood_mat.albedo_color = Color("#9A5B25")
	wood_mat.roughness = 0.56
	var w_alb: Texture2D = _get_pbr_tex("wood", "albedo")
	var w_nrm: Texture2D = _get_pbr_tex("wood", "normal")
	if w_alb != null:
		wood_mat.albedo_texture = w_alb
	if w_nrm != null:
		wood_mat.normal_enabled = true
		wood_mat.normal_texture = w_nrm
		wood_mat.normal_scale = 0.65

	var trim_mat := StandardMaterial3D.new()
	trim_mat.albedo_color = Color("#FACC15")
	trim_mat.metallic = 0.85
	trim_mat.roughness = 0.20

	var halo_m := TorusMesh.new()
	halo_m.inner_radius = 1.18
	halo_m.outer_radius = 1.54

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

		var vis: Dictionary = _build_chest_visual(root, wood_mat, trim_mat)

		var halo := MeshInstance3D.new()
		halo.mesh = halo_m
		halo.material_override = _chest_gold_halo_mat
		halo.position.y = 0.08
		halo.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(halo)

		chests.append({
			"id": cid,
			"title": str(cspec["title"]),
			"pos": world_p,
			"root": root,
			"lid_pivot": vis["lid_pivot"],
			"shimmer": vis["shimmer"],
			"glow_light": vis["glow_light"],
			"halo": halo,
			"opened_anim": 0.0,
		})


func _build_golden_blobs() -> void:
	var blob_palette: Array[Color] = [
		Color("#FACC15"), Color("#FF5252"), Color("#FB8C00"), Color("#29B6F6"),
		Color("#43A047"), Color("#AB47BC"), Color("#EC407A"), Color("#26C6DA"),
	]

	var spots: Array[Vector2] = []
	for i in range(12):
		var a: float = TAU * (float(i) + 0.38) / 12.0
		spots.append(Vector2(cos(a) * RING_RADIUS, sin(a) * RING_RADIUS))
	spots.append_array([
		Vector2(0.0, 14.0), Vector2(0.0, -14.0), Vector2(14.0, 0.0),
		Vector2(-14.0, 0.0), Vector2(0.0, 44.0), Vector2(0.0, -44.0),
	])
	spots.append_array([
		Vector2(-28.0, 26.0), Vector2(28.0, 26.0), Vector2(-28.0, -26.0),
		Vector2(28.0, -26.0), Vector2(40.0, 62.0), Vector2(-62.0, 30.0),
	])

	for i in range(mini(24, spots.size())):
		var pt: Vector2 = spots[i]
		var gy: float = sample_ground_height(pt.x, pt.y)
		var base_p := Vector3(pt.x, gy + 0.28, pt.y)
		var b_col: Color = blob_palette[i % blob_palette.size()]

		blobs.append({
			"id": i,
			"blob_id": "blob-%d" % i,
			"realm_id": "",
			"base_pos": base_p,
			"collected": false,
			"phase": float(i) * 0.72,
			"color": b_col,
			"mm_idx": i,
			"mm_hidden": false,
		})


func _finalize_blobs_multimesh() -> void:
	_blob_mm_entries.clear()
	if blobs.is_empty():
		return
	var xforms: Array[Transform3D] = []
	var colors: Array[Color] = []
	var hidden_xf := Transform3D(Basis().scaled(Vector3.ZERO), Vector3(0.0, -9999.0, 0.0))
	for i in range(blobs.size()):
		var b: Dictionary = blobs[i]
		b["mm_idx"] = i
		var rid_b: String = str(b.get("realm_id", ""))
		var initially_vis: bool = (not bool(b.get("collected", false))) and (rid_b.is_empty() or bool(_unlocked_realms.get(rid_b, false)))
		b["mm_hidden"] = not initially_vis
		if initially_vis:
			xforms.append(Transform3D(Basis.IDENTITY, b["base_pos"] as Vector3))
		else:
			xforms.append(hidden_xf)
		colors.append(b.get("color", Color("#FACC15")) as Color)

	var body_mat := StandardMaterial3D.new()
	body_mat.albedo_color = Color.WHITE
	body_mat.vertex_color_use_as_albedo = true
	body_mat.vertex_color_is_srgb = true
	body_mat.emission_enabled = true
	body_mat.emission = Color("#FFE082")
	body_mat.emission_energy_multiplier = 0.24
	body_mat.roughness = 0.14
	body_mat.clearcoat_enabled = true
	body_mat.clearcoat = 0.92
	body_mat.clearcoat_roughness = 0.08

	var face_mat := StandardMaterial3D.new()
	face_mat.albedo_color = Color("#182032")
	face_mat.roughness = 0.12
	face_mat.clearcoat_enabled = true
	face_mat.clearcoat = 0.88

	var parts: Array[Dictionary] = _get_glb_parts("numberblob_hero")
	var blob_scale_xf := Transform3D(Basis().scaled(Vector3.ONE * 1.12), Vector3.ZERO)
	if not parts.is_empty():
		for part in parts:
			var pname: String = str(part["name"])
			var mname: String = str(part.get("mat_name", ""))
			var mesh_res: Mesh = part["mesh"] as Mesh
			var is_face: bool = (mname == "Mat_Accent" or pname.to_lower().find("eye") != -1 or pname.to_lower().find("mouth") != -1)
			var mat: Material = face_mat if is_face else body_mat
			var cols: Array[Color] = [] if is_face else colors
			var sub_xf: Transform3D = blob_scale_xf * (part["xform"] as Transform3D)
			var mmi: MultiMeshInstance3D = _add_mm_batch(
				"ExploreBlobsMM_%s" % pname,
				mesh_res,
				mat,
				xforms,
				cols,
				sub_xf,
				_world_root,
				true,
				155.0,
				20.0
			)
			mmi.multimesh.custom_aabb = AABB(Vector3(-320.0, -20.0, -320.0), Vector3(640.0, 60.0, 640.0))
			_blob_mm_entries.append({"mm": mmi.multimesh, "sub_xform": sub_xf})
	else:
		var bm := SphereMesh.new()
		bm.radius = 0.44
		bm.height = 0.78
		var fb_sub := Transform3D(Basis.IDENTITY, Vector3(0.0, 0.42, 0.0))
		var mmi_fb: MultiMeshInstance3D = _add_mm_batch(
			"ExploreBlobsMM_Fallback",
			bm,
			body_mat,
			xforms,
			colors,
			fb_sub,
			_world_root,
			true,
			155.0,
			20.0
		)
		mmi_fb.multimesh.custom_aabb = AABB(Vector3(-320.0, -20.0, -320.0), Vector3(640.0, 60.0, 640.0))
		_blob_mm_entries.append({"mm": mmi_fb.multimesh, "sub_xform": fb_sub})


func _set_blob_mm_transform(mm_idx: int, world_xf: Transform3D) -> void:
	for entry in _blob_mm_entries:
		var mm: MultiMesh = entry["mm"] as MultiMesh
		if mm != null and mm_idx >= 0 and mm_idx < mm.instance_count:
			mm.set_instance_transform(mm_idx, world_xf * (entry["sub_xform"] as Transform3D))


func collect_blob(idx: int) -> void:
	if idx < 0 or idx >= blobs.size():
		return
	var b: Dictionary = blobs[idx]
	b["collected"] = true
	b["mm_hidden"] = true
	var mm_idx: int = int(b.get("mm_idx", idx))
	_set_blob_mm_transform(mm_idx, Transform3D(Basis().scaled(Vector3.ZERO), Vector3(0.0, -9999.0, 0.0)))
	var bn: Node3D = b.get("node") as Node3D
	if is_instance_valid(bn):
		bn.visible = false


func mark_blob_collected_by_id(blob_id: String) -> void:
	for i in range(blobs.size()):
		var b: Dictionary = blobs[i]
		if str(b.get("blob_id", "")) == blob_id or str(b.get("id", -1)) == blob_id:
			collect_blob(i)
			return


# ---------------------------------------------------------------------------
# Expanded Satellite Realms (8 Sculpted Islands, GLB Shrines, Hosts, Chests, Pads)
# ---------------------------------------------------------------------------

func _get_realm_definitions() -> Array[Dictionary]:
	return [
		{
			"id": "realm-one", "npc_id": "npc-one", "number_id": 1,
			"name": "One's Meadow Isle", "subtitle": "Golden Trophy Plaza & Step +1 Field",
			"focus_summary": "Counting One, +1 More, −1 Less & Multiplying by 1",
			"angle_deg": 12.0, "accent_hex": "#E53935", "ground_hex": "#66BB6A",
			"host_id": "host-realm-one", "host_num": 2, "host_name": "Two", "host_role": "Meadow Buddy",
			"chest_id": "realm-chest-one", "chest_title": "Meadow Trophy Chest",
			"pad_id": "realm-pad-one", "pad_title": "One's Meadow Beacon Pad",
			"pad_valid": [1], "pad_hint": "Transform into Number 1 to light One's Meadow Beacon!",
			"pad_unlock_msg": "Meadow Trophy Beacon Lit!",
			"shrines": [
				{"id": "shrine-one-1", "title": "Trophy Identity Shrine", "topic_tag": "Counting 1 & +1"},
				{"id": "shrine-one-2", "title": "Step-Back Meadow Shrine", "topic_tag": "Take Away 1 (−1)"},
				{"id": "shrine-one-3", "title": "Many Ones Shrine", "topic_tag": "Built of Ones"},
			],
		},
		{
			"id": "realm-three", "npc_id": "npc-three", "number_id": 3,
			"name": "Three's Circus Cove", "subtitle": "Big Top Ring & Skip-Count Hoops",
			"focus_summary": "Skip Counting by 3s, 3+3 Doubles & 3×3 Arrays",
			"angle_deg": -45.0, "accent_hex": "#FDD835", "ground_hex": "#7CB342",
			"host_id": "host-realm-three", "host_num": 9, "host_name": "Nine", "host_role": "Three-by-Three Acrobat",
			"chest_id": "realm-chest-three", "chest_title": "Circus Big Top Chest",
			"pad_id": "realm-pad-three", "pad_title": "Circus Multiples-of-3 Pad",
			"pad_valid": [3, 6, 9, 12, 15, 18], "pad_hint": "Step on me as a Multiple of 3 (3, 6, 9, 12, 15, or 18) to spin the Big Top!",
			"pad_unlock_msg": "Circus Spotlight Ring Activated!",
			"shrines": [
				{"id": "shrine-three-1", "title": "Juggling Big Top Shrine", "topic_tag": "Threes & 3×3"},
				{"id": "shrine-three-2", "title": "Skip-by-3s Hoop Shrine", "topic_tag": "3, 6, 9, 12 Pattern"},
				{"id": "shrine-three-3", "title": "Circus Fair-Share Shrine", "topic_tag": "Divide & Bonds by 3"},
			],
		},
		{
			"id": "realm-four", "npc_id": "npc-four", "number_id": 4,
			"name": "Four's Square Fortress", "subtitle": "2×2 Emerald Courtyard & Turrets",
			"focus_summary": "Square Numbers (2×2, 4×4), Double 4 & 4-Turret Sharing",
			"angle_deg": 55.0, "accent_hex": "#43A047", "ground_hex": "#4CAF50",
			"host_id": "host-realm-four", "host_num": 16, "host_name": "Sixteen", "host_role": "Big Square Captain",
			"chest_id": "realm-chest-four", "chest_title": "Square Bastion Chest",
			"pad_id": "realm-pad-four", "pad_title": "Big Square 16 Pad",
			"pad_valid": [16], "pad_hint": "Become Big Square 16 (4×4) to open the Fortress Banner!",
			"pad_unlock_msg": "Four-by-Four Fortress Banner Raised!",
			"shrines": [
				{"id": "shrine-four-1", "title": "Corner Square Shrine", "topic_tag": "Squares & Bonds with 4"},
				{"id": "shrine-four-2", "title": "Double Four Bastion", "topic_tag": "2+2, 4+4 & 16−4"},
				{"id": "shrine-four-3", "title": "Four-Turret Share Shrine", "topic_tag": "Halving & ÷4 Sharing"},
			],
		},
		{
			"id": "realm-five", "npc_id": "npc-five", "number_id": 5,
			"name": "Five's Starlight Atoll", "subtitle": "Sky-Blue Concert Stage & 5-Frames",
			"focus_summary": "Bonds to 5, High-Five 5+5=10 & Skip Counting by 5s",
			"angle_deg": -95.0, "accent_hex": "#29B6F6", "ground_hex": "#56C88A",
			"host_id": "host-realm-five", "host_num": 15, "host_name": "Fifteen", "host_role": "Step Squad Star",
			"chest_id": "realm-chest-five", "chest_title": "Starlight Encore Chest",
			"pad_id": "realm-pad-five", "pad_title": "Step Squad 15 Pad",
			"pad_valid": [15], "pad_hint": "Morph into Step Squad Fifteen (5+5+5) to light up the Atoll Stage!",
			"pad_unlock_msg": "Starlight Step-Squad Stage Glowing!",
			"shrines": [
				{"id": "shrine-five-1", "title": "Five-Star Stage Shrine", "topic_tag": "5-Frames & 3×5"},
				{"id": "shrine-five-2", "title": "High-Five Rock Shrine", "topic_tag": "Count by 5s (5,10,15,20)"},
				{"id": "shrine-five-3", "title": "Star Pick Share Shrine", "topic_tag": "−5 & 15÷5 Fair Share"},
			],
		},
		{
			"id": "realm-six", "npc_id": "npc-six", "number_id": 6,
			"name": "Six's Dice Kingdom", "subtitle": "Spinning Indigo Die Monument & Game Plaza",
			"focus_summary": "Subitizing 6, Double Dice 6+6=12 & Sixes Multiplication",
			"angle_deg": 105.0, "accent_hex": "#7E57C2", "ground_hex": "#5EBA7D",
			"host_id": "host-realm-six", "host_num": 8, "host_name": "Eight", "host_role": "Octoblock Roller",
			"chest_id": "realm-chest-six", "chest_title": "Dice Vault Chest",
			"pad_id": "realm-pad-six", "pad_title": "Lucky Six Dice Pad",
			"pad_valid": [6], "pad_hint": "Roll onto this pad as Lucky Six to activate the Giant Dice Tower!",
			"pad_unlock_msg": "Indigo Dice Tower Spinning!",
			"shrines": [
				{"id": "shrine-six-1", "title": "Lucky Six Monument", "topic_tag": "Dice 6, 6+6 & 3×6"},
				{"id": "shrine-six-2", "title": "Dice Pairs Shrine", "topic_tag": "3+3, 4+2 & Bonds with 6"},
				{"id": "shrine-six-3", "title": "Six-Face Share Shrine", "topic_tag": "−6 & 12÷6 Fair Share"},
			],
		},
		{
			"id": "realm-seven", "npc_id": "npc-seven", "number_id": 7,
			"name": "Seven's Rainbow Sanctuary", "subtitle": "7-Band Crystal Rainbow & Prism Glade",
			"focus_summary": "7 Colors, 7+3 Bonds to 10 & Double Seven 7+7=14",
			"angle_deg": -140.0, "accent_hex": "#AB47BC", "ground_hex": "#68BE74",
			"host_id": "host-realm-seven", "host_num": 17, "host_name": "Seventeen", "host_role": "Rainbow Painter",
			"chest_id": "realm-chest-seven", "chest_title": "Crystal Prism Chest",
			"pad_id": "realm-pad-seven", "pad_title": "Double Rainbow 14 Pad",
			"pad_valid": [14], "pad_hint": "Become Double-Seven Fourteen (7+7) to shimmer the Prism Glade!",
			"pad_unlock_msg": "Double Rainbow Prism Ignited!",
			"shrines": [
				{"id": "shrine-seven-1", "title": "Rainbow Arch Shrine", "topic_tag": "7 Colors, 5+2 & 7+7"},
				{"id": "shrine-seven-2", "title": "Prism Bond Shrine", "topic_tag": "7+3=10 & 7+8=15"},
				{"id": "shrine-seven-3", "title": "Rainbow Horizon Shrine", "topic_tag": "10−7 & 17−7 Place Value"},
			],
		},
		{
			"id": "realm-ten", "npc_id": "npc-ten", "number_id": 10,
			"name": "Ten's Rocket Outpost", "subtitle": "Spaceport Launch Gantry & Fuel 10-Frames",
			"focus_summary": "Making 10, Two Tens = 20, Countdown Subtraction & 10+Ones",
			"angle_deg": 145.0, "accent_hex": "#E53935", "ground_hex": "#72BD6B",
			"host_id": "host-realm-ten", "host_num": 20, "host_name": "Twenty", "host_role": "Double-Ten Commander",
			"chest_id": "realm-chest-ten", "chest_title": "Spaceport Cargo Chest",
			"pad_id": "realm-pad-ten", "pad_title": "Twin-Ten Twenty Pad",
			"pad_valid": [20], "pad_hint": "Stand here as Twenty (Two Tens!) to fuel the Spaceport Gantry!",
			"pad_unlock_msg": "Two-Tens Spaceport Beacon Active!",
			"shrines": [
				{"id": "shrine-ten-1", "title": "Ten-Frame Fuel Shrine", "topic_tag": "Make 10 & 10+10=20"},
				{"id": "shrine-ten-2", "title": "Rocket Gantry Shrine", "topic_tag": "9+1, 10−4 & 10+6"},
				{"id": "shrine-ten-3", "title": "Twin Rocket Share Shrine", "topic_tag": "8+2=10 & 20÷2"},
			],
		},
		{
			"id": "realm-twelve", "npc_id": "npc-twelve", "number_id": 12,
			"name": "Twelve's Array Gardens", "subtitle": "Super-Rectangle Conservatory & Clock Garden",
			"focus_summary": "10+2=12 Place Value, 3×4 & 2×6 Arrays & 12÷4 Gardens",
			"angle_deg": 180.0, "accent_hex": "#FB8C00", "ground_hex": "#6EC26A",
			"host_id": "host-realm-twelve", "host_num": 18, "host_name": "Eighteen", "host_role": "Speedy Rectangle",
			"chest_id": "realm-chest-twelve", "chest_title": "Array Clock Chest",
			"pad_id": "realm-pad-twelve", "pad_title": "Super Rectangle 18 Pad",
			"pad_valid": [18], "pad_hint": "Morph into Super Rectangle 18 (3×6 or 2×9) to bloom the Array Arch!",
			"pad_unlock_msg": "Array Gardens Conservatory Glowing!",
			"shrines": [
				{"id": "shrine-twelve-1", "title": "Rectangle Array Shrine", "topic_tag": "3×4 & 2×6 Super Shapes"},
				{"id": "shrine-twelve-2", "title": "Ten-and-Two Sun Shrine", "topic_tag": "10+2=12 & 12−5"},
				{"id": "shrine-twelve-3", "title": "Four-Bed Garden Shrine", "topic_tag": "Half of 12 & 12÷4"},
			],
		},
	]


func _build_satellite_island_terrain_mesh(rm: Dictionary) -> MeshInstance3D:
	var cx: float = float(rm["center_x"])
	var cz: float = float(rm["center_z"])

	# Indexed 39x39 grid (1,600 shared vertices per island instead of ~9,126 unindexed)
	var grid_n: int = 39
	var stride: int = grid_n + 1
	var span: float = 49.5
	var step: float = (span * 2.0) / float(grid_n)

	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)

	for iz in range(stride):
		var lz: float = -span + float(iz) * step
		var wz: float = cz + lz
		for ix in range(stride):
			var lx: float = -span + float(ix) * step
			var wx: float = cx + lx
			var h: float = _sample_satellite_terrain_height(wx, wz, rm)
			var dv: float = sqrt(lx * lx + lz * lz)
			var beach_t: float = smoothstep(44.2, 48.2, dv) * (1.0 - smoothstep(0.85, 1.9, h))
			# Keep COLOR.r = 1.0 for pure meadow/cliff/shore in terrain_multisplat_pbr.gdshader
			st.set_color(Color(1.0, clampf(0.55 + h * 0.05, 0.2, 1.0), beach_t, 1.0))
			st.set_uv(Vector2(wx, wz) * 0.08)
			st.add_vertex(Vector3(wx, h, wz))

	for iz in range(grid_n):
		for ix in range(grid_n):
			var i00: int = iz * stride + ix
			var i10: int = i00 + 1
			var i01: int = i00 + stride
			var i11: int = i01 + 1

			st.add_index(i00)
			st.add_index(i10)
			st.add_index(i11)

			st.add_index(i00)
			st.add_index(i11)
			st.add_index(i01)

	st.generate_normals()
	var mi := MeshInstance3D.new()
	mi.name = "RealmTerrain_%s" % str(rm["id"])
	mi.mesh = st.commit()
	mi.material_override = _make_terrain_material()
	mi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	return mi


func _is_realm_spot_clear(x: float, z: float, rm: Dictionary, min_pad: float) -> bool:
	var cx: float = float(rm["center_x"])
	var cz: float = float(rm["center_z"])
	var dx: float = x - cx
	var dz: float = z - cz
	var dv: float = sqrt(dx * dx + dz * dz)
	if dv < 11.5 or dv > 41.2:
		return false
	if absf(dv - REALM_RING_RADIUS) < 3.6 + min_pad * 0.4:
		return false
	var sin_a: float = float(rm["sin_a"])
	var cos_a: float = float(rm["cos_a"])
	var along_c: float = dx * sin_a + dz * cos_a
	var across: float = -dx * cos_a + dz * sin_a
	if along_c < 0.0 and absf(across) < 4.5 + min_pad:
		return false
	var sh_coords: Array = rm.get("shrine_coords", []) as Array
	for sc in sh_coords:
		var sd: Dictionary = sc as Dictionary
		var sdir := Vector2(sin(float(sd["sa"])), cos(float(sd["sa"])))
		var proj: float = clampf(dx * sdir.x + dz * sdir.y, 0.0, REALM_SHRINE_RADIUS)
		var perp: float = Vector2(dx - sdir.x * proj, dz - sdir.y * proj).length()
		if perp < 2.8 + min_pad * 0.5:
			return false
	var fzs: Array = rm.get("flat_zones", []) as Array
	for fz in fzs:
		var fzd: Dictionary = fz as Dictionary
		var fp: Vector2 = fzd["pos"] as Vector2
		if Vector2(x - fp.x, z - fp.y).length() < float(fzd["inner"]) + min_pad * 0.65:
			return false
	return true


func _build_expanded_realms() -> void:
	var white_stone_mat: StandardMaterial3D = _make_cobble_material(Color("#F8FAFC"))
	var cobble_mat: StandardMaterial3D = _make_cobble_material(Color("#DDD6C8"))
	var board_mat := StandardMaterial3D.new()
	board_mat.albedo_color = Color("#92400E")
	board_mat.roughness = 0.65
	var w_alb: Texture2D = _get_pbr_tex("wood", "albedo")
	if w_alb != null:
		board_mat.albedo_texture = w_alb

	var gold_mat := StandardMaterial3D.new()
	gold_mat.albedo_color = Color("#FACC15")
	gold_mat.emission_enabled = true
	gold_mat.emission = Color("#F59E0B")
	gold_mat.emission_energy_multiplier = 0.85
	gold_mat.roughness = 0.22
	gold_mat.metallic = 0.65

	var shield_mat := StandardMaterial3D.new()
	shield_mat.albedo_color = Color(0.38, 0.72, 0.98, 0.38)
	shield_mat.emission_enabled = true
	shield_mat.emission = Color("#38BDF8")
	shield_mat.emission_energy_multiplier = 0.9
	shield_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA

	var blob_palette: Array[Color] = [
		Color("#FACC15"), Color("#FF5252"), Color("#FB8C00"), Color("#29B6F6"),
		Color("#43A047"), Color("#AB47BC"), Color("#EC407A"), Color("#26C6DA"),
	]

	var prism_top := CylinderMesh.new()
	prism_top.top_radius = 0.02
	prism_top.bottom_radius = 0.42
	prism_top.height = 0.58
	prism_top.radial_segments = 4

	var chest_wood_mat := StandardMaterial3D.new()
	chest_wood_mat.albedo_color = Color("#9A5B25")
	chest_wood_mat.roughness = 0.56
	var w_nrm: Texture2D = _get_pbr_tex("wood", "normal")
	if w_alb != null:
		chest_wood_mat.albedo_texture = w_alb
	if w_nrm != null:
		chest_wood_mat.normal_enabled = true
		chest_wood_mat.normal_texture = w_nrm
		chest_wood_mat.normal_scale = 0.65
	var chest_trim_mat := StandardMaterial3D.new()
	chest_trim_mat.albedo_color = Color("#FACC15")
	chest_trim_mat.metallic = 0.85
	chest_trim_mat.roughness = 0.20
	var halo_m := TorusMesh.new()
	halo_m.inner_radius = 1.18
	halo_m.outer_radius = 1.54

	# Global MultiMesh collectors across all 8 realms
	var r_oak_xforms: Array[Transform3D] = []
	var r_oak_cols: Array[Color] = []
	var r_pine_xforms: Array[Transform3D] = []
	var r_pine_cols: Array[Color] = []
	var r_boulder_xforms: Array[Transform3D] = []
	var r_flower_xforms: Array[Transform3D] = []
	var r_flower_cols: Array[Color] = []
	var r_bush_xforms: Array[Transform3D] = []
	var r_bush_foliage_cols: Array[Color] = []
	var r_bush_blossom_cols: Array[Color] = []
	var r_grass_xforms: Array[Transform3D] = []

	var oak_palette: Array[Color] = [Color("#43A047"), Color("#66BB6A"), Color("#8BC34A"), Color("#FBC02D"), Color("#FF8A65")]
	var pine_palette: Array[Color] = [Color("#2E7D32"), Color("#388E3C"), Color("#26A69A")]
	var bush_palette: Array[Color] = [Color("#2E8B44"), Color("#3FA34D"), Color("#4CB65C"), Color("#277D4E"), Color("#56B852")]
	var petal_palette: Array[Color] = [Color("#EC407A"), Color("#FACC15"), Color("#38BDF8"), Color("#AB47BC"), Color("#FF7043")]
	var wing_m := BoxMesh.new()
	wing_m.size = Vector3(0.24, 0.03, 0.18)

	for r_idx in range(realms.size()):
		var rm: Dictionary = realms[r_idx]
		var rdef: Dictionary = rm["rdef"] as Dictionary
		var rid: String = str(rm["id"])
		var num_id: int = int(rm["number_id"])
		var angle_rad: float = float(rm["angle_rad"])
		var sin_a: float = float(rm["sin_a"])
		var cos_a: float = float(rm["cos_a"])
		var cx: float = float(rm["center_x"])
		var cz: float = float(rm["center_z"])
		var bridge_start_r: float = float(rm["bridge_start_r"])
		var bridge_end_r: float = float(rm["bridge_end_r"])
		var dir2 := Vector2(sin_a, cos_a)
		var tan2 := Vector2(cos_a, -sin_a)

		var accent_col := Color(str(rm["accent_hex"]))
		var accent_mat := StandardMaterial3D.new()
		accent_mat.albedo_color = accent_col
		accent_mat.emission_enabled = true
		accent_mat.emission = accent_col
		accent_mat.emission_energy_multiplier = 0.65
		accent_mat.roughness = 0.24

		var realm_root := Node3D.new()
		realm_root.name = "Realm_%s" % rid
		_world_root.add_child(realm_root)

		# 1. Sculpted 40x40 Heightfield Terrain Mesh with 2K PBR grass/rock/sand
		var terrain_mi: MeshInstance3D = _build_satellite_island_terrain_mesh(rm)
		realm_root.add_child(terrain_mi)

		# 2. Cobblestone Ring Road (r = 21m), Central Plaza & 3+1 Radial Paths
		var ring_st := SurfaceTool.new()
		ring_st.begin(Mesh.PRIMITIVE_TRIANGLES)
		var r_segs: int = 56
		var r_in: float = REALM_RING_RADIUS - 2.2
		var r_out: float = REALM_RING_RADIUS + 2.2
		for si in range(r_segs):
			var a0: float = TAU * float(si) / float(r_segs)
			var a1: float = TAU * float(si + 1) / float(r_segs)
			var p00 := Vector3(cx + cos(a0) * r_in, 0.585, cz + sin(a0) * r_in)
			var p01 := Vector3(cx + cos(a0) * r_out, 0.585, cz + sin(a0) * r_out)
			var p10 := Vector3(cx + cos(a1) * r_in, 0.585, cz + sin(a1) * r_in)
			var p11 := Vector3(cx + cos(a1) * r_out, 0.585, cz + sin(a1) * r_out)
			ring_st.set_uv(Vector2(float(si), 0.0)); ring_st.add_vertex(p00)
			ring_st.set_uv(Vector2(float(si + 1), 0.0)); ring_st.add_vertex(p10)
			ring_st.set_uv(Vector2(float(si + 1), 1.0)); ring_st.add_vertex(p11)
			ring_st.set_uv(Vector2(float(si), 0.0)); ring_st.add_vertex(p00)
			ring_st.set_uv(Vector2(float(si + 1), 1.0)); ring_st.add_vertex(p11)
			ring_st.set_uv(Vector2(float(si), 1.0)); ring_st.add_vertex(p01)
		ring_st.generate_normals()
		var ring_mi := MeshInstance3D.new()
		ring_mi.mesh = ring_st.commit()
		ring_mi.material_override = cobble_mat
		ring_mi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
		realm_root.add_child(ring_mi)

		# Causeway avenue from bridge landing (44.5m from center) to center plaza
		_add_path_strip(
			Vector3(cx - sin_a * 44.5, 0.58, cz - cos_a * 44.5),
			Vector3(cx - sin_a * 6.0, 0.58, cz - cos_a * 6.0),
			5.0, cobble_mat, realm_root
		)
		var sh_coords: Array = rm["shrine_coords"] as Array
		for sc in sh_coords:
			var sd: Dictionary = sc as Dictionary
			_add_path_strip(
				Vector3(cx, 0.58, cz),
				Vector3(float(sd["x"]), 0.58, float(sd["z"])),
				3.2, cobble_mat, realm_root
			)

		# 3. Glowing Causeway Bridge (85..134m) + Lantern Posts with Forward+ OmniLights
		var bridge_root := Node3D.new()
		bridge_root.name = "Bridge_%s" % rid
		var mid_r: float = (bridge_start_r + bridge_end_r) * 0.5
		var span_len: float = (bridge_end_r - bridge_start_r) + 2.0
		bridge_root.position = Vector3(sin_a * mid_r, -3.8, cos_a * mid_r)
		bridge_root.rotation.y = angle_rad
		bridge_root.visible = false
		realm_root.add_child(bridge_root)

		var seg_count: int = 12
		var seg_len: float = span_len / float(seg_count)
		for si in range(seg_count):
			var u: float = (float(si) + 0.5) / float(seg_count)
			var arch_y: float = 0.25 * (1.0 - u) + 0.55 * u + sin(u * PI) * 1.45
			var z_loc: float = -span_len * 0.5 + u * span_len
			var plank := MeshInstance3D.new()
			var pm := BoxMesh.new()
			pm.size = Vector3(8.2, 0.38, seg_len + 0.25)
			plank.mesh = pm
			plank.material_override = white_stone_mat if (si % 2 == 0) else cobble_mat
			plank.position = Vector3(0.0, arch_y - 0.19, z_loc)
			bridge_root.add_child(plank)

			for sx in [-4.15, 4.15]:
				var curb := MeshInstance3D.new()
				var cm := BoxMesh.new()
				cm.size = Vector3(0.45, 0.52, seg_len + 0.22)
				curb.mesh = cm
				curb.material_override = accent_mat
				curb.position = Vector3(sx, arch_y + 0.18, z_loc)
				bridge_root.add_child(curb)
				if si == 1 or si == 10:
					if sx < 0.0:
						var pier := MeshInstance3D.new()
						var prm := CylinderMesh.new()
						prm.top_radius = 0.42; prm.bottom_radius = 0.56; prm.height = 4.2
						pier.mesh = prm; pier.material_override = white_stone_mat
						pier.position = Vector3(sx * 0.88, arch_y - 2.1, z_loc)
						bridge_root.add_child(pier)
					var lpost := _make_lantern_post_with_light(accent_col, si == 10)
					lpost.position = Vector3(sx, arch_y + 0.36, z_loc)
					lpost.rotation.y = -PI * 0.5 if sx > 0.0 else PI * 0.5
					bridge_root.add_child(lpost)

		# 2 Courtyard Lantern Posts with Forward+ OmniLights flanking arrival avenue
		for side_l in [-1.0, 1.0]:
			var l_x: float = cx - dir2.x * 13.5 + tan2.x * (side_l * 5.8)
			var l_z: float = cz - dir2.y * 13.5 + tan2.y * (side_l * 5.8)
			var c_post := _make_lantern_post_with_light(accent_col, true)
			c_post.position = Vector3(l_x, 0.55, l_z)
			c_post.rotation.y = atan2(-side_l * tan2.x, -side_l * tan2.y)
			realm_root.add_child(c_post)

		# 4. Shoreline Sealed Portal Gate (visible while locked)
		var gate_root := Node3D.new()
		gate_root.position = Vector3(sin_a * 86.4, 0.1, cos_a * 86.4)
		gate_root.rotation.y = angle_rad
		realm_root.add_child(gate_root)

		for sx in [-3.4, 3.4]:
			var pil_glb := _instantiate_glb_model("arch_pillar", {"Mat_Stone": white_stone_mat, "Mat_Body": accent_mat, "Mat_Gold": gold_mat})
			if pil_glb != null:
				pil_glb.position = Vector3(sx, 0.0, 0.0)
				pil_glb.scale = Vector3(0.95, 1.08, 0.95)
				gate_root.add_child(pil_glb)
			else:
				var pillar := MeshInstance3D.new()
				var pm := CylinderMesh.new()
				pm.top_radius = 0.48; pm.bottom_radius = 0.62; pm.height = 4.2
				pillar.mesh = pm; pillar.material_override = white_stone_mat
				pillar.position = Vector3(sx, 2.1, 0.0)
				gate_root.add_child(pillar)

		var lintel := MeshInstance3D.new()
		var lm2 := BoxMesh.new()
		lm2.size = Vector3(7.8, 0.75, 0.9)
		lintel.mesh = lm2
		lintel.material_override = accent_mat
		lintel.position = Vector3(0.0, 4.3, 0.0)
		gate_root.add_child(lintel)

		var veil := MeshInstance3D.new()
		var vm := BoxMesh.new()
		vm.size = Vector3(6.2, 3.8, 0.22)
		veil.mesh = vm
		veil.material_override = shield_mat
		veil.position = Vector3(0.0, 2.0, 0.0)
		gate_root.add_child(veil)

		var gate_orb := MeshInstance3D.new()
		var gom := SphereMesh.new()
		gom.radius = 0.55
		gom.height = 1.1
		gate_orb.mesh = gom
		gate_orb.material_override = gold_mat
		gate_orb.position = Vector3(0.0, 2.9, 0.0)
		gate_root.add_child(gate_orb)

		# 5. Bespoke Hero Centerpiece Monument per Realm
		var plaza := MeshInstance3D.new()
		var plm := CylinderMesh.new()
		plm.top_radius = 6.8
		plm.bottom_radius = 7.4
		plm.height = 0.42
		plm.radial_segments = 32
		plaza.mesh = plm
		plaza.material_override = white_stone_mat
		plaza.position = Vector3(cx, 0.68, cz)
		realm_root.add_child(plaza)

		var plaza_trim := MeshInstance3D.new()
		var ptm := TorusMesh.new()
		ptm.inner_radius = 6.75; ptm.outer_radius = 7.15
		plaza_trim.mesh = ptm
		plaza_trim.material_override = accent_mat
		plaza_trim.position = Vector3(cx, 0.86, cz)
		realm_root.add_child(plaza_trim)

		var landmark_root := Node3D.new()
		landmark_root.position = Vector3(cx, 0.89, cz)
		landmark_root.rotation.y = angle_rad + PI
		realm_root.add_child(landmark_root)
		var spin_node: Node3D = null
		var spin_base_y: float = 4.2

		match num_id:
			1:
				var cup := _instantiate_glb_model("trophy_cup", {"Mat_Gold": gold_mat, "Mat_Stone": white_stone_mat})
				if cup != null:
					cup.scale = Vector3.ONE * 1.15
					cup.position = Vector3(0.0, 0.0, 0.0)
					landmark_root.add_child(cup)
				var nb1 := NumberblockBuilder.new(1, 0.72)
				nb1.position = Vector3(0.0, 3.65, 0.0)
				landmark_root.add_child(nb1)
				var crown := MeshInstance3D.new()
				var cm := SphereMesh.new()
				cm.radius = 0.55; cm.height = 1.1
				crown.mesh = cm; crown.material_override = gold_mat
				spin_base_y = 5.45
				crown.position = Vector3(0.0, spin_base_y, 0.0)
				landmark_root.add_child(crown)
				spin_node = crown
				var wf1 := _instantiate_glb_model("waterfall_cliff", {"Mat_Rock": _make_rock_pbr_material(Color("#7C8B9E"))})
				if wf1 != null:
					var wfx: float = cx + dir2.x * 33.5 - tan2.x * 7.5
					var wfz: float = cz + dir2.y * 33.5 - tan2.y * 7.5
					var wfy: float = _sample_satellite_terrain_height(wfx, wfz, rm)
					wf1.position = Vector3(wfx, maxf(0.4, wfy - 0.3), wfz)
					wf1.rotation.y = atan2(cx - wfx, cz - wfz)
					wf1.scale = Vector3.ONE * 1.15
					realm_root.add_child(wf1)
			3:
				var red_m := StandardMaterial3D.new()
				red_m.albedo_color = Color("#E53935"); red_m.roughness = 0.34
				var yel_m := StandardMaterial3D.new()
				yel_m.albedo_color = Color("#FDD835"); yel_m.roughness = 0.32
				var tent := _instantiate_glb_model("realm_gazebo_tent", {"Mat_Body": red_m, "Mat_Stripe": yel_m, "Mat_Gold": gold_mat})
				if tent != null:
					tent.scale = Vector3.ONE * 0.88
					landmark_root.add_child(tent)
				var gs3 := _instantiate_glb_model("grandstand_crowd")
				if gs3 != null:
					var gx3: float = cx + dir2.x * 11.0 + tan2.x * 9.5
					var gz3: float = cz + dir2.y * 11.0 + tan2.y * 9.5
					gs3.position = Vector3(gx3, 0.55, gz3)
					gs3.rotation.y = atan2(cx - gx3, cz - gz3) + PI
					gs3.scale = Vector3.ONE * 1.65
					realm_root.add_child(gs3)
				var hoop_grp := Node3D.new()
				spin_base_y = 7.9
				hoop_grp.position = Vector3(0.0, spin_base_y, 0.0)
				for hi in range(3):
					var hm := TorusMesh.new()
					hm.inner_radius = 0.9; hm.outer_radius = 1.2
					var hoop := MeshInstance3D.new()
					hoop.mesh = hm; hoop.material_override = gold_mat
					hoop.rotation = Vector3(float(hi) * 0.65, float(hi) * TAU / 3.0, 0.0)
					hoop_grp.add_child(hoop)
				landmark_root.add_child(hoop_grp)
				spin_node = hoop_grp
			4:
				var em_mat := StandardMaterial3D.new()
				em_mat.albedo_color = Color("#43A047"); em_mat.roughness = 0.35
				for ox in [-2.6, 2.6]:
					for oz in [-2.6, 2.6]:
						var tw := MeshInstance3D.new()
						var tm := BoxMesh.new()
						tm.size = Vector3(1.65, 4.4, 1.65)
						tw.mesh = tm; tw.material_override = em_mat
						tw.position = Vector3(ox, 2.2, oz)
						landmark_root.add_child(tw)
						var ap := _instantiate_glb_model("arch_pillar", {"Mat_Stone": white_stone_mat, "Mat_Body": em_mat, "Mat_Gold": gold_mat})
						if ap != null:
							ap.position = Vector3(ox * 1.48, 0.0, oz * 1.48)
							ap.scale = Vector3.ONE * 0.85
							landmark_root.add_child(ap)
				var core := MeshInstance3D.new()
				var cm4 := BoxMesh.new()
				cm4.size = Vector3(2.0, 2.0, 2.0)
				core.mesh = cm4; core.material_override = gold_mat
				spin_base_y = 5.3
				core.position = Vector3(0.0, spin_base_y, 0.0)
				landmark_root.add_child(core)
				spin_node = core
			5:
				var stage_m := StandardMaterial3D.new()
				stage_m.albedo_color = Color("#1E3A8A"); stage_m.roughness = 0.25; stage_m.clearcoat_enabled = true
				var st_deck := MeshInstance3D.new()
				var sdm := CylinderMesh.new()
				sdm.top_radius = 4.5; sdm.bottom_radius = 5.0; sdm.height = 0.6
				st_deck.mesh = sdm; st_deck.material_override = stage_m
				st_deck.position.y = 0.3
				landmark_root.add_child(st_deck)
				var nb5 := NumberblockBuilder.new(5, 0.72)
				nb5.position.y = 0.6
				landmark_root.add_child(nb5)
				for ci in range(4):
					var ca: float = float(ci) * TAU / 4.0 + PI * 0.25
					var csp := _instantiate_glb_model("realm_crystal_spire", {"Mat_Accent": accent_mat, "Mat_Gold": gold_mat})
					if csp != null:
						csp.position = Vector3(cos(ca) * 4.4, 0.0, sin(ca) * 4.4)
						csp.scale = Vector3.ONE * 0.78
						landmark_root.add_child(csp)
				var gs5 := _instantiate_glb_model("grandstand_crowd")
				if gs5 != null:
					var gx5: float = cx + dir2.x * 11.5 - tan2.x * 9.5
					var gz5: float = cz + dir2.y * 11.5 - tan2.y * 9.5
					gs5.position = Vector3(gx5, 0.55, gz5)
					gs5.rotation.y = atan2(cx - gx5, cz - gz5) + PI
					gs5.scale = Vector3.ONE * 1.65
					realm_root.add_child(gs5)
				var star_orb := MeshInstance3D.new()
				var sm5 := TorusMesh.new()
				sm5.inner_radius = 1.15; sm5.outer_radius = 1.65
				star_orb.mesh = sm5; star_orb.material_override = gold_mat
				spin_base_y = 5.4
				star_orb.position = Vector3(0.0, spin_base_y, 0.0)
				landmark_root.add_child(star_orb)
				spin_node = star_orb
			6:
				for pi in range(6):
					var pa: float = float(pi) * TAU / 6.0
					var col6 := _instantiate_glb_model("arch_pillar", {"Mat_Stone": white_stone_mat, "Mat_Body": accent_mat, "Mat_Gold": gold_mat})
					if col6 != null:
						col6.position = Vector3(cos(pa) * 4.8, 0.0, sin(pa) * 4.8)
						col6.scale = Vector3(0.9, 1.2, 0.9)
						landmark_root.add_child(col6)
				var dome6 := MeshInstance3D.new()
				var dm6 := CylinderMesh.new()
				dm6.top_radius = 0.5; dm6.bottom_radius = 5.6; dm6.height = 1.8; dm6.radial_segments = 6
				dome6.mesh = dm6; dome6.material_override = accent_mat
				dome6.position.y = 5.7
				landmark_root.add_child(dome6)
				var die_p := MeshInstance3D.new()
				var dpm := CylinderMesh.new()
				dpm.top_radius = 1.1; dpm.bottom_radius = 1.5; dpm.height = 2.2
				die_p.mesh = dpm; die_p.material_override = white_stone_mat
				die_p.position = Vector3(0.0, 1.1, 0.0)
				landmark_root.add_child(die_p)
				var die_b := _create_giant_die_mesh(Color("#7E57C2"))
				spin_base_y = 3.8
				die_b.position = Vector3(0.0, spin_base_y, 0.0)
				landmark_root.add_child(die_b)
				spin_node = die_b
			7:
				var rb_p := _instantiate_glb_model("rainbow_arch_prop")
				if rb_p != null:
					rb_p.scale = Vector3.ONE * 0.72
					landmark_root.add_child(rb_p)
				for ri in range(7):
					var rc: Color = RAINBOW_COLORS[ri]
					var rmat := StandardMaterial3D.new()
					rmat.albedo_color = rc; rmat.emission_enabled = true; rmat.emission = rc; rmat.emission_energy_multiplier = 0.85
					var spire := _instantiate_glb_model("realm_crystal_spire", {"Mat_Accent": rmat, "Mat_Gold": gold_mat})
					if spire != null:
						var sa: float = lerpf(-1.2, 1.2, float(ri) / 6.0)
						spire.position = Vector3(sin(sa) * 5.2, 0.0, cos(sa) * 5.2)
						spire.scale = Vector3.ONE * 0.62
						landmark_root.add_child(spire)
				var wf7 := _instantiate_glb_model("waterfall_cliff", {"Mat_Rock": _make_rock_pbr_material(Color("#7C8B9E"))})
				if wf7 != null:
					var w7x: float = cx + dir2.x * 34.0 + tan2.x * 6.5
					var w7z: float = cz + dir2.y * 34.0 + tan2.y * 6.5
					var w7y: float = _sample_satellite_terrain_height(w7x, w7z, rm)
					wf7.position = Vector3(w7x, maxf(0.4, w7y - 0.3), w7z)
					wf7.rotation.y = atan2(cx - w7x, cz - w7z)
					wf7.scale = Vector3.ONE * 1.15
					realm_root.add_child(wf7)
				var prism := MeshInstance3D.new()
				var prm := SphereMesh.new()
				prm.radius = 1.05; prm.height = 2.1
				prism.mesh = prm; prism.material_override = gold_mat
				spin_base_y = 3.2
				prism.position = Vector3(0.0, spin_base_y, 0.0)
				landmark_root.add_child(prism)
				spin_node = prism
			10:
				var body10 := MeshInstance3D.new()
				var bm10 := CylinderMesh.new()
				bm10.top_radius = 0.85; bm10.bottom_radius = 1.1; bm10.height = 5.6
				body10.mesh = bm10; body10.material_override = white_stone_mat
				body10.position = Vector3(0.0, 2.8, 0.0)
				landmark_root.add_child(body10)
				for gi in range(3):
					var ga: float = float(gi) * TAU / 3.0
					var gantry := MeshInstance3D.new()
					var gbm := BoxMesh.new()
					gbm.size = Vector3(0.32, 5.2, 0.48)
					gantry.mesh = gbm; gantry.material_override = accent_mat
					gantry.position = Vector3(cos(ga) * 2.1, 2.6, sin(ga) * 2.1)
					landmark_root.add_child(gantry)
				var nose := MeshInstance3D.new()
				var nm10 := CylinderMesh.new()
				nm10.top_radius = 0.08; nm10.bottom_radius = 1.05; nm10.height = 1.9
				nose.mesh = nm10; nose.material_override = accent_mat
				spin_base_y = 6.5
				nose.position = Vector3(0.0, spin_base_y, 0.0)
				landmark_root.add_child(nose)
				spin_node = nose
				for bi in range(4):
					var ba: float = float(bi) * TAU / 4.0 + 0.4
					var bld := _instantiate_glb_model("boulder_split", {"*": _make_rock_pbr_material(Color("#64748B"))})
					if bld != null:
						bld.position = Vector3(cos(ba) * 5.8, -0.1, sin(ba) * 5.8)
						bld.scale = Vector3.ONE * 1.15
						landmark_root.add_child(bld)
			_:
				var glass_m12 := StandardMaterial3D.new()
				glass_m12.albedo_color = Color(0.76, 0.94, 1.0, 0.44)
				glass_m12.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
				glass_m12.roughness = 0.10
				for gx in [-2.8, 2.8]:
					for gz in [-2.1, 2.1]:
						var col12 := MeshInstance3D.new()
						var c12m := BoxMesh.new()
						c12m.size = Vector3(0.45, 4.4, 0.45)
						col12.mesh = c12m; col12.material_override = accent_mat
						col12.position = Vector3(gx, 2.2, gz)
						landmark_root.add_child(col12)
				var g_roof := MeshInstance3D.new()
				var grm12 := BoxMesh.new()
				grm12.size = Vector3(6.4, 0.45, 5.0)
				g_roof.mesh = grm12; g_roof.material_override = glass_m12
				g_roof.position = Vector3(0.0, 4.5, 0.0)
				landmark_root.add_child(g_roof)
				var nb12 := NumberblockBuilder.new(12, 0.52)
				landmark_root.add_child(nb12)
				var ring12 := MeshInstance3D.new()
				var r12m := TorusMesh.new()
				r12m.inner_radius = 1.9; r12m.outer_radius = 2.35
				ring12.mesh = r12m; ring12.material_override = gold_mat
				spin_base_y = 5.4
				ring12.position = Vector3(0.0, spin_base_y, 0.0)
				landmark_root.add_child(ring12)
				spin_node = ring12

		# Monument Weight-Pad Activation FX (lights up when realm_weight_pad is activated!)
		var mon_fx := Node3D.new()
		mon_fx.name = "MonumentActivationFX_%s" % rid
		mon_fx.visible = false
		landmark_root.add_child(mon_fx)
		var fx_mat := StandardMaterial3D.new()
		fx_mat.albedo_color = Color("#10B981")
		fx_mat.emission_enabled = true
		fx_mat.emission = accent_col.lerp(Color("#10B981"), 0.5)
		fx_mat.emission_energy_multiplier = 2.6
		var fx_ring := MeshInstance3D.new()
		var fx_rm := TorusMesh.new()
		fx_rm.inner_radius = 5.8; fx_rm.outer_radius = 6.2
		fx_ring.mesh = fx_rm; fx_ring.material_override = fx_mat
		fx_ring.position.y = 0.3
		mon_fx.add_child(fx_ring)
		var fx_beam := MeshInstance3D.new()
		var fx_bm := CylinderMesh.new()
		fx_bm.top_radius = 0.25; fx_bm.bottom_radius = 1.2; fx_bm.height = 11.0
		var beam_mat := StandardMaterial3D.new()
		beam_mat.albedo_color = Color(accent_col.r, accent_col.g, accent_col.b, 0.28)
		beam_mat.emission_enabled = true; beam_mat.emission = accent_col; beam_mat.emission_energy_multiplier = 1.8
		beam_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		fx_beam.mesh = fx_bm; fx_beam.material_override = beam_mat
		fx_beam.position.y = 6.5
		mon_fx.add_child(fx_beam)
		_realm_monument_fx[rid] = mon_fx

		rm["bridge_node"] = bridge_root
		rm["gate_node"] = gate_root
		rm["gate_orb"] = gate_orb
		rm["spin_node"] = spin_node
		rm["spin_base_y"] = spin_base_y

		# 6. Three Interactive Math Shrines using realm_shrine_temple.glb (22.0m radius)
		for sc in sh_coords:
			var sd: Dictionary = sc as Dictionary
			var sdef: Dictionary = sd["def"] as Dictionary
			var sx_w: float = float(sd["x"])
			var sz_w: float = float(sd["z"])
			var tp_sx: float = float(sd["tp_x"])
			var tp_sz: float = float(sd["tp_z"])
			var sidx: int = int(sd["sidx"])
			var ground_y: float = _sample_satellite_terrain_height(sx_w, sz_w, rm)

			var sh_root := Node3D.new()
			sh_root.name = "Shrine_%s" % str(sdef["id"])
			sh_root.position = Vector3(sx_w, ground_y, sz_w)
			sh_root.rotation.y = atan2(cx - sx_w, cz - sz_w)
			realm_root.add_child(sh_root)

			var temple := _instantiate_glb_model("realm_shrine_temple", {
				"Mat_Stone": white_stone_mat,
				"Mat_Accent": accent_mat,
				"Mat_Gold": gold_mat,
			})
			if temple != null:
				temple.scale = Vector3.ONE * 0.88
				sh_root.add_child(temple)
			else:
				var ped := MeshInstance3D.new()
				var pm_s := CylinderMesh.new()
				pm_s.top_radius = 1.6; pm_s.bottom_radius = 1.9; pm_s.height = 0.65
				ped.mesh = pm_s; ped.material_override = white_stone_mat
				ped.position.y = 0.32
				sh_root.add_child(ped)

			var halo := MeshInstance3D.new()
			var hm_s := TorusMesh.new()
			hm_s.inner_radius = 2.15; hm_s.outer_radius = 2.50
			halo.mesh = hm_s; halo.material_override = accent_mat
			halo.position.y = 0.10
			sh_root.add_child(halo)

			var gold_b := Node3D.new()
			gold_b.position = Vector3(0.0, 4.55, 0.0)
			sh_root.add_child(gold_b)
			var g_top := MeshInstance3D.new()
			g_top.mesh = prism_top; g_top.material_override = _beacon_gold_mat; g_top.position.y = 0.29
			gold_b.add_child(g_top)
			var g_bot := MeshInstance3D.new()
			g_bot.mesh = prism_top; g_bot.material_override = _beacon_gold_mat; g_bot.rotation.x = PI; g_bot.position.y = -0.29
			gold_b.add_child(g_bot)

			var done_b := Node3D.new()
			done_b.position = Vector3(0.0, 4.55, 0.0)
			done_b.visible = false
			sh_root.add_child(done_b)
			var d_top := MeshInstance3D.new()
			d_top.mesh = prism_top; d_top.material_override = _beacon_emerald_mat; d_top.position.y = 0.29
			done_b.add_child(d_top)
			var d_bot := MeshInstance3D.new()
			d_bot.mesh = prism_top; d_bot.material_override = _beacon_emerald_mat; d_bot.rotation.x = PI; d_bot.position.y = -0.29
			done_b.add_child(d_bot)

			var sh_lbl := Label3D.new()
			sh_lbl.text = str(sdef["title"])
			sh_lbl.font_size = 42
			sh_lbl.outline_size = 10
			sh_lbl.outline_modulate = Color("#0F172A")
			sh_lbl.modulate = Color("#FEF08A")
			sh_lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			sh_lbl.pixel_size = 0.0068
			sh_lbl.position = Vector3(0.0, 5.55, 0.0)
			sh_root.add_child(sh_lbl)

			shrines.append({
				"id": str(sdef["id"]),
				"title": str(sdef["title"]),
				"topic_tag": str(sdef["topic_tag"]),
				"realm_id": rid,
				"number_id": num_id,
				"slot_idx": sidx,
				"pos": Vector3(sx_w, ground_y, sz_w),
				"teleport_pos": Vector3(tp_sx, _sample_satellite_terrain_height(tp_sx, tp_sz, rm), tp_sz),
				"accent_hex": str(rm["accent_hex"]),
				"gold_beacon": gold_b,
				"done_beacon": done_b,
				"completed": false,
			})

		# 7. Dedicated Realm Host NPC (`realm_hosts`, size 8)
		var hpos2: Vector2 = rm["host_pos"] as Vector2
		var h_gy: float = _sample_satellite_terrain_height(hpos2.x, hpos2.y, rm)
		var host_world_p := Vector3(hpos2.x, h_gy, hpos2.y)
		var tp_dir := Vector2(float(rm["teleport_x"]) - hpos2.x, float(rm["teleport_z"]) - hpos2.y)
		var h_tp2: Vector2 = hpos2 + (tp_dir.normalized() * 3.8 if tp_dir.length() > 0.1 else Vector2(0.0, 3.8))
		var host_tp_p := Vector3(h_tp2.x, _sample_satellite_terrain_height(h_tp2.x, h_tp2.y, rm), h_tp2.y)
		var h_num: int = int(rdef["host_num"])
		var h_id: String = str(rdef["host_id"])
		var h_name: String = str(rdef["host_name"])

		var h_root := Node3D.new()
		h_root.name = "RealmHost_%s" % h_id
		h_root.position = host_world_p
		var h_yaw: float = atan2(float(rm["teleport_x"]) - hpos2.x, float(rm["teleport_z"]) - hpos2.y)
		h_root.rotation.y = h_yaw
		realm_root.add_child(h_root)

		var h_ped := MeshInstance3D.new()
		var hpm := CylinderMesh.new()
		hpm.top_radius = 2.4; hpm.bottom_radius = 2.7; hpm.height = 0.14
		h_ped.mesh = hpm; h_ped.material_override = white_stone_mat
		h_ped.position.y = 0.05
		h_root.add_child(h_ped)

		var h_nb := NumberblockBuilder.new(h_num, 0.44 if h_num < 10 else 0.34)
		h_nb.name = "HostBuilder"
		h_root.add_child(h_nb)

		var h_beacon := Node3D.new()
		h_beacon.position = Vector3(0.0, h_nb.total_height + 1.05, 0.0)
		h_root.add_child(h_beacon)
		var hb_top := MeshInstance3D.new()
		hb_top.mesh = prism_top; hb_top.material_override = _beacon_gold_mat; hb_top.position.y = 0.29
		h_beacon.add_child(hb_top)
		var hb_bot := MeshInstance3D.new()
		hb_bot.mesh = prism_top; hb_bot.material_override = _beacon_gold_mat; hb_bot.rotation.x = PI; hb_bot.position.y = -0.29
		h_beacon.add_child(hb_bot)

		var h_lbl := Label3D.new()
		h_lbl.text = "%s (%d)" % [h_name, h_num]
		h_lbl.font_size = 42
		h_lbl.outline_size = 10
		h_lbl.outline_modulate = Color("#0F172A")
		h_lbl.modulate = Color("#FFFFFF")
		h_lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		h_lbl.pixel_size = 0.0066
		h_lbl.position = Vector3(0.0, h_nb.total_height + 2.05, 0.0)
		h_root.add_child(h_lbl)

		realm_hosts.append({
			"id": h_id,
			"realm_id": rid,
			"num": h_num,
			"name": h_name,
			"role": str(rdef["host_role"]),
			"pos": host_world_p,
			"teleport_pos": host_tp_p,
			"accent_hex": str(rm["accent_hex"]),
			"color": accent_col,
			"base_yaw": h_yaw,
			"root": h_root,
			"builder": h_nb,
			"beacon": h_beacon,
			"beacon_parts": [hb_top, hb_bot],
			"is_emerald": false,
		})

		# 8. Dedicated Realm Chest (`realm_chests`, size 8) using sculpted treasure_chest.glb
		var cpos2: Vector2 = rm["chest_pos"] as Vector2
		var c_gy: float = _sample_satellite_terrain_height(cpos2.x, cpos2.y, rm)
		var c_world_p := Vector3(cpos2.x, c_gy, cpos2.y)
		var cid: String = str(rdef["chest_id"])
		var c_root := Node3D.new()
		c_root.name = "RealmChest_%s" % cid
		c_root.position = c_world_p
		c_root.rotation.y = atan2(cx - cpos2.x, cz - cpos2.y)
		realm_root.add_child(c_root)

		var c_vis: Dictionary = _build_chest_visual(c_root, chest_wood_mat, chest_trim_mat)

		var c_halo := MeshInstance3D.new()
		c_halo.mesh = halo_m; c_halo.material_override = _chest_gold_halo_mat; c_halo.position.y = 0.08
		c_halo.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		c_root.add_child(c_halo)

		var c_beacon := Node3D.new()
		c_beacon.position = Vector3(0.0, 2.05, 0.0)
		c_root.add_child(c_beacon)
		var cb_top := MeshInstance3D.new()
		cb_top.mesh = prism_top; cb_top.material_override = _beacon_gold_mat; cb_top.position.y = 0.29
		c_beacon.add_child(cb_top)
		var cb_bot := MeshInstance3D.new()
		cb_bot.mesh = prism_top; cb_bot.material_override = _beacon_gold_mat; cb_bot.rotation.x = PI; cb_bot.position.y = -0.29
		c_beacon.add_child(cb_bot)

		realm_chests.append({
			"id": cid,
			"realm_id": rid,
			"title": str(rdef["chest_title"]),
			"pos": c_world_p,
			"accent_hex": str(rm["accent_hex"]),
			"opened": false,
			"lid_node": c_vis["lid_pivot"],
			"shimmer": c_vis["shimmer"],
			"glow_light": c_vis["glow_light"],
			"halo_node": c_halo,
			"beacon_node": c_beacon,
			"root": c_root,
			"opened_anim": 0.0,
		})

		# Curated lush bushes framing the rear & flanks of this Realm Chest (including Six's Dice Vault!)
		var c_out := Vector2(cpos2.x - cx, cpos2.y - cz).normalized()
		if c_out.length_squared() < 0.01:
			c_out = dir2
		var c_side := Vector2(-c_out.y, c_out.x)
		var chest_bush_offs: Array[Vector2] = [
			c_out * 2.55 - c_side * 1.65,
			c_out * 2.55 + c_side * 1.65,
			c_out * 3.25,
		]
		for cbi in range(chest_bush_offs.size()):
			var cbx: float = cpos2.x + chest_bush_offs[cbi].x
			var cbz: float = cpos2.y + chest_bush_offs[cbi].y
			var cby: float = _sample_satellite_terrain_height(cbx, cbz, rm)
			if cby > 0.05:
				var cbsc: float = 0.86 + float((r_idx + cbi) % 3) * 0.18
				r_bush_xforms.append(Transform3D(Basis(Vector3.UP, float(r_idx * 4 + cbi) * 1.3).scaled(Vector3.ONE * cbsc), Vector3(cbx, cby - 0.03, cbz)))
				r_bush_foliage_cols.append(bush_palette[(r_idx + cbi) % bush_palette.size()])
				r_bush_blossom_cols.append(accent_col if cbi == 2 else petal_palette[(r_idx + cbi) % petal_palette.size()])

		# 9. Dedicated Realm Weight Pad (`realm_weight_pads`, size 8) using sculpted weight_pad_hero.glb
		var ppos2: Vector2 = rm["pad_pos"] as Vector2
		var p_gy: float = _sample_satellite_terrain_height(ppos2.x, ppos2.y, rm)
		var p_world_p := Vector3(ppos2.x, p_gy, ppos2.y)
		var pid: String = str(rdef["pad_id"])

		var wp_root := Node3D.new()
		wp_root.name = "RealmWeightPad_%s" % pid
		wp_root.position = p_world_p
		realm_root.add_child(wp_root)

		var wp_ring_mat := StandardMaterial3D.new()
		wp_ring_mat.albedo_color = accent_col; wp_ring_mat.emission_enabled = true; wp_ring_mat.emission = accent_col
		wp_ring_mat.emission_energy_multiplier = 1.4; wp_ring_mat.roughness = 0.20

		var wp_ring_mi: MeshInstance3D = _attach_weight_pad_visual(wp_root, wp_ring_mat)

		var valid_arr: Array = rdef["pad_valid"] as Array
		var num_strs: Array[String] = []
		for vn in valid_arr:
			num_strs.append(str(vn))
		var wp_lbl := Label3D.new()
		wp_lbl.text = "%s\n[%s]" % [str(rdef["pad_title"]), "/".join(num_strs)]
		wp_lbl.font_size = 42; wp_lbl.outline_size = 10; wp_lbl.outline_modulate = Color("#0F172A")
		wp_lbl.modulate = accent_col.lightened(0.35); wp_lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		wp_lbl.pixel_size = 0.0070; wp_lbl.position.y = 2.25
		wp_root.add_child(wp_lbl)

		var wp_crystal := MeshInstance3D.new()
		wp_crystal.mesh = NumberblockBuilder._get_rounded_cube_mesh(0.64, 0.12)
		wp_crystal.material_override = wp_ring_mat; wp_crystal.position.y = 1.32
		wp_crystal.rotation = Vector3(0.6, 0.7, 0.5); wp_crystal.visible = false
		wp_root.add_child(wp_crystal)

		realm_weight_pads.append({
			"id": pid,
			"realm_id": rid,
			"title": str(rdef["pad_title"]),
			"unlock_msg": str(rdef["pad_unlock_msg"]),
			"hint_prompt": str(rdef["pad_hint"]),
			"pos": p_world_p,
			"valid_numbers": valid_arr,
			"reward_xp": 65,
			"reward_stars": 4,
			"activated": false,
			"ring_node": wp_ring_mi,
			"mat": wp_ring_mat,
			"color": accent_col,
			"crystal": wp_crystal,
			"root": wp_root,
		})

		# 10. Two Musical Bounce Pads on this Satellite Island
		var b_coords: Array = rm["bounce_coords"] as Array
		for bpi in range(b_coords.size()):
			var bpt: Vector2 = b_coords[bpi] as Vector2
			_spawn_bounce_pad(bpt.x, bpt.y, accent_col if bpi == 0 else Color("#FACC15"), float(r_idx * 2 + bpi) * 1.1, realm_root)
			(_bounce_pads[_bounce_pads.size() - 1] as Dictionary)["realm_id"] = rid

		# 11. Four Realm Sculpted Pixar Numberblobs per Satellite Island (batched in MultiMesh!)
		var bl_coords: Array = rm["blob_coords"] as Array
		for bi in range(bl_coords.size()):
			var blpt: Vector2 = bl_coords[bi] as Vector2
			var bl_gy: float = _sample_satellite_terrain_height(blpt.x, blpt.y, rm)
			var base_p := Vector3(blpt.x, bl_gy + 0.28, blpt.y)
			var b_col: Color = accent_col if bi == 0 else blob_palette[(r_idx * 4 + bi) % blob_palette.size()]

			var bid_idx: int = blobs.size()
			blobs.append({
				"id": bid_idx,
				"blob_id": "blob-%s-%d" % [rid, bi],
				"realm_id": rid,
				"base_pos": base_p,
				"collected": false,
				"phase": float(bid_idx) * 0.72,
				"color": b_col,
				"mm_idx": bid_idx,
				"mm_hidden": true,
			})

		# 12. Collect Trees, Coastal Boulders, Lush Bushes, Flowers, 3-Blade Grass & Butterflies for this Realm
		for ti in range(44):
			var ta: float = float(ti) * 2.39996 + float(r_idx) * 0.6
			var tr: float = 14.0 + fmod(float(ti) * 7.3 + float(r_idx) * 3.1, 27.5)
			var tx: float = cx + cos(ta) * tr
			var tz: float = cz + sin(ta) * tr
			if not _is_realm_spot_clear(tx, tz, rm, 4.2):
				continue
			var ty: float = _sample_satellite_terrain_height(tx, tz, rm)
			if ty < 0.1:
				continue
			var sc: float = 0.82 + fmod(float(ti) * 0.23, 0.42)
			var xf := Transform3D(Basis(Vector3.UP, fmod(ta * 1.7, TAU)).scaled(Vector3.ONE * sc), Vector3(tx, ty, tz))
			if ti % 2 == 0:
				r_oak_xforms.append(xf)
				r_oak_cols.append(oak_palette[(ti + r_idx) % oak_palette.size()])
			else:
				r_pine_xforms.append(xf)
				r_pine_cols.append(pine_palette[(ti + r_idx) % pine_palette.size()])

		for ri in range(14):
			var ra: float = float(ri) * TAU / 14.0 + float(r_idx) * 0.3
			var rr: float = 40.5 + fmod(float(ri) * 1.7, 3.8)
			var rx: float = cx + sin(ra) * rr
			var rz: float = cz + cos(ra) * rr
			var along_c: float = (rx - cx) * sin_a + (rz - cz) * cos_a
			var across_c: float = -(rx - cx) * cos_a + (rz - cz) * sin_a
			if along_c < -30.0 and absf(across_c) < 7.5:
				continue
			var ry: float = _sample_satellite_terrain_height(rx, rz, rm)
			var rsc: float = 0.78 + fmod(float(ri) * 0.37, 0.72)
			r_boulder_xforms.append(Transform3D(Basis(Vector3.UP, ra).scaled(Vector3(rsc, rsc * 0.78, rsc)), Vector3(rx, ry - 0.1, rz)))

		var placed_rb: int = 0
		for rbi in range(52):
			if placed_rb >= 18:
				break
			var rba: float = float(rbi) * 2.39996 + float(r_idx) * 0.93
			var rbr: float = 11.5 + fmod(float(rbi) * 8.1 + float(r_idx) * 2.7, 29.5)
			var rbx: float = cx + cos(rba) * rbr
			var rbz: float = cz + sin(rba) * rbr
			if not _is_realm_spot_clear(rbx, rbz, rm, 2.3):
				continue
			var rby: float = _sample_satellite_terrain_height(rbx, rbz, rm)
			if rby < 0.12 or rby > 3.2:
				continue
			var rbsc: float = 0.74 + fmod(float(rbi) * 0.21, 0.56)
			r_bush_xforms.append(Transform3D(Basis(Vector3.UP, fmod(rba * 1.6, TAU)).scaled(Vector3.ONE * rbsc), Vector3(rbx, rby - 0.03, rbz)))
			r_bush_foliage_cols.append(bush_palette[(rbi + r_idx) % bush_palette.size()])
			r_bush_blossom_cols.append(accent_col if (rbi % 3 == 0) else petal_palette[(rbi + r_idx) % petal_palette.size()])
			placed_rb += 1

		var flower_target: int = 24 if num_id == 12 else 14
		var placed_f: int = 0
		for fi in range(42):
			if placed_f >= flower_target:
				break
			var fa: float = float(fi) * 2.39996 + float(r_idx) * 0.45
			var fr: float = 9.5 + fmod(float(fi) * 5.7, 30.0)
			if num_id == 12 and fi < 8:
				fa = float(fi) * TAU / 8.0
				fr = 10.2
			var fx: float = cx + cos(fa) * fr
			var fz: float = cz + sin(fa) * fr
			if not _is_realm_spot_clear(fx, fz, rm, 1.8):
				continue
			var fy: float = _sample_satellite_terrain_height(fx, fz, rm)
			if fy < 0.15:
				continue
			var fsc: float = 0.85 + fmod(float(fi) * 0.19, 0.45)
			r_flower_xforms.append(Transform3D(Basis(Vector3.UP, fa).scaled(Vector3.ONE * fsc), Vector3(fx, fy, fz)))
			r_flower_cols.append(accent_col if (num_id == 12 and fi % 2 == 0) else petal_palette[(fi + r_idx) % petal_palette.size()])
			placed_f += 1

		# 250 3-blade player-reactive grass tufts per Realm (2,000 across all 8 realms in 1 MultiMesh draw call!)
		var placed_g: int = 0
		for gi in range(520):
			if placed_g >= 250:
				break
			var ga: float = float(gi) * 2.39996 + float(r_idx) * 0.8
			var gr: float = 9.5 + fmod(float(gi) * 9.73, 31.8)
			var gx: float = cx + cos(ga) * gr
			var gz: float = cz + sin(ga) * gr
			if not _is_realm_spot_clear(gx, gz, rm, 1.3):
				continue
			var gy: float = _sample_satellite_terrain_height(gx, gz, rm)
			if gy < 0.22 or gy > 3.15:
				continue
			var gsc_xz: float = 0.82 + fmod(float(gi) * 0.17, 0.50)
			var gsc_y: float = 0.78 + fmod(float(gi) * 0.29, 0.66)
			r_grass_xforms.append(Transform3D(Basis(Vector3.UP, fmod(ga * 1.9, TAU)).scaled(Vector3(gsc_xz, gsc_y, gsc_xz)), Vector3(gx, gy - 0.02, gz)))
			placed_g += 1

		for bfi in range(3):
			var bfa: float = angle_rad + float(bfi - 1) * 1.2
			var bf_anc := Vector2(cx + sin(bfa) * 16.5, cz + cos(bfa) * 16.5)
			_spawn_butterfly(bf_anc, accent_col if bfi == 0 else petal_palette[(bfi + r_idx) % petal_palette.size()], float(r_idx * 3 + bfi) * 0.9, wing_m)

	# Batch all satellite nature props in shared GPU MultiMeshes with visibility ranges
	var trunk_mat := _make_tree_trunk_material()
	var canopy_mat := _make_tree_canopy_material()
	_spawn_glb_multimesh("RealmOakTrees", "tree_oak", r_oak_xforms, {"Trunk": trunk_mat, "Mat_Trunk": trunk_mat, "Canopy": canopy_mat, "Mat_Canopy": canopy_mat}, {"Canopy": r_oak_cols, "Mat_Canopy": r_oak_cols}, null, true, 290.0, 28.0)
	_spawn_glb_multimesh("RealmPineTrees", "tree_pine", r_pine_xforms, {"Trunk": trunk_mat, "Mat_Trunk": trunk_mat, "Canopy": canopy_mat, "Mat_Canopy": canopy_mat}, {"Canopy": r_pine_cols, "Mat_Canopy": r_pine_cols}, null, true, 290.0, 28.0)
	_spawn_glb_multimesh("RealmCoastalBoulders", "boulder_split", r_boulder_xforms, {"*": _make_rock_pbr_material(Color("#8896A6"))}, {}, null, true, 220.0, 24.0)

	var r_petal_mat := StandardMaterial3D.new()
	r_petal_mat.albedo_color = Color("#FFFFFF"); r_petal_mat.vertex_color_use_as_albedo = true; r_petal_mat.roughness = 0.48
	var r_leaf_mat := StandardMaterial3D.new()
	r_leaf_mat.albedo_color = Color("#2E7D32"); r_leaf_mat.roughness = 0.72
	_spawn_glb_multimesh("RealmFlowerClusters", "realm_flower_cluster", r_flower_xforms, {"ClusterLeavesAndStems": r_leaf_mat, "Mat_Canopy": r_leaf_mat, "ClusterPetals": r_petal_mat, "Mat_Accent": r_petal_mat}, {"ClusterPetals": r_flower_cols, "Mat_Accent": r_flower_cols}, null, false, 125.0, 18.0)

	var r_bush_rock_mat: StandardMaterial3D = _make_rock_pbr_material(Color("#7A8699"))
	var r_berry_mat := StandardMaterial3D.new()
	r_berry_mat.albedo_color = Color("#EC407A")
	r_berry_mat.roughness = 0.24
	r_berry_mat.clearcoat_enabled = true
	r_berry_mat.clearcoat = 0.75
	_spawn_glb_multimesh(
		"RealmLushBushes",
		"lush_bush_cluster",
		r_bush_xforms,
		{"Mat_Canopy": canopy_mat, "Mat_Rock": r_bush_rock_mat, "Mat_Body": r_berry_mat, "Mat_Accent": r_petal_mat},
		{"Mat_Canopy": r_bush_foliage_cols, "Mat_Accent": r_bush_blossom_cols},
		null,
		true,
		165.0,
		20.0
	)

	if not r_grass_xforms.is_empty():
		var r_tuft: ArrayMesh = _create_grass_tuft_mesh()
		var r_gmat: ShaderMaterial = _get_grass_shader_material()
		_add_mm_batch("RealmSwayingGrassTufts", r_tuft, r_gmat, r_grass_xforms, [], Transform3D.IDENTITY, _world_root, false, 95.0, 16.0)

	# 4 Floating Archipelago Hot Air Balloons
	var balloon_specs: Array[Dictionary] = [
		{"angle": 0.55, "rad": 135.0, "alt": 26.0, "scale": 2.3, "speed": 0.032},
		{"angle": 2.15, "rad": 196.0, "alt": 31.0, "scale": 2.6, "speed": -0.025},
		{"angle": 3.75, "rad": 145.0, "alt": 28.0, "scale": 2.4, "speed": 0.029},
		{"angle": 5.35, "rad": 202.0, "alt": 33.0, "scale": 2.7, "speed": -0.022},
	]
	for bi in range(balloon_specs.size()):
		var bs: Dictionary = balloon_specs[bi]
		var b_node := _instantiate_glb_model("hot_air_balloon")
		if b_node == null:
			continue
		var ang: float = float(bs["angle"])
		var rad: float = float(bs["rad"])
		var alt: float = float(bs["alt"])
		b_node.position = Vector3(sin(ang) * rad, alt, cos(ang) * rad)
		b_node.scale = Vector3.ONE * float(bs["scale"])
		_world_root.add_child(b_node)
		_realm_balloons.append({
			"node": b_node,
			"angle": ang,
			"rad": rad,
			"alt": alt,
			"speed": float(bs["speed"]),
			"phase": float(bi) * 1.45,
		})


# ---------------------------------------------------------------------------
# 360° Distant Scenic Backdrop & Ambient Atmosphere Particles
# ---------------------------------------------------------------------------

func _build_scenic_horizon() -> void:
	var horizon_root := Node3D.new()
	horizon_root.name = "ScenicHorizon360"
	_world_root.add_child(horizon_root)

	# 1. Archipelago Mountain Ring (20 sweeping alpine ranges at r = 445..535m, zero shadow/GI cost)
	_mtn_rock_mat = _make_rock_pbr_material(Color("#6E88A8"))
	_mtn_foot_mat = StandardMaterial3D.new()
	_mtn_foot_mat.albedo_color = Color("#4B9474")
	_mtn_foot_mat.roughness = 0.84
	_mtn_snow_mat = StandardMaterial3D.new()
	_mtn_snow_mat.albedo_color = Color("#EDF7FF")
	_mtn_snow_mat.roughness = 0.58

	var mtn_count: int = 20
	for mi in range(mtn_count):
		var m_ang: float = (float(mi) / float(mtn_count)) * TAU + sin(float(mi) * 1.7) * 0.08
		var m_rad: float = 445.0 + fmod(float(mi) * 41.0, 90.0)
		var m_node: Node3D = _instantiate_glb_model("horizon_mountain", {
			"Mat_Rock": _mtn_rock_mat,
			"Mat_Canopy": _mtn_foot_mat,
			"Mat_Snow": _mtn_snow_mat,
		})
		if m_node == null:
			continue
		m_node.name = "HorizonMountain_%d" % mi
		var sc_x: float = 1.65 + fmod(float(mi) * 0.43, 1.10)
		var sc_z: float = 1.55 + fmod(float(mi) * 0.31, 0.95)
		var sc_y: float = 0.68 + fmod(float(mi) * 0.37, 0.62)
		m_node.position = Vector3(sin(m_ang) * m_rad, WATER_Y, cos(m_ang) * m_rad)
		m_node.rotation.y = m_ang + PI + fmod(float(mi) * 1.33, TAU)
		m_node.scale = Vector3(sc_x, sc_y, sc_z)
		_set_backdrop_flags(m_node)
		horizon_root.add_child(m_node)

	# 2. 3D Sculpted Drifting Pixar Cloud Ring (18 clouds at r = 255..435m, y = 80..126m)
	_cloud_mat = StandardMaterial3D.new()
	_cloud_mat.albedo_color = Color("#FFFDF7")
	_cloud_mat.roughness = 0.94
	_cloud_mat.metallic = 0.0
	_cloud_mat.emission_enabled = true
	_cloud_mat.emission = Color("#EAF6FF")
	_cloud_mat.emission_energy_multiplier = 0.14

	var cloud_count: int = 18
	for ci in range(cloud_count):
		var c_ang: float = (float(ci) / float(cloud_count)) * TAU + float(ci % 3) * 0.09
		var c_rad: float = 258.0 + fmod(float(ci) * 53.0, 174.0)
		var c_alt: float = 80.0 + fmod(float(ci) * 19.0, 46.0)
		var c_node: Node3D = _instantiate_glb_model("pixar_cloud", {"Mat_Cloud": _cloud_mat})
		if c_node == null:
			continue
		c_node.name = "HorizonCloud_%d" % ci
		var c_sc: float = 1.38 + fmod(float(ci) * 0.37, 1.24)
		c_node.position = Vector3(sin(c_ang) * c_rad, c_alt, cos(c_ang) * c_rad)
		c_node.rotation.y = c_ang + float(ci) * 0.85
		c_node.scale = Vector3(c_sc, c_sc * 0.88, c_sc)
		_set_backdrop_flags(c_node)
		horizon_root.add_child(c_node)
		_horizon_clouds.append({
			"node": c_node,
			"angle": c_ang,
			"rad": c_rad,
			"alt": c_alt,
			"speed": 0.0055 + float(ci % 4) * 0.0018,
			"phase": float(ci) * 1.17,
		})

	# 3. Four Storybook Coastal Lighthouses on distant sea islets in wide open channels
	var lh_specs: Array[Dictionary] = [
		{"deg": -16.5, "rad": 284.0, "scale": 1.55},
		{"deg": 80.0, "rad": 296.0, "scale": 1.48},
		{"deg": -160.0, "rad": 304.0, "scale": 1.65},
		{"deg": -70.0, "rad": 288.0, "scale": 1.52},
	]
	for li in range(lh_specs.size()):
		var ls: Dictionary = lh_specs[li]
		var la: float = deg_to_rad(float(ls["deg"]))
		var lr: float = float(ls["rad"])
		var lh_glow := StandardMaterial3D.new()
		lh_glow.albedo_color = Color("#FFFBEB")
		lh_glow.emission_enabled = true
		lh_glow.emission = Color("#FDE68A")
		lh_glow.emission_energy_multiplier = 1.4
		lh_glow.roughness = 0.08
		var lh_node: Node3D = _instantiate_glb_model("horizon_lighthouse", {
			"Mat_Rock": _mtn_rock_mat,
			"Mat_Headlight": lh_glow,
		})
		if lh_node == null:
			continue
		lh_node.name = "HorizonLighthouse_%d" % li
		lh_node.position = Vector3(sin(la) * lr, WATER_Y, cos(la) * lr)
		lh_node.rotation.y = la + PI
		lh_node.scale = Vector3.ONE * float(ls["scale"])
		_set_backdrop_flags(lh_node)
		horizon_root.add_child(lh_node)
		_lantern_lights.append({
			"omni": null,
			"globe_mat": lh_glow,
			"phase": float(li) * 1.9 + 0.5,
			"is_lighthouse": true,
			"base_energy": 0.0,
			"base_em": 1.4,
		})

	# 4. Six Charming Bobbing Sailboats (3 inner-channel clear of bridges, 3 outer-sea looping)
	var sb_specs: Array[Dictionary] = [
		{"mode": "arc", "deg": -16.5, "span_deg": 7.5, "rad": 138.0, "speed": 0.22, "scale": 1.28, "col": "#E53935"},
		{"mode": "arc", "deg": 80.0, "span_deg": 7.0, "rad": 144.0, "speed": 0.19, "scale": 1.32, "col": "#FACC15"},
		{"mode": "arc", "deg": -70.0, "span_deg": 7.2, "rad": 140.0, "speed": 0.21, "scale": 1.26, "col": "#29B6F6"},
		{"mode": "loop", "deg": 35.0, "span_deg": 0.0, "rad": 254.0, "speed": 0.022, "scale": 1.52, "col": "#EC407A"},
		{"mode": "loop", "deg": 165.0, "span_deg": 0.0, "rad": 268.0, "speed": -0.019, "scale": 1.48, "col": "#43A047"},
		{"mode": "loop", "deg": -115.0, "span_deg": 0.0, "rad": 280.0, "speed": 0.017, "scale": 1.58, "col": "#AB47BC"},
	]
	for si in range(sb_specs.size()):
		var sbs: Dictionary = sb_specs[si]
		var pen_mat := StandardMaterial3D.new()
		pen_mat.albedo_color = Color(str(sbs["col"]))
		pen_mat.roughness = 0.28
		var sb_node: Node3D = _instantiate_glb_model("horizon_sailboat", {
			"Mat_Accent": pen_mat,
		})
		if sb_node == null:
			continue
		sb_node.name = "HorizonSailboat_%d" % si
		var s_ang: float = deg_to_rad(float(sbs["deg"]))
		var s_rad: float = float(sbs["rad"])
		sb_node.position = Vector3(sin(s_ang) * s_rad, WATER_Y + 0.10, cos(s_ang) * s_rad)
		sb_node.scale = Vector3.ONE * float(sbs["scale"])
		_set_backdrop_flags(sb_node)
		horizon_root.add_child(sb_node)
		_horizon_sailboats.append({
			"node": sb_node,
			"mode": str(sbs["mode"]),
			"base_ang": s_ang,
			"span_rad": deg_to_rad(float(sbs["span_deg"])),
			"rad": s_rad,
			"speed": float(sbs["speed"]),
			"phase": float(si) * 1.41,
		})

	# 5. Majestic Twin Sky Rainbows spanning the distant northern archipelago sky
	_sky_rainbow_root = Node3D.new()
	_sky_rainbow_root.name = "TwinSkyRainbows"
	_sky_rainbow_root.position = Vector3(-36.0, 4.0, -340.0)
	_sky_rainbow_root.rotation.y = 0.22
	horizon_root.add_child(_sky_rainbow_root)

	var rb_sh := Shader.new()
	rb_sh.code = """
shader_type spatial;
render_mode blend_mix, depth_draw_never, cull_disabled, unshaded;

uniform float opacity = 0.34;
uniform float reverse_order = 0.0;
uniform vec3 tint_color : source_color = vec3(1.0, 1.0, 1.0);

void fragment() {
	float v = mix(UV.y, 1.0 - UV.y, reverse_order);
	vec3 c0 = vec3(0.95, 0.26, 0.25);
	vec3 c1 = vec3(0.99, 0.56, 0.14);
	vec3 c2 = vec3(0.99, 0.88, 0.24);
	vec3 c3 = vec3(0.28, 0.80, 0.38);
	vec3 c4 = vec3(0.20, 0.74, 0.98);
	vec3 c5 = vec3(0.38, 0.46, 0.92);
	vec3 c6 = vec3(0.70, 0.34, 0.88);
	float band = clamp(v, 0.0, 1.0) * 6.0;
	vec3 col = c0;
	if (band < 1.0) col = mix(c0, c1, band);
	else if (band < 2.0) col = mix(c1, c2, band - 1.0);
	else if (band < 3.0) col = mix(c2, c3, band - 2.0);
	else if (band < 4.0) col = mix(c3, c4, band - 3.0);
	else if (band < 5.0) col = mix(c4, c5, band - 4.0);
	else col = mix(c5, c6, band - 5.0);

	float end_fade = smoothstep(0.0, 0.16, UV.x) * smoothstep(1.0, 0.84, UV.x);
	float edge_fade = smoothstep(0.0, 0.14, UV.y) * smoothstep(1.0, 0.86, UV.y);
	ALBEDO = col * tint_color;
	ALPHA = opacity * end_fade * edge_fade;
}
"""
	var arc_specs: Array[Dictionary] = [
		{"name": "PrimarySkyRainbow", "r_in": 146.0, "r_out": 161.0, "rev": 0.0, "op": 0.34},
		{"name": "SecondarySkyRainbow", "r_in": 176.0, "r_out": 186.0, "rev": 1.0, "op": 0.16},
	]
	for aspec in arc_specs:
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		var segs: int = 48
		var r_in: float = float(aspec["r_in"])
		var r_out: float = float(aspec["r_out"])
		for si in range(segs):
			var u0: float = float(si) / float(segs)
			var u1: float = float(si + 1) / float(segs)
			var a0: float = lerpf(0.06, PI - 0.06, u0)
			var a1: float = lerpf(0.06, PI - 0.06, u1)
			var p00 := Vector3(cos(a0) * r_in, sin(a0) * r_in, 0.0)
			var p01 := Vector3(cos(a0) * r_out, sin(a0) * r_out, 0.0)
			var p10 := Vector3(cos(a1) * r_in, sin(a1) * r_in, 0.0)
			var p11 := Vector3(cos(a1) * r_out, sin(a1) * r_out, 0.0)

			st.set_uv(Vector2(u0, 0.0)); st.add_vertex(p00)
			st.set_uv(Vector2(u1, 0.0)); st.add_vertex(p10)
			st.set_uv(Vector2(u1, 1.0)); st.add_vertex(p11)

			st.set_uv(Vector2(u0, 0.0)); st.add_vertex(p00)
			st.set_uv(Vector2(u1, 1.0)); st.add_vertex(p11)
			st.set_uv(Vector2(u0, 1.0)); st.add_vertex(p01)
		var rb_mat := ShaderMaterial.new()
		rb_mat.shader = rb_sh
		rb_mat.set_shader_parameter("opacity", float(aspec["op"]))
		rb_mat.set_shader_parameter("reverse_order", float(aspec["rev"]))
		rb_mat.set_shader_parameter("tint_color", Color(1.0, 1.0, 1.0))
		_sky_rainbow_mats.append(rb_mat)

		var rb_mi := MeshInstance3D.new()
		rb_mi.name = str(aspec["name"])
		rb_mi.mesh = st.commit()
		rb_mi.material_override = rb_mat
		rb_mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		rb_mi.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
		_sky_rainbow_root.add_child(rb_mi)


func _build_ambient_particles() -> void:
	_ambient_fx_root = Node3D.new()
	_ambient_fx_root.name = "AmbientAtmosphereFX"
	_ambient_fx_root.position = Vector3(0.0, 2.5, 48.0)
	_world_root.add_child(_ambient_fx_root)

	# 1. Sunlit Floating Pollen (140 particles, explicit generous visibility_aabb, preprocess=1.5)
	_pollen_particles = GPUParticles3D.new()
	_pollen_particles.name = "SunlitPollenParticles"
	_pollen_particles.amount = 140
	_pollen_particles.lifetime = 5.5
	_pollen_particles.preprocess = 1.5
	_pollen_particles.visibility_aabb = AABB(Vector3(-24.0, -6.0, -24.0), Vector3(48.0, 20.0, 48.0))
	_pollen_particles.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	var pol_pm := ParticleProcessMaterial.new()
	pol_pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pol_pm.emission_box_extents = Vector3(20.0, 5.5, 20.0)
	pol_pm.direction = Vector3(0.45, 0.30, 0.25)
	pol_pm.spread = 70.0
	pol_pm.initial_velocity_min = 0.25
	pol_pm.initial_velocity_max = 0.85
	pol_pm.gravity = Vector3(0.12, 0.06, 0.05)
	pol_pm.turbulence_enabled = true
	pol_pm.turbulence_noise_strength = 0.45
	pol_pm.turbulence_noise_scale = 2.4
	pol_pm.scale_min = 0.55
	pol_pm.scale_max = 1.30
	_pollen_particles.process_material = pol_pm

	var pol_mesh := SphereMesh.new()
	pol_mesh.radius = 0.055
	pol_mesh.height = 0.11
	pol_mesh.radial_segments = 6
	pol_mesh.rings = 4
	_pollen_mat = StandardMaterial3D.new()
	_pollen_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_pollen_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_pollen_mat.albedo_color = Color(1.0, 0.96, 0.78, 0.74)
	pol_mesh.material = _pollen_mat
	_pollen_particles.draw_pass_1 = pol_mesh
	_ambient_fx_root.add_child(_pollen_particles)

	# 2. Twinkling Golden-Cyan Fireflies (180 particles, explicit generous visibility_aabb, preprocess=1.5)
	_firefly_particles = GPUParticles3D.new()
	_firefly_particles.name = "TwinklingFireflies"
	_firefly_particles.amount = 180
	_firefly_particles.lifetime = 4.2
	_firefly_particles.preprocess = 1.5
	_firefly_particles.visibility_aabb = AABB(Vector3(-24.0, -6.0, -24.0), Vector3(48.0, 20.0, 48.0))
	_firefly_particles.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	var ff_pm := ParticleProcessMaterial.new()
	ff_pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	ff_pm.emission_box_extents = Vector3(22.0, 4.8, 22.0)
	ff_pm.direction = Vector3(0.0, 0.5, 0.0)
	ff_pm.spread = 180.0
	ff_pm.initial_velocity_min = 0.35
	ff_pm.initial_velocity_max = 1.15
	ff_pm.gravity = Vector3(0.0, 0.10, 0.0)
	ff_pm.turbulence_enabled = true
	ff_pm.turbulence_noise_strength = 0.85
	ff_pm.turbulence_noise_scale = 3.0
	ff_pm.scale_min = 0.60
	ff_pm.scale_max = 1.45
	var ff_grad := Gradient.new()
	ff_grad.add_point(0.0, Color("#FDE047"))
	ff_grad.add_point(0.5, Color("#A5F3FC"))
	ff_grad.add_point(1.0, Color("#FACC15"))
	var ff_gt := GradientTexture1D.new()
	ff_gt.gradient = ff_grad
	ff_pm.color_ramp = ff_gt
	_firefly_particles.process_material = ff_pm

	var ff_mesh := SphereMesh.new()
	ff_mesh.radius = 0.075
	ff_mesh.height = 0.15
	ff_mesh.radial_segments = 6
	ff_mesh.rings = 4
	_firefly_mat = StandardMaterial3D.new()
	_firefly_mat.vertex_color_use_as_albedo = true
	_firefly_mat.albedo_color = Color("#FEF08A")
	_firefly_mat.emission_enabled = true
	_firefly_mat.emission = Color("#A5F3FC").lerp(Color("#FDE047"), 0.58)
	_firefly_mat.emission_energy_multiplier = 2.6
	_firefly_mat.roughness = 0.18
	ff_mesh.material = _firefly_mat
	_firefly_particles.draw_pass_1 = ff_mesh
	_firefly_particles.emitting = false
	_firefly_particles.visible = false
	_ambient_fx_root.add_child(_firefly_particles)


# ---------------------------------------------------------------------------
# Wandering & Realm Combine Buddies (+1..+5)
# ---------------------------------------------------------------------------

func _build_wandering_ones() -> void:
	var anchors: Array[Vector2] = [
		Vector2(-16.0, 22.0),
		Vector2(18.0, 22.0),
		Vector2(-24.0, -14.0),
		Vector2(24.0, -14.0),
		Vector2(-14.0, 54.0),
		Vector2(16.0, 46.0),
		Vector2(-40.0, 18.0),
		Vector2(40.0, -18.0),
		Vector2(-36.0, -34.0),
		Vector2(36.0, -34.0),
		Vector2(-46.0, -4.0),
		Vector2(46.0, 12.0),
		Vector2(-18.0, -48.0),
		Vector2(20.0, -48.0),
		Vector2(-30.0, 42.0),
		Vector2(42.0, 34.0),
		Vector2(-50.0, 28.0),
		Vector2(50.0, -28.0),
		Vector2(-22.0, 4.0),
		Vector2(34.0, -4.0),
	]
	var buddy_nums: Array[int] = [1, 2, 1, 3, 2, 1, 3, 2, 1, 2, 3, 1, 2, 1, 4, 3, 1, 2, 5, 1]
	for i in range(anchors.size()):
		var anc: Vector2 = anchors[i]
		var num_id: int = buddy_nums[i % buddy_nums.size()]
		_create_buddy_entry(num_id, anc, Vector3.ZERO, false, 0.0, i)

	# 2 Gated Combine Buddies per Satellite Realm (16 total; active=false, visible=false until realm unlocked)
	for r_idx in range(realms.size()):
		var rm: Dictionary = realms[r_idx]
		var rid: String = str(rm["id"])
		var cx: float = float(rm["center_x"])
		var cz: float = float(rm["center_z"])
		var a0: float = float(rm["angle_rad"])
		var pair_nums: Array[int] = [1, 2]
		if r_idx % 2 != 0:
			pair_nums = [1, 3]
		for bi in range(2):
			var ba: float = a0 + (0.85 if bi == 0 else -0.85)
			var anc := Vector2(cx + sin(ba) * REALM_RING_RADIUS, cz + cos(ba) * REALM_RING_RADIUS)
			_create_buddy_entry(pair_nums[bi], anc, Vector3.ZERO, false, 0.0, 100 + r_idx * 2 + bi, rid, cx, cz)


func _create_buddy_entry(
	num_id: int,
	anc: Vector2,
	vel: Vector3,
	is_split: bool,
	cooldown: float,
	idx_seed: int,
	realm_id: String = "",
	realm_cx: float = 0.0,
	realm_cz: float = 0.0
) -> void:
	var cid: int = clampi(num_id, 1, 5)
	var is_realm_buddy: bool = not realm_id.is_empty()
	var nb := NumberblockBuilder.new(cid, 0.42)
	nb.name = "CombineBuddy_%d_%d" % [cid, idx_seed]
	var gy: float = sample_ground_height(anc.x, anc.y)
	nb.position = Vector3(anc.x, gy, anc.y)
	nb.set_anim_state("hop" if is_split else "walk")

	var is_active: bool = false
	if is_split:
		is_active = true
	elif is_realm_buddy:
		is_active = bool(_unlocked_realms.get(realm_id, false))
	else:
		is_active = (idx_seed < _configured_roaming_count)

	nb.visible = is_active
	_world_root.add_child(nb)

	var pip := Label3D.new()
	pip.text = "+%d" % cid
	pip.font_size = 48
	pip.outline_size = 10
	pip.outline_modulate = Color("#0F172A")
	pip.modulate = Color("#FDE047")
	pip.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	pip.pixel_size = 0.0068
	pip.position = Vector3(0.0, nb.total_height + 0.72, 0.0)
	nb.add_child(pip)

	buddies.append({
		"number_id": cid,
		"node": nb,
		"label": pip,
		"anchor": anc,
		"radius": 2.8 if is_realm_buddy else (3.2 if is_split else (4.2 + float(idx_seed % 3) * 1.1)),
		"speed": 0.45 + float(idx_seed % 2) * 0.14,
		"phase": float(idx_seed) * 1.05,
		"cooldown": cooldown,
		"vel": vel,
		"is_split": is_split,
		"is_split_origin": is_split,
		"base_index": -1 if (is_split or is_realm_buddy) else idx_seed,
		"realm_id": realm_id,
		"is_realm_buddy": is_realm_buddy,
		"realm_cx": realm_cx,
		"realm_cz": realm_cz,
		"consumed": false,
		"active": is_active,
		"respawn_timer": 0.0,
		"airborne": is_split,
	})


func spawn_split_buddy(num_id: int, pos: Vector3, launch_dir: Vector3) -> void:
	if not is_instance_valid(_world_root):
		return
	var dir_xz := Vector3(launch_dir.x, 0.0, launch_dir.z)
	if dir_xz.length_squared() < 0.01:
		dir_xz = Vector3(1.0, 0.0, 0.0)
	else:
		dir_xz = dir_xz.normalized()
	var vel := Vector3(dir_xz.x * 5.2, 6.2, dir_xz.z * 5.2)
	_create_buddy_entry(clampi(num_id, 1, 5), Vector2(pos.x, pos.z), vel, true, 1.15, buddies.size() + 10)
	var last_b: Dictionary = buddies[buddies.size() - 1]
	last_b["airborne"] = true
	var bn: NumberblockBuilder = last_b["node"] as NumberblockBuilder
	if is_instance_valid(bn):
		bn.position = pos + Vector3(0.0, 0.35, 0.0)


func consume_buddy(idx: int) -> Dictionary:
	if idx < 0 or idx >= buddies.size():
		return {}
	var b: Dictionary = buddies[idx]
	if bool(b.get("consumed", false)) or not bool(b.get("active", true)) or float(b.get("cooldown", 0.0)) > 0.0:
		return {}
	var num_id: int = int(b.get("number_id", 1))
	var bn: Node3D = b.get("node") as Node3D
	var bpos: Vector3 = bn.position if is_instance_valid(bn) else Vector3.ZERO
	if bool(b.get("is_split_origin", false)):
		if is_instance_valid(bn):
			bn.queue_free()
		buddies.remove_at(idx)
	else:
		b["consumed"] = true
		b["active"] = false
		b["respawn_timer"] = 35.0
		if is_instance_valid(bn):
			bn.visible = false
	return {"number_id": num_id, "pos": bpos}


func set_roaming_buddy_count(count: int) -> void:
	_configured_roaming_count = clampi(count, 0, 20)
	for b in buddies:
		if bool(b.get("is_split_origin", false)) or bool(b.get("is_realm_buddy", false)):
			continue
		var bi: int = int(b.get("base_index", -1))
		var should_show: bool = (bi >= 0 and bi < _configured_roaming_count) and not bool(b.get("consumed", false))
		b["active"] = should_show
		var bn: Node3D = b.get("node") as Node3D
		if is_instance_valid(bn):
			bn.visible = should_show


func get_roaming_buddy_count() -> int:
	var total: int = 0
	for b in buddies:
		if bool(b.get("active", true)) and not bool(b.get("consumed", false)):
			total += 1
	return total


func set_buddy_collision_mode(mode: String) -> void:
	if mode in ["combine", "ask", "bounce", "wave"]:
		_buddy_collision_mode = mode


func bounce_buddy(idx: int, away_dir: Vector3) -> bool:
	if idx < 0 or idx >= buddies.size():
		return false
	var b: Dictionary = buddies[idx]
	if bool(b.get("consumed", false)) or not bool(b.get("active", true)) or float(b.get("cooldown", 0.0)) > 0.0:
		return false
	var bn: Node3D = b.get("node") as Node3D
	if not is_instance_valid(bn):
		return false
	var dir_xz := Vector3(away_dir.x, 0.0, away_dir.z)
	if dir_xz.length_squared() < 0.001:
		dir_xz = Vector3(sin(bn.rotation.y), 0.0, cos(bn.rotation.y))
	dir_xz = dir_xz.normalized()
	b["cooldown"] = 1.15
	b["airborne"] = true
	b["vel"] = Vector3(dir_xz.x * 8.5, 7.8, dir_xz.z * 8.5)
	bn.position.y += 0.12
	return true


# ---------------------------------------------------------------------------
# Floating 3D Dialogue Blocks (Full 1..20, Subtraction, Fair-Share 2..6, Arrays <=25)
# ---------------------------------------------------------------------------

func _get_nb_block_color(num_val: int, idx: int = 0) -> Color:
	var cid: int = clampi(num_val, 1, 20)
	if cid == 7:
		return RAINBOW_COLORS[idx % RAINBOW_COLORS.size()]
	if cid == 10:
		return Color("#F8FAFC")
	if cid > 10:
		if idx < 10:
			return Color("#F8FAFC")
		var rem: int = cid - 10
		if rem == 7:
			return RAINBOW_COLORS[(idx - 10) % RAINBOW_COLORS.size()]
		return Color(str(NB_COLORS.get(rem, "#FB8C00")))
	return Color(str(NB_COLORS.get(cid, "#43A047")))


func _build_3d_operator_glyph(op_char: String, pos: Vector3) -> Node3D:
	var op_root := Node3D.new()
	op_root.name = "DialogueOperatorGlyph"
	op_root.position = pos

	var op_mat := StandardMaterial3D.new()
	op_mat.albedo_color = Color("#FEF08A")
	op_mat.emission_enabled = true
	op_mat.emission = Color("#FACC15")
	op_mat.emission_energy_multiplier = 1.65
	op_mat.roughness = 0.16
	op_mat.clearcoat_enabled = true
	op_mat.clearcoat = 0.85

	var bar_m := CapsuleMesh.new()
	bar_m.radius = 0.052
	bar_m.height = 0.38

	match op_char:
		"+":
			var h_bar := MeshInstance3D.new()
			h_bar.mesh = bar_m; h_bar.material_override = op_mat; h_bar.rotation.z = PI * 0.5
			h_bar.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			op_root.add_child(h_bar)
			var v_bar := MeshInstance3D.new()
			v_bar.mesh = bar_m; v_bar.material_override = op_mat
			v_bar.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			op_root.add_child(v_bar)
		"−":
			var m_bar := MeshInstance3D.new()
			m_bar.mesh = bar_m; m_bar.material_override = op_mat; m_bar.rotation.z = PI * 0.5
			m_bar.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			op_root.add_child(m_bar)
		"×":
			var a_bar := MeshInstance3D.new()
			a_bar.mesh = bar_m; a_bar.material_override = op_mat; a_bar.rotation.z = PI * 0.25
			a_bar.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			op_root.add_child(a_bar)
			var b_bar := MeshInstance3D.new()
			b_bar.mesh = bar_m; b_bar.material_override = op_mat; b_bar.rotation.z = -PI * 0.25
			b_bar.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			op_root.add_child(b_bar)
		"÷":
			var d_bar := MeshInstance3D.new()
			d_bar.mesh = bar_m; d_bar.material_override = op_mat; d_bar.rotation.z = PI * 0.5
			d_bar.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			op_root.add_child(d_bar)
			var dot_m := SphereMesh.new()
			dot_m.radius = 0.064
			dot_m.height = 0.128
			for dy in [-0.145, 0.145]:
				var dot_mi := MeshInstance3D.new()
				dot_mi.mesh = dot_m; dot_mi.material_override = op_mat
				dot_mi.position = Vector3(0.0, dy, 0.0)
				dot_mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
				op_root.add_child(dot_mi)
	return op_root


func show_dialogue_blocks(center_pos: Vector3, puzzle: Dictionary) -> void:
	clear_dialogue_blocks()
	if not is_instance_valid(_world_root):
		return
	_dialogue_center = center_pos
	_dialogue_blocks_root = Node3D.new()
	_dialogue_blocks_root.name = "DialogueBlocksRoot"
	_dialogue_blocks_root.position = center_pos + Vector3(0.0, 1.95, 0.0)
	_world_root.add_child(_dialogue_blocks_root)

	var vkind: String = str(puzzle.get("visual_kind", "combine"))
	var lnum: int = int(puzzle.get("left_num", 4))
	var rnum: int = int(puzzle.get("right_num", 1))
	var tot: int = int(puzzle.get("total_num", 5))
	var rows_v: int = maxi(1, int(puzzle.get("rows", 2)))
	var cols_v: int = maxi(1, int(puzzle.get("cols", 2)))

	var items: Array[Dictionary] = []
	var op_glyph_char: String = ""
	var op_glyph_pos := Vector3.ZERO
	match vkind:
		"counting", "count-blocks":
			var cnt: int = clampi(tot if tot > 0 else lnum, 1, 20)
			var cols_c: int = mini(5, cnt)
			var rows_c: int = ceili(float(cnt) / float(cols_c))
			var sz_c: float = 0.25 if cnt <= 10 else 0.21
			var sp_c: float = sz_c * 1.28
			for i in range(cnt):
				var cx_i: int = i % cols_c
				var ry_i: int = i / cols_c
				var px: float = (float(cx_i) - float(cols_c - 1) * 0.5) * sp_c
				var py: float = (float(ry_i) - float(rows_c - 1) * 0.5) * sp_c
				items.append({"pos": Vector3(px, py, 0.0), "col": _get_nb_block_color(cnt, i), "sz": sz_c, "em": 0.45})

		"take-away":
			op_glyph_char = "−"
			op_glyph_pos = Vector3(0.0, 0.0, 0.0)
			var show_l: int = clampi(lnum, 1, 20)
			var show_r: int = clampi(rnum, 0, 20)
			var cols_l: int = 1 if show_l <= 5 else (2 if show_l <= 10 else 4)
			var rows_l: int = ceili(float(show_l) / float(cols_l))
			var sz_t: float = 0.23 if (show_l <= 10 and show_r <= 10) else 0.19
			var sp_t: float = sz_t * 1.24
			for i in range(show_l):
				var lx: float = -0.82 + (float(i % cols_l) - float(cols_l - 1) * 0.5) * sp_t
				var ly: float = (float(i / cols_l) - float(rows_l - 1) * 0.5) * sp_t
				items.append({"pos": Vector3(lx, ly, 0.0), "col": Color("#43A047"), "sz": sz_t, "em": 0.48})
			var cols_r: int = 1 if show_r <= 5 else (2 if show_r <= 10 else 4)
			var rows_r: int = ceili(float(maxi(1, show_r)) / float(cols_r))
			var faded_red := Color(0.94, 0.27, 0.27, 0.42)
			for j in range(show_r):
				var rx: float = 0.82 + (float(j % cols_r) - float(cols_r - 1) * 0.5) * sp_t
				var ry: float = (float(j / cols_r) - float(rows_r - 1) * 0.5) * sp_t
				items.append({"pos": Vector3(rx, ry, 0.0), "col": faded_red, "sz": sz_t, "em": 0.22})

		"array-grid":
			var c_cnt: int = clampi(cols_v, 1, 10)
			var r_cnt: int = clampi(rows_v, 1, 10)
			var prod: int = mini(25, r_cnt * c_cnt)
			var sz_a: float = 0.27 if (c_cnt <= 6 and r_cnt <= 5) else 0.21
			var sp_a: float = sz_a * 1.24
			op_glyph_char = "×"
			op_glyph_pos = Vector3(0.0, float(r_cnt) * sp_a * 0.5 + 0.34, 0.0)
			var a_col: Color = _get_nb_block_color(prod, 0)
			if a_col.get_luminance() > 0.82:
				a_col = Color("#FB8C00")
			var count_a: int = 0
			for ry in range(r_cnt):
				for cx in range(c_cnt):
					if count_a >= 25:
						break
					var px: float = (float(cx) - float(c_cnt - 1) * 0.5) * sp_a
					var py: float = (float(ry) - float(r_cnt - 1) * 0.5) * sp_a
					items.append({"pos": Vector3(px, py, 0.0), "col": a_col, "sz": sz_a, "em": 0.48})
					count_a += 1

		"ten-frame":
			var frame_col: Color = _get_nb_block_color(clampi(lnum, 1, 10), 0)
			var empty_col := Color(0.32, 0.40, 0.52, 0.36)
			for i in range(10):
				var cx: int = i % 5
				var cy: int = 1 - (i / 5)
				var px: float = (float(cx) - 2.0) * 0.35
				var py: float = (float(cy) - 0.5) * 0.35
				var filled: bool = i < lnum
				items.append({"pos": Vector3(px, py, 0.0), "col": frame_col if filled else empty_col, "sz": 0.27, "em": 0.55 if filled else 0.12})

		"fair-share":
			op_glyph_char = "÷"
			op_glyph_pos = Vector3(0.0, 0.72, 0.0)
			var grps: int = clampi(rnum, 2, 6)
			var per_g: int = clampi(lnum / grps if lnum >= grps else int(puzzle.get("correct_choice", 2)), 1, 10)
			var g_step: float = 0.56 if grps <= 5 else 0.46
			var b_cols: int = 2 if per_g > 5 else 1
			var sz_f: float = 0.23 if per_g <= 5 else 0.19
			var sp_f: float = sz_f * 1.24
			for g in range(grps):
				var gx: float = (float(g) - float(grps - 1) * 0.5) * g_step
				var g_col: Color = _get_nb_block_color(per_g, g)
				if g_col.get_luminance() > 0.85:
					g_col = Color("#7E57C2")
				for k in range(per_g):
					var kx: float = gx + (float(k % b_cols) - float(b_cols - 1) * 0.5) * sp_f
					var ky: float = float(k / b_cols) * sp_f - 0.38
					items.append({"pos": Vector3(kx, ky, 0.0), "col": g_col, "sz": sz_f, "em": 0.48})

		"dice-dots":
			var pips: int = clampi(lnum, 1, 6)
			var slots: Array[bool] = [false, false, false, false, false, false, false, false, false]
			match pips:
				1: slots[4] = true
				2: slots[0] = true; slots[8] = true
				3: slots[0] = true; slots[4] = true; slots[8] = true
				4: slots[0] = true; slots[2] = true; slots[6] = true; slots[8] = true
				5: slots[0] = true; slots[2] = true; slots[4] = true; slots[6] = true; slots[8] = true
				6: slots[0] = true; slots[2] = true; slots[3] = true; slots[5] = true; slots[6] = true; slots[8] = true
			for si in range(9):
				if slots[si]:
					var sx: float = float((si % 3) - 1) * 0.36
					var sy: float = float(1 - (si / 3)) * 0.36
					items.append({"pos": Vector3(sx, sy, 0.0), "col": Color("#FFFFFF"), "sz": 0.22, "em": 0.72})

		"sequence":
			var seq: Array = puzzle.get("pattern_seq", [1, 2, -1]) as Array
			var s_cnt: int = mini(6, seq.size())
			for si in range(s_cnt):
				var sv: int = int(seq[si])
				var sx: float = (float(si) - float(s_cnt - 1) * 0.5) * 0.42
				if sv <= 0:
					items.append({"pos": Vector3(sx, 0.20, 0.0), "col": Color("#FACC15"), "sz": 0.30, "em": 1.4, "is_q": true})
				else:
					var st_h: int = clampi(roundi(float(sv) / 3.0), 1, 5)
					var scol: Color = _get_nb_block_color(sv, 0)
					for k in range(st_h):
						items.append({"pos": Vector3(sx, float(k) * 0.25 - 0.25, 0.0), "col": scol, "sz": 0.22, "em": 0.48})

		"number-bond":
			op_glyph_char = "+"
			op_glyph_pos = Vector3(0.0, 0.0, 0.0)
			var show_nb: int = clampi(lnum, 1, 20)
			var cols_nb: int = 1 if show_nb <= 5 else (2 if show_nb <= 10 else 4)
			var rows_nb: int = ceili(float(show_nb) / float(cols_nb))
			var sz_nb: float = 0.23 if show_nb <= 10 else 0.19
			var sp_nb: float = sz_nb * 1.24
			var nb_col: Color = _get_nb_block_color(show_nb, 0)
			for i in range(show_nb):
				var bx: float = -0.72 + (float(i % cols_nb) - float(cols_nb - 1) * 0.5) * sp_nb
				var by: float = (float(i / cols_nb) - float(rows_nb - 1) * 0.5) * sp_nb
				items.append({"pos": Vector3(bx, by, 0.0), "col": nb_col, "sz": sz_nb, "em": 0.48})
			items.append({"pos": Vector3(0.72, 0.15, 0.0), "col": Color("#FACC15"), "sz": 0.34, "em": 1.4, "is_q": true})

		"place-value":
			op_glyph_char = "+"
			op_glyph_pos = Vector3(0.0, 0.0, 0.0)
			for r in range(5):
				for c in range(2):
					var px: float = -0.82 + (float(c) - 0.5) * 0.26
					var py: float = (float(r) - 2.0) * 0.26
					items.append({"pos": Vector3(px, py, 0.0), "col": Color("#FFFFFF"), "sz": 0.22, "em": 0.45})
			var ones: int = clampi(rnum, 0, 10)
			var o_cols: int = 2 if ones > 5 else 1
			var o_rows: int = ceili(float(maxi(1, ones)) / float(o_cols))
			var o_col: Color = _get_nb_block_color(maxi(1, ones), 0)
			for i in range(ones):
				var ox: float = 0.72 + (float(i % o_cols) - float(o_cols - 1) * 0.5) * 0.26
				var oy: float = (float(i / o_cols) - float(o_rows - 1) * 0.5) * 0.26
				items.append({"pos": Vector3(ox, oy, 0.0), "col": o_col, "sz": 0.22, "em": 0.48})

		_: # combine
			op_glyph_char = "+"
			op_glyph_pos = Vector3(0.0, 0.0, 0.0)
			var show_l: int = clampi(lnum, 1, 20)
			var show_r: int = clampi(rnum, 0, 20)
			var cols_l: int = 1 if show_l <= 5 else (2 if show_l <= 10 else 4)
			var rows_l: int = ceili(float(show_l) / float(cols_l))
			var sz_cb: float = 0.23 if (show_l <= 10 and show_r <= 10) else 0.19
			var sp_cb: float = sz_cb * 1.24
			for i in range(show_l):
				var cx: float = -0.78 + (float(i % cols_l) - float(cols_l - 1) * 0.5) * sp_cb
				var cy: float = (float(i / cols_l) - float(rows_l - 1) * 0.5) * sp_cb
				items.append({"pos": Vector3(cx, cy, 0.0), "col": Color("#43A047"), "sz": sz_cb, "em": 0.48})
			var cols_r: int = 1 if show_r <= 5 else (2 if show_r <= 10 else 4)
			var rows_r: int = ceili(float(maxi(1, show_r)) / float(cols_r))
			for j in range(show_r):
				var rx: float = 0.78 + (float(j % cols_r) - float(cols_r - 1) * 0.5) * sp_cb
				var ry: float = (float(j / cols_r) - float(rows_r - 1) * 0.5) * sp_cb
				items.append({"pos": Vector3(rx, ry, 0.0), "col": Color("#FACC15"), "sz": sz_cb, "em": 0.48})

	if _pixar_block_shader == null and ResourceLoader.exists("res://shaders/pixar_block_sss.gdshader"):
		_pixar_block_shader = load("res://shaders/pixar_block_sss.gdshader") as Shader

	for idx in range(items.size()):
		var it: Dictionary = items[idx]
		var sz: float = float(it["sz"])
		var col: Color = it["col"] as Color
		var base_em: float = float(it.get("em", 0.45))
		var mat: Material = null
		if col.a >= 0.99 and _pixar_block_shader != null:
			var smat := ShaderMaterial.new()
			smat.shader = _pixar_block_shader
			smat.set_shader_parameter("albedo_color", col)
			var is_white_ten: bool = col.get_luminance() > 0.88
			smat.set_shader_parameter("has_border", 1.0 if is_white_ten else 0.0)
			smat.set_shader_parameter("border_color", Color("#E53935") if is_white_ten else col)
			smat.set_shader_parameter("ao_strength", 0.22)
			smat.set_shader_parameter("rim_strength", 0.18)
			smat.set_shader_parameter("sss_strength", 0.38)
			mat = smat
		else:
			var std_mat := StandardMaterial3D.new()
			std_mat.albedo_color = col
			std_mat.emission_enabled = true
			std_mat.emission = Color(col.r, col.g, col.b, 1.0)
			std_mat.emission_energy_multiplier = base_em
			std_mat.roughness = 0.22
			std_mat.clearcoat_enabled = true
			std_mat.clearcoat = 0.72
			if col.a < 0.99:
				std_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			mat = std_mat

		var cube := MeshInstance3D.new()
		cube.mesh = NumberblockBuilder._get_rounded_cube_mesh(sz, sz * 0.16)
		cube.material_override = mat
		cube.position = it["pos"] as Vector3
		if bool(it.get("is_q", false)):
			cube.rotation = Vector3(0.6, 0.7, 0.5)
		cube.set_meta("base_pos", cube.position)
		cube.set_meta("base_col", col)
		cube.set_meta("base_em", base_em)
		cube.set_meta("mat", mat)
		_dialogue_blocks_root.add_child(cube)
		_dialogue_block_items.append(cube)

	if not op_glyph_char.is_empty():
		var op_node: Node3D = _build_3d_operator_glyph(op_glyph_char, op_glyph_pos)
		_dialogue_blocks_root.add_child(op_node)


func clear_dialogue_blocks() -> void:
	_dialogue_block_items.clear()
	_dialogue_highlight_idx = -1
	if is_instance_valid(_dialogue_blocks_root):
		_dialogue_blocks_root.queue_free()
		_dialogue_blocks_root = null


func highlight_dialogue_block(step_idx: int) -> void:
	_dialogue_highlight_idx = step_idx
	for i in range(_dialogue_block_items.size()):
		var item: Node3D = _dialogue_block_items[i]
		if not is_instance_valid(item):
			continue
		var mat_v: Variant = item.get_meta("mat")
		var base_col: Color = item.get_meta("base_col") as Color
		var base_em: float = float(item.get_meta("base_em", 0.45))
		if i == step_idx:
			item.scale = Vector3.ONE * 1.32
			if mat_v is ShaderMaterial:
				var sm: ShaderMaterial = mat_v as ShaderMaterial
				sm.set_shader_parameter("albedo_color", Color("#FEF08A"))
				sm.set_shader_parameter("rim_strength", 0.46)
			elif mat_v is StandardMaterial3D:
				var std_m: StandardMaterial3D = mat_v as StandardMaterial3D
				std_m.albedo_color = Color("#FEF08A")
				std_m.emission = Color("#FACC15")
				std_m.emission_energy_multiplier = 2.2
		else:
			item.scale = Vector3.ONE
			if mat_v is ShaderMaterial:
				var sm2: ShaderMaterial = mat_v as ShaderMaterial
				sm2.set_shader_parameter("albedo_color", base_col)
				sm2.set_shader_parameter("rim_strength", 0.18)
			elif mat_v is StandardMaterial3D:
				var std_m2: StandardMaterial3D = mat_v as StandardMaterial3D
				std_m2.albedo_color = base_col
				std_m2.emission = Color(base_col.r, base_col.g, base_col.b, 1.0)
				std_m2.emission_energy_multiplier = base_em


# ---------------------------------------------------------------------------
# Per-Frame World Animation Update
# ---------------------------------------------------------------------------

func update_world(
	dt: float,
	elapsed: float,
	player_pos: Vector3,
	befriended: Dictionary,
	opened_chests: Dictionary,
	completed_shrines: Dictionary = {},
	activated_pads: Dictionary = {}
) -> void:
	# 10 Hz distance-throttled animation tick for distant actors (60-120m); paused > 120m
	_slow_tick_accum += dt
	var do_slow_tick: bool = false
	var slow_dt: float = dt
	if _slow_tick_accum >= 0.10:
		do_slow_tick = true
		slow_dt = _slow_tick_accum
		_slow_tick_accum = 0.0
	const NEAR_DIST_SQ: float = 3600.0 # 60m
	const FAR_DIST_SQ: float = 14400.0 # 120m

	# Snap concentric ring ocean mesh smoothly to 2.0m grid increments around player
	if is_instance_valid(_ocean_mesh_inst):
		_ocean_mesh_inst.position = Vector3(roundf(player_pos.x * 0.5) * 2.0, WATER_Y, roundf(player_pos.z * 0.5) * 2.0)

	if is_instance_valid(_grass_shader_mat):
		_grass_shader_mat.set_shader_parameter("player_world_pos", player_pos)

	if is_instance_valid(_ambient_fx_root):
		_ambient_fx_root.position = Vector3(player_pos.x, maxf(player_pos.y + 1.8, 1.8), player_pos.z)

	if is_instance_valid(_fountain_crystal):
		_fountain_crystal.rotation.y = elapsed * 1.35
		_fountain_crystal.position.y = 4.45 + sin(elapsed * 2.2) * 0.25

	for i in range(_morph_rings.size()):
		var ring: MeshInstance3D = _morph_rings[i]
		if is_instance_valid(ring):
			ring.position.y = 0.54 + sin(elapsed * 3.0 - float(i) * 0.55) * 0.045
	if is_instance_valid(_morph_star):
		_morph_star.rotation.y = elapsed * 1.6
		_morph_star.position.y = 2.45 + sin(elapsed * 2.4) * 0.18

	if is_instance_valid(_dice_sculpture_die):
		_dice_sculpture_die.rotation.y = elapsed * 0.85
	for bp in _bounce_pads:
		var bp_pos: Vector3 = bp.get("pos", Vector3.ZERO) as Vector3
		var bp_d2: float = (player_pos.x - bp_pos.x) * (player_pos.x - bp_pos.x) + (player_pos.z - bp_pos.z) * (player_pos.z - bp_pos.z)
		var b_anim: float = float(bp.get("bounce_anim", 0.0))
		if b_anim <= 0.0:
			if bp_d2 > FAR_DIST_SQ:
				continue
			if bp_d2 > NEAR_DIST_SQ and not do_slow_tick:
				continue
		var ph: float = float(bp.get("phase", 0.0))
		var ring: MeshInstance3D = bp.get("ring") as MeshInstance3D
		if is_instance_valid(ring):
			ring.position.y = 0.30 + sin(elapsed * 3.5 + ph) * 0.06
		var bp_glb: Node3D = bp.get("glb") as Node3D
		if is_instance_valid(bp_glb):
			if b_anim > 0.0:
				b_anim = maxf(0.0, b_anim - dt * 3.6)
				bp["bounce_anim"] = b_anim
				var sy: float = 1.0 + sin(b_anim * PI * 2.5) * 0.30 * b_anim
				var sxz: float = 1.0 / sqrt(maxf(0.55, sy))
				bp_glb.scale = Vector3(sxz, sy, sxz)
			else:
				bp_glb.scale = Vector3.ONE
			var c_node: Node3D = bp.get("cushion") as Node3D
			var s_node: Node3D = bp.get("star") as Node3D
			var pulse_y: float = sin(elapsed * 3.2 + ph) * 0.032
			if is_instance_valid(c_node):
				c_node.position.y = float(bp.get("cushion_base_y", 0.65)) + pulse_y
			if is_instance_valid(s_node):
				s_node.position.y = float(bp.get("star_base_y", 0.81)) + pulse_y

	for wp in _weight_pads:
		var wp_pos: Vector3 = wp.get("pos", Vector3.ZERO) as Vector3
		var wp_d2: float = (player_pos.x - wp_pos.x) * (player_pos.x - wp_pos.x) + (player_pos.z - wp_pos.z) * (player_pos.z - wp_pos.z)
		if wp_d2 > FAR_DIST_SQ or (wp_d2 > NEAR_DIST_SQ and not do_slow_tick):
			continue
		var cr: MeshInstance3D = wp.get("crystal") as MeshInstance3D
		if is_instance_valid(cr) and cr.visible:
			cr.rotation.y = elapsed * 2.1
			cr.position.y = 1.32 + sin(elapsed * 2.8) * 0.14

	for rwp in realm_weight_pads:
		var rpid: String = str(rwp["id"])
		var r_act: bool = bool(rwp.get("activated", false) or activated_pads.get(rpid, false))
		if r_act and not bool(rwp.get("activated", false)):
			set_realm_pad_activated(rpid, true, false)
		var rwp_pos: Vector3 = rwp.get("pos", Vector3.ZERO) as Vector3
		var rwp_d2: float = (player_pos.x - rwp_pos.x) * (player_pos.x - rwp_pos.x) + (player_pos.z - rwp_pos.z) * (player_pos.z - rwp_pos.z)
		if rwp_d2 > FAR_DIST_SQ or (rwp_d2 > NEAR_DIST_SQ and not do_slow_tick):
			continue
		var rcr: MeshInstance3D = rwp.get("crystal") as MeshInstance3D
		if is_instance_valid(rcr) and rcr.visible:
			rcr.rotation.y = elapsed * 2.1
			rcr.position.y = 1.32 + sin(elapsed * 2.8) * 0.14

	for rid_fx in _realm_monument_fx.keys():
		var fx_n: Node3D = _realm_monument_fx[rid_fx] as Node3D
		if is_instance_valid(fx_n) and fx_n.visible:
			fx_n.rotation.y = elapsed * 0.65
			fx_n.scale = fx_n.scale.lerp(Vector3.ONE, clampf(dt * 4.5, 0.0, 1.0))

	for did in _district_anim_timers.keys().duplicate():
		var t_rem: float = float(_district_anim_timers[did]) - dt
		if t_rem <= 0.0:
			_district_anim_timers.erase(did)
		else:
			_district_anim_timers[did] = t_rem
		var prog: float = 1.0 - clampf(t_rem / 1.6, 0.0, 1.0)
		if did == "npc-four" and is_instance_valid(_four_bridge_root):
			_four_bridge_root.scale.y = lerpf(0.05, 1.0, prog)
		elif did == "npc-seven" and is_instance_valid(_seven_bridge_root):
			_seven_bridge_root.scale.y = lerpf(0.05, 1.0, prog)
		elif did == "npc-ten" and is_instance_valid(_ten_rocket_vessel):
			_ten_rocket_vessel.position.y = sin(prog * PI) * 4.2 + prog * 2.4
			if is_instance_valid(_ten_launch_ring):
				var sc_r: float = 1.0 + prog * 1.2
				_ten_launch_ring.scale = Vector3(sc_r, 1.0, sc_r)

	if bool(_transformed_districts.get("npc-ten", false)) and not _district_anim_timers.has("npc-ten"):
		if is_instance_valid(_ten_rocket_vessel):
			_ten_rocket_vessel.position.y = 2.4 + sin(elapsed * 2.2) * 0.35
	if bool(_transformed_districts.get("npc-three", false)):
		for ri in range(_three_rings.size()):
			var jr: Node3D = _three_rings[ri]
			if is_instance_valid(jr):
				var ang: float = elapsed * 1.8 + float(ri) * TAU / 3.0
				jr.position = Vector3(cos(ang) * 4.2, 6.2 + sin(elapsed * 3.0 + float(ri)) * 0.55, sin(ang) * 4.2)
				jr.rotation.y = elapsed * 2.5
	if bool(_transformed_districts.get("npc-twelve", false)):
		for bi in range(_twelve_blooms.size()):
			var bl: Node3D = _twelve_blooms[bi]
			if is_instance_valid(bl):
				var sc_b: float = 1.0 + sin(elapsed * 2.6 + float(bi) * 0.7) * 0.08
				bl.scale = Vector3.ONE * sc_b

	for bf in _butterflies:
		var br: Node3D = bf["root"] as Node3D
		if not is_instance_valid(br):
			continue
		var anc: Vector2 = bf["anchor"] as Vector2
		var bf_d2: float = (player_pos.x - anc.x) * (player_pos.x - anc.x) + (player_pos.z - anc.y) * (player_pos.z - anc.y)
		if bf_d2 > 8100.0: # matches 90m visibility_range_end
			continue
		if bf_d2 > NEAR_DIST_SQ and not do_slow_tick:
			continue
		var ph: float = float(bf["phase"])
		var bx: float = anc.x + sin(elapsed * 0.8 + ph) * 3.2
		var bz: float = anc.y + cos(elapsed * 0.65 + ph) * 3.2
		var by: float = sample_ground_height(bx, bz) + 1.35 + sin(elapsed * 3.1 + ph) * 0.38
		br.position = Vector3(bx, by, bz)
		br.rotation.y = elapsed * 0.8 + ph
		var flap: float = sin(elapsed * 16.0 + ph) * 0.65
		var lw: MeshInstance3D = bf["l_wing"] as MeshInstance3D
		var rw: MeshInstance3D = bf["r_wing"] as MeshInstance3D
		if is_instance_valid(lw):
			lw.rotation.z = flap
		if is_instance_valid(rw):
			rw.rotation.z = -flap

	for rb in _realm_balloons:
		var bn: Node3D = rb["node"] as Node3D
		if not is_instance_valid(bn):
			continue
		var bang: float = float(rb["angle"]) + elapsed * float(rb["speed"])
		var brad: float = float(rb["rad"])
		var balt: float = float(rb["alt"]) + sin(elapsed * 0.65 + float(rb["phase"])) * 2.2
		bn.position = Vector3(sin(bang) * brad, balt, cos(bang) * brad)
		bn.rotation.y = elapsed * 0.14 + float(rb["phase"])

	# Slowly drifting 3D sculpted horizon clouds
	for hc in _horizon_clouds:
		var cnode: Node3D = hc["node"] as Node3D
		if not is_instance_valid(cnode):
			continue
		var cang: float = float(hc["angle"]) + elapsed * float(hc["speed"])
		var crad: float = float(hc["rad"])
		var calt: float = float(hc["alt"]) + sin(elapsed * 0.25 + float(hc["phase"])) * 1.4
		cnode.position = Vector3(sin(cang) * crad, calt, cos(cang) * crad)

	# Gliding & ocean-swell bobbing horizon sailboats
	for sb in _horizon_sailboats:
		var snode: Node3D = sb["node"] as Node3D
		if not is_instance_valid(snode):
			continue
		var sph: float = float(sb["phase"])
		var srad: float = float(sb["rad"])
		var s_ang: float = float(sb["base_ang"])
		var heading_sign: float = 1.0
		if str(sb["mode"]) == "arc":
			var spd_a: float = float(sb["speed"])
			var span_r: float = float(sb["span_rad"])
			s_ang += sin(elapsed * spd_a + sph) * span_r
			heading_sign = 1.0 if cos(elapsed * spd_a + sph) >= 0.0 else -1.0
		else:
			var spd_l: float = float(sb["speed"])
			s_ang += elapsed * spd_l
			heading_sign = 1.0 if spd_l >= 0.0 else -1.0
		var bob_y: float = WATER_Y + 0.10 + sin(elapsed * 1.65 + sph) * 0.12
		snode.position = Vector3(sin(s_ang) * srad, bob_y, cos(s_ang) * srad)
		var tx_dir: float = cos(s_ang) * heading_sign
		var tz_dir: float = -sin(s_ang) * heading_sign
		snode.rotation.y = atan2(tx_dir, tz_dir)
		snode.rotation.x = sin(elapsed * 1.45 + sph) * 0.042
		snode.rotation.z = cos(elapsed * 1.85 + sph * 1.3) * 0.062

	# Gentle warm Starlight lantern flicker & lighthouse beacon pulse
	if _current_atmosphere == "starlight" or _current_atmosphere == "sunset":
		for le in _lantern_lights:
			var lph: float = float(le["phase"])
			var is_lh: bool = bool(le.get("is_lighthouse", false))
			if is_lh:
				var gmat: StandardMaterial3D = le.get("globe_mat") as StandardMaterial3D
				if is_instance_valid(gmat):
					var b_em: float = float(le.get("base_em", 4.4))
					gmat.emission_energy_multiplier = b_em * (0.82 + 0.28 * (0.5 + 0.5 * sin(elapsed * 1.8 + lph)))
			elif _current_atmosphere == "starlight":
				var omni: OmniLight3D = le.get("omni") as OmniLight3D
				if is_instance_valid(omni):
					var base_e: float = float(le.get("base_energy", 3.4))
					var flick: float = 0.93 + 0.07 * sin(elapsed * 4.2 + lph) * cos(elapsed * 2.7 + lph * 1.3)
					omni.light_energy = base_e * flick

	if is_instance_valid(_dialogue_blocks_root):
		_dialogue_blocks_root.position.y = _dialogue_center.y + 1.95 + sin(elapsed * 2.4) * 0.10
		_dialogue_blocks_root.rotation.y = sin(elapsed * 0.9) * 0.25
		for i in range(_dialogue_block_items.size()):
			var item: Node3D = _dialogue_block_items[i]
			if is_instance_valid(item):
				var bp: Vector3 = item.get_meta("base_pos") as Vector3
				var extra_y: float = 0.14 if i == _dialogue_highlight_idx else 0.0
				item.position = bp + Vector3(0.0, sin(elapsed * 3.2 + float(i) * 0.5) * 0.04 + extra_y, 0.0)

	# 8 Hub NPCs (distance-throttled: 10 Hz beyond 60m, paused beyond 120m)
	for entry in npcs:
		var ep: Vector3 = entry["pos"] as Vector3
		var ed2: float = (player_pos.x - ep.x) * (player_pos.x - ep.x) + (player_pos.z - ep.z) * (player_pos.z - ep.z)
		if ed2 > FAR_DIST_SQ:
			continue
		if ed2 > NEAR_DIST_SQ:
			if do_slow_tick:
				_animate_npc_entry(entry, slow_dt, elapsed, player_pos, bool(befriended.get(str(entry["id"]), false)))
		else:
			_animate_npc_entry(entry, dt, elapsed, player_pos, bool(befriended.get(str(entry["id"]), false)))

	# 8 Realm Hosts (distance-throttled)
	for h_entry in realm_hosts:
		var hp: Vector3 = h_entry["pos"] as Vector3
		var hd2: float = (player_pos.x - hp.x) * (player_pos.x - hp.x) + (player_pos.z - hp.z) * (player_pos.z - hp.z)
		if hd2 > FAR_DIST_SQ:
			continue
		var hid: String = str(h_entry["id"])
		var h_done: bool = bool(befriended.get(hid, false) or befriended.get(str(h_entry["realm_id"]), false))
		if hd2 > NEAR_DIST_SQ:
			if do_slow_tick:
				_animate_npc_entry(h_entry, slow_dt, elapsed, player_pos, h_done)
		else:
			_animate_npc_entry(h_entry, dt, elapsed, player_pos, h_done)

	# 6 Hub Chests (distance-throttled unless actively animating open/close)
	for c_entry in chests:
		var cid: String = str(c_entry["id"])
		var is_open: bool = bool(opened_chests.get(cid, false))
		var target_a: float = 1.0 if is_open else 0.0
		var prev_a: float = float(c_entry["opened_anim"])
		var animating_lid: bool = absf(prev_a - target_a) > 0.005
		var cp: Vector3 = c_entry["pos"] as Vector3
		var cd2: float = (player_pos.x - cp.x) * (player_pos.x - cp.x) + (player_pos.z - cp.z) * (player_pos.z - cp.z)
		if not animating_lid:
			if cd2 > FAR_DIST_SQ:
				continue
			if cd2 > NEAR_DIST_SQ and not do_slow_tick:
				continue
		var step_dt: float = dt if (cd2 <= NEAR_DIST_SQ or animating_lid) else slow_dt
		var cur_a: float = lerpf(prev_a, target_a, clampf(step_dt * 7.0, 0.0, 1.0))
		c_entry["opened_anim"] = cur_a
		var lid_p: Node3D = c_entry["lid_pivot"] as Node3D
		if is_instance_valid(lid_p):
			lid_p.rotation.x = -cur_a * 1.55
		var c_shim: Node3D = c_entry.get("shimmer") as Node3D
		if is_instance_valid(c_shim):
			c_shim.visible = cur_a > 0.05
			if c_shim.visible:
				c_shim.scale = Vector3.ONE * clampf(cur_a, 0.1, 1.0)
				c_shim.position.y = 0.60 + sin(elapsed * 3.2) * 0.04
				c_shim.rotation.y = elapsed * 1.1
		var c_gl: OmniLight3D = c_entry.get("glow_light") as OmniLight3D
		if is_instance_valid(c_gl):
			c_gl.light_energy = cur_a * 2.4
		var halo: MeshInstance3D = c_entry["halo"] as MeshInstance3D
		if is_instance_valid(halo):
			halo.material_override = _chest_emerald_halo_mat if is_open else _chest_gold_halo_mat
			var pulse: float = 1.0 if is_open else (1.0 + sin(elapsed * 3.2) * 0.09)
			halo.scale = Vector3(pulse, 1.0, pulse)

	# 8 Realm Chests (distance-throttled unless actively animating)
	for rc_entry in realm_chests:
		var rcid: String = str(rc_entry["id"])
		var rc_open: bool = bool(opened_chests.get(rcid, false) or rc_entry.get("opened", false))
		rc_entry["opened"] = rc_open
		var rc_target: float = 1.0 if rc_open else 0.0
		var rc_prev: float = float(rc_entry["opened_anim"])
		var rc_animating: bool = absf(rc_prev - rc_target) > 0.005
		var rcp: Vector3 = rc_entry["pos"] as Vector3
		var rcd2: float = (player_pos.x - rcp.x) * (player_pos.x - rcp.x) + (player_pos.z - rcp.z) * (player_pos.z - rcp.z)
		if not rc_animating:
			if rcd2 > FAR_DIST_SQ:
				continue
			if rcd2 > NEAR_DIST_SQ and not do_slow_tick:
				continue
		var rstep_dt: float = dt if (rcd2 <= NEAR_DIST_SQ or rc_animating) else slow_dt
		var rc_cur: float = lerpf(rc_prev, rc_target, clampf(rstep_dt * 7.0, 0.0, 1.0))
		rc_entry["opened_anim"] = rc_cur
		var rc_lid: Node3D = rc_entry["lid_node"] as Node3D
		if is_instance_valid(rc_lid):
			rc_lid.rotation.x = -rc_cur * 1.55
		var rc_shim: Node3D = rc_entry.get("shimmer") as Node3D
		if is_instance_valid(rc_shim):
			rc_shim.visible = rc_cur > 0.05
			if rc_shim.visible:
				rc_shim.scale = Vector3.ONE * clampf(rc_cur, 0.1, 1.0)
				rc_shim.position.y = 0.60 + sin(elapsed * 3.2) * 0.04
				rc_shim.rotation.y = elapsed * 1.1
		var rc_gl: OmniLight3D = rc_entry.get("glow_light") as OmniLight3D
		if is_instance_valid(rc_gl):
			rc_gl.light_energy = rc_cur * 2.4
		var rc_halo: MeshInstance3D = rc_entry["halo_node"] as MeshInstance3D
		if is_instance_valid(rc_halo):
			rc_halo.material_override = _chest_emerald_halo_mat if rc_open else _chest_gold_halo_mat
			var r_pulse: float = 1.0 if rc_open else (1.0 + sin(elapsed * 3.2) * 0.09)
			rc_halo.scale = Vector3(r_pulse, 1.0, r_pulse)
		var rc_beacon: Node3D = rc_entry["beacon_node"] as Node3D
		if is_instance_valid(rc_beacon):
			rc_beacon.visible = not rc_open
			if not rc_open:
				rc_beacon.rotation.y = elapsed * 2.0
				rc_beacon.position.y = 2.05 + sin(elapsed * 2.8) * 0.16

	# 56 Spinning Golden Numberblobs (MultiMesh-batched, distance-throttled!)
	var hidden_blob_xf := Transform3D(Basis().scaled(Vector3.ZERO), Vector3(0.0, -9999.0, 0.0))
	for b_entry in blobs:
		var mm_i: int = int(b_entry.get("mm_idx", -1))
		if bool(b_entry["collected"]):
			if not bool(b_entry.get("mm_hidden", false)):
				b_entry["mm_hidden"] = true
				_set_blob_mm_transform(mm_i, hidden_blob_xf)
			continue
		var rid_b: String = str(b_entry.get("realm_id", ""))
		var was_hidden: bool = bool(b_entry.get("mm_hidden", false))
		if not rid_b.is_empty():
			var can_see: bool = bool(_unlocked_realms.get(rid_b, false))
			if not can_see:
				if not was_hidden:
					b_entry["mm_hidden"] = true
					_set_blob_mm_transform(mm_i, hidden_blob_xf)
				continue
		var bp: Vector3 = b_entry["base_pos"] as Vector3
		var bd2: float = (player_pos.x - bp.x) * (player_pos.x - bp.x) + (player_pos.z - bp.z) * (player_pos.z - bp.z)
		if not was_hidden:
			if bd2 > FAR_DIST_SQ:
				continue
			if bd2 > NEAR_DIST_SQ and not do_slow_tick:
				continue
		b_entry["mm_hidden"] = false
		var ph: float = float(b_entry["phase"])
		var b_pos := Vector3(bp.x, bp.y + sin(elapsed * 3.0 + ph) * 0.16, bp.z)
		var b_xf := Transform3D(Basis(Vector3.UP, elapsed * 2.4 + ph), b_pos)
		_set_blob_mm_transform(mm_i, b_xf)

	# Combine Buddies (20 Hub + 16 Gated Realm + launched Split Buddies, distance-throttled!)
	for f_entry in buddies:
		var fn: NumberblockBuilder = f_entry["node"] as NumberblockBuilder
		if not is_instance_valid(fn):
			continue
		var is_split_origin: bool = bool(f_entry.get("is_split_origin", false))
		var is_realm_b: bool = bool(f_entry.get("is_realm_buddy", false))
		var b_rid: String = str(f_entry.get("realm_id", ""))
		var base_index: int = int(f_entry.get("base_index", -1))

		if is_realm_b:
			if not bool(_unlocked_realms.get(b_rid, false)):
				f_entry["active"] = false
				fn.visible = false
				continue
		elif not is_split_origin and base_index >= _configured_roaming_count:
			f_entry["active"] = false
			fn.visible = false
			continue

		if bool(f_entry.get("consumed", false)):
			var rt: float = float(f_entry.get("respawn_timer", 0.0))
			if rt > 0.0:
				rt -= dt
				f_entry["respawn_timer"] = rt
				if rt <= 0.0 and (is_realm_b or base_index < _configured_roaming_count):
					f_entry["respawn_timer"] = 0.0
					f_entry["consumed"] = false
					f_entry["active"] = true
					fn.visible = true
			continue

		if is_realm_b and not bool(f_entry.get("active", false)):
			f_entry["active"] = true
			fn.visible = true

		var cd: float = float(f_entry.get("cooldown", 0.0))
		if cd > 0.0:
			f_entry["cooldown"] = maxf(0.0, cd - dt)
		if bool(f_entry.get("airborne", false)):
			var vel: Vector3 = f_entry["vel"] as Vector3
			vel.y -= 22.0 * dt
			fn.position += vel * dt
			if is_realm_b:
				var rcx: float = float(f_entry.get("realm_cx", 0.0))
				var rcz: float = float(f_entry.get("realm_cz", 0.0))
				var dv_b := Vector2(fn.position.x - rcx, fn.position.z - rcz)
				if dv_b.length() > REALM_PLAYABLE_RADIUS and dv_b.length() > 0.001:
					dv_b = dv_b.normalized() * REALM_PLAYABLE_RADIUS
					fn.position.x = rcx + dv_b.x
					fn.position.z = rcz + dv_b.y
			else:
				var r_b: float = Vector2(fn.position.x, fn.position.z).length()
				if r_b > MAX_PLAYABLE_RADIUS and r_b > 0.001:
					var sc_b: float = MAX_PLAYABLE_RADIUS / r_b
					fn.position.x *= sc_b
					fn.position.z *= sc_b
			var gy_s: float = sample_ground_height(fn.position.x, fn.position.z)
			if fn.position.y <= gy_s:
				fn.position.y = gy_s
				if vel.y < -3.5:
					vel.y = -vel.y * 0.30
					vel.x *= 0.45
					vel.z *= 0.45
					f_entry["vel"] = vel
				else:
					f_entry["airborne"] = false
					f_entry["is_split"] = false
					var settled := Vector2(fn.position.x, fn.position.z)
					var cur_rad: float = float(f_entry.get("radius", 3.5))
					var cur_spd: float = float(f_entry.get("speed", 0.5))
					f_entry["phase"] = -elapsed * cur_spd
					f_entry["anchor"] = settled - Vector2(cur_rad, 0.0)
					f_entry["vel"] = Vector3.ZERO
			else:
				f_entry["vel"] = vel
			fn.set_anim_state("hop")
			fn.update_anim(dt, 0.85, 0.0)
			continue

		var anc: Vector2 = f_entry["anchor"] as Vector2
		var f_d2: float = (player_pos.x - anc.x) * (player_pos.x - anc.x) + (player_pos.z - anc.y) * (player_pos.z - anc.y)
		if f_d2 > FAR_DIST_SQ:
			continue
		if f_d2 > NEAR_DIST_SQ and not do_slow_tick:
			continue
		var f_dt: float = dt if f_d2 <= NEAR_DIST_SQ else slow_dt

		var rad: float = float(f_entry["radius"])
		var spd: float = float(f_entry["speed"])
		var ph: float = float(f_entry["phase"])
		var ang: float = elapsed * spd + ph
		var nx: float = anc.x + cos(ang) * rad
		var nz: float = anc.y + sin(ang) * rad
		var dist_p: float = Vector2(player_pos.x - nx, player_pos.z - nz).length()
		if dist_p < 5.8:
			fn.set_anim_state("wave")
			fn.rotation.y = lerp_angle(fn.rotation.y, atan2(player_pos.x - nx, player_pos.z - nz), clampf(f_dt * 8.0, 0.0, 1.0))
			fn.set_look_yaw(0.0)
			fn.update_anim(f_dt, 0.25, 0.0)
		else:
			fn.set_anim_state("walk")
			fn.position = Vector3(nx, sample_ground_height(nx, nz), nz)
			var vx: float = -sin(ang) * rad * spd
			var vz: float = cos(ang) * rad * spd
			fn.rotation.y = lerp_angle(fn.rotation.y, atan2(vx, vz), clampf(f_dt * 8.0, 0.0, 1.0))
			fn.set_look_yaw(0.0)
			fn.update_anim(f_dt, 0.65, 0.0)

	# Expanded Satellite Realms & Causeway Bridges
	for rm in realms:
		var unl: bool = bool(rm.get("unlocked", false))
		var prog: float = float(rm.get("unlock_prog", 0.0))
		if unl and prog < 1.0:
			prog = minf(1.0, prog + dt * 1.15)
			rm["unlock_prog"] = prog
			var bridge_node: Node3D = rm.get("bridge_node") as Node3D
			if is_instance_valid(bridge_node):
				bridge_node.visible = true
				bridge_node.position.y = lerpf(-3.8, 0.0, prog * prog * (3.0 - 2.0 * prog))
		var spin_node: Node3D = rm.get("spin_node") as Node3D
		if is_instance_valid(spin_node):
			spin_node.rotation.y = elapsed * 0.95
			spin_node.position.y = float(rm.get("spin_base_y", 4.0)) + sin(elapsed * 2.2) * 0.22
		var gate_orb: Node3D = rm.get("gate_orb") as Node3D
		if is_instance_valid(gate_orb) and not unl:
			gate_orb.rotation.y = elapsed * 1.8
			gate_orb.position.y = 2.9 + sin(elapsed * 3.0) * 0.18

	# 24 Math Shrines floating crystal markers (distance-throttled)
	for sh in shrines:
		var sid: String = str(sh["id"])
		var is_done: bool = bool(sh.get("completed", false) or completed_shrines.get(sid, false))
		var gold_b: Node3D = sh.get("gold_beacon") as Node3D
		var done_b: Node3D = sh.get("done_beacon") as Node3D
		if is_instance_valid(gold_b):
			gold_b.visible = not is_done
		if is_instance_valid(done_b):
			done_b.visible = is_done
		var sh_pos: Vector3 = sh.get("pos", Vector3.ZERO) as Vector3
		var sh_d2: float = (player_pos.x - sh_pos.x) * (player_pos.x - sh_pos.x) + (player_pos.z - sh_pos.z) * (player_pos.z - sh_pos.z)
		if sh_d2 > FAR_DIST_SQ or (sh_d2 > NEAR_DIST_SQ and not do_slow_tick):
			continue
		if is_instance_valid(gold_b) and not is_done:
			gold_b.rotation.y = elapsed * 2.4
			gold_b.position.y = 4.55 + sin(elapsed * 3.2 + float(sh.get("slot_idx", 0))) * 0.16
		if is_instance_valid(done_b) and is_done:
			done_b.rotation.y = elapsed * 1.4
			done_b.position.y = 4.55 + sin(elapsed * 2.0) * 0.08


func _animate_npc_entry(entry: Dictionary, dt: float, elapsed: float, player_pos: Vector3, is_befriended: bool) -> void:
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
		if dist < 12.0 and is_instance_valid(root):
			var to_p: float = atan2(player_pos.x - np.x, player_pos.z - np.z)
			nb.set_look_yaw(angle_difference(root.rotation.y, to_p))
		else:
			nb.set_look_yaw(0.0)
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


func get_minimap_snapshot(
	arg0: Variant = Vector3.ZERO,
	arg1: Variant = 0.0,
	arg2: Variant = Vector3.ZERO,
	bef_dict: Dictionary = {},
	chest_dict: Dictionary = {},
	pad_dict: Dictionary = {},
	unlocked_realms: Dictionary = {},
	completed_shrines: Dictionary = {}
) -> Dictionary:
	var p_pos := Vector3.ZERO
	var p_yaw: float = PI
	var k_pos := KART_SPAWN_POS
	var bef: Dictionary = bef_dict
	var chests_d: Dictionary = chest_dict
	var pads_d: Dictionary = pad_dict
	var unl_d: Dictionary = unlocked_realms
	var shr_d: Dictionary = completed_shrines

	# Backward compatibility for legacy 2..4-arg Dictionary callers
	if arg0 is Dictionary:
		bef = arg0 as Dictionary
		chests_d = arg1 as Dictionary if arg1 is Dictionary else {}
		unl_d = arg2 as Dictionary if arg2 is Dictionary else {}
		shr_d = bef_dict
		pads_d = {}
	else:
		if arg0 is Vector3:
			p_pos = arg0 as Vector3
		p_yaw = float(arg1) if (arg1 is float or arg1 is int) else PI
		if arg2 is Vector3:
			k_pos = arg2 as Vector3

	var npc_markers: Array[Dictionary] = []
	for e in npcs:
		var nid: String = str(e["id"])
		var p: Vector3 = e["pos"] as Vector3
		npc_markers.append({
			"id": nid,
			"num": int(e["num"]),
			"pos": Vector2(p.x, p.z),
			"color": e["color"] as Color,
			"done": bool(bef.get(nid, false)),
		})
	var chest_markers: Array[Dictionary] = []
	for c in chests:
		var cid: String = str(c["id"])
		var cp: Vector3 = c["pos"] as Vector3
		chest_markers.append({
			"id": cid,
			"pos": Vector2(cp.x, cp.z),
			"done": bool(chests_d.get(cid, false)),
		})
	var pad_markers: Array[Dictionary] = []
	for wp in _weight_pads:
		var wpid: String = str(wp["id"])
		var wpos: Vector3 = wp["pos"] as Vector3
		pad_markers.append({
			"id": wpid,
			"pos": Vector2(wpos.x, wpos.z),
			"color": wp["color"] as Color,
			"done": bool(pads_d.get(wpid, false) or wp.get("activated", false)),
		})

	var realm_host_markers: Array[Dictionary] = []
	for rh in realm_hosts:
		var hid: String = str(rh["id"])
		var r_id: String = str(rh["realm_id"])
		var hp: Vector3 = rh["pos"] as Vector3
		var htp: Vector3 = rh["teleport_pos"] as Vector3
		realm_host_markers.append({
			"id": hid,
			"realm_id": r_id,
			"num": int(rh["num"]),
			"name": str(rh["name"]),
			"pos": Vector2(hp.x, hp.z),
			"teleport_pos": Vector2(htp.x, htp.z),
			"color": rh["color"] as Color,
			"unlocked": bool(_unlocked_realms.get(r_id, false) or unl_d.get(r_id, false)),
			"done": bool(bef.get(hid, false)),
		})

	var realm_chest_markers: Array[Dictionary] = []
	for rc in realm_chests:
		var rcid: String = str(rc["id"])
		var r_id: String = str(rc["realm_id"])
		var rcp: Vector3 = rc["pos"] as Vector3
		realm_chest_markers.append({
			"id": rcid,
			"realm_id": r_id,
			"title": str(rc["title"]),
			"pos": Vector2(rcp.x, rcp.z),
			"color": Color(str(rc["accent_hex"])),
			"unlocked": bool(_unlocked_realms.get(r_id, false) or unl_d.get(r_id, false)),
			"done": bool(chests_d.get(rcid, false) or rc.get("opened", false)),
		})

	var realm_pad_markers: Array[Dictionary] = []
	for rwp in realm_weight_pads:
		var rwpid: String = str(rwp["id"])
		var r_id: String = str(rwp["realm_id"])
		var rwpos: Vector3 = rwp["pos"] as Vector3
		realm_pad_markers.append({
			"id": rwpid,
			"realm_id": r_id,
			"title": str(rwp["title"]),
			"pos": Vector2(rwpos.x, rwpos.z),
			"color": rwp["color"] as Color,
			"unlocked": bool(_unlocked_realms.get(r_id, false) or unl_d.get(r_id, false)),
			"done": bool(pads_d.get(rwpid, false) or rwp.get("activated", false)),
		})

	var realm_markers: Array[Dictionary] = []
	for rm in realms:
		var rid: String = str(rm["id"])
		var is_unl: bool = bool(_unlocked_realms.get(rid, false) or unl_d.get(rid, false))
		var solved_c: int = 0
		for sh in shrines:
			if str(sh["realm_id"]) == rid:
				var sid: String = str(sh["id"])
				if bool(_completed_shrines.get(sid, false) or shr_d.get(sid, false)):
					solved_c += 1
		realm_markers.append({
			"id": rid,
			"name": str(rm["name"]),
			"subtitle": str(rm["subtitle"]),
			"npc_id": str(rm["npc_id"]),
			"num": int(rm["number_id"]),
			"pos": Vector2(float(rm["center_x"]), float(rm["center_z"])),
			"teleport_pos": Vector2(float(rm["teleport_x"]), float(rm["teleport_z"])),
			"angle_rad": float(rm["angle_rad"]),
			"bridge_start_r": float(rm["bridge_start_r"]),
			"bridge_end_r": float(rm["bridge_end_r"]),
			"radius": float(rm["island_radius"]),
			"color": Color(str(rm["accent_hex"])),
			"ground_color": Color(str(rm["ground_hex"])),
			"unlocked": is_unl,
			"solved_count": solved_c,
			"total_count": 3,
		})

	var shrine_markers: Array[Dictionary] = []
	for sh in shrines:
		var sid: String = str(sh["id"])
		var rid: String = str(sh["realm_id"])
		var spos: Vector3 = sh["pos"] as Vector3
		var tpos: Vector3 = sh["teleport_pos"] as Vector3
		shrine_markers.append({
			"id": sid,
			"title": str(sh["title"]),
			"topic_tag": str(sh["topic_tag"]),
			"realm_id": rid,
			"num": int(sh["number_id"]),
			"pos": Vector2(spos.x, spos.z),
			"teleport_pos": Vector2(tpos.x, tpos.z),
			"unlocked": bool(_unlocked_realms.get(rid, false) or unl_d.get(rid, false)),
			"done": bool(_completed_shrines.get(sid, false) or shr_d.get(sid, false)),
			"color": Color(str(sh["accent_hex"])),
		})

	return {
		"player_pos": Vector2(p_pos.x, p_pos.z),
		"heading_rad": p_yaw,
		"kart_pos": Vector2(k_pos.x, k_pos.z),
		"npcs": npc_markers,
		"chests": chest_markers,
		"pads": pad_markers,
		"realms": realm_markers,
		"shrines": shrine_markers,
		"realm_hosts": realm_host_markers,
		"realm_chests": realm_chest_markers,
		"realm_pads": realm_pad_markers,
		"realm_weight_pads": realm_pad_markers,
		"fountain": Vector2(FOUNTAIN_POS.x, FOUNTAIN_POS.z),
		"morph_pad": Vector2(MORPH_PAD_POS.x, MORPH_PAD_POS.z),
	}


func set_realm_unlocked(realm_id: String, unlocked: bool, celebrate: bool = false) -> void:
	if unlocked:
		_unlocked_realms[realm_id] = true
	else:
		_unlocked_realms.erase(realm_id)
	for rm in realms:
		if str(rm["id"]) != realm_id:
			continue
		var was_unlocked: bool = bool(rm.get("unlocked", false))
		rm["unlocked"] = unlocked
		var bridge_node: Node3D = rm.get("bridge_node") as Node3D
		var gate_node: Node3D = rm.get("gate_node") as Node3D
		if not unlocked:
			rm["unlock_prog"] = 0.0
			if is_instance_valid(bridge_node):
				bridge_node.visible = false
				bridge_node.position.y = -3.8
			if is_instance_valid(gate_node):
				gate_node.visible = true
		elif not celebrate or was_unlocked:
			rm["unlock_prog"] = 1.0
			if is_instance_valid(bridge_node):
				bridge_node.visible = true
				bridge_node.position.y = 0.0
			if is_instance_valid(gate_node):
				gate_node.visible = false
		else:
			if is_instance_valid(bridge_node):
				bridge_node.visible = true
			if is_instance_valid(gate_node):
				gate_node.visible = false
		break

	for b in buddies:
		if bool(b.get("is_realm_buddy", false)) and str(b.get("realm_id", "")) == realm_id:
			var act: bool = unlocked and not bool(b.get("consumed", false))
			b["active"] = act
			var bn: Node3D = b.get("node") as Node3D
			if is_instance_valid(bn):
				bn.visible = act

	for bl in blobs:
		if str(bl.get("realm_id", "")) == realm_id:
			var bl_n: Node3D = bl.get("node") as Node3D
			if is_instance_valid(bl_n):
				bl_n.visible = unlocked and not bool(bl.get("collected", false))


func set_shrine_completed(shrine_id: String, completed: bool) -> void:
	if completed:
		_completed_shrines[shrine_id] = true
	else:
		_completed_shrines.erase(shrine_id)
	for sh in shrines:
		if str(sh["id"]) != shrine_id:
			continue
		sh["completed"] = completed
		var gold_b: Node3D = sh.get("gold_beacon") as Node3D
		var done_b: Node3D = sh.get("done_beacon") as Node3D
		if is_instance_valid(gold_b):
			gold_b.visible = not completed
		if is_instance_valid(done_b):
			done_b.visible = completed
		break


func set_realm_chest_opened(chest_id: String, opened: bool) -> void:
	for rc in realm_chests:
		if str(rc["id"]) != chest_id and str(rc["realm_id"]) != chest_id:
			continue
		rc["opened"] = opened
		rc["opened_anim"] = 1.0 if opened else 0.0
		var lid_n: Node3D = rc.get("lid_node") as Node3D
		if is_instance_valid(lid_n):
			lid_n.rotation.x = -1.55 if opened else 0.0
		var shim_n: Node3D = rc.get("shimmer") as Node3D
		if is_instance_valid(shim_n):
			shim_n.visible = opened
			shim_n.scale = Vector3.ONE
		var gl_n: OmniLight3D = rc.get("glow_light") as OmniLight3D
		if is_instance_valid(gl_n):
			gl_n.light_energy = 2.4 if opened else 0.0
		var halo_n: MeshInstance3D = rc.get("halo_node") as MeshInstance3D
		if is_instance_valid(halo_n):
			halo_n.material_override = _chest_emerald_halo_mat if opened else _chest_gold_halo_mat
		var b_n: Node3D = rc.get("beacon_node") as Node3D
		if is_instance_valid(b_n):
			b_n.visible = not opened
		break


func get_realm_by_npc(npc_id: String) -> Dictionary:
	for rm in realms:
		if str(rm["npc_id"]) == npc_id:
			return rm
	return {}


func get_realm_by_id(realm_id: String) -> Dictionary:
	for rm in realms:
		if str(rm["id"]) == realm_id:
			return rm
	return {}


func get_shrine_by_id(shrine_id: String) -> Dictionary:
	for sh in shrines:
		if str(sh["id"]) == shrine_id:
			return sh
	return {}


func get_realm_host_by_id(id_or_realm: String) -> Dictionary:
	for rh in realm_hosts:
		if str(rh["id"]) == id_or_realm or str(rh["realm_id"]) == id_or_realm:
			return rh
	return {}


func get_realm_chest_by_id(id_or_realm: String) -> Dictionary:
	for rc in realm_chests:
		if str(rc["id"]) == id_or_realm or str(rc["realm_id"]) == id_or_realm:
			return rc
	return {}


func get_realm_pad_by_id(id_or_realm: String) -> Dictionary:
	for rwp in realm_weight_pads:
		if str(rwp["id"]) == id_or_realm or str(rwp["realm_id"]) == id_or_realm:
			return rwp
	return {}


func clamp_playable_position(pos: Vector3, unlocked_realms: Dictionary) -> Dictionary:
	var x: float = pos.x
	var z: float = pos.z
	var r: float = sqrt(x * x + z * z)

	# 1. Unlocked satellite islands & causeway bridges
	for rm in realms:
		var rid: String = str(rm["id"])
		if not bool(unlocked_realms.get(rid, false)):
			continue
		var cx: float = float(rm["center_x"])
		var cz: float = float(rm["center_z"])
		var pr: float = float(rm["playable_radius"])
		if Vector2(x - cx, z - cz).length() <= pr:
			return {"pos": pos, "clamped": false, "blocked_realm": {}}
		var sin_a: float = float(rm["sin_a"])
		var cos_a: float = float(rm["cos_a"])
		var along: float = x * sin_a + z * cos_a
		var across: float = -x * cos_a + z * sin_a
		if along >= float(rm["bridge_start_r"]) - 2.0 and along <= float(rm["bridge_end_r"]) + 3.0 and absf(across) <= 4.35:
			return {"pos": pos, "clamped": false, "blocked_realm": {}}

	# 2. Locked shoreline gate barrier
	var blocked_realm: Dictionary = {}
	for rm in realms:
		var rid: String = str(rm["id"])
		if bool(unlocked_realms.get(rid, false)):
			continue
		var sin_a: float = float(rm["sin_a"])
		var cos_a: float = float(rm["cos_a"])
		var along: float = x * sin_a + z * cos_a
		var across: float = -x * cos_a + z * sin_a
		if along >= 86.2 and along <= 94.5 and absf(across) <= 5.4:
			blocked_realm = rm
			if along > 87.6:
				var bx: float = 87.6 * sin_a - across * cos_a
				var bz: float = 87.6 * cos_a + across * sin_a
				return {"pos": Vector3(bx, pos.y, bz), "clamped": true, "blocked_realm": blocked_realm}

	# 3. Hub circular island limit or nearest unlocked island/bridge rim clamp
	if r <= MAX_PLAYABLE_RADIUS:
		return {"pos": pos, "clamped": false, "blocked_realm": {}}

	var best_pt := Vector2.ZERO
	var best_d: float = INF
	for rm in realms:
		var rid: String = str(rm["id"])
		if not bool(unlocked_realms.get(rid, false)):
			continue
		var cx: float = float(rm["center_x"])
		var cz: float = float(rm["center_z"])
		var pr: float = float(rm["playable_radius"])
		var v := Vector2(x - cx, z - cz)
		var dv: float = v.length()
		if dv > 0.001 and dv < pr + 18.0:
			var cand: Vector2 = Vector2(cx, cz) + v * (pr / dv)
			var err: float = (cand - Vector2(x, z)).length()
			if err < best_d:
				best_d = err
				best_pt = cand
		var sin_a: float = float(rm["sin_a"])
		var cos_a: float = float(rm["cos_a"])
		var along: float = clampf(x * sin_a + z * cos_a, float(rm["bridge_start_r"]) - 0.5, float(rm["bridge_end_r"]) + 2.0)
		var across: float = clampf(-x * cos_a + z * sin_a, -4.15, 4.15)
		var b_cand := Vector2(along * sin_a - across * cos_a, along * cos_a + across * sin_a)
		var b_err: float = (b_cand - Vector2(x, z)).length()
		if b_err < best_d:
			best_d = b_err
			best_pt = b_cand

	if best_d < 16.0:
		return {"pos": Vector3(best_pt.x, pos.y, best_pt.y), "clamped": true, "blocked_realm": {}}

	var scale_f: float = MAX_PLAYABLE_RADIUS / maxf(0.001, r)
	return {"pos": Vector3(x * scale_f, pos.y, z * scale_f), "clamped": true, "blocked_realm": blocked_realm}


# ---------------------------------------------------------------------------
# Full 3-Tier Non-Repeating Curriculum Engine (594 Curated Puzzles)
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
	choices_arr: Array,
	correct: int,
	edu_lvl: String,
	skill_tag: String,
	pattern_seq: Array = [],
	skill_key_ovr: String = ""
) -> Dictionary:
	var typed_choices: Array[int] = []
	for c_val in choices_arr:
		typed_choices.append(int(c_val))
	var typed_seq: Array[int] = []
	for s_val in pattern_seq:
		typed_seq.append(int(s_val))
	var s_key: String = skill_key_ovr if not skill_key_ovr.is_empty() else _infer_skill_key(vis_kind, skill_tag)
	var i_mode: String = _infer_interactive_mode(vis_kind)
	var m_target: int = _infer_manipulative_target(vis_kind, correct, tot_num)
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
		"choices": typed_choices,
		"correct_choice": correct,
		"education_level": edu_lvl,
		"skill_tag": skill_tag,
		"skill_key": s_key,
		"interactive_mode": i_mode,
		"manipulative_target": m_target,
		"pattern_seq": typed_seq,
	}


func _infer_skill_key(vis_kind: String, skill_tag: String) -> String:
	var low: String = skill_tag.to_lower()
	if vis_kind == "dice-dots" or low.contains("subitiz"):
		return "subitizing"
	if vis_kind == "ten-frame" or vis_kind == "number-bond" or low.contains("bond") or low.contains("ten-frame") or low.contains("making 10"):
		return "bonds-to-10"
	if vis_kind == "sequence" or low.contains("pattern") or low.contains("skip") or low.contains("sequence"):
		return "patterns"
	if vis_kind == "array-grid" or low.contains("array") or low.contains("multiplic") or low.contains("factor"):
		return "multiplication-arrays"
	if vis_kind == "fair-share" or low.contains("division") or low.contains("share") or low.contains("halv"):
		return "division-fair-share"
	if vis_kind == "place-value" or low.contains("place"):
		return "place-value"
	if vis_kind in ["combine", "take-away"] or low.contains("add") or low.contains("subtract"):
		return "add-sub"
	return "counting"


func _infer_interactive_mode(vis_kind: String) -> String:
	match vis_kind:
		"ten-frame", "number-bond":
			return "tap-fill"
		"fair-share":
			return "fair-share-deal"
		"array-grid":
			return "array-reshape"
		_:
			return "choice"


func _infer_manipulative_target(vis_kind: String, correct: int, tot_num: int) -> int:
	if vis_kind == "array-grid":
		return maxi(1, tot_num)
	return maxi(1, correct)


func _ensure_curated_banks() -> void:
	if _curated_bank_ready:
		return
	_curated_bank_ready = true
	_npc_puzzle_bank.clear()
	_chest_puzzle_bank.clear()
	_shrine_puzzle_bank.clear()
	_realm_host_puzzle_bank.clear()
	_realm_chest_puzzle_bank.clear()
	_init_npc_puzzles()
	_init_chest_puzzles()
	_init_shrine_puzzles_a()
	_init_shrine_puzzles_b()
	_init_realm_host_puzzles()
	_init_realm_chest_puzzles()


func _p(
	bank: Dictionary,
	key: String,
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
	choices_arr: Array,
	correct: int,
	edu_lvl: String,
	skill_tag: String,
	skill_key_ovr: String = "",
	pattern_seq: Array = []
) -> void:
	var p := _make_puzzle(
		p_id, title, npc_id, spk_num, spk_name, greeting, prompt, hint, celebration,
		xp, stars, morph_r, vis_kind, l_num, r_num, t_num, tot_num, rows_v, cols_v,
		choices_arr, correct, edu_lvl, skill_tag, pattern_seq, skill_key_ovr
	)
	if not bank.has(key):
		bank[key] = []
	(bank[key] as Array).append(p)


func _normalize_edu_level(edu_level: String) -> String:
	return edu_level if edu_level in ["explorer-2-4", "builder-4-6", "master-6-8"] else "builder-4-6"


func _pick_from_pool(pool: Array, asked_ids: Array, start_idx: int = 0, preferred_skill: String = "") -> Dictionary:
	if pool.is_empty():
		return {}
	var asked_list: Array[String] = []
	for aid in asked_ids:
		var s: String = str(aid)
		if not s.is_empty():
			asked_list.append(s)

	var n: int = pool.size()
	var s_idx: int = posmod(start_idx, n)
	var unseen: Array[int] = []
	for off in range(n):
		var idx: int = (s_idx + off) % n
		var pid: String = str((pool[idx] as Dictionary).get("id", ""))
		if not asked_list.has(pid):
			unseen.append(idx)

	if not unseen.is_empty():
		if not preferred_skill.is_empty():
			for ui in unseen:
				if str((pool[ui] as Dictionary).get("skill_key", "")) == preferred_skill:
					return (pool[ui] as Dictionary).duplicate(true)
		return (pool[unseen[0]] as Dictionary).duplicate(true)

	# All puzzles in this pool were seen: pick oldest seen (never most recent when n > 1)
	var most_recent_idx: int = -1
	var most_recent_pos: int = -1
	var oldest_idx: int = 0
	var oldest_pos: int = 99999999
	for i in range(n):
		var pid: String = str((pool[i] as Dictionary).get("id", ""))
		var last_p: int = -1
		for ai in range(asked_list.size() - 1, -1, -1):
			if asked_list[ai] == pid:
				last_p = ai
				break
		if last_p > most_recent_pos:
			most_recent_pos = last_p
			most_recent_idx = i
		if last_p >= 0 and last_p < oldest_pos:
			oldest_pos = last_p
			oldest_idx = i
	if n > 1 and oldest_idx == most_recent_idx:
		oldest_idx = (most_recent_idx + 1) % n
	return (pool[oldest_idx] as Dictionary).duplicate(true)


func get_npc_puzzle(npc_id: String, edu_level: String, asked_ids: Array = []) -> Dictionary:
	_ensure_curated_banks()
	var lvl: String = _normalize_edu_level(edu_level)
	var key: String = "%s|%s" % [npc_id, lvl]
	if not _npc_puzzle_bank.has(key):
		key = "npc-one|%s" % lvl
	var pool: Array = _npc_puzzle_bank.get(key, []) as Array
	return _pick_from_pool(pool, asked_ids, 0, "")


func pick_adaptive_npc_puzzle(npc_id: String, edu_level: String, weakest_skill: String, asked_ids: Array = []) -> Dictionary:
	_ensure_curated_banks()
	var lvl: String = _normalize_edu_level(edu_level)
	var key: String = "%s|%s" % [npc_id, lvl]
	if not _npc_puzzle_bank.has(key):
		key = "npc-one|%s" % lvl
	var pool: Array = _npc_puzzle_bank.get(key, []) as Array
	# Strictly draw ONLY from npc_id's own curated question bank!
	return _pick_from_pool(pool, asked_ids, 0, weakest_skill)


func get_chest_puzzle(chest_id: String, edu_level: String, asked_ids: Array = []) -> Dictionary:
	_ensure_curated_banks()
	var lvl: String = _normalize_edu_level(edu_level)
	var pool: Array = _chest_puzzle_bank.get(lvl, []) as Array
	var chest_idx: int = 0
	for i in range(CHEST_SPECS.size()):
		if str(CHEST_SPECS[i]["id"]) == chest_id:
			chest_idx = i
			break
	if chest_idx == 0:
		match chest_id:
			"chest-meadow": chest_idx = 0
			"chest-square": chest_idx = 1
			"chest-starlight": chest_idx = 2
			"chest-dice": chest_idx = 3
			"chest-rainbow": chest_idx = 4
			"chest-gardens": chest_idx = 5
	var picked: Dictionary = _pick_from_pool(pool, asked_ids, chest_idx, "")
	if not picked.is_empty():
		var guardian_nums: Array[int] = [1, 4, 5, 6, 7, 12]
		picked["speaker_number"] = guardian_nums[chest_idx % guardian_nums.size()]
		picked["speaker_name"] = str(CHEST_SPECS[chest_idx % CHEST_SPECS.size()]["title"])
	return picked


func get_shrine_puzzle(shrine_id: String, edu_lvl: String, asked_ids: Array = []) -> Dictionary:
	_ensure_curated_banks()
	var lvl: String = _normalize_edu_level(edu_lvl)
	var key: String = "%s|%s" % [shrine_id, lvl]
	if not _shrine_puzzle_bank.has(key):
		key = "shrine-one-1|%s" % lvl
	var pool: Array = _shrine_puzzle_bank.get(key, []) as Array
	return _pick_from_pool(pool, asked_ids, 0, "")


func get_realm_host_puzzle(realm_id: String, edu_lvl: String, asked_ids: Array = []) -> Dictionary:
	_ensure_curated_banks()
	var lvl: String = _normalize_edu_level(edu_lvl)
	var resolved_rid: String = realm_id
	if realm_id.begins_with("host-"):
		var rh: Dictionary = get_realm_host_by_id(realm_id)
		if not rh.is_empty():
			resolved_rid = str(rh["realm_id"])
	var key: String = "%s|%s" % [resolved_rid, lvl]
	if not _realm_host_puzzle_bank.has(key):
		key = "realm-one|%s" % lvl
	var pool: Array = _realm_host_puzzle_bank.get(key, []) as Array
	return _pick_from_pool(pool, asked_ids, 0, "")


func get_realm_chest_puzzle(realm_id: String, edu_lvl: String, asked_ids: Array = []) -> Dictionary:
	_ensure_curated_banks()
	var lvl: String = _normalize_edu_level(edu_lvl)
	var resolved_rid: String = realm_id
	if realm_id.begins_with("realm-chest-"):
		var rc: Dictionary = get_realm_chest_by_id(realm_id)
		if not rc.is_empty():
			resolved_rid = str(rc["realm_id"])
	var key: String = "%s|%s" % [resolved_rid, lvl]
	if not _realm_chest_puzzle_bank.has(key):
		key = "realm-one|%s" % lvl
	var pool: Array = _realm_chest_puzzle_bank.get(key, []) as Array
	return _pick_from_pool(pool, asked_ids, 0, "")


func get_all_curated_puzzles_for_audit() -> Array[Dictionary]:
	_ensure_curated_banks()
	var all_p: Array[Dictionary] = []
	var lvls: Array[String] = ["explorer-2-4", "builder-4-6", "master-6-8"]

	for spec in NPC_SPECS:
		var nid: String = str(spec["id"])
		for lvl in lvls:
			for p in (_npc_puzzle_bank.get("%s|%s" % [nid, lvl], []) as Array):
				all_p.append((p as Dictionary).duplicate(true))

	for lvl in lvls:
		for p in (_chest_puzzle_bank.get(lvl, []) as Array):
			all_p.append((p as Dictionary).duplicate(true))

	for rdef in _get_realm_definitions():
		var sh_list: Array = rdef["shrines"] as Array
		for sdef in sh_list:
			var sid: String = str((sdef as Dictionary)["id"])
			for lvl in lvls:
				for p in (_shrine_puzzle_bank.get("%s|%s" % [sid, lvl], []) as Array):
					all_p.append((p as Dictionary).duplicate(true))

	for rdef in _get_realm_definitions():
		var rid: String = str(rdef["id"])
		for lvl in lvls:
			for p in (_realm_host_puzzle_bank.get("%s|%s" % [rid, lvl], []) as Array):
				all_p.append((p as Dictionary).duplicate(true))

	for rdef in _get_realm_definitions():
		var rid: String = str(rdef["id"])
		for lvl in lvls:
			for p in (_realm_chest_puzzle_bank.get("%s|%s" % [rid, lvl], []) as Array):
				all_p.append((p as Dictionary).duplicate(true))

	return all_p


func _init_npc_puzzles() -> void:
	_p(_npc_puzzle_bank, "npc-one|explorer-2-4", "npc-one-explorer-2-4-v0", "Meadow Stepping Blocks", "npc-one", 1, "One", "Hi friend! Welcome to Arrival Meadow! Let us count together!", "Count the bright red blocks in the row. How many blocks are there?", "Touch each block one by one: 1, 2, 3!", "Hooray! One, two, three — great counting!", 25, 2, 3, "count-blocks", 3, 0, 3, 3, 1, 1, [1, 2, 3], 3, "explorer-2-4", "Counting 1–3", "counting", [])
	_p(_npc_puzzle_bank, "npc-one|explorer-2-4", "npc-one-explorer-2-4-v1", "One Meets One", "npc-one", 1, "One", "Oh look! One found another friendly block on the meadow path!", "1 block plus 1 more block makes how many blocks together? 1 + 1 = ?", "Hold up 1 finger, then 1 more finger — count them!", "1 + 1 = 2! Hello, Two!", 25, 2, 2, "combine", 1, 1, 2, 2, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Add One (+1)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-one|explorer-2-4", "npc-one-explorer-2-4-v2", "Just One Trophy", "npc-one", 1, "One", "Look at the golden trophy spot at the center of Arrival Meadow!", "How many bright red blocks make Number One?", "Count the single shiny block: 1!", "One wonderful block! You found Number One!", 25, 2, 1, "count-blocks", 1, 0, 1, 1, 1, 1, [1, 2, 3], 1, "explorer-2-4", "Number 1 Identity", "counting", [])
	_p(_npc_puzzle_bank, "npc-one|explorer-2-4", "npc-one-explorer-2-4-v3", "Two Plus One More", "npc-one", 1, "One", "Two is strolling with me! Let us add One more!", "What is 2 + 1?", "Start at 2 and hop 1 step bigger: 2... 3!", "2 + 1 = 3! Look at Three!", 25, 2, 3, "combine", 2, 1, 3, 3, 1, 1, [1, 2, 3], 3, "explorer-2-4", "Add One (+1)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-one|explorer-2-4", "npc-one-explorer-2-4-v4", "Step Back One", "npc-one", 1, "One", "Three gave One a little red block to hold!", "If 3 steps down by 1, how many blocks stay? 3 − 1 = ?", "Count back 1 step from 3: 3... 2!", "3 − 1 = 2! Two dancing shoes!", 25, 2, 2, "take-away", 3, 1, 2, 3, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Subtract One (−1)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-one|explorer-2-4", "npc-one-explorer-2-4-v5", "One-Two Meadow Hop", "npc-one", 1, "One", "Hop with me down the meadow stepping stones!", "Follow the pattern: 1, 2, 1, 2, ... Which number comes next?", "After 2, the rhythm goes back to 1!", "One! You nailed the meadow beat!", 25, 2, 1, "sequence", 2, 1, 1, 1, 1, 1, [1, 2, 3], 1, "explorer-2-4", "AB Pattern", "patterns", [1, 2, 1, 2, -1])
	_p(_npc_puzzle_bank, "npc-one|builder-4-6", "npc-one-builder-4-6-v0", "One Plus Four", "npc-one", 1, "One", "Welcome back, Builder! Want to team up for some meadow math?", "One joins Four for a high-five! What is 1 + 4?", "Start at 4 and jump 1 step bigger!", "High five! 1 + 4 = 5!", 35, 2, 5, "combine", 1, 4, 5, 5, 1, 1, [4, 5, 6, 7], 5, "builder-4-6", "Addition within 10", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-one|builder-4-6", "npc-one-builder-4-6-v1", "Bond to Ten", "npc-one", 1, "One", "I want to reach all the way to Rocket Ten!", "How many more blocks does One need to make 10? 1 + ? = 10", "Count backwards 1 step from 10!", "Yes! 1 + 9 = 10 — blast off!", 35, 2, 10, "number-bond", 1, 9, 9, 10, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "Number Bonds to 10", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-one|builder-4-6", "npc-one-builder-4-6-v2", "Seven Minus One", "npc-one", 1, "One", "Rainbow Seven gently takes away just 1 block!", "What is 7 − 1?", "Step 1 number down from 7: 7... 6!", "7 − 1 = 6! One less than Seven is Six!", 35, 2, 6, "take-away", 7, 1, 6, 7, 1, 1, [5, 6, 7, 8], 6, "builder-4-6", "Subtract One (−1)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-one|builder-4-6", "npc-one-builder-4-6-v3", "Nine Needs One", "npc-one", 1, "One", "Nine is almost ready to blast off as Rocket Ten!", "9 blocks are in the 10-frame. How many more make 10? 9 + ? = 10", "Count the empty space at the end of the 10-frame!", "9 + 1 = 10! Just One more makes Ten!", 35, 2, 10, "ten-frame", 9, 1, 1, 10, 2, 5, [1, 2, 3, 4], 1, "builder-4-6", "Ten-Frame Bonds", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-one|builder-4-6", "npc-one-builder-4-6-v4", "Eight Plus One", "npc-one", 1, "One", "Octoblock Eight invited One for a meadow stroll!", "What is 8 + 1?", "One more than 8 is...", "8 + 1 = 9! Nine square blocks!", 35, 2, 9, "combine", 8, 1, 9, 9, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "Add One (+1)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-one|builder-4-6", "npc-one-builder-4-6-v5", "Ten Steps Back One", "npc-one", 1, "One", "Ten removes 1 single block from her rocket frame!", "What is 10 − 1?", "What number comes right before 10?", "10 − 1 = 9! Square Nine!", 35, 2, 9, "take-away", 10, 1, 9, 10, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "Subtract One (−1)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-one|master-6-8", "npc-one-master-6-8-v0", "Ten and Three", "npc-one", 1, "One", "Greetings, Math Master! Let us build big numbers with tens and ones!", "1 Ten-block and 3 Ones stand together. What number is 10 + 3?", "Put 1 in the tens place and 3 in the ones place!", "Lucky Thirteen! 1 Ten + 3 Ones = 13!", 45, 3, 13, "place-value", 10, 3, 13, 13, 1, 1, [11, 12, 13, 14], 13, "master-6-8", "Place Value", "place-value", [])
	_p(_npc_puzzle_bank, "npc-one|master-6-8", "npc-one-master-6-8-v1", "Ten and Five", "npc-one", 1, "One", "Step right up! Time for another place-value puzzle!", "Combine 1 Ten and 5 Ones. Which Step-Squad number do you get? 10 + 5 = ?", "Count 10, then count 5 more: 11, 12, 13, 14, ...", "Hush-hush! 10 + 5 = 15 — Super Step Squad!", 45, 3, 15, "place-value", 10, 5, 15, 15, 1, 1, [12, 14, 15, 16], 15, "master-6-8", "Place Value", "place-value", [])
	_p(_npc_puzzle_bank, "npc-one|master-6-8", "npc-one-master-6-8-v2", "One Times Eight", "npc-one", 1, "One", "My Magic One-Mirror multiplies any row by 1!", "1 row of 8 blocks — what is 1 × 8?", "One group of 8 stays 8!", "1 × 8 = 8! Multiplying by 1 keeps numbers true!", 45, 3, 8, "array-grid", 1, 8, 8, 8, 1, 8, [1, 7, 8, 9], 8, "master-6-8", "Multiply by 1", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-one|master-6-8", "npc-one-master-6-8-v3", "Fifteen Minus One", "npc-one", 1, "One", "Fifteen steps down by 1 red block!", "What is 15 − 1?", "Take away 1 from the 5 Ones in 15!", "15 − 1 = 14! Extreme Fourteen!", 45, 3, 14, "take-away", 15, 1, 14, 15, 1, 1, [13, 14, 15, 16], 14, "master-6-8", "Subtract One (−1)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-one|master-6-8", "npc-one-master-6-8-v4", "Ten Plus One", "npc-one", 1, "One", "When Ten welcomes just One, a soccer star appears!", "1 Ten and 1 One — what is 10 + 1?", "One number bigger than 10 is...", "10 + 1 = 11! Goal for Eleven!", 45, 3, 11, "place-value", 10, 1, 11, 11, 1, 1, [10, 11, 12, 13], 11, "master-6-8", "Place Value", "place-value", [])
	_p(_npc_puzzle_bank, "npc-one|master-6-8", "npc-one-master-6-8-v5", "One Times Ten", "npc-one", 1, "One", "Count 1 neat row of 10 shiny blocks!", "What is 1 × 10?", "1 group of 10 is just 10!", "1 × 10 = 10! Rocket Ten!", 45, 3, 10, "array-grid", 1, 10, 10, 10, 1, 10, [1, 9, 10, 11], 10, "master-6-8", "Multiply by 1", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-three|explorer-2-4", "npc-three-explorer-2-4-v0", "Juggling Pattern", "npc-three", 3, "Three", "Look at me, 1, 2, 3! Can you spot my juggling pattern?", "1, 2, 3, 1, 2, ... Which number finishes the pattern?", "Say the rhythm out loud: 1, 2, 3 — 1, 2, ...!", "Ta-da! Three finishes the juggling beat!", 25, 2, 3, "sequence", 2, 1, 3, 3, 1, 1, [1, 2, 3], 3, "explorer-2-4", "1–3 Patterns", "patterns", [1, 2, 3, 1, 2, -1])
	_p(_npc_puzzle_bank, "npc-three|explorer-2-4", "npc-three-explorer-2-4-v1", "Three Juggling Balls", "npc-three", 3, "Three", "Whoosh! Up go my shiny golden juggling balls!", "Count all the juggling blocks in Three’s show!", "Point to each block: one, two, three!", "1, 2, 3 — superstar juggler!", 25, 2, 3, "count-blocks", 3, 0, 3, 3, 1, 1, [1, 2, 3], 3, "explorer-2-4", "Counting 1–3", "counting", [])
	_p(_npc_puzzle_bank, "npc-three|explorer-2-4", "npc-three-explorer-2-4-v2", "Three-Dot Dice", "npc-three", 3, "Three", "Check out the yellow dice spinning in my hand!", "How many dots are in a diagonal row on this die?", "Count the dots from corner to corner: 1, 2, 3!", "Three dots! Quick eyes!", 25, 2, 3, "dice-dots", 3, 0, 3, 3, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Subitizing 1–3", "subitizing", [])
	_p(_npc_puzzle_bank, "npc-three|explorer-2-4", "npc-three-explorer-2-4-v3", "One Plus Two", "npc-three", 3, "Three", "One and Two are teaming up for a magic trick!", "What is 1 + 2?", "1 block plus 2 blocks makes 3!", "1 + 2 = 3! Three! Me!", 25, 2, 3, "combine", 1, 2, 3, 3, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Making 3", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-three|explorer-2-4", "npc-three-explorer-2-4-v4", "Three Drops One", "npc-three", 3, "Three", "Whoops! I tossed 3 blocks and 1 rolled away!", "What is 3 − 1?", "Cover 1 of the 3 blocks: 2 stay!", "3 − 1 = 2! Two cool blocks left!", 25, 2, 2, "take-away", 3, 1, 2, 3, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Subtract from 3", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-three|explorer-2-4", "npc-three-explorer-2-4-v5", "Two Needs One for Three", "npc-three", 3, "Three", "Help Two grow up to be Three!", "2 + ? = 3? How many more blocks make 3?", "Count on from 2 up to 3: just 1!", "2 + 1 = 3! Perfect juggle bond!", 25, 2, 3, "number-bond", 2, 1, 1, 3, 1, 1, [1, 2, 3], 1, "explorer-2-4", "Bonds to 3", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-three|builder-4-6", "npc-three-builder-4-6-v0", "Three-Step Juggle", "npc-three", 3, "Three", "Watch me skip-count by threes across Juggling Plaza!", "Follow the +3 pattern: 3, 6, 9, ... What number leaps next?", "Add 3 more blocks onto 9: 10, 11, ...!", "3, 6, 9, 12! Super Rectangle rhythm!", 35, 2, 12, "sequence", 9, 3, 12, 12, 1, 1, [10, 11, 12, 15], 12, "builder-4-6", "Skip Pattern +3", "patterns", [3, 6, 9, -1])
	_p(_npc_puzzle_bank, "npc-three|builder-4-6", "npc-three-builder-4-6-v1", "Double-Dipper Three", "npc-three", 3, "Three", "Two Threes make a super double act!", "Doubling magic! What is 3 + 3?", "Count 3 blocks, then 3 more blocks right beside them!", "3 + 3 = 6! Roll the dice!", 35, 2, 6, "combine", 3, 3, 6, 6, 1, 1, [4, 5, 6, 9], 6, "builder-4-6", "Doubling", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-three|builder-4-6", "npc-three-builder-4-6-v2", "Three Plus Seven Bond", "npc-three", 3, "Three", "I want to fill my 10-frame stage!", "3 blocks are glowing. How many more make 10? 3 + ? = 10", "Count the empty boxes in the 10-frame!", "3 + 7 = 10! Rainbow Three power!", 35, 2, 10, "ten-frame", 3, 7, 7, 10, 2, 5, [6, 7, 8, 9], 7, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-three|builder-4-6", "npc-three-builder-4-6-v3", "Nine Minus Three", "npc-three", 3, "Three", "Nine steps down by 3 yellow blocks!", "What is 9 − 3?", "Count back 3 from 9: 8, 7, 6!", "9 − 3 = 6! Six takes the spotlight!", 35, 2, 6, "take-away", 9, 3, 6, 9, 1, 1, [3, 5, 6, 7], 6, "builder-4-6", "Subtract 3 (−3)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-three|builder-4-6", "npc-three-builder-4-6-v4", "Three Plus Four", "npc-three", 3, "Three", "Three and Four join hands for a rainbow trick!", "What is 3 + 4?", "3 + 3 = 6, plus 1 more makes...", "3 + 4 = 7! Lucky Rainbow Seven!", 35, 2, 7, "combine", 3, 4, 7, 7, 1, 1, [6, 7, 8, 9], 7, "builder-4-6", "Addition within 10", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-three|builder-4-6", "npc-three-builder-4-6-v5", "Three Twos Juggle", "npc-three", 3, "Three", "Look at my 3 rows of 2 juggling pins!", "How many blocks in 3 rows of 2? 3 × 2 = ?", "Count by 2s three times: 2, 4, 6!", "3 × 2 = 6! Six juggling pins!", 35, 2, 6, "array-grid", 3, 2, 6, 6, 3, 2, [4, 5, 6, 8], 6, "builder-4-6", "Groups of 3", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-three|master-6-8", "npc-three-master-6-8-v0", "Three-by-Four Spotlight", "npc-three", 3, "Three", "Welcome to the grand stage! Let us multiply with arrays!", "There are 3 rows with 4 blocks in each row. What is 3 × 4?", "Count by 4s three times: 4, 8, ...!", "Bravo! 3 × 4 = 12!", 45, 3, 12, "array-grid", 3, 4, 12, 12, 3, 4, [7, 10, 12, 16], 12, "master-6-8", "Multiplication Arrays", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-three|master-6-8", "npc-three-master-6-8-v1", "Fair Juggle Share", "npc-three", 3, "Three", "Three friends want the exact same number of juggling stars!", "Share 9 stars equally among 3 friends. What is 9 ÷ 3?", "3 groups of what number make 9?", "3 each! 9 ÷ 3 = 3 — completely fair!", 45, 3, 9, "fair-share", 9, 3, 3, 9, 3, 3, [2, 3, 4, 6], 3, "master-6-8", "Fair Sharing Division", "division-fair-share", [])
	_p(_npc_puzzle_bank, "npc-three|master-6-8", "npc-three-master-6-8-v2", "Three-by-Five Finale", "npc-three", 3, "Three", "Check out 3 rows of 5 golden starlights!", "What is 3 × 5?", "Count by 5s three times: 5, 10, 15!", "3 × 5 = 15! Step Squad standing ovation!", 45, 3, 15, "array-grid", 3, 5, 15, 15, 3, 5, [10, 12, 15, 18], 15, "master-6-8", "Threes Multiplication", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-three|master-6-8", "npc-three-master-6-8-v3", "Higher Threes Pattern", "npc-three", 3, "Three", "Keep juggling up by +3s!", "Follow the pattern: 6, 9, 12, ... What comes next?", "Add 3 onto 12: 13, 14, 15!", "6, 9, 12, 15! Super skip counting!", 45, 3, 15, "sequence", 12, 3, 15, 15, 1, 1, [13, 14, 15, 18], 15, "master-6-8", "Skip Count +3", "patterns", [6, 9, 12, -1])
	_p(_npc_puzzle_bank, "npc-three|master-6-8", "npc-three-master-6-8-v4", "Twelve Divided by Three", "npc-three", 3, "Three", "Share 12 juggling hoops equally across 3 stage rings!", "What is 12 ÷ 3?", "3 groups of 4 make 12!", "12 ÷ 3 = 4! Four hoops in every ring!", 45, 3, 4, "fair-share", 12, 3, 4, 12, 3, 4, [3, 4, 5, 6], 4, "master-6-8", "Divide by 3", "division-fair-share", [])
	_p(_npc_puzzle_bank, "npc-three|master-6-8", "npc-three-master-6-8-v5", "Three-by-Three Square", "npc-three", 3, "Three", "Three rows of 3 make a neat square acrobat!", "What is 3 × 3?", "Count by 3s: 3, 6, 9!", "3 × 3 = 9! Square Nine joins the circus!", 45, 3, 9, "array-grid", 3, 3, 9, 9, 3, 3, [6, 8, 9, 12], 9, "master-6-8", "Threes Arrays", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-four|explorer-2-4", "npc-four-explorer-2-4-v0", "Square Corners", "npc-four", 4, "Four", "Hello! Welcome to Square Square — where everything is neat and square!", "Count all the green blocks in Four’s 2×2 square!", "Two on the bottom, two on top: 1, 2, 3, 4!", "Four blocks! 2 by 2 makes a friendly square!", 25, 2, 4, "count-blocks", 4, 0, 4, 4, 1, 1, [2, 3, 4], 4, "explorer-2-4", "Counting to 4", "counting", [])
	_p(_npc_puzzle_bank, "npc-four|explorer-2-4", "npc-four-explorer-2-4-v1", "Four-Dot Square Tile", "npc-four", 4, "Four", "Look at this square floor tile! Can you spot how many dots?", "How many dots sit on the four corners of the tile?", "Two on the left plus two on the right!", "Four dots! Square-tastic!", 25, 2, 4, "dice-dots", 4, 0, 4, 4, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Subitizing 1–6", "subitizing", [])
	_p(_npc_puzzle_bank, "npc-four|explorer-2-4", "npc-four-explorer-2-4-v2", "Two Plus Two Square", "npc-four", 4, "Four", "Two Twos snap together like puzzle bricks!", "What is 2 + 2?", "2 blocks plus 2 more makes 4!", "2 + 2 = 4! Four on the floor!", 25, 2, 4, "combine", 2, 2, 4, 4, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Doubles to 4", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-four|explorer-2-4", "npc-four-explorer-2-4-v3", "One Plus Three", "npc-four", 4, "Four", "One climbs onto Three to build a 4-block square!", "What is 1 + 3?", "Count 1, then 3 more: 2, 3, 4!", "1 + 3 = 4! Neat square!", 25, 2, 4, "combine", 1, 3, 4, 4, 1, 1, [2, 3, 4], 4, "explorer-2-4", "Make 4", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-four|explorer-2-4", "npc-four-explorer-2-4-v4", "Four Minus Two", "npc-four", 4, "Four", "Four splits cleanly in half!", "What is 4 − 2?", "Take away 2 from 4: 2 blocks remain!", "4 − 2 = 2! Half of Four is Two!", 25, 2, 2, "take-away", 4, 2, 2, 4, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Subtract from 4", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-four|explorer-2-4", "npc-four-explorer-2-4-v5", "Step Up to Four", "npc-four", 4, "Four", "Climb the green stone steps with me!", "1, 2, 3, ... Which square number stands next?", "One bigger than 3 is 4!", "1, 2, 3, 4! Four!", 25, 2, 4, "sequence", 3, 1, 4, 4, 1, 1, [2, 3, 4], 4, "explorer-2-4", "Counting Sequence", "patterns", [1, 2, 3, -1])
	_p(_npc_puzzle_bank, "npc-four|builder-4-6", "npc-four-builder-4-6-v0", "Square Bond to Ten", "npc-four", 4, "Four", "Four wants to build a 10-block bridge across Square Square!", "We already placed 4 blocks. How many more to make 10? 4 + ? = 10", "Count on from 4 up to 10!", "4 + 6 = 10! That bridge is solid!", 35, 2, 6, "number-bond", 4, 6, 6, 10, 1, 1, [4, 5, 6, 7], 6, "builder-4-6", "Number Bonds to 10", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-four|builder-4-6", "npc-four-builder-4-6-v1", "Four-Wheel Double", "npc-four", 4, "Four", "What happens when Four meets another Four?", "Double Four! How many blocks is 4 + 4?", "Count 4, then 4 more: 5, 6, 7, ...!", "4 + 4 = 8! Octoblock to the rescue!", 35, 2, 8, "combine", 4, 4, 8, 8, 1, 1, [6, 7, 8, 10], 8, "builder-4-6", "Doubling", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-four|builder-4-6", "npc-four-builder-4-6-v2", "Two-by-Two Square Array", "npc-four", 4, "Four", "Look at my favorite square shape: 2 rows of 2!", "What is 2 × 2?", "2 rows with 2 blocks in each row makes 4!", "2 × 2 = 4! Square perfection!", 35, 2, 4, "array-grid", 2, 2, 4, 4, 2, 2, [2, 4, 6, 8], 4, "builder-4-6", "Square Arrays", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-four|builder-4-6", "npc-four-builder-4-6-v3", "Ten Minus Four", "npc-four", 4, "Four", "Ten lets Four borrow 4 sturdy green blocks!", "What is 10 − 4?", "4 + 6 = 10, so 10 − 4 = 6!", "10 − 4 = 6! Six blocks remain!", 35, 2, 6, "take-away", 10, 4, 6, 10, 1, 1, [4, 5, 6, 7], 6, "builder-4-6", "Subtract 4 (−4)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-four|builder-4-6", "npc-four-builder-4-6-v4", "Square Ten-Frame Fill", "npc-four", 4, "Four", "Four green blocks sit in the 10-frame plaza!", "4 are filled. How many empty slots complete 10?", "Count the open squares in the 10-frame!", "4 + 6 = 10! Square plaza filled!", 35, 2, 10, "ten-frame", 4, 6, 6, 10, 2, 5, [4, 5, 6, 8], 6, "builder-4-6", "Ten-Frame Bonds", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-four|builder-4-6", "npc-four-builder-4-6-v5", "Four Plus Five", "npc-four", 4, "Four", "Four invites Five into Square Square!", "What is 4 + 5?", "4 + 4 = 8, plus 1 more is 9!", "4 + 5 = 9! Nine is a 3×3 square too!", 35, 2, 9, "combine", 4, 5, 9, 9, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "Addition within 10", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-four|master-6-8", "npc-four-master-6-8-v0", "Big Square Party", "npc-four", 4, "Four", "I love squares! Check out this super 4-by-4 square grid!", "4 rows with 4 blocks in every row! What is 4 × 4?", "Skip-count by 4s four times: 4, 8, 12, ...!", "Square Party! 4 × 4 = 16!", 45, 3, 16, "array-grid", 4, 4, 16, 16, 4, 4, [8, 12, 16, 20], 16, "master-6-8", "Square Arrays", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-four|master-6-8", "npc-four-master-6-8-v1", "Four Equal Squads", "npc-four", 4, "Four", "Sixteen wants to split into 4 equal square teams!", "Divide 16 blocks equally into 4 teams. What is 16 ÷ 4?", "Think: 4 × ? = 16!", "16 ÷ 4 = 4! Four teams of Four!", 45, 3, 4, "fair-share", 16, 4, 4, 16, 4, 4, [3, 4, 5, 8], 4, "master-6-8", "Fair Sharing Division", "division-fair-share", [])
	_p(_npc_puzzle_bank, "npc-four|master-6-8", "npc-four-master-6-8-v2", "Twelve Into Four", "npc-four", 4, "Four", "Four square corners each want the same number of blocks!", "Share 12 blocks equally into 4 corners. What is 12 ÷ 4?", "Count by 4s to 12: 4, 8, 12 — that is 3 each!", "12 ÷ 4 = 3! Every corner gets 3!", 45, 3, 3, "fair-share", 12, 4, 3, 12, 4, 3, [2, 3, 4, 6], 3, "master-6-8", "Divide by 4", "division-fair-share", [])
	_p(_npc_puzzle_bank, "npc-four|master-6-8", "npc-four-master-6-8-v3", "Sixteen Minus Four", "npc-four", 4, "Four", "Big Square Sixteen peels off 1 side of 4 blocks!", "What is 16 − 4?", "Count back 4 from 16: 15, 14, 13, 12!", "16 − 4 = 12! Twelve super rectangle!", 45, 3, 12, "take-away", 16, 4, 12, 16, 1, 1, [10, 11, 12, 14], 12, "master-6-8", "Subtract 4 (−4)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-four|master-6-8", "npc-four-master-6-8-v4", "Hop by Fours", "npc-four", 4, "Four", "Follow Four’s square footsteps across the courtyard!", "4, 8, 12, ... Which Big Square lands next?", "Add 4 onto 12!", "4, 8, 12, 16! Square Party!", 45, 3, 16, "sequence", 12, 4, 16, 16, 1, 1, [14, 15, 16, 20], 16, "master-6-8", "Skip Count +4", "patterns", [4, 8, 12, -1])
	_p(_npc_puzzle_bank, "npc-four|master-6-8", "npc-four-master-6-8-v5", "Ten Plus Four", "npc-four", 4, "Four", "Ten meets Four to create an extreme skater!", "1 Ten and 4 Ones — what is 10 + 4?", "10 plus 4 makes Fourteen!", "10 + 4 = 14! Extreme Double Seven!", 45, 3, 14, "place-value", 10, 4, 14, 14, 1, 1, [12, 13, 14, 15], 14, "master-6-8", "Place Value", "place-value", [])
	_p(_npc_puzzle_bank, "npc-five|explorer-2-4", "npc-five-explorer-2-4-v0", "High Five Frame", "npc-five", 5, "Five", "Hey rockstar! Welcome to Starlight Stage — give me a high five!", "Count the bright blue blocks on the stage frame!", "Count every blue square: 1, 2, 3, 4, 5!", "HIGH FIVE! Five rockin’ blocks!", 25, 2, 5, "count-blocks", 5, 0, 5, 5, 1, 1, [3, 4, 5], 5, "explorer-2-4", "Five-Frame Counting", "counting", [])
	_p(_npc_puzzle_bank, "npc-five|explorer-2-4", "npc-five-explorer-2-4-v1", "Four Plus Star", "npc-five", 5, "Five", "Almost showtime! Four blocks plus my top star block!", "What is 4 + 1?", "One bigger than 4 is...", "4 + 1 = 5! Let us rock and roll!", 25, 2, 5, "combine", 4, 1, 5, 5, 1, 1, [2, 4, 5], 5, "explorer-2-4", "Add One (+1)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-five|explorer-2-4", "npc-five-explorer-2-4-v2", "Count Five Stars", "npc-five", 5, "Five", "Five glowing star tiles sit on my drum set!", "How many bright star blocks are here?", "Count them one by one: 1, 2, 3, 4, 5!", "Five! High five, rockstar!", 25, 2, 5, "count-blocks", 5, 0, 5, 5, 1, 1, [3, 4, 5], 5, "explorer-2-4", "Counting to 5", "counting", [])
	_p(_npc_puzzle_bank, "npc-five|explorer-2-4", "npc-five-explorer-2-4-v3", "Complete the High Five", "npc-five", 5, "Five", "My 5-frame stage has 3 lights glowing!", "3 + ? = 5? How many more blocks fill the 5-frame?", "Count the empty slots after 3: 4, 5!", "3 + 2 = 5! Stage lights ready!", 25, 2, 5, "number-bond", 3, 2, 2, 5, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Bonds to 5", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-five|explorer-2-4", "npc-five-explorer-2-4-v4", "Five Minus One", "npc-five", 5, "Five", "Five drops 1 guitar pick on the stage floor!", "What is 5 − 1?", "One less than 5 is 4!", "5 − 1 = 4! Square Four!", 25, 2, 4, "take-away", 5, 1, 4, 5, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Subtract from 5", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-five|explorer-2-4", "npc-five-explorer-2-4-v5", "Five-Dot Rock Roll", "npc-five", 5, "Five", "Check out the five star dots on this stage tile!", "How many dots shine on the dice face?", "Four corners plus 1 in the center!", "Five dots! Super star!", 25, 2, 5, "dice-dots", 5, 0, 5, 5, 1, 1, [4, 5, 6], 5, "explorer-2-4", "Subitize 5", "subitizing", [])
	_p(_npc_puzzle_bank, "npc-five|builder-4-6", "npc-five-builder-4-6-v0", "Fill the Stage Ten-Frame", "npc-five", 5, "Five", "My ten-frame amplifier needs 10 lights to glow at full volume!", "6 lights are already on. How many empty spots left to make 10? 6 + ? = 10", "Count the empty boxes in the 10-frame!", "6 + 4 = 10! Turn up the music!", 35, 2, 10, "ten-frame", 6, 4, 4, 10, 2, 5, [3, 4, 5, 6], 4, "builder-4-6", "Ten-Frame Missing Addend", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-five|builder-4-6", "npc-five-builder-4-6-v1", "Rocking by Fives", "npc-five", 5, "Five", "Clap along to my +5 drumbeat across the stage!", "5, 10, 15, ... Which huge number hits the finale?", "Add 5 onto 15!", "5, 10, 15, 20! Standing ovation!", 35, 2, 20, "sequence", 15, 5, 20, 20, 1, 1, [16, 18, 20, 25], 20, "builder-4-6", "Skip Counting +5", "patterns", [5, 10, 15, -1])
	_p(_npc_puzzle_bank, "npc-five|builder-4-6", "npc-five-builder-4-6-v2", "Double High Five", "npc-five", 5, "Five", "Two Fives clap together on stage!", "What is 5 + 5?", "5 fingers on each hand make 10!", "5 + 5 = 10! Double High Five!", 35, 2, 10, "combine", 5, 5, 10, 10, 1, 1, [8, 9, 10, 12], 10, "builder-4-6", "5 + 5 = 10", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-five|builder-4-6", "npc-five-builder-4-6-v3", "Ten Minus Five", "npc-five", 5, "Five", "Ten lets Five take the mic for a solo!", "What is 10 − 5?", "Half of 10 is 5!", "10 − 5 = 5! Rock on, Five!", 35, 2, 5, "take-away", 10, 5, 5, 10, 1, 1, [3, 4, 5, 6], 5, "builder-4-6", "Subtract 5 (−5)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-five|builder-4-6", "npc-five-builder-4-6-v4", "Bond to Five", "npc-five", 5, "Five", "Two hopped onto the stage to meet Five!", "2 + ? = 5? How many more to make 5?", "Count on from 2: 3, 4, 5!", "2 + 3 = 5! High five!", 35, 2, 5, "number-bond", 2, 3, 3, 5, 1, 1, [2, 3, 4, 5], 3, "builder-4-6", "Bonds to 5", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-five|builder-4-6", "npc-five-builder-4-6-v5", "Five Plus Three", "npc-five", 5, "Five", "Five teams up with Three for a musical combo!", "What is 5 + 3?", "Start at 5 and count 3 more: 6, 7, 8!", "5 + 3 = 8! Octoblock groove!", 35, 2, 8, "combine", 5, 3, 8, 8, 1, 1, [7, 8, 9, 10], 8, "builder-4-6", "Addition within 10", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-five|master-6-8", "npc-five-master-6-8-v0", "Three-by-Five Spotlight", "npc-five", 5, "Five", "Check out my concert light grid — 3 rows of 5 spotlights!", "How many spotlights shine in 3 rows of 5? 3 × 5 = ?", "Count by 5s three times: 5, 10, ...!", "3 × 5 = 15! Super Step-Squad spotlight!", 45, 3, 15, "array-grid", 3, 5, 15, 15, 3, 5, [10, 12, 15, 20], 15, "master-6-8", "Multiplication Arrays", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-five|master-6-8", "npc-five-master-6-8-v1", "Twenty Stars Shared", "npc-five", 5, "Five", "Five bandmates won 20 golden guitar picks!", "Share 20 picks equally among 5 bandmates. What is 20 ÷ 5?", "5 × ? = 20!", "20 ÷ 5 = 4 picks each! Encore!", 45, 3, 4, "fair-share", 20, 5, 4, 20, 5, 4, [3, 4, 5, 6], 4, "master-6-8", "Fair Sharing Division", "division-fair-share", [])
	_p(_npc_puzzle_bank, "npc-five|master-6-8", "npc-five-master-6-8-v2", "Fifteen Shared by Five", "npc-five", 5, "Five", "Split 15 glowing star picks fairly among 5 band fans!", "What is 15 ÷ 5?", "Count by 5s to 15: 5, 10, 15 — 3 each!", "15 ÷ 5 = 3! Rock star sharing!", 45, 3, 3, "fair-share", 15, 5, 3, 15, 5, 3, [2, 3, 4, 5], 3, "master-6-8", "Divide by 5", "division-fair-share", [])
	_p(_npc_puzzle_bank, "npc-five|master-6-8", "npc-five-master-6-8-v3", "Four Rows of Five", "npc-five", 5, "Five", "Four rows of 5 speakers power the grand finale!", "What is 4 × 5?", "Count by 5s four times: 5, 10, 15, 20!", "4 × 5 = 20! Twenty takes a bow!", 45, 3, 20, "array-grid", 4, 5, 20, 20, 4, 5, [15, 18, 20, 25], 20, "master-6-8", "Fives Multiplication", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-five|master-6-8", "npc-five-master-6-8-v4", "Fifteen Minus Five", "npc-five", 5, "Five", "Fifteen steps down by 5 star blocks!", "What is 15 − 5?", "Take away the 5 Ones from 10 + 5!", "15 − 5 = 10! Clean Ten!", 45, 3, 10, "take-away", 15, 5, 10, 15, 1, 1, [5, 9, 10, 11], 10, "master-6-8", "Subtract 5 (−5)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-five|master-6-8", "npc-five-master-6-8-v5", "One Ten and Five Ones", "npc-five", 5, "Five", "Build Fifteen on the backstage place-value mat!", "1 Ten + 5 Ones = ?", "10 + 5 puts 1 in Tens and 5 in Ones!", "10 + 5 = 15! Super Step Squad!", 45, 3, 15, "place-value", 10, 5, 15, 15, 1, 1, [13, 14, 15, 16], 15, "master-6-8", "Place Value", "place-value", [])
	_p(_npc_puzzle_bank, "npc-six|explorer-2-4", "npc-six-explorer-2-4-v0", "Six-Dot Lucky Roll", "npc-six", 6, "Six", "Vroom vroom! Welcome to Dice Meadow — ready to roll?", "Look at the dice face! How many purple dots rolled up?", "Three dots on the left and three on the right!", "Six! A top-score dice roll!", 25, 2, 6, "dice-dots", 6, 0, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Dice Subitizing", "subitizing", [])
	_p(_npc_puzzle_bank, "npc-six|explorer-2-4", "npc-six-explorer-2-4-v1", "Five-Dot Dice Roll", "npc-six", 6, "Six", "Ooh, another fast roll in the meadow!", "How many dots are on this dice face?", "Four corners plus one right in the middle!", "Five dots! Quick eyes!", 25, 2, 5, "dice-dots", 5, 0, 5, 5, 1, 1, [3, 4, 5], 5, "explorer-2-4", "Dice Subitizing", "subitizing", [])
	_p(_npc_puzzle_bank, "npc-six|explorer-2-4", "npc-six-explorer-2-4-v2", "Two Threes Rolled", "npc-six", 6, "Six", "I rolled two matching dice showing 3 dots each!", "How many dots in total on both dice? 3 + 3 = ?", "Count both threes: 1, 2, 3, 4, 5, 6!", "3 + 3 = 6! Double Three makes Six!", 25, 2, 6, "combine", 3, 3, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Dice Addition", "subitizing", [])
	_p(_npc_puzzle_bank, "npc-six|explorer-2-4", "npc-six-explorer-2-4-v3", "Six Minus One", "npc-six", 6, "Six", "Six sets aside 1 purple dice cube!", "What is 6 − 1?", "Step 1 back from 6: 5!", "6 − 1 = 5! Five steps up!", 25, 2, 5, "take-away", 6, 1, 5, 6, 1, 1, [4, 5, 6], 5, "explorer-2-4", "Subtract 1 (−1)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-six|explorer-2-4", "npc-six-explorer-2-4-v4", "Four Plus Two Roll", "npc-six", 6, "Six", "Roll a 4 and a 2 onto the board!", "What is 4 + 2?", "Start at 4 and count 2 more: 5, 6!", "4 + 2 = 6! Lucky Six!", 25, 2, 6, "combine", 4, 2, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Making 6", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-six|explorer-2-4", "npc-six-explorer-2-4-v5", "Count Six Dice Gems", "npc-six", 6, "Six", "Count my shiny purple dice gems!", "How many gems are lined up here?", "Count carefully: 1, 2, 3, 4, 5, 6!", "Six gems! Roll the dice!", 25, 2, 6, "count-blocks", 6, 0, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Counting to 6", "counting", [])
	_p(_npc_puzzle_bank, "npc-six|builder-4-6", "npc-six-builder-4-6-v0", "Six Plus Two Roll", "npc-six", 6, "Six", "I rolled a 6 and a 2 on my purple dice!", "Add them up! What is 6 + 2?", "Start at 6 and count 2 more: 7, ...!", "6 + 2 = 8! Octoblock speed!", 35, 2, 8, "combine", 6, 2, 8, 8, 1, 1, [6, 7, 8, 9], 8, "builder-4-6", "Addition within 10", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-six|builder-4-6", "npc-six-builder-4-6-v1", "Roll Away Six", "npc-six", 6, "Six", "Let us try a dice subtraction challenge!", "You have 9 blocks and roll away 6 of them. What is 9 − 6?", "What adds to 6 to make 9?", "9 − 6 = 3! Smooth move!", 35, 2, 3, "take-away", 9, 6, 3, 9, 1, 1, [2, 3, 4, 5], 3, "builder-4-6", "Subtraction within 10", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-six|builder-4-6", "npc-six-builder-4-6-v2", "Six Bond to Ten", "npc-six", 6, "Six", "Fill the 10-frame dice tray starting with 6!", "6 + ? = 10? How many more blocks fill 10?", "Count the empty spots: 7, 8, 9, 10!", "6 + 4 = 10! Full ten-frame roll!", 35, 2, 10, "ten-frame", 6, 4, 4, 10, 2, 5, [3, 4, 5, 6], 4, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-six|builder-4-6", "npc-six-builder-4-6-v3", "Double Six Roll", "npc-six", 6, "Six", "Double Sixes! Let us add two 6-dot dice together!", "What is 6 + 6?", "Start at 6 and count 6 more!", "6 + 6 = 12! Super Rectangle Twelve!", 35, 2, 12, "combine", 6, 6, 12, 12, 1, 1, [10, 11, 12, 14], 12, "builder-4-6", "Double Six", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-six|builder-4-6", "npc-six-builder-4-6-v4", "Bond to Six", "npc-six", 6, "Six", "Four wants to roll all the way up to Six!", "4 + ? = 6? How many more to make 6?", "Count from 4 up to 6: 5, 6!", "4 + 2 = 6! Lucky Six!", 35, 2, 6, "number-bond", 4, 2, 2, 6, 1, 1, [1, 2, 3, 4], 2, "builder-4-6", "Bonds to 6", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-six|builder-4-6", "npc-six-builder-4-6-v5", "Ten Minus Six", "npc-six", 6, "Six", "Ten splits off 6 indigo blocks!", "What is 10 − 6?", "6 + 4 = 10, so 10 − 6 = 4!", "10 − 6 = 4! Four left behind!", 35, 2, 4, "take-away", 10, 6, 4, 10, 1, 1, [3, 4, 5, 6], 4, "builder-4-6", "Subtract 6 (−6)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-six|master-6-8", "npc-six-master-6-8-v0", "Three Sixes Array", "npc-six", 6, "Six", "High rollers! Check out 3 rows of 6 purple dice blocks!", "How many blocks are in 3 rows of 6? What is 3 × 6?", "6 + 6 = 12, now add one more 6!", "3 × 6 = 18! Super speed-bolt racer!", 45, 3, 18, "array-grid", 3, 6, 18, 18, 3, 6, [12, 15, 18, 20], 18, "master-6-8", "Multiplication Arrays", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-six|master-6-8", "npc-six-master-6-8-v1", "Share Eighteen Fairly", "npc-six", 6, "Six", "Eighteen blocks are ready to pack into 3 equal dice trays!", "Share 18 blocks into 3 trays. How many in each tray? 18 ÷ 3 = ?", "What times 3 equals 18?", "18 ÷ 3 = 6! Every tray gets a lucky Six!", 45, 3, 6, "fair-share", 18, 3, 6, 18, 3, 6, [4, 5, 6, 9], 6, "master-6-8", "Fair Sharing Division", "division-fair-share", [])
	_p(_npc_puzzle_bank, "npc-six|master-6-8", "npc-six-master-6-8-v2", "Share Twelve Into Six", "npc-six", 6, "Six", "Put an equal number of gems on all 6 dice faces!", "What is 12 ÷ 6?", "6 × ? = 12!", "12 ÷ 6 = 2! Two on every face!", 45, 3, 2, "fair-share", 12, 6, 2, 12, 6, 2, [2, 3, 4, 6], 2, "master-6-8", "Divide by 6", "division-fair-share", [])
	_p(_npc_puzzle_bank, "npc-six|master-6-8", "npc-six-master-6-8-v3", "Two-by-Six Dice Tray", "npc-six", 6, "Six", "Check out 2 neat rows of 6 dice cubes!", "What is 2 × 6?", "Double 6 is 6 + 6!", "2 × 6 = 12! Twelve!", 45, 3, 12, "array-grid", 2, 6, 12, 12, 2, 6, [8, 10, 12, 16], 12, "master-6-8", "Sixes Multiplication", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-six|master-6-8", "npc-six-master-6-8-v4", "Eighteen Divided by Six", "npc-six", 6, "Six", "Divide 18 stars equally into 6 lucky dice cups!", "What is 18 ÷ 6?", "Count by 6s to 18: 6, 12, 18 — 3 in each!", "18 ÷ 6 = 3! Three in every cup!", 45, 3, 3, "fair-share", 18, 6, 3, 18, 6, 3, [2, 3, 4, 6], 3, "master-6-8", "Divide by 6", "division-fair-share", [])
	_p(_npc_puzzle_bank, "npc-six|master-6-8", "npc-six-master-6-8-v5", "Ten Plus Six Square", "npc-six", 6, "Six", "Add 1 Ten and 6 Ones to roll out a big square!", "1 Ten + 6 Ones = ?", "10 + 6 makes Sixteen!", "10 + 6 = 16! Four-by-Four Square!", 45, 3, 16, "place-value", 10, 6, 16, 16, 1, 1, [14, 15, 16, 18], 16, "master-6-8", "Place Value", "place-value", [])
	_p(_npc_puzzle_bank, "npc-seven|explorer-2-4", "npc-seven-explorer-2-4-v0", "Six Rainbow Colors", "npc-seven", 7, "Seven", "Welcome to Rainbow Overlook! Look at all these bright colors!", "Count the glowing rainbow blocks stacked up here!", "Count from bottom to top: 1, 2, 3, 4, 5, ...!", "Six glowing colors! Almost the whole rainbow!", 25, 2, 6, "count-blocks", 6, 0, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Counting 1–6", "counting", [])
	_p(_npc_puzzle_bank, "npc-seven|explorer-2-4", "npc-seven-explorer-2-4-v1", "Rainbow Staircase", "npc-seven", 7, "Seven", "Each rainbow stripe steps up by one!", "1, 2, 3, 4, ... Which step comes next up the rainbow?", "What comes right after 4?", "Five! Blue sky step!", 25, 2, 5, "sequence", 4, 1, 5, 5, 1, 1, [3, 5, 6], 5, "explorer-2-4", "1–5 Patterns", "patterns", [1, 2, 3, 4, -1])
	_p(_npc_puzzle_bank, "npc-seven|explorer-2-4", "npc-seven-explorer-2-4-v2", "All Seven Rainbow Colors", "npc-seven", 7, "Seven", "Red, orange, yellow, green, blue, indigo, violet!", "Count all the rainbow colors in Lucky Seven!", "Count every color: 1, 2, 3, 4, 5, 6, 7!", "Seven rainbow colors! Lucky me!", 25, 2, 7, "count-blocks", 7, 0, 7, 7, 1, 1, [5, 6, 7], 7, "explorer-2-4", "Counting to 7", "counting", [])
	_p(_npc_puzzle_bank, "npc-seven|explorer-2-4", "npc-seven-explorer-2-4-v3", "Six Plus Violet", "npc-seven", 7, "Seven", "Six has 6 colors and adds 1 violet block on top!", "What is 6 + 1?", "One step past 6 is 7!", "6 + 1 = 7! Lucky Rainbow Seven!", 25, 2, 7, "combine", 6, 1, 7, 7, 1, 1, [5, 6, 7], 7, "explorer-2-4", "Make 7", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-seven|explorer-2-4", "npc-seven-explorer-2-4-v4", "Seven Minus One", "npc-seven", 7, "Seven", "Seven lends his top violet block to One!", "What is 7 − 1?", "Count down 1 from 7: 6!", "7 − 1 = 6! Six steps!", 25, 2, 6, "take-away", 7, 1, 6, 7, 1, 1, [5, 6, 7], 6, "explorer-2-4", "Subtract from 7", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-seven|explorer-2-4", "npc-seven-explorer-2-4-v5", "Five Plus Two Rainbow", "npc-seven", 7, "Seven", "Five blue skies meet Two orange sunbeams!", "What is 5 + 2?", "Start at 5 and count 2 more: 6, 7!", "5 + 2 = 7! Rainbow arch complete!", 25, 2, 7, "combine", 5, 2, 7, 7, 1, 1, [5, 6, 7], 7, "explorer-2-4", "5 + 2 = 7", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-seven|builder-4-6", "npc-seven-builder-4-6-v0", "Rainbow Ten-Frame", "npc-seven", 7, "Seven", "Seven rainbow colors fill part of my ten-frame!", "7 spaces are filled. How many empty spaces remain to reach 10? 7 + ? = 10", "Count the open squares: 8, 9, 10!", "7 + 3 = 10! Rainbow power!", 35, 2, 7, "ten-frame", 7, 3, 3, 10, 2, 5, [2, 3, 4, 5], 3, "builder-4-6", "Ten-Frame Missing Addend", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-seven|builder-4-6", "npc-seven-builder-4-6-v1", "Rainbow Take-Away", "npc-seven", 7, "Seven", "Ten blocks shine bright, then Seven steps out for a picnic!", "If 7 blocks step away from 10, how many stay? 10 − 7 = ?", "Start at 7 and count up to 10!", "10 − 7 = 3! Lucky number bond!", 35, 2, 3, "take-away", 10, 7, 3, 10, 1, 1, [2, 3, 4, 6], 3, "builder-4-6", "Subtraction within 10", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-seven|builder-4-6", "npc-seven-builder-4-6-v2", "Seven Plus Three", "npc-seven", 7, "Seven", "Seven and Three always make a bright sky team!", "What is 7 + 3?", "Count on 3 from 7: 8, 9, 10!", "7 + 3 = 10! Blast off!", 35, 2, 10, "combine", 7, 3, 10, 10, 1, 1, [8, 9, 10, 11], 10, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-seven|builder-4-6", "npc-seven-builder-4-6-v3", "Rainbow Bond to Seven", "npc-seven", 7, "Seven", "Five wants to add enough blocks to glow like Seven!", "5 + ? = 7? How many more blocks make 7?", "Start at 5 and count to 7: 6, 7!", "5 + 2 = 7! Rainbow bond!", 35, 2, 7, "number-bond", 5, 2, 2, 7, 1, 1, [1, 2, 3, 4], 2, "builder-4-6", "Bonds to 7", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-seven|builder-4-6", "npc-seven-builder-4-6-v4", "Seven Plus Two", "npc-seven", 7, "Seven", "Lucky Seven rides along with Two!", "What is 7 + 2?", "7... 8, 9!", "7 + 2 = 9! Nine square blocks!", 35, 2, 9, "combine", 7, 2, 9, 9, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "Addition within 10", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-seven|builder-4-6", "npc-seven-builder-4-6-v5", "Odd Rainbow Steps", "npc-seven", 7, "Seven", "Skip-count the odd rainbow stepping stones!", "1, 3, 5, ... Which lucky number shines next?", "Add 2 onto 5!", "1, 3, 5, 7! Lucky Seven!", 35, 2, 7, "sequence", 5, 2, 7, 7, 1, 1, [6, 7, 8, 9], 7, "builder-4-6", "Odd Pattern +2", "patterns", [1, 3, 5, -1])
	_p(_npc_puzzle_bank, "npc-seven|master-6-8", "npc-seven-master-6-8-v0", "Ten and Seven Rainbow", "npc-seven", 7, "Seven", "Look! Ten teamed up with Seven’s rainbow!", "1 Ten plus 7 Ones paints which awesome artist Numberblock? 10 + 7 = ?", "10 + 7 puts a 1 in tens and 7 in ones!", "10 + 7 = 17! Time to paint the town!", 45, 3, 17, "place-value", 10, 7, 17, 17, 1, 1, [14, 16, 17, 18], 17, "master-6-8", "Place Value", "place-value", [])
	_p(_npc_puzzle_bank, "npc-seven|master-6-8", "npc-seven-master-6-8-v1", "Double Rainbow Array", "npc-seven", 7, "Seven", "Two full Seven rainbows stand side by side!", "2 rows of 7 rainbow blocks! What is 2 × 7?", "Double 7: 7 + 7 = ?", "2 × 7 = 14! Extreme skateboard trick!", 45, 3, 14, "array-grid", 2, 7, 14, 14, 2, 7, [9, 12, 14, 16], 14, "master-6-8", "Doubling & Arrays", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-seven|master-6-8", "npc-seven-master-6-8-v2", "Double Seven Sum", "npc-seven", 7, "Seven", "Two Lucky Sevens jump through a rainbow hoop!", "What is 7 + 7?", "Double 7 is 10 + 4!", "7 + 7 = 14! Extreme Double Seven!", 45, 3, 14, "combine", 7, 7, 14, 14, 1, 1, [12, 13, 14, 15], 14, "master-6-8", "Double Seven", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-seven|master-6-8", "npc-seven-master-6-8-v3", "Seven Plus Eight", "npc-seven", 7, "Seven", "Lucky Seven teams up with Hero Eight!", "What is 7 + 8?", "7 + 7 = 14, plus 1 more makes 15!", "7 + 8 = 15! Super Step Squad!", 45, 3, 15, "combine", 7, 8, 15, 15, 1, 1, [13, 14, 15, 16], 15, "master-6-8", "Near-Doubles", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-seven|master-6-8", "npc-seven-master-6-8-v4", "Seventeen Minus Seven", "npc-seven", 7, "Seven", "Painter Seventeen washes away the 7 rainbow Ones!", "What is 17 − 7?", "Take away the 7 Ones from 10 + 7!", "17 − 7 = 10! Ten stays glowing!", 45, 3, 10, "take-away", 17, 7, 10, 17, 1, 1, [7, 10, 11, 14], 10, "master-6-8", "Place Value Subtract", "place-value", [])
	_p(_npc_puzzle_bank, "npc-seven|master-6-8", "npc-seven-master-6-8-v5", "Share Fourteen Rainbows", "npc-seven", 7, "Seven", "Two skaters share 14 rainbow stickers equally!", "What is 14 ÷ 2?", "Half of 14 is Lucky Seven!", "14 ÷ 2 = 7! Seven each!", 45, 3, 7, "fair-share", 14, 2, 7, 14, 2, 7, [6, 7, 8, 9], 7, "master-6-8", "Halving 14", "division-fair-share", [])
	_p(_npc_puzzle_bank, "npc-ten|explorer-2-4", "npc-ten-explorer-2-4-v0", "Rocket Fuel Check", "npc-ten", 10, "Ten", "Captain Ten reporting! Help me count fuel blocks on the launch pad!", "How many fuel blocks are loaded in the 5-frame?", "Count each block: 1, 2, 3, 4!", "Four fuel blocks locked in!", 25, 2, 4, "count-blocks", 4, 0, 4, 4, 1, 1, [2, 3, 4], 4, "explorer-2-4", "Counting to 4", "counting", [])
	_p(_npc_puzzle_bank, "npc-ten|explorer-2-4", "npc-ten-explorer-2-4-v1", "Star Radar Scan", "npc-ten", 10, "Ten", "Beep-boop! My rocket radar spotted glowing stars!", "How many star dots are flashing on the scanner?", "Count the two neat rows of 3 dots!", "Six stars! Rocket radar ready!", 25, 2, 6, "dice-dots", 6, 0, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Subitizing 1–6", "subitizing", [])
	_p(_npc_puzzle_bank, "npc-ten|explorer-2-4", "npc-ten-explorer-2-4-v2", "Nine Plus One Rocket", "npc-ten", 10, "Ten", "Nine needs just One booster to reach Rocket Ten!", "What is 9 + 1?", "Count 1 step past 9: 10!", "9 + 1 = 10! Blast off!", 25, 2, 10, "combine", 9, 1, 10, 10, 1, 1, [8, 9, 10], 10, "explorer-2-4", "9 + 1 = 10", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-ten|explorer-2-4", "npc-ten-explorer-2-4-v3", "Half Tank Fuel", "npc-ten", 10, "Ten", "5 fuel cells are in the 10-frame rocket tank!", "5 + ? = 10? How many more cells fill the rocket?", "Count the empty 5 cells on the bottom row!", "5 + 5 = 10! Full tank!", 25, 2, 10, "ten-frame", 5, 5, 5, 10, 2, 5, [3, 4, 5], 5, "explorer-2-4", "Make 10", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-ten|explorer-2-4", "npc-ten-explorer-2-4-v4", "Rocket Countdown", "npc-ten", 10, "Ten", "Count backwards with Mission Control!", "4, 3, 2, ... Which number finishes the countdown?", "Count down: 4, 3, 2, 1!", "One! Liftoff!", 25, 2, 1, "sequence", 2, 1, 1, 1, 1, 1, [1, 2, 3], 1, "explorer-2-4", "Countdown Pattern", "patterns", [4, 3, 2, -1])
	_p(_npc_puzzle_bank, "npc-ten|explorer-2-4", "npc-ten-explorer-2-4-v5", "Ten Drops One", "npc-ten", 10, "Ten", "Ten leaves 1 little booster on the pad!", "What is 10 − 1?", "One less than 10 is...", "10 − 1 = 9! Square Nine!", 25, 2, 9, "take-away", 10, 1, 9, 10, 1, 1, [8, 9, 10], 9, "explorer-2-4", "Subtract 1 (−1)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-ten|builder-4-6", "npc-ten-builder-4-6-v0", "Rocket Booster Bond", "npc-ten", 10, "Ten", "All rockets need 10 power blocks for liftoff!", "We have 8 power blocks. How many more do we need? 8 + ? = 10", "Count up from 8 to 10: 9, 10!", "8 + 2 = 10! Three, two, one... BLAST OFF!", 35, 2, 10, "number-bond", 8, 2, 2, 10, 1, 1, [1, 2, 3, 4], 2, "builder-4-6", "Number Bonds to 10", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-ten|builder-4-6", "npc-ten-builder-4-6-v1", "Twin Five Boosters", "npc-ten", 10, "Ten", "Five and Five want to ignite the Rocket Car together!", "Double Five! What is 5 + 5?", "Both hands together have how many fingers?", "5 + 5 = 10! Full rocket power!", 35, 2, 10, "combine", 5, 5, 10, 10, 1, 1, [8, 9, 10, 12], 10, "builder-4-6", "Doubling to 10", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-ten|builder-4-6", "npc-ten-builder-4-6-v2", "Ten Minus Four", "npc-ten", 10, "Ten", "Ten launches 4 small booster pods!", "What is 10 − 4?", "6 + 4 = 10, so 10 − 4 = 6!", "10 − 4 = 6! Smooth flight!", 35, 2, 6, "take-away", 10, 4, 6, 10, 1, 1, [4, 5, 6, 7], 6, "builder-4-6", "Subtract from 10", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-ten|builder-4-6", "npc-ten-builder-4-6-v3", "Two Needs Eight for Ten", "npc-ten", 10, "Ten", "Look at the launch bay 10-frame! Only 2 cells are filled.", "2 + ? = 10? How many more blocks fill the 10-frame?", "Count all 8 empty squares!", "2 + 8 = 10! Ready for orbit!", 35, 2, 10, "ten-frame", 2, 8, 8, 10, 2, 5, [6, 7, 8, 9], 8, "builder-4-6", "Ten-Frame Bonds", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-ten|builder-4-6", "npc-ten-builder-4-6-v4", "Ten Minus Three", "npc-ten", 10, "Ten", "Ten passes 3 star blocks to Juggler Three!", "What is 10 − 3?", "Count down 3 from 10: 9, 8, 7!", "10 − 3 = 7! Rainbow Seven!", 35, 2, 7, "take-away", 10, 3, 7, 10, 1, 1, [6, 7, 8, 9], 7, "builder-4-6", "Subtract from 10", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-ten|builder-4-6", "npc-ten-builder-4-6-v5", "Countdown from Ten", "npc-ten", 10, "Ten", "Follow the rocket countdown backwards by 1!", "10, 9, 8, ... Which number comes next?", "One less than 8 is...", "10, 9, 8, 7! Almost liftoff!", 35, 2, 7, "sequence", 8, 1, 7, 7, 1, 1, [5, 6, 7, 9], 7, "builder-4-6", "Countdown Pattern", "patterns", [10, 9, 8, -1])
	_p(_npc_puzzle_bank, "npc-ten|master-6-8", "npc-ten-master-6-8-v0", "Rocket Nineteen", "npc-ten", 10, "Ten", "Mission Control! Combine 1 Rocket Ten with 9 square blocks!", "1 Ten and 9 Ones — what number blasts off? 10 + 9 = ?", "One less than 20!", "10 + 9 = 19! Crazy-Shapes commander!", 45, 3, 19, "place-value", 10, 9, 19, 19, 1, 1, [16, 18, 19, 20], 19, "master-6-8", "Place Value", "place-value", [])
	_p(_npc_puzzle_bank, "npc-ten|master-6-8", "npc-ten-master-6-8-v1", "Twin Rocket Split", "npc-ten", 10, "Ten", "Twenty wants to split into 2 equal Rocket ships!", "Divide 20 blocks equally into 2 rockets. What is 20 ÷ 2?", "Half of 20 is how many tens?", "20 ÷ 2 = 10! Two-Tens tango liftoff!", 45, 3, 20, "fair-share", 20, 2, 10, 20, 2, 10, [5, 8, 10, 12], 10, "master-6-8", "Fair Sharing Division", "division-fair-share", [])
	_p(_npc_puzzle_bank, "npc-ten|master-6-8", "npc-ten-master-6-8-v2", "Two Times Ten Array", "npc-ten", 10, "Ten", "Two rocket rows of 10 fuel thrusters glow bright!", "What is 2 × 10?", "Two Tens make Twenty!", "2 × 10 = 20! Big Tango Twenty!", 45, 3, 20, "array-grid", 2, 10, 20, 20, 2, 10, [12, 15, 20, 22], 20, "master-6-8", "Tens Multiplication", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-ten|master-6-8", "npc-ten-master-6-8-v3", "Ten Plus Four Rocket", "npc-ten", 10, "Ten", "Dock 1 Ten with 4 green square blocks!", "What is 10 + 4?", "1 Ten and 4 Ones makes Fourteen!", "10 + 4 = 14! Extreme Rocket Skater!", 45, 3, 14, "place-value", 10, 4, 14, 14, 1, 1, [12, 13, 14, 15], 14, "master-6-8", "Place Value", "place-value", [])
	_p(_npc_puzzle_bank, "npc-ten|master-6-8", "npc-ten-master-6-8-v4", "Two Tens Together", "npc-ten", 10, "Ten", "Two Rocket Tens join forces for a mega-launch!", "What is 10 + 10?", "10 plus 10 equals 20!", "10 + 10 = 20! Twenty!", 45, 3, 20, "combine", 10, 10, 20, 20, 1, 1, [15, 18, 20, 22], 20, "master-6-8", "Two Tens = 20", "place-value", [])
	_p(_npc_puzzle_bank, "npc-ten|master-6-8", "npc-ten-master-6-8-v5", "Twenty Minus Ten", "npc-ten", 10, "Ten", "Twenty stages off one full Ten-rocket booster!", "What is 20 − 10?", "Take 1 Ten away from 2 Tens!", "20 − 10 = 10! Rocket Ten flies on!", 45, 3, 10, "take-away", 20, 10, 10, 20, 1, 1, [5, 10, 12, 15], 10, "master-6-8", "Subtract Ten", "place-value", [])
	_p(_npc_puzzle_bank, "npc-twelve|explorer-2-4", "npc-twelve-explorer-2-4-v0", "Garden Stepping Stones", "npc-twelve", 12, "Twelve", "Breathe in, breathe out! Welcome to Rectangle Gardens!", "Follow the alternating garden stones: 1, 2, 1, 2, ... What is next?", "It flips back and forth: 1, 2, 1, 2, ...!", "One! Peaceful pattern master!", 25, 2, 2, "sequence", 2, 1, 1, 1, 1, 1, [1, 2, 3], 1, "explorer-2-4", "AB Patterns", "patterns", [1, 2, 1, 2, -1])
	_p(_npc_puzzle_bank, "npc-twelve|explorer-2-4", "npc-twelve-explorer-2-4-v1", "Sunny Flower Beds", "npc-twelve", 12, "Twelve", "Count the blooming flowers along my garden bed!", "How many flowers are blooming in this patch?", "Count carefully: 1, 2, 3, 4, 5!", "Five radiant flowers!", 25, 2, 5, "count-blocks", 5, 0, 5, 5, 1, 1, [3, 4, 5], 5, "explorer-2-4", "Counting 1–5", "counting", [])
	_p(_npc_puzzle_bank, "npc-twelve|explorer-2-4", "npc-twelve-explorer-2-4-v2", "Two Plus Four Planters", "npc-twelve", 12, "Twelve", "Two flower rows join Four green leaves!", "What is 2 + 4?", "Start at 4 and count 2 more: 5, 6!", "2 + 4 = 6! Six blooming buds!", 25, 2, 6, "combine", 2, 4, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Add within 6", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-twelve|explorer-2-4", "npc-twelve-explorer-2-4-v3", "Garden Skip by Twos", "npc-twelve", 12, "Twelve", "Step smoothly along the even flower tiles!", "2, 4, 6, ... Which tile comes next?", "Count by 2s: 2, 4, 6, 8!", "Eight! Octoblock blooms!", 25, 2, 8, "sequence", 6, 2, 8, 8, 1, 1, [7, 8, 9], 8, "explorer-2-4", "Skip Count +2", "patterns", [2, 4, 6, -1])
	_p(_npc_puzzle_bank, "npc-twelve|explorer-2-4", "npc-twelve-explorer-2-4-v4", "Six Minus Three Blooms", "npc-twelve", 12, "Twelve", "Six blooms share 3 petals with the garden bees!", "What is 6 − 3?", "Half of 6 is 3!", "6 − 3 = 3! Three petals left!", 25, 2, 3, "take-away", 6, 3, 3, 6, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Subtract from 6", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-twelve|explorer-2-4", "npc-twelve-explorer-2-4-v5", "Two-by-Three Mini Patch", "npc-twelve", 12, "Twelve", "Look at this tiny 2-by-3 rectangle of flowers!", "2 rows of 3 flowers — how many in all? 2 × 3 = ?", "3 + 3 = 6!", "2 × 3 = 6! Mini rectangle!", 25, 2, 6, "array-grid", 2, 3, 6, 6, 2, 3, [4, 5, 6], 6, "explorer-2-4", "Intro Arrays", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-twelve|builder-4-6", "npc-twelve-builder-4-6-v0", "Hop by Twos", "npc-twelve", 12, "Twelve", "Follow the even-number garden path with me!", "Count by 2s: 2, 4, 6, 8, ... Which number blooms next?", "Add 2 onto 8!", "2, 4, 6, 8, 10! Garden path complete!", 35, 2, 10, "sequence", 8, 2, 10, 10, 1, 1, [9, 10, 11, 12], 10, "builder-4-6", "Skip Counting +2", "patterns", [2, 4, 6, 8, -1])
	_p(_npc_puzzle_bank, "npc-twelve|builder-4-6", "npc-twelve-builder-4-6-v1", "Two Sixes Make Twelve", "npc-twelve", 12, "Twelve", "Watch two Sixes meditate into a Super Rectangle!", "What is 6 + 6?", "Think of two dice showing 6!", "6 + 6 = 12! Super Rectangle, meditate!", 35, 2, 12, "combine", 6, 6, 12, 12, 1, 1, [10, 11, 12, 14], 12, "builder-4-6", "Doubling to 12", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-twelve|builder-4-6", "npc-twelve-builder-4-6-v2", "Three-by-Four Garden", "npc-twelve", 12, "Twelve", "Twelve arranges 3 neat rows of 4 flower beds!", "What is 3 × 4?", "Count by 4s three times: 4, 8, 12!", "3 × 4 = 12! I am a Super Rectangle!", 35, 2, 12, "array-grid", 3, 4, 12, 12, 3, 4, [9, 10, 12, 16], 12, "builder-4-6", "Super Rectangle 3×4", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-twelve|builder-4-6", "npc-twelve-builder-4-6-v3", "Ten Plus Two", "npc-twelve", 12, "Twelve", "Twelve is built from 1 Ten and 2 shiny orange Ones!", "What is 10 + 2?", "1 Ten and 2 Ones = 12!", "10 + 2 = 12! Super Rectangle Twelve!", 35, 2, 12, "place-value", 10, 2, 12, 12, 1, 1, [10, 11, 12, 14], 12, "builder-4-6", "Place Value 10+2", "place-value", [])
	_p(_npc_puzzle_bank, "npc-twelve|builder-4-6", "npc-twelve-builder-4-6-v4", "Half of Twelve", "npc-twelve", 12, "Twelve", "Split Twelve cleanly down the middle!", "What is 12 − 6?", "6 + 6 = 12, so half of 12 is 6!", "12 − 6 = 6! Balanced symmetry!", 35, 2, 6, "take-away", 12, 6, 6, 12, 1, 1, [4, 5, 6, 8], 6, "builder-4-6", "Subtract 6 (−6)", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-twelve|builder-4-6", "npc-twelve-builder-4-6-v5", "Build Twelve Bond", "npc-twelve", 12, "Twelve", "Eight stands in the conservatory waiting to become Twelve!", "8 + ? = 12? How many more blocks make 12?", "Count on from 8 to 12: 9, 10, 11, 12!", "8 + 4 = 12! Ray-tastic!", 35, 2, 12, "number-bond", 8, 4, 4, 12, 1, 1, [3, 4, 5, 6], 4, "builder-4-6", "Bonds to 12", "bonds-to-10", [])
	_p(_npc_puzzle_bank, "npc-twelve|master-6-8", "npc-twelve-master-6-8-v0", "Super Rectangle Factor", "npc-twelve", 12, "Twelve", "Behold my 12-block rectangle arranged into 3 neat rows!", "12 blocks fill 3 equal rows. How many columns wide is each row? 12 = 3 × ?", "Skip-count by 3s until you hit 12!", "12 = 3 × 4! Super Rectangle power!", 45, 3, 12, "array-grid", 3, 4, 4, 12, 3, 4, [2, 3, 4, 6], 4, "master-6-8", "Factor Pairs", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-twelve|master-6-8", "npc-twelve-master-6-8-v1", "Two-by-Six Flower Array", "npc-twelve", 12, "Twelve", "Look! Twelve just morphed into 2 long rows of 6 planters!", "2 rows with 6 planters in each row! What is 2 × 6?", "6 + 6 = ?", "2 × 6 = 12! Super Rectangle arrays rule!", 45, 3, 12, "array-grid", 2, 6, 12, 12, 2, 6, [8, 10, 12, 16], 12, "master-6-8", "Multiplication Arrays", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-twelve|master-6-8", "npc-twelve-master-6-8-v2", "Two-Row Factor of Twelve", "npc-twelve", 12, "Twelve", "Reshape Twelve into 2 long rows across the patio!", "12 blocks fill 2 equal rows. How many columns wide is each row? 12 = 2 × ?", "Half of 12 is 6!", "12 = 2 × 6! Ray of sunshine!", 45, 3, 12, "array-grid", 2, 6, 6, 12, 2, 6, [3, 4, 6, 8], 6, "master-6-8", "Factor Pairs", "multiplication-arrays", [])
	_p(_npc_puzzle_bank, "npc-twelve|master-6-8", "npc-twelve-master-6-8-v3", "Four-Bed Fair Share", "npc-twelve", 12, "Twelve", "Plant all 12 flower blocks equally across 4 garden beds!", "What is 12 ÷ 4?", "4 rows of 3 make 12!", "12 ÷ 4 = 3! Three flowers in every bed!", 45, 3, 3, "fair-share", 12, 4, 3, 12, 4, 3, [2, 3, 4, 6], 3, "master-6-8", "Divide 12 by 4", "division-fair-share", [])
	_p(_npc_puzzle_bank, "npc-twelve|master-6-8", "npc-twelve-master-6-8-v4", "Twelve Minus Five", "npc-twelve", 12, "Twelve", "Twelve sends 5 glowing blossoms floating down the brook!", "What is 12 − 5?", "12 − 2 = 10, then 10 − 3 = 7!", "12 − 5 = 7! Seven rainbow flowers left!", 45, 3, 7, "take-away", 12, 5, 7, 12, 1, 1, [5, 6, 7, 8], 7, "master-6-8", "Subtract from 12", "add-sub", [])
	_p(_npc_puzzle_bank, "npc-twelve|master-6-8", "npc-twelve-master-6-8-v5", "Twelve Shared in Two", "npc-twelve", 12, "Twelve", "Share 12 golden seeds equally between 2 twin planters!", "What is 12 ÷ 2?", "2 × 6 = 12!", "12 ÷ 2 = 6! Six seeds in each planter!", 45, 3, 6, "fair-share", 12, 2, 6, 12, 2, 6, [4, 5, 6, 8], 6, "master-6-8", "Divide 12 by 2", "division-fair-share", [])

func _init_chest_puzzles() -> void:
	_p(_chest_puzzle_bank, "explorer-2-4", "chest-explorer-2-4-v0", "Meadow Treasure Lock", "chest", 1, "Meadow Treasure", "You found a sparkly treasure chest in Arrival Meadow!", "Count the 4 golden star coins to pop the lock!", "Count one by one: 1, 2, 3, 4!", "Click! Four coins — treasure unlocked!", 30, 2, 2, "count-blocks", 4, 0, 4, 4, 1, 1, [2, 3, 4], 4, "explorer-2-4", "Counting 1–4", "counting", [])
	_p(_chest_puzzle_bank, "explorer-2-4", "chest-explorer-2-4-v1", "Square Secret Lock", "chest", 4, "Square Secret", "A shiny green chest sits beside Square Square!", "How many bright dots are on this treasure die?", "One, two, three in a neat diagonal!", "Three dots! Open says Square Secret!", 30, 2, 3, "dice-dots", 3, 0, 3, 3, 1, 1, [1, 2, 3], 3, "explorer-2-4", "Subitizing 1–3", "subitizing", [])
	_p(_chest_puzzle_bank, "explorer-2-4", "chest-explorer-2-4-v2", "Starlight Vault Lock", "chest", 5, "Starlight Vault", "A glowing blue chest hums near Starlight Stage!", "Count the glowing stars in the 5-frame!", "Touch each glowing star: 1, 2, 3!", "Three stars! Starlight Vault opens!", 30, 2, 5, "count-blocks", 3, 0, 3, 3, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Five-Frame Counting", "counting", [])
	_p(_chest_puzzle_bank, "explorer-2-4", "chest-explorer-2-4-v3", "Dice Cache Lock", "chest", 6, "Dice Cache", "You discovered a purple chest in Dice Meadow!", "Spot the dice dots right away! How many dots?", "Just one pair: 1, 2!", "Two dots! Lucky Dice Cache opened!", 30, 2, 6, "dice-dots", 2, 0, 2, 2, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Subitizing 1–2", "subitizing", [])
	_p(_chest_puzzle_bank, "explorer-2-4", "chest-explorer-2-4-v4", "Rainbow Prism Lock", "chest", 7, "Rainbow Prism", "A shimmering prism chest sparkles at Rainbow Overlook!", "Complete the color steps: 1, 2, 3, ... What comes next?", "Count up one more after 3!", "Four! The Rainbow Prism bursts open!", 30, 2, 7, "sequence", 3, 1, 4, 4, 1, 1, [2, 3, 4], 4, "explorer-2-4", "Counting Sequence", "patterns", [1, 2, 3, -1])
	_p(_chest_puzzle_bank, "explorer-2-4", "chest-explorer-2-4-v5", "Garden Crown Lock", "chest", 12, "Garden Crown", "A golden chest hides among the Rectangle Gardens!", "Count all the shiny garden gems on the lid!", "Three on top and three below: 1, 2, 3, 4, 5, 6!", "Six gems! Garden Crown unlocked!", 30, 2, 4, "count-blocks", 6, 0, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Counting to 6", "counting", [])
	_p(_chest_puzzle_bank, "builder-4-6", "chest-builder-4-6-v0", "Meadow Treasure Bond", "chest", 1, "Meadow Treasure", "Unlock Meadow Treasure with a Number Bond to 10!", "3 blocks are inside. How many more fill up 10? 3 + ? = 10", "Count up from 3 to 10!", "3 + 7 = 10! Rainbow treasure unlocked!", 40, 3, 7, "number-bond", 3, 7, 7, 10, 1, 1, [5, 6, 7, 8], 7, "builder-4-6", "Number Bonds to 10", "bonds-to-10", [])
	_p(_chest_puzzle_bank, "builder-4-6", "chest-builder-4-6-v1", "Square Secret Subtraction", "chest", 4, "Square Secret", "Crack the Square Secret code!", "Start with 8 blocks and take away 3. What is 8 − 3?", "Count down 3 from 8: 7, 6, ...!", "8 − 3 = 5! Square Secret opened!", 40, 3, 5, "take-away", 8, 3, 5, 8, 1, 1, [4, 5, 6, 7], 5, "builder-4-6", "Subtraction within 10", "add-sub", [])
	_p(_chest_puzzle_bank, "builder-4-6", "chest-builder-4-6-v2", "Starlight Vault Pattern", "chest", 5, "Starlight Vault", "Follow the +2 rhythm lock on Starlight Vault!", "2, 4, 6, ... Which number unlocks the vault?", "Add 2 more onto 6!", "2, 4, 6, 8! Octoblock energy unlocked!", 40, 3, 8, "sequence", 6, 2, 8, 8, 1, 1, [7, 8, 9, 10], 8, "builder-4-6", "Skip Pattern +2", "patterns", [2, 4, 6, -1])
	_p(_chest_puzzle_bank, "builder-4-6", "chest-builder-4-6-v3", "Dice Cache Addition", "chest", 6, "Dice Cache", "Add the two lucky rolls to open Dice Cache!", "5 blocks plus 4 blocks equals how many? 5 + 4 = ?", "One less than 10!", "5 + 4 = 9! Nine square blocks unlocked!", 40, 3, 9, "combine", 5, 4, 9, 9, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "Addition within 10", "add-sub", [])
	_p(_chest_puzzle_bank, "builder-4-6", "chest-builder-4-6-v4", "Rainbow Prism Ten-Frame", "chest", 7, "Rainbow Prism", "Fill the other half of the Rainbow Ten-Frame!", "5 rainbow blocks are lit. How many more to make 10? 5 + ? = 10", "Half of 10 is 5, so the other half is...", "5 + 5 = 10! Rainbow Prism glows bright!", 40, 3, 7, "ten-frame", 5, 5, 5, 10, 2, 5, [3, 4, 5, 6], 5, "builder-4-6", "Ten-Frame Bonds", "bonds-to-10", [])
	_p(_chest_puzzle_bank, "builder-4-6", "chest-builder-4-6-v5", "Garden Crown Sum", "chest", 12, "Garden Crown", "Solve the Garden Crown lock!", "Seven plus Three blossoms! What is 7 + 3?", "Seven and Three always team up to make Ten!", "7 + 3 = 10! Crown jewels unlocked!", 40, 3, 10, "combine", 7, 3, 10, 10, 1, 1, [8, 9, 10, 11], 10, "builder-4-6", "Number Bonds to 10", "bonds-to-10", [])
	_p(_chest_puzzle_bank, "master-6-8", "chest-master-6-8-v0", "Meadow Eleven Vault", "chest", 1, "Meadow Treasure", "Crack the place-value lock on Meadow Treasure!", "1 Ten plus 1 One equals which football-loving Numberblock? 10 + 1 = ?", "Count one past 10!", "10 + 1 = 11! Goal! Treasure unlocked!", 50, 3, 11, "place-value", 10, 1, 11, 11, 1, 1, [10, 11, 12, 13], 11, "master-6-8", "Place Value", "place-value", [])
	_p(_chest_puzzle_bank, "master-6-8", "chest-master-6-8-v1", "Square Secret 3×3", "chest", 4, "Square Secret", "A neat 3-by-3 square seal protects this chest!", "3 rows of 3 blocks — what is 3 × 3?", "Count by 3s three times: 3, 6, ...!", "3 × 3 = 9! Square Secret unlocked!", 50, 3, 9, "array-grid", 3, 3, 9, 9, 3, 3, [6, 8, 9, 12], 9, "master-6-8", "Square Arrays", "multiplication-arrays", [])
	_p(_chest_puzzle_bank, "master-6-8", "chest-master-6-8-v2", "Starlight Fair Share", "chest", 5, "Starlight Vault", "Share the 15 starlight crystals equally across 5 slots!", "What is 15 ÷ 5?", "5 × ? = 15!", "15 ÷ 5 = 3! Starlight Vault unlocked!", 50, 3, 15, "fair-share", 15, 5, 3, 15, 5, 3, [2, 3, 4, 5], 3, "master-6-8", "Fair Sharing Division", "division-fair-share", [])
	_p(_chest_puzzle_bank, "master-6-8", "chest-master-6-8-v3", "Dice Cache Factor Grid", "chest", 6, "Dice Cache", "Two rows of 6 lucky dice lock this chest!", "What is 2 × 6?", "Double 6!", "2 × 6 = 12! Dice Cache unlocked!", 50, 3, 12, "array-grid", 2, 6, 12, 12, 2, 6, [8, 10, 12, 14], 12, "master-6-8", "Multiplication Arrays", "multiplication-arrays", [])
	_p(_chest_puzzle_bank, "master-6-8", "chest-master-6-8-v4", "Rainbow Eighteen Code", "chest", 7, "Rainbow Prism", "Combine 1 Ten and 8 Ones to unlock the Rainbow Prism!", "What number is 10 + 8?", "1 Ten and 8 Ones makes...", "10 + 8 = 18! Speed-bolt sparkle!", 50, 3, 18, "place-value", 10, 8, 18, 18, 1, 1, [15, 17, 18, 20], 18, "master-6-8", "Place Value", "place-value", [])
	_p(_chest_puzzle_bank, "master-6-8", "chest-master-6-8-v5", "Garden Crown 4×5", "chest", 12, "Garden Crown", "The grand finale chest in Rectangle Gardens!", "4 rows of 5 golden blocks! What is 4 × 5?", "Count by 5s four times: 5, 10, 15, ...!", "4 × 5 = 20! Twenty Champion Crown unlocked!", 50, 3, 20, "array-grid", 4, 5, 20, 20, 4, 5, [12, 15, 18, 20], 20, "master-6-8", "Multiplication Arrays", "multiplication-arrays", [])

func _init_shrine_puzzles_a() -> void:
	_p(_shrine_puzzle_bank, "shrine-one-1|explorer-2-4", "shrine-one-1-explorer-2-4-v0", "Count One!", "shrine-one-1", 1, "Trophy Identity Shrine", "Welcome to One's Meadow Isle! Look at the shiny single trophy block.", "How many blocks make Number One?", "Just count the single red block: 1!", "Yes! One single wonderful block!", 40, 2, 0, "count-blocks", 1, 0, 1, 1, 1, 1, [1, 2, 3], 1, "explorer-2-4", "Number 1 Identity", "counting", [])
	_p(_shrine_puzzle_bank, "shrine-one-1|explorer-2-4", "shrine-one-1-explorer-2-4-v1", "One Plus Two", "shrine-one-1", 1, "Trophy Identity Shrine", "One meets Two beside the Trophy Fountain!", "What is 1 + 2?", "Start at 1 and count 2 more: 2, 3!", "1 + 2 = 3! Three! Look at me!", 40, 2, 0, "combine", 1, 2, 3, 3, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Add with 1", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-1|explorer-2-4", "shrine-one-1-explorer-2-4-v2", "Single Dice Trophy", "shrine-one-1", 1, "Trophy Identity Shrine", "Look at this bright red die sitting on the shrine!", "How many dots shine right in the center?", "Just 1 dot in the middle!", "One dot! Wonderful One!", 40, 2, 0, "dice-dots", 1, 0, 1, 1, 1, 1, [1, 2, 3], 1, "explorer-2-4", "Subitize 1", "subitizing", [])
	_p(_shrine_puzzle_bank, "shrine-one-1|explorer-2-4", "shrine-one-1-explorer-2-4-v3", "Three Plus One", "shrine-one-1", 1, "Trophy Identity Shrine", "One hops right onto Three’s tower!", "What is 3 + 1?", "One bigger than 3 is 4!", "3 + 1 = 4! Friendly Square Four!", 40, 2, 0, "combine", 3, 1, 4, 4, 1, 1, [2, 3, 4], 4, "explorer-2-4", "Add 1 (+1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-1|builder-4-6", "shrine-one-1-builder-4-6-v0", "Add One More!", "shrine-one-1", 1, "Trophy Identity Shrine", "One loves helping other Numberblocks step up by +1!", "What is 4 + 1?", "Start at 4 and jump 1 step forward: 4... 5!", "4 + 1 = 5! Adding 1 always gives the next number!", 50, 3, 0, "combine", 4, 1, 5, 5, 1, 1, [3, 4, 5, 6], 5, "builder-4-6", "Add 1 (+1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-1|builder-4-6", "shrine-one-1-builder-4-6-v1", "Six Plus One", "shrine-one-1", 1, "Trophy Identity Shrine", "Six invites One for a rainbow hop!", "What is 6 + 1?", "One step up from 6 is 7!", "6 + 1 = 7! Lucky Rainbow Seven!", 50, 3, 0, "combine", 6, 1, 7, 7, 1, 1, [5, 6, 7, 8], 7, "builder-4-6", "Add 1 (+1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-1|builder-4-6", "shrine-one-1-builder-4-6-v2", "One Needs Nine", "shrine-one-1", 1, "Trophy Identity Shrine", "One wants to fill the entire 10-frame trophy case!", "1 + ? = 10? How many more blocks make 10?", "Count backwards 1 from 10: 9!", "1 + 9 = 10! Blast off!", 50, 3, 0, "ten-frame", 1, 9, 9, 10, 2, 5, [7, 8, 9, 10], 9, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-one-1|builder-4-6", "shrine-one-1-builder-4-6-v3", "Eight Plus One", "shrine-one-1", 1, "Trophy Identity Shrine", "Octoblock Eight steps up by just One!", "What is 8 + 1?", "8 and 1 more is 9!", "8 + 1 = 9! Nine square blocks!", 50, 3, 0, "combine", 8, 1, 9, 9, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "Add 1 (+1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-1|master-6-8", "shrine-one-1-master-6-8-v0", "One Times Nine", "shrine-one-1", 1, "Trophy Identity Shrine", "One’s Magic Mirror keeps any number just the same when you multiply by 1!", "What is 1 row of 9 blocks? 1 × 9 = ?", "1 group of 9 blocks is still 9!", "1 × 9 = 9! Multiplying by 1 keeps every number true!", 65, 4, 0, "array-grid", 1, 9, 9, 9, 1, 9, [1, 8, 9, 10], 9, "master-6-8", "Times One (×1)", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-one-1|master-6-8", "shrine-one-1-master-6-8-v1", "One Times Seven", "shrine-one-1", 1, "Trophy Identity Shrine", "Seven steps in front of One’s Magic Mirror!", "What is 1 × 7?", "1 row of 7 stays 7!", "1 × 7 = 7! Lucky Rainbow Seven!", 65, 4, 0, "array-grid", 1, 7, 7, 7, 1, 7, [1, 6, 7, 8], 7, "master-6-8", "Times One (×1)", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-one-1|master-6-8", "shrine-one-1-master-6-8-v2", "Ten Plus Two", "shrine-one-1", 1, "Trophy Identity Shrine", "Add 1 Ten and 2 Ones on the trophy mat!", "What is 10 + 2?", "1 Ten and 2 Ones makes Twelve!", "10 + 2 = 12! Super Rectangle!", 65, 4, 0, "place-value", 10, 2, 12, 12, 1, 1, [10, 11, 12, 13], 12, "master-6-8", "Place Value", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-one-1|master-6-8", "shrine-one-1-master-6-8-v3", "Eleven Plus One", "shrine-one-1", 1, "Trophy Identity Shrine", "Soccer Eleven scores 1 more block!", "What is 11 + 1?", "Count 1 step past 11: 12!", "11 + 1 = 12! Twelve!", 65, 4, 0, "combine", 11, 1, 12, 12, 1, 1, [10, 11, 12, 13], 12, "master-6-8", "Add 1 (+1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-2|explorer-2-4", "shrine-one-2-explorer-2-4-v0", "Take Away One", "shrine-one-2", 1, "Step-Back Meadow Shrine", "Two is sharing a red block with One!", "If 2 steps down by 1, who is left? 2 − 1 = ?", "Cover 1 of the 2 blocks: 1 block left!", "2 − 1 = 1! Welcome back, One!", 40, 2, 0, "take-away", 2, 1, 1, 2, 1, 1, [1, 2, 3], 1, "explorer-2-4", "Subtract 1 (−1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-2|explorer-2-4", "shrine-one-2-explorer-2-4-v1", "Four Drops One", "shrine-one-2", 1, "Step-Back Meadow Shrine", "Four lends 1 green corner block to One!", "What is 4 − 1?", "Count back 1 from 4: 3!", "4 − 1 = 3! Three! Me!", 40, 2, 0, "take-away", 4, 1, 3, 4, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Subtract 1 (−1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-2|explorer-2-4", "shrine-one-2-explorer-2-4-v2", "Five Drops One", "shrine-one-2", 1, "Step-Back Meadow Shrine", "Five waves goodbye to 1 star block!", "What is 5 − 1?", "One less than 5 is 4!", "5 − 1 = 4! Square Four!", 40, 2, 0, "take-away", 5, 1, 4, 5, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Subtract 1 (−1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-2|explorer-2-4", "shrine-one-2-explorer-2-4-v3", "Three Drops One", "shrine-one-2", 1, "Step-Back Meadow Shrine", "Three shares 1 juggling block with One!", "What is 3 − 1?", "Take 1 away from 3: 2 remain!", "3 − 1 = 2! Two!", 40, 2, 0, "take-away", 3, 1, 2, 3, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Subtract 1 (−1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-2|builder-4-6", "shrine-one-2-builder-4-6-v0", "One Less Than Seven", "shrine-one-2", 1, "Step-Back Meadow Shrine", "Rainbow Seven bumped off just 1 block!", "What is 7 − 1?", "Count backwards 1 step from 7: 7... 6!", "7 − 1 = 6! One less than Seven is Six!", 50, 3, 0, "take-away", 7, 1, 6, 7, 1, 1, [5, 6, 7, 8], 6, "builder-4-6", "Subtract 1 (−1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-2|builder-4-6", "shrine-one-2-builder-4-6-v1", "One Less Than Nine", "shrine-one-2", 1, "Step-Back Meadow Shrine", "Square Nine gives 1 block back to One!", "What is 9 − 1?", "What number comes right before 9?", "9 − 1 = 8! Octoblock!", 50, 3, 0, "take-away", 9, 1, 8, 9, 1, 1, [7, 8, 9, 10], 8, "builder-4-6", "Subtract 1 (−1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-2|builder-4-6", "shrine-one-2-builder-4-6-v2", "One Less Than Six", "shrine-one-2", 1, "Step-Back Meadow Shrine", "Dice Six hops down 1 meadow step!", "What is 6 − 1?", "6 step back 1 is 5!", "6 − 1 = 5! High five!", 50, 3, 0, "take-away", 6, 1, 5, 6, 1, 1, [4, 5, 6, 7], 5, "builder-4-6", "Subtract 1 (−1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-2|builder-4-6", "shrine-one-2-builder-4-6-v3", "One Less Than Ten", "shrine-one-2", 1, "Step-Back Meadow Shrine", "Ten removes just 1 rocket thruster!", "What is 10 − 1?", "Count down 1 from 10: 9!", "10 − 1 = 9! Nine!", 50, 3, 0, "take-away", 10, 1, 9, 10, 1, 1, [8, 9, 10, 11], 9, "builder-4-6", "Subtract 1 (−1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-2|master-6-8", "shrine-one-2-master-6-8-v0", "Step Back 1 from 15", "shrine-one-2", 1, "Step-Back Meadow Shrine", "Super-Hush-Five Fifteen drops down 1 block!", "What is 15 − 1?", "One less than 15 takes away 1 One: 10 + 4!", "15 − 1 = 14! Skateboarding Fourteen!", 65, 4, 0, "take-away", 15, 1, 14, 15, 1, 1, [13, 14, 15, 16], 14, "master-6-8", "Subtract 1 (−1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-2|master-6-8", "shrine-one-2-master-6-8-v1", "Step Back 1 from 19", "shrine-one-2", 1, "Step-Back Meadow Shrine", "Nineteen takes off 1 crazy shape block!", "What is 19 − 1?", "One less than 19 is 18!", "19 − 1 = 18! Speedy Eighteen!", 65, 4, 0, "take-away", 19, 1, 18, 19, 1, 1, [17, 18, 19, 20], 18, "master-6-8", "Subtract 1 (−1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-2|master-6-8", "shrine-one-2-master-6-8-v2", "Step Back 1 from 12", "shrine-one-2", 1, "Step-Back Meadow Shrine", "Twelve hands 1 orange block to One!", "What is 12 − 1?", "One before 12 is 11!", "12 − 1 = 11! Football Eleven!", 65, 4, 0, "take-away", 12, 1, 11, 12, 1, 1, [10, 11, 12, 13], 11, "master-6-8", "Subtract 1 (−1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-2|master-6-8", "shrine-one-2-master-6-8-v3", "Step Back 1 from 20", "shrine-one-2", 1, "Step-Back Meadow Shrine", "Twenty gives 1 golden block to One!", "What is 20 − 1?", "Count back 1 from 20: 19!", "20 − 1 = 19! Crazy-Shapes Nineteen!", 65, 4, 0, "take-away", 20, 1, 19, 20, 1, 1, [18, 19, 20, 21], 19, "master-6-8", "Subtract 1 (−1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-3|explorer-2-4", "shrine-one-3-explorer-2-4-v0", "One + One", "shrine-one-3", 1, "Many Ones Shrine", "Two friendly Ones meet in the sunflower meadow!", "What is 1 + 1?", "Count both red blocks together: 1, 2!", "1 + 1 = 2! Another friend joins Numberland!", 40, 2, 0, "combine", 1, 1, 2, 2, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Adding Ones", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-3|explorer-2-4", "shrine-one-3-explorer-2-4-v1", "Five Step Sequence", "shrine-one-3", 1, "Many Ones Shrine", "Every step adds 1 more block!", "2, 3, 4, ... What number steps next?", "Add 1 onto 4: 5!", "2, 3, 4, 5! High five!", 40, 2, 0, "sequence", 4, 1, 5, 5, 1, 1, [3, 4, 5], 5, "explorer-2-4", "Counting +1 Pattern", "patterns", [2, 3, 4, -1])
	_p(_shrine_puzzle_bank, "shrine-one-3|explorer-2-4", "shrine-one-3-explorer-2-4-v2", "One Plus Four", "shrine-one-3", 1, "Many Ones Shrine", "One joins Four in the sunny grass!", "What is 1 + 4?", "One bigger than 4 is 5!", "1 + 4 = 5! Five!", 40, 2, 0, "combine", 1, 4, 5, 5, 1, 1, [4, 5, 6], 5, "explorer-2-4", "Adding Ones", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-3|explorer-2-4", "shrine-one-3-explorer-2-4-v3", "Fill the 5-Frame by One", "shrine-one-3", 1, "Many Ones Shrine", "Four blocks sit in the 5-frame!", "4 + ? = 5? How many more Ones fill 5?", "Only 1 empty space is left!", "4 + 1 = 5! Full five-frame!", 40, 2, 0, "number-bond", 4, 1, 1, 5, 1, 1, [1, 2, 3], 1, "explorer-2-4", "Bonds to 5", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-one-3|builder-4-6", "shrine-one-3-builder-4-6-v0", "One Step at a Time", "shrine-one-3", 1, "Many Ones Shrine", "Look at the glowing 1, 2, 3 staircase!", "What number comes right after 1, 2, 3, ...?", "3 + 1 = 4!", "4! Every number grows when you add One!", 50, 3, 0, "sequence", 3, 1, 4, 4, 1, 1, [2, 3, 4, 5], 4, "builder-4-6", "Counting +1 Pattern", "patterns", [1, 2, 3, -1])
	_p(_shrine_puzzle_bank, "shrine-one-3|builder-4-6", "shrine-one-3-builder-4-6-v1", "One Plus Eight", "shrine-one-3", 1, "Many Ones Shrine", "One hops onto Octoblock Eight!", "What is 1 + 8?", "8 and 1 more makes 9!", "1 + 8 = 9! Nine!", 50, 3, 0, "combine", 1, 8, 9, 9, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "Add 1 (+1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-3|builder-4-6", "shrine-one-3-builder-4-6-v2", "One Plus Five", "shrine-one-3", 1, "Many Ones Shrine", "Five gets a +1 boost from One!", "What is 5 + 1?", "5... 6!", "5 + 1 = 6! Roll the dice!", 50, 3, 0, "combine", 5, 1, 6, 6, 1, 1, [4, 5, 6, 7], 6, "builder-4-6", "Add 1 (+1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-3|builder-4-6", "shrine-one-3-builder-4-6-v3", "Nine Plus One Bond", "shrine-one-3", 1, "Many Ones Shrine", "Nine only needs One to reach Rocket Ten!", "9 + ? = 10?", "9 plus 1 makes 10!", "9 + 1 = 10! Blast off!", 50, 3, 0, "number-bond", 9, 1, 1, 10, 1, 1, [1, 2, 3, 4], 1, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-one-3|master-6-8", "shrine-one-3-master-6-8-v0", "Made of Ten Ones", "shrine-one-3", 1, "Many Ones Shrine", "Even Big Ten is built out of single Ones stacked tall!", "Nine already has 9 Ones! How many more 1-blocks make 10? 9 + ? = 10", "9 plus just 1 more makes 10!", "9 + 1 = 10! Just One more completes Ten!", 65, 4, 0, "ten-frame", 9, 1, 1, 10, 2, 5, [1, 2, 5, 10], 1, "master-6-8", "Counting by Ones", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-one-3|master-6-8", "shrine-one-3-master-6-8-v1", "One Times Six", "shrine-one-3", 1, "Many Ones Shrine", "One row of 6 lucky dice blocks!", "What is 1 × 6?", "1 group of 6 is 6!", "1 × 6 = 6! Six!", 65, 4, 0, "array-grid", 1, 6, 6, 6, 1, 6, [1, 5, 6, 7], 6, "master-6-8", "Times One (×1)", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-one-3|master-6-8", "shrine-one-3-master-6-8-v2", "Thirteen Plus One", "shrine-one-3", 1, "Many Ones Shrine", "Thirteen adds 1 more block to climb up!", "What is 13 + 1?", "One more than 13 is 14!", "13 + 1 = 14! Skater Fourteen!", 65, 4, 0, "combine", 13, 1, 14, 14, 1, 1, [12, 13, 14, 15], 14, "master-6-8", "Add 1 (+1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-one-3|master-6-8", "shrine-one-3-master-6-8-v3", "Ten Plus Eight", "shrine-one-3", 1, "Many Ones Shrine", "Build Eighteen with 1 Ten and 8 Ones!", "10 + 8 = ?", "1 Ten and 8 Ones makes 18!", "10 + 8 = 18! Super Speedy Rectangle!", 65, 4, 0, "place-value", 10, 8, 18, 18, 1, 1, [16, 17, 18, 19], 18, "master-6-8", "Place Value", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-three-1|explorer-2-4", "shrine-three-1-explorer-2-4-v0", "Juggler's Three Balls", "shrine-three-1", 3, "Juggling Big Top Shrine", "Look! Three juggles bright yellow circus balls!", "Count the juggling blocks! How many are there?", "Tap each cube: 1, 2, 3!", "1, 2, 3! Three! Me!", 40, 2, 0, "count-blocks", 3, 0, 3, 3, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Counting 3", "counting", [])
	_p(_shrine_puzzle_bank, "shrine-three-1|explorer-2-4", "shrine-three-1-explorer-2-4-v1", "Three-Dot Circus Tile", "shrine-three-1", 3, "Juggling Big Top Shrine", "Spotlight on Three’s yellow circus die!", "How many dots are on this dice face?", "1, 2, 3 across the diagonal!", "Three dots! Ta-da!", 40, 2, 0, "dice-dots", 3, 0, 3, 3, 1, 1, [1, 2, 3], 3, "explorer-2-4", "Subitize 3", "subitizing", [])
	_p(_shrine_puzzle_bank, "shrine-three-1|explorer-2-4", "shrine-three-1-explorer-2-4-v2", "Two Plus One", "shrine-three-1", 3, "Juggling Big Top Shrine", "Two juggles 1 more yellow ball into the ring!", "What is 2 + 1?", "2 and 1 more is 3!", "2 + 1 = 3! Look at Three!", 40, 2, 0, "combine", 2, 1, 3, 3, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Making 3", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-three-1|explorer-2-4", "shrine-three-1-explorer-2-4-v3", "Three Minus One", "shrine-three-1", 3, "Juggling Big Top Shrine", "One circus ball bounced out of the ring!", "What is 3 − 1?", "3 take away 1 leaves 2!", "3 − 1 = 2! Two!", 40, 2, 0, "take-away", 3, 1, 2, 3, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Subtract from 3", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-three-1|builder-4-6", "shrine-three-1-builder-4-6-v0", "Double Three!", "shrine-three-1", 3, "Juggling Big Top Shrine", "Two circus performers of 3 join on stage!", "What is 3 + 3?", "Count 3 blocks and 3 more: 1, 2, 3... 4, 5, 6!", "3 + 3 = 6! Dice Master Six joins the show!", 55, 3, 0, "combine", 3, 3, 6, 6, 1, 1, [5, 6, 7, 9], 6, "builder-4-6", "Add with 3", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-three-1|builder-4-6", "shrine-three-1-builder-4-6-v1", "Three Plus Four", "shrine-three-1", 3, "Juggling Big Top Shrine", "Three teams up with Four for a circus pyramid!", "What is 3 + 4?", "3 + 3 = 6, plus 1 more is 7!", "3 + 4 = 7! Rainbow Seven!", 55, 3, 0, "combine", 3, 4, 7, 7, 1, 1, [6, 7, 8, 9], 7, "builder-4-6", "Add with 3", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-three-1|builder-4-6", "shrine-three-1-builder-4-6-v2", "Three Plus Five", "shrine-three-1", 3, "Juggling Big Top Shrine", "Three and Five balance on the high wire!", "What is 3 + 5?", "Start at 5 and count 3 more: 6, 7, 8!", "3 + 5 = 8! Octoblock!", 55, 3, 0, "combine", 3, 5, 8, 8, 1, 1, [7, 8, 9, 10], 8, "builder-4-6", "Add with 3", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-three-1|builder-4-6", "shrine-three-1-builder-4-6-v3", "Two Rows of Three", "shrine-three-1", 3, "Juggling Big Top Shrine", "Look at 2 neat rows of 3 circus acrobats!", "What is 2 × 3?", "3 + 3 = 6!", "2 × 3 = 6! Six acrobats!", 55, 3, 0, "array-grid", 2, 3, 6, 6, 2, 3, [5, 6, 8, 9], 6, "builder-4-6", "Threes Arrays", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-three-1|master-6-8", "shrine-three-1-master-6-8-v0", "Three Threes Array", "shrine-three-1", 3, "Juggling Big Top Shrine", "Three rows of 3 circus hoops shine under the big top!", "What is 3 × 3?", "Count by 3s three times: 3, 6, 9!", "3 × 3 = 9! A Super Square of Threes!", 70, 4, 0, "array-grid", 3, 3, 9, 9, 3, 3, [6, 8, 9, 12], 9, "master-6-8", "Threes Arrays", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-three-1|master-6-8", "shrine-three-1-master-6-8-v1", "Three Fours Array", "shrine-three-1", 3, "Juggling Big Top Shrine", "Three rows of 4 circus flags wave overhead!", "What is 3 × 4?", "Count by 3s: 3, 6, 9, 12!", "3 × 4 = 12! Super Rectangle Twelve!", 70, 4, 0, "array-grid", 3, 4, 12, 12, 3, 4, [9, 10, 12, 15], 12, "master-6-8", "Threes Arrays", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-three-1|master-6-8", "shrine-three-1-master-6-8-v2", "Three Fives Array", "shrine-three-1", 3, "Juggling Big Top Shrine", "Three rows of 5 golden juggling pins!", "What is 3 × 5?", "Count by 5s three times: 5, 10, 15!", "3 × 5 = 15! Step Squad Fifteen!", 70, 4, 0, "array-grid", 3, 5, 15, 15, 3, 5, [12, 14, 15, 18], 15, "master-6-8", "Threes Arrays", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-three-1|master-6-8", "shrine-three-1-master-6-8-v3", "Three Sixes Array", "shrine-three-1", 3, "Juggling Big Top Shrine", "Three rows of 6 purple circus drums!", "What is 3 × 6?", "6, 12, 18!", "3 × 6 = 18! Super Speedy Eighteen!", 70, 4, 0, "array-grid", 3, 6, 18, 18, 3, 6, [12, 15, 18, 20], 18, "master-6-8", "Threes Arrays", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-three-2|explorer-2-4", "shrine-three-2-explorer-2-4-v0", "1-2-3 Circus Steps", "shrine-three-2", 3, "Skip-by-3s Hoop Shrine", "Step up the yellow circus stairs!", "What number comes next: 1, 2, ... ?", "Count: One, Two... Three!", "1, 2, 3! Everybody look at Three!", 40, 2, 0, "sequence", 2, 1, 3, 3, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Pattern to 3", "patterns", [1, 2, -1])
	_p(_shrine_puzzle_bank, "shrine-three-2|explorer-2-4", "shrine-three-2-explorer-2-4-v1", "Three Beat Drum", "shrine-three-2", 3, "Skip-by-3s Hoop Shrine", "Follow the circus drumbeat: 1, 2, 3, 1, 2, ...!", "Which number beats next: 1, 2, 3, 1, 2, ... ?", "1, 2, 3 — 1, 2, 3!", "Three! Perfect circus rhythm!", 40, 2, 0, "sequence", 2, 1, 3, 3, 1, 1, [1, 2, 3], 3, "explorer-2-4", "ABC Pattern", "patterns", [1, 2, 3, 1, 2, -1])
	_p(_shrine_puzzle_bank, "shrine-three-2|explorer-2-4", "shrine-three-2-explorer-2-4-v2", "Circus Countdown 3-2-1", "shrine-three-2", 3, "Skip-by-3s Hoop Shrine", "Count backwards to start the circus parade!", "3, 2, ... What comes next?", "Count down: 3, 2, 1!", "One! Let the parade begin!", 40, 2, 0, "sequence", 2, 1, 1, 1, 1, 1, [1, 2, 3], 1, "explorer-2-4", "Countdown Pattern", "patterns", [3, 2, -1])
	_p(_shrine_puzzle_bank, "shrine-three-2|explorer-2-4", "shrine-three-2-explorer-2-4-v3", "One-Three-One-Three", "shrine-three-2", 3, "Skip-by-3s Hoop Shrine", "Hop between One and Three on the circus mat!", "1, 3, 1, ... What hops next?", "Alternating pattern: 1, 3, 1, 3!", "Three! Awesome hopping!", 40, 2, 0, "sequence", 1, 2, 3, 3, 1, 1, [1, 2, 3], 3, "explorer-2-4", "AB Pattern", "patterns", [1, 3, 1, -1])
	_p(_shrine_puzzle_bank, "shrine-three-2|builder-4-6", "shrine-three-2-builder-4-6-v0", "Skip Count by 3s", "shrine-three-2", 3, "Skip-by-3s Hoop Shrine", "Look at Three’s juggling pattern: 3, 6, 9...!", "Which number comes next when counting by 3s: 3, 6, 9, ... ?", "Add 3 to 9: 9, 10, 11, 12!", "3, 6, 9, 12! Twelve leaps onto the stage!", 55, 3, 0, "sequence", 9, 3, 12, 12, 1, 1, [10, 11, 12, 15], 12, "builder-4-6", "Skip Count by 3s", "patterns", [3, 6, 9, -1])
	_p(_shrine_puzzle_bank, "shrine-three-2|builder-4-6", "shrine-three-2-builder-4-6-v1", "Three, Six, What?", "shrine-three-2", 3, "Skip-by-3s Hoop Shrine", "Jump forward by +3 hoops!", "What comes next: 3, 6, ... ?", "Add 3 onto 6: 7, 8, 9!", "3, 6, 9! Square Nine!", 55, 3, 0, "sequence", 6, 3, 9, 9, 1, 1, [7, 8, 9, 12], 9, "builder-4-6", "Skip Count by 3s", "patterns", [3, 6, -1])
	_p(_shrine_puzzle_bank, "shrine-three-2|builder-4-6", "shrine-three-2-builder-4-6-v2", "Fill the Missing Hoop", "shrine-three-2", 3, "Skip-by-3s Hoop Shrine", "One hoop in Three’s +3 pattern went missing!", "3, ... , 9, 12? Which number fits in the middle?", "3 + 3 = 6!", "3, 6, 9, 12! All hoops lined up!", 55, 3, 0, "sequence", 12, 6, 6, 6, 1, 1, [5, 6, 7, 8], 6, "builder-4-6", "Skip Count by 3s", "patterns", [3, -1, 9, 12])
	_p(_shrine_puzzle_bank, "shrine-three-2|builder-4-6", "shrine-three-2-builder-4-6-v3", "Step Down by 3s", "shrine-three-2", 3, "Skip-by-3s Hoop Shrine", "Bounce backwards by 3 down the circus stairs!", "12, 9, 6, ... Which number lands last?", "6 − 3 = 3!", "12, 9, 6, 3! Back to Three!", 55, 3, 0, "sequence", 6, 3, 3, 3, 1, 1, [2, 3, 4, 5], 3, "builder-4-6", "Count Back by 3s", "patterns", [12, 9, 6, -1])
	_p(_shrine_puzzle_bank, "shrine-three-2|master-6-8", "shrine-three-2-master-6-8-v0", "Three-Step Rocket", "shrine-three-2", 3, "Skip-by-3s Hoop Shrine", "Higher skip counting by 3s in Circus Cove!", "What comes next: 6, 9, 12, ... ?", "Add 3 to 12: 12 + 3 = 15!", "6, 9, 12, 15! Super skip counting!", 70, 4, 0, "sequence", 12, 3, 15, 15, 1, 1, [13, 14, 15, 18], 15, "master-6-8", "Skip Count by 3s", "patterns", [6, 9, 12, -1])
	_p(_shrine_puzzle_bank, "shrine-three-2|master-6-8", "shrine-three-2-master-6-8-v1", "Eighteen Finale", "shrine-three-2", 3, "Skip-by-3s Hoop Shrine", "Reach the top of the +3 trapeze!", "9, 12, 15, ... Which speedy rectangle comes next?", "15 + 3 = 18!", "9, 12, 15, 18! Eighteen!", 70, 4, 0, "sequence", 15, 3, 18, 18, 1, 1, [16, 17, 18, 20], 18, "master-6-8", "Skip Count by 3s", "patterns", [9, 12, 15, -1])
	_p(_shrine_puzzle_bank, "shrine-three-2|master-6-8", "shrine-three-2-master-6-8-v2", "Missing Fifteen Hoop", "shrine-three-2", 3, "Skip-by-3s Hoop Shrine", "Spot the missing number in the +3 skip line!", "9, 12, ... , 18? What goes in the gap?", "Add 3 onto 12: 15!", "9, 12, 15, 18! Super Step Squad!", 70, 4, 0, "sequence", 18, 3, 15, 15, 1, 1, [14, 15, 16, 17], 15, "master-6-8", "Skip Count by 3s", "patterns", [9, 12, -1, 18])
	_p(_shrine_puzzle_bank, "shrine-three-2|master-6-8", "shrine-three-2-master-6-8-v3", "Backwards from Eighteen", "shrine-three-2", 3, "Skip-by-3s Hoop Shrine", "Hop backwards by 3s from Eighteen!", "18, 15, 12, ... What lands next?", "12 − 3 = 9!", "18, 15, 12, 9! Nine!", 70, 4, 0, "sequence", 12, 3, 9, 9, 1, 1, [6, 8, 9, 10], 9, "master-6-8", "Count Back by 3s", "patterns", [18, 15, 12, -1])
	_p(_shrine_puzzle_bank, "shrine-three-3|explorer-2-4", "shrine-three-3-explorer-2-4-v0", "Make 3 Together", "shrine-three-3", 3, "Circus Fair-Share Shrine", "One wants to grow up to be Three!", "1 + ? = 3? How many blocks does One need?", "Start at 1 and count to 3: 2, 3 -> that is 2 blocks!", "1 + 2 = 3! Yay!", 45, 2, 0, "number-bond", 1, 2, 2, 3, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Bonds to 3", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-three-3|explorer-2-4", "shrine-three-3-explorer-2-4-v1", "Five Take Away Three", "shrine-three-3", 3, "Circus Fair-Share Shrine", "Five shares 3 blocks with Juggler Three!", "What is 5 − 3?", "Count back 3 from 5: 4, 3, 2!", "5 − 3 = 2! Two left!", 45, 2, 0, "take-away", 5, 3, 2, 5, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Subtract 3 (−3)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-three-3|explorer-2-4", "shrine-three-3-explorer-2-4-v2", "Share Six in Three Rings", "shrine-three-3", 3, "Circus Fair-Share Shrine", "Put 6 yellow balls equally into 3 circus rings!", "What is 6 ÷ 3?", "2 + 2 + 2 = 6!", "6 ÷ 3 = 2! Two in every ring!", 45, 2, 0, "fair-share", 6, 3, 2, 6, 3, 2, [1, 2, 3], 2, "explorer-2-4", "Fair Share by 3", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-three-3|explorer-2-4", "shrine-three-3-explorer-2-4-v3", "Two Needs Three for Five", "shrine-three-3", 3, "Circus Fair-Share Shrine", "Two is on the 5-frame stage!", "2 + ? = 5? How many empty spots remain?", "Count the empty slots: 3!", "2 + 3 = 5! High five!", 45, 2, 0, "number-bond", 2, 3, 3, 5, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Bonds to 5", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-three-3|builder-4-6", "shrine-three-3-builder-4-6-v0", "Take Away 3", "shrine-three-3", 3, "Circus Fair-Share Shrine", "Nine drops 3 yellow juggling blocks!", "What is 9 − 3?", "Count back 3 steps from 9: 8, 7, 6!", "9 − 3 = 6! Six Dice Master!", 55, 3, 0, "take-away", 9, 3, 6, 9, 1, 1, [3, 5, 6, 7], 6, "builder-4-6", "Subtract 3 (−3)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-three-3|builder-4-6", "shrine-three-3-builder-4-6-v1", "Three Bond to Ten", "shrine-three-3", 3, "Circus Fair-Share Shrine", "Three stands in the 10-frame tent!", "3 + ? = 10? How many more blocks fill 10?", "Count on from 3 to 10: 7!", "3 + 7 = 10! Rainbow Three!", 55, 3, 0, "number-bond", 3, 7, 7, 10, 1, 1, [6, 7, 8, 9], 7, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-three-3|builder-4-6", "shrine-three-3-builder-4-6-v2", "Ten Minus Three", "shrine-three-3", 3, "Circus Fair-Share Shrine", "Ten lets Three borrow 3 juggling pins!", "What is 10 − 3?", "3 + 7 = 10, so 10 − 3 = 7!", "10 − 3 = 7! Seven!", 55, 3, 0, "take-away", 10, 3, 7, 10, 1, 1, [6, 7, 8, 9], 7, "builder-4-6", "Subtract 3 (−3)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-three-3|builder-4-6", "shrine-three-3-builder-4-6-v3", "Six Minus Three", "shrine-three-3", 3, "Circus Fair-Share Shrine", "Six splits in half!", "What is 6 − 3?", "3 + 3 = 6!", "6 − 3 = 3! Three!", 55, 3, 0, "take-away", 6, 3, 3, 6, 1, 1, [2, 3, 4, 5], 3, "builder-4-6", "Subtract 3 (−3)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-three-3|master-6-8", "shrine-three-3-master-6-8-v0", "Share 9 Among 3 Rings", "shrine-three-3", 3, "Circus Fair-Share Shrine", "Three Circus Rings each get the exact same number of blocks!", "Share 9 blocks equally into 3 rings! 9 ÷ 3 = ?", "3 + 3 + 3 = 9! Put 3 blocks in each ring.", "9 ÷ 3 = 3! Fair circus sharing!", 70, 4, 0, "fair-share", 9, 3, 3, 9, 3, 3, [2, 3, 4, 6], 3, "master-6-8", "Divide by 3", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-three-3|master-6-8", "shrine-three-3-master-6-8-v1", "Share 12 Among 3 Rings", "shrine-three-3", 3, "Circus Fair-Share Shrine", "Deal 12 golden stars equally into 3 circus hoops!", "What is 12 ÷ 3?", "3 × 4 = 12!", "12 ÷ 3 = 4! Four stars per hoop!", 70, 4, 0, "fair-share", 12, 3, 4, 12, 3, 4, [3, 4, 5, 6], 4, "master-6-8", "Divide by 3", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-three-3|master-6-8", "shrine-three-3-master-6-8-v2", "Share 15 Among 3 Rings", "shrine-three-3", 3, "Circus Fair-Share Shrine", "Split 15 star pins equally across 3 jugglers!", "What is 15 ÷ 3?", "Count by 3s to 15: 3, 6, 9, 12, 15 — 5 each!", "15 ÷ 3 = 5! Five pins each!", 70, 4, 0, "fair-share", 15, 3, 5, 15, 3, 5, [3, 4, 5, 6], 5, "master-6-8", "Divide by 3", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-three-3|master-6-8", "shrine-three-3-master-6-8-v3", "Share 18 Among 3 Rings", "shrine-three-3", 3, "Circus Fair-Share Shrine", "Three jugglers share 18 sparkling cubes equally!", "What is 18 ÷ 3?", "3 × 6 = 18!", "18 ÷ 3 = 6! Six cubes for every juggler!", 70, 4, 0, "fair-share", 18, 3, 6, 18, 3, 6, [4, 5, 6, 9], 6, "master-6-8", "Divide by 3", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-four-1|explorer-2-4", "shrine-four-1-explorer-2-4-v0", "Square Four Tower", "shrine-four-1", 4, "Corner Square Shrine", "Four loves square shapes with 4 sturdy blocks!", "Count Four’s green square blocks! How many in a 2 × 2 square?", "Count all 4 green corners: 1, 2, 3, 4!", "2 × 2 = 4! Four on the floor!", 45, 2, 0, "count-blocks", 4, 0, 4, 4, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Square Four", "counting", [])
	_p(_shrine_puzzle_bank, "shrine-four-1|explorer-2-4", "shrine-four-1-explorer-2-4-v1", "Four-Corner Tile", "shrine-four-1", 4, "Corner Square Shrine", "Spot the 4 corner dots on the fortress tile!", "How many dots sit on this dice face?", "Two on top and two on bottom: 1, 2, 3, 4!", "Four dots! Square-tastic!", 45, 2, 0, "dice-dots", 4, 0, 4, 4, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Subitize 4", "subitizing", [])
	_p(_shrine_puzzle_bank, "shrine-four-1|explorer-2-4", "shrine-four-1-explorer-2-4-v2", "Three Plus One Square", "shrine-four-1", 4, "Corner Square Shrine", "Three adds 1 green corner block to become a square!", "What is 3 + 1?", "One more than 3 is 4!", "3 + 1 = 4! Square Four!", 45, 2, 0, "combine", 3, 1, 4, 4, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Make 4", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-four-1|explorer-2-4", "shrine-four-1-explorer-2-4-v3", "One Needs Three for Four", "shrine-four-1", 4, "Corner Square Shrine", "One wants to grow into Square Four!", "1 + ? = 4? How many more blocks make 4?", "Count on from 1 to 4: 2, 3, 4!", "1 + 3 = 4! Solid square!", 45, 2, 0, "number-bond", 1, 3, 3, 4, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Bonds to 4", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-four-1|builder-4-6", "shrine-four-1-builder-4-6-v0", "Four Plus Six Bond", "shrine-four-1", 4, "Corner Square Shrine", "Four stands inside the 10-frame fort!", "4 + ? = 10? How many more blocks fill the 10-frame?", "Tap the empty spots after 4 to count to 10!", "4 + 6 = 10! Square Fortress powered up!", 55, 3, 0, "ten-frame", 4, 6, 6, 10, 2, 5, [4, 5, 6, 7], 6, "builder-4-6", "Bonds to 10 with 4", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-four-1|builder-4-6", "shrine-four-1-builder-4-6-v1", "Four Bond to Ten", "shrine-four-1", 4, "Corner Square Shrine", "Complete the Fortress Number Bond to 10!", "4 + ? = 10?", "Count up from 4: 5, 6, 7, 8, 9, 10 — that is 6!", "4 + 6 = 10! Fortress gates open!", 55, 3, 0, "number-bond", 4, 6, 6, 10, 1, 1, [4, 5, 6, 8], 6, "builder-4-6", "Bonds to 10 with 4", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-four-1|builder-4-6", "shrine-four-1-builder-4-6-v2", "Square Three-by-Three", "shrine-four-1", 4, "Corner Square Shrine", "Check out the next bigger square: 3 rows of 3!", "What is 3 × 3?", "3, 6, 9!", "3 × 3 = 9! Square Nine!", 55, 3, 0, "array-grid", 3, 3, 9, 9, 3, 3, [6, 8, 9, 12], 9, "builder-4-6", "Square Numbers", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-four-1|builder-4-6", "shrine-four-1-builder-4-6-v3", "Four Plus Three", "shrine-four-1", 4, "Corner Square Shrine", "Four builds a rainbow bridge with Three!", "What is 4 + 3?", "4... 5, 6, 7!", "4 + 3 = 7! Lucky Seven!", 55, 3, 0, "combine", 4, 3, 7, 7, 1, 1, [6, 7, 8, 9], 7, "builder-4-6", "Add with 4", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-four-1|master-6-8", "shrine-four-1-master-6-8-v0", "Super Square 4×4", "shrine-four-1", 4, "Corner Square Shrine", "Four builds a giant 4-by-4 courtyard of squares!", "What is 4 × 4?", "Count by 4s four times: 4, 8, 12, 16!", "4 × 4 = 16! Sixteen is a Super Square Party!", 70, 4, 0, "array-grid", 4, 4, 16, 16, 4, 4, [8, 12, 16, 20], 16, "master-6-8", "Square Numbers", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-four-1|master-6-8", "shrine-four-1-master-6-8-v1", "Four Rows of Five", "shrine-four-1", 4, "Corner Square Shrine", "Four fortress towers each hold 5 banners!", "What is 4 × 5?", "Count by 5s four times: 5, 10, 15, 20!", "4 × 5 = 20! Twenty!", 70, 4, 0, "array-grid", 4, 5, 20, 20, 4, 5, [12, 16, 20, 24], 20, "master-6-8", "Fours Arrays", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-four-1|master-6-8", "shrine-four-1-master-6-8-v2", "Four Rows of Three", "shrine-four-1", 4, "Corner Square Shrine", "Four rows of 3 emerald battlements!", "What is 4 × 3?", "4, 8, 12!", "4 × 3 = 12! Super Rectangle Twelve!", 70, 4, 0, "array-grid", 4, 3, 12, 12, 4, 3, [8, 10, 12, 16], 12, "master-6-8", "Fours Arrays", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-four-1|master-6-8", "shrine-four-1-master-6-8-v3", "Missing Side of Square 16", "shrine-four-1", 4, "Corner Square Shrine", "A 16-block square has 4 equal rows!", "16 = 4 × ? How many columns wide is each row?", "4 times what number makes 16?", "16 = 4 × 4! Every side is 4!", 70, 4, 0, "array-grid", 4, 4, 4, 16, 4, 4, [2, 3, 4, 8], 4, "master-6-8", "Square Factors", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-four-2|explorer-2-4", "shrine-four-2-explorer-2-4-v0", "Double Two Makes Four", "shrine-four-2", 4, "Double Four Bastion", "Two green teams of 2 march into Square Fortress!", "What is 2 + 2?", "2 blocks plus 2 more makes 4!", "2 + 2 = 4! A neat 2×2 square!", 45, 2, 0, "combine", 2, 2, 4, 4, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Doubles to 4", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-four-2|explorer-2-4", "shrine-four-2-explorer-2-4-v1", "Two-by-Two Mini Square", "shrine-four-2", 4, "Double Four Bastion", "Look at 2 rows of 2 green floor bricks!", "How many bricks in 2 rows of 2? 2 × 2 = ?", "2 + 2 = 4!", "2 × 2 = 4! Square Four!", 45, 2, 0, "array-grid", 2, 2, 4, 4, 2, 2, [2, 4, 6], 4, "explorer-2-4", "2×2 Square", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-four-2|explorer-2-4", "shrine-four-2-explorer-2-4-v2", "Four Plus Two", "shrine-four-2", 4, "Double Four Bastion", "Four stands tall and Two hops up beside him!", "What is 4 + 2?", "Start at 4 and count 2 more: 5, 6!", "4 + 2 = 6! Six!", 45, 2, 0, "combine", 4, 2, 6, 6, 1, 1, [5, 6, 7], 6, "explorer-2-4", "Add 2 (+2)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-four-2|explorer-2-4", "shrine-four-2-explorer-2-4-v3", "Four Plus One", "shrine-four-2", 4, "Double Four Bastion", "Four welcomes One to the bastion!", "What is 4 + 1?", "4 and 1 more is 5!", "4 + 1 = 5! High five!", 45, 2, 0, "combine", 4, 1, 5, 5, 1, 1, [4, 5, 6], 5, "explorer-2-4", "Add 1 (+1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-four-2|builder-4-6", "shrine-four-2-builder-4-6-v0", "Double Four = Octoblock!", "shrine-four-2", 4, "Double Four Bastion", "Two Numberblock Fours combine into a super hero!", "What is 4 + 4?", "4 plus 4 more is 8!", "4 + 4 = 8! Octoblock to the rescue!", 55, 3, 0, "combine", 4, 4, 8, 8, 1, 1, [6, 7, 8, 9], 8, "builder-4-6", "Double Four", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-four-2|builder-4-6", "shrine-four-2-builder-4-6-v1", "Two Fours Array", "shrine-four-2", 4, "Double Four Bastion", "Two rows of 4 green shields guard the gate!", "What is 2 × 4?", "4 + 4 = 8!", "2 × 4 = 8! Octoblock shield!", 55, 3, 0, "array-grid", 2, 4, 8, 8, 2, 4, [6, 8, 10, 12], 8, "builder-4-6", "Double Four", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-four-2|builder-4-6", "shrine-four-2-builder-4-6-v2", "Twelve Minus Four", "shrine-four-2", 4, "Double Four Bastion", "Twelve removes 4 blocks to leave Octoblock!", "What is 12 − 4?", "8 + 4 = 12, so 12 − 4 = 8!", "12 − 4 = 8! Eight!", 55, 3, 0, "take-away", 12, 4, 8, 12, 1, 1, [6, 7, 8, 9], 8, "builder-4-6", "Subtract 4 (−4)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-four-2|builder-4-6", "shrine-four-2-builder-4-6-v3", "Four Plus Six", "shrine-four-2", 4, "Double Four Bastion", "Four teams up with Dice Six!", "What is 4 + 6?", "Count on 4 from 6: 7, 8, 9, 10!", "4 + 6 = 10! Ten!", 55, 3, 0, "combine", 4, 6, 10, 10, 1, 1, [8, 9, 10, 12], 10, "builder-4-6", "Make 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-four-2|master-6-8", "shrine-four-2-master-6-8-v0", "Take Away 4 from 16", "shrine-four-2", 4, "Double Four Bastion", "Sixteen opens a square gate by removing 4 blocks!", "What is 16 − 4?", "Take away 4 from 16: 15, 14, 13, 12!", "16 − 4 = 12! Twelve is 3 × 4!", 70, 4, 0, "take-away", 16, 4, 12, 16, 1, 1, [10, 11, 12, 14], 12, "master-6-8", "Subtract 4 (−4)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-four-2|master-6-8", "shrine-four-2-master-6-8-v1", "Double Eight Square Party", "shrine-four-2", 4, "Double Four Bastion", "Two Octoblock Eights join forces!", "What is 8 + 8?", "Double 8 is 16!", "8 + 8 = 16! Big Square Sixteen!", 70, 4, 0, "combine", 8, 8, 16, 16, 1, 1, [12, 14, 16, 18], 16, "master-6-8", "Double Eight", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-four-2|master-6-8", "shrine-four-2-master-6-8-v2", "Twenty Minus Four", "shrine-four-2", 4, "Double Four Bastion", "Twenty drops 4 blocks to turn into Big Square Sixteen!", "What is 20 − 4?", "16 + 4 = 20!", "20 − 4 = 16! Sixteen!", 70, 4, 0, "take-away", 20, 4, 16, 20, 1, 1, [14, 15, 16, 18], 16, "master-6-8", "Subtract 4 (−4)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-four-2|master-6-8", "shrine-four-2-master-6-8-v3", "Fourteen Minus Four", "shrine-four-2", 4, "Double Four Bastion", "Fourteen clears away 4 Ones!", "What is 14 − 4?", "10 + 4 − 4 leaves 10!", "14 − 4 = 10! Rocket Ten!", 70, 4, 0, "take-away", 14, 4, 10, 14, 1, 1, [8, 10, 11, 12], 10, "master-6-8", "Place Value Subtract", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-four-3|explorer-2-4", "shrine-four-3-explorer-2-4-v0", "Fill to Four!", "shrine-four-3", 4, "Four-Turret Share Shrine", "Help build Four on the fortress wall!", "2 + ? = 4? Tap empty spots to complete 4!", "Start at 2 and add 2 more to reach 4!", "2 + 2 = 4! Square perfection!", 45, 2, 0, "number-bond", 2, 2, 2, 4, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Bonds to 4", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-four-3|explorer-2-4", "shrine-four-3-explorer-2-4-v1", "Share Four in Two Turrets", "shrine-four-3", 4, "Four-Turret Share Shrine", "Split 4 green blocks equally between 2 turrets!", "What is 4 ÷ 2?", "2 in each turret makes 4!", "4 ÷ 2 = 2! Two in each turret!", 45, 2, 0, "fair-share", 4, 2, 2, 4, 2, 2, [1, 2, 3], 2, "explorer-2-4", "Halving 4", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-four-3|explorer-2-4", "shrine-four-3-explorer-2-4-v2", "Four Minus Three", "shrine-four-3", 4, "Four-Turret Share Shrine", "Four shares 3 blocks with Three!", "What is 4 − 3?", "Take 3 away from 4: 1 block left!", "4 − 3 = 1! One!", 45, 2, 0, "take-away", 4, 3, 1, 4, 1, 1, [1, 2, 3], 1, "explorer-2-4", "Subtract from 4", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-four-3|explorer-2-4", "shrine-four-3-explorer-2-4-v3", "Four Minus Two", "shrine-four-3", 4, "Four-Turret Share Shrine", "Four lifts 2 blocks off the square wall!", "What is 4 − 2?", "4 take away 2 leaves 2!", "4 − 2 = 2! Two!", 45, 2, 0, "take-away", 4, 2, 2, 4, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Subtract from 4", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-four-3|builder-4-6", "shrine-four-3-builder-4-6-v0", "Four Left Behind", "shrine-four-3", 4, "Four-Turret Share Shrine", "Eight blocks split in half cleanly!", "What is 8 − 4?", "Half of 8 is 4!", "8 − 4 = 4! Just Four left!", 55, 3, 0, "take-away", 8, 4, 4, 8, 1, 1, [2, 3, 4, 6], 4, "builder-4-6", "Subtract 4 (−4)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-four-3|builder-4-6", "shrine-four-3-builder-4-6-v1", "Share Eight Into Four Turrets", "shrine-four-3", 4, "Four-Turret Share Shrine", "Split 8 green blocks equally into 4 castle turrets!", "What is 8 ÷ 4?", "2 + 2 + 2 + 2 = 8!", "8 ÷ 4 = 2! Two in every turret!", 55, 3, 0, "fair-share", 8, 4, 2, 8, 4, 2, [1, 2, 3, 4], 2, "builder-4-6", "Divide by 4", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-four-3|builder-4-6", "shrine-four-3-builder-4-6-v2", "Halving Eight", "shrine-four-3", 4, "Four-Turret Share Shrine", "Two castle guards split 8 blocks fairly!", "What is 8 ÷ 2?", "4 + 4 = 8!", "8 ÷ 2 = 4! Four each!", 55, 3, 0, "fair-share", 8, 2, 4, 8, 2, 4, [2, 3, 4, 6], 4, "builder-4-6", "Halving 8", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-four-3|builder-4-6", "shrine-four-3-builder-4-6-v3", "Ten Minus Four", "shrine-four-3", 4, "Four-Turret Share Shrine", "Ten leaves 4 blocks at the turret gate!", "What is 10 − 4?", "Count back 4 from 10: 9, 8, 7, 6!", "10 − 4 = 6! Six!", 55, 3, 0, "take-away", 10, 4, 6, 10, 1, 1, [4, 5, 6, 7], 6, "builder-4-6", "Subtract 4 (−4)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-four-3|master-6-8", "shrine-four-3-master-6-8-v0", "Share 12 Into 4 Turrets", "shrine-four-3", 4, "Four-Turret Share Shrine", "Four’s Castle has 4 corner turrets! Split 12 blocks fairly!", "What is 12 ÷ 4?", "Deal 12 blocks equally across 4 turrets: 3 in each!", "12 ÷ 4 = 3! Every turret gets 3!", 70, 4, 0, "fair-share", 12, 4, 3, 12, 4, 3, [2, 3, 4, 6], 3, "master-6-8", "Divide by 4", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-four-3|master-6-8", "shrine-four-3-master-6-8-v1", "Share 16 Into 4 Turrets", "shrine-four-3", 4, "Four-Turret Share Shrine", "Divide 16 square blocks across 4 turrets!", "What is 16 ÷ 4?", "4 × 4 = 16!", "16 ÷ 4 = 4! Four in every turret!", 70, 4, 0, "fair-share", 16, 4, 4, 16, 4, 4, [3, 4, 5, 8], 4, "master-6-8", "Divide by 4", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-four-3|master-6-8", "shrine-four-3-master-6-8-v2", "Share 20 Into 4 Turrets", "shrine-four-3", 4, "Four-Turret Share Shrine", "All 20 blocks split equally into 4 fortress towers!", "What is 20 ÷ 4?", "4 × 5 = 20!", "20 ÷ 4 = 5! Five in every tower!", 70, 4, 0, "fair-share", 20, 4, 5, 20, 4, 5, [4, 5, 6, 10], 5, "master-6-8", "Divide by 4", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-four-3|master-6-8", "shrine-four-3-master-6-8-v3", "Halving Sixteen", "shrine-four-3", 4, "Four-Turret Share Shrine", "Split Big Square 16 evenly into 2 twin courtyards!", "What is 16 ÷ 2?", "8 + 8 = 16!", "16 ÷ 2 = 8! Eight in each courtyard!", 70, 4, 0, "fair-share", 16, 2, 8, 16, 2, 8, [4, 6, 8, 10], 8, "master-6-8", "Halving 16", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-five-1|explorer-2-4", "shrine-five-1-explorer-2-4-v0", "Five Star Fingers", "shrine-five-1", 5, "Five-Star Stage Shrine", "Five waves her sky-blue 5-point hand! High five!", "How many glowing star blocks make Number Five?", "Count them: 1, 2, 3, 4, 5!", "1, 2, 3, 4, 5! High five!", 45, 2, 0, "count-blocks", 5, 0, 5, 5, 1, 1, [3, 4, 5], 5, "explorer-2-4", "Counting to 5", "counting", [])
	_p(_shrine_puzzle_bank, "shrine-five-1|explorer-2-4", "shrine-five-1-explorer-2-4-v1", "Full Five-Frame", "shrine-five-1", 5, "Five-Star Stage Shrine", "Look at the glowing blue 5-frame on stage!", "Count all the blocks filling the 5-frame!", "Every spot is full: 1, 2, 3, 4, 5!", "Five! Full 5-frame rockstar!", 45, 2, 0, "count-blocks", 5, 0, 5, 5, 1, 1, [3, 4, 5], 5, "explorer-2-4", "5-Frame Counting", "counting", [])
	_p(_shrine_puzzle_bank, "shrine-five-1|explorer-2-4", "shrine-five-1-explorer-2-4-v2", "Five-Dot Stage Die", "shrine-five-1", 5, "Five-Star Stage Shrine", "Spot the 5 star dots on this stage dice face!", "How many dots shine on the die?", "Four corners and one in the center!", "Five dots! High five!", 45, 2, 0, "dice-dots", 5, 0, 5, 5, 1, 1, [4, 5, 6], 5, "explorer-2-4", "Subitize 5", "subitizing", [])
	_p(_shrine_puzzle_bank, "shrine-five-1|explorer-2-4", "shrine-five-1-explorer-2-4-v3", "Two Plus Three", "shrine-five-1", 5, "Five-Star Stage Shrine", "Two and Three snap together for a high five!", "What is 2 + 3?", "Count 2 and 3 more: 3, 4, 5!", "2 + 3 = 5! Five!", 45, 2, 0, "combine", 2, 3, 5, 5, 1, 1, [4, 5, 6], 5, "explorer-2-4", "Making 5", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-five-1|builder-4-6", "shrine-five-1-builder-4-6-v0", "Complete High Five!", "shrine-five-1", 5, "Five-Star Stage Shrine", "We have 3 star blocks on stage, heading to 5!", "3 + ? = 5? How many more blocks make 5?", "Start at 3 and count up: 4, 5 — that is 2 more!", "3 + 2 = 5! Rock star high five!", 55, 3, 0, "number-bond", 3, 2, 2, 5, 1, 1, [1, 2, 3, 4], 2, "builder-4-6", "Bonds to 5", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-five-1|builder-4-6", "shrine-five-1-builder-4-6-v1", "One Needs Four for Five", "shrine-five-1", 5, "Five-Star Stage Shrine", "One steps into the 5-frame spotlight!", "1 + ? = 5? How many empty spots remain?", "Count the empty slots after 1: 4!", "1 + 4 = 5! High five!", 55, 3, 0, "number-bond", 1, 4, 4, 5, 1, 1, [2, 3, 4, 5], 4, "builder-4-6", "Bonds to 5", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-five-1|builder-4-6", "shrine-five-1-builder-4-6-v2", "Five Bond to Ten", "shrine-five-1", 5, "Five-Star Stage Shrine", "Half of the 10-frame is glowing sky-blue!", "5 + ? = 10? How many more fill the 10-frame?", "5 + 5 = 10!", "5 + 5 = 10! Double High Five!", 55, 3, 0, "ten-frame", 5, 5, 5, 10, 2, 5, [3, 4, 5, 6], 5, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-five-1|builder-4-6", "shrine-five-1-builder-4-6-v3", "Two Rows of Five", "shrine-five-1", 5, "Five-Star Stage Shrine", "Two rows of 5 stage speakers thunder!", "What is 2 × 5?", "5 + 5 = 10!", "2 × 5 = 10! Ten!", 55, 3, 0, "array-grid", 2, 5, 10, 10, 2, 5, [7, 8, 10, 15], 10, "builder-4-6", "Fives Arrays", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-five-1|master-6-8", "shrine-five-1-master-6-8-v0", "Three Fives Band", "shrine-five-1", 5, "Five-Star Stage Shrine", "Three rows of 5 guitar blocks rock the atoll!", "What is 3 × 5?", "Count by 5s three times: 5, 10, 15!", "3 × 5 = 15! Super-Hush-Five Quartet!", 70, 4, 0, "array-grid", 3, 5, 15, 15, 3, 5, [10, 12, 15, 20], 15, "master-6-8", "Fives Multiplication", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-five-1|master-6-8", "shrine-five-1-master-6-8-v1", "Four Fives Concert", "shrine-five-1", 5, "Five-Star Stage Shrine", "Four rows of 5 blue stage spotlights!", "What is 4 × 5?", "Count by 5s four times: 5, 10, 15, 20!", "4 × 5 = 20! Big Band Twenty!", 70, 4, 0, "array-grid", 4, 5, 20, 20, 4, 5, [15, 18, 20, 25], 20, "master-6-8", "Fives Multiplication", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-five-1|master-6-8", "shrine-five-1-master-6-8-v2", "Missing Fives Column", "shrine-five-1", 5, "Five-Star Stage Shrine", "Fifteen spotlights shine in 3 equal rows!", "15 = 3 × ? How many columns are in each row?", "Count by 3s to 15: 3, 6, 9, 12, 15 — 5 columns!", "15 = 3 × 5! Five in each row!", 70, 4, 0, "array-grid", 3, 5, 5, 15, 3, 5, [3, 4, 5, 6], 5, "master-6-8", "Factor Pairs", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-five-1|master-6-8", "shrine-five-1-master-6-8-v3", "Ten Plus Five", "shrine-five-1", 5, "Five-Star Stage Shrine", "Combine 1 Ten and 5 star Ones!", "What is 10 + 5?", "10 and 5 makes Fifteen!", "10 + 5 = 15! Super Step Squad!", 70, 4, 0, "place-value", 10, 5, 15, 15, 1, 1, [12, 14, 15, 16], 15, "master-6-8", "Place Value", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-five-2|explorer-2-4", "shrine-five-2-explorer-2-4-v0", "Four and One Make Five", "shrine-five-2", 5, "High-Five Rock Shrine", "Four steps onto the stage and One hops up beside him!", "What is 4 + 1?", "4 and 1 more makes 5!", "4 + 1 = 5! Five shines bright!", 45, 2, 0, "combine", 4, 1, 5, 5, 1, 1, [4, 5, 6], 5, "explorer-2-4", "Adding to 5", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-five-2|explorer-2-4", "shrine-five-2-explorer-2-4-v1", "Three and Two Make Five", "shrine-five-2", 5, "High-Five Rock Shrine", "Three and Two duet on the stage!", "What is 3 + 2?", "Start at 3 and count 2 more: 4, 5!", "3 + 2 = 5! Rock star high five!", 45, 2, 0, "combine", 3, 2, 5, 5, 1, 1, [4, 5, 6], 5, "explorer-2-4", "Adding to 5", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-five-2|explorer-2-4", "shrine-five-2-explorer-2-4-v2", "Step Up to Five", "shrine-five-2", 5, "High-Five Rock Shrine", "Follow the blue stage steps!", "2, 3, 4, ... Which star steps up next?", "After 4 comes 5!", "2, 3, 4, 5! Five!", 45, 2, 0, "sequence", 4, 1, 5, 5, 1, 1, [3, 4, 5], 5, "explorer-2-4", "Counting Sequence", "patterns", [2, 3, 4, -1])
	_p(_shrine_puzzle_bank, "shrine-five-2|explorer-2-4", "shrine-five-2-explorer-2-4-v3", "Five Plus One", "shrine-five-2", 5, "High-Five Rock Shrine", "Five adds 1 extra encore block!", "What is 5 + 1?", "One bigger than 5 is 6!", "5 + 1 = 6! Six!", 45, 2, 0, "combine", 5, 1, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Add 1 (+1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-five-2|builder-4-6", "shrine-five-2-builder-4-6-v0", "Five Plus Five!", "shrine-five-2", 5, "High-Five Rock Shrine", "Two Fives give each other a gigantic double high-five!", "What is 5 + 5?", "Two hands of 5 fingers make 10!", "5 + 5 = 10! Double High Five = Ten!", 55, 3, 0, "combine", 5, 5, 10, 10, 1, 1, [8, 9, 10, 12], 10, "builder-4-6", "5 + 5 = 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-five-2|builder-4-6", "shrine-five-2-builder-4-6-v1", "Five, Ten, What Next?", "shrine-five-2", 5, "High-Five Rock Shrine", "Clap by 5s with my bass drum!", "5, 10, ... What number hits next?", "10 + 5 = 15!", "5, 10, 15! Step Squad Fifteen!", 55, 3, 0, "sequence", 10, 5, 15, 15, 1, 1, [11, 12, 15, 20], 15, "builder-4-6", "Skip Count by 5s", "patterns", [5, 10, -1])
	_p(_shrine_puzzle_bank, "shrine-five-2|builder-4-6", "shrine-five-2-builder-4-6-v2", "Five Plus Four", "shrine-five-2", 5, "High-Five Rock Shrine", "Five teams up with Four for a square beat!", "What is 5 + 4?", "One less than 5 + 5 = 10!", "5 + 4 = 9! Square Nine!", 55, 3, 0, "combine", 5, 4, 9, 9, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "Add with 5", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-five-2|builder-4-6", "shrine-five-2-builder-4-6-v3", "Five Plus Two", "shrine-five-2", 5, "High-Five Rock Shrine", "Five invites Two for a rainbow solo!", "What is 5 + 2?", "5... 6, 7!", "5 + 2 = 7! Lucky Seven!", 55, 3, 0, "combine", 5, 2, 7, 7, 1, 1, [6, 7, 8, 9], 7, "builder-4-6", "Add with 5", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-five-2|master-6-8", "shrine-five-2-master-6-8-v0", "Count by Fives to 20", "shrine-five-2", 5, "High-Five Rock Shrine", "Follow the glowing star stepping stones: 5, 10, 15...!", "What comes next when counting by 5s: 5, 10, 15, ... ?", "15 + 5 = 20!", "5, 10, 15, 20! Big Tango Twenty!", 70, 4, 0, "sequence", 15, 5, 20, 20, 1, 1, [16, 18, 20, 25], 20, "master-6-8", "Skip Count by 5s", "patterns", [5, 10, 15, -1])
	_p(_shrine_puzzle_bank, "shrine-five-2|master-6-8", "shrine-five-2-master-6-8-v1", "Count Back by Fives", "shrine-five-2", 5, "High-Five Rock Shrine", "Step down the starlights backwards by 5s!", "20, 15, 10, ... Which number shines last?", "10 − 5 = 5!", "20, 15, 10, 5! Back to Five!", 70, 4, 0, "sequence", 10, 5, 5, 5, 1, 1, [1, 5, 6, 8], 5, "master-6-8", "Count Back by 5s", "patterns", [20, 15, 10, -1])
	_p(_shrine_puzzle_bank, "shrine-five-2|master-6-8", "shrine-five-2-master-6-8-v2", "Missing Ten in Fives", "shrine-five-2", 5, "High-Five Rock Shrine", "One stone in the +5 rhythm went dark!", "5, ... , 15, 20? Which number lights the gap?", "5 + 5 = 10!", "5, 10, 15, 20! Full stage lit!", 70, 4, 0, "sequence", 20, 10, 10, 10, 1, 1, [8, 10, 12, 14], 10, "master-6-8", "Skip Count by 5s", "patterns", [5, -1, 15, 20])
	_p(_shrine_puzzle_bank, "shrine-five-2|master-6-8", "shrine-five-2-master-6-8-v3", "Missing Fifteen in Fives", "shrine-five-2", 5, "High-Five Rock Shrine", "Complete the finale +5 rhythm!", "5, 10, ... , 20? What goes in the gap?", "10 + 5 = 15!", "5, 10, 15, 20! Encore!", 70, 4, 0, "sequence", 20, 5, 15, 15, 1, 1, [12, 14, 15, 18], 15, "master-6-8", "Skip Count by 5s", "patterns", [5, 10, -1, 20])
	_p(_shrine_puzzle_bank, "shrine-five-3|explorer-2-4", "shrine-five-3-explorer-2-4-v0", "Take Away One from Five", "shrine-five-3", 5, "Star Pick Share Shrine", "One guitar star hops down off Five’s stage!", "What is 5 − 1?", "Start at 5 and step down 1!", "5 − 1 = 4!", 45, 2, 0, "take-away", 5, 1, 4, 5, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Subtract from 5", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-five-3|explorer-2-4", "shrine-five-3-explorer-2-4-v1", "Five Minus Two", "shrine-five-3", 5, "Star Pick Share Shrine", "Five shares 2 star blocks with Two!", "What is 5 − 2?", "Count back 2 from 5: 4, 3!", "5 − 2 = 3! Three!", 45, 2, 0, "take-away", 5, 2, 3, 5, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Subtract from 5", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-five-3|explorer-2-4", "shrine-five-3-explorer-2-4-v2", "Five Minus Three", "shrine-five-3", 5, "Star Pick Share Shrine", "Three takes 3 stars off Five’s guitar!", "What is 5 − 3?", "2 + 3 = 5, so 5 − 3 = 2!", "5 − 3 = 2! Two!", 45, 2, 0, "take-away", 5, 3, 2, 5, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Subtract from 5", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-five-3|explorer-2-4", "shrine-five-3-explorer-2-4-v3", "Five Minus Four", "shrine-five-3", 5, "Star Pick Share Shrine", "Four takes 4 blue blocks, leaving just...", "What is 5 − 4?", "4 + 1 = 5!", "5 − 4 = 1! Only One left!", 45, 2, 0, "take-away", 5, 4, 1, 5, 1, 1, [1, 2, 3], 1, "explorer-2-4", "Subtract from 5", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-five-3|builder-4-6", "shrine-five-3-builder-4-6-v0", "Minus Five Star", "shrine-five-3", 5, "Star Pick Share Shrine", "Ten splits into two equal hands of 5!", "What is 10 − 5?", "If 5 + 5 = 10, then 10 − 5 leaves 5!", "10 − 5 = 5! High five!", 55, 3, 0, "take-away", 10, 5, 5, 10, 1, 1, [4, 5, 6, 7], 5, "builder-4-6", "Subtract 5 (−5)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-five-3|builder-4-6", "shrine-five-3-builder-4-6-v1", "Nine Minus Five", "shrine-five-3", 5, "Star Pick Share Shrine", "Nine sends 5 blocks to rock with Five!", "What is 9 − 5?", "5 + 4 = 9!", "9 − 5 = 4! Square Four!", 55, 3, 0, "take-away", 9, 5, 4, 9, 1, 1, [3, 4, 5, 6], 4, "builder-4-6", "Subtract 5 (−5)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-five-3|builder-4-6", "shrine-five-3-builder-4-6-v2", "Eight Minus Five", "shrine-five-3", 5, "Star Pick Share Shrine", "Octoblock Eight drops 5 blocks on stage!", "What is 8 − 5?", "5 + 3 = 8!", "8 − 5 = 3! Three!", 55, 3, 0, "take-away", 8, 5, 3, 8, 1, 1, [2, 3, 4, 5], 3, "builder-4-6", "Subtract 5 (−5)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-five-3|builder-4-6", "shrine-five-3-builder-4-6-v3", "Share Ten Into Five", "shrine-five-3", 5, "Star Pick Share Shrine", "Share 10 glowing picks equally among 5 bandmates!", "What is 10 ÷ 5?", "2 in every basket makes 10!", "10 ÷ 5 = 2! Two picks each!", 55, 3, 0, "fair-share", 10, 5, 2, 10, 5, 2, [1, 2, 3, 5], 2, "builder-4-6", "Divide by 5", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-five-3|master-6-8", "shrine-five-3-master-6-8-v0", "Share 15 Among 5 Fans", "shrine-five-3", 5, "Star Pick Share Shrine", "Fifteen shares 15 glowing star picks fairly with 5 fans!", "What is 15 ÷ 5?", "Count by 5s to 15 (5, 10, 15) — 3 for each fan!", "15 ÷ 5 = 3! Every fan gets 3!", 70, 4, 0, "fair-share", 15, 5, 3, 15, 5, 3, [2, 3, 4, 5], 3, "master-6-8", "Divide by 5", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-five-3|master-6-8", "shrine-five-3-master-6-8-v1", "Share 20 Among 5 Fans", "shrine-five-3", 5, "Star Pick Share Shrine", "Twenty shares 20 golden stars evenly with 5 fans!", "What is 20 ÷ 5?", "5 × 4 = 20!", "20 ÷ 5 = 4! Four stars each!", 70, 4, 0, "fair-share", 20, 5, 4, 20, 5, 4, [3, 4, 5, 6], 4, "master-6-8", "Divide by 5", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-five-3|master-6-8", "shrine-five-3-master-6-8-v2", "Fifteen Minus Five", "shrine-five-3", 5, "Star Pick Share Shrine", "Fifteen drops 5 blocks to leave a clean Ten!", "What is 15 − 5?", "Take away the 5 Ones from 10 + 5!", "15 − 5 = 10! Ten!", 70, 4, 0, "take-away", 15, 5, 10, 15, 1, 1, [5, 9, 10, 11], 10, "master-6-8", "Subtract 5 (−5)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-five-3|master-6-8", "shrine-five-3-master-6-8-v3", "Twenty Minus Five", "shrine-five-3", 5, "Star Pick Share Shrine", "Twenty takes off 5 rockstar blocks!", "What is 20 − 5?", "Count back 5 from 20: 15!", "20 − 5 = 15! Super Step Squad Fifteen!", 70, 4, 0, "take-away", 20, 5, 15, 20, 1, 1, [10, 14, 15, 16], 15, "master-6-8", "Subtract 5 (−5)", "add-sub", [])

func _init_shrine_puzzles_b() -> void:
	_p(_shrine_puzzle_bank, "shrine-six-1|explorer-2-4", "shrine-six-1-explorer-2-4-v0", "Lucky Six Dice", "shrine-six-1", 6, "Lucky Six Monument", "Six loves rolling big indigo dice in Six’s Dice Kingdom!", "Count the dots on this giant die! How many?", "Two columns of 3 dots: 1, 2, 3, 4, 5, 6!", "Six! Roll the dice, twice as nice!", 45, 2, 0, "dice-dots", 6, 0, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Subitize 6", "subitizing", [])
	_p(_shrine_puzzle_bank, "shrine-six-1|explorer-2-4", "shrine-six-1-explorer-2-4-v1", "Four-Dot Indigo Roll", "shrine-six-1", 6, "Lucky Six Monument", "Give the royal die a spin!", "How many dots rolled up on this dice face?", "Count the 4 corners!", "Four dots! Nice roll!", 45, 2, 0, "dice-dots", 4, 0, 4, 4, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Subitize 4", "subitizing", [])
	_p(_shrine_puzzle_bank, "shrine-six-1|explorer-2-4", "shrine-six-1-explorer-2-4-v2", "Five Plus One Roll", "shrine-six-1", 6, "Lucky Six Monument", "Five adds 1 purple dice cube to become Six!", "What is 5 + 1?", "5 and 1 more makes 6!", "5 + 1 = 6! Roll the dice!", 45, 2, 0, "combine", 5, 1, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Making 6", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-six-1|explorer-2-4", "shrine-six-1-explorer-2-4-v3", "Count Six Dice Cubes", "shrine-six-1", 6, "Lucky Six Monument", "Count all the purple blocks in Six’s tower!", "How many blocks make Number Six?", "Two columns of 3: 1, 2, 3, 4, 5, 6!", "Six blocks! Lucky Six!", 45, 2, 0, "count-blocks", 6, 0, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Counting to 6", "counting", [])
	_p(_shrine_puzzle_bank, "shrine-six-1|builder-4-6", "shrine-six-1-builder-4-6-v0", "Two Sixes Rolled!", "shrine-six-1", 6, "Lucky Six Monument", "Wow — double sixes rolled across Dice Plaza!", "What is 6 + 6?", "Count both 6 dice: 6... 7, 8, 9, 10, 11, 12!", "6 + 6 = 12! Twelve is twice Six!", 55, 3, 0, "combine", 6, 6, 12, 12, 1, 1, [10, 11, 12, 14], 12, "builder-4-6", "Double Six", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-six-1|builder-4-6", "shrine-six-1-builder-4-6-v1", "Six Plus Four Roll", "shrine-six-1", 6, "Lucky Six Monument", "Roll a 6 and a 4 together!", "What is 6 + 4?", "Count on 4 from 6: 7, 8, 9, 10!", "6 + 4 = 10! Ten!", 55, 3, 0, "combine", 6, 4, 10, 10, 1, 1, [8, 9, 10, 11], 10, "builder-4-6", "Add with 6", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-six-1|builder-4-6", "shrine-six-1-builder-4-6-v2", "Six Plus Three Roll", "shrine-six-1", 6, "Lucky Six Monument", "I rolled a 6 and a 3!", "What is 6 + 3?", "Start at 6 and count 3 more: 7, 8, 9!", "6 + 3 = 9! Square Nine!", 55, 3, 0, "combine", 6, 3, 9, 9, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "Add with 6", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-six-1|builder-4-6", "shrine-six-1-builder-4-6-v3", "Two-by-Three Dice Block", "shrine-six-1", 6, "Lucky Six Monument", "Arrange Six in 2 neat rows of 3!", "What is 2 × 3?", "3 + 3 = 6!", "2 × 3 = 6! Six!", 55, 3, 0, "array-grid", 2, 3, 6, 6, 2, 3, [4, 5, 6, 9], 6, "builder-4-6", "Six Arrays", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-six-1|master-6-8", "shrine-six-1-master-6-8-v0", "Six Times Three Array", "shrine-six-1", 6, "Lucky Six Monument", "Six lines up 3 rows of 6 lucky dice blocks!", "What is 3 × 6?", "Count by 6s: 6, 12, 18!", "3 × 6 = 18! Super Speedy Eighteen!", 70, 4, 0, "array-grid", 3, 6, 18, 18, 3, 6, [12, 15, 18, 20], 18, "master-6-8", "Sixes Arrays", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-six-1|master-6-8", "shrine-six-1-master-6-8-v1", "Two Sixes Array", "shrine-six-1", 6, "Lucky Six Monument", "Two rows of 6 indigo dice blocks!", "What is 2 × 6?", "Double 6 is 12!", "2 × 6 = 12! Twelve!", 70, 4, 0, "array-grid", 2, 6, 12, 12, 2, 6, [8, 10, 12, 16], 12, "master-6-8", "Sixes Arrays", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-six-1|master-6-8", "shrine-six-1-master-6-8-v2", "Missing Sixes Column", "shrine-six-1", 6, "Lucky Six Monument", "Eighteen blocks sit in 3 equal dice trays!", "18 = 3 × ? How many columns are in each row?", "3 × 6 = 18!", "18 = 3 × 6! Lucky Six in every row!", 70, 4, 0, "array-grid", 3, 6, 6, 18, 3, 6, [3, 4, 6, 9], 6, "master-6-8", "Sixes Factors", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-six-1|master-6-8", "shrine-six-1-master-6-8-v3", "Six, Twelve, Eighteen", "shrine-six-1", 6, "Lucky Six Monument", "Skip-count by 6s across the game board!", "6, 12, ... Which speedy rectangle lands next?", "12 + 6 = 18!", "6, 12, 18! Super Speedy!", 70, 4, 0, "sequence", 12, 6, 18, 18, 1, 1, [15, 16, 18, 20], 18, "master-6-8", "Skip Count by 6s", "patterns", [6, 12, -1])
	_p(_shrine_puzzle_bank, "shrine-six-2|explorer-2-4", "shrine-six-2-explorer-2-4-v0", "Two Threes Make Six", "shrine-six-2", 6, "Dice Pairs Shrine", "Pair two dice showing 3 dots each!", "What is 3 + 3?", "3 dots plus 3 dots = 6!", "3 + 3 = 6! Even number Six!", 45, 2, 0, "combine", 3, 3, 6, 6, 1, 1, [5, 6, 7], 6, "explorer-2-4", "Two Threes = 6", "subitizing", [])
	_p(_shrine_puzzle_bank, "shrine-six-2|explorer-2-4", "shrine-six-2-explorer-2-4-v1", "Four Plus Two Dice", "shrine-six-2", 6, "Dice Pairs Shrine", "Roll a 4 and a 2 together!", "What is 4 + 2?", "4, 5, 6!", "4 + 2 = 6! Six!", 45, 2, 0, "combine", 4, 2, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "4 + 2 = 6", "subitizing", [])
	_p(_shrine_puzzle_bank, "shrine-six-2|explorer-2-4", "shrine-six-2-explorer-2-4-v2", "Three Needs Three for Six", "shrine-six-2", 6, "Dice Pairs Shrine", "Three wants to double up to Six!", "3 + ? = 6?", "3 + 3 = 6!", "3 + 3 = 6! Dice Master!", 45, 2, 0, "number-bond", 3, 3, 3, 6, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Bonds to 6", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-six-2|explorer-2-4", "shrine-six-2-explorer-2-4-v3", "Five Plus One Dice", "shrine-six-2", 6, "Dice Pairs Shrine", "Pair a 5 die and a 1 die!", "What is 5 + 1?", "5 and 1 more makes 6!", "5 + 1 = 6! Six!", 45, 2, 0, "combine", 5, 1, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "5 + 1 = 6", "subitizing", [])
	_p(_shrine_puzzle_bank, "shrine-six-2|builder-4-6", "shrine-six-2-builder-4-6-v0", "Bonds to Six", "shrine-six-2", 6, "Dice Pairs Shrine", "We rolled a 4, and we want to reach 6!", "4 + ? = 6?", "Count on from 4: 5, 6 -> 2 more!", "4 + 2 = 6! Lucky roll!", 55, 3, 0, "number-bond", 4, 2, 2, 6, 1, 1, [1, 2, 3, 4], 2, "builder-4-6", "Bonds to 6", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-six-2|builder-4-6", "shrine-six-2-builder-4-6-v1", "One Needs Five for Six", "shrine-six-2", 6, "Dice Pairs Shrine", "One wants to roll all the way to Six!", "1 + ? = 6?", "Count on from 1 to 6: 5 more!", "1 + 5 = 6! High roll!", 55, 3, 0, "number-bond", 1, 5, 5, 6, 1, 1, [3, 4, 5, 6], 5, "builder-4-6", "Bonds to 6", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-six-2|builder-4-6", "shrine-six-2-builder-4-6-v2", "Six Plus Five Roll", "shrine-six-2", 6, "Dice Pairs Shrine", "Roll a 6 and a 5 across the board!", "What is 6 + 5?", "5 + 5 = 10, plus 1 more makes 11!", "6 + 5 = 11! Football Eleven!", 55, 3, 0, "combine", 6, 5, 11, 11, 1, 1, [9, 10, 11, 12], 11, "builder-4-6", "Dice Addition", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-six-2|builder-4-6", "shrine-six-2-builder-4-6-v3", "Six Plus Two", "shrine-six-2", 6, "Dice Pairs Shrine", "Roll a 6 and a 2 together!", "What is 6 + 2?", "6... 7, 8!", "6 + 2 = 8! Octoblock!", 55, 3, 0, "combine", 6, 2, 8, 8, 1, 1, [7, 8, 9, 10], 8, "builder-4-6", "Add with 6", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-six-2|master-6-8", "shrine-six-2-master-6-8-v0", "Six Plus Four Bond", "shrine-six-2", 6, "Dice Pairs Shrine", "Six hops onto the 10-frame board!", "6 + ? = 10?", "Fill the remaining empty slots after 6: 4 slots!", "6 + 4 = 10! Perfect 10-frame roll!", 70, 4, 0, "ten-frame", 6, 4, 4, 10, 2, 5, [3, 4, 5, 6], 4, "master-6-8", "Bonds to 10 with 6", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-six-2|master-6-8", "shrine-six-2-master-6-8-v1", "Ten Plus Six Square", "shrine-six-2", 6, "Dice Pairs Shrine", "Combine 1 Ten and 6 indigo Ones!", "What is 10 + 6?", "10 and 6 makes Sixteen!", "10 + 6 = 16! Big Square Sixteen!", 70, 4, 0, "place-value", 10, 6, 16, 16, 1, 1, [14, 15, 16, 17], 16, "master-6-8", "Place Value 10+6", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-six-2|master-6-8", "shrine-six-2-master-6-8-v2", "Six Plus Eight", "shrine-six-2", 6, "Dice Pairs Shrine", "Six teams up with Octoblock Eight!", "What is 6 + 8?", "6 + 4 = 10, plus 4 more = 14!", "6 + 8 = 14! Extreme Fourteen!", 70, 4, 0, "combine", 6, 8, 14, 14, 1, 1, [12, 13, 14, 15], 14, "master-6-8", "Addition to 20", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-six-2|master-6-8", "shrine-six-2-master-6-8-v3", "Sixteen Minus Six", "shrine-six-2", 6, "Dice Pairs Shrine", "Sixteen drops 6 indigo Ones!", "What is 16 − 6?", "10 + 6 − 6 = 10!", "16 − 6 = 10! Clean Ten!", 70, 4, 0, "take-away", 16, 6, 10, 16, 1, 1, [6, 9, 10, 12], 10, "master-6-8", "Place Value Subtract", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-six-3|explorer-2-4", "shrine-six-3-explorer-2-4-v0", "Six Minus Two", "shrine-six-3", 6, "Six-Face Share Shrine", "Six rolls away 2 orange blocks!", "What is 6 − 2?", "Count down 2 steps from 6: 5, 4!", "6 − 2 = 4!", 45, 2, 0, "take-away", 6, 2, 4, 6, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Subtract from 6", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-six-3|explorer-2-4", "shrine-six-3-explorer-2-4-v1", "Six Minus Three", "shrine-six-3", 6, "Six-Face Share Shrine", "Six shares 3 blocks with Juggler Three!", "What is 6 − 3?", "Half of 6 is 3!", "6 − 3 = 3! Three!", 45, 2, 0, "take-away", 6, 3, 3, 6, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Subtract from 6", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-six-3|explorer-2-4", "shrine-six-3-explorer-2-4-v2", "Six Minus Four", "shrine-six-3", 6, "Six-Face Share Shrine", "Four takes 4 green blocks off Six!", "What is 6 − 4?", "4 + 2 = 6!", "6 − 4 = 2! Two!", 45, 2, 0, "take-away", 6, 4, 2, 6, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Subtract from 6", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-six-3|explorer-2-4", "shrine-six-3-explorer-2-4-v3", "Share Six in Two Dice Cups", "shrine-six-3", 6, "Six-Face Share Shrine", "Split 6 gems equally into 2 dice cups!", "What is 6 ÷ 2?", "3 + 3 = 6!", "6 ÷ 2 = 3! Three in each cup!", 45, 2, 0, "fair-share", 6, 2, 3, 6, 2, 3, [2, 3, 4], 3, "explorer-2-4", "Halving 6", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-six-3|builder-4-6", "shrine-six-3-builder-4-6-v0", "Take Away Six", "shrine-six-3", 6, "Six-Face Share Shrine", "Eleven steps back by 6 blocks!", "What is 11 − 6?", "6 + 5 = 11, so 11 − 6 = 5!", "11 − 6 = 5! Five shines through!", 55, 3, 0, "take-away", 11, 6, 5, 11, 1, 1, [4, 5, 6, 7], 5, "builder-4-6", "Subtract 6 (−6)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-six-3|builder-4-6", "shrine-six-3-builder-4-6-v1", "Nine Minus Six", "shrine-six-3", 6, "Six-Face Share Shrine", "Nine rolls away 6 indigo blocks!", "What is 9 − 6?", "6 + 3 = 9!", "9 − 6 = 3! Three!", 55, 3, 0, "take-away", 9, 6, 3, 9, 1, 1, [2, 3, 4, 5], 3, "builder-4-6", "Subtract 6 (−6)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-six-3|builder-4-6", "shrine-six-3-builder-4-6-v2", "Ten Minus Six", "shrine-six-3", 6, "Six-Face Share Shrine", "Ten removes 6 dice cubes!", "What is 10 − 6?", "6 + 4 = 10!", "10 − 6 = 4! Square Four!", 55, 3, 0, "take-away", 10, 6, 4, 10, 1, 1, [3, 4, 5, 6], 4, "builder-4-6", "Subtract 6 (−6)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-six-3|builder-4-6", "shrine-six-3-builder-4-6-v3", "Eight Minus Six", "shrine-six-3", 6, "Six-Face Share Shrine", "Octoblock Eight lends 6 cubes to Six!", "What is 8 − 6?", "6 + 2 = 8!", "8 − 6 = 2! Two left!", 55, 3, 0, "take-away", 8, 6, 2, 8, 1, 1, [1, 2, 3, 4], 2, "builder-4-6", "Subtract 6 (−6)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-six-3|master-6-8", "shrine-six-3-master-6-8-v0", "Share 12 Into 6 Dice", "shrine-six-3", 6, "Six-Face Share Shrine", "Put an equal number of gems on all 6 dice faces!", "What is 12 ÷ 6?", "Split 12 evenly into 6 equal spots: 2 each!", "12 ÷ 6 = 2! Two on every die!", 70, 4, 0, "fair-share", 12, 6, 2, 12, 6, 2, [2, 3, 4, 6], 2, "master-6-8", "Divide by 6", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-six-3|master-6-8", "shrine-six-3-master-6-8-v1", "Share 18 Into 6 Dice", "shrine-six-3", 6, "Six-Face Share Shrine", "Eighteen gems share equally across 6 dice cups!", "What is 18 ÷ 6?", "6 × 3 = 18!", "18 ÷ 6 = 3! Three in each cup!", 70, 4, 0, "fair-share", 18, 6, 3, 18, 6, 3, [2, 3, 4, 6], 3, "master-6-8", "Divide by 6", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-six-3|master-6-8", "shrine-six-3-master-6-8-v2", "Eighteen Minus Six", "shrine-six-3", 6, "Six-Face Share Shrine", "Eighteen steps down by 6 dice cubes!", "What is 18 − 6?", "18 − 6 = 12!", "18 − 6 = 12! Super Rectangle Twelve!", 70, 4, 0, "take-away", 18, 6, 12, 18, 1, 1, [10, 11, 12, 14], 12, "master-6-8", "Subtract 6 (−6)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-six-3|master-6-8", "shrine-six-3-master-6-8-v3", "Twelve Minus Six", "shrine-six-3", 6, "Six-Face Share Shrine", "Twelve halves itself cleanly!", "What is 12 − 6?", "6 + 6 = 12!", "12 − 6 = 6! Lucky Six!", 70, 4, 0, "take-away", 12, 6, 6, 12, 1, 1, [4, 5, 6, 8], 6, "master-6-8", "Subtract 6 (−6)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-1|explorer-2-4", "shrine-seven-1-explorer-2-4-v0", "Rainbow Seven Colors", "shrine-seven-1", 7, "Rainbow Arch Shrine", "Count all the bright rainbow blocks from Red to Violet!", "How many blocks make Lucky Seven?", "Count every rainbow block: 1, 2, 3, 4, 5, 6, 7!", "7 rainbow colors make Lucky Seven!", 45, 2, 0, "count-blocks", 7, 0, 7, 7, 1, 1, [5, 6, 7], 7, "explorer-2-4", "Counting to 7", "counting", [])
	_p(_shrine_puzzle_bank, "shrine-seven-1|explorer-2-4", "shrine-seven-1-explorer-2-4-v1", "Rainbow Six Plus One", "shrine-seven-1", 7, "Rainbow Arch Shrine", "Six rainbow stripes add 1 violet crown!", "What is 6 + 1?", "One more than 6 is 7!", "6 + 1 = 7! Lucky Seven!", 45, 2, 0, "combine", 6, 1, 7, 7, 1, 1, [5, 6, 7], 7, "explorer-2-4", "Make 7", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-1|explorer-2-4", "shrine-seven-1-explorer-2-4-v2", "Rainbow Step Up", "shrine-seven-1", 7, "Rainbow Arch Shrine", "Climb the glowing rainbow colors!", "3, 4, 5, ... Which bright color steps next?", "After 5 comes 6!", "3, 4, 5, 6! Indigo Six!", 45, 2, 0, "sequence", 5, 1, 6, 6, 1, 1, [5, 6, 7], 6, "explorer-2-4", "Counting Sequence", "patterns", [3, 4, 5, -1])
	_p(_shrine_puzzle_bank, "shrine-seven-1|explorer-2-4", "shrine-seven-1-explorer-2-4-v3", "Five Rainbow Stars", "shrine-seven-1", 7, "Rainbow Arch Shrine", "Count the first 5 colors in the rainbow 5-frame!", "How many rainbow blocks fill this 5-frame?", "1, 2, 3, 4, 5!", "Five rainbow colors!", 45, 2, 0, "count-blocks", 5, 0, 5, 5, 1, 1, [4, 5, 6], 5, "explorer-2-4", "5-Frame Counting", "counting", [])
	_p(_shrine_puzzle_bank, "shrine-seven-1|builder-4-6", "shrine-seven-1-builder-4-6-v0", "Build Rainbow Seven", "shrine-seven-1", 7, "Rainbow Arch Shrine", "Five blue blocks welcome Two orange blocks!", "What is 5 + 2?", "5... 6, 7!", "5 + 2 = 7! Lucky Rainbow Seven!", 55, 3, 0, "combine", 5, 2, 7, 7, 1, 1, [6, 7, 8, 9], 7, "builder-4-6", "5 + 2 = 7", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-1|builder-4-6", "shrine-seven-1-builder-4-6-v1", "Four Plus Three Rainbow", "shrine-seven-1", 7, "Rainbow Arch Shrine", "Four green and Three yellow shine together!", "What is 4 + 3?", "4, 5, 6, 7!", "4 + 3 = 7! Rainbow Seven!", 55, 3, 0, "combine", 4, 3, 7, 7, 1, 1, [6, 7, 8, 9], 7, "builder-4-6", "4 + 3 = 7", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-1|builder-4-6", "shrine-seven-1-builder-4-6-v2", "Seven Plus Two", "shrine-seven-1", 7, "Rainbow Arch Shrine", "Lucky Seven rides on Two’s tandem bike!", "What is 7 + 2?", "7... 8, 9!", "7 + 2 = 9! Square Nine!", 55, 3, 0, "combine", 7, 2, 9, 9, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "Add with 7", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-1|builder-4-6", "shrine-seven-1-builder-4-6-v3", "Bond to Seven", "shrine-seven-1", 7, "Rainbow Arch Shrine", "Three yellow stars want to grow into Rainbow Seven!", "3 + ? = 7? How many more blocks make 7?", "Count on from 3 to 7: 4, 5, 6, 7 — 4 more!", "3 + 4 = 7! Rainbow bond!", 55, 3, 0, "number-bond", 3, 4, 4, 7, 1, 1, [3, 4, 5, 6], 4, "builder-4-6", "Bonds to 7", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-seven-1|master-6-8", "shrine-seven-1-master-6-8-v0", "Double Seven Rainbow", "shrine-seven-1", 7, "Rainbow Arch Shrine", "Two Lucky Sevens form a double rainbow!", "What is 7 + 7?", "Double 7 is 10 + 4 = 14!", "7 + 7 = 14! Extreme Double Rainbow Fourteen!", 70, 4, 0, "combine", 7, 7, 14, 14, 1, 1, [12, 13, 14, 15], 14, "master-6-8", "Double Seven", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-1|master-6-8", "shrine-seven-1-master-6-8-v1", "Two-by-Seven Array", "shrine-seven-1", 7, "Rainbow Arch Shrine", "Two rows of 7 rainbow crystals glow!", "What is 2 × 7?", "7 + 7 = 14!", "2 × 7 = 14! Fourteen!", 70, 4, 0, "array-grid", 2, 7, 14, 14, 2, 7, [12, 14, 16, 18], 14, "master-6-8", "Sevens Arrays", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-seven-1|master-6-8", "shrine-seven-1-master-6-8-v2", "Ten Plus Seven Painter", "shrine-seven-1", 7, "Rainbow Arch Shrine", "Combine 1 Ten and 7 rainbow Ones!", "What is 10 + 7?", "1 Ten and 7 Ones makes Seventeen!", "10 + 7 = 17! Artist Seventeen!", 70, 4, 0, "place-value", 10, 7, 17, 17, 1, 1, [14, 16, 17, 18], 17, "master-6-8", "Place Value 10+7", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-seven-1|master-6-8", "shrine-seven-1-master-6-8-v3", "Share Fourteen by Two", "shrine-seven-1", 7, "Rainbow Arch Shrine", "Share 14 rainbow gems evenly between 2 rainbow arches!", "What is 14 ÷ 2?", "7 + 7 = 14!", "14 ÷ 2 = 7! Seven in each arch!", 70, 4, 0, "fair-share", 14, 2, 7, 14, 2, 7, [5, 6, 7, 8], 7, "master-6-8", "Halving 14", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-seven-2|explorer-2-4", "shrine-seven-2-explorer-2-4-v0", "Six Plus One Rainbow", "shrine-seven-2", 7, "Prism Bond Shrine", "Six adds one violet crown block to reach Seven!", "What is 6 + 1?", "6 and 1 more is 7!", "6 + 1 = 7!", 45, 2, 0, "combine", 6, 1, 7, 7, 1, 1, [6, 7, 8], 7, "explorer-2-4", "Make 7", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-2|explorer-2-4", "shrine-seven-2-explorer-2-4-v1", "Four, Five, Six, ...", "shrine-seven-2", 7, "Prism Bond Shrine", "Follow the rainbow colors up the arch!", "4, 5, 6, ... Which number shines at the top?", "After 6 comes 7!", "4, 5, 6, 7! Lucky Seven!", 45, 2, 0, "sequence", 6, 1, 7, 7, 1, 1, [5, 6, 7], 7, "explorer-2-4", "Counting Sequence", "patterns", [4, 5, 6, -1])
	_p(_shrine_puzzle_bank, "shrine-seven-2|explorer-2-4", "shrine-seven-2-explorer-2-4-v2", "Five Plus One Rainbow", "shrine-seven-2", 7, "Prism Bond Shrine", "Five sky blocks welcome 1 indigo crystal!", "What is 5 + 1?", "5 and 1 more is 6!", "5 + 1 = 6! Six!", 45, 2, 0, "combine", 5, 1, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Add 1 (+1)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-2|explorer-2-4", "shrine-seven-2-explorer-2-4-v3", "Two Needs Three for Five", "shrine-seven-2", 7, "Prism Bond Shrine", "Two blocks shine in the rainbow 5-frame!", "2 + ? = 5? How many empty spots remain?", "Count the empty slots: 3!", "2 + 3 = 5! Five!", 45, 2, 0, "number-bond", 2, 3, 3, 5, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Bonds to 5", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-seven-2|builder-4-6", "shrine-seven-2-builder-4-6-v0", "Seven Bond to Ten", "shrine-seven-2", 7, "Prism Bond Shrine", "Fill the rainbow 10-frame starting with 7 colors!", "7 + ? = 10?", "Tap the 3 empty squares after 7 to fill 10!", "7 + 3 = 10! Rainbow Bond Champion!", 55, 3, 0, "ten-frame", 7, 3, 3, 10, 2, 5, [2, 3, 4, 5], 3, "builder-4-6", "7 + 3 = 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-seven-2|builder-4-6", "shrine-seven-2-builder-4-6-v1", "Three Needs Seven for Ten", "shrine-seven-2", 7, "Prism Bond Shrine", "Start with Three and fill the rainbow 10-frame!", "3 + ? = 10? How many empty spots remain?", "3 + 7 = 10!", "3 + 7 = 10! Lucky Seven fills it up!", 55, 3, 0, "ten-frame", 3, 7, 7, 10, 2, 5, [5, 6, 7, 8], 7, "builder-4-6", "3 + 7 = 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-seven-2|builder-4-6", "shrine-seven-2-builder-4-6-v2", "Seven Number Bond to Ten", "shrine-seven-2", 7, "Prism Bond Shrine", "Complete the crystal prism bond to 10!", "7 + ? = 10?", "Count up from 7 to 10: 8, 9, 10 — 3!", "7 + 3 = 10! Prism glowing!", 55, 3, 0, "number-bond", 7, 3, 3, 10, 1, 1, [2, 3, 4, 5], 3, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-seven-2|builder-4-6", "shrine-seven-2-builder-4-6-v3", "Six Plus Three", "shrine-seven-2", 7, "Prism Bond Shrine", "Six teams up with Three under the prism!", "What is 6 + 3?", "6, 7, 8, 9!", "6 + 3 = 9! Nine!", 55, 3, 0, "combine", 6, 3, 9, 9, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "Addition within 10", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-2|master-6-8", "shrine-seven-2-master-6-8-v0", "Seven Plus Eight Bridge", "shrine-seven-2", 7, "Prism Bond Shrine", "Lucky Seven teams up with Octoblock Eight!", "What is 7 + 8?", "7 + 7 = 14, plus 1 more makes 15!", "7 + 8 = 15! Super-Hush-Five Fifteen!", 70, 4, 0, "combine", 7, 8, 15, 15, 1, 1, [13, 14, 15, 16], 15, "master-6-8", "Near-Doubles with 7", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-2|master-6-8", "shrine-seven-2-master-6-8-v1", "Seven Plus Six Bridge", "shrine-seven-2", 7, "Prism Bond Shrine", "Lucky Seven meets Dice Six!", "What is 7 + 6?", "6 + 6 = 12, plus 1 more makes 13!", "7 + 6 = 13! Thirteen!", 70, 4, 0, "combine", 7, 6, 13, 13, 1, 1, [12, 13, 14, 15], 13, "master-6-8", "Near-Doubles with 7", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-2|master-6-8", "shrine-seven-2-master-6-8-v2", "Seven Plus Five", "shrine-seven-2", 7, "Prism Bond Shrine", "Rainbow Seven invites High-Five Five!", "What is 7 + 5?", "7 + 3 = 10, plus 2 more makes 12!", "7 + 5 = 12! Twelve!", 70, 4, 0, "combine", 7, 5, 12, 12, 1, 1, [11, 12, 13, 14], 12, "master-6-8", "Make-10 Bridge", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-2|master-6-8", "shrine-seven-2-master-6-8-v3", "Seven Plus Nine", "shrine-seven-2", 7, "Prism Bond Shrine", "Seven teams up with Square Nine!", "What is 7 + 9?", "9 + 1 = 10, plus 6 left makes 16!", "7 + 9 = 16! Big Square Sixteen!", 70, 4, 0, "combine", 7, 9, 16, 16, 1, 1, [14, 15, 16, 17], 16, "master-6-8", "Make-10 Bridge", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-3|explorer-2-4", "shrine-seven-3-explorer-2-4-v0", "Six Under Seven", "shrine-seven-3", 7, "Rainbow Horizon Shrine", "Seven gently removes 1 rainbow crystal!", "What is 7 − 1?", "Step back 1 from 7: 6!", "7 − 1 = 6!", 45, 2, 0, "take-away", 7, 1, 6, 7, 1, 1, [5, 6, 7], 6, "explorer-2-4", "Subtract from 7", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-3|explorer-2-4", "shrine-seven-3-explorer-2-4-v1", "Seven Minus Two", "shrine-seven-3", 7, "Rainbow Horizon Shrine", "Two orange blocks float down from Seven!", "What is 7 − 2?", "Count back 2 from 7: 6, 5!", "7 − 2 = 5! Five!", 45, 2, 0, "take-away", 7, 2, 5, 7, 1, 1, [4, 5, 6], 5, "explorer-2-4", "Subtract from 7", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-3|explorer-2-4", "shrine-seven-3-explorer-2-4-v2", "Seven Minus Three", "shrine-seven-3", 7, "Rainbow Horizon Shrine", "Three yellow stripes wave goodbye to Seven!", "What is 7 − 3?", "3 + 4 = 7, so 7 − 3 = 4!", "7 − 3 = 4! Square Four!", 45, 2, 0, "take-away", 7, 3, 4, 7, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Subtract from 7", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-3|explorer-2-4", "shrine-seven-3-explorer-2-4-v3", "Seven Minus Five", "shrine-seven-3", 7, "Rainbow Horizon Shrine", "Seven sets aside the 5 bottom rainbow blocks!", "What is 7 − 5?", "5 + 2 = 7!", "7 − 5 = 2! Two!", 45, 2, 0, "take-away", 7, 5, 2, 7, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Subtract from 7", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-3|builder-4-6", "shrine-seven-3-builder-4-6-v0", "Ten Take Away Seven", "shrine-seven-3", 7, "Rainbow Horizon Shrine", "Ten lets Lucky Seven lead the rainbow parade!", "What is 10 − 7?", "7 + 3 = 10, so 10 − 7 leaves 3!", "10 − 7 = 3! Three pops out!", 55, 3, 0, "take-away", 10, 7, 3, 10, 1, 1, [2, 3, 4, 5], 3, "builder-4-6", "Subtract 7 (−7)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-3|builder-4-6", "shrine-seven-3-builder-4-6-v1", "Nine Take Away Seven", "shrine-seven-3", 7, "Rainbow Horizon Shrine", "Nine gives 7 blocks to Lucky Seven!", "What is 9 − 7?", "7 + 2 = 9!", "9 − 7 = 2! Two left!", 55, 3, 0, "take-away", 9, 7, 2, 9, 1, 1, [1, 2, 3, 4], 2, "builder-4-6", "Subtract 7 (−7)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-3|builder-4-6", "shrine-seven-3-builder-4-6-v2", "Eight Take Away Seven", "shrine-seven-3", 7, "Rainbow Horizon Shrine", "Octoblock Eight lends 7 blocks to Seven!", "What is 8 − 7?", "7 and 1 make 8!", "8 − 7 = 1! Only One left!", 55, 3, 0, "take-away", 8, 7, 1, 8, 1, 1, [1, 2, 3, 4], 1, "builder-4-6", "Subtract 7 (−7)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-3|builder-4-6", "shrine-seven-3-builder-4-6-v3", "Ten Take Away Three", "shrine-seven-3", 7, "Rainbow Horizon Shrine", "Ten removes 3 blocks to reveal Lucky Seven!", "What is 10 − 3?", "7 + 3 = 10!", "10 − 3 = 7! Lucky Seven!", 55, 3, 0, "take-away", 10, 3, 7, 10, 1, 1, [5, 6, 7, 8], 7, "builder-4-6", "Subtract 3 (−3)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-3|master-6-8", "shrine-seven-3-master-6-8-v0", "Seventeen Minus Seven", "shrine-seven-3", 7, "Rainbow Horizon Shrine", "Artistic Seventeen paints with a Ten and a Seven!", "What is 17 − 7?", "Take away the 7 Ones from 10 + 7 -> just 10 left!", "17 − 7 = 10! Clean Place-Value Ten!", 70, 4, 0, "take-away", 17, 7, 10, 17, 1, 1, [7, 10, 11, 14], 10, "master-6-8", "Subtract 7 from Teen", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-seven-3|master-6-8", "shrine-seven-3-master-6-8-v1", "Fourteen Minus Seven", "shrine-seven-3", 7, "Rainbow Horizon Shrine", "Extreme Fourteen splits in half!", "What is 14 − 7?", "7 + 7 = 14!", "14 − 7 = 7! Half of 14 is Seven!", 70, 4, 0, "take-away", 14, 7, 7, 14, 1, 1, [6, 7, 8, 9], 7, "master-6-8", "Halving 14", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-seven-3|master-6-8", "shrine-seven-3-master-6-8-v2", "Seventeen Minus Ten", "shrine-seven-3", 7, "Rainbow Horizon Shrine", "Seventeen takes off the full Ten-block!", "What is 17 − 10?", "10 + 7 − 10 leaves 7 Ones!", "17 − 10 = 7! Lucky Seven!", 70, 4, 0, "take-away", 17, 10, 7, 17, 1, 1, [6, 7, 8, 10], 7, "master-6-8", "Subtract 10 from Teen", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-seven-3|master-6-8", "shrine-seven-3-master-6-8-v3", "Fifteen Minus Seven", "shrine-seven-3", 7, "Rainbow Horizon Shrine", "Fifteen shares 7 rainbow blocks!", "What is 15 − 7?", "7 + 8 = 15, so 15 − 7 = 8!", "15 − 7 = 8! Octoblock Eight!", 70, 4, 0, "take-away", 15, 7, 8, 15, 1, 1, [7, 8, 9, 10], 8, "master-6-8", "Subtract 7 (−7)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-ten-1|explorer-2-4", "shrine-ten-1-explorer-2-4-v0", "Count All Ten!", "shrine-ten-1", 10, "Ten-Frame Fuel Shrine", "Ten fuels up her shiny red-bordered space rocket!", "Ten has 5 fuel blocks loaded. How many more make 10? 5 + ? = 10", "Tap the empty spots to fill 10: 1, 2, 3, 4, 5!", "5 + 5 = 10! Rocket ready!", 45, 2, 0, "ten-frame", 5, 5, 5, 10, 2, 5, [3, 4, 5], 5, "explorer-2-4", "Make 10 Fuel", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-ten-1|explorer-2-4", "shrine-ten-1-explorer-2-4-v1", "Nine Fuel Cells + One", "shrine-ten-1", 10, "Ten-Frame Fuel Shrine", "Nine fuel cells sit in the rocket bay!", "9 + ? = 10? How many more make 10?", "Just 1 empty slot left!", "9 + 1 = 10! Blast off!", 45, 2, 0, "ten-frame", 9, 1, 1, 10, 2, 5, [1, 2, 3], 1, "explorer-2-4", "Make 10 Fuel", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-ten-1|explorer-2-4", "shrine-ten-1-explorer-2-4-v2", "Count the Rocket Five-Frame", "shrine-ten-1", 10, "Ten-Frame Fuel Shrine", "Count the glowing white-and-red fuel cells!", "How many fuel blocks are inside the 5-frame?", "Count 1, 2, 3, 4, 5!", "Five fuel blocks!", 45, 2, 0, "count-blocks", 5, 0, 5, 5, 1, 1, [3, 4, 5], 5, "explorer-2-4", "5-Frame Counting", "counting", [])
	_p(_shrine_puzzle_bank, "shrine-ten-1|explorer-2-4", "shrine-ten-1-explorer-2-4-v3", "Rocket Two-by-Five", "shrine-ten-1", 10, "Ten-Frame Fuel Shrine", "Ten stands like a tall 2-by-5 rocket!", "2 rows of 5 fuel cells — how many in all? 2 × 5 = ?", "5 + 5 = 10!", "2 × 5 = 10! Rocket Ten!", 45, 2, 0, "array-grid", 2, 5, 10, 10, 2, 5, [8, 9, 10], 10, "explorer-2-4", "Make 10", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-ten-1|builder-4-6", "shrine-ten-1-builder-4-6-v0", "Seven Needs Three for Ten", "shrine-ten-1", 10, "Ten-Frame Fuel Shrine", "Load the last fuel cells into Ten’s Rocket!", "7 + ? = 10?", "Count the empty slots: 1, 2, 3!", "7 + 3 = 10! Fuel tanks full!", 55, 3, 0, "ten-frame", 7, 3, 3, 10, 2, 5, [2, 3, 4, 5], 3, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-ten-1|builder-4-6", "shrine-ten-1-builder-4-6-v1", "Six Needs Four for Ten", "shrine-ten-1", 10, "Ten-Frame Fuel Shrine", "Fuel bay #2 already holds 6 rocket blocks!", "6 + ? = 10?", "Count the empty squares: 4!", "6 + 4 = 10! Ready for launch!", 55, 3, 0, "ten-frame", 6, 4, 4, 10, 2, 5, [3, 4, 5, 6], 4, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-ten-1|builder-4-6", "shrine-ten-1-builder-4-6-v2", "Four Needs Six for Ten", "shrine-ten-1", 10, "Ten-Frame Fuel Shrine", "Four green blocks sit in the launch 10-frame!", "4 + ? = 10?", "4 + 6 = 10!", "4 + 6 = 10! Full power!", 55, 3, 0, "ten-frame", 4, 6, 6, 10, 2, 5, [4, 5, 6, 7], 6, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-ten-1|builder-4-6", "shrine-ten-1-builder-4-6-v3", "One Needs Nine for Ten", "shrine-ten-1", 10, "Ten-Frame Fuel Shrine", "Just One red block is in the 10-frame!", "1 + ? = 10?", "9 empty slots left!", "1 + 9 = 10! Rocket ready!", 55, 3, 0, "ten-frame", 1, 9, 9, 10, 2, 5, [7, 8, 9, 10], 9, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-ten-1|master-6-8", "shrine-ten-1-master-6-8-v0", "Two Tens Make Twenty!", "shrine-ten-1", 10, "Ten-Frame Fuel Shrine", "Twin Rockets of 10 ignite side by side!", "What is 10 + 10?", "2 Tens and 0 Ones makes 20!", "10 + 10 = 20! Twenty liftoff!", 70, 4, 0, "combine", 10, 10, 20, 20, 1, 1, [15, 18, 20, 22], 20, "master-6-8", "Two Tens = 20", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-ten-1|master-6-8", "shrine-ten-1-master-6-8-v1", "Ten Plus Eight Thrusters", "shrine-ten-1", 10, "Ten-Frame Fuel Shrine", "Dock 1 Ten with 8 speedy Ones!", "What is 10 + 8?", "1 Ten and 8 Ones = 18!", "10 + 8 = 18! Super Speedy Eighteen!", 70, 4, 0, "place-value", 10, 8, 18, 18, 1, 1, [16, 17, 18, 20], 18, "master-6-8", "Place Value 10+8", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-ten-1|master-6-8", "shrine-ten-1-master-6-8-v2", "Fourteen Needs Six for Twenty", "shrine-ten-1", 10, "Ten-Frame Fuel Shrine", "Fill the twin 10-frame rocket bay to 20!", "14 blocks are loaded. How many more make 20? 14 + ? = 20", "4 + 6 = 10, so 14 + 6 = 20!", "14 + 6 = 20! Twenty liftoff!", 70, 4, 0, "number-bond", 14, 6, 6, 20, 1, 1, [4, 5, 6, 8], 6, "master-6-8", "Bonds to 20", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-ten-1|master-6-8", "shrine-ten-1-master-6-8-v3", "Ten Rows of Two", "shrine-ten-1", 10, "Ten-Frame Fuel Shrine", "Look at Ten’s tall 10-row rocket gantry!", "10 rows of 2 thrusters — what is 10 × 2?", "Count by 2s ten times: 20!", "10 × 2 = 20! Two-Tens Tango!", 70, 4, 0, "array-grid", 10, 2, 20, 20, 10, 2, [12, 16, 20, 22], 20, "master-6-8", "Tens Arrays", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-ten-2|explorer-2-4", "shrine-ten-2-explorer-2-4-v0", "Nine Plus One Rocket", "shrine-ten-2", 10, "Rocket Gantry Shrine", "Nine sneezes right up to launch pad 10 with One’s help!", "What is 9 + 1?", "9... one more makes 10!", "9 + 1 = 10! Blast off!", 45, 2, 0, "combine", 9, 1, 10, 10, 1, 1, [8, 9, 10], 10, "explorer-2-4", "9 + 1 = 10", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-ten-2|explorer-2-4", "shrine-ten-2-explorer-2-4-v1", "Five Plus Five Launch", "shrine-ten-2", 10, "Rocket Gantry Shrine", "Two Fives ignite the space gantry!", "What is 5 + 5?", "5 and 5 make 10!", "5 + 5 = 10! Liftoff!", 45, 2, 0, "combine", 5, 5, 10, 10, 1, 1, [8, 9, 10], 10, "explorer-2-4", "5 + 5 = 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-ten-2|explorer-2-4", "shrine-ten-2-explorer-2-4-v2", "Countdown 5-4-3-2...", "shrine-ten-2", 10, "Rocket Gantry Shrine", "Count down the final rocket seconds!", "5, 4, 3, ... What comes next?", "Count down: 5, 4, 3, 2!", "Two! Almost blastoff!", 45, 2, 0, "sequence", 3, 1, 2, 2, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Countdown Pattern", "patterns", [5, 4, 3, -1])
	_p(_shrine_puzzle_bank, "shrine-ten-2|explorer-2-4", "shrine-ten-2-explorer-2-4-v3", "Ten Minus Two", "shrine-ten-2", 10, "Rocket Gantry Shrine", "Ten stages 2 small fin blocks off the nose cone!", "What is 10 − 2?", "8 + 2 = 10!", "10 − 2 = 8! Octoblock!", 45, 2, 0, "take-away", 10, 2, 8, 10, 1, 1, [7, 8, 9], 8, "explorer-2-4", "Subtract from 10", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-ten-2|builder-4-6", "shrine-ten-2-builder-4-6-v0", "Countdown Subtract!", "shrine-ten-2", 10, "Rocket Gantry Shrine", "Ten stages a rocket booster separation!", "What is 10 − 4?", "6 + 4 = 10, so 10 − 4 = 6!", "10 − 4 = 6! Smooth stage separation!", 55, 3, 0, "take-away", 10, 4, 6, 10, 1, 1, [4, 5, 6, 7], 6, "builder-4-6", "Subtract from 10", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-ten-2|builder-4-6", "shrine-ten-2-builder-4-6-v1", "Ten Minus Six", "shrine-ten-2", 10, "Rocket Gantry Shrine", "Ten detaches 6 purple stage pods!", "What is 10 − 6?", "6 + 4 = 10!", "10 − 6 = 4! Four!", 55, 3, 0, "take-away", 10, 6, 4, 10, 1, 1, [3, 4, 5, 6], 4, "builder-4-6", "Subtract from 10", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-ten-2|builder-4-6", "shrine-ten-2-builder-4-6-v2", "Ten Minus Five", "shrine-ten-2", 10, "Rocket Gantry Shrine", "Ten splits cleanly in two!", "What is 10 − 5?", "Half of 10 is 5!", "10 − 5 = 5! High five!", 55, 3, 0, "take-away", 10, 5, 5, 10, 1, 1, [4, 5, 6, 7], 5, "builder-4-6", "Subtract from 10", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-ten-2|builder-4-6", "shrine-ten-2-builder-4-6-v3", "Three Needs Seven Rocket", "shrine-ten-2", 10, "Rocket Gantry Shrine", "Complete the rocket bond to 10!", "3 + ? = 10?", "3 + 7 = 10!", "3 + 7 = 10! Blast off!", 55, 3, 0, "number-bond", 3, 7, 7, 10, 1, 1, [6, 7, 8, 9], 7, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-ten-2|master-6-8", "shrine-ten-2-master-6-8-v0", "Ten + Six Place Value", "shrine-ten-2", 10, "Rocket Gantry Shrine", "Dock 1 Ten with 6 yellow-indigo cargo blocks!", "What number is 10 + 6?", "1 Ten and 6 Ones makes Sixteen (16)!", "10 + 6 = 16! Square Sixteen aboard!", 70, 4, 0, "place-value", 10, 6, 16, 16, 1, 1, [14, 15, 16, 17], 16, "master-6-8", "Place Value 10+6", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-ten-2|master-6-8", "shrine-ten-2-master-6-8-v1", "Ten + Three Place Value", "shrine-ten-2", 10, "Rocket Gantry Shrine", "Dock 1 Ten with 3 juggling cargo blocks!", "What number is 10 + 3?", "1 Ten and 3 Ones makes Thirteen (13)!", "10 + 3 = 13! Thirteen!", 70, 4, 0, "place-value", 10, 3, 13, 13, 1, 1, [11, 12, 13, 14], 13, "master-6-8", "Place Value 10+3", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-ten-2|master-6-8", "shrine-ten-2-master-6-8-v2", "Eighteen Minus Ten", "shrine-ten-2", 10, "Rocket Gantry Shrine", "Launch 1 Ten off from Eighteen!", "What is 18 − 10?", "Take away 1 Ten from 10 + 8 -> 8 Ones left!", "18 − 10 = 8! Octoblock Eight!", 70, 4, 0, "take-away", 18, 10, 8, 18, 1, 1, [6, 8, 9, 10], 8, "master-6-8", "Subtract 10 from Teen", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-ten-2|master-6-8", "shrine-ten-2-master-6-8-v3", "Ten + Nine Place Value", "shrine-ten-2", 10, "Rocket Gantry Shrine", "Dock 1 Ten with 9 grey square blocks!", "What number is 10 + 9?", "One less than 20 is 19!", "10 + 9 = 19! Crazy-Shapes Nineteen!", 70, 4, 0, "place-value", 10, 9, 19, 19, 1, 1, [17, 18, 19, 20], 19, "master-6-8", "Place Value 10+9", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-ten-3|explorer-2-4", "shrine-ten-3-explorer-2-4-v0", "Ten Countdown 10, 9, 8...", "shrine-ten-3", 10, "Twin Rocket Share Shrine", "Check the launch bay 10-frame! 8 boosters are lit.", "8 + ? = 10? How many more boosters do we need?", "Count the empty slots: 9, 10 — that is 2!", "8 + 2 = 10! Engines roaring!", 45, 2, 0, "ten-frame", 8, 2, 2, 10, 2, 5, [1, 2, 3], 2, "explorer-2-4", "8 + 2 = 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-ten-3|explorer-2-4", "shrine-ten-3-explorer-2-4-v1", "Share Ten in Two Rockets", "shrine-ten-3", 10, "Twin Rocket Share Shrine", "Split 10 fuel blocks evenly between 2 twin shuttles!", "What is 10 ÷ 2?", "5 + 5 = 10!", "10 ÷ 2 = 5! Five in each shuttle!", 45, 2, 0, "fair-share", 10, 2, 5, 10, 2, 5, [4, 5, 6], 5, "explorer-2-4", "Halving 10", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-ten-3|explorer-2-4", "shrine-ten-3-explorer-2-4-v2", "Eight Plus Two", "shrine-ten-3", 10, "Twin Rocket Share Shrine", "Eight and Two team up on the rocket pad!", "What is 8 + 2?", "8... 9, 10!", "8 + 2 = 10! Blast off!", 45, 2, 0, "combine", 8, 2, 10, 10, 1, 1, [8, 9, 10], 10, "explorer-2-4", "8 + 2 = 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-ten-3|explorer-2-4", "shrine-ten-3-explorer-2-4-v3", "Ten Minus Nine", "shrine-ten-3", 10, "Twin Rocket Share Shrine", "Nine blocks launch off, leaving how many on Ten?", "What is 10 − 9?", "9 + 1 = 10!", "10 − 9 = 1! Just One left!", 45, 2, 0, "take-away", 10, 9, 1, 10, 1, 1, [1, 2, 3], 1, "explorer-2-4", "Subtract from 10", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-ten-3|builder-4-6", "shrine-ten-3-builder-4-6-v0", "Ten Minus Three", "shrine-ten-3", 10, "Twin Rocket Share Shrine", "Ten shares 3 fuel pods with Juggler Three!", "What is 10 − 3?", "Count back 3 from 10: 9, 8, 7!", "10 − 3 = 7! Rainbow booster!", 55, 3, 0, "take-away", 10, 3, 7, 10, 1, 1, [6, 7, 8, 9], 7, "builder-4-6", "Subtract from 10", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-ten-3|builder-4-6", "shrine-ten-3-builder-4-6-v1", "Eight Plus Two Bond", "shrine-ten-3", 10, "Twin Rocket Share Shrine", "Complete the rocket bond from 8 to 10!", "8 + ? = 10?", "8, 9, 10 — 2 more!", "8 + 2 = 10! Full rocket!", 55, 3, 0, "number-bond", 8, 2, 2, 10, 1, 1, [1, 2, 3, 4], 2, "builder-4-6", "8 + 2 = 10", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-ten-3|builder-4-6", "shrine-ten-3-builder-4-6-v2", "Share Ten Into Five Pods", "shrine-ten-3", 10, "Twin Rocket Share Shrine", "Split 10 fuel crystals evenly into 5 pods!", "What is 10 ÷ 5?", "5 × 2 = 10!", "10 ÷ 5 = 2! Two in every pod!", 55, 3, 0, "fair-share", 10, 5, 2, 10, 5, 2, [1, 2, 3, 5], 2, "builder-4-6", "Divide 10 by 5", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-ten-3|builder-4-6", "shrine-ten-3-builder-4-6-v3", "Ten Minus Eight", "shrine-ten-3", 10, "Twin Rocket Share Shrine", "Octoblock Eight borrows 8 cells from Ten!", "What is 10 − 8?", "8 + 2 = 10!", "10 − 8 = 2! Two left!", 55, 3, 0, "take-away", 10, 8, 2, 10, 1, 1, [1, 2, 3, 4], 2, "builder-4-6", "Subtract from 10", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-ten-3|master-6-8", "shrine-ten-3-master-6-8-v0", "Share 20 Between Two Rockets", "shrine-ten-3", 10, "Twin Rocket Share Shrine", "Split 20 star fuel cells evenly into 2 twin rockets!", "What is 20 ÷ 2?", "Half of 20 is 1 Ten = 10 in each rocket!", "20 ÷ 2 = 10! Both rockets loaded!", 70, 4, 0, "fair-share", 20, 2, 10, 20, 2, 10, [5, 8, 10, 12], 10, "master-6-8", "Fair-Share Tens", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-ten-3|master-6-8", "shrine-ten-3-master-6-8-v1", "Share 20 Across Four Rockets", "shrine-ten-3", 10, "Twin Rocket Share Shrine", "Divide 20 rocket stars equally across 4 ships!", "What is 20 ÷ 4?", "4 × 5 = 20!", "20 ÷ 4 = 5! Five stars per ship!", 70, 4, 0, "fair-share", 20, 4, 5, 20, 4, 5, [4, 5, 6, 10], 5, "master-6-8", "Divide 20 by 4", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-ten-3|master-6-8", "shrine-ten-3-master-6-8-v2", "Share 20 Across Five Rockets", "shrine-ten-3", 10, "Twin Rocket Share Shrine", "Five mini-shuttles share 20 fuel blocks evenly!", "What is 20 ÷ 5?", "5 × 4 = 20!", "20 ÷ 5 = 4! Four blocks in each shuttle!", 70, 4, 0, "fair-share", 20, 5, 4, 20, 5, 4, [3, 4, 5, 6], 4, "master-6-8", "Divide 20 by 5", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-ten-3|master-6-8", "shrine-ten-3-master-6-8-v3", "Two-by-Ten Fuel Array", "shrine-ten-3", 10, "Twin Rocket Share Shrine", "Two rows of 10 launch batteries line the bay!", "What is 2 × 10?", "10 + 10 = 20!", "2 × 10 = 20! Twenty ready!", 70, 4, 0, "array-grid", 2, 10, 20, 20, 2, 10, [12, 16, 20, 24], 20, "master-6-8", "Multiply by 10", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-1|explorer-2-4", "shrine-twelve-1-explorer-2-4-v0", "Six + Six Garden", "shrine-twelve-1", 12, "Rectangle Array Shrine", "Twelve shows how small doubles bloom together!", "Count 3 blocks + 3 blocks in this garden bed! What is 3 + 3?", "Count both threes: 1, 2, 3, 4, 5, 6!", "3 + 3 = 6! Halfway to Twelve!", 45, 2, 0, "combine", 3, 3, 6, 6, 1, 1, [5, 6, 7], 6, "explorer-2-4", "Doubles for Gardens", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-1|explorer-2-4", "shrine-twelve-1-explorer-2-4-v1", "Two Rows of Three Blooms", "shrine-twelve-1", 12, "Rectangle Array Shrine", "Look at 2 neat rows of 3 garden flowers!", "What is 2 × 3?", "3 + 3 = 6!", "2 × 3 = 6! Super mini rectangle!", 45, 2, 0, "array-grid", 2, 3, 6, 6, 2, 3, [4, 5, 6], 6, "explorer-2-4", "2×3 Rectangle", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-1|explorer-2-4", "shrine-twelve-1-explorer-2-4-v2", "Two Rows of Four Blooms", "shrine-twelve-1", 12, "Rectangle Array Shrine", "Look at 2 rows of 4 green garden tiles!", "What is 2 × 4?", "4 + 4 = 8!", "2 × 4 = 8! Eight blooms!", 45, 2, 0, "array-grid", 2, 4, 8, 8, 2, 4, [6, 8, 10], 8, "explorer-2-4", "2×4 Rectangle", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-1|explorer-2-4", "shrine-twelve-1-explorer-2-4-v3", "Three Rows of Two Blooms", "shrine-twelve-1", 12, "Rectangle Array Shrine", "Three rows of 2 sunny orange petals!", "What is 3 × 2?", "2 + 2 + 2 = 6!", "3 × 2 = 6! Six!", 45, 2, 0, "array-grid", 3, 2, 6, 6, 3, 2, [4, 5, 6], 6, "explorer-2-4", "3×2 Rectangle", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-1|builder-4-6", "shrine-twelve-1-builder-4-6-v0", "Twelve 3×4 Super Array", "shrine-twelve-1", 12, "Rectangle Array Shrine", "Twelve arranges 3 neat rows of 4 flower tiles!", "How many flower blocks are in 3 rows of 4? 3 × 4 = ?", "Count by 4s three times: 4, 8, 12!", "3 × 4 = 12! I am a Super Rectangle!", 60, 3, 0, "array-grid", 3, 4, 12, 12, 3, 4, [8, 10, 12, 16], 12, "builder-4-6", "Super Rectangle 3×4", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-1|builder-4-6", "shrine-twelve-1-builder-4-6-v1", "Twelve 4×3 Super Array", "shrine-twelve-1", 12, "Rectangle Array Shrine", "Flip the Super Rectangle sideways: 4 rows of 3!", "What is 4 × 3?", "Count by 3s four times: 3, 6, 9, 12!", "4 × 3 = 12! Still Super Rectangle Twelve!", 60, 3, 0, "array-grid", 4, 3, 12, 12, 4, 3, [8, 10, 12, 15], 12, "builder-4-6", "Super Rectangle 4×3", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-1|builder-4-6", "shrine-twelve-1-builder-4-6-v2", "Six Plus Six Garden", "shrine-twelve-1", 12, "Rectangle Array Shrine", "Two Sixes grow side by side into Twelve!", "What is 6 + 6?", "6 + 6 = 12!", "6 + 6 = 12! Twelve!", 60, 3, 0, "combine", 6, 6, 12, 12, 1, 1, [10, 11, 12, 14], 12, "builder-4-6", "Double Six", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-1|builder-4-6", "shrine-twelve-1-builder-4-6-v3", "Two Rows of Five Blooms", "shrine-twelve-1", 12, "Rectangle Array Shrine", "Check out 2 rows of 5 orange flower beds!", "What is 2 × 5?", "5 + 5 = 10!", "2 × 5 = 10! Ten blooms!", 60, 3, 0, "array-grid", 2, 5, 10, 10, 2, 5, [8, 10, 12, 15], 10, "builder-4-6", "2×5 Rectangle", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-1|master-6-8", "shrine-twelve-1-master-6-8-v0", "Two By Six Gardens", "shrine-twelve-1", 12, "Rectangle Array Shrine", "Reshape Twelve’s 12 flowers into 2 tall rows of 6!", "What is 2 × 6?", "Same Super Rectangle 12 arranged as 2 × 6!", "2 × 6 = 12! Ray-tastic rectangle!", 70, 4, 0, "array-grid", 2, 6, 12, 12, 2, 6, [10, 12, 14, 16], 12, "master-6-8", "Super Rectangle 2×6", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-1|master-6-8", "shrine-twelve-1-master-6-8-v1", "Missing Column of Twelve", "shrine-twelve-1", 12, "Rectangle Array Shrine", "Twelve flowers stand in 3 equal garden rows!", "12 = 3 × ? How many columns wide is each row?", "Count by 3s to 12: 3, 6, 9, 12 — 4 columns!", "12 = 3 × 4! Super Rectangle factor!", 70, 4, 0, "array-grid", 3, 4, 4, 12, 3, 4, [2, 3, 4, 6], 4, "master-6-8", "Factor Pairs of 12", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-1|master-6-8", "shrine-twelve-1-master-6-8-v2", "Six Rows of Two", "shrine-twelve-1", 12, "Rectangle Array Shrine", "Twelve stands tall in 6 narrow rows of 2!", "What is 6 × 2?", "Count by 2s six times: 2, 4, 6, 8, 10, 12!", "6 × 2 = 12! Super Rectangle!", 70, 4, 0, "array-grid", 6, 2, 12, 12, 6, 2, [8, 10, 12, 14], 12, "master-6-8", "Super Rectangle 6×2", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-1|master-6-8", "shrine-twelve-1-master-6-8-v3", "Two-Row Factor of Twelve", "shrine-twelve-1", 12, "Rectangle Array Shrine", "Reshape 12 blooms into 2 long beds!", "12 = 2 × ? How many blooms in each row?", "Half of 12 is 6!", "12 = 2 × 6! Six per row!", 70, 4, 0, "array-grid", 2, 6, 6, 12, 2, 6, [3, 4, 6, 8], 6, "master-6-8", "Factor Pairs of 12", "multiplication-arrays", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-2|explorer-2-4", "shrine-twelve-2-explorer-2-4-v0", "Add Two More!", "shrine-twelve-2", 12, "Ten-and-Two Sun Shrine", "Start with 4 blocks and grow 2 more flower buds!", "What is 4 + 2?", "Count up 2 from 4: 5, 6!", "4 + 2 = 6!", 45, 2, 0, "combine", 4, 2, 6, 6, 1, 1, [5, 6, 7], 6, "explorer-2-4", "Add 2 (+2)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-2|explorer-2-4", "shrine-twelve-2-explorer-2-4-v1", "Two Plus Two Garden", "shrine-twelve-2", 12, "Ten-and-Two Sun Shrine", "Two buds bloom beside Two more!", "What is 2 + 2?", "2 and 2 make 4!", "2 + 2 = 4! Four!", 45, 2, 0, "combine", 2, 2, 4, 4, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Add 2 (+2)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-2|explorer-2-4", "shrine-twelve-2-explorer-2-4-v2", "Three Plus Two Buds", "shrine-twelve-2", 12, "Ten-and-Two Sun Shrine", "Three adds 2 bright garden leaves!", "What is 3 + 2?", "3... 4, 5!", "3 + 2 = 5! Five!", 45, 2, 0, "combine", 3, 2, 5, 5, 1, 1, [4, 5, 6], 5, "explorer-2-4", "Add 2 (+2)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-2|explorer-2-4", "shrine-twelve-2-explorer-2-4-v3", "Five Plus Two Flowers", "shrine-twelve-2", 12, "Ten-and-Two Sun Shrine", "Five joins Two in the sunny patch!", "What is 5 + 2?", "5... 6, 7!", "5 + 2 = 7! Seven!", 45, 2, 0, "combine", 5, 2, 7, 7, 1, 1, [5, 6, 7], 7, "explorer-2-4", "Add 2 (+2)", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-2|builder-4-6", "shrine-twelve-2-builder-4-6-v0", "Ten + Two Makes Twelve", "shrine-twelve-2", 12, "Ten-and-Two Sun Shrine", "Twelve is built from 1 Ten and 2 shiny orange Ones!", "What is 10 + 2?", "1 Ten and 2 Ones = 12!", "10 + 2 = 12! Super Rectangle Twelve!", 60, 3, 0, "place-value", 10, 2, 12, 12, 1, 1, [10, 11, 12, 14], 12, "builder-4-6", "10 + 2 = 12", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-2|builder-4-6", "shrine-twelve-2-builder-4-6-v1", "Eight Plus Four Garden", "shrine-twelve-2", 12, "Ten-and-Two Sun Shrine", "Eight welcomes Four into the garden conservatory!", "What is 8 + 4?", "8 + 2 = 10, plus 2 more makes 12!", "8 + 4 = 12! Twelve!", 60, 3, 0, "combine", 8, 4, 12, 12, 1, 1, [10, 11, 12, 14], 12, "builder-4-6", "Make 12", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-2|builder-4-6", "shrine-twelve-2-builder-4-6-v2", "Nine Plus Three Garden", "shrine-twelve-2", 12, "Ten-and-Two Sun Shrine", "Nine teams up with Three under the sun!", "What is 9 + 3?", "9 + 1 = 10, plus 2 more makes 12!", "9 + 3 = 12! Super Rectangle!", 60, 3, 0, "combine", 9, 3, 12, 12, 1, 1, [10, 11, 12, 13], 12, "builder-4-6", "Make 12", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-2|builder-4-6", "shrine-twelve-2-builder-4-6-v3", "Twelve Minus Two", "shrine-twelve-2", 12, "Ten-and-Two Sun Shrine", "Twelve removes her 2 orange Ones!", "What is 12 − 2?", "10 + 2 − 2 = 10!", "12 − 2 = 10! Rocket Ten!", 60, 3, 0, "take-away", 12, 2, 10, 12, 1, 1, [8, 9, 10, 11], 10, "builder-4-6", "Subtract 2 (−2)", "place-value", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-2|master-6-8", "shrine-twelve-2-master-6-8-v0", "Twelve Minus Five", "shrine-twelve-2", 12, "Ten-and-Two Sun Shrine", "Twelve sends 5 flower petals floating over the brook!", "What is 12 − 5?", "12 − 2 = 10, then 10 − 3 = 7!", "12 − 5 = 7! Seven blooms in the sun!", 70, 4, 0, "take-away", 12, 5, 7, 12, 1, 1, [6, 7, 8, 9], 7, "master-6-8", "Subtract from 12", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-2|master-6-8", "shrine-twelve-2-master-6-8-v1", "Twelve Minus Three", "shrine-twelve-2", 12, "Ten-and-Two Sun Shrine", "Twelve passes 3 petals to Three!", "What is 12 − 3?", "9 + 3 = 12!", "12 − 3 = 9! Nine!", 70, 4, 0, "take-away", 12, 3, 9, 12, 1, 1, [8, 9, 10, 11], 9, "master-6-8", "Subtract from 12", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-2|master-6-8", "shrine-twelve-2-master-6-8-v2", "Twelve Minus Four", "shrine-twelve-2", 12, "Ten-and-Two Sun Shrine", "Twelve lends 4 blocks to Square Four!", "What is 12 − 4?", "8 + 4 = 12!", "12 − 4 = 8! Octoblock!", 70, 4, 0, "take-away", 12, 4, 8, 12, 1, 1, [6, 7, 8, 9], 8, "master-6-8", "Subtract from 12", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-2|master-6-8", "shrine-twelve-2-master-6-8-v3", "Twelve Plus Six", "shrine-twelve-2", 12, "Ten-and-Two Sun Shrine", "Twelve welcomes Dice Six into the sun shrine!", "What is 12 + 6?", "10 + 2 + 6 = 18!", "12 + 6 = 18! Super Speedy Eighteen!", 70, 4, 0, "combine", 12, 6, 18, 18, 1, 1, [16, 17, 18, 20], 18, "master-6-8", "Addition to 20", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-3|explorer-2-4", "shrine-twelve-3-explorer-2-4-v0", "Grow to Twelve Pattern", "shrine-twelve-3", 12, "Four-Bed Garden Shrine", "Step up the sunny garden tiles by +2s!", "What comes next: 2, 4, 6, ... ?", "Count by 2s: 2, 4, 6, 8!", "2, 4, 6, 8! Octoblock garden!", 45, 2, 0, "sequence", 6, 2, 8, 8, 1, 1, [7, 8, 9], 8, "explorer-2-4", "Skip Count by 2s", "patterns", [2, 4, 6, -1])
	_p(_shrine_puzzle_bank, "shrine-twelve-3|explorer-2-4", "shrine-twelve-3-explorer-2-4-v1", "Share Four in Two Beds", "shrine-twelve-3", 12, "Four-Bed Garden Shrine", "Plant 4 blooms evenly across 2 garden beds!", "What is 4 ÷ 2?", "2 + 2 = 4!", "4 ÷ 2 = 2! Two in each bed!", 45, 2, 0, "fair-share", 4, 2, 2, 4, 2, 2, [1, 2, 3], 2, "explorer-2-4", "Fair Share", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-3|explorer-2-4", "shrine-twelve-3-explorer-2-4-v2", "Skip Two More", "shrine-twelve-3", 12, "Four-Bed Garden Shrine", "Hop across the +2 garden stones!", "2, 4, ... Which tile hops next?", "4 + 2 = 6!", "2, 4, 6! Six!", 45, 2, 0, "sequence", 4, 2, 6, 6, 1, 1, [5, 6, 7], 6, "explorer-2-4", "Skip Count by 2s", "patterns", [2, 4, -1])
	_p(_shrine_puzzle_bank, "shrine-twelve-3|explorer-2-4", "shrine-twelve-3-explorer-2-4-v3", "Share Six in Three Beds", "shrine-twelve-3", 12, "Four-Bed Garden Shrine", "Plant 6 seeds evenly into 3 flower pots!", "What is 6 ÷ 3?", "2 in every pot makes 6!", "6 ÷ 3 = 2! Two in each pot!", 45, 2, 0, "fair-share", 6, 3, 2, 6, 3, 2, [1, 2, 3], 2, "explorer-2-4", "Fair Share", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-3|builder-4-6", "shrine-twelve-3-builder-4-6-v0", "Half of Twelve", "shrine-twelve-3", 12, "Four-Bed Garden Shrine", "Split Twelve right down the middle!", "What is 12 − 6?", "6 + 6 = 12, so half of 12 is 6!", "12 − 6 = 6! Balanced symmetry!", 60, 3, 0, "take-away", 12, 6, 6, 12, 1, 1, [4, 5, 6, 8], 6, "builder-4-6", "Half of 12", "add-sub", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-3|builder-4-6", "shrine-twelve-3-builder-4-6-v1", "Reach Twelve by Twos", "shrine-twelve-3", 12, "Four-Bed Garden Shrine", "Keep skipping by +2s all the way to Twelve!", "6, 8, 10, ... Which Super Rectangle blooms next?", "10 + 2 = 12!", "6, 8, 10, 12! Twelve!", 60, 3, 0, "sequence", 10, 2, 12, 12, 1, 1, [11, 12, 14, 16], 12, "builder-4-6", "Skip Count by 2s", "patterns", [6, 8, 10, -1])
	_p(_shrine_puzzle_bank, "shrine-twelve-3|builder-4-6", "shrine-twelve-3-builder-4-6-v2", "Share Twelve in Two Beds", "shrine-twelve-3", 12, "Four-Bed Garden Shrine", "Share 12 flower seeds equally between 2 long beds!", "What is 12 ÷ 2?", "6 + 6 = 12!", "12 ÷ 2 = 6! Six in each bed!", 60, 3, 0, "fair-share", 12, 2, 6, 12, 2, 6, [4, 5, 6, 8], 6, "builder-4-6", "Half of 12", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-3|builder-4-6", "shrine-twelve-3-builder-4-6-v3", "Bond to Twelve", "shrine-twelve-3", 12, "Four-Bed Garden Shrine", "Seven blooms are planted in the 12-bed conservatory!", "7 + ? = 12? How many more make 12?", "Count on from 7 to 12: 5 more!", "7 + 5 = 12! Twelve!", 60, 3, 0, "number-bond", 7, 5, 5, 12, 1, 1, [4, 5, 6, 7], 5, "builder-4-6", "Bonds to 12", "bonds-to-10", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-3|master-6-8", "shrine-twelve-3-master-6-8-v0", "Share Twelve in 4 Beds", "shrine-twelve-3", 12, "Four-Bed Garden Shrine", "Plant all 12 flower blocks equally in 4 garden beds!", "What is 12 ÷ 4?", "4 rows of 3 make 12! Put 3 in every bed.", "12 ÷ 4 = 3! Every bed has 3 blooms!", 70, 4, 0, "fair-share", 12, 4, 3, 12, 4, 3, [2, 3, 4, 6], 3, "master-6-8", "Divide 12 by 4", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-3|master-6-8", "shrine-twelve-3-master-6-8-v1", "Share Twelve in 3 Beds", "shrine-twelve-3", 12, "Four-Bed Garden Shrine", "Divide 12 blossoms equally among 3 garden rows!", "What is 12 ÷ 3?", "3 × 4 = 12!", "12 ÷ 3 = 4! Four in every bed!", 70, 4, 0, "fair-share", 12, 3, 4, 12, 3, 4, [2, 3, 4, 6], 4, "master-6-8", "Divide 12 by 3", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-3|master-6-8", "shrine-twelve-3-master-6-8-v2", "Share Twelve in 6 Beds", "shrine-twelve-3", 12, "Four-Bed Garden Shrine", "Put an equal number of flowers into 6 mini-beds!", "What is 12 ÷ 6?", "6 × 2 = 12!", "12 ÷ 6 = 2! Two in every bed!", 70, 4, 0, "fair-share", 12, 6, 2, 12, 6, 2, [2, 3, 4, 6], 2, "master-6-8", "Divide 12 by 6", "division-fair-share", [])
	_p(_shrine_puzzle_bank, "shrine-twelve-3|master-6-8", "shrine-twelve-3-master-6-8-v3", "Share Eighteen in 3 Beds", "shrine-twelve-3", 12, "Four-Bed Garden Shrine", "Eighteen sunflowers divide evenly across 3 big beds!", "What is 18 ÷ 3?", "3 × 6 = 18!", "18 ÷ 3 = 6! Six in every bed!", 70, 4, 0, "fair-share", 18, 3, 6, 18, 3, 6, [4, 5, 6, 9], 6, "master-6-8", "Divide 18 by 3", "division-fair-share", [])

func _init_realm_host_puzzles() -> void:
	_p(_realm_host_puzzle_bank, "realm-one|explorer-2-4", "host-realm-one-explorer-2-4-v0", "Two's Meadow Pair", "host-realm-one", 2, "Two", "Welcome to Meadow Isle! I am Two, and I love matching pairs!", "One shoe plus one shoe makes how many shoes in a pair? What is 1 + 1?", "Count both shoes together: 1, then 2!", "Two! 1 + 1 = 2 — a tip-top pair of dancing shoes!", 22, 1, 2, "combine", 1, 1, 2, 2, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Adding 1 + 1", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-one|explorer-2-4", "host-realm-one-explorer-2-4-v1", "Two Plus One Hop", "host-realm-one", 2, "Two", "Look at the clover patch! One more friend wants to hop with me.", "If 2 blocks are joined by 1 more block, what is 2 + 1?", "Start at 2 and count on 1 more: 3!", "Three! 2 + 1 = 3 — three happy meadow hops!", 22, 1, 0, "combine", 2, 1, 3, 3, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Counting on +1", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-one|explorer-2-4", "host-realm-one-explorer-2-4-v2", "Butterfly Take-Away", "host-realm-one", 2, "Two", "Three butterflies landed on my shoes, and 1 fluttered away.", "Start with 3 blocks and take away 1. What is 3 - 1?", "Count the 2 blocks left after 1 flies away!", "Two! 3 - 1 = 2 — right back to Two!", 24, 1, 0, "take-away", 3, 1, 2, 3, 1, 1, [1, 2, 3], 2, "explorer-2-4", "Subtraction within 3", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-one|explorer-2-4", "host-realm-one-explorer-2-4-v3", "Double Two Shoes", "host-realm-one", 2, "Two", "Two pairs of shoes make a double-two team!", "Put 2 blocks together with 2 more blocks. What is 2 + 2?", "Count all 4 blocks across both pairs!", "Four! 2 + 2 = 4 — four sturdy square feet!", 24, 1, 0, "combine", 2, 2, 4, 4, 1, 1, [2, 3, 4], 4, "explorer-2-4", "Doubles to 4", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-one|builder-4-6", "host-realm-one-builder-4-6-v0", "Two and Three Picnic", "host-realm-one", 2, "Two", "Hello explorer! Let us add two picnic baskets to three baskets.", "What is 2 + 3?", "Start at 3 and count up 2 steps: 4, 5!", "Five! 2 + 3 = 5 — a high-five picnic!", 28, 1, 0, "combine", 2, 3, 5, 5, 1, 1, [4, 5, 6, 7], 5, "builder-4-6", "Addition within 10", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-one|builder-4-6", "host-realm-one-builder-4-6-v1", "Fill the Meadow Ten-Frame", "host-realm-one", 2, "Two", "I filled 2 spaces on this 10-frame. Help me fill the rest!", "2 + ___ = 10. How many empty spaces make 10?", "Count every empty cell on the 10-frame!", "Eight! 2 + 8 = 10 — a full meadow 10-frame!", 30, 1, 0, "ten-frame", 2, 8, 8, 10, 2, 5, [6, 7, 8, 9], 8, "builder-4-6", "Make 10", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-one|builder-4-6", "host-realm-one-builder-4-6-v2", "Minus One Pair", "host-realm-one", 2, "Two", "We had 6 clover stones, and I took 2 for my dancing shoes.", "What is 6 - 2?", "Count back 2 from 6: 5, 4!", "Four! 6 - 2 = 4 — shiny clover stones left!", 28, 1, 0, "take-away", 6, 2, 4, 6, 1, 1, [3, 4, 5, 6], 4, "builder-4-6", "Subtracting 2", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-one|builder-4-6", "host-realm-one-builder-4-6-v3", "Meadow Bond to Six", "host-realm-one", 2, "Two", "Six flowers split into 4 on the left and a missing part on the right.", "4 + ___ = 6. Which missing part completes the bond to 6?", "Start at 4 and count up to 6: 5, 6 — that is 2!", "Two! 4 + 2 = 6 — the flower bond is complete!", 30, 1, 2, "number-bond", 4, 2, 2, 6, 1, 1, [1, 2, 3, 4], 2, "builder-4-6", "Number bonds to 6", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-one|master-6-8", "host-realm-one-master-6-8-v0", "Pairs of Five Array", "host-realm-one", 2, "Two", "Let us line up 2 rows with 5 meadow stepping stones in each row!", "What is 2 × 5?", "Count by twos 5 times, or add 5 + 5!", "Ten! 2 × 5 = 10 — ten neat stepping stones!", 36, 2, 0, "array-grid", 2, 5, 10, 10, 2, 5, [8, 10, 12, 14], 10, "master-6-8", "Multiplying by 2", "multiplication-arrays", [])
	_p(_realm_host_puzzle_bank, "realm-one|master-6-8", "host-realm-one-master-6-8-v1", "Fair Share Into Two Baskets", "host-realm-one", 2, "Two", "Twelve meadow berries need to be shared equally between 2 baskets!", "Share 12 blocks equally into 2 baskets. What is 12 ÷ 2?", "Deal 12 blocks one by one into the 2 baskets until empty!", "Six! 12 ÷ 2 = 6 berries in each basket!", 38, 2, 0, "fair-share", 12, 2, 6, 12, 2, 6, [4, 5, 6, 8], 6, "master-6-8", "Halving and division by 2", "division-fair-share", [])
	_p(_realm_host_puzzle_bank, "realm-one|master-6-8", "host-realm-one-master-6-8-v2", "Two Groups of Seven", "host-realm-one", 2, "Two", "Double seven rainbows shine across Meadow Isle today!", "What is 2 × 7?", "Double 7 is 7 + 7!", "Fourteen! 2 × 7 = 14 — a double-rainbow wonder!", 38, 2, 0, "array-grid", 2, 7, 14, 14, 2, 7, [12, 14, 16, 18], 14, "master-6-8", "Doubling & ×2 facts", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-one|master-6-8", "host-realm-one-master-6-8-v3", "Ten Minus Two", "host-realm-one", 2, "Two", "A rocket of 10 meadow stars dropped 2 shooting stars.", "What is 10 - 2?", "Remember the bond: 2 + 8 = 10!", "Eight! 10 - 2 = 8 — eight stars glowing bright!", 36, 2, 0, "take-away", 10, 2, 8, 10, 1, 1, [6, 7, 8, 9], 8, "master-6-8", "Subtraction from 10", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-three|explorer-2-4", "host-realm-three-explorer-2-4-v0", "Two Trios Juggle", "host-realm-three", 9, "Nine", "Ta-da! Welcome to Circus Cove! I am Nine, and I love teams of 3!", "Three juggling balls plus three more make how many? What is 3 + 3?", "Count all the blocks in both groups of 3!", "Six! 3 + 3 = 6 — twice as much juggling fun!", 22, 1, 0, "combine", 3, 3, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Doubles of 3", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-three|explorer-2-4", "host-realm-three-explorer-2-4-v1", "Building Nine!", "host-realm-three", 9, "Nine", "Six circus blocks wait on stage, and 3 more join the stack.", "What is 6 + 3?", "Start at 6 and count up 3: 7, 8, 9!", "Nine! 6 + 3 = 9 — that is me, a 3-by-3 square!", 24, 1, 9, "combine", 6, 3, 9, 9, 1, 1, [7, 8, 9], 9, "explorer-2-4", "Making 9", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-three|explorer-2-4", "host-realm-three-explorer-2-4-v2", "Circus Curtain Take-Away", "host-realm-three", 9, "Nine", "Nine balloons floated up, then 3 popped with a soft pop!", "What is 9 - 3?", "Count back 3 from 9: 8, 7, 6!", "Six! 9 - 3 = 6 balloons still floating!", 24, 1, 0, "take-away", 9, 3, 6, 9, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Subtracting 3", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-three|explorer-2-4", "host-realm-three-explorer-2-4-v3", "Five and Four Acrobats", "host-realm-three", 9, "Nine", "Five acrobats on the left ring, 4 acrobats on the right ring!", "What is 5 + 4?", "Start at 5 and count 4 more: 6, 7, 8, 9!", "Nine! 5 + 4 = 9 — ready for the grand finale!", 24, 1, 9, "combine", 5, 4, 9, 9, 1, 1, [7, 8, 9], 9, "explorer-2-4", "Addition to 9", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-three|builder-4-6", "host-realm-three-builder-4-6-v0", "One Short of Ten", "host-realm-three", 9, "Nine", "I am 9, just 1 sneeze away from 10! Look at this 10-frame.", "9 + ___ = 10. How many blocks fill the last spot?", "Count the empty space left on the 10-frame!", "One! 9 + 1 = 10 — quick, hold onto your tissues!", 28, 1, 0, "ten-frame", 9, 1, 1, 10, 2, 5, [1, 2, 3, 4], 1, "builder-4-6", "Make 10 from 9", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-three|builder-4-6", "host-realm-three-builder-4-6-v1", "Nine Split Into Parts", "host-realm-three", 9, "Nine", "My square of 9 splits into 3 on the left and a mystery partner.", "3 + ___ = 9. What is the missing part?", "Count up from 3 to 9, or think of 3 + 6!", "Six! 3 + 6 = 9 — a brilliant circus bond!", 30, 1, 0, "number-bond", 3, 6, 6, 9, 1, 1, [4, 5, 6, 7], 6, "builder-4-6", "Number bonds to 9", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-three|builder-4-6", "host-realm-three-builder-4-6-v2", "Ten Minus One", "host-realm-three", 9, "Nine", "Ten circus hats sat on the table, and a breeze blew 1 away!", "What is 10 - 1?", "One less than 10 is right before 10!", "Nine! 10 - 1 = 9 — right back to square Nine!", 28, 1, 9, "take-away", 10, 1, 9, 10, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "One less from 10", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-three|builder-4-6", "host-realm-three-builder-4-6-v3", "Three-by-Three Square", "host-realm-three", 9, "Nine", "Look at my favorite shape: 3 rows with 3 blocks in every row!", "3 rows of 3 blocks make a square. What is 3 × 3?", "Count by threes: 3, 6, 9!", "Nine! 3 × 3 = 9 — a super-neat 3-by-3 square!", 32, 1, 9, "array-grid", 3, 3, 9, 9, 3, 3, [6, 8, 9, 12], 9, "builder-4-6", "Square of 3", "multiplication-arrays", [])
	_p(_realm_host_puzzle_bank, "realm-three|master-6-8", "host-realm-three-master-6-8-v0", "Circus Marching Threes", "host-realm-three", 9, "Nine", "Three rows of 5 jugglers march into the big top!", "What is 3 × 5?", "Count by fives 3 times: 5, 10, 15!", "Fifteen! 3 × 5 = 15 — step-squad precision!", 36, 2, 0, "array-grid", 3, 5, 15, 15, 3, 5, [12, 14, 15, 18], 15, "master-6-8", "Multiplying 3 × 5", "multiplication-arrays", [])
	_p(_realm_host_puzzle_bank, "realm-three|master-6-8", "host-realm-three-master-6-8-v1", "Share Eighteen Juggling Pins", "host-realm-three", 9, "Nine", "Eighteen juggling pins must be shared equally among 3 circus rings!", "Share 18 blocks into 3 equal baskets. What is 18 ÷ 3?", "Deal all 18 blocks into 3 baskets and count one basket!", "Six! 18 ÷ 3 = 6 pins in every ring!", 38, 2, 0, "fair-share", 18, 3, 6, 18, 3, 6, [5, 6, 7, 9], 6, "master-6-8", "Dividing by 3", "division-fair-share", [])
	_p(_realm_host_puzzle_bank, "realm-three|master-6-8", "host-realm-three-master-6-8-v2", "Nine Plus Six", "host-realm-three", 9, "Nine", "Nine circus rings plus 6 more rings join the center pole!", "What is 9 + 6?", "Borrow 1 from 6 to make 10, then add the 5 left: 10 + 5!", "Fifteen! 9 + 6 = 15 — clever make-10 strategy!", 36, 2, 0, "combine", 9, 6, 15, 15, 1, 1, [13, 14, 15, 16], 15, "master-6-8", "Bridging through 10", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-three|master-6-8", "host-realm-three-master-6-8-v3", "Fifteen Minus Nine", "host-realm-three", 9, "Nine", "Fifteen confetti stars landed on stage; we swept 9 of them up!", "What is 15 - 9?", "Since 9 + 6 = 15, taking away 9 leaves 6!", "Six! 15 - 9 = 6 — spot-on subtraction!", 38, 2, 0, "take-away", 15, 9, 6, 15, 1, 1, [4, 5, 6, 7], 6, "master-6-8", "Subtraction within 20", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-four|explorer-2-4", "host-realm-four-explorer-2-4-v0", "Four Plus Four Club", "host-realm-four", 16, "Sixteen", "Hut-two! Welcome to Square Fortress! I am Sixteen, king of squares!", "Four square blocks plus four more square blocks equal what? Find 4 + 4.", "Count all the blocks in both groups of 4!", "Eight! 4 + 4 = 8 — double four power!", 22, 1, 0, "combine", 4, 4, 8, 8, 1, 1, [6, 7, 8], 8, "explorer-2-4", "Doubles to 8", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-four|explorer-2-4", "host-realm-four-explorer-2-4-v1", "Mini Two-by-Two Square", "host-realm-four", 16, "Sixteen", "Look at this fortress tile: 2 rows with 2 stones in each row!", "2 rows of 2 blocks make a square. How many blocks in all?", "Count every stone in the 2-by-2 square!", "Four! 2 × 2 = 4 — a solid square foundation!", 24, 1, 0, "array-grid", 2, 2, 4, 4, 2, 2, [2, 3, 4], 4, "explorer-2-4", "Small squares", "multiplication-arrays", [])
	_p(_realm_host_puzzle_bank, "realm-four|explorer-2-4", "host-realm-four-explorer-2-4-v2", "Fortress Wall Subtraction", "host-realm-four", 16, "Sixteen", "Six stone bricks stood on the wall, and 2 rolled down the ramp.", "What is 6 - 2?", "Take away 2 from 6 and count what remains!", "Four! 6 - 2 = 4 — a neat square of four left!", 24, 1, 0, "take-away", 6, 2, 4, 6, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Subtraction within 6", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-four|explorer-2-4", "host-realm-four-explorer-2-4-v3", "Four Plus One Tower", "host-realm-four", 16, "Sixteen", "A 4-block square gets 1 block placed on top!", "What is 4 + 1?", "One more than 4 is the next number: 5!", "Five! 4 + 1 = 5 — high five from the tower!", 22, 1, 0, "combine", 4, 1, 5, 5, 1, 1, [3, 4, 5], 5, "explorer-2-4", "Counting on +1", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-four|builder-4-6", "host-realm-four-builder-4-6-v0", "Four to Ten Frame", "host-realm-four", 16, "Sixteen", "Four square knights stand in the 10-frame. How many more make 10?", "4 + ___ = 10. Count the empty slots in the 10-frame!", "Count every empty space left in the 10-frame!", "Six! 4 + 6 = 10 — the ten-frame shield is ready!", 28, 1, 0, "ten-frame", 4, 6, 6, 10, 2, 5, [4, 5, 6, 7], 6, "builder-4-6", "Make 10", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-four|builder-4-6", "host-realm-four-builder-4-6-v1", "Double Eight to Sixteen", "host-realm-four", 16, "Sixteen", "Two Octoblocks stand side by side! Together they make me, Sixteen!", "What is 8 + 8?", "8 + 2 makes 10, then add the remaining 6: 10 + 6!", "Sixteen! 8 + 8 = 16 — a giant 4-by-4 square!", 32, 1, 16, "combine", 8, 8, 16, 16, 1, 1, [12, 14, 16, 18], 16, "builder-4-6", "Doubles to 16", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-four|builder-4-6", "host-realm-four-builder-4-6-v2", "One Ten and Six Ones", "host-realm-four", 16, "Sixteen", "See me as one tall Ten tower beside 6 extra square cubes!", "What is 10 + 6?", "One ten and 6 ones combine to make sixteen!", "Sixteen! 10 + 6 = 16 — square party time!", 30, 1, 16, "place-value", 10, 6, 16, 16, 1, 1, [14, 15, 16, 17], 16, "builder-4-6", "Place value 10 + ones", "place-value", [])
	_p(_realm_host_puzzle_bank, "realm-four|builder-4-6", "host-realm-four-builder-4-6-v3", "Eight Split in Half", "host-realm-four", 16, "Sixteen", "Eight fortress bricks split into 4 on one gate and a partner on the other.", "4 + ___ = 8. What missing part balances 8?", "Four plus what same number makes 8?", "Four! 4 + 4 = 8 — both fortress gates match!", 28, 1, 0, "number-bond", 4, 4, 4, 8, 1, 1, [2, 3, 4, 5], 4, "builder-4-6", "Number bonds to 8", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-four|master-6-8", "host-realm-four-master-6-8-v0", "The Four-by-Four Square", "host-realm-four", 16, "Sixteen", "Behold my true square formation: 4 rows of 4 blocks!", "What is 4 × 4?", "Count by fours 4 times: 4, 8, 12, 16!", "Sixteen! 4 × 4 = 16 — I am Sixteen, a 4-by-4 square!", 38, 2, 16, "array-grid", 4, 4, 16, 16, 4, 4, [12, 14, 16, 20], 16, "master-6-8", "Square numbers", "multiplication-arrays", [])
	_p(_realm_host_puzzle_bank, "realm-four|master-6-8", "host-realm-four-master-6-8-v1", "Share Sixteen Among Four", "host-realm-four", 16, "Sixteen", "Sixteen shields must be divided equally into 4 fortress towers!", "Share 16 blocks equally into 4 baskets. What is 16 ÷ 4?", "Deal 16 blocks equally into the 4 baskets!", "Four! 16 ÷ 4 = 4 shields in every tower!", 38, 2, 0, "fair-share", 16, 4, 4, 16, 4, 4, [2, 3, 4, 8], 4, "master-6-8", "Dividing by 4", "division-fair-share", [])
	_p(_realm_host_puzzle_bank, "realm-four|master-6-8", "host-realm-four-master-6-8-v2", "Sixteen Minus Four", "host-realm-four", 16, "Sixteen", "Sixteen guards marched out, and 4 stayed behind to guard the gate.", "What is 16 - 4?", "Subtract 4 ones from 6 ones: 6 - 4 = 2, plus 10 makes 12!", "Twelve! 16 - 4 = 12 — super-rectangle Twelve joins in!", 36, 2, 0, "take-away", 16, 4, 12, 16, 1, 1, [10, 12, 14, 15], 12, "master-6-8", "Subtracting within 20", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-four|master-6-8", "host-realm-four-master-6-8-v3", "Four Rows of Five", "host-realm-four", 16, "Sixteen", "Four rows of 5 guard stones pave the courtyard bridge.", "What is 4 × 5?", "Count by fives 4 times: 5, 10, 15, 20!", "Twenty! 4 × 5 = 20 — fortress bridge secured!", 38, 2, 0, "array-grid", 4, 5, 20, 20, 4, 5, [16, 18, 20, 24], 20, "master-6-8", "Multiplying by 4", "multiplication-arrays", [])
	_p(_realm_host_puzzle_bank, "realm-five|explorer-2-4", "host-realm-five-explorer-2-4-v0", "Five Plus One Star", "host-realm-five", 15, "Fifteen", "Hush, agent Fifteen here! Let us count twinkling stars on the atoll.", "Five stars plus one more star make how many? What is 5 + 1?", "Start at 5 and count 1 more: 6!", "Six! 5 + 1 = 6 — stealthy and bright!", 22, 1, 0, "combine", 5, 1, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Adding to 5", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-five|explorer-2-4", "host-realm-five-explorer-2-4-v1", "Two High-Fives!", "host-realm-five", 15, "Fifteen", "Slap both gloves together: 5 stars on the left, 5 stars on the right!", "What is 5 + 5?", "Two fives make a whole ten!", "Ten! 5 + 5 = 10 — double high-five!", 24, 1, 0, "combine", 5, 5, 10, 10, 1, 1, [8, 9, 10], 10, "explorer-2-4", "Doubles of 5", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-five|explorer-2-4", "host-realm-five-explorer-2-4-v2", "Shooting Star Take-Away", "host-realm-five", 15, "Fifteen", "Seven starfish rested on the reef, and 2 swam into the tide.", "What is 7 - 2?", "Count back 2 from 7: 6, 5!", "Five! 7 - 2 = 5 — five-point starfish!", 24, 1, 0, "take-away", 7, 2, 5, 7, 1, 1, [4, 5, 6], 5, "explorer-2-4", "Subtraction within 10", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-five|explorer-2-4", "host-realm-five-explorer-2-4-v3", "Three and Two Step", "host-realm-five", 15, "Fifteen", "Three coral shells plus two pearl shells complete a small step!", "What is 3 + 2?", "Count all 5 blocks together!", "Five! 3 + 2 = 5 — mission accomplished!", 22, 1, 0, "combine", 3, 2, 5, 5, 1, 1, [3, 4, 5], 5, "explorer-2-4", "Addition to 5", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-five|builder-4-6", "host-realm-five-builder-4-6-v0", "Secret Code Ten Plus Five", "host-realm-five", 15, "Fifteen", "My step-squad code is simple: one Ten plus one Five!", "What is 10 + 5?", "One ten and 5 ones make fifteen!", "Fifteen! 10 + 5 = 15 — Super Special Secret Step Squad!", 30, 1, 15, "place-value", 10, 5, 15, 15, 1, 1, [13, 14, 15, 16], 15, "builder-4-6", "Place value 10 + 5", "place-value", [])
	_p(_realm_host_puzzle_bank, "realm-five|builder-4-6", "host-realm-five-builder-4-6-v1", "Halfway to Ten", "host-realm-five", 15, "Fifteen", "Five stars light up the top row of this 10-frame. Fill the bottom row!", "5 + ___ = 10. How many empty slots complete 10?", "Count the empty bottom row on the 10-frame!", "Five! 5 + 5 = 10 — the starlight frame is glowing!", 28, 1, 0, "ten-frame", 5, 5, 5, 10, 2, 5, [3, 4, 5, 6], 5, "builder-4-6", "Make 10", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-five|builder-4-6", "host-realm-five-builder-4-6-v2", "Fifteen Minus Five", "host-realm-five", 15, "Fifteen", "Start with 15 star badges and hand out 5 to the reef helpers.", "What is 15 - 5?", "Take away the 5 ones from 15 and only the 10 remains!", "Ten! 15 - 5 = 10 — ten badges left cleanly!", 30, 1, 0, "take-away", 15, 5, 10, 15, 1, 1, [8, 9, 10, 12], 10, "builder-4-6", "Subtracting ones from teens", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-five|builder-4-6", "host-realm-five-builder-4-6-v3", "Atoll Bond to Ten", "host-realm-five", 15, "Fifteen", "Ten shells split into 6 on one rock and a hidden group on the other.", "6 + ___ = 10. Find the missing part!", "Start at 6 and count up to 10: 7, 8, 9, 10!", "Four! 6 + 4 = 10 — you unlocked the shell bond!", 30, 1, 0, "number-bond", 6, 4, 4, 10, 1, 1, [3, 4, 5, 6], 4, "builder-4-6", "Number bonds to 10", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-five|master-6-8", "host-realm-five-master-6-8-v0", "Five by Three Array", "host-realm-five", 15, "Fifteen", "Five rows of 3 starlight lanterns line the secret pier!", "What is 5 × 3?", "Count by threes 5 times, or count by fives 3 times: 5, 10, 15!", "Fifteen! 5 × 3 = 15 — lanterns all aglow!", 36, 2, 15, "array-grid", 5, 3, 15, 15, 5, 3, [12, 15, 18, 20], 15, "master-6-8", "Multiplying by 5", "multiplication-arrays", [])
	_p(_realm_host_puzzle_bank, "realm-five|master-6-8", "host-realm-five-master-6-8-v1", "Share Fifteen Starfish", "host-realm-five", 15, "Fifteen", "Fifteen glowing starfish need to be placed equally into 3 tide pools!", "Share 15 blocks equally into 3 baskets. What is 15 ÷ 3?", "Deal 15 blocks evenly into the 3 baskets!", "Five! 15 ÷ 3 = 5 starfish in every pool!", 38, 2, 0, "fair-share", 15, 3, 5, 15, 3, 5, [3, 4, 5, 6], 5, "master-6-8", "Dividing 15 by 3", "division-fair-share", [])
	_p(_realm_host_puzzle_bank, "realm-five|master-6-8", "host-realm-five-master-6-8-v2", "Five Groups of Four", "host-realm-five", 15, "Fifteen", "Five star boats each carry 4 explorers across the lagoon.", "What is 5 × 4?", "Skip-count by fives 4 times: 5, 10, 15, 20!", "Twenty! 5 × 4 = 20 — smooth sailing!", 38, 2, 0, "array-grid", 5, 4, 20, 20, 5, 4, [15, 18, 20, 25], 20, "master-6-8", "Multiplying 5 × 4", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-five|master-6-8", "host-realm-five-master-6-8-v3", "Twenty Minus Five", "host-realm-five", 15, "Fifteen", "Twenty stars shone overhead, and 5 hid behind a cloud.", "What is 20 - 5?", "Count back by 5 from 20: 15!", "Fifteen! 20 - 5 = 15 — right back to Step Squad Fifteen!", 36, 2, 15, "take-away", 20, 5, 15, 20, 1, 1, [12, 14, 15, 16], 15, "master-6-8", "Subtraction from 20", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-six|explorer-2-4", "host-realm-six-explorer-2-4-v0", "Octoblock Double Four", "host-realm-six", 8, "Eight", "Octoblock, jump! I am Eight, and I brought dice games to Dice Kingdom!", "Four spots plus four spots equal how many? What is 4 + 4?", "Count all 8 blocks together!", "Eight! 4 + 4 = 8 — Octoblock power!", 22, 1, 8, "combine", 4, 4, 8, 8, 1, 1, [6, 7, 8], 8, "explorer-2-4", "Doubles to 8", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-six|explorer-2-4", "host-realm-six-explorer-2-4-v1", "Dice Six Plus Two", "host-realm-six", 8, "Eight", "A die rolled 6, and a mini die rolled 2!", "What is 6 + 2?", "Start at 6 and count up 2: 7, 8!", "Eight! 6 + 2 = 8 — what a super roll!", 24, 1, 8, "combine", 6, 2, 8, 8, 1, 1, [6, 7, 8], 8, "explorer-2-4", "Counting on +2", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-six|explorer-2-4", "host-realm-six-explorer-2-4-v2", "Eight Minus Two Legs", "host-realm-six", 8, "Eight", "Start with 8 dice blocks and take away 2 of them!", "What is 8 - 2?", "Count back 2 from 8: 7, 6!", "Six! 8 - 2 = 6 — a full six-face die!", 24, 1, 0, "take-away", 8, 2, 6, 8, 1, 1, [5, 6, 7], 6, "explorer-2-4", "Subtracting 2", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-six|explorer-2-4", "host-realm-six-explorer-2-4-v3", "Five and Three Roll", "host-realm-six", 8, "Eight", "One die shows 5 pips and the second die shows 3 pips!", "What is 5 + 3?", "Start at 5 and count 3 more: 6, 7, 8!", "Eight! 5 + 3 = 8 — eight mighty tentacles!", 24, 1, 8, "combine", 5, 3, 8, 8, 1, 1, [6, 7, 8], 8, "explorer-2-4", "Addition to 8", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-six|builder-4-6", "host-realm-six-builder-4-6-v0", "Octoblock Ten-Frame", "host-realm-six", 8, "Eight", "Eight blocks fill this 10-frame. How many more fill all 10 spots?", "8 + ___ = 10. Count the empty cells on the 10-frame!", "Look closely at the bottom right: 2 empty spots!", "Two! 8 + 2 = 10 — Octoblock reaches Ten!", 28, 1, 0, "ten-frame", 8, 2, 2, 10, 2, 5, [1, 2, 3, 4], 2, "builder-4-6", "Make 10", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-six|builder-4-6", "host-realm-six-builder-4-6-v1", "Eight Split Into Three and More", "host-realm-six", 8, "Eight", "My number 8 splits into 3 on one side and a mystery part on the other.", "3 + ___ = 8. Which missing number makes 8?", "Count up from 3 to 8: 4, 5, 6, 7, 8!", "Five! 3 + 5 = 8 — dice bond unlocked!", 30, 1, 0, "number-bond", 3, 5, 5, 8, 1, 1, [4, 5, 6, 7], 5, "builder-4-6", "Number bonds to 8", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-six|builder-4-6", "host-realm-six-builder-4-6-v2", "Ten Minus Two", "host-realm-six", 8, "Eight", "Ten dice stacked high, then 2 rolled off the board!", "What is 10 - 2?", "Since 8 + 2 = 10, taking away 2 leaves 8!", "Eight! 10 - 2 = 8 — Octoblock stands tall!", 28, 1, 8, "take-away", 10, 2, 8, 10, 1, 1, [6, 7, 8, 9], 8, "builder-4-6", "Subtracting from 10", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-six|builder-4-6", "host-realm-six-builder-4-6-v3", "Two Rows of Four", "host-realm-six", 8, "Eight", "Look at Octoblock standing in 2 neat rows of 4!", "2 rows of 4 blocks each. What is 2 × 4?", "Add 4 + 4 to count both rows!", "Eight! 2 × 4 = 8 — sleek rectangle power!", 30, 1, 8, "array-grid", 2, 4, 8, 8, 2, 4, [6, 8, 10, 12], 8, "builder-4-6", "Multiplication 2 × 4", "multiplication-arrays", [])
	_p(_realm_host_puzzle_bank, "realm-six|master-6-8", "host-realm-six-master-6-8-v0", "Two Rows of Eight", "host-realm-six", 8, "Eight", "Two Octoblocks march side by side: 2 rows of 8 blocks!", "What is 2 × 8?", "Double 8: 8 + 8 = 16!", "Sixteen! 2 × 8 = 16 — double Octoblock power!", 36, 2, 0, "array-grid", 2, 8, 16, 16, 2, 8, [12, 14, 16, 18], 16, "master-6-8", "Multiplying by 8", "multiplication-arrays", [])
	_p(_realm_host_puzzle_bank, "realm-six|master-6-8", "host-realm-six-master-6-8-v1", "Split Sixteen Into Two", "host-realm-six", 8, "Eight", "Sixteen dice tokens need to be shared equally into 2 treasure chests!", "Share 16 blocks equally into 2 baskets. What is 16 ÷ 2?", "Half of 16 is the same as splitting two eights!", "Eight! 16 ÷ 2 = 8 tokens in each chest!", 38, 2, 8, "fair-share", 16, 2, 8, 16, 2, 8, [6, 7, 8, 9], 8, "master-6-8", "Dividing 16 by 2", "division-fair-share", [])
	_p(_realm_host_puzzle_bank, "realm-six|master-6-8", "host-realm-six-master-6-8-v2", "Fourteen Minus Six", "host-realm-six", 8, "Eight", "Fourteen dice blocks rolled out, and 6 were tucked into a box.", "What is 14 - 6?", "Subtract 4 to reach 10, then subtract 2 more to get 8!", "Eight! 14 - 6 = 8 — Octoblock cheers!", 38, 2, 8, "take-away", 14, 6, 8, 14, 1, 1, [6, 7, 8, 9], 8, "master-6-8", "Subtraction within 20", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-six|master-6-8", "host-realm-six-master-6-8-v3", "Eight Plus Six", "host-realm-six", 8, "Eight", "Combine Octoblock 8 with Six the dice champion!", "What is 8 + 6?", "Take 2 from 6 to turn 8 into 10, plus 4 left over makes 14!", "Fourteen! 8 + 6 = 14 — double seven rainbow team!", 36, 2, 0, "combine", 8, 6, 14, 14, 1, 1, [12, 13, 14, 15], 14, "master-6-8", "Bridging 10", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-seven|explorer-2-4", "host-realm-seven-explorer-2-4-v0", "Six Plus One Rainbow", "host-realm-seven", 17, "Seventeen", "Hello artist! I am Seventeen, and I love painting 17 rainbow swirls!", "Six paint jars plus one more make all the rainbow colors. What is 6 + 1?", "One more than 6 is 7!", "Seven! 6 + 1 = 7 rainbow colors!", 22, 1, 0, "combine", 6, 1, 7, 7, 1, 1, [5, 6, 7], 7, "explorer-2-4", "Adding 1 to 6", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-seven|explorer-2-4", "host-realm-seven-explorer-2-4-v1", "Five and Two Paintbrushes", "host-realm-seven", 17, "Seventeen", "I hold 5 brushes on one tray and 2 brushes on the other.", "What is 5 + 2?", "Start at 5 and count up 2: 6, 7!", "Seven! 5 + 2 = 7 — colorful strokes!", 24, 1, 0, "combine", 5, 2, 7, 7, 1, 1, [5, 6, 7], 7, "explorer-2-4", "Addition to 7", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-seven|explorer-2-4", "host-realm-seven-explorer-2-4-v2", "Eight Minus One Cloud", "host-realm-seven", 17, "Seventeen", "Eight paint pots stood on the easel, and 1 tipped over cleanly.", "What is 8 - 1?", "Count 1 step back from 8!", "Seven! 8 - 1 = 7 — lucky rainbow Seven!", 24, 1, 0, "take-away", 8, 1, 7, 8, 1, 1, [5, 6, 7], 7, "explorer-2-4", "One less within 10", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-seven|explorer-2-4", "host-realm-seven-explorer-2-4-v3", "Four and Three Colors", "host-realm-seven", 17, "Seventeen", "Four warm colors plus three cool colors fill my rainbow palette!", "What is 4 + 3?", "Count all 7 blocks across both trays!", "Seven! 4 + 3 = 7 — ready to paint the sky!", 24, 1, 0, "combine", 4, 3, 7, 7, 1, 1, [6, 7, 8], 7, "explorer-2-4", "Addition to 7", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-seven|builder-4-6", "host-realm-seven-builder-4-6-v0", "Ten and Seven Make Me!", "host-realm-seven", 17, "Seventeen", "I am Seventeen — painted from one bright Ten and one lucky Seven!", "What is 10 + 7?", "Put 1 ten and 7 ones together to get seventeen!", "Seventeen! 10 + 7 = 17 — time to paint 17 stars!", 30, 1, 17, "place-value", 10, 7, 17, 17, 1, 1, [15, 16, 17, 18], 17, "builder-4-6", "Place value 10 + 7", "place-value", [])
	_p(_realm_host_puzzle_bank, "realm-seven|builder-4-6", "host-realm-seven-builder-4-6-v1", "Seven on a Ten-Frame", "host-realm-seven", 17, "Seventeen", "Seven rainbow gems shine on this 10-frame. How many more make 10?", "7 + ___ = 10. Count the empty slots!", "Count the 3 empty spots on the bottom right!", "Three! 7 + 3 = 10 — bright rainbow bond!", 28, 1, 0, "ten-frame", 7, 3, 3, 10, 2, 5, [2, 3, 4, 5], 3, "builder-4-6", "Make 10", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-seven|builder-4-6", "host-realm-seven-builder-4-6-v2", "Seventeen Minus Seven", "host-realm-seven", 17, "Seventeen", "If 7 rainbow colors take a bow and leave Seventeen, who stays behind?", "What is 17 - 7?", "Take away the 7 ones from 17, leaving the Ten!", "Ten! 17 - 7 = 10 — a crisp white Ten!", 30, 1, 0, "take-away", 17, 7, 10, 17, 1, 1, [8, 9, 10, 11], 10, "builder-4-6", "Teen subtraction", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-seven|builder-4-6", "host-realm-seven-builder-4-6-v3", "Rainbow Bond to Seven", "host-realm-seven", 17, "Seventeen", "Seven gemstones split into 4 on one brush and a hidden pair on the other.", "4 + ___ = 7. What is the missing part?", "Start at 4 and count up to 7: 5, 6, 7!", "Three! 4 + 3 = 7 — artistic perfection!", 28, 1, 0, "number-bond", 4, 3, 3, 7, 1, 1, [2, 3, 4, 5], 3, "builder-4-6", "Number bonds to 7", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-seven|master-6-8", "host-realm-seven-master-6-8-v0", "Seventeen Minus Ten", "host-realm-seven", 17, "Seventeen", "Take Ten away from my 17 blocks to see my lucky rainbow part!", "What is 17 - 10?", "17 is 10 + 7, so removing 10 leaves 7!", "Seven! 17 - 10 = 7 — lucky rainbow Seven!", 36, 2, 0, "take-away", 17, 10, 7, 17, 1, 1, [6, 7, 8, 9], 7, "master-6-8", "Place value subtraction", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-seven|master-6-8", "host-realm-seven-master-6-8-v1", "Share Fourteen Rainbows", "host-realm-seven", 17, "Seventeen", "Fourteen rainbow banners are split evenly into 2 sanctuary tents!", "Share 14 blocks equally into 2 baskets. What is 14 ÷ 2?", "Deal 14 blocks equally into 2 baskets — double 7 makes 14!", "Seven! 14 ÷ 2 = 7 banners in each tent!", 38, 2, 0, "fair-share", 14, 2, 7, 14, 2, 7, [5, 6, 7, 8], 7, "master-6-8", "Dividing by 2", "division-fair-share", [])
	_p(_realm_host_puzzle_bank, "realm-seven|master-6-8", "host-realm-seven-master-6-8-v2", "Eleven Plus Six", "host-realm-seven", 17, "Seventeen", "Football fan Eleven teamed up with Dice Six to paint a mural!", "What is 11 + 6?", "Keep the 1 ten, and add the ones: 1 + 6 = 7, so 10 + 7 = 17!", "Seventeen! 11 + 6 = 17 — masterpiece complete!", 38, 2, 17, "combine", 11, 6, 17, 17, 1, 1, [15, 16, 17, 18], 17, "master-6-8", "Adding within 20", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-seven|master-6-8", "host-realm-seven-master-6-8-v3", "Twenty Minus Three", "host-realm-seven", 17, "Seventeen", "Twenty paint tubes arrived, and we already used 3 of them!", "What is 20 - 3?", "Count back 3 from 20: 19, 18, 17!", "Seventeen! 20 - 3 = 17 — seventeen bright colors!", 38, 2, 17, "take-away", 20, 3, 17, 20, 1, 1, [15, 16, 17, 18], 17, "master-6-8", "Subtraction from 20", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-ten|explorer-2-4", "host-realm-ten-explorer-2-4-v0", "Nine Plus One Launch", "host-realm-ten", 20, "Twenty", "Two tens are better than one! I am Twenty, captain of Rocket Outpost!", "Nine boosters plus one final booster make a full Ten! What is 9 + 1?", "Count 1 more after 9: 10!", "Ten! 9 + 1 = 10 — rocket blast-off!", 22, 1, 0, "combine", 9, 1, 10, 10, 1, 1, [8, 9, 10], 10, "explorer-2-4", "Making 10", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-ten|explorer-2-4", "host-realm-ten-explorer-2-4-v1", "Two Rocket Gloves", "host-realm-ten", 20, "Twenty", "Five fuel cells on the left wing, 5 fuel cells on the right wing!", "What is 5 + 5?", "Two fives combine to make 10!", "Ten! 5 + 5 = 10 — rockets fueled!", 24, 1, 0, "combine", 5, 5, 10, 10, 1, 1, [8, 9, 10], 10, "explorer-2-4", "Doubles to 10", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-ten|explorer-2-4", "host-realm-ten-explorer-2-4-v2", "Rocket Countdown", "host-realm-ten", 20, "Twenty", "Ten rocket tiles stand on the pad, then 1 detaches for orbit.", "What is 10 - 1?", "Count 1 step backward from 10: 9!", "Nine! 10 - 1 = 9 — smooth countdown!", 24, 1, 0, "take-away", 10, 1, 9, 10, 1, 1, [7, 8, 9], 9, "explorer-2-4", "Countdown from 10", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-ten|explorer-2-4", "host-realm-ten-explorer-2-4-v3", "Seven Plus Three Boosters", "host-realm-ten", 20, "Twenty", "Seven silver blocks and three red blocks lock together!", "What is 7 + 3?", "Start at 7 and count up 3: 8, 9, 10!", "Ten! 7 + 3 = 10 — all thrusters ready!", 24, 1, 0, "combine", 7, 3, 10, 10, 1, 1, [8, 9, 10], 10, "explorer-2-4", "Bonds to 10", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-ten|builder-4-6", "host-realm-ten-builder-4-6-v0", "Two Tens Make Twenty!", "host-realm-ten", 20, "Twenty", "Put Ten together with another Ten and you get dancing Twenty!", "What is 10 + 10?", "Two tens equal twenty!", "Twenty! 10 + 10 = 20 — two tens Tango time!", 32, 1, 20, "combine", 10, 10, 20, 20, 1, 1, [16, 18, 20, 22], 20, "builder-4-6", "Adding tens", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-ten|builder-4-6", "host-realm-ten-builder-4-6-v1", "Twenty Minus Ten", "host-realm-ten", 20, "Twenty", "Start with 20 rocket blocks and launch one Ten stage into space!", "What is 20 - 10?", "Two tens take away one ten leaves 1 ten!", "Ten! 20 - 10 = 10 — clean stage separation!", 30, 1, 0, "take-away", 20, 10, 10, 20, 1, 1, [8, 10, 12, 15], 10, "builder-4-6", "Subtracting tens", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-ten|builder-4-6", "host-realm-ten-builder-4-6-v2", "One Rocket Plus Nine", "host-realm-ten", 20, "Twenty", "Only 1 block is inside this 10-frame. How many more fill the rocket?", "1 + ___ = 10. Count the empty slots in the 10-frame!", "Ten minus 1 empty spot leaves 9!", "Nine! 1 + 9 = 10 — rocket frame charged!", 28, 1, 0, "ten-frame", 1, 9, 9, 10, 2, 5, [7, 8, 9, 10], 9, "builder-4-6", "Make 10", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-ten|builder-4-6", "host-realm-ten-builder-4-6-v3", "Partner Ten to Twenty", "host-realm-ten", 20, "Twenty", "Twenty splits evenly with 10 on the left side. What goes on the right?", "10 + ___ = 20. Find the missing part to make 20!", "How many more do you add to 10 to reach 20?", "Ten! 10 + 10 = 20 — perfect rocket balance!", 32, 1, 0, "number-bond", 10, 10, 10, 20, 1, 1, [8, 10, 12, 15], 10, "builder-4-6", "Bonds to 20", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-ten|master-6-8", "host-realm-ten-master-6-8-v0", "Two Rows of Ten", "host-realm-ten", 20, "Twenty", "Look at our rocket fleet lined up in 2 rows of 10!", "What is 2 × 10?", "Count by tens 2 times: 10, 20!", "Twenty! 2 × 10 = 20 — full fleet ready!", 38, 2, 20, "array-grid", 2, 10, 20, 20, 2, 10, [15, 18, 20, 25], 20, "master-6-8", "Multiplying by 10", "multiplication-arrays", [])
	_p(_realm_host_puzzle_bank, "realm-ten|master-6-8", "host-realm-ten-master-6-8-v1", "Share Twenty Rocket Cores", "host-realm-ten", 20, "Twenty", "Twenty star cores must power 4 rocket bays equally!", "Share 20 blocks equally into 4 baskets. What is 20 ÷ 4?", "Deal 20 blocks evenly across 4 baskets — 4 × 5 = 20!", "Five! 20 ÷ 4 = 5 cores per rocket bay!", 38, 2, 0, "fair-share", 20, 4, 5, 20, 4, 5, [4, 5, 6, 10], 5, "master-6-8", "Dividing 20 by 4", "division-fair-share", [])
	_p(_realm_host_puzzle_bank, "realm-ten|master-6-8", "host-realm-ten-master-6-8-v2", "Twenty Minus Six", "host-realm-ten", 20, "Twenty", "Twenty moon rocks were gathered, and 6 went into the rover.", "What is 20 - 6?", "Since 10 - 6 = 4, 20 - 6 equals 14!", "Fourteen! 20 - 6 = 14 — out-of-this-world math!", 38, 2, 0, "take-away", 20, 6, 14, 20, 1, 1, [12, 13, 14, 16], 14, "master-6-8", "Subtracting from 20", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-ten|master-6-8", "host-realm-ten-master-6-8-v3", "Twelve Plus Eight", "host-realm-ten", 20, "Twenty", "Super-rectangle Twelve teamed up with Octoblock Eight for liftoff!", "What is 12 + 8?", "Add the ones first: 2 + 8 = 10, plus the 10 from 12 makes 20!", "Twenty! 12 + 8 = 20 — welcome to orbital Twenty!", 38, 2, 20, "combine", 12, 8, 20, 20, 1, 1, [18, 19, 20, 21], 20, "master-6-8", "Adding to 20", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-twelve|explorer-2-4", "host-realm-twelve-explorer-2-4-v0", "Double Six Array", "host-realm-twelve", 18, "Eighteen", "Zoom! Welcome to Array Gardens! I am Eighteen, master of speedy shapes!", "Six garden tiles plus six more tiles make how many? What is 6 + 6?", "Count all 12 tiles across both groups of 6!", "Twelve! 6 + 6 = 12 — two sixes make super Twelve!", 24, 1, 0, "combine", 6, 6, 12, 12, 1, 1, [10, 11, 12], 12, "explorer-2-4", "Doubles to 12", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-twelve|explorer-2-4", "host-realm-twelve-explorer-2-4-v1", "Nine Plus Three Hedge", "host-realm-twelve", 18, "Eighteen", "Nine flowers in the tall bed, plus 3 flowers by the path!", "What is 9 + 3?", "Start at 9 and count 3 more: 10, 11, 12!", "Twelve! 9 + 3 = 12 — neat garden rectangle!", 24, 1, 0, "combine", 9, 3, 12, 12, 1, 1, [10, 11, 12], 12, "explorer-2-4", "Adding to 12", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-twelve|explorer-2-4", "host-realm-twelve-explorer-2-4-v2", "Ten Plus Two Row", "host-realm-twelve", 18, "Eighteen", "One tall Ten tree plus 2 flower cubes stand at the garden gate!", "What is 10 + 2?", "Ten and 2 more make twelve!", "Twelve! 10 + 2 = 12 — welcome to Array Gardens!", 24, 1, 0, "place-value", 10, 2, 12, 12, 1, 1, [10, 11, 12], 12, "explorer-2-4", "Place value 10 + 2", "place-value", [])
	_p(_realm_host_puzzle_bank, "realm-twelve|explorer-2-4", "host-realm-twelve-explorer-2-4-v3", "Twelve Minus Two", "host-realm-twelve", 18, "Eighteen", "Twelve garden lanterns glowed, and 2 were carried indoors.", "What is 12 - 2?", "Take away the 2 ones from 12, leaving 10!", "Ten! 12 - 2 = 10 — ten glowing lanterns!", 24, 1, 0, "take-away", 12, 2, 10, 12, 1, 1, [8, 9, 10], 10, "explorer-2-4", "Subtracting ones from 12", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-twelve|builder-4-6", "host-realm-twelve-builder-4-6-v0", "Ten Plus Eight Equals Eighteen!", "host-realm-twelve", 18, "Eighteen", "I am Eighteen — built from one speedy Ten and one Octoblock Eight!", "What is 10 + 8?", "Put 1 ten and 8 ones together: eighteen!", "Eighteen! 10 + 8 = 18 — ready to zoom in rectangles!", 30, 1, 18, "place-value", 10, 8, 18, 18, 1, 1, [16, 17, 18, 19], 18, "builder-4-6", "Place value 10 + 8", "place-value", [])
	_p(_realm_host_puzzle_bank, "realm-twelve|builder-4-6", "host-realm-twelve-builder-4-6-v1", "Two Nines Race", "host-realm-twelve", 18, "Eighteen", "Two square Nines race down the garden track side by side!", "What is 9 + 9?", "9 + 9 is 1 less than 10 + 9, or 10 + 8 = 18!", "Eighteen! 9 + 9 = 18 — blazing speed!", 32, 1, 18, "combine", 9, 9, 18, 18, 1, 1, [16, 17, 18, 20], 18, "builder-4-6", "Doubles to 18", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-twelve|builder-4-6", "host-realm-twelve-builder-4-6-v2", "Eighteen Minus Eight", "host-realm-twelve", 18, "Eighteen", "Start with 18 garden tiles and take away 8 of them!", "What is 18 - 8?", "Remove the 8 ones from 18 to leave 10!", "Ten! 18 - 8 = 10 — clean ten-block garden bed!", 30, 1, 0, "take-away", 18, 8, 10, 18, 1, 1, [8, 9, 10, 12], 10, "builder-4-6", "Teen subtraction", "add-sub", [])
	_p(_realm_host_puzzle_bank, "realm-twelve|builder-4-6", "host-realm-twelve-builder-4-6-v3", "Twelve Plus What Makes Eighteen?", "host-realm-twelve", 18, "Eighteen", "Eighteen garden steps split into 12 on one terrace and the rest on top.", "12 + ___ = 18. Find the missing part!", "Count on from 12 to 18: 13, 14, 15, 16, 17, 18!", "Six! 12 + 6 = 18 — rectangle harmony!", 32, 1, 0, "number-bond", 12, 6, 6, 18, 1, 1, [4, 5, 6, 8], 6, "builder-4-6", "Number bonds to 18", "bonds-to-10", [])
	_p(_realm_host_puzzle_bank, "realm-twelve|master-6-8", "host-realm-twelve-master-6-8-v0", "Three by Six Racer", "host-realm-twelve", 18, "Eighteen", "Watch me reshape into 3 sleek rows of 6 blocks!", "What is 3 × 6?", "Add 6 + 6 + 6 to count all 3 rows!", "Eighteen! 3 × 6 = 18 — fastest rectangle on the track!", 38, 2, 18, "array-grid", 3, 6, 18, 18, 3, 6, [15, 16, 18, 21], 18, "master-6-8", "Multiplying 3 × 6", "multiplication-arrays", [])
	_p(_realm_host_puzzle_bank, "realm-twelve|master-6-8", "host-realm-twelve-master-6-8-v1", "Share Eighteen Seeds Into Six", "host-realm-twelve", 18, "Eighteen", "Eighteen flower bulbs must be divided equally into 6 garden planters!", "Share 18 blocks equally into 6 baskets. What is 18 ÷ 6?", "Deal all 18 blocks evenly into the 6 baskets!", "Three! 18 ÷ 6 = 3 bulbs per planter!", 40, 2, 0, "fair-share", 18, 6, 3, 18, 6, 3, [2, 3, 4, 6], 3, "master-6-8", "Dividing 18 by 6", "division-fair-share", [])
	_p(_realm_host_puzzle_bank, "realm-twelve|master-6-8", "host-realm-twelve-master-6-8-v2", "Two Rows of Nine", "host-realm-twelve", 18, "Eighteen", "Now I flatten into 2 super-long rows of 9 blocks!", "What is 2 × 9?", "Double 9: 9 + 9 = 18!", "Eighteen! 2 × 9 = 18 — another super-rectangle!", 38, 2, 18, "array-grid", 2, 9, 18, 18, 2, 9, [14, 16, 18, 20], 18, "master-6-8", "Multiplying 2 × 9", "multiplication-arrays", [])
	_p(_realm_host_puzzle_bank, "realm-twelve|master-6-8", "host-realm-twelve-master-6-8-v3", "Eighteen Minus Nine", "host-realm-twelve", 18, "Eighteen", "Half of Eighteen marches away to race the upper track!", "What is 18 - 9?", "Since 9 + 9 = 18, taking away 9 leaves 9!", "Nine! 18 - 9 = 9 — right down the middle!", 38, 2, 0, "take-away", 18, 9, 9, 18, 1, 1, [7, 8, 9, 10], 9, "master-6-8", "Halving and subtraction", "add-sub", [])

func _init_realm_chest_puzzles() -> void:
	_p(_realm_chest_puzzle_bank, "realm-one|explorer-2-4", "realm-chest-one-explorer-2-4-v0", "One's Meadow Chest Lock", "realm-chest-one", 1, "Meadow Trophy Chest", "A sparkling chest hides behind the clover! Solve the lock to open it!", "One glowing gem plus two more gems unlock the clasp. What is 1 + 2?", "Start at 1 and count 2 more: 2, 3!", "Three! 1 + 2 = 3 — the Meadow Isle chest pops open!", 40, 3, 3, "combine", 1, 2, 3, 3, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Adding 1 + 2", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-one|explorer-2-4", "realm-chest-one-explorer-2-4-v1", "Four Minus One Clasp", "realm-chest-one", 1, "Meadow Trophy Chest", "Four golden keys guard the chest, and 1 spins into the keyhole.", "What is 4 - 1?", "Step back 1 from 4: 3!", "Three! 4 - 1 = 3 — treasure unlocked!", 40, 3, 0, "take-away", 4, 1, 3, 4, 1, 1, [1, 2, 3], 3, "explorer-2-4", "Subtracting 1", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-one|builder-4-6", "realm-chest-one-builder-4-6-v0", "One-to-Ten Chest Lock", "realm-chest-one", 1, "Meadow Trophy Chest", "Only 1 block sits in this treasure 10-frame. Fill the rest to unlock!", "1 + ___ = 10. How many empty slots complete 10?", "Take 1 away from 10 to count the empty spaces: 9!", "Nine! 1 + 9 = 10 — golden chest unlocked!", 55, 4, 9, "ten-frame", 1, 9, 9, 10, 2, 5, [7, 8, 9, 10], 9, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_realm_chest_puzzle_bank, "realm-one|builder-4-6", "realm-chest-one-builder-4-6-v1", "Meadow Key Subtraction", "realm-chest-one", 1, "Meadow Trophy Chest", "Eight meadow coins shone on the lid, and 3 slipped inside.", "What is 8 - 3?", "Count back 3 from 8: 7, 6, 5!", "Five! 8 - 3 = 5 — crisp and clear!", 55, 4, 0, "take-away", 8, 3, 5, 8, 1, 1, [4, 5, 6, 7], 5, "builder-4-6", "Subtraction within 10", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-one|master-6-8", "realm-chest-one-master-6-8-v0", "Identity Hero Lock", "realm-chest-one", 1, "Meadow Trophy Chest", "Anything times One stays itself! Unlock the chest with identity power.", "What is 1 × 9?", "One group of 9 blocks is just 9!", "Nine! 1 × 9 = 9 — Number One magic!", 70, 5, 9, "array-grid", 1, 9, 9, 9, 1, 9, [1, 8, 9, 10], 9, "master-6-8", "Multiplying by 1", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-one|master-6-8", "realm-chest-one-master-6-8-v1", "Fourteen Minus Five", "realm-chest-one", 1, "Meadow Trophy Chest", "Fourteen emerald blocks guard the clasp; slide 5 away to open!", "What is 14 - 5?", "Subtract 4 down to 10, then subtract 1 more to reach 9!", "Nine! 14 - 5 = 9 — treasure claimed!", 70, 5, 0, "take-away", 14, 5, 9, 14, 1, 1, [7, 8, 9, 10], 9, "master-6-8", "Subtraction within 20", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-three|explorer-2-4", "realm-chest-three-explorer-2-4-v0", "Juggler Trio Chest", "realm-chest-three", 3, "Circus Big Top Chest", "Two circus bells plus 1 more bell chime to unlock the chest!", "What is 2 + 1?", "Count up 1 from 2: 3!", "Three! 2 + 1 = 3 — Look at Three!", 40, 3, 3, "combine", 2, 1, 3, 3, 1, 1, [2, 3, 4], 3, "explorer-2-4", "Making 3", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-three|explorer-2-4", "realm-chest-three-explorer-2-4-v1", "Three Plus Two Balls", "realm-chest-three", 3, "Circus Big Top Chest", "Three yellow juggling balls meet 2 blue balls by the chest!", "What is 3 + 2?", "Start at 3 and count 2 more: 4, 5!", "Five! 3 + 2 = 5 — juggling treasure found!", 40, 3, 0, "combine", 3, 2, 5, 5, 1, 1, [4, 5, 6], 5, "explorer-2-4", "Addition to 5", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-three|builder-4-6", "realm-chest-three-builder-4-6-v0", "Three Plus Six Square", "realm-chest-three", 3, "Circus Big Top Chest", "Three circus rings join 6 hoops atop the treasure lid!", "What is 3 + 6?", "Start at the bigger number 6 and count up 3: 7, 8, 9!", "Nine! 3 + 6 = 9 — square chest unlocked!", 55, 4, 9, "combine", 3, 6, 9, 9, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "Addition within 10", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-three|builder-4-6", "realm-chest-three-builder-4-6-v1", "Three-to-Ten Chest Frame", "realm-chest-three", 3, "Circus Big Top Chest", "Three yellow blocks sit on the 10-frame clasp.", "3 + ___ = 10. How many more make 10?", "Count the empty slots: 7!", "Seven! 3 + 7 = 10 — circus chest flies open!", 55, 4, 0, "ten-frame", 3, 7, 7, 10, 2, 5, [5, 6, 7, 8], 7, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_realm_chest_puzzle_bank, "realm-three|master-6-8", "realm-chest-three-master-6-8-v0", "Three by Four Circus Box", "realm-chest-three", 3, "Circus Big Top Chest", "The lock shows 3 rows of 4 juggling tokens!", "What is 3 × 4?", "Skip-count by threes 4 times: 3, 6, 9, 12!", "Twelve! 3 × 4 = 12 — grand circus array!", 70, 5, 12, "array-grid", 3, 4, 12, 12, 3, 4, [9, 12, 15, 16], 12, "master-6-8", "Multiplying 3 × 4", "multiplication-arrays", [])
	_p(_realm_chest_puzzle_bank, "realm-three|master-6-8", "realm-chest-three-master-6-8-v1", "Share Twelve Coins in Three", "realm-chest-three", 3, "Circus Big Top Chest", "Divide 12 treasure coins evenly into 3 circus hats!", "Share 12 blocks equally into 3 baskets. What is 12 ÷ 3?", "Deal 12 blocks equally across 3 baskets!", "Four! 12 ÷ 3 = 4 coins in every hat!", 70, 5, 0, "fair-share", 12, 3, 4, 12, 3, 4, [3, 4, 5, 6], 4, "master-6-8", "Dividing by 3", "division-fair-share", [])
	_p(_realm_chest_puzzle_bank, "realm-four|explorer-2-4", "realm-chest-four-explorer-2-4-v0", "Square Pair Lock", "realm-chest-four", 4, "Square Bastion Chest", "Two sturdy square tiles plus 2 more form the fortress clasp!", "What is 2 + 2?", "Count both pairs: 1, 2, 3, 4!", "Four! 2 + 2 = 4 — square lock unlocked!", 40, 3, 4, "combine", 2, 2, 4, 4, 1, 1, [2, 3, 4], 4, "explorer-2-4", "Doubles to 4", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-four|explorer-2-4", "realm-chest-four-explorer-2-4-v1", "Five Minus One Corner", "realm-chest-four", 4, "Square Bastion Chest", "Five blocks stacked by the gate; remove 1 to leave a neat 4!", "What is 5 - 1?", "One less than 5 is 4!", "Four! 5 - 1 = 4 — solid fortress chest!", 40, 3, 0, "take-away", 5, 1, 4, 5, 1, 1, [3, 4, 5], 4, "explorer-2-4", "Subtracting 1", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-four|builder-4-6", "realm-chest-four-builder-4-6-v0", "Square Bond to Ten", "realm-chest-four", 4, "Square Bastion Chest", "Ten golden bricks split into 4 on the left side of the chest lock.", "4 + ___ = 10. Find the missing part!", "Start at 4 and count up to 10: 6!", "Six! 4 + 6 = 10 — the square lock clicks open!", 55, 4, 0, "number-bond", 4, 6, 6, 10, 1, 1, [4, 5, 6, 7], 6, "builder-4-6", "Number bonds to 10", "bonds-to-10", [])
	_p(_realm_chest_puzzle_bank, "realm-four|builder-4-6", "realm-chest-four-builder-4-6-v1", "Twelve Minus Four", "realm-chest-four", 4, "Square Bastion Chest", "Twelve fortress rivets held the lid, and 4 unscrewed cleanly.", "What is 12 - 4?", "Take away 2 to hit 10, then 2 more to hit 8!", "Eight! 12 - 4 = 8 — Octoblock springs the chest!", 55, 4, 8, "take-away", 12, 4, 8, 12, 1, 1, [6, 7, 8, 9], 8, "builder-4-6", "Subtraction within 20", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-four|master-6-8", "realm-chest-four-master-6-8-v0", "Four Rows of Three", "realm-chest-four", 4, "Square Bastion Chest", "Arrange 4 fortress rows of 3 blocks to pop the master seal!", "What is 4 × 3?", "Count by fours 3 times: 4, 8, 12!", "Twelve! 4 × 3 = 12 — super-rectangle reward!", 70, 5, 12, "array-grid", 4, 3, 12, 12, 4, 3, [8, 12, 16, 20], 12, "master-6-8", "Multiplying 4 × 3", "multiplication-arrays", [])
	_p(_realm_chest_puzzle_bank, "realm-four|master-6-8", "realm-chest-four-master-6-8-v1", "Share Twenty Fortress Gems", "realm-chest-four", 4, "Square Bastion Chest", "Twenty square gems share evenly into 4 chests!", "Share 20 blocks equally into 4 baskets. What is 20 ÷ 4?", "Deal 20 blocks evenly across 4 baskets!", "Five! 20 ÷ 4 = 5 gems in every corner chest!", 70, 5, 0, "fair-share", 20, 4, 5, 20, 4, 5, [4, 5, 6, 8], 5, "master-6-8", "Dividing by 4", "division-fair-share", [])
	_p(_realm_chest_puzzle_bank, "realm-five|explorer-2-4", "realm-chest-five-explorer-2-4-v0", "High-Five Pearl Lock", "realm-chest-five", 5, "Starlight Encore Chest", "Four star pearls plus 1 more pearl open the reef chest!", "What is 4 + 1?", "One more than 4 is 5!", "Five! 4 + 1 = 5 — high five!", 40, 3, 5, "combine", 4, 1, 5, 5, 1, 1, [3, 4, 5], 5, "explorer-2-4", "Making 5", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-five|explorer-2-4", "realm-chest-five-explorer-2-4-v1", "Six Minus One Wave", "realm-chest-five", 5, "Starlight Encore Chest", "Six seashells rested by the tide; 1 floated out to sea.", "What is 6 - 1?", "Count back 1 from 6: 5!", "Five! 6 - 1 = 5 — starlight treasure!", 40, 3, 0, "take-away", 6, 1, 5, 6, 1, 1, [4, 5, 6], 5, "explorer-2-4", "One less within 6", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-five|builder-4-6", "realm-chest-five-builder-4-6-v0", "Five Plus Four Stars", "realm-chest-five", 5, "Starlight Encore Chest", "A high-five of 5 stars meets 4 more stars on the atoll chest!", "What is 5 + 4?", "Start at 5 and count up 4: 6, 7, 8, 9!", "Nine! 5 + 4 = 9 — chest lid swings open!", 55, 4, 0, "combine", 5, 4, 9, 9, 1, 1, [7, 8, 9, 10], 9, "builder-4-6", "Addition within 10", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-five|builder-4-6", "realm-chest-five-builder-4-6-v1", "Ten Minus Five", "realm-chest-five", 5, "Starlight Encore Chest", "Ten glowing gems sit on the clasp; lift 5 away to see who stays!", "What is 10 - 5?", "Half of 10 is 5!", "Five! 10 - 5 = 5 — Five unlocks the vault!", 55, 4, 5, "take-away", 10, 5, 5, 10, 1, 1, [3, 4, 5, 6], 5, "builder-4-6", "Halves of 10", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-five|master-6-8", "realm-chest-five-master-6-8-v0", "Five by Two Starlight Array", "realm-chest-five", 5, "Starlight Encore Chest", "Five rows of 2 starlight crystals shine on this coral lock!", "What is 5 × 2?", "Skip-count by twos 5 times: 2, 4, 6, 8, 10!", "Ten! 5 × 2 = 10 — crystal treasure claimed!", 70, 5, 10, "array-grid", 5, 2, 10, 10, 5, 2, [8, 10, 12, 15], 10, "master-6-8", "Multiplying 5 × 2", "multiplication-arrays", [])
	_p(_realm_chest_puzzle_bank, "realm-five|master-6-8", "realm-chest-five-master-6-8-v1", "Share Fifteen Reef Pearls", "realm-chest-five", 5, "Starlight Encore Chest", "Divide 15 glowing pearls equally into 5 oyster shells!", "Share 15 blocks equally into 5 baskets. What is 15 ÷ 5?", "Deal 15 blocks evenly into the 5 baskets!", "Three! 15 ÷ 5 = 3 pearls per shell!", 70, 5, 0, "fair-share", 15, 5, 3, 15, 5, 3, [2, 3, 4, 5], 3, "master-6-8", "Dividing by 5", "division-fair-share", [])
	_p(_realm_chest_puzzle_bank, "realm-six|explorer-2-4", "realm-chest-six-explorer-2-4-v0", "Double Three Dice Lock", "realm-chest-six", 6, "Dice Vault Chest", "Two dice both rolled 3! Add them up to unlock the Dice Kingdom chest!", "What is 3 + 3?", "Count all pips on both dice: 6!", "Six! 3 + 3 = 6 — roll-out Six!", 40, 3, 6, "combine", 3, 3, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Doubles to 6", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-six|explorer-2-4", "realm-chest-six-explorer-2-4-v1", "Five Plus One Roll", "realm-chest-six", 6, "Dice Vault Chest", "Roll 5, then nudge 1 more pip to reach 6!", "What is 5 + 1?", "One more than 5 is 6!", "Six! 5 + 1 = 6 — top dice roll!", 40, 3, 6, "combine", 5, 1, 6, 6, 1, 1, [4, 5, 6], 6, "explorer-2-4", "Making 6", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-six|builder-4-6", "realm-chest-six-builder-4-6-v0", "Six-to-Ten Dice Frame", "realm-chest-six", 6, "Dice Vault Chest", "Six dice blocks shine in the 10-frame lock. How many more make 10?", "6 + ___ = 10. Count the empty slots!", "Count the 4 open spaces in the bottom row!", "Four! 6 + 4 = 10 — jackpot chest unlocked!", 55, 4, 0, "ten-frame", 6, 4, 4, 10, 2, 5, [2, 3, 4, 5], 4, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_realm_chest_puzzle_bank, "realm-six|builder-4-6", "realm-chest-six-builder-4-6-v1", "Nine Minus Three Dice", "realm-chest-six", 6, "Dice Vault Chest", "Nine purple pips glowed on the chest, and 3 blinked off.", "What is 9 - 3?", "Count back 3 from 9: 8, 7, 6!", "Six! 9 - 3 = 6 — dice treasure opened!", 55, 4, 0, "take-away", 9, 3, 6, 9, 1, 1, [4, 5, 6, 7], 6, "builder-4-6", "Subtraction within 10", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-six|master-6-8", "realm-chest-six-master-6-8-v0", "Six Rows of Three", "realm-chest-six", 6, "Dice Vault Chest", "Six rows of 3 golden dice blocks lock the vault!", "What is 6 × 3?", "Skip-count by sixes 3 times: 6, 12, 18!", "Eighteen! 6 × 3 = 18 — dazzling dice array!", 70, 5, 18, "array-grid", 6, 3, 18, 18, 6, 3, [12, 15, 18, 24], 18, "master-6-8", "Multiplying 6 × 3", "multiplication-arrays", [])
	_p(_realm_chest_puzzle_bank, "realm-six|master-6-8", "realm-chest-six-master-6-8-v1", "Share Twelve in Six Cups", "realm-chest-six", 6, "Dice Vault Chest", "Share 12 treasure dice equally among 6 shaker cups!", "Share 12 blocks equally into 6 baskets. What is 12 ÷ 6?", "Deal 12 blocks evenly into 6 baskets!", "Two! 12 ÷ 6 = 2 dice in every cup!", 70, 5, 0, "fair-share", 12, 6, 2, 12, 6, 2, [1, 2, 3, 4], 2, "master-6-8", "Dividing by 6", "division-fair-share", [])
	_p(_realm_chest_puzzle_bank, "realm-seven|explorer-2-4", "realm-chest-seven-explorer-2-4-v0", "Rainbow Four Plus Three", "realm-chest-seven", 7, "Crystal Prism Chest", "Four rainbow ribbons meet 3 golden ribbons on this chest!", "What is 4 + 3?", "Start at 4 and count up 3: 5, 6, 7!", "Seven! 4 + 3 = 7 — lucky rainbow unlocked!", 40, 3, 7, "combine", 4, 3, 7, 7, 1, 1, [5, 6, 7], 7, "explorer-2-4", "Making 7", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-seven|explorer-2-4", "realm-chest-seven-explorer-2-4-v1", "Nine Minus Two Colors", "realm-chest-seven", 7, "Crystal Prism Chest", "Nine prisms shimmered by the arch, and 2 zoomed up to the sky.", "What is 9 - 2?", "Count back 2 from 9: 8, 7!", "Seven! 9 - 2 = 7 — rainbow sanctuary opens!", 40, 3, 0, "take-away", 9, 2, 7, 9, 1, 1, [6, 7, 8], 7, "explorer-2-4", "Subtraction within 10", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-seven|builder-4-6", "realm-chest-seven-builder-4-6-v0", "Rainbow Bond to Ten", "realm-chest-seven", 7, "Crystal Prism Chest", "Ten prism crystals split into 7 on the left and a partner on the right.", "7 + ___ = 10. Find the missing part!", "Start at 7 and count up to 10: 8, 9, 10!", "Three! 7 + 3 = 10 — prism lock solved!", 55, 4, 0, "number-bond", 7, 3, 3, 10, 1, 1, [2, 3, 4, 5], 3, "builder-4-6", "Number bonds to 10", "bonds-to-10", [])
	_p(_realm_chest_puzzle_bank, "realm-seven|builder-4-6", "realm-chest-seven-builder-4-6-v1", "Ten Plus Seven Prisms", "realm-chest-seven", 7, "Crystal Prism Chest", "Combine 1 bright Ten with lucky Seven to pop the clasp!", "What is 10 + 7?", "One ten and 7 ones make seventeen!", "Seventeen! 10 + 7 = 17 — Seventeen sparkles inside!", 55, 4, 17, "place-value", 10, 7, 17, 17, 1, 1, [15, 16, 17, 18], 17, "builder-4-6", "Place value 10 + 7", "place-value", [])
	_p(_realm_chest_puzzle_bank, "realm-seven|master-6-8", "realm-chest-seven-master-6-8-v0", "Double Rainbow Array", "realm-chest-seven", 7, "Crystal Prism Chest", "Two rows of 7 rainbow arches span the sanctuary!", "What is 2 × 7?", "Double 7 is 7 + 7 = 14!", "Fourteen! 2 × 7 = 14 — Double Lucky Skateboarder!", 70, 5, 14, "array-grid", 2, 7, 14, 14, 2, 7, [12, 14, 16, 18], 14, "master-6-8", "Multiplying 2 × 7", "multiplication-arrays", [])
	_p(_realm_chest_puzzle_bank, "realm-seven|master-6-8", "realm-chest-seven-master-6-8-v1", "Fourteen Minus Seven", "realm-chest-seven", 7, "Crystal Prism Chest", "Start with 14 rainbow gems and tuck 7 away in the pouch.", "What is 14 - 7?", "Since 7 + 7 = 14, taking away 7 leaves 7!", "Seven! 14 - 7 = 7 — perfectly balanced rainbow!", 70, 5, 0, "take-away", 14, 7, 7, 14, 1, 1, [5, 6, 7, 8], 7, "master-6-8", "Halving 14", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-ten|explorer-2-4", "realm-chest-ten-explorer-2-4-v0", "Eight Plus Two Fuel Lock", "realm-chest-ten", 10, "Spaceport Cargo Chest", "Eight rocket cells plus 2 extra boosters power up this vault!", "What is 8 + 2?", "Count up 2 from 8: 9, 10!", "Ten! 8 + 2 = 10 — Ten launches the chest open!", 40, 3, 10, "combine", 8, 2, 10, 10, 1, 1, [8, 9, 10], 10, "explorer-2-4", "Making 10", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-ten|explorer-2-4", "realm-chest-ten-explorer-2-4-v1", "Ten Minus Three Countdown", "realm-chest-ten", 10, "Spaceport Cargo Chest", "Ten star beacons lit the pad, and 3 blasted off early.", "What is 10 - 3?", "Since 7 + 3 = 10, 10 - 3 leaves 7!", "Seven! 10 - 3 = 7 — mission unlock complete!", 40, 3, 0, "take-away", 10, 3, 7, 10, 1, 1, [6, 7, 8], 7, "explorer-2-4", "Subtraction from 10", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-ten|builder-4-6", "realm-chest-ten-builder-4-6-v0", "Ten Plus Four Rocket Cargo", "realm-chest-ten", 10, "Spaceport Cargo Chest", "One Ten crate plus 4 moon-cube crates wait at the outpost chest!", "What is 10 + 4?", "Put 1 ten and 4 ones together: fourteen!", "Fourteen! 10 + 4 = 14 — cargo chest unlocked!", 55, 4, 14, "place-value", 10, 4, 14, 14, 1, 1, [12, 13, 14, 15], 14, "builder-4-6", "Place value 10 + 4", "place-value", [])
	_p(_realm_chest_puzzle_bank, "realm-ten|builder-4-6", "realm-chest-ten-builder-4-6-v1", "Two Plus Missing Rocket Blocks", "realm-chest-ten", 10, "Spaceport Cargo Chest", "Two blocks sit in the fuel 10-frame. Fill the rest to blast off!", "2 + ___ = 10. Count the empty slots!", "Ten take away 2 filled blocks leaves 8 empty slots!", "Eight! 2 + 8 = 10 — rocket vault opened!", 55, 4, 0, "ten-frame", 2, 8, 8, 10, 2, 5, [6, 7, 8, 9], 8, "builder-4-6", "Bonds to 10", "bonds-to-10", [])
	_p(_realm_chest_puzzle_bank, "realm-ten|master-6-8", "realm-chest-ten-master-6-8-v0", "Ten Plus Nine Deep Space", "realm-chest-ten", 10, "Spaceport Cargo Chest", "Combine 1 Ten booster with 9 star fuel cubes!", "What is 10 + 9?", "One ten and 9 ones make nineteen!", "Nineteen! 10 + 9 = 19 — crazy-shapes rocket master!", 70, 5, 0, "place-value", 10, 9, 19, 19, 1, 1, [17, 18, 19, 20], 19, "master-6-8", "Place value 10 + 9", "place-value", [])
	_p(_realm_chest_puzzle_bank, "realm-ten|master-6-8", "realm-chest-ten-master-6-8-v1", "Split Twenty Into Two Rocket Pods", "realm-chest-ten", 10, "Spaceport Cargo Chest", "Twenty star crystals split evenly between 2 rocket bays!", "Share 20 blocks equally into 2 baskets. What is 20 ÷ 2?", "Two tens make 20, so half of 20 is 10!", "Ten! 20 ÷ 2 = 10 crystals in each pod!", 70, 5, 10, "fair-share", 20, 2, 10, 20, 2, 10, [5, 8, 10, 12], 10, "master-6-8", "Halving 20", "division-fair-share", [])
	_p(_realm_chest_puzzle_bank, "realm-twelve|explorer-2-4", "realm-chest-twelve-explorer-2-4-v0", "Ten and Two Garden Lock", "realm-chest-twelve", 12, "Array Clock Chest", "One tall Ten and 2 little flowers unlock Array Gardens chest!", "What is 10 + 2?", "One ten and 2 ones make twelve!", "Twelve! 10 + 2 = 12 — super-rectangle unlocked!", 40, 3, 12, "place-value", 10, 2, 12, 12, 1, 1, [10, 11, 12], 12, "explorer-2-4", "Place value 10 + 2", "place-value", [])
	_p(_realm_chest_puzzle_bank, "realm-twelve|explorer-2-4", "realm-chest-twelve-explorer-2-4-v1", "Eight Plus Four Blossoms", "realm-chest-twelve", 12, "Array Clock Chest", "Eight petals on the trellis plus 4 more along the arch!", "What is 8 + 4?", "Add 2 to 8 to get 10, then add 2 more for 12!", "Twelve! 8 + 4 = 12 — chest blooms open!", 40, 3, 12, "combine", 8, 4, 12, 12, 1, 1, [10, 11, 12], 12, "explorer-2-4", "Adding to 12", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-twelve|builder-4-6", "realm-chest-twelve-builder-4-6-v0", "Twelve Minus Five Petals", "realm-chest-twelve", 12, "Array Clock Chest", "Twelve garden blocks stood in a rectangle, and 5 went to water roses.", "What is 12 - 5?", "Take away 2 to reach 10, then 3 more to reach 7!", "Seven! 12 - 5 = 7 — clean garden subtraction!", 55, 4, 0, "take-away", 12, 5, 7, 12, 1, 1, [5, 6, 7, 8], 7, "builder-4-6", "Subtraction within 20", "add-sub", [])
	_p(_realm_chest_puzzle_bank, "realm-twelve|builder-4-6", "realm-chest-twelve-builder-4-6-v1", "Garden Bond to Twelve", "realm-chest-twelve", 12, "Array Clock Chest", "Twelve stones split with 9 on the terrace path. How many finish 12?", "9 + ___ = 12. Find the missing part!", "Start at 9 and count up to 12: 10, 11, 12!", "Three! 9 + 3 = 12 — array lock clicked!", 55, 4, 0, "number-bond", 9, 3, 3, 12, 1, 1, [2, 3, 4, 5], 3, "builder-4-6", "Number bonds to 12", "bonds-to-10", [])
	_p(_realm_chest_puzzle_bank, "realm-twelve|master-6-8", "realm-chest-twelve-master-6-8-v0", "Two Rows of Six", "realm-chest-twelve", 12, "Array Clock Chest", "Two neat rows of 6 topiary blocks guard the final garden clasp!", "What is 2 × 6?", "Double 6 is 6 + 6 = 12!", "Twelve! 2 × 6 = 12 — rectangle garden treasure!", 70, 5, 12, "array-grid", 2, 6, 12, 12, 2, 6, [8, 10, 12, 14], 12, "master-6-8", "Multiplying 2 × 6", "multiplication-arrays", [])
	_p(_realm_chest_puzzle_bank, "realm-twelve|master-6-8", "realm-chest-twelve-master-6-8-v1", "Share Sixteen Garden Bulbs", "realm-chest-twelve", 12, "Array Clock Chest", "Divide 16 flower bulbs evenly among 4 stone planters!", "Share 16 blocks equally into 4 baskets. What is 16 ÷ 4?", "Deal 16 blocks equally across the 4 baskets — 4 × 4 = 16!", "Four! 16 ÷ 4 = 4 bulbs in every planter!", 70, 5, 0, "fair-share", 16, 4, 4, 16, 4, 4, [2, 3, 4, 6], 4, "master-6-8", "Dividing 16 by 4", "division-fair-share", [])
