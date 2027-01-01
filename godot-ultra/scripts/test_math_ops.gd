extends SceneTree

## Headless verification runner for MathOps (1,600+ exhaustive equation tests).
## Executed in CI via:
##   godot4 --headless --path godot-ultra -s res://scripts/test_math_ops.gd

const MathOpsScript := preload("res://scripts/MathOps.gd")


func _initialize() -> void:
	var result: Dictionary = MathOpsScript.run_self_test()
	var passed: bool = bool(result.get("passed", false))
	var total: int = int(result.get("total", 0))
	var valid_count: int = int(result.get("valid_count", 0))
	var invalid_count: int = int(result.get("invalid_count", 0))
	var failures: Array = result.get("failures", []) as Array

	# Additional gameplay regression checks (B1, B2, B8, B9)
	var extra_failures: Array[String] = []

	# B1: Clamped/rounded false equations must NEVER be emitted
	var add_cap: Dictionary = MathOpsScript.resolve("+", 18, 5)
	if not bool(add_cap["valid"]) or int(add_cap["right"]) != 2 or int(add_cap["result"]) != 20:
		extra_failures.append("18 + 5 should resolve to 18 + 2 = 20, got %s" % str(add_cap))

	var div_prime: Dictionary = MathOpsScript.resolve("÷", 7, 2)
	if bool(div_prime["valid"]) or int(div_prime["right"]) != 0 or int(div_prime["result"]) != 7:
		extra_failures.append("7 ÷ 2 should be invalid (right=0, result=7), got %s" % str(div_prime))

	var sub_one: Dictionary = MathOpsScript.resolve("-", 1, 1)
	if bool(sub_one["valid"]) or int(sub_one["right"]) != 0 or int(sub_one["result"]) != 1:
		extra_failures.append("1 - 1 should be invalid (right=0, result=1), got %s" % str(sub_one))

	# B2: Make-10 fork check
	var mk10_hit: Dictionary = MathOpsScript.resolve_make_target(6, 4, 10)
	if not bool(mk10_hit["hit_target"]) or int(mk10_hit["result"]) != 10:
		extra_failures.append("Make 10 (6 + 4) failed: %s" % str(mk10_hit))

	var mk10_miss: Dictionary = MathOpsScript.resolve_make_target(6, 2, 10)
	if bool(mk10_miss["hit_target"]) or int(mk10_miss["result"]) != 8:
		extra_failures.append("Make 10 (6 + 2) should miss target: %s" % str(mk10_miss))

	# Factor fork check (Make 12)
	var mk12_hit: Dictionary = MathOpsScript.resolve_make_target_op("×", 4, 3, 12)
	if not bool(mk12_hit["hit_target"]) or int(mk12_hit["result"]) != 12:
		extra_failures.append("Make 12 (4 × 3) failed: %s" % str(mk12_hit))

	# B8: Double-Dipper exact subtraction across 1..20
	for n in range(1, 21):
		var dd: Dictionary = MathOpsScript.resolve("-", n, 3)
		if n == 1:
			if bool(dd["valid"]):
				extra_failures.append("Double-Dipper on 1 should be invalid: %s" % str(dd))
		else:
			if not bool(dd["valid"]) or not MathOpsScript.is_equation_true("-", n, int(dd["right"]), int(dd["result"])):
				extra_failures.append("Double-Dipper on %d produced invalid equation: %s" % [n, str(dd)])

	if total != 1600:
		extra_failures.append("Expected 1600 self-test combinations, got %d" % total)

	var all_ok: bool = passed and extra_failures.is_empty()
	if all_ok:
		print(
			"MATH_OPS_TEST: PASS (%d/%d combinations verified; valid=%d, invalid=%d, gameplay checks OK)"
			% [total, total, valid_count, invalid_count]
		)
		quit(0)
	else:
		printerr("MATH_OPS_TEST: FAIL (%d self-test failures, %d gameplay failures)" % [failures.size(), extra_failures.size()])
		for f in failures:
			printerr("  [SELF_TEST] %s" % str(f))
		for ef in extra_failures:
			printerr("  [GAMEPLAY]  %s" % ef)
		quit(1)
