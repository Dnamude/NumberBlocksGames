class_name RacerAIBehavior
extends Node

## Beehave-powered rival kart decision tree:
## Priority Selector ->
##   1. AvoidHazardBranch (rocks, mud puddles, double-dippers)
##   2. HuntBoostOrRampBranch (ramps, math +gates, powerups)
##   3. DraftAndOvertakeBranch (kid-friendly wide player berth + drafting swings)
##   4. FairPackCruiseAction (personality-weighted apex lines + friendly rubber-banding)

var _tree: BeehaveTree = null
var _blackboard: Blackboard = null

# Deterministic per-racer personality traits
var apex_bias: float = 0.0
var aggression: float = 0.5
var home_lane_timer: float = 1.0
var home_lane: float = 0.0
var smoothed_lane: float = 0.0


func configure(racer_id: int) -> void:
	name = "RacerAIBehavior_%d" % racer_id
	# Deterministic personality traits derived from racer_id (1..20)
	apex_bias = clampf(sin(float(racer_id) * 1.37) * 0.42, -0.45, 0.45)
	aggression = clampf(0.32 + float((racer_id * 7) % 11) / 15.0, 0.28, 0.92)
	home_lane = sin(float(racer_id) * 2.1) * 3.2
	if _tree == null:
		_build_behavior_tree()


func _ready() -> void:
	if _tree == null:
		_build_behavior_tree()


func _exit_tree() -> void:
	if is_instance_valid(_tree):
		var dbg := get_node_or_null("/root/BeehaveGlobalDebugger")
		if dbg != null and dbg.has_method("unregister_tree"):
			dbg.call("unregister_tree", _tree)
		var met := get_node_or_null("/root/BeehaveGlobalMetrics")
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

	# 3. Drafting & Kid-Safe Overtake
	var pass_seq := SequenceComposite.new()
	pass_seq.name = "DraftAndOvertakeBranch"
	pass_seq.add_child(_CondOvertakeOrYield.new())
	pass_seq.add_child(_ActDraftAndOvertake.new())
	root_sel.add_child(pass_seq)

	# 4. Fair Pack Cruise (fallback)
	root_sel.add_child(_ActFairPackCruise.new())


func evaluate(dt: float, sensors: Dictionary) -> Dictionary:
	if _tree == null:
		_build_behavior_tree()
	home_lane_timer -= dt
	var road_half_w: float = float(sensors.get("road_half_w", 10.0))
	if home_lane_timer <= 0.0:
		home_lane_timer = randf_range(1.2, 2.7)
		var max_off: float = maxf(2.0, road_half_w - 2.6)
		home_lane = randf_range(-max_off, max_off)

	_blackboard.set_value("dt", dt)
	_blackboard.set_value("sensors", sensors)
	_blackboard.set_value("home_lane", home_lane)
	_blackboard.set_value("apex_bias", apex_bias)
	_blackboard.set_value("aggression", aggression)
	_blackboard.set_value("out_target_lane", home_lane)
	_blackboard.set_value("out_speed_mult", 1.0)

	_tree.tick()

	var desired_lane: float = float(_blackboard.get_value("out_target_lane", home_lane))
	var max_l: float = maxf(2.0, road_half_w - 2.2)
	desired_lane = clampf(desired_lane, -max_l, max_l)
	smoothed_lane = lerpf(smoothed_lane, desired_lane, 1.0 - exp(-5.0 * maxf(0.001, dt)))

	var current_lane: float = float(sensors.get("current_lane", 0.0))
	var steer: float = clampf((smoothed_lane - current_lane) * 0.28, -0.88, 0.88)
	var spd_mult: float = clampf(float(_blackboard.get_value("out_speed_mult", 1.0)), 0.80, 1.15)
	return {"steer": steer, "speed_mult": spd_mult}


class _CondHazardAhead:
	extends ConditionLeaf

	func tick(_actor: Node, bb: Blackboard) -> int:
		var s: Dictionary = bb.get_value("sensors", {}) as Dictionary
		if not bool(s.get("has_hazard", false)):
			return FAILURE
		var h_dist: float = float(s.get("hazard_dist", 999.0))
		var h_lane: float = float(s.get("hazard_lane", 0.0))
		var cur_lane: float = float(s.get("current_lane", 0.0))
		if h_dist > 0.5 and h_dist < 26.0 and absf(h_lane - cur_lane) < 2.9:
			return SUCCESS
		return FAILURE


class _ActAvoidHazard:
	extends ActionLeaf

	func tick(_actor: Node, bb: Blackboard) -> int:
		var s: Dictionary = bb.get_value("sensors", {}) as Dictionary
		var h_lane: float = float(s.get("hazard_lane", 0.0))
		var road_half_w: float = float(s.get("road_half_w", 10.0))
		var curvature: float = float(s.get("curvature", 0.0))
		var safe_dir: float = -1.0 if h_lane >= 0.0 else 1.0
		var avoid_lane: float = clampf(h_lane + safe_dir * 4.0 - curvature * 2.5, -(road_half_w - 2.2), road_half_w - 2.2)
		bb.set_value("out_target_lane", avoid_lane)
		bb.set_value("out_speed_mult", 0.96)
		return SUCCESS


class _CondBoostOrRampAhead:
	extends ConditionLeaf

	func tick(_actor: Node, bb: Blackboard) -> int:
		var s: Dictionary = bb.get_value("sensors", {}) as Dictionary
		if not bool(s.get("has_boost", false)) or bool(s.get("is_helper", false)):
			return FAILURE
		var aggr: float = float(bb.get_value("aggression", 0.5))
		var b_dist: float = float(s.get("boost_dist", 999.0))
		if b_dist < 1.5 or b_dist > 34.0 or aggr < 0.25:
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
		bb.set_value("out_target_lane", clampf(b_lane, -(road_half_w - 2.2), road_half_w - 2.2))
		bb.set_value("out_speed_mult", 1.06)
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
		var cur_lane: float = float(s.get("current_lane", 0.0))
		var curvature: float = float(s.get("curvature", 0.0))
		var lane_out: float = float(bb.get_value("home_lane", 0.0)) - curvature * 4.5
		var spd: float = 1.03

		if bool(s.get("player_alongside", false)) and not bool(s.get("is_helper", false)):
			var p_lane: float = float(s.get("player_lane", 0.0))
			var dl_p: float = p_lane - cur_lane
			var push_side: float = -1.0 if dl_p >= 0.0 else 1.0
			lane_out = p_lane + push_side * 4.8
			spd = 1.01
		elif bool(s.get("rival_ahead_close", false)):
			var r_lane: float = float(s.get("ahead_lane", 0.0))
			var pass_side: float = -1.0 if r_lane >= 0.0 else 1.0
			lane_out = r_lane + pass_side * 3.2
			spd = 1.07

		bb.set_value("out_target_lane", clampf(lane_out, -(road_half_w - 2.2), road_half_w - 2.2))
		bb.set_value("out_speed_mult", spd)
		return SUCCESS


class _ActFairPackCruise:
	extends ActionLeaf

	func tick(_actor: Node, bb: Blackboard) -> int:
		var s: Dictionary = bb.get_value("sensors", {}) as Dictionary
		var road_half_w: float = float(s.get("road_half_w", 10.0))
		var curvature: float = float(s.get("curvature", 0.0))
		var apex_b: float = float(bb.get_value("apex_bias", 0.0))
		var base_l: float = float(bb.get_value("home_lane", 0.0))
		var target_l: float = clampf(base_l + apex_b * (road_half_w * 0.45) - curvature * 4.8, -(road_half_w - 2.4), road_half_w - 2.4)

		# Fair kid-friendly rubber-banding relative to player progress
		var spd_mult: float = 1.0
		if bool(s.get("has_player", false)) and not bool(s.get("is_helper", false)):
			var gap: float = float(s.get("player_gap", 0.0))
			if gap > 18.0:
				spd_mult = clampf(1.0 + (gap - 18.0) * 0.004, 1.0, 1.11)
			elif gap < -18.0:
				spd_mult = clampf(1.0 + (gap + 18.0) * 0.004, 0.86, 1.0)
		bb.set_value("out_target_lane", target_l)
		bb.set_value("out_speed_mult", spd_mult)
		return SUCCESS
