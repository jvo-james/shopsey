SHOP SEY VIDEO PAGE UPDATE

What changed
- The customer-facing page is named Videos. It has no large banner or oversized introduction.
- The page uses the site's existing Jost typography, colours, spacing and card styling.
- The new Videos link is in the mobile menu and page footer. It is not in the desktop category navigation, so the header stays uncluttered.
- Video records are managed through authenticated Netlify functions. Saving, publishing, updating and deleting no longer rely on browser Firestore write permissions.
- The public page loads published videos only through a public Netlify function.
- Video upload progress, retry, cancel and preview controls remain available in the admin form.

Install
1. Back up the current repository.
2. Extract this patch into the repository and replace files while preserving folder paths.
3. Commit and push the changes to GitHub so Netlify deploys the two new functions with the updated site.
4. The functions use the existing Firebase Admin environment variables: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY. They should already be configured if your other admin and upload functions are working.
5. Sign in to Admin, open Videos, upload a test clip and save it as a draft. Then publish it and check /videos.html in a private browser window.

Permissions
The browser no longer reads or writes the storeVideos collection directly. The admin save, publish, update and delete actions go through Netlify functions, which verify the signed-in administrator before using the Firebase Admin SDK. The public function returns published video details only.

No Firestore rules change is required. The page and admin do not use browser Firestore access for video records. The Netlify functions use the Firebase Admin SDK, which bypasses browser Firestore rules, and verify the administrator before allowing changes.
