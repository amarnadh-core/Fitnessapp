package com.example.fitnessback;

import jakarta.persistence.*;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.*;
import java.util.*;

import static org.springframework.http.HttpStatus.*;

@Configuration
@EnableScheduling
class AdventureConfig {
    @Bean
    Clock gameClock() {
        return Clock.systemUTC();
    }
}

enum Gear {
    VOLT_CAP(8), TRAIL_PACK(15), LAVENDER_SCARF(0), WATERFALL_PIN(20);
    final int price;
    Gear(int price) { this.price = price; }
}

@Entity
class Player {
    @Id String username;
    @Version Long version;
    int coins;
    int xp;
    Integer goal;
    Integer nextGoal;
    LocalDate changeOn;
    LocalDate restingOn;
    boolean notifications;
    Long squadId;
    LocalDate memberSince;
    @Enumerated(EnumType.STRING)
    Gear equipped = Gear.LAVENDER_SCARF;

    @ElementCollection
    @Enumerated(EnumType.STRING)
    Set<Gear> inventory = new HashSet<>(Set.of(Gear.LAVENDER_SCARF));
    @ElementCollection
    Set<String> blocked = new HashSet<>();
    @ElementCollection
    Set<LocalDate> souvenirs = new HashSet<>();

    protected Player() {}
    Player(String name) { username = name; }

    void applyGoal(LocalDate today) {
        if (changeOn != null && !today.isBefore(changeOn)) {
            goal = nextGoal;
            nextGoal = null;
            changeOn = null;
        }
    }
}

interface Players extends JpaRepository<Player, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Player> findLockedByUsername(String username);
    List<Player> findBySquadIdOrderByUsername(Long squadId);
    List<Player> findByBlockedContaining(String username);
}

@Service
class PlayerService {
    private final Players players;
    private final Accounts accounts;
    final Clock clock;

    PlayerService(Players players, Accounts accounts, Clock clock) {
        this.players = players;
        this.accounts = accounts;
        this.clock = clock;
    }

    // Lock the existing account even on the first visit from a pre-adventure user.
    Player lock(String name) {
        accounts.lockByUsername(name).orElseThrow(() -> new ResponseStatusException(UNAUTHORIZED));
        Player player = players.findLockedByUsername(name).orElseGet(() -> players.save(new Player(name)));
        player.applyGoal(today());
        return player;
    }

    LocalDate today() { return LocalDate.now(clock); }
    LocalDate monday() { return today().with(DayOfWeek.MONDAY); }
}
