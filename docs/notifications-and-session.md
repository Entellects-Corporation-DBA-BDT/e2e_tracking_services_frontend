# Notifications and profile-first sessions

Notifications now use a full-width activity workspace with read-state/category filters, search, date groups, mark-read actions and explicit loading/error/empty states. Internal notification destinations are validated before navigation. External destinations fall back to the user's profile.

After login, the destination is `/dashboard/my-profile`. Root `/` and `/login` validate a saved session with the server before entering the profile; a cookie alone never grants access. Invalid sessions are cleared, temporary network failures keep the token and offer retry, and stale requests cannot restore a logged-out account. Unrelated browser storage events no longer reset authorization. Permission checks for the dashboard root do not grant access to every nested resource.

The server still controls JWT expiry and account activation. Cookie expiry follows token expiry; this change does not introduce indefinite sessions or a refresh-token service. Users must log in again when the server token expires. Permission refresh continues while the page is visible.

Every authenticated account receives baseline **OWN profile view** access. This does not grant employee-directory access, another user's profile access, profile editing, management or administration. Existing explicit profile grants remain intact. A user without a linked employee record sees their verified basic account and a reload option instead of a permanent spinner.

Frontend deployment: build and deploy the complete React application. Backend deployment: copy `modules/auth/self_profile.php`, the updated `modules/auth/model.php`, and `middleware/role.php` from the privately prepared session-backend package into the existing PHP API. Back up the previous files and deploy all three together. These changes are already installed in the local XAMPP backend; no SQL is required. The Job Agent gateway is a separate additive module.

Verification includes 22 focused frontend tests for session validation, logout races, safe redirects, profile permissions and notifications. Browser checks cover profile-first root navigation, a single initial authorization request, guest login, notification actions and mobile/dark rendering. Isolated PHP API tests verify that an explicitly denied profile receives OWN read-only fallback while directory and cross-user candidate access remain denied.
