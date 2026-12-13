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

var _configured_roaming_count: int = 12
var _buddy_collision_mode: String = "combine"
var _world_root: Node3D = null
var _pbr_cache: Dictionary = {}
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
var _cloud_shadows: Array[Dictionary] = []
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

# Expanded Satellite Realms & Math Shrines
var realms: Array[Dictionary] = []
var shrines: Array[Dictionary] = []
var _unlocked_realms: Dictionary = {}
var _completed_shrines: Dictionary = {}


func build_island() -> void:
	clear_world()
	_world_root = Node3D.new()
	_world_root.name = "ExploreIslandRoot"
	add_child(_world_root)

	_init_shared_materials()
	_init_brook_curve()
	_define_ramps()
	_define_bridges()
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
	_build_wandering_ones()


func clear_world() -> void:
	npcs.clear()
	chests.clear()
	blobs.clear()
	buddies.clear()
	realms.clear()
	shrines.clear()
	_unlocked_realms.clear()
	_completed_shrines.clear()
	ramps.clear()
	_bridges.clear()
	_bounce_pads.clear()
	_weight_pads.clear()
	_butterflies.clear()
	_cloud_shadows.clear()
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
	# 1. Wooden Arched Footbridge #1 on North Crosspath (0, -25)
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
	# 2. Wooden Arched Footbridge #2 on East Crosspath (26, 0)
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
	# 3. Four's Transformable Square Stone Bridge across Sparkle Brook (49, 23)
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
	# 4. Seven's Transformable Driveable Rainbow Bridge across Sparkle Brook (-22, -49)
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


func _sample_terrain_base_height(x: float, z: float) -> float:
	for rm in realms:
		var cx: float = float(rm["center_x"])
		var cz: float = float(rm["center_z"])
		var dv: float = Vector2(x - cx, z - cz).length()
		if dv <= 37.5:
			if dv <= 34.5:
				return 0.55
			var rt: float = clampf((dv - 34.5) / 3.0, 0.0, 1.0)
			return lerpf(0.55, -0.35, rt * rt * (3.0 - 2.0 * rt))
		if bool(rm.get("unlocked", false)) or bool(_unlocked_realms.get(str(rm["id"]), false)):
			var sin_a: float = sin(float(rm["angle_rad"]))
			var cos_a: float = cos(float(rm["angle_rad"]))
			var along: float = x * sin_a + z * cos_a
			var across: float = -x * cos_a + z * sin_a
			var b0: float = float(rm["bridge_start_r"])
			var b1: float = float(rm["bridge_end_r"])
			if along >= b0 - 0.8 and along <= b1 + 0.8 and absf(across) <= 4.35:
				var bu: float = clampf((along - b0) / maxf(1.0, b1 - b0), 0.0, 1.0)
				return 0.45 + sin(bu * PI) * 0.85
	var r: float = sqrt(x * x + z * z)
	# Beach & ocean slope outside 86m
	if r > 86.0:
		var beach_t: float = clampf((r - 86.0) / 18.0, 0.0, 1.0)
		return lerpf(0.0, -1.75, beach_t * beach_t * (3.0 - 2.0 * beach_t))

	# Compute flatness factor so central plaza, crosspaths, ring road, NPCs, chests, weight pads, & ramps sit cleanly at y=0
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

	# Keep Arrival Meadow, Morph Pad, NPCs, Chests, Weight Pads, and Ramps level (~0.0)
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
		var rc: Vector3 = rcfg["center"] as Vector3
		var dr: float = Vector2(x - rc.x, z - rc.z).length()
		if dr < 10.5:
			flat_dist = minf(flat_dist, clampf((dr - 6.0) / 4.5, 0.0, 1.0))

	# Taper hills down smoothly before beach
	var outer_taper: float = 1.0 - smoothstep(76.0, 86.5, r)
	var outer_boost: float = smoothstep(58.0, 74.0, r)
	var hill_raw: float = (
		sin(x * 0.062) * cos(z * 0.058) * 1.45
		+ cos((x + z) * 0.044) * 1.05
		+ 1.15
	) * (0.75 + 0.85 * outer_boost)

	# NE Rocket Ridge bluff & NW Rainbow Overlook + Waterfall Cliff bluff
	var ne_d: float = Vector2(x - 71.0, z + 67.0).length()
	var ne_bluff: float = (1.0 - smoothstep(6.0, 21.0, ne_d)) * 7.2
	var nw_d: float = Vector2(x + 70.0, z + 68.0).length()
	var nw_bluff: float = (1.0 - smoothstep(6.0, 20.0, nw_d)) * 6.8
	var wf_d: float = Vector2(x + 34.0, z + 84.5).length()
	var wf_bluff: float = (1.0 - smoothstep(3.5, 13.0, wf_d)) * 8.6

	var h: float = maxf(0.0, hill_raw + ne_bluff + nw_bluff + wf_bluff) * flat_dist * outer_taper

	# Carve Winding Sparkle Brook channel (keeping bridge approaches flush)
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
	for bcfg in _bridges:
		if not bool(bcfg.get("enabled", false)):
			continue
		var center_b: Vector3 = bcfg["center"] as Vector3
		var fwd_b: Vector3 = bcfg["fwd"] as Vector3
		var right_b: Vector3 = bcfg["right"] as Vector3
		var hw_b: float = float(bcfg["half_w"])
		var hl_b: float = float(bcfg["half_len"])
		var ah_b: float = float(bcfg["arch_h"])
		var rel_bx: float = x - center_b.x
		var rel_bz: float = z - center_b.z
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
	for rm in realms:
		var cx: float = float(rm["center_x"])
		var cz: float = float(rm["center_z"])
		if Vector2(x - cx, z - cz).length() <= float(rm["island_radius"]) + 1.5:
			return str(rm["name"])
		var sin_a: float = sin(float(rm["angle_rad"]))
		var cos_a: float = cos(float(rm["angle_rad"]))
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
	var grid_n: int = 116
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
	# Beach sand past 85m & sandy riverbed along Sparkle Brook
	var sand_col := Color("#F6D57E")
	var pebble_col := Color("#C9B99B")
	var grass_col := Color("#5CC759")
	if x < -15.0 and z > -25.0:
		grass_col = grass_col.lerp(Color("#4CC2A8"), 0.28) # Starlight teal meadow
	elif x > 18.0 and z < -18.0:
		grass_col = grass_col.lerp(Color("#E0A95C"), 0.34) # Rocket warm savanna
	elif x < -12.0 and z < -28.0:
		grass_col = grass_col.lerp(Color("#69D164"), 0.35) # Rainbow emerald highlands

	if h > 3.2:
		var rock_t: float = clampf((h - 3.2) / 4.0, 0.0, 0.55)
		grass_col = grass_col.lerp(Color("#94A3B8"), rock_t)
	elif h > 1.2:
		grass_col = grass_col.lightened(clampf((h - 1.2) * 0.08, 0.0, 0.22))

	var bs: Dictionary = _brook_sample(x, z)
	var bd: float = float(bs["dist"])
	if bd < 3.4 and r <= 86.0:
		var bed_t: float = 1.0 - smoothstep(1.6, 3.4, bd)
		grass_col = grass_col.lerp(pebble_col, bed_t * 0.85)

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
	plane.size = Vector2(920.0, 920.0)
	plane.subdivide_width = 72
	plane.subdivide_depth = 72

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

	# Coastal shoreline foam ring
	var foam_m := TorusMesh.new()
	foam_m.inner_radius = 93.4
	foam_m.outer_radius = 96.2
	foam_m.rings = 72
	foam_m.ring_segments = 8
	var foam_mat := StandardMaterial3D.new()
	foam_mat.albedo_color = Color(0.95, 0.99, 1.0, 0.56)
	foam_mat.emission_enabled = true
	foam_mat.emission = Color("#E0F7FA")
	foam_mat.emission_energy_multiplier = 0.55
	foam_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	foam_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	var foam_mi := MeshInstance3D.new()
	foam_mi.name = "ShorelineFoamRing"
	foam_mi.mesh = foam_m
	foam_mi.material_override = foam_mat
	foam_mi.scale = Vector3(1.0, 0.14, 1.0)
	foam_mi.position = Vector3(0.0, WATER_Y + 0.08, 0.0)
	foam_mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_world_root.add_child(foam_mi)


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

	var rock_mat := StandardMaterial3D.new()
	rock_mat.albedo_color = Color("#7C8B9E")
	rock_mat.roughness = 0.85
	var r_alb: Texture2D = _get_pbr_tex("rock", "albedo")
	var r_nrm: Texture2D = _get_pbr_tex("rock", "normal")
	if r_alb != null:
		rock_mat.albedo_texture = r_alb
	if r_nrm != null:
		rock_mat.normal_enabled = true
		rock_mat.normal_texture = r_nrm
	rock_mat.uv1_triplanar = true
	rock_mat.uv1_world_triplanar = true

	var rock_specs: Array[Dictionary] = [
		{"pos": Vector3(-3.8, 3.6, -0.8), "sz": Vector3(5.2, 8.2, 4.6)},
		{"pos": Vector3(3.8, 3.8, -0.8), "sz": Vector3(5.0, 8.6, 4.6)},
		{"pos": Vector3(0.0, 4.2, -2.4), "sz": Vector3(7.6, 9.2, 4.2)},
		{"pos": Vector3(-5.8, 2.0, 1.4), "sz": Vector3(3.6, 4.4, 3.6)},
		{"pos": Vector3(5.8, 2.1, 1.4), "sz": Vector3(3.6, 4.6, 3.6)},
	]
	for rs in rock_specs:
		var blk := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = rs["sz"] as Vector3
		blk.mesh = bm
		blk.material_override = rock_mat
		blk.position = rs["pos"] as Vector3
		blk.rotation.y = 0.14
		wf_root.add_child(blk)

	# Animated waterfall curtain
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
	ALPHA = 0.88;
}
"""
	var wf_mat := ShaderMaterial.new()
	wf_mat.shader = wf_sh

	var wf_plane := PlaneMesh.new()
	wf_plane.size = Vector2(4.2, 8.4)
	var wf_mi := MeshInstance3D.new()
	wf_mi.mesh = wf_plane
	wf_mi.material_override = wf_mat
	wf_mi.position = Vector3(0.0, 4.1, 1.45)
	wf_mi.rotation.x = PI * 0.5 - 0.14
	wf_root.add_child(wf_mi)

	# Plunge pool & mist foam ring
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

	var mist_mat := StandardMaterial3D.new()
	mist_mat.albedo_color = Color(0.95, 0.99, 1.0, 0.62)
	mist_mat.emission_enabled = true
	mist_mat.emission = Color("#E0F2FE")
	mist_mat.emission_energy_multiplier = 0.75
	mist_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	for mi_i in range(5):
		var puff := MeshInstance3D.new()
		var sm := SphereMesh.new()
		sm.radius = 0.95 + float(mi_i % 2) * 0.35
		sm.height = sm.radius * 1.15
		puff.mesh = sm
		puff.material_override = mist_mat
		puff.position = Vector3((float(mi_i) - 2.0) * 1.1, 0.25, 2.5 + float(mi_i % 2) * 0.55)
		wf_root.add_child(puff)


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

		# Side posts & railings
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
	# 1. Seven's Rainbow Spire & Overlook Arch near (-52, -62)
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

	# Rainbow Spire crystal tower beside Rainbow Overlook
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

	var die_mat := StandardMaterial3D.new()
	die_mat.albedo_color = Color("#7E57C2")
	die_mat.clearcoat_enabled = true
	die_mat.clearcoat = 0.85
	die_mat.roughness = 0.18
	_dice_sculpture_die = MeshInstance3D.new()
	var dm := BoxMesh.new()
	dm.size = Vector3(2.3, 2.3, 2.3)
	_dice_sculpture_die.mesh = dm
	_dice_sculpture_die.material_override = die_mat
	_dice_sculpture_die.position.y = 2.35
	_dice_sculpture_die.rotation = Vector3(0.28, 0.62, 0.22)
	dice_root.add_child(_dice_sculpture_die)

	var pip_mat := StandardMaterial3D.new()
	pip_mat.albedo_color = Color("#FFFFFF")
	pip_mat.emission_enabled = true
	pip_mat.emission = Color("#FFFFFF")
	pip_mat.emission_energy_multiplier = 0.5
	for px in [-0.54, 0.54]:
		for py in [-0.62, 0.0, 0.62]:
			var pip := MeshInstance3D.new()
			var pm := SphereMesh.new()
			pm.radius = 0.19
			pm.height = 0.38
			pip.mesh = pm
			pip.material_override = pip_mat
			pip.position = Vector3(px, py, 1.14)
			_dice_sculpture_die.add_child(pip)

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
		var bcol: Color = pad_cols[bi]
		var bp_root := Node3D.new()
		bp_root.position = Vector3(bp.x, sample_ground_height(bp.x, bp.z), bp.z)
		_world_root.add_child(bp_root)

		var base_m := CylinderMesh.new()
		base_m.top_radius = 1.75
		base_m.bottom_radius = 2.05
		base_m.height = 0.24
		var base_mi := MeshInstance3D.new()
		base_mi.mesh = base_m
		base_mi.material_override = _make_cobble_material(Color("#1E293B"))
		base_mi.position.y = 0.12
		bp_root.add_child(base_mi)

		var glow_mat := StandardMaterial3D.new()
		glow_mat.albedo_color = bcol
		glow_mat.emission_enabled = true
		glow_mat.emission = bcol
		glow_mat.emission_energy_multiplier = 1.7
		glow_mat.roughness = 0.18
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
		var ring_mi := MeshInstance3D.new()
		ring_mi.mesh = ring_m
		ring_mi.material_override = glow_mat
		ring_mi.position.y = 0.30
		bp_root.add_child(ring_mi)

		_bounce_pads.append({
			"pos": bp_root.position,
			"radius": 2.15,
			"root": bp_root,
			"ring": ring_mi,
			"mat": glow_mat,
			"phase": float(bi) * 1.4,
		})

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

	# 5. Three's Big Top Tent near (-46, 52)
	var tent_root := Node3D.new()
	tent_root.name = "ThreeBigTopTent"
	tent_root.position = Vector3(-55.0, 0.0, 58.0)
	_world_root.add_child(tent_root)

	var tent_base := MeshInstance3D.new()
	var tbm := CylinderMesh.new()
	tbm.top_radius = 4.4
	tbm.bottom_radius = 4.8
	tbm.height = 2.6
	tbm.radial_segments = 12
	tent_base.mesh = tbm
	tent_base.material_override = white_mat
	tent_base.position.y = 1.3
	tent_root.add_child(tent_base)

	var yel_mat := StandardMaterial3D.new()
	yel_mat.albedo_color = Color("#FDD835")
	yel_mat.roughness = 0.35
	var tent_roof := MeshInstance3D.new()
	var trm := CylinderMesh.new()
	trm.top_radius = 0.15
	trm.bottom_radius = 5.3
	trm.height = 3.4
	trm.radial_segments = 12
	tent_roof.mesh = trm
	tent_roof.material_override = red_mat
	tent_roof.position.y = 4.3
	tent_root.add_child(tent_roof)

	for si in range(6):
		var sang: float = float(si) * TAU / 6.0
		var stripe := MeshInstance3D.new()
		var sm := BoxMesh.new()
		sm.size = Vector3(0.65, 3.3, 0.25)
		stripe.mesh = sm
		stripe.material_override = yel_mat
		stripe.position = Vector3(sin(sang) * 2.55, 4.2, cos(sang) * 2.55)
		stripe.rotation.y = sang
		stripe.rotation.x = -0.68
		tent_root.add_child(stripe)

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

		var socket_m := CylinderMesh.new()
		socket_m.top_radius = 3.2
		socket_m.bottom_radius = 3.55
		socket_m.height = 0.16
		var socket := MeshInstance3D.new()
		socket.mesh = socket_m
		socket.material_override = _make_cobble_material(Color("#1E293B"))
		socket.position.y = 0.05
		root.add_child(socket)

		var ring_mat := StandardMaterial3D.new()
		ring_mat.albedo_color = col
		ring_mat.emission_enabled = true
		ring_mat.emission = col
		ring_mat.emission_energy_multiplier = 1.4
		ring_mat.roughness = 0.22
		var ring_m := TorusMesh.new()
		ring_m.inner_radius = 2.45
		ring_m.outer_radius = 2.95
		var ring_mi := MeshInstance3D.new()
		ring_mi.mesh = ring_m
		ring_mi.material_override = ring_mat
		ring_mi.position.y = 0.14
		root.add_child(ring_mi)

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
		lbl.position.y = 2.1
		root.add_child(lbl)

		var crystal := MeshInstance3D.new()
		var cm := BoxMesh.new()
		cm.size = Vector3(0.65, 0.65, 0.65)
		crystal.mesh = cm
		crystal.material_override = ring_mat
		crystal.position.y = 1.15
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
			break


func check_bounce_pad_at(x: float, z: float) -> float:
	var boost_active: bool = bool(_transformed_districts.get("npc-five", false))
	for bp in _bounce_pads:
		var pos: Vector3 = bp["pos"] as Vector3
		var rad: float = float(bp["radius"])
		if Vector2(x - pos.x, z - pos.z).length() <= rad:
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
				if animate:
					_four_bridge_root.scale = Vector3(1.0, 0.05, 1.0)
				else:
					_four_bridge_root.scale = Vector3.ONE

		"npc-seven":
			for bcfg in _bridges:
				if str(bcfg["id"]) == "rainbow-seven":
					bcfg["enabled"] = true
			if is_instance_valid(_seven_bridge_root):
				_seven_bridge_root.visible = true
				if animate:
					_seven_bridge_root.scale = Vector3(1.0, 0.05, 1.0)
				else:
					_seven_bridge_root.scale = Vector3.ONE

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


func _build_living_details() -> void:
	# 1. MultiMesh swaying grass tufts (210 blades)
	var tuft_mesh := BoxMesh.new()
	tuft_mesh.size = Vector3(0.14, 0.42, 0.06)
	var grass_sh := Shader.new()
	grass_sh.code = """
shader_type spatial;
render_mode cull_disabled;

void vertex() {
	vec3 wp = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	float h_factor = clamp((VERTEX.y + 0.21) / 0.42, 0.0, 1.0);
	VERTEX.x += sin(TIME * 2.4 + wp.x * 0.45 + wp.z * 0.35) * 0.14 * h_factor;
}

void fragment() {
	ALBEDO = vec3(0.28, 0.74, 0.32);
	ROUGHNESS = 0.72;
}
"""
	var grass_mat := ShaderMaterial.new()
	grass_mat.shader = grass_sh

	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = tuft_mesh
	var grass_pts: Array[Transform3D] = []
	for gi in range(360):
		if grass_pts.size() >= 210:
			break
		var ang: float = float(gi) * 2.39996 + 0.41
		var rad: float = 17.5 + fmod(float(gi) * 13.7, 66.0)
		var gx: float = cos(ang) * rad
		var gz: float = sin(ang) * rad
		if not _is_spot_clear_for_prop(gx, gz, 2.2):
			continue
		if float(_brook_sample(gx, gz)["dist"]) < 4.2:
			continue
		var gy: float = sample_ground_height(gx, gz)
		if gy < 0.0:
			continue
		var sc_y: float = 0.8 + fmod(float(gi) * 0.29, 0.7)
		var b := Basis(Vector3.UP, fmod(float(gi) * 1.1, TAU)).scaled(Vector3(1.0, sc_y, 1.0))
		grass_pts.append(Transform3D(b, Vector3(gx, gy + 0.18 * sc_y, gz)))
	mm.instance_count = grass_pts.size()
	for i in range(grass_pts.size()):
		mm.set_instance_transform(i, grass_pts[i])

	var mmi := MultiMeshInstance3D.new()
	mmi.name = "SwayingGrassTufts"
	mmi.multimesh = mm
	mmi.material_override = grass_mat
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_world_root.add_child(mmi)

	# 2. 12 Fluttering Butterflies
	var bf_colors: Array[Color] = [Color("#FACC15"), Color("#38BDF8"), Color("#EC407A"), Color("#FB8C00"), Color("#AB47BC")]
	var wing_m := BoxMesh.new()
	wing_m.size = Vector3(0.24, 0.03, 0.18)
	for bi in range(12):
		var b_ang: float = float(bi) * TAU / 12.0
		var b_rad: float = 20.0 + float(bi % 4) * 12.0
		var b_anc := Vector2(cos(b_ang) * b_rad, sin(b_ang) * b_rad)
		var b_col: Color = bf_colors[bi % bf_colors.size()]
		var b_mat := StandardMaterial3D.new()
		b_mat.albedo_color = b_col
		b_mat.emission_enabled = true
		b_mat.emission = b_col
		b_mat.emission_energy_multiplier = 0.65
		var b_root := Node3D.new()
		b_root.name = "Butterfly_%d" % bi
		_world_root.add_child(b_root)
		var l_wing := MeshInstance3D.new()
		l_wing.mesh = wing_m
		l_wing.material_override = b_mat
		l_wing.position.x = -0.12
		b_root.add_child(l_wing)
		var r_wing := MeshInstance3D.new()
		r_wing.mesh = wing_m
		r_wing.material_override = b_mat
		r_wing.position.x = 0.12
		b_root.add_child(r_wing)
		_butterflies.append({
			"root": b_root,
			"l_wing": l_wing,
			"r_wing": r_wing,
			"anchor": b_anc,
			"phase": float(bi) * 0.85,
		})

	# 3. Drifting Cloud Shadows across the island
	var sh_mat := StandardMaterial3D.new()
	sh_mat.albedo_color = Color(0.06, 0.16, 0.30, 0.14)
	sh_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	sh_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	var sh_m := CylinderMesh.new()
	sh_m.top_radius = 7.5
	sh_m.bottom_radius = 7.5
	sh_m.height = 0.04
	for ci in range(7):
		var csh := MeshInstance3D.new()
		csh.name = "CloudShadow_%d" % ci
		csh.mesh = sh_m
		csh.material_override = sh_mat
		csh.scale = Vector3(1.25, 1.0, 0.85)
		csh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_world_root.add_child(csh)
		_cloud_shadows.append({
			"node": csh,
			"base_z": -62.0 + float(ci) * 20.0,
			"speed": 2.6 + float(ci % 3) * 0.6,
			"phase": float(ci) * 27.0,
		})

	# 4. Soft Puddles & Flower Decals near Sparkle Brook & Meadow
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
		_world_root.add_child(pd)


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
			"blob_id": "blob-%d" % i,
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


func mark_blob_collected_by_id(blob_id: String) -> void:
	for i in range(blobs.size()):
		var b: Dictionary = blobs[i]
		if str(b.get("blob_id", "")) == blob_id or str(b.get("id", -1)) == blob_id:
			collect_blob(i)
			return


func _get_realm_definitions() -> Array[Dictionary]:
	return [
		{
			"id": "realm-one", "npc_id": "npc-one", "number_id": 1,
			"name": "One's Meadow Isle", "subtitle": "Golden Trophy Plaza & Step +1 Field",
			"angle_deg": 12.0, "accent_hex": "#E53935", "ground_hex": "#66BB6A",
			"shrines": [
				{"id": "shrine-one-1", "title": "Trophy Identity Shrine", "topic_tag": "Counting 1 & +1"},
				{"id": "shrine-one-2", "title": "Step-Back Meadow Shrine", "topic_tag": "Take Away 1 (−1)"},
				{"id": "shrine-one-3", "title": "Many Ones Shrine", "topic_tag": "Built of Ones"},
			],
		},
		{
			"id": "realm-three", "npc_id": "npc-three", "number_id": 3,
			"name": "Three's Circus Cove", "subtitle": "Big Top Ring & Skip-Count Hoops",
			"angle_deg": -45.0, "accent_hex": "#FDD835", "ground_hex": "#7CB342",
			"shrines": [
				{"id": "shrine-three-1", "title": "Juggling Big Top Shrine", "topic_tag": "Threes & 3×3"},
				{"id": "shrine-three-2", "title": "Skip-by-3s Hoop Shrine", "topic_tag": "3, 6, 9, 12 Pattern"},
				{"id": "shrine-three-3", "title": "Circus Fair-Share Shrine", "topic_tag": "Divide & Bonds by 3"},
			],
		},
		{
			"id": "realm-four", "npc_id": "npc-four", "number_id": 4,
			"name": "Four's Square Fortress", "subtitle": "2×2 Emerald Courtyard & Turrets",
			"angle_deg": 55.0, "accent_hex": "#43A047", "ground_hex": "#4CAF50",
			"shrines": [
				{"id": "shrine-four-1", "title": "Corner Square Shrine", "topic_tag": "Squares & Bonds with 4"},
				{"id": "shrine-four-2", "title": "Double Four Bastion", "topic_tag": "2+2, 4+4 & 16−4"},
				{"id": "shrine-four-3", "title": "Four-Turret Share Shrine", "topic_tag": "Halving & ÷4 Sharing"},
			],
		},
		{
			"id": "realm-five", "npc_id": "npc-five", "number_id": 5,
			"name": "Five's Starlight Atoll", "subtitle": "Sky-Blue Concert Stage & 5-Frames",
			"angle_deg": -95.0, "accent_hex": "#29B6F6", "ground_hex": "#56C88A",
			"shrines": [
				{"id": "shrine-five-1", "title": "Five-Star Stage Shrine", "topic_tag": "5-Frames & 3×5"},
				{"id": "shrine-five-2", "title": "High-Five Rock Shrine", "topic_tag": "Count by 5s (5,10,15,20)"},
				{"id": "shrine-five-3", "title": "Star Pick Share Shrine", "topic_tag": "−5 & 15÷5 Fair Share"},
			],
		},
		{
			"id": "realm-six", "npc_id": "npc-six", "number_id": 6,
			"name": "Six's Dice Kingdom", "subtitle": "Spinning Indigo Die Monument & Game Plaza",
			"angle_deg": 105.0, "accent_hex": "#7E57C2", "ground_hex": "#5EBA7D",
			"shrines": [
				{"id": "shrine-six-1", "title": "Lucky Six Monument", "topic_tag": "Dice 6, 6+6 & 3×6"},
				{"id": "shrine-six-2", "title": "Dice Pairs Shrine", "topic_tag": "3+3, 4+2 & Bonds with 6"},
				{"id": "shrine-six-3", "title": "Six-Face Share Shrine", "topic_tag": "−6 & 12÷6 Fair Share"},
			],
		},
		{
			"id": "realm-seven", "npc_id": "npc-seven", "number_id": 7,
			"name": "Seven's Rainbow Sanctuary", "subtitle": "7-Band Crystal Rainbow & Prism Glade",
			"angle_deg": -140.0, "accent_hex": "#AB47BC", "ground_hex": "#68BE74",
			"shrines": [
				{"id": "shrine-seven-1", "title": "Rainbow Arch Shrine", "topic_tag": "7 Colors, 5+2 & 7+7"},
				{"id": "shrine-seven-2", "title": "Prism Bond Shrine", "topic_tag": "7+3=10 & 7+8=15"},
				{"id": "shrine-seven-3", "title": "Rainbow Horizon Shrine", "topic_tag": "10−7 & 17−7 Place Value"},
			],
		},
		{
			"id": "realm-ten", "npc_id": "npc-ten", "number_id": 10,
			"name": "Ten's Rocket Outpost", "subtitle": "Spaceport Launch Gantry & Fuel 10-Frames",
			"angle_deg": 145.0, "accent_hex": "#E53935", "ground_hex": "#72BD6B",
			"shrines": [
				{"id": "shrine-ten-1", "title": "Ten-Frame Fuel Shrine", "topic_tag": "Make 10 & 10+10=20"},
				{"id": "shrine-ten-2", "title": "Rocket Gantry Shrine", "topic_tag": "9+1, 10−4 & 10+6"},
				{"id": "shrine-ten-3", "title": "Twin Rocket Share Shrine", "topic_tag": "8+2=10 & 20÷2"},
			],
		},
		{
			"id": "realm-twelve", "npc_id": "npc-twelve", "number_id": 12,
			"name": "Twelve's Array Gardens", "subtitle": "Super-Rectangle Conservatory & Clock Garden",
			"angle_deg": 180.0, "accent_hex": "#FB8C00", "ground_hex": "#6EC26A",
			"shrines": [
				{"id": "shrine-twelve-1", "title": "Rectangle Array Shrine", "topic_tag": "3×4 & 2×6 Super Shapes"},
				{"id": "shrine-twelve-2", "title": "Ten-and-Two Sun Shrine", "topic_tag": "10+2=12 & 12−5"},
				{"id": "shrine-twelve-3", "title": "Four-Bed Garden Shrine", "topic_tag": "Half of 12 & 12÷4"},
			],
		},
	]


func _build_expanded_realms() -> void:
	var sand_mat := StandardMaterial3D.new()
	sand_mat.albedo_color = Color("#FCD34D")
	sand_mat.roughness = 0.82

	var white_stone_mat := StandardMaterial3D.new()
	white_stone_mat.albedo_color = Color("#F8FAFC")
	white_stone_mat.roughness = 0.35

	var board_mat := StandardMaterial3D.new()
	board_mat.albedo_color = Color("#92400E")
	board_mat.roughness = 0.65

	var gold_mat := StandardMaterial3D.new()
	gold_mat.albedo_color = Color("#FACC15")
	gold_mat.emission_enabled = true
	gold_mat.emission = Color("#F59E0B")
	gold_mat.emission_energy_multiplier = 0.85
	gold_mat.roughness = 0.22
	gold_mat.metallic = 0.45

	var shield_mat := StandardMaterial3D.new()
	shield_mat.albedo_color = Color(0.38, 0.72, 0.98, 0.38)
	shield_mat.emission_enabled = true
	shield_mat.emission = Color("#38BDF8")
	shield_mat.emission_energy_multiplier = 0.9
	shield_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA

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

	var slot_offsets: Array[float] = [-1.05, 0.0, 1.05]

	for rdef in _get_realm_definitions():
		var rid: String = str(rdef["id"])
		var num_id: int = int(rdef["number_id"])
		var angle_rad: float = deg_to_rad(float(rdef["angle_deg"]))
		var sin_a: float = sin(angle_rad)
		var cos_a: float = cos(angle_rad)
		var cx: float = 160.0 * sin_a
		var cz: float = 160.0 * cos_a
		var bridge_start_r: float = 85.0
		var bridge_end_r: float = 131.0
		var tp_x: float = cx - sin_a * 17.0
		var tp_z: float = cz - cos_a * 17.0

		var accent_col := Color(str(rdef["accent_hex"]))
		var accent_mat := StandardMaterial3D.new()
		accent_mat.albedo_color = accent_col
		accent_mat.emission_enabled = true
		accent_mat.emission = accent_col
		accent_mat.emission_energy_multiplier = 0.55
		accent_mat.roughness = 0.25

		var grass_mat := StandardMaterial3D.new()
		grass_mat.albedo_color = Color(str(rdef["ground_hex"]))
		grass_mat.roughness = 0.85

		var realm_root := Node3D.new()
		realm_root.name = "Realm_%s" % rid
		_world_root.add_child(realm_root)

		# 1. Satellite Island Grass Plateau + Golden Beach Rim (surface y = 0.55)
		var beach_disc := MeshInstance3D.new()
		var bm := CylinderMesh.new()
		bm.top_radius = 36.8
		bm.bottom_radius = 40.5
		bm.height = 2.6
		bm.radial_segments = 36
		beach_disc.mesh = bm
		beach_disc.material_override = sand_mat
		beach_disc.position = Vector3(cx, -1.35, cz)
		realm_root.add_child(beach_disc)

		var grass_disc := MeshInstance3D.new()
		var gm := CylinderMesh.new()
		gm.top_radius = 34.6
		gm.bottom_radius = 36.2
		gm.height = 3.2
		gm.radial_segments = 36
		grass_disc.mesh = gm
		grass_disc.material_override = grass_mat
		grass_disc.position = Vector3(cx, -1.05, cz)
		realm_root.add_child(grass_disc)

		# 2. Glowing Causeway Bridge (hidden/sunk while locked, rises when unlocked)
		var bridge_root := Node3D.new()
		bridge_root.name = "Bridge_%s" % rid
		var mid_r: float = (bridge_start_r + bridge_end_r) * 0.5
		var span_len: float = bridge_end_r - bridge_start_r
		bridge_root.position = Vector3(sin_a * mid_r, -3.8, cos_a * mid_r)
		bridge_root.rotation.y = angle_rad
		bridge_root.visible = false
		realm_root.add_child(bridge_root)

		var seg_count: int = 10
		var seg_len: float = span_len / float(seg_count)
		for si in range(seg_count):
			var u: float = (float(si) + 0.5) / float(seg_count)
			var arch_y: float = 0.45 + sin(u * PI) * 0.85
			var z_loc: float = -span_len * 0.5 + u * span_len
			var plank := MeshInstance3D.new()
			var pm := BoxMesh.new()
			pm.size = Vector3(7.6, 0.36, seg_len + 0.25)
			plank.mesh = pm
			plank.material_override = board_mat if (si % 2 == 0) else white_stone_mat
			plank.position = Vector3(0.0, arch_y - 0.18, z_loc)
			bridge_root.add_child(plank)

			for sx in [-3.9, 3.9]:
				var curb := MeshInstance3D.new()
				var cm := BoxMesh.new()
				cm.size = Vector3(0.45, 0.52, seg_len + 0.2)
				curb.mesh = cm
				curb.material_override = accent_mat
				curb.position = Vector3(sx, arch_y + 0.18, z_loc)
				bridge_root.add_child(curb)
				if si % 2 == 0:
					var post := MeshInstance3D.new()
					var lm := CylinderMesh.new()
					lm.top_radius = 0.16
					lm.bottom_radius = 0.2
					lm.height = 1.6
					post.mesh = lm
					post.material_override = white_stone_mat
					post.position = Vector3(sx, arch_y + 0.9, z_loc)
					bridge_root.add_child(post)

					var orb := MeshInstance3D.new()
					var om := SphereMesh.new()
					om.radius = 0.28
					om.height = 0.56
					orb.mesh = om
					orb.material_override = _beacon_gold_mat
					orb.position = Vector3(sx, arch_y + 1.8, z_loc)
					bridge_root.add_child(orb)

		# 3. Shoreline Sealed Portal Gate (visible while locked)
		var gate_root := Node3D.new()
		gate_root.position = Vector3(sin_a * 86.4, 0.1, cos_a * 86.4)
		gate_root.rotation.y = angle_rad
		realm_root.add_child(gate_root)

		for sx in [-3.4, 3.4]:
			var pillar := MeshInstance3D.new()
			var pm := CylinderMesh.new()
			pm.top_radius = 0.48
			pm.bottom_radius = 0.62
			pm.height = 4.2
			pillar.mesh = pm
			pillar.material_override = white_stone_mat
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

		# 4. Central Themed Monument
		var plaza := MeshInstance3D.new()
		var plm := CylinderMesh.new()
		plm.top_radius = 5.4
		plm.bottom_radius = 6.0
		plm.height = 0.45
		plm.radial_segments = 24
		plaza.mesh = plm
		plaza.material_override = white_stone_mat
		plaza.position = Vector3(cx, 0.72, cz)
		realm_root.add_child(plaza)

		var landmark_root := Node3D.new()
		landmark_root.position = Vector3(cx, 0.95, cz)
		realm_root.add_child(landmark_root)
		var spin_node: Node3D = null
		var spin_base_y: float = 4.2

		match num_id:
			1:
				var nb1 := NumberblockBuilder.new(1, 0.95)
				nb1.position = Vector3(0.0, 0.0, 0.0)
				landmark_root.add_child(nb1)
				var crown := MeshInstance3D.new()
				var cm := SphereMesh.new()
				cm.radius = 0.75
				cm.height = 1.5
				crown.mesh = cm
				crown.material_override = gold_mat
				spin_base_y = 3.6
				crown.position = Vector3(0.0, spin_base_y, 0.0)
				landmark_root.add_child(crown)
				spin_node = crown
			3:
				var roof := MeshInstance3D.new()
				var rm_c := CylinderMesh.new()
				rm_c.top_radius = 0.25
				rm_c.bottom_radius = 4.2
				rm_c.height = 3.6
				roof.mesh = rm_c
				roof.material_override = accent_mat
				roof.position = Vector3(0.0, 4.4, 0.0)
				landmark_root.add_child(roof)
				for pi in range(3):
					var pa: float = float(pi) * TAU / 3.0
					var pole := MeshInstance3D.new()
					var pl := CylinderMesh.new()
					pl.top_radius = 0.25
					pl.bottom_radius = 0.3
					pl.height = 3.2
					pole.mesh = pl
					pole.material_override = white_stone_mat
					pole.position = Vector3(cos(pa) * 3.1, 1.6, sin(pa) * 3.1)
					landmark_root.add_child(pole)
				var hoop_grp := Node3D.new()
				spin_base_y = 6.9
				hoop_grp.position = Vector3(0.0, spin_base_y, 0.0)
				var hm := TorusMesh.new()
				hm.inner_radius = 0.9
				hm.outer_radius = 1.25
				var hoop := MeshInstance3D.new()
				hoop.mesh = hm
				hoop.material_override = gold_mat
				hoop_grp.add_child(hoop)
				landmark_root.add_child(hoop_grp)
				spin_node = hoop_grp
			4:
				for ox in [-2.2, 2.2]:
					for oz in [-2.2, 2.2]:
						var tw := MeshInstance3D.new()
						var tm := BoxMesh.new()
						tm.size = Vector3(1.65, 4.2, 1.65)
						tw.mesh = tm
						tw.material_override = accent_mat
						tw.position = Vector3(ox, 2.1, oz)
						landmark_root.add_child(tw)
				var core := MeshInstance3D.new()
				var cm4 := BoxMesh.new()
				cm4.size = Vector3(1.8, 1.8, 1.8)
				core.mesh = cm4
				core.material_override = gold_mat
				spin_base_y = 4.9
				core.position = Vector3(0.0, spin_base_y, 0.0)
				landmark_root.add_child(core)
				spin_node = core
			5:
				var nb5 := NumberblockBuilder.new(5, 0.72)
				landmark_root.add_child(nb5)
				var star_orb := MeshInstance3D.new()
				var sm5 := TorusMesh.new()
				sm5.inner_radius = 1.15
				sm5.outer_radius = 1.65
				star_orb.mesh = sm5
				star_orb.material_override = gold_mat
				spin_base_y = 4.9
				star_orb.position = Vector3(0.0, spin_base_y, 0.0)
				landmark_root.add_child(star_orb)
				spin_node = star_orb
			6:
				var die_p := MeshInstance3D.new()
				var dpm := CylinderMesh.new()
				dpm.top_radius = 1.1
				dpm.bottom_radius = 1.5
				dpm.height = 2.6
				die_p.mesh = dpm
				die_p.material_override = white_stone_mat
				die_p.position = Vector3(0.0, 1.3, 0.0)
				landmark_root.add_child(die_p)
				var die_b := MeshInstance3D.new()
				var dbm := BoxMesh.new()
				dbm.size = Vector3(2.3, 2.3, 2.3)
				die_b.mesh = dbm
				die_b.material_override = accent_mat
				spin_base_y = 4.4
				die_b.position = Vector3(0.0, spin_base_y, 0.0)
				landmark_root.add_child(die_b)
				spin_node = die_b
			7:
				var rhex: Array[String] = ["#E53935", "#FB8C00", "#FDD835", "#43A047", "#29B6F6", "#5C6BC0", "#AB47BC"]
				for bi in range(7):
					var band := MeshInstance3D.new()
					var btm := TorusMesh.new()
					btm.inner_radius = 4.6 - float(bi) * 0.42
					btm.outer_radius = btm.inner_radius + 0.34
					band.mesh = btm
					var bmat := StandardMaterial3D.new()
					bmat.albedo_color = Color(rhex[bi])
					bmat.emission_enabled = true
					bmat.emission = Color(rhex[bi])
					bmat.emission_energy_multiplier = 0.65
					band.material_override = bmat
					band.position = Vector3(0.0, 0.8, 0.0)
					band.rotation.x = PI * 0.5
					landmark_root.add_child(band)
				var prism := MeshInstance3D.new()
				var prm := SphereMesh.new()
				prm.radius = 1.05
				prm.height = 2.1
				prism.mesh = prm
				prism.material_override = gold_mat
				spin_base_y = 3.2
				prism.position = Vector3(0.0, spin_base_y, 0.0)
				landmark_root.add_child(prism)
				spin_node = prism
			10:
				var body10 := MeshInstance3D.new()
				var bm10 := CylinderMesh.new()
				bm10.top_radius = 0.8
				bm10.bottom_radius = 1.05
				bm10.height = 5.6
				body10.mesh = bm10
				body10.material_override = white_stone_mat
				body10.position = Vector3(0.0, 2.8, 0.0)
				landmark_root.add_child(body10)
				var nose := MeshInstance3D.new()
				var nm10 := CylinderMesh.new()
				nm10.top_radius = 0.08
				nm10.bottom_radius = 1.0
				nm10.height = 1.8
				nose.mesh = nm10
				nose.material_override = accent_mat
				spin_base_y = 6.5
				nose.position = Vector3(0.0, spin_base_y, 0.0)
				landmark_root.add_child(nose)
				spin_node = nose
			_:
				var nb12 := NumberblockBuilder.new(12, 0.56)
				landmark_root.add_child(nb12)
				var ring12 := MeshInstance3D.new()
				var r12m := TorusMesh.new()
				r12m.inner_radius = 1.8
				r12m.outer_radius = 2.25
				ring12.mesh = r12m
				ring12.material_override = gold_mat
				spin_base_y = 5.2
				ring12.position = Vector3(0.0, spin_base_y, 0.0)
				landmark_root.add_child(ring12)
				spin_node = ring12

		realms.append({
			"id": rid,
			"npc_id": str(rdef["npc_id"]),
			"number_id": num_id,
			"name": str(rdef["name"]),
			"subtitle": str(rdef["subtitle"]),
			"center_x": cx,
			"center_z": cz,
			"island_radius": 35.0,
			"playable_radius": 30.5,
			"angle_rad": angle_rad,
			"bridge_start_r": bridge_start_r,
			"bridge_end_r": bridge_end_r,
			"teleport_x": tp_x,
			"teleport_z": tp_z,
			"accent_hex": str(rdef["accent_hex"]),
			"ground_hex": str(rdef["ground_hex"]),
			"unlocked": false,
			"unlock_prog": 0.0,
			"bridge_node": bridge_root,
			"gate_node": gate_root,
			"gate_orb": gate_orb,
			"spin_node": spin_node,
			"spin_base_y": spin_base_y,
		})

		# 5. Three Interactive Math Shrines on this Satellite Island
		var shrine_defs: Array = rdef["shrines"] as Array
		for sidx in range(mini(3, shrine_defs.size())):
			var sdef: Dictionary = shrine_defs[sidx] as Dictionary
			var sa: float = angle_rad + slot_offsets[sidx]
			var sx_w: float = cx + 16.0 * sin(sa)
			var sz_w: float = cz + 16.0 * cos(sa)
			var tp_sx: float = cx + 11.4 * sin(sa)
			var tp_sz: float = cz + 11.4 * cos(sa)
			var ground_y: float = 0.55

			var sh_root := Node3D.new()
			sh_root.position = Vector3(sx_w, ground_y, sz_w)
			realm_root.add_child(sh_root)

			var ped := MeshInstance3D.new()
			var pm_s := CylinderMesh.new()
			pm_s.top_radius = 1.6
			pm_s.bottom_radius = 1.9
			pm_s.height = 0.65
			ped.mesh = pm_s
			ped.material_override = white_stone_mat
			ped.position = Vector3(0.0, 0.32, 0.0)
			sh_root.add_child(ped)

			var halo := MeshInstance3D.new()
			var hm_s := TorusMesh.new()
			hm_s.inner_radius = 1.7
			hm_s.outer_radius = 2.05
			halo.mesh = hm_s
			halo.material_override = accent_mat
			halo.position = Vector3(0.0, 0.12, 0.0)
			sh_root.add_child(halo)

			var gold_b := MeshInstance3D.new()
			var gbm := SphereMesh.new()
			gbm.radius = 0.55
			gbm.height = 1.1
			gold_b.mesh = gbm
			gold_b.material_override = _beacon_gold_mat
			gold_b.position = Vector3(0.0, 2.25, 0.0)
			sh_root.add_child(gold_b)

			var done_b := MeshInstance3D.new()
			var dbm2 := SphereMesh.new()
			dbm2.radius = 0.55
			dbm2.height = 1.1
			done_b.mesh = dbm2
			done_b.material_override = _beacon_emerald_mat
			done_b.position = Vector3(0.0, 2.25, 0.0)
			done_b.visible = false
			sh_root.add_child(done_b)

			shrines.append({
				"id": str(sdef["id"]),
				"title": str(sdef["title"]),
				"topic_tag": str(sdef["topic_tag"]),
				"realm_id": rid,
				"number_id": num_id,
				"slot_idx": sidx,
				"pos": Vector3(sx_w, ground_y, sz_w),
				"teleport_pos": Vector3(tp_sx, ground_y, tp_sz),
				"accent_hex": str(rdef["accent_hex"]),
				"gold_beacon": gold_b,
				"done_beacon": done_b,
				"completed": false,
			})

		# 6. Two Realm Golden Numberblobs per Satellite Island
		for bi in range(2):
			var ba: float = angle_rad + (2.35 if bi == 0 else -2.35)
			var bx: float = cx + 13.5 * sin(ba)
			var bz: float = cz + 13.5 * cos(ba)
			var base_p := Vector3(bx, 1.2, bz)

			var bnode := Node3D.new()
			bnode.position = base_p
			realm_root.add_child(bnode)

			var bbody := MeshInstance3D.new()
			bbody.mesh = blob_mesh
			bbody.material_override = blob_mat
			bnode.add_child(bbody)

			for sx in [-0.14, 0.14]:
				var eye := MeshInstance3D.new()
				var em := SphereMesh.new()
				em.radius = 0.075
				em.height = 0.15
				eye.mesh = em
				eye.material_override = eye_mat
				eye.position = Vector3(sx, 0.08, 0.39)
				bnode.add_child(eye)

			var bid_idx: int = blobs.size()
			blobs.append({
				"id": bid_idx,
				"blob_id": "blob-%s-%d" % [rid, bi],
				"realm_id": rid,
				"node": bnode,
				"base_pos": base_p,
				"collected": false,
				"phase": float(bid_idx) * 0.72,
			})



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


func _create_buddy_entry(num_id: int, anc: Vector2, vel: Vector3, is_split: bool, cooldown: float, idx_seed: int) -> void:
	var cid: int = clampi(num_id, 1, 5)
	var nb := NumberblockBuilder.new(cid, 0.42)
	nb.name = "CombineBuddy_%d_%d" % [cid, idx_seed]
	var gy: float = sample_ground_height(anc.x, anc.y)
	nb.position = Vector3(anc.x, gy, anc.y)
	nb.set_anim_state("hop" if is_split else "walk")
	var is_active: bool = is_split or (idx_seed < _configured_roaming_count)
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
		"radius": 3.2 if is_split else (4.2 + float(idx_seed % 3) * 1.1),
		"speed": 0.45 + float(idx_seed % 2) * 0.14,
		"phase": float(idx_seed) * 1.05,
		"cooldown": cooldown,
		"vel": vel,
		"is_split": is_split,
		"is_split_origin": is_split,
		"base_index": -1 if is_split else idx_seed,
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
		if bool(b.get("is_split_origin", false)):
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
# Floating 3D Dialogue Blocks
# ---------------------------------------------------------------------------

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
	match vkind:
		"array-grid":
			var c_cnt: int = mini(cols_v, 6)
			var r_cnt: int = mini(rows_v, 5)
			for ry in range(r_cnt):
				for cx in range(c_cnt):
					var px: float = (float(cx) - float(c_cnt - 1) * 0.5) * 0.34
					var py: float = (float(ry) - float(r_cnt - 1) * 0.5) * 0.34
					items.append({"pos": Vector3(px, py, 0.0), "col": Color("#FB8C00"), "sz": 0.28})
		"ten-frame":
			var frame_col: Color = Color("#29B6F6")
			for i in range(10):
				var cx: int = i % 5
				var cy: int = 1 - (i / 5)
				var px: float = (float(cx) - 2.0) * 0.36
				var py: float = (float(cy) - 0.5) * 0.36
				var filled: bool = i < lnum
				items.append({"pos": Vector3(px, py, 0.0), "col": frame_col if filled else Color("#E2E8F0"), "sz": 0.28})
		"fair-share":
			var grps: int = clampi(rnum, 2, 5)
			var per_g: int = clampi(int(puzzle.get("correct_choice", 2)), 1, 5)
			for g in range(grps):
				var gx: float = (float(g) - float(grps - 1) * 0.5) * 0.62
				for k in range(per_g):
					items.append({"pos": Vector3(gx, float(k) * 0.28 - 0.35, 0.0), "col": Color("#7E57C2"), "sz": 0.24})
		_:
			var show_l: int = clampi(lnum, 1, 10)
			for i in range(show_l):
				var cx: float = -0.85 + float(i % 2) * 0.28 if show_l > 5 else -0.65
				var cy: float = float(i / 2 if show_l > 5 else i) * 0.28 - 0.35
				items.append({"pos": Vector3(cx, cy, 0.0), "col": Color("#43A047"), "sz": 0.24})
			var show_r: int = clampi(rnum, 0, 10)
			for j in range(show_r):
				var rx: float = 0.65 + float(j % 2) * 0.28 if show_r > 5 else 0.65
				var ry: float = float(j / 2 if show_r > 5 else j) * 0.28 - 0.35
				items.append({"pos": Vector3(rx, ry, 0.0), "col": Color("#FACC15"), "sz": 0.24})

	for idx in range(items.size()):
		var it: Dictionary = items[idx]
		var sz: float = float(it["sz"])
		var col: Color = it["col"] as Color
		var mat := StandardMaterial3D.new()
		mat.albedo_color = col
		mat.emission_enabled = true
		mat.emission = col
		mat.emission_energy_multiplier = 0.45
		mat.roughness = 0.22
		mat.clearcoat_enabled = true
		mat.clearcoat = 0.7
		var cube := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(sz, sz, sz)
		cube.mesh = bm
		cube.material_override = mat
		cube.position = it["pos"] as Vector3
		cube.set_meta("base_pos", cube.position)
		cube.set_meta("base_col", col)
		cube.set_meta("mat", mat)
		_dialogue_blocks_root.add_child(cube)
		_dialogue_block_items.append(cube)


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
		var mat: StandardMaterial3D = item.get_meta("mat") as StandardMaterial3D
		var base_col: Color = item.get_meta("base_col") as Color
		if i == step_idx:
			item.scale = Vector3.ONE * 1.32
			if is_instance_valid(mat):
				mat.albedo_color = Color("#FEF08A")
				mat.emission = Color("#FACC15")
				mat.emission_energy_multiplier = 2.2
		else:
			item.scale = Vector3.ONE
			if is_instance_valid(mat):
				mat.albedo_color = base_col
				mat.emission = base_col
				mat.emission_energy_multiplier = 0.45


# ---------------------------------------------------------------------------
# Per-Frame World Animation Update
# ---------------------------------------------------------------------------

func update_world(
	dt: float,
	elapsed: float,
	player_pos: Vector3,
	befriended: Dictionary,
	opened_chests: Dictionary,
	completed_shrines: Dictionary = {}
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

	# Rotating Dice Sculpture & Musical Bounce Pads
	if is_instance_valid(_dice_sculpture_die):
		_dice_sculpture_die.rotation.y = elapsed * 0.85
	for bp in _bounce_pads:
		var ring: MeshInstance3D = bp.get("ring") as MeshInstance3D
		var ph: float = float(bp.get("phase", 0.0))
		if is_instance_valid(ring):
			ring.position.y = 0.30 + sin(elapsed * 3.5 + ph) * 0.06

	# Weight Pads gentle crystal spin
	for wp in _weight_pads:
		var cr: MeshInstance3D = wp.get("crystal") as MeshInstance3D
		if is_instance_valid(cr) and cr.visible:
			cr.rotation.y = elapsed * 2.1
			cr.position.y = 1.2 + sin(elapsed * 2.8) * 0.14

	# District transform animations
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

	# Butterflies & Drifting Cloud Shadows
	for bf in _butterflies:
		var br: Node3D = bf["root"] as Node3D
		if not is_instance_valid(br):
			continue
		var anc: Vector2 = bf["anchor"] as Vector2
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

	for cs in _cloud_shadows:
		var cnode: MeshInstance3D = cs["node"] as MeshInstance3D
		if not is_instance_valid(cnode):
			continue
		var cx: float = fmod(elapsed * float(cs["speed"]) + float(cs["phase"]) + 90.0, 180.0) - 90.0
		var cz: float = float(cs["base_z"]) + sin(elapsed * 0.18 + float(cs["phase"])) * 6.0
		cnode.position = Vector3(cx, sample_ground_height(cx, cz) + 0.06, cz)

	# Floating 3D Dialogue Blocks
	if is_instance_valid(_dialogue_blocks_root):
		_dialogue_blocks_root.position.y = _dialogue_center.y + 1.95 + sin(elapsed * 2.4) * 0.10
		_dialogue_blocks_root.rotation.y = sin(elapsed * 0.9) * 0.25
		for i in range(_dialogue_block_items.size()):
			var item: Node3D = _dialogue_block_items[i]
			if is_instance_valid(item):
				var bp: Vector3 = item.get_meta("base_pos") as Vector3
				var extra_y: float = 0.14 if i == _dialogue_highlight_idx else 0.0
				item.position = bp + Vector3(0.0, sin(elapsed * 3.2 + float(i) * 0.5) * 0.04 + extra_y, 0.0)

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

	# Combine Buddies (+1..+5), bounced buddies, & launched Split Buddies
	for f_entry in buddies:
		var fn: NumberblockBuilder = f_entry["node"] as NumberblockBuilder
		if not is_instance_valid(fn):
			continue
		var is_split_origin: bool = bool(f_entry.get("is_split_origin", false))
		var base_index: int = int(f_entry.get("base_index", -1))
		if not is_split_origin and base_index >= _configured_roaming_count:
			f_entry["active"] = false
			fn.visible = false
			continue
		if bool(f_entry.get("consumed", false)):
			var rt: float = float(f_entry.get("respawn_timer", 0.0))
			if rt > 0.0:
				rt -= dt
				f_entry["respawn_timer"] = rt
				if rt <= 0.0 and base_index < _configured_roaming_count:
					f_entry["respawn_timer"] = 0.0
					f_entry["consumed"] = false
					f_entry["active"] = true
					fn.visible = true
			continue

		var cd: float = float(f_entry.get("cooldown", 0.0))
		if cd > 0.0:
			f_entry["cooldown"] = maxf(0.0, cd - dt)
		if bool(f_entry.get("airborne", false)):
			var vel: Vector3 = f_entry["vel"] as Vector3
			vel.y -= 22.0 * dt
			fn.position += vel * dt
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
					f_entry["anchor"] = settled
					var cur_spd: float = float(f_entry.get("speed", 0.5))
					var cur_rad: float = float(f_entry.get("radius", 3.5))
					var next_ph: float = -elapsed * cur_spd
					f_entry["phase"] = next_ph
					f_entry["anchor"] = settled - Vector2(cos(0.0) * cur_rad, sin(0.0) * cur_rad)
					f_entry["vel"] = Vector3.ZERO
			else:
				f_entry["vel"] = vel
			fn.set_anim_state("hop")
			fn.update_anim(dt, 0.85, 0.0)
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
			fn.set_look_yaw(0.0)
			fn.update_anim(dt, 0.25, 0.0)
		else:
			fn.set_anim_state("walk")
			fn.position = Vector3(nx, sample_ground_height(nx, nz), nz)
			var vx: float = -sin(ang) * rad * spd
			var vz: float = cos(ang) * rad * spd
			fn.rotation.y = lerp_angle(fn.rotation.y, atan2(vx, vz), clampf(dt * 8.0, 0.0, 1.0))
			fn.set_look_yaw(0.0)
			fn.update_anim(dt, 0.65, 0.0)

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

	# 24 Math Shrines floating crystal markers
	for sh in shrines:
		var sid: String = str(sh["id"])
		var is_done: bool = bool(sh.get("completed", false) or completed_shrines.get(sid, false))
		var gold_b: Node3D = sh.get("gold_beacon") as Node3D
		var done_b: Node3D = sh.get("done_beacon") as Node3D
		if is_instance_valid(gold_b):
			gold_b.visible = not is_done
			if not is_done:
				gold_b.rotation.y = elapsed * 2.4
				gold_b.position.y = 2.25 + sin(elapsed * 3.2 + float(sh.get("slot_idx", 0))) * 0.16
		if is_instance_valid(done_b):
			done_b.visible = is_done
			if is_done:
				done_b.rotation.y = elapsed * 1.4
				done_b.position.y = 2.25 + sin(elapsed * 2.0) * 0.08


func get_minimap_snapshot(
	befriended: Dictionary,
	opened_chests: Dictionary,
	unlocked_realms: Dictionary = {},
	completed_shrines: Dictionary = {}
) -> Dictionary:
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
	var pad_markers: Array[Dictionary] = []
	for wp in _weight_pads:
		var wpos: Vector3 = wp["pos"] as Vector3
		pad_markers.append({
			"id": str(wp["id"]),
			"pos": Vector2(wpos.x, wpos.z),
			"color": wp["color"] as Color,
			"done": bool(wp.get("activated", false)),
		})
	var realm_markers: Array[Dictionary] = []
	for rm in realms:
		var rid: String = str(rm["id"])
		var is_unl: bool = bool(_unlocked_realms.get(rid, false) or unlocked_realms.get(rid, false))
		var solved_c: int = 0
		for sh in shrines:
			if str(sh["realm_id"]) == rid:
				var sid: String = str(sh["id"])
				if bool(_completed_shrines.get(sid, false) or completed_shrines.get(sid, false)):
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
			"unlocked": bool(_unlocked_realms.get(rid, false) or unlocked_realms.get(rid, false)),
			"done": bool(_completed_shrines.get(sid, false) or completed_shrines.get(sid, false)),
			"color": Color(str(sh["accent_hex"])),
		})
	return {
		"npcs": npc_markers,
		"chests": chest_markers,
		"pads": pad_markers,
		"realms": realm_markers,
		"shrines": shrine_markers,
		"fountain": Vector2(FOUNTAIN_POS.x, FOUNTAIN_POS.z),
		"morph_pad": Vector2(MORPH_PAD_POS.x, MORPH_PAD_POS.z),
	}


func set_realm_unlocked(realm_id: String, unlocked: bool, animate: bool) -> void:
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
		elif not animate or was_unlocked:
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


func clamp_playable_position(pos: Vector3, unlocked_realms: Dictionary) -> Dictionary:
	var x: float = pos.x
	var z: float = pos.z
	var r: float = sqrt(x * x + z * z)

	# 1. Check any unlocked satellite island or causeway bridge corridor
	for rm in realms:
		var rid: String = str(rm["id"])
		if not bool(unlocked_realms.get(rid, false)):
			continue
		var cx: float = float(rm["center_x"])
		var cz: float = float(rm["center_z"])
		var pr: float = float(rm["playable_radius"])
		if Vector2(x - cx, z - cz).length() <= pr:
			return {"pos": pos, "clamped": false, "blocked_realm": {}}
		var sin_a: float = sin(float(rm["angle_rad"]))
		var cos_a: float = cos(float(rm["angle_rad"]))
		var along: float = x * sin_a + z * cos_a
		var across: float = -x * cos_a + z * sin_a
		if along >= float(rm["bridge_start_r"]) - 1.0 and along <= float(rm["bridge_end_r"]) + 1.0 and absf(across) <= 4.15:
			return {"pos": pos, "clamped": false, "blocked_realm": {}}

	# 2. Check locked shoreline gate barrier
	var blocked_realm: Dictionary = {}
	for rm in realms:
		var rid: String = str(rm["id"])
		if bool(unlocked_realms.get(rid, false)):
			continue
		var sin_a: float = sin(float(rm["angle_rad"]))
		var cos_a: float = cos(float(rm["angle_rad"]))
		var along: float = x * sin_a + z * cos_a
		var across: float = -x * cos_a + z * sin_a
		if along >= 86.2 and along <= 94.5 and absf(across) <= 5.4:
			blocked_realm = rm
			if along > 87.6:
				var bx: float = 87.6 * sin_a - across * cos_a
				var bz: float = 87.6 * cos_a + across * sin_a
				return {"pos": Vector3(bx, pos.y, bz), "clamped": true, "blocked_realm": blocked_realm}

	# 3. Hub circular island limit or unlocked island rim clamp if already out in ocean
	if r <= MAX_PLAYABLE_RADIUS:
		return {"pos": pos, "clamped": false, "blocked_realm": {}}

	# If near an unlocked satellite realm or bridge edge, pull back cleanly onto it rather than snapping all the way to Hub!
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
		var sin_a: float = sin(float(rm["angle_rad"]))
		var cos_a: float = cos(float(rm["angle_rad"]))
		var along: float = clampf(x * sin_a + z * cos_a, float(rm["bridge_start_r"]) - 0.5, float(rm["bridge_end_r"]) + 0.5)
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
	var s_key: String = _infer_skill_key(vis_kind, skill_tag)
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
		"choices": choices_arr,
		"correct_choice": correct,
		"education_level": edu_lvl,
		"skill_tag": skill_tag,
		"skill_key": s_key,
		"interactive_mode": i_mode,
		"manipulative_target": m_target,
		"pattern_seq": pattern_seq,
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


func pick_adaptive_npc_puzzle(npc_id: String, edu_level: String, weakest_skill: String) -> Dictionary:
	var base_p: Dictionary = get_npc_puzzle(npc_id, edu_level)
	if weakest_skill.is_empty() or str(base_p.get("skill_key", "")) == weakest_skill:
		return base_p
	for spec in NPC_SPECS:
		var cand_id: String = str(spec["id"])
		var cand_p: Dictionary = get_npc_puzzle(cand_id, edu_level)
		if str(cand_p.get("skill_key", "")) == weakest_skill:
			var adapted: Dictionary = cand_p.duplicate(true)
			adapted["npc_id"] = npc_id
			adapted["speaker_number"] = int(base_p.get("speaker_number", 4))
			adapted["speaker_name"] = str(base_p.get("speaker_name", "Friend"))
			adapted["greeting"] = "Let's practice %s together!" % str(cand_p.get("skill_tag", "math"))
			return adapted
	return base_p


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


func get_shrine_puzzle(shrine_id: String, edu_lvl: String) -> Dictionary:
	var lvl: String = edu_lvl if edu_lvl in ["explorer-2-4", "builder-4-6", "master-6-8"] else "builder-4-6"
	match shrine_id:
		"shrine-one-1":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-one-1-24", "One Little Block Shrine", shrine_id, 1, "One",
					"Welcome to One's Meadow Isle! Let's count 1!",
					"How many red blocks are on the sunny pedestal?",
					"Just tap: One!",
					"1! One wonderful block!",
					40, 2, 0, "counting", 1, 0, 1, 1, 1, 1, [1, 2, 3], 1, lvl, "Counting 1")
			elif lvl == "master-6-8":
				return _make_puzzle("s-one-1-68", "Multiply by One Shrine", shrine_id, 7, "Seven",
					"Any number multiplied by One stays itself!",
					"7 × 1 = ?",
					"One group of Seven equals Seven!",
					"7 × 1 = 7! One keeps every number steady!",
					65, 4, 0, "array-grid", 7, 1, 7, 7, 7, 1, [1, 6, 7, 8], 7, lvl, "Multiplying by 1")
			return _make_puzzle("s-one-1-46", "Add One More (+1)!", shrine_id, 5, "Five",
				"Watch Four hop up and invite One beside him!",
				"What is 4 + 1?",
				"Count one step after 4!",
				"4 + 1 = 5! High five!",
				50, 3, 0, "combine", 4, 1, 5, 5, 1, 1, [3, 4, 5, 6], 5, lvl, "Add 1 (+1)")

		"shrine-one-2":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-one-2-24", "One More Stepping Stone", shrine_id, 2, "Two",
					"One hopped onto another One!",
					"1 + 1 = ?",
					"Count them: 1, 2!",
					"1 + 1 = 2! Hello, Two!",
					40, 2, 0, "combine", 1, 1, 2, 2, 1, 1, [1, 2, 3], 2, lvl, "Adding 1 + 1")
			elif lvl == "master-6-8":
				return _make_puzzle("s-one-2-68", "Subtract One from Ten", shrine_id, 9, "Nine",
					"Ten lets one little block hop away down the slide!",
					"What is 10 − 1?",
					"One step before 10 is... 9!",
					"10 − 1 = 9! Neat Three-by-Three Nine!",
					65, 4, 0, "take-away", 10, 1, 9, 10, 1, 1, [8, 9, 10, 11], 9, lvl, "Subtract 1 (−1)")
			return _make_puzzle("s-one-2-46", "Step Back One", shrine_id, 3, "Three",
				"Four gives One a turn to play in the meadow!",
				"What is 4 − 1?",
				"Start at 4 and count back 1: 3!",
				"4 − 1 = 3! Look at me, I'm Three!",
				50, 3, 0, "take-away", 4, 1, 3, 4, 1, 1, [2, 3, 4, 5], 3, lvl, "Take Away 1")

		"shrine-one-3":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-one-3-24", "Two Plus One", shrine_id, 3, "Three",
					"Two steps out, then One lands right on top!",
					"What is 2 + 1?",
					"2 and 1 more makes 3!",
					"2 + 1 = 3! Three! Me!",
					40, 2, 0, "combine", 2, 1, 3, 3, 1, 1, [2, 3, 4], 3, lvl, "2 + 1 = 3")
			elif lvl == "master-6-8":
				return _make_puzzle("s-one-3-68", "Made of Ten Ones", shrine_id, 1, "One",
					"Even Big Ten is built out of single Ones stacked tall!",
					"Nine already has 9 Ones! How many more 1-blocks make 10 (9 + ___ = 10)?",
					"9 plus just 1 more makes 10!",
					"9 + 1 = 10! Just One more completes Ten!",
					65, 4, 0, "ten-frame", 9, 0, 10, 10, 2, 5, [1, 2, 5, 10], 1, lvl, "Counting by Ones")
			return _make_puzzle("s-one-3-46", "Step Pattern (+1)", shrine_id, 4, "Four",
				"Follow the meadow stones growing by One!",
				"What comes next: 1, 2, 3, ___?",
				"3 + 1 = ...!",
				"4! Every number grows when you add One!",
				50, 3, 0, "sequence", 3, 1, 4, 4, 1, 1, [2, 3, 4, 5], 4, lvl, "Counting +1 Pattern", [1, 2, 3, -1])

		"shrine-three-1":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-three-1-24", "Juggler's Three Balls", shrine_id, 3, "Three",
					"Look! Three juggles bright yellow circus balls!",
					"Count the juggling balls! How many are there?",
					"Tap each cube: 1, 2, 3!",
					"1, 2, 3! Three! Me!",
					40, 2, 0, "counting", 3, 0, 3, 3, 1, 1, [2, 3, 4], 3, lvl, "Counting 3")
			elif lvl == "master-6-8":
				return _make_puzzle("s-three-1-68", "3×3 Circus Array", shrine_id, 9, "Nine",
					"Three jugglers juggle 3 clubs each in a square ring!",
					"What is 3 rows × 3 columns?",
					"3 + 3 + 3 = 9!",
					"3 × 3 = 9! Nine square circus star!",
					65, 4, 0, "array-grid", 3, 3, 9, 9, 3, 3, [6, 8, 9, 12], 9, lvl, "3 × 3 Square")
			return _make_puzzle("s-three-1-46", "Double Three!", shrine_id, 6, "Six",
				"Two yellow Threes hop together on the trapeze!",
				"What is 3 + 3?",
				"Count: 3... 4, 5, 6!",
				"3 + 3 = 6! Six rolls the dice!",
				55, 3, 0, "combine", 3, 3, 6, 6, 1, 1, [4, 5, 6, 9], 6, lvl, "Doubles: 3 + 3")

		"shrine-three-2":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-three-2-24", "Three Plus One", shrine_id, 4, "Four",
					"Three invites One into the circus ring!",
					"What is 3 + 1?",
					"3 and 1 more makes Four!",
					"3 + 1 = 4! Square Numberblock Four!",
					40, 2, 0, "combine", 3, 1, 4, 4, 1, 1, [3, 4, 5], 4, lvl, "3 + 1 = 4")
			elif lvl == "master-6-8":
				return _make_puzzle("s-three-2-68", "Skip-Count by 3s", shrine_id, 12, "Twelve",
					"Jump through the fiery hoops counting by Threes!",
					"What comes next: 3, 6, 9, ___?",
					"9 + 3 = 12!",
					"3, 6, 9, 12! Twelve the Super-Rectangle!",
					70, 4, 0, "sequence", 9, 3, 12, 12, 1, 1, [10, 11, 12, 15], 12, lvl, "Skip Count by 3s", [3, 6, 9, -1])
			return _make_puzzle("s-three-2-46", "Three Minus One", shrine_id, 2, "Two",
				"Three passes 1 ball to One!",
				"What is 3 − 1?",
				"Take 1 away from 3!",
				"3 − 1 = 2! Two dances out!",
				50, 3, 0, "take-away", 3, 1, 2, 3, 1, 1, [1, 2, 3, 4], 2, lvl, "Subtract from 3")

		"shrine-three-3":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-three-3-24", "Make 3 With 2 + 1", shrine_id, 3, "Three",
					"How do Two and One make Three?",
					"What is 2 + 1?",
					"2 + 1 = 3!",
					"2 + 1 = 3! Look at me!",
					40, 2, 0, "combine", 2, 1, 3, 3, 1, 1, [2, 3, 4], 3, lvl, "Building 3")
			elif lvl == "master-6-8":
				return _make_puzzle("s-three-3-68", "Circus Fair Share (÷ 3)", shrine_id, 3, "Three",
					"Share 9 circus prizes fairly among 3 friends!",
					"What is 9 ÷ 3?",
					"Each of the 3 baskets gets 3 blocks!",
					"9 ÷ 3 = 3! Fair circus sharing!",
					70, 4, 0, "fair-share", 9, 3, 3, 9, 3, 3, [2, 3, 4, 6], 3, lvl, "Divide by 3")
			return _make_puzzle("s-three-3-46", "Ten Minus Three", shrine_id, 7, "Seven",
				"Ten drops 3 blocks onto the trampoline!",
				"What is 10 − 3?",
				"3 + 7 = 10, so 10 − 3 = 7!",
				"10 − 3 = 7! Lucky Rainbow Seven!",
				55, 3, 0, "take-away", 10, 3, 7, 10, 1, 1, [5, 6, 7, 8], 7, lvl, "10 − 3 Bond")

		"shrine-four-1":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-four-1-24", "Four Corners Square", shrine_id, 4, "Four",
					"I love being a neat 2×2 square! Count my corners!",
					"How many green blocks make Four?",
					"Count: 1, 2, 3, 4!",
					"Four! 2 tall and 2 wide!",
					40, 2, 0, "counting", 4, 0, 4, 4, 2, 2, [3, 4, 5], 4, lvl, "Counting 4")
			elif lvl == "master-6-8":
				return _make_puzzle("s-four-1-68", "4×4 Mega-Square!", shrine_id, 16, "Sixteen",
					"Four squares of Four assemble in the fortress!",
					"What is 4 rows × 4 columns?",
					"4 + 4 + 4 + 4 = 16!",
					"4 × 4 = 16! Sixteen Giant Square!",
					70, 4, 0, "array-grid", 4, 4, 16, 16, 4, 4, [8, 12, 16, 20], 16, lvl, "Square 4 × 4")
			return _make_puzzle("s-four-1-46", "Build Four with Twos", shrine_id, 4, "Four",
				"Two pairs of Twos click together!",
				"What is 2 + 2?",
				"Two plus Two makes Four!",
				"2 + 2 = 4! Square sweet square!",
				50, 3, 0, "combine", 2, 2, 4, 4, 2, 2, [2, 3, 4, 6], 4, lvl, "Doubles: 2 + 2 = 4")

		"shrine-four-2":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-four-2-24", "Three Meets One", shrine_id, 4, "Four",
					"Wait for me, Three! +1 makes a Square!",
					"What is 3 + 1?",
					"Count one more than 3: 4!",
					"3 + 1 = 4! Hooray for Square!",
					40, 2, 0, "combine", 3, 1, 4, 4, 1, 1, [3, 4, 5], 4, lvl, "Adding to 4")
			elif lvl == "master-6-8":
				return _make_puzzle("s-four-2-68", "Twelve Minus Four", shrine_id, 8, "Eight",
					"Octoblock springs out from the emerald gate!",
					"What is 12 − 4?",
					"Count back 4 from 12, or recall 8 + 4 = 12!",
					"12 − 4 = 8! Octoblock Smash!",
					70, 4, 0, "take-away", 12, 4, 8, 12, 1, 1, [6, 8, 9, 10], 8, lvl, "Subtract 4 (−4)")
			return _make_puzzle("s-four-2-46", "Double Four = Octoblock!", shrine_id, 8, "Eight",
				"Two Fours link arms inside Emerald Fortress!",
				"What is 4 + 4?",
				"4 and 4 more makes 8!",
				"4 + 4 = 8! Super Octoblock!",
				55, 3, 0, "combine", 4, 4, 8, 8, 1, 1, [6, 7, 8, 9], 8, lvl, "Doubles: 4 + 4")

		"shrine-four-3":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-four-3-24", "Half of Four", shrine_id, 2, "Two",
					"Split Four neatly down the middle!",
					"What is 4 − 2?",
					"Take away one column of 2 -> 2 left!",
					"4 − 2 = 2! Two Twos make Four!",
					45, 2, 0, "take-away", 4, 2, 2, 4, 1, 1, [1, 2, 3], 2, lvl, "Subtract 2 from 4")
			elif lvl == "master-6-8":
				return _make_puzzle("s-four-3-68", "Share Among 4 Turrets", shrine_id, 4, "Four",
					"Share 16 emerald crystals equally across 4 fortress turrets!",
					"What is 16 ÷ 4?",
					"4 × 4 = 16 -> each turret gets 4!",
					"16 ÷ 4 = 4 crystals per turret!",
					70, 4, 0, "fair-share", 16, 4, 4, 16, 4, 4, [2, 3, 4, 8], 4, lvl, "Divide by 4")
			return _make_puzzle("s-four-3-46", "Four Plus Six Makes Ten", shrine_id, 10, "Ten",
				"Four and Six hold up the Fortress Arch to 10!",
				"How many more does 4 need to make 10 (4 + ___ = 10)?",
				"Fill the 10-frame from 4 up to 10!",
				"4 + 6 = 10! Number Bonds to Ten!",
				55, 3, 0, "ten-frame", 4, 6, 6, 10, 2, 5, [4, 5, 6, 7], 6, lvl, "4 + 6 = 10 Bond")

		"shrine-five-1":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-five-1-24", "Five High-Five Fingers", shrine_id, 5, "Five",
					"Count the glowing star blocks on Five's stage!",
					"How many cyan blocks make Five?",
					"Count 1, 2, 3, 4, 5!",
					"5! Gimme five!",
					40, 2, 0, "counting", 5, 0, 5, 5, 1, 1, [4, 5, 6], 5, lvl, "Counting 5")
			elif lvl == "master-6-8":
				return _make_puzzle("s-five-1-68", "Three Fives Orchestra", shrine_id, 15, "Fifteen",
					"Three Fives take the starlight stage together!",
					"What is 3 rows × 5 columns?",
					"Count by 5s three times: 5, 10, 15!",
					"3 × 5 = 15! Super-Hush-Five Quartet!",
					70, 4, 0, "array-grid", 3, 5, 15, 15, 3, 5, [10, 12, 15, 20], 15, lvl, "Fives Multiplication")
			return _make_puzzle("s-five-1-46", "3 + 2 = Five!", shrine_id, 5, "Five",
				"Three the Juggler teams up with Two for the spotlight!",
				"What is 3 + 2?",
				"Start at 3 and count 2 more: 4, 5!",
				"3 + 2 = 5! Rockstar Five!",
				55, 3, 0, "combine", 3, 2, 5, 5, 1, 1, [4, 5, 6, 7], 5, lvl, "Bonds of 5")

		"shrine-five-2":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-five-2-24", "Four and One Make Five", shrine_id, 5, "Five",
					"Four steps onto the stage and One hops up beside him!",
					"What is 4 + 1?",
					"4 and 1 more makes 5!",
					"4 + 1 = 5! Five shines bright!",
					45, 2, 0, "combine", 4, 1, 5, 5, 1, 1, [4, 5, 6], 5, lvl, "Adding to 5")
			elif lvl == "master-6-8":
				return _make_puzzle("s-five-2-68", "Count by Fives to 20", shrine_id, 20, "Twenty",
					"Follow the glowing star stepping stones: 5, 10, 15...!",
					"What comes next when counting by 5s: 5, 10, 15, ___?",
					"15 + 5 = 20!",
					"5, 10, 15, 20! Big Tango Twenty!",
					70, 4, 0, "sequence", 15, 5, 20, 20, 1, 1, [16, 18, 20, 25], 20, lvl, "Skip Count by 5s", [5, 10, 15, -1])
			return _make_puzzle("s-five-2-46", "Five Plus Five!", shrine_id, 10, "Ten",
				"Two Fives give each other a gigantic double high-five!",
				"What is 5 + 5?",
				"Two hands of 5 fingers make... 10!",
				"5 + 5 = 10! Double High Five = Ten!",
				55, 3, 0, "combine", 5, 5, 10, 10, 1, 1, [8, 9, 10, 12], 10, lvl, "5 + 5 = 10")

		"shrine-five-3":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-five-3-24", "Five Take Away Two", shrine_id, 3, "Three",
					"Five lends 2 guitar picks to Two!",
					"What is 5 − 2?",
					"Count back 2 from 5: 4, 3!",
					"5 − 2 = 3! Three rocks out!",
					45, 2, 0, "take-away", 5, 2, 3, 5, 1, 1, [2, 3, 4], 3, lvl, "Subtract from 5")
			elif lvl == "master-6-8":
				return _make_puzzle("s-five-3-68", "Share 15 Guitar Picks (÷ 5)", shrine_id, 3, "Three",
					"Share 15 golden picks fairly among 5 bandmates!",
					"What is 15 ÷ 5?",
					"Count by 5s to 15: 5, 10, 15 (3 groups)!",
					"15 ÷ 5 = 3! Every bandmate gets 3 picks!",
					70, 4, 0, "fair-share", 15, 5, 3, 15, 5, 3, [2, 3, 4, 5], 3, lvl, "Divide by 5")
			return _make_puzzle("s-five-3-46", "Ten Minus Five", shrine_id, 5, "Five",
				"Ten splits cleanly right down the middle!",
				"What is 10 − 5?",
				"10 is 5 + 5! Take away 5 leaves 5!",
				"10 − 5 = 5! High five!",
				55, 3, 0, "take-away", 10, 5, 5, 10, 1, 1, [3, 4, 5, 6], 5, lvl, "Half of 10")

		"shrine-six-1":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-six-1-24", "Roll the Indigo Die", shrine_id, 6, "Six",
					"In the mix, I am Six! Count the 6 dots on my face!",
					"How many purple blocks make Six?",
					"Count 1, 2, 3, 4, 5, 6!",
					"6! Roll a Six!",
					45, 2, 0, "dice-dots", 6, 0, 6, 6, 3, 2, [4, 5, 6], 6, lvl, "Subitizing 6")
			elif lvl == "master-6-8":
				return _make_puzzle("s-six-1-68", "Three Sixes Array", shrine_id, 18, "Eighteen",
					"Speedy Eighteen races across the 3×6 game board!",
					"What is 3 rows × 6 columns?",
					"6 + 6 = 12, and 12 + 6 = 18!",
					"3 × 6 = 18! Super Speedy Eighteen!",
					70, 4, 0, "array-grid", 3, 6, 18, 18, 3, 6, [12, 16, 18, 20], 18, lvl, "3 × 6 Array")
			return _make_puzzle("s-six-1-46", "Double Six Dice", shrine_id, 12, "Twelve",
				"Two Six dice roll together for a double Twelve!",
				"What is 6 + 6?",
				"6 + 6 makes Super-Rectangle Twelve!",
				"6 + 6 = 12! Twelve double-six win!",
				55, 3, 0, "combine", 6, 6, 12, 12, 1, 1, [10, 11, 12, 14], 12, lvl, "Doubles: 6 + 6")

		"shrine-six-2":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-six-2-24", "Five + One Makes Six!", shrine_id, 6, "Six",
					"Five takes one extra step forward!",
					"What is 5 + 1?",
					"1 more than 5 is 6!",
					"5 + 1 = 6! Six loves games!",
					45, 2, 0, "combine", 5, 1, 6, 6, 1, 1, [5, 6, 7], 6, lvl, "5 + 1 = 6")
			elif lvl == "master-6-8":
				return _make_puzzle("s-six-2-68", "Six Plus Six = Twelve, Minus Two!", shrine_id, 10, "Ten",
					"What happens when you add 4 to 6?",
					"How many more does 6 need to reach 10 (6 + ___ = 10)?",
					"Fill 6 in the ten-frame -> 4 spots left!",
					"6 + 4 = 10! Complete Number Bond!",
					65, 4, 0, "ten-frame", 6, 4, 4, 10, 2, 5, [3, 4, 5, 6], 4, lvl, "Bonds to 10")
			return _make_puzzle("s-six-2-46", "Four + Two = Six", shrine_id, 6, "Six",
				"Four joins Two on the Game Plaza tiles!",
				"What is 4 + 2?",
				"Count on 2 from 4: 5, 6!",
				"4 + 2 = 6! Perfect Dice Six!",
				55, 3, 0, "combine", 4, 2, 6, 6, 1, 1, [4, 5, 6, 8], 6, lvl, "Bonds of 6")

		"shrine-six-3":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-six-3-24", "Six Take Away Three", shrine_id, 3, "Three",
					"Split Six into two equal columns of 3!",
					"What is 6 − 3?",
					"3 + 3 = 6, so 6 − 3 leaves 3!",
					"6 − 3 = 3! Half of Six is Three!",
					45, 2, 0, "take-away", 6, 3, 3, 6, 1, 1, [2, 3, 4], 3, lvl, "Half of 6")
			elif lvl == "master-6-8":
				return _make_puzzle("s-six-3-68", "Six-Face Fair Share", shrine_id, 2, "Two",
					"Share 12 game tokens evenly across the 6 faces of a die!",
					"What is 12 ÷ 6?",
					"6 × 2 = 12 -> 2 tokens per face!",
					"12 ÷ 6 = 2 tokens per face!",
					70, 4, 0, "fair-share", 12, 6, 2, 12, 6, 2, [2, 3, 4, 6], 2, lvl, "Divide by 6")
			return _make_puzzle("s-six-3-46", "Six Plus Two", shrine_id, 8, "Eight",
				"Six rolls a Two and climbs onto Octoblock!",
				"What is 6 + 2?",
				"Count 2 after 6: 7, 8!",
				"6 + 2 = 8! Octoblock climbs!",
				55, 3, 0, "combine", 6, 2, 8, 8, 1, 1, [6, 7, 8, 9], 8, lvl, "6 + 2 = 8")

		"shrine-seven-1":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-seven-1-24", "Seven Rainbow Colors", shrine_id, 7, "Seven",
					"Red, orange, yellow, green, blue, indigo, violet!",
					"How many rainbow colors are stacked in Seven?",
					"Count all 7 bright rainbow blocks!",
					"7! Lucky Number Seven!",
					45, 2, 0, "counting", 7, 0, 7, 7, 1, 1, [5, 6, 7], 7, lvl, "Counting 7")
			elif lvl == "master-6-8":
				return _make_puzzle("s-seven-1-68", "Double Rainbow 7 + 7", shrine_id, 14, "Fourteen",
					"Two Rainbows of Seven skate together on Rainbow Glade!",
					"What is 7 + 7?",
					"10 + 4 = 14! Extreme Fourteen!",
					"7 + 7 = 14! Skateboarding Double Seven!",
					70, 4, 0, "combine", 7, 7, 14, 14, 1, 1, [12, 13, 14, 15], 14, lvl, "Doubles: 7 + 7")
			return _make_puzzle("s-seven-1-46", "Five and Two Make Seven!", shrine_id, 7, "Seven",
				"Five plus Two creates a glowing 7-color rainbow!",
				"What is 5 + 2?",
				"5... 6, 7!",
				"5 + 2 = 7! Lucky Rainbow Seven!",
				55, 3, 0, "combine", 5, 2, 7, 7, 1, 1, [6, 7, 8, 9], 7, lvl, "5 + 2 = 7")

		"shrine-seven-2":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-seven-2-24", "Six + One Rainbow", shrine_id, 7, "Seven",
					"Six catches one more prism drop!",
					"What is 6 + 1?",
					"One more than 6 is 7!",
					"6 + 1 = 7! Shine bright!",
					45, 2, 0, "combine", 6, 1, 7, 7, 1, 1, [6, 7, 8], 7, lvl, "6 + 1 = 7")
			elif lvl == "master-6-8":
				return _make_puzzle("s-seven-2-68", "Seven Plus Eight", shrine_id, 15, "Fifteen",
					"Double 7 is 14... so 7 + 8 is just 1 more!",
					"What is 7 + 8?",
					"7 + 7 = 14, plus 1 = 15!",
					"7 + 8 = 15! Near-Double Pro!",
					70, 4, 0, "combine", 7, 8, 15, 15, 1, 1, [13, 14, 15, 16], 15, lvl, "Near Double 7 + 8")
			return _make_puzzle("s-seven-2-46", "Seven Bonds to Ten!", shrine_id, 3, "Three",
				"Light up the missing rainbow gems to fill 10!",
				"7 + ___ = 10?",
				"Fill the empty 3 slots next to 7!",
				"7 + 3 = 10! Sparkling Prism Bond!",
				55, 3, 0, "ten-frame", 7, 3, 3, 10, 2, 5, [2, 3, 4, 5], 3, lvl, "7 + 3 = 10 Bond")

		"shrine-seven-3":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-seven-3-24", "Seven Minus One", shrine_id, 6, "Six",
					"One block steps off the rainbow tower!",
					"What is 7 − 1?",
					"One step before 7 is 6!",
					"7 − 1 = 6! Indigo Six!",
					45, 2, 0, "take-away", 7, 1, 6, 7, 1, 1, [5, 6, 7], 6, lvl, "7 − 1 = 6")
			elif lvl == "master-6-8":
				return _make_puzzle("s-seven-3-68", "Seventeen Minus Seven", shrine_id, 10, "Ten",
					"Artistic Seventeen paints with a Ten and a Seven!",
					"What is 17 − 7?",
					"Take away the 7 Ones from 10 + 7 -> just 10 left!",
					"17 − 7 = 10! Clean Place-Value Ten!",
					70, 4, 0, "take-away", 17, 7, 10, 17, 1, 1, [7, 10, 11, 14], 10, lvl, "Subtract 7 from Teen")
			return _make_puzzle("s-seven-3-46", "Ten Take Away Seven", shrine_id, 3, "Three",
				"Ten lets Lucky Seven lead the rainbow parade!",
				"What is 10 − 7?",
				"7 + 3 = 10, so 10 − 7 leaves 3!",
				"10 − 7 = 3! Three pops out!",
				55, 3, 0, "take-away", 10, 7, 3, 10, 1, 1, [2, 3, 4, 5], 3, lvl, "Subtract 7 (−7)")

		"shrine-ten-1":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-ten-1-24", "Count All Ten!", shrine_id, 10, "Ten",
					"Ten fuels up her shiny red-bordered space rocket!",
					"Ten has 5 fuel blocks loaded. How many more make 10 (5 + ___ = 10)?",
					"Tap the empty spots to fill 10: 1, 2, 3, 4, 5!",
					"5 + 5 = 10! Rocket ready!",
					45, 2, 0, "ten-frame", 5, 5, 5, 10, 2, 5, [3, 4, 5], 5, lvl, "Make 10 Fuel")
			elif lvl == "master-6-8":
				return _make_puzzle("s-ten-1-68", "Two Tens = Twenty!", shrine_id, 20, "Twenty",
					"Two full Ten rockets dock to form Giant Twenty!",
					"What is 10 + 10?",
					"1 Ten + 1 Ten = 2 Tens = 20!",
					"10 + 10 = 20! Big Two-Tens Twenty!",
					70, 4, 0, "combine", 10, 10, 20, 20, 1, 1, [10, 15, 18, 20], 20, lvl, "10 + 10 = 20")
			return _make_puzzle("s-ten-1-46", "Seven Needs Three for Ten", shrine_id, 3, "Three",
				"Load the last fuel cells into Ten's Rocket!",
				"7 + ___ = 10?",
				"Count the empty slots: 1, 2, 3!",
				"7 + 3 = 10! Fuel tanks full!",
				55, 3, 0, "ten-frame", 7, 3, 3, 10, 2, 5, [2, 3, 4, 5], 3, lvl, "Bonds to 10")

		"shrine-ten-2":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-ten-2-24", "Blast-Off +1 to Ten!", shrine_id, 10, "Ten",
					"Nine gets 1 final booster block for launch!",
					"What is 9 + 1?",
					"One more after 9 is 10!",
					"9 + 1 = 10! Ten, nine, eight... BLAST OFF!",
					45, 2, 0, "combine", 9, 1, 10, 10, 1, 1, [8, 9, 10], 10, lvl, "9 + 1 = 10")
			elif lvl == "master-6-8":
				return _make_puzzle("s-ten-2-68", "Ten and Six = Sixteen!", shrine_id, 16, "Sixteen",
					"Ten Teams up with Six for orbital math!",
					"What is 10 + 6?",
					"1 Ten and 6 Ones = 16!",
					"10 + 6 = 16! Square Sixteen Rocket!",
					70, 4, 0, "place-value", 10, 6, 16, 16, 1, 1, [14, 15, 16, 18], 16, lvl, "10 + Ones Place Value")
			return _make_puzzle("s-ten-2-46", "Countdown Take-Away", shrine_id, 6, "Six",
				"Ten detaches 4 booster blocks after liftoff!",
				"What is 10 − 4?",
				"4 + 6 = 10, so 10 − 4 = 6!",
				"10 − 4 = 6! Smooth stage separation!",
				55, 3, 0, "take-away", 10, 4, 6, 10, 1, 1, [4, 5, 6, 7], 6, lvl, "Countdown 10 − 4")

		"shrine-ten-3":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-ten-3-24", "One Booster Detached", shrine_id, 9, "Nine",
					"Ten lets 1 tiny capsule float down softly!",
					"What is 10 − 1?",
					"Count back 1 from 10: 9!",
					"10 − 1 = 9! Nine-blocks square!",
					45, 2, 0, "take-away", 10, 1, 9, 10, 1, 1, [8, 9, 10], 9, lvl, "10 − 1 = 9")
			elif lvl == "master-6-8":
				return _make_puzzle("s-ten-3-68", "Share 20 Between 2 Rockets", shrine_id, 10, "Ten",
					"Share 20 fuel cells evenly between 2 space rockets!",
					"What is 20 ÷ 2?",
					"10 + 10 = 20 -> 10 for each rocket!",
					"20 ÷ 2 = 10! Twin Ten Rockets ready!",
					70, 4, 0, "fair-share", 20, 2, 10, 20, 2, 10, [5, 8, 10, 12], 10, lvl, "Half of 20 (÷ 2)")
			return _make_puzzle("s-ten-3-46", "8 + ___ = 10 Bond", shrine_id, 2, "Two",
				"Octoblock fills 8 rocket slots. Finish the Ten!",
				"8 + ___ = 10?",
				"Tap the 2 empty slots!",
				"8 + 2 = 10! Rocket bond complete!",
				55, 3, 0, "ten-frame", 8, 2, 2, 10, 2, 5, [1, 2, 3, 4], 2, lvl, "8 + 2 = 10 Bond")

		"shrine-twelve-1":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-twelve-1-24", "Ten Plus Two = Twelve!", shrine_id, 12, "Twelve",
					"Look at Twelve: 1 orange Ten and 2 orange Ones!",
					"What is 10 + 2?",
					"10, 11, 12!",
					"10 + 2 = 12! Twelve! Super Rectangle!",
					45, 2, 0, "place-value", 10, 2, 12, 12, 1, 1, [10, 11, 12], 12, lvl, "10 + 2 = 12")
			elif lvl == "master-6-8":
				return _make_puzzle("s-twelve-1-68", "Two Sixes Conservatory", shrine_id, 12, "Twelve",
					"Twelve rearranges her garden beds into 2×6!",
					"What is 2 rows × 6 columns?",
					"Double 6 = 12!",
					"2 × 6 = 12! Super-Rectangle Array!",
					70, 4, 0, "array-grid", 2, 6, 12, 12, 2, 6, [8, 10, 12, 16], 12, lvl, "2 × 6 Array")
			return _make_puzzle("s-twelve-1-46", "3×4 Super Rectangle!", shrine_id, 12, "Twelve",
				"Twelve snaps into 3 rows of 4 garden planters!",
				"What is 3 rows × 4 columns?",
				"Count by 4s: 4, 8, 12!",
				"3 × 4 = 12! Twelve in array meditation!",
				60, 3, 0, "array-grid", 3, 4, 12, 12, 3, 4, [7, 10, 12, 16], 12, lvl, "3 × 4 Array")

		"shrine-twelve-2":
			if lvl == "explorer-2-4":
				return _make_puzzle("s-twelve-2-24", "Eleven Adds One!", shrine_id, 12, "Twelve",
					"Footballer Eleven kicks one more ball into the goal!",
					"What is 11 + 1?",
					"One more after 11 is 12!",
					"11 + 1 = 12! Goal for Twelve!",
					45, 2, 0, "combine", 11, 1, 12, 12, 1, 1, [10, 11, 12], 12, lvl, "11 + 1 = 12")
			elif lvl == "master-6-8":
				return _make_puzzle("s-twelve-2-68", "Twelve Minus Five", shrine_id, 7, "Seven",
					"Twelve shares 5 sunlit flowers with Five!",
					"What is 12 − 5?",
					"5 + 7 = 12, so 12 − 5 = 7!",
					"12 − 5 = 7! Lucky Seven blooms!",
					70, 4, 0, "take-away", 12, 5, 7, 12, 1, 1, [5, 6, 7, 8], 7, lvl, "12 − 5 Subtraction")
			return _make_puzzle("s-twelve-2-46", "Twelve Take Away Two", shrine_id, 10, "Ten",
				"Twelve sets aside her 2 Ones to rest!",
				"What is 12 − 2?",
				"Take the 2 Ones away from 10 + 2 -> 10!",
				"12 − 2 = 10! Clean Ten!",
				55, 3, 0, "take-away", 12, 2, 10, 12, 1, 1, [8, 9, 10, 11], 10, lvl, "12 − 2 = 10")

		_: # shrine-twelve-3
			if lvl == "explorer-2-4":
				return _make_puzzle("s-twelve-3-24", "Six + Six Sunflowers", shrine_id, 12, "Twelve",
					"Two rows of 6 sunflowers bloom side by side!",
					"What is 6 + 6?",
					"Double 6 makes 12!",
					"6 + 6 = 12! Twelve! Super Rectangle!",
					45, 2, 0, "combine", 6, 6, 12, 12, 1, 1, [10, 12, 14], 12, lvl, "6 + 6 = 12")
			elif lvl == "master-6-8":
				return _make_puzzle("s-twelve-3-68", "Four-Bed Garden Share", shrine_id, 3, "Three",
					"Plant 12 glowing roses equally in 4 garden beds!",
					"What is 12 ÷ 4?",
					"3 rows of 4 -> 3 in each of the 4 beds!",
					"12 ÷ 4 = 3 roses per bed! Super Array Sharing!",
					70, 4, 0, "fair-share", 12, 4, 3, 12, 4, 3, [2, 3, 4, 6], 3, lvl, "Divide 12 by 4")
			return _make_puzzle("s-twelve-3-46", "Half of Twelve (12 ÷ 2)", shrine_id, 6, "Six",
				"Share 12 clock petals evenly into 2 halves!",
				"What is 12 ÷ 2?",
				"6 + 6 = 12 -> half of 12 is 6!",
				"12 ÷ 2 = 6! Two matching Sixes!",
				60, 3, 0, "fair-share", 12, 2, 6, 12, 2, 6, [4, 5, 6, 8], 6, lvl, "Half of 12")
