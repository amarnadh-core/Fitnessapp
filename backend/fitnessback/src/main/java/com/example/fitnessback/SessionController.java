package com.example.fitnessback;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;
import java.time.*;
import java.util.*;

import static com.example.fitnessback.AdventureSession.*;
import static com.example.fitnessback.AdventureSession.State.*;
import static org.springframework.http.HttpStatus.*;

@RestController
@RequestMapping("/api/sessions")
@Transactional
class SessionController {
    private final Sessions sessions;
    private final PlayerService users;
    private final TrackPoints points;
    private final Credits credits;
    private final TrailTargets targets;
    private final ExpeditionService expedition;

    SessionController(Sessions sessions, PlayerService users, TrackPoints points, Credits credits,
                      TrailTargets targets, ExpeditionService expedition) {
        this.sessions = sessions;
        this.users = users;
        this.points = points;
        this.credits = credits;
        this.targets = targets;
        this.expedition = expedition;
    }

    private static final String LOOP = TrailTargets.LOOP;
    private static final String PIN = "@pin";
    record Pin(@NotNull @Min(-90) @Max(90) Double latitude,
               @NotNull @Min(-180) @Max(180) Double longitude) {}
    record Start(@NotNull UUID clientId, @NotNull Mode mode, Place place, String checkpoint, @Valid Pin pin) {}
    record Fix(@NotNull @Min(-90) @Max(90) Double latitude, @NotNull @Min(-180) @Max(180) Double longitude,
               @NotNull @Positive Double accuracy) {}
    record Summary(long id, UUID clientId, Mode mode, Place place, String checkpoint, State state,
                   Instant startedAt, Instant finishedAt, long activeMillis, Double metres,
                   int pickups, boolean reached, int coins, int xp, boolean contributed, boolean capped,
                   boolean leftOrigin, Pin pin) {}
    record Point(Instant captured, double latitude, double longitude) {}
    record Sample(@NotNull Instant at, @NotNull @Valid Fix fix) {}
    record Segment(@NotNull Instant start, @NotNull Instant end,
                   @Size(max=5000) List<@Valid @NotNull Sample> samples) {}
    record Offline(@NotNull @Valid Start session, @NotEmpty @Size(max=500) List<@Valid @NotNull Segment> intervals) {}

    private Summary view(AdventureSession session) {
        return new Summary(session.id, session.clientKey, session.mode, session.place, session.checkpoint,
            session.state, apiTime(session.startedAt), apiTime(session.finishedAt), session.elapsed(users.clock.instant()),
            session.mode == Mode.INDOOR ? null : session.metres, session.collected.size(),
            session.reached, session.coins, session.xp, session.contributed, session.capped,
            Boolean.TRUE.equals(session.leftOrigin),session.pinLatitude == null ? null :
                new Pin(session.pinLatitude,session.pinLongitude));
    }

    // H2 timestamps have microsecond precision. Return the same instants on insert and retry.
    private Instant apiTime(Instant time) {
        return time == null ? null : time.plusNanos(500).truncatedTo(java.time.temporal.ChronoUnit.MICROS);
    }

    private AdventureSession owned(long id, String name) {
        return sessions.findByIdAndOwner(id, name)
            .filter(s -> s.state != DELETED && s.state != DISCARDED)
            .orElseThrow(() -> new ResponseStatusException(NOT_FOUND));
    }

    private Optional<AdventureSession> active(String name) {
        return sessions.findFirstByOwnerAndStateIn(name, List.of(RECORDING, PAUSED));
    }

    Summary recording(String name) {
        return active(name).map(this::view).orElse(null);
    }

    private AdventureSession newSession(String name, Start input, Instant now) {
        if ((input.mode() == Mode.INDOOR) != (input.place() != null))
            throw new ResponseStatusException(BAD_REQUEST);
        if (PIN.equals(input.checkpoint()) != (input.pin() != null))
            throw new ResponseStatusException(BAD_REQUEST);
        if (LOOP.equals(input.checkpoint()) || PIN.equals(input.checkpoint())) {
            if (input.mode() == Mode.INDOOR) throw new ResponseStatusException(BAD_REQUEST);
        } else if (input.checkpoint() != null) {
            var target = targets.getTargets().get(input.checkpoint());
            if (input.mode() == Mode.INDOOR || target == null || target.kind() != TrailTargets.Kind.CHECKPOINT)
                throw new ResponseStatusException(BAD_REQUEST);
        }
        var session = new AdventureSession(name,input.clientId(),input.mode(),input.place(),input.checkpoint(),now);
        if (input.pin() != null) {
            session.pinLatitude = input.pin().latitude();
            session.pinLongitude = input.pin().longitude();
        }
        return sessions.save(session);
    }

    @PostMapping
    Summary start(Principal user, @Valid @RequestBody Start input) {
        var player = users.lock(user.getName());
        var retry = sessions.findByOwnerAndClientKey(player.username, input.clientId());
        if (retry.isPresent()) return view(owned(retry.get().id, player.username));
        if (active(player.username).isPresent()) throw new ResponseStatusException(CONFLICT);
        return view(newSession(player.username, input, users.clock.instant()));
    }

    @GetMapping("/active")
    Summary active(Principal user) {
        return view(active(user.getName()).orElseThrow(() -> new ResponseStatusException(NOT_FOUND)));
    }

    @GetMapping
    List<Summary> history(Principal user) {
        return sessions.findTop50ByOwnerAndStateOrderByFinishedAtDesc(user.getName(), FINISHED)
            .stream().map(this::view).toList();
    }

    @GetMapping("/{id}")
    Summary detail(Principal user, @PathVariable long id) {
        return view(owned(id, user.getName()));
    }

    enum Command { PAUSE, RESUME, FINISH, DISCARD }

    @PostMapping("/{id}/{command}")
    Summary transition(Principal user, @PathVariable long id, @PathVariable Command command) {
        var player = users.lock(user.getName());
        var session = owned(id, player.username);
        Instant now = users.clock.instant();
        if (session.state == FINISHED) {
            if (command != Command.FINISH) throw new ResponseStatusException(CONFLICT);
            return view(session);
        }
        switch (command) {
            case PAUSE -> session.pause(now);
            case RESUME -> {
                if (session.state == PAUSED) {
                    session.resumedAt = now;
                    session.state = RECORDING;
                }
            }
            case DISCARD -> {
                session.pause(now);
                erase(session, DISCARDED);
            }
            case FINISH -> finish(session, player, now);
        }
        return view(session);
    }

    @PostMapping("/{id}/points")
    Summary track(Principal user, @PathVariable long id, @Valid @RequestBody Fix fix) {
        var session = owned(id, users.lock(user.getName()).username);
        if (session.mode == Mode.INDOOR || session.state != RECORDING) throw new ResponseStatusException(CONFLICT);
        recordFix(session, fix, users.clock.instant());
        return view(session);
    }

    private void recordFix(AdventureSession session, Fix fix, Instant now) {
        if (fix.accuracy() > 30) {
            session.previousPoint = null;
            return;
        }
        if (session.previousPoint != null) {
            var last = points.findById(session.previousPoint).orElse(null);
            if (last != null) {
                double seconds = Duration.between(last.captured, now).toMillis() / 1000.0;
                double distance = TrailTargets.metres(last.latitude, last.longitude, fix.latitude(), fix.longitude());
                if (seconds <= 0 || distance > seconds * 35 + fix.accuracy()) return;
                if (seconds <= 60) session.metres += distance;
            }
        }
        var point = new TrackPoint();
        point.owner = session.owner;
        point.sessionId = session.id;
        point.captured = now;
        point.latitude = fix.latitude();
        point.longitude = fix.longitude();
        session.previousPoint = points.save(point).id;
        // Pin the first accepted route point. Do not store a second copy of the user's coordinates.
        if (PIN.equals(session.checkpoint) && session.pinLatitude != null &&
            TrailTargets.metres(point.latitude,point.longitude,session.pinLatitude,session.pinLongitude) <= 20)
            session.reached = true;
        if (LOOP.equals(session.checkpoint) && !session.reached) {
            if (session.loopOrigin == null) {
                session.loopOrigin = point.id;
            } else {
                points.findById(session.loopOrigin).ifPresent(origin -> {
                    double gap = TrailTargets.metres(origin.latitude, origin.longitude, point.latitude, point.longitude);
                    if (gap >= 50) session.leftOrigin = true;
                    if (gap <= 20 && Boolean.TRUE.equals(session.leftOrigin)) session.reached = true;
                });
            }
        }
        targets.getTargets().forEach((key, target) -> {
            if (TrailTargets.metres(point.latitude, point.longitude, target.latitude(), target.longitude()) > 20) return;
            if (target.kind() == TrailTargets.Kind.COIN) session.collected.add(key);
            else if (key.equals(session.checkpoint)) session.reached = true;
        });
    }

    @GetMapping("/{id}/route")
    List<Point> route(Principal user, @PathVariable long id) {
        owned(id, user.getName());
        return points.findBySessionIdAndOwnerAndCapturedAfterOrderByCapturedAscIdAsc(id, user.getName(), cutoff())
            .stream().map(p -> new Point(p.captured, p.latitude, p.longitude)).toList();
    }

    private Instant cutoff() { return users.clock.instant().minus(Duration.ofDays(30)); }

    @Scheduled(fixedDelayString = "PT1H")
    public void expireRoutes() { points.purge(cutoff()); sessions.purgePins(cutoff()); }

    @PostMapping("/offline")
    Summary sync(Principal user, @Valid @RequestBody Offline input) {
        var player = users.lock(user.getName());
        var retry = sessions.findByOwnerAndClientKey(player.username, input.session().clientId());
        if (retry.isPresent()) {
            var existing = owned(retry.get().id, player.username);
            if (existing.state == FINISHED) return view(existing);
            if (existing.mode != input.session().mode() || existing.place != input.session().place() ||
                !Objects.equals(existing.checkpoint, input.session().checkpoint()) ||
                !Objects.equals(view(existing).pin(),input.session().pin()))
                throw new ResponseStatusException(CONFLICT);
        }
        Instant first = input.intervals().getFirst().start();
        var last = input.intervals().getLast().end();
        if (first.isBefore(cutoff()) || last.isAfter(users.clock.instant()) ||
            last.isAfter(first.plus(Duration.ofDays(1)))) throw new ResponseStatusException(BAD_REQUEST);
        Instant end = first;
        // A full offline timeline replaces a partial upload, never adds to it.
        var session = retry.orElseGet(() -> newSession(player.username, input.session(), first));
        if (retry.isPresent()) {
            if (Duration.between(session.startedAt, first).abs().compareTo(Duration.ofMinutes(5)) > 0)
                throw new ResponseStatusException(CONFLICT);
            points.deleteBySessionId(session.id);
            session.startedAt = first;
            session.metres = 0;
            session.activeMillis = 0;
            session.reached = false;
            session.loopOrigin = null;
            session.leftOrigin = null;
            session.collected.clear();
        }
        int samples = 0;
        for (var segment : input.intervals()) {
            if (segment.start().isBefore(end) || !segment.end().isAfter(segment.start()))
                throw new ResponseStatusException(BAD_REQUEST);
            end = segment.end();
            session.activeMillis += Duration.between(segment.start(), end).toMillis();
            session.previousPoint = null;
            if (segment.samples() == null || segment.samples().isEmpty()) continue;
            samples += segment.samples().size();
            if (samples > 5000 || session.mode == Mode.INDOOR) throw new ResponseStatusException(BAD_REQUEST);
            Instant previous = null;
            for (var sample : segment.samples()) {
                if (sample.at().isBefore(segment.start()) || sample.at().isAfter(end)
                    || (previous != null && !sample.at().isAfter(previous)))
                    throw new ResponseStatusException(BAD_REQUEST);
                recordFix(session, sample.fix(), sample.at());
                previous = sample.at();
            }
        }
        session.state = PAUSED;
        finish(session, player, end);
        return view(session);
    }

    private void finish(AdventureSession session, Player player, Instant now) {
        session.pause(now);
        if (session.activeMillis == 0) throw new ResponseStatusException(BAD_REQUEST);
        session.state = FINISHED;
        session.finishedAt = now;
        session.creditedOn = now.atZone(ZoneOffset.UTC).toLocalDate();
        var credit = credits.findByOwnerAndCreditDay(player.username, session.creditedOn).orElseGet(() -> {
            var day = new DailyCredit();
            day.owner = player.username;
            day.creditDay = session.creditedOn;
            return credits.save(day);
        });
        int earned = session.collected.size();
        if (session.reached && !PIN.equals(session.checkpoint) && !LOOP.equals(session.checkpoint) && credit.checkpoints.add(session.checkpoint)) earned += 3;
        if (session.mode == Mode.INDOOR && !credit.indoor) {
            credit.indoor = true;
            earned += 2;
        }
        session.coins = Math.min(30 - credit.coins, earned);
        credit.coins += session.coins;
        session.capped = credit.coins == 30;
        player.coins += session.coins;
        if (!credit.qualified) {
            credit.qualified = true;
            player.xp += 10;
            session.xp = 10;
            expedition.contribute(player, credit);
            session.contributed = credit.squadId != null;
        }
    }

    private void erase(AdventureSession session, State state) {
        points.deleteBySessionId(session.id);
        session.collected.clear();
        session.previousPoint = null;
        session.checkpoint = null;
        session.pinLatitude = session.pinLongitude = null;
        session.state = state;
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(NO_CONTENT)
    void delete(Principal user, @PathVariable long id) {
        var session = owned(id, users.lock(user.getName()).username);
        if (session.state != FINISHED) throw new ResponseStatusException(CONFLICT);
        erase(session, DELETED);
    }
}
