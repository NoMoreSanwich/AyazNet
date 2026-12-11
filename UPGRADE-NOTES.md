# AyazNet finance upgrade: notes

## What happened to your data
Nothing existing is changed or removed. Same Firebase project, same login, same collections
(`packages`, `customers`, `payments`, `expenses`, `settings/main`), same document IDs.
Tested: every original document was byte-identical after adding payments, bills, salaries, transfers, exports.

## Database changes (all additive)
| Where | New | Effect on old data |
|---|---|---|
| new collection `users/{uid}/fin` | company bills/payments, expenses, employees, salary payments, personal spending, transfers, loans, income, custom categories | none, old collections untouched |
| `customers` | optional `since`, `prevDue` | missing = no previous balance |
| `payments` | optional `v:2, due, bal, ts, kind` on NEW payments only | old payments (no `v`) still mean "month fully paid" |
| `settings/main` | `trackFrom`, `accBiz`, `accPers`, `accDate` (merge write) | existing keys kept |

`trackFrom` is set once to the current month. Unpaid amounts are carried forward only from that month,
so old months never suddenly show as debt. Enter a customer's "Previous balance" if one still owes older money.

## Please confirm (how old "Money out" entries are read)
- category containing "company" -> company payment
- category containing "home", "personal" or "withdraw" (e.g. "Home investment") -> transfer business -> personal, NOT spending
- anything else -> business expense
Old entries are not edited; this is only how reports read them. Tell me if "Home investment" should count as spending.

## Android
appId `com.ayaznet.billing` unchanged. The workflow now signs every build with `signing/ayaznet.keystore`
and raises versionCode each run, so later APKs install over earlier ones.
The APK you have now was signed with a throwaway key from an earlier build, so Android will refuse to update it
once. Uninstall it one time, install the new APK, sign in. Your data is in Firebase and comes back.

## Install the update
1. Upload everything in this folder to your GitHub repo (replace existing files; include `.github/workflows` and `signing`).
2. Actions tab: "Publish web app" and "Build Android APK" run on their own. Download `AyazNet-apk` from the APK run.
3. Open the web link, press Reload once. Finance tab appears.
4. Finance > Cash: enter opening balances.

## Not verified
Tested with a simulated Firebase in a browser (mobile size) and 57 logic checks. Not tested against your live
database, and the APK is built by GitHub, not here. Receipt attachments are images stored in the record (no Firebase Storage).
Dues use each customer's current price (no price history).
