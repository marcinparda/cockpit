# Body measurements tracker

Cockpit doesn't get a separate App for body measurements (weight, height, waist, BMI).

## Why this is out of scope

The Habits App already covers the main need, which is seeing how a measurement changes over time. A numeric Habit such as "Weight" or "Waist", with a Schedule of every 7 or 30 days, takes one number per day and shows a chart of up to a year and the 10 latest Entries on the Habit detail page. A separate App would add another container, API module and set of screens for the same data.

What Habits doesn't give is a calculated BMI and one screen with the trends of all measurements together (the Habit report lists every numeric Habit, but only its total and average). The chart's bars start at zero, so a small change in weight is hard to see on them. Those gaps are accepted. A request that shows they matter in practice is a reason to reconsider.

## Prior requests

- #122: "idea: body measurements tracker"
