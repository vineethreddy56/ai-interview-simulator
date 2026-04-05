PLACE THESE TWO FILES HERE AFTER RUNNING THE COLAB NOTEBOOK:

  1. confidence_model.onnx     — trained ML model (from Colab)
  2. scaler_params.json        — StandardScaler parameters (from Colab)

HOW TO GET THEM:
  1. Open Google Colab
  2. Upload confidence_classifier.py (or paste cells)
  3. Run all cells
  4. In the last cell, uncomment the files.download() lines
  5. Download both files
  6. Copy them into this folder (js/ml/)

Without these files the app still works — it uses rule-based fallback scoring.
