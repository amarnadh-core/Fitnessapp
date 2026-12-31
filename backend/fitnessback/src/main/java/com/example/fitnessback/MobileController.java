package com.example.fitnessback;

import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.security.Principal;
import java.time.*;
import java.util.List;

@RestController
class MobileController {
    private final PlayerService players;
    private final ProfileController profiles;
    private final SessionController sessions;
    private final SquadController squads;

    MobileController(PlayerService players, ProfileController profiles, SessionController sessions, SquadController squads) {
        this.players = players;
        this.profiles = profiles;
        this.sessions = sessions;
        this.squads = squads;
    }

    record Dashboard(ProfileController.Profile profile, List<SessionController.Summary> sessions,
                     SessionController.Summary active, SquadController.Team squad, SquadController.Feed feed,
                     List<SquadController.InviteInfo> invites, Instant serverTime) {}

    // Synchronize with session finishes and membership changes. Route coordinates are fetched separately.
    @GetMapping("/api/mobile")
    @Transactional
    Dashboard dashboard(Principal user) {
        boolean member = players.lock(user.getName()).squadId != null;
        return new Dashboard(profiles.profile(user), sessions.history(user), sessions.recording(user.getName()),
            member ? squads.overview(user) : null, member ? squads.activity(user) : null,
            member ? squads.list(user) : List.of(), players.clock.instant());
    }
}
