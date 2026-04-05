# ═══════════════════════════════════════════════════════════════
#  NEXUSINTERVIEW — CONFIDENCE CLASSIFIER TRAINING
#  Run in Google Colab: colab.research.google.com
#
#  STEP 1: Copy this entire file into a Colab notebook
#  STEP 2: Runtime → Run All
#  STEP 3: Download the output files when prompted
# ═══════════════════════════════════════════════════════════════

# ── CELL 1: Install ───────────────────────────────────────────
# !pip install -q scikit-learn pandas numpy matplotlib seaborn skl2onnx onnxruntime

# ── CELL 2: Imports ───────────────────────────────────────────
import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import seaborn as sns
import re, json, warnings
warnings.filterwarnings('ignore')

from sklearn.model_selection  import train_test_split, cross_val_score, StratifiedKFold
from sklearn.preprocessing    import LabelEncoder, StandardScaler
from sklearn.linear_model     import LogisticRegression
from sklearn.ensemble         import RandomForestClassifier
from sklearn.neural_network   import MLPClassifier
from sklearn.metrics          import (classification_report, confusion_matrix,
                                       accuracy_score, f1_score)
print("Imports OK")

# ── CELL 3: Dataset ───────────────────────────────────────────
RAW = [
    # HIGH CONFIDENCE (specific, metric-driven, strong verbs)
    ("I led a team of 6 engineers to migrate our monolith to microservices, reducing deployment time by 65% and cutting infrastructure costs by 30% annually.", "HIGH"),
    ("I designed and implemented a distributed caching layer using Redis that handled 50,000 requests per second with sub-10ms latency.", "HIGH"),
    ("During my internship I built a CI/CD pipeline using Jenkins and Docker that reduced release cycles from 2 weeks to 2 days.", "HIGH"),
    ("I identified a critical SQL injection vulnerability in production and patched it within 3 hours, writing a post-mortem that became the team standard.", "HIGH"),
    ("I architected a real-time notification system using WebSockets and message queues, serving 200,000 concurrent users.", "HIGH"),
    ("I refactored the legacy authentication module, reducing login time from 800ms to 120ms and eliminating 3 known security flaws.", "HIGH"),
    ("I built a recommendation engine using collaborative filtering that increased user engagement by 23% in A/B testing.", "HIGH"),
    ("I mentored 3 junior developers, conducting weekly code reviews and establishing coding standards that reduced bug rates by 40%.", "HIGH"),
    ("I resolved a production incident at 2am by tracing the root cause to a missing database index, adding it with zero downtime using an online migration.", "HIGH"),
    ("I wrote a custom webpack plugin that reduced our bundle size by 45%, improving page load time from 4.2 seconds to 1.8 seconds.", "HIGH"),
    ("I implemented a fraud detection model using isolation forest that flagged 94% of fraudulent transactions with only 2% false positives.", "HIGH"),
    ("I negotiated with stakeholders to delay a feature by 2 sprints to address technical debt, presenting a clear ROI analysis that convinced leadership.", "HIGH"),
    ("I took ownership of the entire data pipeline after the senior engineer left, delivering the project on time by learning Apache Spark in two weeks.", "HIGH"),
    ("I designed the database schema for a multi-tenant SaaS product, handling 50+ clients with row-level security and zero data leakage incidents.", "HIGH"),
    ("I automated the regression test suite using Selenium and reduced testing time from 8 hours to 45 minutes across 1200 test cases.", "HIGH"),
    ("I built a graph-based search feature using Neo4j that reduced query time from 3 seconds to 80ms for relationship-heavy queries.", "HIGH"),
    ("I created a load testing framework using k6 that identified a bottleneck in our payment service, preventing a potential outage on Black Friday.", "HIGH"),
    ("I rewrote the mobile app offline sync mechanism using CRDTs, eliminating data loss issues that affected 15% of users.", "HIGH"),
    ("I set up observability using Prometheus and Grafana, reducing mean time to detection for production issues from 45 minutes to 4 minutes.", "HIGH"),
    ("I built a data validation layer that caught 99.7% of corrupt records before they reached the database, saving an estimated 200 hours of manual cleanup.", "HIGH"),
    ("I designed the API contract first using OpenAPI spec, enabling frontend and backend teams to work in parallel and delivering the feature 3 weeks early.", "HIGH"),
    ("I implemented rate limiting and circuit breakers on our external API calls, reducing cascading failures and improving system resilience by 85%.", "HIGH"),
    ("I introduced feature flags using LaunchDarkly, allowing us to safely roll out to 1% of users and catch a critical bug before full release.", "HIGH"),
    ("I profiled the Python backend using cProfile, identified that 80% of CPU time was in one function, and optimized it using numpy vectorization.", "HIGH"),
    ("I presented the architecture decision to move from REST to GraphQL to the CTO, backed by performance benchmarks showing 60% reduction in over-fetching.", "HIGH"),
    ("I debugged a race condition in the payment service by adding distributed tracing and identified that two async workers were modifying the same record.", "HIGH"),
    ("I reduced our Docker image sizes from 1.2GB to 180MB by switching to distroless base images and implementing multi-stage builds.", "HIGH"),
    ("I built a custom analytics dashboard processing 10 million events per day using Kafka and ClickHouse.", "HIGH"),
    ("I implemented end-to-end encryption for user messages using the Signal Protocol, completing the 3-month project in 6 weeks.", "HIGH"),
    ("I designed a sharding strategy for our PostgreSQL database that scaled from 10 million to 500 million rows with no downtime.", "HIGH"),
    ("I built a real-time collaborative editing feature using operational transforms, supporting 50 concurrent editors on the same document.", "HIGH"),
    ("I reduced API error rates from 3.2% to 0.04% by implementing proper retry logic, exponential backoff, and circuit breakers.", "HIGH"),
    ("I led the migration from a monolithic deployment to blue-green deployments, achieving zero-downtime releases for a team of 20 engineers.", "HIGH"),
    ("I built a custom linter rule that automatically caught a class of null pointer bugs, preventing 15 production incidents in the first month.", "HIGH"),
    ("I designed and delivered a payment reconciliation system processing 100,000 transactions daily with 99.99% accuracy.", "HIGH"),

    # MEDIUM CONFIDENCE (relevant but vague, lacks metrics)
    ("I worked on improving the performance of our API. We made some changes to the database queries and it got faster.", "MEDIUM"),
    ("I have experience with React and built several components for the frontend. The team was happy with the results.", "MEDIUM"),
    ("I helped debug a production issue. It took a few hours but we figured out what was wrong and fixed it.", "MEDIUM"),
    ("I did code reviews for my teammates and gave feedback on their pull requests. It was a good experience.", "MEDIUM"),
    ("I worked on a machine learning project using scikit-learn to predict customer churn. The model had decent accuracy.", "MEDIUM"),
    ("I have used Docker in my projects to containerize applications and make deployment easier.", "MEDIUM"),
    ("I contributed to the backend API using Node.js and Express. I added a few endpoints and wrote tests.", "MEDIUM"),
    ("I worked on a team that built a mobile app. I was responsible for some of the UI components.", "MEDIUM"),
    ("I have experience setting up CI/CD pipelines. I used GitHub Actions at my last internship.", "MEDIUM"),
    ("I implemented authentication in a web app using JWT tokens and bcrypt for password hashing.", "MEDIUM"),
    ("I built a REST API for a university project. It had CRUD operations and connected to a MySQL database.", "MEDIUM"),
    ("I have worked with AWS services like EC2 and S3 for hosting applications and storing files.", "MEDIUM"),
    ("I refactored some legacy code to make it cleaner and more maintainable. The code review went well.", "MEDIUM"),
    ("I worked on data preprocessing for a machine learning project, handling missing values and normalizing features.", "MEDIUM"),
    ("I built a simple chatbot using Python for customer support. It handled common queries.", "MEDIUM"),
    ("I contributed to an open source project by fixing some bugs and improving the documentation.", "MEDIUM"),
    ("I used Agile methodology in my team with two-week sprints. We had daily standups and retrospectives.", "MEDIUM"),
    ("I implemented a search feature using Elasticsearch. It worked well for our use case.", "MEDIUM"),
    ("I wrote unit tests for the API endpoints using pytest to ensure they were working correctly.", "MEDIUM"),
    ("I optimized some database queries that were causing slowdowns. Used indexes to speed things up.", "MEDIUM"),
    ("I built a data visualization dashboard using Chart.js to display sales metrics for the business team.", "MEDIUM"),
    ("I worked on integrating a third-party payment gateway into an e-commerce application.", "MEDIUM"),
    ("I designed a database schema for an inventory management system with proper normalization.", "MEDIUM"),
    ("I worked on improving the user interface of a web application based on feedback from users.", "MEDIUM"),
    ("I have experience with version control using Git and working in a collaborative team environment.", "MEDIUM"),
    ("I built a notification system that sends emails and SMS messages when certain events happen.", "MEDIUM"),
    ("I learned Kubernetes during my last project and deployed a small application on a cluster.", "MEDIUM"),
    ("I worked on performance optimization and reduced the loading time of our web page by about 30%.", "MEDIUM"),
    ("I built a recommendation system for a course project that suggested products to users.", "MEDIUM"),
    ("I participated in designing the system architecture for a new feature with the senior engineers.", "MEDIUM"),
    ("I wrote a Python script to automate data reporting that saved the team some manual work each week.", "MEDIUM"),
    ("I helped migrate our application from one cloud provider to another. The process was smooth.", "MEDIUM"),
    ("I built a form validation library in JavaScript used across multiple projects in the company.", "MEDIUM"),
    ("I worked on the backend of a fintech application handling user transactions and account management.", "MEDIUM"),
    ("I set up monitoring and alerting for our production systems using basic cloud provider tools.", "MEDIUM"),
    ("I contributed to the design and implementation of a new onboarding flow that improved user activation.", "MEDIUM"),

    # LOW CONFIDENCE (hedging, vague, filler-heavy, no specifics)
    ("I think I have some experience with that kind of thing. I've worked on similar projects before I guess.", "LOW"),
    ("Maybe I could figure it out. I'm a fast learner and I think I could pick it up quickly.", "LOW"),
    ("I haven't really done exactly that but I'm willing to learn whatever is needed for the role.", "LOW"),
    ("I'm not totally sure but I think I've done something like that at some point.", "LOW"),
    ("I kind of know how that works. I've read about it and seen some examples online.", "LOW"),
    ("That's a good question. I think the answer is something like... I'm not completely sure though.", "LOW"),
    ("I would probably try to figure it out by looking at documentation and asking for help from the team.", "LOW"),
    ("I don't have direct experience with that specifically but I believe I could learn it.", "LOW"),
    ("Um, I think I've worked on something similar. I'm not exactly sure what the best approach is.", "LOW"),
    ("I sort of understand how that works. It's basically like, you know, when you have to connect things.", "LOW"),
    ("I haven't had much chance to work on that but I'm very interested in learning it.", "LOW"),
    ("I think maybe I could do that. I've heard about it and it seems like something I could pick up.", "LOW"),
    ("Honestly I'm not the strongest in that area but I'm willing to put in the effort to improve.", "LOW"),
    ("I kind of worked on something like that. I don't remember all the details but it went okay.", "LOW"),
    ("I'm not sure if I fully understand the question. I think I know what you mean.", "LOW"),
    ("Um, well, basically, you know, I think the idea is that you, like, try to make it work better.", "LOW"),
    ("I haven't really had the opportunity to work on that kind of project yet in my career.", "LOW"),
    ("I think I understand the concept. I'm not totally confident but I believe I could handle it.", "LOW"),
    ("Hmm, that's interesting. I would probably need some time to think about the best approach.", "LOW"),
    ("I sort of know the basics. I might need some help with the more advanced stuff though.", "LOW"),
    ("I'm not sure exactly what the best solution would be. There are probably several ways to do it.", "LOW"),
    ("I haven't worked with that tool specifically but I assume it's probably similar to other things.", "LOW"),
    ("Maybe if I had more time I could come up with a better answer. I think I know the general idea.", "LOW"),
    ("I'm a little unsure about this one. I know the concept but haven't implemented it myself.", "LOW"),
    ("I would try my best to figure it out. I'm not sure exactly how but I'd find a way.", "LOW"),
    ("I think there are multiple approaches and I'm not really sure which one is best.", "LOW"),
    ("I kind of know about this. I've seen it in tutorials but haven't actually built it myself.", "LOW"),
    ("I might be able to do it. I'm not super experienced with that but I pick things up fast.", "LOW"),
    ("Um, so basically I think the way it works is... actually I'm not totally sure about the details.", "LOW"),
    ("I haven't really thought about this specifically. I would have to look into it more.", "LOW"),
    ("I guess I would approach it by trying different things and seeing what works.", "LOW"),
    ("I don't know exactly but I feel like there's probably a way to solve this problem.", "LOW"),
    ("That's not something I've done before, but I'm confident I could learn it if given the chance.", "LOW"),
    ("I vaguely remember working on something related. I don't recall the details very well.", "LOW"),
    ("I'm not entirely sure how to answer that. Maybe something like trying to optimize the process?", "LOW"),
]

# Synthetic augmentation
import random
random.seed(42)

HIGH_TMPL = [
    "I built {} that achieved {}% improvement in {}.",
    "I implemented {} using {}, resulting in {}% reduction in latency.",
    "I designed {} for {} users handling {}k requests per second.",
    "I optimized {} reducing {} from {}s to {}ms.",
    "I led the {} initiative, delivering it {} weeks ahead of schedule.",
]
MEDIUM_TMPL = [
    "I worked on {} using {}. The results were satisfactory.",
    "I have experience with {} and used it in several projects.",
    "I helped the team with {} during my internship at {}.",
    "I built a {} for a university project using {}.",
    "I contributed to {} and wrote tests for the new functionality.",
]
LOW_TMPL = [
    "I think I have some experience with {}. I'm not totally sure though.",
    "I kind of know {}. I've read about it but haven't built it from scratch.",
    "Maybe I could do {}. I'm a fast learner so I'd pick it up.",
    "I haven't really worked with {} but I'm willing to learn.",
    "Um, I think {} works something like... I'm not exactly sure about the specifics.",
]
TERMS = ["REST API", "machine learning model", "distributed system", "microservices",
         "Docker containers", "Kubernetes cluster", "React components", "data pipeline",
         "authentication system", "Redis caching", "CI/CD pipeline", "database schema",
         "GraphQL API", "message queue", "load balancer", "monitoring system"]

extended = list(RAW)
for _ in range(200):
    t1, t2 = random.sample(TERMS, 2)
    n1, n2 = random.randint(15, 85), random.randint(2, 50)
    tmpl = random.choice(HIGH_TMPL)
    try:    s = tmpl.format(t1, n1, t2, n2, n1, n2, t2, n1)
    except: s = tmpl.format(t1, n1, t2)
    extended.append((s, "HIGH"))

for _ in range(160):
    t1, t2 = random.sample(TERMS, 2)
    s = random.choice(MEDIUM_TMPL).format(t1, t2)
    extended.append((s, "MEDIUM"))

for _ in range(130):
    t1 = random.choice(TERMS)
    s = random.choice(LOW_TMPL).format(t1)
    extended.append((s, "LOW"))

df = pd.DataFrame(extended, columns=['answer', 'label'])
df = df.sample(frac=1, random_state=42).reset_index(drop=True)

print(f"Total samples: {len(df)}")
print(df['label'].value_counts())

# ── CELL 4: Feature Engineering ───────────────────────────────
FILLER_WORDS   = ['um','uh','like','you know','basically','literally','actually','right','so','hmm','kind of','sort of']
HEDGE_WORDS    = ['maybe','perhaps','i think','i believe','i guess','probably','possibly','not sure','not totally','not exactly',"i'm not",'i might','i could','might be','seems like']
STRONG_VERBS   = ['built','designed','implemented','led','created','developed','architected','solved','reduced','improved','increased','delivered','launched','deployed','automated','optimized','refactored','integrated','established','mentored','negotiated','identified','resolved','wrote','managed','presented']
PASSIVE_MARKERS= ['was done','was built','was made','was implemented','was used','was created','were used','were made','has been','have been']
TECH_KEYWORDS  = ['api','database','server','framework','algorithm','system','performance','security','deploy','test','production','scale','architecture','latency','throughput','microservice','docker','kubernetes','ci/cd','pipeline','cache','async','concurrent']
CONTRAST       = ['however','but','although','instead','rather','versus','trade-off','compared to','alternatively','on the other hand']
OUTCOME_WORDS  = ['result','reduced','improved','increased','decreased','saving','saved','achieved','delivered','completed','eliminated','preventing','enabling','allowing']
CONF_VOCAB     = ['successfully','effectively','efficiently','specifically','directly','significantly','substantially','dramatically','completely','fully','precisely']

def extract_features(text):
    tl    = text.lower()
    words = tl.split()
    nW    = max(len(words), 1)
    sents = re.split(r'[.!?]+', text.strip())
    sents = [s.strip() for s in sents if s.strip()]
    nS    = max(len(sents), 1)

    cp = lambda t,p: sum(1 for _ in re.finditer(re.escape(p), t))

    f0  = nW
    f1  = np.mean([len(w) for w in words]) if words else 0
    f2  = nS
    f3  = nW / nS
    f4  = sum(cp(tl,fw) for fw in FILLER_WORDS) / nW
    f5  = sum(cp(tl,hw) for hw in HEDGE_WORDS)  / nW
    f6  = sum(1 for sv in STRONG_VERBS if re.search(r'\b'+sv+r'\b', tl)) / nW
    nums= re.findall(r'\b\d+(?:\.\d+)?(?:%|ms|s|gb|mb|k|m)?\b', tl)
    f7  = len(nums) / nW
    f8  = len(re.findall(r'\bi (built|designed|led|created|implemented|developed|solved|reduced|improved|wrote|managed)\b', tl)) / nW
    f9  = sum(cp(tl,pm) for pm in PASSIVE_MARKERS) / nW
    f10 = text.count('?') / nS
    f11 = text.count('...') / nS
    f12 = sum(1 for tk in TECH_KEYWORDS if tk in tl) / nW
    pn  = re.findall(r'\b[A-Z][a-z]+(?:\s[A-Z][a-z]+)*\b', text)
    f13 = (len(pn) + len(nums)) / nW
    f14 = sum(cp(tl,c) for c in CONTRAST) / nS
    f15 = sum(1 for ow in OUTCOME_WORDS if re.search(r'\b'+ow+r'\b', tl)) / nW
    f16 = sum(cp(tl,cv) for cv in CONF_VOCAB) / nW

    return [f0,f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13,f14,f15,f16]

FEATURE_NAMES = ['word_count','avg_word_len','sentence_count','avg_sent_len',
                 'filler_ratio','hedge_ratio','strong_verb_ratio','number_count',
                 'active_ratio','passive_ratio','question_marks','ellipsis',
                 'tech_density','specificity','contrast_ratio','outcome_ratio','confident_vocab']

X  = np.array([extract_features(a) for a in df['answer']])
le = LabelEncoder()
y  = le.fit_transform(df['label'])
print(f"\nFeature matrix: {X.shape}")
print(f"Classes: {le.classes_}")

# ── CELL 5: EDA Plots ─────────────────────────────────────────
feat_df = pd.DataFrame(X, columns=FEATURE_NAMES)
feat_df['label'] = df['label'].values

fig, axes = plt.subplots(3, 6, figsize=(24, 12))
axes = axes.flatten()
colors = {'HIGH': '#22c55e', 'MEDIUM': '#f59e0b', 'LOW': '#ef4444'}

for i, feat in enumerate(FEATURE_NAMES):
    ax = axes[i]
    for label, color in colors.items():
        subset = feat_df[feat_df['label'] == label][feat]
        ax.hist(subset, alpha=0.6, color=color, label=label, bins=20)
    ax.set_title(feat, fontsize=8)
    if i == 0: ax.legend(fontsize=7)

plt.suptitle('Feature Distributions by Confidence Label', y=1.01, fontsize=13)
plt.tight_layout()
plt.savefig('feature_distributions.png', dpi=100, bbox_inches='tight')
plt.show()
print("Saved: feature_distributions.png")

# ── CELL 6: Train / Test Split ────────────────────────────────
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)
scaler      = StandardScaler()
X_train_sc  = scaler.fit_transform(X_train)
X_test_sc   = scaler.transform(X_test)
print(f"Train: {len(X_train)} | Test: {len(X_test)}")

# ── CELL 7: Train 3 Models ────────────────────────────────────
models = {
    'Logistic Regression': LogisticRegression(C=1.0, max_iter=1000, random_state=42, class_weight='balanced'),
    'Random Forest':       RandomForestClassifier(n_estimators=200, max_depth=10, min_samples_leaf=2, random_state=42, class_weight='balanced'),
    'Neural Network (MLP)':MLPClassifier(hidden_layer_sizes=(64,32,16), activation='relu', max_iter=500, random_state=42, early_stopping=True),
}

results = {}
cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

print("\n" + "="*60)
for name, model in models.items():
    model.fit(X_train_sc, y_train)
    y_pred    = model.predict(X_test_sc)
    acc       = accuracy_score(y_test, y_pred)
    f1        = f1_score(y_test, y_pred, average='weighted')
    cv_scores = cross_val_score(model, X_train_sc, y_train, cv=cv, scoring='accuracy')
    results[name] = dict(model=model, acc=acc, f1=f1, cv=cv_scores.mean(), std=cv_scores.std(), pred=y_pred)
    print(f"\n{name}")
    print(f"  Accuracy: {acc:.4f}   F1: {f1:.4f}   CV: {cv_scores.mean():.4f}±{cv_scores.std():.4f}")
    print(classification_report(y_test, y_pred, target_names=le.classes_))

# ── CELL 8: Confusion Matrices ────────────────────────────────
fig, axes = plt.subplots(1, 3, figsize=(18, 5))
for ax, (name, r) in zip(axes, results.items()):
    cm = confusion_matrix(y_test, r['pred'])
    sns.heatmap(cm, annot=True, fmt='d', ax=ax,
                xticklabels=le.classes_, yticklabels=le.classes_, cmap='Blues')
    ax.set_title(f"{name}\nAccuracy: {r['acc']*100:.1f}%")
    ax.set_xlabel('Predicted'); ax.set_ylabel('Actual')
plt.tight_layout()
plt.savefig('confusion_matrices.png', dpi=100, bbox_inches='tight')
plt.show()
print("Saved: confusion_matrices.png")

# ── CELL 9: Comparison Bar Chart ─────────────────────────────
names = list(results.keys())
x     = np.arange(len(names))
w     = 0.25

fig, ax = plt.subplots(figsize=(12, 6))
b1 = ax.bar(x-w, [results[n]['acc'] for n in names], w, label='Test Accuracy', color='#3b82f6')
b2 = ax.bar(x,   [results[n]['f1']  for n in names], w, label='F1 Score',      color='#22c55e')
b3 = ax.bar(x+w, [results[n]['cv']  for n in names], w, label='CV Accuracy',   color='#f59e0b')
ax.set_xticks(x); ax.set_xticklabels(names, fontsize=11)
ax.set_ylim(0, 1.15); ax.set_title('Model Comparison', fontsize=13); ax.legend()
for b in [b1, b2, b3]: ax.bar_label(b, fmt='%.2f', padding=3, fontsize=9)
plt.tight_layout()
plt.savefig('model_comparison.png', dpi=100, bbox_inches='tight')
plt.show()
print("Saved: model_comparison.png")

# ── CELL 10: Feature Importance (Random Forest) ───────────────
rf = results['Random Forest']['model']
imp = pd.Series(rf.feature_importances_, index=FEATURE_NAMES).sort_values(ascending=True)
colors_imp = ['#ef4444' if v<0.04 else '#f59e0b' if v<0.07 else '#22c55e' for v in imp]
fig, ax = plt.subplots(figsize=(10, 7))
imp.plot(kind='barh', ax=ax, color=colors_imp)
ax.set_title('Random Forest — Feature Importance', fontsize=13)
ax.set_xlabel('Importance Score')
plt.tight_layout()
plt.savefig('feature_importance.png', dpi=100, bbox_inches='tight')
plt.show()
print("Saved: feature_importance.png")

# ── CELL 11: Pick Best Model ──────────────────────────────────
best_name  = max(results, key=lambda n: results[n]['f1'])
best_model = results[best_name]['model']
print(f"\nBEST MODEL: {best_name}")
print(f"  F1: {results[best_name]['f1']:.4f}  Accuracy: {results[best_name]['acc']:.4f}")

# ── CELL 12: Save Scaler Parameters ──────────────────────────
params = {
    'mean':          scaler.mean_.tolist(),
    'scale':         scaler.scale_.tolist(),
    'feature_names': FEATURE_NAMES,
    'classes':       le.classes_.tolist(),
    'best_model':    best_name
}
with open('scaler_params.json', 'w') as f:
    json.dump(params, f, indent=2)
print("Saved: scaler_params.json")

# ── CELL 13: Export to ONNX ───────────────────────────────────
from skl2onnx import convert_sklearn
from skl2onnx.common.data_types import FloatTensorType

n_feats      = X_train_sc.shape[1]
onnx_model   = convert_sklearn(best_model,
                                initial_types=[('float_input', FloatTensorType([None, n_feats]))],
                                target_opset=12)
with open('confidence_model.onnx', 'wb') as f:
    f.write(onnx_model.SerializeToString())

size_kb = len(onnx_model.SerializeToString()) / 1024
print(f"Saved: confidence_model.onnx ({size_kb:.1f} KB)")

# ── CELL 14: Verify ONNX ─────────────────────────────────────
import onnxruntime as rt

sess = rt.InferenceSession('confidence_model.onnx')
tests = [
    ("I built a distributed system using Redis that reduced API latency by 65% and saved $30k monthly.", "should be HIGH"),
    ("I worked on some backend features. It went pretty well I think.", "should be MEDIUM"),
    ("Um, I kind of know about that. I'm not totally sure how it works exactly.", "should be LOW"),
]
print("\nONNX VERIFICATION:")
for ans, expected in tests:
    feats  = np.array([extract_features(ans)], dtype=np.float32)
    scaled = ((feats - scaler.mean_) / scaler.scale_).astype(np.float32)
    pred   = sess.run([sess.get_outputs()[0].name], {sess.get_inputs()[0].name: scaled})[0]
    label  = le.classes_[pred[0]]
    print(f"  {expected}: GOT {label} | Answer: {ans[:55]}...")

print("\nAll good!")

# ── CELL 15: Download Files ───────────────────────────────────
from google.colab import files
files.download('confidence_model.onnx')
files.download('scaler_params.json')
files.download('feature_distributions.png')
files.download('confusion_matrices.png')
files.download('model_comparison.png')
files.download('feature_importance.png')

print("\n" + "="*55)
print("FILES TO COPY INTO YOUR PROJECT:")
print("  confidence_model.onnx  →  js/ml/")
print("  scaler_params.json     →  js/ml/")
print("  *.png images           →  for your project report")
print("="*55)
