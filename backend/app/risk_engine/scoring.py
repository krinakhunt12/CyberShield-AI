"""Device risk score (0-100). A transparent heuristic, NOT a calibrated probability.

score = min(100, sum(weight[severity] for each OPEN alert on the device))
weights (configurable later via policy): critical 40, high 25, medium 10, low 3
levels: 0-25 low, 26-50 moderate, 51-75 high, 76-100 critical
"""
WEIGHTS = {"critical": 40, "high": 25, "medium": 10, "low": 3}


def risk_score(open_alert_severities: list[str]) -> int:
    return min(100, sum(WEIGHTS.get(s, 0) for s in open_alert_severities))


def risk_level(score: int) -> str:
    return "low" if score <= 25 else "moderate" if score <= 50 else "high" if score <= 75 else "critical"
