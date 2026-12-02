class_name AudioDirector
extends Node

## Manages voice clip playback (manifest.json + MP3s), procedural multi-harmonic
## kart engine + lateral-slip tire screech, synthesized joyful marimba/chime SFX,
## and upbeat procedural music with smooth drama ducking.

var _voice_clips: Dictionary = {}
var _voice_queue: Array[String] = []
var _voice_player: AudioStreamPlayer

var _engine_player: AudioStreamPlayer
var _engine_gen: AudioStreamGenerator
var _engine_playback: AudioStreamGeneratorPlayback
var _engine_phase1: float = 0.0
var _engine_phase2: float = 0.0
var _screech_phase: float = 0.0

var _music_player: AudioStreamPlayer
var _music_gen: AudioStreamGenerator
var _music_playback: AudioStreamGeneratorPlayback
var _music_mode: String = "menu"
var _music_time: float = 0.0
var _music_duck: float = 1.0
var _music_target_duck: float = 1.0

var _sfx_players: Array[AudioStreamPlayer] = []
var _sfx_pool_idx: int = 0
var _sfx_cache: Dictionary = {}

var _eng_speed: float = 0.0
var _eng_boost: bool = false
var _eng_airborne: bool = false
var _eng_slip: float = 0.0
var _eng_active: bool = false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_setup_players()
	_load_voice_manifest()
	_prebake_sfx()


func _setup_players() -> void:
	_voice_player = AudioStreamPlayer.new()
	_voice_player.name = "VoicePlayer"
	_voice_player.volume_db = 1.5
	add_child(_voice_player)
	_voice_player.finished.connect(_on_voice_finished)

	# Engine + tire screech generator (22050 Hz low-latency)
	_engine_gen = AudioStreamGenerator.new()
	_engine_gen.mix_rate = 22050.0
	_engine_gen.buffer_length = 0.08
	_engine_player = AudioStreamPlayer.new()
	_engine_player.name = "EnginePlayer"
	_engine_player.stream = _engine_gen
	_engine_player.volume_db = -14.0
	add_child(_engine_player)
	_engine_player.play()
	_engine_playback = _engine_player.get_stream_playback() as AudioStreamGeneratorPlayback

	# Music generator
	_music_gen = AudioStreamGenerator.new()
	_music_gen.mix_rate = 22050.0
	_music_gen.buffer_length = 0.14
	_music_player = AudioStreamPlayer.new()
	_music_player.name = "MusicPlayer"
	_music_player.stream = _music_gen
	_music_player.volume_db = -12.0
	add_child(_music_player)
	_music_player.play()
	_music_playback = _music_player.get_stream_playback() as AudioStreamGeneratorPlayback

	# SFX polyphonic pool
	for i in range(6):
		var sp := AudioStreamPlayer.new()
		sp.name = "SfxPlayer_%d" % i
		sp.volume_db = -4.0
		add_child(sp)
		_sfx_players.append(sp)


func _load_voice_manifest() -> void:
	var manifest_path := "res://assets/voices/manifest.json"
	if not ResourceLoader.exists(manifest_path) and not FileAccess.file_exists(manifest_path):
		return
	var fa := FileAccess.open(manifest_path, FileAccess.READ)
	if fa == null:
		return
	var parsed: Variant = JSON.parse_string(fa.get_as_text())
	fa.close()
	if not (parsed is Dictionary):
		return
	var clips: Variant = (parsed as Dictionary).get("clips", {})
	if not (clips is Dictionary):
		return
	for key in (clips as Dictionary).keys():
		var rel: String = str((clips as Dictionary)[key])
		var full_path: String = "res://assets/voices/%s" % rel
		if ResourceLoader.exists(full_path):
			var stream := load(full_path) as AudioStream
			if stream != null:
				_voice_clips[str(key)] = stream


func _process(dt: float) -> void:
	_music_duck = lerpf(_music_duck, _music_target_duck, clampf(dt * 8.0, 0.0, 1.0))
	_fill_engine_audio()
	_fill_music_audio()


func set_drama_duck(ducked: bool) -> void:
	_music_target_duck = 0.22 if ducked else 1.0


func set_music_mode(mode: String) -> void:
	_music_mode = mode


func update_engine(speed_mps: float, boost: bool, airborne: bool, lateral_slip: float, active: bool) -> void:
	_eng_speed = maxf(0.0, speed_mps)
	_eng_boost = boost
	_eng_airborne = airborne
	_eng_slip = clampf(lateral_slip, 0.0, 1.0)
	_eng_active = active


func play_voice(key: String, interrupt: bool = true) -> void:
	if not _is_voice_enabled():
		return
	if not _voice_clips.has(key):
		return
	if interrupt:
		_voice_queue.clear()
		_voice_player.stop()
	_voice_queue.append(key)
	if not _voice_player.playing:
		_pop_next_voice()


func play_voice_sequence(keys: Array[String], interrupt: bool = true) -> void:
	if not _is_voice_enabled():
		return
	if interrupt:
		_voice_queue.clear()
		_voice_player.stop()
	for k in keys:
		if _voice_clips.has(k):
			_voice_queue.append(k)
	if not _voice_player.playing and not _voice_queue.is_empty():
		_pop_next_voice()


func play_catchphrase(id: int) -> void:
	play_voice("char_%d_catchphrase" % clampi(id, 1, 10), true)


func play_number(n: int) -> void:
	var k := "num_%d" % clampi(n, 1, 10)
	if _voice_clips.has(k):
		play_voice(k, true)


func play_equation_voice(left: int, op: String, right: int, result: int) -> void:
	if not _is_voice_enabled():
		return
	var op_word := "plus" if op == "+" else ("minus" if op == "-" else op)
	var eq_key := "eq_%d_%s_%d_%d" % [left, op_word, right, result]
	if _voice_clips.has(eq_key):
		play_voice(eq_key, true)
		return
	var seq: Array[String] = []
	if _voice_clips.has("num_%d" % left):
		seq.append("num_%d" % left)
	if op == "+" and _voice_clips.has("op_plus"):
		seq.append("op_plus")
	elif op == "-" and _voice_clips.has("op_minus"):
		seq.append("op_minus")
	if _voice_clips.has("num_%d" % right):
		seq.append("num_%d" % right)
	if _voice_clips.has("op_equals"):
		seq.append("op_equals")
	if _voice_clips.has("num_%d" % result):
		seq.append("num_%d" % result)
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
	if _sfx_players.is_empty():
		return
	var sp: AudioStreamPlayer = _sfx_players[_sfx_pool_idx]
	_sfx_pool_idx = (_sfx_pool_idx + 1) % _sfx_players.size()
	sp.stream = _sfx_cache[kind] as AudioStreamWAV
	sp.pitch_scale = randf_range(0.96, 1.05) if kind in ["blob", "count", "click"] else 1.0
	sp.play()


func _fill_engine_audio() -> void:
	if _engine_playback == null:
		return
	var avail: int = _engine_playback.get_frames_available()
	if avail <= 0:
		return
	var sfx_ok: bool = _is_sfx_enabled() and _eng_active
	if not sfx_ok:
		var silent_buf := PackedVector2Array()
		silent_buf.resize(avail)
		for i in range(avail):
			silent_buf[i] = Vector2.ZERO
		_engine_playback.push_buffer(silent_buf)
		return

	var sr: float = 22050.0
	var base_freq: float = 48.0 + _eng_speed * 3.1
	if _eng_boost:
		base_freq *= 1.32
	if _eng_airborne:
		base_freq *= 1.15
	var amp: float = clampf(0.06 + (_eng_speed / 35.0) * 0.14, 0.04, 0.22)
	var screech_amp: float = maxf(0.0, (_eng_slip - 0.18) * 0.22)

	var buf := PackedVector2Array()
	buf.resize(avail)
	for i in range(avail):
		_engine_phase1 = fmod(_engine_phase1 + (base_freq / sr), 1.0)
		_engine_phase2 = fmod(_engine_phase2 + ((base_freq * 2.01) / sr), 1.0)
		var tone: float = sin(_engine_phase1 * TAU) * 0.65 + sin(_engine_phase2 * TAU) * 0.35
		var s_val: float = tone * amp
		if screech_amp > 0.005:
			_screech_phase = fmod(_screech_phase + (1180.0 / sr), 1.0)
			var grit: float = sin(_screech_phase * TAU) * 0.6 + randf_range(-0.4, 0.4)
			s_val += grit * screech_amp
		s_val = clampf(s_val, -0.6, 0.6)
		buf[i] = Vector2(s_val, s_val)
	_engine_playback.push_buffer(buf)


func _fill_music_audio() -> void:
	if _music_playback == null:
		return
	var avail: int = _music_playback.get_frames_available()
	if avail <= 0:
		return
	if not _is_music_enabled() or _music_mode == "silent":
		var silent := PackedVector2Array()
		silent.resize(avail)
		for i in range(avail):
			silent[i] = Vector2.ZERO
		_music_playback.push_buffer(silent)
		return

	var sr: float = 22050.0
	var bpm: float = 128.0 if _music_mode == "race" else (118.0 if _music_mode == "podium" else 104.0)
	var beat_sec: float = 60.0 / bpm
	var melody_notes: Array[float] = [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33]
	if _music_mode == "podium":
		melody_notes = [523.25, 659.25, 783.99, 1046.5, 880.0, 1046.5, 783.99, 1046.5]
	elif _music_mode == "menu":
		melody_notes = [392.0, 523.25, 659.25, 523.25, 440.0, 523.25, 587.33, 493.88]

	var bass_notes: Array[float] = [130.81, 130.81, 174.61, 196.0]
	var gain: float = 0.12 * _music_duck
	var buf := PackedVector2Array()
	buf.resize(avail)

	for i in range(avail):
		_music_time += 1.0 / sr
		var beat_pos: float = _music_time / (beat_sec * 0.5)
		var step: int = int(floor(beat_pos))
		var frac: float = beat_pos - float(step)
		var mel_f: float = melody_notes[step % melody_notes.size()]
		var bass_f: float = bass_notes[(step / 4) % bass_notes.size()]
		var env_m: float = exp(-frac * 5.2)
		var env_b: float = exp(-fmod(beat_pos, 2.0) * 3.2)
		var mel_wave: float = sin(_music_time * mel_f * TAU) * 0.65 + sin(_music_time * mel_f * 2.0 * TAU) * 0.2
		var bass_wave: float = sin(_music_time * bass_f * TAU) * 0.7
		var sample: float = (mel_wave * env_m * 0.55 + bass_wave * env_b * 0.45) * gain
		buf[i] = Vector2(sample, sample)
	_music_playback.push_buffer(buf)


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
	var gd = get_node_or_null("/root/GameData")
	if gd != null:
		return bool(gd.settings.get("music_enabled", true))
	return true


func _is_sfx_enabled() -> bool:
	var gd = get_node_or_null("/root/GameData")
	if gd != null:
		return bool(gd.settings.get("sfx_enabled", true))
	return true


func _is_voice_enabled() -> bool:
	var gd = get_node_or_null("/root/GameData")
	if gd != null:
		return bool(gd.settings.get("voice_enabled", true))
	return true
