# TallyAuthGuard

Sign-in guard for view routing. The flag starts **false**. Nobody reaches an app view until UI's auth gate calls `setVerified(true)` after a verified session. Scoring does not decide what "verified" means.

Loaded from `v3/auth_guard.js` (IIFE, browser and Node) and prepended to the engine script by `v3/build.py`. `engine.js` calls it. There is no DOM event.

## Hook

`window.TallyAuthGuard`

| Method | Meaning |
|---|---|
| `setVerified(value)` | `!!value`. `true` while the visible screen is sign-in resumes the pending app view, if there is one. `false` (sign-out or session lost) clears a pending view that was already open and routes to sign-in. |
| `isVerified()` | `true` only after `setVerified(true)`. Default `false`. |
| `onChange(fn)` | Called with the new boolean **after** the flag changes and **before** navigation. Returns an unsubscribe function. |

`setVerified(false)` from an app view does not store that view for resume. Re-verify lands on sign-in; `onAuthReady` still opens Play (`new`) when nothing is pending. A view requested while signed out stays pending across an extra `setVerified(false)` and resumes on the next `setVerified(true)`.

## What `showView` does

`showView` asks `gate(name)` first.

- Refused: show `#login-view`, hide `#app-shell`, do not run that view's render.
- Allowed app view: existing navigation, and the shell is shown.
- Allowed auth name: `#login-view` stays reachable (magic link, OAuth callback, and recovery share that screen; there is no separate reset view).
- Verified unknown name: no navigation (the view is not opened, and Play is not used as a fallback).
- Unverified unknown name: `#login-view`, and the name is not stored as pending.

`openAdminScreen` (`v20_controller.js`) uses the same check. Admin still requires `adminOk` after the flag is true.

`onAuthSignedOut` calls `setVerified(false)`. `onAuthReady` does not set the flag. If a view is already pending it does not replace it with Play.

## Guarded views

Canonical ids. Aliases in parentheses are accepted by `showView` and by `?view=` / `#` deep links.

| Canonical | Screen | Also accepted |
|---|---|---|
| `new` | Play, game picker, game setup | `home`, `play`, `setup`, `picker`, `games` |
| `active` | Tracker and every game's scoring screen | `tracker`, `scoring`, `game` |
| `history` | History | |
| `social` | Friends and Feed (Feed is a tab on this view) | `friends`, `feed` |
| `admin` | Admin (`#admin-screen`, not `#view-admin`) | |

## Always allowed

These present `#login-view` even when the flag is false.

| Canonical | Also accepted |
|---|---|
| `login-view` | `login`, `signin`, `sign-in`, `auth` |
| `callback` | `magic-link`, `magiclink`, `oauth` |
| `recovery` | `password-reset`, `reset`, `reset-password` |

Auth URLs are not view changes. A location whose search or hash matches `access_token`, `refresh_token`, `error`, `error_description`, `code`, or `type=magiclink|recovery|signup` is left on the sign-in screen. `?claim=` and `?addFriend=` are captured elsewhere and are not views.

## Deep link

On startup the engine calls `boot(location)`.

- `?view=` (or `?screen=`) wins over the hash.
- `#history`, `#active`, `#social`, `#new`, `#home`, `#admin`, and the aliases above request that guarded view.
- `?game=` is not a view and is ignored.
- While unverified, the request is stored (`pending()`) and the sign-in screen is shown. `setVerified(true)` opens it.

## Engine helpers

`gate(view)`, `permit(view)`, `pending()`, `takePending()`, `bind(fn)`, `boot(loc)`, `viewFromLocation(loc)`, `SIGN_IN` (`'login-view'`), `GUARDED`, `ALLOWED`.

`bind` is how `setVerified` reaches `showView`. UI should use `setVerified` / `isVerified` / `onChange` only.
