# Nemo

Nemo is an Expo and React Native personal finance prototype with a Node.js API and SQLite. The mobile design uses a forest-green and mint palette and the supplied Nemo art. Nemo floats, tilts and changes poses or reaction indicators during onboarding, conversations and savings milestones.

## Run locally

Use Node.js 24 or newer.

```sh
npm ci
npm run api
```

In a second terminal:

```sh
npm run web
```

The API uses port 4100 by default. To use an Android emulator with the local API, run `NEMO_ALLOW_HTTP=1 npm run android`. The Android emulator URL is `http://10.0.2.2:4100`. In a local Android build with HTTP enabled, a physical phone on the same network can choose **Connect to a Nemo server** and enter the development computer’s LAN address, such as `http://192.168.1.10:4100`. On a physical Android device, set `EXPO_PUBLIC_API_URL` to an HTTPS API the device can reach and run a native development build. Expo Go lacks the native speech recognition module. Mobile reminders use native notification permissions, and voice input requires a speech service and microphone permission.

For a hosted API, set `PORT` if required, mount persistent storage, and set `NEMO_DB` to the SQLite path on that volume. Set `NEMO_WEB_ORIGIN` to the HTTPS web app origin if using a hosted web frontend. Use HTTPS for the public API. Bind the mobile bundle to that API with `EXPO_PUBLIC_API_URL`.

## Android submission build

Configure an Expo project using `npx eas-cli build:configure`, set `EXPO_PUBLIC_API_URL` for the preview profile, then run:

```sh
npx eas-cli build --platform android --profile preview
```

The preview profile produces an APK. A submission build needs a reachable API for login, syncing and PDF processing.

## Demo journey

1. Sign up with a demo email and complete the six onboarding sections. Voice mode dictates into the focused field. Other answers use the labeled choices.
2. Compare the recorded and estimated views. Recorded amounts use dated transactions for the selected month. The estimate uses recurring pay and planned costs. The displayed difference is cash flow.
3. Add or import transactions, then set a budget and a savings goal. Update the goal progress to trigger Nemo’s celebration.
4. Ask Nemo about month-to-date cash flow, subscriptions or a purchase. Try “Can I afford a purchase?” followed by “What about ₹2,000?” Revisit the thread in History.
5. Open Settings to edit the profile, change reminders, or manage the account.

The companion uses a built-in intent engine and workspace calculations. To support more natural wording, set `NEMO_OLLAMA_MODEL` to a model installed in Ollama. The default endpoint is `http://127.0.0.1:11434` and can be overridden with `NEMO_OLLAMA_URL`. The optional model classifies unresolved questions. It receives the question with numbers removed and never receives the financial workspace. Nemo computes the actual figures in the Node API. Supported topics include balances, largest categories, subscription totals, savings, financial commitments and purchase scenarios. Answers use recorded amounts and explicit estimates. This prototype supports text PDFs with dated rows and explicit credit or debit markers. A supported layout looks like `2026-12-04 Grocery market 1999.00 DR`. Review extracted rows before saving. Scanned or encrypted statements require manual entry. PDF bytes are processed in memory. User accounts and workspaces are stored in SQLite.
