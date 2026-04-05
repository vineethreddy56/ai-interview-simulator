// ═══════════════════════════════════════════════════════════════
//  CONFIDENCE_MODEL.JS
//  Loads the ONNX model trained in Python and runs inference
//  in the browser using onnxruntime-web.
//
//  Files needed in js/ml/ folder:
//    confidence_model.onnx   (from training script → Colab)
//    scaler_params.json      (from training script → Colab)
// ═══════════════════════════════════════════════════════════════

var ConfidenceModel = {

  session:      null,
  scalerParams: null,
  loaded:       false,
  loading:      false,

  // ── LOAD MODEL ────────────────────────
  async load() {
    if (this.loaded || this.loading) return;
    this.loading = true;
    try {
      var scalerRes = await fetch('../js/ml/scaler_params.json');
      if (!scalerRes.ok) throw new Error('scaler_params.json not found');
      this.scalerParams = await scalerRes.json();

      this.session = await ort.InferenceSession.create('../js/ml/confidence_model.onnx');
      this.loaded  = true;
      this.loading = false;
      console.log('Confidence ML model loaded successfully. Classes:', this.scalerParams.classes);
    } catch (err) {
      this.loading = false;
      console.warn('ML model not loaded — using rule-based fallback:', err.message);
    }
  },

  // ── EXTRACT FEATURES ──────────────────
  // Must match EXACTLY the Python extract_features()
  extractFeatures(text) {
    var tl    = text.toLowerCase();
    var words = tl.split(/\s+/).filter(function(w) { return w.length > 0; });
    var nW    = Math.max(words.length, 1);
    var sents = text.split(/[.!?]+/).filter(function(s) { return s.trim().length > 0; });
    var nS    = Math.max(sents.length, 1);

    var cp = function(t, p) { var c=0,i=0; while((i=t.indexOf(p,i))!==-1){c++;i++;} return c; };

    var FILLERS  = ['um','uh','like','you know','basically','literally','actually','right','so','hmm','kind of','sort of'];
    var HEDGES   = ['maybe','perhaps','i think','i believe','i guess','probably','possibly','not sure','not totally','not exactly',"i'm not",'i might','i could','might be','seems like'];
    var STRONG   = ['built','designed','implemented','led','created','developed','architected','solved','reduced','improved','increased','delivered','launched','deployed','automated','optimized','refactored','integrated','established','mentored','negotiated','identified','resolved','wrote','managed','presented'];
    var PASSIVE  = ['was done','was built','was made','was implemented','was used','was created','were used','were made','has been','have been'];
    var TECH     = ['api','database','server','framework','algorithm','system','performance','security','deploy','test','production','scale','architecture','latency','throughput','microservice','docker','kubernetes','ci/cd','pipeline','cache','async','concurrent'];
    var CONTRAST = ['however','but','although','instead','rather','versus','trade-off','compared to','alternatively','on the other hand'];
    var OUTCOMES = ['result','reduced','improved','increased','decreased','saving','saved','achieved','delivered','completed','eliminated','preventing','enabling','allowing'];
    var CONFVOC  = ['successfully','effectively','efficiently','specifically','directly','significantly','substantially','dramatically','completely','fully','precisely'];

    var f0  = nW;
    var f1  = words.reduce(function(s,w){return s+w.length;},0)/nW;
    var f2  = nS;
    var f3  = nW/nS;
    var f4  = FILLERS.reduce(function(s,fw){return s+cp(tl,fw);},0)/nW;
    var f5  = HEDGES.reduce(function(s,hw){return s+cp(tl,hw);},0)/nW;
    var f6  = STRONG.filter(function(sv){return new RegExp('\\b'+sv+'\\b').test(tl);}).length/nW;
    var nums= tl.match(/\b\d+(?:\.\d+)?(?:%|ms|s|gb|mb|k|m)?\b/g)||[];
    var f7  = nums.length/nW;
    var f8  = (tl.match(/\bi (built|designed|led|created|implemented|developed|solved|reduced|improved|wrote|managed)\b/g)||[]).length/nW;
    var f9  = PASSIVE.reduce(function(s,pm){return s+cp(tl,pm);},0)/nW;
    var f10 = (text.match(/\?/g)||[]).length/nS;
    var f11 = (text.match(/\.\.\./g)||[]).length/nS;
    var f12 = TECH.filter(function(tk){return tl.indexOf(tk)>=0;}).length/nW;
    var pn  = (text.match(/\b[A-Z][a-z]+(?:\s[A-Z][a-z]+)*\b/g)||[]).length;
    var f13 = (pn+nums.length)/nW;
    var f14 = CONTRAST.reduce(function(s,c){return s+cp(tl,c);},0)/nS;
    var f15 = OUTCOMES.filter(function(ow){return new RegExp('\\b'+ow+'\\b').test(tl);}).length/nW;
    var f16 = CONFVOC.reduce(function(s,cv){return s+cp(tl,cv);},0)/nW;

    return [f0,f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13,f14,f15,f16];
  },

  // ── SCALE FEATURES ────────────────────
  applyScaling(features) {
    var mean  = this.scalerParams.mean;
    var scale = this.scalerParams.scale;
    return features.map(function(v,i){ return (v - mean[i]) / scale[i]; });
  },

  // ── PREDICT ───────────────────────────
  async predict(answerText) {
    if (!this.loaded || !this.session) {
      return this.ruleBasedFallback(answerText);
    }
    try {
      var features = this.extractFeatures(answerText);
      var scaled   = this.applyScaling(features);
      var tensor   = new ort.Tensor('float32', new Float32Array(scaled), [1, scaled.length]);
      var feeds    = {};
      feeds[this.session.inputNames[0]] = tensor;
      var out      = await this.session.run(feeds);
      var predIdx  = out[this.session.outputNames[0]].data[0];
      var label    = this.scalerParams.classes[predIdx];

      // Base score from label
      var score = label === 'HIGH'   ? 75 + Math.round(Math.random()*15)
                : label === 'MEDIUM' ? 45 + Math.round(Math.random()*20)
                :                      15 + Math.round(Math.random()*20);

      // Fine-tune from features
      if (features[6] > 0.05) score = Math.min(100, score + 8);   // strong verbs
      if (features[7] > 0.03) score = Math.min(100, score + 6);   // numbers
      if (features[4] > 0.05) score = Math.max(0,   score - 8);   // fillers
      if (features[5] > 0.04) score = Math.max(0,   score - 6);   // hedging

      return { label, score, features, modelUsed: 'ONNX (trained)' };
    } catch(err) {
      console.error('ONNX inference error:', err);
      return this.ruleBasedFallback(answerText);
    }
  },

  // ── FALLBACK (no model file yet) ──────
  ruleBasedFallback(text) {
    var f    = this.extractFeatures(text);
    var score = 50;
    if (f[0] > 80)  score += 15;
    if (f[0] > 40)  score += 8;
    if (f[0] < 20)  score -= 20;
    if (f[7] > 0)   score += 10;   // numbers
    if (f[6] > 0)   score += 10;   // strong verbs
    if (f[4] > 0.04) score -= 12;  // fillers
    if (f[5] > 0.04) score -= 10;  // hedging
    score = Math.max(5, Math.min(95, score));
    var label = score >= 70 ? 'HIGH' : score >= 45 ? 'MEDIUM' : 'LOW';
    return { label, score, features: f, modelUsed: 'rule-based fallback' };
  }
};

async function getAnswerConfidence(answerText) {
  return await ConfidenceModel.predict(answerText);
}
