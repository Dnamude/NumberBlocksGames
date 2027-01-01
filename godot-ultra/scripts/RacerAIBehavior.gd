class_name RacerAIBehavior
extends Node

## Beehave-powered rival kart decision tree with per-character personality traits,
## full-width racing-line apex targeting (B13 fix), open-space overtaking, and
## consistent post-tree rubber-banding:
## Priority Selector ->
##   1. AvoidHazardBranch (rocks, mud puddles, double-dippers via open space)
##   2. HuntBoostOrRampBranch (ramps, merge-gates, boost-pads weighted by aggression)
##   3. DraftAndOvertakeBranch (open-space passing + kid-friendly wide player berth)
##   4. FairPackCruiseAction (full apex racing line using curvature_ahead * 3600)

## Distinct per-racer personality profiles (1..20):
## reaction_delay (s), line_precision (0..1), overtaking_gap (m),
## drift_willingness (0..1), mistake_rate (0..0.2), aggression (0.18..0.95)
const PERSONALITY_PROFILES: Dictionary = {
	1:  {"reaction": 0.14, "precision": 0.84, "gap": 4.4, "drift": 0.28, "mistake": 0.03, "aggression": 0.26}, # Earnest & steady
	2:  {"reaction": 0.10, "precision": 0.82, "gap": 4.0, "drift": 0.52, "mistake": 0.05, "aggression": 0.54}, # Bouncy dancer
	3:  {"reaction": 0.12, "precision": 0.72, "gap": 3.8, "drift": 0.58, "mistake": 0.10, "aggression": 0.66}, # Showboat juggler
	4:  {"reaction": 0.09, "precision": 0.92, "gap": 4.1, "drift": 0.45, "mistake": 0.02, "aggression": 0.48}, # Sturdy 4x4 grip
	5:  {"reaction": 0.08, "precision": 0.88, "gap": 3.9, "drift": 0.62, "mistake": 0.03, "aggression": 0.68}, # Pop-star rhythm
	6:  {"reaction": 0.11, "precision": 0.78, "gap": 3.8, "drift": 0.60, "mistake": 0.08, "aggression": 0.64}, # Playful dice gambler
	7:  {"reaction": 0.09, "precision": 0.80, "gap": 4.0, "drift": 0.55, "mistake": 0.04, "aggression": 0.78}, # Lucky ramp hunter
	8:  {"reaction": 0.05, "precision": 0.94, "gap": 3.5, "drift": 0.90, "mistake": 0.02, "aggression": 0.92}, # Bold Octoblock
	9:  {"reaction": 0.18, "precision": 0.76, "gap": 4.5, "drift": 0.22, "mistake": 0.09, "aggression": 0.24}, # Gentle giant
	10: {"reaction": 0.06, "precision": 0.93, "gap": 3.7, "drift": 0.78, "mistake": 0.02, "aggression": 0.84}, # Rocket captain
	11: {"reaction": 0.07, "precision": 0.85, "gap": 3.5, "drift": 0.72, "mistake": 0.04, "aggression": 0.82}, # Striker passer
	12: {"reaction": 0.04, "precision": 0.98, "gap": 3.6, "drift": 0.88, "mistake": 0.01, "aggression": 0.76}, # Super Rectangle zen
	13: {"reaction": 0.19, "precision": 0.62, "gap": 4.2, "drift": 0.48, "mistake": 0.16, "aggression": 0.58}, # Zany wild-line
	14: {"reaction": 0.06, "precision": 0.87, "gap": 3.6, "drift": 0.84, "mistake": 0.05, "aggression": 0.88}, # Extreme skater
	15: {"reaction": 0.06, "precision": 0.94, "gap": 3.8, "drift": 0.66, "mistake": 0.02, "aggression": 0.70}, # Step-Squad tactician
	16: {"reaction": 0.11, "precision": 0.82, "gap": 4.2, "drift": 0.50, "mistake": 0.05, "aggression": 0.62}, # Big Square cruiser
	17: {"reaction": 0.15, "precision": 0.75, "gap": 4.3, "drift": 0.36, "mistake": 0.08, "aggression": 0.30}, # Dreamy painter
	18: {"reaction": 0.04, "precision": 0.95, "gap": 3.4, "drift": 0.95, "mistake": 0.03, "aggression": 0.95}, # Supersonic speedster
	19: {"reaction": 0.13, "precision": 0.68, "gap": 3.8, "drift": 0.76, "mistake": 0.14, "aggression": 0.72}, # Crazy-shapes trickster
	20: {"reaction": 0.08, "precision": 0.90, "gap": 4.0, "drift": 0.64, "mistake": 0.03, "aggression": 0.74}, # Dapper showman
}

var _tree: BeehaveTree = null
var _blackboard: Blackboard = null

# Deterministic per-racer personality traits
var apex_bias: float = 0.0
var aggression: float = 0.5
var reaction_delay: float = 0.10
var line_precision: float = 0.85
var overtaking_gap: float = 3.8
var drift_willingness: float = 0.55
var mistake_rate: float = 0.04

var home_lane: float = 0.0
var smoothed_lane: float = 0.0
var _elapsed: float = 0.0
var _lane_phase: float = 0.0
var _reaction_accum: float = 0.0
var _committed_lane: float = 0.0
var _committed_speed_mult: float = 1.0
var _committed_drift: bool = false


func configure(racer_id: int) -> void:
	var cid: int = clampi(racer_id, 1, 20)
	name = "RacerAIBehavior_%d" % cid
	var prof: Dictionary = PERSONALITY_PROFILES.get(cid, PERSONALITY_PROFILES[4]) as Dictionary
	reaction_delay = float(prof.get("reaction", 0.10))
	line_precision = float(prof.get("precision", 0.85))
	overtaking_gap = float(prof.get("gap", 3.8))
	drift_willingness = float(prof.get("drift", 0.55))
	mistake_rate = float(prof.get("mistake", 0.04))
	aggression = float(prof.get("aggression", 0.55))
	apex_bias = clampf(sin(float(cid) * 1.37) * (1.0 - line_precision) * 1.15, -0.35, 0.35)
	_lane_phase = float(cid) * 1.73
	home_lane = sin(_lane_phase) * 2.6
	smoothed_lane = home_lane
	_committed_lane = home_lane
	if _tree == null:
		_build_behavior_tree()


func _ready() -> void:
	if _tree == null:
		_build_behavior_tree()


func _exit_tree() -> void:
	if is_instance_valid(_tree):
		var dbg: Node = get_node_or_null("/root/BeehaveGlobalDebugger")
		if dbg != null and dbg.has_method("unregister_tree"):
			dbg.call("unregister_tree", _tree)
		var met: Node = get_node_or_null("/root/BeehaveGlobalMetrics")
		if met != null and met.has_method("unregister_tree"):
			met.call("unregister_tree", _tree)


func _build_behavior_tree() -> void:
	_blackboard = Blackboard.new()
	_blackboard.name = "Blackboard"
	add_child(_blackboard)

	_tree = BeehaveTree.new()
	_tree.name = "BeehaveTree"
	_tree.process_thread = BeehaveTree.ProcessThread.MANUAL
	_tree.enabled = true
	_tree.tick_rate = 1
	_tree.custom_monitor = false
	_tree.blackboard = _blackboard
	add_child(_tree)
	_tree.actor = self

	var root_sel := SelectorComposite.new()
	root_sel.name = "RacerDecisionSelector"
	_tree.add_child(root_sel)

	# 1. Hazard Avoidance
	var haz_seq := SequenceComposite.new()
	haz_seq.name = "AvoidHazardBranch"
	haz_seq.add_child(_CondHazardAhead.new())
	haz_seq.add_child(_ActAvoidHazard.new())
	root_sel.add_child(haz_seq)

	# 2. Boost / Ramp Seeking
	var boost_seq := SequenceComposite.new()
	boost_seq.name = "HuntBoostOrRampBranch"
	boost_seq.add_child(_CondBoostOrRampAhead.new())
	boost_seq.add_child(_ActHuntBoostOrRamp.new())
	root_sel.add_child(boost_seq)

	# 3. Drafting & Open-Space Overtake
	var pass_seq := SequenceComposite.new()
	pass_seq.name = "DraftAndOvertakeBranch"
	pass_seq.add_child(_CondOvertakeOrYield.new())
	pass_seq.add_child(_ActDraftAndOvertake.new())
	root_sel.add_child(pass_seq)

	# 4. Fair Pack Cruise (full-width apex racing line)
	root_sel.add_child(_ActFairPackCruise.new())


func evaluate(dt: float, sensors: Dictionary) -> Dictionary:
	if _tree == null:
		_build_behavior_tree()

	var safe_dt: float = maxf(0.001, dt)
	_elapsed += safe_dt

	var road_half_w: float = float(sensors.get("road_half_w", 10.0))
	var max_l: float = maxf(2.0, road_half_w - 2.0)

	# Smooth organic preferred-lane drift (replaces jarring 1.2-2.7s random home_lane dithering!)
	home_lane = sin(_elapsed * 0.28 + _lane_phase) * (max_l * 0.42)

	# Character-specific reaction pacing (immediate override when dodging an imminent hazard)
	var urgent_hazard: bool = bool(sensors.get("has_hazard", false)) and float(sensors.get("hazard_dist", 999.0)) < 14.0
	_reaction_accum += safe_dt
	if _reaction_accum >= reaction_delay or urgent_hazard:
		_reaction_accum = 0.0
		_blackboard.set_value("dt", safe_dt)
		_blackboard.set_value("elapsed", _elapsed)
		_blackboard.set_value("lane_phase", _lane_phase)
		_blackboard.set_value("sensors", sensors)
		_blackboard.set_value("home_lane", home_lane)
		_blackboard.set_value("apex_bias", apex_bias)
		_blackboard.set_value("aggression", aggression)
		_blackboard.set_value("line_precision", line_precision)
		_blackboard.set_value("overtaking_gap", overtaking_gap)
		_blackboard.set_value("drift_willingness", drift_willingness)
		_blackboard.set_value("mistake_rate", mistake_rate)
		_blackboard.set_value("out_target_lane", home_lane)
		_blackboard.set_value("out_speed_mult", 1.0)
		_blackboard.set_value("out_want_drift", false)

		_tree.tick()

		_committed_lane = clampf(float(_blackboard.get_value("out_target_lane", home_lane)), -max_l, max_l)
		_committed_speed_mult = float(_blackboard.get_value("out_speed_mult", 1.0))
		_committed_drift = bool(_blackboard.get_value("out_want_drift", false))

	var lane_responsiveness: float = lerpf(4.2, 7.2, line_precision)
	smoothed_lane = lerpf(smoothed_lane, _committed_lane, 1.0 - exp(-lane_responsiveness * safe_dt))

	# Consistent post-tree kid-friendly rubber-banding (applies during cruise, overtaking, AND boost-hunting!)
	var final_spd: float = _committed_speed_mult
	if bool(sensors.get("has_player", false)) and not bool(sensors.get("is_helper", false)):
		var gap: float = float(sensors.get("player_gap", 0.0))
		var rubber_delta: float = 0.0
		if gap > 16.0:
			rubber_delta = clampf((gap - 16.0) * 0.0045, 0.0, 0.14)
		elif gap < -16.0:
			rubber_delta = clampf((gap + 16.0) * 0.0042, -0.14, 0.0)
		final_spd += rubber_delta

	var current_lane: float = float(sensors.get("current_lane", 0.0))
	var steer: float = clampf((smoothed_lane - current_lane) * 0.30, -0.92, 0.92)
	var spd_mult: float = clampf(final_spd, 0.80, 1.18)
	return {
		"steer": steer,
		"speed_mult": spd_mult,
		"want_drift": _committed_drift and absf(steer) > 0.32,
	}


static func _compute_apex_lane(s: Dictionary, bb: Blackboard) -> float:
	var road_half_w: float = float(s.get("road_half_w", 10.0))
	var k: float = float(s.get("curvature_ahead", s.get("curvature", 0.0)))
	var lim: float = road_half_w * 0.72
	# Fix B13: Full-width corner apex targeting ported from Web (curvature_ahead * 3600)
	var apex: float = clampf(-k * 3600.0, -lim, lim)
	var curve_weight: float = minf(1.0, absf(k) * 420.0)
	var base_l: float = float(bb.get_value("home_lane", 0.0))
	var precision: float = float(bb.get_value("line_precision", 0.85))
	var apex_b: float = float(bb.get_value("apex_bias", 0.0))
	var mistake: float = float(bb.get_value("mistake_rate", 0.04))
	var elapsed: float = float(bb.get_value("elapsed", 0.0))
	var phase: float = float(bb.get_value("lane_phase", 0.0))

	# Playful characters with higher mistake_rate occasionally run slightly wide in corners
	var wide_err: float = sin(elapsed * 0.9 + phase) * mistake * lim * 1.6 * curve_weight
	var ideal_apex: float = clampf(apex * lerpf(0.68, 1.0, precision) + apex_b * lim * 0.45 + wide_err, -lim, lim)
	return lerpf(base_l, ideal_apex, curve_weight)


static func _pick_open_side_lane(obstacle_lane: float, clearance: float, max_lane: float) -> float:
	var right_open: float = max_lane - obstacle_lane
	var left_open: float = obstacle_lane - (-max_lane)
	if right_open >= left_open:
		return minf(max_lane, obstacle_lane + clearance)
	return maxf(-max_lane, obstacle_lane - clearance)


class _CondHazardAhead:
	extends ConditionLeaf

	func tick(_actor: Node, bb: Blackboard) -> int:
		var s: Dictionary = bb.get_value("sensors", {}) as Dictionary
		if not bool(s.get("has_hazard", false)):
			return FAILURE
		var h_dist: float = float(s.get("hazard_dist", 999.0))
		var h_lane: float = float(s.get("hazard_lane", 0.0))
		var cur_lane: float = float(s.get("current_lane", 0.0))
		if h_dist > 0.5 and h_dist < 26.0 and absf(h_lane - cur_lane) < 3.1:
			return SUCCESS
		return FAILURE


class _ActAvoidHazard:
	extends ActionLeaf

	func tick(_actor: Node, bb: Blackboard) -> int:
		var s: Dictionary = bb.get_value("sensors", {}) as Dictionary
		var h_lane: float = float(s.get("hazard_lane", 0.0))
		var road_half_w: float = float(s.get("road_half_w", 10.0))
		var max_lane: float = maxf(2.0, road_half_w - 2.0)
		var avoid_lane: float = RacerAIBehavior._pick_open_side_lane(h_lane, 4.2, max_lane)
		bb.set_value("out_target_lane", avoid_lane)
		bb.set_value("out_speed_mult", 0.97)
		bb.set_value("out_want_drift", false)
		return SUCCESS


class _CondBoostOrRampAhead:
	extends ConditionLeaf

	func tick(_actor: Node, bb: Blackboard) -> int:
		var s: Dictionary = bb.get_value("sensors", {}) as Dictionary
		if not bool(s.get("has_boost", false)) or bool(s.get("is_helper", false)):
			return FAILURE
		var aggr: float = float(bb.get_value("aggression", 0.5))
		var b_dist: float = float(s.get("boost_dist", 999.0))
		# Active aggression threshold (polite racers < 0.34 focus on clean lines instead of diving for distant ramps)
		if aggr < 0.34:
			return FAILURE
		var seek_range: float = lerpf(18.0, 35.0, clampf((aggr - 0.34) / 0.61, 0.0, 1.0))
		if b_dist < 1.0 or b_dist > seek_range:
			return FAILURE
		if bool(s.get("player_close", false)):
			var p_lane: float = float(s.get("player_lane", 0.0))
			var b_lane: float = float(s.get("boost_lane", 0.0))
			if absf(p_lane - b_lane) < 2.4:
				return FAILURE
		return SUCCESS


class _ActHuntBoostOrRamp:
	extends ActionLeaf

	func tick(_actor: Node, bb: Blackboard) -> int:
		var s: Dictionary = bb.get_value("sensors", {}) as Dictionary
		var b_lane: float = float(s.get("boost_lane", 0.0))
		var road_half_w: float = float(s.get("road_half_w", 10.0))
		var aggr: float = float(bb.get_value("aggression", 0.5))
		var max_lane: float = maxf(2.0, road_half_w - 2.0)
		bb.set_value("out_target_lane", clampf(b_lane, -max_lane, max_lane))
		bb.set_value("out_speed_mult", lerpf(1.03, 1.08, aggr))
		bb.set_value("out_want_drift", false)
		return SUCCESS


class _CondOvertakeOrYield:
	extends ConditionLeaf

	func tick(_actor: Node, bb: Blackboard) -> int:
		var s: Dictionary = bb.get_value("sensors", {}) as Dictionary
		if bool(s.get("player_alongside", false)) or bool(s.get("rival_ahead_close", false)):
			return SUCCESS
		return FAILURE


class _ActDraftAndOvertake:
	extends ActionLeaf

	func tick(_actor: Node, bb: Blackboard) -> int:
		var s: Dictionary = bb.get_value("sensors", {}) as Dictionary
		var road_half_w: float = float(s.get("road_half_w", 10.0))
		var max_lane: float = maxf(2.0, road_half_w - 2.0)
		var pass_gap: float = float(bb.get_value("overtaking_gap", 3.8))
		var aggr: float = float(bb.get_value("aggression", 0.5))
		var lane_out: float = RacerAIBehavior._compute_apex_lane(s, bb)
		var spd: float = 1.03

		if bool(s.get("player_alongside", false)) and not bool(s.get("is_helper", false)):
			# Give young players a generous, predictable berth toward the side with MORE open road
			var p_lane: float = float(s.get("player_lane", 0.0))
			lane_out = RacerAIBehavior._pick_open_side_lane(p_lane, maxf(4.2, pass_gap + 0.5), max_lane)
			spd = 1.01
		elif bool(s.get("rival_ahead_close", false)):
			# Overtake on whichever side has more open road space (Web parity!)
			var r_lane: float = float(s.get("ahead_lane", 0.0))
			lane_out = RacerAIBehavior._pick_open_side_lane(r_lane, pass_gap, max_lane)
			spd = lerpf(1.04, 1.09, aggr)

		bb.set_value("out_target_lane", clampf(lane_out, -max_lane, max_lane))
		bb.set_value("out_speed_mult", spd)
		bb.set_value("out_want_drift", false)
		return SUCCESS


class _ActFairPackCruise:
	extends ActionLeaf

	func tick(_actor: Node, bb: Blackboard) -> int:
		var s: Dictionary = bb.get_value("sensors", {}) as Dictionary
		var road_half_w: float = float(s.get("road_half_w", 10.0))
		var max_lane: float = maxf(2.0, road_half_w - 2.0)
		var k: float = float(s.get("curvature_ahead", s.get("curvature", 0.0)))
		var drift_will: float = float(bb.get_value("drift_willingness", 0.5))
		var target_l: float = clampf(RacerAIBehavior._compute_apex_lane(s, bb), -max_lane, max_lane)

		var sharp_corner: bool = absf(k) > 0.0014
		var want_drift: bool = sharp_corner and drift_will >= 0.65 and not bool(s.get("is_helper", false))

		bb.set_value("out_target_lane", target_l)
		bb.set_value("out_speed_mult", 1.0)
		bb.set_value("out_want_drift", want_drift)
		return SUCCESS
