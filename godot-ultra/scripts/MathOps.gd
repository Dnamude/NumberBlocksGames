class_name MathOps
extends RefCounted

## Pure, zero-false-equation arithmetic resolver for Numberblock Rally (1..20).
## Guarantees every displayed and spoken equation is mathematically exact and
## within the playable Numberblock range [1, 20].

const MIN_VAL: int = 1
const MAX_VAL: int = 20


## Resolves an operation `left <op> operand` within [1, 20].
## Returns {"right": int, "result": int, "valid": bool}.
## When valid == false (right == 0), no true equation exists for that input;
## callers should grant a non-equation reward (e.g. star/boost) instead of
## printing a clamped or rounded false equation.
static func resolve(op: String, left: int, operand: int) -> Dictionary:
	var l: int = clampi(left, MIN_VAL, MAX_VAL)
	var raw_op: int = clampi(operand, MIN_VAL, MAX_VAL)

	match op:
		"+":
			var add: int = mini(raw_op, MAX_VAL - l)
			if add >= 1:
				return {"right": add, "result": l + add, "valid": true}
		"-", "−":
			var sub: int = mini(raw_op, l - MIN_VAL)
			if sub >= 1:
				return {"right": sub, "result": l - sub, "valid": true}
		"×", "*":
			for f in range(raw_op, 1, -1):
				if l * f <= MAX_VAL:
					return {"right": f, "result": l * f, "valid": true}
		"÷", "/":
			for d in range(mini(raw_op, l), 1, -1):
				if l % d == 0:
					return {"right": d, "result": l / d, "valid": true}

	return {"right": 0, "result": l, "valid": false}


## Resolves a "MAKE TARGET!" (e.g., Make 10) additive fork choice.
## Returns {"right": int, "result": int, "valid": bool, "target": int,
##          "hit_target": bool, "needed": int}.
static func resolve_make_target(left: int, operand: int, target: int) -> Dictionary:
	var l: int = clampi(left, MIN_VAL, MAX_VAL)
	var clamped_target: int = clampi(target, MIN_VAL, MAX_VAL)
	var res: Dictionary = resolve("+", l, operand)
	var is_valid: bool = bool(res["valid"])
	var result_val: int = int(res["result"])
	return {
		"right": int(res["right"]),
		"result": result_val,
		"valid": is_valid,
		"target": clamped_target,
		"hit_target": is_valid and result_val == clamped_target,
		"needed": maxi(0, clamped_target - l),
	}


## Resolves a target check for any operator (+, -, ×, ÷), useful for factor forks.
static func resolve_make_target_op(op: String, left: int, operand: int, target: int) -> Dictionary:
	var l: int = clampi(left, MIN_VAL, MAX_VAL)
	var clamped_target: int = clampi(target, MIN_VAL, MAX_VAL)
	var res: Dictionary = resolve(op, l, operand)
	var is_valid: bool = bool(res["valid"])
	var result_val: int = int(res["result"])
	return {
		"right": int(res["right"]),
		"result": result_val,
		"valid": is_valid,
		"target": clamped_target,
		"hit_target": is_valid and result_val == clamped_target,
	}


## Strict mathematical truth check for any equation in [1, 20].
static func is_equation_true(op: String, left: int, right: int, result: int) -> bool:
	if left < MIN_VAL or left > MAX_VAL or result < MIN_VAL or result > MAX_VAL or right < 1:
		return false
	match op:
		"+":
			return left + right == result
		"-", "−":
			return left - right == result
		"×", "*":
			return right >= 2 and left * right == result
		"÷", "/":
			return right >= 2 and left % right == 0 and (left / right) == result
	return false


## Exhaustively tests all 4 * 20 * 20 = 1,600 (op, left, operand) combinations
## plus Make-Target verification. Returns {"passed": bool, "total": int,
## "valid_count": int, "invalid_count": int, "failures": Array[String]}.
static func run_self_test() -> Dictionary:
	var ops: Array[String] = ["+", "-", "×", "÷"]
	var total: int = 0
	var valid_count: int = 0
	var invalid_count: int = 0
	var failures: Array[String] = []

	for op in ops:
		for left in range(MIN_VAL, MAX_VAL + 1):
			for operand in range(MIN_VAL, MAX_VAL + 1):
				total += 1
				var res: Dictionary = resolve(op, left, operand)
				var right_v: int = int(res.get("right", -1))
				var result_v: int = int(res.get("result", -1))
				var is_valid: bool = bool(res.get("valid", false))

				if result_v < MIN_VAL or result_v > MAX_VAL:
					failures.append("Out of range result for %d %s %d -> %d" % [left, op, operand, result_v])
					continue

				if is_valid != (right_v > 0):
					failures.append("valid flag mismatch for %d %s %d -> %s" % [left, op, operand, str(res)])
					continue

				if is_valid:
					valid_count += 1
					if right_v > operand:
						failures.append("right %d exceeded operand %d for %d %s %d" % [right_v, operand, left, op, operand])
					if not is_equation_true(op, left, right_v, result_v):
						failures.append("FALSE EQUATION: %d %s %d = %d (from operand %d)" % [left, op, right_v, result_v, operand])
				else:
					invalid_count += 1
					if right_v != 0 or result_v != left:
						failures.append("Invalid fallback mismatch for %d %s %d -> %s" % [left, op, operand, str(res)])
					# Also prove no valid right operand in [1..operand] was missed
					var missed: bool = false
					match op:
						"+":
							missed = left < MAX_VAL and operand >= 1
						"-":
							missed = left > MIN_VAL and operand >= 1
						"×":
							missed = operand >= 2 and left * 2 <= MAX_VAL
						"÷":
							for d in range(2, mini(operand, left) + 1):
								if left % d == 0:
									missed = true
									break
					if missed:
						failures.append("Missed valid equation for %d %s %d" % [left, op, operand])

	# Verify resolve_make_target key edge cases
	var mt_hit: Dictionary = resolve_make_target(7, 3, 10)
	if not bool(mt_hit["valid"]) or not bool(mt_hit["hit_target"]) or int(mt_hit["result"]) != 10:
		failures.append("Make-target 7 + 3 -> 10 failed: %s" % str(mt_hit))

	var mt_miss: Dictionary = resolve_make_target(7, 4, 10)
	if not bool(mt_miss["valid"]) or bool(mt_miss["hit_target"]) or int(mt_miss["result"]) != 11:
		failures.append("Make-target 7 + 4 -> 10 should not hit target: %s" % str(mt_miss))

	var mt_cap: Dictionary = resolve_make_target(20, 5, 20)
	if bool(mt_cap["valid"]) or bool(mt_cap["hit_target"]) or int(mt_cap["right"]) != 0:
		failures.append("Make-target 20 + 5 -> 20 should be invalid: %s" % str(mt_cap))

	return {
		"passed": failures.is_empty(),
		"total": total,
		"valid_count": valid_count,
		"invalid_count": invalid_count,
		"failures": failures,
	}
