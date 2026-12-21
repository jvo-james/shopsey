SHOP SEY — THE SEY EDIT VIDEO STUDIO
===================================

WHAT THIS PATCH ADDS
--------------------
- A new public page at /videos.html, branded as “The Sey Edit”.
- A new Video Studio tab in the admin dashboard.
- Video entries with title, description, category, display order and an optional product-page link.
- Draft / publish controls, featured-video labels, editing and deletion.
- Direct Cloudflare R2 uploads with live progress, retry and cancel/discard controls.
- Public visitors can read published videos only. Drafts remain admin-only.

INSTALLATION
------------
1. Make a backup of the current repository.
2. Extract this patch into the root of the existing SHOP SEY project, keeping folders intact.
3. Replace the matching files when prompted. Do not replace the entire repository with this patch.
4. Publish the new Firestore rule to the same Firebase project. The repository does not
   include a Firebase CLI project config, so the safest route is Firebase Console →
   Firestore Database → Rules. Merge this match block inside the existing
   match /databases/{database}/documents block, then click Publish:

      match /storeVideos/{videoId} {
        allow get, list: if isAdmin() || resource.data.active == true;
        allow create, update, delete: if isAdmin();
      }

   The included firestore.rules file shows the complete rule set from this project with
   that block added. Merge carefully rather than overwriting any newer production rules.
   Do not skip this step: without the rule, the public gallery cannot load.
5. Commit and push the updated files so Netlify deploys the page and upload/delete functions.

USING VIDEO STUDIO
------------------
1. Sign in to /admin.html.
2. Open “Video studio” in the left navigation.
3. Choose “Add a video”.
4. Upload one MP4, WebM, MOV or M4V file (maximum 100 MB).
5. Add a title and description, choose a collection/category, and optionally link a product.
6. Choose whether to publish it immediately and whether to mark it as featured.
7. Save the video. Published clips appear on /videos.html and the “The Sey Edit” links
   added to the storefront navigation and footer.

UPLOAD BEHAVIOUR
----------------
- Upload progress is shown while the video is transferred directly to Cloudflare R2.
- A failed upload can be retried or discarded without clearing the title/description fields.
- An active upload can be cancelled; an existing saved video remains untouched when replacing it.
- Deleting or replacing a saved video attempts to remove its old R2 object as well.

REQUIREMENTS / NOTES
--------------------
- Existing Netlify R2 variables and the R2 public base URL must already be configured,
  as they are for product-video uploads.
- The existing R2 CORS policy already allows PUT, GET and HEAD, including Content-Type
  and Cache-Control headers; no new CORS rule is required when using the supplied policy.
- MP4, WebM, MOV and M4V are accepted. H.264 MP4 is recommended for widest browser support.
- Product links are optional. When one is selected, “Shop this piece” opens that product's
  normal product page using its product ID.
