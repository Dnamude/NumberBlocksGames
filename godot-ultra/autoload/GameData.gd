extends Node

const SETTINGS_PATH := "user://settings.json"
const STICKERS_PATH := "user://stickers.json"
const PROGRESS_PATH := "user://progress.json"

const MATH_SKILL_ORDER: Array[String] = [
	"counting",
	"subitizing",
	"bonds-to-10",
	"add-sub",
	"patterns",
	"multiplication-arrays",
	"division-fair-share",
	"place-value",
]

const RAINBOW_HEX := [
	"#E53935", # 1 Red
	"#FB8C00", # 2 Orange
	"#FDD835", # 3 Yellow
	"#43A047", # 4 Green
	"#29B6F6", # 5 Blue
	"#5C6BC0", # 6 Indigo
	"#AB47BC", # 7 Violet
]

var settings: Dictionary = {
	"music_enabled": true,
	"sfx_enabled": true,
	"voice_enabled": true,
	"auto_steer_assist": true,
	"max_count_target": 10,
	"car_speed": "normal",
	"race_length": "medium",
	"dramatic_slow_mo": true,
	"number_magnet_strength": 70,
	"count_arch_behavior": "keep",
	"race_math_ops": "add-sub",
	"split_obstacles": true,
	"roaming_ones_count": 3,
	"explore_roaming_count": 12,
	"explore_buddy_collision": "combine",
	"course_layout": "grand-prix",
	"racer_abilities": true,
	"atmosphere_theme": "morning",
	"weather": "clear",
	"quality_tier": "ultra",
	"split_screen": false,
	"show_fps_overlay": false,
	"education_level": "builder-4-6",
	"settings_version": 2,
}

const STICKER_CATALOG := [
	{"id": "first-rally", "title": "First Rally!", "desc": "Finish your very first Numberblock race!", "color": "#43A047"},
	{"id": "count-to-five", "title": "High Five!", "desc": "Reach Numberblock 5 in a race!", "color": "#29B6F6"},
	{"id": "count-to-ten", "title": "Ten Rocket!", "desc": "Count or combine all the way to 10!", "color": "#E53935"},
	{"id": "four-wheel-drive", "title": "Four-Wheel Drive", "desc": "Race with Four's 4x4 square rally jeep!", "color": "#66BB6A"},
	{"id": "friend-combiner", "title": "Friend Combiner", "desc": "Combine with a friend using + magic!", "color": "#FB8C00"},
	{"id": "ramp-jumper", "title": "Super Jump!", "desc": "Launch high off a rally boost ramp!", "color": "#FDD835"},
	{"id": "blob-collector", "title": "Blob Collector", "desc": "Collect 10 glowing Numberblobs in one race!", "color": "#AB47BC"},
	{"id": "one-lifts-trophy", "title": "Only One Trophy!", "desc": "Win 1st Place as Numberblock One!", "color": "#EF5350"},
	{"id": "ten-rocket-star", "title": "Ten Rocket Star", "desc": "Cross the finish line as Ten!", "color": "#D32F2F"},
	{"id": "super-rectangle-twelve", "title": "Super Rectangle!", "desc": "Reach Numberblock 12 in a rally!", "color": "#FB8C00"},
	{"id": "twenty-champion", "title": "Twenty Champion!", "desc": "Reach big Twenty in a race!", "color": "#FFA726"},
	{"id": "rebuild-hero", "title": "Rebuild Hero", "desc": "Repair your Numberblock at a Pit-Stop!", "color": "#EC407A"},
	{"id": "perfect-dodger", "title": "Perfect Dodger", "desc": "Pass a Rebuild Arch with zero damage!", "color": "#26A69A"},
	{"id": "split-screen-team", "title": "Co-Op Team Turbo", "desc": "Race together in 2-Player Split-Screen!", "color": "#7E57C2"},
	{"id": "numberland-explorer", "title": "Island Explorer", "desc": "Hop out of your kart and explore Numberland on foot!", "color": "#10B981"},
	{"id": "quest-hero", "title": "Math Quest Hero", "desc": "Help 3 Numberblock friends on Numberland Island!", "color": "#F59E0B"},
	{"id": "pad-master", "title": "Weight Pad Master", "desc": "Unlock a Weight Pad with the exact right Numberblock!", "color": "#26C6DA"},
	{"id": "super-shaper", "title": "Super Rectangle Shaper", "desc": "Reshape a Numberblock into a new rectangle array!", "color": "#FF7043"},
	{"id": "world-builder", "title": "World Builder", "desc": "Transform 3 districts on Numberland Island!", "color": "#66BB6A"},
]

var stickers: Dictionary = {}
var math_skills: Dictionary = {}
var island_save: Dictionary = {}
var _specs_cache: Dictionary = {}

const COURSE_SPECS := {
	"classic": {
		"id": "classic",
		"name": "Mount Numberland",
		"subtitle": "Mount Numberland Alpine Rally",
		"short_name": "Classic",
		"road_half_width": 11.0,
		"biome": "alpine",
	},
	"grand-prix": {
		"id": "grand-prix",
		"name": "Switchback GP",
		"subtitle": "Switchback Grand Prix Championship",
		"short_name": "Grand Prix",
		"road_half_width": 12.6,
		"biome": "canyon",
	},
	"coaster": {
		"id": "coaster",
		"name": "Sky Coaster",
		"subtitle": "Sky Coaster Cloud Circuit",
		"short_name": "Coaster",
		"road_half_width": 11.4,
		"biome": "sky",
	},
}

const SPEED_PRESETS := {
	"gentle": {
		"cruise": 15.0,
		"boost_bonus": 7.0,
		"steer_speed": 8.5,
	},
	"slow": {
		"cruise": 15.0,
		"boost_bonus": 7.0,
		"steer_speed": 8.5,
	},
	"normal": {
		"cruise": 20.5,
		"boost_bonus": 9.0,
		"steer_speed": 10.5,
	},
	"zoom": {
		"cruise": 28.0,
		"boost_bonus": 11.5,
		"steer_speed": 12.5,
	},
	"fast": {
		"cruise": 28.0,
		"boost_bonus": 11.5,
		"steer_speed": 12.5,
	},
}

const TRACK_LENGTHS := {
	"short": 950.0,
	"medium": 1550.0,
	"long": 2350.0,
}

func _ready() -> void:
	_build_all_specs()
	load_settings()
	_load_stickers()
	load_progress()

func clamp_nb_id(n: int) -> int:
	return clampi(n, 1, 20)

func get_spec(id: int) -> Dictionary:
	if _specs_cache.is_empty():
		_build_all_specs()
	var clamped: int = clamp_nb_id(id)
	return _specs_cache[clamped]

func get_course_spec(layout: String) -> Dictionary:
	if COURSE_SPECS.has(layout):
		return COURSE_SPECS[layout]
	return COURSE_SPECS["grand-prix"]

func get_speed_preset(speed_key: String) -> Dictionary:
	if SPEED_PRESETS.has(speed_key):
		return SPEED_PRESETS[speed_key]
	return SPEED_PRESETS["normal"]

func get_track_length(length_key: String) -> float:
	if TRACK_LENGTHS.has(length_key):
		return float(TRACK_LENGTHS[length_key])
	return 1550.0

func save_settings() -> void:
	var file := FileAccess.open(SETTINGS_PATH, FileAccess.WRITE)
	if file == null:
		return
	file.store_string(JSON.stringify(settings, "\t"))
	file.close()

func load_settings() -> void:
	if not FileAccess.file_exists(SETTINGS_PATH):
		return
	var file := FileAccess.open(SETTINGS_PATH, FileAccess.READ)
	if file == null:
		return
	var text := file.get_as_text()
	file.close()
	var parsed: Variant = JSON.parse_string(text)
	if parsed is Dictionary:
		var old_ver: int = int(parsed.get("settings_version", 1))
		for key in settings.keys():
			if parsed.has(key):
				settings[key] = parsed[key]
		settings["explore_roaming_count"] = clampi(int(settings.get("explore_roaming_count", 12)), 0, 20)
		var bc: String = str(settings.get("explore_buddy_collision", "combine"))
		if not (bc in ["combine", "ask", "bounce", "wave"]):
			settings["explore_buddy_collision"] = "combine"
		if old_ver < 2:
			# Upgrade from v3.1.0 back to full native-resolution Ultra by default
			settings["quality_tier"] = "ultra"
			settings["settings_version"] = 2
			save_settings()

func unlock_sticker(id: String) -> bool:
	if id.is_empty():
		return false
	if bool(stickers.get(id, false)):
		return false
	stickers[id] = true
	_save_stickers()
	return true

func get_unlocked_stickers() -> Array:
	var unlocked: Array = []
	for key in stickers.keys():
		if bool(stickers[key]):
			unlocked.append(key)
	return unlocked

func _save_stickers() -> void:
	var file := FileAccess.open(STICKERS_PATH, FileAccess.WRITE)
	if file == null:
		return
	file.store_string(JSON.stringify(stickers, "\t"))
	file.close()

func _load_stickers() -> void:
	if not FileAccess.file_exists(STICKERS_PATH):
		return
	var file := FileAccess.open(STICKERS_PATH, FileAccess.READ)
	if file == null:
		return
	var text := file.get_as_text()
	file.close()
	var parsed: Variant = JSON.parse_string(text)
	if parsed is Dictionary:
		stickers = parsed

func _ensure_math_skills_defaults() -> void:
	for k in MATH_SKILL_ORDER:
		if not math_skills.has(k) or not (math_skills[k] is Dictionary):
			math_skills[k] = {
				"attempts": 0,
				"correct": 0,
				"streak": 0,
				"mastery_pct": 0,
			}

func load_progress() -> void:
	_ensure_math_skills_defaults()
	if not FileAccess.file_exists(PROGRESS_PATH):
		return
	var file := FileAccess.open(PROGRESS_PATH, FileAccess.READ)
	if file == null:
		return
	var text := file.get_as_text()
	file.close()
	var parsed: Variant = JSON.parse_string(text)
	if parsed is Dictionary:
		var saved_skills: Variant = parsed.get("math_skills", {})
		if saved_skills is Dictionary:
			for k in MATH_SKILL_ORDER:
				if (saved_skills as Dictionary).has(k) and (saved_skills as Dictionary)[k] is Dictionary:
					var src: Dictionary = (saved_skills as Dictionary)[k]
					math_skills[k] = {
						"attempts": maxi(0, int(src.get("attempts", 0))),
						"correct": maxi(0, int(src.get("correct", 0))),
						"streak": maxi(0, int(src.get("streak", 0))),
						"mastery_pct": clampi(int(src.get("mastery_pct", 0)), 0, 100),
					}
		var saved_island: Variant = parsed.get("island_save", {})
		if saved_island is Dictionary:
			island_save = (saved_island as Dictionary).duplicate(true)

func save_progress() -> void:
	_ensure_math_skills_defaults()
	var file := FileAccess.open(PROGRESS_PATH, FileAccess.WRITE)
	if file == null:
		return
	var payload := {
		"math_skills": math_skills,
		"island_save": island_save,
	}
	file.store_string(JSON.stringify(payload, "\t"))
	file.close()

func record_math_attempt(skill_key: String, correct: bool) -> void:
	_ensure_math_skills_defaults()
	var k: String = skill_key if math_skills.has(skill_key) else "counting"
	var entry: Dictionary = math_skills[k]
	var attempts: int = int(entry.get("attempts", 0)) + 1
	var right: int = int(entry.get("correct", 0)) + (1 if correct else 0)
	var streak: int = (int(entry.get("streak", 0)) + 1) if correct else 0
	var raw_acc: float = (float(right) / float(maxi(1, attempts))) * 100.0
	var pct: int = 0
	if attempts == 1:
		pct = 85 if correct else 25
	elif correct:
		var conf: float = minf(100.0, 65.0 + float(streak) * 10.0)
		pct = clampi(roundi(raw_acc * 0.72 + conf * 0.28), 0, 100)
	else:
		pct = clampi(roundi(raw_acc * 0.85), 10, 100)
	math_skills[k] = {
		"attempts": attempts,
		"correct": right,
		"streak": streak,
		"mastery_pct": pct,
	}
	save_progress()

func get_skill_mastery_pct(skill_key: String) -> int:
	_ensure_math_skills_defaults()
	var entry: Dictionary = math_skills.get(skill_key, {})
	return clampi(int(entry.get("mastery_pct", 0)), 0, 100)

func get_recommended_education_level() -> String:
	_ensure_math_skills_defaults()
	var b_sum: int = get_skill_mastery_pct("bonds-to-10") + get_skill_mastery_pct("add-sub") + get_skill_mastery_pct("patterns")
	var b_att: int = int(math_skills["bonds-to-10"].get("attempts", 0)) + int(math_skills["add-sub"].get("attempts", 0))
	if b_att >= 3 and float(b_sum) / 3.0 >= 78.0:
		return "master-6-8"
	var e_sum: int = get_skill_mastery_pct("counting") + get_skill_mastery_pct("subitizing")
	var e_att: int = int(math_skills["counting"].get("attempts", 0)) + int(math_skills["subitizing"].get("attempts", 0))
	if e_att >= 2 and float(e_sum) / 2.0 < 55.0:
		return "explorer-2-4"
	return "builder-4-6"

func get_weakest_skill(edu_level: String) -> String:
	_ensure_math_skills_defaults()
	var order: Array[String] = ["bonds-to-10", "add-sub", "patterns", "subitizing"]
	if edu_level == "explorer-2-4":
		order = ["counting", "subitizing", "patterns", "add-sub"]
	elif edu_level == "master-6-8":
		order = ["multiplication-arrays", "division-fair-share", "place-value", "bonds-to-10"]
	var best_key: String = ""
	var best_score: int = 9999
	for k in order:
		var entry: Dictionary = math_skills.get(k, {})
		var attempts: int = int(entry.get("attempts", 0))
		if attempts == 0:
			continue
		var pct: int = int(entry.get("mastery_pct", 0))
		var streak: int = int(entry.get("streak", 0))
		var score: int = pct + (18 if streak >= 2 else 0)
		if pct < 82 and score < best_score:
			best_score = score
			best_key = k
	return best_key

func save_island_progress(state: Dictionary) -> void:
	island_save = state.duplicate(true)
	save_progress()

func load_island_progress() -> Dictionary:
	return island_save.duplicate(true)

func reset_island_progress() -> void:
	island_save.clear()
	math_skills.clear()
	_ensure_math_skills_defaults()
	save_progress()

func get_progress_summary() -> Dictionary:
	_ensure_math_skills_defaults()
	var total_solved: int = 0
	var total_attempts: int = 0
	for k in MATH_SKILL_ORDER:
		var entry: Dictionary = math_skills[k]
		total_solved += int(entry.get("correct", 0))
		total_attempts += int(entry.get("attempts", 0))
	return {
		"skills": math_skills.duplicate(true),
		"total_solved": total_solved,
		"total_attempts": total_attempts,
		"recommended_level": get_recommended_education_level(),
		"island_save": island_save.duplicate(true),
	}

func _make_spec(
	id: int,
	nb_name: String,
	primary_hex: String,
	accent_hex: String,
	kart_hex: String,
	chassis_key: String,
	wheel_key: String,
	ability_kind: String,
	ability_name: String,
	ability_tag: String,
	ability_desc: String,
	ability_hex: String,
	catchphrase: String,
	offsets: Array,
	colors_hex: Array,
	borders_hex: Array = []
) -> Dictionary:
	var typed_offsets: Array[Vector2] = []
	var typed_colors: Array[Color] = []
	var typed_borders: Array[Color] = []
	for pt in offsets:
		typed_offsets.append(pt as Vector2)
	for hx in colors_hex:
		typed_colors.append(Color.html(hx as String))
	if borders_hex.size() == offsets.size():
		for bhx in borders_hex:
			typed_borders.append(Color.html(bhx as String))
	else:
		for _i in range(offsets.size()):
			typed_borders.append(Color(0.0, 0.0, 0.0, 0.0))

	return {
		"id": id,
		"name": nb_name,
		"primary_color": Color.html(primary_hex),
		"accent_color": Color.html(accent_hex),
		"kart_color": Color.html(kart_hex),
		"wheels": id,
		"chassis_key": chassis_key,
		"wheel_key": wheel_key,
		"ability_kind": ability_kind,
		"ability_name": ability_name,
		"ability_tag": ability_tag,
		"ability_desc": ability_desc,
		"ability_color": Color.html(ability_hex),
		"catchphrase": catchphrase,
		"block_offsets": typed_offsets,
		"block_colors": typed_colors,
		"block_borders": typed_borders,
	}

func _build_all_specs() -> void:
	_specs_cache.clear()

	# 1
	_specs_cache[1] = _make_spec(
		1, "One", "#E53935", "#FFCDD2", "#EF5350",
		"chassis_unicycle", "wheel_mono",
		"slipstream", "Pocket Slipstream", "DRAFT",
		"Draft behind rivals for a zooming slipstream burst!", "#E53935",
		"One! Only one can lift the trophy!",
		[Vector2(0, 0)],
		["#E53935"]
	)

	# 2
	_specs_cache[2] = _make_spec(
		2, "Two", "#FB8C00", "#8E24AA", "#FFA726",
		"chassis_moto", "wheel_sport",
		"air-ace", "Dancing-Shoes Hop", "HOP+",
		"Higher jumps + turbo burst when landing ramps!", "#FB8C00",
		"Two! Two dancing shoes and cool glasses!",
		[Vector2(0, 0), Vector2(0, 1)],
		["#FB8C00", "#FB8C00"]
	)

	# 3
	_specs_cache[3] = _make_spec(
		3, "Three", "#FDD835", "#E53935", "#FFEE58",
		"chassis_trike", "wheel_sport",
		"boost-charge", "Juggler's Sparkle", "TURBO+",
		"+50% faster Turbo meter from Numberblobs & gates!", "#F9A825",
		"Three! Look at me, one two three!",
		[Vector2(0, 0), Vector2(0, 1), Vector2(0, 2)],
		["#FDD835", "#FDD835", "#FDD835"]
	)

	# 4
	_specs_cache[4] = _make_spec(
		4, "Four", "#43A047", "#1B5E20", "#66BB6A",
		"chassis_jeep", "wheel_offroad",
		"terrain-armor", "4x4 All-Terrain Grip", "4x4",
		"Mud-puddle immune + extra grippy corner handling!", "#43A047",
		"Four! Four-wheel drive!",
		[Vector2(-0.5, 0), Vector2(0.5, 0), Vector2(-0.5, 1), Vector2(0.5, 1)],
		["#43A047", "#43A047", "#43A047", "#43A047"]
	)

	# 5
	_specs_cache[5] = _make_spec(
		5, "Five", "#29B6F6", "#E53935", "#29B6F6",
		"chassis_cruiser", "wheel_sport",
		"blob-surge", "High-Five Star Surge", "5*",
		"Every 4 Numberblobs triggers an automatic Star Turbo!", "#29B6F6",
		"Five! High five, super star!",
		[Vector2(0, 0), Vector2(0, 1), Vector2(0, 2), Vector2(0, 3), Vector2(0, 4)],
		["#29B6F6", "#29B6F6", "#29B6F6", "#29B6F6", "#29B6F6"]
	)

	# 6
	_specs_cache[6] = _make_spec(
		6, "Six", "#7E57C2", "#FFFFFF", "#9575CD",
		"chassis_cruiser", "wheel_sport",
		"lucky-dice", "Lucky Dice Roll", "DICE",
		"Rolls lucky 1-6 dice every 12s for surprise boosts!", "#7E57C2",
		"Six! Roll the dice, vroom vroom!",
		[
			Vector2(-0.5, 0), Vector2(0.5, 0),
			Vector2(-0.5, 1), Vector2(0.5, 1),
			Vector2(-0.5, 2), Vector2(0.5, 2),
		],
		["#7E57C2", "#7E57C2", "#7E57C2", "#7E57C2", "#7E57C2", "#7E57C2"]
	)

	# 7 (Rainbow)
	var off7: Array = []
	var col7: Array = []
	for i in range(7):
		off7.append(Vector2(0, i))
		col7.append(RAINBOW_HEX[i])
	_specs_cache[7] = _make_spec(
		7, "Seven", "#AB47BC", "#FDD835", "#26C6DA",
		"chassis_cruiser", "wheel_f1",
		"rainbow-shield", "Lucky Rainbow Shield", "SHIELD",
		"Shimmering rainbow shield blocks 1 boulder split!", "#AB47BC",
		"Seven! Lucky rainbow racer!",
		off7, col7
	)

	# 8
	var off8: Array = []
	var col8: Array = []
	for y in range(4):
		off8.append(Vector2(-0.5, y))
		off8.append(Vector2(0.5, y))
		col8.append("#EC407A")
		col8.append("#EC407A")
	_specs_cache[8] = _make_spec(
		8, "Eight", "#EC407A", "#880E4F", "#F06292",
		"chassis_jeep", "wheel_offroad",
		"apex-master", "Octoblock Grip", "APEX",
		"Crisper cornering + 35% faster Drift Mini-Turbo charge!", "#EC407A",
		"Eight! Octoblock, race!",
		off8, col8
	)

	# 9 (3 shades of grey)
	var off9: Array = []
	var col9: Array = []
	for y in range(3):
		off9.append(Vector2(-1.0, y))
		off9.append(Vector2(0.0, y))
		off9.append(Vector2(1.0, y))
		col9.append("#BDBDBD")
		col9.append("#9E9E9E")
		col9.append("#757575")
	_specs_cache[9] = _make_spec(
		9, "Nine", "#9E9E9E", "#424242", "#78909C",
		"chassis_cruiser", "wheel_sport",
		"sneeze-jet", "Ah-CHOO Jet!", "JET",
		"Comic sneeze launches a safe rocket burst every 14s!", "#607D8B",
		"Nine! Nice day for it! Achoo!",
		off9, col9
	)

	# 10 (Red-bordered white ten-block)
	var off10: Array = []
	var col10: Array = []
	var brd10: Array = []
	for y in range(5):
		off10.append(Vector2(-0.5, y))
		off10.append(Vector2(0.5, y))
		col10.append("#FFFFFF")
		col10.append("#FFFFFF")
		brd10.append("#E53935")
		brd10.append("#E53935")
	_specs_cache[10] = _make_spec(
		10, "Ten", "#FFFFFF", "#E53935", "#E53935",
		"chassis_rocket", "wheel_f1",
		"rocket-start", "Rocket Blast-Off!", "ROCKET",
		"Fires an instant 2.6s Rocket Turbo right at GO!", "#D32F2F",
		"Ten! Blast off to the finish line!",
		off10, col10, brd10
	)

	# 11 (Ten + 1 red)
	var off11: Array = off10.duplicate()
	var col11: Array = col10.duplicate()
	var brd11: Array = brd10.duplicate()
	off11.append(Vector2(1.5, 0))
	col11.append("#E53935")
	brd11.append("#00000000")
	_specs_cache[11] = _make_spec(
		11, "Eleven", "#FFFFFF", "#E53935", "#E53935",
		"chassis_cruiser", "wheel_f1",
		"overtake-sprint", "Striker Overtake", "PASS+",
		"Extra sprint burst every time you pass a rival car!", "#FF7043",
		"Eleven! Football fan, goal!",
		off11, col11, brd11
	)

	# 12 (3x4 Super Rectangle: 10 white + 2 orange)
	var off12: Array = [
		Vector2(-1, 0), Vector2(0, 0), Vector2(1, 0),
		Vector2(-1, 1), Vector2(0, 1), Vector2(1, 1),
		Vector2(-1, 2), Vector2(0, 2), Vector2(1, 2),
		Vector2(-1, 3), Vector2(0, 3), Vector2(1, 3),
	]
	var col12: Array = [
		"#FFFFFF", "#FFFFFF", "#FFFFFF",
		"#FFFFFF", "#FFFFFF", "#FFFFFF",
		"#FFFFFF", "#FFFFFF", "#FB8C00",
		"#FFFFFF", "#FFFFFF", "#FB8C00",
	]
	var brd12: Array = [
		"#E53935", "#E53935", "#E53935",
		"#E53935", "#E53935", "#E53935",
		"#E53935", "#E53935", "#00000000",
		"#E53935", "#E53935", "#00000000",
	]
	_specs_cache[12] = _make_spec(
		12, "Twelve", "#FB8C00", "#E53935", "#FB8C00",
		"chassis_limo", "wheel_f1",
		"apex-master", "Super Rectangle Apex", "APEX+",
		"Super balanced cornering + 45% faster Drift charge!", "#FB8C00",
		"Twelve! Super rectangle, three by four!",
		off12, col12, brd12
	)

	# 13 (10 white + 3 yellow)
	var off13: Array = []
	var col13: Array = []
	var brd13: Array = []
	for y in range(5):
		off13.append(Vector2(-1, y))
		off13.append(Vector2(0, y))
		col13.append("#FFFFFF")
		col13.append("#FFFFFF")
		brd13.append("#E53935")
		brd13.append("#E53935")
	for y in range(3):
		off13.append(Vector2(1, y))
		col13.append("#FDD835")
		brd13.append("#00000000")
	_specs_cache[13] = _make_spec(
		13, "Thirteen", "#FDD835", "#E53935", "#FFEE58",
		"chassis_trike", "wheel_sport",
		"air-ace", "Lucky Juggle Jump", "AIR+",
		"Higher hops + bonus boost charge when hopping rocks!", "#26A69A",
		"Thirteen! Ten and three, woo-hoo!",
		off13, col13, brd13
	)

	# 14 (10 white + 4 green)
	var off14: Array = off10.duplicate()
	var col14: Array = col10.duplicate()
	var brd14: Array = brd10.duplicate()
	for y in [5, 6]:
		off14.append(Vector2(-0.5, y))
		off14.append(Vector2(0.5, y))
		col14.append("#43A047")
		col14.append("#43A047")
		brd14.append("#00000000")
		brd14.append("#00000000")
	_specs_cache[14] = _make_spec(
		14, "Fourteen", "#43A047", "#E53935", "#66BB6A",
		"chassis_skate_deck", "wheel_sport",
		"air-ace", "Extreme Skate Air", "SKATE",
		"Mega ramp launches + 2.4s landing turbo surge!", "#5C6BC0",
		"Fourteen! Extreme double seven!",
		off14, col14, brd14
	)

	# 15 (10 white + 5 blue)
	var off15: Array = []
	var col15: Array = []
	var brd15: Array = []
	for y in range(5):
		off15.append(Vector2(-1, y))
		off15.append(Vector2(0, y))
		col15.append("#FFFFFF")
		col15.append("#FFFFFF")
		brd15.append("#E53935")
		brd15.append("#E53935")
	for y in range(5):
		off15.append(Vector2(1, y))
		col15.append("#29B6F6")
		brd15.append("#00000000")
	_specs_cache[15] = _make_spec(
		15, "Fifteen", "#29B6F6", "#E53935", "#29B6F6",
		"chassis_cruiser", "wheel_f1",
		"blob-surge", "Step-Squad Surge", "STEP",
		"Double blob charge + automatic turbo every 4 blobs!", "#43A047",
		"Fifteen! Super secret Step Squad!",
		off15, col15, brd15
	)

	# 16 (4x4 Big Square: 10 white + 6 purple)
	var off16: Array = [
		Vector2(-1.5, 0), Vector2(-0.5, 0), Vector2(0.5, 0), Vector2(1.5, 0),
		Vector2(-1.5, 1), Vector2(-0.5, 1), Vector2(0.5, 1), Vector2(1.5, 1),
		Vector2(-1.5, 2), Vector2(-0.5, 2), Vector2(0.5, 2), Vector2(1.5, 2),
		Vector2(-1.5, 3), Vector2(-0.5, 3), Vector2(0.5, 3), Vector2(1.5, 3),
	]
	var col16: Array = [
		"#FFFFFF", "#FFFFFF", "#FFFFFF", "#7E57C2",
		"#FFFFFF", "#FFFFFF", "#FFFFFF", "#7E57C2",
		"#FFFFFF", "#FFFFFF", "#7E57C2", "#7E57C2",
		"#FFFFFF", "#FFFFFF", "#7E57C2", "#7E57C2",
	]
	var brd16: Array = [
		"#E53935", "#E53935", "#E53935", "#00000000",
		"#E53935", "#E53935", "#E53935", "#00000000",
		"#E53935", "#E53935", "#00000000", "#00000000",
		"#E53935", "#E53935", "#00000000", "#00000000",
	]
	_specs_cache[16] = _make_spec(
		16, "Sixteen", "#7E57C2", "#E53935", "#9575CD",
		"chassis_jeep", "wheel_offroad",
		"terrain-armor", "Big Square Smash!", "SMASH",
		"Mud-immune + smashes -1 boulders cleanly on contact!", "#8D6E63",
		"Sixteen! Four by four big square!",
		off16, col16, brd16
	)

	# 17 (10 white + 7 rainbow)
	var off17: Array = []
	var col17: Array = []
	var brd17: Array = []
	for y in range(5):
		off17.append(Vector2(-1, y))
		off17.append(Vector2(0, y))
		col17.append("#FFFFFF")
		col17.append("#FFFFFF")
		brd17.append("#E53935")
		brd17.append("#E53935")
	for y in range(5):
		off17.append(Vector2(1, y))
		col17.append(RAINBOW_HEX[y])
		brd17.append("#00000000")
	off17.append(Vector2(0, 5))
	col17.append(RAINBOW_HEX[5])
	brd17.append("#00000000")
	off17.append(Vector2(1, 5))
	col17.append(RAINBOW_HEX[6])
	brd17.append("#00000000")
	_specs_cache[17] = _make_spec(
		17, "Seventeen", "#AB47BC", "#E53935", "#26C6DA",
		"chassis_cruiser", "wheel_sport",
		"rainbow-shield", "Rainbow Paint Shield", "SHIELD+",
		"Blocks 1 hazard hit + splashes a rainbow paint boost!", "#42A5F5",
		"Seventeen! Ten and seven, let us paint!",
		off17, col17, brd17
	)

	# 18 (10 white + 8 pink)
	var off18: Array = []
	var col18: Array = []
	var brd18: Array = []
	for y in range(5):
		off18.append(Vector2(-1, y))
		off18.append(Vector2(0, y))
		col18.append("#FFFFFF")
		col18.append("#FFFFFF")
		brd18.append("#E53935")
		brd18.append("#E53935")
		off18.append(Vector2(1, y))
		col18.append("#EC407A")
		brd18.append("#00000000")
	for x in [-1, 0, 1]:
		off18.append(Vector2(x, 5))
		col18.append("#EC407A")
		brd18.append("#00000000")
	_specs_cache[18] = _make_spec(
		18, "Eighteen", "#EC407A", "#E53935", "#F06292",
		"chassis_rocket", "wheel_f1",
		"rocket-start", "Ray-Rider Nitro", "NITRO",
		"Rocket Blast-Off start + 15% longer turbo boosts!", "#E91E63",
		"Eighteen! Super speedy rectangle!",
		off18, col18, brd18
	)

	# 19 (10 white + 9 crazy grey)
	var off19: Array = []
	var col19: Array = []
	var brd19: Array = []
	for y in range(5):
		off19.append(Vector2(-1.5, y))
		off19.append(Vector2(-0.5, y))
		col19.append("#FFFFFF")
		col19.append("#FFFFFF")
		brd19.append("#E53935")
		brd19.append("#E53935")
	var nineteen_extras := [
		[Vector2(0.5, 0), "#BDBDBD"], [Vector2(1.5, 0), "#9E9E9E"],
		[Vector2(0.5, 1), "#9E9E9E"], [Vector2(1.5, 1), "#757575"],
		[Vector2(0.5, 2), "#757575"], [Vector2(1.5, 2), "#BDBDBD"],
		[Vector2(0.5, 3), "#BDBDBD"], [Vector2(1.5, 3), "#9E9E9E"],
		[Vector2(0.5, 4), "#757575"],
	]
	for item in nineteen_extras:
		off19.append(item[0])
		col19.append(item[1])
		brd19.append("#00000000")
	_specs_cache[19] = _make_spec(
		19, "Nineteen", "#9E9E9E", "#E53935", "#78909C",
		"chassis_cruiser", "wheel_offroad",
		"apex-master", "Crazy-Shape Agility", "AGILE",
		"Ultra-nimble slalom steering & instant bump recovery!", "#78909C",
		"Nineteen! Crazy shapes coming through!",
		off19, col19, brd19
	)

	# 20 (20 apricot with orange border)
	var off20: Array = []
	var col20: Array = []
	var brd20: Array = []
	for y in range(5):
		for x in [-1.5, -0.5, 0.5, 1.5]:
			off20.append(Vector2(x, y))
			col20.append("#FFCC80")
			brd20.append("#FB8C00")
	_specs_cache[20] = _make_spec(
		20, "Twenty", "#FFCC80", "#FB8C00", "#FFA726",
		"chassis_limo", "wheel_f1",
		"blob-surge", "Two-Tens Tango Surge", "TANGO",
		"Every 5 blobs fires a mega 2.2s Dance Turbo!", "#FFA000",
		"Twenty! Two tens, let us dance!",
		off20, col20, brd20
	)
