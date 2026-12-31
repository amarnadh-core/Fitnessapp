# Move Together

This workspace contains a Spring Boot workout tracker and an Expo mobile client. The tracker includes the workout log, recurring planner, exercise library and progress reports. The mobile client uses Spring’s username-only device profiles and SQL storage.

## Backend and workout tracker

Username creation is the default. The browser receives a private, 90-day HttpOnly cookie that restores the newly created guest profile. A username alone cannot reopen an existing profile. Clearing cookies loses access, and anyone using the same browser profile shares that access. Existing password accounts remain separate. To temporarily restore the old login and registration screen for those accounts, start Spring with `FITNESS_PASSWORD_LOGIN=true`. Guest creation and device restoration are disabled in that mode.

With a Java 21 JDK, run these commands from PowerShell:

```powershell
cd backend/fitnessback
.\mvnw.cmd clean package
.\mvnw.cmd spring-boot:run
```

Open http://127.0.0.1:8080/. On macOS or Linux use `./mvnw`. The local SQL database lives under the backend's `data/` folder. See [the API guide](backend/fitnessback/ADVENTURE-API.md) for authentication, workout progress, recording, privacy, and squads.

## Optional Atlas connection check

From the same backend directory after packaging, set the host and database username, then enter the password at the hidden prompt. Supply only the hostname from the Atlas SRV string, without the scheme, credentials, slash or options.

```powershell
$env:ATLAS_HOST = 'cluster0.example.mongodb.net'
$env:ATLAS_USERNAME = 'your-database-user'
$jar = Get-ChildItem target/*.jar | Select-Object -First 1
java -jar $jar.FullName --check-atlas
```

The diagnostic connects over TLS, pings Atlas, checks the authenticated identity and exits. It runs before the web server and SQL initialization. Normal startup requires no Atlas variables and sends no workouts to MongoDB. For a noninteractive run supply `ATLAS_PASSWORD` as a process secret. Keep all three variables on the server or local terminal and out of the mobile bundle.

Exit codes: 0 verified, 2 missing or invalid settings, 3 authentication failed, 4 network timeout, 5 other driver failure. If the connection times out, check that Atlas Network Access includes the outbound IP of the machine running the check. The IP of a phone opening Atlas may differ from the server's.

## Connected mobile app

Run these commands from the repository root in PowerShell with Node 22+ and Java 21.

```powershell
cd mobile
npm ci
npm run check
npm test
npm run build:web
cd ../backend/fitnessback
.\mvnw.cmd spring-boot:run
```

Open [Move Together](http://localhost:8080/mobile) on the Spring port. Rebuild the web bundle after changing the client. The root URL serves the workout planner. Spring reads the Expo export from `../../mobile/dist` relative to the backend directory. Override `fitness.mobile-dist` for another location. Include the export alongside the server when hosting.

Choose a username once. The device cookie restores that profile. Another device needs its own unique username. Clearing the device cookie loses access. Weekly goals and joining a squad are optional. Invite codes are only shown at creation. Outdoor tracking needs foreground location permission and a secure context. Free roam and indoor recording work without a checkpoint catalog. Start online. An interrupted finish can queue a private upload locally until sync succeeds.

For Expo on a phone, set `$env:EXPO_PUBLIC_API_URL='https://your-spring-host'` before `npm start`. Use a reachable HTTPS address. The web build uses same-origin cookies at /mobile.

Run `npm run test:live` in mobile with LIVE_API set to a disposable local Spring URL. The test creates two profiles and cleans them up. Use a separate in-memory database for this test.

## Later hosting

Render can run the Java service. Set `SERVER_ADDRESS=0.0.0.0` and `SERVER_PORT` to the assigned port on the host. Use persistent storage for H2 before saving real data. A Vercel web deployment would need the Spring service hosted separately.

### OpenStreetMap

Explore, outdoor recording and private history share the same tiled map. Use the crosshair for a foreground fix, drag to pan, and use +/− to zoom. Reset restores follow mode or the saved route bounds. The private trace is drawn on the device. Only the owner can fetch it from Spring. Tiles disclose the viewed area and client IP to the tile provider.

The default is the [OpenStreetMap standard tile service](https://operations.osmfoundation.org/policies/tiles/). The app requests visible tiles only. For a larger deployment, set EXPO_PUBLIC_TILE_URL before exporting to the HTTPS base of a compatible 256px XYZ provider serving /{z}/{x}/{y}.png with the appropriate attribution and permissions. Downloaded regions and background tracking are unsupported.

### Android phone test APK

The standalone release embeds EXPO_PUBLIC_API_URL at build time. The Android config allows cleartext traffic only to that configured private IPv4 host for local testing. Use HTTPS for a hosted backend. Keep the phone and Spring server on the same trusted network. A server address change requires a new build.

With the Android SDK, JDK 21 and npm dependencies installed, run in PowerShell from mobile:

```powershell
$env:EXPO_PUBLIC_API_URL='http://YOUR_LAN_IPV4:8148'
$env:NODE_ENV='production'
npx expo prebuild --platform android --no-install
cd android
.\gradlew.bat :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```

Use the same private signing key when updating an installed test build. Keep the key and password outside source control. Verify the signed APK with Android build-tools apksigner. For outdoor sessions grant precise location while using the app. The recorder uses foreground GPS. Keep the recording screen open until you finish and reconnect to Spring for queued uploads.
