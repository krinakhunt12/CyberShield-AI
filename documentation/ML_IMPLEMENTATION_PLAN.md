# ML Implementation Plan

Rule: **no fabricated metrics.** Every number shown in the UI/report comes from `model_evaluations`, written by the evaluation script.

## Datasets (verify URL + licence before download; record in `machine-learning/datasets/DATASETS.md`)
| Module | Dataset | Use | Notes |
|---|---|---|---|
| Network IDS | CICIDS2017 (UNB) primary; UNSW-NB15 secondary; NSL-KDD baseline only | Binary first, then multiclass | Known label noise & duplicates in CICIDS2017 – dedupe, drop identifier columns (IPs, Flow ID, timestamps) to avoid leakage; chronological split by day |
| Process anomaly | Own telemetry from authorised test PCs (+ labelled synthetic anomalies for *evaluation only*) | Isolation Forest, LOF | Normal-only training |
| USB anomaly | Own + synthetic | Isolation Forest | V2 |
| Ransomware-like | Own normal file activity + harmless synthetic burst generator in a sandbox folder | RF/XGB/IF | V2 |
| Phishing URL | PhiUSIIL (UCI), licence CC-BY 4.0 – verify | LR/RF/XGB/LGBM | Use only lexical features that can be computed from a raw URL; drop dataset columns that need page content |
| Static malware | EMBER (2018 features) | RF/LGBM/XGB | V3; features only, no binaries |
| Email / insider | public phishing-email set / CERT | V3 | |

## Pipeline (per module)
1. Document dataset (source, licence, size, classes, distribution, limits).
2. Load → EDA notebook → dedupe → missing/inf handling.
3. **Split first** (chronological/grouped), then fit scalers/encoders on train only (sklearn `Pipeline`).
4. Imbalance: class weights / SMOTE **on train only**.
5. Train & compare: LR, DT, RF, XGBoost, LightGBM (+ Isolation Forest for anomaly).
6. Tune on validation (small grid / Optuna-lite); test set touched once.
7. Evaluate: accuracy, precision, recall, F1, macro-F1, confusion matrix, ROC-AUC, PR-AUC, FPR, FNR, latency.
8. Explain: SHAP (TreeExplainer) global + local; baseline = training-set medians.
9. Serialise `Pipeline` + `schema.json` (feature names, dtypes, ranges, version) + SHA-256 into `trained_models/<module>/<version>/`.
10. Register in `model_versions`; backend loads only registered, checksum-verified artifacts (`joblib` is pickle → never load untrusted files).
11. Log predictions to `model_predictions`; monitor alert volume/drift.

## Live-parity policy
Inference input is validated against `schema.json`. Process/connection metadata is **never** fed to a flow-trained model. Network IDS runs in `REPLAY` mode (labelled in UI/alerts) until a flow collector produces the same features.

## Evaluation of the research question
Scenarios: rules only / ML only / hybrid (ML + rules + correlation) on labelled replay + synthetic scenarios; report detection rate, FPR, alert volume, latency, with confidence intervals where sample sizes allow.

## Compute
CPU-only; sub-sample CICIDS (e.g. stratified ≤ 500k rows) locally or use Colab for full training. Target py3.12 venv.
