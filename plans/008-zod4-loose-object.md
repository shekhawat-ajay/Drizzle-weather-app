# 008 — Migrate `.passthrough()` schemas to `z.looseObject`

- **Status**: DONE (verified)
- **Commit**: 464450c
- **Severity**: MEDIUM
- **Category**: Maintainability & architecture (API boundary)
- **Rule**: react-doctor/zod-v4-no-deprecated-schema-apis ×9
- **Estimated scope**: 1 file, 9 call sites

## Problem

`package.json` resolves **zod 4.6.7**, but `src/schema/weather.ts` uses the Zod 3 `.passthrough()` chain nine times. In Zod 4 `.passthrough()` is a deprecated alias for `z.looseObject(...)`; the canonical replacement keeps identical runtime behavior (unknown keys are preserved and still typed as `unknown`).

The nine sites are:

| Line | Schema / field | Current chain |
| --- | --- | --- |
| 34 | `CurrentWeatherSchema.current` | `z.object({...}).passthrough()` |
| 35 | `CurrentWeatherSchema` root | `z.object({...}).passthrough()` |
| 74 | `DailyForecastSchema.daily` | `z.object({...}).passthrough()` |
| 75 | `DailyForecastSchema` root | `z.object({...}).passthrough()` |
| 110 | `AirQualitySchema.hourly` | `z.object({...}).passthrough()` |
| 111 | `AirQualitySchema` root | `z.object({...}).passthrough()` |
| 168 | `HourlyForecastSchema.hourly` | `z.object({...}).passthrough().optional()` |
| 169 | `HourlyForecastSchema` root | `z.object({...}).passthrough()` |
| 215 | `CombinedForecastSchema` root | `z.object({...}).passthrough()` |

Canonical guidance: replace `z.object({...}).passthrough()` with `z.looseObject({...})`. Do **not** switch to `z.strictObject` or a default `z.object` — both reject the extra keys the Open-Meteo payloads carry.

## Target

For each of the eight plain root/nested sites, change:

```ts
z.object({ /* fields */ }).passthrough()
```

to:

```ts
z.looseObject({ /* fields */ })
```

For line 168 keep the optional wrapper:

```ts
hourly: z.looseObject({ /* fields */ }).optional(),
```

`z.looseObject` returns a `ZodObject`, so existing shape access keeps working:

```ts
dailyUnits: DailyForecastSchema.shape.dailyUnits.optional(),
hourly: HourlyForecastSchema.shape.hourly.optional(),
```

## Repo conventions to follow

- Keep the current formatting: the inner `z.object` bodies are multi-line and the closing `}).passthrough()` becomes `})` for `z.looseObject`. Preserve trailing commas and indentation.
- Keep every field, `.optional()`, and `.nullable()` exactly as-is. This is a mechanical API rename, not a schema redesign.
- Do not touch the `current: z.object({...}).optional()` at lines 195-208 or the `currentUnits` object at 181-194 — they are not `.passthrough()` and do not need changing.

## Steps

1. Confirm the installed runtime exposes the API: `node -e "const z=require('zod'); console.log(typeof z.looseObject)"` → `function` (already verified: zod 4.6.7).
2. Replace each `z.object({` that is immediately closed by `.passthrough()` with `z.looseObject({`, and delete the trailing `.passthrough()`.
3. For line 168 only, leave the trailing `.optional()` in place.
4. Re-read the file and count: there must be **0** occurrences of `.passthrough()` and **9** of `z.looseObject(`.
5. Run `rg "passthrough" src` and confirm no remaining uses anywhere.

## Boundaries

- Do not change field names, optionality, nullability, or the exported type names.
- Do not introduce `z.strictObject`, `.catchall()`, or transforms.
- Do not change how the schemas are consumed by the hooks or the API fetchers.
- If the runtime does not expose `z.looseObject` (version drift), stop and report instead of hand-rolling an equivalent.

## Verification

- **Mechanical**: `npx tsc -b`, `npm run lint`, `npm test`, and `npx react-doctor@latest --verbose` no longer reports `zod-v4-no-deprecated-schema-apis` (9 hits gone).
- **Behavior check**: `/` still renders current/daily/hourly data; `/compare` still renders both locations; `/astronomy` loads AQI-driven sections. Extra unknown keys must still pass through (no parse failures in the console).
- **Boundary check**: temporarily add an unknown key to a fixture response and confirm the schema still accepts it (parity with `.passthrough()`).
- **Done when**: all nine diagnostics are gone and every API-backed route still parses live data.
