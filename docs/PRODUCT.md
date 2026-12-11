# NutriBoo AI

register: product

## Product purpose
A nutrition tracker where you log a meal by typing (or saying) what you ate in plain English. The backend splits the text into foods and portions with an LLM parser (local heuristic parser as fallback), looks each food up in USDA FoodData Central, and returns calories, macros, and 16 vitamins and minerals. Around that sit diet-aware next-meal suggestions, a 30-day diet score and streak, water, steps, fasting and weight tracking, and an adaptive calorie target from Mifflin-St Jeor plus the logged weight trend.

## Users
- Primary: a health-conscious adult checking in two to four times a day, usually on a phone, often mid-meal or right after. Wants logging to take seconds and the numbers to be trustworthy.
- Secondary: recruiters and reviewers opening the portfolio link on a laptop for under two minutes. They use the public demo account and need every screen populated immediately.

## Brand and tone
Warm, calm and competent. Warm paper background, forest green for primary actions, terracotta and gold as supporting food tones, and a friendly mascot (a bear holding a salad bowl) used on entry screens only. Copy is plain and specific; numbers carry the authority, not adjectives.

## Anti-references
- Clinical white-and-teal health apps.
- Gamified neon fitness dashboards.
- Generic SaaS cream with a gradient hero and three identical feature cards.

## Strategic principles
1. Logging speed first: the meal text box is the most important control in the app.
2. Show the full label (micronutrients included) without overwhelming: summary first, detail below.
3. Never imply precision the data lacks: estimated foods are flagged as estimates.
4. Phone first: one-hand reachable navigation and 44px targets.
