# AyazNet billing app: setup guide

You do these steps once. Allow about 20 minutes. Everything used here is free.

## Part 1. Create your database (Firebase)

1. Go to https://console.firebase.google.com and sign in with a Google account.
2. Click **Create a project**. Name it `ayaznet`. Turn Google Analytics off. Click Create.
3. In the left menu open **Build > Authentication**, click **Get started**, choose **Email/Password**, switch **Enable** on, Save.
4. In the left menu open **Build > Firestore Database**, click **Create database**.
   Choose a location close to you, then choose **Production mode**, then Create.
5. Open the **Rules** tab of Firestore. Delete what is there, paste the full contents of the file `firestore.rules` from this folder, and click **Publish**.
6. Click the gear icon next to Project Overview, **Project settings**. Under **Your apps** click the web icon `</>`.
   Name it `ayaznet web`, click Register app. Copy the block that starts with `const firebaseConfig = {` ... `};`. Keep it; you paste it into the app in Part 3.

## Part 2. Put the app online and build the Android APK (GitHub)

1. Create a free account at https://github.com and click **New repository**. Name it `ayaznet`. Choose **Public**. Create it.
   (The repository holds only the app code. Your Firebase details and customer data are never stored in it.)
2. Click **uploading an existing file** and drag in everything from this folder, including the hidden `.github` folder. Commit.
3. Open **Settings > Pages**. Under Build and deployment choose **Source: GitHub Actions**.
4. Open the **Actions** tab. Two jobs run on their own: "Publish web app" and "Build Android APK". Wait until both show a green tick (about 5 to 10 minutes).
5. Your web address is `https://YOUR-USERNAME.github.io/ayaznet/`. Open this on your PC.
6. For the APK, open the finished "Build Android APK" run and download **AyazNet-apk** at the bottom. Unzip it to get `app-debug.apk`. Send that file to your phone and tap it to install. Allow "install unknown apps" if Android asks.

## Part 3. First start on each device

1. Open the app (PC web address, or the installed Android app).
2. Paste the `firebaseConfig` block from Part 1 step 6 and tap **Connect**.
3. On one device tap **Create account** with your email and a password. On every other device use **Sign in** with the same email and password.
4. To move your old records: in the old app, More > Backup, copy the text. In the new app, More > Backup or restore > paste under Restore.

From then on, anything changed on the phone shows on the PC within a few seconds, and the other way round. Without internet the app keeps working and sends the changes when the connection returns.

## Notes
- Free Firebase allows about 20,000 writes and 50,000 reads per day. A single dealer's billing stays far below this. Importing or deleting a very large list at once uses one write per customer.
- The Firestore rules make every account see only its own records.
- The APK is a debug build for your own use. It is not meant for Google Play.
- Chrome on PC: you can also use the menu "Install AyazNet" to get a desktop window.
