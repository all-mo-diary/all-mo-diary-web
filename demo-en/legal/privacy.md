> **This English translation is provided for demonstration only. If it differs from the Traditional Chinese version, the Traditional Chinese version prevails.**

Effective date: December 31, 2026

## In one sentence

**The diaries you write and the images and videos you add are stored only on your phone and in your own Google Drive; our server does not keep them.** We receive your e-mail and debugging data only when you send feedback; when you import an export file from an older version, its diary text is sent to the server for format conversion and is not kept before or after; when you tap "Sign out of all devices", we keep one record that can't be traced back to your e-mail (see the table below); at all other times the server discards what it handles as soon as it is done.

## 1. Who handles your data

阿舍老師 ("we" or "us"), contact: tutorarthurouat@outlook.com.

## 2. What data we come into contact with

Listed by feature. **We collect nothing that is not listed here**: no location, contacts, list of other apps, advertising ID, IMEI or serial number, and no advertising or analytics SDKs.

| What you do | Where the data goes | What we receive | How long it is kept |
|---|---|---|---|
| Writing diaries on your phone without signing in | Only on your phone | Nothing | — |
| Signing in with a Google account | Google gives the App your account e-mail, name and profile picture, used to show which account is signed in; the App sends the sign-in credential to our server and receives a "sign-in pass" (containing your Google account's fixed ID, e-mail and expiry, signed by us to prevent forgery), which is stored on your phone | The sign-in credential (containing your Google account's fixed ID and e-mail), used only to issue the pass | Account details and the pass stay on your phone and are cleared when you sign out (what happens to the rest of the data on the phone when you sign out: see section 7); the server keeps neither the credential nor the pass |
| Checking for updates and the font list (after signing in, automatically when the App opens, or manually) | Sent to our server | The sign-in pass, App version and platform, and the version of the font list on your phone | Discarded once handled, never written to the database; the server only remembers in memory "how many times this account checked today", cleared every midnight Taipei time |
| Downloading fonts | Downloaded to your phone from the font's public download address | Our server only provides the download address | The font stays on your phone; you can delete it in "Font settings" |
| Turning on "Sync diaries to cloud" or "Save images and videos to cloud" | Stored in **your own** Google Drive | Our server receives nothing | Kept by your Google account until you delete it. If you delete an image or video in Drive that an entry still uses, the App may take it out of the trash or upload it again; to delete it completely, remove it from the entry in the App. Images and videos that no entry uses are moved to your Drive's trash by the App once 7 days have passed since they were uploaded |
| Exporting | Encrypted and saved in **your own** Google Drive (the "全心日記" folder); the key is stored in an area of your Drive that only the App can read | Our server receives nothing and never has the key | Kept by you |
| Importing an export file from an older version whose format is not compatible | After decrypting it on your phone, the App sends the diary data (the user name, and each diary's date, title, body and mood, **without images, videos or e-mail**) to our server for format conversion | That diary data and your sign-in pass | **Not kept or logged, before or after conversion**; at most 5 conversions per account per day, counted only in the server's memory and reset at midnight Taipei time |
| Sending feedback | Sent to our server and stored in the database | See section 3 | Kept for 90 days; reports past that are deleted the next time someone sends feedback or an admin looks at the reports. They may be deleted earlier once debugging is done. In addition, the server remembers in memory how many times this account has tried to send feedback today (counted by the account's fixed ID), cleared every day at midnight Taipei time and never written to the database |
| Signing out of all devices | Sent to our server and stored in the database | The sign-in pass. The database keeps only one record: your Google account's fixed ID hashed with our key, plus the time you tapped it, used to refuse sign-in passes issued before that time. Neither your e-mail nor the account ID itself is stored | Kept for 180 days, then deleted the next time the server starts (by then every pass issued before it has expired). In addition, the server remembers in memory how many times this account has tapped it today, cleared every day at midnight Taipei time |
| Signing in with Google at the top right of the website's home page (administrators only) | The sign-in credential is sent to our server, which checks whether you are an administrator | The sign-in credential (containing your Google account's fixed ID and e-mail) | Discarded after use and never written to the database; the server remembers in memory how many times this account has tried to sign in today (counted by the account's fixed ID), cleared every day at midnight Taipei time. For administrators, the console sign-in session and an activity log are kept (time, account, what was done and the result, without content or IP address, for 180 days); if a removed administrator connects with an old session, one refused record is kept too |
| Signing in with Google under "My diary" on the website | Your browser reads **your own** Google Drive directly and shows it on the page; it only reads, and never changes or deletes anything | Our server receives neither your account, nor the permission Google gives, nor your diaries | Your diaries are not stored in the browser and are gone once the page is closed. The browser keeps your e-mail, your name and the permission from Google (valid for one hour), so that you don't have to sign in again after closing the page. "Sign out" clears them; without signing out they stay, so please remember to sign out on somebody else's computer |
| Saving an image or video to the phone's photo album | A copy goes to your phone's album, the same as the file in the App | We don't receive it | Kept by you; the App does not delete it (see Section 7) |
| Usage log on the phone | Only on your phone | We receive nothing (unless you send feedback) | Deleted automatically after 7 days; also deleted when you sign out and the data on the phone is deleted (see section 7) |

In addition, our hosting provider (Render) keeps connection records in its system logs for 7 days; its documentation does not say whether they include your IP address. We do not keep IP addresses ourselves, and our program's logs never contain e-mails or sign-in credentials.

## 3. What feedback sends

After you tap "Send", the App first lists the items to be sent; nothing is sent until you tap "Confirm and send".

- **Always sent**: your e-mail (taken from the sign-in pass, used to reply to you; this is the only personal data in feedback), the description you wrote, the feedback ID, the phone's time and time zone, an install ID (a random code created when the App is first opened), the App version, a settings summary (week start, theme, cloud switches and sign-in state, and counts such as the number of entries, images and videos; **no diary titles or content**), and the phone model and system version.
- **Also sent when you choose "Problem"**: phone state (for example free storage and network type), cloud sync state, the usage log of the last 7 days (for example which font could not be applied), and the reason the App last ended abnormally. These records **contain no diary titles or content**; any e-mail, sign-in credential or file name appearing in them is masked before sending.
- **Never sent**: diary content, images, videos, screenshots, location, IP address.
- The description is written by you and kept as is; please don't put private matters in it.

## 4. Purposes

- Providing updates and the font list, and preventing abuse (update checks).
- Replying to you and finding and fixing problems (feedback).
- Converting the format of export files from older versions (when importing).

We do not use your data for anything else, and we never sell or rent it or use it for advertising.

## 5. Where data is stored, and who helps us

- Our server and database are in **Singapore** (Render's and Neon's data centres); feedback is stored there.
- Synced and exported data is stored in your own Google account and kept by Google. The phone system's automatic backup (the diary database only, no images or videos) is stored in your own Google account.
- Services that help us run: Google (sign-in, Drive), Render (hosting), Neon (database), GitHub (download addresses for font files). Google's privacy policy is at <https://policies.google.com/privacy>, Render's at <https://render.com/privacy>, and Neon's at <https://neon.com/privacy-policy>.
- Except as required by law (for example a lawful request by a court or prosecutors), we do not give your data to anyone else.

## 6. Use of Google user data

The App uses your Google data in accordance with the Google API Services User Data Policy, only to provide features you can see, never passing it to third parties or using it for advertising:

| Permission | Use | When it is requested |
|---|---|---|
| Basic profile (e-mail, name, profile picture) and authentication | Signing in, showing the account in the App, update checks, contact details for feedback | When you tap sign in |
| Access only to the App's own Drive data area (`drive.appdata`) | Diary sync, storing the export key, and showing your diaries on the website | When you turn on a cloud feature, the first time you export or import, or when you sign in under "My diary" on the website |
| Access only to files the App created or you chose (`drive.file`) | Storing images, videos and export files; showing images and videos on the website | When you turn on "Save images and videos to cloud", the first time you export or import, or when you sign in under "My diary" on the website |

The App does not read any other files in your Drive. We (the developers) do not read the data in your Drive; it is read and written only by the App on your phone; when you sign in under "My diary" on the website, your browser reads it directly.

**Working in the background**: while it exports, imports, gets entries back from the cloud, uploads a lot, or downloads images and videos back to your phone, the App asks the phone to let it go on, so that it finishes even when you switch to another app. During that time an "ongoing work" notification shows how far it is. For work you start yourself, the phone first asks whether to allow notifications; if you don't, the work is finished all the same, only without showing its progress. The App stops when the work is done, and otherwise does not run in the background.

## 7. Your rights

Under Taiwan's Personal Data Protection Act, you may exercise the following rights over the data we keep about you (in practice, only feedback and the "Sign out of all devices" record): to inquire or review, to request a copy, to supplement or correct, to stop collection, processing or use, and to request deletion.

- How: e-mail tutorarthurouat@outlook.com with your e-mail address and what you would like done.
- Time limits: inquiries, reviews and copies are answered within 15 days; corrections, stopping and deletion within 30 days; extended where necessary under the law, with notice to you.
- Data on your phone and in your Drive is managed by you: deleting an entry in the App deletes the data on your phone and (with cloud sync on) the matching data in your Drive. Images and videos are **not permanently deleted at once**: those not uploaded yet stay on the phone for at most 7 more days; those already uploaded are moved to your Drive's trash once 7 days have passed since they were uploaded, and Google then deletes them permanently (currently after 30 days). To delete them right away, empty the trash yourself. The App cannot recognize images and videos that no entry used before it was reinstalled, or those left behind while "Sync diaries to cloud" was off; they remain in your Drive, so please delete them yourself in the "全心日記" folder. Exported files are not deleted, so please delete them in your Drive yourself.
- Signing out: when you tap "Sign out" or "Sign out of all devices" in the account menu, the App first signs out and turns off cloud sync, then deletes from this phone the diaries, drafts being edited, images and videos (including cached copies), your user name, cloud sync settings and records, feedback not yet sent, the usage log on the phone and crash details the App saved, and the sign-in pass. Data in your Google Drive is not deleted; sign in again with the same account and choose "Restore from the cloud" to get it back. This phone's own settings (theme, first day of the week, downloaded fonts) are kept. Before deleting, the App syncs once; if some data exists only on this phone it tells you first and lets you decide, and if "Diary and cloud sync" is off it reminds you to export first. Signing out when your sign-in has expired only signs you out and does not delete the data on the phone.
- Images and videos saved to the phone's album are separate copies: deleting a diary, signing out or removing the App does not delete them; please delete them in the album yourself. If your album backs itself up to a cloud, they are backed up too.

## 8. If you don't provide data

- Without signing in: you can still write, filter and search diaries on your phone, but cannot download fonts, use cloud sync, export or import, or send feedback.
- Without sending feedback: nothing is affected, except that we cannot learn about the problems you run into.

## 9. Data security

- The phone and the server always talk over an encrypted connection (HTTPS).
- Export files are fully encrypted, and the key is stored only in your own Drive.
- The server keeps only feedback, administrators' sign-in sessions and activity log, and the "Sign out of all devices" record; other data (including diary data being converted) is handled in memory and discarded once done.
- Only our admins can view feedback.

## 10. Changes to this Policy

We may change this Policy. Changes will be published in the App and on the website; if we want to use your data in a new way, we will notify you and ask for your consent first.

## 11. Contact us

阿舍老師
Email: tutorarthurouat@outlook.com
