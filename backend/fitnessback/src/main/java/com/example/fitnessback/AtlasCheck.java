package com.example.fitnessback;

import com.mongodb.*;
import com.mongodb.client.MongoClients;
import com.mongodb.event.ServerListener;
import com.mongodb.event.ServerDescriptionChangedEvent;
import org.bson.Document;

import java.util.Arrays;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Pattern;

/** Standalone diagnostic: runs before Spring, so it cannot initialize the SQL database. */
final class AtlasCheck {
    private static final Pattern HOST = Pattern.compile(
        "(?i)[a-z0-9-]+[.][a-z0-9-]+[.]mongodb[.]net");

    private AtlasCheck() {}

    static int run() {
        String host = System.getenv("ATLAS_HOST");
        String username = System.getenv("ATLAS_USERNAME");
        if (host == null || !HOST.matcher(host).matches() || username == null || username.isBlank())
            return error(2, "Set ATLAS_HOST to the Atlas SRV hostname and ATLAS_USERNAME to the database user.");

        String configured = System.getenv("ATLAS_PASSWORD");
        char[] password = configured == null ? null : configured.toCharArray();
        if (password == null && System.console() != null)
            password = System.console().readPassword("Atlas database password: ");
        if (password == null || password.length == 0) return error(2, "Missing Atlas password.");

        var connectionError = new AtomicReference<Throwable>();
        try {
            var credential = MongoCredential.createCredential(username, "admin", password);
            var settings = MongoClientSettings.builder()
                .applyConnectionString(new ConnectionString("mongodb+srv://" + host + "/"))
                .credential(credential)
                .applyToServerSettings(server -> server.addServerListener(new ServerListener() {
                    @Override
                    public void serverDescriptionChanged(ServerDescriptionChangedEvent event) {
                        Throwable cause = event.getNewDescription().getException();
                        if (cause != null) connectionError.set(cause);
                    }
                }))
                .applyToSslSettings(ssl -> ssl.enabled(true))
                .applyToClusterSettings(cluster -> cluster.serverSelectionTimeout(12, TimeUnit.SECONDS))
                .applyToSocketSettings(socket -> socket.connectTimeout(5, TimeUnit.SECONDS)
                    .readTimeout(8, TimeUnit.SECONDS))
                .build();
            try (var client = MongoClients.create(settings)) {
                var admin = client.getDatabase("admin");
                admin.runCommand(new Document("ping", 1));
                var auth = admin.runCommand(new Document("connectionStatus", 1)).get("authInfo", Document.class);
                List<Document> identities = auth.getList("authenticatedUsers", Document.class);
                if (identities.stream().noneMatch(identity -> username.equals(identity.getString("user"))))
                    return error(3, "Atlas did not confirm the configured database user.");
                System.out.println("Atlas: authenticated connection verified. No application data accessed.");
                return 0;
            }
        } catch (MongoSecurityException denied) {
            return error(3, "Atlas authentication failed. Check the database user and password.");
        } catch (MongoTimeoutException unavailable) {
            for (Throwable error = connectionError.get(); error != null; error = error.getCause()) {
                if (error instanceof javax.net.ssl.SSLException || error instanceof java.io.EOFException)
                    return error(4, "Atlas connection closed during TLS setup. Check the IP access list and TLS network path.");
                if (error instanceof java.net.UnknownHostException)
                    return error(4, "Atlas hostname resolution failed. Check DNS and ATLAS_HOST.");
            }
            return error(4, "Atlas timed out. Check DNS, Atlas network access, and TLS connectivity.");
        } catch (RuntimeException failure) {
            return error(5, "Atlas check failed: " + failure.getClass().getSimpleName());
        } finally {
            Arrays.fill(password, (char) 0);
        }
    }

    private static int error(int code, String message) {
        System.err.println(message);
        return code;
    }
}
