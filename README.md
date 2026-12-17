# SocialSphere 2.0

**Connect. Create. Share. Discover.**

A full-stack social media platform built with React, TypeScript, Tailwind CSS, Express, Socket.IO, Multer (with optional Cloudinary support), and Firebase Firestore + Authentication.

## Architecture

- **Frontend (`src/`)**: React 19 SPA with Vite, Tailwind CSS v4, real-time Firestore listeners, and Socket.IO client.
- **Backend (`server.ts`)**: Express server on port `3000` with Firebase ID token verification (`firebase-admin/auth`), rate limiting, CORS, Multer media uploads (`/api/upload`), and Socket.IO real-time messaging/presence.
- **Database (`firebase-blueprint.json`, `firestore.rules`)**: Firebase Firestore with hardened owner/member security rules, PII isolation (`users` & `user_settings` vs public `profiles`), atomic batch counters, and unique username locking (`usernames`).

## Features

- **Authentication & Profiles**: Google Sign-In, Email/Password sign-up/login, unique `@username` registration, cover & avatar uploads, followers/following lists, and profile editing.
- **Social Feed & Stories**: 24-hour visual stories with view receipts, photo/video post composer, `#hashtag` extraction, Explore vs. Following feeds, likes, comments, nested replies, bookmarks, share links, and moderation reports.
- **Short Videos**: Vertical 9:16 video player with autoplay, mute/unmute, fullscreen, view tracking, likes, comments, bookmarks, and MP4/WebM/MOV uploads.
- **Real-Time Direct Messaging**: 1-to-1 chat backed by Firestore & Socket.IO with live online/offline presence, typing indicators, and read receipts.
- **Search, Explore & Notifications**: Search across creators, posts, videos, and trending hashtags; real-time activity notifications with mark-as-read controls.

## Development

1. Configure optional Cloudinary credentials in `.env` (see `.env.example`) if deploying with cloud media storage; otherwise uploads are saved locally in `/uploads`.
2. Start the full-stack server:
   ```bash
   npm run dev
   ```
3. Build for production:
   ```bash
   npm run build
   npm start
   ```
