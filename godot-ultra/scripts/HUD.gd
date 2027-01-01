class_name HUD
extends CanvasLayer

## Pixar / Toy-Box UI for Numberblock Rally! Native Ultra — matching the crisp
## glossy bright aesthetic of the Online Web Edition with bundled Fredoka & Nunito
## rounded typography, colorful NUMBERBLOCK letter-block logo, floating white mode
## cards, right-side white Settings drawer, sunny Garage dock, clean Race HUD, and
## animated colored-tile Math Drama equation card.

signal play_pressed()
signal garage_pressed()
signal garage_racer_selected(racer_id: int)
signal garage_count_blocks_pressed()
signal garage_count_wheels_pressed()
signal garage_array_shift_pressed()
signal garage_back_pressed()
signal garage_dragged(dx: float, dy: float)
signal settings_changed()
signal test_sound_pressed()
signal active_power_clicked()
signal photo_mode_toggled(enabled: bool)
signal photo_params_changed(fov: float, bokeh: float)
signal photo_capture_pressed()
signal pause_toggled(paused: bool)
signal quit_to_title_pressed()
signal race_again_pressed()
signal pitstop_answered(choice: int)
signal explore_toggle_vehicle()
signal explore_interact()
signal explore_summon_kart()
signal explore_answer_puzzle(choice: int)
signal explore_replay_puzzle()
signal explore_close_puzzle()
signal explore_morph_number(num_id: int)
signal explore_close_morph_pad()
signal explore_education_level_changed(level: String)
signal explore_split_requested()
signal explore_reshape_requested(cols: int, rows: int)
signal explore_speak_prompt_requested()
signal explore_count_along_requested()
signal explore_team_combine_requested()
signal explore_world_map_toggled(open: bool)
signal explore_teleport_requested(target_id: String)
signal reset_island_progress_requested()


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
		var pad: float = 12.0
		var w: float = maxf(20.0, size.x - pad * 2.0)
		var h: float = maxf(20.0, size.y - pad * 2.0)
		var span_x: float = maxf(40.0, _bounds_max.x - _bounds_min.x)
		var span_y: float = maxf(80.0, _bounds_max.y - _bounds_min.y)
		var nx: float = (world_xz.x - _bounds_min.x) / span_x
		var ny: float = 1.0 - ((world_xz.y - _bounds_min.y) / span_y)
		return Vector2(pad + nx * w, pad + ny * h)

	func _draw() -> void:
		if track_pts.size() >= 2:
			var poly := PackedVector2Array()
			for p in track_pts:
				poly.append(_to_map(p))
			draw_polyline(poly, Color("#CBD5E1"), 9.0, true)
			draw_polyline(poly, Color("#475569"), 5.0, true)
			draw_circle(poly[0], 4.5, Color("#22C55E"))
			draw_circle(poly[poly.size() - 1], 5.5, Color("#F59E0B"))
		for rp in rival_positions:
			draw_circle(_to_map(rp), 4.2, Color("#64748B"))
			draw_circle(_to_map(rp), 2.8, Color("#FFFFFF"))
		if has_p2:
			draw_circle(_to_map(player2_pos), 7.5, Color("#0F172A"))
			draw_circle(_to_map(player2_pos), 5.5, player2_color)
		draw_circle(_to_map(player_pos), 8.2, Color("#0F172A"))
		draw_circle(_to_map(player_pos), 6.0, player_color)


class ExploreMinimapWidget:
	extends Control
	signal minimap_clicked()
	var player_pos: Vector2 = Vector2.ZERO
	var heading_rad: float = PI
	var kart_pos: Vector2 = Vector2(0.0, 56.0)
	var p2_pos: Vector2 = Vector2.ZERO
	var has_p2: bool = false
	var p2_color: Color = Color("#29B6F6")
	var fountain_pos: Vector2 = Vector2.ZERO
	var morph_pos: Vector2 = Vector2(0.0, 30.0)
	var npc_markers: Array[Dictionary] = []
	var chest_markers: Array[Dictionary] = []
	var pad_markers: Array[Dictionary] = []
	var realm_markers: Array[Dictionary] = []
	var shrine_markers: Array[Dictionary] = []
	var realm_host_markers: Array[Dictionary] = []
	var realm_chest_markers: Array[Dictionary] = []
	var realm_pad_markers: Array[Dictionary] = []
	var player_color: Color = Color("#43A047")

	func _ready() -> void:
		mouse_filter = Control.MOUSE_FILTER_STOP
		mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND

	func _gui_input(event: InputEvent) -> void:
		if event is InputEventMouseButton:
			var mb := event as InputEventMouseButton
			if mb.pressed and mb.button_index == MOUSE_BUTTON_LEFT:
				minimap_clicked.emit()
				accept_event()

	func update_explore_map(data: Dictionary) -> void:
		player_pos = data.get("player_pos", Vector2.ZERO) as Vector2
		heading_rad = float(data.get("heading_rad", PI))
		kart_pos = data.get("kart_pos", Vector2(0.0, 56.0)) as Vector2
		p2_pos = data.get("p2_pos", Vector2.ZERO) as Vector2
		has_p2 = bool(data.get("has_p2", false))
		p2_color = data.get("p2_color", Color("#29B6F6")) as Color
		fountain_pos = data.get("fountain", Vector2.ZERO) as Vector2
		morph_pos = data.get("morph_pad", Vector2(0.0, 30.0)) as Vector2
		player_color = data.get("player_color", Color("#43A047")) as Color
		npc_markers.clear()
		for n_item in data.get("npcs", []):
			if n_item is Dictionary:
				npc_markers.append(n_item as Dictionary)
		chest_markers.clear()
		for c_item in data.get("chests", []):
			if c_item is Dictionary:
				chest_markers.append(c_item as Dictionary)
		pad_markers.clear()
		for p_item in data.get("pads", []):
			if p_item is Dictionary:
				pad_markers.append(p_item as Dictionary)
		realm_markers.clear()
		for r_item in data.get("realms", []):
			if r_item is Dictionary:
				realm_markers.append(r_item as Dictionary)
		shrine_markers.clear()
		for s_item in data.get("shrines", []):
			if s_item is Dictionary:
				shrine_markers.append(s_item as Dictionary)
		realm_host_markers.clear()
		for rh_item in data.get("realm_hosts", []):
			if rh_item is Dictionary:
				realm_host_markers.append(rh_item as Dictionary)
		realm_chest_markers.clear()
		for rc_item in data.get("realm_chests", []):
			if rc_item is Dictionary:
				realm_chest_markers.append(rc_item as Dictionary)
		realm_pad_markers.clear()
		for rp_item in data.get("realm_pads", data.get("realm_weight_pads", [])):
			if rp_item is Dictionary:
				realm_pad_markers.append(rp_item as Dictionary)
		queue_redraw()

	func _get_extent() -> float:
		for rm in realm_markers:
			if bool(rm.get("unlocked", false)):
				return 236.0
		return 102.0

	func _to_map(world_xz: Vector2) -> Vector2:
		var center: Vector2 = size * 0.5
		var map_r: float = maxf(24.0, minf(size.x, size.y) * 0.46)
		var scale_f: float = map_r / _get_extent()
		return center + world_xz * scale_f

	func _draw_cardinal_str(pos: Vector2, txt: String, fsz: int, col: Color) -> void:
		var font: Font = ThemeDB.fallback_font
		if font == null:
			return
		var tsz: Vector2 = font.get_string_size(txt, HORIZONTAL_ALIGNMENT_LEFT, -1, fsz)
		draw_string(font, Vector2(pos.x - tsz.x * 0.5, pos.y + tsz.y * 0.34), txt, HORIZONTAL_ALIGNMENT_LEFT, -1, fsz, col)

	func _draw() -> void:
		var center: Vector2 = size * 0.5
		var map_r: float = maxf(24.0, minf(size.x, size.y) * 0.46)
		var extent: float = _get_extent()
		var scale_f: float = map_r / extent

		# Deep & mid-ocean backdrop
		draw_circle(center, map_r, Color("#0C2344"))
		draw_circle(center, map_r * 0.84, Color(0.06, 0.21, 0.39, 0.65))
		draw_arc(center, map_r, 0.0, TAU, 64, Color(0.58, 0.84, 0.99, 0.48), 1.6, true)

		# Unlocked Bridges & Satellite Realms (with coastal turquoise depth halo rings)
		for rm in realm_markers:
			if not bool(rm.get("unlocked", false)):
				continue
			var ang: float = float(rm.get("angle_rad", 0.0))
			var dir2 := Vector2(sin(ang), cos(ang))
			var b0: Vector2 = _to_map(dir2 * float(rm.get("bridge_start_r", 85.0)))
			var b1: Vector2 = _to_map(dir2 * float(rm.get("bridge_end_r", 134.0)))
			var rcol: Color = rm.get("color", Color("#FACC15")) as Color
			draw_line(b0, b1, Color.WHITE, 4.5, true)
			draw_line(b0, b1, rcol, 2.5, true)
			var rp: Vector2 = _to_map(rm.get("pos", Vector2.ZERO) as Vector2)
			var sr: float = float(rm.get("radius", 48.0)) * scale_f
			draw_circle(rp, sr + 5.2, Color(0.05, 0.71, 0.78, 0.24))
			draw_circle(rp, sr + 3.0, Color(0.18, 0.85, 0.86, 0.44))
			draw_circle(rp, sr + 1.5, Color("#FDE68A"))
			draw_circle(rp, sr, rm.get("ground_color", Color("#66BB6A")) as Color)

		# Hub Coastal Turquoise Depth Halo Rings + Golden beach ring & lush grass
		draw_circle(center, 108.0 * scale_f, Color(0.05, 0.71, 0.78, 0.24))
		draw_circle(center, 101.0 * scale_f, Color(0.18, 0.85, 0.86, 0.44))
		draw_arc(center, 95.8 * scale_f, 0.0, TAU, 48, Color(0.84, 0.98, 1.0, 0.52), 1.2, true)
		draw_circle(center, 94.0 * scale_f, Color("#FDE68A"))
		draw_circle(center, 86.0 * scale_f, Color("#4ADE80"))
		# Sparkle Brook stream
		var brook_pts := PackedVector2Array([
			_to_map(Vector2(-34.0, -76.0)), _to_map(Vector2(-22.0, -49.0)),
			_to_map(Vector2(0.0, -25.0)), _to_map(Vector2(26.0, 0.0)),
			_to_map(Vector2(49.0, 23.0)), _to_map(Vector2(90.0, 28.0)),
		])
		draw_polyline(brook_pts, Color("#0EA5E9"), 2.4 if extent > 120.0 else 3.2, true)
		# Crosspaths
		var road_col := Color("#E2E8F0")
		draw_line(_to_map(Vector2(0.0, -75.0)), _to_map(Vector2(0.0, 68.0)), road_col, 2.5 if extent > 120.0 else 4.0, true)
		draw_line(_to_map(Vector2(-64.0, 0.0)), _to_map(Vector2(64.0, 0.0)), road_col, 2.5 if extent > 120.0 else 4.0, true)
		# Ring road
		draw_arc(center, 54.0 * scale_f, 0.0, TAU, 48, road_col, 3.0 if extent > 120.0 else 5.5, true)

		# Fountain & Morph Pad
		var fp: Vector2 = _to_map(fountain_pos)
		draw_circle(fp, 4.2, Color("#0284C7"))
		draw_circle(fp, 2.4, Color("#FACC15"))
		var mp: Vector2 = _to_map(morph_pos)
		draw_circle(mp, 4.2, Color("#A855F7"))
		draw_circle(mp, 2.2, Color("#FDE047"))

		# Shrines (unlocked)
		for sm in shrine_markers:
			if not bool(sm.get("unlocked", false)):
				continue
			var sp: Vector2 = _to_map(sm.get("pos", Vector2.ZERO) as Vector2)
			var sdone: bool = bool(sm.get("done", false))
			draw_circle(sp, 3.8, Color("#0F172A"))
			draw_circle(sp, 2.6, Color("#10B981") if sdone else Color("#FACC15"))

		# Weight Pads (Hub + Unlocked Realms)
		for pm in pad_markers:
			var wp: Vector2 = _to_map(pm.get("pos", Vector2.ZERO) as Vector2)
			var done: bool = bool(pm.get("done", false))
			var pcol: Color = Color("#10B981") if done else (pm.get("color", Color("#06B6D4")) as Color)
			var ro: float = 4.6
			var ri: float = 3.0
			draw_colored_polygon(PackedVector2Array([
				wp + Vector2(0.0, -ro), wp + Vector2(ro, 0.0),
				wp + Vector2(0.0, ro), wp + Vector2(-ro, 0.0),
			]), Color("#0F172A"))
			draw_colored_polygon(PackedVector2Array([
				wp + Vector2(0.0, -ri), wp + Vector2(ri, 0.0),
				wp + Vector2(0.0, ri), wp + Vector2(-ri, 0.0),
			]), pcol)

		for rpm in realm_pad_markers:
			if not bool(rpm.get("unlocked", false)):
				continue
			var rwp: Vector2 = _to_map(rpm.get("pos", Vector2.ZERO) as Vector2)
			var rpdone: bool = bool(rpm.get("done", false))
			var rpcol: Color = Color("#00E5FF") if rpdone else (rpm.get("color", Color("#FFCA28")) as Color)
			var ro2: float = 4.2
			var ri2: float = 2.8
			draw_colored_polygon(PackedVector2Array([
				rwp + Vector2(0.0, -ro2), rwp + Vector2(ro2, 0.0),
				rwp + Vector2(0.0, ro2), rwp + Vector2(-ro2, 0.0),
			]), Color("#0F172A"))
			draw_colored_polygon(PackedVector2Array([
				rwp + Vector2(0.0, -ri2), rwp + Vector2(ri2, 0.0),
				rwp + Vector2(0.0, ri2), rwp + Vector2(-ri2, 0.0),
			]), rpcol)

		# Chests (Hub + Unlocked Realms)
		for cm in chest_markers:
			var cp: Vector2 = _to_map(cm.get("pos", Vector2.ZERO) as Vector2)
			var done: bool = bool(cm.get("done", false))
			var col: Color = Color("#10B981") if done else Color("#F59E0B")
			draw_rect(Rect2(cp - Vector2(3.0, 3.0), Vector2(6.0, 6.0)), Color("#0F172A"))
			draw_rect(Rect2(cp - Vector2(2.0, 2.0), Vector2(4.0, 4.0)), col)

		for rcm in realm_chest_markers:
			if not bool(rcm.get("unlocked", false)):
				continue
			var rcp: Vector2 = _to_map(rcm.get("pos", Vector2.ZERO) as Vector2)
			var rcdone: bool = bool(rcm.get("done", false))
			var rccol: Color = Color("#94A3B8") if rcdone else Color("#FFB300")
			draw_rect(Rect2(rcp - Vector2(3.0, 3.0), Vector2(6.0, 6.0)), Color("#0F172A"))
			draw_rect(Rect2(rcp - Vector2(2.0, 2.0), Vector2(4.0, 4.0)), rccol)

		# NPCs & Unlocked Realm Hosts
		for nm in npc_markers:
			var np: Vector2 = _to_map(nm.get("pos", Vector2.ZERO) as Vector2)
			var done: bool = bool(nm.get("done", false))
			var col: Color = nm.get("color", Color("#FFFFFF")) as Color
			draw_circle(np, 4.8, Color("#10B981") if done else Color("#FACC15"))
			draw_circle(np, 3.3, col)

		for rhm in realm_host_markers:
			if not bool(rhm.get("unlocked", false)):
				continue
			var rhp: Vector2 = _to_map(rhm.get("pos", Vector2.ZERO) as Vector2)
			var rhdone: bool = bool(rhm.get("done", false))
			var rhcol: Color = rhm.get("color", Color("#FACC15")) as Color
			draw_circle(rhp, 4.5, Color("#10B981") if rhdone else Color("#FFCA28"))
			draw_circle(rhp, 3.0, rhcol)

		# Parked Kart icon
		var kp: Vector2 = _to_map(kart_pos)
		draw_rect(Rect2(kp - Vector2(4.5, 3.0), Vector2(9.0, 6.0)), Color("#0F172A"))
		draw_rect(Rect2(kp - Vector2(3.3, 2.0), Vector2(6.6, 4.0)), Color("#38BDF8"))

		# P2 Co-Op Dot
		if has_p2:
			var p2p: Vector2 = _to_map(p2_pos)
			draw_circle(p2p, 5.5, Color("#0F172A"))
			draw_circle(p2p, 3.6, p2_color)

		# Rotated Player Pointer
		var pp: Vector2 = _to_map(player_pos)
		var dir2 := Vector2(sin(heading_rad), cos(heading_rad)).normalized()
		var perp := Vector2(-dir2.y, dir2.x)
		var tri_out := PackedVector2Array([
			pp + dir2 * 8.5,
			pp - dir2 * 5.5 + perp * 6.0,
			pp - dir2 * 5.5 - perp * 6.0,
		])
		var tri_in := PackedVector2Array([
			pp + dir2 * 6.5,
			pp - dir2 * 4.0 + perp * 4.0,
			pp - dir2 * 4.0 - perp * 4.0,
		])
		draw_colored_polygon(tri_out, Color("#0F172A"))
		draw_colored_polygon(tri_in, player_color)

		# Crisp N/E/S/W Compass Ticks & Cardinal Markers on Minimap Perimeter
		for ti in range(8):
			var ta: float = (TAU * float(ti)) / 8.0 - PI * 0.5
			var tdir := Vector2(cos(ta), sin(ta))
			var is_cardinal: bool = (ti % 2 == 0)
			var tick_len: float = 5.5 if is_cardinal else 3.0
			var tick_col: Color = Color("#FACC15") if ti == 0 else (Color("#BAE6FD") if is_cardinal else Color(0.58, 0.84, 0.99, 0.48))
			draw_line(center + tdir * (map_r - tick_len), center + tdir * map_r, tick_col, 1.8 if is_cardinal else 1.1, true)
		var lbl_r: float = map_r - 10.5
		_draw_cardinal_str(center + Vector2(0.0, -lbl_r), "N", 9, Color("#FACC15"))
		_draw_cardinal_str(center + Vector2(lbl_r, 0.0), "E", 8, Color("#BAE6FD"))
		_draw_cardinal_str(center + Vector2(0.0, lbl_r), "S", 8, Color("#BAE6FD"))
		_draw_cardinal_str(center + Vector2(-lbl_r, 0.0), "W", 8, Color("#BAE6FD"))


class ExploreWorldMapCanvas:
	extends Control
	signal point_selected(target_id: String)
	signal point_activated(target_id: String)

	const WORLD_ORBIT_R: float = 178.0
	const WORLD_MAX_R: float = 238.0

	var player_pos: Vector2 = Vector2.ZERO
	var heading_rad: float = PI
	var kart_pos: Vector2 = Vector2(0.0, 56.0)
	var p2_pos: Vector2 = Vector2.ZERO
	var has_p2: bool = false
	var p2_color: Color = Color("#29B6F6")
	var player_color: Color = Color("#43A047")
	var realm_markers: Array[Dictionary] = []
	var teleport_points: Array = []
	var selected_id: String = ""
	var _hit_targets: Array[Dictionary] = []

	func _ready() -> void:
		mouse_filter = Control.MOUSE_FILTER_STOP
		mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND

	func update_world_map(data: Dictionary) -> void:
		player_pos = data.get("player_pos", Vector2.ZERO) as Vector2
		heading_rad = float(data.get("heading_rad", PI))
		kart_pos = data.get("kart_pos", Vector2(0.0, 56.0)) as Vector2
		p2_pos = data.get("p2_pos", Vector2.ZERO) as Vector2
		has_p2 = bool(data.get("has_p2", false))
		p2_color = data.get("p2_color", Color("#29B6F6")) as Color
		player_color = data.get("player_color", Color("#43A047")) as Color
		selected_id = str(data.get("selected_id", ""))
		realm_markers.clear()
		for r_item in data.get("realms", []):
			if r_item is Dictionary:
				realm_markers.append(r_item as Dictionary)
		teleport_points = (data.get("teleport_points", []) as Array).duplicate()
		queue_redraw()

	func _get_scale_f() -> float:
		var side: float = maxf(80.0, minf(size.x, size.y))
		return (side - 44.0) / (WORLD_MAX_R * 2.0)

	func _to_canvas(world_xz: Vector2) -> Vector2:
		return size * 0.5 + world_xz * _get_scale_f()

	func _draw_centered_str(pos: Vector2, txt: String, fsz: int, col: Color) -> void:
		var font: Font = ThemeDB.fallback_font
		if font == null:
			return
		var tsz: Vector2 = font.get_string_size(txt, HORIZONTAL_ALIGNMENT_LEFT, -1, fsz)
		draw_string(font, Vector2(pos.x - tsz.x * 0.5, pos.y + tsz.y * 0.34), txt, HORIZONTAL_ALIGNMENT_LEFT, -1, fsz, col)

	func _gui_input(event: InputEvent) -> void:
		if event is InputEventMouseButton:
			var mb := event as InputEventMouseButton
			if mb.pressed and mb.button_index == MOUSE_BUTTON_LEFT:
				var best_id: String = ""
				var best_d: float = INF
				for ht_v in _hit_targets:
					var ht: Dictionary = ht_v
					var hp: Vector2 = ht["pos"] as Vector2
					var hr: float = float(ht["r"])
					var d: float = mb.position.distance_to(hp)
					if d <= hr + 8.0 and d < best_d:
						best_d = d
						best_id = str(ht["id"])
				if not best_id.is_empty():
					if mb.double_click:
						point_activated.emit(best_id)
					else:
						point_selected.emit(best_id)
				accept_event()

	func _draw() -> void:
		_hit_targets.clear()
		var center: Vector2 = size * 0.5
		var scale_f: float = _get_scale_f()

		draw_rect(Rect2(Vector2.ZERO, size), Color("#0C2344"))
		var orbit_px: float = WORLD_ORBIT_R * scale_f
		draw_circle(center, orbit_px + 34.0, Color(0.05, 0.20, 0.38, 0.42))
		draw_arc(center, orbit_px, 0.0, TAU, 72, Color(0.56, 0.87, 0.99, 0.26), 1.6, true)

		# Crisp N/E/S/W Compass Ticks along Orbit Ring & Canvas Border
		for ti in range(16):
			var ta: float = (TAU * float(ti)) / 16.0 - PI * 0.5
			var tdir := Vector2(cos(ta), sin(ta))
			var is_card: bool = (ti % 4 == 0)
			var is_inter: bool = (ti % 2 == 0)
			var t_len: float = 8.0 if is_card else (5.0 if is_inter else 3.0)
			var t_col: Color = Color("#FACC15") if ti == 0 else (Color("#BAE6FD") if is_card else Color(0.58, 0.84, 0.99, 0.36))
			draw_line(center + tdir * (orbit_px - t_len * 0.5), center + tdir * (orbit_px + t_len * 0.5), t_col, 2.0 if is_card else 1.2, true)
		# Border cardinal ticks + gold North accent
		draw_line(Vector2(center.x, 2.0), Vector2(center.x, 7.0), Color("#FACC15"), 2.0, true)
		draw_line(Vector2(center.x, size.y - 7.0), Vector2(center.x, size.y - 2.0), Color("#93C5FD"), 1.6, true)
		draw_line(Vector2(2.0, center.y), Vector2(7.0, center.y), Color("#93C5FD"), 1.6, true)
		draw_line(Vector2(size.x - 7.0, center.y), Vector2(size.x - 2.0, center.y), Color("#93C5FD"), 1.6, true)
		_draw_centered_str(Vector2(center.x, 14.0), "N", 12, Color("#FACC15"))
		_draw_centered_str(Vector2(center.x, size.y - 20.0), "S", 11, Color("#93C5FD"))
		_draw_centered_str(Vector2(15.0, center.y), "W", 11, Color("#93C5FD"))
		_draw_centered_str(Vector2(size.x - 15.0, center.y), "E", 11, Color("#93C5FD"))

		# Bridges
		for rm in realm_markers:
			var ang: float = float(rm.get("angle_rad", 0.0))
			var dir2 := Vector2(sin(ang), cos(ang))
			var b0: Vector2 = _to_canvas(dir2 * float(rm.get("bridge_start_r", 85.0)))
			var b1: Vector2 = _to_canvas(dir2 * float(rm.get("bridge_end_r", 134.0)))
			if bool(rm.get("unlocked", false)):
				var acol: Color = rm.get("color", Color("#FACC15")) as Color
				draw_line(b0, b1, Color.WHITE, 9.0, true)
				draw_line(b0, b1, acol, 5.5, true)
			else:
				draw_dashed_line(b0, b1, Color(0.58, 0.64, 0.72, 0.45), 3.0, 6.0)

		# Hub Island (with Coastal Turquoise Depth Halo Rings)
		var hub_r: float = 96.0 * scale_f
		draw_circle(center, hub_r + 12.0, Color(0.05, 0.71, 0.78, 0.24))
		draw_circle(center, hub_r + 7.5, Color(0.18, 0.85, 0.86, 0.44))
		draw_arc(center, hub_r + 5.2, 0.0, TAU, 48, Color(0.84, 0.98, 1.0, 0.54), 1.4, true)
		draw_circle(center, hub_r + 4.0, Color("#FDE68A"))
		draw_circle(center, hub_r, Color("#4ADE80"))
		draw_arc(center, hub_r, 0.0, TAU, 48, Color.WHITE, 2.0, true)
		draw_arc(center, 54.0 * scale_f, 0.0, TAU, 48, Color(0.95, 0.97, 0.99, 0.7), 4.5, true)

		# Satellite Islands (with Coastal Turquoise Depth Halo Rings on unlocked realms)
		for rm in realm_markers:
			var rid: String = str(rm.get("id", ""))
			var unl: bool = bool(rm.get("unlocked", false))
			var rp: Vector2 = _to_canvas(rm.get("pos", Vector2.ZERO) as Vector2)
			var sr: float = float(rm.get("radius", 48.0)) * scale_f
			var is_sel: bool = (rid == selected_id)
			if unl:
				draw_circle(rp, sr + 8.5, Color(0.05, 0.71, 0.78, 0.24))
				draw_circle(rp, sr + 5.2, Color(0.18, 0.85, 0.86, 0.44))
				draw_arc(rp, sr + 3.6, 0.0, TAU, 36, Color(0.84, 0.98, 1.0, 0.48), 1.1, true)
				draw_circle(rp, sr + 3.0, Color("#F59E0B") if is_sel else Color("#FDE68A"))
				draw_circle(rp, sr, rm.get("ground_color", Color("#66BB6A")) as Color)
				draw_arc(rp, sr, 0.0, TAU, 36, Color("#F59E0B") if is_sel else Color.WHITE, 3.0 if is_sel else 2.0, true)
			else:
				draw_circle(rp, sr, Color(0.12, 0.23, 0.37, 0.78))
				draw_arc(rp, sr, 0.0, TAU, 32, Color("#F59E0B") if is_sel else Color(0.58, 0.64, 0.72, 0.65), 3.0 if is_sel else 1.8, true)
			var acol: Color = rm.get("color", Color("#38BDF8")) as Color
			draw_circle(rp, 13.0, Color("#334155") if not unl else acol)
			draw_arc(rp, 13.0, 0.0, TAU, 24, Color.WHITE, 1.8, true)
			var num_txt: String = str(int(rm.get("num", 1))) if unl else ("#%d" % int(rm.get("num", 1)))
			_draw_centered_str(rp, num_txt, 11, Color("#CBD5E1") if not unl else Color.WHITE)
			_draw_centered_str(rp + Vector2(0.0, sr + 10.0), str(rm.get("name", "")), 9, Color.WHITE if unl else Color("#94A3B8"))
			_hit_targets.append({"id": rid, "pos": rp, "r": maxf(20.0, sr * 0.8)})

		# Teleport Points (Hub, NPCs, Unlocked Shrines, Realm Hosts, Realm Chests, Realm Pads)
		for pt_v in teleport_points:
			var pt: Dictionary = pt_v as Dictionary
			var kind: String = str(pt.get("kind", ""))
			if kind == "realm":
				continue
			if kind in ["shrine", "realm-host", "realm-chest", "pad"] and not bool(pt.get("unlocked", false)):
				continue
			var pt_id: String = str(pt.get("id", ""))
			var p2: Vector2 = _to_canvas(pt.get("canvas_pos", Vector2.ZERO) as Vector2)
			var is_sel: bool = (pt_id == selected_id)
			var pr: float = 7.5 if kind == "shrine" else (9.5 if kind in ["npc", "realm-host"] else 8.0)
			if is_sel:
				draw_circle(p2, pr + 4.0, Color("#F59E0B"))
			if kind == "shrine":
				var sdone: bool = bool(pt.get("done", false))
				draw_circle(p2, pr, Color("#10B981") if sdone else Color("#FACC15"))
				draw_arc(p2, pr, 0.0, TAU, 20, Color("#0F172A"), 1.5, true)
				_draw_centered_str(p2, "✓" if sdone else "★", 9, Color("#FFFFFF") if sdone else Color("#0F172A"))
			elif kind == "npc" or kind == "realm-host":
				var ncol: Color = pt.get("color", Color("#FACC15")) as Color
				draw_circle(p2, pr, ncol)
				draw_arc(p2, pr, 0.0, TAU, 20, Color("#10B981") if bool(pt.get("done", false)) else Color.WHITE, 2.2, true)
				_draw_centered_str(p2, str(int(pt.get("num", 1))), 10, Color("#0F172A") if ncol.get_luminance() > 0.65 else Color.WHITE)
			elif kind == "realm-chest":
				var cdone: bool = bool(pt.get("done", false))
				draw_rect(Rect2(p2 - Vector2(6.5, 5.5), Vector2(13.0, 11.0)), Color("#FFFFFF"))
				draw_rect(Rect2(p2 - Vector2(5.0, 4.0), Vector2(10.0, 8.0)), Color("#94A3B8") if cdone else Color("#FFB300"))
			elif kind == "pad":
				var pdone: bool = bool(pt.get("done", false))
				var pcol: Color = Color("#00E5FF") if pdone else Color("#FFCA28")
				draw_colored_polygon(PackedVector2Array([
					p2 + Vector2(0.0, -7.5), p2 + Vector2(7.5, 0.0),
					p2 + Vector2(0.0, 7.5), p2 + Vector2(-7.5, 0.0),
				]), Color("#FFFFFF"))
				draw_colored_polygon(PackedVector2Array([
					p2 + Vector2(0.0, -5.8), p2 + Vector2(5.8, 0.0),
					p2 + Vector2(0.0, 5.8), p2 + Vector2(-5.8, 0.0),
				]), pcol)
			else:
				draw_circle(p2, pr, Color("#29B6F6"))
				draw_arc(p2, pr, 0.0, TAU, 20, Color.WHITE, 1.8, true)
			_hit_targets.append({"id": pt_id, "pos": p2, "r": pr + 5.0})

		# Parked Kart & P2
		var kp: Vector2 = _to_canvas(kart_pos)
		draw_rect(Rect2(kp - Vector2(6.0, 4.0), Vector2(12.0, 8.0)), Color("#0F172A"))
		draw_rect(Rect2(kp - Vector2(4.5, 2.6), Vector2(9.0, 5.2)), Color("#38BDF8"))
		if has_p2:
			var p2p: Vector2 = _to_canvas(p2_pos)
			draw_circle(p2p, 6.5, Color("#0F172A"))
			draw_circle(p2p, 4.5, p2_color)

		# Live Player Arrow & "YOU" Label
		var pp: Vector2 = _to_canvas(player_pos)
		draw_circle(pp, 13.5, Color(0.98, 0.80, 0.15, 0.36))
		var dir2 := Vector2(sin(heading_rad), cos(heading_rad)).normalized()
		var perp := Vector2(-dir2.y, dir2.x)
		draw_colored_polygon(PackedVector2Array([
			pp + dir2 * 10.5, pp - dir2 * 7.0 + perp * 7.5, pp - dir2 * 7.0 - perp * 7.5,
		]), Color.WHITE)
		draw_colored_polygon(PackedVector2Array([
			pp + dir2 * 8.5, pp - dir2 * 5.2 + perp * 5.2, pp - dir2 * 5.2 - perp * 5.2,
		]), player_color)
		draw_rect(Rect2(pp + Vector2(-15.0, -24.0), Vector2(30.0, 12.0)), Color("#0F172A"))
		_draw_centered_str(pp + Vector2(0.0, -18.0), "YOU", 9, Color("#FACC15"))



var selected_mode: String = "rally-math"
var selected_racer: int = 4

# Fonts
var _font_display: Font
var _font_display_med: Font
var _font_body_bold: Font
var _font_body: Font
var _ui_theme: Theme

# Screens / Overlays
var _root: Control
var _title_screen: Control
var _garage_screen: Control
var _race_hud: Control
var _settings_drawer: Control
var _stickers_modal: Control
var _pitstop_modal: Control
var _podium_screen: Control
var _pause_modal: Control
var _photo_bar: Control
var _explore_hud: Control

# Minimizable windows & Clean-View HUD state
var _settings_dim: Button
var _settings_card: PanelContainer
var _settings_min_btn: Button
var _settings_body_nodes: Array[Control] = []
var _settings_minimized: bool = false

var _pause_dim: ColorRect
var _pause_card: PanelContainer
var _pause_title_lbl: Label
var _pause_resume_btn: Button
var _pause_settings_btn: Button
var _pause_quit_btn: Button
var _pause_min_btn: Button
var _pause_close_btn: Button
var _pause_body_nodes: Array[Control] = []
var _pause_minimized: bool = false

# Native focus targets for screens & modals
var _title_play_btn: Button
var _title_racer_btn: Button
var _title_stickers_btn: Button
var _title_gear_btn: Button
var _garage_back_btn: Button
var _garage_cb_btn: Button
var _garage_cw_btn: Button
var _garage_race_btn: Button
var _settings_close_btn: Button
var _podium_title_btn: Button
var _podium_again_btn: Button

var _exp_tl_vb: VBoxContainer
var _exp_toast_center: CenterContainer
var _exp_hud_toggle_btn: Button
var _exp_tr_hide_nodes: Array[Control] = []
var _exp_bot_hide_nodes: Array[Control] = []
var _exp_hud_minimized: bool = false

var _exp_puz_min_btn: Button
var _exp_puz_mid_hb: HBoxContainer
var _exp_puz_ch_hb: HBoxContainer
var _exp_puz_pad: MarginContainer
var _exp_puz_visual_panel: PanelContainer
var _exp_puz_minimized: bool = false

var _exp_morph_card: PanelContainer
var _exp_morph_pad: MarginContainer
var _exp_morph_min_btn: Button
var _exp_morph_sub_lbl: Label
var _exp_morph_grid: GridContainer
var _exp_morph_minimized: bool = false

# Countdown tile
var _countdown_card: PanelContainer
var _countdown_lbl: Label

# Title screen dynamic refs
var _title_stickers_lbl: Label
var _title_course_sub_lbl: Label
var _title_split_btn: Button
var _title_atmo_btn: Button
var _title_racer_badge_panel: PanelContainer
var _title_racer_badge_lbl: Label
var _title_racer_text_lbl: Label
var _mode_cards: Dictionary = {} # id -> {panel, check_badge, accent}
var _course_pills: Dictionary = {} # id -> Button
var _title_edu_pills: Dictionary = {} # edu_level -> Button

# Explore HUD & Modals refs
var _exp_badge_panel: PanelContainer
var _exp_badge_lbl: Label
var _exp_name_lbl: Label
var _exp_mode_lbl: Label
var _exp_rank_lbl: Label
var _exp_xp_bar: ProgressBar
var _exp_xp_lbl: Label
var _exp_stars_lbl: Label
var _exp_quests_lbl: Label
var _exp_chests_lbl: Label
var _exp_blobs_lbl: Label
var _exp_pads_lbl: Label
var _exp_biome_lbl: Label
var _exp_dist_lbl: Label
var _exp_hud_edu_btns: Dictionary = {}
var _explore_minimap: ExploreMinimapWidget
var _exp_bot_action_bar: VBoxContainer
var _exp_prompt_btn: Button
var _exp_hop_btn: Button
var _exp_summon_btn: Button
var _exp_split_btn: Button
var _exp_reshape_btn: Button
var _exp_p2_pill: PanelContainer
var _exp_p2_lbl: Label
var _exp_team_combine_btn: Button
var _exp_pad_feedback_panel: PanelContainer
var _exp_pad_feedback_lbl: Label
var _exp_controls_hint_lbl: Label
var _exp_toast_panel: PanelContainer
var _exp_toast_title_lbl: Label
var _exp_toast_sub_lbl: Label
var _exp_toast_timer: float = 0.0
var _exp_realm_banner_center: CenterContainer
var _exp_realm_banner_panel: PanelContainer
var _exp_realm_banner_eyebrow: Label
var _exp_realm_banner_title: Label
var _exp_realm_banner_timer: float = 0.0
var _exp_realm_banner_dur: float = 2.4
var _exp_chests_total: int = 14
var _exp_pads_total: int = 12

var _explore_puzzle_modal: Control
var _exp_puz_card: PanelContainer
var _exp_puz_badge_panel: PanelContainer
var _exp_puz_badge_lbl: Label
var _exp_puz_title_lbl: Label
var _exp_puz_skill_lbl: Label
var _exp_puz_greeting_lbl: Label
var _exp_puz_prompt_lbl: Label
var _exp_puz_visual_box: HBoxContainer
var _exp_puz_manip_bar: HBoxContainer
var _exp_puz_speak_btn: Button
var _exp_puz_count_btn: Button
var _exp_puz_choice_btns: Array[Button] = []
var _exp_puz_feedback_panel: PanelContainer
var _exp_puz_feedback_lbl: Label
var _exp_puz_replay_btn: Button
var _exp_puz_continue_btn: Button
var _exp_modal_edu_btns: Dictionary = {}
var _exp_puz_focus_idx: int = 0
var _exp_puz_solved: bool = false
var _exp_puz_last_id: String = ""
var _exp_puz_missed_vals: Dictionary = {}
var _exp_puz_visual_items: Array[Control] = []
var _exp_puz_tap_count: int = 0
var _exp_puz_baskets: Array[int] = []
var _exp_puz_current_data: Dictionary = {}

var _explore_morph_modal: Control
var _exp_morph_btns: Dictionary = {}
var _exp_morph_focus_id: int = 4

var _explore_world_map_modal: Control
var _exp_wm_sub_lbl: Label
var _exp_wm_canvas: ExploreWorldMapCanvas
var _exp_wm_detail_title: Label
var _exp_wm_detail_sub: Label
var _exp_wm_go_btn: Button
var _exp_wm_list_vb: VBoxContainer
var _exp_wm_selected_id: String = ""
var _exp_wm_last_sig: String = ""
var _exp_wm_item_btns: Dictionary = {}

# Stickers modal ref
var _stickers_grid: GridContainer
var _stickers_count_lbl: Label

# Settings drawer segmented refreshers & 6-tab state
var _settings_refreshers: Array[Callable] = []
var _settings_scroll: ScrollContainer
var _settings_active_tab: String = "race"
var _settings_tab_btns: Dictionary = {}
var _settings_tab_panels: Dictionary = {}
var _settings_sound_status_lbl: Label
var _settings_sound_pill: PanelContainer
var _settings_voice_count: int = 0
var _prog_summary_lbl: Label
var _prog_rec_btn: Button
var _prog_reset_btn: Button
var _prog_skill_rows: Dictionary = {}

# Garage screen refs
var _garage_drag_pad: Control
var _garage_page: int = 0 # 0 = 1..10, 1 = 11..20
var _garage_tab_1_10: Button
var _garage_tab_11_20: Button
var _garage_dock_row: HBoxContainer
var _garage_racer_btns: Dictionary = {}
var _garage_badge_panel: PanelContainer
var _garage_badge_lbl: Label
var _garage_card_title: Label
var _garage_card_wheels_lbl: Label
var _garage_card_quote: Label
var _garage_ability_pill_panel: PanelContainer
var _garage_ability_pill_lbl: Label
var _garage_card_power_desc: Label
var _garage_array_btn: Button
var _garage_tour_panel: PanelContainer
var _garage_tour_lbl: Label

# Race HUD refs
var _hud_p1_tile: PanelContainer
var _hud_p1_tile_lbl: Label
var _hud_p1_name: Label
var _hud_p1_wheels: Label
var _hud_p2_pill: PanelContainer
var _hud_p2_lbl: Label
var _hud_stars_lbl: Label
var _hud_place_lbl: Label
var _hud_progress_bar: ProgressBar
var _hud_commentary_panel: PanelContainer
var _hud_commentary_lbl: Label
var _hud_speed_lbl: Label
var _hud_power_btn: Button
var _hud_power_bar: ProgressBar
var _hud_drift_pill: PanelContainer
var _hud_drift_lbl: Label
var _minimap: MinimapWidget
var _speed_lines: SpeedLinesOverlay

# Animated colored-tile Math Drama Banner (pre-pooled nodes — zero per-event allocations!)
var _drama_banner: PanelContainer
var _drama_banner_sb: StyleBoxFlat
var _drama_tiles_hb: HBoxContainer
var _drama_sub_lbl: Label
var _drama_pool_pill: PanelContainer
var _drama_pool_pill_lbl: Label
var _drama_pool_pill_sb: StyleBoxFlat
var _drama_pool_left: PanelContainer
var _drama_pool_left_lbl: Label
var _drama_pool_left_sb: StyleBoxFlat
var _drama_pool_op: Label
var _drama_pool_right: PanelContainer
var _drama_pool_right_lbl: Label
var _drama_pool_right_sb: StyleBoxFlat
var _drama_pool_eq: Label
var _drama_pool_res: PanelContainer
var _drama_pool_res_lbl: Label
var _drama_pool_res_sb: StyleBoxFlat
var _drama_pool_q: PanelContainer
var _drama_timer: float = 0.0
var _drama_pop_t: float = 0.0

# Pit-stop / Podium / Photo refs
var _pit_prompt_lbl: Label
var _pit_eq_lbl: Label
var _pit_choice_btns: Array[Button] = []
var _pit_correct_answer: int = 0

var _podium_place_lbl: Label
var _podium_stats_lbl: Label
var _podium_stickers_lbl: Label
var _photo_toast_lbl: Label

# Optional live FPS & Stutter telemetry overlay (Settings -> FPS & Stutter Counter)
var _perf_panel: PanelContainer
var _perf_lbl: Label

# Game Controller (Google Stadia / Xbox / PlayStation) UI refs
var _title_controller_pill: PanelContainer
var _title_controller_lbl: Label
var _hud_controls_hint_lbl: Label
var _settings_ctrl_pill: PanelContainer
var _settings_ctrl_status_lbl: Label
var _settings_ctrl_live_lbl: Label
var _last_ctrl_status_key: String = ""
var _ctrl_connected: bool = false
var _pit_focus_idx: int = 0

var _dragging_garage: bool = false


func _ready() -> void:
	layer = 10
	process_mode = Node.PROCESS_MODE_ALWAYS
	_init_fonts_and_theme()
	_build_ui()
	var vp: Viewport = get_viewport()
	if vp != null and not vp.size_changed.is_connected(_on_viewport_size_changed):
		vp.size_changed.connect(_on_viewport_size_changed)
	sync_from_settings()
	_refresh_dynamic_input_hints()
	show_screen("title")


func _on_viewport_size_changed() -> void:
	_sync_explore_puzzle_card_rect()
	call_deferred("_sync_explore_puzzle_card_rect")


func _process(dt: float) -> void:
	if _drama_timer > 0.0:
		_drama_timer -= dt
		if _drama_pop_t > 0.0:
			_drama_pop_t = maxf(0.0, _drama_pop_t - dt)
			var u: float = 1.0 - (_drama_pop_t / 0.34)
			var sc: float = 1.0 + sin(u * PI) * 0.14
			if is_instance_valid(_drama_banner):
				_drama_banner.pivot_offset = _drama_banner.size * 0.5
				_drama_banner.scale = Vector2.ONE * sc
		elif is_instance_valid(_drama_banner):
			_drama_banner.scale = Vector2.ONE
		if _drama_timer <= 0.0 and is_instance_valid(_drama_banner):
			_drama_banner.visible = false
	if _exp_toast_timer > 0.0:
		_exp_toast_timer -= dt
		if _exp_toast_timer <= 0.0 and is_instance_valid(_exp_toast_panel):
			_exp_toast_panel.visible = false
	if _exp_realm_banner_timer > 0.0:
		_exp_realm_banner_timer -= dt
		if is_instance_valid(_exp_realm_banner_panel):
			if _exp_realm_banner_timer <= 0.0:
				_exp_realm_banner_panel.visible = false
				_exp_realm_banner_panel.modulate.a = 1.0
				_exp_realm_banner_panel.scale = Vector2.ONE
			else:
				var elapsed: float = _exp_realm_banner_dur - _exp_realm_banner_timer
				var alpha: float = 1.0
				if elapsed < 0.24:
					alpha = clampf(elapsed / 0.24, 0.0, 1.0)
					var pop_sc: float = 1.0 + sin(alpha * PI) * 0.06
					_exp_realm_banner_panel.pivot_offset = _exp_realm_banner_panel.size * 0.5
					_exp_realm_banner_panel.scale = Vector2.ONE * pop_sc
				else:
					_exp_realm_banner_panel.scale = Vector2.ONE
					if _exp_realm_banner_timer < 0.50:
						alpha = clampf(_exp_realm_banner_timer / 0.50, 0.0, 1.0)
				_exp_realm_banner_panel.modulate.a = alpha


func _init_fonts_and_theme() -> void:
	var fredoka_base: Font = null
	var nunito_base: Font = null
	if ResourceLoader.exists("res://fonts/Fredoka-Variable.ttf"):
		fredoka_base = load("res://fonts/Fredoka-Variable.ttf") as Font
	if ResourceLoader.exists("res://fonts/Nunito-Variable.ttf"):
		nunito_base = load("res://fonts/Nunito-Variable.ttf") as Font

	const TAG_WGHT: int = 0x77676874 # OpenType 'wght' axis tag
	if fredoka_base != null:
		var fd := FontVariation.new()
		fd.base_font = fredoka_base
		fd.variation_opentype = {TAG_WGHT: 700}
		_font_display = fd

		var fdm := FontVariation.new()
		fdm.base_font = fredoka_base
		fdm.variation_opentype = {TAG_WGHT: 600}
		_font_display_med = fdm
	else:
		_font_display = ThemeDB.fallback_font
		_font_display_med = ThemeDB.fallback_font

	if nunito_base != null:
		var nb := FontVariation.new()
		nb.base_font = nunito_base
		nb.variation_opentype = {TAG_WGHT: 800}
		_font_body_bold = nb

		var nr := FontVariation.new()
		nr.base_font = nunito_base
		nr.variation_opentype = {TAG_WGHT: 700}
		_font_body = nr
	else:
		_font_body_bold = _font_display
		_font_body = _font_display_med

	_ui_theme = Theme.new()
	_ui_theme.default_font = _font_body_bold
	_ui_theme.default_font_size = 16

	# Crisp sky-blue slider styles for Settings & Photo Mode
	var sl_bg := StyleBoxFlat.new()
	sl_bg.bg_color = Color("#E2E8F0")
	sl_bg.set_corner_radius_all(6)
	sl_bg.content_margin_top = 4
	sl_bg.content_margin_bottom = 4
	_ui_theme.set_stylebox("slider", "HSlider", sl_bg)

	var sl_fill := StyleBoxFlat.new()
	sl_fill.bg_color = Color("#0284C7")
	sl_fill.set_corner_radius_all(6)
	_ui_theme.set_stylebox("grabber_area", "HSlider", sl_fill)
	_ui_theme.set_stylebox("grabber_area_highlight", "HSlider", sl_fill)

	# Crisp progress bar default style
	var pb_bg := StyleBoxFlat.new()
	pb_bg.bg_color = Color("#E2E8F0")
	pb_bg.set_corner_radius_all(8)
	var pb_fill := StyleBoxFlat.new()
	pb_fill.bg_color = Color("#22C55E")
	pb_fill.set_corner_radius_all(8)
	_ui_theme.set_stylebox("background", "ProgressBar", pb_bg)
	_ui_theme.set_stylebox("fill", "ProgressBar", pb_fill)


# ---------------------------------------------------------------------------
# Public Screen & HUD Update API
# ---------------------------------------------------------------------------

func _focus_control_deferred(ctrl: Control) -> void:
	if is_instance_valid(ctrl) and ctrl.is_visible_in_tree() and ctrl.focus_mode != Control.FOCUS_NONE:
		ctrl.call_deferred("grab_focus")


func _release_ui_focus() -> void:
	var vp: Viewport = get_viewport()
	if vp != null:
		vp.gui_release_focus()


func show_screen(screen_name: String) -> void:
	set_explore_puzzle_minimized(false)
	set_explore_morph_minimized(false)
	set_pause_minimized(false)
	set_settings_minimized(false)
	set_explore_hud_minimized(false)
	_title_screen.visible = (screen_name == "title")
	_garage_screen.visible = (screen_name == "garage")
	_race_hud.visible = (screen_name in ["countdown", "playing", "paused", "pitstop", "photo"])
	if is_instance_valid(_explore_hud):
		_explore_hud.visible = (screen_name == "explore")
	_podium_screen.visible = (screen_name == "podium")
	_pitstop_modal.visible = (screen_name == "pitstop")
	_photo_bar.visible = (screen_name == "photo")
	_pause_modal.visible = (screen_name == "paused")
	_stickers_modal.visible = false
	if is_instance_valid(_explore_puzzle_modal):
		_explore_puzzle_modal.visible = false
	if is_instance_valid(_explore_morph_modal):
		_explore_morph_modal.visible = false
	if is_instance_valid(_explore_world_map_modal):
		_explore_world_map_modal.visible = false
	if screen_name != "explore" and is_instance_valid(_exp_realm_banner_panel):
		_exp_realm_banner_panel.visible = false
		_exp_realm_banner_timer = 0.0
	if screen_name != "countdown":
		_countdown_card.visible = false
	if not (screen_name in ["playing", "explore", "countdown", "pitstop", "paused"]) and is_instance_valid(_drama_banner):
		_drama_banner.visible = false
	if screen_name == "title":
		_settings_drawer.visible = false
		sync_from_settings()
		_focus_control_deferred(_title_play_btn)
	elif screen_name == "garage":
		_focus_control_deferred(_garage_race_btn)
	elif screen_name == "paused":
		_focus_control_deferred(_pause_resume_btn)
	elif screen_name == "pitstop":
		if not _pit_choice_btns.is_empty():
			_focus_control_deferred(_pit_choice_btns[clampi(_pit_focus_idx, 0, _pit_choice_btns.size() - 1)])
	elif screen_name == "podium":
		_focus_control_deferred(_podium_again_btn)
	else:
		_release_ui_focus()


func open_settings_drawer(visible_flag: bool) -> void:
	set_settings_minimized(false)
	if visible_flag:
		for fn in _settings_refreshers:
			fn.call()
	_settings_drawer.visible = visible_flag
	if visible_flag:
		_focus_control_deferred(_settings_close_btn)
	elif is_instance_valid(_pause_modal) and _pause_modal.visible:
		_focus_control_deferred(_pause_resume_btn)
	elif is_instance_valid(_title_screen) and _title_screen.visible:
		_focus_control_deferred(_title_play_btn)
	else:
		_release_ui_focus()


func is_settings_open() -> bool:
	return is_instance_valid(_settings_drawer) and _settings_drawer.visible


func is_stickers_open() -> bool:
	return is_instance_valid(_stickers_modal) and _stickers_modal.visible


func is_pitstop_open() -> bool:
	return is_instance_valid(_pitstop_modal) and _pitstop_modal.visible


func is_explore_puzzle_open() -> bool:
	return is_instance_valid(_explore_puzzle_modal) and _explore_puzzle_modal.visible


func is_explore_morph_open() -> bool:
	return is_instance_valid(_explore_morph_modal) and _explore_morph_modal.visible


func close_stickers_modal() -> void:
	if is_instance_valid(_stickers_modal):
		_stickers_modal.visible = false


func close_settings_and_save() -> void:
	_close_settings_and_save()


func cycle_mode(dir: int) -> void:
	var order: Array[String] = ["count-cruise", "rally-math", "times-share", "rebuild-rally", "explore"]
	var idx: int = maxi(0, order.find(selected_mode))
	var next_idx: int = (idx + dir + order.size()) % order.size()
	selected_mode = order[next_idx]
	sync_from_settings()


func cycle_course(dir: int) -> void:
	var order: Array[String] = ["classic", "grand-prix", "coaster"]
	var gd = get_node_or_null("/root/GameData")
	var cur: String = str(gd.settings.get("course_layout", "grand-prix")) if gd != null else "grand-prix"
	var idx: int = maxi(0, order.find(cur))
	var next_c: String = order[(idx + dir + order.size()) % order.size()]
	if gd != null:
		gd.settings["course_layout"] = next_c
		gd.save_settings()
	sync_from_settings()
	settings_changed.emit()


func get_pitstop_choice_count() -> int:
	var n: int = 0
	for b in _pit_choice_btns:
		if is_instance_valid(b) and b.visible:
			n += 1
	return n


func get_pitstop_choice_value(idx: int) -> int:
	if idx < 0 or idx >= _pit_choice_btns.size():
		return _pit_correct_answer
	var b: Button = _pit_choice_btns[idx]
	if is_instance_valid(b) and b.has_meta("choice_val"):
		return int(b.get_meta("choice_val"))
	return _pit_correct_answer


func set_pitstop_focus(idx: int) -> void:
	var count: int = get_pitstop_choice_count()
	if count <= 0:
		return
	_pit_focus_idx = clampi(idx, 0, count - 1)
	var btn_cols: Array[Color] = [Color("#0284C7"), Color("#7E57C2"), Color("#FB8C00")]
	for i in range(_pit_choice_btns.size()):
		var btn: Button = _pit_choice_btns[i]
		if not is_instance_valid(btn) or not btn.visible:
			continue
		var val: int = int(btn.get_meta("choice_val")) if btn.has_meta("choice_val") else (i + 1)
		var c: Color = _to_color(_get_spec_safe(clampi(val, 1, 20)).get("primary_color", btn_cols[i % 3]))
		if c.get_luminance() > 0.78:
			c = btn_cols[i % 3]
		var focused: bool = (i == _pit_focus_idx)
		var border_col: Color = Color("#FACC15") if focused else Color("#FFFFFF")
		var bw: int = 6 if focused else 3
		btn.add_theme_stylebox_override("normal", _make_toy_tile_style(c.lightened(0.08) if focused else c, border_col, 20, bw, 6))
		if focused and is_pitstop_open():
			_focus_control_deferred(btn)


func _get_action_key_label(action_name: String, fallback: String) -> String:
	if not InputMap.has_action(action_name):
		return fallback
	for ev in InputMap.action_get_events(action_name):
		if ev is InputEventKey:
			var ke: InputEventKey = ev as InputEventKey
			var code: Key = ke.physical_keycode if ke.physical_keycode != KEY_NONE else ke.keycode
			match code:
				KEY_LEFT:
					return "←"
				KEY_RIGHT:
					return "→"
				KEY_UP:
					return "↑"
				KEY_DOWN:
					return "↓"
				KEY_SPACE:
					return "SPACE"
				KEY_SHIFT:
					return "SHIFT"
				KEY_ESCAPE:
					return "ESC"
				KEY_TAB:
					return "TAB"
				_:
					var s: String = OS.get_keycode_string(code)
					if not s.is_empty():
						return s.to_upper()
	return fallback


func _refresh_dynamic_input_hints() -> void:
	var k_left: String = _get_action_key_label("steer_left", "←")
	var k_right: String = _get_action_key_label("steer_right", "→")
	var k_jump: String = _get_action_key_label("jump", "SPACE")
	var k_drift: String = _get_action_key_label("drift", "SHIFT")
	var k_pause: String = _get_action_key_label("pause", "ESC")
	var k_photo: String = _get_action_key_label("photo_mode", "P")
	var k_map: String = _get_action_key_label("map_toggle", "TAB")

	if is_instance_valid(_hud_controls_hint_lbl):
		if _ctrl_connected:
			_hud_controls_hint_lbl.text = "🎮 Stick/D-Pad Steer  •  A Jump  •  B/R2 Drift  •  Y/L1 Power  •  ≡ Pause"
		else:
			_hud_controls_hint_lbl.text = "%s %s Steer  •  %s Jump  •  %s Drift  •  E Power  •  %s Photo  •  %s Pause" % [k_left, k_right, k_jump, k_drift, k_photo, k_pause]

	if is_instance_valid(_exp_controls_hint_lbl):
		if _ctrl_connected:
			_exp_controls_hint_lbl.text = "🎮 Stick Move  •  A Interact/Hop  •  Y Kart  •  X Summon  •  R1 Age Tier"
		else:
			_exp_controls_hint_lbl.text = "WASD Move  •  %s Hop  •  E Talk  •  F Kart  •  X Split  •  V Reshape  •  C Summon  •  %s Map" % [k_jump, k_map]

	# Force power button prompt refresh ([E] vs [Y/L1]) on next race HUD tick
	_last_hud_power_ready = -1


func update_controller_status(info: Dictionary) -> void:
	var conn: bool = bool(info.get("connected", false))
	var cname: String = str(info.get("name", ""))
	var cnt: int = int(info.get("count", 0))
	var steer_pct: int = roundi(float(info.get("steer", 0.0)) * 100.0)
	var last_act: String = str(info.get("last_input", "Ready"))
	var key: String = "%d|%s|%d|%d|%s" % [1 if conn else 0, cname, cnt, steer_pct, last_act]
	if key == _last_ctrl_status_key:
		return
	_last_ctrl_status_key = key
	var conn_changed: bool = (conn != _ctrl_connected)
	_ctrl_connected = conn

	if is_instance_valid(_title_controller_pill) and is_instance_valid(_title_controller_lbl):
		_title_controller_pill.visible = conn
		if conn:
			var multi: String = " (+%d)" % (cnt - 1) if cnt > 1 else ""
			_title_controller_lbl.text = "🎮 %s%s  •  Stick/D-Pad Move  •  A Play  •  Y Garage  •  L1/R1 Track" % [cname, multi]

	if conn_changed:
		_refresh_dynamic_input_hints()

	if is_instance_valid(_settings_ctrl_pill) and is_instance_valid(_settings_ctrl_status_lbl):
		if conn:
			_settings_ctrl_status_lbl.text = "✓ Connected: %s" % cname
			_settings_ctrl_status_lbl.add_theme_color_override("font_color", Color("#FFFFFF"))
			_settings_ctrl_pill.add_theme_stylebox_override("panel", _make_toy_tile_style(Color("#22C55E"), Color("#FFFFFF"), 12, 2, 2))
		else:
			_settings_ctrl_status_lbl.text = "Waiting for controller..."
			_settings_ctrl_status_lbl.add_theme_color_override("font_color", Color("#475569"))
			_settings_ctrl_pill.add_theme_stylebox_override("panel", _make_pill_flat(Color("#E2E8F0"), 12))

	if is_instance_valid(_settings_ctrl_live_lbl):
		if conn:
			var steer_s: String = "Center" if steer_pct == 0 else ("Left %d%%" % absi(steer_pct) if steer_pct < 0 else "Right %d%%" % steer_pct)
			_settings_ctrl_live_lbl.text = "Live Test — Steer: %s  •  Last Input: %s" % [steer_s, last_act]
		else:
			_settings_ctrl_live_lbl.text = "Plug in Stadia via USB-C or pair via Bluetooth (Stadia + Y), then press any button!"


func show_countdown(text_str: String, color: Color = Color("#FACC15")) -> void:
	_countdown_card.visible = not text_str.is_empty()
	if text_str.is_empty():
		return
	_countdown_lbl.text = text_str
	var dark_txt: bool = color.get_luminance() > 0.65
	_countdown_lbl.add_theme_color_override("font_color", Color("#1E293B") if dark_txt else Color("#FFFFFF"))
	_countdown_lbl.add_theme_font_size_override("font_size", 86 if text_str.length() <= 1 else 62)
	_countdown_card.add_theme_stylebox_override("panel", _make_toy_tile_style(color, Color("#FFFFFF"), 32, 6, 8))


func _update_pooled_nb_tile(sb: StyleBoxFlat, lbl: Label, nb_id: int, override_border: Color = Color(0, 0, 0, 0)) -> void:
	var cid: int = clampi(nb_id, 1, 20)
	var spec: Dictionary = _get_spec_safe(cid)
	var primary_c: Color = _to_color(spec.get("primary_color", Color("#43A047")))
	var is_light: bool = primary_c.get_luminance() > 0.72
	var brd: Color = override_border if override_border.a > 0.1 else (Color("#E53935") if cid in [10, 11] else primary_c.darkened(0.22))
	sb.bg_color = primary_c
	sb.border_color = brd
	lbl.text = str(nb_id)
	lbl.add_theme_color_override("font_color", Color("#1E293B") if is_light else Color("#FFFFFF"))


func show_drama_banner(eq_text: String, sub_text: String, color: Color) -> void:
	_drama_pool_pill.visible = true
	_drama_pool_left.visible = false
	_drama_pool_op.visible = false
	_drama_pool_right.visible = false
	_drama_pool_eq.visible = false
	_drama_pool_res.visible = false
	_drama_pool_q.visible = false

	_drama_pool_pill_sb.bg_color = color
	_drama_pool_pill_lbl.text = eq_text
	_drama_pool_pill_lbl.add_theme_color_override("font_color", Color("#1E293B") if color.get_luminance() > 0.72 else Color("#FFFFFF"))
	_drama_sub_lbl.text = sub_text
	_drama_sub_lbl.visible = not sub_text.is_empty()
	_drama_banner_sb.border_color = color
	_drama_banner.visible = true
	_drama_timer = 2.4
	_drama_pop_t = 0.34


func show_equation_drama(info: Dictionary) -> void:
	var left_v: int = int(info.get("left", 4))
	var op_s: String = str(info.get("op", "+"))
	var right_v: int = int(info.get("right", 1))
	var res_v: int = int(info.get("result", 5))
	var resolved: bool = bool(info.get("resolved", true))
	var is_sub: bool = bool(info.get("is_subtraction", false))
	var accent: Color = info.get("color", Color("#4ADE80")) as Color

	_drama_pool_pill.visible = false
	_drama_pool_left.visible = true
	_drama_pool_op.visible = true
	_drama_pool_right.visible = true
	_drama_pool_eq.visible = true
	_drama_pool_res.visible = resolved
	_drama_pool_q.visible = not resolved

	_update_pooled_nb_tile(_drama_pool_left_sb, _drama_pool_left_lbl, left_v)

	var op_col: Color = Color("#EF4444") if is_sub else (Color("#A855F7") if (op_s == "×" or op_s == "÷") else Color("#22C55E"))
	_drama_pool_op.text = " − " if op_s == "-" else (" %s " % op_s)
	_drama_pool_op.add_theme_color_override("font_color", op_col)

	_update_pooled_nb_tile(_drama_pool_right_sb, _drama_pool_right_lbl, right_v)

	if resolved:
		_update_pooled_nb_tile(_drama_pool_res_sb, _drama_pool_res_lbl, res_v, Color("#F59E0B"))

	var sub_txt: String = str(info.get("subtitle", ""))
	if not resolved:
		sub_txt = "Here comes +%d!" % right_v if op_s == "+" else ("Times %d Incoming!" % right_v if op_s == "×" else "Divide by %d!" % right_v)
	_drama_sub_lbl.text = sub_txt
	_drama_sub_lbl.visible = not sub_txt.is_empty()

	var border_col: Color = Color("#F59E0B") if (resolved and not is_sub) else accent
	_drama_banner_sb.border_color = border_col
	_drama_banner.visible = true
	_drama_timer = 2.6 if resolved else 2.2
	_drama_pop_t = 0.34


func set_minimap_track(pts: PackedVector2Array) -> void:
	if is_instance_valid(_minimap):
		_minimap.set_track_points(pts)


var _last_hud_p1_id: int = -1
var _last_hud_blobs: int = -1
var _last_hud_place: int = -1
var _last_hud_total: int = -1
var _last_hud_stars: int = -1
var _last_hud_speed: int = -1
var _last_hud_comm: String = ""
var _last_hud_comm_vis: bool = false
var _last_hud_power_ready: int = -1
var _last_hud_drift_tier: int = -1
var _last_hud_p2_str: String = ""
var _cached_sb_power_ready: StyleBoxFlat = null
var _cached_sb_power_idle: StyleBoxFlat = null
var _cached_sb_drift: Dictionary = {}


func update_race_hud(data: Dictionary) -> void:
	var p1_id: int = int(data.get("p1_id", 4))
	var blobs_n: int = int(data.get("blobs", 0))
	var spec: Dictionary = _get_spec_safe(p1_id)
	var p_col: Color = _to_color(spec.get("primary_color", Color("#43A047")))

	if p1_id != _last_hud_p1_id:
		_last_hud_p1_id = p1_id
		_last_hud_power_ready = -1
		_style_nb_badge_panel(_hud_p1_tile, _hud_p1_tile_lbl, p1_id, p_col, 12)
		_hud_p1_name.text = "%d  %s" % [p1_id, str(spec.get("name", str(p1_id))).to_upper()]
		_hud_p1_wheels.text = "%d Wheels  •  %d Blobs" % [p1_id, blobs_n]
		_last_hud_blobs = blobs_n
	elif blobs_n != _last_hud_blobs:
		_last_hud_blobs = blobs_n
		_hud_p1_wheels.text = "%d Wheels  •  %d Blobs" % [p1_id, blobs_n]

	var is_split: bool = bool(data.get("split_screen", false))
	if _hud_p2_pill.visible != is_split:
		_hud_p2_pill.visible = is_split
	if is_split:
		var p2_id: int = int(data.get("p2_id", 2))
		var p2_str: String = "P2: #%d (%s)" % [p2_id, _ordinal(int(data.get("p2_place", 2)))]
		if p2_str != _last_hud_p2_str:
			_last_hud_p2_str = p2_str
			_hud_p2_lbl.text = p2_str

	var place: int = int(data.get("place", 1))
	var total: int = int(data.get("total_racers", 10))
	if place != _last_hud_place or total != _last_hud_total:
		_last_hud_place = place
		_last_hud_total = total
		_hud_place_lbl.text = "%s / %d" % [_ordinal(place), total]

	var stars_n: int = int(data.get("stars", 0))
	if stars_n != _last_hud_stars:
		_last_hud_stars = stars_n
		_hud_stars_lbl.text = "★ %d" % stars_n

	var comm: String = str(data.get("commentary", ""))
	if comm != _last_hud_comm:
		_last_hud_comm = comm
		_hud_commentary_lbl.text = comm
	var comm_vis: bool = not comm.is_empty() and not _drama_banner.visible
	if comm_vis != _last_hud_comm_vis:
		_last_hud_comm_vis = comm_vis
		_hud_commentary_panel.visible = comm_vis

	_hud_progress_bar.value = clampf(float(data.get("progress", 0.0)) * 100.0, 0.0, 100.0)

	var spd_f: float = float(data.get("speed_kmh", 0.0))
	var spd_i: int = roundi(spd_f)
	if spd_i != _last_hud_speed:
		_last_hud_speed = spd_i
		_hud_speed_lbl.text = "%d km/h" % spd_i
	if is_instance_valid(_speed_lines):
		var boost_on: bool = bool(data.get("boost_active", false))
		var target_lines: float = 0.95 if boost_on else clampf((spd_f - 88.0) / 36.0, 0.0, 0.55)
		_speed_lines.set_boost_intensity(target_lines, clampf(float(data.get("dt", 0.016)), 0.001, 0.05))

	var p_charge: float = clampf(float(data.get("power_charge", 0.0)), 0.0, 1.0)
	_hud_power_bar.value = p_charge * 100.0
	var p_ready: int = 1 if p_charge >= 1.0 else 0
	if p_ready != _last_hud_power_ready:
		_last_hud_power_ready = p_ready
		var ab_name: String = str(spec.get("ability_name", "Turbo Boost"))
		var ab_tag: String = str(spec.get("ability_tag", "POWER"))
		if _cached_sb_power_ready == null:
			_cached_sb_power_ready = _make_toy_tile_style(Color("#FEF08A"), Color("#F59E0B"), 18, 3, 4)
			_cached_sb_power_idle = _make_white_card_style(Color("#E2E8F0"), 18, 2, 4)
		if p_ready == 1:
			var p_key: String = "[Y/L1]" if _ctrl_connected else "[E]"
			_hud_power_btn.text = "⚡ %s READY! %s" % [ab_tag, p_key]
			_hud_power_btn.add_theme_stylebox_override("normal", _cached_sb_power_ready)
			_hud_power_btn.add_theme_color_override("font_color", Color("#78350F"))
		else:
			_hud_power_btn.text = "⚡ %s  •  %s" % [ab_name, ab_tag]
			_hud_power_btn.add_theme_stylebox_override("normal", _cached_sb_power_idle)
			_hud_power_btn.add_theme_color_override("font_color", Color("#1E293B"))

	var dtier: int = int(data.get("drift_tier", 0))
	if dtier != _last_hud_drift_tier:
		_last_hud_drift_tier = dtier
		if dtier > 0:
			_hud_drift_pill.visible = true
			_hud_drift_lbl.text = "DRIFT TURBO LV.%d!" % dtier
			if not _cached_sb_drift.has(dtier):
				var dc: Color = Color("#0284C7") if dtier == 1 else (Color("#EA580C") if dtier == 2 else Color("#9333EA"))
				_cached_sb_drift[dtier] = _make_toy_tile_style(dc, Color("#FFFFFF"), 14, 2, 3)
			_hud_drift_pill.add_theme_stylebox_override("panel", _cached_sb_drift[dtier] as StyleBoxFlat)
		else:
			_hud_drift_pill.visible = false

	if is_instance_valid(_minimap):
		var p1_xz: Vector2 = data.get("p1_xz", Vector2.ZERO) as Vector2
		var p2_xz: Vector2 = data.get("p2_xz", Vector2.ZERO) as Vector2
		var rivals_raw: Array = data.get("rivals_xz", [])
		var rivals_typed: Array[Vector2] = []
		for r in rivals_raw:
			if r is Vector2:
				rivals_typed.append(r as Vector2)
		_minimap.update_racers(p1_xz, p_col, rivals_typed, p2_xz, is_split)


func update_garage_info(racer_id: int, spec: Dictionary, array_label: String = "") -> void:
	selected_racer = racer_id
	var target_page: int = 0 if racer_id <= 10 else 1
	if target_page != _garage_page:
		_garage_page = target_page
		_rebuild_garage_dock_buttons()

	var n_name: String = str(spec.get("name", str(racer_id)))
	var primary_c: Color = _to_color(spec.get("primary_color", Color("#43A047")))
	var ab_col: Color = _to_color(spec.get("ability_color", Color("#7E57C2")))

	_style_nb_badge_panel(_garage_badge_panel, _garage_badge_lbl, racer_id, primary_c, 16)
	_garage_card_title.text = n_name
	_garage_card_wheels_lbl.text = "%d-Wheel %s" % [racer_id, str(spec.get("chassis_key", "cruiser")).replace("chassis_", "").capitalize()]
	_garage_card_quote.text = str(spec.get("catchphrase", ""))
	_garage_ability_pill_lbl.text = "%s • %s" % [str(spec.get("ability_tag", "POWER")), str(spec.get("ability_name", "Turbo"))]
	_garage_ability_pill_panel.add_theme_stylebox_override("panel", _make_toy_tile_style(ab_col, ab_col.lightened(0.25), 14, 0, 2))
	_garage_card_power_desc.text = str(spec.get("ability_desc", ""))

	if not array_label.is_empty():
		_garage_array_btn.text = "Shape: %s" % array_label
	else:
		_garage_array_btn.text = "Shape Shift"

	_refresh_garage_selection_styles()


func set_garage_tour_status(text_str: String) -> void:
	_garage_tour_lbl.text = text_str
	_garage_tour_panel.visible = not text_str.is_empty()


func show_pitstop_quiz(prompt: String, eq_text: String, correct_ans: int, choices: Array) -> void:
	_pit_prompt_lbl.text = prompt
	_pit_eq_lbl.text = eq_text
	_pit_correct_answer = correct_ans
	var btn_cols: Array[Color] = [Color("#0284C7"), Color("#7E57C2"), Color("#FB8C00")]
	for i in range(_pit_choice_btns.size()):
		var btn: Button = _pit_choice_btns[i]
		if i < choices.size():
			var val: int = int(choices[i])
			btn.visible = true
			btn.text = "+%d" % val
			btn.set_meta("choice_val", val)
			var c: Color = _to_color(_get_spec_safe(clampi(val, 1, 20)).get("primary_color", btn_cols[i % 3]))
			if c.get_luminance() > 0.78:
				c = btn_cols[i % 3]
			btn.add_theme_stylebox_override("normal", _make_toy_tile_style(c, Color("#FFFFFF"), 20, 3, 6))
			btn.add_theme_stylebox_override("hover", _make_toy_tile_style(c.lightened(0.12), Color("#FFFFFF"), 20, 3, 6))
		else:
			btn.visible = false
	show_screen("pitstop")


func show_podium(result: Dictionary) -> void:
	var place: int = int(result.get("place", 1))
	var fin_id: int = int(result.get("finisher", 1))
	var spec: Dictionary = _get_spec_safe(fin_id)
	if bool(result.get("split_screen", false)):
		var p2_place: int = int(result.get("p2_place", 2))
		var p2_id: int = int(result.get("p2_finisher", 2))
		var p2_spec: Dictionary = _get_spec_safe(p2_id)
		_podium_place_lbl.text = "P1 %s (#%d %s)  •  P2 %s (#%d %s)" % [
			_ordinal(place).to_upper(), fin_id, str(spec.get("name", "")),
			_ordinal(p2_place).to_upper(), p2_id, str(p2_spec.get("name", "")),
		]
	else:
		_podium_place_lbl.text = "%s PLACE!  (#%d %s)" % [_ordinal(place).to_upper(), fin_id, str(spec.get("name", ""))]
	_podium_stats_lbl.text = "★ Stars: %d   •   Blobs: %d   •   Math Solved: %d" % [
		int(result.get("stars", 0)),
		int(result.get("blobs", 0)),
		int(result.get("equations", 0)),
	]
	var unlocked: Array = result.get("new_stickers", [])
	if unlocked.is_empty():
		_podium_stickers_lbl.text = "Awesome racing! Try another Numberblock or course!"
	else:
		_podium_stickers_lbl.text = "NEW STICKERS UNLOCKED: " + ", ".join(unlocked)
	show_screen("podium")


func set_paused_modal(paused: bool, is_explore: bool = false) -> void:
	set_pause_minimized(false)
	# Keep Pause and Pit-Stop strictly mutually exclusive
	if paused and is_pitstop_open():
		_pause_modal.visible = false
		return
	_pause_modal.visible = paused
	if is_instance_valid(_pause_title_lbl):
		_pause_title_lbl.text = "ISLAND PAUSED" if is_explore else "RACE PAUSED"
	if is_instance_valid(_exp_bot_action_bar) and is_instance_valid(_explore_puzzle_modal) and is_instance_valid(_explore_morph_modal):
		_exp_bot_action_bar.visible = (not paused) and (not _explore_puzzle_modal.visible) and (not _explore_morph_modal.visible)
	if paused:
		_focus_control_deferred(_pause_resume_btn)
	elif not is_settings_open() and not is_pitstop_open():
		_release_ui_focus()


func is_pause_minimized() -> bool:
	return _pause_minimized


func set_pause_minimized(min_flag: bool) -> void:
	_pause_minimized = min_flag
	if is_instance_valid(_pause_modal):
		_pause_modal.mouse_filter = Control.MOUSE_FILTER_IGNORE if min_flag else Control.MOUSE_FILTER_STOP
	if is_instance_valid(_pause_dim):
		_pause_dim.visible = not min_flag
	for ctrl in _pause_body_nodes:
		if is_instance_valid(ctrl):
			ctrl.visible = not min_flag
	if is_instance_valid(_pause_card):
		if min_flag:
			_pause_card.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
			_pause_card.offset_left = -190
			_pause_card.offset_right = 190
			_pause_card.offset_top = -84
			_pause_card.offset_bottom = -14
		else:
			_pause_card.set_anchors_preset(Control.PRESET_CENTER)
			_pause_card.offset_left = -210
			_pause_card.offset_right = 210
			_pause_card.offset_top = -170
			_pause_card.offset_bottom = 170
	if is_instance_valid(_pause_min_btn):
		_pause_min_btn.text = "▲" if min_flag else "—"
		_pause_min_btn.tooltip_text = "Restore Pause [M]" if min_flag else "Minimize Pause [M]"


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
	var s: Dictionary = gd.settings if gd != null else {}
	var atmo: String = str(s.get("atmosphere_theme", "morning"))
	var course: String = str(s.get("course_layout", "grand-prix"))
	var split: bool = bool(s.get("split_screen", false))

	# Update stickers counter on title
	if is_instance_valid(_title_stickers_lbl):
		var unlocked_n: int = gd.get_unlocked_stickers().size() if gd != null else 0
		var total_n: int = maxi(19, gd.STICKER_CATALOG.size()) if gd != null else 19
		_title_stickers_lbl.text = "%d/%d" % [unlocked_n, total_n]

	# Update course subtitle pill
	if is_instance_valid(_title_course_sub_lbl) and gd != null:
		var cspec: Dictionary = gd.get_course_spec(course)
		_title_course_sub_lbl.text = str(cspec.get("subtitle", cspec.get("name", "Switchback Grand Prix")))

	# Update white floating mode cards
	for k in _mode_cards.keys():
		var info: Dictionary = _mode_cards[k]
		var panel: PanelContainer = info["panel"] as PanelContainer
		var chk: Control = info["check"] as Control
		var is_sel: bool = (str(k) == selected_mode)
		if is_sel:
			panel.add_theme_stylebox_override("panel", _make_selected_mode_card_style())
		else:
			panel.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 22, 2, 6))
		chk.visible = is_sel

	# Update dark floating course pill selector
	for k in _course_pills.keys():
		var b: Button = _course_pills[k] as Button
		var is_sel: bool = (str(k) == course)
		if is_sel:
			b.add_theme_stylebox_override("normal", _make_toy_tile_style(Color("#0284C7"), Color("#38BDF8"), 16, 0, 2))
			b.add_theme_stylebox_override("hover", _make_toy_tile_style(Color("#0369A1"), Color("#38BDF8"), 16, 0, 2))
			b.add_theme_color_override("font_color", Color("#FFFFFF"))
		else:
			var tr := StyleBoxFlat.new()
			tr.bg_color = Color(1, 1, 1, 0.0)
			tr.set_corner_radius_all(16)
			var tr_h := StyleBoxFlat.new()
			tr_h.bg_color = Color(1, 1, 1, 0.14)
			tr_h.set_corner_radius_all(16)
			b.add_theme_stylebox_override("normal", tr)
			b.add_theme_stylebox_override("hover", tr_h)
			b.add_theme_color_override("font_color", Color("#E2E8F0"))

	# Sync all Education Level toggles (Title + Explore HUD + Explore Puzzle Modal)
	var edu_lvl: String = str(s.get("education_level", "builder-4-6"))
	_sync_edu_pill_group(_title_edu_pills, edu_lvl)
	_sync_edu_pill_group(_exp_hud_edu_btns, edu_lvl)
	_sync_edu_pill_group(_exp_modal_edu_btns, edu_lvl)

	# Top-right compact 1P/2P & Atmosphere pills
	if is_instance_valid(_title_split_btn):
		_title_split_btn.text = "2P Split" if split else "1P Solo"
		if split:
			_apply_toy_btn_states(_title_split_btn, Color("#7C3AED"), Color("#FFFFFF"), 18, 2, 4)
			_title_split_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
			_title_split_btn.add_theme_color_override("font_hover_color", Color("#FFFFFF"))
		else:
			var normal_sb := _make_white_card_style(Color("#E2E8F0"), 18, 2, 5)
			var hover_sb := _make_white_card_style(Color("#60A5FA"), 18, 2, 5)
			hover_sb.bg_color = Color("#F8FBFF")
			var pressed_sb := _make_white_card_style(Color("#94A3B8"), 18, 2, 2)
			pressed_sb.bg_color = Color("#F1F5F9")
			pressed_sb.content_margin_top = 3.0
			_title_split_btn.add_theme_stylebox_override("normal", normal_sb)
			_title_split_btn.add_theme_stylebox_override("hover", hover_sb)
			_title_split_btn.add_theme_stylebox_override("pressed", pressed_sb)
			_title_split_btn.add_theme_color_override("font_color", Color("#1E293B"))
			_title_split_btn.add_theme_color_override("font_hover_color", Color("#0284C7"))

	if is_instance_valid(_title_atmo_btn):
		var atmo_lbl: String = "Morning" if atmo == "morning" else ("Sunset" if atmo == "sunset" else "Starlight")
		_title_atmo_btn.text = atmo_lbl

	# Bottom Racer pill
	if is_instance_valid(_title_racer_text_lbl):
		var spec: Dictionary = _get_spec_safe(selected_racer)
		var col: Color = _to_color(spec.get("primary_color", Color("#43A047")))
		_style_nb_badge_panel(_title_racer_badge_panel, _title_racer_badge_lbl, selected_racer, col, 10)
		_title_racer_text_lbl.text = "Racer: %s" % str(spec.get("name", str(selected_racer)))

	if is_instance_valid(_perf_panel):
		_perf_panel.visible = bool(s.get("show_fps_overlay", false))


func update_perf_overlay(fps: float, avg_ms: float, p1_low_fps: float, max_ms: float, spikes: int, tier: String) -> void:
	if not is_instance_valid(_perf_panel) or not _perf_panel.visible:
		return
	var tier_tag: String = tier.to_upper()
	_perf_lbl.text = "%d FPS  •  %.1f ms  •  1%% Low %d  •  Max %.1f ms  •  %d spikes  [%s]" % [
		int(round(fps)),
		avg_ms,
		int(round(p1_low_fps)),
		max_ms,
		spikes,
		tier_tag,
	]


# ---------------------------------------------------------------------------
# UI Builders
# ---------------------------------------------------------------------------

func _build_ui() -> void:
	_root = Control.new()
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.theme = _ui_theme
	add_child(_root)

	_build_title_screen()
	_build_garage_screen()
	_build_race_hud()
	_build_explore_hud()
	_build_settings_drawer()
	_build_stickers_modal()
	_build_pitstop_modal()
	_build_podium_screen()
	_build_pause_modal()
	_build_photo_bar()

	# Glossy Numberblock Countdown Tile (matches Web version!)
	_countdown_card = PanelContainer.new()
	_countdown_card.set_anchors_preset(Control.PRESET_CENTER)
	_countdown_card.offset_left = -84
	_countdown_card.offset_right = 84
	_countdown_card.offset_top = -88
	_countdown_card.offset_bottom = 88
	_countdown_card.visible = false
	_countdown_card.add_theme_stylebox_override("panel", _make_toy_tile_style(Color("#EF4444"), Color("#FFFFFF"), 32, 6, 8))
	_root.add_child(_countdown_card)

	_countdown_lbl = Label.new()
	_countdown_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_countdown_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_countdown_lbl.add_theme_font_override("font", _font_display)
	_countdown_lbl.add_theme_font_size_override("font_size", 86)
	_countdown_lbl.add_theme_color_override("font_color", Color("#FFFFFF"))
	_countdown_card.add_child(_countdown_lbl)

	# Optional Live FPS & Stutter Telemetry Pill (hidden by default; toggle in Settings)
	_perf_panel = PanelContainer.new()
	_perf_panel.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	_perf_panel.offset_left = 18
	_perf_panel.offset_bottom = -70
	_perf_panel.offset_top = -100
	_perf_panel.visible = false
	_perf_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_perf_panel.add_theme_stylebox_override("panel", _make_pill_flat(Color(0.06, 0.10, 0.18, 0.84), 12))
	_root.add_child(_perf_panel)

	_perf_lbl = Label.new()
	_perf_lbl.text = "60 FPS  •  16.6 ms  •  1% Low 60  •  0 spikes  [ULTRA]"
	_perf_lbl.add_theme_font_override("font", _font_body_bold)
	_perf_lbl.add_theme_font_size_override("font_size", 12)
	_perf_lbl.add_theme_color_override("font_color", Color("#E2E8F0"))
	_perf_panel.add_child(_pad_hv(_perf_lbl, 12, 4))


func _build_title_screen() -> void:
	_title_screen = Control.new()
	_title_screen.set_anchors_preset(Control.PRESET_FULL_RECT)
	_title_screen.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_title_screen)

	# --- TOP-LEFT: Golden Stickers Pill (matches Web version!) ---
	var stickers_panel := PanelContainer.new()
	stickers_panel.set_anchors_preset(Control.PRESET_TOP_LEFT)
	stickers_panel.offset_left = 20
	stickers_panel.offset_top = 18
	stickers_panel.add_theme_stylebox_override("panel", _make_toy_tile_style(Color("#FACC15"), Color("#FFFFFF"), 20, 3, 5))
	_title_screen.add_child(stickers_panel)

	var st_hb := HBoxContainer.new()
	st_hb.add_theme_constant_override("separation", 8)
	stickers_panel.add_child(_pad_hv(st_hb, 14, 8))

	var st_title := Label.new()
	st_title.text = "★ Stickers"
	st_title.add_theme_font_override("font", _font_display)
	st_title.add_theme_font_size_override("font_size", 18)
	st_title.add_theme_color_override("font_color", Color("#1E293B"))
	st_hb.add_child(st_title)

	var st_count_pill := PanelContainer.new()
	st_count_pill.add_theme_stylebox_override("panel", _make_pill_flat(Color("#FFFFFF"), 12))
	_title_stickers_lbl = Label.new()
	_title_stickers_lbl.text = "0/14"
	_title_stickers_lbl.add_theme_font_override("font", _font_display)
	_title_stickers_lbl.add_theme_font_size_override("font_size", 14)
	_title_stickers_lbl.add_theme_color_override("font_color", Color("#1E293B"))
	st_count_pill.add_child(_pad_hv(_title_stickers_lbl, 8, 2))
	st_hb.add_child(st_count_pill)

	var st_click := _make_invisible_click_overlay(true, 20)
	st_click.pressed.connect(func() -> void: _open_stickers_modal())
	stickers_panel.add_child(st_click)
	_title_stickers_btn = st_click

	# --- TOP-RIGHT: Compact White Utility Pills (1P/2P, Atmosphere, Settings Gear) ---
	var tr_hb := HBoxContainer.new()
	tr_hb.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tr_hb.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	tr_hb.offset_right = -20
	tr_hb.offset_left = -290
	tr_hb.offset_top = 18
	tr_hb.offset_bottom = 68
	tr_hb.alignment = BoxContainer.ALIGNMENT_END
	tr_hb.add_theme_constant_override("separation", 8)
	_title_screen.add_child(tr_hb)

	_title_atmo_btn = _make_white_pill_button("Morning", 14, Vector2(92, 46), true)
	_title_atmo_btn.pressed.connect(func() -> void:
		var gd = get_node_or_null("/root/GameData")
		if gd != null:
			var order := ["morning", "sunset", "starlight"]
			var cur: String = str(gd.settings.get("atmosphere_theme", "morning"))
			gd.settings["atmosphere_theme"] = order[(maxi(0, order.find(cur)) + 1) % order.size()]
			gd.save_settings()
		sync_from_settings()
		settings_changed.emit()
	)
	tr_hb.add_child(_title_atmo_btn)

	_title_split_btn = _make_white_pill_button("1P Solo", 14, Vector2(90, 46), true)
	_title_split_btn.pressed.connect(func() -> void:
		var gd = get_node_or_null("/root/GameData")
		if gd != null:
			gd.settings["split_screen"] = not bool(gd.settings.get("split_screen", false))
			gd.save_settings()
		sync_from_settings()
		settings_changed.emit()
	)
	tr_hb.add_child(_title_split_btn)

	var gear_btn := _make_white_pill_button("⚙", 22, Vector2(48, 46), true)
	gear_btn.pressed.connect(func() -> void: open_settings_drawer(true))
	tr_hb.add_child(gear_btn)
	_title_gear_btn = gear_btn
	_title_atmo_btn.focus_neighbor_right = _title_atmo_btn.get_path_to(_title_split_btn)
	_title_split_btn.focus_neighbor_left = _title_split_btn.get_path_to(_title_atmo_btn)
	_title_split_btn.focus_neighbor_right = _title_split_btn.get_path_to(_title_gear_btn)
	_title_gear_btn.focus_neighbor_left = _title_gear_btn.get_path_to(_title_split_btn)

	# --- TOP-CENTER: Iconic Colorful NUMBERBLOCK Letter Tiles + RALLY! Pill + Subtitle ---
	var logo_vb := VBoxContainer.new()
	logo_vb.set_anchors_preset(Control.PRESET_CENTER_TOP)
	logo_vb.offset_left = -260
	logo_vb.offset_right = 260
	logo_vb.offset_top = 14
	logo_vb.offset_bottom = 212
	logo_vb.alignment = BoxContainer.ALIGNMENT_CENTER
	logo_vb.add_theme_constant_override("separation", 6)
	logo_vb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_title_screen.add_child(logo_vb)

	var letters_hb := HBoxContainer.new()
	letters_hb.alignment = BoxContainer.ALIGNMENT_CENTER
	letters_hb.add_theme_constant_override("separation", 4)
	letters_hb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	logo_vb.add_child(letters_hb)

	var word := "NUMBERBLOCK"
	var tile_cols: Array[Color] = [
		Color("#E53935"), Color("#FB8C00"), Color("#FACC15"), Color("#43A047"),
		Color("#29B6F6"), Color("#7E57C2"), Color("#EC407A"), Color("#E53935"),
		Color("#FB8C00"), Color("#43A047"), Color("#29B6F6"),
	]
	for i in range(word.length()):
		var ch: String = word.substr(i, 1)
		var tc: Color = tile_cols[i % tile_cols.size()]
		var tile := PanelContainer.new()
		tile.custom_minimum_size = Vector2(40, 44)
		tile.add_theme_stylebox_override("panel", _make_toy_tile_style(tc, Color("#FFFFFF"), 11, 3, 4))
		tile.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var lbl := Label.new()
		lbl.text = ch
		lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		lbl.add_theme_font_override("font", _font_display)
		lbl.add_theme_font_size_override("font_size", 25)
		lbl.add_theme_color_override("font_color", Color("#1E293B") if tc.get_luminance() > 0.72 else Color("#FFFFFF"))
		lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
		tile.add_child(lbl)
		letters_hb.add_child(tile)

	var rally_wrap := CenterContainer.new()
	rally_wrap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	logo_vb.add_child(rally_wrap)

	var rally_pill := PanelContainer.new()
	rally_pill.custom_minimum_size = Vector2(216, 56)
	rally_pill.add_theme_stylebox_override("panel", _make_toy_tile_style(Color("#FACC15"), Color("#FFFFFF"), 26, 4, 6))
	rally_pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	rally_wrap.add_child(rally_pill)

	var rally_lbl := Label.new()
	rally_lbl.text = "RALLY!"
	rally_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	rally_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	rally_lbl.add_theme_font_override("font", _font_display)
	rally_lbl.add_theme_font_size_override("font_size", 36)
	rally_lbl.add_theme_color_override("font_color", Color("#1E293B"))
	rally_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	rally_pill.add_child(rally_lbl)

	var sub_wrap := CenterContainer.new()
	sub_wrap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	logo_vb.add_child(sub_wrap)

	var sub_pill := PanelContainer.new()
	sub_pill.add_theme_stylebox_override("panel", _make_pill_flat(Color(1.0, 1.0, 1.0, 0.94), 16))
	sub_pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	sub_wrap.add_child(sub_pill)

	_title_course_sub_lbl = Label.new()
	_title_course_sub_lbl.text = "Switchback Grand Prix Championship"
	_title_course_sub_lbl.add_theme_font_override("font", _font_display_med)
	_title_course_sub_lbl.add_theme_font_size_override("font_size", 14)
	_title_course_sub_lbl.add_theme_color_override("font_color", Color("#1E3A5F"))
	sub_pill.add_child(_pad_hv(_title_course_sub_lbl, 18, 4))

	# Subtle Controller Connected Badge (hidden unless a gamepad/Stadia controller is plugged in!)
	var ctrl_wrap := CenterContainer.new()
	ctrl_wrap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	logo_vb.add_child(ctrl_wrap)

	_title_controller_pill = PanelContainer.new()
	_title_controller_pill.add_theme_stylebox_override("panel", _make_toy_tile_style(Color("#DCFCE7"), Color("#FFFFFF"), 16, 2, 3))
	_title_controller_pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_title_controller_pill.visible = false
	ctrl_wrap.add_child(_title_controller_pill)

	_title_controller_lbl = Label.new()
	_title_controller_lbl.text = ""
	_title_controller_lbl.add_theme_font_override("font", _font_display_med)
	_title_controller_lbl.add_theme_font_size_override("font_size", 13)
	_title_controller_lbl.add_theme_color_override("font_color", Color("#166534"))
	_title_controller_pill.add_child(_pad_hv(_title_controller_lbl, 14, 3))

	# --- BOTTOM FLOATING STACK (NO dark background slab — clean like Web!) ---
	var bot_vb := VBoxContainer.new()
	bot_vb.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	bot_vb.offset_left = 24
	bot_vb.offset_right = -24
	bot_vb.offset_top = -316
	bot_vb.offset_bottom = -16
	bot_vb.alignment = BoxContainer.ALIGNMENT_END
	bot_vb.add_theme_constant_override("separation", 10)
	bot_vb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_title_screen.add_child(bot_vb)

	# Row 1: 5 Bright White Floating Mode Cards
	var mode_hb := HBoxContainer.new()
	mode_hb.alignment = BoxContainer.ALIGNMENT_CENTER
	mode_hb.add_theme_constant_override("separation", 8)
	mode_hb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bot_vb.add_child(mode_hb)

	var modes := [
		{
			"id": "count-cruise", "title": "Count & Cruise", "age": "Ages 2–4",
			"desc": "Drive through glowing numbers 1 to 10!", "icon": "1·2·3",
			"icon_col": Color("#F59E0B"), "age_bg": Color("#E0F2FE"), "age_fg": Color("#0369A1"),
		},
		{
			"id": "rally-math", "title": "Rally Math", "age": "Ages 4–6",
			"desc": "Race all 10 cars with fun + and − magic!", "icon": "+/-",
			"icon_col": Color("#C026D3"), "age_bg": Color("#FCE7F3"), "age_fg": Color("#BE185D"),
		},
		{
			"id": "times-share", "title": "Times & Share", "age": "Ages 5–8",
			"desc": "Multiply & divide up to 20!", "icon": "×/÷",
			"icon_col": Color("#9333EA"), "age_bg": Color("#FEF3C7"), "age_fg": Color("#B45309"),
		},
		{
			"id": "rebuild-rally", "title": "Rebuild Rally", "age": "Ages 4–7",
			"desc": "Dodge split-bumpers & rebuild your number!", "icon": "⊞",
			"icon_col": Color("#16A34A"), "age_bg": Color("#DCFCE7"), "age_fg": Color("#15803D"),
		},
		{
			"id": "explore", "title": "Explore Island", "age": "Ages 2–8",
			"desc": "Hop out of your kart, walk around & learn math!", "icon": "1–20",
			"icon_col": Color("#0D9488"), "age_bg": Color("#CCFBF1"), "age_fg": Color("#0F766E"),
		},
	]
	for m in modes:
		var card_info: Dictionary = _build_mode_card(m)
		var panel: PanelContainer = card_info["panel"] as PanelContainer
		panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		panel.custom_minimum_size = Vector2(176, 128)
		mode_hb.add_child(panel)
		_mode_cards[str(m.id)] = card_info

	# Row 2: Course Selector Pill + Compact Education Level 3-Way Pill
	var opt_center := CenterContainer.new()
	opt_center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bot_vb.add_child(opt_center)

	var opt_hb := HBoxContainer.new()
	opt_hb.add_theme_constant_override("separation", 14)
	opt_center.add_child(opt_hb)

	var course_bar := PanelContainer.new()
	course_bar.add_theme_stylebox_override("panel", _make_card_style(Color(0.08, 0.13, 0.22, 0.88), Color(1, 1, 1, 0.35), 22, 2))
	opt_hb.add_child(course_bar)

	var c_hb := HBoxContainer.new()
	c_hb.add_theme_constant_override("separation", 6)
	course_bar.add_child(_pad_hv(c_hb, 8, 5))

	var courses := [
		{"id": "classic", "lbl": "Mount Numberland"},
		{"id": "grand-prix", "lbl": "Switchback GP"},
		{"id": "coaster", "lbl": "Sky Coaster"},
	]
	for c in courses:
		var cb := Button.new()
		cb.text = str(c.lbl)
		cb.custom_minimum_size = Vector2(142, 34)
		cb.add_theme_font_override("font", _font_display_med)
		cb.add_theme_font_size_override("font_size", 14)
		cb.focus_mode = Control.FOCUS_ALL
		var cid: String = str(c.id)
		cb.pressed.connect(func() -> void:
			var gd = get_node_or_null("/root/GameData")
			if gd != null:
				gd.settings["course_layout"] = cid
				gd.save_settings()
			sync_from_settings()
			settings_changed.emit()
		)
		c_hb.add_child(cb)
		_course_pills[cid] = cb

	var edu_bar := PanelContainer.new()
	edu_bar.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 22, 2, 4))
	opt_hb.add_child(edu_bar)

	var edu_hb := HBoxContainer.new()
	edu_hb.add_theme_constant_override("separation", 4)
	edu_bar.add_child(_pad_hv(edu_hb, 8, 5))

	var edu_cap := Label.new()
	edu_cap.text = "Math:"
	edu_cap.add_theme_font_override("font", _font_display_med)
	edu_cap.add_theme_font_size_override("font_size", 13)
	edu_cap.add_theme_color_override("font_color", Color("#475569"))
	edu_hb.add_child(_pad_hv(edu_cap, 4, 0))

	_populate_edu_pills(edu_hb, _title_edu_pills, ["Ages 2–4", "Ages 4–6", "Ages 6–8"], 86, 34)

	# Row 3: White Racer Pill + Big Glossy Green PLAY NOW! Button
	var cta_center := CenterContainer.new()
	cta_center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bot_vb.add_child(cta_center)

	var cta_hb := HBoxContainer.new()
	cta_hb.add_theme_constant_override("separation", 16)
	cta_center.add_child(cta_hb)

	# Bright White Racer Pill with Colored Numberblock Square Badge
	var racer_card := PanelContainer.new()
	racer_card.custom_minimum_size = Vector2(218, 64)
	racer_card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 24, 2, 6))
	cta_hb.add_child(racer_card)

	var rc_hb := HBoxContainer.new()
	rc_hb.alignment = BoxContainer.ALIGNMENT_CENTER
	rc_hb.add_theme_constant_override("separation", 12)
	racer_card.add_child(_pad_hv(rc_hb, 16, 8))

	_title_racer_badge_panel = PanelContainer.new()
	_title_racer_badge_panel.custom_minimum_size = Vector2(36, 36)
	_title_racer_badge_lbl = Label.new()
	_title_racer_badge_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_title_racer_badge_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_title_racer_badge_lbl.add_theme_font_override("font", _font_display)
	_title_racer_badge_lbl.add_theme_font_size_override("font_size", 20)
	_title_racer_badge_panel.add_child(_title_racer_badge_lbl)
	rc_hb.add_child(_title_racer_badge_panel)

	_title_racer_text_lbl = Label.new()
	_title_racer_text_lbl.text = "Racer: Four"
	_title_racer_text_lbl.add_theme_font_override("font", _font_display)
	_title_racer_text_lbl.add_theme_font_size_override("font_size", 20)
	_title_racer_text_lbl.add_theme_color_override("font_color", Color("#0F172A"))
	rc_hb.add_child(_title_racer_text_lbl)

	var rc_click := _make_invisible_click_overlay(true, 24)
	rc_click.pressed.connect(func() -> void: garage_pressed.emit())
	racer_card.add_child(rc_click)
	_title_racer_btn = rc_click

	# Big Glossy Green PLAY NOW! Button
	var play_btn := Button.new()
	play_btn.text = "PLAY NOW!"
	play_btn.custom_minimum_size = Vector2(248, 64)
	play_btn.focus_mode = Control.FOCUS_ALL
	play_btn.add_theme_font_override("font", _font_display)
	play_btn.add_theme_font_size_override("font_size", 26)
	play_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	play_btn.add_theme_color_override("font_hover_color", Color("#FFFDE7"))
	_apply_toy_btn_states(play_btn, Color("#34C759"), Color("#FFFFFF"), 24, 3, 6)
	play_btn.pressed.connect(func() -> void: play_pressed.emit())
	cta_hb.add_child(play_btn)
	_title_play_btn = play_btn

	# Native focus chain across Title bottom CTA & course pills
	_title_racer_btn.focus_neighbor_right = _title_racer_btn.get_path_to(_title_play_btn)
	_title_play_btn.focus_neighbor_left = _title_play_btn.get_path_to(_title_racer_btn)
	if _course_pills.has("grand-prix"):
		var gp_b: Button = _course_pills["grand-prix"] as Button
		_title_play_btn.focus_neighbor_top = _title_play_btn.get_path_to(gp_b)
		_title_racer_btn.focus_neighbor_top = _title_racer_btn.get_path_to(gp_b)
	var course_keys: Array[String] = ["classic", "grand-prix", "coaster"]
	for ci in range(course_keys.size()):
		var cbtn: Button = _course_pills.get(course_keys[ci]) as Button
		if not is_instance_valid(cbtn):
			continue
		cbtn.focus_neighbor_bottom = cbtn.get_path_to(_title_play_btn)
		if ci > 0 and _course_pills.has(course_keys[ci - 1]):
			cbtn.focus_neighbor_left = cbtn.get_path_to(_course_pills[course_keys[ci - 1]] as Button)
		if ci + 1 < course_keys.size() and _course_pills.has(course_keys[ci + 1]):
			cbtn.focus_neighbor_right = cbtn.get_path_to(_course_pills[course_keys[ci + 1]] as Button)


func _build_mode_card(m: Dictionary) -> Dictionary:
	var panel := PanelContainer.new()
	panel.clip_contents = true
	panel.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 22, 2, 6))

	var root_box := Control.new()
	root_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	root_box.size_flags_vertical = Control.SIZE_EXPAND_FILL
	panel.add_child(root_box)

	var hb := HBoxContainer.new()
	hb.set_anchors_preset(Control.PRESET_FULL_RECT)
	hb.offset_left = 10
	hb.offset_right = -10
	hb.offset_top = 10
	hb.offset_bottom = -10
	hb.add_theme_constant_override("separation", 8)
	hb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root_box.add_child(hb)

	# Colorful Rounded Square Icon Tile
	var icon_wrap := CenterContainer.new()
	icon_wrap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hb.add_child(icon_wrap)

	var icon_tile := PanelContainer.new()
	icon_tile.custom_minimum_size = Vector2(44, 44)
	icon_tile.add_theme_stylebox_override("panel", _make_toy_tile_style(m.icon_col as Color, Color("#FFFFFF"), 14, 2, 4))
	icon_tile.mouse_filter = Control.MOUSE_FILTER_IGNORE
	icon_wrap.add_child(icon_tile)

	var icon_lbl := Label.new()
	icon_lbl.text = str(m.icon)
	icon_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	icon_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	icon_lbl.add_theme_font_override("font", _font_display)
	icon_lbl.add_theme_font_size_override("font_size", 15 if str(m.icon).length() > 3 else 18)
	icon_lbl.add_theme_color_override("font_color", Color("#FFFFFF"))
	icon_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	icon_tile.add_child(icon_lbl)

	# Right Text Stack (Title + Age Tag + Description)
	var tvb := VBoxContainer.new()
	tvb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	tvb.alignment = BoxContainer.ALIGNMENT_CENTER
	tvb.add_theme_constant_override("separation", 3)
	tvb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hb.add_child(tvb)

	var title_lbl := Label.new()
	title_lbl.text = str(m.title)
	title_lbl.clip_text = true
	title_lbl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	title_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title_lbl.add_theme_font_override("font", _font_display)
	title_lbl.add_theme_font_size_override("font_size", 16)
	title_lbl.add_theme_color_override("font_color", Color("#0F172A"))
	title_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tvb.add_child(title_lbl)

	var age_row := HBoxContainer.new()
	age_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tvb.add_child(age_row)

	var age_pill := PanelContainer.new()
	age_pill.add_theme_stylebox_override("panel", _make_pill_flat(m.age_bg as Color, 10))
	age_pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var age_lbl := Label.new()
	age_lbl.text = str(m.age)
	age_lbl.add_theme_font_override("font", _font_body_bold)
	age_lbl.add_theme_font_size_override("font_size", 11)
	age_lbl.add_theme_color_override("font_color", m.age_fg as Color)
	age_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	age_pill.add_child(_pad_hv(age_lbl, 7, 2))
	age_row.add_child(age_pill)

	var desc_lbl := Label.new()
	desc_lbl.text = str(m.desc)
	desc_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	desc_lbl.custom_minimum_size = Vector2(88, 0)
	desc_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	desc_lbl.add_theme_font_override("font", _font_body)
	desc_lbl.add_theme_font_size_override("font_size", 11)
	desc_lbl.add_theme_color_override("font_color", Color("#475569"))
	desc_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tvb.add_child(desc_lbl)

	# Green Circle Selection Checkmark Badge (top-right corner)
	var chk := PanelContainer.new()
	chk.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	chk.offset_left = -30
	chk.offset_right = -6
	chk.offset_top = 6
	chk.offset_bottom = 30
	chk.add_theme_stylebox_override("panel", _make_toy_tile_style(Color("#22C55E"), Color("#FFFFFF"), 12, 2, 0))
	chk.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var chk_l := Label.new()
	chk_l.text = "✓"
	chk_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	chk_l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	chk_l.add_theme_font_override("font", _font_display)
	chk_l.add_theme_font_size_override("font_size", 14)
	chk_l.add_theme_color_override("font_color", Color("#FFFFFF"))
	chk.add_child(chk_l)
	root_box.add_child(chk)

	var mid: String = str(m.id)
	var click := _make_invisible_click_overlay(true, 22)
	click.pressed.connect(func() -> void:
		selected_mode = mid
		sync_from_settings()
	)
	root_box.add_child(click)

	return {"panel": panel, "check": chk}


# ---------------------------------------------------------------------------
# 3D Garage Screen (matches Online Garage — bright top info card & bottom dock!)
# ---------------------------------------------------------------------------

func _build_garage_screen() -> void:
	_garage_screen = Control.new()
	_garage_screen.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.add_child(_garage_screen)

	# Center orbit drag pad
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

	# Top-Left: White Back Pill
	var back_b := _make_white_pill_button("← Back", 18, Vector2(128, 52), true)
	back_b.set_anchors_preset(Control.PRESET_TOP_LEFT)
	back_b.offset_left = 20
	back_b.offset_top = 18
	back_b.pressed.connect(func() -> void: garage_back_pressed.emit())
	_garage_screen.add_child(back_b)
	_garage_back_btn = back_b

	# Top-Center: White Glossy Racer Info Card (matches Web Garage!)
	var info_card := PanelContainer.new()
	info_card.set_anchors_preset(Control.PRESET_CENTER_TOP)
	info_card.offset_left = -340
	info_card.offset_right = 150
	info_card.offset_top = 16
	info_card.clip_contents = true
	info_card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 24, 2, 6))
	_garage_screen.add_child(info_card)

	var ic_hb := HBoxContainer.new()
	ic_hb.add_theme_constant_override("separation", 14)
	info_card.add_child(_pad_hv(ic_hb, 18, 12))

	_garage_badge_panel = PanelContainer.new()
	_garage_badge_panel.custom_minimum_size = Vector2(56, 56)
	_garage_badge_panel.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_garage_badge_lbl = Label.new()
	_garage_badge_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_garage_badge_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_garage_badge_lbl.add_theme_font_override("font", _font_display)
	_garage_badge_lbl.add_theme_font_size_override("font_size", 28)
	_garage_badge_panel.add_child(_garage_badge_lbl)
	ic_hb.add_child(_garage_badge_panel)

	var ic_vb := VBoxContainer.new()
	ic_vb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	ic_vb.add_theme_constant_override("separation", 4)
	ic_hb.add_child(ic_vb)

	var title_row := HBoxContainer.new()
	title_row.add_theme_constant_override("separation", 10)
	ic_vb.add_child(title_row)

	_garage_card_title = Label.new()
	_garage_card_title.text = "Four"
	_garage_card_title.add_theme_font_override("font", _font_display)
	_garage_card_title.add_theme_font_size_override("font_size", 24)
	_garage_card_title.add_theme_color_override("font_color", Color("#0F172A"))
	title_row.add_child(_garage_card_title)

	var wheels_pill := PanelContainer.new()
	wheels_pill.add_theme_stylebox_override("panel", _make_pill_flat(Color("#FEF3C7"), 12))
	_garage_card_wheels_lbl = Label.new()
	_garage_card_wheels_lbl.text = "4-Wheel Rally Kart"
	_garage_card_wheels_lbl.add_theme_font_override("font", _font_body_bold)
	_garage_card_wheels_lbl.add_theme_font_size_override("font_size", 13)
	_garage_card_wheels_lbl.add_theme_color_override("font_color", Color("#B45309"))
	wheels_pill.add_child(_pad_hv(_garage_card_wheels_lbl, 10, 3))
	title_row.add_child(wheels_pill)

	_garage_card_quote = Label.new()
	_garage_card_quote.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_garage_card_quote.custom_minimum_size = Vector2(300, 0)
	_garage_card_quote.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_garage_card_quote.add_theme_font_override("font", _font_body)
	_garage_card_quote.add_theme_font_size_override("font_size", 14)
	_garage_card_quote.add_theme_color_override("font_color", Color("#475569"))
	ic_vb.add_child(_garage_card_quote)

	var ab_row := HBoxContainer.new()
	ic_vb.add_child(ab_row)
	_garage_ability_pill_panel = PanelContainer.new()
	_garage_ability_pill_lbl = Label.new()
	_garage_ability_pill_lbl.add_theme_font_override("font", _font_display_med)
	_garage_ability_pill_lbl.add_theme_font_size_override("font_size", 13)
	_garage_ability_pill_lbl.add_theme_color_override("font_color", Color("#FFFFFF"))
	_garage_ability_pill_panel.add_child(_pad_hv(_garage_ability_pill_lbl, 10, 3))
	ab_row.add_child(_garage_ability_pill_panel)

	_garage_card_power_desc = Label.new()
	_garage_card_power_desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_garage_card_power_desc.custom_minimum_size = Vector2(300, 0)
	_garage_card_power_desc.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_garage_card_power_desc.add_theme_font_override("font", _font_body_bold)
	_garage_card_power_desc.add_theme_font_size_override("font_size", 13)
	_garage_card_power_desc.add_theme_color_override("font_color", Color("#1E293B"))
	ic_vb.add_child(_garage_card_power_desc)

	# Top-Right: Interactive Tour Pills (Count Blocks!, Wheels!, Shape Shift!)
	var tr_vb := VBoxContainer.new()
	tr_vb.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tr_vb.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	tr_vb.offset_right = -20
	tr_vb.offset_left = -350
	tr_vb.offset_top = 18
	tr_vb.add_theme_constant_override("separation", 8)
	_garage_screen.add_child(tr_vb)

	var tour_hb := HBoxContainer.new()
	tour_hb.alignment = BoxContainer.ALIGNMENT_END
	tour_hb.add_theme_constant_override("separation", 10)
	tr_vb.add_child(tour_hb)

	var cb_btn := Button.new()
	cb_btn.text = "Count Blocks!"
	cb_btn.custom_minimum_size = Vector2(150, 50)
	cb_btn.focus_mode = Control.FOCUS_ALL
	cb_btn.add_theme_font_override("font", _font_display)
	cb_btn.add_theme_font_size_override("font_size", 17)
	cb_btn.add_theme_color_override("font_color", Color("#1E293B"))
	_apply_toy_btn_states(cb_btn, Color("#FACC15"), Color("#FFFFFF"), 18, 3, 5)
	cb_btn.pressed.connect(func() -> void: garage_count_blocks_pressed.emit())
	tour_hb.add_child(cb_btn)
	_garage_cb_btn = cb_btn

	var cw_btn := _make_white_pill_button("Wheels!", 17, Vector2(114, 50), true)
	cw_btn.pressed.connect(func() -> void: garage_count_wheels_pressed.emit())
	tour_hb.add_child(cw_btn)
	_garage_cw_btn = cw_btn

	var row2_hb := HBoxContainer.new()
	row2_hb.alignment = BoxContainer.ALIGNMENT_END
	row2_hb.add_theme_constant_override("separation", 10)
	tr_vb.add_child(row2_hb)

	_garage_array_btn = _make_white_pill_button("Shape Shift", 15, Vector2(148, 42), true)
	_garage_array_btn.pressed.connect(func() -> void: garage_array_shift_pressed.emit())
	row2_hb.add_child(_garage_array_btn)

	_garage_tour_panel = PanelContainer.new()
	_garage_tour_panel.add_theme_stylebox_override("panel", _make_toy_tile_style(Color("#FACC15"), Color("#FFFFFF"), 16, 2, 4))
	_garage_tour_panel.visible = false
	_garage_tour_lbl = Label.new()
	_garage_tour_lbl.add_theme_font_override("font", _font_display)
	_garage_tour_lbl.add_theme_font_size_override("font_size", 18)
	_garage_tour_lbl.add_theme_color_override("font_color", Color("#1E293B"))
	_garage_tour_panel.add_child(_pad_hv(_garage_tour_lbl, 14, 6))
	row2_hb.add_child(_garage_tour_panel)

	# Bottom Garage Dock: [1-10 | 11-20] Tab + White Horizontal Racer Tray + Green RACE! CTA
	var bot_vb := VBoxContainer.new()
	bot_vb.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	bot_vb.offset_left = 24
	bot_vb.offset_right = -24
	bot_vb.offset_top = -172
	bot_vb.offset_bottom = -18
	bot_vb.alignment = BoxContainer.ALIGNMENT_END
	bot_vb.add_theme_constant_override("separation", 8)
	bot_vb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_garage_screen.add_child(bot_vb)

	# 1–10 / 11–20 Pill Switcher
	var tab_row := HBoxContainer.new()
	tab_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bot_vb.add_child(tab_row)

	var tab_panel := PanelContainer.new()
	tab_panel.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 20, 2, 4))
	tab_row.add_child(tab_panel)

	var tab_hb := HBoxContainer.new()
	tab_hb.add_theme_constant_override("separation", 4)
	tab_panel.add_child(_pad_hv(tab_hb, 5, 4))

	_garage_tab_1_10 = Button.new()
	_garage_tab_1_10.text = "1 – 10"
	_garage_tab_1_10.custom_minimum_size = Vector2(88, 32)
	_garage_tab_1_10.focus_mode = Control.FOCUS_ALL
	_garage_tab_1_10.add_theme_font_override("font", _font_display)
	_garage_tab_1_10.add_theme_font_size_override("font_size", 15)
	_garage_tab_1_10.pressed.connect(func() -> void:
		_garage_page = 0
		_rebuild_garage_dock_buttons()
	)
	tab_hb.add_child(_garage_tab_1_10)

	_garage_tab_11_20 = Button.new()
	_garage_tab_11_20.text = "11 – 20"
	_garage_tab_11_20.custom_minimum_size = Vector2(88, 32)
	_garage_tab_11_20.focus_mode = Control.FOCUS_ALL
	_garage_tab_11_20.add_theme_font_override("font", _font_display)
	_garage_tab_11_20.add_theme_font_size_override("font_size", 15)
	_garage_tab_11_20.pressed.connect(func() -> void:
		_garage_page = 1
		_rebuild_garage_dock_buttons()
	)
	tab_hb.add_child(_garage_tab_11_20)
	_garage_tab_1_10.focus_neighbor_right = _garage_tab_1_10.get_path_to(_garage_tab_11_20)
	_garage_tab_11_20.focus_neighbor_left = _garage_tab_11_20.get_path_to(_garage_tab_1_10)

	# Bottom Row: White 10-Tile Tray + Big Green RACE! Button
	var dock_outer := HBoxContainer.new()
	dock_outer.add_theme_constant_override("separation", 14)
	bot_vb.add_child(dock_outer)

	var tray := PanelContainer.new()
	tray.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	tray.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 24, 2, 6))
	dock_outer.add_child(tray)

	_garage_dock_row = HBoxContainer.new()
	_garage_dock_row.add_theme_constant_override("separation", 6)
	tray.add_child(_pad_hv(_garage_dock_row, 10, 10))

	var race_b := Button.new()
	race_b.text = "RACE!"
	race_b.custom_minimum_size = Vector2(156, 88)
	race_b.focus_mode = Control.FOCUS_ALL
	race_b.add_theme_font_override("font", _font_display)
	race_b.add_theme_font_size_override("font_size", 28)
	race_b.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(race_b, Color("#34C759"), Color("#FFFFFF"), 24, 4, 6)
	race_b.pressed.connect(func() -> void: play_pressed.emit())
	dock_outer.add_child(race_b)
	_garage_race_btn = race_b

	# Wire Garage top-bar focus neighbors
	_garage_back_btn.focus_neighbor_right = _garage_back_btn.get_path_to(_garage_cb_btn)
	_garage_back_btn.focus_neighbor_bottom = _garage_back_btn.get_path_to(_garage_tab_1_10)
	_garage_cb_btn.focus_neighbor_left = _garage_cb_btn.get_path_to(_garage_back_btn)
	_garage_cb_btn.focus_neighbor_right = _garage_cb_btn.get_path_to(_garage_cw_btn)
	_garage_cb_btn.focus_neighbor_bottom = _garage_cb_btn.get_path_to(_garage_array_btn)
	_garage_cw_btn.focus_neighbor_left = _garage_cw_btn.get_path_to(_garage_cb_btn)
	_garage_cw_btn.focus_neighbor_bottom = _garage_cw_btn.get_path_to(_garage_array_btn)
	_garage_array_btn.focus_neighbor_top = _garage_array_btn.get_path_to(_garage_cb_btn)
	_garage_array_btn.focus_neighbor_bottom = _garage_array_btn.get_path_to(_garage_race_btn)
	_garage_race_btn.focus_neighbor_top = _garage_race_btn.get_path_to(_garage_array_btn)

	_rebuild_garage_dock_buttons()


func _rebuild_garage_dock_buttons() -> void:
	_clear_hbox(_garage_dock_row)
	_garage_racer_btns.clear()

	var start_id: int = 1 if _garage_page == 0 else 11
	var ordered_btns: Array[Button] = []
	for id_val in range(start_id, start_id + 10):
		var spec: Dictionary = _get_spec_safe(id_val)
		var b := Button.new()
		b.text = "%d\n%s" % [id_val, str(spec.get("name", str(id_val)))]
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.custom_minimum_size = Vector2(62, 70)
		b.focus_mode = Control.FOCUS_ALL
		b.add_theme_font_override("font", _font_display)
		b.add_theme_font_size_override("font_size", 15)
		var rid: int = id_val
		b.pressed.connect(func() -> void: garage_racer_selected.emit(rid))
		_garage_dock_row.add_child(b)
		_garage_racer_btns[rid] = b
		ordered_btns.append(b)

	# Wire left/right/top focus chain across the 10 dock tiles and RACE! button
	for bi in range(ordered_btns.size()):
		var cur_b: Button = ordered_btns[bi]
		if bi > 0:
			cur_b.focus_neighbor_left = cur_b.get_path_to(ordered_btns[bi - 1])
		if bi + 1 < ordered_btns.size():
			cur_b.focus_neighbor_right = cur_b.get_path_to(ordered_btns[bi + 1])
		elif is_instance_valid(_garage_race_btn):
			cur_b.focus_neighbor_right = cur_b.get_path_to(_garage_race_btn)
			_garage_race_btn.focus_neighbor_left = _garage_race_btn.get_path_to(cur_b)
		if is_instance_valid(_garage_tab_1_10) and is_instance_valid(_garage_tab_11_20):
			var tab_target: Button = _garage_tab_1_10 if bi < 5 else _garage_tab_11_20
			cur_b.focus_neighbor_top = cur_b.get_path_to(tab_target)
	if not ordered_btns.is_empty():
		if is_instance_valid(_garage_tab_1_10):
			_garage_tab_1_10.focus_neighbor_bottom = _garage_tab_1_10.get_path_to(ordered_btns[0])
		if is_instance_valid(_garage_tab_11_20):
			_garage_tab_11_20.focus_neighbor_bottom = _garage_tab_11_20.get_path_to(ordered_btns[mini(5, ordered_btns.size() - 1)])

	_refresh_garage_selection_styles()


func _refresh_garage_selection_styles() -> void:
	if is_instance_valid(_garage_tab_1_10) and is_instance_valid(_garage_tab_11_20):
		_style_segment_btn(_garage_tab_1_10, _garage_page == 0)
		_style_segment_btn(_garage_tab_11_20, _garage_page == 1)

	for id_key in _garage_racer_btns.keys():
		var rid: int = int(id_key)
		var btn: Button = _garage_racer_btns[id_key] as Button
		var spec: Dictionary = _get_spec_safe(rid)
		var sc: Color = _to_color(spec.get("primary_color", Color("#475569")))
		var is_sel: bool = (rid == selected_racer)
		var is_light: bool = sc.get_luminance() > 0.72
		var border_col: Color = Color("#F59E0B") if is_sel else (Color("#E53935") if rid in [10, 11] else Color("#FFFFFF"))
		var bw: int = 4 if is_sel else 2
		_apply_toy_btn_states(btn, sc, border_col, 16, bw, 4)
		btn.add_theme_stylebox_override("hover", _make_toy_tile_style(sc.lightened(0.10), Color("#F59E0B"), 16, 3, 4))
		btn.add_theme_color_override("font_color", Color("#1E293B") if is_light else Color("#FFFFFF"))
		btn.add_theme_color_override("font_hover_color", Color("#1E293B") if is_light else Color("#FFFFFF"))


# ---------------------------------------------------------------------------
# Race HUD (matches Web bright white floating pills!)
# ---------------------------------------------------------------------------

func _build_race_hud() -> void:
	_race_hud = Control.new()
	_race_hud.set_anchors_preset(Control.PRESET_FULL_RECT)
	_race_hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_race_hud)

	_speed_lines = SpeedLinesOverlay.new()
	_race_hud.add_child(_speed_lines)

	# Top-Left: Crisp White Player Card + Stars Pill + Power Pill
	var tl_vb := VBoxContainer.new()
	tl_vb.set_anchors_preset(Control.PRESET_TOP_LEFT)
	tl_vb.offset_left = 18
	tl_vb.offset_top = 16
	tl_vb.add_theme_constant_override("separation", 8)
	tl_vb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_race_hud.add_child(tl_vb)

	var tl_row := HBoxContainer.new()
	tl_row.add_theme_constant_override("separation", 10)
	tl_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tl_vb.add_child(tl_row)

	var p1_card := PanelContainer.new()
	p1_card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 20, 2, 5))
	tl_row.add_child(p1_card)

	var p1_hb := HBoxContainer.new()
	p1_hb.add_theme_constant_override("separation", 10)
	p1_card.add_child(_pad_hv(p1_hb, 12, 8))

	_hud_p1_tile = PanelContainer.new()
	_hud_p1_tile.custom_minimum_size = Vector2(44, 44)
	_hud_p1_tile_lbl = Label.new()
	_hud_p1_tile_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_hud_p1_tile_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_hud_p1_tile_lbl.add_theme_font_override("font", _font_display)
	_hud_p1_tile_lbl.add_theme_font_size_override("font_size", 24)
	_hud_p1_tile.add_child(_hud_p1_tile_lbl)
	p1_hb.add_child(_hud_p1_tile)

	var p1_txt_vb := VBoxContainer.new()
	p1_txt_vb.alignment = BoxContainer.ALIGNMENT_CENTER
	p1_hb.add_child(p1_txt_vb)

	_hud_p1_name = Label.new()
	_hud_p1_name.text = "4 FOUR"
	_hud_p1_name.add_theme_font_override("font", _font_display)
	_hud_p1_name.add_theme_font_size_override("font_size", 20)
	_hud_p1_name.add_theme_color_override("font_color", Color("#0F172A"))
	p1_txt_vb.add_child(_hud_p1_name)

	_hud_p1_wheels = Label.new()
	_hud_p1_wheels.text = "4 Wheels  •  0 Blobs"
	_hud_p1_wheels.add_theme_font_override("font", _font_body_bold)
	_hud_p1_wheels.add_theme_font_size_override("font_size", 12)
	_hud_p1_wheels.add_theme_color_override("font_color", Color("#0284C7"))
	p1_txt_vb.add_child(_hud_p1_wheels)

	# Stars Pill right beside P1 badge
	var star_card := PanelContainer.new()
	star_card.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	star_card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 20, 2, 5))
	tl_row.add_child(star_card)

	_hud_stars_lbl = Label.new()
	_hud_stars_lbl.text = "★ 0"
	_hud_stars_lbl.add_theme_font_override("font", _font_display)
	_hud_stars_lbl.add_theme_font_size_override("font_size", 20)
	_hud_stars_lbl.add_theme_color_override("font_color", Color("#F59E0B"))
	star_card.add_child(_pad_hv(_hud_stars_lbl, 14, 10))

	# Active Power Pill right underneath P1 badge (matches Web!)
	var pow_vb := VBoxContainer.new()
	pow_vb.add_theme_constant_override("separation", 4)
	tl_vb.add_child(pow_vb)

	_hud_power_btn = Button.new()
	_hud_power_btn.text = "⚡ Power"
	_hud_power_btn.custom_minimum_size = Vector2(246, 38)
	_hud_power_btn.focus_mode = Control.FOCUS_NONE
	_hud_power_btn.add_theme_font_override("font", _font_display_med)
	_hud_power_btn.add_theme_font_size_override("font_size", 14)
	_hud_power_btn.add_theme_color_override("font_color", Color("#1E293B"))
	_hud_power_btn.add_theme_stylebox_override("normal", _make_white_card_style(Color("#E2E8F0"), 18, 2, 4))
	_hud_power_btn.pressed.connect(func() -> void: active_power_clicked.emit())
	pow_vb.add_child(_hud_power_btn)

	_hud_power_bar = ProgressBar.new()
	_hud_power_bar.show_percentage = false
	_hud_power_bar.custom_minimum_size = Vector2(246, 8)
	pow_vb.add_child(_hud_power_bar)

	_hud_p2_pill = PanelContainer.new()
	_hud_p2_pill.add_theme_stylebox_override("panel", _make_white_card_style(Color("#38BDF8"), 14, 2, 3))
	_hud_p2_pill.visible = false
	_hud_p2_lbl = Label.new()
	_hud_p2_lbl.add_theme_font_override("font", _font_display)
	_hud_p2_lbl.add_theme_font_size_override("font_size", 14)
	_hud_p2_lbl.add_theme_color_override("font_color", Color("#0369A1"))
	_hud_p2_pill.add_child(_pad_hv(_hud_p2_lbl, 10, 4))
	tl_vb.add_child(_hud_p2_pill)

	# Top-Center: White Progress Track Pill with Golden Place Pill (matches Web!)
	var tc_vb := VBoxContainer.new()
	tc_vb.set_anchors_preset(Control.PRESET_CENTER_TOP)
	tc_vb.offset_left = -185
	tc_vb.offset_right = 185
	tc_vb.offset_top = 16
	tc_vb.add_theme_constant_override("separation", 6)
	tc_vb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_race_hud.add_child(tc_vb)

	var prog_card := PanelContainer.new()
	prog_card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 24, 2, 5))
	tc_vb.add_child(prog_card)

	var pr_hb := HBoxContainer.new()
	pr_hb.add_theme_constant_override("separation", 12)
	prog_card.add_child(_pad_hv(pr_hb, 12, 8))

	var place_pill := PanelContainer.new()
	place_pill.add_theme_stylebox_override("panel", _make_toy_tile_style(Color("#FACC15"), Color("#F59E0B"), 16, 2, 3))
	_hud_place_lbl = Label.new()
	_hud_place_lbl.text = "10th / 10"
	_hud_place_lbl.add_theme_font_override("font", _font_display)
	_hud_place_lbl.add_theme_font_size_override("font_size", 16)
	_hud_place_lbl.add_theme_color_override("font_color", Color("#1E293B"))
	place_pill.add_child(_pad_hv(_hud_place_lbl, 12, 3))
	pr_hb.add_child(place_pill)

	_hud_progress_bar = ProgressBar.new()
	_hud_progress_bar.show_percentage = false
	_hud_progress_bar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_hud_progress_bar.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_hud_progress_bar.custom_minimum_size = Vector2(0, 14)
	pr_hb.add_child(_hud_progress_bar)

	var flag_lbl := Label.new()
	flag_lbl.text = "⚑"
	flag_lbl.add_theme_font_override("font", _font_display)
	flag_lbl.add_theme_font_size_override("font_size", 20)
	flag_lbl.add_theme_color_override("font_color", Color("#1E293B"))
	pr_hb.add_child(flag_lbl)

	# Subtle floating white commentary pill
	var comm_center := CenterContainer.new()
	comm_center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tc_vb.add_child(comm_center)
	_hud_commentary_panel = PanelContainer.new()
	_hud_commentary_panel.add_theme_stylebox_override("panel", _make_pill_flat(Color(1, 1, 1, 0.90), 14))
	_hud_commentary_lbl = Label.new()
	_hud_commentary_lbl.text = "Go! Go! Go!"
	_hud_commentary_lbl.add_theme_font_override("font", _font_body_bold)
	_hud_commentary_lbl.add_theme_font_size_override("font_size", 14)
	_hud_commentary_lbl.add_theme_color_override("font_color", Color("#1E293B"))
	_hud_commentary_panel.add_child(_pad_hv(_hud_commentary_lbl, 14, 4))
	comm_center.add_child(_hud_commentary_panel)

	# Top-Right: Crisp White Square Action Buttons (Photo, Home, Settings/Pause)
	var tr_hb := HBoxContainer.new()
	tr_hb.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tr_hb.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	tr_hb.offset_right = -18
	tr_hb.offset_left = -200
	tr_hb.offset_top = 16
	tr_hb.alignment = BoxContainer.ALIGNMENT_END
	tr_hb.add_theme_constant_override("separation", 8)
	_race_hud.add_child(tr_hb)

	var photo_b := _make_white_pill_button("📷", 20, Vector2(50, 50))
	photo_b.pressed.connect(func() -> void: photo_mode_toggled.emit(true))
	tr_hb.add_child(photo_b)

	var home_b := _make_white_pill_button("🏠", 20, Vector2(50, 50))
	home_b.pressed.connect(func() -> void: quit_to_title_pressed.emit())
	tr_hb.add_child(home_b)

	var pause_b := _make_white_pill_button("⚙", 22, Vector2(50, 50))
	pause_b.pressed.connect(func() -> void: pause_toggled.emit(true))
	tr_hb.add_child(pause_b)

	# Bottom-Left: Drift Turbo Indicator
	_hud_drift_pill = PanelContainer.new()
	_hud_drift_pill.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	_hud_drift_pill.offset_left = 20
	_hud_drift_pill.offset_bottom = -20
	_hud_drift_pill.offset_top = -62
	_hud_drift_pill.visible = false
	_hud_drift_lbl = Label.new()
	_hud_drift_lbl.add_theme_font_override("font", _font_display)
	_hud_drift_lbl.add_theme_font_size_override("font_size", 18)
	_hud_drift_lbl.add_theme_color_override("font_color", Color("#FFFFFF"))
	_hud_drift_pill.add_child(_pad_hv(_hud_drift_lbl, 16, 6))
	_race_hud.add_child(_hud_drift_pill)

	# Bottom-Center: Controls Hint Pill (matches Web & updates dynamically for Gamepad!)
	var hint_panel := PanelContainer.new()
	hint_panel.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	hint_panel.offset_left = -215
	hint_panel.offset_right = 215
	hint_panel.offset_bottom = -16
	hint_panel.offset_top = -48
	hint_panel.add_theme_stylebox_override("panel", _make_pill_flat(Color(1, 1, 1, 0.88), 16))
	hint_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_race_hud.add_child(hint_panel)
	_hud_controls_hint_lbl = Label.new()
	_hud_controls_hint_lbl.text = "← → Steer  •  SPACE Jump  •  SHIFT Drift  •  E Power"
	_hud_controls_hint_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_hud_controls_hint_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_hud_controls_hint_lbl.add_theme_font_override("font", _font_body_bold)
	_hud_controls_hint_lbl.add_theme_font_size_override("font_size", 12)
	_hud_controls_hint_lbl.add_theme_color_override("font_color", Color("#334155"))
	hint_panel.add_child(_pad_hv(_hud_controls_hint_lbl, 12, 4))

	# Bottom-Right: White Speed Pill + Crisp Vector Minimap Card
	var br_hb := HBoxContainer.new()
	br_hb.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	br_hb.offset_right = -18
	br_hb.offset_left = -290
	br_hb.offset_bottom = -18
	br_hb.offset_top = -186
	br_hb.alignment = BoxContainer.ALIGNMENT_END
	br_hb.add_theme_constant_override("separation", 10)
	_race_hud.add_child(br_hb)

	var spd_panel := PanelContainer.new()
	spd_panel.size_flags_vertical = Control.SIZE_SHRINK_END
	spd_panel.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 18, 2, 4))
	br_hb.add_child(spd_panel)
	_hud_speed_lbl = Label.new()
	_hud_speed_lbl.text = "0 km/h"
	_hud_speed_lbl.add_theme_font_override("font", _font_display)
	_hud_speed_lbl.add_theme_font_size_override("font_size", 18)
	_hud_speed_lbl.add_theme_color_override("font_color", Color("#0F172A"))
	spd_panel.add_child(_pad_hv(_hud_speed_lbl, 14, 8))

	var mm_panel := PanelContainer.new()
	mm_panel.custom_minimum_size = Vector2(138, 162)
	mm_panel.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 20, 2, 5))
	br_hb.add_child(mm_panel)
	_minimap = MinimapWidget.new()
	_minimap.custom_minimum_size = Vector2(126, 150)
	mm_panel.add_child(_pad_hv(_minimap, 6, 6))

	# Animated Colored-Tile Math Drama Equation Card (Top-Center below progress bar)
	var drama_center := CenterContainer.new()
	drama_center.set_anchors_preset(Control.PRESET_CENTER_TOP)
	drama_center.offset_left = -280
	drama_center.offset_right = 280
	drama_center.offset_top = 80
	drama_center.z_index = 5
	drama_center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(drama_center)

	_drama_banner = PanelContainer.new()
	_drama_banner_sb = _make_white_card_style(Color("#F59E0B"), 26, 4, 6)
	_drama_banner.add_theme_stylebox_override("panel", _drama_banner_sb)
	_drama_banner.visible = false
	_drama_banner.mouse_filter = Control.MOUSE_FILTER_IGNORE
	drama_center.add_child(_drama_banner)

	var dvb := VBoxContainer.new()
	dvb.alignment = BoxContainer.ALIGNMENT_CENTER
	dvb.add_theme_constant_override("separation", 6)
	_drama_banner.add_child(_pad_hv(dvb, 22, 12))

	_drama_tiles_hb = HBoxContainer.new()
	_drama_tiles_hb.alignment = BoxContainer.ALIGNMENT_CENTER
	_drama_tiles_hb.add_theme_constant_override("separation", 6)
	dvb.add_child(_drama_tiles_hb)

	# Pre-allocate reusable pooled banner & equation tile widgets (zero runtime node churn!)
	_drama_pool_pill = PanelContainer.new()
	_drama_pool_pill_sb = _make_toy_tile_style(Color("#22C55E"), Color("#FFFFFF"), 18, 2, 4)
	_drama_pool_pill.add_theme_stylebox_override("panel", _drama_pool_pill_sb)
	_drama_pool_pill_lbl = Label.new()
	_drama_pool_pill_lbl.add_theme_font_override("font", _font_display)
	_drama_pool_pill_lbl.add_theme_font_size_override("font_size", 28)
	_drama_pool_pill_lbl.add_theme_color_override("font_color", Color("#FFFFFF"))
	_drama_pool_pill.add_child(_pad_hv(_drama_pool_pill_lbl, 18, 6))
	_drama_pool_pill.visible = false
	_drama_tiles_hb.add_child(_drama_pool_pill)

	_drama_pool_left = PanelContainer.new()
	_drama_pool_left.custom_minimum_size = Vector2(54, 54)
	_drama_pool_left_sb = _make_toy_tile_style(Color("#43A047"), Color("#2E7D32"), 14, 3, 4)
	_drama_pool_left.add_theme_stylebox_override("panel", _drama_pool_left_sb)
	_drama_pool_left_lbl = Label.new()
	_drama_pool_left_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_drama_pool_left_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_drama_pool_left_lbl.add_theme_font_override("font", _font_display)
	_drama_pool_left_lbl.add_theme_font_size_override("font_size", 28)
	_drama_pool_left.add_child(_drama_pool_left_lbl)
	_drama_pool_left.visible = false
	_drama_tiles_hb.add_child(_drama_pool_left)

	_drama_pool_op = Label.new()
	_drama_pool_op.text = " + "
	_drama_pool_op.add_theme_font_override("font", _font_display)
	_drama_pool_op.add_theme_font_size_override("font_size", 36)
	_drama_pool_op.add_theme_color_override("font_color", Color("#22C55E"))
	_drama_pool_op.visible = false
	_drama_tiles_hb.add_child(_drama_pool_op)

	_drama_pool_right = PanelContainer.new()
	_drama_pool_right.custom_minimum_size = Vector2(54, 54)
	_drama_pool_right_sb = _make_toy_tile_style(Color("#29B6F6"), Color("#0284C7"), 14, 3, 4)
	_drama_pool_right.add_theme_stylebox_override("panel", _drama_pool_right_sb)
	_drama_pool_right_lbl = Label.new()
	_drama_pool_right_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_drama_pool_right_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_drama_pool_right_lbl.add_theme_font_override("font", _font_display)
	_drama_pool_right_lbl.add_theme_font_size_override("font_size", 28)
	_drama_pool_right.add_child(_drama_pool_right_lbl)
	_drama_pool_right.visible = false
	_drama_tiles_hb.add_child(_drama_pool_right)

	_drama_pool_eq = Label.new()
	_drama_pool_eq.text = " = "
	_drama_pool_eq.add_theme_font_override("font", _font_display)
	_drama_pool_eq.add_theme_font_size_override("font_size", 36)
	_drama_pool_eq.add_theme_color_override("font_color", Color("#334155"))
	_drama_pool_eq.visible = false
	_drama_tiles_hb.add_child(_drama_pool_eq)

	_drama_pool_res = PanelContainer.new()
	_drama_pool_res.custom_minimum_size = Vector2(60, 60)
	_drama_pool_res_sb = _make_toy_tile_style(Color("#FACC15"), Color("#F59E0B"), 14, 3, 4)
	_drama_pool_res.add_theme_stylebox_override("panel", _drama_pool_res_sb)
	_drama_pool_res_lbl = Label.new()
	_drama_pool_res_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_drama_pool_res_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_drama_pool_res_lbl.add_theme_font_override("font", _font_display)
	_drama_pool_res_lbl.add_theme_font_size_override("font_size", 32)
	_drama_pool_res.add_child(_drama_pool_res_lbl)
	_drama_pool_res.visible = false
	_drama_tiles_hb.add_child(_drama_pool_res)

	_drama_pool_q = PanelContainer.new()
	_drama_pool_q.custom_minimum_size = Vector2(58, 58)
	_drama_pool_q.add_theme_stylebox_override("panel", _make_toy_tile_style(Color("#FEF3C7"), Color("#F59E0B"), 16, 3, 4))
	var q_lbl := Label.new()
	q_lbl.text = "?"
	q_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	q_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	q_lbl.add_theme_font_override("font", _font_display)
	q_lbl.add_theme_font_size_override("font_size", 32)
	q_lbl.add_theme_color_override("font_color", Color("#D97706"))
	_drama_pool_q.add_child(q_lbl)
	_drama_pool_q.visible = false
	_drama_tiles_hb.add_child(_drama_pool_q)

	_drama_sub_lbl = Label.new()
	_drama_sub_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_drama_sub_lbl.add_theme_font_override("font", _font_display_med)
	_drama_sub_lbl.add_theme_font_size_override("font_size", 16)
	_drama_sub_lbl.add_theme_color_override("font_color", Color("#475569"))
	dvb.add_child(_drama_sub_lbl)


# ---------------------------------------------------------------------------
# Right-Side White Slide-Over Settings Drawer (matches Web Settings!)
# ---------------------------------------------------------------------------

func _build_settings_drawer() -> void:
	_settings_drawer = Control.new()
	_settings_drawer.set_anchors_preset(Control.PRESET_FULL_RECT)
	_settings_drawer.mouse_filter = Control.MOUSE_FILTER_STOP
	_settings_drawer.visible = false
	_root.add_child(_settings_drawer)

	# Click-outside dim backdrop
	_settings_dim = Button.new()
	_settings_dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	_settings_dim.flat = true
	_settings_dim.focus_mode = Control.FOCUS_NONE
	var dim_sb := StyleBoxFlat.new()
	dim_sb.bg_color = Color(0.05, 0.11, 0.20, 0.44)
	_settings_dim.add_theme_stylebox_override("normal", dim_sb)
	_settings_dim.add_theme_stylebox_override("hover", dim_sb)
	_settings_dim.add_theme_stylebox_override("pressed", dim_sb)
	_settings_dim.pressed.connect(func() -> void: _close_settings_and_save())
	_settings_drawer.add_child(_settings_dim)

	# Crisp White Slide-Over Drawer on Right
	_settings_card = PanelContainer.new()
	_settings_card.set_anchors_preset(Control.PRESET_RIGHT_WIDE)
	_settings_card.offset_left = -456
	_settings_card.offset_right = -14
	_settings_card.offset_top = 14
	_settings_card.offset_bottom = -14
	_settings_card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 28, 2, 0))
	_settings_drawer.add_child(_settings_card)

	var outer_vb := VBoxContainer.new()
	outer_vb.add_theme_constant_override("separation", 12)
	_settings_card.add_child(_pad_hv(outer_vb, 20, 12))

	# Drawer Header
	var hdr_hb := HBoxContainer.new()
	hdr_hb.add_theme_constant_override("separation", 8)
	outer_vb.add_child(hdr_hb)

	var hdr := Label.new()
	hdr.text = "Rally Settings"
	hdr.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hdr.add_theme_font_override("font", _font_display)
	hdr.add_theme_font_size_override("font_size", 24)
	hdr.add_theme_color_override("font_color", Color("#0F172A"))
	hdr_hb.add_child(hdr)

	_settings_min_btn = _make_white_pill_button("—", 16, Vector2(40, 40), true)
	_settings_min_btn.tooltip_text = "Minimize Window [M]"
	_settings_min_btn.pressed.connect(func() -> void: set_settings_minimized(not _settings_minimized))
	hdr_hb.add_child(_settings_min_btn)

	var x_btn := _make_white_pill_button("✕", 18, Vector2(40, 40), true)
	x_btn.pressed.connect(func() -> void: _close_settings_and_save())
	hdr_hb.add_child(x_btn)
	_settings_close_btn = x_btn
	_settings_min_btn.focus_neighbor_right = _settings_min_btn.get_path_to(_settings_close_btn)
	_settings_close_btn.focus_neighbor_left = _settings_close_btn.get_path_to(_settings_min_btn)

	# Sticky 6-Tab Navigation Bar (Race | Math | World | Sound | Controls | Progress)
	const SETTINGS_TABS := [
		["race", "Race"],
		["math", "Math"],
		["world", "World"],
		["sound", "Sound"],
		["controls", "Controls"],
		["progress", "Progress"],
	]
	var tab_track := PanelContainer.new()
	tab_track.add_theme_stylebox_override("panel", _make_pill_flat(Color("#EEF4FB"), 16))
	outer_vb.add_child(tab_track)

	var tab_hb := HBoxContainer.new()
	tab_hb.add_theme_constant_override("separation", 3)
	tab_track.add_child(_pad_hv(tab_hb, 3, 4))

	_settings_tab_btns.clear()
	_settings_tab_panels.clear()
	var prev_tb: Button = null
	for td in SETTINGS_TABS:
		var tab_id: String = str(td[0])
		var tab_label: String = str(td[1])
		var tb := Button.new()
		tb.text = tab_label
		tb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		tb.custom_minimum_size = Vector2(0, 34)
		tb.focus_mode = Control.FOCUS_ALL
		tb.add_theme_font_override("font", _font_display_med)
		tb.add_theme_font_size_override("font_size", 11)
		tb.pressed.connect(func() -> void: set_settings_tab(tab_id))
		tab_hb.add_child(tb)
		if is_instance_valid(prev_tb):
			prev_tb.focus_neighbor_right = prev_tb.get_path_to(tb)
			tb.focus_neighbor_left = tb.get_path_to(prev_tb)
		tb.focus_neighbor_top = tb.get_path_to(_settings_close_btn)
		prev_tb = tb
		_settings_tab_btns[tab_id] = tb
	if _settings_tab_btns.has("race"):
		_settings_close_btn.focus_neighbor_bottom = _settings_close_btn.get_path_to(_settings_tab_btns["race"] as Button)

	_settings_scroll = ScrollContainer.new()
	_settings_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_settings_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	outer_vb.add_child(_settings_scroll)

	var list := VBoxContainer.new()
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_theme_constant_override("separation", 10)
	_settings_scroll.add_child(list)

	var tab_panels_order: Array[String] = ["race", "math", "world", "sound", "controls", "progress"]
	for tid in tab_panels_order:
		var panel_vb := VBoxContainer.new()
		panel_vb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		panel_vb.add_theme_constant_override("separation", 10)
		list.add_child(panel_vb)
		_settings_tab_panels[tid] = panel_vb

	var race_list: VBoxContainer = _settings_tab_panels["race"] as VBoxContainer
	var math_list: VBoxContainer = _settings_tab_panels["math"] as VBoxContainer
	var world_list: VBoxContainer = _settings_tab_panels["world"] as VBoxContainer
	var sound_list: VBoxContainer = _settings_tab_panels["sound"] as VBoxContainer
	var controls_list: VBoxContainer = _settings_tab_panels["controls"] as VBoxContainer
	var progress_list: VBoxContainer = _settings_tab_panels["progress"] as VBoxContainer

	# --- Tab 1: Race ---
	_add_setting_segmented(race_list, "Car Speed", "Pick a comfortable racing pace", "car_speed", ["slow", "normal", "fast"], ["Slow", "Normal", "Fast"])
	_add_setting_segmented(race_list, "Race Length", "Short sprints or epic mountain rallies", "race_length", ["short", "medium", "long"], ["Short", "Medium", "Long"])
	_add_setting_slider(race_list, "Number Magnetism", "How strongly glowing numbers pull toward you", "number_magnet_strength", 0.0, 100.0, 5.0, "%")
	_add_setting_toggle_seg(race_list, "Car Abilities & Powers", "Unique passive & active powers for each racer", "racer_abilities")
	_add_setting_toggle_seg(race_list, "Dramatic Slow-Mo", "Cinematic slow-motion block fly-on & fly-off", "dramatic_slow_mo")

	# --- Tab 2: Math ---
	_add_setting_segmented(math_list, "Education Level", "Tailors Explore Island puzzles & visual math by age", "education_level", ["explorer-2-4", "builder-4-6", "master-6-8"], ["Ages 2–4", "Ages 4–6", "Ages 6–8"])
	_add_setting_segmented(math_list, "Race Math Operations", "Choose addition/subtraction or all four ops", "race_math_ops", ["add-sub", "all-ops"], ["+ & − Only", "+ − × ÷ All"])
	_add_setting_segmented(math_list, "Counting Arches", "How Count & Cruise arches change your racer", "count_arch_behavior", ["off", "keep", "step-up", "transform"], ["Off", "Keep", "Step-Up", "Transform"])
	_add_setting_toggle_seg(math_list, "Split-Bumpers & Rocks", "Obstacles that pop off blocks on collision", "split_obstacles")
	_add_setting_slider(math_list, "Roaming 1s on Road", "How many friendly roaming Numberblock 1s drive", "roaming_ones_count", 0.0, 8.0, 1.0, "")
	_add_setting_slider(math_list, "Wandering Numbers (Explore)", "How many Numberblock friends roam Numberland Island", "explore_roaming_count", 0.0, 20.0, 1.0, "")
	_add_setting_segmented(math_list, "Explore Buddy Bumps", "What happens when you bump into wandering numbers", "explore_buddy_collision", ["combine", "ask", "bounce", "wave"], ["Combine (+)", "Ask [E]", "Bounce", "Wave Only"])

	# --- Tab 3: World ---
	_add_setting_segmented(world_list, "Course Track", "Mount Numberland, Switchback GP, or Sky Coaster", "course_layout", ["classic", "grand-prix", "coaster"], ["Classic", "Grand Prix", "Coaster"])
	_add_setting_segmented(world_list, "Atmosphere Theme", "Morning sun, golden Sunset, or Starlight GP", "atmosphere_theme", ["morning", "sunset", "starlight"], ["Morning", "Sunset", "Starlight"])
	_add_setting_segmented(world_list, "Track Weather", "Clear sunshine or wet sunshower road spray", "weather", ["clear", "sunshower"], ["Clear Sky", "Sunshower Wet"])
	_add_setting_segmented(world_list, "Graphics Quality", "Ultra = Full SDFGI + 4K Shadows + 4X MSAA (Default)", "quality_tier", ["balanced", "high", "ultra"], ["Balanced", "High", "Ultra (Max)"])
	_add_setting_toggle_seg(world_list, "FPS & Stutter Counter", "Show live FPS, frame time, 1% low & stutter spikes", "show_fps_overlay")

	# --- Tab 4: Sound ---
	var sound_card := _add_setting_card_shell(
		sound_list,
		"Sound Check",
		"Verify music, SFX chimes, and Numberblock voices anytime"
	)
	var sound_row := HBoxContainer.new()
	sound_row.add_theme_constant_override("separation", 8)
	sound_card.add_child(sound_row)

	_settings_sound_pill = PanelContainer.new()
	_settings_sound_pill.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_settings_sound_pill.add_theme_stylebox_override("panel", _make_pill_flat(Color("#DCFCE7"), 12))
	_settings_sound_status_lbl = Label.new()
	_settings_sound_status_lbl.text = "Checking audio..."
	_settings_sound_status_lbl.add_theme_font_override("font", _font_display_med)
	_settings_sound_status_lbl.add_theme_font_size_override("font_size", 12)
	_settings_sound_status_lbl.add_theme_color_override("font_color", Color("#166534"))
	_settings_sound_pill.add_child(_pad_hv(_settings_sound_status_lbl, 10, 6))
	sound_row.add_child(_settings_sound_pill)

	var test_snd_btn := Button.new()
	test_snd_btn.text = "🔊 Test Sound"
	test_snd_btn.custom_minimum_size = Vector2(126, 34)
	test_snd_btn.focus_mode = Control.FOCUS_NONE
	test_snd_btn.add_theme_font_override("font", _font_display_med)
	test_snd_btn.add_theme_font_size_override("font_size", 13)
	test_snd_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(test_snd_btn, Color("#0EA5E9"), Color("#FFFFFF"), 14, 2, 4)
	test_snd_btn.pressed.connect(func() -> void: test_sound_pressed.emit())
	sound_row.add_child(test_snd_btn)
	set_voice_clip_status(_settings_voice_count)

	_add_setting_toggle_seg(sound_list, "Music", "Cheerful rally music", "music_enabled")
	_add_setting_toggle_seg(sound_list, "Sound Effects", "Engine, boosts, pops & confetti SFX", "sfx_enabled")
	_add_setting_toggle_seg(sound_list, "Character Voices", "Numberblock counting & catchphrases", "voice_enabled")

	# --- Tab 5: Controls ---
	var ctrl_vb := _add_setting_card_shell(
		controls_list,
		"Game Controller (Stadia / Xbox / PS)",
		"Plug in USB-C or pair via Bluetooth — L1/R1 cycles settings tabs!"
	)
	_settings_ctrl_pill = PanelContainer.new()
	_settings_ctrl_pill.add_theme_stylebox_override("panel", _make_pill_flat(Color("#E2E8F0"), 12))
	_settings_ctrl_status_lbl = Label.new()
	_settings_ctrl_status_lbl.text = "Waiting for controller..."
	_settings_ctrl_status_lbl.add_theme_font_override("font", _font_display_med)
	_settings_ctrl_status_lbl.add_theme_font_size_override("font_size", 13)
	_settings_ctrl_status_lbl.add_theme_color_override("font_color", Color("#475569"))
	_settings_ctrl_pill.add_child(_pad_hv(_settings_ctrl_status_lbl, 12, 5))
	ctrl_vb.add_child(_settings_ctrl_pill)

	_settings_ctrl_live_lbl = Label.new()
	_settings_ctrl_live_lbl.text = "Plug in Stadia via USB-C or pair via Bluetooth (Stadia + Y), then press any button!"
	_settings_ctrl_live_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_settings_ctrl_live_lbl.custom_minimum_size = Vector2(280, 0)
	_settings_ctrl_live_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_settings_ctrl_live_lbl.add_theme_font_override("font", _font_body_bold)
	_settings_ctrl_live_lbl.add_theme_font_size_override("font_size", 12)
	_settings_ctrl_live_lbl.add_theme_color_override("font_color", Color("#334155"))
	ctrl_vb.add_child(_settings_ctrl_live_lbl)

	_add_setting_toggle_seg(controls_list, "Auto-Steer Assist", "Gentle toddler-friendly lane centering", "auto_steer_assist")
	_add_setting_toggle_seg(controls_list, "2-Player Split-Screen", "Local 2P side-by-side racing & Co-Op Explore (WASD + Arrows)", "split_screen")

	# --- Tab 6: Progress (Mastery, Recommended Tier & Island Save) ---
	var sum_vb := _add_setting_card_shell(
		progress_list,
		"Numberland Explorer Progress",
		"Saved automatically across island sessions!"
	)
	_prog_summary_lbl = Label.new()
	_prog_summary_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_prog_summary_lbl.custom_minimum_size = Vector2(280, 0)
	_prog_summary_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_prog_summary_lbl.add_theme_font_override("font", _font_body_bold)
	_prog_summary_lbl.add_theme_font_size_override("font_size", 13)
	_prog_summary_lbl.add_theme_color_override("font_color", Color("#0F172A"))
	sum_vb.add_child(_prog_summary_lbl)

	_prog_rec_btn = Button.new()
	_prog_rec_btn.text = "Recommended Math Tier: Ages 4–6 (Apply)"
	_prog_rec_btn.custom_minimum_size = Vector2(0, 38)
	_prog_rec_btn.focus_mode = Control.FOCUS_NONE
	_prog_rec_btn.add_theme_font_override("font", _font_display_med)
	_prog_rec_btn.add_theme_font_size_override("font_size", 13)
	_prog_rec_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(_prog_rec_btn, Color("#0284C7"), Color("#FFFFFF"), 14, 2, 3)
	_prog_rec_btn.pressed.connect(func() -> void:
		var gd = get_node_or_null("/root/GameData")
		if gd != null:
			var rec: String = str(gd.get_recommended_education_level())
			gd.settings["education_level"] = rec
			gd.save_settings()
			sync_from_settings()
			settings_changed.emit()
			explore_education_level_changed.emit(rec)
			_refresh_progress_tab()
	)
	sum_vb.add_child(_prog_rec_btn)

	var skills_vb := _add_setting_card_shell(
		progress_list,
		"Math Skill Mastery",
		"Live adaptive mastery across all 8 Numberblocks skills"
	)
	_prog_skill_rows.clear()
	var skill_meta := {
		"counting": ["Counting 1–20", Color("#E53935")],
		"subitizing": ["Subitizing & Dice", Color("#FB8C00")],
		"bonds-to-10": ["Bonds to 10 & Ten-Frames", Color("#F59E0B")],
		"add-sub": ["Addition & Subtraction", Color("#43A047")],
		"patterns": ["Patterns & Skip Counting", Color("#29B6F6")],
		"multiplication-arrays": ["Arrays & Multiplication", Color("#7E57C2")],
		"division-fair-share": ["Fair-Share Division", Color("#EC407A")],
		"place-value": ["Place Value (10 + Ones)", Color("#0D9488")],
	}
	var gd_ref = get_node_or_null("/root/GameData")
	var skill_keys: Array = gd_ref.MATH_SKILL_ORDER if gd_ref != null else ["counting", "subitizing", "bonds-to-10", "add-sub", "patterns", "multiplication-arrays", "division-fair-share", "place-value"]
	for sk_raw in skill_keys:
		var sk: String = str(sk_raw)
		var meta: Array = skill_meta.get(sk, [sk.capitalize(), Color("#0284C7")])
		var row_vb := VBoxContainer.new()
		row_vb.add_theme_constant_override("separation", 2)
		skills_vb.add_child(row_vb)

		var top_r := HBoxContainer.new()
		row_vb.add_child(top_r)
		var nm_l := Label.new()
		nm_l.text = str(meta[0])
		nm_l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		nm_l.add_theme_font_override("font", _font_body_bold)
		nm_l.add_theme_font_size_override("font_size", 12)
		nm_l.add_theme_color_override("font_color", Color("#1E293B"))
		top_r.add_child(nm_l)

		var pct_l := Label.new()
		pct_l.text = "0%"
		pct_l.add_theme_font_override("font", _font_display_med)
		pct_l.add_theme_font_size_override("font_size", 12)
		pct_l.add_theme_color_override("font_color", meta[1] as Color)
		top_r.add_child(pct_l)

		var pb := ProgressBar.new()
		pb.show_percentage = false
		pb.custom_minimum_size = Vector2(0, 10)
		var pb_bg := StyleBoxFlat.new()
		pb_bg.bg_color = Color("#E2E8F0")
		pb_bg.set_corner_radius_all(5)
		var pb_fill := StyleBoxFlat.new()
		pb_fill.bg_color = meta[1] as Color
		pb_fill.set_corner_radius_all(5)
		pb.add_theme_stylebox_override("background", pb_bg)
		pb.add_theme_stylebox_override("fill", pb_fill)
		row_vb.add_child(pb)

		_prog_skill_rows[sk] = {"bar": pb, "pct_lbl": pct_l}

	_prog_reset_btn = Button.new()
	_prog_reset_btn.text = "Reset Island Progress"
	_prog_reset_btn.custom_minimum_size = Vector2(0, 42)
	_prog_reset_btn.focus_mode = Control.FOCUS_NONE
	_prog_reset_btn.add_theme_font_override("font", _font_display_med)
	_prog_reset_btn.add_theme_font_size_override("font_size", 14)
	_prog_reset_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(_prog_reset_btn, Color("#EF4444"), Color("#FFFFFF"), 14, 2, 4)
	_prog_reset_btn.pressed.connect(func() -> void:
		reset_island_progress_requested.emit()
		_refresh_progress_tab()
	)
	progress_list.add_child(_prog_reset_btn)

	_settings_refreshers.append(func() -> void: _refresh_progress_tab())
	_refresh_progress_tab()

	set_settings_tab(_settings_active_tab)

	var done_b := Button.new()
	done_b.text = "Done"
	done_b.custom_minimum_size = Vector2(0, 50)
	done_b.focus_mode = Control.FOCUS_NONE
	done_b.add_theme_font_override("font", _font_display)
	done_b.add_theme_font_size_override("font_size", 20)
	done_b.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(done_b, Color("#34C759"), Color("#FFFFFF"), 18, 2, 5)
	done_b.pressed.connect(func() -> void: _close_settings_and_save())
	outer_vb.add_child(done_b)
	_settings_body_nodes.clear()
	_settings_body_nodes.append_array([tab_track, _settings_scroll, done_b])


func set_settings_tab(tab_key: String) -> void:
	const VALID_TABS: Array[String] = ["race", "math", "world", "sound", "controls", "progress"]
	if not (tab_key in VALID_TABS):
		tab_key = "race"
	_settings_active_tab = tab_key
	for k in _settings_tab_panels.keys():
		var panel: Control = _settings_tab_panels[k] as Control
		if is_instance_valid(panel):
			panel.visible = (str(k) == tab_key)
	for k in _settings_tab_btns.keys():
		var btn: Button = _settings_tab_btns[k] as Button
		if is_instance_valid(btn):
			_style_segment_btn(btn, str(k) == tab_key)
	if tab_key == "progress":
		_refresh_progress_tab()
	if is_instance_valid(_settings_scroll):
		_settings_scroll.scroll_vertical = 0


func cycle_settings_tab(delta: int) -> void:
	const ORDER: Array[String] = ["race", "math", "world", "sound", "controls", "progress"]
	var idx: int = ORDER.find(_settings_active_tab)
	if idx < 0:
		idx = 0
	var next_idx: int = (idx + delta + ORDER.size() * 4) % ORDER.size()
	set_settings_tab(ORDER[next_idx])


func _refresh_progress_tab() -> void:
	var gd = get_node_or_null("/root/GameData")
	if gd == null:
		return
	var summary: Dictionary = gd.get_progress_summary()
	var island: Dictionary = summary.get("island_save", {}) as Dictionary
	var lvl: int = maxi(1, int(island.get("level", 1)))
	var xp: int = int(island.get("xp", 0))
	var stars: int = int(island.get("stars", 0))
	var befriended_n: int = 0
	var bef_raw: Variant = island.get("befriended", {})
	if bef_raw is Dictionary:
		befriended_n = (bef_raw as Dictionary).size()
	elif bef_raw is Array:
		befriended_n = (bef_raw as Array).size()
	var chest_keys: Dictionary = {}
	for ch_key in ["opened_chests", "opened_realm_chests"]:
		var ch_raw: Variant = island.get(ch_key, {})
		if ch_raw is Dictionary:
			for k in (ch_raw as Dictionary).keys():
				if bool((ch_raw as Dictionary)[k]):
					chest_keys[str(k)] = true
		elif ch_raw is Array:
			for item in (ch_raw as Array):
				chest_keys[str(item)] = true
	var chests_n: int = chest_keys.size()
	var pad_keys: Dictionary = {}
	for pd_key in ["activated_pads", "activated_realm_pads"]:
		var pd_raw: Variant = island.get(pd_key, {})
		if pd_raw is Dictionary:
			for k in (pd_raw as Dictionary).keys():
				if bool((pd_raw as Dictionary)[k]):
					pad_keys[str(k)] = true
		elif pd_raw is Array:
			for item in (pd_raw as Array):
				pad_keys[str(item)] = true
	var pads_n: int = pad_keys.size()
	var dist_n: int = 0
	var ds_raw: Variant = island.get("transformed_districts", {})
	if ds_raw is Dictionary:
		dist_n = (ds_raw as Dictionary).size()
	elif ds_raw is Array:
		dist_n = (ds_raw as Array).size()

	var solved: int = int(summary.get("total_solved", 0))
	var attempts: int = int(summary.get("total_attempts", 0))
	var ch_tot: int = int(island.get("chests_total", _exp_chests_total))
	var pd_tot: int = int(island.get("pads_total", _exp_pads_total))
	if is_instance_valid(_prog_summary_lbl):
		_prog_summary_lbl.text = "Lv.%d (%d XP) · ★ %d  |  Friends %d/8 · Chests %d/%d · Pads %d/%d · Districts %d/6\nMath Accuracy: %d / %d solved" % [
			lvl, xp, stars, befriended_n, chests_n, ch_tot, pads_n, pd_tot, dist_n, solved, attempts
		]

	var rec: String = str(summary.get("recommended_level", "builder-4-6"))
	var rec_lbl: String = "Ages 2–4" if rec == "explorer-2-4" else ("Ages 6–8" if rec == "master-6-8" else "Ages 4–6")
	if is_instance_valid(_prog_rec_btn):
		_prog_rec_btn.text = "Recommended Tier: %s (Tap to Apply)" % rec_lbl

	for sk in _prog_skill_rows.keys():
		var row: Dictionary = _prog_skill_rows[sk] as Dictionary
		var pct: int = gd.get_skill_mastery_pct(str(sk))
		var bar: ProgressBar = row.get("bar") as ProgressBar
		var lbl: Label = row.get("pct_lbl") as Label
		if is_instance_valid(bar):
			bar.value = float(pct)
		if is_instance_valid(lbl):
			lbl.text = "%d%%" % pct


func set_voice_clip_status(count: int) -> void:
	_settings_voice_count = maxi(0, count)
	if not is_instance_valid(_settings_sound_status_lbl) or not is_instance_valid(_settings_sound_pill):
		return
	if _settings_voice_count > 0:
		_settings_sound_status_lbl.text = "Ready · %d / 41 voices loaded" % _settings_voice_count
		_settings_sound_status_lbl.add_theme_color_override("font_color", Color("#166534"))
		_settings_sound_pill.add_theme_stylebox_override("panel", _make_pill_flat(Color("#DCFCE7"), 12))
	else:
		_settings_sound_status_lbl.text = "Synth SFX Ready · 0 voices"
		_settings_sound_status_lbl.add_theme_color_override("font_color", Color("#92400E"))
		_settings_sound_pill.add_theme_stylebox_override("panel", _make_pill_flat(Color("#FEF3C7"), 12))


func _close_settings_and_save() -> void:
	set_settings_minimized(false)
	var gd = get_node_or_null("/root/GameData")
	if gd != null:
		gd.save_settings()
	_settings_drawer.visible = false
	sync_from_settings()
	settings_changed.emit()


func is_settings_minimized() -> bool:
	return _settings_minimized


func set_settings_minimized(min_flag: bool) -> void:
	_settings_minimized = min_flag
	if is_instance_valid(_settings_drawer):
		_settings_drawer.mouse_filter = Control.MOUSE_FILTER_IGNORE if min_flag else Control.MOUSE_FILTER_STOP
	if is_instance_valid(_settings_dim):
		_settings_dim.visible = not min_flag
	for ctrl in _settings_body_nodes:
		if is_instance_valid(ctrl):
			ctrl.visible = not min_flag
	if is_instance_valid(_settings_card):
		if min_flag:
			_settings_card.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
			_settings_card.offset_left = -320
			_settings_card.offset_right = -14
			_settings_card.offset_top = -82
			_settings_card.offset_bottom = -14
		else:
			_settings_card.set_anchors_preset(Control.PRESET_RIGHT_WIDE)
			_settings_card.offset_left = -456
			_settings_card.offset_right = -14
			_settings_card.offset_top = 14
			_settings_card.offset_bottom = -14
	if is_instance_valid(_settings_min_btn):
		_settings_min_btn.text = "▲" if min_flag else "—"
		_settings_min_btn.tooltip_text = "Restore Window [M]" if min_flag else "Minimize Window [M]"


func _add_setting_card_shell(parent: VBoxContainer, title: String, desc: String) -> VBoxContainer:
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", _make_setting_section_style())
	parent.add_child(card)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 6)
	card.add_child(_pad_hv(vb, 14, 10))

	var t_lbl := Label.new()
	t_lbl.text = title
	t_lbl.add_theme_font_override("font", _font_display_med)
	t_lbl.add_theme_font_size_override("font_size", 16)
	t_lbl.add_theme_color_override("font_color", Color("#0F172A"))
	vb.add_child(t_lbl)

	if not desc.is_empty():
		var d_lbl := Label.new()
		d_lbl.text = desc
		d_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		d_lbl.custom_minimum_size = Vector2(280, 0)
		d_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		d_lbl.add_theme_font_override("font", _font_body)
		d_lbl.add_theme_font_size_override("font_size", 12)
		d_lbl.add_theme_color_override("font_color", Color("#64748B"))
		vb.add_child(d_lbl)

	return vb


func _add_setting_segmented(parent: VBoxContainer, title: String, desc: String, key: String, vals: Array, labels: Array) -> void:
	var vb := _add_setting_card_shell(parent, title, desc)
	var track := PanelContainer.new()
	track.add_theme_stylebox_override("panel", _make_pill_flat(Color("#EEF4FB"), 14))
	vb.add_child(track)

	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 4)
	track.add_child(_pad_hv(hb, 4, 4))

	var btns: Array[Button] = []
	for i in range(vals.size()):
		var b := Button.new()
		b.text = str(labels[i])
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.custom_minimum_size = Vector2(0, 34)
		b.focus_mode = Control.FOCUS_NONE
		b.add_theme_font_override("font", _font_body_bold)
		b.add_theme_font_size_override("font_size", 13)
		var v_pick: Variant = vals[i]
		b.pressed.connect(func() -> void:
			var gd = get_node_or_null("/root/GameData")
			if gd != null:
				gd.settings[key] = v_pick
				if key == "education_level":
					gd.save_settings()
			for bi in range(btns.size()):
				_style_segment_btn(btns[bi], str(vals[bi]) == str(v_pick))
			sync_from_settings()
			settings_changed.emit()
			if key == "education_level":
				explore_education_level_changed.emit(str(v_pick))
		)
		hb.add_child(b)
		btns.append(b)

	var refresher := func() -> void:
		var gd = get_node_or_null("/root/GameData")
		var cur_s: String = str(gd.settings.get(key, vals[0])) if gd != null else str(vals[0])
		for bi in range(btns.size()):
			_style_segment_btn(btns[bi], str(vals[bi]) == cur_s)
	refresher.call()
	_settings_refreshers.append(refresher)


func _add_setting_toggle_seg(parent: VBoxContainer, title: String, desc: String, key: String) -> void:
	var vb := _add_setting_card_shell(parent, title, desc)
	var track := PanelContainer.new()
	track.add_theme_stylebox_override("panel", _make_pill_flat(Color("#EEF4FB"), 14))
	vb.add_child(track)

	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 4)
	track.add_child(_pad_hv(hb, 4, 4))

	var b_off := Button.new()
	b_off.text = "Off"
	b_off.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b_off.custom_minimum_size = Vector2(0, 34)
	b_off.focus_mode = Control.FOCUS_NONE
	b_off.add_theme_font_override("font", _font_body_bold)
	b_off.add_theme_font_size_override("font_size", 13)

	var b_on := Button.new()
	b_on.text = "On"
	b_on.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b_on.custom_minimum_size = Vector2(0, 34)
	b_on.focus_mode = Control.FOCUS_NONE
	b_on.add_theme_font_override("font", _font_body_bold)
	b_on.add_theme_font_size_override("font_size", 13)

	hb.add_child(b_off)
	hb.add_child(b_on)

	var apply_val := func(nv: bool) -> void:
		var gd = get_node_or_null("/root/GameData")
		if gd != null:
			gd.settings[key] = nv
		_style_segment_btn(b_off, not nv)
		_style_segment_btn(b_on, nv)
		sync_from_settings()
		settings_changed.emit()

	b_off.pressed.connect(func() -> void: apply_val.call(false))
	b_on.pressed.connect(func() -> void: apply_val.call(true))

	var refresher := func() -> void:
		var gd = get_node_or_null("/root/GameData")
		var cur: bool = bool(gd.settings.get(key, true)) if gd != null else true
		_style_segment_btn(b_off, not cur)
		_style_segment_btn(b_on, cur)
	refresher.call()
	_settings_refreshers.append(refresher)


func _add_setting_slider(parent: VBoxContainer, title: String, desc: String, key: String, min_v: float, max_v: float, step_v: float, suffix: String) -> void:
	var card := PanelContainer.new()
	card.add_theme_stylebox_override("panel", _make_setting_section_style())
	parent.add_child(card)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 6)
	card.add_child(_pad_hv(vb, 14, 10))

	var top_hb := HBoxContainer.new()
	vb.add_child(top_hb)

	var t_lbl := Label.new()
	t_lbl.text = title
	t_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	t_lbl.add_theme_font_override("font", _font_display_med)
	t_lbl.add_theme_font_size_override("font_size", 16)
	t_lbl.add_theme_color_override("font_color", Color("#0F172A"))
	top_hb.add_child(t_lbl)

	var val_pill := PanelContainer.new()
	val_pill.add_theme_stylebox_override("panel", _make_pill_flat(Color("#FEF3C7"), 10))
	var val_lbl := Label.new()
	val_lbl.add_theme_font_override("font", _font_display)
	val_lbl.add_theme_font_size_override("font_size", 14)
	val_lbl.add_theme_color_override("font_color", Color("#B45309"))
	val_pill.add_child(_pad_hv(val_lbl, 10, 2))
	top_hb.add_child(val_pill)

	if not desc.is_empty():
		var d_lbl := Label.new()
		d_lbl.text = desc
		d_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		d_lbl.custom_minimum_size = Vector2(280, 0)
		d_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		d_lbl.add_theme_font_override("font", _font_body)
		d_lbl.add_theme_font_size_override("font_size", 12)
		d_lbl.add_theme_color_override("font_color", Color("#64748B"))
		vb.add_child(d_lbl)

	var gd = get_node_or_null("/root/GameData")
	var cur: float = float(gd.settings.get(key, min_v)) if gd != null else min_v
	val_lbl.text = "%d%s" % [roundi(cur), suffix]

	var sl := HSlider.new()
	sl.min_value = min_v
	sl.max_value = max_v
	sl.step = step_v
	sl.value = cur
	sl.custom_minimum_size = Vector2(0, 26)
	sl.value_changed.connect(func(nv: float) -> void:
		val_lbl.text = "%d%s" % [roundi(nv), suffix]
		var g = get_node_or_null("/root/GameData")
		if g != null:
			g.settings[key] = int(round(nv)) if step_v >= 1.0 else nv
	)
	vb.add_child(sl)

	var refresher := func() -> void:
		var g = get_node_or_null("/root/GameData")
		var cv: float = float(g.settings.get(key, min_v)) if g != null else min_v
		sl.set_value_no_signal(cv)
		val_lbl.text = "%d%s" % [roundi(cv), suffix]
	_settings_refreshers.append(refresher)


# ---------------------------------------------------------------------------
# Stickers Collection Modal
# ---------------------------------------------------------------------------

func _build_stickers_modal() -> void:
	_stickers_modal = Control.new()
	_stickers_modal.set_anchors_preset(Control.PRESET_FULL_RECT)
	_stickers_modal.visible = false
	_root.add_child(_stickers_modal)

	var dim := ColorRect.new()
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.color = Color(0.05, 0.10, 0.20, 0.50)
	_stickers_modal.add_child(dim)

	var card := PanelContainer.new()
	card.set_anchors_preset(Control.PRESET_CENTER)
	card.offset_left = -360
	card.offset_right = 360
	card.offset_top = -270
	card.offset_bottom = 270
	card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#FACC15"), 28, 4, 6))
	_stickers_modal.add_child(card)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 12)
	card.add_child(_pad_hv(vb, 22, 18))

	var top_hb := HBoxContainer.new()
	vb.add_child(top_hb)
	_stickers_count_lbl = Label.new()
	_stickers_count_lbl.text = "★ Sticker Book (0 / 14)"
	_stickers_count_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_stickers_count_lbl.add_theme_font_override("font", _font_display)
	_stickers_count_lbl.add_theme_font_size_override("font_size", 24)
	_stickers_count_lbl.add_theme_color_override("font_color", Color("#0F172A"))
	top_hb.add_child(_stickers_count_lbl)

	var close_b := _make_white_pill_button("✕", 18, Vector2(40, 40))
	close_b.pressed.connect(func() -> void: _stickers_modal.visible = false)
	top_hb.add_child(close_b)

	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vb.add_child(scroll)

	_stickers_grid = GridContainer.new()
	_stickers_grid.columns = 2
	_stickers_grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_stickers_grid.add_theme_constant_override("h_separation", 10)
	_stickers_grid.add_theme_constant_override("v_separation", 10)
	scroll.add_child(_stickers_grid)


func _open_stickers_modal() -> void:
	for c in _stickers_grid.get_children():
		c.queue_free()
	var gd = get_node_or_null("/root/GameData")
	var unlocked_map: Dictionary = gd.stickers if gd != null else {}
	var unlocked_cnt: int = 0
	var catalog: Array = gd.STICKER_CATALOG if gd != null else []
	for item in catalog:
		var sid: String = str(item.get("id", ""))
		var got: bool = bool(unlocked_map.get(sid, false))
		if got:
			unlocked_cnt += 1
		var tile := PanelContainer.new()
		tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var col: Color = _to_color(item.get("color", "#43A047"))
		tile.add_theme_stylebox_override("panel", _make_white_card_style(col if got else Color("#E2E8F0"), 16, 3 if got else 2, 3))
		var tvb := VBoxContainer.new()
		tile.add_child(_pad_hv(tvb, 12, 8))
		var t_lbl := Label.new()
		t_lbl.text = ("★ " if got else "☆ ") + str(item.get("title", sid))
		t_lbl.add_theme_font_override("font", _font_display_med)
		t_lbl.add_theme_font_size_override("font_size", 16)
		t_lbl.add_theme_color_override("font_color", Color("#0F172A") if got else Color("#94A3B8"))
		tvb.add_child(t_lbl)
		var d_lbl := Label.new()
		d_lbl.text = str(item.get("desc", ""))
		d_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		d_lbl.custom_minimum_size = Vector2(220, 0)
		d_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		d_lbl.add_theme_font_override("font", _font_body)
		d_lbl.add_theme_font_size_override("font_size", 12)
		d_lbl.add_theme_color_override("font_color", Color("#475569") if got else Color("#94A3B8"))
		tvb.add_child(d_lbl)
		_stickers_grid.add_child(tile)
	_stickers_count_lbl.text = "★ Sticker Book (%d / %d)" % [unlocked_cnt, maxi(19, catalog.size())]
	_stickers_modal.visible = true


# ---------------------------------------------------------------------------
# Pit-Stop Quiz, Podium, Pause, & Photo Modals (Bright Toy-Box Style!)
# ---------------------------------------------------------------------------

func _build_pitstop_modal() -> void:
	_pitstop_modal = Control.new()
	_pitstop_modal.set_anchors_preset(Control.PRESET_FULL_RECT)
	_pitstop_modal.visible = false
	_root.add_child(_pitstop_modal)

	var dim := ColorRect.new()
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.color = Color(0.05, 0.10, 0.20, 0.54)
	_pitstop_modal.add_child(dim)

	var card := PanelContainer.new()
	card.set_anchors_preset(Control.PRESET_CENTER)
	card.offset_left = -280
	card.offset_right = 280
	card.offset_top = -185
	card.offset_bottom = 185
	card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#F59E0B"), 28, 4, 8))
	_pitstop_modal.add_child(card)

	var vb := VBoxContainer.new()
	vb.alignment = BoxContainer.ALIGNMENT_CENTER
	vb.add_theme_constant_override("separation", 16)
	card.add_child(_pad_hv(vb, 24, 20))

	_pit_prompt_lbl = Label.new()
	_pit_prompt_lbl.text = "REBUILD ARCH PIT-STOP!"
	_pit_prompt_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_pit_prompt_lbl.add_theme_font_override("font", _font_display)
	_pit_prompt_lbl.add_theme_font_size_override("font_size", 22)
	_pit_prompt_lbl.add_theme_color_override("font_color", Color("#D97706"))
	vb.add_child(_pit_prompt_lbl)

	_pit_eq_lbl = Label.new()
	_pit_eq_lbl.text = "6 + ? = 10"
	_pit_eq_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_pit_eq_lbl.add_theme_font_override("font", _font_display)
	_pit_eq_lbl.add_theme_font_size_override("font_size", 52)
	_pit_eq_lbl.add_theme_color_override("font_color", Color("#0F172A"))
	vb.add_child(_pit_eq_lbl)

	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 16)
	vb.add_child(hb)

	for i in range(3):
		var cb := Button.new()
		cb.text = "?"
		cb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		cb.custom_minimum_size = Vector2(0, 88)
		cb.focus_mode = Control.FOCUS_ALL
		cb.add_theme_font_override("font", _font_display)
		cb.add_theme_font_size_override("font_size", 34)
		cb.add_theme_color_override("font_color", Color("#FFFFFF"))
		cb.add_theme_stylebox_override("normal", _make_toy_tile_style(Color("#0284C7"), Color("#FFFFFF"), 20, 3, 6))
		cb.add_theme_stylebox_override("focus", _make_focus_style(20))
		var btn_ref: Button = cb
		var c_idx: int = i
		cb.focus_entered.connect(func() -> void: _pit_focus_idx = c_idx)
		cb.pressed.connect(func() -> void:
			var val: int = int(btn_ref.get_meta("choice_val", 0))
			pitstop_answered.emit(val)
		)
		hb.add_child(cb)
		_pit_choice_btns.append(cb)
	for i in range(_pit_choice_btns.size()):
		if i > 0:
			_pit_choice_btns[i].focus_neighbor_left = _pit_choice_btns[i].get_path_to(_pit_choice_btns[i - 1])
		if i + 1 < _pit_choice_btns.size():
			_pit_choice_btns[i].focus_neighbor_right = _pit_choice_btns[i].get_path_to(_pit_choice_btns[i + 1])


func _build_podium_screen() -> void:
	_podium_screen = Control.new()
	_podium_screen.set_anchors_preset(Control.PRESET_FULL_RECT)
	_podium_screen.visible = false
	_root.add_child(_podium_screen)

	var card := PanelContainer.new()
	card.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	card.offset_left = -330
	card.offset_right = 330
	card.offset_top = -350
	card.offset_bottom = -28
	card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#FACC15"), 28, 4, 8))
	_podium_screen.add_child(card)

	var vb := VBoxContainer.new()
	vb.alignment = BoxContainer.ALIGNMENT_CENTER
	vb.add_theme_constant_override("separation", 14)
	card.add_child(_pad_hv(vb, 26, 22))

	_podium_place_lbl = Label.new()
	_podium_place_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_podium_place_lbl.add_theme_font_override("font", _font_display)
	_podium_place_lbl.add_theme_font_size_override("font_size", 34)
	_podium_place_lbl.add_theme_color_override("font_color", Color("#D97706"))
	vb.add_child(_podium_place_lbl)

	_podium_stats_lbl = Label.new()
	_podium_stats_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_podium_stats_lbl.add_theme_font_override("font", _font_body_bold)
	_podium_stats_lbl.add_theme_font_size_override("font_size", 19)
	_podium_stats_lbl.add_theme_color_override("font_color", Color("#1E293B"))
	vb.add_child(_podium_stats_lbl)

	_podium_stickers_lbl = Label.new()
	_podium_stickers_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_podium_stickers_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_podium_stickers_lbl.custom_minimum_size = Vector2(400, 0)
	_podium_stickers_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_podium_stickers_lbl.add_theme_font_override("font", _font_display_med)
	_podium_stickers_lbl.add_theme_font_size_override("font_size", 16)
	_podium_stickers_lbl.add_theme_color_override("font_color", Color("#16A34A"))
	vb.add_child(_podium_stickers_lbl)

	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 14)
	vb.add_child(hb)

	var title_b := _make_white_pill_button("Title", 20, Vector2(0, 60), true)
	title_b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title_b.pressed.connect(func() -> void: quit_to_title_pressed.emit())
	hb.add_child(title_b)
	_podium_title_btn = title_b

	var again_b := Button.new()
	again_b.text = "RACE AGAIN!"
	again_b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	again_b.custom_minimum_size = Vector2(0, 60)
	again_b.focus_mode = Control.FOCUS_ALL
	again_b.add_theme_font_override("font", _font_display)
	again_b.add_theme_font_size_override("font_size", 22)
	again_b.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(again_b, Color("#34C759"), Color("#FFFFFF"), 20, 3, 6)
	again_b.pressed.connect(func() -> void: race_again_pressed.emit())
	hb.add_child(again_b)
	_podium_again_btn = again_b
	_podium_title_btn.focus_neighbor_right = _podium_title_btn.get_path_to(_podium_again_btn)
	_podium_again_btn.focus_neighbor_left = _podium_again_btn.get_path_to(_podium_title_btn)


func _build_pause_modal() -> void:
	_pause_modal = Control.new()
	_pause_modal.set_anchors_preset(Control.PRESET_FULL_RECT)
	_pause_modal.visible = false
	_root.add_child(_pause_modal)

	_pause_dim = ColorRect.new()
	_pause_dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	_pause_dim.color = Color(0.05, 0.10, 0.20, 0.50)
	_pause_modal.add_child(_pause_dim)

	_pause_card = PanelContainer.new()
	_pause_card.set_anchors_preset(Control.PRESET_CENTER)
	_pause_card.offset_left = -210
	_pause_card.offset_right = 210
	_pause_card.offset_top = -170
	_pause_card.offset_bottom = 170
	_pause_card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 28, 2, 8))
	_pause_modal.add_child(_pause_card)

	var vb := VBoxContainer.new()
	vb.alignment = BoxContainer.ALIGNMENT_CENTER
	vb.add_theme_constant_override("separation", 12)
	_pause_card.add_child(_pad_hv(vb, 22, 16))

	var hdr_hb := HBoxContainer.new()
	hdr_hb.add_theme_constant_override("separation", 8)
	vb.add_child(hdr_hb)

	var lbl := Label.new()
	lbl.text = "RACE PAUSED"
	lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lbl.add_theme_font_override("font", _font_display)
	lbl.add_theme_font_size_override("font_size", 26)
	lbl.add_theme_color_override("font_color", Color("#0F172A"))
	hdr_hb.add_child(lbl)
	_pause_title_lbl = lbl

	_pause_min_btn = _make_white_pill_button("—", 16, Vector2(38, 38), true)
	_pause_min_btn.tooltip_text = "Minimize Pause [M]"
	_pause_min_btn.pressed.connect(func() -> void: set_pause_minimized(not _pause_minimized))
	hdr_hb.add_child(_pause_min_btn)

	var close_p := _make_white_pill_button("✕", 16, Vector2(38, 38), true)
	close_p.pressed.connect(func() -> void: pause_toggled.emit(false))
	hdr_hb.add_child(close_p)
	_pause_close_btn = close_p

	var res_b := Button.new()
	res_b.text = "RESUME"
	res_b.custom_minimum_size = Vector2(0, 52)
	res_b.focus_mode = Control.FOCUS_ALL
	res_b.add_theme_font_override("font", _font_display)
	res_b.add_theme_font_size_override("font_size", 20)
	res_b.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(res_b, Color("#34C759"), Color("#FFFFFF"), 18, 2, 5)
	res_b.pressed.connect(func() -> void: pause_toggled.emit(false))
	vb.add_child(res_b)
	_pause_resume_btn = res_b

	var set_b := _make_white_pill_button("Settings", 18, Vector2(0, 48), true)
	set_b.pressed.connect(func() -> void: open_settings_drawer(true))
	vb.add_child(set_b)
	_pause_settings_btn = set_b

	var quit_b := Button.new()
	quit_b.text = "QUIT TO TITLE"
	quit_b.custom_minimum_size = Vector2(0, 48)
	quit_b.focus_mode = Control.FOCUS_ALL
	quit_b.add_theme_font_override("font", _font_display)
	quit_b.add_theme_font_size_override("font_size", 17)
	quit_b.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(quit_b, Color("#EF4444"), Color("#FFFFFF"), 18, 2, 4)
	quit_b.pressed.connect(func() -> void: quit_to_title_pressed.emit())
	vb.add_child(quit_b)
	_pause_quit_btn = quit_b

	# Native vertical focus neighbor chain for Pause modal
	_pause_resume_btn.focus_neighbor_top = _pause_resume_btn.get_path_to(_pause_quit_btn)
	_pause_resume_btn.focus_neighbor_bottom = _pause_resume_btn.get_path_to(_pause_settings_btn)
	_pause_settings_btn.focus_neighbor_top = _pause_settings_btn.get_path_to(_pause_resume_btn)
	_pause_settings_btn.focus_neighbor_bottom = _pause_settings_btn.get_path_to(_pause_quit_btn)
	_pause_quit_btn.focus_neighbor_top = _pause_quit_btn.get_path_to(_pause_settings_btn)
	_pause_quit_btn.focus_neighbor_bottom = _pause_quit_btn.get_path_to(_pause_resume_btn)
	_pause_min_btn.focus_neighbor_right = _pause_min_btn.get_path_to(_pause_close_btn)
	_pause_min_btn.focus_neighbor_bottom = _pause_min_btn.get_path_to(_pause_resume_btn)
	_pause_close_btn.focus_neighbor_left = _pause_close_btn.get_path_to(_pause_min_btn)
	_pause_close_btn.focus_neighbor_bottom = _pause_close_btn.get_path_to(_pause_resume_btn)

	_pause_body_nodes.clear()
	_pause_body_nodes.append_array([res_b, set_b, quit_b])


func _build_photo_bar() -> void:
	_photo_bar = Control.new()
	_photo_bar.set_anchors_preset(Control.PRESET_FULL_RECT)
	_photo_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_photo_bar.visible = false
	_root.add_child(_photo_bar)

	var bar := PanelContainer.new()
	bar.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	bar.offset_left = -380
	bar.offset_right = 380
	bar.offset_top = -98
	bar.offset_bottom = -18
	bar.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 24, 2, 6))
	_photo_bar.add_child(bar)

	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 14)
	bar.add_child(_pad_hv(hb, 18, 12))

	var fov_lbl := Label.new()
	fov_lbl.text = "FOV"
	fov_lbl.add_theme_color_override("font_color", Color("#0F172A"))
	hb.add_child(fov_lbl)
	var fov_sl := HSlider.new()
	fov_sl.min_value = 30.0
	fov_sl.max_value = 78.0
	fov_sl.value = 54.0
	fov_sl.custom_minimum_size = Vector2(130, 28)
	hb.add_child(fov_sl)

	var bok_lbl := Label.new()
	bok_lbl.text = "Bokeh"
	bok_lbl.add_theme_color_override("font_color", Color("#0F172A"))
	hb.add_child(bok_lbl)
	var bok_sl := HSlider.new()
	bok_sl.min_value = 0.0
	bok_sl.max_value = 0.30
	bok_sl.step = 0.02
	bok_sl.value = 0.14
	bok_sl.custom_minimum_size = Vector2(130, 28)
	hb.add_child(bok_sl)

	fov_sl.value_changed.connect(func(_v: float) -> void: photo_params_changed.emit(fov_sl.value, bok_sl.value))
	bok_sl.value_changed.connect(func(_v: float) -> void: photo_params_changed.emit(fov_sl.value, bok_sl.value))

	var snap_b := Button.new()
	snap_b.text = "Save PNG"
	snap_b.custom_minimum_size = Vector2(126, 46)
	snap_b.focus_mode = Control.FOCUS_NONE
	snap_b.add_theme_font_override("font", _font_display)
	snap_b.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(snap_b, Color("#0284C7"), Color("#FFFFFF"), 16, 2, 4)
	snap_b.pressed.connect(func() -> void: photo_capture_pressed.emit())
	hb.add_child(snap_b)

	var exit_b := Button.new()
	exit_b.text = "Resume"
	exit_b.custom_minimum_size = Vector2(120, 46)
	exit_b.focus_mode = Control.FOCUS_NONE
	exit_b.add_theme_font_override("font", _font_display)
	exit_b.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(exit_b, Color("#34C759"), Color("#FFFFFF"), 16, 2, 4)
	exit_b.pressed.connect(func() -> void: photo_mode_toggled.emit(false))
	hb.add_child(exit_b)

	_photo_toast_lbl = Label.new()
	_photo_toast_lbl.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_photo_toast_lbl.offset_left = -240
	_photo_toast_lbl.offset_right = 240
	_photo_toast_lbl.offset_top = 110
	_photo_toast_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_photo_toast_lbl.add_theme_font_override("font", _font_display)
	_photo_toast_lbl.add_theme_font_size_override("font_size", 20)
	_photo_toast_lbl.add_theme_color_override("font_color", Color("#FFFFFF"))
	_photo_toast_lbl.add_theme_constant_override("outline_size", 8)
	_photo_toast_lbl.add_theme_color_override("font_outline_color", Color("#0F172A"))
	_photo_toast_lbl.visible = false
	_photo_bar.add_child(_photo_toast_lbl)


# ---------------------------------------------------------------------------
# Style & Toy-Box Widget Helpers
# ---------------------------------------------------------------------------

func _make_white_card_style(border_col: Color, radius: int = 22, border_w: int = 2, lip_px: int = 5) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("#FFFFFF")
	sb.border_color = border_col
	sb.border_width_left = border_w
	sb.border_width_right = border_w
	sb.border_width_top = border_w
	sb.border_width_bottom = maxi(border_w, lip_px)
	sb.set_corner_radius_all(radius)
	sb.shadow_color = Color(0.06, 0.12, 0.24, 0.18)
	sb.shadow_size = 10
	sb.shadow_offset = Vector2(0, 4)
	return sb


func _make_selected_mode_card_style() -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("#FFFDF4")
	sb.border_color = Color("#F59E0B")
	sb.border_width_left = 4
	sb.border_width_right = 4
	sb.border_width_top = 4
	sb.border_width_bottom = 7
	sb.set_corner_radius_all(22)
	sb.shadow_color = Color(0.96, 0.62, 0.04, 0.32)
	sb.shadow_size = 14
	sb.shadow_offset = Vector2(0, 5)
	return sb


func _make_toy_tile_style(bg: Color, rim: Color, radius: int = 16, border_w: int = 3, lip_px: int = 5) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = rim
	sb.border_width_left = border_w
	sb.border_width_right = border_w
	sb.border_width_top = border_w
	sb.border_width_bottom = maxi(border_w, lip_px)
	sb.set_corner_radius_all(radius)
	sb.shadow_color = Color(0.06, 0.12, 0.22, 0.22)
	sb.shadow_size = 8
	sb.shadow_offset = Vector2(0, 3)
	return sb


func _make_card_style(bg: Color, border: Color, radius: int = 20, border_w: int = 2) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(border_w)
	sb.set_corner_radius_all(radius)
	sb.shadow_color = Color(0.0, 0.0, 0.0, 0.24)
	sb.shadow_size = 8
	sb.shadow_offset = Vector2(0, 3)
	return sb


func _make_setting_section_style() -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("#F8FAFC")
	sb.border_color = Color("#E2E8F0")
	sb.set_border_width_all(2)
	sb.set_corner_radius_all(18)
	return sb


func _make_pill_flat(bg: Color, radius: int = 14) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.set_corner_radius_all(radius)
	return sb


func _make_focus_style(radius: int = 18) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(1.0, 0.96, 0.72, 0.14)
	sb.border_color = Color("#FACC15")
	sb.set_border_width_all(4)
	sb.set_corner_radius_all(radius)
	sb.shadow_color = Color(0.98, 0.80, 0.08, 0.48)
	sb.shadow_size = 8
	return sb


func _apply_toy_btn_states(btn: Button, bg: Color, rim: Color, radius: int = 16, border_w: int = 2, lip_px: int = 5) -> void:
	var normal_sb := _make_toy_tile_style(bg, rim, radius, border_w, lip_px)
	var hover_sb := _make_toy_tile_style(bg.lightened(0.11), rim.lightened(0.08), radius, border_w, lip_px)
	hover_sb.shadow_size = 11
	hover_sb.shadow_offset = Vector2(0, 4)
	var pressed_lip: int = maxi(1, border_w)
	var pressed_sb := _make_toy_tile_style(bg.darkened(0.08), rim, radius, border_w, pressed_lip)
	pressed_sb.border_width_bottom = pressed_lip
	pressed_sb.content_margin_top = float(maxi(0, lip_px - pressed_lip))
	pressed_sb.shadow_size = 3
	pressed_sb.shadow_offset = Vector2(0, 1)
	btn.add_theme_stylebox_override("normal", normal_sb)
	btn.add_theme_stylebox_override("hover", hover_sb)
	btn.add_theme_stylebox_override("pressed", pressed_sb)
	btn.add_theme_stylebox_override("focus", _make_focus_style(radius))


func _make_white_pill_button(text_str: String, font_sz: int, min_sz: Vector2, allow_focus: bool = false) -> Button:
	var btn := Button.new()
	btn.text = text_str
	btn.custom_minimum_size = min_sz
	btn.focus_mode = Control.FOCUS_ALL if allow_focus else Control.FOCUS_NONE
	btn.add_theme_font_override("font", _font_display_med)
	btn.add_theme_font_size_override("font_size", font_sz)
	btn.add_theme_color_override("font_color", Color("#0F172A"))
	btn.add_theme_color_override("font_hover_color", Color("#0284C7"))
	var normal_sb := _make_white_card_style(Color("#E2E8F0"), 18, 2, 5)
	var hover_sb := _make_white_card_style(Color("#60A5FA"), 18, 2, 5)
	hover_sb.bg_color = Color("#F8FBFF")
	hover_sb.shadow_size = 12
	hover_sb.shadow_offset = Vector2(0, 5)
	var pressed_sb := _make_white_card_style(Color("#94A3B8"), 18, 2, 2)
	pressed_sb.bg_color = Color("#F1F5F9")
	pressed_sb.border_width_bottom = 2
	pressed_sb.content_margin_top = 3.0
	pressed_sb.shadow_size = 4
	pressed_sb.shadow_offset = Vector2(0, 1)
	btn.add_theme_stylebox_override("normal", normal_sb)
	btn.add_theme_stylebox_override("hover", hover_sb)
	btn.add_theme_stylebox_override("pressed", pressed_sb)
	btn.add_theme_stylebox_override("focus", _make_focus_style(18))
	return btn


func _style_segment_btn(btn: Button, active: bool) -> void:
	btn.add_theme_stylebox_override("focus", _make_focus_style(11))
	if active:
		btn.add_theme_stylebox_override("normal", _make_toy_tile_style(Color("#0284C7"), Color("#0284C7"), 11, 0, 2))
		btn.add_theme_stylebox_override("hover", _make_toy_tile_style(Color("#0369A1"), Color("#0369A1"), 11, 0, 2))
		btn.add_theme_color_override("font_color", Color("#FFFFFF"))
		btn.add_theme_color_override("font_hover_color", Color("#FFFFFF"))
	else:
		var empty := StyleBoxFlat.new()
		empty.bg_color = Color(0, 0, 0, 0)
		empty.set_corner_radius_all(11)
		var hov := StyleBoxFlat.new()
		hov.bg_color = Color("#DCE8F7")
		hov.set_corner_radius_all(11)
		btn.add_theme_stylebox_override("normal", empty)
		btn.add_theme_stylebox_override("hover", hov)
		btn.add_theme_color_override("font_color", Color("#334155"))
		btn.add_theme_color_override("font_hover_color", Color("#0F172A"))


func _make_invisible_click_overlay(allow_focus: bool = false, focus_radius: int = 22) -> Button:
	var b := Button.new()
	b.set_anchors_preset(Control.PRESET_FULL_RECT)
	b.flat = true
	b.focus_mode = Control.FOCUS_ALL if allow_focus else Control.FOCUS_NONE
	var empty := StyleBoxEmpty.new()
	b.add_theme_stylebox_override("normal", empty)
	b.add_theme_stylebox_override("hover", empty)
	b.add_theme_stylebox_override("pressed", empty)
	b.add_theme_stylebox_override("focus", _make_focus_style(focus_radius) if allow_focus else empty)
	return b


func _make_nb_mini_tile(nb_id: int, sz: int, font_sz: int, override_border: Color = Color(0, 0, 0, 0)) -> PanelContainer:
	var spec: Dictionary = _get_spec_safe(clampi(nb_id, 1, 20))
	var col: Color = _to_color(spec.get("primary_color", Color("#43A047")))
	var tile := PanelContainer.new()
	tile.custom_minimum_size = Vector2(sz, sz)
	var lbl := Label.new()
	lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	lbl.add_theme_font_override("font", _font_display)
	lbl.add_theme_font_size_override("font_size", font_sz)
	tile.add_child(lbl)
	_style_nb_badge_panel(tile, lbl, nb_id, col, 14, override_border)
	return tile


func _style_nb_badge_panel(panel: PanelContainer, lbl: Label, nb_id: int, primary_c: Color, radius: int, override_border: Color = Color(0, 0, 0, 0)) -> void:
	lbl.text = str(nb_id)
	var is_light: bool = primary_c.get_luminance() > 0.72
	var brd: Color = override_border if override_border.a > 0.1 else (Color("#E53935") if nb_id in [10, 11] else primary_c.darkened(0.22))
	panel.add_theme_stylebox_override("panel", _make_toy_tile_style(primary_c, brd, radius, 3, 4))
	lbl.add_theme_color_override("font_color", Color("#1E293B") if is_light else Color("#FFFFFF"))


func _make_pill_label(txt: String, bg: Color, fg: Color, font_sz: int) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", _make_toy_tile_style(bg, Color("#FFFFFF"), 18, 2, 4))
	var l := Label.new()
	l.text = txt
	l.add_theme_font_override("font", _font_display)
	l.add_theme_font_size_override("font_size", font_sz)
	l.add_theme_color_override("font_color", fg)
	p.add_child(_pad_hv(l, 18, 6))
	return p


func _clear_hbox(hb: Container) -> void:
	for c in hb.get_children():
		hb.remove_child(c)
		c.queue_free()


func _pad_hv(ctrl: Control, h_px: int, v_px: int) -> MarginContainer:
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_left", h_px)
	m.add_theme_constant_override("margin_right", h_px)
	m.add_theme_constant_override("margin_top", v_px)
	m.add_theme_constant_override("margin_bottom", v_px)
	m.mouse_filter = Control.MOUSE_FILTER_IGNORE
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


# ---------------------------------------------------------------------------
# Explore Numberland RPG HUD, Puzzle Modal & Morph Pad 1-20
# ---------------------------------------------------------------------------

func _populate_edu_pills(parent_hb: HBoxContainer, target_dict: Dictionary, labels: Array[String], btn_w: float, btn_h: float) -> void:
	const KEYS: Array[String] = ["explorer-2-4", "builder-4-6", "master-6-8"]
	for i in range(KEYS.size()):
		var lvl_id: String = KEYS[i]
		var btn := Button.new()
		btn.text = labels[i]
		btn.custom_minimum_size = Vector2(btn_w, btn_h)
		btn.focus_mode = Control.FOCUS_NONE
		btn.add_theme_font_override("font", _font_display_med)
		btn.add_theme_font_size_override("font_size", 13)
		btn.pressed.connect(func() -> void:
			var gd = get_node_or_null("/root/GameData")
			if gd != null:
				gd.settings["education_level"] = lvl_id
				gd.save_settings()
			sync_from_settings()
			settings_changed.emit()
			explore_education_level_changed.emit(lvl_id)
		)
		parent_hb.add_child(btn)
		target_dict[lvl_id] = btn


func _sync_edu_pill_group(dict_btns: Dictionary, active_lvl: String) -> void:
	for k in dict_btns.keys():
		var btn: Button = dict_btns[k] as Button
		if is_instance_valid(btn):
			_style_segment_btn(btn, str(k) == active_lvl)


func _build_explore_hud() -> void:
	_explore_hud = Control.new()
	_explore_hud.set_anchors_preset(Control.PRESET_FULL_RECT)
	_explore_hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_explore_hud.visible = false
	_root.add_child(_explore_hud)

	# --- TOP-LEFT: Explorer RPG Profile Card ---
	_exp_tl_vb = VBoxContainer.new()
	_exp_tl_vb.set_anchors_preset(Control.PRESET_TOP_LEFT)
	_exp_tl_vb.offset_left = 18
	_exp_tl_vb.offset_top = 16
	_exp_tl_vb.add_theme_constant_override("separation", 8)
	_exp_tl_vb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_explore_hud.add_child(_exp_tl_vb)

	var prof_card := PanelContainer.new()
	prof_card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#10B981"), 22, 3, 5))
	_exp_tl_vb.add_child(prof_card)

	var prof_vb := VBoxContainer.new()
	prof_vb.add_theme_constant_override("separation", 6)
	prof_card.add_child(_pad_hv(prof_vb, 10, 8))

	var head_hb := HBoxContainer.new()
	head_hb.add_theme_constant_override("separation", 8)
	prof_vb.add_child(head_hb)

	_exp_badge_panel = PanelContainer.new()
	_exp_badge_panel.custom_minimum_size = Vector2(44, 44)
	_exp_badge_lbl = Label.new()
	_exp_badge_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_exp_badge_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_exp_badge_lbl.add_theme_font_override("font", _font_display)
	_exp_badge_lbl.add_theme_font_size_override("font_size", 23)
	_exp_badge_panel.add_child(_exp_badge_lbl)
	head_hb.add_child(_exp_badge_panel)

	var name_vb := VBoxContainer.new()
	name_vb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	name_vb.alignment = BoxContainer.ALIGNMENT_CENTER
	head_hb.add_child(name_vb)

	_exp_name_lbl = Label.new()
	_exp_name_lbl.text = "4 FOUR"
	_exp_name_lbl.clip_text = true
	_exp_name_lbl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_exp_name_lbl.add_theme_font_override("font", _font_display)
	_exp_name_lbl.add_theme_font_size_override("font_size", 18)
	_exp_name_lbl.add_theme_color_override("font_color", Color("#0F172A"))
	name_vb.add_child(_exp_name_lbl)

	_exp_mode_lbl = Label.new()
	_exp_mode_lbl.text = "Walking on Foot"
	_exp_mode_lbl.add_theme_font_override("font", _font_body_bold)
	_exp_mode_lbl.add_theme_font_size_override("font_size", 12)
	_exp_mode_lbl.add_theme_color_override("font_color", Color("#0D9488"))
	name_vb.add_child(_exp_mode_lbl)

	var star_pill := PanelContainer.new()
	star_pill.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	star_pill.add_theme_stylebox_override("panel", _make_toy_tile_style(Color("#FEF08A"), Color("#F59E0B"), 14, 2, 3))
	_exp_stars_lbl = Label.new()
	_exp_stars_lbl.text = "★ 0"
	_exp_stars_lbl.add_theme_font_override("font", _font_display)
	_exp_stars_lbl.add_theme_font_size_override("font_size", 17)
	_exp_stars_lbl.add_theme_color_override("font_color", Color("#B45309"))
	star_pill.add_child(_pad_hv(_exp_stars_lbl, 8, 3))
	head_hb.add_child(star_pill)

	# Rank + Gradient XP Bar
	var rank_row := HBoxContainer.new()
	rank_row.add_theme_constant_override("separation", 6)
	prof_vb.add_child(rank_row)

	_exp_rank_lbl = Label.new()
	_exp_rank_lbl.text = "Lv.1 Sprout Explorer"
	_exp_rank_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_exp_rank_lbl.add_theme_font_override("font", _font_display_med)
	_exp_rank_lbl.add_theme_font_size_override("font_size", 13)
	_exp_rank_lbl.add_theme_color_override("font_color", Color("#047857"))
	rank_row.add_child(_exp_rank_lbl)

	_exp_xp_lbl = Label.new()
	_exp_xp_lbl.text = "0 / 100 XP"
	_exp_xp_lbl.add_theme_font_override("font", _font_body_bold)
	_exp_xp_lbl.add_theme_font_size_override("font_size", 12)
	_exp_xp_lbl.add_theme_color_override("font_color", Color("#475569"))
	rank_row.add_child(_exp_xp_lbl)

	_exp_xp_bar = ProgressBar.new()
	_exp_xp_bar.show_percentage = false
	_exp_xp_bar.custom_minimum_size = Vector2(268, 12)
	var xp_bg := StyleBoxFlat.new()
	xp_bg.bg_color = Color("#E2E8F0")
	xp_bg.set_corner_radius_all(6)
	var xp_fill := StyleBoxFlat.new()
	xp_fill.bg_color = Color("#10B981")
	xp_fill.set_corner_radius_all(6)
	_exp_xp_bar.add_theme_stylebox_override("background", xp_bg)
	_exp_xp_bar.add_theme_stylebox_override("fill", xp_fill)
	prof_vb.add_child(_exp_xp_bar)

	# Compact 2x2 Stats chips grid (keeps top-left card <= 320px wide across all resolutions)
	var prog_hb := GridContainer.new()
	prog_hb.columns = 2
	prog_hb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	prog_hb.add_theme_constant_override("h_separation", 6)
	prog_hb.add_theme_constant_override("v_separation", 4)
	prof_vb.add_child(prog_hb)

	_exp_quests_lbl = _make_explore_stat_chip(prog_hb, "Friends 0/8", Color("#E0F2FE"), Color("#0369A1"))
	_exp_chests_lbl = _make_explore_stat_chip(prog_hb, "Chests 0/14", Color("#FEF3C7"), Color("#B45309"))
	_exp_blobs_lbl = _make_explore_stat_chip(prog_hb, "Blobs 0/24", Color("#F3E8FF"), Color("#7E22CE"))
	_exp_pads_lbl = _make_explore_stat_chip(prog_hb, "Pads 0/12", Color("#CFFAFE"), Color("#0E7490"))

	# Biome Badge Pill + 2P Co-Op Status Pill
	var biome_row := HBoxContainer.new()
	biome_row.add_theme_constant_override("separation", 8)
	_exp_tl_vb.add_child(biome_row)
	var biome_pill := PanelContainer.new()
	biome_pill.add_theme_stylebox_override("panel", _make_white_card_style(Color("#38BDF8"), 16, 2, 4))
	_exp_biome_lbl = Label.new()
	_exp_biome_lbl.text = "📍 Welcome Meadow"
	_exp_biome_lbl.add_theme_font_override("font", _font_display_med)
	_exp_biome_lbl.add_theme_font_size_override("font_size", 14)
	_exp_biome_lbl.add_theme_color_override("font_color", Color("#0F172A"))
	biome_pill.add_child(_pad_hv(_exp_biome_lbl, 12, 5))
	biome_row.add_child(biome_pill)

	_exp_p2_pill = PanelContainer.new()
	_exp_p2_pill.add_theme_stylebox_override("panel", _make_white_card_style(Color("#7C3AED"), 16, 2, 4))
	_exp_p2_pill.visible = false
	var p2_hb := HBoxContainer.new()
	p2_hb.add_theme_constant_override("separation", 8)
	_exp_p2_pill.add_child(_pad_hv(p2_hb, 12, 4))
	_exp_p2_lbl = Label.new()
	_exp_p2_lbl.text = "2P Co-Op · P2 #1"
	_exp_p2_lbl.add_theme_font_override("font", _font_display_med)
	_exp_p2_lbl.add_theme_font_size_override("font_size", 13)
	_exp_p2_lbl.add_theme_color_override("font_color", Color("#6D28D9"))
	p2_hb.add_child(_exp_p2_lbl)
	_exp_team_combine_btn = Button.new()
	_exp_team_combine_btn.text = "🤝 Team Combine [G]"
	_exp_team_combine_btn.custom_minimum_size = Vector2(146, 28)
	_exp_team_combine_btn.focus_mode = Control.FOCUS_NONE
	_exp_team_combine_btn.visible = false
	_exp_team_combine_btn.add_theme_font_override("font", _font_display_med)
	_exp_team_combine_btn.add_theme_font_size_override("font_size", 12)
	_exp_team_combine_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(_exp_team_combine_btn, Color("#7C3AED"), Color("#FFFFFF"), 12, 2, 2)
	_exp_team_combine_btn.pressed.connect(func() -> void: explore_team_combine_requested.emit())
	p2_hb.add_child(_exp_team_combine_btn)
	_exp_tl_vb.add_child(_exp_p2_pill)

	# --- TOP-RIGHT: Live Education Level Toggle + Home/Pause + Island Minimap ---
	var tr_vb := VBoxContainer.new()
	tr_vb.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	tr_vb.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	tr_vb.offset_right = -18
	tr_vb.offset_left = -436
	tr_vb.offset_top = 16
	tr_vb.add_theme_constant_override("separation", 10)
	tr_vb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_explore_hud.add_child(tr_vb)

	var tr_top_hb := HBoxContainer.new()
	tr_top_hb.alignment = BoxContainer.ALIGNMENT_END
	tr_top_hb.add_theme_constant_override("separation", 8)
	tr_vb.add_child(tr_top_hb)

	var edu_pill_box := PanelContainer.new()
	edu_pill_box.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 18, 2, 4))
	tr_top_hb.add_child(edu_pill_box)

	var edu_hb := HBoxContainer.new()
	edu_hb.add_theme_constant_override("separation", 4)
	edu_pill_box.add_child(_pad_hv(edu_hb, 6, 4))

	_populate_edu_pills(edu_hb, _exp_hud_edu_btns, ["2–4", "4–6", "6–8"], 52, 34)

	var exp_map_b := _make_white_pill_button("🗺", 18, Vector2(46, 46))
	exp_map_b.tooltip_text = "World Map & Fast Travel [Tab]"
	exp_map_b.pressed.connect(func() -> void: explore_world_map_toggled.emit(true))
	tr_top_hb.add_child(exp_map_b)

	var exp_home_b := _make_white_pill_button("🏠", 19, Vector2(46, 46))
	exp_home_b.pressed.connect(func() -> void: quit_to_title_pressed.emit())
	tr_top_hb.add_child(exp_home_b)

	var exp_pause_b := _make_white_pill_button("⚙", 21, Vector2(46, 46))
	exp_pause_b.pressed.connect(func() -> void: pause_toggled.emit(true))
	tr_top_hb.add_child(exp_pause_b)

	_exp_hud_toggle_btn = _make_white_pill_button("👁", 17, Vector2(46, 46))
	_exp_hud_toggle_btn.tooltip_text = "Hide HUD Panels [H]"
	_exp_hud_toggle_btn.pressed.connect(func() -> void: set_explore_hud_minimized(not _exp_hud_minimized))
	tr_top_hb.add_child(_exp_hud_toggle_btn)

	# Island Minimap Card
	var mm_wrap := HBoxContainer.new()
	mm_wrap.alignment = BoxContainer.ALIGNMENT_END
	mm_wrap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	tr_vb.add_child(mm_wrap)
	_exp_tr_hide_nodes.clear()
	_exp_tr_hide_nodes.append_array([edu_pill_box, exp_map_b, exp_home_b, exp_pause_b, mm_wrap])

	var mm_card := PanelContainer.new()
	mm_card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#E2E8F0"), 22, 2, 5))
	mm_wrap.add_child(mm_card)

	var mm_vb := VBoxContainer.new()
	mm_vb.add_theme_constant_override("separation", 4)
	mm_card.add_child(_pad_hv(mm_vb, 8, 8))

	_explore_minimap = ExploreMinimapWidget.new()
	_explore_minimap.custom_minimum_size = Vector2(164, 164)
	_explore_minimap.tooltip_text = "Click to open Overhead World Map & Teleport [Tab]"
	_explore_minimap.minimap_clicked.connect(func() -> void: explore_world_map_toggled.emit(true))
	mm_vb.add_child(_explore_minimap)

	_exp_dist_lbl = Label.new()
	_exp_dist_lbl.text = "Kart: 3m away"
	_exp_dist_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_exp_dist_lbl.add_theme_font_override("font", _font_body_bold)
	_exp_dist_lbl.add_theme_font_size_override("font_size", 12)
	_exp_dist_lbl.add_theme_color_override("font_color", Color("#0369A1"))
	mm_vb.add_child(_exp_dist_lbl)

	var mm_map_btn := Button.new()
	mm_map_btn.text = "🗺️ Map [Tab]"
	mm_map_btn.custom_minimum_size = Vector2(140, 28)
	mm_map_btn.focus_mode = Control.FOCUS_NONE
	mm_map_btn.add_theme_font_override("font", _font_body_bold)
	mm_map_btn.add_theme_font_size_override("font_size", 12)
	mm_map_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(mm_map_btn, Color("#0284C7"), Color("#FFFFFF"), 10, 2, 3)
	mm_map_btn.pressed.connect(func() -> void: explore_world_map_toggled.emit(true))
	mm_vb.add_child(mm_map_btn)

	# --- TOP-CENTER: Quest Solved / Level-Up Toast Banner (offset_top = 78 clears top bars at 1024px) ---
	_exp_toast_center = CenterContainer.new()
	_exp_toast_center.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_exp_toast_center.offset_left = -240
	_exp_toast_center.offset_right = 240
	_exp_toast_center.offset_top = 78
	_exp_toast_center.offset_bottom = 142
	_exp_toast_center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_explore_hud.add_child(_exp_toast_center)

	_exp_toast_panel = PanelContainer.new()
	_exp_toast_panel.add_theme_stylebox_override("panel", _make_white_card_style(Color("#10B981"), 24, 3, 6))
	_exp_toast_panel.visible = false
	_exp_toast_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_exp_toast_center.add_child(_exp_toast_panel)

	var tvb := VBoxContainer.new()
	tvb.alignment = BoxContainer.ALIGNMENT_CENTER
	tvb.add_theme_constant_override("separation", 2)
	_exp_toast_panel.add_child(_pad_hv(tvb, 18, 8))

	_exp_toast_title_lbl = Label.new()
	_exp_toast_title_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_exp_toast_title_lbl.add_theme_font_override("font", _font_display)
	_exp_toast_title_lbl.add_theme_font_size_override("font_size", 19)
	_exp_toast_title_lbl.add_theme_color_override("font_color", Color("#047857"))
	tvb.add_child(_exp_toast_title_lbl)

	_exp_toast_sub_lbl = Label.new()
	_exp_toast_sub_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_exp_toast_sub_lbl.add_theme_font_override("font", _font_body_bold)
	_exp_toast_sub_lbl.add_theme_font_size_override("font_size", 13)
	_exp_toast_sub_lbl.add_theme_color_override("font_color", Color("#334155"))
	tvb.add_child(_exp_toast_sub_lbl)

	# --- TOP-CENTER BELOW TOAST: Weight Pad Feedback Pill (offset_top = 148, zero overlap!) ---
	_exp_pad_feedback_panel = PanelContainer.new()
	_exp_pad_feedback_panel.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_exp_pad_feedback_panel.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_exp_pad_feedback_panel.offset_left = -220
	_exp_pad_feedback_panel.offset_right = 220
	_exp_pad_feedback_panel.offset_top = 148
	_exp_pad_feedback_panel.offset_bottom = 186
	_exp_pad_feedback_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_exp_pad_feedback_panel.add_theme_stylebox_override("panel", _make_white_card_style(Color("#06B6D4"), 16, 2, 4))
	_exp_pad_feedback_panel.visible = false
	_explore_hud.add_child(_exp_pad_feedback_panel)

	_exp_pad_feedback_lbl = Label.new()
	_exp_pad_feedback_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_exp_pad_feedback_lbl.add_theme_font_override("font", _font_display_med)
	_exp_pad_feedback_lbl.add_theme_font_size_override("font_size", 14)
	_exp_pad_feedback_lbl.add_theme_color_override("font_color", Color("#0E7490"))
	_exp_pad_feedback_panel.add_child(_pad_hv(_exp_pad_feedback_lbl, 14, 5))

	# --- TOP-CENTER BELOW TOAST: Non-Blocking Celebratory Realm Arrival Banner ---
	_exp_realm_banner_center = CenterContainer.new()
	_exp_realm_banner_center.set_anchors_preset(Control.PRESET_CENTER_TOP)
	_exp_realm_banner_center.offset_left = -240
	_exp_realm_banner_center.offset_right = 240
	_exp_realm_banner_center.offset_top = 150
	_exp_realm_banner_center.offset_bottom = 220
	_exp_realm_banner_center.z_index = 4
	_exp_realm_banner_center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_explore_hud.add_child(_exp_realm_banner_center)

	_exp_realm_banner_panel = PanelContainer.new()
	_exp_realm_banner_panel.add_theme_stylebox_override("panel", _make_white_card_style(Color("#F59E0B"), 24, 3, 6))
	_exp_realm_banner_panel.visible = false
	_exp_realm_banner_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_exp_realm_banner_center.add_child(_exp_realm_banner_panel)

	var rb_vb := VBoxContainer.new()
	rb_vb.alignment = BoxContainer.ALIGNMENT_CENTER
	rb_vb.add_theme_constant_override("separation", 1)
	rb_vb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_exp_realm_banner_panel.add_child(_pad_hv(rb_vb, 22, 8))

	_exp_realm_banner_eyebrow = Label.new()
	_exp_realm_banner_eyebrow.text = "★ ENTERING REALM ★"
	_exp_realm_banner_eyebrow.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_exp_realm_banner_eyebrow.add_theme_font_override("font", _font_display_med)
	_exp_realm_banner_eyebrow.add_theme_font_size_override("font_size", 11)
	_exp_realm_banner_eyebrow.add_theme_color_override("font_color", Color("#D97706"))
	rb_vb.add_child(_exp_realm_banner_eyebrow)

	_exp_realm_banner_title = Label.new()
	_exp_realm_banner_title.text = "Realm Name"
	_exp_realm_banner_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_exp_realm_banner_title.add_theme_font_override("font", _font_display)
	_exp_realm_banner_title.add_theme_font_size_override("font_size", 21)
	_exp_realm_banner_title.add_theme_color_override("font_color", Color("#0F172A"))
	rb_vb.add_child(_exp_realm_banner_title)

	# --- BOTTOM-CENTER: Proximity Prompt + Hop/Summon/Split/Reshape ---
	_exp_bot_action_bar = VBoxContainer.new()
	_exp_bot_action_bar.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	_exp_bot_action_bar.offset_left = -380
	_exp_bot_action_bar.offset_right = 380
	_exp_bot_action_bar.offset_top = -156
	_exp_bot_action_bar.offset_bottom = -12
	_exp_bot_action_bar.alignment = BoxContainer.ALIGNMENT_END
	_exp_bot_action_bar.add_theme_constant_override("separation", 7)
	_exp_bot_action_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_explore_hud.add_child(_exp_bot_action_bar)

	var prompt_center := CenterContainer.new()
	prompt_center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_exp_bot_action_bar.add_child(prompt_center)

	_exp_prompt_btn = Button.new()
	_exp_prompt_btn.text = "[E] Talk to One"
	_exp_prompt_btn.custom_minimum_size = Vector2(270, 46)
	_exp_prompt_btn.focus_mode = Control.FOCUS_NONE
	_exp_prompt_btn.visible = false
	_exp_prompt_btn.add_theme_font_override("font", _font_display)
	_exp_prompt_btn.add_theme_font_size_override("font_size", 18)
	_exp_prompt_btn.add_theme_color_override("font_color", Color("#1E293B"))
	_apply_toy_btn_states(_exp_prompt_btn, Color("#FACC15"), Color("#FFFFFF"), 20, 3, 5)
	_exp_prompt_btn.pressed.connect(func() -> void: explore_interact.emit())
	prompt_center.add_child(_exp_prompt_btn)

	var act_center := CenterContainer.new()
	act_center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_exp_bot_action_bar.add_child(act_center)

	var act_hb := HBoxContainer.new()
	act_hb.add_theme_constant_override("separation", 8)
	act_center.add_child(act_hb)

	_exp_hop_btn = Button.new()
	_exp_hop_btn.text = "🏎 Hop In Kart [F]"
	_exp_hop_btn.custom_minimum_size = Vector2(166, 40)
	_exp_hop_btn.focus_mode = Control.FOCUS_NONE
	_exp_hop_btn.add_theme_font_override("font", _font_display_med)
	_exp_hop_btn.add_theme_font_size_override("font_size", 14)
	_exp_hop_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(_exp_hop_btn, Color("#0284C7"), Color("#FFFFFF"), 16, 2, 4)
	_exp_hop_btn.pressed.connect(func() -> void: explore_toggle_vehicle.emit())
	act_hb.add_child(_exp_hop_btn)

	_exp_summon_btn = Button.new()
	_exp_summon_btn.text = "✨ Summon Kart [C]"
	_exp_summon_btn.custom_minimum_size = Vector2(168, 40)
	_exp_summon_btn.focus_mode = Control.FOCUS_NONE
	_exp_summon_btn.add_theme_font_override("font", _font_display_med)
	_exp_summon_btn.add_theme_font_size_override("font_size", 14)
	_exp_summon_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(_exp_summon_btn, Color("#10B981"), Color("#FFFFFF"), 16, 2, 4)
	_exp_summon_btn.pressed.connect(func() -> void: explore_summon_kart.emit())
	act_hb.add_child(_exp_summon_btn)

	_exp_split_btn = Button.new()
	_exp_split_btn.text = "✂ Split -1 [X]"
	_exp_split_btn.custom_minimum_size = Vector2(138, 40)
	_exp_split_btn.focus_mode = Control.FOCUS_NONE
	_exp_split_btn.add_theme_font_override("font", _font_display_med)
	_exp_split_btn.add_theme_font_size_override("font_size", 14)
	_exp_split_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(_exp_split_btn, Color("#F97316"), Color("#FFFFFF"), 16, 2, 4)
	_exp_split_btn.add_theme_stylebox_override("disabled", _make_toy_tile_style(Color("#94A3B8"), Color("#E2E8F0"), 16, 2, 2))
	_exp_split_btn.pressed.connect(func() -> void: explore_split_requested.emit())
	act_hb.add_child(_exp_split_btn)

	_exp_reshape_btn = Button.new()
	_exp_reshape_btn.text = "⊞ Reshape [V]"
	_exp_reshape_btn.custom_minimum_size = Vector2(148, 40)
	_exp_reshape_btn.focus_mode = Control.FOCUS_NONE
	_exp_reshape_btn.add_theme_font_override("font", _font_display_med)
	_exp_reshape_btn.add_theme_font_size_override("font_size", 14)
	_exp_reshape_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(_exp_reshape_btn, Color("#8B5CF6"), Color("#FFFFFF"), 16, 2, 4)
	_exp_reshape_btn.pressed.connect(func() -> void: explore_reshape_requested.emit(0, 0))
	act_hb.add_child(_exp_reshape_btn)

	var hint_wrap := CenterContainer.new()
	hint_wrap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_exp_bot_action_bar.add_child(hint_wrap)
	_exp_bot_hide_nodes.clear()
	_exp_bot_hide_nodes.append_array([act_center, hint_wrap])

	var hint_pill := PanelContainer.new()
	hint_pill.add_theme_stylebox_override("panel", _make_pill_flat(Color(1, 1, 1, 0.88), 14))
	hint_pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hint_wrap.add_child(hint_pill)

	_exp_controls_hint_lbl = Label.new()
	_exp_controls_hint_lbl.text = "WASD Move  •  SPACE Hop  •  E Talk  •  F Kart  •  X Split  •  V Reshape  •  C Summon  •  TAB Map"
	_exp_controls_hint_lbl.add_theme_font_override("font", _font_body_bold)
	_exp_controls_hint_lbl.add_theme_font_size_override("font_size", 12)
	_exp_controls_hint_lbl.add_theme_color_override("font_color", Color("#334155"))
	hint_pill.add_child(_pad_hv(_exp_controls_hint_lbl, 12, 4))

	_build_explore_puzzle_modal()
	_build_explore_morph_modal()
	_build_explore_world_map_modal()


func _make_explore_stat_chip(parent_container: Container, txt: String, bg: Color, fg: Color) -> Label:
	var p := PanelContainer.new()
	p.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	p.add_theme_stylebox_override("panel", _make_pill_flat(bg, 10))
	var lbl := Label.new()
	lbl.text = txt
	lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lbl.add_theme_font_override("font", _font_body_bold)
	lbl.add_theme_font_size_override("font_size", 12)
	lbl.add_theme_color_override("font_color", fg)
	p.add_child(_pad_hv(lbl, 8, 4))
	parent_container.add_child(p)
	return lbl


func _build_explore_puzzle_modal() -> void:
	# Lower-Third RPG Dialogue Bar: leaves top ~60% of 3D viewport completely open!
	_explore_puzzle_modal = Control.new()
	_explore_puzzle_modal.set_anchors_preset(Control.PRESET_FULL_RECT)
	_explore_puzzle_modal.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_explore_puzzle_modal.visible = false
	_explore_hud.add_child(_explore_puzzle_modal)

	_exp_puz_card = PanelContainer.new()
	_exp_puz_card.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	_exp_puz_card.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_exp_puz_card.clip_contents = true
	_exp_puz_card.offset_left = 44
	_exp_puz_card.offset_right = -44
	_exp_puz_card.offset_top = -352
	_exp_puz_card.offset_bottom = -14
	_exp_puz_card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#10B981"), 26, 4, 8))
	_explore_puzzle_modal.add_child(_exp_puz_card)

	var vb := VBoxContainer.new()
	vb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	vb.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vb.add_theme_constant_override("separation", 8)
	_exp_puz_pad = _pad_hv(vb, 18, 10)
	_exp_puz_card.add_child(_exp_puz_pad)

	# Header: Speaker Badge + Title/Skill + Read Aloud + Count With Me! + Live Age Tier + Close
	var hdr_hb := HBoxContainer.new()
	hdr_hb.add_theme_constant_override("separation", 8)
	vb.add_child(hdr_hb)

	_exp_puz_badge_panel = PanelContainer.new()
	_exp_puz_badge_panel.custom_minimum_size = Vector2(40, 40)
	_exp_puz_badge_lbl = Label.new()
	_exp_puz_badge_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_exp_puz_badge_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_exp_puz_badge_lbl.add_theme_font_override("font", _font_display)
	_exp_puz_badge_lbl.add_theme_font_size_override("font_size", 21)
	_exp_puz_badge_panel.add_child(_exp_puz_badge_lbl)
	hdr_hb.add_child(_exp_puz_badge_panel)

	var hdr_tvb := VBoxContainer.new()
	hdr_tvb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hdr_tvb.alignment = BoxContainer.ALIGNMENT_CENTER
	hdr_tvb.add_theme_constant_override("separation", 0)
	hdr_hb.add_child(hdr_tvb)

	_exp_puz_title_lbl = Label.new()
	_exp_puz_title_lbl.clip_text = true
	_exp_puz_title_lbl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_exp_puz_title_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_exp_puz_title_lbl.add_theme_font_override("font", _font_display)
	_exp_puz_title_lbl.add_theme_font_size_override("font_size", 19)
	_exp_puz_title_lbl.add_theme_color_override("font_color", Color("#0F172A"))
	hdr_tvb.add_child(_exp_puz_title_lbl)

	_exp_puz_skill_lbl = Label.new()
	_exp_puz_skill_lbl.clip_text = true
	_exp_puz_skill_lbl.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_exp_puz_skill_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_exp_puz_skill_lbl.add_theme_font_override("font", _font_body_bold)
	_exp_puz_skill_lbl.add_theme_font_size_override("font_size", 12)
	_exp_puz_skill_lbl.add_theme_color_override("font_color", Color("#0D9488"))
	hdr_tvb.add_child(_exp_puz_skill_lbl)

	_exp_puz_speak_btn = _make_white_pill_button("🔊 Read Aloud", 13, Vector2(124, 36))
	_exp_puz_speak_btn.pressed.connect(func() -> void: explore_speak_prompt_requested.emit())
	hdr_hb.add_child(_exp_puz_speak_btn)

	_exp_puz_count_btn = Button.new()
	_exp_puz_count_btn.text = "Count With Me! 🔊"
	_exp_puz_count_btn.custom_minimum_size = Vector2(154, 36)
	_exp_puz_count_btn.focus_mode = Control.FOCUS_NONE
	_exp_puz_count_btn.add_theme_font_override("font", _font_display_med)
	_exp_puz_count_btn.add_theme_font_size_override("font_size", 13)
	_exp_puz_count_btn.add_theme_color_override("font_color", Color("#1E293B"))
	_apply_toy_btn_states(_exp_puz_count_btn, Color("#FEF08A"), Color("#F59E0B"), 14, 2, 3)
	_exp_puz_count_btn.pressed.connect(func() -> void: explore_count_along_requested.emit())
	hdr_hb.add_child(_exp_puz_count_btn)

	var modal_edu_box := PanelContainer.new()
	modal_edu_box.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	modal_edu_box.add_theme_stylebox_override("panel", _make_pill_flat(Color("#EEF4FB"), 14))
	hdr_hb.add_child(modal_edu_box)

	var modal_edu_hb := HBoxContainer.new()
	modal_edu_hb.add_theme_constant_override("separation", 3)
	modal_edu_box.add_child(_pad_hv(modal_edu_hb, 4, 4))
	_populate_edu_pills(modal_edu_hb, _exp_modal_edu_btns, ["2–4", "4–6", "6–8"], 46, 28)

	_exp_puz_min_btn = _make_white_pill_button("—", 16, Vector2(36, 36))
	_exp_puz_min_btn.tooltip_text = "Minimize Window [M]"
	_exp_puz_min_btn.pressed.connect(func() -> void: set_explore_puzzle_minimized(not _exp_puz_minimized))
	hdr_hb.add_child(_exp_puz_min_btn)

	var close_b := _make_white_pill_button("✕", 16, Vector2(36, 36))
	close_b.pressed.connect(func() -> void: explore_close_puzzle.emit())
	hdr_hb.add_child(close_b)

	# Middle Row: Left Speech/Prompt + Right Interactive Visual Manipulative
	_exp_puz_mid_hb = HBoxContainer.new()
	_exp_puz_mid_hb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_exp_puz_mid_hb.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_exp_puz_mid_hb.add_theme_constant_override("separation", 14)
	vb.add_child(_exp_puz_mid_hb)

	var left_vb := VBoxContainer.new()
	left_vb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	left_vb.size_flags_vertical = Control.SIZE_EXPAND_FILL
	left_vb.size_flags_stretch_ratio = 1.05
	left_vb.alignment = BoxContainer.ALIGNMENT_BEGIN
	left_vb.add_theme_constant_override("separation", 6)
	_exp_puz_mid_hb.add_child(left_vb)

	var greet_box := PanelContainer.new()
	greet_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	greet_box.add_theme_stylebox_override("panel", _make_pill_flat(Color("#F1F5F9"), 14))
	left_vb.add_child(greet_box)
	_exp_puz_greeting_lbl = Label.new()
	_exp_puz_greeting_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_exp_puz_greeting_lbl.custom_minimum_size = Vector2(320, 0)
	_exp_puz_greeting_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_exp_puz_greeting_lbl.add_theme_font_override("font", _font_body)
	_exp_puz_greeting_lbl.add_theme_font_size_override("font_size", 13)
	_exp_puz_greeting_lbl.add_theme_color_override("font_color", Color("#334155"))
	greet_box.add_child(_pad_hv(_exp_puz_greeting_lbl, 12, 5))

	_exp_puz_prompt_lbl = Label.new()
	_exp_puz_prompt_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_exp_puz_prompt_lbl.custom_minimum_size = Vector2(320, 0)
	_exp_puz_prompt_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_exp_puz_prompt_lbl.add_theme_font_override("font", _font_display)
	_exp_puz_prompt_lbl.add_theme_font_size_override("font_size", 20)
	_exp_puz_prompt_lbl.add_theme_color_override("font_color", Color("#0F172A"))
	left_vb.add_child(_exp_puz_prompt_lbl)

	_exp_puz_feedback_panel = PanelContainer.new()
	_exp_puz_feedback_panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_exp_puz_feedback_panel.visible = false
	left_vb.add_child(_exp_puz_feedback_panel)
	_exp_puz_feedback_lbl = Label.new()
	_exp_puz_feedback_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_exp_puz_feedback_lbl.custom_minimum_size = Vector2(260, 0)
	_exp_puz_feedback_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_exp_puz_feedback_lbl.add_theme_font_override("font", _font_display_med)
	_exp_puz_feedback_lbl.add_theme_font_size_override("font_size", 13)
	_exp_puz_feedback_panel.add_child(_pad_hv(_exp_puz_feedback_lbl, 12, 5))

	# Right Visual & Interactive Manipulative Frame
	_exp_puz_visual_panel = PanelContainer.new()
	_exp_puz_visual_panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_exp_puz_visual_panel.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_exp_puz_visual_panel.size_flags_stretch_ratio = 1.35
	_exp_puz_visual_panel.custom_minimum_size = Vector2(360, 148)
	_exp_puz_visual_panel.clip_contents = true
	_exp_puz_visual_panel.add_theme_stylebox_override("panel", _make_setting_section_style())
	_exp_puz_mid_hb.add_child(_exp_puz_visual_panel)

	var vis_vb := VBoxContainer.new()
	vis_vb.alignment = BoxContainer.ALIGNMENT_CENTER
	vis_vb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	vis_vb.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vis_vb.add_theme_constant_override("separation", 6)
	_exp_puz_visual_panel.add_child(_pad_hv(vis_vb, 10, 6))

	var vis_center := CenterContainer.new()
	vis_vb.add_child(vis_center)
	_exp_puz_visual_box = HBoxContainer.new()
	_exp_puz_visual_box.alignment = BoxContainer.ALIGNMENT_CENTER
	_exp_puz_visual_box.add_theme_constant_override("separation", 10)
	vis_center.add_child(_exp_puz_visual_box)

	_exp_puz_manip_bar = HBoxContainer.new()
	_exp_puz_manip_bar.alignment = BoxContainer.ALIGNMENT_CENTER
	_exp_puz_manip_bar.add_theme_constant_override("separation", 8)
	_exp_puz_manip_bar.visible = false
	vis_vb.add_child(_exp_puz_manip_bar)

	# Bottom Row: 4 Choice Buttons + Continue CTA
	_exp_puz_ch_hb = HBoxContainer.new()
	_exp_puz_ch_hb.add_theme_constant_override("separation", 10)
	vb.add_child(_exp_puz_ch_hb)
	_exp_puz_choice_btns.clear()
	for i in range(4):
		var cb := Button.new()
		cb.text = str(i + 1)
		cb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		cb.custom_minimum_size = Vector2(0, 56)
		cb.focus_mode = Control.FOCUS_NONE
		cb.add_theme_font_override("font", _font_display)
		cb.add_theme_font_size_override("font_size", 24)
		cb.add_theme_color_override("font_color", Color("#FFFFFF"))
		var b_ref: Button = cb
		cb.pressed.connect(func() -> void:
			var val: int = int(b_ref.get_meta("choice_val", 0))
			explore_answer_puzzle.emit(val)
		)
		_exp_puz_ch_hb.add_child(cb)
		_exp_puz_choice_btns.append(cb)

	_exp_puz_replay_btn = Button.new()
	_exp_puz_replay_btn.text = "↻ New Q"
	_exp_puz_replay_btn.custom_minimum_size = Vector2(130, 56)
	_exp_puz_replay_btn.focus_mode = Control.FOCUS_NONE
	_exp_puz_replay_btn.visible = false
	_exp_puz_replay_btn.add_theme_font_override("font", _font_display)
	_exp_puz_replay_btn.add_theme_font_size_override("font_size", 17)
	_exp_puz_replay_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(_exp_puz_replay_btn, Color("#0284C7"), Color("#FFFFFF"), 18, 2, 5)
	_exp_puz_replay_btn.pressed.connect(func() -> void: explore_replay_puzzle.emit())
	_exp_puz_ch_hb.add_child(_exp_puz_replay_btn)

	_exp_puz_continue_btn = Button.new()
	_exp_puz_continue_btn.text = "Awesome! Continue [E]"
	_exp_puz_continue_btn.custom_minimum_size = Vector2(230, 56)
	_exp_puz_continue_btn.focus_mode = Control.FOCUS_NONE
	_exp_puz_continue_btn.visible = false
	_exp_puz_continue_btn.add_theme_font_override("font", _font_display)
	_exp_puz_continue_btn.add_theme_font_size_override("font_size", 18)
	_exp_puz_continue_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(_exp_puz_continue_btn, Color("#34C759"), Color("#FFFFFF"), 18, 2, 5)
	_exp_puz_continue_btn.pressed.connect(func() -> void: explore_close_puzzle.emit())
	_exp_puz_ch_hb.add_child(_exp_puz_continue_btn)


func _build_explore_morph_modal() -> void:
	_explore_morph_modal = Control.new()
	_explore_morph_modal.set_anchors_preset(Control.PRESET_FULL_RECT)
	_explore_morph_modal.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_explore_morph_modal.visible = false
	_explore_hud.add_child(_explore_morph_modal)

	_exp_morph_card = PanelContainer.new()
	_exp_morph_card.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	_exp_morph_card.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_exp_morph_card.clip_contents = true
	_exp_morph_card.offset_left = -360
	_exp_morph_card.offset_right = 360
	_exp_morph_card.offset_top = -436
	_exp_morph_card.offset_bottom = -14
	_exp_morph_card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#A855F7"), 28, 4, 8))
	_explore_morph_modal.add_child(_exp_morph_card)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 10)
	_exp_morph_pad = _pad_hv(vb, 20, 14)
	_exp_morph_card.add_child(_exp_morph_pad)

	var hdr_hb := HBoxContainer.new()
	hdr_hb.add_theme_constant_override("separation", 8)
	vb.add_child(hdr_hb)
	var title := Label.new()
	title.text = "✨ Magic Morph Pad (1 – 20)"
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.add_theme_font_override("font", _font_display)
	title.add_theme_font_size_override("font_size", 22)
	title.add_theme_color_override("font_color", Color("#0F172A"))
	hdr_hb.add_child(title)

	_exp_morph_min_btn = _make_white_pill_button("—", 16, Vector2(38, 38))
	_exp_morph_min_btn.tooltip_text = "Minimize Morph Pad [M]"
	_exp_morph_min_btn.pressed.connect(func() -> void: set_explore_morph_minimized(not _exp_morph_minimized))
	hdr_hb.add_child(_exp_morph_min_btn)

	var close_b := _make_white_pill_button("✕", 16, Vector2(38, 38))
	close_b.pressed.connect(func() -> void: explore_close_morph_pad.emit())
	hdr_hb.add_child(close_b)

	_exp_morph_sub_lbl = Label.new()
	_exp_morph_sub_lbl.text = "Pick any Numberblock 1 to 20 to transform right now!"
	_exp_morph_sub_lbl.add_theme_font_override("font", _font_body_bold)
	_exp_morph_sub_lbl.add_theme_font_size_override("font_size", 14)
	_exp_morph_sub_lbl.add_theme_color_override("font_color", Color("#475569"))
	vb.add_child(_exp_morph_sub_lbl)

	_exp_morph_grid = GridContainer.new()
	_exp_morph_grid.columns = 5
	_exp_morph_grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_exp_morph_grid.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_exp_morph_grid.add_theme_constant_override("h_separation", 8)
	_exp_morph_grid.add_theme_constant_override("v_separation", 8)
	vb.add_child(_exp_morph_grid)

	_exp_morph_btns.clear()
	for id_val in range(1, 21):
		var spec: Dictionary = _get_spec_safe(id_val)
		var btn := Button.new()
		btn.text = "%d\n%s" % [id_val, str(spec.get("name", str(id_val)))]
		btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		btn.size_flags_vertical = Control.SIZE_EXPAND_FILL
		btn.custom_minimum_size = Vector2(96, 66)
		btn.focus_mode = Control.FOCUS_NONE
		btn.add_theme_font_override("font", _font_display)
		btn.add_theme_font_size_override("font_size", 15)
		var pick_id: int = id_val
		btn.pressed.connect(func() -> void: explore_morph_number.emit(pick_id))
		_exp_morph_grid.add_child(btn)
		_exp_morph_btns[id_val] = btn


func update_explore_hud(data: Dictionary) -> void:
	if not is_instance_valid(_explore_hud):
		return
	var pid: int = int(data.get("player_id", 4))
	var spec: Dictionary = _get_spec_safe(pid)
	var p_col: Color = _to_color(spec.get("primary_color", Color("#43A047")))
	_style_nb_badge_panel(_exp_badge_panel, _exp_badge_lbl, pid, p_col, 12)
	_exp_name_lbl.text = "%d %s" % [pid, str(spec.get("name", str(pid))).to_upper()]
	var on_foot: bool = bool(data.get("on_foot", true))
	_exp_mode_lbl.text = "Walking on Foot" if on_foot else "Driving Kart"
	_exp_hop_btn.text = "🏎 Hop In Kart [F]" if on_foot else "🚶 Hop Out [F]"

	var lvl: int = int(data.get("level", 1))
	var rank: String = str(data.get("rank", "Sprout Explorer"))
	var xp_in: int = int(data.get("xp_into", 0))
	var xp_req: int = maxi(1, int(data.get("xp_next", 100)))
	_exp_rank_lbl.text = "Lv.%d %s" % [lvl, rank]
	_exp_xp_lbl.text = "%d / %d XP" % [xp_in, xp_req]
	_exp_xp_bar.value = clampf((float(xp_in) / float(xp_req)) * 100.0, 0.0, 100.0)

	_exp_stars_lbl.text = "★ %d" % int(data.get("stars", 0))
	_exp_quests_lbl.text = "Friends %d/%d" % [int(data.get("quests_done", 0)), int(data.get("quests_total", 8))]
	_exp_chests_total = int(data.get("chests_total", 14))
	_exp_pads_total = int(data.get("pads_total", 12))
	_exp_chests_lbl.text = "Chests %d/%d" % [int(data.get("chests_done", 0)), _exp_chests_total]
	_exp_blobs_lbl.text = "Blobs %d/%d" % [int(data.get("blobs_done", 0)), int(data.get("blobs_total", 24))]
	if is_instance_valid(_exp_pads_lbl):
		_exp_pads_lbl.text = "Pads %d/%d" % [int(data.get("pads_done", 0)), _exp_pads_total]
	_exp_biome_lbl.text = "📍 %s" % str(data.get("biome", "Numberland"))

	if on_foot:
		_exp_dist_lbl.text = "Kart: %dm away" % roundi(float(data.get("kart_dist", 0.0)))
	else:
		_exp_dist_lbl.text = "Speed: %d km/h" % roundi(float(data.get("speed_kmh", 0.0)))

	var can_split: bool = bool(data.get("can_split", pid > 1 and on_foot))
	if is_instance_valid(_exp_split_btn):
		_exp_split_btn.disabled = not can_split
		_exp_split_btn.modulate = Color.WHITE if can_split else Color(0.76, 0.78, 0.84, 0.65)

	var avail_layouts: Array = data.get("available_layouts", [])
	if is_instance_valid(_exp_reshape_btn):
		_exp_reshape_btn.visible = avail_layouts.size() > 1
		var c_a: int = int(data.get("active_cols", 0))
		var r_a: int = int(data.get("active_rows", 0))
		if c_a > 0 and r_a > 0:
			_exp_reshape_btn.text = "⊞ %d×%d [V]" % [c_a, r_a]
		else:
			_exp_reshape_btn.text = "⊞ Reshape [V]"

	var is_split: bool = bool(data.get("split_screen", false))
	if is_instance_valid(_exp_p2_pill):
		_exp_p2_pill.visible = is_split
		if is_split:
			var p2_id: int = int(data.get("p2_id", 1))
			var p2_foot: bool = bool(data.get("p2_on_foot", true))
			_exp_p2_lbl.text = "2P Co-Op · P2 #%d (%s) · Arrows + /" % [p2_id, "On Foot" if p2_foot else "In Kart"]
			var can_team: bool = bool(data.get("can_team_combine", false))
			_exp_team_combine_btn.visible = can_team
			if can_team:
				_exp_team_combine_btn.text = "🤝 %d + %d = %d [G]" % [pid, p2_id, pid + p2_id]

	var pad_fb: String = str(data.get("pad_feedback", ""))
	if is_instance_valid(_exp_pad_feedback_panel):
		_exp_pad_feedback_panel.visible = (not pad_fb.is_empty()) and (not _exp_hud_minimized)
		if not pad_fb.is_empty():
			_exp_pad_feedback_lbl.text = pad_fb

	var prompt_lbl: String = str(data.get("prompt_label", ""))
	_exp_prompt_btn.visible = not prompt_lbl.is_empty()
	if not prompt_lbl.is_empty():
		_exp_prompt_btn.text = prompt_lbl

	if is_instance_valid(_exp_bot_action_bar):
		_exp_bot_action_bar.visible = not _explore_puzzle_modal.visible and not is_explore_morph_blocking() and not is_explore_world_map_open()

	var edu_lvl: String = str(data.get("education_level", "builder-4-6"))
	_sync_edu_pill_group(_exp_hud_edu_btns, edu_lvl)
	if _explore_puzzle_modal.visible:
		_sync_edu_pill_group(_exp_modal_edu_btns, edu_lvl)

	if is_instance_valid(_explore_minimap):
		var map_data: Dictionary = data.get("map", {}) as Dictionary
		map_data["player_color"] = p_col
		_explore_minimap.update_explore_map(map_data)

	var want_map: bool = bool(data.get("world_map_open", false))
	if is_instance_valid(_explore_world_map_modal):
		_explore_world_map_modal.visible = want_map
		if want_map:
			update_explore_world_map(data)


func is_explore_world_map_open() -> bool:
	return is_instance_valid(_explore_world_map_modal) and _explore_world_map_modal.visible


func set_explore_world_map_open(open_flag: bool) -> void:
	if is_instance_valid(_explore_world_map_modal):
		_explore_world_map_modal.visible = open_flag


func update_explore_world_map(data: Dictionary) -> void:
	if not is_instance_valid(_explore_world_map_modal):
		return
	var unlocked_d: Dictionary = data.get("unlocked_realms", {}) as Dictionary
	var completed_sh: Dictionary = data.get("completed_shrines", {}) as Dictionary
	if is_instance_valid(_exp_wm_sub_lbl):
		_exp_wm_sub_lbl.text = "%d/8 Realms Unlocked • %d/24 Shrines Solved" % [
			unlocked_d.size(),
			completed_sh.size(),
		]
	var points: Array = data.get("teleport_points", [])
	if _exp_wm_selected_id.is_empty() and points.size() > 0:
		for pt_v in points:
			var pt: Dictionary = pt_v as Dictionary
			if str(pt.get("kind", "")) == "realm" and bool(pt.get("unlocked", false)):
				_exp_wm_selected_id = str(pt.get("id", ""))
				break
		if _exp_wm_selected_id.is_empty():
			_exp_wm_selected_id = str((points[0] as Dictionary).get("id", ""))

	var sig_parts := PackedStringArray()
	for pt_v in points:
		var pt: Dictionary = pt_v as Dictionary
		sig_parts.append("%s:%d:%d:%d" % [
			str(pt.get("id", "")),
			1 if bool(pt.get("unlocked", false)) else 0,
			1 if bool(pt.get("done", false)) else 0,
			int(pt.get("solved_count", 0)),
		])
	var sig: String = "|".join(sig_parts)
	if sig != _exp_wm_last_sig:
		_exp_wm_last_sig = sig
		_rebuild_explore_world_map_list(points)

	for bid in _exp_wm_item_btns.keys():
		var b: Button = _exp_wm_item_btns[bid] as Button
		if is_instance_valid(b):
			var is_sel: bool = (str(bid) == _exp_wm_selected_id)
			b.modulate = Color(1.06, 1.03, 0.88, 1.0) if is_sel else Color.WHITE

	_sync_explore_world_map_footer(points)
	if is_instance_valid(_exp_wm_canvas):
		var map_data: Dictionary = (data.get("map", {}) as Dictionary).duplicate()
		var pid: int = int(data.get("player_id", 4))
		var spec: Dictionary = _get_spec_safe(pid)
		map_data["player_color"] = _to_color(spec.get("primary_color", Color("#43A047")))
		map_data["teleport_points"] = points
		map_data["selected_id"] = _exp_wm_selected_id
		_exp_wm_canvas.update_world_map(map_data)


func _rebuild_explore_world_map_list(points: Array) -> void:
	if not is_instance_valid(_exp_wm_list_vb):
		return
	for c in _exp_wm_list_vb.get_children():
		c.queue_free()
	_exp_wm_item_btns.clear()

	var hub_hdr := Label.new()
	hub_hdr.text = "HUB ISLAND & FRIENDS"
	hub_hdr.add_theme_font_override("font", _font_display)
	hub_hdr.add_theme_font_size_override("font_size", 13)
	hub_hdr.add_theme_color_override("font_color", Color("#475569"))
	_exp_wm_list_vb.add_child(hub_hdr)

	var hub_grid := GridContainer.new()
	hub_grid.columns = 2
	hub_grid.add_theme_constant_override("h_separation", 6)
	hub_grid.add_theme_constant_override("v_separation", 6)
	_exp_wm_list_vb.add_child(hub_grid)

	for pt_v in points:
		var pt: Dictionary = pt_v as Dictionary
		var kind: String = str(pt.get("kind", ""))
		if kind != "hub" and kind != "npc":
			continue
		var pid_str: String = str(pt.get("id", ""))
		var b := Button.new()
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.custom_minimum_size = Vector2(120, 40)
		b.focus_mode = Control.FOCUS_NONE
		var check_str: String = " ✓" if bool(pt.get("done", false)) else ""
		b.text = "%s%s" % [str(pt.get("label", "")), check_str]
		b.add_theme_font_override("font", _font_body_bold)
		b.add_theme_font_size_override("font_size", 12)
		b.add_theme_color_override("font_color", Color("#0F172A"))
		b.add_theme_stylebox_override("normal", _make_toy_tile_style(Color("#EFF6FF"), Color("#93C5FD"), 12, 2, 2))
		b.pressed.connect(func() -> void:
			_exp_wm_selected_id = pid_str
			explore_teleport_requested.emit(pid_str)
		)
		hub_grid.add_child(b)
		_exp_wm_item_btns[pid_str] = b

	var realm_hdr := Label.new()
	realm_hdr.text = "NUMBERBLOCK ARCHIPELAGO (8 REALMS)"
	realm_hdr.add_theme_font_override("font", _font_display)
	realm_hdr.add_theme_font_size_override("font_size", 13)
	realm_hdr.add_theme_color_override("font_color", Color("#475569"))
	_exp_wm_list_vb.add_child(realm_hdr)

	for pt_v in points:
		var pt: Dictionary = pt_v as Dictionary
		if str(pt.get("kind", "")) != "realm":
			continue
		var rid_str: String = str(pt.get("id", ""))
		var unl: bool = bool(pt.get("unlocked", false))
		var num_v: int = int(pt.get("num", 1))
		var rb := Button.new()
		rb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		rb.custom_minimum_size = Vector2(220, 44)
		rb.focus_mode = Control.FOCUS_NONE
		if unl:
			rb.text = "#%d %s (%d/3 ★)" % [num_v, str(pt.get("label", "")), int(pt.get("solved_count", 0))]
			rb.add_theme_color_override("font_color", Color("#0F172A"))
			rb.add_theme_stylebox_override("normal", _make_toy_tile_style(Color("#ECFDF5"), Color("#34D399"), 12, 2, 2))
		else:
			rb.text = "🔒 #%d %s (Help #%d)" % [num_v, str(pt.get("label", "")), num_v]
			rb.add_theme_color_override("font_color", Color("#64748B"))
			rb.add_theme_stylebox_override("normal", _make_toy_tile_style(Color("#F1F5F9"), Color("#CBD5E1"), 12, 2, 1))
		rb.add_theme_font_override("font", _font_body_bold)
		rb.add_theme_font_size_override("font_size", 12)
		rb.pressed.connect(func() -> void:
			_exp_wm_selected_id = rid_str
			if unl:
				explore_teleport_requested.emit(rid_str)
			else:
				_sync_explore_world_map_footer(points)
		)
		_exp_wm_list_vb.add_child(rb)
		_exp_wm_item_btns[rid_str] = rb

		if unl:
			var sh_hb := HBoxContainer.new()
			sh_hb.add_theme_constant_override("separation", 4)
			for sh_v in points:
				var spt: Dictionary = sh_v as Dictionary
				if str(spt.get("kind", "")) != "shrine" or str(spt.get("realm_id", "")) != rid_str:
					continue
				var sid_str: String = str(spt.get("id", ""))
				var sdone: bool = bool(spt.get("done", false))
				var sh_short: String = str(spt.get("label", "")).replace(" Shrine", "")
				var sb := Button.new()
				sb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
				sb.custom_minimum_size = Vector2(68, 42)
				sb.focus_mode = Control.FOCUS_NONE
				sb.text = ("✓ %s\n✓ Solved • Tap for New Q" % sh_short) if sdone else ("★ %s" % sh_short)
				if sdone:
					sb.tooltip_text = "✓ Solved • Tap for New Q"
				sb.add_theme_font_override("font", _font_body_bold)
				sb.add_theme_font_size_override("font_size", 10 if sdone else 11)
				sb.add_theme_color_override("font_color", Color("#166534") if sdone else Color("#4C1D95"))
				sb.add_theme_stylebox_override(
					"normal",
					_make_toy_tile_style(Color("#DCFCE7") if sdone else Color("#F5F3FF"), Color("#86EFAC") if sdone else Color("#C4B5FD"), 10, 2, 1)
				)
				sb.pressed.connect(func() -> void:
					_exp_wm_selected_id = sid_str
					explore_teleport_requested.emit(sid_str)
				)
				sh_hb.add_child(sb)
				_exp_wm_item_btns[sid_str] = sb
			_exp_wm_list_vb.add_child(sh_hb)

			var extra_hb := HBoxContainer.new()
			extra_hb.add_theme_constant_override("separation", 4)
			var extra_count: int = 0
			for ex_v in points:
				var ept: Dictionary = ex_v as Dictionary
				var ekind: String = str(ept.get("kind", ""))
				if str(ept.get("realm_id", "")) != rid_str:
					continue
				if ekind != "realm-host" and ekind != "realm-chest" and ekind != "pad":
					continue
				var eid_str: String = str(ept.get("id", ""))
				var edone: bool = bool(ept.get("done", false))
				var eb := Button.new()
				eb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
				eb.custom_minimum_size = Vector2(60, 28)
				eb.focus_mode = Control.FOCUS_NONE
				var icon_txt: String = "👋"
				var fill_c: Color = Color("#F0F9FF")
				var bdr_c: Color = Color("#7DD3FC")
				var txt_c: Color = Color("#0369A1")
				if ekind == "realm-chest":
					icon_txt = "✓" if edone else "🎁"
					fill_c = Color("#FEF9C3") if not edone else Color("#DCFCE7")
					bdr_c = Color("#FACC15") if not edone else Color("#86EFAC")
					txt_c = Color("#92400E") if not edone else Color("#166534")
				elif ekind == "pad":
					icon_txt = "✓" if edone else "⬡"
					fill_c = Color("#FCE7F3") if not edone else Color("#DCFCE7")
					bdr_c = Color("#F472B6") if not edone else Color("#86EFAC")
					txt_c = Color("#9D174D") if not edone else Color("#166534")
				elif edone:
					icon_txt = "✓"
					fill_c = Color("#DCFCE7")
					bdr_c = Color("#86EFAC")
					txt_c = Color("#166534")
				eb.text = "%s %s" % [icon_txt, str(ept.get("short_label", ept.get("label", "")))]
				eb.add_theme_font_override("font", _font_body_bold)
				eb.add_theme_font_size_override("font_size", 10)
				eb.add_theme_color_override("font_color", txt_c)
				eb.add_theme_stylebox_override("normal", _make_toy_tile_style(fill_c, bdr_c, 8, 2, 1))
				eb.pressed.connect(func() -> void:
					_exp_wm_selected_id = eid_str
					explore_teleport_requested.emit(eid_str)
				)
				extra_hb.add_child(eb)
				_exp_wm_item_btns[eid_str] = eb
				extra_count += 1
			if extra_count > 0:
				_exp_wm_list_vb.add_child(extra_hb)


func _sync_explore_world_map_footer(points: Array) -> void:
	if not is_instance_valid(_exp_wm_go_btn):
		return
	var found: Dictionary = {}
	for pt_v in points:
		var pt: Dictionary = pt_v as Dictionary
		if str(pt.get("id", "")) == _exp_wm_selected_id:
			found = pt
			break
	if found.is_empty():
		_exp_wm_detail_title.text = "Select a Destination"
		_exp_wm_detail_sub.text = "Click any island, friend, or shrine to view or teleport!"
		_exp_wm_go_btn.disabled = true
		_exp_wm_go_btn.text = "Select Point"
		_exp_wm_go_btn.set_meta("target_id", "")
		return
	if bool(found.get("unlocked", false)):
		var fkind: String = str(found.get("kind", ""))
		var fdone: bool = bool(found.get("done", false))
		_exp_wm_detail_title.text = str(found.get("label", ""))
		if fkind == "shrine" and fdone:
			_exp_wm_detail_sub.text = "✓ Solved • Tap for New Q"
			_exp_wm_go_btn.text = "Warp for New Q!"
		else:
			_exp_wm_detail_sub.text = str(found.get("subtitle", ""))
			_exp_wm_go_btn.text = "Teleport Here!"
		_exp_wm_go_btn.disabled = false
		_exp_wm_go_btn.set_meta("target_id", str(found.get("id", "")))
		_apply_toy_btn_states(_exp_wm_go_btn, Color("#22C55E"), Color("#FFFFFF"), 14, 2, 4)
	else:
		_exp_wm_detail_title.text = "🔒 %s" % str(found.get("label", ""))
		_exp_wm_detail_sub.text = str(found.get("locked_hint", "Help this Numberblock on Hub Island first!"))
		var npc_tp: String = str(found.get("unlock_npc_tp", "hub-welcome"))
		_exp_wm_go_btn.disabled = npc_tp.is_empty()
		_exp_wm_go_btn.text = "Go Help #%d on Hub" % int(found.get("num", 1))
		_exp_wm_go_btn.set_meta("target_id", npc_tp)
		_apply_toy_btn_states(_exp_wm_go_btn, Color("#F59E0B"), Color("#FFFFFF"), 14, 2, 4)


func _build_explore_world_map_modal() -> void:
	_explore_world_map_modal = Control.new()
	_explore_world_map_modal.set_anchors_preset(Control.PRESET_FULL_RECT)
	_explore_world_map_modal.mouse_filter = Control.MOUSE_FILTER_STOP
	_explore_world_map_modal.visible = false
	_explore_hud.add_child(_explore_world_map_modal)

	var dim := Button.new()
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.focus_mode = Control.FOCUS_NONE
	dim.flat = true
	var dim_sb := StyleBoxFlat.new()
	dim_sb.bg_color = Color(0.04, 0.09, 0.20, 0.72)
	dim.add_theme_stylebox_override("normal", dim_sb)
	dim.add_theme_stylebox_override("hover", dim_sb)
	dim.add_theme_stylebox_override("pressed", dim_sb)
	dim.pressed.connect(func() -> void: explore_world_map_toggled.emit(false))
	_explore_world_map_modal.add_child(dim)

	var center_c := CenterContainer.new()
	center_c.set_anchors_preset(Control.PRESET_FULL_RECT)
	center_c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_explore_world_map_modal.add_child(center_c)

	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(920, 580)
	card.clip_contents = true
	card.add_theme_stylebox_override("panel", _make_white_card_style(Color("#38BDF8"), 28, 4, 8))
	center_c.add_child(card)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	card.add_child(_pad_hv(vb, 16, 12))

	var hdr := HBoxContainer.new()
	hdr.add_theme_constant_override("separation", 10)
	vb.add_child(hdr)

	var title_vb := VBoxContainer.new()
	title_vb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title_vb.add_theme_constant_override("separation", 2)
	hdr.add_child(title_vb)

	var ttl := Label.new()
	ttl.text = "🗺️ Numberland World Map"
	ttl.add_theme_font_override("font", _font_display)
	ttl.add_theme_font_size_override("font_size", 22)
	ttl.add_theme_color_override("font_color", Color("#0F172A"))
	title_vb.add_child(ttl)

	_exp_wm_sub_lbl = Label.new()
	_exp_wm_sub_lbl.text = "0/8 Realms Unlocked • 0/24 Shrines Solved"
	_exp_wm_sub_lbl.add_theme_font_override("font", _font_body_bold)
	_exp_wm_sub_lbl.add_theme_font_size_override("font_size", 13)
	_exp_wm_sub_lbl.add_theme_color_override("font_color", Color("#0284C7"))
	title_vb.add_child(_exp_wm_sub_lbl)

	var close_b := _make_white_pill_button("✕", 18, Vector2(42, 42))
	close_b.tooltip_text = "Close Map [Tab / Esc]"
	close_b.pressed.connect(func() -> void: explore_world_map_toggled.emit(false))
	hdr.add_child(close_b)

	var body_hb := HBoxContainer.new()
	body_hb.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body_hb.add_theme_constant_override("separation", 14)
	vb.add_child(body_hb)

	var left_vb := VBoxContainer.new()
	left_vb.add_theme_constant_override("separation", 8)
	body_hb.add_child(left_vb)

	var map_panel := PanelContainer.new()
	map_panel.add_theme_stylebox_override("panel", _make_white_card_style(Color("#93C5FD"), 20, 3, 4))
	left_vb.add_child(map_panel)

	_exp_wm_canvas = ExploreWorldMapCanvas.new()
	_exp_wm_canvas.custom_minimum_size = Vector2(410, 410)
	_exp_wm_canvas.point_selected.connect(func(pid_str: String) -> void:
		_exp_wm_selected_id = pid_str
		_exp_wm_last_sig = ""
	)
	_exp_wm_canvas.point_activated.connect(func(pid_str: String) -> void:
		_exp_wm_selected_id = pid_str
		explore_teleport_requested.emit(pid_str)
	)
	map_panel.add_child(_pad_hv(_exp_wm_canvas, 4, 4))

	var foot_p := PanelContainer.new()
	foot_p.add_theme_stylebox_override("panel", _make_white_card_style(Color("#DBEAFE"), 16, 2, 2))
	left_vb.add_child(foot_p)

	var foot_hb := HBoxContainer.new()
	foot_hb.add_theme_constant_override("separation", 10)
	foot_p.add_child(_pad_hv(foot_hb, 12, 6))

	var det_vb := VBoxContainer.new()
	det_vb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	det_vb.add_theme_constant_override("separation", 2)
	foot_hb.add_child(det_vb)

	_exp_wm_detail_title = Label.new()
	_exp_wm_detail_title.text = "Select a Destination"
	_exp_wm_detail_title.clip_text = true
	_exp_wm_detail_title.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_exp_wm_detail_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_exp_wm_detail_title.add_theme_font_override("font", _font_display)
	_exp_wm_detail_title.add_theme_font_size_override("font_size", 15)
	_exp_wm_detail_title.add_theme_color_override("font_color", Color("#0F172A"))
	det_vb.add_child(_exp_wm_detail_title)

	_exp_wm_detail_sub = Label.new()
	_exp_wm_detail_sub.text = "Tap any island, friend, or shrine!"
	_exp_wm_detail_sub.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_exp_wm_detail_sub.custom_minimum_size = Vector2(240, 0)
	_exp_wm_detail_sub.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_exp_wm_detail_sub.add_theme_font_override("font", _font_body_bold)
	_exp_wm_detail_sub.add_theme_font_size_override("font_size", 12)
	_exp_wm_detail_sub.add_theme_color_override("font_color", Color("#475569"))
	det_vb.add_child(_exp_wm_detail_sub)

	_exp_wm_go_btn = Button.new()
	_exp_wm_go_btn.text = "Teleport Here!"
	_exp_wm_go_btn.custom_minimum_size = Vector2(142, 40)
	_exp_wm_go_btn.focus_mode = Control.FOCUS_NONE
	_exp_wm_go_btn.add_theme_font_override("font", _font_display)
	_exp_wm_go_btn.add_theme_font_size_override("font_size", 14)
	_exp_wm_go_btn.add_theme_color_override("font_color", Color("#FFFFFF"))
	_apply_toy_btn_states(_exp_wm_go_btn, Color("#22C55E"), Color("#FFFFFF"), 14, 2, 4)
	_exp_wm_go_btn.pressed.connect(func() -> void:
		var tid: String = str(_exp_wm_go_btn.get_meta("target_id", ""))
		if not tid.is_empty():
			explore_teleport_requested.emit(tid)
	)
	foot_hb.add_child(_exp_wm_go_btn)

	var scroll := ScrollContainer.new()
	scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body_hb.add_child(scroll)

	_exp_wm_list_vb = VBoxContainer.new()
	_exp_wm_list_vb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_exp_wm_list_vb.add_theme_constant_override("separation", 6)
	scroll.add_child(_exp_wm_list_vb)


func show_explore_toast(title: String, subtitle: String, border_col: Color = Color("#10B981")) -> void:
	if not is_instance_valid(_exp_toast_panel):
		return
	_exp_toast_title_lbl.text = title
	_exp_toast_sub_lbl.text = subtitle
	_exp_toast_sub_lbl.visible = not subtitle.is_empty()
	_exp_toast_panel.add_theme_stylebox_override("panel", _make_white_card_style(border_col, 24, 3, 6))
	_exp_toast_panel.visible = true
	_exp_toast_timer = 2.8


func show_realm_arrival_banner(realm_name: String, accent_color: Color = Color("#F59E0B")) -> void:
	if realm_name.is_empty() or not is_instance_valid(_exp_realm_banner_panel):
		return
	var rim_col: Color = Color("#F59E0B") if accent_color.get_luminance() > 0.85 else accent_color
	_exp_realm_banner_eyebrow.text = "★ ENTERING REALM ★"
	_exp_realm_banner_eyebrow.add_theme_color_override("font_color", rim_col.darkened(0.15))
	_exp_realm_banner_title.text = realm_name
	_exp_realm_banner_panel.add_theme_stylebox_override("panel", _make_white_card_style(rim_col, 24, 3, 6))
	if is_instance_valid(_exp_realm_banner_center):
		var pad_vis: bool = is_instance_valid(_exp_pad_feedback_panel) and _exp_pad_feedback_panel.visible
		_exp_realm_banner_center.offset_top = 194 if pad_vis else 150
		_exp_realm_banner_center.offset_bottom = 264 if pad_vis else 220
	_exp_realm_banner_panel.visible = not _exp_hud_minimized
	_exp_realm_banner_panel.modulate.a = 0.0
	_exp_realm_banner_panel.scale = Vector2.ONE
	_exp_realm_banner_dur = 2.4
	_exp_realm_banner_timer = _exp_realm_banner_dur


func mark_explore_choice_missed(val: int) -> void:
	_exp_puz_missed_vals[val] = true


func set_explore_count_along_step(step: int, total: int) -> void:
	if is_instance_valid(_exp_puz_count_btn):
		if step > 0 and total > 0:
			_exp_puz_count_btn.text = "Counting %d / %d 🔊" % [step, total]
		else:
			_exp_puz_count_btn.text = "Count With Me! 🔊"
	for i in range(_exp_puz_visual_items.size()):
		var ctrl: Control = _exp_puz_visual_items[i]
		if not is_instance_valid(ctrl):
			continue
		ctrl.pivot_offset = ctrl.size * 0.5
		if step > 0 and i == step - 1:
			ctrl.scale = Vector2(1.18, 1.18)
			ctrl.modulate = Color(1.18, 1.12, 0.72, 1.0)
		elif step > 0 and i < step - 1:
			ctrl.scale = Vector2.ONE
			ctrl.modulate = Color.WHITE
		else:
			ctrl.scale = Vector2.ONE
			ctrl.modulate = Color.WHITE


func show_explore_puzzle(puzzle: Dictionary, solved: bool = false, feedback: String = "", focus_idx: int = 0) -> void:
	if not is_instance_valid(_explore_puzzle_modal):
		return
	var p_id: String = str(puzzle.get("id", ""))
	if not _explore_puzzle_modal.visible or p_id != _exp_puz_last_id:
		set_explore_puzzle_minimized(false)
	if p_id != _exp_puz_last_id or (not solved and feedback.is_empty()):
		_exp_puz_last_id = p_id
		_exp_puz_missed_vals.clear()
		_exp_puz_tap_count = 0
		_exp_puz_baskets.clear()
	_exp_puz_current_data = puzzle
	_exp_puz_solved = solved
	_exp_puz_focus_idx = clampi(focus_idx, 0, 3)

	var spk_num: int = clampi(int(puzzle.get("speaker_number", 4)), 1, 20)
	var spk_spec: Dictionary = _get_spec_safe(spk_num)
	var spk_col: Color = _to_color(spk_spec.get("primary_color", Color("#10B981")))
	var card_brd: Color = Color("#F59E0B") if spk_col.get_luminance() > 0.85 else spk_col

	_exp_puz_card.add_theme_stylebox_override("panel", _make_white_card_style(card_brd, 26, 4, 8))
	_style_nb_badge_panel(_exp_puz_badge_panel, _exp_puz_badge_lbl, spk_num, spk_col, 12)

	var edu_lvl: String = str(puzzle.get("education_level", "builder-4-6"))
	var age_txt: String = "Ages 2–4" if edu_lvl == "explorer-2-4" else ("Ages 6–8" if edu_lvl == "master-6-8" else "Ages 4–6")
	_exp_puz_title_lbl.text = str(puzzle.get("title", "Math Quest"))
	_exp_puz_skill_lbl.text = "%s  •  %s  •  +%d XP  ★ +%d" % [
		str(puzzle.get("speaker_name", "Friend")),
		str(puzzle.get("skill_tag", age_txt)),
		int(puzzle.get("xp_reward", 50)),
		int(puzzle.get("star_reward", 4)),
	]
	_sync_edu_pill_group(_exp_modal_edu_btns, edu_lvl)

	_exp_puz_greeting_lbl.text = str(puzzle.get("greeting", ""))
	_exp_puz_prompt_lbl.text = str(puzzle.get("prompt", ""))
	_rebuild_explore_puzzle_visual(puzzle)

	var choices: Array = puzzle.get("choices", [1, 2, 3, 4])
	var correct_v: int = int(puzzle.get("correct_choice", 1))
	var btn_palette: Array[Color] = [Color("#0284C7"), Color("#7E57C2"), Color("#FB8C00"), Color("#10B981")]
	for i in range(_exp_puz_choice_btns.size()):
		var btn: Button = _exp_puz_choice_btns[i]
		if i < choices.size():
			var val: int = int(choices[i])
			var is_missed: bool = _exp_puz_missed_vals.has(val)
			btn.visible = true
			btn.disabled = solved or is_missed
			btn.text = "%d ✕" % val if is_missed else str(val)
			btn.set_meta("choice_val", val)
			var base_c: Color = btn_palette[i % btn_palette.size()]
			if solved and val == correct_v:
				base_c = Color("#22C55E")
			elif is_missed:
				base_c = Color("#94A3B8")
			btn.modulate = Color(0.75, 0.78, 0.84, 0.58) if is_missed else Color.WHITE
			var is_foc: bool = (i == _exp_puz_focus_idx and not solved and not is_missed)
			var brd_c: Color = Color("#FACC15") if is_foc else Color("#FFFFFF")
			var bw: int = 5 if is_foc else 3
			_apply_toy_btn_states(btn, base_c, brd_c, 16, bw, 5)
			btn.add_theme_stylebox_override("hover", _make_toy_tile_style(base_c.lightened(0.11), Color("#FACC15"), 16, 4, 5))
			btn.add_theme_stylebox_override("disabled", _make_toy_tile_style(base_c, Color("#FFFFFF"), 16, 3, 2))
		else:
			btn.visible = false

	var allow_replay: bool = solved and bool(puzzle.get("can_replay", true))
	if is_instance_valid(_exp_puz_replay_btn):
		_exp_puz_replay_btn.visible = allow_replay
	if solved:
		_exp_puz_feedback_panel.visible = true
		_exp_puz_feedback_panel.add_theme_stylebox_override("panel", _make_pill_flat(Color("#DCFCE7"), 14))
		_exp_puz_feedback_lbl.text = "★ %s" % str(puzzle.get("celebration", "Awesome!"))
		_exp_puz_feedback_lbl.add_theme_color_override("font_color", Color("#166534"))
		_exp_puz_continue_btn.visible = true
	elif not feedback.is_empty():
		_exp_puz_feedback_panel.visible = true
		_exp_puz_feedback_panel.add_theme_stylebox_override("panel", _make_pill_flat(Color("#FEF3C7"), 14))
		_exp_puz_feedback_lbl.text = "💡 %s" % feedback
		_exp_puz_feedback_lbl.add_theme_color_override("font_color", Color("#92400E"))
		_exp_puz_continue_btn.visible = false
	else:
		_exp_puz_feedback_panel.visible = false
		_exp_puz_continue_btn.visible = false

	_explore_puzzle_modal.visible = true
	if is_instance_valid(_exp_bot_action_bar):
		_exp_bot_action_bar.visible = false
	_sync_explore_puzzle_card_rect()
	call_deferred("_sync_explore_puzzle_card_rect")


func show_explore_puzzle_feedback(msg: String, is_success: bool = false) -> void:
	if not is_instance_valid(_exp_puz_feedback_panel) or not is_instance_valid(_exp_puz_feedback_lbl):
		return
	if msg.is_empty():
		_exp_puz_feedback_panel.visible = false
	else:
		_exp_puz_feedback_panel.visible = true
		if is_success:
			_exp_puz_feedback_panel.add_theme_stylebox_override("panel", _make_pill_flat(Color("#DCFCE7"), 14))
			_exp_puz_feedback_lbl.text = "★ %s" % msg
			_exp_puz_feedback_lbl.add_theme_color_override("font_color", Color("#166534"))
		else:
			_exp_puz_feedback_panel.add_theme_stylebox_override("panel", _make_pill_flat(Color("#FEF3C7"), 14))
			_exp_puz_feedback_lbl.text = "💡 %s" % msg
			_exp_puz_feedback_lbl.add_theme_color_override("font_color", Color("#92400E"))
	_sync_explore_puzzle_card_rect()
	call_deferred("_sync_explore_puzzle_card_rect")


func show_explore_puzzle_hint(hint: String) -> void:
	show_explore_puzzle_feedback(hint, false)


func _sync_explore_puzzle_card_rect() -> void:
	if not is_instance_valid(_exp_puz_card):
		return
	var vp: Viewport = get_viewport()
	var vp_sz: Vector2 = vp.get_visible_rect().size if vp != null else Vector2(1280.0, 720.0)
	var vp_w: float = maxf(640.0, vp_sz.x)
	var margin: float = 24.0 if vp_w < 1120.0 else 44.0
	var target_h: float = 64.0 if _exp_puz_minimized else 338.0
	var target_top: float = -78.0 if _exp_puz_minimized else -352.0
	var target_w: float = maxf(320.0, vp_w - 2.0 * margin)
	if is_instance_valid(_exp_puz_pad):
		var v_pad: int = 4 if _exp_puz_minimized else 10
		_exp_puz_pad.add_theme_constant_override("margin_top", v_pad)
		_exp_puz_pad.add_theme_constant_override("margin_bottom", v_pad)
	if is_instance_valid(_exp_puz_badge_panel):
		_exp_puz_badge_panel.custom_minimum_size = Vector2(36, 36) if _exp_puz_minimized else Vector2(40, 40)
	_exp_puz_card.anchor_left = 0.0
	_exp_puz_card.anchor_right = 1.0
	_exp_puz_card.anchor_top = 1.0
	_exp_puz_card.anchor_bottom = 1.0
	_exp_puz_card.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_exp_puz_card.clip_contents = true
	_exp_puz_card.custom_minimum_size = Vector2(0.0, target_h)
	_exp_puz_card.offset_left = margin
	_exp_puz_card.offset_right = -margin
	_exp_puz_card.offset_top = target_top
	_exp_puz_card.offset_bottom = -14.0
	if _exp_puz_card.is_inside_tree() and _exp_puz_card.size.y > target_h + 1.0:
		_exp_puz_card.set_deferred("size", Vector2(target_w, target_h))


func set_explore_puzzle_focus(idx: int) -> void:
	_exp_puz_focus_idx = clampi(idx, 0, 3)
	var btn_palette: Array[Color] = [Color("#0284C7"), Color("#7E57C2"), Color("#FB8C00"), Color("#10B981")]
	for i in range(_exp_puz_choice_btns.size()):
		var btn: Button = _exp_puz_choice_btns[i]
		if not is_instance_valid(btn) or not btn.visible or _exp_puz_solved or btn.disabled:
			continue
		var base_c: Color = btn_palette[i % btn_palette.size()]
		var is_foc: bool = (i == _exp_puz_focus_idx)
		_apply_toy_btn_states(btn, base_c.lightened(0.06) if is_foc else base_c, Color("#FACC15") if is_foc else Color("#FFFFFF"), 16, 5 if is_foc else 3, 5)
		btn.add_theme_stylebox_override("hover", _make_toy_tile_style(base_c.lightened(0.11), Color("#FACC15"), 16, 4, 5))


func get_explore_puzzle_choice_value(idx: int) -> int:
	if idx < 0 or idx >= _exp_puz_choice_btns.size():
		return 0
	return int(_exp_puz_choice_btns[idx].get_meta("choice_val", 0))


func close_explore_puzzle() -> void:
	set_explore_puzzle_minimized(false)
	if is_instance_valid(_explore_puzzle_modal):
		_explore_puzzle_modal.visible = false
	if is_instance_valid(_exp_bot_action_bar):
		_exp_bot_action_bar.visible = true
	set_explore_count_along_step(0, 0)


func is_explore_puzzle_minimized() -> bool:
	return _exp_puz_minimized


func set_explore_puzzle_minimized(min_flag: bool) -> void:
	_exp_puz_minimized = min_flag
	if is_instance_valid(_exp_puz_mid_hb):
		_exp_puz_mid_hb.visible = not min_flag
	if is_instance_valid(_exp_puz_ch_hb):
		_exp_puz_ch_hb.visible = not min_flag
	if is_instance_valid(_exp_puz_min_btn):
		_exp_puz_min_btn.text = "▲" if min_flag else "—"
		_exp_puz_min_btn.tooltip_text = "Restore Window [M]" if min_flag else "Minimize Window [M]"
	_sync_explore_puzzle_card_rect()
	call_deferred("_sync_explore_puzzle_card_rect")


func open_explore_morph_pad(active_id: int) -> void:
	if not is_instance_valid(_explore_morph_modal):
		return
	set_explore_morph_minimized(false)
	_exp_morph_focus_id = clampi(active_id, 1, 20)
	refresh_explore_morph_pad(active_id, _exp_morph_focus_id)
	_explore_morph_modal.visible = true


func refresh_explore_morph_pad(active_id: int, focus_id: int) -> void:
	_exp_morph_focus_id = clampi(focus_id, 1, 20)
	for k in _exp_morph_btns.keys():
		var rid: int = int(k)
		var btn: Button = _exp_morph_btns[k] as Button
		if not is_instance_valid(btn):
			continue
		var spec: Dictionary = _get_spec_safe(rid)
		var sc: Color = _to_color(spec.get("primary_color", Color("#475569")))
		var is_light: bool = sc.get_luminance() > 0.72
		var is_act: bool = (rid == active_id)
		var is_foc: bool = (rid == _exp_morph_focus_id)
		var brd: Color = Color("#FACC15") if is_foc else (Color("#10B981") if is_act else (Color("#E53935") if rid in [10, 11] else Color("#FFFFFF")))
		var bw: int = 5 if (is_foc or is_act) else 2
		_apply_toy_btn_states(btn, sc, brd, 14, bw, 4)
		btn.add_theme_stylebox_override("hover", _make_toy_tile_style(sc.lightened(0.10), Color("#FACC15"), 14, 4, 4))
		btn.add_theme_color_override("font_color", Color("#1E293B") if is_light else Color("#FFFFFF"))
		btn.add_theme_color_override("font_hover_color", Color("#1E293B") if is_light else Color("#FFFFFF"))


func close_explore_morph_pad() -> void:
	set_explore_morph_minimized(false)
	if is_instance_valid(_explore_morph_modal):
		_explore_morph_modal.visible = false


func is_explore_morph_minimized() -> bool:
	return _exp_morph_minimized


func is_explore_morph_blocking() -> bool:
	return is_explore_morph_open() and not _exp_morph_minimized


func set_explore_morph_minimized(min_flag: bool) -> void:
	_exp_morph_minimized = min_flag
	if is_instance_valid(_exp_morph_sub_lbl):
		_exp_morph_sub_lbl.visible = not min_flag
	if is_instance_valid(_exp_morph_grid):
		_exp_morph_grid.visible = not min_flag
	if is_instance_valid(_exp_morph_pad):
		var mp_v: int = 6 if min_flag else 14
		_exp_morph_pad.add_theme_constant_override("margin_top", mp_v)
		_exp_morph_pad.add_theme_constant_override("margin_bottom", mp_v)
	if is_instance_valid(_exp_morph_card):
		_exp_morph_card.grow_vertical = Control.GROW_DIRECTION_BEGIN
		if min_flag:
			_exp_morph_card.offset_left = -240
			_exp_morph_card.offset_right = 240
			_exp_morph_card.offset_top = -76
			_exp_morph_card.offset_bottom = -14
		else:
			_exp_morph_card.offset_left = -360
			_exp_morph_card.offset_right = 360
			_exp_morph_card.offset_top = -436
			_exp_morph_card.offset_bottom = -14
	if is_instance_valid(_exp_morph_min_btn):
		_exp_morph_min_btn.text = "▲" if min_flag else "—"
		_exp_morph_min_btn.tooltip_text = "Restore Morph Pad [M]" if min_flag else "Minimize Morph Pad [M]"
	if is_instance_valid(_exp_bot_action_bar) and is_instance_valid(_explore_puzzle_modal):
		_exp_bot_action_bar.visible = not _explore_puzzle_modal.visible and not is_explore_morph_blocking()


func is_explore_hud_minimized() -> bool:
	return _exp_hud_minimized


func set_explore_hud_minimized(min_flag: bool) -> void:
	_exp_hud_minimized = min_flag
	if is_instance_valid(_exp_tl_vb):
		_exp_tl_vb.visible = not min_flag
	if is_instance_valid(_exp_toast_center) and min_flag:
		_exp_toast_center.visible = false
	elif is_instance_valid(_exp_toast_center):
		_exp_toast_center.visible = true
	if is_instance_valid(_exp_pad_feedback_panel) and min_flag:
		_exp_pad_feedback_panel.visible = false
	if is_instance_valid(_exp_realm_banner_panel) and min_flag:
		_exp_realm_banner_panel.visible = false
	for ctrl in _exp_tr_hide_nodes:
		if is_instance_valid(ctrl):
			ctrl.visible = not min_flag
	for ctrl in _exp_bot_hide_nodes:
		if is_instance_valid(ctrl):
			ctrl.visible = not min_flag
	if is_instance_valid(_exp_hud_toggle_btn):
		_exp_hud_toggle_btn.text = "👁 Show UI" if min_flag else "👁"
		_exp_hud_toggle_btn.custom_minimum_size = Vector2(124, 46) if min_flag else Vector2(46, 46)
		_exp_hud_toggle_btn.tooltip_text = "Show HUD Panels [H]" if min_flag else "Hide HUD Panels [H]"


func _rebuild_explore_puzzle_visual(puzzle: Dictionary) -> void:
	_clear_hbox(_exp_puz_visual_box)
	_clear_hbox(_exp_puz_manip_bar)
	_exp_puz_visual_items.clear()
	_exp_puz_manip_bar.visible = false
	_exp_puz_visual_box.add_theme_constant_override("separation", 10)

	var vkind: String = str(puzzle.get("visual_kind", "combine"))
	var imode: String = str(puzzle.get("interactive_mode", "choice"))
	var lnum: int = int(puzzle.get("left_num", 4))
	var rnum: int = int(puzzle.get("right_num", 1))
	var tot: int = int(puzzle.get("total_num", 5))
	var rows_v: int = maxi(1, int(puzzle.get("rows", 2)))
	var cols_v: int = maxi(1, int(puzzle.get("cols", 2)))
	var tnum: int = int(puzzle.get("target_num", tot))

	match vkind:
		"count-blocks", "counting":
			var cnt: int = clampi(tot, 1, 20)
			var cnt_spec: Dictionary = _get_spec_safe(cnt)
			var base_col: Color = _to_color(cnt_spec.get("primary_color", Color("#43A047")))
			var b_cols: Array = cnt_spec.get("block_colors", []) as Array
			var b_bdrs: Array = cnt_spec.get("block_borders", []) as Array
			var rainbow_hex: Array[String] = ["#E53935", "#FB8C00", "#FDD835", "#43A047", "#29B6F6", "#5C6BC0", "#AB47BC"]
			var use_grid: bool = cnt > 8
			var cube_sz: int = 36 if not use_grid else (32 if cnt <= 10 else 28)
			var target_container: Control = _exp_puz_visual_box
			if use_grid:
				var cgrid := GridContainer.new()
				cgrid.columns = 5
				cgrid.add_theme_constant_override("h_separation", 6)
				cgrid.add_theme_constant_override("v_separation", 6)
				_exp_puz_visual_box.add_child(cgrid)
				target_container = cgrid
			for i in range(cnt):
				var bc: Color = _to_color(b_cols[i]) if i < b_cols.size() else (Color(rainbow_hex[i % 7]) if cnt == 7 else base_col)
				var bdr: Color = _to_color(b_bdrs[i]) if i < b_bdrs.size() else bc.darkened(0.22)
				var blk := PanelContainer.new()
				blk.custom_minimum_size = Vector2(cube_sz, cube_sz)
				blk.add_theme_stylebox_override("panel", _make_toy_tile_style(bc, bdr, 9, 2, 3))
				target_container.add_child(blk)
				_exp_puz_visual_items.append(blk)

		"dice-dots":
			var dice_vals: Array[int] = [clampi(lnum, 1, 6)]
			if rnum > 0:
				dice_vals.append(clampi(rnum, 1, 6))
			var die_sz: int = 88 if dice_vals.size() == 1 else 76
			var pip_sz: int = 16 if dice_vals.size() == 1 else 13
			for di in range(dice_vals.size()):
				if di > 0:
					_exp_puz_visual_box.add_child(_make_op_label("+", Color("#22C55E")))
				var die := PanelContainer.new()
				die.custom_minimum_size = Vector2(die_sz, die_sz)
				die.add_theme_stylebox_override("panel", _make_toy_tile_style(Color("#7E57C2"), Color("#FFFFFF"), 18, 3, 5))
				_exp_puz_visual_box.add_child(die)
				var dgrid := GridContainer.new()
				dgrid.columns = 3
				dgrid.add_theme_constant_override("h_separation", 6)
				dgrid.add_theme_constant_override("v_separation", 6)
				var cc := CenterContainer.new()
				die.add_child(cc)
				cc.add_child(dgrid)
				var pips: int = dice_vals[di]
				var slots: Array[bool] = [false, false, false, false, false, false, false, false, false]
				match pips:
					1: slots[4] = true
					2: slots[0] = true; slots[8] = true
					3: slots[0] = true; slots[4] = true; slots[8] = true
					4: slots[0] = true; slots[2] = true; slots[6] = true; slots[8] = true
					5: slots[0] = true; slots[2] = true; slots[4] = true; slots[6] = true; slots[8] = true
					6: slots[0] = true; slots[2] = true; slots[3] = true; slots[5] = true; slots[6] = true; slots[8] = true
				for s_on in slots:
					var cell := PanelContainer.new()
					cell.custom_minimum_size = Vector2(pip_sz, pip_sz)
					cell.add_theme_stylebox_override("panel", _make_pill_flat(Color("#FFFFFF") if s_on else Color(0, 0, 0, 0), 8))
					dgrid.add_child(cell)
					if s_on:
						_exp_puz_visual_items.append(cell)

		"sequence":
			var seq: Array = puzzle.get("pattern_seq", [1, 2, -1])
			for v_raw in seq:
				var sv: int = int(v_raw)
				if sv <= 0:
					var qt := _make_question_tile(50)
					_exp_puz_visual_box.add_child(qt)
					_exp_puz_visual_items.append(qt)
				else:
					var nt := _make_nb_mini_tile(clampi(sv, 1, 20), 48, 22)
					_exp_puz_visual_box.add_child(nt)
					_exp_puz_visual_items.append(nt)

		"ten-frame":
			var cap: int = 10
			if tot == 20 or tnum == 20 or lnum > 10:
				cap = 20
			elif tot == 5 or (tnum == 5 and tot <= 5) or (rows_v == 1 and cols_v == 5):
				cap = 5
			var filled_cnt: int = clampi(lnum, 0, cap)
			var missing_cnt: int = maxi(0, cap - filled_cnt)
			var frame_count: int = 2 if cap == 20 else 1
			var per_frame: int = 5 if cap == 5 else 10
			var cell_sz: int = 28 if cap == 20 else 36
			var fill_col: Color = _to_color(_get_spec_safe(clampi(filled_cnt, 1, 20)).get("primary_color", Color("#29B6F6")))
			if fill_col.get_luminance() > 0.85:
				fill_col = Color("#29B6F6")
			for f_idx in range(frame_count):
				var frame := PanelContainer.new()
				frame.add_theme_stylebox_override("panel", _make_white_card_style(Color("#334155"), 14, 3, 4))
				_exp_puz_visual_box.add_child(frame)
				var grid := GridContainer.new()
				grid.columns = 5
				grid.add_theme_constant_override("h_separation", 4 if cap == 20 else 5)
				grid.add_theme_constant_override("v_separation", 4 if cap == 20 else 5)
				frame.add_child(_pad_hv(grid, 7 if cap == 20 else 8, 7 if cap == 20 else 8))
				for j in range(per_frame):
					var idx: int = f_idx * 10 + j
					if idx < filled_cnt:
						var cell := PanelContainer.new()
						cell.custom_minimum_size = Vector2(cell_sz, cell_sz)
						cell.add_theme_stylebox_override("panel", _make_toy_tile_style(fill_col, fill_col.darkened(0.2), 8, 2, 3))
						grid.add_child(cell)
						_exp_puz_visual_items.append(cell)
					else:
						var slot_idx: int = idx - filled_cnt
						var slot_btn := Button.new()
						slot_btn.custom_minimum_size = Vector2(cell_sz, cell_sz)
						slot_btn.focus_mode = Control.FOCUS_NONE
						var is_filled: bool = slot_idx < _exp_puz_tap_count
						slot_btn.text = "●" if is_filled else "?"
						slot_btn.add_theme_font_override("font", _font_display)
						slot_btn.add_theme_font_size_override("font_size", 14 if cap == 20 else 16)
						slot_btn.add_theme_color_override("font_color", Color("#FFFFFF") if is_filled else Color("#94A3B8"))
						slot_btn.add_theme_stylebox_override("normal", _make_toy_tile_style(Color("#F59E0B") if is_filled else Color("#F8FAFC"), Color("#D97706") if is_filled else Color("#94A3B8"), 8, 2, 2))
						slot_btn.pressed.connect(func() -> void:
							if _exp_puz_solved:
								return
							_exp_puz_tap_count = (_exp_puz_tap_count + 1) % maxi(2, missing_cnt + 1)
							_rebuild_explore_puzzle_visual(_exp_puz_current_data)
						)
						grid.add_child(slot_btn)
						_exp_puz_visual_items.append(slot_btn)
			_setup_tap_fill_bar(missing_cnt)

		"number-bond":
			var lt := _make_nb_mini_tile(clampi(lnum, 1, 20), 46, 22)
			_exp_puz_visual_box.add_child(lt)
			_exp_puz_visual_box.add_child(_make_op_label("+", Color("#22C55E")))
			var missing_bond: int = maxi(0, tot - lnum)
			var max_slots: int = clampi(missing_bond + 1, 2, 10)
			var slot_w: int = 24 if max_slots > 6 else 28
			var slot_row := HBoxContainer.new()
			slot_row.add_theme_constant_override("separation", 3 if max_slots > 6 else 4)
			_exp_puz_visual_box.add_child(slot_row)
			for si in range(max_slots):
				var sb := Button.new()
				sb.custom_minimum_size = Vector2(slot_w, 36)
				sb.focus_mode = Control.FOCUS_NONE
				var on_s: bool = si < _exp_puz_tap_count
				sb.text = "+" if not on_s else "1"
				sb.add_theme_font_override("font", _font_display)
				sb.add_theme_font_size_override("font_size", 13 if max_slots > 6 else 14)
				sb.add_theme_color_override("font_color", Color("#FFFFFF") if on_s else Color("#64748B"))
				sb.add_theme_stylebox_override("normal", _make_toy_tile_style(Color("#F59E0B") if on_s else Color("#F1F5F9"), Color("#D97706") if on_s else Color("#CBD5E1"), 8, 2, 2))
				sb.pressed.connect(func() -> void:
					if _exp_puz_solved:
						return
					_exp_puz_tap_count = (_exp_puz_tap_count + 1) % (max_slots + 1)
					_rebuild_explore_puzzle_visual(_exp_puz_current_data)
				)
				slot_row.add_child(sb)
				_exp_puz_visual_items.append(sb)
			_exp_puz_visual_box.add_child(_make_op_label("=", Color("#334155")))
			_exp_puz_visual_box.add_child(_make_nb_mini_tile(clampi(tot, 1, 20), 50, 24, Color("#F59E0B")))
			_setup_tap_fill_bar(missing_bond)

		"take-away":
			var l_cnt: int = clampi(lnum, 1, 20)
			var r_cnt: int = clampi(rnum, 0, l_cnt)
			var rem_cnt: int = maxi(0, l_cnt - r_cnt)
			var l_spec: Dictionary = _get_spec_safe(l_cnt)
			var l_col: Color = _to_color(l_spec.get("primary_color", Color("#43A047")))
			var l_b_cols: Array = l_spec.get("block_colors", []) as Array
			var l_b_bdrs: Array = l_spec.get("block_borders", []) as Array
			var ta_grid := GridContainer.new()
			ta_grid.columns = mini(l_cnt, 5) if l_cnt <= 10 else 10
			ta_grid.add_theme_constant_override("h_separation", 4)
			ta_grid.add_theme_constant_override("v_separation", 4)
			_exp_puz_visual_box.add_child(ta_grid)
			var ta_cube_sz: int = 26 if l_cnt <= 8 else (22 if l_cnt <= 12 else 18)
			for i in range(l_cnt):
				var is_taken: bool = i >= rem_cnt
				var cube := PanelContainer.new()
				cube.custom_minimum_size = Vector2(ta_cube_sz, ta_cube_sz)
				if is_taken:
					cube.modulate = Color(1.0, 1.0, 1.0, 0.58)
					cube.add_theme_stylebox_override("panel", _make_toy_tile_style(Color("#FEE2E2"), Color("#EF4444"), 6, 2, 1))
					var x_lbl := Label.new()
					x_lbl.text = "×"
					x_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
					x_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
					x_lbl.add_theme_font_override("font", _font_display)
					x_lbl.add_theme_font_size_override("font_size", 14 if ta_cube_sz >= 22 else 11)
					x_lbl.add_theme_color_override("font_color", Color("#DC2626"))
					cube.add_child(x_lbl)
				else:
					var bc: Color = _to_color(l_b_cols[i]) if i < l_b_cols.size() else l_col
					var bdr: Color = _to_color(l_b_bdrs[i]) if i < l_b_bdrs.size() else bc.darkened(0.22)
					cube.add_theme_stylebox_override("panel", _make_toy_tile_style(bc, bdr, 6, 2, 2))
				ta_grid.add_child(cube)
				_exp_puz_visual_items.append(cube)
			_exp_puz_visual_box.add_child(_make_op_label("−", Color("#EF4444")))
			var ta_r := _make_nb_mini_tile(clampi(rnum, 1, 20), 44, 20, Color("#EF4444"))
			ta_r.modulate = Color(1.0, 1.0, 1.0, 0.72)
			_exp_puz_visual_box.add_child(ta_r)
			_exp_puz_visual_items.append(ta_r)
			_exp_puz_visual_box.add_child(_make_op_label("=", Color("#334155")))
			_exp_puz_visual_box.add_child(_make_question_tile(48))

		"array-grid":
			var cell_sz: int = 18 if (rows_v <= 4 and cols_v <= 5) else (13 if (rows_v > 6 or cols_v > 7) else 15)
			var grid := GridContainer.new()
			grid.columns = clampi(cols_v, 1, 10)
			grid.add_theme_constant_override("h_separation", 3)
			grid.add_theme_constant_override("v_separation", 3)
			var arr_col: Color = _to_color(_get_spec_safe(clampi(tot, 1, 20)).get("primary_color", Color("#FB8C00")))
			if arr_col.get_luminance() > 0.8:
				arr_col = Color("#FB8C00")
			for _i in range(mini(25, rows_v * cols_v)):
				var c := PanelContainer.new()
				c.custom_minimum_size = Vector2(cell_sz, cell_sz)
				c.add_theme_stylebox_override("panel", _make_toy_tile_style(arr_col, arr_col.darkened(0.22), 5, 1, 2))
				grid.add_child(c)
				_exp_puz_visual_items.append(c)
			_exp_puz_visual_box.add_child(grid)
			var dim_lbl := Label.new()
			if tnum > 0 and tnum == cols_v and tnum < tot:
				dim_lbl.text = "%d × ? = %d" % [rows_v, tot]
			else:
				dim_lbl.text = "%d × %d = ?" % [rows_v, cols_v]
			dim_lbl.add_theme_font_override("font", _font_display)
			dim_lbl.add_theme_font_size_override("font_size", 22)
			dim_lbl.add_theme_color_override("font_color", Color("#1E293B"))
			_exp_puz_visual_box.add_child(dim_lbl)

			if imode == "array-reshape" and tot >= 4 and tot <= 20:
				_exp_puz_manip_bar.visible = true
				var cap_lbl := Label.new()
				cap_lbl.text = "Reshape:"
				cap_lbl.add_theme_font_override("font", _font_body_bold)
				cap_lbl.add_theme_font_size_override("font_size", 12)
				cap_lbl.add_theme_color_override("font_color", Color("#475569"))
				_exp_puz_manip_bar.add_child(cap_lbl)
				var added: int = 0
				for rr in range(2, tot + 1):
					if tot % rr == 0 and added < 4:
						var cc: int = tot / rr
						if cc <= 10 and rr <= 10:
							added += 1
							var r_pick: int = rr
							var c_pick: int = cc
							var rb := Button.new()
							rb.text = "%d×%d" % [r_pick, c_pick]
							rb.custom_minimum_size = Vector2(54, 28)
							rb.focus_mode = Control.FOCUS_NONE
							rb.add_theme_font_override("font", _font_display_med)
							rb.add_theme_font_size_override("font_size", 12)
							var active_r: bool = (r_pick == rows_v and c_pick == cols_v)
							_style_segment_btn(rb, active_r)
							rb.pressed.connect(func() -> void:
								_exp_puz_current_data["rows"] = r_pick
								_exp_puz_current_data["cols"] = c_pick
								explore_reshape_requested.emit(c_pick, r_pick)
								_rebuild_explore_puzzle_visual(_exp_puz_current_data)
							)
							_exp_puz_manip_bar.add_child(rb)

		"fair-share":
			var groups: int = clampi(rnum, 2, 6)
			var compact_fs: bool = groups >= 5
			_exp_puz_visual_box.add_theme_constant_override("separation", 6 if compact_fs else 10)
			if _exp_puz_baskets.size() != groups:
				_exp_puz_baskets.clear()
				for _gi in range(groups):
					_exp_puz_baskets.append(0)
			var dealt_sum: int = 0
			for bv in _exp_puz_baskets:
				dealt_sum += bv
			var remaining: int = maxi(0, lnum - dealt_sum)
			var tot_tile := _make_nb_mini_tile(clampi(remaining, 1, 20), 40 if compact_fs else 44, 18 if compact_fs else 20)
			if remaining == 0:
				(tot_tile.get_child(0) as Label).text = "0"
			_exp_puz_visual_box.add_child(tot_tile)
			var div_lbl := _make_op_label("÷", Color("#0284C7"))
			if compact_fs:
				div_lbl.text = "÷"
				div_lbl.add_theme_font_size_override("font_size", 24)
			_exp_puz_visual_box.add_child(div_lbl)
			for g in range(groups):
				var gi: int = g
				var b_btn := Button.new()
				b_btn.custom_minimum_size = Vector2(54, 52) if compact_fs else Vector2(74, 56)
				b_btn.focus_mode = Control.FOCUS_NONE
				b_btn.text = ("B%d\n[%d]" if compact_fs else "Basket %d\n[%d]") % [g + 1, _exp_puz_baskets[g]]
				b_btn.tooltip_text = "Basket %d — tap to deal 1 block" % (g + 1)
				b_btn.add_theme_font_override("font", _font_body_bold)
				b_btn.add_theme_font_size_override("font_size", 11 if compact_fs else 12)
				b_btn.add_theme_color_override("font_color", Color("#0369A1"))
				b_btn.add_theme_stylebox_override("normal", _make_white_card_style(Color("#38BDF8"), 12, 2, 3))
				b_btn.add_theme_stylebox_override("hover", _make_white_card_style(Color("#0284C7"), 12, 3, 3))
				b_btn.pressed.connect(func() -> void:
					if _exp_puz_solved:
						return
					if dealt_sum < lnum:
						_exp_puz_baskets[gi] += 1
						_rebuild_explore_puzzle_visual(_exp_puz_current_data)
				)
				_exp_puz_visual_box.add_child(b_btn)
				_exp_puz_visual_items.append(b_btn)

			_exp_puz_manip_bar.visible = true
			var info_l := Label.new()
			info_l.text = "Tap baskets to deal %d blocks fairly!" % lnum
			info_l.add_theme_font_override("font", _font_body_bold)
			info_l.add_theme_font_size_override("font_size", 12)
			info_l.add_theme_color_override("font_color", Color("#475569"))
			_exp_puz_manip_bar.add_child(info_l)

			var rst_b := Button.new()
			rst_b.text = "Reset"
			rst_b.custom_minimum_size = Vector2(58, 28)
			rst_b.focus_mode = Control.FOCUS_NONE
			rst_b.add_theme_font_size_override("font_size", 12)
			rst_b.pressed.connect(func() -> void:
				for k in range(_exp_puz_baskets.size()):
					_exp_puz_baskets[k] = 0
				_rebuild_explore_puzzle_visual(_exp_puz_current_data)
			)
			_exp_puz_manip_bar.add_child(rst_b)

			var all_equal: bool = remaining == 0 and _exp_puz_baskets[0] > 0
			for bv in _exp_puz_baskets:
				if bv != _exp_puz_baskets[0]:
					all_equal = false
					break
			if all_equal:
				var share_val: int = _exp_puz_baskets[0]
				var chk_b := Button.new()
				chk_b.text = "✓ Answer: %d" % share_val
				chk_b.custom_minimum_size = Vector2(114, 28)
				chk_b.focus_mode = Control.FOCUS_NONE
				chk_b.add_theme_font_override("font", _font_display_med)
				chk_b.add_theme_font_size_override("font_size", 12)
				chk_b.add_theme_color_override("font_color", Color("#FFFFFF"))
				_apply_toy_btn_states(chk_b, Color("#22C55E"), Color("#FFFFFF"), 10, 2, 2)
				chk_b.pressed.connect(func() -> void: explore_answer_puzzle.emit(share_val))
				_exp_puz_manip_bar.add_child(chk_b)

		"place-value":
			var pv_tens: int = clampi(lnum if lnum > 0 else 10, 1, 20)
			var pv_ones: int = clampi(rnum, 1, 20)
			var pv_col: Color = Color("#E53935") if pv_tens == 10 else _to_color(_get_spec_safe(pv_tens).get("primary_color", Color("#FB8C00")))
			var pv_l := _make_nb_mini_tile(pv_tens, 50, 24, pv_col)
			_exp_puz_visual_box.add_child(pv_l)
			_exp_puz_visual_items.append(pv_l)
			_exp_puz_visual_box.add_child(_make_op_label("+", Color("#22C55E")))
			var pv_r := _make_nb_mini_tile(pv_ones, 48, 22)
			_exp_puz_visual_box.add_child(pv_r)
			_exp_puz_visual_items.append(pv_r)
			_exp_puz_visual_box.add_child(_make_op_label("=", Color("#334155")))
			_exp_puz_visual_box.add_child(_make_question_tile(50))

		_: # combine
			var cb_l := _make_nb_mini_tile(clampi(lnum, 1, 20), 48, 22)
			_exp_puz_visual_box.add_child(cb_l)
			_exp_puz_visual_items.append(cb_l)
			_exp_puz_visual_box.add_child(_make_op_label("+", Color("#22C55E")))
			var cb_r := _make_nb_mini_tile(clampi(rnum, 1, 20), 48, 22)
			_exp_puz_visual_box.add_child(cb_r)
			_exp_puz_visual_items.append(cb_r)
			_exp_puz_visual_box.add_child(_make_op_label("=", Color("#334155")))
			_exp_puz_visual_box.add_child(_make_question_tile(50))

	if is_instance_valid(_explore_puzzle_modal) and _explore_puzzle_modal.visible:
		_sync_explore_puzzle_card_rect()
		call_deferred("_sync_explore_puzzle_card_rect")


func _setup_tap_fill_bar(expected_missing: int) -> void:
	_exp_puz_manip_bar.visible = true
	var lbl := Label.new()
	lbl.text = "Tap empty slots! Tapped: %d" % _exp_puz_tap_count
	lbl.add_theme_font_override("font", _font_body_bold)
	lbl.add_theme_font_size_override("font_size", 12)
	lbl.add_theme_color_override("font_color", Color("#475569"))
	_exp_puz_manip_bar.add_child(lbl)

	if _exp_puz_tap_count > 0:
		var use_b := Button.new()
		use_b.text = "✓ Check %d" % _exp_puz_tap_count
		use_b.custom_minimum_size = Vector2(104, 28)
		use_b.focus_mode = Control.FOCUS_NONE
		use_b.add_theme_font_override("font", _font_display_med)
		use_b.add_theme_font_size_override("font_size", 12)
		use_b.add_theme_color_override("font_color", Color("#FFFFFF"))
		var col_use: Color = Color("#22C55E") if _exp_puz_tap_count == expected_missing else Color("#0284C7")
		use_b.add_theme_stylebox_override("normal", _make_toy_tile_style(col_use, Color("#FFFFFF"), 10, 2, 2))
		var pick_v: int = _exp_puz_tap_count
		use_b.pressed.connect(func() -> void: explore_answer_puzzle.emit(pick_v))
		_exp_puz_manip_bar.add_child(use_b)


func _make_op_label(op_txt: String, col: Color) -> Label:
	var lbl := Label.new()
	lbl.text = " %s " % op_txt
	lbl.add_theme_font_override("font", _font_display)
	lbl.add_theme_font_size_override("font_size", 32)
	lbl.add_theme_color_override("font_color", col)
	return lbl


func _make_question_tile(sz: int) -> PanelContainer:
	var q_tile := PanelContainer.new()
	q_tile.custom_minimum_size = Vector2(sz, sz)
	q_tile.add_theme_stylebox_override("panel", _make_toy_tile_style(Color("#FEF3C7"), Color("#F59E0B"), 14, 3, 4))
	var q_lbl := Label.new()
	q_lbl.text = "?"
	q_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	q_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	q_lbl.add_theme_font_override("font", _font_display)
	q_lbl.add_theme_font_size_override("font_size", 28)
	q_lbl.add_theme_color_override("font_color", Color("#D97706"))
	q_tile.add_child(q_lbl)
	return q_tile


class SpeedLinesOverlay:
	extends Control

	var intensity: float = 0.0
	var _phase: float = 0.0

	func _ready() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		set_anchors_preset(Control.PRESET_FULL_RECT)
		visible = false

	func set_boost_intensity(target: float, dt: float) -> void:
		intensity = lerpf(intensity, clampf(target, 0.0, 1.0), 1.0 - exp(-10.0 * maxf(0.001, dt)))
		if intensity < 0.02:
			visible = false
			return
		visible = true
		_phase += dt * 16.0
		queue_redraw()

	func _draw() -> void:
		if intensity < 0.02:
			return
		var sz: Vector2 = size
		if sz.x < 32.0 or sz.y < 32.0:
			return
		var center := sz * 0.5
		var max_r: float = center.length()
		var n_streaks: int = 28
		for i in range(n_streaks):
			var ang: float = (TAU * float(i)) / float(n_streaks) + sin(float(i) * 1.7 + _phase * 0.35) * 0.06
			var dir := Vector2(cos(ang), sin(ang))
			var pulse: float = 0.55 + 0.45 * sin(_phase * 1.3 + float(i) * 2.3)
			var inner_r: float = max_r * lerpf(0.62, 0.44, intensity) + pulse * max_r * 0.06
			var outer_r: float = max_r * 1.04
			var perp := Vector2(-dir.y, dir.x) * (1.8 + 2.8 * intensity * pulse)
			var col := Color(0.85, 0.96, 1.0, intensity * 0.36 * pulse) if (i % 2 == 0) else Color(0.32, 0.86, 1.0, intensity * 0.32 * pulse)
			var p_in: Vector2 = center + dir * inner_r
			var p_out: Vector2 = center + dir * outer_r
			draw_colored_polygon(PackedVector2Array([p_in, p_out - perp, p_out + perp]), col)
