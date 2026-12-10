# Team submission guide

The college brief requires a public repository created on Day 1 with regular commits on December 8–9, 2026. It disqualifies pre-built or copied projects. Use this generated prototype as a starting point, confirm permitted AI assistance with the organizers, and record what your team builds, changes, and verifies. Use real incremental commits and describe actual contributions.

## Team roles

| Owner | Suggested work | Evidence for judges |
| --- | --- | --- |
| Lead / integration | Create the public repo, check team details, review the deck, publish the demo and email the organizers | README, review history, final links |
| Data and modeling | Review the generator, add a separate seed or scenario and check the time split and cold-start behavior | Generator commits, training notebook and revised test report |
| Inventory and replenishment | Verify stock, lead time, safety stock, and case rounding | Reorder checks and simulator results |
| Dashboard and testing | Check the calendar, CSV uploads, filters, and exports | Browser test results and dashboard screenshots |
| Demo and documentation | Verify the five-slide deck, rehearse the demo, and check the video link | PDF, demo video, and README updates |

## GitHub workflow

1. Add team name and participant details to the README using the institution-approved details. Name the public repository `AIHack26-PS05-TeamName`, replacing `TeamName`. The team lead can create one repository and invite the other four GitHub accounts using **Settings → Collaborators → Add people**. Each member can accept the invitation and commit their actual contributions on a branch.
2. Initialize the extracted directory and push the initial version to the empty repository. Commit the team’s genuine work on branches and merge reviewed pull requests.

```sh
git init -b main
git add .
git commit -m "Initialize PS-05 demand forecasting prototype"
git remote add origin https://github.com/OWNER/AIHack26-PS05-TeamName.git
git push -u origin main
```

3. Rerun the pipeline and verify the dashboard on the team laptop. Update the report with the laptop’s measured training time. Retake screenshots and update the deck and demo if results change. Verify the PDF has five slides and weights are below 100 MB.
4. Upload the 2–3 minute demo to unlisted YouTube or Drive. Check that the organizer can open the link. Add it to the README and the email below.
5. The registered team lead sends the email before the final presentation on **December 9, 2026**. Confirm the recipient with the organizers.

## Demo walkthrough

| Elapsed | What to show |
| --- | --- |
| 0:00–0:20 | Explain how stock-outs and overstock motivate a daily forecast and reorder quantity. |
| 0:20–0:55 | Choose Kurnool Central and Mango Drink. Inspect the 28-day forecast, the shaded prediction interval, and a promotion, holiday or price effect. |
| 0:55–1:30 | Change stock and inbound quantities. Explain how lead time, safety stock and case packs change the recommendation. Export the forecast. |
| 1:30–2:05 | Switch to evaluation. Compare WMAPE with seasonal naive, filter by store and category, and show the new-product and CPU results. |
| 2:05–2:30 | Show the 90-day stock-out and holding-cost comparison. Identify the dataset as simulated and explain what the team validated. |

## Email draft

```text
To: [ORGANIZER EMAIL]
From: [TEAM LEAD'S REGISTERED EMAIL]
Subject: AIHack26 | PS-05 | [Team Name] | [College]

Team name: [Team Name]
Problem ID: PS-05
Members with roll numbers:
- [Team Lead] — [Roll number]
- [Member] — [Roll number]
- [Member] — [Roll number]

GitHub repository: [Public GitHub URL]
Demo video: [Unlisted YouTube or Drive URL]
```
