# BagsByMeer Firebase repair setup

The code now uses Firebase Authentication for the admin panel. The old PIN was embedded in public JavaScript and has been removed.

## 1. Set the admin email in both files

Choose the email address that will be the only admin account. Replace `REPLACE_WITH_YOUR_ADMIN_EMAIL` in:

- `script.js` (`ADMIN_EMAIL` constant)
- `firestore.rules` (inside `isStoreAdmin()`)

Both values must match exactly. The email address is not a password and is safe to include in the client code/rules.

## 2. Create the admin account in Firebase

1. Firebase Console → Authentication → Get started.
2. Sign-in method → enable **Email/Password**.
3. Open Users → Add user.
4. Create the user with the exact admin email above and a strong unique password.
5. Do not add a sign-up form to the public website. Create admin accounts only from the Firebase Console.

If Firebase Authentication has not been initialized before, complete the Authentication setup first.

## 3. Publish Firestore rules

1. Firebase Console → Firestore Database → Rules.
2. Replace the rules with the contents of `firestore.rules` after changing the admin email.
3. Click Publish.

These rules permit public reads for the storefront collections (`bags`, `snapshots`, `hero_snapshots`) and permit writes only when the signed-in user's email matches the configured admin email. Other collections remain denied by default.

## 4. Deploy

Upload the updated `index.html`, `script.js`, and `firestore.rules` to your project/repository. Deploy the website through your existing Cloudflare Pages workflow. Firestore rules are published separately in the Firebase Console; uploading `firestore.rules` to Cloudflare does not publish them.

## 5. Test

- Open the storefront in a private/incognito window: products and galleries should be readable without signing in.
- Open Admin, sign in with the Firebase admin email/password, and try adding/editing/deleting a test product.
- Confirm a visitor who is not signed in cannot write to Firestore.

## Notes

- Existing Firestore documents are not changed or deleted by this code update.
- The Firebase web API key in client configuration is a project identifier, not an admin secret. Firestore security rules and Authentication must enforce access.
- The site cannot be fully verified against the live Firebase project from this ZIP alone. Publish the rules and create the admin user before testing the admin functions.
