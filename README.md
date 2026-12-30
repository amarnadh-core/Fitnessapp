# Move Together

This workspace contains a Spring Boot workout tracker and a separate Expo adventure preview. The tracker includes the workout log, recurring planner, exercise library and progress reports. The mobile preview uses simulated sessions and does not call the API yet.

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

## Mobile design preview

For a stable web preview from the mobile directory, run `npm run build:web` followed by `npm run preview`. Open http://127.0.0.1:8123/. Device profiles are tied to their origin, so this build and the Expo development URL have independent preview data.

On first launch pick a local username. Continue solo or use the sample squad code `TRAIL72` under Join with invite. For the sample finish, start a checkpoint walk, wait about nine seconds for the accelerated 08:24 timer, then Pause → Finish. Use You → Preview states to try offline rewards, weak GPS, checkpoint completion, no targets and the empty squad. The preview stores profiles, activity and purchases locally. Its routes, squad, report delivery, share links, reactions and network conditions are simulations. No real GPS or push notification access is requested.

In another terminal:

```powershell
cd mobile
npm ci
npm run check
npm test
npm run web
```

Use the URL printed by Expo. The approved mobile journey now starts with a local username. Weekly goals and squad membership are optional. The side-by-side review uses the original local design document, which is excluded from the public repository. For that comparison, run `npm run web -- --port 8121` and `npm run review` in separate terminals inside mobile, then visit http://127.0.0.1:8118/.

## Later hosting

Render can run the Java service. Set `SERVER_ADDRESS=0.0.0.0` and `SERVER_PORT` to the assigned port on the host. Use persistent storage for H2 before saving real data. A Vercel web deployment would need the Spring service hosted separately.
