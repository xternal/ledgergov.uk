# Hope for Britain: candidate cards

**Source:** Cabinet Office, *Hope for Britain: A ten year plan to take back control*, CP 1734, presented to Parliament by the Prime Minister, December 2026 (PDF dated 17 December 2026, 206 pages, Open Government Licence v3).
https://assets.publishing.service.gov.uk/media/6b23ea91151adcdc01d0ca17/Hope_for_Britain.pdf

**Drawn up:** 20 December 2026. Pavel approved it the same day as recommended: actor `hm-government`, all cards in one pull request, 0.7% aid as an `unscoreable` card, the grouping page later.

**What was built (20 December 2026):**

- **46 new cards**: the 44 in group A except A32, the 0.7% aid card, and `uk-milburn-review-response-2027` (A32 under its final id). The Milburn pledge stays a new card. The existing `uk-welfare-reviews-response-2026` covers both the Milburn and the Timms responses, so rewording it from a Milburn-only sentence would change what it promised. Its end-2026 deadline is left to run. A few ids and headlines changed from the table below. Every new card has status `in_plan` (the aid card is `unscoreable`), and every quote is recorded as an `exact` machine match against the PDF text in `content/quotes.json`.
- **20 existing cards** in group B move from `promised` to `in_plan` with an event citing the plan. The card format has no `restated` event, and the standard's rule for `in_plan` is "Official plan … naming it". `uk-opportunity-support-guarantee-2026` joined this list.
- **Left unchanged (8)**: cards already at or past `in_plan`, where the plan adds no new terms: uk-social-media-ban-under-16s-2027, uk-hiv-new-cases-2030, uk-nato-5pc-2035-2025 (in plan); uk-household-energy-payment-2027, uk-bus-cap-2-2026, uk-self-employed-parental-pay-2029, uk-your-first-home-2026 (funded); uk-rough-sleepers-route-off-street-2026 (delivering).

Page numbers are the plan's printed numbers. The PDF page is the printed number + 2. Quotes are copied from the PDF text.

## How the plan's time words become deadlines

- **"next year"**: the plan is dated December 2026, so this means **by 31 December 2027**.
- **"by the end of this Parliament"**: **by 9 July 2029**. The Parliament first met on 9 July 2024 and dissolves automatically five years later, unless an election comes sooner. The card's note will say so.
- **"by 2036" / "by the end of 2036"**: **31 December 2036**.
- The plan gives four timetables headed "By the end of the next year / In April 2028 / By the end of this Parliament / By the end of 2036" (pages 74, 83, 90, 135). They lay out in two columns, so each item below was checked against the column it actually sits in.

## Summary

| Group | Count | What happens |
|---|---|---|
| A. New cards | 45 | One new card each, status `in_plan` (named in an official plan), made on 17 December 2026 |
| B. Already on the ledger | 27 | A `restated` event, or a new version where the plan's wording changes the terms, on the existing card |
| C. Not cards | about 15 | Vision, direction or no way to check; listed so the skips are visible |

**Actor:** I suggest `hm-government` for every card, with `responsible: hm-government`. It is a government Command Paper. Burnham signs only the introduction, and the body speaks as "we". (Question 1 below.)

---

## A. New cards (45)

### 1. Rewiring the state (pages 24 to 39)

| # | Proposed id | Headline | Deadline | Quote (page) |
|---|---|---|---|---|
| A1 | uk-devolution-every-corner-2028 | Devolution deal for every corner of England | 2028 (interim: 91% by end of 2027) | "By 2028, we will ensure every corner of England is covered by a devolution deal transferring authority over billions of public expenditure directly to local elected leaders." / "We will have delivered at least 91% coverage by the end of 2027." (29) |
| A2 | uk-senior-civil-service-regions-2030 | Half of senior civil servants outside London | 2030 | "The existing commitment for 50% of UK-based senior Civil Service roles to be located outside of London by 2030" (37) |
| A3 | uk-lords-elected-senate-2029 | Replace the Lords with an elected Senate | Legislate by 9 July 2029 | "So we will replace the Lords with a representative second chamber, while retaining the primacy of the Commons." "We will legislate in this Parliament." (38) |
| A4 | uk-cap-overseas-donations-2027 | Cap overseas donations to parties | When the Representation of the People Bill becomes law | "it will ensure financial donations to political parties are transparent and that we cap overseas donations" (38) |
| A5 | uk-coastal-communities-strategy-2027 | Publish a coastal communities strategy | 2027 | "we will also produce a dedicated coastal communities strategy next year" (33) |
| A6 | uk-youth-club-library-green-space-2036 | A youth club, library and green space for everyone | 2036 | "by 2036, everyone should have access to a youth club, library and accessible high-quality green space" (33) |

### 3. Housing (pages 62 to 75)

| # | Proposed id | Headline | Deadline | Quote (page) |
|---|---|---|---|---|
| A7 | uk-private-rented-cpo-law-2027 | Fast-track compulsory purchase of poor rented homes | Legislation in 2027 | "We will introduce new legislation next year allowing for fast-track Compulsory Purchase Orders of poor quality private rented sector homes." (69) |
| A8 | uk-hmo-conversion-rights-consultation-2027 | Consult on ending automatic HMO conversions | 2027 | "We will consult next year on scrapping the automatic rights introduced in 2010 that allowed for family homes to be converted into poor quality HMOs across England." (69) |
| A9 | uk-surplus-land-councils-free-2027 | Surplus public land to councils at no cost | Rules in 2027 | "Issue new rules so surplus public land can be transferred to councils for no cost to build vital social housing." (74, "By the end of the next year") |
| A10 | uk-council-housing-fund-60bn-2028 | £60bn Council Housing Delivery Fund | Launch April 2028; 10 years | "First, we will establish a 10-year, £60 billion Council Housing Delivery Fund." "This injection of new funding will start from April 2028 and will be fully funded by reprioritisation within the capital envelope." (71) |
| A11 | uk-warm-homes-million-fuel-poverty-2029 | Lift a million households out of fuel poverty | 9 July 2029 | "lifting up to a million households out of fuel poverty by environmentally upgrading their homes through our Warm Homes Plan" (74, "By the end of this Parliament") |
| A12 | uk-decent-homes-all-rented-2036 | Decent Homes Standard for all rented homes | 2036 | "All social and privately rented homes subject to a strengthened Decent Homes Standard, ensuring that all homes are safe, warm, and damp-free." (74, "By the end of 2036") |

### 3. Transport (pages 76 to 83)

| # | Proposed id | Headline | Deadline | Quote (page) |
|---|---|---|---|---|
| A13 | uk-rail-60p-mile-cap-2027 | Cap long-distance rail fares at 60p a mile | 2027 | "We will cap the price paid for long distances at 60p a mile benefiting around 5 million passenger journeys a year." (78); listed under "By the end of the next year" (83) |
| A14 | uk-gbr-loyalty-scheme-2027 | A loyalty scheme for rail passengers | 2027 | "A loyalty scheme for Great British Railways, so regular passengers get rewarded through one scheme across the network." (83) |
| A15 | uk-gbr-performance-standards-2027 | Minimum rail standards on accessibility and punctuality | 2027 | "We will publish these minimum standards next year" (81) |
| A16 | uk-national-bus-strategy-2027 | Publish a National Bus Strategy | 2027 | "Our new National Bus Strategy next year" (82) |
| A17 | uk-free-bus-16-17-2028 | Free bus travel for 16- and 17-year-olds | April 2028 | "So this plan announces that from April 2028, we will provide free bus travel for 16- and 17-year-olds across England." (82). Cost: £550m with the rail fare cuts, "fully funded by a further reprioritisation" (190) |
| A18 | uk-potholes-7-3bn-2029 | £7.3bn to fix potholes and roads | 9 July 2029 | "By the end of this Parliament we will double the funding for fixing potholes and resurfacing roads compared to the previous government, investing a record £7.3 billion across England." (76) |
| A19 | uk-buses-public-control-2036 | All bus services under public control | 2036 | "All bus services under public control" (83, "By the end of 2036") |
| A20 | uk-integrated-ticketing-cities-2036 | Contactless ticketing across a city region's transport | 2036 | "We will support local leaders to roll out integrated ticketing in major city regions across the country by 2036" (82) |

### 3. Energy (pages 84 to 90)

| # | Proposed id | Headline | Deadline | Quote (page) |
|---|---|---|---|---|
| A21 | uk-energy-system-blueprint-2027 | National energy blueprint with an affordability pledge | 2027 | "we will make a new affordability pledge the centrepiece of the first ever national blueprint for the energy system which we will publish next year" (85) |
| A22 | uk-electricity-standing-charges-2028 | Reform electricity standing charges | 2028 | "We will reform electricity standing charges in 2028." (85) |
| A23 | uk-heat-pump-cost-20pc-2028 | Cut the upfront cost of a heat pump by 20% | About June 2028 ("within 18 months") | "working with industry to slash the upfront cost of a heat pump by 20% within 18 months" (85) |
| A24 | uk-community-energy-1000-2030 | 1,000 community energy projects | 2030 | "over 1,000 local projects by 2030" (89) |

### 4. Communities and security (pages 94 to 115)

| # | Proposed id | Headline | Deadline | Quote (page) |
|---|---|---|---|---|
| A25 | uk-halve-knife-crime-2034 | Halve knife crime | June 2034 | "The government has pledged to halve knife crime by June 2034" (98) |
| A26 | uk-vawg-public-health-framework-2027 | Public health framework on violence against women | 2027 | "Next year we will publish a framework for a 'public health' approach to VAWG across England" (101) |
| A27 | uk-nature-30-by-30-2030 | Protect 30% of land and sea for nature | 2030 | "We are committed to conserving 30% of our land and seas for nature by 2030." (106) |
| A28 | uk-peatland-forests-2050 | Three national forests and 280,000 ha of peatland | 2050 (third forest planting starts 2027) | "plant three new national forests and restore 280,000 hectares of peatland by 2050" "we will begin planting the third in 2027" (106) |

### 5. Childhood (pages 116 to 135)

| # | Proposed id | Headline | Deadline | Quote (page) |
|---|---|---|---|---|
| A29 | uk-smartphone-guidance-consultation-2027 | Consult on no smartphones for primary-age children | 2027 | "We will consult on new guidance that children of primary school age or younger should not be allowed to have smartphones" (126); "By the end of next year" (135) |
| A30 | uk-screen-use-guidance-2027 | Screen-use guidance for parents | January 2027 | "We will also publish new screen-use guidance for parents of all children in January 2027" (126) |
| A31 | uk-youth-clubs-roadmap-2027 | Roadmap to restore youth clubs | 2027 | "A roadmap to restore youth clubs and facilities in the most deprived communities in the country" (135, "By the end of next year") |
| A32 | uk-milburn-response-2027 | Respond to the Milburn Review | First half of 2027 | "we will bring forward our response to the Milburn Review in the first part of 2027" (134) |
| A33 | uk-neet-therapy-75000-2028 | 75,000 therapy courses for young people out of work | December 2028 ("over the next two years") | "Over the next two years, we will deliver 75,000 additional courses of therapy supporting young people who are not in education, employment or training" (133) |
| A34 | uk-new-curriculum-taught-2028 | Teach the new curriculum from September 2028 | September 2028 | "a modernised curriculum being taught from September 2028" (135) |
| A35 | uk-youth-apprenticeships-50000-2029 | 50,000 more apprenticeships for young people | 9 July 2029 | "We will deliver 50,000 additional apprenticeships for young people by the end of the Parliament" (132) |
| A36 | uk-year-1-ready-to-learn-2036 | Every child ready to learn in Year 1 | 2036 | "by 2036, all children in England will leave Reception ready to learn in Year 1" (123) |
| A37 | uk-best-start-every-community-2036 | A Best Start offer in every community | 2036 | "A high-quality Best Start offer in every community" (135, "By the end of 2036") |

### 6. Work, health and home (pages 136 to 157)

| # | Proposed id | Headline | Deadline | Quote (page) |
|---|---|---|---|---|
| A38 | uk-nhs-online-specialist-care-2027 | Specialist care through the NHS App | 2027 | "From 2027, NHS Online will give people in England the option of receiving planned specialist care through the NHS App" (152) |
| A39 | uk-maternal-inequalities-halve-2031 | Halve ethnic and deprivation gaps in maternity outcomes | About December 2031 ("over the next five years") | "we are setting a target to halve inequalities associated with ethnicity and deprivation in maternal mortality, stillbirth, neonatal mortality, preterm birth and brain injury over the next five years" (155) |

### 7. Later life (pages 158 to 169)

| # | Proposed id | Headline | Deadline | Quote (page) |
|---|---|---|---|---|
| A40 | uk-frailty-urgent-care-home-2028 | £400m a year for urgent care at home | April 2028 | "£400 million a year from April 2028 to provide urgent care at home to prevent hospital admissions" (21); detail on page 167 |
| A41 | uk-hospices-100m-a-year | £100m a year for hospices for five years | Five years | "we are providing £100 million a year for five years to improve their capacity and sustainability" (168) |
| A42 | uk-immigration-health-surcharge-rise | Raise the Immigration Health Surcharge | Before the end of this Parliament (to pay for A40 and A41) | "it is fair to review this charge and increase it to free up resources to cover the net additional cost of our next steps on social care in this Parliament" (190) |

### 9. Paying for it (pages 186 to 199)

| # | Proposed id | Headline | Deadline | Quote (page) |
|---|---|---|---|---|
| A43 | uk-cut-quango-consultancy-budgets-2028 | Cut department budgets for quangos and consultants | April 2028 | "we will adjust departmental day-to-day budgets from April 2028 to reflect this ambition to reduce waste, particularly on arm's-length bodies, and on consultancy and communications spending" (192). Saving equals the £550m of A17 |
| A44 | uk-no-new-ccs-cluster-funding | No new public capital for further carbon capture clusters | From the 2027 Spending Review | "we will not provide new capital funding or use the government's balance sheet for further CCS clusters" (192) |
| A45 | uk-spending-review-2027 | Hold a Spending Review in 2027 | 2027 | "The government will deliver a Spending Review next year." (190). Several pledges hang on it (defence, early years, AI hardware, deprived areas), so a card makes the others easier to follow |

---

## B. Already on the ledger (27)

For each one I'll compare the card's own wording with the plan's when I build it. If the terms are the same it gets a `restated` event; if they differ (a new date, a new figure) it gets a new version with a `reworded` event, as the standard says.

| Existing card | What the plan says (page) | Likely change |
|---|---|---|
| uk-social-media-ban-under-16s-2027 | "From spring 2027, we will raise the social media age to 16" (124) | Restated, or a new version if the card's date differs |
| uk-halve-vawg-2035 | "halve violence against women and girls this decade" (18) | Restated |
| uk-hiv-new-cases-2030 | "end new HIV transmissions by 2030" (113, 154) | Restated |
| uk-triple-lock-2030-2026 | "we will legislate this Parliament to introduce this new State Pension settlement from April 2030" (163) | Restated; adds the legislation deadline |
| uk-defence-3pc-2030 | "a target date for 3% of GDP spent on defence by 2030 and 3.5% by 2035" (21, 174) | Restated |
| uk-nato-5pc-2035-2025 | Same: 3.5% by 2035, details "At the Spending Review next year" (174) | Restated |
| uk-gas-standing-charges-2027 | "Gas standing charges will be abolished by the end of 2027" (85) | Restated |
| uk-electricity-vat-zero-2027 | "maintain zero VAT on electricity bills will be extended to the end of June 2027" (85) | Restated |
| uk-energy-cost-control-framework-2027 | "Cost Control Framework is in place at the Spending Review in 2027" (85) | Restated |
| uk-household-energy-payment-2027 | "A £100 Household Energy Payment in January 2027, supporting 20 million households in England" (90) | Restated |
| uk-energy-costs-neighbours-2036 | "Energy costs in line with our European counterparts" by end of 2036 (90) | Restated |
| uk-great-british-grid-2026 | Great British Grid "a major owner of infrastructure assets" by 2036 (90) | Restated |
| uk-bus-cap-2-2026 | "The £2 bus fare cap in January across England" (83) | Restated |
| uk-great-british-railways-2026 | "The launch of Great British Railways" by end of 2027 (83) | Restated |
| uk-grenfell-recommendations-2029 | "Continued implementation of all recommendations from the Grenfell Inquiry report" by end of this Parliament (74) | Restated |
| uk-rough-sleepers-route-off-street-2026 | "Everyone In as our permanent policy, with all rough sleepers offered a route off the streets" (74) | Restated |
| uk-awaabs-law-all-hazards-2027 | "Extend Awaab's Law so that any defect in a social home causing a significant hazard has to be fixed rapidly" by end of 2027 (74) | Restated |
| uk-water-company-share-limits-2026 | "By the end of this Parliament, we will have repealed the ideological ban on public ownership" (93) | Restated, adds a deadline |
| uk-water-bill-2027 | Abolish Ofwat; new consumer right of appeal; "commenced landmark legislation" (92 to 93) | Restated |
| uk-neighbourhood-health-centres-2030 | "neighbourhood health centres in every community ... open at least 12 hours a day, six days a week" (153) | New version (wider terms) |
| uk-youth-work-placements-25000-2026 | "£500 million downpayment to support 25,000 young people next year, by providing 45 day work placements" (135) | Restated, adds the £500m |
| uk-local-youth-services-2027 | "locally-led Youth Opportunity Services" (133, 135) | Restated |
| uk-national-care-service-2026 | "a new National Care Service built around care at home" (21) | Restated |
| uk-ukri-innovation-clusters-2026 | "we will invest £1 billion through UK Research and Innovation (UKRI) over the next four years" (48) | Restated |
| uk-self-employed-parental-pay-2029 | "a new Parental Allowance for self-employed fathers, partners, and adopters" (123) | Restated |
| uk-your-first-home-2026 | "launching the Your First Home programme" (20) | Restated |
| uk-preventative-del-2027 | "a new category of ringfenced spending, preventative departmental spending (PDEL)" at the next Spending Review (195) | Restated |

Also related but not the same pledge, so they stay apart: uk-school-ready-75pc-2028 (75% by 2028; A36 is all children by 2036), uk-national-curriculum-2026 (publishing it; A34 is teaching it), uk-peatland-restoration-2029 (wildfire work; A28 is 280,000 ha by 2050), uk-g20-ai-centre-stage-2027 (restated if you like; the plan adds nothing checkable).

---

## C. Not cards (and why)

- **Vision lines** with nothing to check: "By 2036, we will have reindustrialised Britain" (42); "By 2036, Britain will no longer be an outlier in Europe in our approach to ownership in the energy system" (86); "A world-class industrial cluster in every region" (15); "smaller, streamlined, more capable central state" (15); the Live Well approach throughout.
- **No date and no measure**: Employment Insurance (148); fit note reform (143); Lifelong Learning Entitlement reform (148); conversion practices ban (113); LGBT+ strategy (113); Plan for Disability (114); loneliness strategy (154); victim information service (97); Community Ownership Fund (33); a cross-economy regulatory sandbox (58); a 10-year frontier technology procurement plan (61); ban on out-of-area homeless placements (69); scrapping "disturbance" compensation (69). Any of these can become a card when a bill or date appears. The conversion practices ban, Employment Insurance and the out-of-area placements ban are the likeliest to get dates soon.
- **Aid at 0.7% of GNI** "as soon as fiscal circumstances allow" (184): by our standard that is a pledge with no date. It could go in as an `unscoreable` card (question 3).
- **Already done or reported as past**: the 95,000 removals (110); the £86bn research budget, "In the current Spending Review" (60); the electoral reform commission, already announced in autumn 2026 (38).
- **Fiscal rules** (190): already tracked on the Statement side, not a promise card.

---

## Questions for Pavel

1. **Actor.** `hm-government` for all 45 (my recommendation: it is a government paper and the pledges speak for the government), or `andy-burnham` for all because he presented it?
2. **Scope.** All 45 in one PR, or a first PR with the 20 that fall due by the end of 2027 or in April 2028 (A1, A5, A7 to A10, A13 to A17, A21, A22, A26, A29 to A32, A38, A40, A45)? I recommend all 45 together. They share one source, which makes them quick to check in one go, and a second PR would just repeat that work.
3. **0.7% aid.** Add it as an `unscoreable` card, or skip it? I recommend adding it. It is one of the plan's few long-standing pledges, and "no date" is itself worth showing.
4. **A "Hope for Britain" page** grouping all of its cards: now or later? I recommend later, after the cards are live. The page is a site feature that should go through OpenPromises first.
