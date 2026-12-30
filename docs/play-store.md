# Google Play checklist

Policies change. Read each form in Play Console before you answer it; the answers below describe what this app does.

## Before you start

- [ ] Play Console account. New personal accounts must run a closed test before they can publish; Play Console shows the current number of testers and days.
- [ ] Landing page online, with `PUBLIC_CONTACT_EMAIL` set (see [deploy.md](deploy.md))
- [ ] Signed bundle, tested on real phones (see [android-release.md](android-release.md))

## Store listing

- [ ] Name: `Class-e Ja!`
- [ ] Short and full description, in Bangla and English
- [ ] Icon 512 × 512: `apps/app/public/icon-512.png`
- [ ] Feature graphic 1024 × 500: `docs/store/feature-graphic.png`
- [ ] At least 4 phone screenshots: Today, Week, Review, widgets
- [ ] Category: Education. Ads: no
- [ ] Privacy policy: `https://<landing page>/privacy`

## Data safety

| Question                             | Answer                                                                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Does the app collect or share data?  | Yes, because of scanning                                                                                                                                                                                     |
| Photos, and text typed for reading   | Collected and shared with Google Gemini, optional, for app functionality. We do not keep them. Google may keep and use them on the free tier, so **do not** claim that photos are processed only temporarily |
| Other user content (text of routine) | Collected, optional, for app functionality. Kept up to 90 days without an identity                                                                                                                           |
| Device or other IDs                  | Collected, for fraud prevention and security: a random id and the IP address, used for the daily limit                                                                                                       |
| Encrypted in transit                 | Yes                                                                                                                                                                                                          |
| Can users request deletion?          | Data on the device: "Delete all data". Server data has no identity, so it cannot be looked up for one person; it expires by itself                                                                           |

Routines, courses and settings stay on the device and do not count as collected.

## Target audience

The app is for school, college and university students. Choosing an age group under 13 brings in the Families policy, with stricter rules for data and for the services an app uses.

- Recommended: **13 and over**.
- Google's terms for the Gemini API have their own rules about apps for people under 18. **Read them before publishing.** If they do not allow it, use a paid Gemini plan if its terms do, or release without scanning by leaving `VITE_API_URL` empty.

## Permissions

| Permission                             | Why                                                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `SCHEDULE_EXACT_ALARM`                 | Class reminders the student sets must arrive at a precise time. The app explains this first, and works without it, only less punctually                                  |
| `POST_NOTIFICATIONS`                   | Class and exam reminders                                                                                                                                                 |
| `RECEIVE_BOOT_COMPLETED`               | Sets the reminders again after a restart                                                                                                                                 |
| `CAMERA`                               | Scans a QR code with a friend's routine. Pictures from the camera view are not stored or sent                                                                            |
| `REQUEST_INSTALL_PACKAGES`             | **Remove it for Google Play**, together with the update screen: Play does not allow apps to update themselves. It is only for the GitHub version                         |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | **Remove it for Google Play** together with the button that asks for it, unless Play's current policy allows it for this app. It is for phones that stop background apps |
| `VIBRATE`, `INTERNET`                  | Notifications; scanning routines                                                                                                                                         |

The app does not use `USE_EXACT_ALARM` or full-screen intents, which need special approval.

## Content rating and release

- [ ] Content rating questionnaire: no violence, no purchases, no contact between users
- [ ] Internal test → closed test → production, starting with a small percentage
- [ ] Replace the "Coming soon" text on the landing page with the store link
