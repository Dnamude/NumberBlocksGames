class_name AudioDirector
extends Node

## Manages AudioServer bus hierarchy (Master + Limiter, Music, SFX, Engine, Ambience,
## Voice, UI) with real bus-level voice ducking, all 66 voice clip IDs (manifest.json + MP3s),
## procedural multi-harmonic player & 4-nearest rival 3D kart engines + lateral-slip tire
## screech, synthesized joyful marimba/chime SFX, and synchronized music stems.

const BUS_MASTER := &"Master"
const BUS_MUSIC := &"Music"
const BUS_SFX := &"SFX"
const BUS_ENGINE := &"Engine"
const BUS_AMBIENCE := &"Ambience"
const BUS_VOICE := &"Voice"
const BUS_UI := &"UI"
const RIVAL_ENGINE_SLOTS: int = 4

const CHARACTER_VOICE_PROFILES: Dictionary = {
	0: {"gender": "female", "slot": 0, "pitch": 1.24, "rate": 1.00}, # Announcer / Major Three
	1: {"gender": "female", "slot": 0, "pitch": 1.48, "rate": 1.02},
	2: {"gender": "male", "slot": 0, "pitch": 1.28, "rate": 1.00},
	3: {"gender": "female", "slot": 1, "pitch": 1.32, "rate": 1.02},
	4: {"gender": "male", "slot": 1, "pitch": 1.06, "rate": 0.96},
	5: {"gender": "female", "slot": 2, "pitch": 1.18, "rate": 0.99},
	6: {"gender": "female", "slot": 3, "pitch": 1.22, "rate": 1.01},
	7: {"gender": "male", "slot": 2, "pitch": 1.16, "rate": 0.98},
	8: {"gender": "male", "slot": 3, "pitch": 0.86, "rate": 0.95},
	9: {"gender": "male", "slot": 4, "pitch": 0.92, "rate": 0.95},
	10: {"gender": "female", "slot": 4, "pitch": 1.12, "rate": 1.00},
	11: {"gender": "female", "slot": 1, "pitch": 1.26, "rate": 1.03},
	12: {"gender": "female", "slot": 2, "pitch": 1.14, "rate": 0.97},
	13: {"gender": "male", "slot": 0, "pitch": 1.24, "rate": 1.04},
	14: {"gender": "male", "slot": 1, "pitch": 1.08, "rate": 1.02},
	15: {"gender": "female", "slot": 3, "pitch": 1.16, "rate": 1.00},
	16: {"gender": "female", "slot": 0, "pitch": 1.20, "rate": 1.01},
	17: {"gender": "male", "slot": 2, "pitch": 1.13, "rate": 0.98},
	18: {"gender": "male", "slot": 3, "pitch": 1.04, "rate": 1.05},
	19: {"gender": "female", "slot": 4, "pitch": 1.19, "rate": 1.00},
	20: {"gender": "male", "slot": 4, "pitch": 0.96, "rate": 0.98},
}

const FEMALE_VOICE_HINTS: Array[String] = [
	"female", "woman", "girl", "martha", "serena", "kate", "libby", "sonia",
	"maisie", "hazel", "susan", "stephanie", "fiona", "moira", "samantha",
	"victoria", "karen", "tessa", "ava", "allison", "zoe", "nicky", "kathy",
	"princess", "zira", "aria", "jenny", "ana", "emma", "clara", "amy",
	"joanna", "kendra", "kimberly", "salli", "ivy", "olivia", "alice",
	"shelley", "sandy", "ellen", "catherine", "en+f",
]

const MALE_VOICE_HINTS: Array[String] = [
	"daniel", "arthur", "oliver", "ryan", "alfie", "thomas", "george",
	"william", "graham", "malcolm", "alex", "fred", "ralph", "junior",
	"bruce", "david", "mark", "guy", "christopher", "eric", "davis",
	"jason", "tony", "steffan", "andrew", "brian", "roger", "matthew",
	"justin", "joey", "russell", "eddy", "reed", "grandpa", "rocko",
	"albert", "harry", "jack", "rishi", "lee", "en+m",
]

var _voice_clips: Dictionary = {}
var _voice_queue: Array[String] = []
var last_voice_keys: Array[String] = []
var _voice_player: AudioStreamPlayer

# Native OS TTS pools & QA/HUD Voice Telemetry
var last_spoken_text: String = ""
var last_spoken_speaker: int = 0
var last_tts_used: bool = false
var _tts_brit_female: Array[String] = []
var _tts_brit_male: Array[String] = []
var _tts_en_female: Array[String] = []
var _tts_en_male: Array[String] = []
var _tts_en_any: Array[String] = []
var _tts_utterance_seq: int = 0

var _engine_player: AudioStreamPlayer
var _engine_hi_player: AudioStreamPlayer
var _screech_player: AudioStreamPlayer
var _engine_wav: AudioStreamWAV
var _engine_hi_wav: AudioStreamWAV
var _screech_wav: AudioStreamWAV

var _music_player: AudioStreamPlayer
var _music_tracks: Dictionary = {}
var _race_sync_stream: AudioStreamSynchronized = null
var _music_mode: String = "menu"
var _music_duck: float = 1.0
var _music_target_duck: float = 1.0
var _stem_boost: float = 0.0
var _stem_target_boost: float = 0.0
var _stem_final: float = 0.0
var _stem_target_final: float = 0.0
var _stem_voice_duck: float = 1.0
var _stem_target_voice_duck: float = 1.0

var _sfx_players: Array[AudioStreamPlayer] = []
var _sfx_pool_idx: int = 0
var _ui_player: AudioStreamPlayer = null
var _ambience_player: AudioStreamPlayer = null
var _sfx_cache: Dictionary = {}
var _whoosh_pool: Array[AudioStreamPlayer3D] = []
var _whoosh_idx: int = 0
var _whoosh_wav: AudioStreamWAV = null
var _rival_engine_pool: Array[AudioStreamPlayer3D] = []
var _audio_world_parent: Node3D = null

# Bus indices & smooth bus-level voice ducking state
var _bus_music_idx: int = -1
var _bus_sfx_idx: int = -1
var _bus_engine_idx: int = -1
var _bus_ambience_idx: int = -1
var _bus_voice_idx: int = -1
var _bus_ui_idx: int = -1
var _bus_duck_env: float = 0.0
var _drama_duck_active: bool = false

var _eng_speed: float = 0.0
var _eng_boost: bool = false
var _eng_airborne: bool = false
var _eng_slip: float = 0.0
var _eng_active: bool = false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_configure_audio_buses()
	_setup_players()
	_load_voice_manifest()
	_init_tts_voices()
	_prebake_sfx()
	_prebake_engine()
	_prebake_music()
	set_music_mode("menu")


func _configure_audio_buses() -> void:
	# Ensure Master bus has a clean safety limiter (-1 dB ceiling) so layered kart/FX peaks never clip
	var master_idx: int = AudioServer.get_bus_index(BUS_MASTER)
	if master_idx >= 0:
		var has_limiter: bool = false
		for i in range(AudioServer.get_bus_effect_count(master_idx)):
			if AudioServer.get_bus_effect(master_idx, i) is AudioEffectLimiter:
				has_limiter = true
				break
		if not has_limiter:
			var limiter := AudioEffectLimiter.new()
			limiter.ceiling_db = -1.0
			limiter.threshold_db = -2.0
			limiter.soft_clip_db = 2.0
			AudioServer.add_bus_effect(master_idx, limiter)

	_bus_music_idx = _ensure_bus(BUS_MUSIC, BUS_MASTER)
	_bus_sfx_idx = _ensure_bus(BUS_SFX, BUS_MASTER)
	_bus_engine_idx = _ensure_bus(BUS_ENGINE, BUS_MASTER)
	_bus_ambience_idx = _ensure_bus(BUS_AMBIENCE, BUS_MASTER)
	_bus_voice_idx = _ensure_bus(BUS_VOICE, BUS_MASTER)
	_bus_ui_idx = _ensure_bus(BUS_UI, BUS_MASTER)


func _ensure_bus(bus_name: StringName, send_to: StringName) -> int:
	var idx: int = AudioServer.get_bus_index(bus_name)
	if idx == -1:
		AudioServer.add_bus()
		idx = AudioServer.bus_count - 1
		AudioServer.set_bus_name(idx, bus_name)
		AudioServer.set_bus_send(idx, send_to)
		AudioServer.set_bus_volume_db(idx, 0.0)
	return idx


func _exit_tree() -> void:
	shutdown()


func shutdown() -> void:
	set_process(false)
	if not _tts_en_any.is_empty() and DisplayServer.has_method("tts_stop"):
		DisplayServer.tts_stop()
	for player in [_voice_player, _engine_player, _engine_hi_player, _screech_player, _music_player, _ui_player, _ambience_player]:
		if is_instance_valid(player):
			player.stop()
			player.stream = null
	for p in _sfx_players:
		if is_instance_valid(p):
			p.stop()
			p.stream = null
	for wp in _whoosh_pool:
		if is_instance_valid(wp):
			wp.stop()
			wp.stream = null
			wp.queue_free()
	_whoosh_pool.clear()
	for rp in _rival_engine_pool:
		if is_instance_valid(rp):
			rp.stop()
			rp.stream = null
			rp.queue_free()
	_rival_engine_pool.clear()
	# Restore bus volumes cleanly on exit
	for b_idx in [_bus_music_idx, _bus_sfx_idx, _bus_engine_idx, _bus_ambience_idx]:
		if b_idx >= 0 and b_idx < AudioServer.bus_count:
			AudioServer.set_bus_volume_db(b_idx, 0.0)
	if _race_sync_stream != null:
		for i in range(_race_sync_stream.stream_count):
			_race_sync_stream.set_sync_stream(i, null)
		_race_sync_stream.stream_count = 0
		_race_sync_stream = null
	_voice_queue.clear()
	_music_tracks.clear()
	_sfx_cache.clear()
	_voice_clips.clear()
	_tts_brit_female.clear()
	_tts_brit_male.clear()
	_tts_en_female.clear()
	_tts_en_male.clear()
	_tts_en_any.clear()


func attach_3d_audio_parent(world_root: Node3D) -> void:
	if _audio_world_parent == world_root and not _whoosh_pool.is_empty() and not _rival_engine_pool.is_empty():
		return
	for wp in _whoosh_pool:
		if is_instance_valid(wp):
			wp.queue_free()
	_whoosh_pool.clear()
	for rp in _rival_engine_pool:
		if is_instance_valid(rp):
			rp.queue_free()
	_rival_engine_pool.clear()
	_audio_world_parent = world_root
	if not is_instance_valid(world_root):
		return
	for i in range(4):
		var p3d := AudioStreamPlayer3D.new()
		p3d.name = "PassbyWhoosh3D_%d" % i
		p3d.bus = BUS_SFX
		p3d.doppler_tracking = AudioStreamPlayer3D.DOPPLER_TRACKING_PHYSICS_STEP
		p3d.unit_size = 7.0
		p3d.max_distance = 52.0
		p3d.volume_db = -3.0
		world_root.add_child(p3d)
		_whoosh_pool.append(p3d)

	for i in range(RIVAL_ENGINE_SLOTS):
		var rp3d := AudioStreamPlayer3D.new()
		rp3d.name = "RivalEngine3D_%d" % i
		rp3d.bus = BUS_ENGINE
		rp3d.doppler_tracking = AudioStreamPlayer3D.DOPPLER_TRACKING_PHYSICS_STEP
		rp3d.attenuation_model = AudioStreamPlayer3D.ATTENUATION_INVERSE_DISTANCE
		rp3d.unit_size = 6.5
		rp3d.max_distance = 46.0
		rp3d.volume_db = -14.0
		if _engine_wav != null:
			rp3d.stream = _engine_wav
		world_root.add_child(rp3d)
		_rival_engine_pool.append(rp3d)


## Complete 66-clip voice roster synced 1:1 with scripts/generate-voices.mjs
const FALLBACK_VOICE_KEYS: Array[String] = [
	# Numbers 1..20 (20)
	"num_1", "num_2", "num_3", "num_4", "num_5",
	"num_6", "num_7", "num_8", "num_9", "num_10",
	"num_11", "num_12", "num_13", "num_14", "num_15",
	"num_16", "num_17", "num_18", "num_19", "num_20",
	# Operators (5)
	"op_plus", "op_minus", "op_times", "op_divided_by", "op_equals",
	# Character catchphrases 1..20 (20)
	"char_1_catchphrase", "char_2_catchphrase", "char_3_catchphrase", "char_4_catchphrase", "char_5_catchphrase",
	"char_6_catchphrase", "char_7_catchphrase", "char_8_catchphrase", "char_9_catchphrase", "char_10_catchphrase",
	"char_11_catchphrase", "char_12_catchphrase", "char_13_catchphrase", "char_14_catchphrase", "char_15_catchphrase",
	"char_16_catchphrase", "char_17_catchphrase", "char_18_catchphrase", "char_19_catchphrase", "char_20_catchphrase",
	# Hero Episode Equations (7)
	"eq_10_minus_1_9", "eq_8_minus_2_6", "eq_7_minus_3_4", "eq_9_minus_3_6",
	"eq_6_minus_3_3", "eq_3_plus_3_6", "eq_9_minus_1_8",
	# Commentary, Countdown, Celebrations & Rebuild Arches (14)
	"countdown_ready", "countdown_go", "double_dipper_warn", "three_arguing",
	"sneeze_nine", "mud_splash", "super_jump", "cheer_hooray",
	"one_wins_trophy", "finish_celebrate", "pitstop_try_again",
	"rebuild_arch_prompt", "rebuild_perfect_dodge", "rebuild_restored",
]


func _setup_players() -> void:
	_voice_player = AudioStreamPlayer.new()
	_voice_player.name = "VoicePlayer"
	_voice_player.bus = BUS_VOICE
	_voice_player.volume_db = 2.0
	add_child(_voice_player)
	_voice_player.finished.connect(_on_voice_finished)

	# Dual-layer seamless looping kart engine + tire screech
	_engine_player = AudioStreamPlayer.new()
	_engine_player.name = "EnginePlayer"
	_engine_player.bus = BUS_ENGINE
	_engine_player.volume_db = -18.0
	add_child(_engine_player)

	_engine_hi_player = AudioStreamPlayer.new()
	_engine_hi_player.name = "EngineHiPlayer"
	_engine_hi_player.bus = BUS_ENGINE
	_engine_hi_player.volume_db = -28.0
	add_child(_engine_hi_player)

	_screech_player = AudioStreamPlayer.new()
	_screech_player.name = "TireScreechPlayer"
	_screech_player.bus = BUS_SFX
	_screech_player.volume_db = -40.0
	add_child(_screech_player)

	# Pre-baked seamless looping music player
	_music_player = AudioStreamPlayer.new()
	_music_player.name = "MusicPlayer"
	_music_player.bus = BUS_MUSIC
	_music_player.volume_db = -6.0
	add_child(_music_player)

	# Dedicated UI & Ambience players on their respective buses
	_ui_player = AudioStreamPlayer.new()
	_ui_player.name = "UiPlayer"
	_ui_player.bus = BUS_UI
	_ui_player.volume_db = -2.0
	add_child(_ui_player)

	_ambience_player = AudioStreamPlayer.new()
	_ambience_player.name = "AmbiencePlayer"
	_ambience_player.bus = BUS_AMBIENCE
	_ambience_player.volume_db = -14.0
	add_child(_ambience_player)

	# SFX polyphonic pool
	for i in range(6):
		var sp := AudioStreamPlayer.new()
		sp.name = "SfxPlayer_%d" % i
		sp.bus = BUS_SFX
		sp.volume_db = -1.0
		add_child(sp)
		_sfx_players.append(sp)


func _load_voice_manifest() -> void:
	var manifest_path := "res://assets/voices/manifest.json"
	if ResourceLoader.exists(manifest_path) or FileAccess.file_exists(manifest_path):
		var fa := FileAccess.open(manifest_path, FileAccess.READ)
		if fa != null:
			var parsed: Variant = JSON.parse_string(fa.get_as_text())
			fa.close()
			if parsed is Dictionary:
				var clips: Variant = (parsed as Dictionary).get("clips", {})
				if clips is Dictionary:
					for key in (clips as Dictionary).keys():
						var rel: String = str((clips as Dictionary)[key])
						var full_path: String = "res://assets/voices/%s" % rel
						if ResourceLoader.exists(full_path):
							var stream := load(full_path) as AudioStream
							if stream != null:
								_voice_clips[str(key)] = stream

	# Direct MP3/WAV fallback gracefully loads all available clips out of the 66-clip roster
	for k in FALLBACK_VOICE_KEYS:
		if _voice_clips.has(k):
			continue
		for ext in ["mp3", "wav"]:
			var fb_path: String = "res://assets/voices/%s.%s" % [k, ext]
			if ResourceLoader.exists(fb_path):
				var fb_stream := load(fb_path) as AudioStream
				if fb_stream != null:
					_voice_clips[k] = fb_stream
					break


func get_loaded_voice_count() -> int:
	return _voice_clips.size()


func get_expected_voice_count() -> int:
	return FALLBACK_VOICE_KEYS.size()


func get_missing_voice_keys() -> Array[String]:
	var missing: Array[String] = []
	for k in FALLBACK_VOICE_KEYS:
		if not _voice_clips.has(k):
			missing.append(k)
	return missing


func play_test_sound() -> void:
	if not _sfx_players.is_empty() and _sfx_cache.has("countdown_go"):
		var sp: AudioStreamPlayer = _sfx_players[0]
		sp.stream = _sfx_cache["countdown_go"] as AudioStreamWAV
		sp.pitch_scale = 1.0
		sp.play()
	if _voice_clips.has("cheer_hooray") and _is_voice_enabled():
		play_voice("cheer_hooray", true)


func _process(dt: float) -> void:
	var safe_dt: float = clampf(dt, 0.001, 0.05)
	var alpha: float = 1.0 - exp(-9.0 * safe_dt)
	_music_duck = lerpf(_music_duck, _music_target_duck, alpha)
	_stem_boost = lerpf(_stem_boost, _stem_target_boost, alpha)
	_stem_final = lerpf(_stem_final, _stem_target_final, alpha)
	_stem_voice_duck = lerpf(_stem_voice_duck, _stem_target_voice_duck, alpha)

	# Real bus-level voice ducking: fast attack (18/s), smooth release (4.5/s)
	var voice_active: bool = is_voice_playing() or _drama_duck_active
	var duck_target: float = 1.0 if voice_active else 0.0
	var duck_speed: float = 18.0 if duck_target > _bus_duck_env else 4.5
	_bus_duck_env = lerpf(_bus_duck_env, duck_target, 1.0 - exp(-duck_speed * safe_dt))
	_apply_bus_ducking()

	if is_instance_valid(_music_player):
		var music_ok: bool = _is_music_enabled() and _music_mode != "silent"
		if not music_ok:
			if _music_player.playing:
				_music_player.stop()
		else:
			if not _music_player.playing and _music_tracks.has(_music_mode):
				_music_player.stream = _music_tracks[_music_mode] as AudioStream
				_music_player.play()
			_music_player.volume_db = linear_to_db(maxf(0.02, 0.50 * _music_duck))
			if _music_mode == "race" and _race_sync_stream != null and _race_sync_stream.stream_count >= 4:
				_race_sync_stream.set_sync_stream_volume(0, linear_to_db(0.90))
				_race_sync_stream.set_sync_stream_volume(1, linear_to_db(clampf(0.86 * _stem_voice_duck, 0.16, 1.0)))
				_race_sync_stream.set_sync_stream_volume(2, linear_to_db(clampf(0.06 + _stem_boost * 0.90, 0.001, 1.0)))
				_race_sync_stream.set_sync_stream_volume(3, linear_to_db(clampf(0.02 + _stem_final * 0.85, 0.001, 1.0)))
	_fill_engine_audio()


func _apply_bus_ducking() -> void:
	var env: float = clampf(_bus_duck_env, 0.0, 1.0)
	if _bus_music_idx >= 0 and _bus_music_idx < AudioServer.bus_count:
		AudioServer.set_bus_volume_db(_bus_music_idx, -10.0 * env)
	if _bus_engine_idx >= 0 and _bus_engine_idx < AudioServer.bus_count:
		AudioServer.set_bus_volume_db(_bus_engine_idx, -8.0 * env)
	if _bus_sfx_idx >= 0 and _bus_sfx_idx < AudioServer.bus_count:
		AudioServer.set_bus_volume_db(_bus_sfx_idx, -4.0 * env)
	if _bus_ambience_idx >= 0 and _bus_ambience_idx < AudioServer.bus_count:
		AudioServer.set_bus_volume_db(_bus_ambience_idx, -6.0 * env)


func set_drama_duck(ducked: bool) -> void:
	_drama_duck_active = ducked
	_music_target_duck = 0.28 if ducked else 1.0


func is_voice_playing() -> bool:
	if is_instance_valid(_voice_player) and _voice_player.playing:
		return true
	if DisplayServer.has_method("tts_is_speaking") and DisplayServer.tts_is_speaking():
		return true
	return false


## Updates the 4 pooled 3D engine AudioStreamPlayer3D voices for the nearest rival karts.
## Accepts an Array of JoltVehicleController/Node3D instances or Dictionaries ({position, speed, boost, racer_id}).
func update_rival_engines(rivals_array: Array, listener_pos: Vector3 = Vector3.ZERO) -> void:
	if _rival_engine_pool.is_empty():
		return
	if not _is_sfx_enabled() or not _eng_active or _engine_wav == null or rivals_array.is_empty():
		for rp in _rival_engine_pool:
			if is_instance_valid(rp) and rp.playing:
				rp.stop()
		return

	var ref_pos: Vector3 = listener_pos
	if ref_pos == Vector3.ZERO and is_inside_tree():
		var vp: Viewport = get_viewport()
		if vp != null:
			var cam: Camera3D = vp.get_camera_3d()
			if is_instance_valid(cam):
				ref_pos = cam.global_position

	var max_dist_sq: float = 46.0 * 46.0
	var candidates: Array[Dictionary] = []
	for item in rivals_array:
		var pos: Vector3 = Vector3.ZERO
		var spd: float = 12.0
		var boosting: bool = false
		var rid: int = 4
		if item is Node3D:
			var n3d := item as Node3D
			if not is_instance_valid(n3d):
				continue
			pos = n3d.global_position
			if "current_speed_mps" in n3d:
				spd = float(n3d.get("current_speed_mps"))
			if "boost_timer" in n3d:
				boosting = float(n3d.get("boost_timer")) > 0.0
			if "racer_id" in n3d:
				rid = int(n3d.get("racer_id"))
		elif item is Dictionary:
			var d := item as Dictionary
			pos = d.get("position", Vector3.ZERO) as Vector3
			spd = float(d.get("speed", 12.0))
			boosting = bool(d.get("boost", false))
			rid = int(d.get("racer_id", 4))
		else:
			continue

		var d_sq: float = pos.distance_squared_to(ref_pos)
		if d_sq <= max_dist_sq:
			candidates.append({"dist_sq": d_sq, "pos": pos, "speed": spd, "boost": boosting, "id": rid})

	candidates.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return float(a["dist_sq"]) < float(b["dist_sq"])
	)

	var active_count: int = mini(RIVAL_ENGINE_SLOTS, candidates.size())
	for slot in range(RIVAL_ENGINE_SLOTS):
		var rp: AudioStreamPlayer3D = _rival_engine_pool[slot]
		if not is_instance_valid(rp):
			continue
		if slot >= active_count:
			if rp.playing:
				rp.stop()
			continue
		var c: Dictionary = candidates[slot]
		rp.global_position = c["pos"] as Vector3
		var spd: float = maxf(0.0, float(c["speed"]))
		var rid: int = int(c["id"])
		var harmonic_offset: float = 0.90 + float(rid % 7) * 0.035
		var target_freq: float = (46.0 + spd * 2.85) * harmonic_offset
		if bool(c["boost"]):
			target_freq *= 1.25
		rp.pitch_scale = clampf(target_freq / 80.0, 0.52, 2.35)
		var amp: float = clampf(0.11 + (spd / 35.0) * 0.14, 0.06, 0.26)
		rp.volume_db = linear_to_db(amp)
		if not rp.playing:
			rp.stream = _engine_wav
			rp.play()


func set_race_intensity(boost_active: bool, final_stretch: bool, voice_speaking: bool) -> void:
	_stem_target_boost = 1.0 if boost_active else 0.0
	_stem_target_final = 1.0 if final_stretch else 0.0
	_stem_target_voice_duck = 0.35 if voice_speaking else 1.0


func play_passby_whoosh(world_pos: Vector3, intensity: float = 1.0) -> void:
	if not _is_sfx_enabled() or _whoosh_pool.is_empty() or _whoosh_wav == null:
		return
	var p3d: AudioStreamPlayer3D = _whoosh_pool[_whoosh_idx]
	_whoosh_idx = (_whoosh_idx + 1) % _whoosh_pool.size()
	if not is_instance_valid(p3d):
		return
	p3d.global_position = world_pos
	p3d.stream = _whoosh_wav
	p3d.pitch_scale = clampf(0.85 + intensity * 0.35, 0.78, 1.38)
	p3d.volume_db = linear_to_db(clampf(0.32 * intensity, 0.12, 0.65))
	p3d.play()


func set_music_mode(mode: String) -> void:
	if _music_mode == mode and is_instance_valid(_music_player) and _music_player.playing:
		return
	_music_mode = mode
	if not is_instance_valid(_music_player):
		return
	if not _is_music_enabled() or mode == "silent":
		_music_player.stop()
		return
	if _music_tracks.has(mode):
		_music_player.stream = _music_tracks[mode] as AudioStream
		_music_player.play()


func update_engine(speed_mps: float, boost: bool, airborne: bool, lateral_slip: float, active: bool) -> void:
	_eng_speed = maxf(0.0, speed_mps)
	_eng_boost = boost
	_eng_airborne = airborne
	_eng_slip = clampf(lateral_slip, 0.0, 1.0)
	_eng_active = active


func _init_tts_voices() -> void:
	_tts_brit_female.clear()
	_tts_brit_male.clear()
	_tts_en_female.clear()
	_tts_en_male.clear()
	_tts_en_any.clear()
	if not DisplayServer.has_method("tts_get_voices"):
		return
	var raw_voices: Array = DisplayServer.tts_get_voices()
	if raw_voices.is_empty():
		return

	var brit_f: Array[Dictionary] = []
	var brit_m: Array[Dictionary] = []
	var us_f: Array[Dictionary] = []
	var us_m: Array[Dictionary] = []
	var oth_f: Array[Dictionary] = []
	var oth_m: Array[Dictionary] = []
	var brit_any: Array[Dictionary] = []
	var us_any: Array[Dictionary] = []
	var oth_any: Array[Dictionary] = []

	for v_item in raw_voices:
		if not (v_item is Dictionary):
			continue
		var v: Dictionary = v_item as Dictionary
		var vid: String = str(v.get("id", ""))
		var vname: String = str(v.get("name", vid))
		var vlang: String = str(v.get("language", "")).to_lower().replace("_", "-")
		if vid.is_empty():
			continue
		if not vlang.is_empty() and not vlang.begins_with("en"):
			continue

		var lower_name: String = vname.to_lower()
		var is_brit: bool = vlang.begins_with("en-gb") or lower_name.contains("british") or lower_name.contains("united kingdom")
		var is_us: bool = vlang.begins_with("en-us")
		var gender: String = _classify_tts_voice_gender(lower_name)
		var entry := {"id": vid, "name": lower_name}

		if is_brit:
			brit_any.append(entry)
			if gender == "female":
				brit_f.append(entry)
			elif gender == "male":
				brit_m.append(entry)
		elif is_us:
			us_any.append(entry)
			if gender == "female":
				us_f.append(entry)
			elif gender == "male":
				us_m.append(entry)
		else:
			oth_any.append(entry)
			if gender == "female":
				oth_f.append(entry)
			elif gender == "male":
				oth_m.append(entry)

	_append_sorted_voice_ids(_tts_brit_female, brit_f)
	_append_sorted_voice_ids(_tts_brit_male, brit_m)
	_append_sorted_voice_ids(_tts_en_female, brit_f)
	_append_sorted_voice_ids(_tts_en_female, us_f)
	_append_sorted_voice_ids(_tts_en_female, oth_f)
	_append_sorted_voice_ids(_tts_en_male, brit_m)
	_append_sorted_voice_ids(_tts_en_male, us_m)
	_append_sorted_voice_ids(_tts_en_male, oth_m)
	_append_sorted_voice_ids(_tts_en_any, brit_any)
	_append_sorted_voice_ids(_tts_en_any, us_any)
	_append_sorted_voice_ids(_tts_en_any, oth_any)


func _append_sorted_voice_ids(dst: Array[String], src: Array[Dictionary]) -> void:
	if src.is_empty():
		return
	var copy: Array[Dictionary] = src.duplicate()
	copy.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return str(a.get("name", "")) < str(b.get("name", ""))
	)
	for item in copy:
		var vid: String = str(item.get("id", ""))
		if not vid.is_empty() and not dst.has(vid):
			dst.append(vid)


func _classify_tts_voice_gender(lower_name: String) -> String:
	for hint in FEMALE_VOICE_HINTS:
		if lower_name.contains(hint):
			return "female"
	for hint in MALE_VOICE_HINTS:
		if lower_name.contains(hint):
			return "male"
	return "unknown"


func _select_tts_voice_for_speaker(speaker_id: int) -> Dictionary:
	var key: int = speaker_id if CHARACTER_VOICE_PROFILES.has(speaker_id) else 0
	var prof: Dictionary = CHARACTER_VOICE_PROFILES[key] as Dictionary
	var want_gender: String = str(prof.get("gender", "female"))
	var slot: int = maxi(0, int(prof.get("slot", 0)))
	var pitch: float = clampf(float(prof.get("pitch", 1.0)), 0.78, 1.48)
	var rate: float = clampf(float(prof.get("rate", 1.0)), 0.95, 1.05)

	var voice_id: String = ""
	if want_gender == "male":
		if not _tts_brit_male.is_empty():
			voice_id = _tts_brit_male[slot % _tts_brit_male.size()]
		elif not _tts_en_male.is_empty():
			voice_id = _tts_en_male[slot % _tts_en_male.size()]
		elif not _tts_brit_female.is_empty():
			voice_id = _tts_brit_female[slot % _tts_brit_female.size()]
			pitch = clampf(pitch * 0.84, 0.72, 1.48)
		elif not _tts_en_female.is_empty():
			voice_id = _tts_en_female[slot % _tts_en_female.size()]
			pitch = clampf(pitch * 0.84, 0.72, 1.48)
		elif not _tts_en_any.is_empty():
			voice_id = _tts_en_any[slot % _tts_en_any.size()]
	else:
		if not _tts_brit_female.is_empty():
			voice_id = _tts_brit_female[slot % _tts_brit_female.size()]
		elif not _tts_en_female.is_empty():
			voice_id = _tts_en_female[slot % _tts_en_female.size()]
		elif not _tts_brit_male.is_empty():
			voice_id = _tts_brit_male[slot % _tts_brit_male.size()]
			pitch = clampf(pitch * 1.16, 0.78, 1.65)
		elif not _tts_en_male.is_empty():
			voice_id = _tts_en_male[slot % _tts_en_male.size()]
			pitch = clampf(pitch * 1.16, 0.78, 1.65)
		elif not _tts_en_any.is_empty():
			voice_id = _tts_en_any[slot % _tts_en_any.size()]

	return {"voice_id": voice_id, "pitch": pitch, "rate": rate}


func normalize_math_speech(text: String) -> String:
	var out: String = text.strip_edges()
	if out.is_empty():
		return ""
	var rx_achoo := RegEx.new()
	rx_achoo.compile("(?i)ah-?choo")
	out = rx_achoo.sub(out, "Achoo", true)

	var rx_under := RegEx.new()
	rx_under.compile("_{2,}")
	out = rx_under.sub(out, " what number ", true)

	var rx_ell_q := RegEx.new()
	rx_ell_q.compile(",?\\s*\\.\\.\\.\\s*\\?")
	out = rx_ell_q.sub(out, ", what number ", true)

	var rx_q_before_op := RegEx.new()
	rx_q_before_op.compile("\\?\\s*(?=[+\\-−×÷=])")
	out = rx_q_before_op.sub(out, " what number ", true)

	var rx_q_after_op := RegEx.new()
	rx_q_after_op.compile("([+\\-−×÷=])\\s*\\?")
	out = rx_q_after_op.sub(out, "$1 what number ", true)

	var rx_ell := RegEx.new()
	rx_ell.compile(",?\\s*\\.\\.\\.")
	out = rx_ell.sub(out, ", ", true)

	out = out.replace("+", " plus ")
	out = out.replace("×", " times ")
	out = out.replace("÷", " divided by ")
	out = out.replace("−", " minus ")

	var rx_hyphen_num := RegEx.new()
	rx_hyphen_num.compile("\\b(\\d+)\\s*-\\s*(?=\\d+\\b|what number)")
	out = rx_hyphen_num.sub(out, "$1 minus ", true)

	var rx_spaced_hyphen := RegEx.new()
	rx_spaced_hyphen.compile("\\s+-\\s+")
	out = rx_spaced_hyphen.sub(out, " minus ", true)

	out = out.replace("=", " equals ")

	var rx_dbl_comma := RegEx.new()
	rx_dbl_comma.compile(",\\s*,+")
	out = rx_dbl_comma.sub(out, ",", true)

	var rx_punct_sp := RegEx.new()
	rx_punct_sp.compile("\\s+([,?!.])")
	out = rx_punct_sp.sub(out, "$1", true)

	var rx_ws := RegEx.new()
	rx_ws.compile("\\s+")
	out = rx_ws.sub(out, " ", true)
	return out.strip_edges()


func speak_character_prompt(speaker_id: int, text: String) -> void:
	stop_voice()
	var normalized: String = normalize_math_speech(text)
	last_spoken_speaker = speaker_id
	last_spoken_text = normalized
	last_tts_used = false
	if normalized.is_empty() or not _is_voice_enabled():
		return

	var sel: Dictionary = _select_tts_voice_for_speaker(speaker_id)
	var voice_id: String = str(sel.get("voice_id", ""))
	if not voice_id.is_empty() and DisplayServer.has_method("tts_speak"):
		_tts_utterance_seq += 1
		DisplayServer.tts_speak(
			normalized,
			voice_id,
			92,
			float(sel.get("pitch", 1.0)),
			float(sel.get("rate", 1.0)),
			_tts_utterance_seq,
			true
		)
		last_tts_used = true
	else:
		play_sfx("count")
		var cid: int = clampi(speaker_id, 1, 20)
		if speaker_id >= 1:
			play_number(cid)


func speak_character_celebration(speaker_id: int, text: String) -> void:
	stop_voice()
	var normalized: String = normalize_math_speech(text)
	last_spoken_speaker = speaker_id
	last_spoken_text = normalized
	last_tts_used = false
	if normalized.is_empty() or not _is_voice_enabled():
		return

	var sel: Dictionary = _select_tts_voice_for_speaker(speaker_id)
	var voice_id: String = str(sel.get("voice_id", ""))
	if not voice_id.is_empty() and DisplayServer.has_method("tts_speak"):
		_tts_utterance_seq += 1
		DisplayServer.tts_speak(
			normalized,
			voice_id,
			96,
			clampf(float(sel.get("pitch", 1.0)) * 1.03, 0.78, 1.65),
			float(sel.get("rate", 1.0)),
			_tts_utterance_seq,
			true
		)
		last_tts_used = true
	else:
		play_sfx("victory")
		play_character_celebration(speaker_id)


func speak_character_hint(speaker_id: int, text: String) -> void:
	stop_voice()
	var normalized: String = normalize_math_speech(text)
	last_spoken_speaker = speaker_id
	last_spoken_text = normalized
	last_tts_used = false
	if normalized.is_empty() or not _is_voice_enabled():
		return

	var sel: Dictionary = _select_tts_voice_for_speaker(speaker_id)
	var voice_id: String = str(sel.get("voice_id", ""))
	if not voice_id.is_empty() and DisplayServer.has_method("tts_speak"):
		_tts_utterance_seq += 1
		DisplayServer.tts_speak(
			normalized,
			voice_id,
			90,
			clampf(float(sel.get("pitch", 1.0)) * 0.98, 0.72, 1.55),
			clampf(float(sel.get("rate", 1.0)) * 0.96, 0.90, 1.05),
			_tts_utterance_seq,
			true
		)
		last_tts_used = true
	else:
		play_sfx("click")
		play_voice("pitstop_try_again", true)


func play_voice(key: String, interrupt: bool = true) -> void:
	if not _is_voice_enabled():
		return
	if not _voice_clips.has(key):
		return
	if interrupt:
		if not _tts_en_any.is_empty() and DisplayServer.has_method("tts_stop"):
			DisplayServer.tts_stop()
		_voice_queue.clear()
		_voice_player.stop()
		last_voice_keys = [key]
	else:
		last_voice_keys.append(key)
	_voice_queue.append(key)
	if not _voice_player.playing:
		_pop_next_voice()


func play_voice_sequence(keys: Array[String], interrupt: bool = true) -> void:
	if not _is_voice_enabled():
		return
	var valid_keys: Array[String] = []
	for k in keys:
		if _voice_clips.has(k):
			valid_keys.append(k)
	if valid_keys.is_empty():
		return
	if interrupt:
		if not _tts_en_any.is_empty() and DisplayServer.has_method("tts_stop"):
			DisplayServer.tts_stop()
		_voice_queue.clear()
		_voice_player.stop()
		last_voice_keys = valid_keys.duplicate()
	else:
		for k in valid_keys:
			last_voice_keys.append(k)
	for k in valid_keys:
		_voice_queue.append(k)
	if not _voice_player.playing and not _voice_queue.is_empty():
		_pop_next_voice()


func stop_voice() -> void:
	_voice_queue.clear()
	if is_instance_valid(_voice_player):
		_voice_player.stop()
	if not _tts_en_any.is_empty() and DisplayServer.has_method("tts_stop"):
		DisplayServer.tts_stop()


func _append_number_voice_keys(seq: Array[String], n: int) -> void:
	var cn: int = clampi(n, 1, 20)
	var direct := "num_%d" % cn
	if _voice_clips.has(direct):
		seq.append(direct)
	elif cn > 10:
		var rem: int = cn - 10
		if _voice_clips.has("num_10"):
			seq.append("num_10")
		if _voice_clips.has("op_plus"):
			seq.append("op_plus")
		if _voice_clips.has("num_%d" % rem):
			seq.append("num_%d" % rem)


func play_catchphrase(id: int) -> void:
	var cid: int = clampi(id, 1, 20)
	var k := "char_%d_catchphrase" % cid
	if _voice_clips.has(k):
		play_voice(k, true)
		return
	var seq: Array[String] = []
	_append_number_voice_keys(seq, cid)
	if not seq.is_empty():
		play_voice_sequence(seq, true)


func play_number(n: int) -> void:
	var seq: Array[String] = []
	_append_number_voice_keys(seq, n)
	if not seq.is_empty():
		play_voice_sequence(seq, true)


func play_character_celebration(speaker_id: int) -> void:
	var cid: int = clampi(speaker_id, 1, 20)
	if cid == 1 and _voice_clips.has("one_wins_trophy"):
		play_voice("one_wins_trophy", true)
		return
	var seq: Array[String] = []
	_append_number_voice_keys(seq, cid)
	if _voice_clips.has("cheer_hooray"):
		seq.append("cheer_hooray")
	if not seq.is_empty():
		play_voice_sequence(seq, true)


func play_equation_voice(left: int, op: String, right: int, result: int) -> void:
	if not _is_voice_enabled():
		return
	var norm_op: String = op
	if norm_op == "−":
		norm_op = "-"
	elif norm_op == "*":
		norm_op = "×"
	elif norm_op == "/":
		norm_op = "÷"

	var op_word: String = "plus"
	var op_key: String = "op_plus"
	match norm_op:
		"-":
			op_word = "minus"
			op_key = "op_minus"
		"×":
			op_word = "times"
			op_key = "op_times"
		"÷":
			op_word = "divided_by"
			op_key = "op_divided_by"
		_:
			op_word = "plus"
			op_key = "op_plus"

	var eq_key := "eq_%d_%s_%d_%d" % [left, op_word, right, result]
	if _voice_clips.has(eq_key):
		play_voice(eq_key, true)
		return

	# Never drop the operator silently: if op_times / op_divided_by clip is missing on disk,
	# fall back to clean normalized TTS so children always hear the true spoken equation!
	if not _voice_clips.has(op_key) or not _voice_clips.has("op_equals"):
		speak_character_prompt(0, "%d %s %d = %d!" % [left, norm_op, right, result])
		return

	var seq: Array[String] = []
	_append_number_voice_keys(seq, left)
	seq.append(op_key)
	_append_number_voice_keys(seq, right)
	seq.append("op_equals")
	_append_number_voice_keys(seq, result)
	if not seq.is_empty():
		play_voice_sequence(seq, true)


func _pop_next_voice() -> void:
	if _voice_queue.is_empty():
		return
	var key: String = _voice_queue.pop_front()
	if _voice_clips.has(key):
		_voice_player.stream = _voice_clips[key] as AudioStream
		_voice_player.play()


func _on_voice_finished() -> void:
	if not _voice_queue.is_empty():
		_pop_next_voice()


func play_sfx(kind: String) -> void:
	if not _is_sfx_enabled():
		return
	if not _sfx_cache.has(kind):
		return
	if kind == "click" and is_instance_valid(_ui_player):
		_ui_player.stream = _sfx_cache[kind] as AudioStreamWAV
		_ui_player.pitch_scale = randf_range(0.97, 1.04)
		_ui_player.play()
		return
	if _sfx_players.is_empty():
		return
	var sp: AudioStreamPlayer = _sfx_players[_sfx_pool_idx]
	_sfx_pool_idx = (_sfx_pool_idx + 1) % _sfx_players.size()
	sp.stream = _sfx_cache[kind] as AudioStreamWAV
	sp.pitch_scale = randf_range(0.96, 1.05) if kind in ["blob", "count", "click"] else 1.0
	sp.play()


func _prebake_engine() -> void:
	var sr: int = 16000
	var base_freq: float = 80.0
	var dur: float = 0.5
	var n: int = int(round(dur * float(sr)))
	var data := PackedByteArray()
	data.resize(n * 2)
	var data_hi := PackedByteArray()
	data_hi.resize(n * 2)
	var data_sc := PackedByteArray()
	data_sc.resize(n * 2)
	for i in range(n):
		var ph: float = float(i) / float(sr)
		var v: float = sin(ph * TAU * base_freq) * 0.56 + sin(ph * TAU * base_freq * 2.0) * 0.28 + sin(ph * TAU * base_freq * 3.0) * 0.10
		var pcm: int = clampi(int(round(v * 0.42 * 32767.0)), -32767, 32767)
		data[i * 2] = pcm & 0xFF
		data[i * 2 + 1] = (pcm >> 8) & 0xFF

		var v_hi: float = sin(ph * TAU * base_freq * 2.0) * 0.48 + sin(ph * TAU * base_freq * 4.0) * 0.34 + sin(ph * TAU * base_freq * 6.0) * 0.16
		var pcm_hi: int = clampi(int(round(v_hi * 0.36 * 32767.0)), -32767, 32767)
		data_hi[i * 2] = pcm_hi & 0xFF
		data_hi[i * 2 + 1] = (pcm_hi >> 8) & 0xFF

		var chirp: float = sin(ph * TAU * 780.0) * 0.45 + sin(ph * TAU * 1190.0) * 0.32 + sin(ph * TAU * 1610.0) * 0.20
		var trem: float = 0.72 + 0.28 * sin(ph * TAU * 22.0)
		var pcm_sc: int = clampi(int(round(chirp * trem * 0.24 * 32767.0)), -32767, 32767)
		data_sc[i * 2] = pcm_sc & 0xFF
		data_sc[i * 2 + 1] = (pcm_sc >> 8) & 0xFF

	_engine_wav = _wrap_loop_wav(data, sr, n)
	_engine_hi_wav = _wrap_loop_wav(data_hi, sr, n)
	_screech_wav = _wrap_loop_wav(data_sc, sr, n)
	if is_instance_valid(_engine_player):
		_engine_player.stream = _engine_wav
	if is_instance_valid(_engine_hi_player):
		_engine_hi_player.stream = _engine_hi_wav
	if is_instance_valid(_screech_player):
		_screech_player.stream = _screech_wav

	# Pre-bake air-whoosh WAV for 3D Doppler pass-bys
	var w_dur: float = 0.45
	var w_n: int = int(round(w_dur * float(sr)))
	var w_data := PackedByteArray()
	w_data.resize(w_n * 2)
	var phase_w: float = 0.0
	for i in range(w_n):
		var u: float = float(i) / float(w_n)
		var f_w: float = lerpf(420.0, 155.0, u)
		phase_w += f_w / float(sr)
		var env_w: float = sin(u * PI)
		var hiss: float = sin(float(i) * 0.61) * 0.35 + sin(phase_w * TAU) * 0.65
		var iv: int = clampi(int(hiss * env_w * 0.42 * 32767.0), -32767, 32767)
		w_data[i * 2] = iv & 0xFF
		w_data[i * 2 + 1] = (iv >> 8) & 0xFF
	var ww := AudioStreamWAV.new()
	ww.format = AudioStreamWAV.FORMAT_16_BITS
	ww.mix_rate = sr
	ww.data = w_data
	_whoosh_wav = ww


func _wrap_loop_wav(data: PackedByteArray, sr: int, n_samples: int) -> AudioStreamWAV:
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = sr
	wav.stereo = false
	wav.loop_mode = AudioStreamWAV.LOOP_FORWARD
	wav.loop_begin = 0
	wav.loop_end = n_samples
	wav.data = data
	return wav


func _fill_engine_audio() -> void:
	var sfx_ok: bool = _is_sfx_enabled() and _eng_active
	if not sfx_ok:
		for pl in [_engine_player, _engine_hi_player, _screech_player]:
			if is_instance_valid(pl) and pl.playing:
				pl.stop()
		for rp in _rival_engine_pool:
			if is_instance_valid(rp) and rp.playing:
				rp.stop()
		return
	if _engine_wav == null:
		return
	if not _engine_player.playing:
		_engine_player.stream = _engine_wav
		_engine_player.play()
	if is_instance_valid(_engine_hi_player) and not _engine_hi_player.playing:
		_engine_hi_player.stream = _engine_hi_wav
		_engine_hi_player.play()

	var target_freq: float = 48.0 + _eng_speed * 3.1
	if _eng_boost:
		target_freq *= 1.32
	if _eng_airborne:
		target_freq *= 1.15
	var p_scale: float = clampf(target_freq / 80.0, 0.55, 2.6)
	_engine_player.pitch_scale = p_scale
	var amp: float = clampf(0.14 + (_eng_speed / 35.0) * 0.22, 0.08, 0.38)
	_engine_player.volume_db = linear_to_db(amp)

	if is_instance_valid(_engine_hi_player):
		_engine_hi_player.pitch_scale = p_scale * 1.12
		var hi_amp: float = clampf((_eng_speed / 34.0) * 0.20 + (0.10 if _eng_boost else 0.0), 0.01, 0.30)
		_engine_hi_player.volume_db = linear_to_db(hi_amp)

	if is_instance_valid(_screech_player):
		var want_screech: bool = _eng_slip > 0.20 and not _eng_airborne and _eng_speed > 5.0
		if want_screech:
			if not _screech_player.playing:
				_screech_player.stream = _screech_wav
				_screech_player.play()
			_screech_player.pitch_scale = lerpf(0.88, 1.24, _eng_slip)
			_screech_player.volume_db = linear_to_db(clampf((_eng_slip - 0.18) * 0.20, 0.01, 0.18))
		elif _screech_player.playing:
			_screech_player.stop()


func _prebake_music() -> void:
	_music_tracks["menu"] = _make_music_loop_wav(104.0, [392.0, 523.25, 659.25, 523.25, 440.0, 523.25, 587.33, 493.88])
	_music_tracks["podium"] = _make_music_loop_wav(118.0, [523.25, 659.25, 783.99, 1046.5, 880.0, 1046.5, 783.99, 1046.5])
	_race_sync_stream = _build_synchronized_race_stems()
	_music_tracks["race"] = _race_sync_stream


func _build_synchronized_race_stems() -> AudioStreamSynchronized:
	var sr: int = 16000
	var bpm: float = 128.0
	var beat_sec: float = 60.0 / bpm
	var half_beat: float = beat_sec * 0.5
	var total_steps: int = 16
	var dur: float = float(total_steps) * half_beat
	var total_samples: int = int(round(dur * float(sr)))
	var bass_notes: Array[float] = [130.81, 130.81, 174.61, 196.0]
	var melody_notes: Array[float] = [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33]
	var brass_notes: Array[float] = [261.63, 329.63, 392.0, 349.23]
	var final_arp: Array[float] = [1046.5, 1318.5, 1567.98, 1318.5]

	var d0 := PackedByteArray()
	var d1 := PackedByteArray()
	var d2 := PackedByteArray()
	var d3 := PackedByteArray()
	d0.resize(total_samples * 2)
	d1.resize(total_samples * 2)
	d2.resize(total_samples * 2)
	d3.resize(total_samples * 2)

	for i in range(total_samples):
		var t: float = float(i) / float(sr)
		var beat_pos: float = t / half_beat
		var step: int = int(floor(beat_pos))
		var frac: float = beat_pos - float(step)

		# Stem 0: Bass + crisp beat kick/hi-hat
		var bass_f: float = bass_notes[(step / 4) % bass_notes.size()]
		var env_b: float = exp(-fmod(beat_pos, 2.0) * 3.0)
		var kick_t: float = fmod(beat_pos, 2.0)
		var kick: float = sin(clampf(1.0 - kick_t, 0.0, 1.0) * 14.0 * TAU) * exp(-kick_t * 11.0) * 0.35
		var s0: float = clampf((sin(t * bass_f * TAU) * env_b * 0.62 + kick) * 0.42, -0.95, 0.95)

		# Stem 1: Bright Toy-Box Lead Melody
		var mel_f: float = melody_notes[step % melody_notes.size()]
		var env_m: float = exp(-frac * 5.0)
		var mel_wave: float = sin(t * mel_f * TAU) * 0.65 + sin(t * mel_f * 2.0 * TAU) * 0.22
		var s1: float = clampf(mel_wave * env_m * 0.36, -0.95, 0.95)

		# Stem 2: Turbo Brass Punch (Boost Layer)
		var br_f: float = brass_notes[(step / 2) % brass_notes.size()]
		var env_br: float = exp(-fmod(beat_pos, 1.0) * 4.0)
		var br_wave: float = sin(t * br_f * TAU) * 0.5 + sin(t * br_f * 1.5 * TAU) * 0.32 + sin(t * br_f * 2.0 * TAU) * 0.22
		var s2: float = clampf(br_wave * env_br * 0.34, -0.95, 0.95)

		# Stem 3: Final Stretch Double-Time Sparkle Arpeggio
		var sub_step: int = int(floor(beat_pos * 2.0))
		var sub_frac: float = fmod(beat_pos * 2.0, 1.0)
		var fa_f: float = final_arp[sub_step % final_arp.size()]
		var env_f: float = exp(-sub_frac * 6.5)
		var s3: float = clampf(sin(t * fa_f * TAU) * env_f * 0.30, -0.95, 0.95)

		var iv0: int = clampi(int(s0 * 32767.0), -32768, 32767)
		var iv1: int = clampi(int(s1 * 32767.0), -32768, 32767)
		var iv2: int = clampi(int(s2 * 32767.0), -32768, 32767)
		var iv3: int = clampi(int(s3 * 32767.0), -32768, 32767)
		d0[i * 2] = iv0 & 0xFF; d0[i * 2 + 1] = (iv0 >> 8) & 0xFF
		d1[i * 2] = iv1 & 0xFF; d1[i * 2 + 1] = (iv1 >> 8) & 0xFF
		d2[i * 2] = iv2 & 0xFF; d2[i * 2 + 1] = (iv2 >> 8) & 0xFF
		d3[i * 2] = iv3 & 0xFF; d3[i * 2 + 1] = (iv3 >> 8) & 0xFF

	var sync := AudioStreamSynchronized.new()
	sync.stream_count = 4
	sync.set_sync_stream(0, _wrap_loop_wav(d0, sr, total_samples))
	sync.set_sync_stream(1, _wrap_loop_wav(d1, sr, total_samples))
	sync.set_sync_stream(2, _wrap_loop_wav(d2, sr, total_samples))
	sync.set_sync_stream(3, _wrap_loop_wav(d3, sr, total_samples))
	sync.set_sync_stream_volume(0, linear_to_db(0.90))
	sync.set_sync_stream_volume(1, linear_to_db(0.86))
	sync.set_sync_stream_volume(2, linear_to_db(0.06))
	sync.set_sync_stream_volume(3, linear_to_db(0.02))
	return sync


func _make_music_loop_wav(bpm: float, melody_notes: Array) -> AudioStreamWAV:
	var sr: int = 16000
	var beat_sec: float = 60.0 / bpm
	var half_beat: float = beat_sec * 0.5
	var total_steps: int = 16
	var dur: float = float(total_steps) * half_beat
	var total_samples: int = int(round(dur * float(sr)))
	var bass_notes: Array[float] = [130.81, 130.81, 174.61, 196.0]

	var data := PackedByteArray()
	data.resize(total_samples * 2)
	for i in range(total_samples):
		var t: float = float(i) / float(sr)
		var beat_pos: float = t / half_beat
		var step: int = int(floor(beat_pos))
		var frac: float = beat_pos - float(step)
		var mel_f: float = float(melody_notes[step % melody_notes.size()])
		var bass_f: float = bass_notes[(step / 4) % bass_notes.size()]
		var env_m: float = exp(-frac * 5.2)
		var env_b: float = exp(-fmod(beat_pos, 2.0) * 3.2)
		var mel_wave: float = sin(t * mel_f * TAU) * 0.65 + sin(t * mel_f * 2.0 * TAU) * 0.2
		var bass_wave: float = sin(t * bass_f * TAU) * 0.7
		var s_val: float = clampf((mel_wave * env_m * 0.55 + bass_wave * env_b * 0.45) * 0.38, -0.95, 0.95)
		var iv: int = clampi(int(s_val * 32767.0), -32768, 32767)
		data[i * 2] = iv & 0xFF
		data[i * 2 + 1] = (iv >> 8) & 0xFF
	return _wrap_loop_wav(data, sr, total_samples)


func _prebake_sfx() -> void:
	_sfx_cache["blob"] = _make_arpeggio_wav([660.0, 880.0], 0.14, 0.35)
	_sfx_cache["count"] = _make_arpeggio_wav([523.25, 659.25, 783.99], 0.20, 0.38)
	_sfx_cache["boost"] = _make_sweep_wav(280.0, 980.0, 0.34, 0.40)
	_sfx_cache["jump"] = _make_sweep_wav(240.0, 620.0, 0.20, 0.36)
	_sfx_cache["bump"] = _make_sweep_wav(220.0, 95.0, 0.18, 0.45)
	_sfx_cache["split"] = _make_arpeggio_wav([440.0, 311.13, 220.0], 0.32, 0.42)
	_sfx_cache["countdown_tick"] = _make_arpeggio_wav([587.33], 0.16, 0.42)
	_sfx_cache["countdown_go"] = _make_arpeggio_wav([523.25, 659.25, 783.99, 1046.5], 0.38, 0.48)
	_sfx_cache["click"] = _make_arpeggio_wav([740.0], 0.08, 0.28)
	_sfx_cache["success"] = _make_arpeggio_wav([523.25, 659.25, 783.99, 1046.5], 0.42, 0.44)
	_sfx_cache["error"] = _make_arpeggio_wav([260.0, 210.0], 0.28, 0.38)
	_sfx_cache["victory"] = _make_arpeggio_wav([523.25, 659.25, 783.99, 1046.5, 1318.5], 0.65, 0.48)
	_sfx_cache["ability"] = _make_arpeggio_wav([587.33, 880.0, 1174.66], 0.32, 0.42)


func _make_arpeggio_wav(freqs: Array, dur: float, amp: float) -> AudioStreamWAV:
	var sr: int = 22050
	var count: int = int(dur * float(sr))
	var data := PackedByteArray()
	data.resize(count * 2)
	var step_len: float = dur / float(maxi(1, freqs.size()))
	for i in range(count):
		var t: float = float(i) / float(sr)
		var note_idx: int = mini(freqs.size() - 1, int(t / step_len))
		var local_t: float = t - float(note_idx) * step_len
		var f: float = float(freqs[note_idx])
		var env: float = exp(-local_t * 10.0) * (1.0 - smoothstep(dur * 0.85, dur, t))
		var v: float = (sin(t * f * TAU) * 0.78 + sin(t * f * 2.0 * TAU) * 0.22) * env * amp
		var s16: int = clampi(int(v * 32767.0), -32767, 32767)
		data[i * 2] = s16 & 0xFF
		data[i * 2 + 1] = (s16 >> 8) & 0xFF
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = sr
	wav.data = data
	return wav


func _make_sweep_wav(f0: float, f1: float, dur: float, amp: float) -> AudioStreamWAV:
	var sr: int = 22050
	var count: int = int(dur * float(sr))
	var data := PackedByteArray()
	data.resize(count * 2)
	var phase: float = 0.0
	for i in range(count):
		var t: float = float(i) / float(sr)
		var u: float = t / dur
		var f: float = lerpf(f0, f1, u)
		phase += f / float(sr)
		var env: float = sin(u * PI)
		var v: float = sin(phase * TAU) * env * amp
		var s16: int = clampi(int(v * 32767.0), -32767, 32767)
		data[i * 2] = s16 & 0xFF
		data[i * 2 + 1] = (s16 >> 8) & 0xFF
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = sr
	wav.data = data
	return wav


func _is_music_enabled() -> bool:
	var gd: Node = get_node_or_null("/root/GameData")
	if gd != null:
		var s_v: Variant = gd.get("settings")
		if s_v is Dictionary:
			return bool((s_v as Dictionary).get("music_enabled", true))
	return true


func _is_sfx_enabled() -> bool:
	var gd: Node = get_node_or_null("/root/GameData")
	if gd != null:
		var s_v: Variant = gd.get("settings")
		if s_v is Dictionary:
			return bool((s_v as Dictionary).get("sfx_enabled", true))
	return true


func _is_voice_enabled() -> bool:
	var gd: Node = get_node_or_null("/root/GameData")
	if gd != null:
		var s_v: Variant = gd.get("settings")
		if s_v is Dictionary:
			return bool((s_v as Dictionary).get("voice_enabled", true))
	return true
