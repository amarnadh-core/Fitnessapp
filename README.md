# Move Together

This workspace contains a Spring Boot workout tracker and a separate Expo adventure preview. The tracker includes the workout log, recurring planner, exercise library and progress reports. The mobile preview uses simulated sessions and does not call the API yet.

## Backend and workout tracker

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

In another terminal:

```powershell
cd mobile
npm ci
npm run check
npm run web
```

Use the URL printed by Expo. The approval checkpoint covers Explore and Recording. The side-by-side review uses the original local design document, which is excluded from the public repository. For that comparison, run `npm run web -- --port 8121` and `npm run review` in separate terminals inside mobile, then visit http://127.0.0.1:8118/.

## Later hosting

Render can run the Java service. Set `SERVER_ADDRESS=0.0.0.0` and `SERVER_PORT` to the assigned port on the host. Use persistent storage for H2 before saving real data. A Vercel web deployment would need the Spring service hosted separately.
