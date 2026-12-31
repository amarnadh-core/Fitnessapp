package com.example.fitnessback;

import jakarta.persistence.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.*;
import java.util.*;

@Entity
@Table(uniqueConstraints = @UniqueConstraint(columnNames = {"owner", "client_key"}))
class AdventureSession {
    enum Mode { WALK, RUN, RIDE, INDOOR }
    enum Place { GYM, HOME, OTHER }
    enum State { RECORDING, PAUSED, FINISHED, DISCARDED, DELETED }

    @Id @GeneratedValue Long id;
    String owner;
    @Column(name = "client_key") UUID clientKey;
    @Enumerated(EnumType.STRING) Mode mode;
    @Enumerated(EnumType.STRING) Place place;
    @Enumerated(EnumType.STRING) State state;
    String checkpoint;
    Double pinLatitude;
    Double pinLongitude;
    Instant startedAt;
    Instant resumedAt;
    Instant finishedAt;
    LocalDate creditedOn;
    long activeMillis;
    double metres;
    int coins;
    int xp;
    boolean contributed;
    boolean reached;
    boolean capped;
    Long previousPoint;
    Long loopOrigin;
    Boolean leftOrigin;

    protected AdventureSession() {}

    AdventureSession(String owner, UUID key, Mode mode, Place place, String checkpoint, Instant now) {
        this.owner = owner;
        clientKey = key;
        this.mode = mode;
        this.place = place;
        this.checkpoint = checkpoint;
        state = State.RECORDING;
        startedAt = resumedAt = now;
    }

    long elapsed(Instant now) {
        return activeMillis + (state == State.RECORDING ?
            Math.max(0, Duration.between(resumedAt, now).toMillis()) : 0);
    }

    void pause(Instant now) {
        activeMillis = elapsed(now);
        state = State.PAUSED;
        previousPoint = null;
    }

    @ElementCollection(fetch = FetchType.EAGER)
    Set<String> collected = new HashSet<>();
}

interface Sessions extends JpaRepository<AdventureSession, Long> {
    Optional<AdventureSession> findByOwnerAndClientKey(String owner, UUID clientKey);
    Optional<AdventureSession> findByIdAndOwner(long id, String owner);
    Optional<AdventureSession> findFirstByOwnerAndStateIn(String owner, List<AdventureSession.State> states);
    List<AdventureSession> findTop50ByOwnerAndStateOrderByFinishedAtDesc(String owner, AdventureSession.State state);
    List<AdventureSession> findByOwnerAndCreditedOnBetweenAndState(String owner, LocalDate first, LocalDate last,
                                                                 AdventureSession.State state);
    @Modifying
    @Query("update AdventureSession s set s.pinLatitude=null, s.pinLongitude=null where s.finishedAt <= ?1 and s.pinLatitude is not null")
    int purgePins(Instant cutoff);
    void deleteByOwner(String owner);
}

@Entity
class TrackPoint {
    @Id @GeneratedValue Long id;
    Long sessionId;
    String owner;
    Instant captured;
    double latitude;
    double longitude;
}

interface TrackPoints extends JpaRepository<TrackPoint, Long> {
    List<TrackPoint> findBySessionIdAndOwnerAndCapturedAfterOrderByCapturedAscIdAsc(
        long sessionId, String owner, Instant cutoff);
    @Modifying
    @Query("delete from TrackPoint p where p.captured <= ?1")
    int purge(Instant cutoff);
    void deleteBySessionId(long id);
    void deleteByOwner(String owner);
}

// Daily markers survive activity deletion so a retry cannot double-spend rewards.
@Entity
@Table(uniqueConstraints = @UniqueConstraint(columnNames = {"owner","credit_day"}))
class DailyCredit {
    @Id @GeneratedValue Long id;
    String owner;
    @Column(name = "credit_day") LocalDate creditDay;
    int coins;
    boolean indoor;
    boolean qualified;
    Long squadId;
    @ElementCollection(fetch = FetchType.EAGER)
    Set<String> checkpoints = new HashSet<>();
}

interface Credits extends JpaRepository<DailyCredit, Long> {
    Optional<DailyCredit> findByOwnerAndCreditDay(String owner, LocalDate day);
    List<DailyCredit> findByOwnerAndCreditDayBetween(String owner, LocalDate start, LocalDate end);
    List<DailyCredit> findBySquadIdAndCreditDayBetweenOrderByCreditDayDescIdDesc(Long squad, LocalDate start, LocalDate end);
    void deleteByOwner(String owner);
}
