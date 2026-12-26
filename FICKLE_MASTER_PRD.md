# Fickle: Master PRD

| | |
|---|---|
| Version | 1.2.1 |
| Date | 26 December 2026 |
| Replaces | Fickle Master Product Specification v0.2 (Word document) |
| Stage | Product behaviour defined. A working app with a complete design exists for testing (DEC-27). Its recipes are still drafts. |

**This is the single source of truth for Fickle.** If another document, chat or design disagrees with it, this file wins until it is updated.

**How to change it.** Edit the relevant section, add a line to the change log in section 17, and raise the version number. Requirement IDs (such as `KIT-03`) and screen IDs (such as `K5`) are permanent: retire an ID, never reuse it.

**Priorities.** *Must* means the pilot cannot start without it. *Should* means it is planned for the pilot and is the first thing cut if needed. Requirements are Must unless marked *Should*.

## Contents

1. Product definition
2. Users and principles
3. Scope
4. Navigation and screen list
5. Accounts, consent and onboarding
6. Food safety and eligibility
7. Home, Discover and recommendations
8. Kitchen and matching
9. Recipe page and feedback
10. Weekly plan and shopping list
11. Cookbook, profile and settings
12. Recipe content
13. Data and technology
14. Quality requirements
15. Delivery, pilot and acceptance
16. Decisions, open items and risks
17. Design reference and change log
18. Glossary

Appendix A. What was wrong in v0.2 and how it was fixed

---

## 1. Product definition

### 1.1 What Fickle is

Fickle is a mobile-first web app that answers one question: **"What should I cook?"** It combines what is in your kitchen, what you eat and avoid, the equipment you own and how many people you are feeding. It goes deep on Indian and regional Indian food and also covers international cooking.

### 1.2 The problem

Deciding what to cook means juggling ingredients, dietary rules, equipment, servings and variety in your head, every day. Recipe sites assume you have already decided. Fickle does the juggling and shows a short list that fits.

### 1.3 The core promise

Within a few taps, a person finds a dish they can make today, sees exactly what is missing, and either cooks it or plans it.

### 1.4 Time is information, not a rule

Prep, cook and total time are always shown. Fickle never asks for a maximum time, filters by time or ranks by time. The person judges whether a recipe fits their day.

### 1.5 What Fickle is not

It is not a social network, recipe marketplace, calorie tracker, medical tool, grocery shop or AI recipe generator.

---

## 2. Users and principles

### 2.1 Who it is for

The first users are 10 invited testers who cook at home and use a phone. Four situations guide design decisions. They are design aids, not research findings.

| Situation | What they need from Fickle |
|---|---|
| **Weeknight cook.** Has a half-full fridge and no plan. | Kitchen matching that is honest about what is missing |
| **Jain or strict vegetarian cook.** Tired of checking every recipe for onion, garlic or egg. | Their own rules applied everywhere, every time |
| **Family planner.** Cooks several dishes per meal for several people. | A weekly plan with multiple dishes and one shopping list |
| **Curious cook.** Bored of the same six dishes. | One new idea that still respects their limits |

### 2.2 Principles

When two goals conflict, the higher one wins.

1. **Safety first.** Allergies and confirmed exclusions beat everything else.
2. **Honest.** Say what is missing, estimated or unknown. Never claim a recipe is "safe" or "allergen-free".
3. **Practical.** Promote only recipes that fit the person's real kitchen.
4. **Personal, not prescriptive.** Suggest, explain, and let people override anything that is not a safety rule.
5. **Depth in Indian food.** Everyday home and regional cooking, not only restaurant dishes.
6. **Calm.** A small, excellent collection beats a large, uneven one.

---

## 3. Scope

### 3.1 In the MVP

The MVP is the complete version the 10 testers use.

| Area | Included | Not included |
|---|---|---|
| Accounts | 10 predefined tester accounts plus 2 admin accounts | Public sign-up, password reset, social login |
| Profile | Diet, Jain exclusions, allergies, never-eat foods, likes, cuisines, equipment, spice level, default servings, nutrition preference | Separate profiles for household members |
| Recipes | 66 curated recipes (40 is the launch minimum) with step-by-step cooking, timers, scaling, substitutions, hand-picked videos, private notes and dishes that go well together | User-submitted or AI-generated recipes |
| Discovery | Home suggestions, reminders to soak or rest ahead, search, filters, Surprise me | Opaque machine learning |
| Kitchen | Manual ingredient list, staples, one-time ingredient search, three match groups, amounts that go down after cooking | Barcode scanning, expiry alerts |
| Plan | Manual weekly plan, several dishes per meal, cooking a whole meal together, repeating last week, shopping list that carries over | Automatic full-week generation |
| Cookbook | Saved recipes and cooking history | Personal recipes, collections |
| Learning | Ratings, hides and simple points-based ranking | Hidden or unexplained scoring |
| Nutrition | Estimated values per serving | Medical advice, daily tracking |
| Language | English, with common Indian ingredient names searchable | Other interface languages |

### 3.2 Later

| Release | Adds |
|---|---|
| **V1.1** | Public sign-up and password reset, personal recipes with photos, collections, recipe sharing |
| **V1.2** | Expiry dates, automatic plan suggestions, smarter substitutions, fasting and festival modes (for example Navratri or Paryushan), household member profiles |
| **V2+** | Leftovers and budget tools, voice search, Hindi and other languages, AI assistance, tailored desktop layouts |

### 3.3 Extra changes made by aj in the aj-uiux branch

These eight changes were made by aj in the `aj-uiux` branch on 25 December 2026 (DEC-29). They were not in the earlier plan. Each can be removed without affecting the others.

| # | Change | Why | Rules |
|---|---|---|---|
| 1 | Whole spices and dried herbs are in the staples checklist | "Make it now" was almost always empty, because spices such as cloves counted as missing and nothing asked about them | KIT-05 |
| 2 | The shopping list carries over what was not bought | Items people had typed in disappeared every Monday | SHP-13 |
| 3 | Cooking takes what was used out of the kitchen | Amounts never went down, so the shopping list left off food people needed | KIT-16, FBK-02 |
| 4 | A whole meal can be cooked together, and timers ring on every cooking page | Opening the sabzi silenced the timer for the dal | PLN-12, RCP-10 |
| 5 | Home says when to soak or rest something for a planned dish | 16 recipes need 3 hours or more of waiting | HOM-11 |
| 6 | People can say how spicy they like food, filter by it, and "Too spicy" has an effect | Recipes had a spice level that nothing used | PRO-12, DIS-03, REC-09 |
| 7 | Private notes on recipes | People can keep "used less salt" where they will see it next time | RCP-12 |
| 8 | Recipes link to dishes that go well with them, and the whole meal can be planned at once | Serving ideas were only words | RCP-13 |

---

## 4. Navigation and screen list

### 4.1 Navigation

Bottom navigation has five tabs: **Home, Discover, Kitchen, Plan, Cookbook**. Profile opens from the avatar at the top of each tab's main screen.

- **NAV-01** Tapping the active tab returns to its first screen and scrolls to the top.
- **NAV-02** Each tab remembers its position when the person switches away, also when a slow connection makes the page arrive late.
- **NAV-03** The browser and phone Back action closes an open sheet first, then goes to the previous screen.
- **NAV-04** Bottom navigation is hidden during sign-in and onboarding.
- **NAV-05** Every recipe has its own web address, which works only after sign-in and applies that person's safety rules.
- **NAV-06** Back returns to the same place on the page. Saving or choosing something returns to the page it was opened from, and the finished form is not left behind Back. When a page was opened from a link, its Back button opens the page above it and never leaves Fickle.

### 4.2 Screen list

The app has 49 views: 34 screens, 11 sheets or dialogs, and 4 shared states. Every one is built and designed in code (DEC-27, section 17.1). The owner may still replace any of it with a Figma design.

| Group | ID | Name | Type |
|---|---|---|---|
| Access | A1 | Sign in | Screen |
| | A2 | Pilot notice and consent | Screen |
| Onboarding | O1 | Dietary pattern | Screen |
| | O2 | Jain exclusions (Jain only) | Screen |
| | O3 | Allergies | Screen |
| | O4 | Foods you never eat | Screen |
| | O5 | Likes and dislikes | Screen |
| | O6 | Kitchen and cooking style | Screen |
| | O7 | Nutrition preference | Screen |
| | O8 | Review your profile | Screen |
| Home | H1 | Home | Screen |
| | H2 | Recipe options and "Not now" | Sheet |
| Discover | D1 | Discover | Screen |
| | D2 | Search in progress | Screen |
| | D3 | Results | Screen |
| | D4 | Filters | Sheet |
| | D5 | Surprise me | Screen |
| Kitchen | K1 | My kitchen | Screen |
| | K2 | Staples checklist | Screen |
| | K3 | Add ingredient | Sheet |
| | K4 | Edit ingredient | Sheet |
| | K5 | What you can make | Screen |
| | K6 | One-time ingredient search | Screen |
| Recipe | R1 | Recipe page | Screen |
| | R2 | Recipe unavailable for you | Screen |
| | R3 | Substitutions | Sheet |
| | R4 | Rate this recipe | Sheet |
| | R5 | Add to plan | Sheet |
| | R6 | What did you use? | Sheet |
| | R7 | Cook step by step | Screen |
| Plan | P1 | Weekly plan | Screen |
| | P2 | Choose a recipe | Screen |
| | P3 | Planned dish options | Sheet |
| | P4 | Shopping list | Screen |
| | P5 | Add or edit shopping item | Sheet |
| | P6 | Cook a meal together | Screen |
| Cookbook | C1 | Saved recipes | Screen |
| | C2 | Recipes you've cooked | Screen |
| Profile | M1 | Profile | Screen |
| | M2 | Edit a profile section | Screen |
| | M3 | Hidden recipes | Screen |
| | M4 | Settings | Screen |
| | M5 | Confirm an important action | Dialog |
| | M6 | Send feedback | Screen |
| | M7 | Privacy and about | Screen |
| Shared | X1 | Loading | State |
| | X2 | No connection | State |
| | X3 | Something went wrong | State |
| | X4 | Page not found | State |

---

## 5. Accounts, consent and onboarding

### 5.1 Accounts

- **ACC-01** Exactly 10 tester accounts and 1 admin account, `aj`, are created in advance. Admins use the same app as testers, also see draft recipes (`TEC-04`), and are left out of the pilot results. There is no sign-up.
- **ACC-02** Each tester receives a unique username and a random password privately.
- **ACC-03** Passwords never appear in the app's code, repository, web page or logs.
- **ACC-04** A person stays signed in for 30 days on that device or until they sign out.
- **ACC-05** A wrong username or password shows one neutral message: "That username or password doesn’t match."
- **ACC-06** Repeated failed attempts are slowed down. Each attempt is counted before the password is checked, so many attempts at the same moment cannot get around it. Signing in again on a device ends its earlier session.
- **ACC-07** "Trouble signing in?" shows how to contact the pilot owner. The name shown there, in the pilot notice and in M7 is one setting, `PILOT_CONTACT`.
- **ACC-08** One tester can never see another tester's data.

### 5.2 Pilot notice

- **CON-01** Before onboarding, A2 explains in plain language what is stored, why, who can see it, how long it is kept and how to have it deleted.
- **CON-02** It states that diet and allergy answers can be sensitive and may reveal health information or religious practice.
- **CON-03** The person must actively agree. Declining signs them out and stores no profile.
- **CON-04** The date and notice version agreed to are recorded.

### 5.3 Onboarding steps

| Step | Question | Required? | If skipped |
|---|---|---|---|
| O1 | Dietary pattern | Yes | Cannot skip |
| O2 | Jain exclusions, only if Jain was chosen | Yes | Cannot skip |
| O3 | Allergies | Yes: pick at least one or tap "No allergies" | Cannot skip |
| O4 | Foods you never eat | No | None recorded |
| O5 | Favourite and disliked ingredients; cuisines | No | No effect on ranking |
| O6 | Equipment, difficulty, spice level, everyday or adventurous, default servings | No | See `PRO-06`; servings default to 2 |
| O7 | Nutrition preference | No | None |
| O8 | Review and finish | Yes | Cannot skip |

- **ONB-01** Progress is saved after each step, so a person who leaves resumes where they stopped.
- **ONB-02** Back keeps all answers. Changing the diet in O1 shows or removes O2 as needed.
- **ONB-03** Safety questions (O1 to O4) look and read differently from taste questions (O5 to O7).
- **ONB-04** O8 lists the safety answers first, each with an Edit link.
- **ONB-05** Home and all other tabs stay unavailable until O8 is confirmed.

### 5.4 Dietary patterns

| Pattern | Always excluded |
|---|---|
| Vegetarian | Meat, poultry, fish, seafood, egg, gelatine and other animal-derived setting agents |
| Eggetarian | As Vegetarian, but egg is allowed |
| Vegan | As Vegetarian, plus dairy (including ghee, paneer and curd), honey and all other animal products |
| Pescatarian | Meat and poultry. Fish, seafood, egg and dairy are allowed |
| Non-vegetarian | Nothing by default |
| Jain | The exclusions the person confirms in O2 |
| Custom | The food groups the person selects: meat, poultry, fish, seafood, egg, dairy, honey, gelatine, alcohol |

"Vegetarian" follows common Indian usage and excludes egg. The interface says so.

### 5.5 Jain exclusions

Practice varies by person, family and tradition. Fickle suggests and the person decides.

- **JAN-01** *Ticked for review:* meat and poultry, fish and seafood, egg, gelatine, onion, garlic, potato, carrot, beetroot, radish, and other root vegetables (sweet potato, yam, taro, turnip, cassava).
- **JAN-02** *Shown unticked under "Some people also avoid":* honey, mushroom, brinjal, fresh ginger, fresh turmeric, dairy, alcohol.
- **JAN-03** Every item can be ticked or unticked, and any other ingredient can be added.
- **JAN-04** Nothing becomes a rule until the person taps "Confirm my exclusions". Confirmed items are then hard exclusions.
- **JAN-05** Fickle never adds an exclusion later without asking.

### 5.6 Profile rules

- **PRO-01** Allergy choices are milk, egg, fish, crustaceans, molluscs, peanut, tree nuts, wheat/gluten, soy, sesame, mustard and sulphites, plus a search for any other ingredient in Fickle's ingredient list.
- **PRO-02** If someone searches for an allergy Fickle does not recognise, it says: "We can't check recipes for this yet." It must not save the text as though the person were protected.
- **PRO-10** Everyday words lead to the matching allergy choice: "nuts" selects peanuts and tree nuts, "shellfish" selects crustaceans and molluscs, "gluten" selects wheat/gluten. If a word could mean several ingredients, such as "chilli", list them and ask the person to choose.
- **PRO-03** O3 asks people to include the allergies of anyone they usually cook for. A profile holds one combined set.
- **PRO-04** A disliked ingredient is set to **Show less** (lower ranking) or **Never show** (hard exclusion). Show less is the default.
- **PRO-05** Each cuisine is Like, Explore, Show less, Hide or not set. Hide removes it from Home, Kitchen results, Surprise me and plan suggestions; it remains findable in Discover.
- **PRO-06** If equipment is skipped, Fickle assumes a stove and basic pans. Recipes needing anything else remain visible with a "Needs…" note.
- **PRO-07** Equipment choices: stove, pressure cooker, mixer-grinder or blender, oven or OTG, microwave, air fryer, steamer or idli stand, tawa, kadhai, rice cooker, grill.
- **PRO-08** Everything can be edited later. Changes to safety answers take effect everywhere immediately.
- **PRO-09** The same food cannot be both a favourite and an exclusion. The exclusion wins and the app says so.
- **PRO-11** The same food cannot be both a favourite and "Show less". The latest choice wins.
- **PRO-12** O6 asks "How spicy do you like it?": not spicy, mild, medium or hot. It is optional, can be changed later, and only changes the order of suggestions (7.3). Nothing is hidden because of it.

---

## 6. Food safety and eligibility

This section overrides every other section.

### 6.1 Order of checks

| Order | Check | Result |
|---|---|---|
| 1 | Any ingredient, **including optional ones and garnishes**, contains or may contain a recorded allergen, or its status is unknown | Blocked |
| 2 | Any ingredient breaks the diet, a confirmed Jain exclusion or a never-eat food | Blocked |
| 3 | A required appliance is not owned and the recipe has no verified alternative method | Not in Home, Kitchen results, Surprise me or plan suggestions. Shown in Discover and the plan's search with "Needs an oven" |
| 4 | The person chose "Never recommend" | Not in Home, Kitchen results, Surprise me or plan suggestions. Findable in Discover, labelled "Hidden by you" |
| 5 | The recipe passes | Can be ranked |

- **SAF-01** Checks run on the server, using one shared rule for every screen. No screen has its own version.
- **SAF-02** Blocked recipes never appear in Home, Discover, Kitchen, Surprise me or plan suggestions.
- **SAF-03** Opening a blocked recipe from a link, saved recipe or plan shows R2: its name, the reason, and options to review the profile or go back. Ingredients, method and videos are not shown, and there is no "view anyway".
- **SAF-04** If a profile change blocks a saved or planned recipe, the item stays visible but marked unavailable. Its ingredients leave the shopping list, and the person is told how many items were affected.
- **SAF-05** A substitution never makes a blocked recipe eligible. A substitute that conflicts with the profile is never shown.
- **SAF-06** If the profile cannot be loaded, show an error. Never show unfiltered recipes.
- **SAF-07** Search says when results were withheld, for example: "3 recipes hidden because of your profile." It does not name them.
- **SAF-11** An allergy or never-eat choice for one ingredient also covers ready-made products that contain or often include it. Garlic covers curry paste and stock; onion also covers spring onion, shallot and leek.
- **SAF-12** An allergy to one kind of fish or shellfish also blocks products that do not name the kind, such as fish sauce and oyster sauce.

### 6.2 Wording

- **SAF-08** Never use "safe", "allergen-free" or "guaranteed".
- **SAF-09** For people with a recorded allergy, every recipe page shows: "Based on this recipe’s listed ingredients. Always check product labels and your kitchen for cross-contact."
- **SAF-10** Reasons are specific: "Contains peanuts. You listed peanuts as an allergy."

### 6.3 Ingredients that commonly catch people out

Reviewers must check these explicitly:

- **Hing (asafoetida):** compounded hing often contains wheat flour. Mark as "may contain wheat/gluten" unless the recipe specifies a verified wheat-free type.
- **Ghee, khoya, paneer, curd and many sweets:** milk.
- **Soy sauce:** soy, and usually wheat.
- **Sooji, maida, atta, dalia, seviyan:** wheat/gluten.
- **Worcestershire sauce, curry pastes, some kimchi:** fish or crustaceans.
- **Spice blends, stock cubes and chutneys:** check for onion, garlic, mustard, sesame, nuts and wheat.

---

## 7. Home, Discover and recommendations

### 7.1 Home

- **HOM-01** Home shows, in order: greeting with the tester's first name, and avatar; search field; lead recommendation; two shortcuts ("What's in your kitchen?" and "Plan this week"); then collections.
- **HOM-02** The lead is the highest-ranked recipe suited to the time of day: breakfast before 11:00, lunch from 11:00 to 15:59, dinner from 16:00. A bread, rice dish or side is chosen for lunch or dinner, and a dessert or snack for breakfast, only when nothing more filling fits. If nothing suits the time of day, use the highest-ranked recipe overall.
- **HOM-03** Collections:

| Collection | Contents |
|---|---|
| From your kitchen | "Make it now" recipes, then "Almost there" |
| Easy everyday | Recipes marked Easy |
| Explore Indian flavours | Indian regional recipes, favouring regions not yet cooked |
| Try something new | Cuisines marked Explore, or cuisines not yet cooked |

- **HOM-04** Each collection shows up to 6 recipes. A recipe appears only once on Home. A collection with fewer than 2 recipes is hidden.
- **HOM-10** Each collection shows at most 1 snack or dessert, so that Home stays about meals.
- **HOM-05** If fewer than 5 recipes are eligible, replace the collections with one list called "Recipes that fit you" and suggest reviewing optional preferences. Never suggest removing an allergy.
- **HOM-06** The order is stable for the day. It updates at once after a profile change, hide or "Not now".
- **HOM-07** A recipe card shows a photo or drawing (CNT-09), name, total time, cuisine, up to 2 dietary tags, Save and one short reason.
- **HOM-08** H2, opened from a card's menu, offers Save, Add to plan, **Not now** and **Never recommend**. Both hiding actions can be undone for 5 seconds.
- **HOM-09** "Not now" hides a recipe from Home for 7 days, with an optional reason: too long, too difficult, missing ingredients, not in the mood, other. "Too long" is recorded for learning only and never affects ranking.
- **HOM-11** When a dish planned for today or tomorrow needs 3 hours or more of soaking or resting, Home shows "Get ready ahead" with what to do and roughly when: "Tonight, before bed: soak the rajma". It is worked out from the recipe's waiting, prep and cooking time and the usual hour of that meal. If it may already be too late, it says so. "I've started this" removes it and can be undone. Choosing another dish or day brings it back. It is a note inside the app, not a phone notification, and it never affects ranking (1.4).

### 7.2 Discover

- **DIS-01** Search covers recipe name, ingredient, cuisine and region, including other names (brinjal, eggplant, baingan) and small spelling mistakes.
- **DIS-10** Whole-word matches come before partial words, and partial words before spelling mistakes, so "egg" does not bring up eggplant.
- **DIS-11** Words after "no" or "without", or before "free", leave those foods out: "no onion garlic", "gluten free". If the food is not recognised, show no results and never ignore the word. Text Fickle cannot read finds nothing; it never shows everything.
- **DIS-12** Recipes whose name contains every word searched for come first, then the rest in the usual order. The full name of an ingredient finds recipes with that ingredient: "paneer" does not find tofu, although tofu is also called soya paneer.
- **DIS-02** D1 shows Surprise me, browse by meal, Indian regions and international cuisines.
- **DIS-03** Filters: diet, meal, cuisine and region, difficulty, spice level, equipment, nutrition tag. There is no time filter or time sort.
- **DIS-04** Within a filter group, choices widen the results (Punjabi *or* Gujarati). Across groups they narrow them (Punjabi *and* Easy).
- **DIS-05** Filters can only narrow results. Choosing "Non-vegetarian" never overrides a vegetarian profile.
- **DIS-06** The Filters sheet shows a live result count. Active filters show as removable chips with "Clear all".
- **DIS-07** Default order is the recommendation order. The only other sort is A to Z.
- **DIS-08** With no results, name the likely cause (the search, a filter or the profile) and offer one matching action.
- **DIS-09** Surprise me picks randomly from the better-scoring half of eligible recipes, leaving out anything cooked or dismissed in the last 7 days. It shows a reason, and "Try another" does not repeat until all have been shown. Starting again never repeats the recipe just shown.

### 7.3 Ranking

Only eligible recipes are scored. The score is never shown.

| Signal | Points |
|---|---|
| Kitchen match | Up to +35: the share of essential, non-basic ingredients at home |
| Cuisine: Like / Explore / Show less | +15 / +8 / −20 |
| Favourite ingredient | +5 each, up to +15 |
| "Show less" ingredient | −10 each, down to −30 |
| Chosen difficulty matches | +5 |
| Everyday or adventurous style matches | +5 |
| Nutrition preference matches | +8 |
| Spice level matches the one chosen in O6 (desserts excepted) | +5 |
| Hotter than the level chosen in O6 | −10 for each step hotter |
| As hot as, or hotter than, another dish rated "Too spicy" | −10 |
| This recipe was Loved / Liked / Okay / Not liked | +20 / +10 / 0 / −25 |
| Similar recipes (same cuisine or main ingredient) | Loved +3, Liked +1, saved or planned +1, Not liked −2 each; total limited to ±12 |

- **REC-01** These are starting values, held in one settings file and tuned after the pilot.
- **REC-02** Ties go to the recipe with fewest missing ingredients, then the one shown least recently.
- **REC-03** Opening a recipe is recorded but earns no points, because people also open recipes they reject.
- **REC-04** Cooked recipes leave Home for 7 days. If this leaves fewer than 5 recipes, bring back cooked recipes first, then dismissed ones, oldest first. "Never recommend" recipes do not return.
- **REC-05** When available, Home includes at least one recipe from a liked cuisine and one from a cuisine the person has not cooked. If neither the lead nor a collection has one, the best such recipe becomes the lead.
- **REC-06** The reason shown comes from the largest positive signal, for example "Uses 5 ingredients you have" or "Because you like Gujarati food". If nothing is positive, show "Fits your profile".
- **REC-08** For Indian food, each region counts as its own cuisine. A choice made for a region beats the choice made for Indian food overall. A cuisine set to Hide leaves all suggestions but can still be found in Discover.
- **REC-07** In plan suggestions, a main ingredient already used on 2 evenings that week loses 15 points. Two dishes in one dinner count once.
- **REC-09** "Too spicy" counts once, however many dishes were rated so, and only while it is the reason on that dish's latest rating. "Reset learning" clears it.

---

## 8. Kitchen and matching

### 8.1 Kitchen list

- **KIT-01** An item has an ingredient from Fickle's list, optional quantity and unit, and a category.
- **KIT-02** People can add several ingredients in one visit. Adding one already listed opens it for editing.
- **KIT-03** Unrecognised ingredients can be kept as a note, clearly marked "Not used for matching".
- **KIT-04** An item can be edited, removed (with undo) or marked as finished.

### 8.2 Basics and staples

| Type | Examples | Treatment |
|---|---|---|
| **Basics** | Water, salt, sugar, cooking oil, turmeric, chilli powder, cumin seeds and powder, mustard seeds, coriander powder, garam masala | Assumed present. Never count as missing. Allergy and diet checks still apply |
| **Staples** | Rice, atta, common dals, onions, ghee, milk, and whole spices and dried herbs such as cloves, bay leaf, ajwain and oregano | Count as present only once ticked in K2, then stay until changed |

- **KIT-05** K2 opens on the first Kitchen visit and can be reopened at any time. Foods blocked by the profile are not listed. The list has two groups: "Everyday food" and "Spices and dried herbs". People who used K2 before spices were added see one note in K1 with a link to tick them.
- **KIT-06** Match results state "Assumes basics like salt, oil and common spices".

### 8.3 Match groups

| Group | Missing essential ingredients |
|---|---|
| **Make it now** | 0 |
| **Almost there** | 1 or 2 |
| **Needs shopping** | 3 or more, with at least one essential at home |

- **KIT-07** Only essential ingredients count. Basics, optional ingredients and garnishes do not.
- **KIT-08** An essential ingredient counts as present if a recorded substitute is at home. The card says so: "Use curd instead of buttermilk". A basic, such as cooking oil, counts as a substitute at home, but not as an ingredient the person has.
- **KIT-14** A specific variety counts as the general ingredient, but not the reverse: basmati covers "rice", while plain rice does not cover "basmati".
- **KIT-15** Amounts must be above 0. An item with nothing left does not count as at home; an item with no amount does.
- **KIT-16** After cooking, R6 offers to take what the recipe used, for the servings cooked, out of the kitchen. Each amount shows what will be left and what there was. Only amounts that can be compared are worked out, as in `SHP-03`; Fickle never guesses. Optional ingredients, and foods with another variety at home, start unticked. An item that runs out is marked as finished. Nothing changes until the person taps "Update my kitchen", and that can be undone. An amount that has changed since the sheet opened is left alone, so nothing is taken off twice.
- **KIT-09** Matching checks whether an ingredient is present, not how much. If both amounts are known and the kitchen has less, show "You may need more tomatoes".
- **KIT-10** Every result names its missing ingredients and can add them to the shopping list.
- **KIT-11** Within a group, order by fewest missing, then recommendation score.
- **KIT-12** K6 matches a temporary list without changing the saved kitchen. It can include saved staples and offers "Add these to my kitchen".
- **KIT-13** If there are no matches, suggest the ingredients that would unlock the most recipes.

---

## 9. Recipe page and feedback

### 9.1 Content

| Section | Contents |
|---|---|
| Header | Photo, name, cuisine and region, short description, Save |
| At a glance | Prep, cook and total time; difficulty; spice level; dietary tags |
| Servings | Minus and plus control |
| Ingredients | Quantity, at home or missing, optional label, substitution link |
| Equipment | What is required, and any verified alternative method |
| Method | Numbered steps, then tips, storage, variations and what to serve with it |
| Videos | 0 to 3 hand-picked YouTube videos |
| Nutrition | Estimated calories, protein, carbohydrate, fat and fibre per serving |
| Actions | Add to plan, I cooked this, rate |

- **RCP-01** Every published recipe has a complete written method. A video supports it and never replaces it.
- **RCP-02** Add to plan and I cooked this are always easy to reach while scrolling.
- **RCP-09** R7 shows one step at a time in large text, with the ingredients for the chosen servings one tap away. It asks the phone to keep the screen on, says so only when the phone agrees, keeps working if the connection drops, and remembers the step for 4 hours. A recipe the profile blocks shows R2 instead.
- **RCP-10** R7 offers a timer for each cooking time in a step, from 1 minute to 3 hours. "8 to 10 minutes" sets 8, so the food can be checked early. How often to stir, and limits such as "within 2 hours", get no timer. Timers start only with a tap, keep going across steps, dishes and other cooking pages and after a reload, name their dish when it is not the one on screen, and end with a sound, a vibration where the phone allows it, and words that stay until stopped. They need the page to stay open, and the app says so.
- **RCP-11** Finish in R7 asks "Did you cook it?". Yes records it once and opens the rating. No simply ends the steps. Servings chosen on the recipe page are kept while the app stays open.
- **RCP-03** Missing ingredients can be added to the shopping list, one at a time or together.
- **RCP-12** A person can write one note on each recipe, up to 1,000 characters. It shows on R1 and in R7, can be changed or deleted, and deleting can be undone. Only that person sees it in Fickle, and Fickle does not read it for matching, safety or ranking. "Reset learning" keeps it.
- **RCP-13** R1 shows "Goes well with": up to 6 recipes chosen by the recipe's author. A link works in both directions. Recipes the profile blocks, that the person has hidden, or that a tester cannot open, never appear. R5 offers the same dishes, so a whole meal can be added to the plan at once. Either all of them are added or none, and Undo removes them together.

### 9.2 Servings

- **RCP-04** Servings run from 1 to 12, starting from the person's default.
- **RCP-05** Quantities scale from the recipe's base servings and round sensibly: spoons to the nearest ¼; cups to the nearest ¼ when that is within 5%, otherwise with tablespoons added, such as "¼ cup + 2 tbsp"; weights and volumes over 50 to the nearest 5; countable items to the nearest ½, with eggs rounded up. "To taste" does not scale.
- **RCP-06** Steps refer to ingredients without repeating quantities, so scaled amounts never disagree with the text.
- **RCP-07** At twice the base servings or more, show "Larger batches may need a bigger pan and more time". Times do not change automatically.
- **RCP-08** Nutrition is per serving, so it does not change with servings.

### 9.3 Videos

- **VID-01** Videos are chosen by a person, who may use views, likes and comments as clues. The app does not call YouTube's search service or display those counts.
- **VID-02** Each video is checked for ingredients that differ from the written recipe. If a difference conflicts with the person's profile, that video is hidden. Other differences are labelled, for example "Video also uses garlic".
- **VID-03** Each entry shows title, channel and language, is labelled "External video", and opens YouTube.
- **VID-04** If there are no videos, the section does not appear. Links are rechecked before the pilot and monthly after that.

### 9.4 Feedback

| Action | Effect |
|---|---|
| Save | Added to Cookbook; small lift for similar recipes |
| I cooked this | Recorded; leaves Home for 7 days; opens the rating |
| Loved it / Liked it / Okay / Didn't like it | Changes ranking as in 7.3 |
| Reason (optional) | Too spicy, too bland, too long, too difficult, unclear steps, other. Reviewed by the team. "Too spicy" also lowers other dishes that are as hot or hotter (REC-09); the rest do not change ranking in the MVP |
| Never recommend | Separate from the rating. Hides the recipe until undone in M3 |

- **FBK-01** A person can change or remove their rating. Only the latest counts.
- **FBK-02** *Should.* After the rating is saved or skipped, or after "Mark as cooked" in the plan, R6 asks "What did you use?". It offers the amounts used (`KIT-16`) and lists the recipe's other ingredients at home, which can be ticked as finished.
- **FBK-03** Saved recipes stay saved even if hidden.

---

## 10. Weekly plan and shopping list

### 10.1 Plan

- **PLN-01** Shows one week, Monday to Sunday, opening on today. People can view 4 weeks back and plan 4 weeks ahead.
- **PLN-02** Breakfast, lunch and dinner are on by default. Snacks and dessert can be switched on in Settings.
- **PLN-03** Each meal holds **up to 4 dishes**, because dal, rice and sabzi are one meal.
- **PLN-04** Each dish has its own servings, starting from the person's default.
- **PLN-05** Dishes can be added, moved, replaced, removed or marked cooked. Removal can be undone. Undo puts the dish back in its place, even if it no longer fits the profile; it then shows as unavailable.
- **PLN-06** Changing one dish never changes another.
- **PLN-07** P2 shows suggestions suited to that meal, plus Saved and Search. All obey section 6. Suggestions leave out dishes already planned that day; Search still finds them.
- **PLN-08** Moving works through "Move to…" with a day and meal. Dragging is not required.
- **PLN-09** Past weeks are read-only, except that dishes can be marked cooked.
- **PLN-10** An empty week offers "Repeat last week". It copies each dish to the same day and meal with its servings, and only adds. It skips days that have passed, full meals and recipes the profile blocks, and says how many were left out. Undo removes exactly what was added, except dishes already cooked. This is copying, not automatic planning (DEC-05).
- **PLN-11** P2 opens only for a real date in the weeks that can be planned. Any other address leads to the plan.
- **PLN-12** A meal from today onward with 2 or more dishes left to cook offers "Cook together", which opens P6. P6 works like R7 with a button for each dish. Every dish keeps its own step, servings and finish, and all timers stay in view. Finishing one dish marks it cooked in the plan and moves on to the next. Blocked and cooked dishes are left out.

### 10.2 Shopping list

- **SHP-01** Each week has one list, built from that week's dishes from today onward that have not been cooked.
- **SHP-02** Quantities are scaled, then combined for the same ingredient. Totals show which recipes need them.
- **SHP-03** Known kitchen amounts are subtracted only when units are compatible. Weight and volume are converted only if that ingredient has a verified conversion.
- **SHP-04** Items go into one of three places:

| Situation | Place |
|---|---|
| Needed and the amount is clear | Main list, by category |
| At home with unknown amount, or units cannot be combined | "Please check", with the amounts needed |
| Basics | "Make sure you have", collapsed |
| The kitchen already has enough | Left off the list, and named as already covered |

- **SHP-05** Optional ingredients are included and labelled "Optional".
- **SHP-06** People can add, edit and remove their own items, including non-food items.
- **SHP-07** Ticks survive plan changes. If the amount needed rises after ticking, the item is unticked and labelled "Amount changed".
- **SHP-08** "Copy list" produces plain text that can be pasted into WhatsApp or notes.
- **SHP-09** *Should.* "Add ticked items to my kitchen" moves purchases into Kitchen after confirmation.
- **SHP-11** Amounts to buy always round up. If the kitchen amount was unknown, it stays unknown after buying.
- **SHP-12** If every dish that needs an ingredient can use a recorded substitute already at home, the ingredient goes under "Please check" with a note: "You have curd, which also works".
- **SHP-10** Ingredients added from recipes that are not planned join the current week's list and show the recipe's name. They leave the list once that recipe is marked cooked. Removing one can be undone.
- **SHP-13** What was not ticked by the end of a week moves to the current week's list: people's own items, and ingredients added from recipes that are not planned. Ticked items stay behind, because they were bought. Dishes that were planned do not move, because their day has passed. Nothing appears twice.

---

## 11. Cookbook, profile and settings

- **CKB-01** Cookbook lists saved recipes, newest first, with search and A to Z sorting.
- **CKB-02** Unsaving can be undone. Unavailable recipes stay listed, as in `SAF-04`.
- **CKB-03** C2 lists each cooked recipe once, latest first, with the date and rating. Recipes the profile blocks show as unavailable. "Reset learning" clears the list.
- **SET-01** M1 summarises the profile, with safety answers first. Each section opens M2, which reuses the matching onboarding screen.
- **SET-02** Editing a safety answer asks for confirmation and says how many saved or planned recipes are affected.
- **SET-03** M3 lists "Never recommend" recipes, each with "Show again".
- **SET-04** M4 contains meals shown in Plan, default servings, reset learning, send feedback, privacy and about, and sign out.
- **SET-05** "Reset learning" clears ratings, dismissals, hidden recipes and cooking history. It keeps the profile, kitchen, saved recipes, notes on recipes and plan. It needs confirmation in M5.
- **SET-06** M6 collects a type (problem, idea, recipe issue, other), a message and an optional 1 to 5 score for "How well do the suggestions suit you?", which feeds the relevance target in 15.4. The current screen and app version are attached, and the form says so.
- **SET-07** M7 repeats the pilot notice and explains how to request a copy of personal data or its deletion.

---

## 12. Recipe content

Recipe content is the largest non-design task and can start now.

### 12.1 Launch collection

The launch minimum is 40 recipes: **26 Indian and 14 international** (65:35). The collection now has 66: 47 Indian and 19 international (71:29). The first 14 extra were added so that people with several restrictions together, such as Jain without milk or vegan without wheat, still have enough to choose from. The next 12 are desserts and snacks, because those two meals can be switched on in Settings (`PLN-02`) and had almost nothing to offer.

The figures below are minimums unless stated. One recipe can count in several rows.

| Coverage | Recipes |
|---|---|
| Vegetarian, no egg | 28 |
| Suitable for all ticked Jain suggestions in `JAN-01` | 12, including 3 breakfasts and 8 lunch or dinner dishes |
| Vegan | 12 |
| Containing egg, without meat or fish | 4 |
| Containing meat, fish or seafood | 8 (including at least 3 fish or seafood) |
| Breakfast | 8 |
| Dessert | 6 |
| Snack | 10 |
| Suitable for lunch or dinner | 28 |
| No wheat/gluten | 15 |
| No milk | 15 |
| No peanuts or tree nuts | 30 |
| Stove only, no special appliance | 25 |
| Easy | 20 |
| Different Indian regions | 6 |

**CNT-01** Before the pilot, every tester's actual profile must have at least 12 eligible recipes. If not, add recipes. Never loosen a safety rule. An automatic check covers 9 strict profiles: each must have at least 12 recipes, including 3 breakfasts and 6 dinners.

### 12.2 Required fields

| Group | Fields |
|---|---|
| Identity | ID, name, other names, short description, cuisine, Indian region, photo and photo description |
| Suitability | Meals, dish type (main, side, bread or rice, breakfast, snack, dessert), everyday or adventurous, main ingredient |
| Cooking | Base servings, prep, cook, waiting and total time, what to start ahead (needed when the wait is 3 hours or more, and only then), difficulty, spice level, equipment, alternative method |
| Ingredients | Ingredient, quantity, unit, preparation, role (essential, optional, garnish), approved substitutes |
| Method | Ordered steps, tips, storage, variations, serving ideas, recipes it goes well with |
| Nutrition | Five values per serving, source, tags |
| Videos | Link, title, channel, language, ingredient differences, last checked date |
| Record | Author, test-cook date, reviewer, review date, source and rights, status |

Diet tags and allergens are **calculated from ingredients**, never typed in by hand.

### 12.3 Definitions

| Term | Meaning |
|---|---|
| Easy | Up to 8 steps, no special technique |
| Medium | Several things at once, or one technique needing care |
| Advanced | Special technique or long, precise preparation |
| High protein | At least 20 g per serving |
| High fibre | At least 8 g per serving |
| Lower calorie | Up to 400 kcal per serving |
| Lower carbohydrate | Up to 30 g per serving |
| Balanced | At least 15 g protein and 6 g fibre, up to 600 kcal |

Nutrition tags are Fickle's own sorting labels, not health or regulatory claims.

### 12.4 Publishing checklist

A recipe is published only when:

- **CNT-02** it has been cooked once from the written instructions;
- **CNT-03** every ingredient has a confirmed status for every allergen in `PRO-01`, with none unknown;
- **CNT-04** a second person has checked allergens, diet flags and substitutions;
- **CNT-05** text is original, or permission is recorded. Researching other recipes is fine; copying their wording is not;
- **CNT-08** the allergen check covers the ingredients as they are now. Changing an ingredient, a substitute or its recorded allergens afterwards sends the recipe back for checking;
- **CNT-06** the photo is original or properly licensed and shows this dish;
- **CNT-07** all required fields pass an automatic check. Videos, substitutes, alternative methods and Indian region are optional where they do not apply.

While a recipe has no photo:

- **CNT-09** Until a dish has a photo, it shows a drawing made for that dish. A drawing may only show ingredients that are in the recipe, and an automatic check enforces this. A real photo replaces the drawing as soon as one is added. A drawing does not count as the photo in the publishing checklist.

---

## 13. Data and technology

### 13.1 What is stored

| Record | Holds |
|---|---|
| Ingredient | Name, other names, category, allergens, diet groups, units, verified conversions, basic or staple |
| Recipe | Everything in 12.2 |
| Account | Username, first name for the greeting, consent date and version |
| Profile | Everything in section 5, onboarding progress |
| Kitchen item | Ingredient or note, quantity, unit, finished status. Also whether the person has been shown the spices in K2 |
| Saved recipe | Recipe, date saved |
| Note on a recipe | Recipe, the person's own words, date changed |
| Feedback | Rating, reason, dismissal, never recommend |
| Activity | Recipes shown, opened, planned and cooked, with date |
| Plan entry | Date, meal, recipe, servings, order, cooked status, whether soaking has been started |
| Shopping item | Week, ingredient or own item, amount, ticked, source |
| Tester feedback | Type, message, score, screen, app version |

### 13.2 Technology

| Layer | Choice | Reason |
|---|---|---|
| App | Next.js and TypeScript | Suits a mobile web app with server-side safety checks |
| Styling | Tailwind CSS, with every value in one file, `app/theme.css`, described in 17.1 | Design and code share the same values |
| Recipes | Structured files in the project, checked automatically | Easy to review; no admin panel needed |
| Accounts and personal data | Supabase's Postgres database, with 12 accounts created by script. Fickle does its own sign-in, because testers have usernames and not email addresses | See decision DEC-14 |
| Test copy | The same database running inside the app on the owner's computer, with made-up accounts | Everything can be tried before anything is online |
| Hosting | Vercel | Simple publishing for Next.js |

- **TEC-01** Database rules ensure each account can read and change only its own records.
- **TEC-02** Quantities are stored in standard units (g, ml or piece). Cups and spoons are for display.
- **TEC-04** Online, testers can reach only published recipes, by any route. Draft recipes appear only to the two admin accounts and in the test copy, always labelled as drafts. The app refuses to run on Vercel without its online database.
- **TEC-05** The owner has one command each to give a tester a new password, copy their data and delete it. Results are files on the owner's computer that are never saved to GitHub.
- **TEC-06** The owner records test cooks, allergen checks and photos, and publishes, with `npm run recipe`. `npm run review` makes the reading page and a printable allergen sheet. `npm run pilot` makes a private report against 15.4. Photos are stored at 1200 and 480 px wide with hidden details removed.
- **TEC-07** Every saved record is checked again just before it is written. A person can keep up to 100 kitchen notes and 100 shopping items of their own.
- **TEC-08** Fickle can be added to a phone's home screen. Every icon size is made from `app/icon.svg` with `npm run icons`. It still needs a connection to open. After changing a dish drawing in `src/art`, run `npm run art`.
- **TEC-09** `npm run ready` checks, without changing anything, what must be true before testers get the link: settings, database version, private records, tester accounts, no public test passwords, enough published recipes, and enough recipes for each tester who has set up a profile.
- **TEC-10** Two tools help with the design. `/design`, in the test copy only, shows every shared piece in every state. `npm run screens` photographs every screen at phone size into `review/screens`, to look through or to use in Figma.
- **TEC-11** Pages run only Fickle’s own code: each visit gets a new code that every script must carry. Browsers are told to use only the encrypted address, and other sites cannot show Fickle inside their pages.
- **TEC-12** The pilot runs at `cookfickle.vercel.app`, on Vercel's and Supabase's free plans, with both in Mumbai. Every push to the live branch, `aj-uiux` for now, publishes a new version straight away. The branch can be changed in Vercel. The live site gets its database address from Vercel. The owner's commands read theirs from `.env.online`, which the test copy never opens, so trying things out cannot touch testers' records. Other branches get no database. Fickle always checks Supabase's certificate.
- **TEC-13** `npm run backup` saves everything people have stored online to a file on the owner's computer, and proves it by restoring it into a temporary database. The same command can put a backup back, after showing what would change and saving a fresh copy. Supabase's free plan makes no backups, so run it at least once a week during the pilot and before any database change. Backups hold personal data: they are never saved to GitHub, deleting a tester removes them from backups in the project folder too, and all are deleted when the pilot's data is (`QLT-12`).
- **TEC-14** Fickle keeps a record of errors for 90 days: the kind of page, the type of error, its place in the code, the version, and how often it happened each day. It never records who it happened to, which recipe, or an error's own message, because that can repeat what someone typed. `npm run pilot` shows the record, and `npm run ready` warns about errors in the last week.
- **TEC-15** Run all tests, in Chrome and in the engine iPhone Safari uses, before testers start and before any big change goes live. They run on the owner's computer. GitHub can run them too, but only when someone starts them, and they do not hold back the live site. If a version needs a database change, run `npm run db:migrate` before pushing it. Changes must always work with the version that is already live.
- **TEC-03** Supabase's free plan pauses projects after about a week of low activity. Use the paid plan during the pilot or confirm the project is active before each session.

### 13.3 Pilot measurement

Record only: onboarding completed, recipe shown, opened, saved, planned, cooked, rated or hidden; search with no results; kitchen match viewed; shopping list opened; feedback sent. Errors are counted without saying whose they were (`TEC-14`). Use no advertising or third-party tracking.

---

## 14. Quality requirements

| ID | Requirement |
|---|---|
| **QLT-01** | Works from 360 to 430 px wide on current and previous major versions of iPhone Safari and Android Chrome |
| **QLT-02** | On larger screens the MVP shows the phone layout centred, up to 480 px wide. On a phone held on its side the bars get smaller, so that a cooking step can still be read |
| **QLT-03** | Meets WCAG 2.2 AA: text contrast at least 4.5:1 (3:1 for large text), and control and icon contrast at least 3:1 |
| **QLT-04** | Touch targets are at least 44 × 44 px |
| **QLT-05** | Works at 200% text size, by keyboard and with a screen reader |
| **QLT-06** | Colour is never the only signal; pair it with text or an icon |
| **QLT-07** | Main content appears within 2.5 seconds on a mid-range phone on 4G |
| **QLT-08** | Text appears before photos, and the layout does not jump as images load |
| **QLT-09** | If the connection drops, keep what is on screen, say so and offer Retry. Never lose typed text. Ticks and typing made before a page has finished loading also count |
| **QLT-10** | Saves show immediate feedback; if one fails, the change is reversed and explained |
| **QLT-11** | Personal data is encrypted in transit, private to the account and visible only to the pilot owner for support |
| **QLT-12** | Tester data is deleted within 30 days of a request, and within 90 days of the pilot ending unless the tester agrees to continue |

**Before a public launch,** review India's Digital Personal Data Protection rules. Their main notice and consent duties are expected to take effect around 13 May 2027. This is a planning note, not legal advice.

---

## 15. Delivery, pilot and acceptance

### 15.1 Order of work

| Stage | Output | Finished when |
|---|---|---|
| **1. Design** | Every screen designed in the app (DEC-27, section 17.1) | The owner approves the screens, and they agree with this PRD |
| **2. PRD update** | UI/UX added to section 17 as version 1.1 | Design and PRD agree. Done in version 1.1.0 |
| **3. Foundation** | Accounts, database, ingredient list, safety rules, first 10 recipes | All safety tests pass |
| **4. Core app** | Onboarding, Home, Discover, Recipe, Kitchen | A person can go from sign-in to a matched recipe |
| **5. Complete MVP** | Plan, shopping, Cookbook, Settings, at least 40 published recipes | Checklist 15.2 passes |
| **6. Pilot** | 10 testers use the full MVP | Results reviewed against 15.4 |
| **7. Improve** | Highest-impact fixes, then a retest | Decision made on V1.1 |

Recipe writing and testing runs alongside stages 1 to 5.

### 15.2 MVP acceptance checklist

Ticked items are proven by automated tests, in Chrome and in the engine iPhone Safari uses, with the 66 draft recipes. They still need a check on real phones and on the online database.

- [x] A new tester can sign in, consent and finish onboarding by answering only the required questions.
- [x] For every allergen, diet and Jain exclusion, automated tests find no conflicting recipe on any screen or through a direct link.
- [x] Adding an allergy blocks affected saved and planned recipes and updates the shopping list.
- [x] An unrecognised allergy is never shown as protected.
- [x] Kitchen matching returns the correct group with 0, 1, 2 and 3 essentials missing.
- [x] Changing servings updates quantities, and rounding follows `RCP-05`.
- [x] Rating, "Not now" and "Never recommend" change suggestions as defined.
- [x] A meal can hold 4 dishes, and changing one leaves the rest alone.
- [x] The shopping list combines matching units and sends uncertain ones to "Please check".
- [x] Data is still there after signing in on another phone.
- [x] One account cannot read another account's data.
- [x] Every screen works at 360 px and at 200% text size.
- [x] Every loading, empty, error and no-connection state has been checked.
- [x] The extra changes in 3.3 work together: a meal is planned, soaked for, cooked with shared timers and taken out of the kitchen.
- [ ] At least 40 recipes pass the publishing checklist, and `CNT-01` is met.

### 15.3 Pilot plan

Three weeks, using normal cooking rather than set tasks:

- **Start:** a short observed session covering onboarding and finding tonight's dinner.
- **Week 1:** a quick check-in. Fix only blockers and safety issues.
- **Weeks 2 and 3:** independent use, with in-app feedback.
- **End:** a 5-minute form and a 20-minute conversation covering onboarding, relevance, recipe clarity, videos, navigation, missing features and satisfaction.

Include at least 2 Jain testers, 2 testers with a dietary restriction or allergy, and both iPhone and Android users where possible. During the pilot, any safety failure immediately pauses use until it is fixed.

### 15.4 Success targets

Ten people show patterns, not statistical proof.

| Question | Target |
|---|---|
| Can people set it up? | 9 of 10 finish onboarding without help |
| Does it lead to cooking? | 8 of 10 cook at least one recipe |
| Is kitchen matching useful? | 7 of 10 save, plan or cook something from a kitchen match |
| Is planning useful? | 6 of 10 plan 3 or more dishes and return to the plan |
| Are suggestions relevant? | 7 of 10 rate relevance 4 or 5 out of 5 |
| Is it trustworthy? | 0 conflicting recipes shown |

An issue seen by 3 or more testers is a pattern. Rank patterns by impact, then effort. Treat single comments as preferences unless they concern safety or data.

---

## 16. Decisions, open items and risks

### 16.1 Decisions

| # | Decision | Status |
|---|---|---|
| DEC-01 | The name is Fickle for now | Approved |
| DEC-02 | Phone-first web app; no native app yet | Approved |
| DEC-03 | 65% Indian, 35% international; set at 40 recipes, the top of the 25 to 40 range | Approved, with the dish list, 24 December 2026 |
| DEC-04 | 10 predefined accounts, no public sign-up | Approved |
| DEC-05 | Manual planning first | Approved |
| DEC-06 | Three match groups; up to 2 missing for Almost there | Approved |
| DEC-07 | Allergies are strict; dislikes lower ranking unless set to Never | Approved |
| DEC-08 | Save and rate in MVP; personal recipes in V1.1 | Approved |
| DEC-09 | Nutrition is an estimate, not advice | Approved |
| DEC-10 | Visual style comes from the owner's Figma design | Replaced by DEC-27 until a Figma design arrives |
| DEC-11 | Five bottom tabs; profile in the header | Approved |
| DEC-12 | No AI-generated recipes; rule-based suggestions | Approved |
| DEC-13 | No maximum time, time filter or time ranking | Approved |
| DEC-14 | The 10 accounts and their data live in a small online database, not in the app's code or on one phone | Approved 23 December 2026 |
| DEC-15 | Pilot tests the complete MVP, not an early prototype | Proposed |
| DEC-16 | Up to 4 dishes per planned meal | Approved |
| DEC-17 | Videos are hand-picked; written methods are always required | Proposed |
| DEC-18 | "Quick meals" becomes "Easy everyday" | Proposed, follows DEC-13 |
| DEC-19 | Recipe sharing moves to V1.1; the MVP can copy a shopping list | Proposed |
| DEC-20 | The owner designs 14 key pages; remaining views are coded from that design language and reviewed by the owner in the running app | Replaced by DEC-27 until a Figma design arrives |
| DEC-21 | Plain working screens are built before the design; the final look waits for Figma | Replaced by DEC-27 |
| DEC-22 | Fickle writes its own recipes, each researched from at least 3 independent sources. Nutrition uses USDA FoodData Central (public domain). India's IFCT 2017 tables need written permission and are not used. A recipe stays a draft until it is cooked and its allergens are checked by a second person | Approved |
| DEC-23 | 14 recipes added for strict profiles, making 54. The Indian share is now 70% | Made on 24 December 2026 while the owner had asked not to be consulted; open to change |
| DEC-24 | Step-by-step cooking (R7), cooking history (C2) and the home screen icon (TEC-08) move into the MVP. Each is separate, so it can be removed without affecting anything else | As DEC-23 |
| DEC-25 | 12 dessert and snack recipes added, making 66. The Indian share is now 71% | As DEC-23 |
| DEC-26 | Cooking timers (RCP-10) and Repeat last week (PLN-10) move into the MVP. Each is separate, so it can be removed without affecting anything else | As DEC-23 |
| DEC-27 | The owner asked for a finished design without waiting for Figma, and left the choices open. The style in 17.1 and the dish drawings (CNT-09) were made on that basis. Replaces DEC-21, and DEC-10 and DEC-20 until a Figma design arrives | Requested 25 December 2026; the style itself is open to change |
| DEC-28 | The two admins see draft recipes online, so they can use the whole app and cook from it. Testers never do | Approved 25 December 2026 |
| DEC-29 | Eight extra changes made by aj in the `aj-uiux` branch, listed in 3.3, move into the MVP. Each is separate, so it can be removed without affecting anything else. The pilot notice now mentions notes on recipes, so everyone is asked to agree once more | Requested 25 December 2026 |

**Why DEC-14 was chosen.** v0.2 called for hard-coded accounts with local storage. That would expose passwords to anyone inspecting the app, lose data when a tester changes phone or clears their browser, and prevent the owner from seeing pilot results. Testers notice no difference and there is still no sign-up.

### 16.2 Open items

| Item | Needed by |
|---|---|
| Choose who photographs the dishes, or a licensed source | Before recipe production |
| Name the second reviewer for allergens | Before the first recipe is published |

### 16.3 Main risks

| Risk | Response |
|---|---|
| Wrong ingredient data leads to an allergic reaction | Section 6, second reviewer, automated tests, careful wording |
| Strict profiles see too few recipes | Coverage targets and `CNT-01` |
| 40 or more tested, photographed recipes take longer than the app | Start content now; publish in batches of 10 |
| People stop updating their kitchen | Staples, one-time search, "What did you use?" |
| Sensitive data is exposed | DEC-14, private records, minimal collection, deletion |
| Scope grows during design | New ideas go to section 3.2 unless this PRD changes |

---

## 17. Design reference and change log

### 17.1 Design reference

**The look.** White enamel surfaces, like steel and enamel kitchenware. Brinjal (dark purple) is for words and actions. Haldi (turmeric yellow) marks the one thing to notice. Leaf green means at home, done or safe. The dish pictures carry all the strong colour, so everything else stays quiet.

| Part | Choice |
|---|---|
| Font | Anek Latin, by Ek Type in Mumbai. Free to use (`app/fonts/OFL.txt`). Headings use its wider form |
| Mark | The masala dabba: a round tin of seven spices. Used for the app icon, sign-in and empty screens |
| Dish pictures | One drawing for each of the 66 recipes, on a coloured ground, until there are photos (CNT-09) |
| Diet | The square mark printed on food packets in India, always with words |
| Why a recipe is suggested | Always marked in soft haldi, like a highlighter pen |
| Questions | Safety questions stand on green, taste questions on haldi (ONB-03) |
| Step-by-step cooking | Dark, with large text, to be read from across the kitchen |
| Motion | The main dish is set down when Home opens. Sheets slide up. Ticks answer a tap. All of it stops for people who ask their phone for less motion |
| Wide screens | The app keeps its phone width (QLT-02), with the dabba beside it |

**Where to change it**

| What the design decides | Where it goes in the code |
|---|---|
| Colours, type sizes, spacing, corners, shadows | `app/theme.css`. Change a value once and every screen follows |
| Buttons, chips, tags, fields, sections, notices, empty states | `src/ui/parts.tsx` |
| Recipe cards | `src/ui/recipes.tsx` |
| Pop-up sheets, messages, tabs and top bars | `src/ui/sheet.tsx`, `messages.tsx`, `navigation.tsx` |
| Layout of one page | That page in `app/`, and its parts in `src/ui/screens/` |
| Icons | `src/ui/icons.tsx` |
| Dish pictures and the dabba | `src/art/dishes.ts` then `npm run art` |
| App icon, and the colour of the phone's own bars | `app/icon.svg` then `npm run icons`, and `src/ui/browser-colour.ts` |

**How to check a design:** change the values, look at `/design`, then run `npm test`. It fails if text would be hard to read on its background, or if a screen uses a colour or size that is not in the style file. `npm run test:app` checks that every screen still fits a small phone, at double text size and with a bigger, rounder style. This was rehearsed in a separate copy with a very different look: 20 values changed, and every screen followed.

**Fonts** must be files inside the project, because the app loads nothing from other companies. Share the font name or files with the design.

Rules, safety checks and saved data live in `src/domain/` and `src/server/`. Applying a design never changes them.

**If the owner designs in Figma,** these are the 14 pages to do first

| # | Page | Screen IDs |
|---|---|---|
| 1 | Welcome and sign in | A1 |
| 2 | What do you eat? | O1 |
| 3 | Allergies | O3 |
| 4 | Your tastes | O5 |
| 5 | Your kitchen and cooking style | O6 |
| 6 | Home | H1 |
| 7 | Discover | D1, D3 |
| 8 | Filters | D4 |
| 9 | My Kitchen | K1 |
| 10 | What you can make | K5 |
| 11 | Recipe page | R1 |
| 12 | Weekly plan | P1 |
| 13 | Shopping list | P4 |
| 14 | Cookbook | C1 |

**Built in code from those pages:** every other ID in section 4.2, plus all loading, empty, error, selected and disabled versions. These follow this PRD for content and the 14 pages for appearance.

| Item | Status |
|---|---|
| Colour, type, spacing and corner styles | Done, in `app/theme.css` |
| Reusable parts | Done. See them all at `/design` in the test copy |
| Navigation and motion | Done, as above |
| Behaviour changed during design | None |
| Owner’s review of the look | Pending |
| Photos of the dishes | Pending. Drawings stand in |
| Figma file | Optional (DEC-27) |

### 17.2 Change log

| Version | Date | Change |
|---|---|---|
| 1.0.4 | 24 December 2026 | Rules made exact while building the logic: REC-05, REC-08, DIS-10, KIT-14, SHP-11, HOM-06, and items already covered by the kitchen |
| 1.0.5 | 24 December 2026 | DEC-03 approved. All 40 launch recipes researched and written as drafts. They meet every minimum in 12.1, and an automatic check now enforces those minimums. No recipe has been cooked or reviewed yet |
| 1.2.1 | 26 December 2026 | Check of every screen at six sizes. Smaller bars on a phone held on its side (QLT-02), and page titles that name the page. No other rule changed |
| 1.2.0 | 25 December 2026 | Eight extra changes made by aj in the `aj-uiux` branch (DEC-29, listed in 3.3). New rules: PRO-12, HOM-11, REC-09, KIT-16, RCP-12, RCP-13, PLN-12 and SHP-13. New screen: P6. Changed: KIT-05, DIS-03, RCP-10, FBK-02, SET-05, 7.3, 12.2 and 13.1. Needs the database change `003_notes_and_reminders.sql` |
| 1.1.6 | 25 December 2026 | Tests no longer run on every push or hold back the live site, by the owner's choice. TEC-12 and TEC-15 changed |
| 1.1.5 | 25 December 2026 | Backups, a record of errors, and tests before anything goes live. New rules: TEC-13, TEC-14 and TEC-15 |
| 1.1.4 | 25 December 2026 | Admins see draft recipes online (DEC-28). Changed: ACC-01 and TEC-04 |
| 1.1.3 | 25 December 2026 | Made exact: ACC-01, with two admin accounts instead of one internal account |
| 1.1.2 | 25 December 2026 | Fickle is online for the pilot, with no recipes published yet. New rule: TEC-12. The pilot contact is chosen |
| 1.1.1 | 25 December 2026 | Full check of the finished app against this PRD. New rules: NAV-06, RCP-11, PLN-11 and TEC-11. Made exact: ACC-06, PLN-07 and SHP-10. Order of work (15.1) and older design decisions now agree with DEC-27. Times, wording or spice amounts corrected in 11 recipes |
| 1.1.0 | 25 December 2026 | Every screen designed (DEC-27), with a drawing for each dish (CNT-09). 17.1 rewritten to describe the look. No rule or behaviour changed |
| 1.0.9 | 24 December 2026 | 12 desserts and snacks (DEC-25); cooking timers and Repeat last week (DEC-26); go-live check and design tools. New rules: HOM-10, RCP-10, PLN-10, TEC-09 and TEC-10. Made exact: HOM-02, so that a roti alone is never the idea for dinner while something more filling fits. 17.1 now explains how to check a design |
| 1.0.8 | 24 December 2026 | 14 recipes for strict profiles (DEC-23); step-by-step cooking, cooking history and home screen icon (DEC-24). New rules: RCP-09, CKB-03, CNT-08, TEC-06, TEC-07 and TEC-08. Made exact: ACC-07, SAF-10, SET-06, CNT-01 and QLT-09. Section 15.2 now shows what automated tests have proven |
| 1.0.7 | 24 December 2026 | Plain screens built before the design (DEC-21), with a guide to applying the design in 17.1. New rules: DIS-12, TEC-04 and TEC-05. Made exact: KIT-08, where an assumed basic used as a substitute is not counted as an ingredient the person has |
| 1.0.6 | 24 December 2026 | Full check of the logic. New rules: PRO-10, PRO-11, SAF-11, SAF-12, DIS-11, KIT-15 and SHP-12. Made exact: DIS-09, REC-07, KIT-08, RCP-05 and PLN-05. Vegetable stock may contain milk, so Minestrone no longer counts as vegan |
| 1.0.3 | 23 December 2026 | App logic may start before the design (DEC-21); dataset approach set (DEC-22); DEC-16 approved |
| 1.0.2 | 23 December 2026 | Design reduced to 14 key pages (DEC-20); separate Figma brief removed; first name added for the Home greeting |
| 1.0.1 | 23 December 2026 | DEC-14 (online database for accounts and tester data) approved by the owner |
| 1.0 | 23 December 2026 | New master PRD. Replaces v0.2; see Appendix A |

---

## 18. Glossary

| Term | Meaning |
|---|---|
| Basic | An everyday item, such as salt or oil, assumed to be at home |
| Blocked | Not available to this person because of an allergy, diet or never-eat food |
| Eligible | Passes every check in section 6 |
| Essential ingredient | The dish does not work without it |
| Hard exclusion | A rule that always removes a recipe |
| MVP | The smallest complete version that is genuinely useful; what the testers use |
| Sheet | A panel that slides over the current screen |
| Staple | An item counted as at home once ticked, until changed |
| Substitute | A replacement approved for one specific recipe |

---

## Appendix A. What was wrong in v0.2 and how it was fixed

### Serious problems

| # | Problem in v0.2 | Fix |
|---|---|---|
| 1 | The pilot (stage 2) came before pantry matching, saving and planning (stage 3), yet testers were asked to use them | Pilot moved after the complete MVP |
| 2 | Hard-coded passwords and local storage exposed credentials, risked data loss and hid results from the owner | Small database, same 10 accounts (DEC-14) |
| 3 | It said to avoid sensitive information while collecting allergies and Jain practice | Notice, consent, access and deletion rules added |
| 4 | Recipes with allergens were both "never shown" and "flagged as unavailable" | Never listed; direct links show R2 |
| 5 | Nothing covered allergens in optional ingredients, substitutes, videos or unrecognised allergies | Explicit rules in sections 5, 6 and 9 |
| 6 | Nothing said what happens to saved or planned recipes after a profile change | `SAF-04` |
| 7 | A small collection with strict diets and a 7-day no-repeat rule could leave Home empty | Coverage targets, minimum of 12 per tester, fallback rules |

### Contradictions and gaps

| # | Problem in v0.2 | Fix |
|---|---|---|
| 8 | "Quick meals" remained although time was removed as a factor | "Easy everyday", based on difficulty |
| 9 | Written methods were required, but a video could replace one | Written method always required |
| 10 | Video ranking by views and likes had no data source, fields or safety check | Hand-picked, checked videos |
| 11 | Rice and flour were assumed available, producing false "Make it now" results | Basics separated from ticked staples |
| 12 | Cooking history was needed for ranking but deferred to V1.1 | Recorded in MVP; the history screen (C2) followed in DEC-24 |
| 13 | One recipe per meal did not suit Indian meals | Up to 4 dishes |
| 14 | Recipes had no meal type, although the plan needed it | Added to required fields |
| 15 | Ranking had no weights, and "hide", "dismiss" and "never" were mixed | Points table and separate definitions |
| 16 | "Custom" diet, Jain confirmation, avoided cuisines and nutrition tags were undefined | Defined in sections 5 and 12 |
| 17 | Scaling and unit conversion had no rounding or mismatch rules | `RCP-05`, `SHP-03` and `SHP-04` |
| 18 | Household size was part of the promise but never asked | Default servings in O6 |
| 19 | Sign-in, settings, feedback, hidden recipes, shopping list and error screens were not listed | Full list of views in 4.2 |
| 20 | Shopping lists, saved recipes and tester feedback were missing from the data model | Added |
| 21 | Success measures had no targets | 15.4 |
| 22 | Sharing was included although nobody outside the pilot could open a link | Moved to V1.1 |
| 23 | The footer still said "Draft v0.1", and the status table repeated its own labels | Clean version and change log |
