# SleepReport

SleepReport is an Expo SDK 58 app with a [Minuit sleep report](docs/product/minuit.md) using only synthetic data and the engineering harness. See the [development workflow](docs/development.md) for local verification and Codex role handoffs, the [Expo architecture](docs/architecture.md) and [official Expo skills](docs/expo-skills.md) for mobile development, the [GitHub configuration](docs/github-settings.md) for branch protection, and the [approval policy](docs/security/approval-policy.md) for changes requiring a human decision.

Explore the [MVP proposal and three iPhone design concepts](docs/product/mvp.md) (in French).

Run the app with Node 24:

```sh
npm ci --ignore-scripts
npm start
```

Open Expo Go for the compatible SDK on a device, select a configured simulator, or press `w` for the web preview. Run `npm run verify` for the harness and route tests, and `npm run verify:expo` for Expo Doctor and the iOS, Android, and web exports. The bootstrap includes no health permissions or data.
