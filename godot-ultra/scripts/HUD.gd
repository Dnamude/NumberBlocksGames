class_name HUD
extends CanvasLayer

## Stylized AAA toy-card UI for Numberblock Rally! Native Ultra:
## Title Screen, Settings Modal, 3D Garage Overlay, Countdown, Race HUD
## (with Active Power Pill, Speedometer, 2D Vector Minimap, Math Drama Banner),
## Rebuild Pit-Stop Quiz Modal, Photo Mode Toolbar, and Podium Celebration.

signal play_pressed()
signal garage_pressed()
signal garage_racer_selected(racer_id: int)
signal garage_count_blocks_pressed()
signal garage_count_wheels_pressed()
signal garage_array_shift_pressed()
signal garage_back_pressed()
signal garage_dragged(dx: float, dy: float)
signal settings_changed()
signal active_power_clicked()
signal photo_mode_toggled(enabled: bool)
signal photo_params_changed(fov: float, bokeh: float)
signal photo_capture_pressed()
signal pause_toggled(paused: bool)
signal quit_to_title_pressed()
signal race_again_pressed()
signal pitstop_answered(choice: int)


class MinimapWidget:
	extends Control
	var track_pts: PackedVector2Array = PackedVector2Array()
	var player_pos: Vector2 = Vector2.ZERO
	var player2_pos: Vector2 = Vector2.ZERO
	var has_p2: bool = false
	var rival_positions: Array[Vector2] = []
	var player_color: Color = Color("#43A047")
	var player2_color: Color = Color("#29B6F6")
	var _bounds_min: Vector2 = Vector2(-100, 0)
	var _bounds_max: Vector2 = Vector2(100, 1000)

	func set_track_points(pts: PackedVector2Array) -> void:
		track_pts = pts
		if pts.is_empty():
			return
		_bounds_min = pts[0]
		_bounds_max = pts[0]
		for p in pts:
			_bounds_min.x = minf(_bounds_min.x, p.x)
			_bounds_min.y = minf(_bounds_min.y, p.y)
			_bounds_max.x = maxf(_bounds_max.x, p.x)
			_bounds_max.y = maxf(_bounds_max.y, p.y)
		queue_redraw()

	func update_racers(p1: Vector2, p1_col: Color, rivals: Array[Vector2], p2: Vector2 = Vector2.ZERO, p2_active: bool = false, p2_col: Color = Color("#29B6F6")) -> void:
		player_pos = p1
		player_color = p1_col
		rival_positions = rivals
		player2_pos = p2
		has_p2 = p2_active
		player2_color = p2_col
		queue_redraw()

	func _to_map(world_xz: Vector2) -> Vector2:
		var pad: float = 14.0
		var w: float = maxf(20.0, size.x - pad * 2.0)
		var h: float = maxf(20.0, size.y - pad * 2.0)
		var span_x: float = maxf(40.0, _bounds_max.x - _bounds_min.x)
		var span_y: float = maxf(80.0, _bounds_max.y - _bounds_min.y)
		var nx: float = (world_xz.x - _bounds_min.x) / span_x
		var ny: float = 1.0 - ((world_xz.y - _bounds_min.y) / span_y)
		return Vector2(pad + nx * w, pad + ny * h)

	func _draw() -> void:
		draw_rect(Rect2(Vector2.ZERO, size), Color(0.06, 0.10, 0.18, 0.72), true)
		if track_pts.size() >= 2:
			var poly := PackedVector2Array()
			for p in track_pts:
				poly.append(_to_map(p))
			draw_polyline(poly, Color("#1E293B"), 9.0, true)
			draw_polyline(poly, Color("#94A3B8"), 4.5, true)
			draw_circle(poly[0], 5.0, Color("#FFFFFF"))
			draw_circle(poly[poly.size() - 1], 6.0, Color("#FFD54F"))
		for rp in rival_positions:
			draw_circle(_to_map(rp), 4.2, Color("#F8FAFC"))
		if has_p2:
			draw_circle(_to_map(player2_pos), 7.5, Color("#FFFFFF"))
			draw_circle(_to_map(player2_pos), 5.5, player2_color)
		draw_circle(_to_map(player_pos), 8.0, Color("#FFFFFF"))
		draw_circle(_to_map(player_pos), 6.0, player_color)


var selected_mode: String = "rally-math"
var selected_racer: int = 4

var _root: Control
var _title_screen: Control
var _garage_screen: Control
var _race_hud: Control
var _settings_modal: Control
var _pitstop_modal: Control
var _podium_screen: Control
var _pause_modal: Control
var _photo_bar: Control
var _countdown_lbl: Label

# Dynamic UI refs
var _mode_buttons: Dictionary = {}
var _atmo_buttons: Dictionary = {}
var _course_buttons: Dictionary = {}
var _split_btn: Button
var _title_racer_btn: Button

var _garage_drag_pad: Control
var _garage_racer_btns: Dictionary = {}
var _garage_card_title: Label
var _garage_card_style: Label
var _garage_card_power: Label
var _garage_card_quote: Label
var _garage_array_btn: Button
var _garage_tour_lbl: Label

var _hud_p1_badge: Label
var _hud_p1_wheels: Label
var _hud_p2_badge: Label
var _hud_place_lbl: Label
var _hud_stars_lbl: Label
var _hud_commentary_lbl: Label
var _hud_progress_bar: ProgressBar
var _hud_speed_lbl: Label
var _hud_power_btn: Button
var _hud_power_bar: ProgressBar
var _hud_drift_lbl: Label
var _minimap: MinimapWidget

var _drama_banner: PanelContainer
var _drama_eq_lbl: Label
var _drama_sub_lbl: Label
var _drama_timer: float = 0.0

var _pit_prompt_lbl: Label
var _pit_eq_lbl: Label
var _pit_choice_btns: Array[Button] = []
var _pit_correct_answer: int = 0

var _podium_place_lbl: Label
var _podium_stats_lbl: Label
var _podium_stickers_lbl: Label
var _photo_toast_lbl: Label

var _dragging_garage: bool = false


func _ready() -> void:
	layer = 10
	process_mode = Node.PROCESS_MODE_ALWAYS
	_build_ui()
	sync_from_settings()
	show_screen("title")


func _process(dt: float) -> void:
	if _drama_timer > 0.0:
		_drama_timer -= dt
		if _drama_timer <= 0.0 and is_instance_valid(_drama_banner):
			_drama_banner.visible = false


func show_screen(screen_name: String) -> void:
	_title_screen.visible = (screen_name == "title")
	_garage_screen.visible = (screen_name == "garage")
	_race_hud.visible = (screen_name in ["countdown", "playing", "pitstop", "photo"])
	_podium_screen.visible = (screen_name == "podium")
	_pitstop_modal.visible = (screen_name == "pitstop")
	_photo_bar.visible = (screen_name == "photo")
	_pause_modal.visible = false
	if screen_name != "countdown":
		_countdown_lbl.visible = false
	if screen_name == "title":
		_settings_modal.visible = false
		sync_from_settings()


func show_countdown(text_str: String, color: Color = Color("#FFD54F")) -> void:
	_countdown_lbl.visible = not text_str.is_empty()
	_countdown_lbl.text = text_str
	_countdown_lbl.add_theme_color_override("font_color", color)


func show_drama_banner(eq_text: String, sub_text: String, color: Color) -> void:
	_drama_eq_lbl.text = eq_text
	_drama_sub_lbl.text = sub_text
	_drama_banner.add_theme_stylebox_override("panel", _make_card_style(color.darkened(0.55), color, 24, 4))
	_drama_banner.visible = true
	_drama_timer = 2.4


func set_minimap_track(pts: PackedVector2Array) -> void:
	if is_instance_valid(_minimap):
		_minimap.set_track_points(pts)


func update_race_hud(data: Dictionary) -> void:
	var p1_id: int = int(data.get("p1_id", 4))
	var spec: Dictionary = _get_spec_safe(p1_id)
	_hud_p1_badge.text = "#%d %s" % [p1_id, str(spec.get("name", str(p1_id)))]
	_hud_p1_wheels.text = "%d Wheels  |  %d Blobs" % [p1_id, int(data.get("blobs", 0))]

	var is_split: bool = bool(data.get("split_screen", false))
	_hud_p2_badge.visible = is_split
	if is_split:
		var p2_id: int = int(data.get("p2_id", 2))
		_hud_p2_badge.text = "P2: #%d (%s)" % [p2_id, _ordinal(int(data.get("p2_place", 2)))]

	var place: int = int(data.get("place", 1))
	var total: int = int(data.get("total_racers", 10))
	_hud_place_lbl.text = "%s / %d" % [_ordinal(place), total]
	_hud_stars_lbl.text = "★ %d" % int(data.get("stars", 0))
	_hud_commentary_lbl.text = str(data.get("commentary", "Go! Go! Go!"))
	_hud_progress_bar.value = clampf(float(data.get("progress", 0.0)) * 100.0, 0.0, 100.0)
	_hud_speed_lbl.text = "%d km/h" % roundi(float(data.get("speed_kmh", 0.0)))

	var p_charge: float = clampf(float(data.get("power_charge", 0.0)), 0.0, 1.0)
	_hud_power_bar.value = p_charge * 100.0
	var ab_tag: String = str(spec.get("ability_tag", "POWER"))
	if p_charge >= 1.0:
		_hud_power_btn.text = "⚡ %s READY! [E]" % ab_tag
		_hud_power_btn.modulate = Color("#FFF59D")
	else:
		_hud_power_btn.text = "⚡ %s (%d%%)" % [ab_tag, roundi(p_charge * 100.0)]
		_hud_power_btn.modulate = Color("#FFFFFF")

	var dtier: int = int(data.get("drift_tier", 0))
	if dtier > 0:
		_hud_drift_lbl.visible = true
		_hud_drift_lbl.text = "DRIFT TURBO LV.%d!" % dtier
		_hud_drift_lbl.add_theme_color_override("font_color", Color("#40C4FF") if dtier == 1 else (Color("#FFAB40") if dtier == 2 else Color("#EA80FC")))
	else:
		_hud_drift_lbl.visible = false

	if is_instance_valid(_minimap):
		var p1_xz: Vector2 = data.get("p1_xz", Vector2.ZERO) as Vector2
		var p2_xz: Vector2 = data.get("p2_xz", Vector2.ZERO) as Vector2
		var rivals_raw: Array = data.get("rivals_xz", [])
		var rivals_typed: Array[Vector2] = []
		for r in rivals_raw:
			if r is Vector2:
				rivals_typed.append(r as Vector2)
		_minimap.update_racers(p1_xz, _to_color(spec.get("primary_color", Color("#43A047"))), rivals_typed, p2_xz, is_split)


func update_garage_info(racer_id: int, spec: Dictionary, array_label: String = "") -> void:
	selected_racer = racer_id
	var n_name: String = str(spec.get("name", str(racer_id)))
	var primary_c: Color = _to_color(spec.get("primary_color", Color("#43A047")))
	_garage_card_title.text = "#%d  %s" % [racer_id, n_name.to_upper()]
	_garage_card_title.add_theme_color_override("font_color", primary_c.lightened(0.25))
	_garage_card_style.text = "%d-Wheel Rally Kart  •  %s" % [racer_id, str(spec.get("chassis_key", "cruiser")).replace("chassis_", "").capitalize()]
	_garage_card_power.text = "⚡ %s: %s" % [str(spec.get("ability_name", "Turbo")), str(spec.get("ability_desc", ""))]
	_garage_card_quote.text = "\"%s\"" % str(spec.get("catchphrase", ""))
	if not array_label.is_empty():
		_garage_array_btn.text = "Array Shape: %s" % array_label
	else:
		_garage_array_btn.text = "Array Shape-Shift"
	for id_key in _garage_racer_btns.keys():
		var btn: Button = _garage_racer_btns[id_key] as Button
		if int(id_key) == racer_id:
			btn.add_theme_stylebox_override("normal", _make_card_style(primary_c, Color("#FFD54F"), 12, 3))
		else:
			var sc: Color = _to_color(_get_spec_safe(int(id_key)).get("primary_color", Color("#475569")))
			btn.add_theme_stylebox_override("normal", _make_card_style(sc.darkened(0.35), Color(1, 1, 1, 0.35), 12, 2))


func set_garage_tour_status(text_str: String) -> void:
	_garage_tour_lbl.text = text_str
	_garage_tour_lbl.visible = not text_str.is_empty()


func show_pitstop_quiz(prompt: String, eq_text: String, correct_ans: int, choices: Array) -> void:
	_pit_prompt_lbl.text = prompt
	_pit_eq_lbl.text = eq_text
	_pit_correct_answer = correct_ans
	for i in range(_pit_choice_btns.size()):
		var btn: Button = _pit_choice_btns[i]
		if i < choices.size():
			var val: int = int(choices[i])
			btn.visible = true
			btn.text = str(val)
			btn.set_meta("choice_val", val)
		else:
			btn.visible = false
	show_screen("pitstop")


func show_podium(result: Dictionary) -> void:
	var place: int = int(result.get("place", 1))
	var fin_id: int = int(result.get("finisher", 1))
	var spec: Dictionary = _get_spec_safe(fin_id)
	_podium_place_lbl.text = "🏆 %s PLACE!  (#%d %s)" % [_ordinal(place).to_upper(), fin_id, str(spec.get("name", ""))]
	_podium_stats_lbl.text = "★ Stars: %d   •   Blobs: %d   •   Math Solved: %d" % [
		int(result.get("stars", 0)),
		int(result.get("blobs", 0)),
		int(result.get("equations", 0)),
	]
	var unlocked: Array = result.get("new_stickers", [])
	if unlocked.is_empty():
		_podium_stickers_lbl.text = "Great racing! Try another Numberblock or course!"
	else:
		_podium_stickers_lbl.text = "🎉 NEW STICKERS: " + ", ".join(unlocked)
	show_screen("podium")


func set_paused_modal(paused: bool) -> void:
	_pause_modal.visible = paused


func show_photo_toast(msg: String) -> void:
	_photo_toast_lbl.text = msg
	_photo_toast_lbl.visible = true
	var t := get_tree().create_timer(2.4)
	t.timeout.connect(func() -> void:
		if is_instance_valid(_photo_toast_lbl):
			_photo_toast_lbl.visible = false
	)


func sync_from_settings() -> void:
	var gd = get_node_or_null("/root/GameData")
	if gd == null:
		return
	var s: Dictionary = gd.settings
	var atmo: String = str(s.get("atmosphere_theme", "morning"))
	var course: String = str(s.get("course_layout", "grand-prix"))
	var split: bool = bool(s.get("split_screen", false))

	for k in _mode_buttons.keys():
		var b: Button = _mode_buttons[k] as Button
		b.button_pressed = (str(k) == selected_mode)
		_refresh_toggle_pill(b, str(k) == selected_mode, Color("#0284C7"))
	for k in _atmo_buttons.keys():
		var b: Button = _atmo_buttons[k] as Button
		_refresh_toggle_pill(b, str(k) == atmo, Color("#F59E0B"))
	for k in _course_buttons.keys():
		var b: Button = _course_buttons[k] as Button
		_refresh_toggle_pill(b, str(k) == course, Color("#10B981"))

	if is_instance_valid(_split_btn):
		_split_btn.text = "👥 2P SPLIT-SCREEN: ON" if split else "👤 1-PLAYER SOLO"
		_refresh_toggle_pill(_split_btn, split, Color("#8B5CF6"))
	if is_instance_valid(_title_racer_btn):
		var spec: Dictionary = _get_spec_safe(selected_racer)
		_title_racer_btn.text = "🏎  RACER: #%d %s" % [selected_racer, str(spec.get("name", ""))]


func _build_ui() -> void:
	_root = Control.new()
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_root)

	_build_title_screen()
	_build_garage_screen()
	_build_race_hud()
	_build_settings_modal()
	_build_pitstop_modal()
	_build_podium_screen()
	_build_pause_modal()
	_build_photo_bar()

	_countdown_lbl = Label.new()
	_countdown_lbl.set_anchors_preset(Control.PRESET_CENTER)
	_countdown_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_countdown_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_countdown_lbl.add_theme_font_size_override("font_size", 118)
	_countdown_lbl.add_theme_constant_override("outline_size", 18)
	_countdown_lbl.add_theme_color_override("font_outline_color", Color("#0F172A"))
	_countdown_lbl.position = Vector2(-280, -90)
	_countdown_lbl.custom_minimum_size = Vector2(560, 180)
	_countdown_lbl.visible = false
	_root.add_child(_countdown_lbl)


func _build_title_screen() -> void:
	_title_screen = Control.new()
	_title_screen.set_anchors_preset(Control.PRESET_FULL_RECT)
	_title_screen.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_title_screen)

	# Top Title Hero Banner
	var top_panel := PanelContainer.new()
	top_panel.set_anchors_preset(Control.PRESET_CENTER_TOP)
	top_panel.position = Vector2(-390, 22)
	top_panel.custom_minimum_size = Vector2(780, 110)
	top_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.08, 0.14, 0.28, 0.88), Color("#FFD54F"), 28, 4))
	_title_screen.add_child(top_panel)

	var top_vb := VBoxContainer.new()
	top_vb.alignment = BoxContainer.ALIGNMENT_CENTER
	top_panel.add_child(top_vb)

	var logo := Label.new()
	logo.text = "NUMBERBLOCK RALLY!"
	logo.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	logo.add_theme_font_size_override("font_size", 46)
	logo.add_theme_color_override("font_color", Color("#FFD54F"))
	logo.add_theme_constant_override("outline_size", 10)
	logo.add_theme_color_override("font_outline_color", Color("#0F172A"))
	top_vb.add_child(logo)

	var sub := Label.new()
	sub.text = "NATIVE ULTRA EDITION  •  JOLT 3D PHYSICS & SDFGI"
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	sub.add_theme_font_size_override("font_size", 15)
	sub.add_theme_color_override("font_color", Color("#BAE6FD"))
	top_vb.add_child(sub)

	# Bottom Control Dock (leaving center 3D karts preview wide open!)
	var dock := PanelContainer.new()
	dock.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	dock.position = Vector2(-560, -370)
	dock.custom_minimum_size = Vector2(1120, 340)
	dock.add_theme_stylebox_override("panel", _make_card_style(Color(0.07, 0.11, 0.22, 0.88), Color(1, 1, 1, 0.28), 28, 3))
	_title_screen.add_child(dock)

	var margin := MarginContainer.new()
	margin.add_theme_constant_override("margin_left", 20)
	margin.add_theme_constant_override("margin_right", 20)
	margin.add_theme_constant_override("margin_top", 16)
	margin.add_theme_constant_override("margin_bottom", 16)
	dock.add_child(margin)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 12)
	margin.add_child(vb)

	# Row 1: 4 Mode Cards
	var mode_hb := HBoxContainer.new()
	mode_hb.add_theme_constant_override("separation", 12)
	vb.add_child(mode_hb)

	var modes := [
		{"id": "count-cruise", "title": "Count & Cruise", "sub": "Count 1 -> 10 or 20!", "col": Color("#29B6F6")},
		{"id": "rally-math", "title": "Rally Math", "sub": "Combine, Split & Boulders!", "col": Color("#F59E0B")},
		{"id": "times-share", "title": "Times & Share", "sub": "Multiply × & Divide ÷!", "col": Color("#AB47BC")},
		{"id": "rebuild-rally", "title": "Rebuild Rally", "sub": "Dodge & Repair at Pit-Stops!", "col": Color("#EC407A")},
	]
	for m in modes:
		var mb := _make_styled_button("%s\n%s" % [m.title, m.sub], (m.col as Color).darkened(0.45), m.col as Color, 16)
		mb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		mb.custom_minimum_size = Vector2(0, 74)
		var mid: String = str(m.id)
		mb.pressed.connect(func() -> void:
			selected_mode = mid
			sync_from_settings()
		)
		mode_hb.add_child(mb)
		_mode_buttons[mid] = mb

	# Row 2: Course + Atmosphere + 2P Split-Screen Pills
	var pills_hb := HBoxContainer.new()
	pills_hb.add_theme_constant_override("separation", 10)
	vb.add_child(pills_hb)

	var courses := [
		{"id": "classic", "lbl": "🏔 Mount Numberland"},
		{"id": "grand-prix", "lbl": "🏁 Switchback GP"},
		{"id": "coaster", "lbl": "☁ Sky Coaster"},
	]
	for c in courses:
		var cb := _make_styled_button(str(c.lbl), Color("#1E293B"), Color("#10B981"), 14)
		cb.custom_minimum_size = Vector2(0, 44)
		cb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var cid: String = str(c.id)
		cb.pressed.connect(func() -> void:
			var gd = get_node_or_null("/root/GameData")
			if gd != null:
				gd.settings["course_layout"] = cid
				gd.save_settings()
			sync_from_settings()
			settings_changed.emit()
		)
		pills_hb.add_child(cb)
		_course_buttons[cid] = cb

	var atmos := [
		{"id": "morning", "lbl": "☀ Morning"},
		{"id": "sunset", "lbl": "🌅 Sunset"},
		{"id": "starlight", "lbl": "🌙 Starlight"},
	]
	for a in atmos:
		var ab := _make_styled_button(str(a.lbl), Color("#1E293B"), Color("#F59E0B"), 14)
		ab.custom_minimum_size = Vector2(0, 44)
		ab.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var aid: String = str(a.id)
		ab.pressed.connect(func() -> void:
			var gd = get_node_or_null("/root/GameData")
			if gd != null:
				gd.settings["atmosphere_theme"] = aid
				gd.save_settings()
			sync_from_settings()
			settings_changed.emit()
		)
		pills_hb.add_child(ab)
		_atmo_buttons[aid] = ab

	_split_btn = _make_styled_button("👤 1-PLAYER SOLO", Color("#1E293B"), Color("#8B5CF6"), 14)
	_split_btn.custom_minimum_size = Vector2(220, 44)
	_split_btn.pressed.connect(func() -> void:
		var gd = get_node_or_null("/root/GameData")
		if gd != null:
			gd.settings["split_screen"] = not bool(gd.settings.get("split_screen", false))
			gd.save_settings()
		sync_from_settings()
		settings_changed.emit()
	)
	pills_hb.add_child(_split_btn)

	# Row 3: Racer + Settings + Big Green PLAY NOW!
	var cta_hb := HBoxContainer.new()
	cta_hb.add_theme_constant_override("separation", 14)
	vb.add_child(cta_hb)

	_title_racer_btn = _make_styled_button("🏎  RACER: #4 Four", Color("#1D4ED8"), Color("#93C5FD"), 18)
	_title_racer_btn.custom_minimum_size = Vector2(290, 68)
	_title_racer_btn.pressed.connect(func() -> void: garage_pressed.emit())
	cta_hb.add_child(_title_racer_btn)

	var settings_btn := _make_styled_button("⚙ SETTINGS", Color("#334155"), Color("#94A3B8"), 18)
	settings_btn.custom_minimum_size = Vector2(200, 68)
	settings_btn.pressed.connect(func() -> void: _settings_modal.visible = true)
	cta_hb.add_child(settings_btn)

	var play_btn := _make_styled_button("▶  PLAY NOW!", Color("#16A34A"), Color("#BBF7D0"), 28)
	play_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	play_btn.custom_minimum_size = Vector2(0, 68)
	play_btn.pressed.connect(func() -> void: play_pressed.emit())
	cta_hb.add_child(play_btn)


func _build_garage_screen() -> void:
	_garage_screen = Control.new()
	_garage_screen.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.add_child(_garage_screen)

	# Center orbit drag area
	_garage_drag_pad = Control.new()
	_garage_drag_pad.set_anchors_preset(Control.PRESET_FULL_RECT)
	_garage_drag_pad.gui_input.connect(func(ev: InputEvent) -> void:
		if ev is InputEventMouseButton:
			var mb := ev as InputEventMouseButton
			if mb.button_index == MOUSE_BUTTON_LEFT:
				_dragging_garage = mb.pressed
		elif ev is InputEventMouseMotion and _dragging_garage:
			var mm := ev as InputEventMouseMotion
			garage_dragged.emit(mm.relative.x, mm.relative.y)
	)
	_garage_screen.add_child(_garage_drag_pad)

	# Left 1..20 Racer Grid Panel
	var left_panel := PanelContainer.new()
	left_panel.position = Vector2(24, 24)
	left_panel.custom_minimum_size = Vector2(315, 560)
	left_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.07, 0.11, 0.22, 0.88), Color("#60A5FA"), 24, 3))
	_garage_screen.add_child(left_panel)

	var lvb := VBoxContainer.new()
	lvb.add_theme_constant_override("separation", 10)
	left_panel.add_child(_pad(lvb, 14))

	var g_title := Label.new()
	g_title.text = "PICK YOUR RACER (1–20)"
	g_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	g_title.add_theme_font_size_override("font_size", 18)
	g_title.add_theme_color_override("font_color", Color("#FFD54F"))
	lvb.add_child(g_title)

	var grid := GridContainer.new()
	grid.columns = 4
	grid.add_theme_constant_override("h_separation", 8)
	grid.add_theme_constant_override("v_separation", 8)
	lvb.add_child(grid)

	for i in range(1, 21):
		var sc: Color = _to_color(_get_spec_safe(i).get("primary_color", Color("#475569")))
		var b := _make_styled_button(str(i), sc.darkened(0.35), Color(1, 1, 1, 0.4), 20)
		b.custom_minimum_size = Vector2(64, 56)
		var rid: int = i
		b.pressed.connect(func() -> void: garage_racer_selected.emit(rid))
		grid.add_child(b)
		_garage_racer_btns[rid] = b

	_garage_tour_lbl = Label.new()
	_garage_tour_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_garage_tour_lbl.add_theme_font_size_override("font_size", 22)
	_garage_tour_lbl.add_theme_color_override("font_color", Color("#FFD54F"))
	_garage_tour_lbl.visible = false
	lvb.add_child(_garage_tour_lbl)

	# Right Car Power Card + Interactive Tours
	var right_panel := PanelContainer.new()
	right_panel.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	right_panel.position = Vector2(-370, 24)
	right_panel.custom_minimum_size = Vector2(346, 460)
	right_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.07, 0.11, 0.22, 0.88), Color("#FFD54F"), 24, 3))
	_garage_screen.add_child(right_panel)

	var rvb := VBoxContainer.new()
	rvb.add_theme_constant_override("separation", 12)
	right_panel.add_child(_pad(rvb, 18))

	_garage_card_title = Label.new()
	_garage_card_title.add_theme_font_size_override("font_size", 28)
	rvb.add_child(_garage_card_title)

	_garage_card_style = Label.new()
	_garage_card_style.add_theme_font_size_override("font_size", 15)
	_garage_card_style.add_theme_color_override("font_color", Color("#CBD5E1"))
	rvb.add_child(_garage_card_style)

	_garage_card_power = Label.new()
	_garage_card_power.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_garage_card_power.add_theme_font_size_override("font_size", 16)
	_garage_card_power.add_theme_color_override("font_color", Color("#FDE68A"))
	rvb.add_child(_garage_card_power)

	_garage_card_quote = Label.new()
	_garage_card_quote.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_garage_card_quote.add_theme_font_size_override("font_size", 14)
	_garage_card_quote.add_theme_color_override("font_color", Color("#93C5FD"))
	rvb.add_child(_garage_card_quote)

	var cb_btn := _make_styled_button("🧱 Count Blocks!", Color("#0284C7"), Color("#BAE6FD"), 17)
	cb_btn.custom_minimum_size = Vector2(0, 48)
	cb_btn.pressed.connect(func() -> void: garage_count_blocks_pressed.emit())
	rvb.add_child(cb_btn)

	var cw_btn := _make_styled_button("🛞 Count Wheels!", Color("#7C3AED"), Color("#DDD6FE"), 17)
	cw_btn.custom_minimum_size = Vector2(0, 48)
	cw_btn.pressed.connect(func() -> void: garage_count_wheels_pressed.emit())
	rvb.add_child(cw_btn)

	_garage_array_btn = _make_styled_button("Array Shape-Shift", Color("#EA580C"), Color("#FED7AA"), 17)
	_garage_array_btn.custom_minimum_size = Vector2(0, 48)
	_garage_array_btn.pressed.connect(func() -> void: garage_array_shift_pressed.emit())
	rvb.add_child(_garage_array_btn)

	# Bottom Back + Race Now bar
	var bot_hb := HBoxContainer.new()
	bot_hb.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	bot_hb.position = Vector2(-490, -90)
	bot_hb.custom_minimum_size = Vector2(466, 66)
	bot_hb.add_theme_constant_override("separation", 14)
	_garage_screen.add_child(bot_hb)

	var back_b := _make_styled_button("← TITLE", Color("#334155"), Color("#94A3B8"), 18)
	back_b.custom_minimum_size = Vector2(160, 64)
	back_b.pressed.connect(func() -> void: garage_back_pressed.emit())
	bot_hb.add_child(back_b)

	var race_b := _make_styled_button("▶ RACE NOW!", Color("#16A34A"), Color("#BBF7D0"), 22)
	race_b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	race_b.custom_minimum_size = Vector2(0, 64)
	race_b.pressed.connect(func() -> void: play_pressed.emit())
	bot_hb.add_child(race_b)


func _build_race_hud() -> void:
	_race_hud = Control.new()
	_race_hud.set_anchors_preset(Control.PRESET_FULL_RECT)
	_race_hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_race_hud)

	# Top-Left Player Badge
	var tl_panel := PanelContainer.new()
	tl_panel.position = Vector2(18, 16)
	tl_panel.custom_minimum_size = Vector2(270, 86)
	tl_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.07, 0.11, 0.22, 0.84), Color("#38BDF8"), 20, 3))
	_race_hud.add_child(tl_panel)
	var tl_vb := VBoxContainer.new()
	tl_panel.add_child(_pad(tl_vb, 10))
	_hud_p1_badge = Label.new()
	_hud_p1_badge.add_theme_font_size_override("font_size", 24)
	_hud_p1_badge.add_theme_color_override("font_color", Color("#FFFFFF"))
	tl_vb.add_child(_hud_p1_badge)
	_hud_p1_wheels = Label.new()
	_hud_p1_wheels.add_theme_font_size_override("font_size", 14)
	_hud_p1_wheels.add_theme_color_override("font_color", Color("#BAE6FD"))
	tl_vb.add_child(_hud_p1_wheels)
	_hud_p2_badge = Label.new()
	_hud_p2_badge.add_theme_font_size_override("font_size", 14)
	_hud_p2_badge.add_theme_color_override("font_color", Color("#FDE68A"))
	_hud_p2_badge.visible = false
	tl_vb.add_child(_hud_p2_badge)

	# Top-Center Commentary & Progress Bar
	var tc_panel := PanelContainer.new()
	tc_panel.set_anchors_preset(Control.PRESET_CENTER_TOP)
	tc_panel.position = Vector2(-240, 16)
	tc_panel.custom_minimum_size = Vector2(480, 68)
	tc_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.07, 0.11, 0.22, 0.82), Color(1, 1, 1, 0.3), 18, 2))
	_race_hud.add_child(tc_panel)
	var tc_vb := VBoxContainer.new()
	tc_panel.add_child(_pad(tc_vb, 8))
	_hud_commentary_lbl = Label.new()
	_hud_commentary_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_hud_commentary_lbl.add_theme_font_size_override("font_size", 17)
	_hud_commentary_lbl.add_theme_color_override("font_color", Color("#F8FAFC"))
	tc_vb.add_child(_hud_commentary_lbl)
	_hud_progress_bar = ProgressBar.new()
	_hud_progress_bar.show_percentage = false
	_hud_progress_bar.custom_minimum_size = Vector2(0, 14)
	tc_vb.add_child(_hud_progress_bar)

	# Top-Right Place + Stars + Photo/Pause
	var tr_hb := HBoxContainer.new()
	tr_hb.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tr_hb.position = Vector2(-340, 16)
	tr_hb.custom_minimum_size = Vector2(322, 64)
	tr_hb.add_theme_constant_override("separation", 8)
	_race_hud.add_child(tr_hb)

	var place_panel := PanelContainer.new()
	place_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.08, 0.13, 0.24, 0.86), Color("#FFD54F"), 18, 3))
	tr_hb.add_child(place_panel)
	var pl_hb := HBoxContainer.new()
	pl_hb.add_theme_constant_override("separation", 12)
	place_panel.add_child(_pad(pl_hb, 10))
	_hud_place_lbl = Label.new()
	_hud_place_lbl.add_theme_font_size_override("font_size", 22)
	_hud_place_lbl.add_theme_color_override("font_color", Color("#FFD54F"))
	pl_hb.add_child(_hud_place_lbl)
	_hud_stars_lbl = Label.new()
	_hud_stars_lbl.add_theme_font_size_override("font_size", 18)
	_hud_stars_lbl.add_theme_color_override("font_color", Color("#FDE68A"))
	pl_hb.add_child(_hud_stars_lbl)

	var photo_b := _make_styled_button("📷", Color("#334155"), Color("#93C5FD"), 20)
	photo_b.custom_minimum_size = Vector2(54, 54)
	photo_b.pressed.connect(func() -> void: photo_mode_toggled.emit(true))
	tr_hb.add_child(photo_b)

	var pause_b := _make_styled_button("⏸", Color("#334155"), Color("#94A3B8"), 20)
	pause_b.custom_minimum_size = Vector2(54, 54)
	pause_b.pressed.connect(func() -> void: pause_toggled.emit(true))
	tr_hb.add_child(pause_b)

	# Bottom-Left Active Power Pill + Drift Indicator
	var bl_vb := VBoxContainer.new()
	bl_vb.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	bl_vb.position = Vector2(20, -118)
	bl_vb.custom_minimum_size = Vector2(270, 96)
	bl_vb.add_theme_constant_override("separation", 6)
	_race_hud.add_child(bl_vb)

	_hud_drift_lbl = Label.new()
	_hud_drift_lbl.add_theme_font_size_override("font_size", 17)
	_hud_drift_lbl.add_theme_constant_override("outline_size", 6)
	_hud_drift_lbl.add_theme_color_override("font_outline_color", Color("#0F172A"))
	_hud_drift_lbl.visible = false
	bl_vb.add_child(_hud_drift_lbl)

	_hud_power_btn = _make_styled_button("⚡ POWER", Color("#1D4ED8"), Color("#FDE047"), 16)
	_hud_power_btn.custom_minimum_size = Vector2(260, 48)
	_hud_power_btn.pressed.connect(func() -> void: active_power_clicked.emit())
	bl_vb.add_child(_hud_power_btn)

	_hud_power_bar = ProgressBar.new()
	_hud_power_bar.show_percentage = false
	_hud_power_bar.custom_minimum_size = Vector2(260, 12)
	bl_vb.add_child(_hud_power_bar)

	# Bottom-Right Speedometer + Live 2D Vector Minimap
	var br_hb := HBoxContainer.new()
	br_hb.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	br_hb.position = Vector2(-320, -196)
	br_hb.custom_minimum_size = Vector2(300, 178)
	br_hb.add_theme_constant_override("separation", 10)
	_race_hud.add_child(br_hb)

	var spd_panel := PanelContainer.new()
	spd_panel.size_flags_vertical = Control.SIZE_SHRINK_END
	spd_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.07, 0.11, 0.22, 0.85), Color("#38BDF8"), 18, 2))
	br_hb.add_child(spd_panel)
	_hud_speed_lbl = Label.new()
	_hud_speed_lbl.text = "0 km/h"
	_hud_speed_lbl.add_theme_font_size_override("font_size", 20)
	_hud_speed_lbl.add_theme_color_override("font_color", Color("#F8FAFC"))
	spd_panel.add_child(_pad(_hud_speed_lbl, 10))

	var mm_panel := PanelContainer.new()
	mm_panel.custom_minimum_size = Vector2(150, 174)
	mm_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.06, 0.10, 0.18, 0.88), Color("#94A3B8"), 16, 2))
	br_hb.add_child(mm_panel)
	_minimap = MinimapWidget.new()
	_minimap.custom_minimum_size = Vector2(142, 166)
	mm_panel.add_child(_pad(_minimap, 4))

	# Math Drama Equation Banner
	_drama_banner = PanelContainer.new()
	_drama_banner.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_drama_banner.position = Vector2(-240, 104)
	_drama_banner.custom_minimum_size = Vector2(480, 102)
	_drama_banner.visible = false
	_race_hud.add_child(_drama_banner)
	var dvb := VBoxContainer.new()
	_drama_banner.add_child(_pad(dvb, 12))
	_drama_eq_lbl = Label.new()
	_drama_eq_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_drama_eq_lbl.add_theme_font_size_override("font_size", 38)
	_drama_eq_lbl.add_theme_color_override("font_color", Color("#FFFFFF"))
	_drama_eq_lbl.add_theme_constant_override("outline_size", 8)
	_drama_eq_lbl.add_theme_color_override("font_outline_color", Color("#0F172A"))
	dvb.add_child(_drama_eq_lbl)
	_drama_sub_lbl = Label.new()
	_drama_sub_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_drama_sub_lbl.add_theme_font_size_override("font_size", 16)
	_drama_sub_lbl.add_theme_color_override("font_color", Color("#FDE68A"))
	dvb.add_child(_drama_sub_lbl)


func _build_settings_modal() -> void:
	_settings_modal = Control.new()
	_settings_modal.set_anchors_preset(Control.PRESET_FULL_RECT)
	_settings_modal.visible = false
	_root.add_child(_settings_modal)

	var dim := ColorRect.new()
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.color = Color(0.02, 0.04, 0.09, 0.72)
	_settings_modal.add_child(dim)

	var card := PanelContainer.new()
	card.set_anchors_preset(Control.PRESET_CENTER)
	card.position = Vector2(-360, -310)
	card.custom_minimum_size = Vector2(720, 620)
	card.add_theme_stylebox_override("panel", _make_card_style(Color("#0F172A"), Color("#38BDF8"), 26, 4))
	_settings_modal.add_child(card)

	var outer_vb := VBoxContainer.new()
	outer_vb.add_theme_constant_override("separation", 12)
	card.add_child(_pad(outer_vb, 20))

	var hdr := Label.new()
	hdr.text = "PARENT & RALLY SETTINGS"
	hdr.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hdr.add_theme_font_size_override("font_size", 26)
	hdr.add_theme_color_override("font_color", Color("#FFD54F"))
	outer_vb.add_child(hdr)

	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	outer_vb.add_child(scroll)

	var list := VBoxContainer.new()
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_theme_constant_override("separation", 10)
	scroll.add_child(list)

	_add_setting_cycle(list, "Car Speed", "car_speed", ["slow", "normal", "fast"], ["Slow", "Normal", "Fast"])
	_add_setting_cycle(list, "Race Length", "race_length", ["short", "medium", "long"], ["Short", "Medium", "Long"])
	_add_setting_slider(list, "Number Magnetism", "number_magnet_strength", 0.0, 100.0, 5.0, "%")
	_add_setting_cycle(list, "Race Math Ops", "race_math_ops", ["add-sub", "all-ops"], ["+ & −", "+ − × ÷"])
	_add_setting_cycle(list, "Counting Arches", "count_arch_behavior", ["off", "keep", "step-up", "transform"], ["Off", "Keep", "Step-Up", "Transform"])
	_add_setting_toggle(list, "Split-Bumpers & Rocks", "split_obstacles")
	_add_setting_slider(list, "Roaming 1s Buddies", "roaming_ones_count", 0.0, 8.0, 1.0, "")
	_add_setting_toggle(list, "Car Powers", "racer_abilities")
	_add_setting_toggle(list, "Dramatic Slow-Mo", "dramatic_slow_mo")
	_add_setting_toggle(list, "Auto-Steer Assist", "auto_steer_assist")
	_add_setting_cycle(list, "Weather", "weather", ["clear", "sunshower"], ["Clear Sun", "Sunshower Wet Road"])
	_add_setting_cycle(list, "Graphics Quality", "quality_tier", ["ultra", "high", "balanced"], ["Ultra", "High", "Balanced"])
	_add_setting_toggle(list, "Music", "music_enabled")
	_add_setting_toggle(list, "Sound Effects (SFX)", "sfx_enabled")
	_add_setting_toggle(list, "Character Voices", "voice_enabled")

	var close_b := _make_styled_button("SAVE & CLOSE", Color("#16A34A"), Color("#BBF7D0"), 20)
	close_b.custom_minimum_size = Vector2(0, 54)
	close_b.pressed.connect(func() -> void:
		var gd = get_node_or_null("/root/GameData")
		if gd != null:
			gd.save_settings()
		_settings_modal.visible = false
		sync_from_settings()
		settings_changed.emit()
	)
	outer_vb.add_child(close_b)


func _build_pitstop_modal() -> void:
	_pitstop_modal = Control.new()
	_pitstop_modal.set_anchors_preset(Control.PRESET_FULL_RECT)
	_pitstop_modal.visible = false
	_root.add_child(_pitstop_modal)

	var dim := ColorRect.new()
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.color = Color(0.03, 0.06, 0.14, 0.72)
	_pitstop_modal.add_child(dim)

	var card := PanelContainer.new()
	card.set_anchors_preset(Control.PRESET_CENTER)
	card.position = Vector2(-280, -190)
	card.custom_minimum_size = Vector2(560, 380)
	card.add_theme_stylebox_override("panel", _make_card_style(Color("#1E1B4B"), Color("#F59E0B"), 28, 4))
	_pitstop_modal.add_child(card)

	var vb := VBoxContainer.new()
	vb.alignment = BoxContainer.ALIGNMENT_CENTER
	vb.add_theme_constant_override("separation", 18)
	card.add_child(_pad(vb, 24))

	_pit_prompt_lbl = Label.new()
	_pit_prompt_lbl.text = "REBUILD ARCH PIT-STOP!"
	_pit_prompt_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_pit_prompt_lbl.add_theme_font_size_override("font_size", 24)
	_pit_prompt_lbl.add_theme_color_override("font_color", Color("#FDE68A"))
	vb.add_child(_pit_prompt_lbl)

	_pit_eq_lbl = Label.new()
	_pit_eq_lbl.text = "6 + ? = 10"
	_pit_eq_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_pit_eq_lbl.add_theme_font_size_override("font_size", 52)
	_pit_eq_lbl.add_theme_color_override("font_color", Color("#FFFFFF"))
	vb.add_child(_pit_eq_lbl)

	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 16)
	vb.add_child(hb)

	for i in range(3):
		var cb := _make_styled_button("?", Color("#0284C7"), Color("#BAE6FD"), 34)
		cb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		cb.custom_minimum_size = Vector2(0, 92)
		var btn_ref: Button = cb
		cb.pressed.connect(func() -> void:
			var val: int = int(btn_ref.get_meta("choice_val", 0))
			pitstop_answered.emit(val)
		)
		hb.add_child(cb)
		_pit_choice_btns.append(cb)


func _build_podium_screen() -> void:
	_podium_screen = Control.new()
	_podium_screen.set_anchors_preset(Control.PRESET_FULL_RECT)
	_podium_screen.visible = false
	_root.add_child(_podium_screen)

	var card := PanelContainer.new()
	card.set_anchors_preset(Control.PRESET_CENTER)
	card.position = Vector2(-340, -210)
	card.custom_minimum_size = Vector2(680, 420)
	card.add_theme_stylebox_override("panel", _make_card_style(Color(0.08, 0.13, 0.28, 0.92), Color("#FFD54F"), 28, 4))
	_podium_screen.add_child(card)

	var vb := VBoxContainer.new()
	vb.alignment = BoxContainer.ALIGNMENT_CENTER
	vb.add_theme_constant_override("separation", 18)
	card.add_child(_pad(vb, 26))

	_podium_place_lbl = Label.new()
	_podium_place_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_podium_place_lbl.add_theme_font_size_override("font_size", 34)
	_podium_place_lbl.add_theme_color_override("font_color", Color("#FFD54F"))
	vb.add_child(_podium_place_lbl)

	_podium_stats_lbl = Label.new()
	_podium_stats_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_podium_stats_lbl.add_theme_font_size_override("font_size", 20)
	_podium_stats_lbl.add_theme_color_override("font_color", Color("#E2E8F0"))
	vb.add_child(_podium_stats_lbl)

	_podium_stickers_lbl = Label.new()
	_podium_stickers_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_podium_stickers_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_podium_stickers_lbl.add_theme_font_size_override("font_size", 18)
	_podium_stickers_lbl.add_theme_color_override("font_color", Color("#6EE7B7"))
	vb.add_child(_podium_stickers_lbl)

	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 16)
	vb.add_child(hb)

	var title_b := _make_styled_button("🏠 TITLE", Color("#334155"), Color("#94A3B8"), 20)
	title_b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title_b.custom_minimum_size = Vector2(0, 64)
	title_b.pressed.connect(func() -> void: quit_to_title_pressed.emit())
	hb.add_child(title_b)

	var again_b := _make_styled_button("▶ RACE AGAIN!", Color("#16A34A"), Color("#BBF7D0"), 22)
	again_b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	again_b.custom_minimum_size = Vector2(0, 64)
	again_b.pressed.connect(func() -> void: race_again_pressed.emit())
	hb.add_child(again_b)


func _build_pause_modal() -> void:
	_pause_modal = Control.new()
	_pause_modal.set_anchors_preset(Control.PRESET_FULL_RECT)
	_pause_modal.visible = false
	_root.add_child(_pause_modal)

	var dim := ColorRect.new()
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.color = Color(0.02, 0.04, 0.09, 0.68)
	_pause_modal.add_child(dim)

	var card := PanelContainer.new()
	card.set_anchors_preset(Control.PRESET_CENTER)
	card.position = Vector2(-210, -150)
	card.custom_minimum_size = Vector2(420, 300)
	card.add_theme_stylebox_override("panel", _make_card_style(Color("#0F172A"), Color("#38BDF8"), 26, 3))
	_pause_modal.add_child(card)

	var vb := VBoxContainer.new()
	vb.alignment = BoxContainer.ALIGNMENT_CENTER
	vb.add_theme_constant_override("separation", 14)
	card.add_child(_pad(vb, 24))

	var lbl := Label.new()
	lbl.text = "PAUSED"
	lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lbl.add_theme_font_size_override("font_size", 32)
	lbl.add_theme_color_override("font_color", Color("#FFD54F"))
	vb.add_child(lbl)

	var res_b := _make_styled_button("▶ RESUME", Color("#16A34A"), Color("#BBF7D0"), 20)
	res_b.custom_minimum_size = Vector2(0, 56)
	res_b.pressed.connect(func() -> void: pause_toggled.emit(false))
	vb.add_child(res_b)

	var set_b := _make_styled_button("⚙ SETTINGS", Color("#334155"), Color("#94A3B8"), 18)
	set_b.custom_minimum_size = Vector2(0, 52)
	set_b.pressed.connect(func() -> void: _settings_modal.visible = true)
	vb.add_child(set_b)

	var quit_b := _make_styled_button("🏠 QUIT TO TITLE", Color("#DC2626"), Color("#FCA5A5"), 18)
	quit_b.custom_minimum_size = Vector2(0, 52)
	quit_b.pressed.connect(func() -> void: quit_to_title_pressed.emit())
	vb.add_child(quit_b)


func _build_photo_bar() -> void:
	_photo_bar = Control.new()
	_photo_bar.set_anchors_preset(Control.PRESET_FULL_RECT)
	_photo_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_photo_bar.visible = false
	_root.add_child(_photo_bar)

	var bar := PanelContainer.new()
	bar.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	bar.position = Vector2(-380, -104)
	bar.custom_minimum_size = Vector2(760, 84)
	bar.add_theme_stylebox_override("panel", _make_card_style(Color(0.07, 0.11, 0.22, 0.90), Color("#38BDF8"), 22, 3))
	_photo_bar.add_child(bar)

	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 14)
	bar.add_child(_pad(hb, 14))

	var fov_lbl := Label.new()
	fov_lbl.text = "FOV"
	hb.add_child(fov_lbl)
	var fov_sl := HSlider.new()
	fov_sl.min_value = 30.0
	fov_sl.max_value = 78.0
	fov_sl.value = 54.0
	fov_sl.custom_minimum_size = Vector2(140, 28)
	hb.add_child(fov_sl)

	var bok_lbl := Label.new()
	bok_lbl.text = "Bokeh"
	hb.add_child(bok_lbl)
	var bok_sl := HSlider.new()
	bok_sl.min_value = 0.0
	bok_sl.max_value = 0.30
	bok_sl.step = 0.02
	bok_sl.value = 0.14
	bok_sl.custom_minimum_size = Vector2(140, 28)
	hb.add_child(bok_sl)

	fov_sl.value_changed.connect(func(_v: float) -> void: photo_params_changed.emit(fov_sl.value, bok_sl.value))
	bok_sl.value_changed.connect(func(_v: float) -> void: photo_params_changed.emit(fov_sl.value, bok_sl.value))

	var snap_b := _make_styled_button("📸 SAVE PNG", Color("#0284C7"), Color("#BAE6FD"), 16)
	snap_b.custom_minimum_size = Vector2(140, 48)
	snap_b.pressed.connect(func() -> void: photo_capture_pressed.emit())
	hb.add_child(snap_b)

	var exit_b := _make_styled_button("▶ RESUME", Color("#16A34A"), Color("#BBF7D0"), 16)
	exit_b.custom_minimum_size = Vector2(130, 48)
	exit_b.pressed.connect(func() -> void: photo_mode_toggled.emit(false))
	hb.add_child(exit_b)

	_photo_toast_lbl = Label.new()
	_photo_toast_lbl.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_photo_toast_lbl.position = Vector2(-220, 120)
	_photo_toast_lbl.custom_minimum_size = Vector2(440, 40)
	_photo_toast_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_photo_toast_lbl.add_theme_font_size_override("font_size", 20)
	_photo_toast_lbl.add_theme_color_override("font_color", Color("#6EE7B7"))
	_photo_toast_lbl.visible = false
	_photo_bar.add_child(_photo_toast_lbl)


func _add_setting_toggle(parent: VBoxContainer, title: String, key: String) -> void:
	var hb := HBoxContainer.new()
	parent.add_child(hb)
	var lbl := Label.new()
	lbl.text = title
	lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lbl.add_theme_font_size_override("font_size", 17)
	hb.add_child(lbl)

	var gd = get_node_or_null("/root/GameData")
	var val: bool = bool(gd.settings.get(key, true)) if gd != null else true
	var btn := _make_styled_button("ON" if val else "OFF", Color("#16A34A") if val else Color("#334155"), Color("#94A3B8"), 15)
	btn.custom_minimum_size = Vector2(140, 38)
	btn.pressed.connect(func() -> void:
		var g = get_node_or_null("/root/GameData")
		if g != null:
			var nv: bool = not bool(g.settings.get(key, true))
			g.settings[key] = nv
			btn.text = "ON" if nv else "OFF"
			_refresh_toggle_pill(btn, nv, Color("#16A34A"))
	)
	hb.add_child(btn)


func _add_setting_cycle(parent: VBoxContainer, title: String, key: String, vals: Array, labels: Array) -> void:
	var hb := HBoxContainer.new()
	parent.add_child(hb)
	var lbl := Label.new()
	lbl.text = title
	lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lbl.add_theme_font_size_override("font_size", 17)
	hb.add_child(lbl)

	var gd = get_node_or_null("/root/GameData")
	var cur_val: String = str(gd.settings.get(key, vals[0])) if gd != null else str(vals[0])
	var idx: int = maxi(0, vals.find(cur_val))
	var btn := _make_styled_button(str(labels[idx]), Color("#0284C7"), Color("#BAE6FD"), 15)
	btn.custom_minimum_size = Vector2(210, 38)
	btn.pressed.connect(func() -> void:
		var g = get_node_or_null("/root/GameData")
		if g != null:
			var cur: String = str(g.settings.get(key, vals[0]))
			var next_i: int = (maxi(0, vals.find(cur)) + 1) % vals.size()
			g.settings[key] = vals[next_i]
			btn.text = str(labels[next_i])
	)
	hb.add_child(btn)


func _add_setting_slider(parent: VBoxContainer, title: String, key: String, min_v: float, max_v: float, step_v: float, suffix: String) -> void:
	var hb := HBoxContainer.new()
	parent.add_child(hb)
	var lbl := Label.new()
	lbl.text = title
	lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lbl.add_theme_font_size_override("font_size", 17)
	hb.add_child(lbl)

	var gd = get_node_or_null("/root/GameData")
	var cur: float = float(gd.settings.get(key, min_v)) if gd != null else min_v
	var val_lbl := Label.new()
	val_lbl.text = "%d%s" % [roundi(cur), suffix]
	val_lbl.custom_minimum_size = Vector2(60, 0)
	val_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT

	var sl := HSlider.new()
	sl.min_value = min_v
	sl.max_value = max_v
	sl.step = step_v
	sl.value = cur
	sl.custom_minimum_size = Vector2(180, 28)
	sl.value_changed.connect(func(nv: float) -> void:
		val_lbl.text = "%d%s" % [roundi(nv), suffix]
		var g = get_node_or_null("/root/GameData")
		if g != null:
			g.settings[key] = int(round(nv)) if step_v >= 1.0 else nv
	)
	hb.add_child(sl)
	hb.add_child(val_lbl)


func _make_card_style(bg: Color, border: Color, radius: int = 20, border_w: int = 3) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(border_w)
	sb.set_corner_radius_all(radius)
	sb.shadow_color = Color(0.0, 0.0, 0.0, 0.34)
	sb.shadow_size = 8
	sb.shadow_offset = Vector2(0, 4)
	return sb


func _make_styled_button(text_str: String, bg: Color, border: Color, font_sz: int = 16) -> Button:
	var btn := Button.new()
	btn.text = text_str
	btn.add_theme_font_size_override("font_size", font_sz)
	btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	btn.add_theme_color_override("font_hover_color", Color("#FFFDE7"))
	btn.add_theme_stylebox_override("normal", _make_card_style(bg, border, 16, 3))
	btn.add_theme_stylebox_override("hover", _make_card_style(bg.lightened(0.14), border.lightened(0.15), 16, 3))
	btn.add_theme_stylebox_override("pressed", _make_card_style(bg.darkened(0.16), border, 16, 3))
	return btn


func _refresh_toggle_pill(btn: Button, active: bool, active_col: Color) -> void:
	var bg: Color = active_col.darkened(0.15) if active else Color("#1E293B")
	var brd: Color = Color("#FFD54F") if active else Color(1, 1, 1, 0.25)
	btn.add_theme_stylebox_override("normal", _make_card_style(bg, brd, 16, 3 if active else 2))
	btn.add_theme_stylebox_override("hover", _make_card_style(bg.lightened(0.12), brd, 16, 3))


func _pad(ctrl: Control, px: int) -> MarginContainer:
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_left", px)
	m.add_theme_constant_override("margin_right", px)
	m.add_theme_constant_override("margin_top", px)
	m.add_theme_constant_override("margin_bottom", px)
	m.add_child(ctrl)
	return m


func _ordinal(n: int) -> String:
	match n:
		1: return "1st"
		2: return "2nd"
		3: return "3rd"
		_: return "%dth" % n


func _get_spec_safe(id: int) -> Dictionary:
	var gd = get_node_or_null("/root/GameData")
	if gd != null and gd.has_method("get_spec"):
		return gd.get_spec(id)
	return {"id": id, "name": str(id), "primary_color": Color("#43A047"), "ability_tag": "BOOST", "ability_name": "Turbo", "ability_desc": "", "catchphrase": ""}


func _to_color(val) -> Color:
	if val is Color:
		return val as Color
	if val is String:
		return Color(val as String)
	return Color("#FFFFFF")
