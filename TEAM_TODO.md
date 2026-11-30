# Team to-do

Things only the team can do. Check each off before submitting.

## Deploy and seed

- [ ] Seed the public catalog. Uses `GOOGLE_APPLICATION_CREDENTIALS` and `firebase-admin` (see FIREBASE_SETUP.md).

  ```sh
  export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
  npx -p firebase-admin node scripts/seed-firestore.mjs --project marrow-web-1901
  ```

- [ ] Build and deploy.

  ```sh
  npm run build:static && firebase deploy --only hosting,firestore:rules
  ```

## Verify on the live site

- [ ] Open https://usemarrow.web.app/firebase-logic in a fresh browser.
- [ ] App Check shows that a token was acquired.
- [ ] `cloud_help_enabled` is on. Most judges will not have Gemini Nano, so cloud fallback must work.
- [ ] In a browser without Nano, open the example and use "Explain with hybrid AI" with "Allow cloud fallback" ticked. Confirm the cloud badge.
- [ ] In the Route lab, run all three modes, with and without "Simulate no Nano".
- [ ] Dataset release and verified portals load from Firestore.
- [ ] Turn Wi-Fi off after loading. Confirm the review still works.
- [ ] Check the README claims that depend on new features: privacy router panel, explanations next to flagged charges, 3-step review, offline support, Route lab, `/how-it-works` redirect.

## Remote Config

- [ ] Publish `cms_overcharge_multiplier` (number, 3.0), `cloud_help_enabled` (boolean, true), `cloud_model_name` (string, `gemini-3.5-flash-lite`) and `site_notice_banner` (string, empty).

## Demo video

- [ ] Record the video from the shot list in devpost-submission.md. Keep it under 3 minutes.
- [ ] Upload it and copy the URL.
- [ ] Set `NEXT_PUBLIC_DEMO_VIDEO_URL` in the build environment and rebuild and redeploy.
- [ ] Add a Demo video badge in README.md (there is a comment where it goes).
- [ ] Paste the URL into Devpost.

## README media

- [ ] Take a screenshot of a finished review and save it as `docs/media/review.png`. Then uncomment the image line in README.md.

## Claims to verify before making them

- [ ] Test on 5 to 10 real, de-identified bills. Record honest results (what was flagged, what was missed, what was wrong) and only then add accuracy or savings claims.
- [ ] Verify any statistic about medical billing errors against a primary source before using it anywhere. None is used now.
- [ ] Confirm the original project start date for Devpost's question about pre-existing work.
- [ ] Confirm the $3,982 figure on the live "Try an example" matches the README and Devpost text.

## GitHub repo settings

```sh
gh repo edit Lakshya1901/marrow --description "Check a medical bill for billing errors on your device. Firebase AI Logic hybrid inference explains findings and drafts appeals." --homepage https://usemarrow.web.app --add-topic firebase --add-topic firebase-ai-logic --add-topic gemini-nano --add-topic hybrid-ai --add-topic healthcare --add-topic medical-billing --add-topic privacy --add-topic nextjs --add-topic buildhybridai
```

- [ ] Confirm the CI badge in README.md is green after the first push.

## Submission

- [ ] Re-read the hackathon rules (https://firebasehybridaihackathon.devpost.com/rules) and re-check the deadline.
- [ ] Paste devpost-submission.md into Devpost and add the demo video URL.
