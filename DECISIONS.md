# Decisions

Simplest-option choices made where the brief was open. Newest at the bottom.

1. **Locale without URL prefix.** Routes stay exactly as in the brief (`/b/...`, `/s/...`).
   The locale lives in a `silo_locale` cookie (default `fr`), read by next-intl on the server;
   `<html lang dir>` is set from it so Arabic renders RTL on first paint.
2. **58 wilayas.** The brief says 58; Algeria announced additional wilayas in 2025. We ship the
   58-code list as reference data (code + FR + AR name). Adding codes later is a data change only.
3. **Mock API persistence.** The MSW store keeps what you create in `localStorage`
   (`silo-mock-db`) so create flows survive a reload. It starts empty; "Réinitialiser les
   données de démo" is not needed because there is no demo data — a dev-only "Vider le mock"
   link in the account menu clears it.
4. **Mock OTP.** The console SMS provider: the mock logs the code to the browser console and
   the login page shows it under a "Mode développement" note. The real backend will use a
   pluggable provider with a console implementation in dev.
5. **Admin accounts.** Nobody can sign up as admin. In the mock, phone numbers listed in
   `NEXT_PUBLIC_MOCK_ADMIN_PHONES` (comma separated) get the admin flag at first login.
   The backend will use an `ADMIN_PHONES` env var the same way.
6. **One active organization per session.** A user can belong to several organizations; the
   session carries the active one. Role areas (`/b /s /h /c`) require the matching flag on the
   active org; a missing flag shows a page offering to add that role.
7. **Couriers** are users with a membership role `COURIER` in a delivery-company organization,
   not an organization flag. A courier signs up with the "Livreur" choice and is linked by the
   company (invite by phone) in milestone 6.
8. **Icons:** lucide-react at stroke 2.2 to match the canvas line icons. No emoji anywhere.
