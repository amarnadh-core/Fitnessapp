package com.example.fitnessback;

import jakarta.persistence.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;
import java.time.*;
import java.util.*;

import static org.springframework.http.HttpStatus.*;

@Entity
class SafetyReport {
    @Id @GeneratedValue Long id;
    String reporter;
    String reportedUser;
    String locationKey;
    @Column(length=1000) String reason;
    Instant submitted;
}

interface Reports extends JpaRepository<SafetyReport, Long> {
    void deleteByReporterOrReportedUser(String reporter, String reportedUser);
}

@RestController
@RequestMapping("/api/me")
@Transactional
class ProfileController {
    private final PlayerService users;
    private final Players players;
    private final Sessions sessions;
    private final Credits credits;
    private final SquadController squad;
    private final Reports reports;
    private final TrailTargets targets;

    ProfileController(PlayerService users, Players players, Sessions sessions, Credits credits,
                      SquadController squad, Reports reports, TrailTargets targets) {
        this.users = users;
        this.players = players;
        this.sessions = sessions;
        this.credits = credits;
        this.squad = squad;
        this.reports = reports;
        this.targets = targets;
    }

    record Goal(@Min(1) @Max(7) Integer days) {}
    record Preferences(@NotNull Boolean notifications) {}
    record Report(String username, String targetId, @NotBlank @Size(max=1000) String reason) {}
    record Item(Gear item, int price, boolean owned, boolean equipped) {}
    record Rhythm(LocalDate date, int sessions, long activeMillis, double metres, boolean rest) {}
    record Profile(String username, int coins, int level, int xpToDate, int xpInLevel, int coinsToday,
                   boolean dailyCapReached, boolean notifications, boolean firstIndoorAvailable,
                   Integer goal, Integer nextGoal, LocalDate effectiveOn, List<Rhythm> week,
                   int activeDays, List<Item> wardrobe, Set<LocalDate> souvenirs, Set<String> blocked,
                   List<String> achievements) {}

    private Player me(Principal user) { return users.lock(user.getName()); }

    @GetMapping
    Profile profile(Principal user) {
        var player = me(user);
        var start = users.monday();
        var week = sessions.findByOwnerAndCreditedOnBetweenAndState(player.username, start,
            start.plusDays(6), AdventureSession.State.FINISHED);
        var rhythm = new ArrayList<Rhythm>();
        int activeDays = 0;
        for (int i=0; i<7; i++) {
            var day = start.plusDays(i);
            var entries = week.stream().filter(item -> item.creditedOn.equals(day)).toList();
            if (!entries.isEmpty()) activeDays++;
            rhythm.add(new Rhythm(day, entries.size(),
                entries.stream().mapToLong(item -> item.activeMillis).sum(),
                entries.stream().mapToDouble(item -> item.metres).sum(), day.equals(player.restingOn)));
        }
        var today = credits.findByOwnerAndCreditDay(player.username, users.today()).orElseGet(DailyCredit::new);
        var items = Arrays.stream(Gear.values()).map(item -> new Item(item, item.price,
            player.inventory.contains(item), item == player.equipped)).toList();
        var badges = new ArrayList<String>();
        if (player.xp > 0) badges.add("FIRST_SESSION");
        if (player.xp >= 100) badges.add("TEN_ACTIVE_DAYS");
        if (!player.souvenirs.isEmpty()) badges.add("WATERFALL");
        return new Profile(player.username, player.coins, 1 + player.xp/100, player.xp, player.xp%100,
            today.coins, today.coins >= 30, player.notifications, !today.indoor,
            player.goal, player.nextGoal, player.changeOn, rhythm, activeDays, items,
            Set.copyOf(player.souvenirs), Set.copyOf(player.blocked), badges);
    }

    @PutMapping("/goal")
    @ResponseStatus(NO_CONTENT)
    void goal(Principal user, @Valid @RequestBody Goal input) {
        var player = me(user);
        if (player.goal == null && player.changeOn == null && player.xp == 0) {
            player.goal = input.days();
        } else {
            player.nextGoal = input.days();
            player.changeOn = users.monday().plusWeeks(1);
        }
    }

    @PutMapping("/notifications")
    @ResponseStatus(NO_CONTENT)
    void notifications(Principal user, @Valid @RequestBody Preferences input) {
        me(user).notifications = input.notifications();
    }

    @PutMapping("/rest")
    @ResponseStatus(NO_CONTENT)
    void rest(Principal user) { me(user).restingOn = users.today(); }

    @PutMapping("/wardrobe/{item}")
    @ResponseStatus(NO_CONTENT)
    void equip(Principal user, @PathVariable Gear item) {
        var player = me(user);
        if (player.inventory.add(item)) {
            if (player.coins < item.price) throw new ResponseStatusException(CONFLICT);
            player.coins -= item.price;
        }
        player.equipped = item;
    }

    @DeleteMapping("/wardrobe/equipped")
    @ResponseStatus(NO_CONTENT)
    void unequip(Principal user) { me(user).equipped = null; }

    private Player peer(Player player, String name) {
        if (player.username.equals(name) || player.squadId == null) throw new ResponseStatusException(NOT_FOUND);
        return players.findById(name).filter(p -> player.squadId.equals(p.squadId))
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
    }

    @PutMapping("/blocks/{name}")
    @ResponseStatus(NO_CONTENT)
    void block(Principal user, @PathVariable String name) {
        var player = me(user);
        if (player.blocked.contains(name)) return;
        peer(player, name);
        player.blocked.add(name);
        squad.leaveSquad(player);
    }

    @DeleteMapping("/blocks/{name}")
    @ResponseStatus(NO_CONTENT)
    void unblock(Principal user, @PathVariable String name) { me(user).blocked.remove(name); }

    @PostMapping("/reports")
    @ResponseStatus(CREATED)
    void report(Principal user, @Valid @RequestBody Report input) {
        if ((input.username() == null) == (input.targetId() == null)) throw new ResponseStatusException(BAD_REQUEST);
        if (input.username() != null) peer(me(user), input.username());
        if (input.targetId() != null && !targets.getTargets().containsKey(input.targetId()))
            throw new ResponseStatusException(NOT_FOUND);
        var report = new SafetyReport();
        report.reporter = user.getName();
        report.reportedUser = input.username();
        report.locationKey = input.targetId();
        report.reason = input.reason();
        report.submitted = users.clock.instant();
        reports.save(report);
    }
}

@RestController
class AccountRemoval {
    private final PlayerService users;
    private final Accounts accounts;
    private final Players players;
    private final BCryptPasswordEncoder encoder;
    private final SquadController squad;
    private final Reports reports;
    private final Reactions reactions;
    private final Credits credits;
    private final TrackPoints points;
    private final Sessions sessions;
    private final WorkoutRepository workouts;
    private final ScheduleRepository schedule;
    private final WeeklyRepository weekly;
    private final RoutineRepository routines;
    private final org.springframework.security.core.session.SessionRegistry registry;

    AccountRemoval(PlayerService users, Accounts accounts, Players players, BCryptPasswordEncoder encoder,
                   SquadController squad, Reports reports, Reactions reactions, Credits credits,
                   TrackPoints points, Sessions sessions, WorkoutRepository workouts,
                   ScheduleRepository schedule, WeeklyRepository weekly, RoutineRepository routines,
                   org.springframework.security.core.session.SessionRegistry registry) {
        this.registry = registry;
        this.users = users;
        this.accounts = accounts;
        this.players = players;
        this.encoder = encoder;
        this.squad = squad;
        this.reports = reports;
        this.reactions = reactions;
        this.credits = credits;
        this.points = points;
        this.sessions = sessions;
        this.workouts = workouts;
        this.schedule = schedule;
        this.weekly = weekly;
        this.routines = routines;
    }

    record Confirmation(@NotBlank @Size(max=72) String password) {}

    @DeleteMapping("/api/me")
    @ResponseStatus(NO_CONTENT)
    @Transactional
    void remove(Authentication user, @Valid @RequestBody Confirmation confirmation,
                HttpServletRequest request, HttpServletResponse response) {
        String name = user.getName();
        var player = users.lock(name);
        var account = accounts.findById(name).orElseThrow();
        boolean confirmed = account.deviceHash == null
            ? encoder.matches(confirmation.password(), account.passwordHash)
            : name.equals(confirmation.password());
        if (!confirmed) throw new ResponseStatusException(FORBIDDEN);
        squad.leaveSquad(player);
        reports.deleteByReporterOrReportedUser(name, name);
        for (var other : players.findByBlockedContaining(name)) other.blocked.remove(name);
        reactions.deleteByCreditIdIn(credits.findByOwnerAndCreditDayBetween(name, LocalDate.of(1,1,1),
            LocalDate.of(9999,12,31)).stream().map(day -> day.id).toList());
        credits.deleteByOwner(name);
        points.deleteByOwner(name);
        sessions.deleteByOwner(name);
        workouts.deleteByOwner(name);
        schedule.deleteByOwner(name);
        weekly.deleteByOwner(name);
        routines.deleteByOwner(name);
        players.delete(player);
        accounts.delete(account);
        registry.getAllSessions(user.getPrincipal(), false).forEach(info -> info.expireNow());
        new SecurityContextLogoutHandler().logout(request, response, user);
    }
}
